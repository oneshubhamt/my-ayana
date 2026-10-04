import { SHORTCUTS, shortcut, writeShortcut, type ShortcutChoice } from "../shortcut";
import { moonNames, skyStyle, writeMoonNames, writeSkyStyle } from "../hero/preferences";
import { READER_CHOICES, readerChoice, writeReaderChoice } from "../reader-choice";
import { groupingChoice, writeGroupingChoice } from "../grouping-choice";
import { KIND_WORDS } from "../kinds";
import { learningChoice, writeLearningChoice } from "../learning-choice";
import { READER_ENGINES, isKind, type CheckpointSummary, type SafetyStatus, type StorageStatus } from "../../application";
import type { Correction, CorrectionId, ThemePreference } from "../../domain";
import type { Screen, ScreenContext } from "../contracts";
import { closestAction, haptic, errorMessage, formValue, html, morph } from "../dom";
import { ago, plural } from "../format";
import { icon } from "../icons";
import { kernel } from "../kernel";
import { confirmSheet, toast } from "../ui";

export class SettingsScreen implements Screen {
    private root: HTMLElement | null = null;
    private status: SafetyStatus | undefined;
    private snapshots: CheckpointSummary[] = [];
    private currency = "INR";
    private storage: StorageStatus | undefined;
    private corrections: Correction[] = [];

    constructor(private readonly context: ScreenContext) {}

    async mount(root: HTMLElement): Promise<void> {
        this.root = root;
        this.context.setCaptureTarget(undefined);
        root.addEventListener("click", (event) => { void this.onClick(event); });
        root.addEventListener("change", (event) => { void this.onChange(event); });
        root.addEventListener("submit", (event) => {
            event.preventDefault();
            if (event.target instanceof HTMLFormElement) void this.saveCurrency(event.target);
        });
        await this.refresh();
    }

    async refresh(): Promise<void> {
        const [status, snapshots, currency, storage, corrections] = await Promise.all([
            this.context.deps.safety.status(),
            this.context.deps.safety.list(),
            this.context.deps.settings.getDefaultCurrency(),
            this.context.deps.storage.check().catch((): StorageStatus => ({ databaseOk: false, persistenceStatus: "unsupported" })),
            this.context.deps.corrections.list(),
        ]);
        this.corrections = corrections;
        this.storage = storage;
        this.status = status;
        this.snapshots = snapshots;
        this.currency = currency;
        this.paint();
    }

    private paint(): void {
        if (!this.root || !this.status) return;
        const theme = kernel.themePreference();
        const chosen = shortcut();
        const sky = skyStyle(), moon = moonNames();
        const status = this.status;
        morph(this.root, html`<div class="page settings">
            <nav class="topbar"><a class="topbar__back" href="#/">${icon("back")}<span>Home</span></a></nav>
            <header class="page-head"><h1 class="page-head__title" tabindex="-1" data-focus-target>Settings</h1></header>

            <a class="card card--link guide-link" href="#/guide">
                <span class="chapter__medal" aria-hidden="true">${icon("help", "icon icon--sm")}</span>
                <span><strong>How Ayana works</strong><small>Every part, every gesture, with examples to try</small></span>
                ${icon("arrow", "icon icon--sm")}
            </a>

            <section class="card">
                <h2 class="card__title">Look</h2>
                <div class="segmented segmented--full" role="radiogroup" aria-label="Theme">
                    ${(["system", "light", "dark"] as const).map((value) => html`<button class="segmented__item ${theme === value ? "is-on" : ""}" type="button" role="radio" aria-checked="${theme === value ? "true" : "false"}" data-act="theme" data-theme="${value}">${value === "system" ? "Automatic" : value === "light" ? "Light" : "Dark"}</button>`)}
                </div>
                <p class="card__sub" id="sky-style-title">The sky over a journey</p>
                <div class="segmented segmented--full" role="radiogroup" aria-labelledby="sky-style-title">
                    ${(["living", "simple"] as const).map((value) => html`<button class="segmented__item ${sky === value ? "is-on" : ""}" type="button" role="radio" aria-checked="${sky === value ? "true" : "false"}" data-act="sky-style" data-style="${value}">${value === "living" ? "Living" : "Simple"}</button>`)}
                </div>
                <p class="card__sub" id="moon-names-title">Moon names</p>
                <div class="segmented segmented--full" role="radiogroup" aria-labelledby="moon-names-title">
                    ${(["tithi", "english"] as const).map((value) => html`<button class="segmented__item ${moon === value ? "is-on" : ""}" type="button" role="radio" aria-checked="${moon === value ? "true" : "false"}" data-act="moon-names" data-names="${value}">${value === "tithi" ? "Tithi" : "English"}</button>`)}
                </div>
            </section>

            <section class="card" aria-labelledby="shortcut-title">
                <h2 class="card__title" id="shortcut-title">Shortcut in the bar</h2>
                <p class="card__sub">The part you tend most, one tap away. It opens the journey in focus at the moment that fits.</p>
                <div class="shortcut-options" role="radiogroup" aria-labelledby="shortcut-title">
                    ${SHORTCUTS.map((option) => html`<button class="option ${chosen === option.choice ? "is-on" : ""}" type="button" role="radio" aria-checked="${chosen === option.choice ? "true" : "false"}" data-act="shortcut" data-choice="${option.choice}">
                        ${icon(option.icon)}<span><strong>${option.label}</strong><small>${option.hint}</small></span>
                    </button>`)}
                </div>
            </section>

            <section class="card" aria-labelledby="reader-title">
                <h2 class="card__title" id="reader-title">Reading the + bar</h2>
                <p class="card__sub">Which engine understands what you write. The first, rule-based reader stays for a while, and will be retired.</p>
                <div class="shortcut-options" role="radiogroup" aria-labelledby="reader-title">
                    ${READER_CHOICES.map((option) => {
                        const ready = Boolean(READER_ENGINES[option.name]);
                        const on = readerChoice() === option.name && ready;
                        return html`<button class="option ${on ? "is-on" : ""}" type="button" role="radio" aria-checked="${on ? "true" : "false"}" data-act="reader" data-engine="${option.name}" ${ready ? "" : "disabled"}>
                            ${icon(option.name === "rules" ? "edit" : "sparkle")}<span><strong>${option.label}</strong><small>${ready ? option.hint : "Being built"}</small></span>
                        </button>`;
                    })}
                </div>
            </section>

            ${this.learningCard()}

            <section class="card" aria-labelledby="grouping-title">
                <h2 class="card__title" id="grouping-title">Grouping things</h2>
                <p class="card__sub">Where a new thing goes when you don't name a group. A heading you write ("Clothes: …") always wins, and you can move anything.</p>
                <div class="shortcut-options" role="radiogroup" aria-labelledby="grouping-title">
                    ${[{ on: true, label: "Group them for me", hint: "Into the group it fits, yours first; one it isn't sure of shows a ?", glyph: "sparkle" as const }, { on: false, label: "I'll group them myself", hint: "Into the group you name, or Miscellaneous", glyph: "edit" as const }].map((option) => {
                        const chosen = groupingChoice() === option.on;
                        return html`<button class="option ${chosen ? "is-on" : ""}" type="button" role="radio" aria-checked="${chosen ? "true" : "false"}" data-act="grouping" data-on="${option.on ? "yes" : "no"}">
                            ${icon(option.glyph)}<span><strong>${option.label}</strong><small>${option.hint}</small></span>
                        </button>`;
                    })}
                </div>
            </section>

            <section class="card">
                <h2 class="card__title">Money</h2>
                <form class="form form--inline" data-currency-form>
                    <label class="field"><span class="field__label">Currency for new journeys</span><input name="currency" maxlength="3" value="${this.currency}" autocapitalize="characters"></label>
                    <button class="btn btn--quiet" type="submit">Save</button>
                </form>
            </section>

            <section class="card safety ${status.suggestExport ? "is-attention" : ""}">
                <h2 class="card__title">${icon("shield")} Keeping your data safe</h2>
                <p class="card__sub">Everything lives only in this browser. Ayana quietly keeps ${plural(this.snapshots.length, "snapshot")} here${status.lastCheckpointAt ? `, the latest ${ago(status.lastCheckpointAt)}` : ""}.
                ${status.lastExportedAt ? ` Last file backup ${ago(status.lastExportedAt)}.` : " You haven't saved a backup file yet."}</p>
                ${this.storage ? html`<p class="storage-line ${this.storage.databaseOk ? "" : "is-bad"}">${this.storage.databaseOk
                    ? this.storage.persistenceStatus === "granted" ? "This browser has promised to keep it, even when space runs low." : "This browser may clear it if space runs low, so a backup file matters."
                    : "This browser couldn't read or write its storage just now. Save a backup file if you can."}</p>` : ""}
                ${status.suggestExport ? html`<p class="notice">Save a backup file somewhere safe (a cloud drive or email to yourself), so clearing this browser can't erase your journeys.</p>` : ""}
                <div class="card__actions">
                    <button class="btn btn--primary" type="button" data-act="export">${icon("download")} Save backup file</button>
                    <label class="btn btn--quiet">${icon("upload")} Restore from file<input class="visually-hidden" type="file" accept="application/json,.json" data-restore-file></label>
                </div>
                <p class="muted small">A backup file also moves Ayana to another browser or device: save it here, restore it there.</p>
                ${this.snapshots.length ? html`<details class="fold">
                    <summary>Snapshots <span class="fold__count">${this.snapshots.length}</span></summary>
                    <ul class="snapshots" role="list">${this.snapshots.map((snapshot) => html`<li data-key="${snapshot.id}">
                        <span><strong>${ago(snapshot.createdAt)}</strong><small>${plural(snapshot.tripCount, "journey")} · ${plural(snapshot.recordCount, "record")}</small></span>
                        <button class="btn btn--quiet btn--small" type="button" data-act="restore-snapshot" data-id="${snapshot.id}">Restore</button>
                    </li>`)}</ul>
                </details>` : ""}
            </section>

            <nav class="card card--list" aria-label="Libraries">
                <a class="list-link" href="#/things">${icon("bag")}<span>Your things</span>${icon("arrow", "icon icon--sm")}</a>
                <a class="list-link" href="#/people">${icon("pin")}<span>People</span>${icon("arrow", "icon icon--sm")}</a>
                <a class="list-link" href="#/documents">${icon("passport")}<span>Documents</span>${icon("arrow", "icon icon--sm")}</a>
                <a class="list-link" href="#/inbox">${icon("inbox")}<span>Inbox</span>${icon("arrow", "icon icon--sm")}</a>
                <a class="list-link" href="#/journeys">${icon("route")}<span>All journeys</span>${icon("arrow", "icon icon--sm")}</a>
            </nav>

            <p class="colophon">Ayana · local-first, on this device</p>
        </div>`);
    }

    private async saveCurrency(form: HTMLFormElement): Promise<void> {
        try {
            this.currency = await this.context.deps.settings.setDefaultCurrency(formValue(form, "currency"));
            toast(`New journeys will use ${this.currency}`, undefined, "good");
            this.paint();
        }
        catch (error) {
            toast(errorMessage(error), undefined, "bad");
        }
    }

    private async onChange(event: Event): Promise<void> {
        const input = event.target;
        if (!(input instanceof HTMLInputElement) || !input.hasAttribute("data-restore-file") || !input.files?.[0]) return;
        const file = input.files[0];
        input.value = "";
        try {
            const text = await file.text();
            const inspected = this.context.deps.backup.inspectBackup(text);
            const sure = await confirmSheet(
                "Replace everything here?",
                `This backup holds ${plural(inspected.tripCount, "journey")} and ${plural(inspected.recordCount, "record")}. It will replace what's in this browser. A snapshot of the current data is kept first, so you can go back.`,
                "Restore",
                true,
            );
            if (!sure) return;
            await this.context.deps.safety.capture();
            await this.context.deps.backup.restoreBackup(text);
            kernel.setThemePreference(inspected.themePreference);
            toast("Restored", undefined, "good");
            await this.refresh();
        }
        catch (error) {
            toast(errorMessage(error), undefined, "bad");
        }
    }

    /**
     * Learning from your corrections: whether it is on; what it has learned, in the bar's own words
     * (the kinds you meant where it guessed another, and how often); the lines it remembers, each
     * to let go; and Forget, with Undo.
     */
    private learningCard() {
        const on = learningChoice();
        const corrections = this.corrections;
        const word = (kind: string) => (isKind(kind) ? KIND_WORDS[kind].label : kind);
        const pairs = new Map<string, { guessed: string; kind: string; count: number }>();
        for (const { guessed, kind } of corrections) {
            const key = `${guessed}>${kind}`;
            pairs.set(key, { guessed, kind, count: (pairs.get(key)?.count ?? 0) + 1 });
        }
        const learned = [...pairs.values()].sort((a, b) => b.count - a.count).slice(0, 4);
        const recent = [...corrections].reverse().slice(0, 8);
        return html`<section class="card" aria-labelledby="learning-title">
            <h2 class="card__title" id="learning-title">Learning from your corrections</h2>
            <p class="card__sub">When you keep a line as another kind than the bar guessed, the next line like it reads as you kept it, and the bar's guess is offered beside it. Kept on this device and in your backups; never sent anywhere.</p>
            <div class="shortcut-options" role="radiogroup" aria-labelledby="learning-title">
                ${[{ value: true, label: "Learn from my corrections", hint: "A line you corrected reads as you kept it next time", glyph: "sparkle" as const }, { value: false, label: "Don't learn", hint: "Every line is read the same for everyone", glyph: "edit" as const }].map((option) => html`<button class="option ${on === option.value ? "is-on" : ""}" type="button" role="radio" aria-checked="${on === option.value ? "true" : "false"}" data-act="learning" data-on="${option.value ? "yes" : "no"}">
                    ${icon(option.glyph)}<span><strong>${option.label}</strong><small>${option.hint}</small></span>
                </button>`)}
            </div>
            ${corrections.length ? html`<div class="learned" data-learned>
                <p class="learned__sum">${on ? "" : "Kept, but not used while learning is off. "}From ${plural(corrections.length, "correction")}: ${learned.map((pair, index) => html`${index ? ", " : ""}you meant <strong>${word(pair.kind)}</strong> where it guessed ${word(pair.guessed)} ${pair.count === 1 ? "once" : `${pair.count} times`}`)}.</p>
                <ul class="learned__list">${recent.map((correction) => html`<li class="learned__line">
                    <span class="learned__text">${correction.text}</span><span class="learned__kind">${word(correction.kind)}</span>
                    <button class="icon-btn icon-btn--sm" type="button" data-act="unlearn" data-id="${correction.id}" aria-label="Forget this one">${icon("close", "icon icon--xs")}</button>
                </li>`)}</ul>
                <button class="btn btn--soft btn--small" type="button" data-act="forget">Forget what it learned</button>
            </div>` : on ? html`<p class="learned__sum">Nothing yet: choose another kind in the bar, or its other reading, and save.</p>` : ""}
        </section>`;
    }

    private async onClick(event: Event): Promise<void> {
        const action = closestAction(event);
        if (!action) return;
        const deps = this.context.deps;
        try {
            switch (action.dataset.act) {
                case "reader":
                    haptic(4);
                    writeReaderChoice(action.dataset.engine === "lattice" ? "lattice" : "rules");
                    this.paint();
                    return;
                case "learning":
                    haptic(4);
                    writeLearningChoice(action.dataset.on === "yes");
                    this.paint();
                    return;
                case "unlearn": {
                    const removed = await deps.corrections.remove(action.dataset.id as CorrectionId);
                    await this.refresh();
                    if (removed) toast(`Forgot “${removed.text}”`, { label: "Undo", run: () => void deps.corrections.restore([removed]).then(() => this.refresh()) });
                    return;
                }
                case "forget": {
                    const removed = await deps.corrections.forget();
                    await this.refresh();
                    if (removed.length) toast(`Forgot ${plural(removed.length, "correction")}`, { label: "Undo", run: () => void deps.corrections.restore(removed).then(() => this.refresh()) });
                    return;
                }
                case "grouping":
                    haptic(4);
                    writeGroupingChoice(this.context.deps.grouping, action.dataset.on === "yes");
                    this.paint();
                    return;
                case "shortcut":
                    haptic(4);
                    writeShortcut(action.dataset.choice as ShortcutChoice);
                    this.paint();
                    return;
                case "sky-style":
                    writeSkyStyle(action.dataset.style === "simple" ? "simple" : "living");
                    this.paint();
                    return;
                case "moon-names":
                    writeMoonNames(action.dataset.names === "english" ? "english" : "tithi");
                    this.paint();
                    return;
                case "theme":
                    kernel.setThemePreference(action.dataset.theme as ThemePreference);
                    this.paint();
                    return;
                case "export": {
                    const backup = await deps.backup.exportBackup(kernel.themePreference());
                    await deps.backupDestination.write({
                        filename: `ayana-backup-${backup.exportedAt.slice(0, 10)}.json`,
                        mediaType: "application/json",
                        content: deps.backup.encodeBackup(backup),
                    });
                    await deps.safety.markExported();
                    toast("Backup saved to your downloads", undefined, "good");
                    await this.refresh();
                    return;
                }
                case "restore-snapshot": {
                    const snapshot = this.snapshots.find((candidate) => candidate.id === action.dataset.id);
                    if (!snapshot) return;
                    const sure = await confirmSheet("Go back to this snapshot?", `Your data will return to how it was ${ago(snapshot.createdAt)}. Today's state is kept as a snapshot too.`, "Go back", true);
                    if (!sure) return;
                    await deps.safety.restore(snapshot.id);
                    toast("Restored", undefined, "good");
                    await this.refresh();
                    return;
                }
            }
        }
        catch (error) {
            toast(errorMessage(error), undefined, "bad");
        }
    }
}

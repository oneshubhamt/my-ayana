import { CaptureLinkChoice } from "../application/reading/execution";
import { captureEvidence } from "../application/reading/evidence";
import type { ReadingEvidence } from "../domain/graph/observations";
import { PREFERENCES_EVENT } from "./preferences";
import { CAPTURE_KINDS, MOST_CANDIDATES, READER_ENGINES, Routes, Temporal, indexRecords, latticeEngine, rememberCorrections, settle, type Act, type Kept, type Meaning, type RecordsIndex, type ActCandidate, type Answer, type Ask, type CaptureContext, type CaptureIntent, type CaptureKind, type LineReading, type SettledReading } from "../application";
import type { AppDependencies, CaptureTarget } from "./contracts";
import { MOTION, closestAction, errorMessage, haptic, html, morph, reducedMotion, type SafeHtml } from "./dom";
import { dateRange, dayName, localClock } from "./format";
import { icon } from "./icons";
import { loadMeaning } from "./meaning-loader";
import { learningChoice } from "./learning-choice";
import { readerChoice } from "./reader-choice";
import { ASK_LOADING, ASK_WITHOUT_JOURNEY, answerView, goView, whereTo, type AskView } from "./views/answers";
import { FOCUS_CHAPTER_KEY } from "./views/chapters";
import { actView, pickList, todayIn } from "./views/acts";
import { KIND_WORDS } from "./kinds";
import { openSheet, toast } from "./ui";

/**
 * The hint reads on once typing pauses for the app's beat, not at every key: the letter shows at once, and
 * the guess, which a half-typed word would only flicker through, follows. A long run of typing still sees
 * it every few beats. Enter, a chip or a tap always reads the line as it is now.
 */
const PAUSE_MS = MOTION.beat, LONGEST_WAIT_MS = 3 * MOTION.beat;

const EXAMPLES = ["charger", "3 t-shirts", "₹450 taxi", "dinner 8pm tomorrow", "meet Ravi friday 5pm", "stretch daily"];

/** What the + bar needs from the page around it. */
export interface CaptureHost {
    /** The screen on show, read again once something is saved or changed. */
    refresh(): Promise<void>;
    /** Something was saved: a snapshot is due. */
    changed(): void;
    /** A journey's own page is on show, so a saved line needs no "Open" to reach it. */
    onJourneyPage(): boolean;
}

/**
 * The "+" bar: a line read as you type (the reader chosen in Settings), its hint (the guess, the
 * "or", the kinds, a question's answer, an act's records), and Enter, which does what the hint says.
 */
export class CaptureBar {
    private readonly form: HTMLFormElement;
    private readonly input: HTMLInputElement;
    private readonly hint: HTMLElement;
    /** The journey in view; lines are kept in it unless another is chosen (`chosenTarget`, null for none). */
    private target: CaptureTarget | undefined;
    private chosenTarget: CaptureTarget | null | undefined;
    private forcedKind: CaptureKind | undefined;
    /** The lines you corrected, by shape, with *Learn from my corrections* on: read again as you kept them. */
    private remembered: ReadonlyMap<string, CaptureKind> | undefined;
    private rememberedVersion: string | undefined;
    private learningRead = 0;
    /** The last answer to a question in the bar, for the words and journey it was asked about. */
    private answered: { readonly key: string; readonly answer: Answer | undefined } | undefined;
    private readonly habits = new Map<string, readonly string[]>();
    /** The journey's records by name, read each time the bar opens, and their index for the reader. */
    private readonly kept = new Map<string, readonly Kept[]>();
    /** Your things with their groups: the examples new things are grouped by. */
    private examples: readonly { readonly name: string; readonly category?: string }[] = [];
    /** The groups lines worked out, for your things as they were, and the one last shown; and the pending one. */
    private grouped: { examples: readonly unknown[]; lines: Map<string, string | undefined>; shown: string | undefined } = { examples: [], lines: new Map(), shown: undefined };
    private grouping = 0;
    private displayed: { text: string; target: string | undefined; reading: SettledReading } | undefined;
    /** The hint's next reading, waiting for a pause in typing, and when the typing it waits on began. */
    private pending = 0;
    private typingSince: number | undefined;
    /** Painting after a real pause: a new thing's group is worked out straight after, not a beat later still. */
    private paused = false;
    /** The kind whose chip was last scrolled into view. */
    private inView: CaptureKind | undefined;
    /** Their names, made once as they arrive, so the reader's knowledge of them is made once too. */
    private exampleNames: readonly string[] = [];
    private indexed: { readonly key: string; readonly kept: readonly Kept[]; readonly meaning: Meaning | undefined; readonly index: RecordsIndex } | undefined;
    private meaning: Meaning | undefined;
    /** An act on something kept ("packed charger"), the records it could mean, and the one picked. */
    private acting: { readonly key: string; readonly act: Act; candidates?: readonly ActCandidate[]; picked?: number } | undefined;
    /** The other reading, once tapped: it holds while the words stay the same. */
    private chosenReading: { readonly text: string; readonly intent: CaptureIntent } | undefined;
    private afterCapture: (() => Promise<void>) | undefined;
    private trips: CaptureTarget[] = [];

    constructor(private readonly deps: AppDependencies, private readonly host: CaptureHost, root: HTMLElement) {
        this.form = root.querySelector<HTMLFormElement>("[data-capture]")!;
        this.input = root.querySelector<HTMLInputElement>("[data-capture-input]")!;
        this.hint = root.querySelector<HTMLElement>("[data-capture-hint]")!;
        this.bind();
        this.deps.corrections.onChange(() => {
            // Erasure also invalidates derived learning immediately, including in another tab.
            this.chosenReading = undefined;
            this.learnCorrections();
            this.paintHint();
        });
        window.addEventListener(PREFERENCES_EVENT, () => {
            this.chosenReading = undefined;
            this.grouping++;
            this.grouped.lines.clear();
            this.learnCorrections();
            this.paintHint();
        });
    }

    /** The journey now in view: what the bar keeps lines in, until another is chosen. */
    setTarget(target: CaptureTarget | undefined): void {
        this.target = target;
        this.chosenTarget = undefined;
        this.paintHint();
    }

    focus(): void {
        this.input.focus();
    }

    /** Words put in the bar by a screen ("add to this plan"), and what to do once they are saved. */
    prefill(text: string, onSaved?: () => Promise<void>): void {
        this.afterCapture = onSaved;
        this.input.value = text;
        this.input.focus();
        this.paintHint();
    }

    private activeTarget(): CaptureTarget | undefined {
        return this.chosenTarget === null ? undefined : this.chosenTarget ?? this.target;
    }

    private captureContext(): CaptureContext & { readonly records?: RecordsIndex; readonly meaning?: Meaning; readonly things?: readonly string[] } {
        const target = this.activeTarget();
        const records = target ? this.recordsIndex(target.id) : undefined;
        return {
            now: new Date(), timeZone: target?.timeZone ?? Temporal.systemTimeZone(),
            ...(target ? { habits: this.habits.get(target.id) ?? [] } : { noJourney: true }),
            ...(records ? { records } : {}),
            ...(this.meaning ? { meaning: this.meaning } : {}),
            ...(this.exampleNames.length ? { things: this.exampleNames } : {}),
            ...(this.remembered && learningChoice() ? { remembered: this.remembered } : {}),
        };
    }

    /** The journey's records, indexed once for as long as they and the word meanings stay the same. */
    private recordsIndex(tripId: string): RecordsIndex | undefined {
        const kept = this.kept.get(tripId);
        if (!kept) return undefined;
        if (this.indexed?.key !== tripId || this.indexed.kept !== kept || this.indexed.meaning !== this.meaning) {
            this.indexed = { key: tripId, kept, meaning: this.meaning, index: indexRecords(kept, this.meaning) };
        }
        return this.indexed.index;
    }

    /** The journey's records and the word meanings, for the reader, indexed as they arrive. Read again each time the bar opens. */
    private learnRecords(): void {
        const target = this.activeTarget();
        void loadMeaning().then((meaning) => {
            if (!meaning || this.meaning) return;
            this.meaning = meaning;
            this.deps.grouping.configure({ meaning });
            // Indexed now, not on the next keystroke.
            const current = this.activeTarget();
            if (current) this.recordsIndex(current.id);
            if (this.input.value.trim()) this.paintHint();
        });
        this.learnCorrections();
        // Your things and their groups, so the hint shows where new things will go, as saving them will.
        void this.deps.library.examples().then((items) => {
            this.examples = items;
            this.exampleNames = items.map((item) => item.name);
            if (this.input.value.trim()) this.paintHint();
        }, () => undefined);
        if (!target) return;
        void this.deps.acts.kept(target.id).then((kept) => {
            this.kept.set(target.id, kept);
            this.recordsIndex(target.id);
            if (this.input.value.trim()) this.paintHint();
        }, () => undefined);
    }

    /** The habits of the journey in view, so "did yoga" can be that habit kept. Read again each time the bar opens. */
    private learnHabits(): void {
        const target = this.activeTarget();
        if (!target) return;
        void this.deps.goalsHabits.catalog(target.id).then((catalog) => {
            const titles = catalog.habits.map((habit) => habit.title);
            const before = this.habits.get(target.id) ?? [];
            this.habits.set(target.id, titles);
            if (titles.join("\n") !== before.join("\n") && this.input.value.trim()) this.paintHint();
        }, () => undefined);
    }

    /** Your corrections, read again each time the bar opens, with *Learn from my corrections* on. */
    private learnCorrections(): void {
        const read = ++this.learningRead;
        this.remembered = undefined;
        this.rememberedVersion = undefined;
        if (!learningChoice()) { this.remembered = undefined; this.rememberedVersion = undefined; return; }
        void this.deps.corrections.list().then(async (corrections) => {
            const bytes = new TextEncoder().encode(JSON.stringify(corrections.map(({ id, text, kind, guessed }) => ({ id, text, kind, guessed }))));
            const digest = await crypto.subtle.digest("SHA-256", bytes);
            if (!learningChoice() || read !== this.learningRead) return;
            this.rememberedVersion = [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, "0")).join("");
            this.remembered = rememberCorrections(corrections);
            if (this.input.value.trim()) this.paintHint();
        }).catch(() => undefined);
    }

    /** The line in the bar, read once by the engine chosen in Settings: the screen only shows what it says. */
    private reading(text: string = this.input.value, chosenByYou = true): LineReading {
        const engine = READER_ENGINES[readerChoice()] ?? latticeEngine;
        const chosen = chosenByYou && this.chosenReading?.text === text ? this.chosenReading.intent : undefined;
        return engine.read(text, { ...this.captureContext(), journeys: this.trips, inJourney: Boolean(this.activeTarget()) }, {
            ...(chosenByYou && this.forcedKind ? { kind: this.forcedKind } : {}),
            ...(chosen ? { chosen } : {}),
        });
    }

    private evidence(selected: unknown, action: ReadingEvidence["action"], previous?: unknown, offered: readonly string[] = [], picked: readonly string[] = []): ReadingEvidence | undefined {
        if (!learningChoice()) return undefined;
        const target = this.activeTarget();
        return captureEvidence(this.input.value, readerChoice(), { ...this.captureContext(), journeys: this.trips, inJourney: Boolean(target) }, selected,
            { action, displayed: { reading: this.displayed?.text === this.input.value && this.displayed.target === target?.id ? this.displayed.reading : { as: "not-displayed" }, kinds: CAPTURE_KINDS, ...(this.forcedKind ? { forcedKind: this.forcedKind } : {}), ...(this.acting?.candidates ? { records: this.acting.candidates } : {}) }, ...(this.rememberedVersion ? { correctionsVersion: this.rememberedVersion } : {}), screen: this.host.onJourneyPage() ? "journey" : "home", ...(target ? { journey: target.id } : {}), ...(previous ? { previous } : {}), offered, picked });
    }

    /** The reading, settled against the records it may name; finding them starts here if it hasn't. */
    private settled(reading: LineReading): SettledReading {
        if (reading.as !== "act") return settle(reading);
        const key = this.actKey(reading.targets);
        if (this.acting?.key !== key) {
            this.acting = { key, act: reading.act };
            void this.candidatesFor(key, reading.act, reading.targets).then(() => { if (this.acting?.key === key) this.paintHint(); });
        }
        return settle(reading, this.acting?.candidates, this.acting?.picked);
    }

    /** An act's records are found once per line, journey and the records the reader chose (which arrive with the journey's records). */
    private actKey(targets?: readonly string[]): string {
        return `${this.activeTarget()?.id ?? ""}|${this.input.value}|${targets?.join(",") ?? ""}`;
    }

    /** The journey a question is about: the one named in it ("in Goa"), else the one in view. */
    private askedAbout(ask: Ask): CaptureTarget | undefined {
        const named = ask.kind === "go" ? undefined : ask.tripId;
        return named ? this.trips.find((trip) => trip.id === named) : this.activeTarget();
    }

    private askView(ask: Ask): AskView {
        if (ask.kind === "go") return goView(ask, this.trips.find((trip) => trip.id === (ask.tripId ?? this.activeTarget()?.id))?.name);
        const target = this.askedAbout(ask);
        if (!target) return ASK_WITHOUT_JOURNEY;
        const key = `${target.id}|${this.input.value}`;
        if (this.answered?.key !== key) {
            void this.deps.journeys.answer(ask, target.id).then((answer) => {
                this.answered = { key, answer };
                if (`${this.askedAbout(ask)?.id}|${this.input.value}` === key) this.paintHint();
            }, () => undefined);
            return ASK_LOADING;
        }
        return this.answered.answer ? answerView(this.answered.answer, Temporal.dateInTimeZone(new Date(), target.timeZone ?? Temporal.systemTimeZone())) : ASK_WITHOUT_JOURNEY;
    }

    /** The records an act could mean, found once per line and journey. */
    private async candidatesFor(key: string, act: Act, targets?: readonly string[]): Promise<readonly ActCandidate[]> {
        if (this.acting?.key === key && this.acting.candidates) return this.acting.candidates;
        const target = this.activeTarget();
        const candidates = target ? await this.deps.acts.candidates(act, target.id, undefined, targets).catch(() => []) : [];
        if (this.acting?.key !== key) this.acting = { key, act };
        this.acting.candidates = candidates;
        return candidates;
    }

    private async applyAct(candidate: ActCandidate): Promise<void> {
        const target = this.activeTarget();
        if (!target) return;
        try {
            const offered = this.acting?.candidates?.map((row) => row.id) ?? [candidate.id];
            const evidence = this.evidence(candidate, offered.length > 1 ? "changed-record" : "kept", undefined, offered, [candidate.id]);
            const prepared = evidence ? await this.deps.corrections.prepare(evidence) : undefined;
            const outcome = await this.deps.acts.apply(candidate, target.id, new Date(), { ...(prepared ? { prepared } : {}), engine: readerChoice() });
            haptic([6, 30, 10]);
            this.learnRecords();
            this.closeCapture();
            this.input.blur();
            toast(outcome.label, {
                label: "Undo",
                run: async () => {
                    await outcome.undo();
                    this.host.changed();
                    await this.host.refresh();
                },
            }, "good");
            this.host.changed();
            await this.host.refresh();
        }
        catch (error) {
            toast(errorMessage(error), undefined, "bad");
        }
    }

    /** Enter on a question or jump goes where it lives; nothing is saved. */
    private go(ask: Ask): void {
        const where = whereTo(ask, this.askedAbout(ask)?.id);
        if (!where) { this.input.focus(); return; }
        if (where.chapter) {
            try { sessionStorage.setItem(FOCUS_CHAPTER_KEY, where.chapter); }
            catch { /* The journey simply opens at the top. */ }
        }
        haptic(4);
        this.closeCapture();
        this.input.blur();
        this.deps.router.go(where.hash);
    }

    /**
     * Where new things will go, as saving them will put them: each thing's group, a "?" on those it
     * isn't sure of; things already kept keep their own group. Nothing when grouping is off.
     */
    private groupsLine(intent: CaptureIntent): string | undefined {
        const drafts: readonly { readonly name: string; readonly category?: string }[] = intent.items ?? [{ name: intent.text, ...(intent.category ? { category: intent.category } : {}) }];
        const key = drafts.map((draft) => `${draft.name}\u0000${draft.category ?? ""}`).join("\u0001");
        if (this.grouped.examples !== this.examples) this.grouped = { examples: this.examples, lines: new Map(), shown: undefined };
        const { lines } = this.grouped;
        if (lines.has(key)) return (this.grouped.shown = lines.get(key));
        // A name not grouped before is grouped once typing pauses, in a task of its own: placing it means weighing it
        // against every example. After the pause the hint waited for, that is straight after it, not a beat later
        // still. Until then the line shows where things last went.
        window.clearTimeout(this.grouping);
        this.grouping = window.setTimeout(() => {
            if (lines.size > 500) lines.clear();
            lines.set(key, this.groupsOf(drafts));
            if (this.input.value.trim()) this.paintHint();
        }, this.paused ? 0 : PAUSE_MS);
        return this.grouped.shown;
    }

    /** Where each of these things goes, as one line of groups. */
    private groupsOf(drafts: readonly { readonly name: string; readonly category?: string }[]): string | undefined {
        const names = drafts.map((draft) => draft.name);
        const automatic = this.deps.grouping.automatic;
        const kept = new Map(this.examples.map((item) => [item.name.toLocaleLowerCase(), item.category] as const));
        const guesses = this.deps.grouping.groupsFor(names, this.examples);
        const groups: string[] = [];
        names.forEach((name, index) => {
            const own = kept.get(name.toLocaleLowerCase());
            const guess = guesses[index];
            const fallback = automatic ? drafts[index]?.category : undefined;
            const group = own?.trim() || (guess ? `${guess.group}${guess.sure ? "" : "?"}` : fallback);
            if (group && !groups.includes(group)) groups.push(group);
        });
        return groups.length ? groups.join(", ") : undefined;
    }

    private describe(intent: CaptureIntent): SafeHtml {
        const target = this.activeTarget();
        const zone = target?.timeZone ?? Temporal.systemTimeZone();
        switch (intent.kind) {
            case "thing": {
                const into = intent.group ? undefined : this.groupsLine(intent);
                if (intent.items && intent.items.length > 1 || intent.group) {
                    const names = (intent.items ?? []).map((item) => `${item.quantity ? `${item.quantity} ` : ""}${item.name.toLocaleLowerCase()}${item.maybe ? "?" : ""}`);
                    return html`<strong>${intent.group ?? `${names.length} things`}</strong><small>${names.join(", ")}</small>${into ? html`<small class="capture-hint__groups">into ${into}</small>` : ""}`;
                }
                return html`<strong>${intent.text}</strong>${intent.maybe ? html`<small>maybe</small>` : ""}${intent.note ? html`<small>${intent.note}</small>` : ""}${intent.quantity ? ` × ${intent.quantity}` : ""}${into ? html`<small class="capture-hint__groups">${into}</small>` : ""}`;
            }
            case "expense":
                if (intent.budget) return html`<strong>${new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(intent.amount ?? 0)}</strong><small>for the whole journey</small>`;
                if (intent.planned) {
                    const today = Temporal.dateInTimeZone(new Date(), zone);
                    return html`<strong>${intent.text}</strong>${intent.amount !== undefined ? html`<small>${new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(intent.amount)}</small>` : ""}${intent.when ? html`<small>by ${dayName(intent.when.slice(0, 10), today)}</small>` : ""}`;
                }
                return html`<strong>${intent.amount !== undefined ? new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(intent.amount) : "?"}</strong> ${intent.text}${intent.category ? html`<small>${intent.category}</small>` : ""}${intent.when ? html`<small>${dayName(intent.when.slice(0, 10), Temporal.dateInTimeZone(new Date(), zone))}</small>` : ""}`;
            case "event":
            case "task": {
                if (!intent.when) return html`<strong>${intent.text}</strong>${intent.kind === "event" ? html`<small>add a time, e.g. “8pm”</small>` : ""}`;
                const [date = "", time = "12:00"] = intent.when.split("T");
                const [hour = 12, minute = 0] = time.split(":").map(Number);
                const today = Temporal.dateInTimeZone(new Date(), zone);
                return html`<strong>${intent.text}</strong><small>${dayName(date, today)}${intent.until ? ` – ${dayName(intent.until, today)}` : ""}${intent.hasTime ? ` · ${localClock(hour, minute)}` : intent.kind === "event" && !intent.until ? " · all day" : ""}</small>${intent.remind ? html`<small>reminder ${reminderWords(intent.remind)} before</small>` : ""}`;
            }
            case "note":
                return html`<strong>${intent.text.length > 48 ? `${intent.text.slice(0, 48)}…` : intent.text}</strong>`;
            case "rhythm":
                if (intent.checkIn) return html`<strong>${intent.text}</strong><small>${dayName(intent.when ?? Temporal.dateInTimeZone(new Date(), zone), Temporal.dateInTimeZone(new Date(), zone))}</small>`;
                return html`<strong>${intent.text}</strong>${intent.cadence && intent.cadence !== "flexible" ? html`<small>${intent.cadence}</small>` : html`<small>for this journey</small>`}`;
            case "journey":
                return html`<strong>${intent.text}</strong><small>${intent.when ? dateRange(intent.when, intent.until ?? intent.when) : "from today · add its days, e.g. “12-18 oct”"}</small>`;
            case "document":
                return html`<strong>${intent.text}</strong>${intent.reference ? html`<small>${intent.reference}</small>` : ""}${intent.expires ? html`<small>expires ${intent.expires}</small>` : ""}`;
            case "person": {
                if (intent.visited) return html`<strong>${intent.place ?? intent.text}</strong>${intent.when ? html`<small>${dayName(intent.when.slice(0, 10), Temporal.dateInTimeZone(new Date(), zone))}</small>` : ""}`;
                const names = (intent.names ?? [intent.text]).join(" and ");
                if (intent.contactOnly) return html`<strong>${names}</strong><small>${[intent.phone, intent.email].filter(Boolean).join(" · ")}</small>${intent.detail ? html`<small>${intent.detail}</small>` : ""}`;
                if (!intent.expected) return html`<strong>${names}</strong>${intent.when ? html`<small>${dayName(intent.when.slice(0, 10), Temporal.dateInTimeZone(new Date(), zone))}</small>` : ""}${intent.place ? html`<small>at ${intent.place}</small>` : ""}${intent.detail ? html`<small>${intent.detail}</small>` : ""}`;
                const today = Temporal.dateInTimeZone(new Date(), zone);
                const [date = "", time = "00:00"] = (intent.when ?? "").split("T");
                const [hour = 0, minute = 0] = time.split(":").map(Number);
                return html`<strong>${names}</strong>${date ? html`<small>${dayName(date, today)}${intent.until ? ` – ${dayName(intent.until, today)}` : ""}${intent.hasTime ? ` · ${localClock(hour, minute)}` : ""}</small>` : ""}${intent.place ? html`<small>at ${intent.place}</small>` : ""}${intent.remind ? html`<small>reminder ${reminderWords(intent.remind)} before</small>` : ""}`;
            }
        }
    }

    private destination(intent: CaptureIntent | undefined): string {
        if (intent?.kind === "journey") return "Journeys";
        const target = this.activeTarget();
        if (intent?.kind === "document" && (!target || ["passport", "insurance", "permit"].includes(intent.documentKind ?? ""))) return "Documents";
        if (target) return target.name;
        return intent?.kind === "thing" ? "Your things" : "Inbox";
    }

    /** The hint after a pause in typing (or, in a long run of it, every few beats). */
    private paintSoon(): void {
        const now = performance.now();
        this.typingSince ??= now;
        window.clearTimeout(this.pending);
        const longest = this.typingSince + LONGEST_WAIT_MS - now;
        const paused = PAUSE_MS <= longest;
        this.pending = window.setTimeout(() => {
            this.paused = paused;
            try { this.paintHint(); }
            finally { this.paused = false; }
        }, Math.max(0, Math.min(PAUSE_MS, longest)));
    }

    private paintHint(): void {
        // Painted now: nothing waits any more.
        window.clearTimeout(this.pending);
        this.typingSince = undefined;
        if (!this.hint) return;
        const focused = document.activeElement === this.input;
        this.paintPlus(focused || Boolean(this.input.value));
        const settled = this.settled(this.reading());
        this.displayed = { text: this.input.value, target: this.activeTarget()?.id, reading: settled };
        if (settled.as === "ask") {
            const { ask } = settled;
            const view = this.askView(ask);
            morph(this.hint, html`
                <div class="capture-hint__guess" data-kind="ask" data-ask="${ask.kind}">
                    <span class="capture-hint__icon">${icon(view.icon)}</span>
                    <span class="capture-hint__what"><span class="capture-hint__kind">${view.label}</span>${view.body}</span>
                    ${ask.kind !== "go" && (ask.tripId || this.trips.length > 1) ? html`<button class="capture-hint__to" type="button" data-act="target" aria-label="Ask about another journey">${icon("route", "icon icon--xs")} ${this.askedAbout(ask)?.name ?? this.destination(undefined)}</button>` : ""}
                </div>
                <div class="capture-hint__kinds" role="radiogroup" aria-label="Keep it instead as">
                    ${CAPTURE_KINDS.map((option) => html`<button class="chip chip--kind" type="button" role="radio" aria-checked="false" data-act="kind" data-kind="${option}">${KIND_WORDS[option].label}</button>`)}
                </div>`);
            this.hint.hidden = false;
            return;
        }
        if (settled.as === "act") {
            const { candidates, chosen, act } = settled;
            const target = this.activeTarget();
            const view = chosen ? actView(chosen, todayIn(target?.timeZone)) : undefined;
            morph(this.hint, html`
                <div class="capture-hint__guess" data-kind="act" data-act-verb="${act.verb}">
                    <span class="capture-hint__icon">${icon(view?.icon ?? "edit")}</span>
                    <span class="capture-hint__what">${view ? html`<span class="capture-hint__kind">${view.label}</span>${view.body}` : html`<span class="capture-hint__kind">Which one?</span><strong>${String(candidates.length)} of yours match</strong>`}</span>
                    <button class="capture-hint__to" type="button" data-act="target" aria-label="Change which journey">${icon("route", "icon icon--xs")} ${this.destination(undefined)}</button>
                </div>
                ${chosen ? "" : pickList(candidates, MOST_CANDIDATES)}
                <div class="capture-hint__kinds" role="radiogroup" aria-label="Keep it instead as">
                    ${CAPTURE_KINDS.map((option) => html`<button class="chip chip--kind" type="button" role="radio" aria-checked="false" data-act="kind" data-kind="${option}">${KIND_WORDS[option].label}</button>`)}
                </div>`);
            this.hint.hidden = false;
            return;
        }
        const intent = settled.as === "keep" ? settled.intent : undefined;
        if (!focused && !intent) {
            this.hint.hidden = true;
            return;
        }
        this.hint.hidden = false;
        if (!intent) {
            morph(this.hint, html`<p class="capture-hint__examples">Try ${EXAMPLES.map((example, index) => html`${index ? " · " : ""}<button type="button" class="link" data-act="example" data-text="${example}">${example}</button>`)} · <a class="link" href="#/guide" data-guide="capture">more</a></p>
                ${this.target || this.trips.length ? html`<button class="capture-hint__to" type="button" data-act="target">${icon("route", "icon icon--xs")} ${this.destination(undefined)}</button>` : ""}`);
            return;
        }
        const base = KIND_WORDS[intent.kind];
        const named = intent.budget ? { ...base, label: "Budget" }
            : intent.checkIn ? { ...base, label: "Kept" }
            : intent.visited ? { ...base, label: "Visited" }
            : intent.planned ? { ...base, label: "To pay" }
            : intent.beforeTrip ? { ...base, label: "Before you go" }
            : intent.acquired ? { ...base, label: "Bought here" }
            : intent.toGet || intent.items?.some((item) => item.toGet) ? { ...base, label: "To get" }
            : intent.kind === "rhythm" ? { ...base, label: intent.cadence && intent.cadence !== "flexible" ? "Habit" : "Intention" }
            : intent.kind === "person" ? { ...base, label: intent.contactOnly ? "Contact" : intent.expected ? "To meet" : "Met" }
            : base;
        // When the reader isn't sure of the kind, the preview asks rather than states it: "Plan?".
        const kind = intent.unsure ? { ...named, label: `${named.label}?` } : named;
        // A line that could as well mean something else ("dinner 8") says so, one tap from it.
        const other = this.forcedKind ? undefined : intent.alternative;
        morph(this.hint, html`
            <div class="capture-hint__guess" data-kind="${intent.kind}">
                <span class="capture-hint__icon">${icon(kind.icon)}</span>
                <span class="capture-hint__what"><span class="capture-hint__kind">${kind.label}</span>${this.describe(intent)}</span>
                <button class="capture-hint__to" type="button" data-act="target" aria-label="Change where this goes">${icon("route", "icon icon--xs")} ${this.destination(intent)}</button>
            </div>
            ${other ? html`<button class="capture-hint__or" type="button" data-act="reading" data-kind="${other.kind}"><span class="capture-hint__or-word">${other.kind === intent.kind ? "or" : `or ${KIND_WORDS[other.kind].label.toLocaleLowerCase()}`}</span>${this.describe(other)}</button>` : ""}
            <div class="capture-hint__kinds" role="radiogroup" aria-label="Save as">
                ${CAPTURE_KINDS.map((option) => html`<button class="chip chip--kind ${option === intent.kind ? "is-on" : ""}" type="button" role="radio" aria-checked="${option === intent.kind ? "true" : "false"}" data-act="kind" data-kind="${option}">${KIND_WORDS[option].label}</button>`)}
            </div>`);
        // The row scrolls sideways; the guess is always in view. Looked at only when the guess changes, and in the next
        // frame, when the page is laid out anyway: reading a place now would make the browser lay it out at every keystroke.
        if (this.inView !== intent.kind) {
            this.inView = intent.kind;
            requestAnimationFrame(() => {
                const chosen = this.hint.querySelector<HTMLElement>(".chip--kind.is-on");
                const row = chosen?.parentElement;
                if (chosen && row && (chosen.offsetLeft < row.scrollLeft || chosen.offsetLeft + chosen.offsetWidth > row.scrollLeft + row.clientWidth)) {
                    row.scrollTo({ left: chosen.offsetLeft - 12, behavior: reducedMotion() ? "auto" : "smooth" });
                }
            });
        }
    }

    /** The + opens the bar; while it's open the + turns into ×, to clear and close. */
    private paintPlus(open: boolean): void {
        const plus = this.form.querySelector<HTMLButtonElement>("[data-act=\"plus\"]");
        const form = this.form;
        if (!plus) return;
        form.classList.toggle("is-open", open);
        plus.setAttribute("aria-label", open ? "Clear and close" : "Add something");
    }

    private closeCapture(): void {
        this.acting = undefined;
        this.input.value = "";
        this.forcedKind = undefined;
        this.chosenReading = undefined;
        this.afterCapture = undefined;
        this.chosenTarget = undefined;
        this.input.blur();
        delete document.documentElement.dataset.capturing;
        this.paintHint();
    }

    private async cycleTarget(): Promise<void> {
        const catalog = await this.deps.trips.catalog("all");
        this.trips = catalog.items;
        const options: Array<CaptureTarget | null> = [...this.trips, null];
        const current = this.activeTarget();
        const index = options.findIndex((option) => (option?.id ?? null) === (current?.id ?? null));
        this.chosenTarget = options[(index + 1) % options.length] ?? null;
        haptic(4);
        this.paintHint();
    }

    private bind(): void {
        const form = this.form;
        this.input.addEventListener("input", () => {
            // An empty line clears at once; words wait for a pause.
            if (!this.input.value.trim()) { this.forcedKind = undefined; this.paintHint(); }
            else this.paintSoon();
        });
        // The bar is one line. A list pasted from notes would have its breaks dropped and its lines run
        // together ("…3 shirtsToiletries"), so each break becomes a comma: one line, its things apart.
        this.input.addEventListener("paste", (event) => {
            const pasted = event.clipboardData?.getData("text/plain") ?? "";
            if (!/[\r\n]/.test(pasted)) return;
            event.preventDefault();
            const lines = pasted.split(/\r?\n/).map((line) => line.replace(/^\s*[-*•]\s+/, "").trim()).filter(Boolean);
            const start = this.input.selectionStart ?? this.input.value.length;
            const end = this.input.selectionEnd ?? start;
            const text = lines.join(", ");
            this.input.value = `${this.input.value.slice(0, start)}${text}${this.input.value.slice(end)}`.slice(0, this.input.maxLength > 0 ? this.input.maxLength : undefined);
            this.input.setSelectionRange(start + text.length, start + text.length);
            this.input.dispatchEvent(new Event("input"));
        });
        this.input.addEventListener("focus", () => { document.documentElement.dataset.capturing = ""; this.answered = undefined; this.acting = undefined; this.learnHabits(); this.learnRecords(); this.paintHint(); });
        this.input.addEventListener("blur", () => {
            window.setTimeout(() => {
                if (this.hint.contains(document.activeElement) || document.activeElement === this.input) return;
                delete document.documentElement.dataset.capturing;
                this.paintHint();
            }, 120);
        });
        this.input.addEventListener("keydown", (event) => {
            if (event.key === "Escape") this.closeCapture();
        });
        // Keep focus in the input when tapping hint buttons.
        this.hint.addEventListener("pointerdown", (event) => { if (closestAction(event)) event.preventDefault(); });
        this.hint.addEventListener("click", (event) => {
            const action = closestAction(event);
            if (!action) return;
            if (action.dataset.act === "kind") { this.forcedKind = action.dataset.kind as CaptureKind; this.chosenReading = undefined; haptic(4); this.paintHint(); }
            if (action.dataset.act === "pick" && this.acting) {
                this.acting.picked = Number(action.dataset.index);
                haptic(4);
                this.paintHint();
            }
            if (action.dataset.act === "reading") {
                const settled = this.settled(this.reading());
                const other = settled.as === "keep" ? settled.intent.alternative : undefined;
                if (other) this.chosenReading = { text: this.input.value, intent: other };
                haptic(4);
                this.paintHint();
            }
            if (action.dataset.act === "example") { this.input.value = action.dataset.text ?? ""; this.paintHint(); }
            if (action.dataset.act === "target") void this.cycleTarget();
            this.input.focus();
        });
        form.addEventListener("submit", (event) => {
            event.preventDefault();
            void this.save();
        });
        const plus = form.querySelector<HTMLButtonElement>("[data-act=\"plus\"]")!;
        // Keep the field focused while the × is pressed, so one tap clears and closes.
        plus.addEventListener("pointerdown", (event) => { if (form.classList.contains("is-open")) event.preventDefault(); });
        plus.addEventListener("click", () => {
            haptic(4);
            if (form.classList.contains("is-open")) this.closeCapture();
            else this.input.focus();
        });
        // The whole pill opens the field, not only the words in it.
        form.addEventListener("click", (event) => {
            if (event.target === form) this.input.focus();
        });
    }

    private async save(): Promise<void> {
        const reading = this.reading();
        // Enter decides exactly as the preview does: the same reading, settled the same way.
        const candidates = reading.as === "act" ? await this.candidatesFor(this.actKey(reading.targets), reading.act, reading.targets) : undefined;
        const settled = settle(reading, candidates, this.acting?.picked);
        if (settled.as === "ask") { this.go(settled.ask); return; }
        if (settled.as === "act") {
            if (settled.chosen) await this.applyAct(settled.chosen);
            // Several match and none is picked yet: the list waits for a tap.
            else { this.paintHint(); this.input.focus(); }
            return;
        }
        const intent = settled.as === "keep" ? settled.intent : undefined;
        if (!intent) { this.input.focus(); return; }
        const original = this.input.value;
        const target = this.activeTarget();
        // Kept as another kind than the bar guessed (a chip, the "or"): a correction, to learn from if you let it.
        const own = learningChoice() ? settle(this.reading(original, false)) : undefined;
        const guessed = own?.as === "keep" ? own.intent.kind : undefined;
        try {
            const evidence = this.evidence(intent, guessed && guessed !== intent.kind ? "changed-kind" : this.chosenReading ? "changed-reading" : "kept", own?.as === "keep" ? own.intent : undefined, intent.links?.map((row) => row.id));
            const prepared = evidence ? await this.deps.corrections.prepare(evidence) : undefined;
            const outcome = await this.deps.capture.save(intent, target?.id, original, new Date(), { ...(prepared ? { prepared } : {}), engine: readerChoice() });
            haptic([6, 30, 10]);
            this.learnRecords();
            // Clear what was sent, but never words typed since.
            if (this.input.value === original) {
                this.input.value = "";
                this.forcedKind = undefined;
                this.chosenReading = undefined;
            }
            this.paintHint();
            const after = this.afterCapture;
            this.afterCapture = undefined;
            await after?.();
            toast(outcome.label, outcome.tripId && !this.host.onJourneyPage()
                ? { label: "Open", run: () => this.deps.router.go(Routes.trip(outcome.tripId ?? "")) }
                : outcome.undo ? { label: "Undo", run: async () => { await outcome.undo!(); this.host.changed(); await this.host.refresh(); } } : undefined, "good");
            this.host.changed();
            await this.host.refresh();
        }
        catch (error) {
            if (error instanceof CaptureLinkChoice) {
                openSheet({ title: "Which one?", body: html`<p>${error.message}</p>${error.choices.map((choice, index) => html`<button class="btn btn--quiet" type="button" data-pick="${index}">${choice.name} · ${choice.kind}</button>`)}`,
                    onAction: async (button) => {
                        const choice = error.choices[Number(button.dataset.pick)];
                        if (!choice || this.input.value !== original) return false;
                        const links = intent.links!.map((link, index) => index === error.index ? { ...link, ...choice, picked: true } : link);
                        this.chosenReading = { text: original, intent: { ...intent, links } };
                        this.paintHint(); this.input.focus();
                        return true;
                    } });
                return;
            }
            toast(errorMessage(error), undefined, "bad");
        }
    }
}

/** "30 min", "1 h", "1 h 30 min". */
function reminderWords(minutes: number): string {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return [hours ? `${hours} h` : "", rest ? `${rest} min` : ""].filter(Boolean).join(" ");
}

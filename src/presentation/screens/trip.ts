import {
  Routes,
  THINGS_MODES,
  Temporal,
  captureAs,
  parseThingsLine,
  toggleThing,
  type JourneyModel,
  type ThingDraft,
  type ThingsGroup,
  type PackingEntry,
  type ShelfTrip,
  type ThingsMode,
  type TimelineEntry,
  type TimelineGroup,
} from "../../application";
import type { HabitId, ItemId, ItineraryEventId, PayableId, TripId, TripItemId, WorkItemId } from "../../domain";
import type { Screen, ScreenContext } from "../contracts";
import { closestAction, errorMessage, formValue, haptic, html, morph, reducedMotion, type SafeHtml } from "../dom";
import { clock, dayName, money, plural, until } from "../format";
import { icon, type IconName } from "../icons";
import { tripHue } from "../sky";
import { emptyNote, openSheet, progressRing, toast } from "../ui";
import { hero } from "../views/hero";
import { openItemSheet } from "../views/item-sheet";
import { openLibrarySheet } from "../views/library-sheet";
import { openMoneySheet } from "../views/money-sheet";
import { openEventSheet, openPayableSheet, openPrepSheet, openTaskSheet } from "../views/plan-sheets";
import { openSweep } from "../views/sweep";
import { openTripEditor } from "../views/trip-editor";

const MODES: ReadonlyArray<{ readonly mode: ThingsMode; readonly label: string }> = [
    { mode: "pack", label: "Pack" },
    { mode: "away", label: "Away" },
    { mode: "return", label: "Return" },
    { mode: "home", label: "Home" },
];

const MODE_COPY: Readonly<Record<ThingsMode, { title: string; doneLabel: string; progress: (done: number, total: number) => string; empty: string }>> = {
    pack: { title: "To pack", doneLabel: "Packed", progress: (done, total) => `${done} of ${total} packed`, empty: "Everything is packed." },
    away: { title: "With you", doneLabel: "With you", progress: (done, total) => `${done} of ${total} with you`, empty: "Everything you packed is with you." },
    return: { title: "Pack for home", doneLabel: "Packed for home", progress: (done, total) => `${done} of ${total} packed for home`, empty: "Everything is packed for home." },
    home: { title: "Unpack", doneLabel: "Home", progress: (done, total) => `${done} of ${total} home`, empty: "Everything made it home." },
};

export class TripScreen implements Screen {
    private root: HTMLElement | null = null;
    private journey: JourneyModel | undefined;
    private mode: ThingsMode | undefined;
    private sources: ShelfTrip[] = [];
    private missing = false;
    /** Groups the traveller folded or unfolded by hand; otherwise finished groups fold themselves. */
    private folded = new Map<string, boolean>();
    /** The group whose "add" line is open, or "" for a new group. */
    private adding: string | undefined;
    /** A group named but not filled yet. */
    private draftGroup: string | undefined;

    constructor(private readonly context: ScreenContext, private readonly tripId: TripId) {}

    async mount(root: HTMLElement): Promise<void> {
        this.root = root;
        root.addEventListener("click", (event) => { void this.onClick(event); });
        root.addEventListener("submit", (event) => {
            event.preventDefault();
            if (event.target instanceof HTMLFormElement) void this.onAddLine(event.target);
        });
        root.addEventListener("keydown", (event) => {
            if (event.key === "Escape" && event.target instanceof HTMLInputElement && event.target.closest("[data-add-line]")) {
                this.adding = undefined;
                this.draftGroup = undefined;
                this.paint();
            }
        });
        root.addEventListener("contextmenu", (event) => {
            const target = event.target instanceof Element ? event.target : null;
            const row = target?.closest<HTMLElement>("[data-thing]");
            const group = target?.closest<HTMLElement>("[data-group-name]");
            if (row) { event.preventDefault(); this.openThing(row.dataset.thing as TripItemId); }
            else if (group?.dataset.groupName) { event.preventDefault(); this.renameGroup(group.dataset.groupName); }
        });
        await this.refresh();
    }

    async refresh(): Promise<void> {
        const journey = await this.context.deps.journeys.journey(this.tripId, new Date(), this.mode);
        this.journey = journey;
        if (!journey) {
            this.missing = true;
            this.context.setCaptureTarget(undefined);
        }
        else {
            this.mode = journey.things.mode;
            this.context.setCaptureTarget(journey.trip);
            this.sources = journey.packing.entries.length === 0 ? await this.context.deps.journeys.copySources(journey.trip.id) : [];
        }
        this.paint();
    }

    private paint(): void {
        if (!this.root) return;
        if (this.missing || !this.journey) {
            morph(this.root, html`<div class="page">${this.topBar()}${emptyNote("This journey isn't here", "It may have been deleted, or this link came from another browser.")}</div>`);
            return;
        }
        const journey = this.journey;
        morph(this.root, html`
            <div class="page trip" style="--hue:${tripHue(journey.trip.id)}">
                ${this.topBar()}
                ${hero(journey, { size: "full" })}
                ${this.attention(journey)}
                ${this.leaving(journey)}
                ${this.thingsCard(journey)}
                ${this.planCard(journey)}
                ${this.moneyCard(journey)}
                ${this.notesCard(journey)}
                ${this.doorways(journey)}
            </div>`);
        if (this.adding !== undefined) {
            const input = this.root.querySelector<HTMLInputElement>("[data-add-line] input");
            if (input && document.activeElement !== input) {
                input.focus({ preventScroll: true });
                input.scrollIntoView({ block: "nearest", behavior: "smooth" });
            }
        }
    }

    /** A line typed into a group (or a new group): "3 blankets, 2 towels", "trimmer charger?". */
    private async onAddLine(form: HTMLFormElement): Promise<void> {
        const journey = this.journey;
        const input = form.querySelector<HTMLInputElement>("input");
        const text = input?.value.trim() ?? "";
        if (!journey || !input || !text) return;
        const group = form.dataset.group ?? "";
        const line = parseThingsLine(text);
        try {
            if (group === "" && !line) {
                // Just a name: open an empty group to fill.
                const name = text.charAt(0).toLocaleUpperCase() + text.slice(1);
                this.draftGroup = name;
                this.adding = name;
                input.value = "";
                this.paint();
                return;
            }
            const drafts: ThingDraft[] = line?.items ?? [captureAs(text, "thing", { now: new Date(), timeZone: journey.trip.timeZone })].map((intent) => ({
                name: intent.text,
                ...(intent.quantity ? { quantity: intent.quantity } : {}),
                ...(intent.maybe ? { maybe: true } : {}),
                ...(intent.note ? { note: intent.note } : {}),
                ...(intent.category ? { category: intent.category } : {}),
            }));
            const target = group || line?.group || this.draftGroup;
            const result = await this.context.deps.packing.addDrafts(journey.trip.id, drafts, target);
            input.value = "";
            haptic(6);
            if (group === "") {
                this.adding = result.group;
                this.draftGroup = undefined;
            }
            else if (this.draftGroup && group === this.draftGroup) {
                this.draftGroup = undefined;
            }
            if (result.group && this.adding !== undefined && this.adding !== result.group) this.adding = result.group;
            this.context.changed();
            await this.refresh();
        }
        catch (error) {
            toast(errorMessage(error), undefined, "bad");
        }
    }

    private renameGroup(name: string): void {
        openSheet({
            title: `Rename ${name}`,
            className: "sheet--compact",
            body: html`<form class="form"><label class="field"><span class="field__label">Group name</span><input name="name" maxlength="80" value="${name}" autofocus></label>
                <p class="muted small">Renaming changes it on every journey. Use another group's name to merge them.</p>
                <div class="sheet__actions"><button class="btn btn--primary" type="submit">Rename</button></div></form>`,
            onSubmit: async (form) => {
                const next = formValue(form, "name").trim();
                if (!next || next === name) return true;
                try {
                    const result = await this.context.deps.library.renameGroup(name, next);
                    const folded = this.folded.get(name);
                    this.folded.delete(name);
                    if (folded !== undefined) this.folded.set(result.group, folded);
                    this.context.changed();
                    await this.refresh();
                    toast(`Now called ${result.group}`, undefined, "good");
                    return true;
                }
                catch (error) {
                    toast(errorMessage(error), undefined, "bad");
                    return false;
                }
            },
        });
    }

    private topBar(): SafeHtml {
        return html`<nav class="topbar">
            <a class="topbar__back" href="#/">${icon("back")}<span>Journeys</span></a>
            ${this.journey ? html`<button class="icon-btn" type="button" data-act="edit-trip" aria-label="Edit journey">${icon("more")}</button>` : ""}
        </nav>`;
    }

    // ------------------------------------------------------------ belongings

    private thingsCard(journey: JourneyModel): SafeHtml {
        const things = journey.things;
        const copy = MODE_COPY[things.mode];
        const recommended = journey.suggestedMode;
        const essentials = journey.suggestions.filter((suggestion) => suggestion.reason === "essential").length;
        const hasAny = journey.packing.entries.length > 0;
        return html`
            <section class="card things" aria-labelledby="things-title">
                <div class="segmented" role="tablist" aria-label="Moment">
                    ${MODES.map(({ mode, label }) => html`<button class="segmented__item ${mode === things.mode ? "is-on" : ""}" type="button" role="tab" aria-selected="${mode === things.mode ? "true" : "false"}" data-act="mode" data-mode="${mode}">${label}${mode === recommended ? html`<i class="segmented__now" aria-label="now"></i>` : ""}</button>`)}
                </div>
                <header class="card__head">
                    <div>
                        <h2 class="card__title" id="things-title">${copy.title}</h2>
                        <p class="card__sub">${hasAny ? copy.progress(things.done.length, things.total) : "Nothing on the list yet"}${things.toGet.length ? html` · <span class="card__sub-get">${things.toGet.length} to get</span>` : ""}</p>
                    </div>
                    ${hasAny ? progressRing(things.percent, 52, copy.progress(things.done.length, things.total)) : ""}
                </header>
                ${hasAny ? "" : this.quickStart(essentials)}
                ${hasAny && things.pending.length === 0 && things.maybe.length === 0 && things.total > 0 ? html`<p class="things__all-done">${icon("check", "icon icon--sm")} ${copy.empty}</p>` : ""}
                <div class="groups">
                    ${things.groups.map((group) => this.groupBlock(group, things.mode))}
                    ${this.draftGroup && !things.groups.some((group) => group.name.toLowerCase() === this.draftGroup?.toLowerCase()) ? this.groupBlock({ name: this.draftGroup, entries: [], done: 0, total: 0, complete: false }, things.mode) : ""}
                </div>
                ${things.mode === "pack" ? this.newGroupLine() : ""}
                ${things.mode === "pack" && hasAny ? this.suggestions(journey) : ""}
                ${things.aside.length ? html`
                    <details class="fold fold--quiet" data-keep-open>
                        <summary>${things.mode === "pack" ? "Already on the way" : "Stayed at home"} <span class="fold__count">${things.aside.length}</span></summary>
                        <ul class="things__list things__list--aside" role="list">${things.aside.map((entry) => this.thingRow(entry, true, true))}</ul>
                    </details>` : ""}
                ${hasAny ? this.thingsActions(journey) : ""}
            </section>`;
    }

    private groupBlock(group: ThingsGroup, mode: ThingsMode): SafeHtml {
        const doneStates = THINGS_MODES[mode].done;
        const manual = this.folded.get(group.name);
        const folded = manual ?? group.complete;
        const adding = this.adding === group.name;
        const percent = group.total ? group.done / group.total : 0;
        const circumference = 2 * Math.PI * 12;
        const slug = group.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
        return html`<section class="group ${group.complete ? "is-complete" : ""} ${folded && !adding ? "is-folded" : ""}" data-key="group-${slug}" aria-labelledby="group-${slug}">
            <header class="group__head" data-group-name="${group.name}">
                <button class="group__tick" type="button" data-act="group-toggle" data-group="${group.name}" aria-pressed="${group.complete ? "true" : "false"}" aria-label="${group.complete ? `Untick all of ${group.name}` : `Tick all of ${group.name}`}" ${group.total ? "" : "disabled"}>
                    <svg class="group__ring" viewBox="0 0 30 30" aria-hidden="true">
                        <circle class="group__track" cx="15" cy="15" r="12"/>
                        <circle class="group__arc" cx="15" cy="15" r="12" stroke-dasharray="${circumference.toFixed(2)}" stroke-dashoffset="${(circumference * (1 - percent)).toFixed(2)}"/>
                    </svg>
                    ${icon("check", "icon icon--tick")}
                </button>
                <button class="group__name" type="button" id="group-${slug}" data-act="group-fold" data-group="${group.name}" aria-expanded="${folded && !adding ? "false" : "true"}">
                    <span>${group.name}</span>
                    <span class="group__count">${group.total ? `${group.done}/${group.total}` : ""}</span>
                </button>
                <button class="icon-btn icon-btn--sm group__add" type="button" data-act="group-add" data-group="${group.name}" aria-label="Add to ${group.name}">${icon("plus")}</button>
            </header>
            <div class="group__body" ${folded && !adding ? "inert" : ""}>
                <div class="group__inner">
                    <ul class="things__list" role="list">${group.entries.map((entry) => this.thingRow(entry, doneStates.includes(entry.tripItem.state)))}</ul>
                    ${adding ? this.addLine(group.name, group.entries.length ? "More… e.g. walnut, 2 gingers" : "What goes in? e.g. 3 blankets, 2 towels") : ""}
                </div>
            </div>
        </section>`;
    }

    private addLine(group: string, placeholder: string): SafeHtml {
        return html`<form class="add-thing" data-add-line data-group="${group}" autocomplete="off">
            <span class="add-thing__plus" aria-hidden="true">${icon("plus", "icon icon--sm")}</span>
            <input name="line" maxlength="600" placeholder="${placeholder}" aria-label="${group ? `Add to ${group}` : "New group"}" enterkeyhint="done" autofocus>
        </form>`;
    }

    private newGroupLine(): SafeHtml {
        return this.adding === ""
            ? html`<div class="group group--new">${this.addLine("", "Group, then things: Bedding - 3 blankets, 2 towels")}</div>`
            : html`<button class="group-new" type="button" data-act="group-new">${icon("plus", "icon icon--sm")} New group</button>`;
    }

    private thingRow(entry: PackingEntry, done: boolean, inert = false): SafeHtml {
        const maybe = Boolean(entry.tripItem.maybe);
        const meta = [entry.tripItem.quantity > 1 ? `× ${entry.tripItem.quantity}` : "", entry.tripItem.bag ?? "", entry.tripItem.location ? `at ${entry.tripItem.location}` : "", entry.tripItem.notes ?? ""].filter(Boolean).join(" · ");
        const toGet = Boolean(entry.tripItem.toGet) && !done;
        return html`<li class="thing ${done ? "is-done" : ""} ${maybe ? "is-maybe" : ""}" data-key="${entry.tripItem.id}" data-thing="${entry.tripItem.id}">
            <button class="thing__toggle" type="button" ${inert ? "disabled" : ""} data-act="toggle" data-id="${entry.tripItem.id}" aria-pressed="${done ? "true" : "false"}" ${maybe ? html`aria-label="${entry.item.name}, not decided yet. Tap to pack it."` : ""}>
                <span class="tick" aria-hidden="true">${icon("check", "icon icon--tick")}</span>
                <span class="thing__name">${entry.item.name}</span>
                ${maybe ? html`<span class="thing__maybe" aria-hidden="true">maybe</span>` : ""}
                ${toGet ? html`<span class="thing__get">to get</span>` : ""}
                ${meta ? html`<span class="thing__meta">${meta}</span>` : ""}
            </button>
            <button class="icon-btn icon-btn--sm thing__more" type="button" data-act="thing" data-id="${entry.tripItem.id}" aria-label="Details for ${entry.item.name}">${icon("more")}</button>
        </li>`;
    }

    private quickStart(essentials: number): SafeHtml {
        return html`<div class="quickstart">
            <p class="quickstart__lead">Start from what you already know.</p>
            <div class="quickstart__options">
                ${essentials ? html`<button class="option" type="button" data-act="essentials">${icon("starFilled")}<span><strong>Your essentials</strong><small>${plural(essentials, "thing")} you always bring</small></span></button>` : ""}
                ${this.sources.map((source) => html`<button class="option" type="button" data-act="copy" data-id="${source.trip.id}" style="--hue:${tripHue(source.trip.id)}">${icon("route")}<span><strong>Same as ${source.trip.name}</strong><small>${plural(source.itemCount, "thing")}</small></span></button>`)}
                ${!essentials && this.sources.length === 0 ? html`<button class="option" type="button" data-act="starter">${icon("sparkle")}<span><strong>Common travel things</strong><small>Passport, charger, toothbrush… edit freely</small></span></button>` : ""}
            </div>
            <p class="quickstart__hint">Or type anything into the <strong>+</strong> bar below: <em>charger</em>, <em>3 t-shirts</em>…</p>
        </div>`;
    }

    private suggestions(journey: JourneyModel): SafeHtml {
        return html`<div class="suggest">
            ${journey.suggestions.length ? html`<p class="suggest__label">Usually with you</p>
            <div class="suggest__chips">${journey.suggestions.slice(0, 8).map((suggestion) => html`
                <button class="chip chip--add" type="button" data-act="suggest" data-id="${suggestion.item.id}" data-key="suggest-${suggestion.item.id}">${icon("plus", "icon icon--xs")}${suggestion.item.name}</button>`)}</div>` : ""}
            <button class="link link--quiet" type="button" data-act="library">Browse all your things</button>
        </div>`;
    }

    private thingsActions(journey: JourneyModel): SafeHtml {
        const things = journey.things;
        const packedCount = journey.packing.summary.counts.packed;
        switch (things.mode) {
            case "pack":
                return html`<div class="card__actions">
                    ${things.pending.length ? html`<button class="btn btn--soft" type="button" data-act="sweep" data-mode="pack">${icon("suitcase")} Pack one by one</button>` : ""}
                    ${packedCount && (journey.phase === "before" || journey.phase === "away") ? html`<button class="btn btn--primary" type="button" data-act="set-off">${icon("leave")} Set off with ${plural(packedCount, "thing")}</button>` : ""}
                </div>`;
            case "away":
                return html`<div class="card__actions"><button class="btn btn--primary" type="button" data-act="sweep" data-mode="away">${icon("leave")} Leaving? Check everything</button></div>`;
            case "return":
                return things.pending.length ? html`<div class="card__actions"><button class="btn btn--primary" type="button" data-act="sweep" data-mode="return">${icon("suitcase")} Pack for home, one by one</button></div>` : html``;
            case "home":
                return things.pending.length ? html`<div class="card__actions"><button class="btn btn--primary" type="button" data-act="sweep" data-mode="home">${icon("home")} Unpack, one by one</button></div>` : html``;
        }
    }

    // ------------------------------------------------------------ plan

    private planCard(journey: JourneyModel): SafeHtml {
        const groups = journey.timeline;
        return html`<section class="card plan" aria-labelledby="plan-title">
            <header class="card__head">
                <div>
                    <h2 class="card__title" id="plan-title">Plan</h2>
                    <p class="card__sub">${journey.next ? html`Next: ${journey.next.title}` : groups.length ? "All caught up" : "Nothing planned yet"}</p>
                </div>
            </header>
            ${groups.length
                ? groups.map((group) => this.timelineGroup(group, journey))
                : html`<p class="muted">Type <em>train 9am friday</em>, <em>book the museum</em> or <em>dinner tomorrow 8pm</em> into the <strong>+</strong> bar.</p>`}
        </section>`;
    }

    private timelineGroup(group: TimelineGroup, journey: JourneyModel): SafeHtml {
        const label = group.key === "overdue" ? "Overdue"
            : group.key === "before" ? "Before you go"
            : group.key === "anytime" ? "Anytime"
            : dayName(group.date ?? journey.today, journey.today);
        return html`<div class="timeline" data-key="group-${group.key}-${group.date ?? ""}">
            <p class="timeline__day ${group.key === "overdue" ? "is-overdue" : ""}">${label}</p>
            <ul class="timeline__list" role="list">${group.entries.map((entry) => this.timelineRow(entry, journey.money.settings.currency))}</ul>
        </div>`;
    }

    private timelineRow(entry: TimelineEntry, currency: string): SafeHtml {
        const time = entry.kind === "payment"
            ? (entry.amount !== undefined ? money(entry.amount, currency) : "")
            : entry.at && entry.timeZone && !entry.allDay ? clock(entry.at, entry.timeZone) : "";
        const glyph = entry.kind === "payment" ? icon("wallet", "icon icon--xs") : entry.important ? icon("sparkle", "icon icon--xs") : "";
        return html`<li class="moment moment--${entry.kind} ${entry.done ? "is-done" : ""}" data-key="${entry.kind}-${entry.id}">
            <button class="moment__tick" type="button" data-act="complete" data-kind="${entry.kind}" data-id="${entry.id}" data-done="${entry.done ? "1" : "0"}" aria-pressed="${entry.done ? "true" : "false"}" aria-label="${entry.done ? "Mark not done" : entry.kind === "payment" ? "Mark paid" : "Mark done"}: ${entry.title}">
                <span class="tick" aria-hidden="true">${icon("check", "icon icon--tick")}</span>
            </button>
            <button class="moment__body" type="button" data-act="open-moment" data-kind="${entry.kind}" data-id="${entry.id}">
                <span class="moment__time">${time || glyph}</span>
                <span class="moment__title">${entry.title}</span>
                ${entry.location ? html`<span class="moment__where">${icon("pin", "icon icon--xs")}${entry.location}</span>` : ""}
            </button>
        </li>`;
    }

    /** What needs noticing right now: reminders that are due, pinned notes, anything else the trip flags. */
    private attention(journey: JourneyModel): SafeHtml {
        // Belongings, habits and reminders already have their own place on this page.
        // On the last day, "Before you leave" already speaks for payments and to-dos.
        const otherIssues = journey.status.issues.filter((issue) => !/item|habit|reminder/.test(issue) && !(journey.leaving && /payment|task|to-do|paid/i.test(issue)));
        if (!journey.reminders.length && !journey.pinned.length && !otherIssues.length) return html``;
        return html`<div class="attention">
            ${journey.reminders.map((entry) => html`<button class="reminder" type="button" data-act="open-moment" data-kind="event" data-id="${entry.id}" data-key="reminder-${entry.id}">
                <span class="reminder__pulse" aria-hidden="true"></span>
                <span class="reminder__text"><small>${entry.at ? until(entry.at) || "now" : ""}${entry.location ? ` · ${entry.location}` : ""}</small><strong>${entry.title}</strong></span>
                <span class="reminder__time">${entry.at && entry.timeZone ? clock(entry.at, entry.timeZone) : ""}</span>
            </button>`)}
            ${journey.pinned.map((note) => html`<blockquote class="pinned" data-key="pinned-${note.id}">${icon("sparkle", "icon icon--xs")}<p>${note.content}</p></blockquote>`)}
            ${otherIssues.length ? html`<p class="notice notice--quiet">${otherIssues.join(" · ")}</p>` : ""}
        </div>`;
    }

    /** The last day: one quiet list of what's still open, or a calm all-clear. */
    private leaving(journey: JourneyModel): SafeHtml {
        const check = journey.leaving;
        if (!check) return html``;
        if (check.clear) return html`<p class="leaving leaving--clear">${icon("check", "icon icon--sm")} All clear to leave. Safe travels home.</p>`;
        const currency = journey.money.settings.currency;
        const line = (act: string, text: string, mode?: string) => html`<li><button class="leaving__line" type="button" data-act="${act}" ${mode ? html`data-mode="${mode}"` : ""}>${text}${icon("arrow", "icon icon--xs")}</button></li>`;
        return html`<section class="card leaving" aria-labelledby="leaving-title">
            <h2 class="leaving__title" id="leaving-title">Before you leave</h2>
            <ul role="list">
                ${check.toPack ? line("sweep", `${plural(check.toPack, "thing")} to pack for home`, "return") : ""}
                ${check.unpaid ? line("money", check.unpaidAmount ? `${money(check.unpaidAmount, currency)} still to pay` : `${plural(check.unpaid, "payment")} to make`) : ""}
                ${check.openTasks ? line("to-plan", `${plural(check.openTasks, "to-do")} still open`) : ""}
            </ul>
        </section>`;
    }

    // ------------------------------------------------------------ money & notes

    private moneyCard(journey: JourneyModel): SafeHtml {
        const { summary, settings } = journey.money;
        const hasMoney = summary.actual > 0 || summary.planned !== undefined;
        const figure = summary.remaining ?? summary.actual;
        const label = summary.remaining !== undefined ? (summary.remaining < 0 ? "over budget" : "left") : "spent";
        return html`<section class="card money ${summary.remaining !== undefined && summary.remaining < 0 ? "is-over" : ""}">
            <button class="money__open" type="button" data-act="money">
                <span class="money__icon" aria-hidden="true">${icon("wallet")}</span>
                <span class="money__text">
                    ${hasMoney ? html`<span class="money__figure">${money(Math.abs(figure), settings.currency)}</span><span class="money__label">${label}${summary.spentToday ? ` · ${money(summary.spentToday, settings.currency)} today` : ""}</span>`
                        : html`<span class="money__label money__label--empty">Money · set a budget, or just log spending</span>`}
                </span>
                ${icon("arrow", "icon icon--sm money__arrow")}
            </button>
        </section>`;
    }

    /** The quieter layers of the journey, one tap away. */
    private doorways(journey: JourneyModel): SafeHtml {
        const more = journey.more;
        const active = journey.temporal === "active";
        const door = (section: "journal" | "rhythm" | "people", name: IconName, title: string, detail: string) =>
            html`<a class="doorway" href="${Routes.tripSection(journey.trip.id, section)}">${icon(name)}<span><strong>${title}</strong><small>${detail}</small></span></a>`;
        return html`<section class="more-of" aria-label="More of this journey">
            ${active && journey.habits.length ? html`<div class="habit-strip" aria-label="Habits today">
                ${journey.habits.map((status) => html`<button class="habit-chip ${status.satisfied ? "is-on" : ""}" type="button" data-act="habit" data-id="${status.habit.id}" data-done="${status.satisfied ? "1" : "0"}" aria-pressed="${status.satisfied ? "true" : "false"}" data-key="habit-${status.habit.id}">
                    <span class="tick" aria-hidden="true">${icon("check", "icon icon--tick")}</span>${status.habit.title}<small>${status.periodLabel}</small></button>`)}
            </div>` : ""}
            <div class="doorways">
                ${door("journal", "note", "Journal", more.journal ? plural(more.journal, "entry", "entries") : journey.phase === "after" && !more.reflection ? "Look back" : "Write a line")}
                ${door("rhythm", "sparkle", "Rhythm", more.goals || more.habits ? [more.goals ? plural(more.goals, "goal") : "", more.habits ? plural(more.habits, "habit") : ""].filter(Boolean).join(" · ") : "Goals & habits")}
                ${door("people", "pin", "People & places", more.people || more.places ? [more.people ? plural(more.people, "person", "people") : "", more.places ? plural(more.places, "place") : ""].filter(Boolean).join(" · ") : "Who & where")}
            </div>
        </section>`;
    }

    private notesCard(journey: JourneyModel): SafeHtml {
        if (!journey.notes.length) return html``;
        return html`<section class="card notes" aria-labelledby="notes-title">
            <h2 class="card__title" id="notes-title">Notes</h2>
            <ul class="notes__list" role="list">${journey.notes.map((note) => html`<li data-key="${note.id}"><p>${note.content}</p><time>${dayName(Temporal.instantToTripLocal(note.occurredAt, journey.trip.timeZone).slice(0, 10), journey.today)}</time></li>`)}</ul>
        </section>`;
    }

    // ------------------------------------------------------------ actions

    private openThing(id: TripItemId): void {
        const entry = this.journey?.packing.entries.find((candidate) => candidate.tripItem.id === id);
        if (!entry || !this.journey) return;
        const groups = [...new Set([...this.journey.things.groups.map((group) => group.name), ...this.journey.packing.categories])];
        openItemSheet(this.context, entry, groups, () => this.refresh());
    }

    private async onClick(event: Event): Promise<void> {
        const action = closestAction(event);
        const journey = this.journey;
        if (!action || !journey) return;
        const deps = this.context.deps;
        const tripId = journey.trip.id;
        try {
            switch (action.dataset.act) {
                case "mode":
                    this.mode = action.dataset.mode as ThingsMode;
                    haptic(4);
                    await this.refresh();
                    return;
                case "toggle": {
                    haptic();
                    const id = action.dataset.id as TripItemId;
                    const entry = journey.packing.entries.find((candidate) => candidate.tripItem.id === id);
                    if (entry?.tripItem.maybe) await deps.packing.settle(id, THINGS_MODES[journey.things.mode].target);
                    else await toggleThing(deps.packing, id, journey.things.mode);
                    break;
                }
                case "group-toggle": {
                    const group = journey.things.groups.find((candidate) => candidate.name === action.dataset.group);
                    if (!group) return;
                    const rule = THINGS_MODES[journey.things.mode];
                    const decided = group.entries.filter((entry) => !entry.tripItem.maybe);
                    if (group.complete) {
                        await deps.packing.setStates(tripId, decided.filter((entry) => entry.tripItem.state === rule.target).map((entry) => entry.tripItem.id), rule.undo);
                        this.folded.delete(group.name);
                        haptic(6);
                    }
                    else {
                        await deps.packing.setStates(tripId, decided.filter((entry) => rule.pending.includes(entry.tripItem.state)).map((entry) => entry.tripItem.id), rule.target);
                        this.folded.delete(group.name);
                        haptic([8, 40, 14]);
                    }
                    break;
                }
                case "group-fold": {
                    const name = action.dataset.group ?? "";
                    const group = journey.things.groups.find((candidate) => candidate.name === name);
                    const current = this.folded.get(name) ?? Boolean(group?.complete);
                    this.folded.set(name, !current);
                    if (this.adding === name) this.adding = undefined;
                    haptic(4);
                    this.paint();
                    return;
                }
                case "group-add":
                    this.adding = action.dataset.group ?? "";
                    this.folded.set(this.adding, false);
                    this.paint();
                    return;
                case "group-new":
                    this.adding = "";
                    this.paint();
                    return;
                case "thing":
                    this.openThing(action.dataset.id as TripItemId);
                    return;
                case "essentials": {
                    const added = await deps.packing.addEssentials(tripId);
                    toast(`${plural(added, "essential")} added`, undefined, "good");
                    break;
                }
                case "copy": {
                    const added = await deps.packing.copyFromTrip(tripId, action.dataset.id as TripId);
                    toast(`${plural(added, "thing")} added`, undefined, "good");
                    break;
                }
                case "starter": {
                    await deps.library.addStarterItems();
                    const added = await deps.packing.addEssentials(tripId);
                    toast(`${plural(added, "thing")} added. Tap ••• on anything to adjust.`, undefined, "good");
                    break;
                }
                case "suggest":
                    haptic(4);
                    await deps.packing.addItems(tripId, [action.dataset.id as ItemId]);
                    break;
                case "set-off": {
                    const packed = journey.packing.entries.filter((entry) => entry.tripItem.state === "packed").map((entry) => entry.tripItem.id);
                    const moved = await deps.packing.setStates(tripId, packed, "with-me");
                    this.mode = "away";
                    haptic([8, 60, 12]);
                    toast(`Bon voyage. ${plural(moved, "thing")} with you.`, {
                        label: "Undo",
                        run: async () => { await deps.packing.setStates(tripId, packed, "packed"); this.mode = "pack"; await this.refresh(); },
                    }, "good");
                    break;
                }
                case "sweep":
                    openSweep(this.context, journey, action.dataset.mode as ThingsMode, () => { void this.refresh(); });
                    return;
                case "complete": {
                    haptic();
                    const done = action.dataset.done !== "1";
                    const id = action.dataset.id ?? "";
                    if (action.dataset.kind === "event") await deps.itinerary.setCompleted(id as ItineraryEventId, done);
                    else if (action.dataset.kind === "payment") await deps.money.setPayablePaid(id as PayableId, done);
                    else if (action.dataset.kind === "prep") await deps.preparation.setCompleted(id as WorkItemId, done);
                    else await deps.tasks.setCompleted(id as WorkItemId, done);
                    break;
                }
                case "open-moment": {
                    const id = action.dataset.id ?? "";
                    const refresh = () => this.refresh();
                    if (action.dataset.kind === "event") await openEventSheet(this.context, journey.trip, id as ItineraryEventId, refresh);
                    else if (action.dataset.kind === "task") await openTaskSheet(this.context, journey.trip, id as WorkItemId, refresh);
                    else if (action.dataset.kind === "prep") await openPrepSheet(this.context, id as WorkItemId, refresh);
                    else if (action.dataset.kind === "payment") await openPayableSheet(this.context, journey.trip, id as PayableId, refresh);
                    return;
                }
                case "habit":
                    haptic();
                    await deps.travel.setHabitSatisfied(action.dataset.id as HabitId, tripId, journey.today, action.dataset.done !== "1");
                    break;
                case "library":
                    await openLibrarySheet(this.context, journey.trip.id, new Set(journey.packing.entries.map((entry) => entry.item.id)), () => this.refresh());
                    return;
                case "to-plan":
                    this.root?.querySelector(".plan")?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
                    return;
                case "money":
                    openMoneySheet(this.context, journey.trip, journey.today, () => this.refresh());
                    return;
                case "edit-trip":
                    openTripEditor(this.context, journey.trip, () => { void this.refresh(); });
                    return;
                default:
                    return;
            }
            this.context.changed();
            await this.refresh();
        }
        catch (error) {
            toast(errorMessage(error), undefined, "bad");
        }
    }
}

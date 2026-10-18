import { STORAGE } from "../../domain/storage";
import {
  Routes,
  THINGS_MODES,
  captureAs,
  parseHabit,
  parseThingsLine,
  readIntent,
  splitDetail,
  toggleThing,
  type JourneyModel,
  type ThingDraft,
  type ShelfTrip,
  type ThingsMode,
} from "../../application";
import type { HabitId, ItemId, ItineraryEventId, PayableId, TripId, TripItemId, WorkItemId } from "../../domain";
import type { Screen, ScreenContext } from "../contracts";
import { anticipate, inTurn } from "../anticipate";
import { spreadColumns, whenLayoutChanges } from "../device";
import { marksFor } from "../shortcut";
import { closestAction, errorMessage, formValue, haptic, html, morph, reducedMotion, swallowNextClick, type SafeHtml } from "../dom";
import { clock, money, plural, until } from "../format";
import { icon } from "../icons";
import { tripHue } from "../sky";
import { emptyNote, openSheet, tip, toast } from "../ui";
import { locationAsk } from "../location";
import { hero } from "../views/hero";
import { openItemSheet } from "../views/item-sheet";
import { openLibrarySheet } from "../views/library-sheet";
import { openMoneySheet } from "../views/money-sheet";
import { openIntentSheet } from "../views/intent-sheet";
import { openEventSheet, openPayableSheet, openPrepSheet, openTaskSheet } from "../views/plan-sheets";
import { compartments, guesses, openGuesses, openPage, openSort, scrollToGroup, spread, suitcase, token } from "../views/spread";
import { sectionFrame } from "./section";
import { FOCUS_CHAPTER_KEY, FOCUS_GROUP_KEY, CHAPTERS, chapterHead, chapterIndex, chapterOrder, companyCard, daysCard, defaultDay, journalCard, moneyCard, rhythmCard, ribbonDays, type Chapter } from "../views/chapters";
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

/** Taps that tick something: shown at once, saved in turn. */
const TICKS = ["toggle", "group-toggle", "complete", "habit"];

const HINT_KEY = STORAGE.local.holdHint;
function readHint(): boolean {
    try { return localStorage.getItem(HINT_KEY) !== "seen"; }
    catch { return true; }
}
function rememberHint(): void {
    try { localStorage.setItem(HINT_KEY, "seen"); }
    catch { /* The hint simply shows again next time. */ }
}

export class TripScreen implements Screen {
    private root: HTMLElement | null = null;
    private journey: JourneyModel | undefined;
    private mode: ThingsMode | undefined;
    private sources: ShelfTrip[] = [];
    private missing = false;
    /** A part of the journey to open at, chosen from a tile on home. */
    private openAt: string | undefined;
    /** The day open on the Days rail. */
    private day: string | undefined;
    private dayChosen = false;
    /** The quiet "hold for details" hint shows until a thing has been held once. */
    private showHoldHint = readHint();
    /** What a hold last opened, and when, so the tap that ends that hold doesn't also tick it. */
    private held: { readonly key: string; readonly at: number } | undefined;
    /** The group whose "add" line is open, or "" for a new group. */
    private adding: string | undefined;
    /** A group named but not filled yet. */
    private draftGroup: string | undefined;

    /**
     * "journey" is the whole journey with Things as one compact card among equals;
     * "things" is the full spread, with its moments, the page and suggestions.
     */
    constructor(private readonly context: ScreenContext, private readonly tripId: TripId, private readonly view: "journey" | "things" = "journey") {}

    async mount(root: HTMLElement): Promise<void> {
        this.root = root;
        root.addEventListener("click", (event) => { void this.onClick(event); });
        root.addEventListener("submit", (event) => {
            event.preventDefault();
            if (!(event.target instanceof HTMLFormElement)) return;
            if (event.target.hasAttribute("data-add-line")) void this.onAddLine(event.target);
            else void this.onQuickLine(event.target);
        });
        root.addEventListener("keydown", (event) => {
            if (event.key === "Escape" && event.target instanceof HTMLInputElement && event.target.closest("[data-add-line]")) {
                this.adding = undefined;
                this.draftGroup = undefined;
                this.paint();
            }
        });
        this.listenForHolds(root);
        whenLayoutChanges(root, () => this.paint());
        const key = this.view === "things" ? FOCUS_GROUP_KEY : FOCUS_CHAPTER_KEY;
        try { this.openAt = sessionStorage.getItem(key) ?? undefined; sessionStorage.removeItem(key); }
        catch { this.openAt = undefined; }
        root.addEventListener("contextmenu", (event) => {
            if (this.held && Date.now() - this.held.at < 1200) { event.preventDefault(); return; }
            const target = event.target instanceof Element ? event.target : null;
            const row = target?.closest<HTMLElement>("[data-thing]");
            const group = target?.closest<HTMLElement>("[data-group-name]");
            const moment = target?.closest<HTMLElement>(".moment")?.querySelector<HTMLElement>('[data-act="open-moment"]');
            if (row) {
                event.preventDefault();
                if (this.showHoldHint) { this.showHoldHint = false; rememberHint(); }
                this.openThing(row.dataset.thing as TripItemId);
            }
            else if (group?.dataset.groupName) { event.preventDefault(); this.renameGroup(group.dataset.groupName); }
            // Right-clicking a plan opens it, like tapping its name.
            else if (moment) { event.preventDefault(); moment.click(); }
        });
        // A group's name renames on a double-click too, as names do on a desktop.
        root.addEventListener("dblclick", (event) => {
            const group = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-group-name]") : null;
            if (group?.dataset.groupName) { event.preventDefault(); this.renameGroup(group.dataset.groupName); }
        });
        // From the keyboard, Shift+Enter opens a thing's details (the Menu key does too).
        root.addEventListener("keydown", (event) => {
            const row = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-thing]") : null;
            if (event.key === "Enter" && event.shiftKey && row?.dataset.thing) { event.preventDefault(); this.openThing(row.dataset.thing as TripItemId); }
        });
        await this.refresh();
    }

    /**
     * Holding a thing lifts it: let go and its details open; move and it can be carried
     * into another group. Holding a group's name renames it.
     */
    private listenForHolds(root: HTMLElement): void {
        let timer: number | undefined;
        let pressed: HTMLElement | undefined;
        let lifted: HTMLElement | undefined;
        let ghost: HTMLElement | undefined;
        let target: HTMLElement | undefined;
        let origin = { x: 0, y: 0 };
        let offset = { x: 0, y: 0 };
        let byMouse = false;
        let renamedByHold = false;
        const place = (x: number, y: number) => {
            ghost?.style.setProperty("--x", `${x - offset.x}px`);
            ghost?.style.setProperty("--y", `${y - offset.y}px`);
        };
        const reset = () => {
            window.clearTimeout(timer);
            pressed?.classList.remove("is-holding");
            lifted?.classList.remove("is-lifted");
            target?.classList.remove("is-target");
            ghost?.remove();
            document.body.classList.remove("is-dragging");
            pressed = lifted = ghost = target = undefined;
        };
        root.addEventListener("pointerdown", (event) => {
            const element = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-thing]:not([disabled]), [data-group-name]") : null;
            if (!element || event.button !== 0) return;
            reset();
            pressed = element;
            origin = { x: event.clientX, y: event.clientY };
            // With a mouse there's no hold: a click ticks, a drag carries, a right-click opens.
            byMouse = event.pointerType === "mouse";
            if (byMouse) {
                if (element.dataset.thing) lifted = element;
                else pressed = undefined;
                return;
            }
            element.classList.add("is-holding");
            timer = window.setTimeout(() => {
                element.classList.remove("is-holding");
                haptic(12);
                if (this.showHoldHint) { this.showHoldHint = false; rememberHint(); }
                this.held = { key: element.dataset.thing ?? element.dataset.groupName ?? "", at: Date.now() };
                if (element.dataset.groupName) { reset(); renamedByHold = true; this.renameGroup(element.dataset.groupName); return; }
                lifted = element;
            }, 460);
        });
        root.addEventListener("pointermove", (event) => {
            if (!pressed) return;
            const distance = Math.hypot(event.clientX - origin.x, event.clientY - origin.y);
            if (!lifted) { if (distance > 8) reset(); return; }
            if (!ghost && distance > 6) {
                // Start carrying: a copy follows the finger; the original waits, faded.
                const box = lifted.getBoundingClientRect();
                offset = { x: origin.x - box.left, y: origin.y - box.top };
                ghost = lifted.cloneNode(true) as HTMLElement;
                ghost.classList.add("token-ghost");
                ghost.removeAttribute("id");
                ghost.setAttribute("aria-hidden", "true");
                document.body.append(ghost);
                lifted.classList.add("is-lifted");
                document.body.classList.add("is-dragging");
            }
            if (!ghost) return;
            place(event.clientX, event.clientY);
            const over = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-drop-group]") ?? undefined;
            if (over !== target) {
                target?.classList.remove("is-target");
                target = over;
                target?.classList.add("is-target");
                if (target) haptic(4);
            }
        });
        // While something is lifted, the page must not scroll under the finger.
        root.addEventListener("touchmove", (event) => { if (lifted) event.preventDefault(); }, { passive: false });
        root.addEventListener("pointerup", () => {
            // The rename sheet opened mid-hold; letting go mustn't close it again.
            if (renamedByHold) { renamedByHold = false; swallowNextClick(); }
            const thing = lifted?.dataset.thing as TripItemId | undefined;
            const group = target?.dataset.dropGroup;
            const carried = Boolean(ghost);
            reset();
            if (!thing) return;
            // The click that ends a drag or a hold isn't a tap.
            if (carried) this.held = { key: thing, at: Date.now() };
            if (carried || !byMouse) swallowNextClick();
            if (carried && group) void this.moveToGroup(thing, group);
            // A mouse click ticks (the click handles it); a finger's hold opens the details.
            else if (!carried && !byMouse) this.openThing(thing);
        });
        root.addEventListener("pointercancel", reset);
    }

    /** Carries a thing into another group (its group everywhere, like renaming a heading). */
    private async moveToGroup(id: TripItemId, group: string): Promise<void> {
        const entry = this.journey?.packing.entries.find((candidate) => candidate.tripItem.id === id);
        if (!entry || entry.item.category === group) return;
        try {
            await this.context.deps.library.update(entry.item.id, { name: entry.item.name, category: group });
            haptic([6, 30, 10]);
            this.context.changed();
            await this.refresh();
            toast(`${entry.item.name} → ${group}`, {
                label: "Undo",
                run: async () => {
                    await this.context.deps.library.update(entry.item.id, { name: entry.item.name, category: entry.item.category });
                    await this.refresh();
                },
            });
        }
        catch (error) {
            toast(errorMessage(error), undefined, "bad");
        }
    }

    settled(): void {
        if (!this.openAt || !this.root) return;
        if (this.view === "things") scrollToGroup(this.root, this.openAt, false);
        else this.root.querySelector<HTMLElement>(`#chapter-${this.openAt}`)?.scrollIntoView({ block: "start" });
        this.openAt = undefined;
    }

    async refresh(): Promise<void> {
        await this.load();
        this.paint();
    }

    /** Reads the journey as it is stored now, without painting it. */
    private async load(): Promise<void> {
        const journey = await this.context.deps.journeys.journey(this.tripId, new Date(), this.view === "things" ? this.mode : undefined);
        this.journey = journey;
        if (!journey) {
            this.missing = true;
            this.context.setCaptureTarget(undefined);
        }
        else {
            this.mode = journey.things.mode;
            this.context.setCaptureTarget(journey.trip, marksFor(journey));
            this.sources = journey.packing.entries.length === 0 ? await this.context.deps.journeys.copySources(journey.trip.id) : [];
        }
    }

    private paint(): void {
        if (!this.root) return;
        if (this.missing || !this.journey) {
            morph(this.root, html`<div class="page">${this.topBar()}${emptyNote("This journey isn't here", "It may have been deleted, or this link came from another browser.")}</div>`);
            return;
        }
        const journey = this.journey;
        if (this.view === "things") {
            morph(this.root, sectionFrame(journey.trip, "Things", html`Everything for this journey, laid out by group. <a class="link" href="#/guide" data-guide="things">How it works</a>`, this.thingsCard(journey)));
            this.focusAddLine();
            return;
        }
        const order = chapterOrder(journey);
        // The rail follows the best day until one is chosen, and lets go of a chosen day once it has passed.
        if (!this.dayChosen || !ribbonDays(journey, this.day).some((day) => day.date === this.day)) {
            this.day = defaultDay(journey);
            this.dayChosen = false;
        }
        morph(this.root, html`
            <div class="page trip" style="--hue:${tripHue(journey.trip.id)}">
                ${this.topBar()}
                ${hero(journey, { size: "full" })}
                ${journey.trip.parentId ? html`<a class="list-link" href="${Routes.trip(journey.trip.parentId)}">${icon("back")} Back to the longer journey</a>` : ""}
                ${locationAsk()}
                ${chapterIndex(journey, CHAPTERS)}
                ${journey.sideTrips?.length ? html`<section aria-label="Side trips"><h2 class="section-label">Side trips</h2><div class="journey-grid">${journey.sideTrips.map((child) => html`<a class="postcard" href="${Routes.trip(child.trip.id)}" style="--hue:${tripHue(child.trip.id)}"><strong class="postcard__name">${child.trip.name}</strong><span>${plural(child.packing.entries.length, "thing")} · ${money(child.money.summary.actual, child.money.settings.currency)}</span></a>`)}</div></section>` : ""}
                ${tip("journey", html`Every part of the journey has a card: a glance, a line to add, and an arrow to everything. The row above jumps to any part. <a href="#/guide" data-guide="home">How Ayana works</a>`)}
                ${this.attention(journey)}
                ${this.leaving(journey)}
                <div class="chapter-flow">${order.map((chapter) => this.chapter(chapter, journey))}</div>
            </div>`);
        this.focusAddLine();
    }

    private focusAddLine(): void {
        if (this.adding !== undefined && this.root) {
            const input = this.root.querySelector<HTMLInputElement>("[data-add-line] input");
            if (input && document.activeElement !== input) {
                input.focus({ preventScroll: true });
                input.scrollIntoView({ block: "nearest", behavior: "smooth" });
            }
        }
    }

    /** One line typed straight into a part of the journey: the journal, rhythm, or someone met. */
    private async onQuickLine(form: HTMLFormElement): Promise<void> {
        const journey = this.journey;
        const text = formValue(form, "line").trim();
        if (!journey || !text) return;
        const deps = this.context.deps;
        const tripId = journey.trip.id;
        try {
            switch (form.dataset.form) {
                case "journal":
                    await deps.remember.createJournalEntry(tripId, { type: "journal", content: text });
                    toast("Kept in the journal", undefined, "good");
                    break;
                case "rhythm": {
                    const habit = parseHabit(text);
                    if (habit.cadence === "flexible") await deps.goalsHabits.createGoal(tripId, { title: text });
                    else await deps.goalsHabits.createHabit(tripId, habit);
                    toast(habit.cadence === "flexible" ? "A goal for this journey" : `A ${habit.cadence} habit`, undefined, "good");
                    break;
                }
                case "things": {
                    const line = parseThingsLine(text);
                    const result = await deps.packing.addDrafts(tripId, this.draftsFrom(text, journey), line?.group);
                    toast(result.added + result.updated === 1 && !line ? `${text} · ${result.updated ? "updated" : "to pack"}` : [result.added ? `${result.added} added` : "", result.updated ? `${result.updated} updated` : ""].filter(Boolean).join(", ") + (result.group ? ` · ${result.group}` : ""), undefined, "good");
                    break;
                }
                case "company": {
                    // "meet Ravi friday 5pm" is someone to meet, a plan with them in it; anything else, someone met.
                    const intent = readIntent(text, { now: new Date(), timeZone: journey.trip.timeZone });
                    if (intent?.kind === "person") {
                        const outcome = await deps.capture.save(intent, tripId, text);
                        toast(outcome.label, undefined, "good");
                        break;
                    }
                    const { name, detail } = splitDetail(text);
                    await deps.remember.createEncounter(tripId, { name, ...(detail ? { context: detail } : {}) });
                    break;
                }
                default:
                    return;
            }
            haptic(6);
            form.reset();
            this.context.changed();
            await this.refresh();
        }
        catch (error) {
            toast(errorMessage(error), undefined, "bad");
        }
    }

    /** A typed line as things: a written list ("Toiletries: paste, razor?") or one thing ("3 towels"). */
    private draftsFrom(text: string, journey: JourneyModel): ThingDraft[] {
        const line = parseThingsLine(text);
        return line?.items ?? [captureAs(text, "thing", { now: new Date(), timeZone: journey.trip.timeZone })].map((intent) => ({
            name: intent.text,
            ...(intent.quantity ? { quantity: intent.quantity } : {}),
            ...(intent.maybe ? { maybe: true } : {}),
            ...(intent.toGet ? { toGet: true } : {}),
            ...(intent.note ? { note: intent.note } : {}),
            ...(intent.category ? { category: intent.category } : {}),
        }));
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
            const drafts = this.draftsFrom(text, journey);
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
            <section class="card things chapter" id="chapter-things" aria-labelledby="things-title">
                <div class="segmented" role="tablist" aria-label="Moment">
                    ${MODES.map(({ mode, label }) => html`<button class="segmented__item ${mode === things.mode ? "is-on" : ""}" type="button" role="tab" aria-selected="${mode === things.mode ? "true" : "false"}" data-act="mode" data-mode="${mode}">${label}${mode === recommended ? html`<i class="segmented__now" aria-label="now"></i>` : ""}</button>`)}
                </div>
                <header class="card__head">
                    <div>
                        <h2 class="card__title" id="things-title">${copy.title}</h2>
                        <p class="card__sub">${hasAny ? copy.progress(things.done.length, things.total) : "Nothing on the list yet"}${things.toGet.length ? html` · <span class="card__sub-get">${things.toGet.length} to get</span>` : ""}</p>
                    </div>
                    ${hasAny ? html`<button class="btn btn--soft btn--small things__write" type="button" data-act="page">${icon("edit", "icon icon--sm")} Write</button>` : ""}
                </header>
                ${suitcase(things)}
                ${hasAny ? "" : this.quickStart(essentials, journey.suggestions.length > 0)}
                ${hasAny && things.pending.length === 0 && things.maybe.length === 0 && things.lost.length === 0 && things.total > 0 ? html`<p class="things__all-done">${icon("check", "icon icon--sm")} ${copy.empty}</p>` : ""}
                ${spread(things, { adding: this.adding, draftGroup: this.draftGroup, showHint: this.showHoldHint, columns: spreadColumns() })}
                ${things.mode === "pack" ? this.newGroupLine() : ""}
                ${things.mode === "pack" && hasAny ? this.suggestions(journey) : ""}
                ${things.lost.length ? html`<section aria-label="Lost things"><h3 class="section-label">Lost</h3><div class="pouch__things">${things.lost.map((entry) => html`<button class="chip" type="button" data-act="lost-thing" data-id="${entry.tripItem.id}">${entry.item.name} · Lost</button>`)}</div></section>` : ""}
                ${things.aside.length ? html`
                    <details class="fold fold--quiet" data-keep-open>
                        <summary>${things.mode === "pack" ? "Already on the way" : "Stayed at home"} <span class="fold__count">${things.aside.length}</span></summary>
                        <div class="pouch__things pouch__things--aside">${things.aside.map((entry) => token(entry, true, true))}</div>
                    </details>` : ""}
                ${hasAny ? this.thingsActions(journey) : ""}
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

    private quickStart(essentials: number, known: boolean): SafeHtml {
        return html`<div class="quickstart">
            <p class="quickstart__lead">Start from what you already know.</p>
            <div class="quickstart__options">
                <button class="option" type="button" data-act="page">${icon("edit")}<span><strong>Write your list</strong><small>A line per group, the way you'd jot it in notes</small></span></button>
                ${essentials ? html`<button class="option" type="button" data-act="essentials">${icon("starFilled")}<span><strong>Your essentials</strong><small>${plural(essentials, "thing")} you always bring</small></span></button>` : ""}
                ${this.sources.map((source) => html`<button class="option" type="button" data-act="copy" data-id="${source.trip.id}" style="--hue:${tripHue(source.trip.id)}">${icon("route")}<span><strong>Same as ${source.trip.name}</strong><small>${plural(source.itemCount, "thing")}</small></span></button>`)}
                ${!essentials && this.sources.length === 0 ? html`<button class="option" type="button" data-act="starter">${icon("sparkle")}<span><strong>Common travel things</strong><small>Passport, charger, toothbrush… edit freely</small></span></button>` : ""}
            </div>
            <p class="quickstart__hint">Or type anything into the <strong>+</strong> bar below: <em>charger</em>, <em>3 t-shirts</em>…</p>
            ${known ? html`<button class="link link--quiet" type="button" data-act="library">Pick from your things</button>` : ""}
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

    /** The one check that fits the moment: pack, leave a place, pack for home, unpack. */
    private checkPill(journey: JourneyModel): SafeHtml {
        const things = journey.things;
        const label: Record<ThingsMode, string> = { pack: "Pack one by one", away: "Leaving? Check all", return: "Pack for home", home: "Unpack one by one" };
        const glyph: Record<ThingsMode, "suitcase" | "leave" | "home"> = { pack: "suitcase", away: "leave", return: "suitcase", home: "home" };
        const show = journey.packing.entries.length > 0 && (things.mode === "away" ? things.done.length + things.pending.length > 0 : things.pending.length > 0);
        return show ? html`<button class="btn btn--soft btn--small" type="button" data-act="sweep" data-mode="${things.mode}">${icon(glyph[things.mode], "icon icon--sm")} ${label[things.mode]}</button>` : html``;
    }

    private thingsActions(journey: JourneyModel): SafeHtml {
        const packedCount = journey.packing.summary.counts.packed;
        const setOff = journey.things.mode === "pack" && packedCount > 0 && (journey.phase === "before" || journey.phase === "away");
        const { guessed, unsorted } = guesses(journey);
        return html`<div class="things__actions">
            ${this.checkPill(journey)}
            ${guessed.length ? html`<button class="btn btn--soft btn--small" type="button" data-act="check-guesses">Check ${plural(guessed.length, "guess", "guesses")}</button>` : ""}
            ${unsorted.length ? html`<button class="btn btn--soft btn--small" type="button" data-act="sort-unsorted">Sort ${unsorted.length} unsorted</button>` : ""}
            ${setOff ? html`<button class="btn btn--primary btn--small" type="button" data-act="set-off">${icon("leave", "icon icon--sm")} Set off with ${plural(packedCount, "thing")}</button>` : ""}
        </div>`;
    }

    /** Things as one card among equals: where it stands, its groups, a line to add, the check that fits now. */
    private thingsCompact(journey: JourneyModel): SafeHtml {
        const things = journey.things;
        const copy = MODE_COPY[things.mode];
        const hasAny = journey.packing.entries.length > 0;
        const essentials = journey.suggestions.filter((suggestion) => suggestion.reason === "essential").length;
        const allDone = hasAny && things.pending.length === 0 && things.maybe.length === 0 && things.lost.length === 0 && things.total > 0;
        const sub = hasAny
            ? html`${allDone ? copy.empty : copy.progress(things.done.length, things.total)}${things.toGet.length ? html` · <span class="card__sub-get">${things.toGet.length} to get</span>` : ""}`
            : "Nothing on the list yet";
        return html`<section class="card chapter chapter--things" id="chapter-things" aria-labelledby="chapter-things-title">
            ${chapterHead("things", copy.title, sub, html`<a class="icon-btn icon-btn--sm" href="${Routes.tripSection(journey.trip.id, "things")}" aria-label="Open all things">${icon("arrow", "icon icon--sm")}</a>`)}
            ${hasAny ? compartments(things, journey.trip.id) : this.quickStart(essentials, journey.suggestions.length > 0)}
            ${hasAny ? html`<form class="quick-line" data-form="things" autocomplete="off">
                <input name="line" maxlength="600" placeholder="3 towels, charger… or Snacks: dates, nuts" aria-label="Add things" enterkeyhint="done">
                <button class="icon-btn icon-btn--sm" type="submit" aria-label="Add">${icon("plus", "icon icon--sm")}</button>
            </form>
            <div class="things__actions">
                ${this.checkPill(journey)}
                <button class="btn btn--quiet btn--small" type="button" data-act="page">${icon("edit", "icon icon--sm")} Write</button>
            </div>` : ""}
        </section>`;
    }

    // ------------------------------------------------------------ plan

    private chapter(chapter: Chapter, journey: JourneyModel): SafeHtml {
        switch (chapter) {
            case "things": return this.thingsCompact(journey);
            case "days": return daysCard(journey, this.day ?? journey.today);
            case "money": return moneyCard(journey);
            case "journal": return journalCard(journey);
            case "rhythm": return rhythmCard(journey);
            case "company": return companyCard(journey);
        }
    }

    /** What needs noticing right now: reminders that are due, pinned notes, anything else the trip flags. */
    private attention(journey: JourneyModel): SafeHtml {
        // Belongings, habits and reminders already have their own place on this page.
        // On the last day, "Before you leave" already speaks for payments and to-dos.
        const otherIssues = journey.status.issues.filter((issue) => !/item|habit|reminder/.test(issue) && !(journey.leaving && /payment|task|to-do|paid/i.test(issue)));
        if (!journey.reminders.length && !journey.pinned.length && !otherIssues.length) return html``;
        return html`<div class="attention">
            ${journey.reminders.map((entry) => html`<button class="reminder" type="button" data-act="open-moment" data-kind="${entry.kind}" data-id="${entry.id}" data-key="reminder-${entry.id}-${entry.at}">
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

    // ------------------------------------------------------------ actions

    private openThing(id: TripItemId): void {
        const entry = this.journey?.packing.entries.find((candidate) => candidate.tripItem.id === id);
        if (!entry || !this.journey) return;
        const groups = [...new Set([...this.journey.things.groups.map((group) => group.name), ...this.journey.packing.categories])];
        openItemSheet(this.context, entry, groups, () => this.refresh());
    }

    private readonly saveInTurn = inTurn();
    /** Ticks tapped and not yet saved, including the one being saved. */
    private ticksWaiting = 0;
    /** A save landed without reading the journey back, because another tap was waiting. */
    private unread = false;

    /**
     * Saves a tick as it looked when tapped (`wasOn`), against what is stored by now: a thing,
     * a group's ring, a plan or a habit. Nothing changes if it already is what you asked for.
     */
    private async saveTick(action: HTMLElement, wasOn: boolean): Promise<void> {
        // Decide against what is stored now, which includes any tap saved just before this one.
        if (this.unread) { await this.load(); this.unread = false; }
        const journey = this.journey;
        if (!journey) return;
        const deps = this.context.deps;
        const rule = THINGS_MODES[journey.things.mode];
        const id = action.dataset.id ?? "";
        try {
            switch (action.dataset.act) {
                case "toggle": {
                    const entry = journey.packing.entries.find((candidate) => candidate.tripItem.id === id);
                    if (!entry) return;
                    if (entry.tripItem.maybe) {
                        if (!wasOn) await deps.packing.settle(id as TripItemId, rule.target);
                        break;
                    }
                    const state = entry.tripItem.state;
                    if (wasOn ? state === rule.target : rule.pending.includes(state)) await toggleThing(deps.packing, id as TripItemId, journey.things.mode);
                    break;
                }
                case "group-toggle": {
                    const group = journey.things.groups.find((candidate) => candidate.name === action.dataset.group);
                    if (!group) return;
                    const decided = group.entries.filter((entry) => !entry.tripItem.maybe);
                    if (wasOn) await deps.packing.setStates(journey.trip.id, decided.filter((entry) => entry.tripItem.state === rule.target).map((entry) => entry.tripItem.id), rule.undo);
                    else await deps.packing.setStates(journey.trip.id, decided.filter((entry) => rule.pending.includes(entry.tripItem.state)).map((entry) => entry.tripItem.id), rule.target);
                    break;
                }
                case "complete": {
                    const done = !wasOn;
                    if (action.dataset.kind === "event" && action.dataset.occurrence) {
                        const nominal = { day: action.dataset.nominalDay, ...(action.dataset.nominalTime ? { time: action.dataset.nominalTime } : {}) };
                        if (done) await deps.intents.keep(id, action.dataset.occurrence, 1, nominal as import("../../domain/graph/recurrence").Nominal);
                        else { const kept = await deps.intents.kept(id); const match = kept.find((row) => row.data.nominal?.day === nominal.day && row.data.nominal?.time === nominal.time); if (match) await deps.intents.unkeep(match.id); }
                    } else if (action.dataset.kind === "event") await deps.itinerary.setCompleted(id as ItineraryEventId, done);
                    else if (action.dataset.kind === "payment") await deps.money.setPayablePaid(id as PayableId, done);
                    else if (action.dataset.kind === "prep") await deps.preparation.setCompleted(id as WorkItemId, done);
                    else if (action.dataset.kind === "goal") await deps.goalsHabits.setGoalCompleted(id as WorkItemId, done);
                    else await deps.tasks.setCompleted(id as WorkItemId, done);
                    break;
                }
                case "habit":
                    await deps.travel.setHabitSatisfied(id as HabitId, journey.trip.id, journey.today, !wasOn);
                    break;
            }
            this.context.changed();
            // Only the last of several quick taps repaints, so earlier saves don't flicker later ticks back.
            if (this.ticksWaiting <= 1) await this.refresh();
            else this.unread = true;
        }
        catch (error) {
            toast(errorMessage(error), undefined, "bad");
            // Put back anything shown ahead of saving.
            await this.refresh().catch(() => undefined);
        }
    }

    private async onClick(event: Event): Promise<void> {
        const action = closestAction(event);
        const journey = this.journey;
        if (!action || !journey) return;
        if (action.dataset.focusGroup) {
            try { sessionStorage.setItem(FOCUS_GROUP_KEY, action.dataset.focusGroup); }
            catch { /* It simply opens at the top. */ }
            return;
        }
        const heldKey = action.dataset.id ?? action.dataset.groupName;
        if (this.held && action.matches("[data-thing], [data-group-name]") && heldKey === this.held.key && Date.now() - this.held.at < 1000) { this.held = undefined; return; }
        // A tick shows at once; its save waits its turn behind any earlier one.
        if (TICKS.includes(action.dataset.act ?? "")) {
            const wasOn = action.getAttribute("aria-pressed") === "true";
            if (action.dataset.act === "group-toggle") haptic(wasOn ? 6 : [8, 40, 14]);
            else haptic();
            anticipate(action);
            this.ticksWaiting += 1;
            try { await this.saveInTurn(() => this.saveTick(action, wasOn)); }
            finally { this.ticksWaiting -= 1; }
            return;
        }
        const deps = this.context.deps;
        const tripId = journey.trip.id;
        try {
            switch (action.dataset.act) {
                case "mode":
                    this.mode = action.dataset.mode as ThingsMode;
                    haptic(4);
                    await this.refresh();
                    return;
                case "group-add":
                    this.adding = action.dataset.group ?? "";
                    this.paint();
                    return;
                case "day":
                    this.day = action.dataset.date;
                    this.dayChosen = true;
                    haptic(4);
                    this.paint();
                    // a marker on the hero's bow opens its day in Days
                    if (action.dataset.from === "hero") this.root?.querySelector("#chapter-days")?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
                    return;
                case "chapter":
                    haptic(4);
                    this.root?.querySelector(`#chapter-${action.dataset.chapter ?? ""}`)?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
                    return;
                case "page":
                    openPage(this.context, journey, () => this.refresh());
                    return;
                case "check-guesses":
                    openGuesses(this.context, journey, () => this.refresh());
                    return;
                case "sort-unsorted":
                    await openSort(this.context, journey, () => this.refresh());
                    return;
                case "to-group":
                    haptic(4);
                    scrollToGroup(this.root ?? document, action.dataset.group ?? "", !reducedMotion());
                    return;
                case "group-new":
                    this.adding = "";
                    this.paint();
                    return;
                case "lost-thing":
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
                case "open-moment": {
                    const id = action.dataset.id ?? "";
                    const refresh = () => this.refresh();
                    if (action.dataset.kind === "event") await openEventSheet(this.context, journey.trip, id as ItineraryEventId, refresh);
                    else if (action.dataset.kind === "habit") await openIntentSheet(this.context, id, refresh);
                    else if (action.dataset.kind === "task") await openTaskSheet(this.context, journey.trip, id as WorkItemId, refresh);
                    else if (action.dataset.kind === "prep") await openPrepSheet(this.context, id as WorkItemId, refresh);
                    else if (action.dataset.kind === "payment") await openPayableSheet(this.context, journey.trip, id as PayableId, refresh);
                    return;
                }
                case "library":
                    await openLibrarySheet(this.context, journey.trip.id, new Set(journey.packing.entries.map((entry) => entry.item.id)), () => this.refresh());
                    return;
                case "to-plan":
                    this.root?.querySelector("#chapter-days")?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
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
            // Put back anything shown ahead of saving.
            await this.refresh().catch(() => undefined);
        }
    }
}

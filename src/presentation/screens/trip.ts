import {
  toggleThing,
  type JourneyModel,
  type PackingEntry,
  type ShelfTrip,
  type ThingsMode,
  type TimelineEntry,
  type TimelineGroup,
} from "../../application";
import type { ItemId, ItineraryEventId, TripId, TripItemId, WorkItemId } from "../../domain";
import type { Screen, ScreenContext } from "../contracts";
import { closestAction, errorMessage, haptic, html, morph, type SafeHtml } from "../dom";
import { clock, dayName, money, plural } from "../format";
import { icon } from "../icons";
import { tripHue } from "../sky";
import { emptyNote, progressRing, toast } from "../ui";
import { hero } from "../views/hero";
import { openItemSheet } from "../views/item-sheet";
import { openMoneySheet } from "../views/money-sheet";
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

    constructor(private readonly context: ScreenContext, private readonly tripId: TripId) {}

    async mount(root: HTMLElement): Promise<void> {
        this.root = root;
        root.addEventListener("click", (event) => { void this.onClick(event); });
        root.addEventListener("contextmenu", (event) => {
            const row = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-thing]") : null;
            if (!row) return;
            event.preventDefault();
            this.openThing(row.dataset.thing as TripItemId);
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
                ${this.thingsCard(journey)}
                ${this.planCard(journey)}
                ${this.moneyCard(journey)}
                ${this.notesCard(journey)}
            </div>`);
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
                        <p class="card__sub">${hasAny ? copy.progress(things.done.length, things.total) : "Nothing on the list yet"}</p>
                    </div>
                    ${hasAny ? progressRing(things.percent, 52, copy.progress(things.done.length, things.total)) : ""}
                </header>
                ${hasAny ? "" : this.quickStart(essentials)}
                ${things.pending.length
                    ? html`<ul class="things__list" role="list">${things.pending.map((entry) => this.thingRow(entry, false))}</ul>`
                    : hasAny ? html`<p class="things__all-done">${icon("check", "icon icon--sm")} ${copy.empty}</p>` : ""}
                ${things.mode === "pack" && journey.suggestions.length && hasAny ? this.suggestions(journey) : ""}
                ${things.done.length ? html`
                    <details class="fold" data-keep-open>
                        <summary>${copy.doneLabel} <span class="fold__count">${things.done.length}</span></summary>
                        <ul class="things__list things__list--done" role="list">${things.done.map((entry) => this.thingRow(entry, true))}</ul>
                    </details>` : ""}
                ${things.aside.length ? html`
                    <details class="fold fold--quiet" data-keep-open>
                        <summary>${things.mode === "pack" ? "Already on the way" : "Stayed at home"} <span class="fold__count">${things.aside.length}</span></summary>
                        <ul class="things__list things__list--aside" role="list">${things.aside.map((entry) => this.thingRow(entry, true, true))}</ul>
                    </details>` : ""}
                ${hasAny ? this.thingsActions(journey) : ""}
            </section>`;
    }

    private thingRow(entry: PackingEntry, done: boolean, inert = false): SafeHtml {
        const meta = [entry.tripItem.quantity > 1 ? `× ${entry.tripItem.quantity}` : "", entry.tripItem.bag ?? "", entry.tripItem.notes ?? ""].filter(Boolean).join(" · ");
        return html`<li class="thing ${done ? "is-done" : ""}" data-key="${entry.tripItem.id}" data-thing="${entry.tripItem.id}">
            <button class="thing__toggle" type="button" ${inert ? "disabled" : ""} data-act="toggle" data-id="${entry.tripItem.id}" aria-pressed="${done ? "true" : "false"}">
                <span class="tick" aria-hidden="true">${icon("check", "icon icon--tick")}</span>
                <span class="thing__name">${entry.item.name}</span>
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
            <p class="suggest__label">Usually with you</p>
            <div class="suggest__chips">${journey.suggestions.slice(0, 8).map((suggestion) => html`
                <button class="chip chip--add" type="button" data-act="suggest" data-id="${suggestion.item.id}" data-key="suggest-${suggestion.item.id}">${icon("plus", "icon icon--xs")}${suggestion.item.name}</button>`)}</div>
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
                return html`<div class="card__actions"><button class="btn btn--primary" type="button" data-act="sweep" data-mode="away">${icon("leave")} Leaving somewhere? Check everything</button></div>`;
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
            <ul class="timeline__list" role="list">${group.entries.map((entry) => this.timelineRow(entry))}</ul>
        </div>`;
    }

    private timelineRow(entry: TimelineEntry): SafeHtml {
        const time = entry.at && entry.timeZone && !entry.allDay ? clock(entry.at, entry.timeZone) : "";
        return html`<li class="moment moment--${entry.kind} ${entry.done ? "is-done" : ""}" data-key="${entry.kind}-${entry.id}">
            <button class="moment__toggle" type="button" data-act="complete" data-kind="${entry.kind}" data-id="${entry.id}" data-done="${entry.done ? "1" : "0"}" aria-pressed="${entry.done ? "true" : "false"}">
                <span class="tick" aria-hidden="true">${icon("check", "icon icon--tick")}</span>
                <span class="moment__time">${time || (entry.kind === "event" ? "" : icon(entry.important ? "sparkle" : "task", "icon icon--xs"))}</span>
                <span class="moment__title">${entry.title}</span>
                ${entry.location ? html`<span class="moment__where">${icon("pin", "icon icon--xs")}${entry.location}</span>` : ""}
            </button>
        </li>`;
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

    private notesCard(journey: JourneyModel): SafeHtml {
        if (!journey.notes.length) return html``;
        return html`<section class="card notes" aria-labelledby="notes-title">
            <h2 class="card__title" id="notes-title">Notes</h2>
            <ul class="notes__list" role="list">${journey.notes.map((note) => html`<li data-key="${note.id}"><p>${note.content}</p><time>${dayName(note.occurredAt.slice(0, 10), journey.today)}</time></li>`)}</ul>
        </section>`;
    }

    // ------------------------------------------------------------ actions

    private openThing(id: TripItemId): void {
        const entry = this.journey?.packing.entries.find((candidate) => candidate.tripItem.id === id);
        if (entry) openItemSheet(this.context, entry, () => this.refresh());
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
                case "toggle":
                    haptic();
                    await toggleThing(deps.packing, action.dataset.id as TripItemId, journey.things.mode);
                    break;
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
                    else if (action.dataset.kind === "prep") await deps.preparation.setCompleted(id as WorkItemId, done);
                    else await deps.tasks.setCompleted(id as WorkItemId, done);
                    break;
                }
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

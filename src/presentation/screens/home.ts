import { Routes, type HomeModel, type JourneyModel, type ShelfTrip, type ThingsMode } from "../../application";
import type { Screen, ScreenContext } from "../contracts";
import { closestAction, errorMessage, html, morph, type SafeHtml } from "../dom";
import { clock, dateRange, dayName, money, plural, until } from "../format";
import { icon } from "../icons";
import { skyFor, tripHue } from "../sky";
import { progressRing, toast } from "../ui";
import { hero } from "../views/hero";
import { openSweep } from "../views/sweep";
import { openTripEditor } from "../views/trip-editor";

function greeting(hour: number): string {
    if (hour < 5) return "Still up";
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
}

export class HomeScreen implements Screen {
    private root: HTMLElement | null = null;
    private model: HomeModel | undefined;

    constructor(private readonly context: ScreenContext) {}

    async mount(root: HTMLElement): Promise<void> {
        this.root = root;
        root.addEventListener("click", (event) => { void this.onClick(event); });
        await this.refresh();
    }

    async refresh(): Promise<void> {
        this.model = await this.context.deps.journeys.home();
        this.context.setCaptureTarget(this.model.focus?.trip);
        this.paint();
    }

    private paint(): void {
        if (!this.root || !this.model) return;
        const model = this.model;
        const now = new Date();
        morph(this.root, html`
            <div class="page home">
                <header class="masthead">
                    <p class="masthead__brand">Ayana</p>
                    <a class="icon-btn" href="#/settings" aria-label="Settings">${icon("settings")}</a>
                </header>
                ${model.focus ? this.focus(model.focus, now) : this.welcome(now)}
                ${model.libraryCount === 0 ? this.libraryInvite() : ""}
                ${model.inboxCount ? html`<a class="card card--link inbox-note" href="#/inbox">${icon("inbox")}<span>${plural(model.inboxCount, "thing")} waiting in your inbox</span>${icon("arrow", "icon icon--sm")}</a>` : ""}
                ${this.shelf(model.shelf, Boolean(model.focus))}
            </div>`);
    }

    private welcome(now: Date): SafeHtml {
        const hour = now.getHours();
        return html`<section class="hero hero--full hero--welcome" data-sky="${skyFor(hour)}" style="--hue:168">
            <div class="hero__sky" aria-hidden="true"></div>
            <div class="hero__text">
                <p class="hero__eyebrow">${greeting(hour)}</p>
                <h1 class="hero__title" tabindex="-1" data-focus-target>Where to next?</h1>
                <p class="hero__meta">Ayana keeps track of what you carry, what's planned and what you've spent, so nothing gets left behind.</p>
            </div>
            <button class="btn btn--on-sky" type="button" data-act="new-trip">${icon("plus")} Plan a journey</button>
        </section>`;
    }

    private focus(journey: JourneyModel, now: Date): SafeHtml {
        return html`
            <h1 class="visually-hidden" tabindex="-1" data-focus-target>${journey.trip.name}</h1>
            ${hero(journey, { size: "card", href: Routes.trip(journey.trip.id) })}
            ${journey.reminders.map((entry) => html`<a class="reminder" href="${Routes.trip(journey.trip.id)}" data-key="reminder-${entry.id}">
                <span class="reminder__pulse" aria-hidden="true"></span>
                <span class="reminder__text"><small>${entry.at ? until(entry.at) || "now" : ""}${entry.location ? ` · ${entry.location}` : ""}</small><strong>${entry.title}</strong></span>
                <span class="reminder__time">${entry.at && entry.timeZone ? clock(entry.at, entry.timeZone) : ""}</span>
            </a>`)}
            ${journey.pinned.slice(0, 2).map((note) => html`<blockquote class="pinned" data-key="pinned-${note.id}">${icon("sparkle", "icon icon--xs")}<p>${note.content}</p></blockquote>`)}
            ${this.moment(journey)}
            ${journey.next ? this.next(journey, now) : ""}
            ${this.moneyLine(journey)}`;
    }

    /** The one thing that matters right now, depending on where you are in the journey. */
    private moment(journey: JourneyModel): SafeHtml {
        const things = journey.things;
        const total = journey.packing.entries.length;
        const withMe = journey.packing.summary.counts["with-me"];
        const card = (title: string, sub: string, action: SafeHtml, ring?: SafeHtml) => html`
            <section class="card moment-card" style="--hue:${tripHue(journey.trip.id)}">
                <div class="moment-card__text">
                    <h2 class="card__title">${title}</h2>
                    <p class="card__sub">${sub}</p>
                </div>
                ${ring ?? ""}
                <div class="moment-card__action">${action}</div>
            </section>`;
        const sweep = (mode: ThingsMode, label: string) => html`<button class="btn btn--primary" type="button" data-act="sweep" data-mode="${mode}" data-trip="${journey.trip.id}">${label}</button>`;
        const open = (label: string) => html`<a class="btn btn--primary" href="${Routes.trip(journey.trip.id)}">${label}</a>`;
        if (total === 0) {
            return card("Nothing to pack yet", "Start from your essentials or a past trip, in one tap.", open("Start the list"));
        }
        switch (things.mode) {
            case "pack":
                return things.pending.length
                    ? card("Pack", `${things.done.length} of ${things.total} packed`, sweep("pack", "Pack one by one"), progressRing(things.percent, 64))
                    : card("All packed", `${plural(total, "thing")} ready to go`, open("Review"), progressRing(100, 64));
            case "away":
                return card("With you", `${plural(withMe, "thing")} travelling with you`, sweep("away", "Leaving somewhere? Check"));
            case "return":
                return card("Pack for home", `${things.done.length} of ${things.total} packed`, sweep("return", "Start"), progressRing(things.percent, 64));
            case "home":
                return things.pending.length
                    ? card("Unpack", `${things.done.length} of ${things.total} home`, sweep("home", "Start"), progressRing(things.percent, 64))
                    : card("Home", "Everything made it back.", open("Look back"), progressRing(100, 64));
        }
    }

    private next(journey: JourneyModel, now: Date): SafeHtml {
        const entry = journey.next;
        if (!entry?.at) return html``;
        const zone = entry.timeZone ?? journey.trip.timeZone;
        const day = dayName(new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(entry.at)), journey.today);
        return html`<a class="card card--link next" href="${Routes.trip(journey.trip.id)}">
            <span class="next__icon" aria-hidden="true">${icon(entry.kind === "event" ? "calendar" : "task")}</span>
            <span class="next__text"><small>Next · ${day} ${clock(entry.at, zone)}</small><strong>${entry.title}</strong></span>
            <span class="next__when">${until(entry.at, now)}</span>
        </a>`;
    }

    private moneyLine(journey: JourneyModel): SafeHtml {
        const { summary, settings } = journey.money;
        if (summary.actual === 0 && summary.planned === undefined) return html``;
        const figure = summary.remaining !== undefined
            ? `${money(Math.abs(summary.remaining), settings.currency)} ${summary.remaining < 0 ? "over" : "left"}`
            : `${money(summary.actual, settings.currency)} spent`;
        return html`<a class="card card--link money-line" href="${Routes.trip(journey.trip.id)}">
            ${icon("wallet")}<span><strong>${figure}</strong>${summary.spentToday ? ` · ${money(summary.spentToday, settings.currency)} today` : ""}</span>
        </a>`;
    }

    private libraryInvite(): SafeHtml {
        return html`<section class="card invite">
            <h2 class="card__title">What do you always carry?</h2>
            <p class="card__sub">Start with a common set (passport, charger, toothbrush…) and star what should join every journey.</p>
            <div class="card__actions">
                <button class="btn btn--soft" type="button" data-act="starter">${icon("sparkle")} Add common things</button>
                <a class="btn btn--quiet" href="#/things">Add my own</a>
            </div>
        </section>`;
    }

    private shelf(trips: readonly ShelfTrip[], hasFocus: boolean): SafeHtml {
        if (!hasFocus && trips.length === 0) return html``;
        const label = (entry: ShelfTrip) => entry.status === "active" ? "Now" : entry.status === "upcoming" ? "Coming up" : "Remembered";
        return html`<section class="shelf" aria-labelledby="shelf-title">
            <div class="shelf__head">
                <h2 class="section-label" id="shelf-title">${hasFocus ? "Other journeys" : "Journeys"}</h2>
                ${trips.length > 3 ? html`<a class="link" href="#/journeys">See all</a>` : ""}
            </div>
            <div class="shelf__row">
                ${trips.slice(0, 8).map((entry) => html`<a class="postcard" data-key="${entry.trip.id}" href="${Routes.trip(entry.trip.id)}" style="--hue:${tripHue(entry.trip.id)}">
                    <span class="postcard__status">${label(entry)}</span>
                    <strong class="postcard__name">${entry.trip.name}</strong>
                    ${entry.now
                        ? html`<span class="postcard__dates">Day ${entry.now.dayNumber ?? 1} of ${entry.now.dayCount}</span>
                            ${entry.now.next ? html`<span class="postcard__next">${entry.now.next.at && entry.now.next.timeZone && !entry.now.next.allDay ? `${clock(entry.now.next.at, entry.now.next.timeZone)} · ` : ""}${entry.now.next.title}</span>` : ""}`
                        : html`<span class="postcard__dates">${dateRange(entry.trip.startDate, entry.trip.endDate)}</span>`}
                </a>`)}
                <button class="postcard postcard--new" type="button" data-act="new-trip">${icon("plus")}<span>New journey</span></button>
            </div>
        </section>`;
    }

    private async onClick(event: Event): Promise<void> {
        const action = closestAction(event);
        if (!action) return;
        try {
            switch (action.dataset.act) {
                case "new-trip":
                    openTripEditor(this.context);
                    return;
                case "starter": {
                    const added = await this.context.deps.library.addStarterItems();
                    this.context.changed();
                    toast(`${plural(added, "thing")} added to your things. Star the ones you always bring.`, { label: "Open", run: () => this.context.deps.router.go(Routes.things) }, "good");
                    await this.refresh();
                    return;
                }
                case "sweep": {
                    const focus = this.model?.focus;
                    if (focus) openSweep(this.context, focus, action.dataset.mode as ThingsMode, () => { void this.refresh(); });
                    return;
                }
            }
        }
        catch (error) {
            toast(errorMessage(error), undefined, "bad");
        }
    }
}

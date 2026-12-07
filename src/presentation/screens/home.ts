import { prepareSideTrips, sideTripSquares, listenForSideTripNames, type SideTripPicture } from "../views/side-trips";
import type { EverydayModel } from "../../application/services/everyday";
import { whenLayoutChanges } from "../device";
import { marksFor } from "../shortcut";
import { type HomeModel, type JourneyModel, Routes, type ShelfTrip, type ThingsMode, Time } from "../../application";
import type { Screen, ScreenContext } from "../contracts";
import { closestAction, errorMessage, html, morph, type SafeHtml } from "../dom";
import { clock, dateRange, plural, until } from "../format";
import { icon } from "../icons";
import { skyFor, tripHue } from "../sky";
import { tip, toast } from "../ui";
import { locationAsk } from "../location";
import { FOCUS_CHAPTER_KEY, homeTiles } from "../views/chapters";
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
    private sidePictures: readonly SideTripPicture[] = [];
    private root: HTMLElement | null = null;
    private model: HomeModel | undefined;
    private everyday: EverydayModel | undefined;

    constructor(private readonly context: ScreenContext) {}

    async mount(root: HTMLElement): Promise<void> {
        this.root = root;
        listenForSideTripNames(root);
        root.addEventListener("click", (event) => { void this.onClick(event); });
        whenLayoutChanges(root, () => this.paint());
        await this.refresh();
    }

    async refresh(): Promise<void> {
        [this.model, this.everyday] = await Promise.all([this.context.deps.journeys.home(), this.context.deps.everyday.catalog()]);
        const focus = this.model.focus;
        this.sidePictures = prepareSideTrips(focus?.sideTrips);
        this.context.setCaptureTarget(focus?.trip, focus ? marksFor(focus) : undefined);
        this.paint();
    }

    private paint(): void {
        if (!this.root || !this.model) return;
        const model = this.model;
        const now: Temporal.Instant = Time.now();
        const family = new Set<string>();
        const includeChildren = (journey: JourneyModel) => { for (const child of journey.sideTrips ?? []) { family.add(child.trip.id); includeChildren(child); } };
        if (model.focus) includeChildren(model.focus);
        morph(this.root, html`
            <div class="page home">
                <header class="masthead">
                    <p class="masthead__brand">Ayana</p>
                    <span class="masthead__actions">
                        <a class="icon-btn" href="#/guide" aria-label="How Ayana works">${icon("help")}</a>
                        <a class="icon-btn" href="#/settings" aria-label="Settings">${icon("settings")}</a>
                    </span>
                </header>
                ${model.focus ? this.focus(model.focus) : this.welcome(now)}
                ${model.focus ? "" : tip("welcome", html`New here? <a href="#/guide">See how Ayana works</a>: every part, with examples to try.`)}
                ${model.libraryCount === 0 ? this.libraryInvite() : ""}
                ${model.inboxCount ? html`<a class="card card--link inbox-note" href="#/inbox">${icon("inbox")}<span>${plural(model.inboxCount, "thing")} waiting in your inbox</span>${icon("arrow", "icon icon--sm")}</a>` : ""}
                ${this.everyday?.openCount ? html`<a class="card card--link inbox-note" href="#/everyday">${icon("calendar")}<span>Everyday · ${this.everyday.openCount} open${this.everyday.dueCount ? ` · ${this.everyday.dueCount} due` : ""}</span>${icon("arrow", "icon icon--sm")}</a>` : ""}
                ${this.shelf(model.shelf.filter((entry) => !family.has(entry.trip.id)), Boolean(model.focus))}
            </div>`);
    }

    private welcome(now: Temporal.Instant): SafeHtml {
        const hour = Time.zonedParts(now, Time.systemTimeZone()).hour;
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

    private focus(journey: JourneyModel): SafeHtml {
        return html`
            <h1 class="visually-hidden" tabindex="-1" data-focus-target>${journey.trip.name}</h1>
            ${this.sidePictures.length ? html`<div class="home-focus">${hero(journey, { size: "card", href: Routes.trip(journey.trip.id) })}${sideTripSquares(this.sidePictures)}</div>` : hero(journey, { size: "card", href: Routes.trip(journey.trip.id) })}
            ${locationAsk()}
            ${journey.reminders.map((entry) => html`<a class="reminder" href="${Routes.trip(journey.trip.id)}" data-key="reminder-${entry.id}">
                <span class="reminder__pulse" aria-hidden="true"></span>
                <span class="reminder__text"><small>${entry.at ? until(entry.at) || "now" : ""}${entry.location ? ` · ${entry.location}` : ""}</small><strong>${entry.title}</strong></span>
                <span class="reminder__time">${entry.at && entry.timeZone ? clock(entry.at, entry.timeZone) : ""}</span>
            </a>`)}
            ${journey.pinned.slice(0, 2).map((note) => html`<blockquote class="pinned" data-key="pinned-${note.id}">${icon("sparkle", "icon icon--xs")}<p>${note.content}</p></blockquote>`)}
            ${tip("home", html`Each tile opens the journey right at that part. New here? <a href="#/guide">See how Ayana works</a>.`)}
            ${homeTiles(journey)}`;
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
        // A tile opens its journey at that part.
        const tile = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-chapter]") : null;
        if (tile?.dataset.chapter) {
            try { sessionStorage.setItem(FOCUS_CHAPTER_KEY, tile.dataset.chapter); }
            catch { /* The journey simply opens at the top. */ }
        }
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

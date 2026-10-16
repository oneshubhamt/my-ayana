import { Routes, type HomeModel } from "../../application";
import type { Screen, ScreenContext } from "../contracts";
import { closestAction, html, morph } from "../dom";
import { dateRange, plural } from "../format";
import { icon } from "../icons";
import { tripHue } from "../sky";
import { openTripEditor } from "../views/trip-editor";

/** Every journey, grouped by now, coming up and remembered. */
export class JourneysScreen implements Screen {
    private root: HTMLElement | null = null;
    private model: HomeModel | undefined;

    constructor(private readonly context: ScreenContext) {}

    async mount(root: HTMLElement): Promise<void> {
        this.root = root;
        this.context.setCaptureTarget(undefined);
        root.addEventListener("click", (event) => {
            if (closestAction(event)?.dataset.act === "new-trip") openTripEditor(this.context);
        });
        await this.refresh();
    }

    async refresh(): Promise<void> {
        this.model = await this.context.deps.journeys.home();
        this.paint();
    }

    private paint(): void {
        if (!this.root || !this.model) return;
        const all = [...(this.model.focus ? [{ trip: this.model.focus.trip, status: this.model.focus.temporal, itemCount: this.model.focus.packing.entries.length }] : []), ...this.model.shelf];
        const groups = [
            { label: "Now", entries: all.filter((entry) => entry.status === "active") },
            { label: "Coming up", entries: all.filter((entry) => entry.status === "upcoming").sort((a, b) => (a.trip.startDate ?? "").localeCompare(b.trip.startDate ?? "")) },
            { label: "Dates open", entries: all.filter((entry) => entry.status === "unscheduled") },
            { label: "Remembered", entries: all.filter((entry) => entry.status === "past").sort((a, b) => (b.trip.endDate ?? "").localeCompare(a.trip.endDate ?? "")) },
        ].filter((group) => group.entries.length);
        morph(this.root, html`<div class="page">
            <nav class="topbar"><a class="topbar__back" href="#/">${icon("back")}<span>Home</span></a></nav>
            <header class="page-head">
                <h1 class="page-head__title" tabindex="-1" data-focus-target>Journeys</h1>
            </header>
            ${groups.map((group) => html`<section class="journey-group">
                <h2 class="section-label">${group.label}</h2>
                <div class="journey-grid">${group.entries.map((entry) => html`<a class="postcard postcard--wide" data-key="${entry.trip.id}" href="${Routes.trip(entry.trip.id)}" style="--hue:${tripHue(entry.trip.id)}">
                    <strong class="postcard__name">${entry.trip.name}</strong>
                    <span class="postcard__dates">${dateRange(entry.trip.startDate, entry.trip.endDate)}</span>
                    <span class="postcard__status">${entry.itemCount ? plural(entry.itemCount, "thing") : "No things yet"}</span>
                </a>`)}</div>
            </section>`)}
            <button class="btn btn--soft btn--wide" type="button" data-act="new-trip">${icon("plus")} New journey</button>
        </div>`);
    }
}

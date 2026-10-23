import { Routes, type JourneyModel } from "../../application";
import { html, trusted, swallowNextClick, type SafeHtml } from "../dom";
import { dateRange } from "../format";
import { drawHero } from "../hero/draw";

export interface SideTripPicture { readonly journey: JourneyModel; readonly picture: SafeHtml }
/** Prepared when the read model arrives. No live hero registration, motion or timers. */
export function prepareSideTrips(journeys: readonly JourneyModel[] = []): readonly SideTripPicture[] {
    return journeys.map((journey) => {
        const picture = drawHero(journey, { width: 160, height: 160, compact: true, still: true });
        return { journey, picture: html`<span class="side-trip__picture" aria-hidden="true"><span class="side-trip__canvas" style="background:${picture.backdrop}">${trusted(picture.svg)}</span></span>` };
    });
}
export function sideTripSquares(pictures: readonly SideTripPicture[]) {
    return pictures.length ? html`<nav class="side-trip-squares" aria-label="Side trips">${pictures.map(({ journey, picture }) => html`<a class="side-trip-thumb" data-key="side-${journey.trip.id}" href="${Routes.trip(journey.trip.id)}" aria-label="${journey.trip.name}" title="${journey.trip.name}">${picture}<span class="side-trip__name" aria-hidden="true">${journey.trip.name}</span></a>`)}</nav>` : html``;
}
export function sideTripSection(pictures: readonly SideTripPicture[]) {
    return pictures.length ? html`<section class="card chapter" id="chapter-side-trips" aria-label="Side trips" aria-labelledby="side-trips-title"><h2 class="card__title" id="side-trips-title">Side trips</h2><div class="side-trip-strips">${pictures.map(({ journey, picture }) => html`<a class="side-trip-strip" data-key="side-${journey.trip.id}" href="${Routes.trip(journey.trip.id)}">${picture}<span><strong>${journey.trip.name}</strong><small>${dateRange(journey.trip.startDate, journey.trip.endDate)}</small></span></a>`)}</div></section>` : html``;
}
/** Touch holds reveal the same name as hover/focus, without following the link. */
export function listenForSideTripNames(root: HTMLElement) {
    let timer: number | undefined, pressed: HTMLElement | undefined, held = false, x = 0, y = 0;
    const cancel = () => { window.clearTimeout(timer); pressed = undefined; held = false; };
    root.addEventListener("pointerdown", (event) => {
        cancel();
        pressed = event.target instanceof Element ? event.target.closest<HTMLElement>(".side-trip-thumb") ?? undefined : undefined;
        if (!pressed || event.button !== 0) return;
        x = event.clientX; y = event.clientY;
        timer = window.setTimeout(() => { if (pressed) { held = true; pressed.classList.add("is-named"); } }, 500);
    });
    root.addEventListener("pointermove", (event) => { if (Math.hypot(event.clientX - x, event.clientY - y) > 10) { pressed?.classList.remove("is-named"); cancel(); } });
    root.addEventListener("pointerup", () => {
        if (held) { swallowNextClick(); const named = pressed; window.setTimeout(() => named?.classList.remove("is-named"), 1800); }
        cancel();
    });
    root.addEventListener("pointercancel", () => { pressed?.classList.remove("is-named"); cancel(); });
    root.addEventListener("contextmenu", (event) => { if (held) event.preventDefault(); });
}

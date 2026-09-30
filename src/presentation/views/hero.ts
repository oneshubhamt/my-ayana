import type { JourneyModel } from "../../application";
import { html, trusted, type SafeHtml } from "../dom";
import { dateRange, localClock } from "../format";
import { wideScreen } from "../device";
import { arcPath, arcPoint, journeyProgress, skyFor, tripHue, type ArcWidth } from "../sky";

export function eyebrow(journey: JourneyModel): string {
    switch (journey.phase) {
        case "before":
            return journey.daysUntil === 1 ? "Tomorrow" : `In ${journey.daysUntil ?? 0} days`;
        case "away":
            return `Day ${journey.dayNumber ?? 1} of ${journey.dayCount} · ${localClock(journey.localHour, journey.localMinute)} there`;
        case "return":
            return journey.dayCount > 1 ? `Last day · heading home` : "Today";
        case "after":
            return journey.daysSince === 1 ? "Back since yesterday" : `Back ${journey.daysSince ?? 0} days`;
    }
}

const STARS = trusted(Array.from({ length: 18 }, (_, index) => {
    const x = (index * 53) % 100;
    // Keep the upper left clear: that is where the title and dates sit.
    const y = x < 62 ? 34 + ((index * 29) % 24) : (index * 29) % 55;
    const size = index % 3 === 0 ? 2 : 1.2;
    return `<i style="left:${x}%;top:${y}%;width:${size}px;height:${size}px;animation-delay:${(index % 6) * 0.7}s"></i>`;
}).join(""));

export function horizon(journey: JourneyModel): SafeHtml {
    const progress = journeyProgress(journey.dayNumber, journey.dayCount, journey.phase, journey.localHour + journey.localMinute / 60);
    // On a wide screen the horizon is wider and lower, so the sky doesn't grow taller than the window.
    const width: ArcWidth = wideScreen() ? 640 : 320;
    const point = arcPoint(progress, width);
    const night = skyFor(journey.localHour) === "night";
    const path = arcPath(width);
    return html`<svg class="horizon" viewBox="0 0 ${width} 120" role="img" aria-label="${Math.round(progress * 100)}% of the way through the journey">
        <path class="horizon__ground" d="M0 110 H${width}"/>
        <path class="horizon__ahead" d="${path}" pathLength="100"/>
        <path class="horizon__done" d="${path}" pathLength="100" style="stroke-dasharray:${(progress * 100).toFixed(2)} 100"/>
        <circle class="horizon__stop" cx="16" cy="104" r="3.5"/>
        <circle class="horizon__stop" cx="${width - 16}" cy="104" r="3.5"/>
        <g class="horizon__you" style="transform:translate(${point.x.toFixed(1)}px, ${point.y.toFixed(1)}px)">
            <circle class="horizon__glow" r="18"/>
            <circle class="horizon__body ${night ? "is-moon" : ""}" r="8"/>
        </g>
    </svg>`;
}

/** The sky-lit card that opens a journey. `size` is "full" on the trip page, "card" on home. */
export function hero(journey: JourneyModel, options: { size: "full" | "card"; href?: string }): SafeHtml {
    const sky = skyFor(journey.localHour);
    const title = options.size === "full"
        ? html`<h1 class="hero__title" tabindex="-1" data-focus-target>${journey.trip.name}</h1>`
        : html`<h2 class="hero__title">${journey.trip.name}</h2>`;
    const inner = html`
        <div class="hero__sky" aria-hidden="true">${sky === "night" ? html`<div class="stars">${STARS}</div>` : ""}</div>
        <div class="hero__text">
            <p class="hero__eyebrow">${eyebrow(journey)}</p>
            ${title}
            <p class="hero__meta">${dateRange(journey.trip.startDate, journey.trip.endDate)}${journey.trip.kind === "extended" ? " · extended stay" : ""}</p>
        </div>
        ${horizon(journey)}`;
    const style = `--hue:${tripHue(journey.trip.id)}`;
    return options.href
        ? html`<a class="hero hero--${options.size}" data-sky="${sky}" style="${style}" href="${options.href}">${inner}</a>`
        : html`<section class="hero hero--${options.size}" data-sky="${sky}" style="${style}">${inner}</section>`;
}

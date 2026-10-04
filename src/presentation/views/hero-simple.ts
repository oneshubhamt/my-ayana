import type { JourneyModel } from "../../application";
import { html, trusted, type SafeHtml } from "../dom";
import { dateRange } from "../format";
import { wideScreen } from "../device";
import { journeyProgress, tripHue, type SkyName } from "../sky";
import { eyebrow, heroDescription, hitLabel } from "../hero/words";
import { moonNames } from "../hero/preferences";

/**
 * The earlier, simpler hero, kept as a choice in Settings: a sky gradient, a sun (or moon) on a dotted
 * arc for the journey's progress, and the words. One thing it gained from the living sky: its colour
 * follows the sun's real height there, not fixed hours of the clock.
 */

/** The simple sky's palette for the sun's true height and side of noon. */
export function simpleSky(sunAltitude: number, hourAngle: number): SkyName {
    const morning = hourAngle < 0;
    if (sunAltitude < -8) return "night";
    if (sunAltitude < 4) return morning ? "dawn" : "dusk";
    if (sunAltitude < 15) return morning ? "morning" : "golden";
    return "day";
}

const STARS = trusted(Array.from({ length: 18 }, (_, index) => {
    const x = (index * 53) % 100;
    // Keep the upper left clear: that is where the title and dates sit.
    const y = x < 62 ? 34 + ((index * 29) % 24) : (index * 29) % 55;
    const size = index % 3 === 0 ? 2 : 1.2;
    return `<i style="left:${x}%;top:${y}%;width:${size}px;height:${size}px;animation-delay:${(index % 6) * 0.7}s"></i>`;
}).join(""));

type ArcWidth = 320 | 640;
function arcPoint(progress: number, width: ArcWidth): { x: number; y: number } {
    const t = Math.min(1, Math.max(0, progress)), end = width - 16, middle = width / 2;
    // Quadratic Bézier from (16,104) through control (middle,-28) to (end,104).
    return { x: (1 - t) * (1 - t) * 16 + 2 * (1 - t) * t * middle + t * t * end, y: (1 - t) * (1 - t) * 104 + 2 * (1 - t) * t * -28 + t * t * 104 };
}

export function horizon(journey: JourneyModel, night: boolean, interactive: boolean): SafeHtml {
    const progress = journeyProgress(journey.dayNumber, journey.dayCount, journey.phase, journey.localHour + journey.localMinute / 60);
    // On a wide screen the horizon is wider and lower, so the sky doesn't grow taller than the window.
    const width: ArcWidth = wideScreen() ? 640 : 320;
    const point = arcPoint(progress, width);
    const path = `M16 104 Q${width / 2} -28 ${width - 16} 104`;
    return html`<svg class="horizon" viewBox="0 0 ${width} 120" role="img" aria-label="${Math.round(progress * 100)}% of the way through the journey">
        <path class="horizon__ground" d="M0 110 H${width}"/>
        <path class="horizon__ahead" d="${path}" pathLength="100"/>
        <path class="horizon__done" d="${path}" pathLength="100" style="stroke-dasharray:${(progress * 100).toFixed(2)} 100"/>
        <circle class="horizon__stop" cx="16" cy="104" r="3.5"/>
        <circle class="horizon__stop" cx="${width - 16}" cy="104" r="3.5"/>
        <g class="horizon__you" style="transform:translate(${point.x.toFixed(1)}px, ${point.y.toFixed(1)}px)"${interactive ? html` role="button" tabindex="0" data-hero-act="${night ? "moon" : "sun"}" aria-label="${hitLabel(night ? "moon" : "sun", journey.sky, moonNames(), journey.phase === "after")}"` : ""}>
            <circle class="horizon__glow" r="18"/>
            <circle class="horizon__body ${night ? "is-moon" : ""}" r="8"/>
        </g>
    </svg>`;
}

export function simpleHero(journey: JourneyModel, options: { size: "full" | "card"; href?: string }): SafeHtml {
    const sky = simpleSky(journey.sky.sun.altitude, journey.sky.sun.hourAngle);
    const full = options.size === "full";
    const title = full
        ? html`<h1 class="hero__title" tabindex="-1" data-focus-target>${journey.trip.name}</h1>`
        : html`<h2 class="hero__title">${journey.trip.name}</h2>`;
    const brow = eyebrow(journey);
    const inner = html`
        <div class="hero__sky" aria-hidden="true">${sky === "night" ? html`<div class="stars">${STARS}</div>` : ""}</div>
        ${full ? html`<p class="visually-hidden">${heroDescription(journey, moonNames())}</p>` : ""}
        <div class="hero__text">
            <p class="hero__eyebrow">${brow}</p>
            ${title}
            <p class="hero__meta">${dateRange(journey.trip.startDate, journey.trip.endDate)}${journey.trip.kind === "extended" ? " · extended stay" : ""}</p>
        </div>
        ${horizon(journey, sky === "night", full)}
        ${full ? simpleStrip(journey, sky === "night", brow) : ""}`;
    const style = `--hue:${tripHue(journey.trip.id)}`;
    const data = `${options.size}:${journey.trip.id}`;
    return options.href
        ? html`<a class="hero hero--${options.size}" data-look="simple" data-hero="${data}" data-sky="${sky}" style="${style}" href="${options.href}">${inner}</a>`
        : html`<section class="hero hero--${options.size}" data-look="simple" data-hero="${data}" data-sky="${sky}" style="${style}">${inner}</section>`;
}

/** The slim card the simple hero folds into: its sky's colours, the sun or moon at the journey's point, the title and the day. */
function simpleStrip(journey: JourneyModel, night: boolean, brow: string): SafeHtml {
    const progress = journeyProgress(journey.dayNumber, journey.dayCount, journey.phase, journey.localHour + journey.localMinute / 60);
    const at = Math.min(0.96, Math.max(0.04, 0.05 + 0.9 * progress));
    const day = brow.split(" · ")[0] ?? "";
    return html`<button class="hero__strip" type="button" data-hero-act="unfold" tabindex="-1" aria-hidden="true" style="color:var(--sky-ink);background:linear-gradient(180deg, var(--sky-top), var(--sky-mid) 70%, var(--sky-low))" aria-label="${journey.trip.name}, ${day}. Show the whole sky">
        <span class="hero__strip-body" style="left:${(at * 100).toFixed(1)}%"><svg viewBox="-12 -12 24 24" aria-hidden="true"><circle r="11" fill="var(--sun-glow)"/><circle r="6" fill="var(--sun)"${night ? ' stroke="rgb(0 0 0 / .1)"' : ""}/></svg></span>
        <span class="hero__strip-title">${journey.trip.name}</span><span class="hero__strip-day">${day}</span>
    </button>`;
}

/** The simple hero, a minute on: its palette from the sun's height now, its stars, the eyebrow's clock, the arc. */
export function refreshSimpleHero(el: HTMLElement, journey: JourneyModel): void {
    const sky = simpleSky(journey.sky.sun.altitude, journey.sky.sun.hourAngle), full = el.classList.contains("hero--full");
    el.dataset.sky = sky;
    const back = el.querySelector(".hero__sky");
    if (back) back.innerHTML = sky === "night" ? `<div class="stars">${STARS.value}</div>` : "";
    const brow = el.querySelector(".hero__eyebrow");
    if (brow) brow.textContent = eyebrow(journey);
    const said = el.querySelector(".visually-hidden");
    if (said) said.textContent = heroDescription(journey, moonNames());
    const arc = el.querySelector(".horizon");
    if (arc) arc.outerHTML = horizon(journey, sky === "night", full).value;
}

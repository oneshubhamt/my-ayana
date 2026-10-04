import type { JourneyModel } from "../../application";
import { html, trusted, type SafeHtml } from "../dom";
import { heroLook } from "../hero/live";
import { eyebrow } from "../hero/words";
import { tripHue } from "../sky";

/**
 * The sky over a journey (HERO.md): the real sky there now, the bow of the journey, its land, and
 * the words on the land. `size` is "full" on the journey's page, "card" on Home, where the whole
 * card opens the journey.
 */
export function hero(journey: JourneyModel, options: { size: "full" | "card"; href?: string }): SafeHtml {
    const look = heroLook(journey, options.size);
    const title = options.size === "full"
        ? html`<h1 class="hero__title" tabindex="-1" data-focus-target>${journey.trip.name}</h1>`
        : html`<h2 class="hero__title">${journey.trip.name}</h2>`;
    const words = `color:${look.ink};--title:${(42 * look.s).toFixed(1)}px${look.shade ? `;text-shadow:${look.shade}` : ""}`;
    // the same picture is kept, on the page or ready: an empty place it fills, and nothing is drawn or compared again
    const scene = look.svg === undefined
        ? html`<div class="hero__scene" aria-hidden="true" data-sig="${look.sig}" data-kept data-morph-skip></div>`
        : html`<div class="hero__scene" aria-hidden="true" data-sig="${look.sig}">${trusted(look.svg)}</div>`;
    const inner = html`
        ${scene}
        <div class="hero__grain" aria-hidden="true"></div>
        <div class="hero__words" style="${words}">
            <p class="hero__eyebrow">${eyebrow(look.journey)}</p>
            ${title}
        </div>`;
    const style = `--hue:${tripHue(journey.trip.id)};height:${look.height}px`;
    const data = `${options.size}:${journey.trip.id}`;
    return options.href
        ? html`<a class="hero hero--${options.size}" data-hero="${data}" data-w="${look.width}" style="${style}" href="${options.href}">${inner}</a>`
        : html`<section class="hero hero--${options.size}" data-hero="${data}" data-w="${look.width}" style="${style}">${inner}</section>`;
}

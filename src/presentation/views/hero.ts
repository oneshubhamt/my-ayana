import type { JourneyModel } from "../../application";
import { html, trusted, type SafeHtml } from "../dom";
import { heroLook, remember } from "../hero/live";
import { eyebrow } from "../hero/words";
import { moonNames, skyStyle } from "../hero/preferences";
import { heroDescription, hitLabel, starLabel } from "../hero/words";
import { starHintSeen } from "../hero/preferences";
import { moonDisc, vecPA } from "../hero/bodies";
import { simpleHero } from "./hero-simple";
import { tripHue } from "../sky";

/**
 * The sky over a journey (HERO.md): the real sky there now, the bow of the journey, its land, and
 * the words on the land. `size` is "full" on the journey's page, "card" on Home, where the whole
 * card opens the journey.
 */
export function hero(journey: JourneyModel, options: { size: "full" | "card"; href?: string }): SafeHtml {
    if (skyStyle() === "simple") { remember(journey, options.size); return simpleHero(journey, options); }
    const look = heroLook(journey, options.size);
    const title = options.size === "full"
        ? html`<h1 class="hero__title" tabindex="-1" data-focus-target>${journey.trip.name}</h1>`
        : html`<h2 class="hero__title">${journey.trip.name}</h2>`;
    const words = `color:${look.ink};--title:${(42 * look.s).toFixed(1)}px${look.shade ? `;text-shadow:${look.shade}` : ""}`;
    // the same picture is kept, on the page or ready: an empty place it fills, and nothing is drawn or compared again
    const scene = look.svg === undefined
        ? html`<div class="hero__scene" aria-hidden="true" data-sig="${look.sig}" data-kept data-morph-skip></div>`
        : html`<div class="hero__scene" aria-hidden="true" data-sig="${look.sig}">${trusted(look.svg)}</div>`;
    const full = options.size === "full";
    const names = moonNames(), memory = journey.phase === "after", sky = look.journey.sky;
    // what can be tapped: real buttons over the picture, in a sensible order (the sun or moon, then the markers)
    const hits = full ? look.hits.map((hit) => {
        const place = `left:${(hit.x - hit.r).toFixed(1)}px;top:${(hit.y - hit.r).toFixed(1)}px;width:${(2 * hit.r).toFixed(1)}px;height:${(2 * hit.r).toFixed(1)}px`;
        if (hit.kind === "star") return html`<button class="hero__hit hero__hit--star" type="button" style="${place}" data-hero-act="star" data-star="${String(hit.star ?? 0)}" aria-label="${starLabel(look.journey, hit.star ?? 0)}"></button>`;
        const label = hitLabel(hit.kind, sky, names, memory, hit.date ? { date: hit.date, ...(hit.unit ? { unit: hit.unit } : {}) } : undefined);
        return hit.kind === "marker"
            ? html`<button class="hero__hit hero__hit--marker" type="button" style="${place}" data-act="day" data-date="${hit.date ?? ""}" data-from="hero" aria-label="${label}"></button>`
            : html`<button class="hero__hit" type="button" style="${place}" data-hero-act="${hit.kind}" aria-label="${label}"></button>`;
    }) : [];
    const brow = eyebrow(look.journey);
    const strip = full ? stripCard(look, journey, brow) : "";
    const inner = html`
        ${scene}
        <div class="hero__grain" aria-hidden="true"></div>
        ${full ? html`<p class="visually-hidden">${heroDescription(look.journey, names)}</p><div class="hero__hits">${hits}</div>` : ""}
        ${full && memory && look.hits.some((hit) => hit.kind === "star") && !starHintSeen() ? html`<p class="hero__hint">Tap a star to read that day</p>` : ""}
        <div class="hero__words" style="${words}">
            <p class="hero__eyebrow">${brow}</p>
            ${title}
        </div>
        ${strip}`;
    const style = `--hue:${tripHue(journey.trip.id)};height:${look.height}px;background:${look.backdrop}`;
    const tall = String(look.height);
    const data = `${options.size}:${journey.trip.id}`;
    return options.href
        ? html`<a class="hero hero--${options.size}" data-look="living" data-hero="${data}" data-w="${look.width}" data-h="${tall}" style="${style}" href="${options.href}">${inner}</a>`
        : html`<section class="hero hero--${options.size}" data-look="living" data-hero="${data}" data-w="${look.width}" data-h="${tall}" style="${style}">${inner}</section>`;
}

/** The slim card the hero folds into as you scroll (HERO.md §12): the sky's colour, a tiny true sun or moon at its place, the title and the day. */
function stripCard(look: ReturnType<typeof heroLook>, journey: JourneyModel, brow: string): SafeHtml {
    const strip = look.strip, sky = look.journey.sky;
    const moon = journey.phase === "after" ? sky.lastNight?.moon : sky.moon;
    const icon = strip.body?.kind === "sun"
        ? `<svg viewBox="-12 -12 24 24" aria-hidden="true"><circle r="11" fill="#ffd27a" fill-opacity=".35"/><circle r="5.5" fill="#ffc35a"/></svg>`
        : strip.body?.kind === "moon" && moon
            ? `<svg viewBox="-12 -12 24 24" aria-hidden="true">${moonDisc(`strip${journey.trip.id.slice(-6)}`, 8, moon.lit, vecPA(moon.brightLimb, moon.parallactic), vecPA(0, moon.parallactic), vecPA(270, moon.parallactic), { darkAlpha: 0.6 })}</svg>`
            : "";
    const day = brow.split(" · ")[0] ?? "";
    const style = `color:${strip.ink};background:linear-gradient(180deg, ${strip.top}, ${strip.mid} 70%, ${strip.hor})`;
    return html`<button class="hero__strip" type="button" data-hero-act="unfold" tabindex="-1" aria-hidden="true" style="${style}" aria-label="${journey.trip.name}, ${day}. Show the whole sky">
        ${icon && strip.body ? html`<span class="hero__strip-body" style="left:${(strip.body.at * 100).toFixed(1)}%">${trusted(icon)}</span>` : ""}
        <span class="hero__strip-title">${journey.trip.name}</span><span class="hero__strip-day">${day}</span>
    </button>`;
}

/**
 * The hero to the touch, the keyboard and a screen reader (HERO.md §12, §19 Access): the sun and moon
 * open a small card that takes the focus, is announced, closes with its ×, with Escape or a tap
 * elsewhere in the picture, and gives the focus back; and the hero folds into a slim card as you scroll.
 */
import { Astronomy, type JourneyModel } from "../../application";
import { html } from "../dom";
import { f1 } from "./colour";
import { moonNames, seeStarHint } from "./preferences";
import { notHereBecause } from "../location";
import { memoryStars } from "./memories";
import { Routes, Temporal } from "../../application";
import type { Scene } from "./scene";
import { moonCard, sunCard, type CardText } from "./words";

/** What a hero on the page was drawn from: its journey, and (for the living sky) its scene. */
export type HeroOf = (hero: HTMLElement) => { readonly journey: JourneyModel; readonly scene?: Scene } | undefined;

const openers = new WeakMap<HTMLElement, HTMLElement>();

function cardHtml(text: CardText, id: string): string {
    return html`<b id="${id}">${text.title}</b>${text.lines.map((line) => html`<span class="hero__card-line">${line}</span>`)}${text.note.map((line) => html`<span class="hero__card-note">${line}</span>`)}${text.why ? html`<a class="hero__card-why" href="${Routes.settings}">${text.why}</a>` : ""}`.value;
}

/** Today's course of the sun, drawn faintly while its card is open. */
function sunCourse(scene: Scene): string {
    const { sky } = scene, { latitude: lat, longitude: lon } = sky.place, segs: string[] = [];
    let seg = "", lastX: number | undefined;
    for (let t = sky.day.start; t <= sky.day.end; t += 5 * 60000) {
        const sun = Astronomy.sunAt(t, lat, lon);
        if (!scene.visible(sun.altitude)) { if (seg) segs.push(seg); seg = ""; lastX = undefined; continue; }
        const x = scene.X(sun.hourAngle), y = Math.min(scene.bodyY(sun.altitude, scene.sunR), scene.yH);
        if (lastX !== undefined && Math.abs(x - lastX) > scene.W / 2) { segs.push(seg); seg = ""; }
        seg += `${seg ? "L" : "M"}${f1(x)} ${f1(y)}`;
        lastX = x;
    }
    if (seg) segs.push(seg);
    return `<svg class="hero__course" viewBox="0 0 ${scene.W} ${scene.H}" width="${scene.W}" height="${scene.H}" aria-hidden="true"><path d="${segs.join("")}" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="1.2" stroke-dasharray="2 4" stroke-linecap="round"/></svg>`;
}

export function closeCard(hero: HTMLElement, giveFocusBack: boolean): void {
    hero.querySelector(".hero__card")?.remove();
    hero.querySelector(".hero__course")?.remove();
    const opener = openers.get(hero);
    openers.delete(hero);
    if (giveFocusBack && opener?.isConnected) opener.focus();
}

/** A memory star's card: its entry, or a week's or month's first few, and the way to the journal. */
function starCard(journey: JourneyModel, index: number, id: string): string {
    const memories = journey.memories ?? [], star = memoryStars(memories, journey.dayCount).stars[index];
    if (!star) return "";
    const zone = journey.trip.timeZone ?? journey.sky.place.timeZone;
    const when = (at: string, observerZone: string = zone) => Temporal.formatTripDateTime(new Date(at), observerZone, { weekday: "long", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    const link = html`<a class="hero__card-link" href="${Routes.tripSection(journey.trip.id, "journal")}">Open the journal</a>`;
    if (star.group && journey.trip.startDate) {
        const entries = star.entries.map((i) => memories[i]).filter((m): m is NonNullable<typeof m> => !!m);
        const from = Temporal.formatTripDateTime(new Date(`${Temporal.addDays(journey.trip.startDate, star.group.index * star.group.days)}T12:00:00Z`), "UTC", { month: "short", day: "numeric" });
        return html`<b id="${id}">${star.group.days === 7 ? "The week" : "The month"} from ${from}</b><span class="hero__card-line">${entries.length} ${entries.length === 1 ? "entry" : "entries"}</span>${entries.slice(0, 3).map((m) => html`<span class="hero__card-quote">“${m.content}”</span>`)}${link}`.value;
    }
    const memory = memories[star.entries[0] ?? 0];
    if (!memory) return "";
    return html`<b id="${id}" class="hero__card-entry">${memory.content}</b><span class="hero__card-line">${memory.final ? "Final reflection · " : ""}${when(memory.at, memory.zone)}</span>${link}`.value;
}

function openCard(hero: HTMLElement, kind: "sun" | "moon" | "star", opener: HTMLElement, of: HeroOf): void {
    const drawn = of(hero);
    if (!drawn) return;
    closeCard(hero, false);
    const { journey, scene } = drawn, sky = journey.sky, memory = journey.phase === "after";
    if (kind === "star") {
        const index = Number(opener.dataset.star ?? 0);
        // the tapped star brightens for a moment; the hint steps aside for good
        hero.querySelector<SVGElement>(`.sk-mstar[data-star="${index}"] .sk-mstar-core`)?.animate([{ transform: "scale(1)" }, { transform: "scale(2)" }, { transform: "scale(1)" }], { duration: 500, easing: "ease-out" });
        seeStarHint();
        hero.querySelector(".hero__hint")?.remove();
        hero.insertAdjacentHTML("beforeend", `<div class="hero__card hero__card--memory" role="dialog" aria-labelledby="hero-card-star" tabindex="-1" style="left:12px">${starCard(journey, index, "hero-card-star")}<button class="hero__card-close" type="button" data-hero-act="close" aria-label="Close">×</button></div>`);
        openers.set(hero, opener);
        hero.querySelector<HTMLElement>(".hero__card")?.focus({ preventScroll: true });
        return;
    }
    // under way, a sky not from the phone says why not, once, leading to Settings
    const why = (journey.phase === "away" || journey.phase === "return") && sky.place.source !== "phone" ? notHereBecause() : undefined;
    const text = kind === "sun" ? sunCard(sky, why) : moonCard(sky, moonNames(), memory, why);
    // the card sits on the side away from what opened it
    const box = hero.getBoundingClientRect(), at = opener.getBoundingClientRect();
    const side = at.left + at.width / 2 - box.left < box.width / 2 ? "right" : "left";
    const id = `hero-card-${kind}`;
    hero.insertAdjacentHTML("beforeend", `${kind === "sun" && scene ? sunCourse(scene) : ""}<div class="hero__card" role="dialog" aria-labelledby="${id}" tabindex="-1" style="${side}:12px">${cardHtml(text, id)}<button class="hero__card-close" type="button" data-hero-act="close" aria-label="Close">×</button></div>`);
    openers.set(hero, opener);
    hero.querySelector<HTMLElement>(".hero__card")?.focus({ preventScroll: true });
}

/** The fold (HERO.md §12): the hero stays at the top and shortens to a slim card of the same shape. */
const SLIM = 64;
function fold(hero: HTMLElement): void {
    const full = Number(hero.dataset.h) || hero.offsetHeight;
    const k = Math.max(0, Math.min(1, window.scrollY / (full - SLIM)));
    // nothing to change: no style is written, so nothing is laid out again
    const state = `${k.toFixed(4)}|${full}`;
    if (hero.dataset.fold === state && (k === 0 || hero.style.height)) return;
    hero.dataset.fold = state;
    const height = full - (full - SLIM) * k;
    hero.style.height = k > 0 ? `${height.toFixed(1)}px` : hero.dataset.look === "simple" ? "" : `${full}px`;
    hero.style.minHeight = k > 0 ? "0px" : "";
    hero.style.marginBottom = k > 0 ? `${(full - height).toFixed(1)}px` : "";
    hero.classList.toggle("is-folded", k > 0.3);
    hero.classList.toggle("is-stuck", k > 0);
    // the sky slides up, the land moves slower than the words, and the words fade
    const picture = hero.querySelector<HTMLElement>(".hero__scene, .hero__sky");
    const front = hero.querySelectorAll<HTMLElement>(".hero__front, .horizon");
    const words = hero.querySelector<HTMLElement>(".hero__words, .hero__text");
    if (picture) picture.style.transform = k ? `translateY(${f1(-k * full * 0.44)}px)` : "";
    for (const layer of front) layer.style.transform = k ? `translateY(${f1(k * full * 0.12)}px)` : "";
    // scrolling as the hero arrives: the words' rise gives way to the fold at once
    if (words && k > 0) for (const animation of words.getAnimations()) animation.finish();
    if (words) { words.style.opacity = k ? String(Math.max(0, 1 - k * 2.2)) : ""; words.style.transform = k ? `translateY(${f1(k * 12)}px)` : ""; }
    // the slim card fades in over the last part of the fold, and is the way back up
    const strip = hero.querySelector<HTMLElement>(".hero__strip");
    if (strip) {
        const shown = Math.max(0, Math.min(1, (k - 0.6) / 0.3));
        strip.style.opacity = String(shown);
        const usable = shown > 0.9;
        strip.tabIndex = usable ? 0 : -1;
        strip.setAttribute("aria-hidden", usable ? "false" : "true");
        strip.style.pointerEvents = usable ? "auto" : "none";
    }
    if (k > 0.3) closeCard(hero, false);
}
export const foldAll = (stage: HTMLElement): void => stage.querySelectorAll<HTMLElement>(".hero--full[data-hero]").forEach(fold);

export function installTouch(stage: HTMLElement, of: HeroOf): void {
    stage.addEventListener("click", (event) => {
        const target = event.target instanceof Element ? event.target : null;
        const hero = target?.closest<HTMLElement>(".hero[data-hero]");
        if (!hero || !target) return;
        const action = target.closest<HTMLElement>("[data-hero-act]");
        const act = action?.dataset.heroAct;
        if (act === "sun" || act === "moon" || act === "star") { openCard(hero, act, action as HTMLElement, of); return; }
        if (act === "close") { closeCard(hero, true); return; }
        if (act === "unfold") { window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); return; }
        if (!target.closest(".hero__card")) closeCard(hero, false);
    });
    stage.addEventListener("keydown", (event) => {
        // the simple hero's sun or moon is a shape that acts as a button: Enter and Space press it
        const shape = event.target instanceof SVGElement && event.target.matches("[data-hero-act]") ? event.target : null;
        if (shape && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); shape.dispatchEvent(new MouseEvent("click", { bubbles: true })); return; }
        if (event.key !== "Escape") return;
        const hero = event.target instanceof Element ? event.target.closest<HTMLElement>(".hero[data-hero]") : null;
        if (hero?.querySelector(".hero__card")) { event.preventDefault(); event.stopPropagation(); closeCard(hero, true); }
    });
    let queued = false;
    window.addEventListener("scroll", () => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => { queued = false; foldAll(stage); });
    }, { passive: true });
}

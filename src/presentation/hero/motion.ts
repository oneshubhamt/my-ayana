/**
 * What moves after the picture is drawn (HERO.md §7, §8, §12): the arrival, every time a hero comes on
 * screen, with the opening when a journey is opened; shooting stars in a dark sky; and the calendar
 * of life that comes and goes, each only where it is true.
 */
import { Astronomy, Time } from "../../application";
import { MOTION, reducedMotion } from "../dom";
import { bowGeometry } from "./bow";
import { f1 } from "./colour";
import { BEATS } from "./draw";
import type { Scene } from "./scene";

const DAY = 86400000;
const ease = (t: number) => 1 - (1 - t) ** 3;
const NS = "http://www.w3.org/2000/svg";

/**
 * The arrival (HERO.md §7), in the app's beat: the sky, the land, the sun and moon come with the screen;
 * the words rise in on the first beat as the app's cards do, and the bow draws itself with the traveller;
 * the night and the clouds on the second; life on the third. Things start in turn and come to rest
 * together, on the sixth beat; when a journey is opened, with the opening, on the tenth (1.2 s), as the
 * sun or moon finishes its rise.
 */
const BEAT = MOTION.beat;
const REST = 6 * BEAT, OPENING = 10 * BEAT;

interface Arrival { readonly t0: number; readonly end: number; readonly first: boolean; drawn: boolean }
const arrivals = new WeakMap<HTMLElement, Arrival>();

/** The beat an arrival is on: none before its picture's first frame; every layer's once it is over. */
const beatOf = (el: HTMLElement) => {
    const arrival = arrivals.get(el);
    return !arrival ? Infinity : arrival.drawn ? Math.floor((performance.now() - arrival.t0) / BEAT) : -1;
};

/** After the frame that is painting now: the next one. */
const nextFrame = (work: () => void) => requestAnimationFrame(() => requestAnimationFrame(work));

/**
 * Shows the layers whose beat has come. A layer shown later carries its drifts on from when it was built,
 * so they are where the clock says; one shown in the arrival fades in, to rest with the rest.
 */
function show(el: HTMLElement, upTo: number, built: number, fade = false): void {
    const end = arrivals.get(el)?.end ?? REST;
    el.querySelectorAll<HTMLElement | SVGElement>(".hero__layer[data-at]:not([data-live-in])").forEach((layer) => {
        const at = Number(layer.dataset.at);
        if (at > upTo) return;
        layer.style.setProperty("--late", `${Math.max(0, Time.now().epochMilliseconds - built) / 1000}s`);
        layer.setAttribute("data-live-in", "");
        if (fade) layer.animate([{ opacity: 0 }, { opacity: 1 }], { duration: end - at * BEAT, easing: MOTION.settle });
    });
}

/** After a hero is drawn again in place: the layers whose beat has come, at once (all of them, once it has arrived). */
export const showDue = (el: HTMLElement): void => show(el, beatOf(el), Time.now().epochMilliseconds);

/**
 * A hero comes on screen. `built` is when its picture was drawn, for its drifts; `first`, the journey
 * being opened (not moved within), plays the opening; `scene` gives the living sky's scene once it is known.
 */
export function arrive(el: HTMLElement, options: { readonly built: number; readonly first: boolean; readonly scene: () => Scene | undefined }): void {
    if (reducedMotion()) {
        // nothing moves: the picture comes whole in the frame after the screen's, so the screen comes sooner
        nextFrame(() => show(el, Infinity, options.built));
        return;
    }
    const arrival: Arrival = { t0: performance.now(), end: options.first ? OPENING : REST, first: options.first, drawn: false };
    arrivals.set(el, arrival);
    // the screen's own frame shows the sky's colours behind the hero; the picture comes in the next, as the screen fades in
    nextFrame(() => { if (arrivals.get(el) !== arrival) return; arrival.drawn = true; show(el, 0, options.built); });
    const { rise, duration } = MOTION.cascade;
    el.querySelector(".hero__words, .hero__text")?.animate([{ opacity: 0, transform: `translateY(${rise}px)` }, { opacity: 1, transform: "none" }], { duration, delay: BEATS.words * BEAT, easing: MOTION.settle, fill: "backwards" });
    const simple = el.dataset.look === "simple";
    // the simple sky's traveller waits for its line, which draws on the bow's beat
    if (simple) el.querySelector(".horizon__you")?.animate([{ opacity: 0 }, { opacity: 0 }], { duration: BEATS.bow * BEAT });
    const beats = [...new Set(Object.values(BEATS))].sort((a, b) => a - b);
    for (const beat of beats) {
        window.setTimeout(() => {
            if (arrivals.get(el) !== arrival) return;
            show(el, beat, options.built, true);
            if (beat === BEATS.bow) (simple ? drawHorizon : drawBow)(el, arrival, options.scene());
            if (beat === BEATS.night && simple) el.querySelector(".stars")?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: arrival.end - beat * BEAT, easing: MOTION.settle });
        }, beat * BEAT);
    }
    window.setTimeout(() => { if (arrivals.get(el) === arrival) arrivals.delete(el); }, arrival.end);
}

/** The bow fills up to today from its start, and the traveller travels with it; in the sky of memories, the constellation traces itself. */
function drawBow(el: HTMLElement, arrival: Arrival, scene: Scene | undefined): void {
    if (!scene) return;
    const bow = bowGeometry(scene), span = arrival.end - BEATS.bow * BEAT;
    const paths = [...el.querySelectorAll<SVGElement>(".sk-bow-done, .sk-bow-glow")];
    const traveller = el.querySelector<SVGElement>(".sk-traveller");
    const stars = [...el.querySelectorAll(".sk-mstar")], pop = Math.min(450, span / 2);
    el.querySelector(".sk-constellation")?.animate([{ strokeDasharray: "0 1" }, { strokeDasharray: "1 0" }], { duration: span, easing: "ease-in-out" });
    stars.forEach((star, i) => star.animate([{ opacity: 0 }, { opacity: 1 }], { duration: pop, delay: i * (span - pop) / Math.max(1, stars.length - 1), fill: "backwards" }));
    const start = performance.now();
    const frame = (time: number) => {
        const t = Math.min(1, Math.max(0, time - start) / span), e = ease(t);
        for (const path of paths) path.setAttribute("stroke-dasharray", bow.dash(scene.progress * e));
        const p = bow.at(scene.progress * e);
        traveller?.setAttribute("transform", `translate(${f1(p.x)} ${f1(p.y)})`);
        if (t < 1) requestAnimationFrame(frame);
    };
    // its first frame before it is painted: the bow starts empty
    frame(start);
}

/** The simple sky's line draws up to today, its traveller riding it. */
function drawHorizon(el: HTMLElement, arrival: Arrival): void {
    const line = el.querySelector<SVGPathElement>(".horizon__done"), you = el.querySelector<SVGGElement>(".horizon__you");
    const to = Number(/([\d.]+)/.exec(line?.style.strokeDasharray ?? "")?.[1] ?? 0) / 100;
    if (!line || !(to > 0)) return;
    const span = arrival.end - BEATS.bow * BEAT, timing = { duration: span, easing: MOTION.settle };
    line.animate([{ strokeDasharray: "0 100" }, { strokeDasharray: `${(to * 100).toFixed(2)} 100` }], timing);
    if (!you) return;
    const length = line.getTotalLength();
    const at = (k: number) => { const p = line.getPointAtLength(length * to * k); return { transform: `translate(${f1(p.x)}px, ${f1(p.y)}px)`, offset: k }; };
    you.animate(Array.from({ length: 13 }, (_, i) => at(i / 12)), timing);
}

/**
 * The opening (HERO.md §12), when a journey is opened: the sun or moon travels its real course from
 * where it rose to where it is now, coming to rest as the arrival does.
 */
export function opening(el: HTMLElement, scene: Scene): void {
    const arrival = arrivals.get(el);
    if (!arrival?.first) return;
    const { sky } = scene, { latitude: lat, longitude: lon } = sky.place, now = sky.at;
    const sunLayer = [...el.querySelectorAll<HTMLElement>(".hero__sun > *")];
    const moon = el.querySelector<SVGElement>(".sk-moon");
    const sunFrom = scene.sunVisible ? Astronomy.sunEvents(now - DAY, now, lat, lon).filter((c) => c.rising).pop()?.at : undefined;
    const moonFrom = moon && !scene.memory ? Astronomy.moonEvents(now - DAY, now, lat, lon).filter((c) => c.rising).pop()?.at : undefined;
    const moonFinal = moon?.getAttribute("transform") ?? "";
    const frame = (time: number) => {
        const t = Math.min(1, Math.max(0, time - arrival.t0) / arrival.end), e = ease(t);
        if (sunFrom !== undefined) {
            const sun = Astronomy.sunAt(sunFrom + (now - sunFrom) * e, lat, lon);
            const dx = scene.X(sun.hourAngle) - scene.sunPos.x, dy = scene.bodyY(sun.altitude, scene.sunR) - scene.sunPos.y;
            for (const part of sunLayer) part.style.transform = t < 1 ? `translate(${f1(dx)}px, ${f1(dy)}px)` : "";
        }
        if (moon && moonFrom !== undefined) {
            const m = Astronomy.moonAt(moonFrom + (now - moonFrom) * e, lat, lon);
            moon.setAttribute("transform", t < 1 ? `translate(${f1(scene.X(m.hourAngle))} ${f1(scene.bodyY(m.altitude, scene.moonR))})` : moonFinal);
        }
        if (t < 1) requestAnimationFrame(frame);
    };
    // where it rose, before it is painted
    frame(performance.now());
}

/** Shooting stars per minute: about one on an ordinary dark night, three to seven on a shower's nights, ten at its peak. */
export function meteorGap(scene: Scene): number {
    const shower = scene.sky.shower;
    const rate = shower ? (shower.atPeak ? 10 : 3 + 4 * shower.strength) : 1.2;
    return Math.max(3500, (-Math.log(1 - Math.random()) / rate) * 60000);
}
export const darkEnough = (scene: Scene): boolean => !scene.memory && !scene.still && scene.sky.sun.altitude < -12;

/** A shooting star: a bright, quick streak under a second; on a shower's night, away from its radiant. */
export function shootingStar(el: HTMLElement, scene: Scene): void {
    const g = el.querySelector(".sk-meteors");
    if (!g) return;
    const { W, yH, s, sky } = scene, r = Math.random;
    const x = W * (0.15 + r() * 0.7), y = yH * (0.12 + r() * 0.4);
    let angle = (20 + r() * 50) * (r() < 0.5 ? 1 : -1) + 90;
    if (sky.shower) {
        const radiant = Astronomy.radiantAt(sky.shower, sky.at, sky.place.latitude, sky.place.longitude);
        if (radiant.altitude > 0) angle = (Math.atan2(y - scene.Y(radiant.altitude), x - scene.X(radiant.hourAngle)) * 180) / Math.PI;
    }
    const len = (60 + r() * 60) * s, dx = Math.cos((angle * Math.PI) / 180), dy = Math.sin((angle * Math.PI) / 180);
    const id = `meteor${Math.floor(r() * 1e9).toString(36)}`;
    const streak = document.createElementNS(NS, "g");
    streak.innerHTML = `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${f1(x)}" y1="${f1(y)}" x2="${f1(x + dx * len)}" y2="${f1(y + dy * len)}"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".85" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff"/></linearGradient></defs><line x1="${f1(x)}" y1="${f1(y)}" x2="${f1(x + dx * len)}" y2="${f1(y + dy * len)}" stroke="url(#${id})" stroke-width="${f1(1.6 * s)}" stroke-linecap="round" pathLength="100" stroke-dasharray="100 100" stroke-dashoffset="100"/>`;
    g.appendChild(streak);
    const line = streak.querySelector("line");
    const run = line?.animate([{ strokeDashoffset: 100, opacity: 1 }, { strokeDashoffset: 0, opacity: 1, offset: 0.55 }, { strokeDashoffset: -100, opacity: 0 }], { duration: 750, easing: "cubic-bezier(.3,.6,.4,1)" });
    if (run) run.onfinish = () => streak.remove();
    else streak.remove();
}

/**
 * A layer of its own for something crossing the sky, so the browser moves it without repainting the
 * picture: a tiny SVG whose drawing spills over it, moved as a whole.
 */
export function flyerLayer(el: HTMLElement, inner: string): HTMLElement | null {
    const layer = el.querySelector(".hero__flyers");
    if (!layer) return null;
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "hero__flyer");
    svg.setAttribute("width", "1");
    svg.setAttribute("height", "1");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = inner;
    layer.appendChild(svg);
    return svg as unknown as HTMLElement;
}

export type Flyer = "hawk" | "eagle" | "kite" | "gull" | "bat" | "swallow" | "crow" | "aircraft";

/** The calendar of life (round 11): who may cross the sky here and now, each only where it is true. */
export function flyersNow(scene: Scene): Flyer[] {
    if (scene.memory || scene.still) return [];
    const { facts: f, season, sky } = scene, alt = sky.sun.altitude;
    const day = alt > 4, dusk = alt > -8 && alt < 2, night = alt < -6;
    const summer = (sky.place.latitude >= 0 ? [5, 6, 7, 8] : [11, 12, 1, 2]).includes(scene.month);
    const list: Flyer[] = [];
    if (day && f.dress === "desert") list.push("hawk");
    if (day && f.form === "mountains") list.push("eagle");
    if (day && f.dress === "dry" && (season === "hot" || alt > 30)) list.push("kite");
    if (day && f.sea) list.push("gull");
    if (dusk && f.dress !== "cold" && season !== "snow" && season !== "autumn") list.push("bat");
    if (day && f.dress === "green" && summer && !f.built) list.push("swallow");
    if (day && season === "snow") list.push("crow");
    if (night && f.built && f.built !== "town") list.push("aircraft");
    return list;
}

/** One crossing of the sky by a flyer: drawn, moved by the browser, and gone when it is out of sight. */
export function fly(el: HTMLElement, scene: Scene, kind: Flyer): void {
    const { W, yH, s, skyBright } = scene, r = Math.random;
    const dark = skyBright ? "#2b2f3a" : "#0d1020";
    const g = { innerHTML: "" };
    const wing = (span: number, lift: number, colour: string, width: number) => `<path class="sk-flap" style="--d:${(0.3 + r() * 0.3).toFixed(2)}s" d="M${f1(-span * s)} 0 Q${f1(-span * s / 2)} ${f1(-lift * s)} 0 0 Q${f1(span * s / 2)} ${f1(-lift * s)} ${f1(span * s)} 0" fill="none" stroke="${colour}" stroke-width="${f1(width * s)}" stroke-linecap="round"/>`;
    let frames: Keyframe[], duration: number;
    if (kind === "hawk" || kind === "eagle" || kind === "kite") {
        // a bird of prey circling high on a thermal, then gliding away
        const count = kind === "kite" ? 2 : 1, span = kind === "eagle" ? 7 : 5.5;
        g.innerHTML = Array.from({ length: count }, (_, i) => `<g transform="translate(${f1(i * 26 * s)} ${f1(i * 9 * s)})"><path d="M${f1(-span * s)} 0 Q${f1(-span * s / 2)} ${f1(-1.6 * s)} 0 0 Q${f1(span * s / 2)} ${f1(-1.6 * s)} ${f1(span * s)} 0" fill="none" stroke="${dark}" stroke-opacity=".8" stroke-width="${f1(1.1 * s)}" stroke-linecap="round"/></g>`).join("");
        const cx = W * (0.25 + r() * 0.5), cy = yH * (0.2 + r() * 0.2), R = (24 + r() * 16) * s;
        frames = Array.from({ length: 17 }, (_, i) => ({ transform: `translate(${f1(cx + R * Math.cos((i / 8) * Math.PI))}px, ${f1(cy + R * 0.45 * Math.sin((i / 8) * Math.PI))}px)` }));
        frames.push({ transform: `translate(${f1(r() < 0.5 ? -40 : W + 40)}px, ${f1(cy - 20 * s)}px)` });
        duration = 26000;
    } else if (kind === "gull") {
        g.innerHTML = [0, 1].map((i) => `<g transform="translate(${f1(i * 22 * s)} ${f1(i * 6 * s)})">${wing(5, 2.2, "#f4f2ee", 1.2)}</g>`).join("");
        const y0 = yH * (0.45 + r() * 0.3), right = r() < 0.5;
        frames = [{ transform: `translate(${right ? -40 : W + 40}px, ${f1(y0)}px)` }, { transform: `translate(${f1(W / 2)}px, ${f1(y0 - 10 * s)}px)` }, { transform: `translate(${right ? W + 50 : -50}px, ${f1(y0 - 2 * s)}px)` }];
        duration = 22000;
    } else if (kind === "bat") {
        g.innerHTML = [0, 1, 2].map((i) => `<g transform="translate(${f1(i * 14 * s)} ${f1((i % 2) * 8 * s)})">${wing(2.6, 2, "#14121c", 1)}</g>`).join("");
        const y0 = yH * (0.4 + r() * 0.35), right = r() < 0.5;
        frames = Array.from({ length: 7 }, (_, i) => ({ transform: `translate(${f1((right ? -30 : W + 30) + (right ? 1 : -1) * (W + 60) * (i / 6))}px, ${f1(y0 + (r() - 0.5) * 30 * s)}px)` }));
        duration = 7000;
    } else if (kind === "swallow") {
        g.innerHTML = [0, 1].map((i) => `<g transform="translate(${f1(i * 18 * s)} ${f1(i * 5 * s)})"><path d="M${f1(-4 * s)} ${f1(-1 * s)} L0 0 L${f1(4 * s)} ${f1(-1 * s)} M0 0 L${f1(-2 * s)} ${f1(2.5 * s)} M0 0 L${f1(2 * s)} ${f1(2.5 * s)}" fill="none" stroke="${dark}" stroke-opacity=".8" stroke-width="${f1(0.9 * s)}" stroke-linecap="round"/></g>`).join("");
        const y0 = yH * (0.5 + r() * 0.3), right = r() < 0.5;
        frames = Array.from({ length: 5 }, (_, i) => ({ transform: `translate(${f1((right ? -30 : W + 30) + (right ? 1 : -1) * (W + 60) * (i / 4))}px, ${f1(y0 + (i % 2 ? -18 : 6) * s)}px)` }));
        duration = 5500;
    } else if (kind === "crow") {
        g.innerHTML = [0, 1, 2].map((i) => `<g transform="translate(${f1(i * 16 * s)} ${f1((i % 2) * 6 * s)})">${wing(4.5, 2.6, "#1a1a1f", 1.3)}</g>`).join("");
        const y0 = yH * (0.6 + r() * 0.25), right = r() < 0.5;
        frames = [{ transform: `translate(${right ? -50 : W + 50}px, ${f1(y0)}px)` }, { transform: `translate(${right ? W + 60 : -60}px, ${f1(y0 - 12 * s)}px)` }];
        duration = 15000;
    } else {
        // an aircraft's lights crossing the night over a city, high and slow
        g.innerHTML = `<circle r="${f1(0.9 * s)}" fill="#fff" fill-opacity=".9"/><circle cx="${f1(3 * s)}" r="${f1(0.9 * s)}" fill="#ff5b4a" class="sk-redlight"/>`;
        const y0 = yH * (0.1 + r() * 0.25), right = r() < 0.5;
        frames = [{ transform: `translate(${right ? -10 : W + 10}px, ${f1(y0)}px)` }, { transform: `translate(${right ? W + 10 : -10}px, ${f1(y0 + (r() - 0.5) * 30 * s)}px)` }];
        duration = 45000;
    }
    const layer = flyerLayer(el, g.innerHTML);
    if (!layer) return;
    const flight = layer.animate(frames, { duration, easing: kind === "bat" || kind === "swallow" ? "ease-in-out" : "linear" });
    flight.onfinish = () => layer.remove();
}

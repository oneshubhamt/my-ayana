/**
 * The hero at the browser's edge (HERO.md §12, §16): it draws for the card's real size, is recomputed
 * every minute while on screen (every drift is phased by the clock, so nothing jumps), stops when out
 * of sight or hidden, grows for a long title, and lets birds and the season's leaves come and go.
 */
import { selectSky, Time, whereFrom, type JourneyModel } from "../../application";
import { reducedMotion } from "../dom";
import { f1 } from "./colour";
import { drawHero, type Hit } from "./draw";
import { birdsFly, drifts } from "./life";
import { buildScene, rng, type Scene } from "./scene";
import { eyebrow } from "./words";
import { arrive, darkEnough, flyerLayer, flyersNow, fly, meteorGap, opening, shootingStar, showDue } from "./motion";
import { foldAll, installTouch } from "./touch";
import { refreshSimpleHero } from "../views/hero-simple";

type Size = "full" | "card";

const models = new Map<string, JourneyModel>();
const measured: Partial<Record<Size, number>> = {};
const scenes = new WeakMap<HTMLElement, Scene>();
const timers = new WeakMap<HTMLElement, number[]>();

/**
 * The window's width and which layout it is in, read once and again only when the window changes: reading
 * them while a screen is being built would make the browser lay out the page before it is ready.
 */
let viewport: { readonly width: number; readonly tablet: boolean; readonly desktop: boolean } | undefined;
function view(): NonNullable<typeof viewport> {
    return viewport ??= { width: window.innerWidth || 390, tablet: !!window.matchMedia?.("(min-width: 760px)").matches, desktop: !!window.matchMedia?.("(min-width: 1100px)").matches };
}
/** The heights the hero is drawn at: a phone's card, a tablet's, a desktop's; Home's shorter card. */
function baseHeight(size: Size): number {
    if (size === "card") return 260;
    const { tablet, desktop } = view();
    return desktop ? 420 : tablet ? 380 : 340;
}

/** The size to draw at: the card's measured width once known, else the page's width less its gutters. */
function heroSize(size: Size): { readonly width: number; readonly height: number } {
    const { width, tablet, desktop } = view();
    const page = desktop ? 1120 : tablet ? 1040 : 620;
    const gutter = tablet ? 24 : 18;
    const estimate = Math.round(Math.min(width, page + 2 * gutter) - 2 * gutter);
    return { width: measured[size] ?? estimate, height: baseHeight(size) };
}

interface Look {
    readonly sig: string;
    readonly ink: string;
    readonly shade?: string;
    readonly s: number;
    readonly width: number;
    readonly height: number;
    readonly hits: readonly Hit[];
    /** The hero's own background: the sky's colours, shown in the frame before its picture. */
    readonly backdrop: string;
    /** The sky's colours for the slim card, and where across it the sun or moon is (0–1). */
    readonly strip: { readonly top: string; readonly mid: string; readonly hor: string; readonly ink: string; readonly body?: { readonly kind: "sun" | "moon"; readonly at: number } };
}
const looks = new Map<string, Look>();

/** What the picture depends on: the same signature draws the same picture. */
function signature(journey: JourneyModel, size: Size, width: number, height: number): string {
    const minute = Math.floor(journey.sky.at / 60000);
    const journal = journey.memories ? `${journey.memories.length}:${journey.memories.map((m) => m.id + m.at + (m.zone ?? "") + m.into + m.content.length).join(",")}` : "";
    // where the sky is from and its land: a new position, or a landscape chosen, is a new picture
    const { place, land } = journey.sky;
    const where = `${place.latitude.toFixed(3)},${place.longitude.toFixed(3)},${place.timeZone},${land.chosen ?? land.imagined ?? ""}`;
    const parts = [size, journey.trip.id, width, height, minute, journey.phase, journey.dayNumber ?? "", journey.dayCount, journey.trip.startDate, journey.trip.endDate, document.documentElement.dataset.theme ?? "", reducedMotion(), journal, where];
    let hash = 2166136261;
    for (const ch of parts.join("|")) { hash ^= ch.charCodeAt(0); hash = Math.imul(hash, 16777619); }
    return (hash >>> 0).toString(36);
}

/** The newest sky known for a journey: a screen may be drawn from a model a minute older than the hero's. */
function freshest(journey: JourneyModel, key: string): JourneyModel {
    const known = models.get(key);
    if (known && known.sky.at > journey.sky.at && known.phase === journey.phase && known.memories === journey.memories && known.whereabouts?.seenAt === journey.whereabouts?.seenAt && known.whereabouts?.landscape === journey.whereabouts?.landscape && known.trip.startDate === journey.trip.startDate && known.trip.endDate === journey.trip.endDate) {
        return { ...journey, sky: known.sky, localHour: known.localHour, localMinute: known.localMinute };
    }
    return journey;
}

/** The slim card's sky (HERO.md §12): the sky's colours of the moment, and the sun or moon at its place across. */
function stripOf(scene: Scene): Look["strip"] {
    const c = scene.colours, css = (v: readonly number[]) => `rgb(${v.map((x) => Math.round(x)).join(" ")})`;
    const body = scene.sunVisible ? { kind: "sun" as const, at: scene.sunPos.x / scene.W } : scene.moonVisible && scene.moonPos ? { kind: "moon" as const, at: scene.moonPos.x / scene.W } : undefined;
    return { top: css(c.top), mid: css(c.mid), hor: css(c.hor), ink: scene.skyBright ? "#14202b" : "#fbf8f2", ...(body ? { body: { ...body, at: Math.min(0.96, Math.max(0.04, body.at)) } } : {}) };
}

function draws(key: string, journey: JourneyModel, size: Size, width: number, height: number): Look & { readonly svg: string; readonly scene: Scene } {
    const base = baseHeight(size);
    const picture = drawHero(journey, { width, height, ...(height > base ? { skyHeight: Math.round(base * 0.6) } : {}), compact: size === "card", dark: document.documentElement.dataset.theme === "dark", still: reducedMotion() });
    const look: Look = { sig: signature(journey, size, width, height), ink: picture.ink, ...(picture.shade ? { shade: picture.shade } : {}), s: picture.scene.s, width, height, hits: picture.hits, backdrop: picture.backdrop, strip: stripOf(picture.scene) };
    looks.set(key, look);
    return { ...look, svg: picture.svg, scene: picture.scene };
}

/**
 * Pictures kept between screens: each hero's latest drawn picture, as a built element, whether it is on
 * the page, left behind by a screen that has gone, or prepared ahead in an idle moment. A screen that
 * shows the same picture gets it back as it is: nothing is drawn, built or compared again.
 */
const kept = new Map<string, { readonly sig: string; readonly scene: HTMLElement; /** When it was built: its drifts are phased by the clock at that moment. */ readonly at: number }>();
const KEEP = 8;

function keep(key: string, sig: string, scene: HTMLElement, at = Time.now().epochMilliseconds): void {
    kept.delete(key);
    kept.set(key, { sig, scene, at });
    while (kept.size > KEEP) kept.delete(kept.keys().next().value ?? "");
}

/**
 * The hero for a screen's template: its picture, or (when the same picture is kept) an empty place
 * that the kept one fills as the screen arrives, with its words' colour and its size.
 */
export function heroLook(journey: JourneyModel, size: Size): Look & { readonly svg?: string; readonly journey: JourneyModel } {
    const key = `${size}:${journey.trip.id}`;
    const latest = freshest(journey, key);
    models.set(key, latest);
    const { width } = heroSize(size);
    const last = looks.get(key);
    const height = last && last.width === width ? last.height : baseHeight(size);
    const sig = signature(latest, size, width, height);
    if (last?.sig === sig && kept.get(key)?.sig === sig) return { ...last, journey: latest };
    const drawn = draws(key, latest, size, width, height);
    return { sig: drawn.sig, ink: drawn.ink, ...(drawn.shade ? { shade: drawn.shade } : {}), s: drawn.s, width, height, hits: drawn.hits, backdrop: drawn.backdrop, strip: drawn.strip, svg: drawn.svg, journey: latest };
}

/** Puts kept pictures into the empty places a screen left for them; called before the screen is painted. */
function restore(root: ParentNode): void {
    root.querySelectorAll<HTMLElement>(".hero__scene[data-kept]").forEach((place) => {
        place.removeAttribute("data-kept");
        const hero = place.closest<HTMLElement>(".hero[data-hero]");
        const entry = hero ? kept.get(hero.dataset.hero ?? "") : undefined;
        if (!hero || !entry || entry.scene === place) return;
        if (entry.sig !== place.dataset.sig) { draw(hero, false); return; }
        // its drifts were phased by the clock when it was built: carry them on to now, so nothing jumps later.
        // One style value moves them all as they start (every drift's delay counts it), so nothing is looked up.
        entry.scene.style.setProperty("--late", `${Math.max(0, Time.now().epochMilliseconds - entry.at) / 1000}s`);
        entry.scene.removeAttribute("data-morph-skip");
        // it arrives as a new picture does, each layer on its beat
        entry.scene.querySelectorAll("[data-live-in]").forEach((layer) => layer.removeAttribute("data-live-in"));
        place.replaceWith(entry.scene);
        keep(hero.dataset.hero ?? "", entry.sig, entry.scene, entry.at);
    });
}

/** Draws a hero's picture ahead, in an idle moment, so the screen that shows it next has it ready. */
function prepare(key: string): void {
    const journey = models.get(key);
    if (!journey) return;
    const size: Size = key.startsWith("card") ? "card" : "full";
    const { width } = heroSize(size);
    const last = looks.get(key);
    const height = last && last.width === width ? last.height : baseHeight(size);
    const sig = signature(journey, size, width, height);
    if (kept.get(key)?.sig === sig) return;
    const drawn = draws(key, journey, size, width, height);
    const scene = document.createElement("div");
    scene.className = "hero__scene";
    scene.setAttribute("aria-hidden", "true");
    scene.dataset.sig = drawn.sig;
    scene.innerHTML = drawn.svg;
    keep(key, drawn.sig, scene);
}

const idle = (work: () => void) => {
    const w = window as unknown as { requestIdleCallback?: (f: () => void, o: { timeout: number }) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(work, { timeout: 3000 });
    else window.setTimeout(work, 300);
};

/** The other size of the same journey's hero: Home's card for the journey page, and the journey page for the card. */
function prepareCounterpart(key: string): void {
    const journey = models.get(key);
    if (!journey) return;
    const other = key.startsWith("card") ? `full:${journey.trip.id}` : `card:${journey.trip.id}`;
    if (!models.has(other)) models.set(other, journey);
    idle(() => prepare(other));
}

/** Remembers the journey a hero was drawn from (the simple look draws itself; the living one through heroLook). */
export function remember(journey: JourneyModel, size: Size): void {
    models.set(`${size}:${journey.trip.id}`, freshest(journey, `${size}:${journey.trip.id}`));
}

const simple = (el: HTMLElement) => el.dataset.look === "simple";

/** The journey with its sky as it is now. */
function now(journey: JourneyModel): JourneyModel {
    const at = Time.now();
    const sky = selectSky(journey.trip, at, journey.phase, whereFrom(journey.whereabouts, at));
    const clock = Time.zonedParts(at, sky.place.timeZone);
    return { ...journey, sky, localHour: clock.hour, localMinute: clock.minute };
}

function draw(el: HTMLElement, fresh: boolean): void {
    const key = el.dataset.hero ?? "";
    const size: Size = key.startsWith("card") ? "card" : "full";
    let journey = models.get(key);
    if (!journey) return;
    if (fresh) { journey = now(journey); models.set(key, journey); }
    if (simple(el)) { if (fresh) refreshSimpleHero(el, journey); delete el.dataset.stale; return; }
    const width = Math.round(el.clientWidth) || heroSize(size).width;
    measured[size] = width;
    const base = baseHeight(size);
    const words = el.querySelector<HTMLElement>(".hero__words");
    // a long title grows the land: the hero gets taller by its extra lines, and the sky keeps its height
    const height = Math.max(base, Math.ceil((words?.offsetHeight ?? 0) + 18 + 8 + base * 0.6));
    const scene = el.querySelector<HTMLElement>(".hero__scene");
    const drawn = draws(key, journey, size, width, height);
    if (scene) {
        scene.removeAttribute("data-morph-skip");
        scene.innerHTML = drawn.svg;
        scene.dataset.sig = drawn.sig;
        keep(key, drawn.sig, scene);
    }
    el.style.height = `${height}px`;
    el.style.background = drawn.backdrop;
    el.dataset.h = String(height);
    el.dataset.w = String(width);
    if (words) {
        words.style.color = drawn.ink;
        words.style.textShadow = drawn.shade ?? "";
        words.style.setProperty("--title", `${(42 * drawn.s).toFixed(1)}px`);
        const brow = words.querySelector(".hero__eyebrow");
        if (brow) brow.textContent = eyebrow(journey);
    }
    scenes.set(el, drawn.scene);
    adopted.set(el, drawn.sig);
    delete el.dataset.stale;
    schedule(el);
}

/** Birds at dawn and dusk; a leaf or a petal now and then. */
function schedule(el: HTMLElement): void {
    for (const t of timers.get(el) ?? []) clearTimeout(t);
    const list: number[] = [];
    timers.set(el, list);
    const scene = scenes.get(el);
    if (!scene || reducedMotion()) return;
    if (birdsFly(scene)) {
        const flock = () => { birds(el); list.push(window.setTimeout(flock, 22000 + Math.random() * 16000)); };
        list.push(window.setTimeout(flock, 2500 + Math.random() * 4000));
    }
    const season = drifts(scene);
    if (season) {
        const drop = () => { drifter(el, season); list.push(window.setTimeout(drop, 7000 + Math.random() * 7000)); };
        list.push(window.setTimeout(drop, 1500));
    }
    // shooting stars in a dark sky: the first within half a minute, then by the night's rate
    if (darkEnough(scene)) {
        const meteor = () => {
            const now = scenes.get(el);
            if (now && darkEnough(now) && !quiet(el)) shootingStar(el, now);
            list.push(window.setTimeout(meteor, now ? meteorGap(now) : 60000));
        };
        list.push(window.setTimeout(meteor, 4000 + Math.random() * 18000));
    }
    // the calendar of life: now and then one crossing, only of those true here and now
    const flyers = flyersNow(scene);
    if (flyers.length) {
        const cross = () => {
            const now = scenes.get(el), kinds = now ? flyersNow(now) : [];
            const kind = kinds[Math.floor(Math.random() * kinds.length)];
            if (now && kind && !quiet(el)) fly(el, now, kind);
            list.push(window.setTimeout(cross, 25000 + Math.random() * 20000));
        };
        list.push(window.setTimeout(cross, 6000 + Math.random() * 10000));
    }
}

/**
 * The opening plays each time a journey is opened, from anywhere outside it (Home, the list, another journey,
 * Settings, the app starting); not on moving between its own panes. Never with reduced motion.
 */
const tripOf = (url: string) => /#\/trip\/([^/?#]+)/.exec(url)?.[1];
let cameFrom: string | undefined;
function opensJourney(el: HTMLElement): boolean {
    const key = el.dataset.hero ?? "";
    return key.startsWith("full:") && cameFrom !== key.slice("full:".length) && !reducedMotion() && !simple(el);
}
function open(el: HTMLElement): void {
    const scene = scenes.get(el);
    if (scene) opening(el, scene);
}

/** When the picture a hero shows was drawn: a kept one's own time, else now (its template was drawn just before). */
function builtAt(el: HTMLElement): number {
    const scene = el.querySelector(".hero__scene"), entry = kept.get(el.dataset.hero ?? "");
    return entry && entry.scene === scene ? entry.at : Time.now().epochMilliseconds;
}

const quiet = (el: HTMLElement) => !el.isConnected || el.classList.contains("is-still") || document.hidden || reducedMotion();

function birds(el: HTMLElement): void {
    const scene = scenes.get(el);
    if (!scene || quiet(el)) return;
    const { W, yH, s, skyBright } = scene, r = rng((Math.random() * 2 ** 32) >>> 0);
    const n = 3 + Math.floor(r() * 4), y0 = yH * (0.3 + r() * 0.35), right = r() < 0.5;
    let inner = "";
    for (let i = 0; i < n; i += 1) inner += `<g transform="translate(${f1((i % 2 ? -1 : 1) * i * 7 * s)} ${f1(i * 4 * s * (r() * 0.6 + 0.7))})"><path class="sk-flap" style="--d:${(0.32 + r() * 0.12).toFixed(2)}s" d="M${f1(-4 * s)} 0 Q${f1(-2 * s)} ${f1(-2.4 * s)} 0 0 Q${f1(2 * s)} ${f1(-2.4 * s)} ${f1(4 * s)} 0" fill="none" stroke="${skyBright ? "#2b2f3a" : "#0d1020"}" stroke-opacity=".75" stroke-width="${f1(0.9 * s)}" stroke-linecap="round"/></g>`;
    const g = flyerLayer(el, inner);
    if (!g) return;
    const flight = g.animate([
        { transform: `translate(${right ? -30 : W + 30}px, ${y0}px)` },
        { transform: `translate(${W / 2}px, ${y0 - 14 * s}px)` },
        { transform: `translate(${right ? W + 40 : -40}px, ${y0 - 4 * s}px)` },
    ], { duration: 16000 + r() * 6000, easing: "linear" });
    flight.onfinish = () => g.remove();
}

function drifter(el: HTMLElement, season: "autumn" | "spring"): void {
    const scene = scenes.get(el);
    if (!scene || quiet(el)) return;
    const { W, yH, s } = scene;
    const col = season === "autumn" ? ["#c4733a", "#d99a35", "#a8432a"][Math.floor(Math.random() * 3)] : "#f6c3d4";
    const g = flyerLayer(el, season === "autumn" ? `<path d="M0 -4 C3 -3 4 1 0 4 C-4 1 -3 -3 0 -4Z" fill="${col}" transform="scale(${f1(s)})"/>` : `<ellipse rx="${f1(2.2 * s)}" ry="${f1(1.5 * s)}" fill="${col}"/>`);
    if (!g) return;
    const y0 = yH * (0.25 + Math.random() * 0.4), fromRight = Math.random() < 0.4;
    const xs = fromRight ? [W + 12, W * 0.7, W * 0.38, -12] : [-12, W * 0.3, W * 0.62, W + 12];
    const fall = g.animate(xs.map((x, i) => ({ transform: `translate(${x}px, ${y0 + i * 18 * s + (i % 2 ? -8 : 6) * s}px) rotate(${i * 150}deg)` })), { duration: 9000 + Math.random() * 3000, easing: "ease-in-out" });
    fall.onfinish = () => g.remove();
}

/** A transparent speckle like paper's, made once on the phone: the one texture (HERO.md §13). */
function makeGrain(): void {
    try {
        const n = 180, canvas = document.createElement("canvas");
        canvas.width = canvas.height = n;
        const g = canvas.getContext("2d");
        if (!g) return;
        const img = g.createImageData(n, n), r = rng(11);
        for (let i = 0; i < img.data.length; i += 4) {
            const v = r() < 0.5 ? 0 : 255;
            img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
            img.data[i + 3] = Math.round(r() * r() * r() * 26);
        }
        g.putImageData(img, 0, 0);
        document.documentElement.style.setProperty("--grain", `url(${canvas.toDataURL()})`);
    } catch {
        // No canvas (a test page): the picture is the same without its grain.
    }
}

/** Starts the heroes' life on a page: called once, for the stage the screens draw into. */
export function startHeroes(stage: HTMLElement): void {
    makeGrain();
    // where each screen comes from: heard before the router draws the screen it goes to
    window.addEventListener("hashchange", (event) => { cameFrom = tripOf(event.oldURL); });
    installTouch(stage, (hero) => {
        const journey = models.get(hero.dataset.hero ?? "");
        const scene = scenes.get(hero);
        return journey ? { journey: scene?.journey ?? journey, ...(scene ? { scene } : {}) } : undefined;
    });
    const seen = new WeakSet<HTMLElement>();
    const visible = typeof IntersectionObserver === "function" ? new IntersectionObserver((entries) => {
        for (const entry of entries) {
            const el = entry.target as HTMLElement;
            if (entry.isIntersecting && el.dataset.stale) draw(el, true);
        }
    }) : undefined;
    let queued = false;
    // Heroes are checked when they arrive or the window changes, never on every change elsewhere on the page.
    const checked = new WeakSet<HTMLElement>();
    const arrived = new WeakSet<HTMLElement>();
    let refold = false;
    const scan = () => {
        queued = false;
        stage.querySelectorAll<HTMLElement>(".hero[data-hero]").forEach((el) => {
            if (checked.has(el)) return;
            checked.add(el);
            const first = !seen.has(el);
            if (first) { seen.add(el); visible?.observe(el); }
            if (simple(el)) {
                if (!el.dataset.h) { el.style.height = ""; el.dataset.h = String(el.offsetHeight); }
                return;
            }
            const width = Math.round(el.clientWidth);
            const wrong = Math.abs(width - Number(el.dataset.w)) > 1;
            const words = el.querySelector<HTMLElement>(".hero__words");
            const crowded = !!words && words.offsetHeight + 26 > el.clientHeight * 0.4 + 1;
            if (wrong || crowded) draw(el, false);
            // a hero new to the page, or drawn again by its screen with another picture: its life follows the picture
            else if (first || adopted.get(el) !== el.querySelector<HTMLElement>(".hero__scene")?.dataset.sig) adopt(el);
            const scene = el.querySelector<HTMLElement>(".hero__scene");
            const key = el.dataset.hero ?? "";
            if (scene?.dataset.sig && kept.get(key)?.scene !== scene) keep(key, scene.dataset.sig, scene);
            if (first) { prepareCounterpart(key); open(el); }
        });
        if (refold) { refold = false; foldAll(stage); }
    };
    const rescan = () => { if (!queued) { queued = true; requestAnimationFrame(scan); } };
    // a screen arriving with places for kept pictures gets them before it is painted (mutation callbacks run first)
    new MutationObserver((records) => {
        const heroes = stage.querySelectorAll<HTMLElement>(".hero[data-hero]");
        let touched = false;
        // a hero new to the page is checked; one redrawn in place by its screen is checked again
        const redrawn: HTMLElement[] = [];
        for (const hero of heroes) {
            if (!checked.has(hero)) touched = true;
            else if (records.some((record) => hero.contains(record.target))) { checked.delete(hero); redrawn.push(hero); touched = true; }
        }
        if (!touched) return;
        restore(stage);
        // a hero new to the screen arrives; one drawn again in place shows what its arrival has reached
        for (const hero of heroes) {
            if (!arrived.has(hero)) { arrived.add(hero); arrive(hero, { built: builtAt(hero), first: opensJourney(hero), scene: () => scenes.get(hero) }); }
        }
        redrawn.forEach(showDue);
        // and folded again for where the page is scrolled: looked at in the next frame, as reading it now would lay out a half-built screen
        refold = true;
        rescan();
    }).observe(stage, { childList: true, subtree: true });
    window.addEventListener("resize", () => { viewport = undefined; stage.querySelectorAll<HTMLElement>(".hero[data-hero]").forEach((el) => checked.delete(el)); refold = true; rescan(); });
    new MutationObserver(() => stage.querySelectorAll<HTMLElement>(".hero[data-hero]").forEach((el) => draw(el, false))).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    // every minute, on the minute: the sky moves on
    const tick = () => {
        stage.querySelectorAll<HTMLElement>(".hero[data-hero]").forEach((el) => {
            if (document.hidden || el.classList.contains("is-still")) el.dataset.stale = "1";
            else { draw(el, true); if (!simple(el)) prepareCounterpart(el.dataset.hero ?? ""); }
        });
        window.setTimeout(tick, 60000 - (Time.now().epochMilliseconds % 60000) + 50);
    };
    window.setTimeout(tick, 60000 - (Time.now().epochMilliseconds % 60000) + 50);
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) stage.querySelectorAll<HTMLElement>(".hero[data-stale]").forEach((el) => { if (!el.classList.contains("is-still")) draw(el, true); });
    });
}

/** The picture each hero's scene was last built for. */
const adopted = new WeakMap<HTMLElement, string>();

/** A hero its template drew at the right size: only its life needs starting. */
function adopt(el: HTMLElement): void {
    const key = el.dataset.hero ?? "", journey = models.get(key);
    if (!journey) return;
    adopted.set(el, el.querySelector<HTMLElement>(".hero__scene")?.dataset.sig ?? "");
    const size: Size = key.startsWith("card") ? "card" : "full";
    scenes.set(el, buildScene(journey, { width: Number(el.dataset.w), height: el.clientHeight || baseHeight(size), compact: size === "card", still: reducedMotion() }));
    schedule(el);
}

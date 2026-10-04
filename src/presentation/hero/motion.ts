/**
 * What moves after the picture is drawn (HERO.md §7, §8, §12): the opening, once per visit; shooting
 * stars in a dark sky; and the calendar of life that comes and goes, each only where it is true.
 */
import { Astronomy } from "../../application";
import { bowGeometry } from "./bow";
import { f1 } from "./colour";
import type { Scene } from "./scene";

const DAY = 86400000;
const ease = (t: number) => 1 - (1 - t) ** 3;
const NS = "http://www.w3.org/2000/svg";

/**
 * The opening (1.2 s): the bow fills up to today and the traveller travels with it; the sun or moon
 * travels its real course from where it rose to where it is now; the stars settle in.
 */
export function opening(el: HTMLElement, scene: Scene): void {
    const { sky } = scene, { latitude: lat, longitude: lon } = sky.place, now = sky.at;
    const bow = bowGeometry(scene);
    const paths = [...el.querySelectorAll<SVGElement>(".sk-bow-done, .sk-bow-glow")];
    const traveller = el.querySelector<SVGElement>(".sk-traveller");
    const sunLayer = [...el.querySelectorAll<HTMLElement>(".hero__sun > *")];
    const moon = el.querySelector<SVGElement>(".sk-moon");
    const stars = el.querySelector<SVGElement>(".sk-stars");
    const sunFrom = scene.sunVisible ? Astronomy.sunEvents(now - DAY, now, lat, lon).filter((c) => c.rising).pop()?.at : undefined;
    const moonFrom = moon && !scene.memory ? Astronomy.moonEvents(now - DAY, now, lat, lon).filter((c) => c.rising).pop()?.at : undefined;
    const moonFinal = moon?.getAttribute("transform") ?? "";
    const starsOpacity = stars?.getAttribute("opacity") ?? "1";
    // in the sky of memories, the constellation traces itself and its stars appear in order
    el.querySelector(".sk-constellation")?.animate([{ strokeDasharray: "0 1" }, { strokeDasharray: "1 0" }], { duration: 1500, easing: "ease-in-out", fill: "backwards", delay: 300 });
    el.querySelectorAll(".sk-mstar").forEach((star, i) => star.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, delay: 300 + i * 200, fill: "backwards" }));
    const start = performance.now(), duration = 1200;
    const frame = (time: number) => {
        const t = Math.min(1, (time - start) / duration), e = ease(t);
        for (const path of paths) path.setAttribute("stroke-dasharray", bow.dash(scene.progress * e));
        const p = bow.at(scene.progress * e);
        traveller?.setAttribute("transform", `translate(${f1(p.x)} ${f1(p.y)})`);
        if (sunFrom !== undefined) {
            const sun = Astronomy.sunAt(sunFrom + (now - sunFrom) * e, lat, lon);
            const dx = scene.X(sun.hourAngle) - scene.sunPos.x, dy = scene.bodyY(sun.altitude, scene.sunR) - scene.sunPos.y;
            for (const part of sunLayer) part.style.transform = t < 1 ? `translate(${f1(dx)}px, ${f1(dy)}px)` : "";
        }
        if (moon && moonFrom !== undefined) {
            const m = Astronomy.moonAt(moonFrom + (now - moonFrom) * e, lat, lon);
            moon.setAttribute("transform", t < 1 ? `translate(${f1(scene.X(m.hourAngle))} ${f1(scene.bodyY(m.altitude, scene.moonR))})` : moonFinal);
        }
        if (stars) stars.setAttribute("opacity", t < 1 ? (Number(starsOpacity) * e).toFixed(3) : starsOpacity);
        if (t < 1) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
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

/**
 * The sun and the moon (HERO.md §6): in front of everything, behind nothing, at their true places.
 * The sun is light more than an object; the moon has its true phase, tilt, surface and earthshine.
 */
import { clamp, f1, hex, mix, rgb, smooth, WHITE, type Rgb } from "./colour";
import type { Scene } from "./scene";

interface Vec { readonly x: number; readonly y: number }
/** A direction on the drawn disc for a position angle p (from the sky's north, through east), turned by the parallactic angle q. */
export const vecPA = (p: number, q: number): Vec => {
    const t = ((p - q) * Math.PI) / 180;
    return { x: -Math.sin(t), y: -Math.cos(t) };
};

// The maria, in the moon's own frame (x west, y north, radius 1): where the dark seas really are.
const MARIA: readonly (readonly [number, number, number, number, number])[] = [
    [-0.27, 0.43, 0.27, 0.22, -20], [0.16, 0.38, 0.16, 0.15, 0], [0.33, 0.13, 0.2, 0.15, 20], [0.68, 0.3, 0.1, 0.08, 0],
    [0.58, -0.17, 0.13, 0.15, 10], [0.39, -0.27, 0.08, 0.08, 0], [-0.56, 0.06, 0.24, 0.38, 10], [-0.15, -0.35, 0.16, 0.12, 0],
    [-0.46, -0.38, 0.09, 0.09, 0], [0.0, 0.73, 0.4, 0.06, 0], [-0.08, 0.05, 0.08, 0.06, 0],
];

export interface MoonLook {
    /** Seen by day: the lit part only, pale. */
    readonly day?: boolean;
    /** How low it is, 0–1: warmer and dimmer near the horizon. */
    readonly low?: number;
    readonly darkColour?: Rgb;
    /** How much of the dark side shows: only in a dark sky. */
    readonly darkAlpha?: number;
}

/** The moon's disc of radius R, centred at the origin. */
export function moonDisc(id: string, R: number, lit: number, litDir: Vec, north: Vec, west: Vec, look: MoonLook = {}): string {
    const k = clamp(lit, 0, 1);
    const rot = (Math.atan2(litDir.y, litDir.x) * 180) / Math.PI;
    const rx = Math.abs(1 - 2 * k) * R, sweep = k < 0.5 ? 0 : 1;
    // the lit edge is the true terminator: half a circle joined to half an ellipse
    const litPath = k < 0.002 ? "" : k > 0.998 ? `M0 ${-R} A${R} ${R} 0 1 1 0 ${R} A${R} ${R} 0 1 1 0 ${-R}Z` : `M0 ${-R} A${R} ${R} 0 0 1 0 ${R} A${f1(rx)} ${R} 0 0 ${sweep} 0 ${-R}Z`;
    const low = look.low ?? 0, day = !!look.day;
    const litCol = day ? WHITE : mix(hex("#f3f0e6"), hex("#f1c58d"), low * 0.65);
    const darkCol = look.darkColour ?? hex("#1c233b");
    const earth = !day && k < 0.45 ? (1 - k / 0.45) ** 2 * 0.55 : 0;
    const darkAlpha = look.darkAlpha ?? 1;
    const m = `matrix(${(R * west.x).toFixed(2)} ${(R * west.y).toFixed(2)} ${(R * north.x).toFixed(2)} ${(R * north.y).toFixed(2)} 0 0)`;
    return `<defs><radialGradient id="${id}l"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="${day ? 0.08 : 0.2}"/></radialGradient><radialGradient id="${id}e"><stop offset="0" stop-color="#5a6688" stop-opacity="${earth.toFixed(3)}"/><stop offset="1" stop-color="#5a6688" stop-opacity="${(earth * 0.6).toFixed(3)}"/></radialGradient><clipPath id="${id}c"><path d="${litPath}" transform="rotate(${f1(rot)})"/></clipPath></defs>`
        + (day || darkAlpha < 0.02 ? "" : `<g opacity="${darkAlpha.toFixed(2)}"><circle r="${R}" fill="${rgb(darkCol)}"/><circle r="${R}" fill="url(#${id}e)"/></g>`)
        + (litPath ? `<g clip-path="url(#${id}c)" opacity="${day ? 0.82 : 1}"><circle r="${R}" fill="${rgb(litCol)}"/><g transform="${m}" fill="#8b8d97" fill-opacity="${day ? 0.22 : 0.3}">${MARIA.map(([x, y, a, b, r]) => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" transform="rotate(${r} ${x} ${y})"/>`).join("")}<circle cx="-0.12" cy="-0.72" r="0.035" fill="#fff" fill-opacity=".5"/></g><circle r="${R}" fill="url(#${id}l)"/></g>` : "");
}

/** The moon, in front of the land, behind nothing (the sun is its own layer: drawSun). */
export function drawBodies(scene: Scene): string {
    const { sky, memory, id, colours } = scene, sunAlt = sky.sun.altitude;
    const out = [`<g clip-path="url(#${id("clip")})">`];
    const moon = scene.moon;
    if (scene.moonVisible && moon && scene.moonPos) {
        const day = !memory && sunAlt > -2;
        const halo = day ? "" : `<defs><radialGradient id="${id("mh")}"><stop offset=".3" stop-color="#e8ecff" stop-opacity="${(0.16 * moon.lit).toFixed(3)}"/><stop offset="1" stop-color="#e8ecff" stop-opacity="0"/></radialGradient></defs><circle r="${f1(scene.moonR * 3.2)}" fill="url(#${id("mh")})"/>`;
        const disc = moonDisc(id("m"), scene.moonR, moon.lit, vecPA(moon.brightLimb, moon.parallactic), vecPA(0, moon.parallactic), vecPA(270, moon.parallactic), {
            day, low: smooth(14, 0, moon.altitude), darkColour: mix(colours.top, hex("#2a3150"), 0.6), darkAlpha: memory ? 1 : smooth(-4, -11, sunAlt),
        });
        out.push(`<g class="sk-moon" transform="translate(${f1(scene.moonPos.x)} ${f1(scene.moonPos.y)})" opacity="${memory ? 0.9 : day ? 0.62 : 1}">${halo}${disc}</g>`);
    }
    out.push(`</g>`);
    return out.join("");
}

/**
 * The sun: a small bright core in a wide bloom that breathes very slowly. It is its own layer above the
 * picture, clipped to the sky, so the browser can let the bloom breathe without repainting the scene.
 */
export function drawSun(scene: Scene): string {
    if (!scene.sunVisible) return "";
    const { s, sky, still, yH, sunR, sunPos } = scene, sunAlt = sky.sun.altitude;
    const low = smooth(12, 0, sunAlt), core = mix(hex("#fff6dc"), hex("#ffb066"), low), bloom = mix(hex("#fff4d0"), hex("#ffa060"), low);
    const R = 95 * s, id = scene.id("sc");
    const glow = `radial-gradient(closest-side, ${rgb(bloom, 0.85)} 0%, ${rgb(bloom, 0.55)} 12%, ${rgb(bloom, 0.18)} 40%, ${rgb(bloom, 0)} 100%)`;
    const disc = `<svg class="hero__sun-core" viewBox="${f1(-sunR * 1.9)} ${f1(-sunR * 1.9)} ${f1(sunR * 3.8)} ${f1(sunR * 3.8)}" style="left:${f1(sunPos.x - sunR * 1.9)}px;top:${f1(sunPos.y - sunR * 1.9)}px;width:${f1(sunR * 3.8)}px;height:${f1(sunR * 3.8)}px" aria-hidden="true"><defs><radialGradient id="${id}"><stop offset="0" stop-color="#fffef8"/><stop offset=".7" stop-color="${rgb(core)}"/><stop offset="1" stop-color="${rgb(core)}" stop-opacity=".85"/></radialGradient></defs><circle r="${f1(sunR * 1.9)}" fill="${rgb(bloom)}" fill-opacity=".35"/><ellipse rx="${f1(sunR)}" ry="${f1(sunR * (sunAlt < 2 ? 0.9 : 1))}" fill="url(#${id})"/></svg>`;
    return `<div class="hero__sun hero__layer" data-at="0" style="height:${yH}px"><div class="hero__bloom${still ? "" : " sk-breathe"}" style="left:${f1(sunPos.x - R)}px;top:${f1(sunPos.y - R)}px;width:${f1(2 * R)}px;height:${f1(2 * R)}px;background:${glow}"></div>${disc}</div>`;
}

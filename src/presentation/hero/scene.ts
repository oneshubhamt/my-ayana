/**
 * The frame every piece of the hero draws in (HERO.md §4, §6): the picture's size and scale, where
 * the horizon is, where a body at an hour angle and altitude is drawn, and the small shared tools
 * (a seeded random stream, ridgelines, smooth paths). Pure: a scene is computed, then drawn.
 */
import { Astronomy, type JourneyModel, type JourneySky, type LandFacts, type Season, seedOf, Time } from "../../application";
import type { MoonPosition } from "../../application/astronomy";
import { journeyProgress, tripHue } from "../sky";
import { clamp, f1, hex, hsl, lum, MEMORY_SKY, skyColours, smooth, type Rgb, type SkyColours } from "./colour";

/** The width the scene is designed at: a phone's card. Every length is scaled from it. */
export const DESIGN_WIDTH = 354;

export interface SceneOptions {
    readonly width: number;
    readonly height: number;
    /** The sky's height, when a long title has made the hero taller than its sky needs. */
    readonly skyHeight?: number;
    /** Home's shorter card: no markers or dates on the bow (HERO.md §4). */
    readonly compact?: boolean;
    /** Nothing moves: reduced motion. */
    readonly still?: boolean;
    readonly dark?: boolean;
}

export interface Point { readonly x: number; readonly y: number }

export interface Scene {
    readonly journey: JourneyModel;
    readonly sky: JourneySky;
    readonly facts: LandFacts;
    readonly season: Season | undefined;
    readonly month: number;
    /** The seed every free choice grows from: the journey's id. */
    readonly seed: string;
    readonly W: number;
    readonly H: number;
    /** The horizon line. */
    readonly yH: number;
    readonly top: number;
    /** The scale: width ÷ 354, never more than height ÷ 300. */
    readonly s: number;
    readonly X: (hourAngle: number) => number;
    readonly Y: (altitude: number) => number;
    /** Where a drawn disc of radius r sits for a body at a true altitude (round 6: it rests on the horizon). */
    readonly bodyY: (altitude: number, r: number) => number;
    readonly visible: (altitude: number) => boolean;
    readonly sunR: number;
    readonly moonR: number;
    readonly sunPos: Point;
    readonly sunVisible: boolean;
    /** The moon drawn: today's, or in the sky of memories the last night's. */
    readonly moon: MoonPosition | undefined;
    readonly moonPos: Point | undefined;
    readonly moonVisible: boolean;
    /** 1 when the moon is up at night, lighting things. */
    readonly moonUp: number;
    readonly memory: boolean;
    readonly colours: SkyColours;
    readonly skyBright: boolean;
    readonly skyInk: Rgb;
    /** How much daylight lights the land: 0 at night, 1 by day. */
    readonly L: number;
    readonly hue: number;
    readonly hueC: (l: number, sat?: number) => Rgb;
    readonly progress: number;
    readonly still: boolean;
    readonly compact: boolean;
    readonly dark: boolean;
    /** The refined look's slower tempo. */
    readonly tempo: number;
    readonly id: (name: string) => string;
}

/** mulberry32: a small, well-mixed generator, seeded so a journey always looks like itself. */
export function rng(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
export const seeded = (scene: Pick<Scene, "seed">, what: string): (() => number) => rng(seedOf(`${scene.seed}·${what}`));

/** A CSS animation delay that makes a loop of `duration` seconds be where the wall clock says, so a redraw never moves it. */
export function clockDelay(duration: number, offset = 0): string {
    const t = Time.now().epochMilliseconds / 1000 + offset;
    return (-(((t % duration) + duration) % duration)).toFixed(2);
}

export function buildScene(journey: JourneyModel, options: SceneOptions): Scene {
    const sky = journey.sky;
    const W = options.width, H = options.height;
    const s = Math.min(W / DESIGN_WIDTH, (options.skyHeight ? options.skyHeight / 0.6 : H) / 300);
    const memory = journey.phase === "after";
    const yH = options.skyHeight ?? Math.round(H * 0.6), top = 16 * s;
    const dir = sky.place.latitude >= 0 ? 1 : -1;
    const X = (hourAngle: number) => W / 2 + dir * (Astronomy.norm180(hourAngle) / 180) * (W / 2);
    const Y = (altitude: number) => yH - (altitude / 90) * (yH - top);
    const lift = (apparent: number, r: number) => {
        const t = clamp((apparent + 0.27) / 6.27, 0, 1);
        return yH + r - 2 * r * (1 - (1 - t) ** 2) - (Math.max(apparent, 0) / 90) * (yH - top - r);
    };
    const bodyY = (altitude: number, r: number) => lift(altitude + Astronomy.refraction(altitude), r);
    const visible = (altitude: number) => altitude + Astronomy.refraction(altitude) > -0.27;
    const sunAlt = sky.sun.altitude;
    const colours = memory ? MEMORY_SKY : skyColours(sunAlt);
    const skyBright = lum(colours.mid) > 0.33;
    const hue = tripHue(journey.trip.id);
    const sunR = Math.max(4, 10 * s), moonR = Math.max(6, 13 * s);
    const moon = memory ? sky.lastNight?.moon : sky.moon;
    const prefix = `h${(seedOf(`${journey.trip.id}${options.compact ? "c" : "f"}`) % 1679616).toString(36)}`;
    return {
        journey, sky,
        facts: sky.land,
        season: sky.season,
        month: Number(journey.today.slice(5, 7)),
        seed: journey.trip.id,
        W, H, yH, top, s, X, Y, bodyY, visible,
        sunR, moonR,
        sunPos: { x: X(sky.sun.hourAngle), y: bodyY(sunAlt, sunR) },
        sunVisible: !memory && visible(sunAlt),
        moon,
        moonPos: moon ? { x: X(moon.hourAngle), y: bodyY(moon.altitude, moonR) } : undefined,
        moonVisible: !!moon && visible(moon.altitude),
        moonUp: !memory && sky.moon.altitude > 0 && sunAlt < -4 ? 1 : 0,
        memory,
        colours, skyBright,
        skyInk: skyBright ? hex("#16293a") : hex("#eef1ff"),
        L: memory ? 0 : smooth(-9, 10, sunAlt),
        hue,
        hueC: (l, sat = 65) => hsl(hue, sat, l),
        progress: journeyProgress(journey.dayNumber, journey.dayCount, journey.phase, journey.localHour + journey.localMinute / 60),
        still: !!options.still,
        compact: !!options.compact,
        dark: !!options.dark,
        tempo: 1.7,
        id: (name) => `${prefix}${name}`,
    };
}

/** A ridgeline: n+1 heights in 0–1, from a few seeded waves shaped by the land's form. */
export function ridge(rand: () => number, kind: "plains" | "hills" | "mountains" | "dunes", n: number): number[] {
    const spec = { plains: [[0.8, 0.6], [2.1, 0.3], [5, 0.1]], hills: [[1.1, 0.55], [2.6, 0.3], [5.5, 0.15]], mountains: [[1.4, 0.5], [3.1, 0.3], [6.8, 0.2]], dunes: [[1.9, 0.6], [3.7, 0.28], [7.1, 0.12]] }[kind];
    const comps = spec.map(([f = 1, a = 0]) => ({ f: f * (0.8 + rand() * 0.5), a, ph: rand() * Math.PI * 2 }));
    const v: number[] = [];
    for (let i = 0; i <= n; i += 1) {
        const x = i / n;
        let sum = 0;
        for (const c of comps) {
            const t = 2 * Math.PI * c.f * x + c.ph;
            sum += kind === "mountains" ? c.a * Math.pow(1 - Math.abs(Math.sin(t / 2)), 1.7)
                : kind === "dunes" ? c.a * Math.pow((Math.sin(t) + 1) / 2, 2.2) * (1 + 0.3 * Math.sin(t + 0.8))
                : c.a * Math.sin(t);
        }
        v.push(sum);
    }
    const lo = Math.min(...v), hi = Math.max(...v);
    return v.map((x) => (x - lo) / (hi - lo || 1));
}

export type Pts = readonly (readonly [number, number])[];

/** A smooth curve through points (Catmull–Rom as cubic Béziers). */
export function smoothPath(pts: Pts): string {
    const first = pts[0];
    if (!first) return "";
    let d = `M${f1(first[0])} ${f1(first[1])}`;
    for (let i = 0; i < pts.length - 1; i += 1) {
        const p0 = pts[i - 1] ?? pts[i]!, p1 = pts[i]!, p2 = pts[i + 1]!, p3 = pts[i + 2] ?? p2;
        d += ` C${f1(p1[0] + (p2[0] - p0[0]) / 6)} ${f1(p1[1] + (p2[1] - p0[1]) / 6)} ${f1(p2[0] - (p3[0] - p1[0]) / 6)} ${f1(p2[1] - (p3[1] - p1[1]) / 6)} ${f1(p2[0])} ${f1(p2[1])}`;
    }
    return d;
}
export const linePath = (pts: Pts): string => `M${pts.map((p) => `${f1(p[0])} ${f1(p[1])}`).join(" L")}`;
/** The height of a polyline at x. */
export function heightAt(pts: Pts, x: number): number {
    for (let i = 0; i < pts.length - 1; i += 1) {
        const a = pts[i]!, b = pts[i + 1]!;
        if (b[0] >= x) {
            const t = (x - a[0]) / (b[0] - a[0] || 1);
            return a[1] + (b[1] - a[1]) * t;
        }
    }
    return pts[pts.length - 1]?.[1] ?? 0;
}

/** A soft glow rising from a point on the horizon. */
export function footGlow(id: string, x: number, y: number, reach: number, colour: string, alpha: number, W: number): string {
    return `<defs><radialGradient id="${id}" cx="${f1(x)}" cy="${f1(y)}" r="${f1(reach * 0.45)}" gradientUnits="userSpaceOnUse" gradientTransform="translate(${f1(x)} ${f1(y)}) scale(1 .55) translate(${f1(-x)} ${f1(-y)})"><stop offset="0" stop-color="${colour}" stop-opacity="${alpha.toFixed(3)}"/><stop offset="1" stop-color="${colour}" stop-opacity="0"/></radialGradient></defs><rect width="${f1(W)}" height="${f1(y)}" fill="url(#${id})"/>`;
}

/** A circle as path data, so many circles of one paint can be one shape. */
export const circleD = (cx: number, cy: number, r: number): string => `M${f1(cx - r)} ${f1(cy)}a${f1(r)} ${f1(r)} 0 1 0 ${f1(2 * r)} 0a${f1(r)} ${f1(r)} 0 1 0 ${f1(-2 * r)} 0`;
/** A rectangle as path data. */
export const rectD = (x: number, y: number, w: number, h: number): string => `M${f1(x)} ${f1(y)}h${f1(w)}v${f1(h)}h${f1(-w)}Z`;

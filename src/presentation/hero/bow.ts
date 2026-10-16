/**
 * The bow (HERO.md §9): the journey as a quiet low bow across the sky, filling in its hue as the
 * journey goes, with a marker for each day, week or month, the dates beside its ends, and the traveller.
 */
import { Temporal } from "../../application";
import { f1, rgb } from "./colour";
import type { Point, Scene } from "./scene";
import { drawConstellation, type Constellation } from "./memories";

/** One marker per day up to two weeks, per week up to about four months, per month beyond. */
export function markerUnit(days: number): 1 | 7 | 30 {
    return days <= 14 ? 1 : days <= 120 ? 7 : 30;
}

const shortDate = (date: string) => Temporal.formatter("en-US", { timeZone: "UTC", month: "short", day: "numeric" }).format(new Date(`${date}T12:00:00Z`));

export interface Bow {
    readonly svg: string;
    /** The point along the journey (0 to 1) on the bow. */
    readonly at: (progress: number) => Point;
    readonly lineColour: string;
    /** Each marker, the current one (the traveller) included: where it is, and the first day it opens. */
    readonly markers: readonly Marker[];
    /** In the sky of memories: the journal's stars, and where each is. */
    readonly stars: Constellation["points"];
    /** The bow's own points, for the opening: dash patterns for the travelled part up to a progress. */
    readonly dash: (progress: number) => string;
}

export interface Marker {
    readonly x: number;
    readonly y: number;
    readonly unit: 1 | 7 | 30;
    readonly date: string;
    readonly current: boolean;
}

/** The bow's shape for a scene: a point along the journey (0 to 1), and the dashes that draw it up to a point. */
export function bowGeometry(scene: Pick<Scene, "W" | "yH" | "s">): { readonly at: (progress: number) => Point; readonly dash: (progress: number) => string; readonly atT: (t: number) => Point; readonly jt: (p: number) => number; readonly d: string; readonly y0: number } {
    const { W, yH, s } = scene;
    const x0 = -W * 0.04, x1 = W * 1.04;
    const peak = (yH - 16 * s) * 0.26, cy = yH - 2 * peak, y0 = yH - 1;
    const atT = (t: number): Point => ({ x: (1 - t) ** 2 * x0 + 2 * (1 - t) * t * (W / 2) + t * t * x1, y: (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t * t * y0 });
    // the journey runs along the bow's middle, from 8 % to 92 % of its length
    const jt = (p: number) => 0.08 + 0.84 * p;
    const dash = (to: number) => `0 ${f1(jt(0) * 1000)} ${f1((jt(to) - jt(0)) * 1000)} 3000`;
    return { at: (p) => atT(jt(p)), dash, atT, jt, d: `M${f1(x0)} ${y0} Q${f1(W / 2)} ${f1(cy)} ${f1(x1)} ${y0}`, y0 };
}

export function drawBow(scene: Scene): Bow {
    const { yH, s, skyBright, skyInk, hueC, memory, journey, compact } = scene;
    const { atT, jt, dash, d } = bowGeometry(scene);
    const t0 = 0.08, t1 = 0.92;
    const p = scene.progress, tp = atT(jt(p));
    const line = rgb(skyBright ? hueC(42, 58) : hueC(72, 70)), ink = rgb(skyInk), q = 0.78;
    const whole = `0 ${f1(t0 * 1000)} ${f1((t1 - t0) * 1000)} 3000`;
    const out = [`<g class="sk-bow" opacity="${memory ? 0.6 : 1}">`];
    out.push(`<path d="${d}" fill="none" stroke="${ink}" stroke-opacity=".06" stroke-width="${f1(4.5 * s)}" pathLength="1000" stroke-dasharray="${whole}" stroke-linecap="round"/>`);
    out.push(`<path d="${d}" fill="none" stroke="${ink}" stroke-opacity=".28" stroke-width="${f1(0.9 * s)}" pathLength="1000" stroke-dasharray="${whole}"/>`);
    if (p > 0) {
        out.push(`<path class="sk-bow-glow" d="${d}" fill="none" stroke="${line}" stroke-opacity="${(0.22 * q * q).toFixed(2)}" stroke-width="${f1(4.5 * s)}" stroke-linecap="round" pathLength="1000" stroke-dasharray="${dash(p)}"/>`);
        out.push(`<path class="sk-bow-done" d="${d}" fill="none" stroke="${line}" stroke-opacity="${(0.95 * q).toFixed(2)}" stroke-width="${f1(1.6 * s)}" stroke-linecap="round" pathLength="1000" stroke-dasharray="${dash(p)}"/>`);
    }
    const markers: Marker[] = [];
    if (!compact && journey.trip.startDate && journey.trip.endDate) {
        // markers: a day each on a short journey, a week or a month on a long one; the current one is the traveller
        const days = journey.dayCount, unit = markerUnit(days), units = Math.ceil(days / unit);
        const nowUnit = journey.phase === "before" ? -1 : journey.phase === "after" ? units : Math.floor(((journey.dayNumber ?? days) - 1) / unit);
        const r = (units > 10 ? 1.5 : 1.9) * Math.max(0.7, s) * 0.85;
        for (let i = 0; i < units; i += 1) {
            const mid = Math.min(days, (i + 0.5) * unit) / days, pt = atT(jt(Math.min(mid, 1)));
            markers.push({ x: pt.x, y: pt.y, unit, date: Temporal.addDays(journey.trip.startDate, i * unit), current: i === nowUnit });
            if (i === nowUnit) continue;
            const past = i < nowUnit;
            out.push(`<circle cx="${f1(pt.x)}" cy="${f1(pt.y)}" r="${f1(r)}" fill="${past ? line : ink}" fill-opacity="${past ? 0.85 * q : 0.3 * q}"/>`);
        }
        // the dates sit beside the bow's ends, inside it: a caption, not a label
        const a = atT(t0), b = atT(t1), y = f1(yH - 3.5 * s), fs = f1(11.5 * s);
        const font = `font-family="Fraunces, Iowan Old Style, Georgia, serif" font-style="italic" font-size="${fs}"`;
        const startGap = (p <= 0.001 ? 15 : 9) * s, endGap = (p >= 0.999 ? 15 : 9) * s;
        out.push(`<text x="${f1(a.x + startGap)}" y="${y}" text-anchor="start" ${font} fill="${rgb(skyInk, 0.7)}">${shortDate(journey.trip.startDate)}</text>`);
        out.push(`<text x="${f1(b.x - endGap)}" y="${y}" text-anchor="end" ${font} fill="${rgb(skyInk, 0.7)}">${shortDate(journey.trip.endDate)}</text>`);
    }
    // the traveller: small, crisp and still, in the journey's hue
    const tr = 3.6 * Math.max(0.7, s);
    out.push(`<g class="sk-traveller" transform="translate(${f1(tp.x)} ${f1(tp.y)})" opacity="${memory ? 0.7 : 1}"><circle r="${f1(tr * 2.4)}" fill="${line}" fill-opacity=".16"/><circle r="${f1(tr)}" fill="${line}" stroke="${skyBright ? "#ffffff" : "#0b1024"}" stroke-width="${f1(1.2 * s)}"/></g>`);
    // in the sky of memories, the journal's constellation above the bow
    const constellation = memory ? drawConstellation(scene, (t) => atT(jt(t))) : { svg: "", points: [] };
    out.push(constellation.svg, `</g>`);
    return { svg: out.join(""), at: (progress) => atT(jt(progress)), lineColour: line, markers, dash, stars: constellation.points };
}

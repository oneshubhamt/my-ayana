/**
 * The journal as a constellation in the sky of memories (HERO.md §11): a star for each entry while
 * there are few; on a long journey a star for each week (or month), brighter where more was written,
 * with single entries as a faint dust along the way. The final reflection is always its own,
 * brightest star. The stars pulse slowly in the journey's light, and each opens what it holds.
 */
import type { JourneyMemory } from "../../application";
import { clamp, f1, hex, mix, rgb, WHITE } from "./colour";
import { linePath, seeded, type Point, type Scene } from "./scene";

export interface MemoryStar {
    /** Where along the journey, 0 to 1. */
    readonly t: number;
    /** The entries it holds, by their place in the journal. */
    readonly entries: readonly number[];
    /** How much was written: its brightness. */
    readonly weight: number;
    readonly final: boolean;
    /** For a week's or month's star: its size in days, and which one. */
    readonly group?: { readonly days: 7 | 30; readonly index: number };
}

/** The stars for a journal: one per entry up to fifteen; beyond, one per week (per month past about four months). */
export function memoryStars(memories: readonly JourneyMemory[], dayCount: number): { readonly stars: readonly MemoryStar[]; readonly grouped: boolean } {
    const days = Math.max(1, dayCount);
    if (memories.length <= 15) {
        return { stars: memories.map((m, i) => ({ t: m.into / days, entries: [i], weight: 1, final: m.final })), grouped: false };
    }
    const size: 7 | 30 = days > 120 ? 30 : 7;
    const buckets = new Map<number, number[]>();
    memories.forEach((m, i) => {
        if (m.final) return;
        const k = Math.floor(Math.min(m.into, days - 0.001) / size);
        buckets.set(k, [...(buckets.get(k) ?? []), i]);
    });
    const stars: MemoryStar[] = [...buckets.entries()].sort((a, b) => a[0] - b[0])
        .map(([k, entries]) => ({ t: Math.min(1, ((k + 0.5) * size) / days), entries, weight: entries.length, final: false, group: { days: size, index: k } }));
    const finalAt = memories.findIndex((m) => m.final);
    if (finalAt >= 0) stars.push({ t: 0.985, entries: [finalAt], weight: 1, final: true });
    return { stars, grouped: true };
}

export interface Constellation {
    readonly svg: string;
    /** Each star's place, for its button. */
    readonly points: readonly (Point & { readonly star: MemoryStar; readonly index: number })[];
}

/** The constellation drawn above the bow: `along` gives the bow's point for a place along the journey. */
export function drawConstellation(scene: Scene, along: (t: number) => Point): Constellation {
    const { W, yH, s, hueC, still, journey } = scene;
    const memories = journey.memories ?? [];
    if (!memories.length) return { svg: "", points: [] };
    const r = seeded(scene, "memory");
    const warm = mix(hex("#ffe9c4"), hueC(80, 60), 0.2), core = rgb(mix(warm, WHITE, 0.5)), glow = rgb(warm);
    const { stars, grouped } = memoryStars(memories, journey.dayCount);
    const maxWeight = Math.max(1, ...stars.map((star) => star.weight));
    const points = stars.map((star, index) => {
        const a = along(clamp(star.t, 0.02, 0.98));
        return { star, index, x: clamp(a.x + (r() - 0.5) * 12 * s, 16 * s, W - 16 * s), y: clamp(a.y - (22 + r() * 70) * s, 48 * s, yH - 34 * s) };
    });
    const out: string[] = [];
    // on a long journey, each entry is a faint dust along the way: one shape
    if (grouped) {
        let dust = "";
        for (const m of memories) {
            const a = along(clamp(m.into / Math.max(1, journey.dayCount), 0.02, 0.98));
            const x = a.x + (r() - 0.5) * 30 * s, y = clamp(a.y - (10 + r() * 90) * s, 30 * s, yH - 20 * s), rr = 0.75 * s;
            dust += `M${f1(x - rr)} ${f1(y)}a${f1(rr)} ${f1(rr)} 0 1 0 ${f1(2 * rr)} 0a${f1(rr)} ${f1(rr)} 0 1 0 ${f1(-2 * rr)} 0`;
        }
        out.push(`<path d="${dust}" fill="${glow}" fill-opacity=".6"/>`);
    }
    // hairlines join them in order: the journey's own constellation
    out.push(`<path class="sk-constellation" d="${linePath(points.map((p) => [p.x, p.y] as const))}" fill="none" stroke="${glow}" stroke-opacity=".3" stroke-width="${f1(0.8 * s)}" pathLength="1"/>`);
    for (const p of points) {
        const R = (p.star.final ? 2.8 : 1.6 + 1.2 * (p.star.weight / maxWeight)) * Math.max(0.7, s);
        const pulse = still ? "" : ` class="sk-mpulse" style="--d:${((4.2 + r() * 2) * 1.35).toFixed(1)}s;--dl:${(-r() * 5).toFixed(1)}s"`;
        out.push(`<g class="sk-mstar" data-star="${p.index}" transform="translate(${f1(p.x)} ${f1(p.y)})"><circle r="${f1(R * 5)}" fill="${glow}" fill-opacity="${p.star.final ? 0.3 : 0.22}"${pulse}/><circle class="sk-mstar-core" r="${f1(R)}" fill="${core}"/></g>`);
    }
    return { svg: out.join(""), points };
}

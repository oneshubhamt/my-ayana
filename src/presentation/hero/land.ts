/**
 * The land (HERO.md §10): three depths of ground below the true horizon, dressed by climate and season,
 * lit by the moment; trees, boulders, fields, terraces, dunes, mist, the sea, towns and cities. Its
 * character comes from the land's facts; its exact shapes from the journey's seed.
 */
import { BLACK, clamp, f1, hex, mix, rgb, smooth, WHITE, type Rgb } from "./colour";
import { circleD, clockDelay, heightAt, linePath, rectD, ridge, seeded, smoothPath, type Pts, type Scene } from "./scene";

const DRESS: Record<string, readonly [string, string, string]> = {
    desert: ["#e6c38e", "#d6a466", "#b07a45"], dry: ["#ccb48c", "#b08b5c", "#80603b"], green: ["#8fa996", "#5f8466", "#3a5a40"],
    tropical: ["#7ea88b", "#3f7a52", "#24502f"], cold: ["#a3b4c1", "#6b8494", "#3d5260"],
};
const TINT: Record<string, readonly [string, readonly [number, number, number]]> = {
    wet: ["#3d8a4c", [0.18, 0.38, 0.38]], autumn: ["#b86a2e", [0.1, 0.3, 0.26]], spring: ["#8cbc5e", [0.1, 0.28, 0.26]], hot: ["#e6d2a8", [0.18, 0.2, 0.16]],
};
const AUTUMN = ["#c8702e", "#d99a35", "#a8432a", "#b88a2a", "#c25a2c"].map(hex);
const BLOSSOM = ["#f2c3d2", "#f7e3ea", "#eab0c4"].map(hex);
const CANOPY: Record<TreeKind, string> = { broad: "#3f6b45", conifer: "#2f5240", palm: "#3e6a3a", acacia: "#5f6b38" };

type TreeKind = "broad" | "conifer" | "palm" | "acacia";
type Role = "far" | "mid" | "near";
type RidgeKind = "plains" | "hills" | "mountains" | "dunes";
const ROLE_INDEX: Record<Role, 0 | 1 | 2> = { far: 0, mid: 1, near: 2 };
const pick = <T>(list: readonly T[], r: () => number): T => list[Math.floor(r() * list.length)] ?? list[0]!;

/** Trees by climate: palms by tropical and desert seas, broadleaf where green, conifers in the cold, acacias on dry low land. */
export function treeKind(f: Scene["facts"]): TreeKind | null {
    if (f.neutral) return null;
    if (f.dress === "desert") return f.sea ? "palm" : null;
    if (f.dress === "tropical") return f.sea ? "palm" : "broad";
    if (f.dress === "cold") return "conifer";
    if (f.dress === "dry") return f.high ? null : "acacia";
    if (f.form === "mountains") return "conifer";
    return "broad";
}

interface Layer { readonly pts: Pts; readonly col: Rgb; readonly base: number; readonly A: number; readonly topPath: string; readonly role: Role }
interface Building {
    x: number; w: number; base: number; top: number; h: number; mat: Rgb; roof: Rgb;
    kind: "glass" | "tower" | "mid" | "low"; landmark?: boolean; supertall?: boolean;
}

export interface Land {
    readonly svg: string;
    /** The ground behind the words, for their colour. */
    readonly nearColour: Rgb;
}

export function drawLand(scene: Scene): Land {
    const { W, H, yH, s, still, L, colours: sky, hueC, sky: theSky, id, memory, season, facts: f } = scene;
    const sunAlt = theSky.sun.altitude;
    const snow = season === "snow";
    const dress = DRESS[f.dress] ?? DRESS.green!;
    const dunes = f.dress === "desert" && f.form !== "mountains" && !f.built;
    const farKind: RidgeKind = f.neutral ? "plains" : dunes ? "dunes" : f.form;
    const amp = { plains: 6, hills: 24, mountains: 44, dunes: 16 }[farKind] * s;
    const hueRgb = hueC(45, 35);
    const rand = seeded(scene, "journey");
    const warm = memory ? 0 : sunAlt > -2 ? Math.exp(-(((sunAlt - 3) / 7) ** 2)) * 0.3 : 0;
    const moonLift = scene.moonUp * 0.1 * theSky.moon.lit;
    const lightX = scene.sunVisible || (!memory && sunAlt > -3) ? scene.sunPos.x : scene.moonVisible && !memory && scene.moonPos ? scene.moonPos.x : W / 2;
    const lightStrength = memory ? 0 : scene.sunVisible ? smooth(-2, 20, sunAlt) * 0.9 + 0.1 : scene.moonUp ? 0.25 * theSky.moon.lit : 0;
    let n_ = 0;
    const uid = (name: string) => id(`${name}${n_++}`);

    /** A colour as the moment lights it: night darkens, low sun warms, distance fades into the sky. */
    const lit = (base: Rgb, ri: 0 | 1 | 2): Rgb => {
        let col = mix(base, hueRgb, 0.06);
        const night = mix(hex("#0a0f22"), col, 0.16 + moonLift);
        col = mix(night, col, L);
        if (warm > 0) col = mix(col, hex("#e8955a"), warm * [1, 0.8, 0.55][ri]!);
        col = mix(col, sky.hor, [0.6, 0.3, 0.05][ri]! * (0.5 + 0.5 * L));
        if (memory) col = mix(col, [70, 76, 100], 0.25);
        return col;
    };
    /** The land's own colour at a depth, dressed by the season. */
    const tinted = (ri: 0 | 1 | 2): Rgb => {
        let col = hex(dress[ri]);
        const tint = season ? TINT[season] : undefined;
        if (tint) col = mix(col, hex(tint[0]), tint[1][ri] * (season === "wet" ? (f.dress === "desert" ? 0.5 : f.dress === "dry" ? 1.7 : 1) : 1));
        if (f.terraces) col = mix(col, hex("#4f9a3e"), 0.25);
        if (snow && ri === 2 && f.form !== "plains") col = mix(col, hex("#e9eef3"), 0.55);
        if (snow && f.form === "plains") col = mix(col, hex("#eef2f5"), 0.7);
        return col;
    };
    const colour = (role: Role) => lit(tinted(ROLE_INDEX[role]), ROLE_INDEX[role]);
    const out = [`<g class="sk-land">`];
    const n = 80;

    // a rim of light along the ridges on the light's side
    const rim = (topPath: string, role: Role): string => {
        let rc: Rgb | undefined, ra = 0;
        if (scene.sunVisible || (sunAlt > -4 && !memory)) { rc = hex("#ffc58a"); ra = smooth(30, 2, sunAlt) * 0.85; }
        else if (scene.moonVisible && !memory) { rc = hex("#dfe6ff"); ra = 0.35 * theSky.moon.lit; }
        if (!rc || ra < 0.03) return "";
        const gid = uid(`rim${role}`), c = rgb(rc);
        return `<defs><linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="${f1(lightX - W * 0.5)}" y1="0" x2="${f1(lightX + W * 0.5)}" y2="0"><stop offset="0" stop-color="${c}" stop-opacity="0"/><stop offset=".5" stop-color="${c}" stop-opacity="${ra.toFixed(3)}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient></defs><path d="${topPath}" fill="none" stroke="url(#${gid})" stroke-width="${f1(1.4 * s)}"/>`;
    };
    // faces turned away from the light are darker: facets on mountains, the lee of dunes, the shaded side of hills
    const facets = (pts: Pts, depth: number, strength: number): string => {
        if (lightStrength < 0.05) return "";
        const runs: { pts: [number, number][]; steep: number }[] = [];
        let run: { pts: [number, number][]; steep: number } | null = null;
        for (let i = 0; i < pts.length - 1; i += 1) {
            const [xa, ya] = pts[i]!, [xb, yb] = pts[i + 1]!;
            const slope = (yb - ya) / (xb - xa || 1), lee = (slope > 0) !== (lightX > (xa + xb) / 2) && Math.abs(slope) > 0.04;
            if (lee) {
                if (!run) { run = { pts: [[xa, ya]], steep: 0 }; runs.push(run); }
                run.pts.push([xb, yb]);
                run.steep = Math.max(run.steep, Math.abs(slope));
            } else run = null;
        }
        return runs.filter((r) => r.pts.length > 1).map((r) => {
            const lower = [...r.pts].reverse().map(([x, y]) => `${f1(x)} ${f1(y + depth)}`);
            const a = Math.min(0.2, 0.05 + r.steep * 0.12) * strength * lightStrength;
            return `<path d="${linePath(r.pts)} L${lower.join(" L")}Z" fill="#000" fill-opacity="${a.toFixed(3)}"/>`;
        }).join("");
    };
    const ridgeLayer = (role: Role, kind: RidgeKind, base: number, A: number, from = -4, to = W + 4, envelope?: (t: number) => number): Layer => {
        const e = ridge(rand, kind, n), pts: [number, number][] = [];
        for (let i = 0; i <= n; i += 1) {
            const x = from + (to - from) * (i / n), env = envelope ? envelope(i / n) : 1;
            pts.push([x, Math.max(yH, base + (1 - (e[i] ?? 0) * env) * A)]);
        }
        const topPath = kind === "mountains" ? linePath(pts) : smoothPath(pts);
        const bottom = envelope ? base + A + 2 : H;
        const col = colour(role);
        let fill: string;
        const capped = kind === "mountains" && role !== "near" && (snow || (f.high && role === "far"));
        if (capped || (snow && role !== "near")) {
            const white = mix(hex("#f3f6f9"), col, 0.2 + 0.55 * (1 - L));
            if (capped) {
                const sid = uid(`snow${role}`);
                out.push(`<defs><linearGradient id="${sid}" gradientUnits="userSpaceOnUse" x1="0" y1="${f1(base)}" x2="0" y2="${f1(base + A)}"><stop offset="0" stop-color="${rgb(white)}"/><stop offset="${snow ? 0.42 : 0.28}" stop-color="${rgb(white)}"/><stop offset="${snow ? 0.52 : 0.38}" stop-color="${rgb(col)}"/><stop offset="1" stop-color="${rgb(mix(col, BLACK, 0.1))}"/></linearGradient></defs>`);
                fill = `url(#${sid})`;
            } else fill = rgb(mix(col, white, 0.68));
        } else {
            const gid = uid(`lg${role}`);
            out.push(`<defs><linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="0" y1="${f1(base)}" x2="0" y2="${f1(Math.min(H, base + A + 60 * s))}"><stop offset="0" stop-color="${rgb(mix(col, WHITE, 0.07))}"/><stop offset="1" stop-color="${rgb(mix(col, BLACK, 0.15))}"/></linearGradient></defs>`);
            fill = `url(#${gid})`;
        }
        const heat = role === "far" && season === "hot" && sunAlt > 35 && !memory;
        out.push(`<path d="${topPath} L${f1(to)} ${f1(bottom)} L${f1(from)} ${f1(bottom)}Z" fill="${fill}"${heat ? ` filter="url(#${id("heat")})"` : ""}/>`);
        if (kind !== "plains") out.push(facets(pts, A * (kind === "mountains" ? 1.1 : 0.9), kind === "dunes" ? 1.5 : kind === "mountains" ? 1.3 : 0.8));
        out.push(rim(topPath, role));
        return { pts, col, base, A, topPath, role };
    };

    /* trees, boulders, fields, terraces, ripples, mist */
    const kind = treeKind(f);
    const tree = (k: TreeKind, x: number, y: number, h: number, role: Role, r: () => number): string => {
        const ri = role === "near" ? 2 : 1;
        let canopy = lit(mix(tinted(ri), hex(CANOPY[k]), 0.55), ri);
        const trunk = lit(mix(hex("#4a3a2a"), tinted(ri), 0.3), ri);
        let bare = false;
        if (k === "broad" && season === "autumn" && !memory) canopy = lit(pick(AUTUMN, r), ri);
        if (k === "broad" && season === "spring" && r() < 0.35 && !memory) canopy = lit(pick(BLOSSOM, r), ri);
        if (k === "broad" && snow) bare = true;
        if (k === "broad" && season === "wet") canopy = lit(mix(hex(CANOPY.broad), hex("#2f7a3c"), 0.5), ri);
        const sway = role === "near" && !still ? ` class="sk-sway" style="--d:${((4 + r() * 3) * scene.tempo).toFixed(1)}s;--dl:${(-r() * 6).toFixed(1)}s;--a:${((0.8 + r() * 0.9) * 0.7).toFixed(2)}deg"` : "";
        const shade = lightX > x ? -1 : 1;
        let g: string;
        if (k === "conifer") {
            const w = h * 0.34;
            const snowcap = snow || (f.dress === "cold" && (scene.month <= 3 || scene.month >= 11));
            g = `<path d="M${f1(-w)} 0 L0 ${f1(-h * 0.62)} L${f1(w)} 0Z M${f1(-w * 0.75)} ${f1(-h * 0.36)} L0 ${f1(-h)} L${f1(w * 0.75)} ${f1(-h * 0.36)}Z" fill="${rgb(canopy)}"/>`
                + `<path d="M0 ${f1(-h)} L${f1(shade * w * 0.75)} ${f1(-h * 0.36)} L0 ${f1(-h * 0.36)}Z M0 ${f1(-h * 0.62)} L${f1(shade * w)} 0 L0 0Z" fill="#000" fill-opacity=".12"/>`
                + (snowcap ? `<path d="M${f1(-w * 0.35)} ${f1(-h * 0.7)} L0 ${f1(-h)} L${f1(w * 0.35)} ${f1(-h * 0.7)}Z" fill="${rgb(lit(hex("#f2f5f8"), ri))}"/>` : "");
        } else if (k === "palm") {
            const lean = (r() - 0.5) * h * 0.5, tx = lean, ty = -h;
            const fronds = [-150, -115, -70, -30, 10, 45].map((a) => {
                const rad = (a * Math.PI) / 180, len = h * (0.42 + r() * 0.12), ex = tx + Math.cos(rad) * len, ey = ty + Math.sin(rad) * len * 0.55 + len * 0.35;
                return `M${f1(tx)} ${f1(ty)} Q${f1(tx + Math.cos(rad) * len * 0.6)} ${f1(ty + Math.sin(rad) * len * 0.6 - len * 0.12)} ${f1(ex)} ${f1(ey)}`;
            }).join(" ");
            g = `<path d="M0 0 Q${f1(lean * 0.2)} ${f1(-h * 0.5)} ${f1(tx)} ${f1(ty)}" fill="none" stroke="${rgb(trunk)}" stroke-width="${f1(1.3 * s)}" stroke-linecap="round"/><path d="${fronds}" fill="none" stroke="${rgb(canopy)}" stroke-width="${f1(1.6 * s)}" stroke-linecap="round"/>`;
        } else if (k === "acacia") {
            g = `<path d="M0 0 L${f1(h * 0.05)} ${f1(-h * 0.7)} M${f1(h * 0.03)} ${f1(-h * 0.45)} L${f1(-h * 0.25)} ${f1(-h * 0.72)}" stroke="${rgb(trunk)}" stroke-width="${f1(0.9 * s)}" fill="none"/><ellipse cx="0" cy="${f1(-h * 0.76)}" rx="${f1(h * 0.55)}" ry="${f1(h * 0.14)}" fill="${rgb(canopy)}"/>`;
        } else if (bare) {
            g = `<path d="M0 0 L0 ${f1(-h * 0.55)} L${f1(-h * 0.25)} ${f1(-h * 0.95)} M0 ${f1(-h * 0.55)} L${f1(h * 0.22)} ${f1(-h * 0.9)} M0 ${f1(-h * 0.7)} L${f1(h * 0.05)} ${f1(-h)}" stroke="${rgb(trunk)}" stroke-width="${f1(0.9 * s)}" fill="none" stroke-linecap="round"/>`;
        } else {
            const R = h * 0.3, c = rgb(canopy);
            g = `<rect x="${f1(-h * 0.04)}" y="${f1(-h * 0.45)}" width="${f1(h * 0.08)}" height="${f1(h * 0.45)}" fill="${rgb(trunk)}"/>`
                + `<circle cx="0" cy="${f1(-h * 0.62)}" r="${f1(R)}" fill="${c}"/><circle cx="${f1(-R * 0.7)}" cy="${f1(-h * 0.5)}" r="${f1(R * 0.75)}" fill="${c}"/><circle cx="${f1(R * 0.7)}" cy="${f1(-h * 0.52)}" r="${f1(R * 0.8)}" fill="${c}"/>`
                + `<circle cx="${f1(shade * R * 0.45)}" cy="${f1(-h * 0.55)}" r="${f1(R * 0.8)}" fill="#000" fill-opacity=".12"/>`;
        }
        return sway ? `<g transform="translate(${f1(x)} ${f1(y)})"><g${sway}>${g}</g></g>` : `<g transform="translate(${f1(x)} ${f1(y)})">${g}</g>`;
    };
    const treesAlong = (layer: Layer, density: number, hMin: number, hMax: number, avoidWords = false) => {
        if (!kind || f.built === "large" || f.built === "mega") return;
        const r = seeded(scene, `trees${layer.role}`), parts: string[] = [];
        const step = (kind === "palm" ? 22 : kind === "acacia" ? 30 : 9) * s;
        for (let x = -4; x < W + 4; x += step * (0.6 + r() * 0.8)) {
            if (r() > density) continue;
            const shrink = avoidWords && x < W * 0.62 ? 0.55 : 1;
            parts.push(tree(kind, x, heightAt(layer.pts, x) + 1.5 * s, (hMin + r() * (hMax - hMin)) * s * shrink, layer.role, r));
        }
        out.push(parts.join(""));
    };
    const boulders = (layer: Layer, count: number) => {
        const r = seeded(scene, `boulders${layer.role}`), parts: string[] = [];
        const ri = layer.role === "near" ? 2 : 1;
        const rock = rgb(lit(mix(hex("#b58a5f"), tinted(ri), 0.35), ri)), hi = rgb(lit(mix(hex("#e0bf91"), tinted(ri), 0.2), ri));
        for (let c = 0; c < count; c += 1) {
            const x = r() * W, y = heightAt(layer.pts, x) + 2 * s, k = 2 + Math.floor(r() * 3), sc = (layer.role === "near" ? 1.5 : 1) * s;
            for (let i = 0; i < k; i += 1) {
                const bx = x + (r() - 0.5) * 14 * sc, rx = (3 + r() * 5) * sc, by = y - rx * 0.4 - (i > 1 ? rx * 0.9 : 0);
                const hx = (lightX > bx ? 1 : -1) * rx * 0.3;
                parts.push(`<ellipse cx="${f1(bx)}" cy="${f1(by)}" rx="${f1(rx)}" ry="${f1(rx * 0.72)}" fill="${rock}"/><ellipse cx="${f1(bx + hx)}" cy="${f1(by - rx * 0.2)}" rx="${f1(rx * 0.6)}" ry="${f1(rx * 0.4)}" fill="${hi}" fill-opacity="${(0.25 + 0.4 * lightStrength).toFixed(2)}"/>`);
            }
        }
        out.push(parts.join(""));
    };
    const fields = (layer: Layer) => {
        const r = seeded(scene, "fields"), parts: string[] = [];
        const crop = season === "hot" || season === "autumn" ? lit(hex("#c9a24a"), 2) : season === "spring" || season === "wet" ? lit(hex("#6faa4c"), 2) : snow ? lit(hex("#eef2f5"), 2) : lit(mix(hex("#8fae62"), tinted(2), 0.5), 2);
        const hedge = rgb(lit(mix(hex("#35543a"), tinted(2), 0.3), 2));
        let y = layer.base + 6 * s;
        for (let k = 0; k < 6 && y < H; k += 1) {
            const h = (5 + k * k * 2.2) * s, tilt = (r() - 0.5) * 6 * s;
            const fill = k % 2 ? mix(layer.col, crop, 0.45) : mix(layer.col, WHITE, 0.05);
            parts.push(`<path d="M-4 ${f1(y)} Q${f1(W / 2)} ${f1(y + tilt)} ${f1(W + 4)} ${f1(y - tilt * 0.5)} L${f1(W + 4)} ${f1(y + h)} Q${f1(W / 2)} ${f1(y + h + tilt)} -4 ${f1(y + h)}Z" fill="${rgb(fill)}"/>`);
            if (k > 0 && kind) {
                parts.push(`<path d="M-4 ${f1(y)} Q${f1(W / 2)} ${f1(y + tilt)} ${f1(W + 4)} ${f1(y - tilt * 0.5)}" stroke="${hedge}" stroke-width="${f1(1.1 * s + k * 0.3)}" fill="none" stroke-opacity=".7"/>`);
                let bushes = "";
                for (let x = r() * 20; x < W; x += (14 + r() * 26) * s) if (r() < 0.5) bushes += circleD(x, y - (1 + k * 0.6) * s, (1.5 + k * 0.7) * s);
                if (bushes) parts.push(`<path d="${bushes}" fill="${hedge}"/>`);
            }
            y += h;
        }
        out.push(parts.join(""));
    };
    const terraces = (layer: Layer) => {
        const stroke = rgb(mix(layer.col, BLACK, 0.25)), parts: string[] = [];
        for (let k = 1; k <= 9; k += 1) parts.push(`<path d="${smoothPath(layer.pts.map(([x, y]) => [x, y + k * 3.4 * s] as const))}" fill="none" stroke="${stroke}" stroke-opacity=".3" stroke-width="${f1(0.9 * s)}"/>`);
        out.push(parts.join(""));
    };
    const ripples = (layer: Layer) => {
        const r = seeded(scene, "ripples"), parts: string[] = [], stroke = rgb(mix(layer.col, WHITE, 0.25));
        for (let k = 0; k < 9; k += 1) {
            const x = r() * W, y = heightAt(layer.pts, x) + (6 + r() * 30) * s, w = (18 + r() * 30) * s;
            parts.push(`<path d="M${f1(x)} ${f1(y)} q${f1(w / 4)} ${f1(-2 * s)} ${f1(w / 2)} 0 t${f1(w / 2)} 0" fill="none" stroke="${stroke}" stroke-opacity=".45" stroke-width="${f1(0.8 * s)}"/>`);
        }
        out.push(parts.join(""));
    };
    const mist = (y0: number) => {
        if (memory) return;
        const r = seeded(scene, "mist"), c = rgb(mix(sky.hor, WHITE, 0.5));
        const parts = [`<defs><radialGradient id="${id("mist")}"><stop offset="0" stop-color="${c}" stop-opacity=".55"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient></defs>`];
        for (let k = 0; k < 3; k += 1) {
            const cx = W * (0.15 + k * 0.35 + (r() - 0.5) * 0.1), cy = y0 + r() * 10 * s, d = 35 + r() * 25, a = (r() < 0.5 ? -1 : 1) * 24 * s;
            parts.push(`<ellipse cx="${f1(cx)}" cy="${f1(cy)}" rx="${f1(W * 0.32)}" ry="${f1(9 * s)}" fill="url(#${id("mist")})"${still ? "" : ` class="sk-mist" style="--d:${d.toFixed(0)}s;--dl:${clockDelay(60, k * 13)}s;--a:${f1(a)}px"`}/>`);
        }
        out.push(parts.join(""));
    };

    /* towns and cities: a view over rooftops, from a height; nothing rises above the horizon */
    const night = memory || sunAlt < -2;
    const windowsOn = memory ? 0.18 : 0.32 * smooth(3, -7, sunAlt);
    const URBAN = (f.dress === "desert" ? ["#ddc9a3", "#e6d6b8", "#cdb58c", "#d8d0c0"] : f.dress === "cold" ? ["#c9ccd0", "#b3b9c0", "#d6d2c8", "#a9b0b8"] : ["#d2c9bb", "#bdb6aa", "#dacfb9", "#aaa59c", "#cbb79c"]).map(hex);
    const ROOFS = (f.dress === "cold" ? ["#5d6670", "#6b4a3f", "#4f5860"] : f.dress === "tropical" ? ["#8c4a3a", "#9a5a42", "#6f6a62"] : ["#4b4f57", "#8c4a3a", "#5c5148"]).map(hex);
    const urban = (ri: 0 | 1 | 2, r: () => number) => lit(mix(pick(URBAN, r), tinted(ri), 0.12), ri);
    const building = (x: number, topY: number, w: number, base: number, col: Rgb, style: "gable" | "spire", r: () => number, opts: { roof?: Rgb; window?: number } = {}): string => {
        if (topY >= H || base <= topY) return "";
        const shadeRight = lightX <= x + w / 2;
        let svg = `<rect x="${f1(x)}" y="${f1(topY)}" width="${f1(w + 0.5)}" height="${f1(base - topY)}" fill="${rgb(col)}"/>`;
        svg += `<rect x="${f1(shadeRight ? x + w * 0.78 : x)}" y="${f1(topY)}" width="${f1(w * 0.22)}" height="${f1(base - topY)}" fill="#000" fill-opacity="${(0.04 + 0.1 * lightStrength).toFixed(3)}"/>`;
        const roofCol = opts.roof ? rgb(opts.roof) : rgb(mix(col, BLACK, 0.08));
        if (style === "gable") svg += `<path d="M${f1(x - 0.5)} ${f1(topY)} L${f1(x + w / 2)} ${f1(topY - w * 0.45)} L${f1(x + w + 1)} ${f1(topY)}Z" fill="${roofCol}"/>`;
        else svg += `<path d="M${f1(x + w * 0.3)} ${f1(topY)} L${f1(x + w / 2)} ${f1(topY - w * 1.4)} L${f1(x + w * 0.7)} ${f1(topY)}Z" fill="${rgb(col)}"/>`;
        if (windowsOn > 0.01 && s > 0.45) {
            const ws = opts.window ?? 1;
            // the lit windows of a house: one shape for the warm ones, one for the cool (they never overlap)
            let warmD = "", coolD = "";
            for (let wy = topY + 2.5 * s * ws; wy < Math.min(base - 2 * s, H - 2); wy += 3.8 * s * ws) {
                for (let wx = x + 1.6 * s * ws; wx < x + w - 1.6 * s * ws; wx += 3.1 * s * ws) {
                    if (r() < windowsOn) { const d = rectD(wx, wy, 1.3 * s * ws, 1.8 * s * ws); if (r() < 0.12) coolD += d; else warmD += d; }
                    else { r(); }
                }
            }
            const alpha = memory ? 0.45 : 0.9;
            if (warmD) svg += `<path d="${warmD}" fill="#ffd58f" fill-opacity="${alpha}"/>`;
            if (coolD) svg += `<path d="${coolD}" fill="#cfe4ff" fill-opacity="${alpha}"/>`;
        }
        return svg;
    };
    const houses = (layer: Layer, count: number, spread: number) => {
        // a town on the slope: small houses with pitched roofs, and a tower
        const r = seeded(scene, "town"), x0 = W * (0.4 + r() * 0.25), parts: string[] = [];
        const items: { x: number; dy: number; w: number; h: number; tower: boolean }[] = [];
        for (let i = 0; i < count; i += 1) items.push({ x: x0 + (r() - 0.5) * W * spread, dy: (1 + r() * 14) * s, w: (5 + r() * 5) * s, h: (3.5 + r() * 3.5) * s, tower: i === 3 });
        items.sort((a, b) => a.dy - b.dy);
        for (const it of items) {
            const y = heightAt(layer.pts, it.x) + it.dy, wall = urban(1, r), roof = lit(pick(ROOFS, r), 1);
            parts.push(building(it.x, y - (it.tower ? it.h * 2.6 : it.h), it.tower ? it.w * 0.55 : it.w, y + 2 * s, wall, it.tower ? "spire" : "gable", r, { window: 0.6, roof }));
        }
        // chimney smoke from a few houses, where it is cold (round 11)
        if ((f.dress === "cold" || snow) && !memory && !still) {
            const sm = seeded(scene, "smoke");
            for (const it of items.filter((x) => !x.tower).slice(0, 3)) {
                const y = heightAt(layer.pts, it.x) + it.dy - it.h - it.w * 0.45;
                for (let k = 0; k < 3; k += 1) {
                    const d = 6 + sm() * 3;
                    parts.push(`<circle cx="${f1(it.x + it.w * 0.7)}" cy="${f1(y)}" r="${f1((1.4 + sm()) * s)}" fill="#e8ecf0" class="sk-rise" style="--d:${d.toFixed(1)}s;--dl:${(-k * d / 3).toFixed(1)}s;--o:.45;--x1:${f1((6 + sm() * 6) * s)}px;--y1:${f1(-(14 + sm() * 8) * s)}px"/>`);
                }
            }
        }
        out.push(parts.join(""));
    };
    /** Where a ridge peaks: the highest points between its neighbours. */
    const crests = (pts: Pts, n: number) => pts.filter((p, i) => i > 0 && i < pts.length - 1 && p[1] < pts[i - 1]![1] && p[1] <= pts[i + 1]![1] && p[0] > 4 && p[0] < W - 4).sort((a, b) => a[1] - b[1]).slice(0, n);
    /** Wisps blown off the crests: spindrift off snowy peaks, sand off dunes (round 11). */
    const wisps = (pts: Pts, colour: string, alpha: number) => {
        if (memory || still || sunAlt < 0) return;
        const w = seeded(scene, "wisps");
        out.push(crests(pts, 3).map(([x, y]) => {
            const d = 5 + w() * 4;
            return `<ellipse cx="${f1(x)}" cy="${f1(y - 1.5 * s)}" rx="${f1(6 * s)}" ry="${f1(1.6 * s)}" fill="${colour}" class="sk-rise" style="--d:${d.toFixed(1)}s;--dl:${(-w() * d).toFixed(1)}s;--o:${alpha};--x1:${f1((18 + w() * 14) * s)}px;--y1:${f1(-(3 + w() * 4) * s)}px"/>`;
        }).join(""));
    };
    const lightsAlong = (y: number, from: number, to: number, cars: boolean) => {
        if (!night || s < 0.45) return;
        const r = seeded(scene, "street"), parts: string[] = [];
        parts.push(`<path d="M${f1(from)} ${f1(y)} L${f1(to)} ${f1(y)}" stroke="#ffcf85" stroke-opacity=".14" stroke-width="${f1(4 * s)}"/>`);
        let dots = "";
        for (let x = from; x < to; x += (5 + r() * 4) * s) dots += `M${f1(x)} ${f1(y + (r() - 0.5) * s)}h0`;
        parts.push(`<path d="${dots}" stroke="#ffcf85" stroke-opacity="${memory ? 0.4 : 0.9}" stroke-width="${f1(1.8 * s)}" stroke-linecap="round"/>`);
        if (cars && !still && !memory) {
            for (let k = 0; k < 5; k += 1) {
                const right = k % 2 === 0, dur = 14 + r() * 12;
                parts.push(`<circle cx="0" cy="${f1(y + (right ? 1 : -1) * 0.8 * s)}" r="${f1(0.9 * s)}" fill="${right ? "#fff6e6" : "#ff6b5a"}" class="sk-drift" style="--d:${dur.toFixed(1)}s;--dl:${clockDelay(dur, k * 5.3)}s;--from:${f1(right ? from - 10 : to + 10)}px;--to:${f1(right ? to + 10 : from - 10)}px"/>`);
            }
        }
        out.push(parts.join(""));
    };

    if (season === "hot" && sunAlt > 35 && !memory) out.push(`<defs><filter id="${id("heat")}" x="-5%" y="-20%" width="110%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".012 .18" numOctaves="1" seed="3">${still ? "" : `<animate attributeName="baseFrequency" dur="4s" values=".012 .18;.014 .22;.012 .18" repeatCount="indefinite"/>`}</feTurbulence><feDisplacementMap in="SourceGraphic" scale="${f1(3 * s)}"/></filter></defs>`);

    /* cities: one coherent skyline from facts alone (size, density, height, sea, climate, hills), never designed per city */
    const SIZE = { town: 0, city: 1, large: 2, mega: 3 }[f.built ?? "town"];
    const dense = f.density === "dense", spread = f.density === "spread";
    const tall = f.height === "tall", lowRise = f.height === "low";
    const MAT = ({
        tropical: ["#ece3d3", "#ddd2bf", "#d3c8b5", "#e6dac6", "#c9bfae"], desert: ["#eee2c8", "#e2d0ab", "#f2e8d4", "#d8c49e"],
        dry: ["#e6d6b8", "#d8c6a4", "#ece0c8", "#cfbd9c"], green: ["#dcd6cb", "#cdc5b8", "#bfb8ad", "#d4c4ab", "#c8bba8"],
        cold: ["#d3d6da", "#bec5cb", "#cdbfb0", "#aeb6bd", "#c9c3b8"],
    }[f.dress] ?? ["#d6d0c4", "#c4bdb0"]).map(hex);
    const pitchedLow = f.dress === "cold" || f.dress === "green";
    const tanks = f.dress === "tropical" || f.dress === "dry" || f.dress === "desert";
    const ROOF2 = (f.dress === "cold" ? ["#59636d", "#4e7366", "#6b4a3f"] : ["#4b4f57", "#8c4a3a", "#6e5a4a"]).map(hex);
    // a low city stays low however large; without the facts, a city's towers stay modest (round 14)
    const heightScale = [0.3, 0.5, 0.82, 1][SIZE]! * (lowRise ? 0.42 : tall ? 1 : f.height === "mid" ? 0.8 : 0.9);
    const floorsOn = memory ? 0.2 : 0.5 * smooth(3, -7, sunAlt);
    const STEP = 3.4 * s;
    let glassId = "";
    const glass = () => {
        if (glassId) return glassId;
        glassId = id("glass");
        let gTop = night ? hex("#1b2442") : mix(sky.mid, hex("#7f9bb6"), 0.45), gBot = night ? hex("#0c1122") : mix(sky.hor, hex("#3f5468"), 0.55);
        if (memory) { gTop = mix(gTop, [60, 66, 90], 0.4); gBot = mix(gBot, [30, 34, 50], 0.4); }
        out.push(`<defs><linearGradient id="${glassId}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${rgb(gTop)}"/><stop offset="1" stop-color="${rgb(gBot)}"/></linearGradient></defs>`);
        return glassId;
    };
    const crownFactor = (b: Building) => (b.supertall ? 1.62 : b.landmark ? 1.13 : b.kind === "tower" || b.kind === "glass" ? 1.07 : b.kind === "low" && pitchedLow ? 1 + (b.w * 0.3) / Math.max(1, b.h) : 1);
    const drawTower = (b: Building, ri: 0 | 1 | 2, haze: number, r: () => number): string => {
        const x = b.x, w = b.w, top = b.top, base = Math.min(b.base, H + 2), h = base - top;
        if (h <= 0 || top >= H) return "";
        const isGlass = b.kind === "glass", lightRight = lightX > x + w / 2;
        const col = mix(lit(b.mat, ri), sky.hor, haze), body = isGlass ? `url(#${glass()})` : rgb(col);
        // the body and its setbacks or crown are one shape: the same paint, drawn one after the other
        let bodyD = rectD(x, top, w + 0.4, h);
        const p: string[] = [];
        // crowns: setbacks, a landmark's spire, a water tank, a pitched roof
        if (b.supertall) {
            for (let k = 1; k <= 3; k += 1) { const inset = w * 0.13 * k, hh = h * 0.12; bodyD += rectD(x + inset, top - hh * k, w - 2 * inset, hh + 0.5); }
            p.push(`<path d="${bodyD}" fill="${body}"/>`);
            p.push(`<line x1="${f1(x + w / 2)}" y1="${f1(top - h * 0.36)}" x2="${f1(x + w / 2)}" y2="${f1(top - h * 0.6)}" stroke="${rgb(col)}" stroke-width="${f1(0.9 * s)}"/>`);
        } else if (b.kind === "tower" || isGlass) {
            bodyD += rectD(x + w * 0.18, top - h * 0.06, w * 0.64, h * 0.06 + 0.5);
            p.push(`<path d="${bodyD}" fill="${body}"/>`);
            if (b.landmark) p.push(`<line x1="${f1(x + w / 2)}" y1="${f1(top - h * 0.06)}" x2="${f1(x + w / 2)}" y2="${f1(top - h * 0.13)}" stroke="${rgb(col)}" stroke-width="${f1(0.8 * s)}"/>`);
        } else {
            p.push(`<path d="${bodyD}" fill="${body}"/>`);
        }
        const crowned = b.supertall || b.kind === "tower" || isGlass;
        if (crowned) {
            // its crown is part of its body, above
        } else if (b.kind === "low" && pitchedLow) {
            p.push(`<path d="M${f1(x - 0.4)} ${f1(top)} L${f1(x + w / 2)} ${f1(top - w * 0.3)} L${f1(x + w + 0.8)} ${f1(top)}Z" fill="${rgb(mix(lit(b.roof, ri), sky.hor, haze))}"/>`);
        } else if (tanks && r() < 0.6) {
            p.push(`<rect x="${f1(x + w * (0.2 + r() * 0.4))}" y="${f1(top - 2.2 * s)}" width="${f1(Math.max(1.6, w * 0.2))}" height="${f1(2.2 * s)}" rx="${f1(0.5 * s)}" fill="${rgb(mix(col, BLACK, 0.18))}"/>`);
        }
        // the face away from the light, a lit edge on glass, a parapet catching the light; detail only where the light falls
        const inLight = night || Math.abs(x + w / 2 - lightX) < W * 0.38;
        p.push(`<rect x="${f1(lightRight ? x : x + w * 0.76)}" y="${f1(top)}" width="${f1(w * 0.24)}" height="${f1(h)}" fill="#000" fill-opacity="${((0.05 + 0.11 * lightStrength) * (1 - haze * 0.6) * 0.6).toFixed(3)}"/>`);
        if (isGlass && !night && inLight) p.push(`<rect x="${f1(lightRight ? x + w * 0.82 : x)}" y="${f1(top)}" width="${f1(w * 0.18)}" height="${f1(h)}" fill="#fff" fill-opacity="${(0.04 + 0.16 * lightStrength).toFixed(3)}"/>`);
        else if (!isGlass && inLight) p.push(`<rect x="${f1(x)}" y="${f1(top)}" width="${f1(w + 0.4)}" height="${f1(0.9 * s)}" fill="#fff" fill-opacity="${(0.06 + 0.16 * lightStrength).toFixed(3)}"/>`);
        // at night, lit floors as rows of windows: one path per building
        if (s > 0.5 && h > 10 * s && floorsOn > 0.01) {
            const rows: number[] = [];
            for (let y = top + 2.6 * s; y < base - 1.5 * s && y < H; y += STEP) rows.push(y);
            const litRows = rows.filter(() => r() < floorsOn * (1 - haze * 0.5));
            if (litRows.length) p.push(`<path d="${litRows.map((y) => `M${f1(x + w * 0.12)} ${f1(y)} h${f1(w * 0.76)}`).join("")}" stroke="${isGlass && r() < 0.5 ? "#d6e6ff" : "#ffd58f"}" stroke-opacity="${memory ? 0.4 : 0.85}" stroke-width="${f1(1.5 * s)}" stroke-dasharray="${isGlass ? `${f1(2.6 * s)} ${f1(0.8 * s)}` : `${f1(1.3 * s)} ${f1(1.5 * s)}`}"/>`);
        }
        if ((b.landmark || b.supertall) && night) p.push(`<circle cx="${f1(x + w / 2)}" cy="${f1(top - h * (b.supertall ? 0.6 : 0.13))}" r="${f1(1.1 * s)}" fill="#ff5b4a"${still ? "" : ` class="sk-redlight" style="animation-delay:${(-r() * 1.6).toFixed(2)}s"`}/>`);
        return p.join("");
    };
    const centresFor = (from: number, to: number, r: () => number) => {
        const span = to - from, n = SIZE >= 3 ? 2 : SIZE === 2 ? (r() < 0.5 ? 2 : 1) : 1;
        // a dense city's skyline runs wider across the scene
        const width = (SIZE >= 2 ? 0.16 + r() * 0.07 : 0.28) * (dense ? 1.5 : spread ? 0.85 : 1);
        return Array.from({ length: n }, (_, i) => ({ x: from + span * (n === 1 ? 0.55 + r() * 0.25 : 0.42 + i * 0.36 + (r() - 0.5) * 0.06), w: span * width, h: i === 0 ? 1 : 0.72 + r() * 0.2 }));
    };
    const skylineRow = (o: { from: number; to: number; baseAt: (x: number) => number; maxAt: (x: number) => number; centres: { x: number; w: number; h: number }[]; depth: "rear" | "back" | "front"; tag: string }) => {
        const r = seeded(scene, `sky${o.tag}`);
        const env = (x: number) => Math.max(0.04, ...o.centres.map((c) => c.h * Math.exp(-(((x - c.x) / c.w) ** 2))));
        const list: Building[] = [];
        let x = o.from, usedTall = false;
        while (x < o.to) {
            const big = SIZE >= 2, w = (big ? 6 + r() * 9 : 7 + r() * 10) * s * (o.depth === "front" ? 1 : 0.85);
            const cx = x + w / 2, e = env(cx), base = o.baseAt(cx), maxH = o.maxAt(cx), limit = base - yH - 2 * s;
            let h = maxH * (0.08 + 0.92 * Math.pow(e, 1.3)) * (0.6 + 0.4 * r()) * (o.depth === "front" ? 0.5 : o.depth === "rear" ? 0.85 : 1);
            // a dense city fills the gaps between towers with a mass of mid-rise
            if (dense && o.depth !== "front") h = Math.max(h, maxH * 0.32 * (0.7 + 0.3 * r()) * Math.min(1, e * 3));
            const b: Building = { x, w, base, top: 0, h: 0, mat: pick(MAT, r), roof: pick(ROOF2, r), kind: "low" };
            if (o.depth === "back" && big && !lowRise && e > 0.75 && !usedTall && (tall || r() < 0.4)) { h = maxH; b.landmark = true; b.supertall = tall; usedTall = true; }
            const rel = h / Math.max(1, maxH);
            b.kind = b.landmark || (rel > 0.5 && !lowRise) ? (big && (f.dress === "desert" || r() < 0.45) ? "glass" : "tower") : rel > 0.2 ? "mid" : "low";
            b.h = h;
            h = clamp(h, 3 * s, limit / crownFactor(b));
            b.top = base - h;
            list.push(b);
            // a spread-out city leaves gaps, with trees between
            const gap = dense ? 0.45 + r() * 0.25 : spread ? 0.9 + r() * 0.9 : 0.6 + r() * 0.42;
            x += w * gap;
        }
        const soft = !night, ri: 0 | 1 = o.depth === "front" ? 1 : 0;
        const haze = o.depth === "rear" ? (soft ? 0.6 : 0.42) : o.depth === "back" ? (soft ? 0.48 : 0.3) : soft ? 0.2 : 0.06;
        const rr = seeded(scene, `lights${o.tag}`);
        out.push(list.map((b) => drawTower(b, ri, haze, rr)).join(""));
        if (spread && kind && o.depth === "front") {
            const tr = seeded(scene, "citytrees"), trees: string[] = [];
            for (let tx = o.from; tx < o.to; tx += (10 + tr() * 16) * s) if (tr() < 0.5) trees.push(tree(kind, tx, o.baseAt(tx) + 1 * s, (6 + tr() * 5) * s, "mid", tr));
            out.push(trees.join(""));
        }
        return list;
    };
    const skyline = (from: number, to: number, baseAt: (x: number) => number, maxAt: (x: number) => number) => {
        const centres = centresFor(from, to, seeded(scene, "cityplan"));
        if (dense) skylineRow({ from, to, baseAt: (x) => baseAt(x) - 4 * s, maxAt, centres, depth: "rear", tag: "rear" });
        skylineRow({ from, to, baseAt: (x) => baseAt(x) - 2 * s, maxAt, centres, depth: "back", tag: "back" });
        skylineRow({ from, to, baseAt, maxAt, centres, depth: "front", tag: "front" });
    };
    const baseHaze = (pts: Pts) => {
        const hz = night ? mix(sky.hor, hex("#f2a35e"), 0.12) : mix(sky.hor, WHITE, 0.25), gid = uid("bh");
        out.push(`<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${rgb(hz)}" stop-opacity="0"/><stop offset="1" stop-color="${rgb(hz)}" stop-opacity="${night ? 0.35 : 0.55}"/></linearGradient></defs>`);
        out.push(`<path d="${linePath(pts.map(([x, y]) => [x, y - 12 * s] as const))} L${[...pts].reverse().map(([x, y]) => `${f1(x)} ${f1(y + 1)}`).join(" L")}Z" fill="url(#${gid})"/>`);
    };
    const coastCity = (): Rgb => {
        // the city stands along the shore to the right; the words' corner, bottom left, stays calm
        const from = W * (dense ? 0.22 : 0.3), to = W + 4;
        const near01 = (x: number) => clamp((x - from) / (to - from), 0, 1);
        const shoreY = (x: number) => yH + (36 + 18 * near01(x)) * s;
        const maxAt = (x: number) => (shoreY(x) - yH - 3 * s) * heightScale;
        const shore: [number, number][] = [];
        for (let i = 0; i <= 24; i += 1) { const x = from + (to - from) * (i / 24); shore.push([x, shoreY(x)]); }
        skyline(from, to, shoreY, maxAt);
        baseHaze(shore);
        out.push(`<path d="${linePath(shore)} L${[...shore].reverse().map(([x, y]) => `${f1(x)} ${f1(y + 3 * s)}`).join(" L")}Z" fill="${rgb(lit(mix(MAT[0]!, hex("#54524b"), 0.65), 1))}"/>`);
        // the city's reflection on the water: a soft band by day, trails of light by night
        if (!night) out.push(`<path d="${linePath(shore.map(([x, y]) => [x, y + 3 * s] as const))} L${[...shore].reverse().map(([x, y]) => `${f1(x)} ${f1(y + 11 * s)}`).join(" L")}Z" fill="${rgb(mix(lit(MAT[1]!, 1), sky.hor, 0.3))}" fill-opacity=".2"/>`);
        else {
            const rr = seeded(scene, "reflect");
            out.push(`<defs><linearGradient id="${id("rf")}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd58f" stop-opacity="${memory ? 0.3 : 0.6}"/><stop offset="1" stop-color="#ffd58f" stop-opacity="0"/></linearGradient></defs>`);
            for (let i = 0; i < 16; i += 1) {
                const x = from + rr() * (to - from), d = 1.4 + rr() * 2, dl = -rr() * 3;
                out.push(`<rect x="${f1(x)}" y="${f1(shoreY(x) + 3 * s)}" width="${f1(1.3 * s)}" height="${f1((6 + rr() * 14) * s)}" fill="url(#${id("rf")})"${still ? "" : ` class="sk-glint" style="--d:${d.toFixed(1)}s;--dl:${dl.toFixed(1)}s"`}/>`);
            }
            out.push(`<path d="${linePath(shore.map(([x, y]) => [x, y + 1.5 * s] as const))}" fill="none" stroke="#ffd08a" stroke-opacity="${memory ? 0.35 : 0.85}" stroke-width="${f1(1.3 * s)}" stroke-dasharray="${f1(0.8 * s)} ${f1(2.4 * s)}" stroke-linecap="round"/>`);
        }
        // the waterfront where you stand: a calm wall, a railing, lamps
        const wallY = (x: number) => yH + (44 + 24 * smooth(0.22, 0.95, x / W)) * s;
        const wall: [number, number][] = [];
        for (let i = 0; i <= 24; i += 1) { const x = -4 + (W + 8) * (i / 24); wall.push([x, wallY(x)]); }
        const stone = lit(mix(MAT[0]!, hex("#8b8478"), 0.45), 2), gid = id("wall");
        out.push(`<defs><linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="0" y1="${f1(yH + 55 * s)}" x2="0" y2="${H}"><stop offset="0" stop-color="${rgb(mix(stone, WHITE, 0.08))}"/><stop offset=".08" stop-color="${rgb(stone)}"/><stop offset="1" stop-color="${rgb(mix(stone, BLACK, 0.3))}"/></linearGradient></defs>`);
        out.push(`<path d="${smoothPath(wall)} L${W + 4} ${H} L-4 ${H}Z" fill="url(#${gid})"/>`);
        const rail = rgb(mix(stone, BLACK, 0.4));
        out.push(`<path d="${smoothPath(wall.map(([x, y]) => [x, y - 4 * s] as const))}" fill="none" stroke="${rail}" stroke-opacity=".7" stroke-width="${f1(0.8 * s)}"/>`);
        let posts = "", lamps = "", glows = "", bulbs = "";
        for (let x = 2; x < W; x += 7 * s) posts += `M${f1(x)} ${f1(wallY(x) - 4 * s)} V${f1(wallY(x))}`;
        out.push(`<path d="${posts}" stroke="${rail}" stroke-opacity=".55" stroke-width="${f1(0.6 * s)}"/>`);
        // the lamps: their posts one shape, their glows another, their bulbs a third (the lamps stand apart)
        for (let x = W * 0.12; x < W; x += 46 * s) {
            const y = wallY(x);
            lamps += `M${f1(x)} ${f1(y)}V${f1(y - 15 * s)}M${f1(x)} ${f1(y - 15 * s)}q${f1(2.5 * s)} 0 ${f1(3 * s)} ${f1(2 * s)}`;
            glows += circleD(x + 3 * s, y - 12.6 * s, 4.5 * s);
            bulbs += circleD(x + 3 * s, y - 12.6 * s, 1 * s);
        }
        out.push(`<path d="${lamps}" fill="none" stroke="${rail}" stroke-width="${f1(0.9 * s)}"/>`);
        if (night) out.push(`<path d="${glows}" fill="#ffd08a" fill-opacity="${memory ? 0.06 : 0.14}"/><path d="${bulbs}" fill="#fff1cf" fill-opacity="${memory ? 0.5 : 0.95}"/>`);
        return stone;
    };
    const inlandCity = (): Rgb => {
        if (f.form !== "plains") { const hills = ridgeLayer("far", farKind, yH, amp * 0.8); treesAlong(hills, 0.5, 2, 4); }
        const base = yH + 58 * s, maxH = (base - yH - 3 * s) * heightScale;
        skyline(-4, W + 4, () => base, () => maxH);
        baseHaze([[-4, base], [W + 4, base]]);
        out.push(`<rect x="-4" y="${f1(base)}" width="${W + 8}" height="${f1(16 * s)}" fill="${rgb(lit(mix(MAT[1]!, hex("#4a4842"), 0.6), 1))}"/>`);
        lightsAlong(base + 3 * s, -2, W + 2, true);
        // near rooftops, calm and low in detail where the words sit; street trees in the season's colours to the right
        const nr = seeded(scene, "nearroofs"), roofCol = lit(mix(MAT[1]!, hex("#3e3c38"), 0.55), 2);
        let x = -4, d = `M-4 ${H}`, edge = "";
        const tankMarks: string[] = [];
        while (x < W + 4) {
            const w = (16 + nr() * 26) * s, y = yH + (38 + 34 * smooth(0.3, 0.72, (x + w / 2) / W) + nr() * 7) * s;
            const seg = pitchedLow && nr() < 0.5 ? ` L${f1(x)} ${f1(y)} L${f1(x + w / 2)} ${f1(y - w * 0.22)} L${f1(x + w)} ${f1(y)}` : ` L${f1(x)} ${f1(y)} L${f1(x + w)} ${f1(y)}`;
            d += seg;
            edge += (edge ? "" : `M${f1(x)} ${f1(y)}`) + seg;
            if (tanks && nr() < 0.4) tankMarks.push(`<rect x="${f1(x + w * 0.5)}" y="${f1(y - 3 * s)}" width="${f1(3 * s)}" height="${f1(3 * s)}" rx="${f1(0.6 * s)}" fill="${rgb(mix(roofCol, BLACK, 0.15))}"/>`);
            x += w;
        }
        out.push(tankMarks.join(""));
        const tr = seeded(scene, "streettrees"), streetTree: TreeKind = f.dress === "cold" ? "conifer" : f.dress === "desert" ? "palm" : "broad";
        const trees: string[] = [];
        for (let tx = W * 0.4; tx < W + 4; tx += (9 + tr() * 14) * s) if (tr() < 0.55) trees.push(tree(streetTree, tx, base + (15 + tr() * 2) * s, (8 + tr() * 6) * s, "mid", tr));
        out.push(trees.join(""));
        out.push(`<path d="${d} L${W + 4} ${H}Z" fill="${rgb(roofCol)}"/><path d="${edge}" fill="none" stroke="#fff" stroke-opacity="${(0.05 + 0.12 * lightStrength).toFixed(3)}" stroke-width="${f1(0.9 * s)}"/>`);
        // roofs below the near edge: parapets catching light, seams between buildings; fainter where the words sit
        const tx = seeded(scene, "roofmarks");
        let lines = "", seams = "";
        for (let k = 0; k < 26; k += 1) {
            const x0 = tx() * W, y0 = yH + (80 + tx() * 50) * s, w0 = (10 + tx() * 26) * s;
            lines += `M${f1(x0)} ${f1(y0)} h${f1(w0)}`;
            if (tx() < 0.6) seams += `M${f1(x0)} ${f1(y0)} v${f1((6 + tx() * 14) * s)}`;
        }
        out.push(`<defs><linearGradient id="${id("fade")}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset=".6" stop-color="#fff" stop-opacity="1"/></linearGradient><mask id="${id("fm")}"><rect width="${W}" height="${H}" fill="url(#${id("fade")})"/></mask></defs>`);
        out.push(`<g mask="url(#${id("fm")})"><path d="${lines}" stroke="#fff" stroke-opacity="${(0.05 + 0.08 * lightStrength).toFixed(3)}" stroke-width="${f1(0.8 * s)}"/><path d="${seams}" stroke="#000" stroke-opacity=".12" stroke-width="${f1(0.8 * s)}"/></g>`);
        if (night && s > 0.5) {
            const wr = seeded(scene, "nearwin");
            let wins = "";
            for (let k = 0; k < 10; k += 1) { const wx = W * (0.62 + wr() * 0.36), wy = yH + (86 + wr() * 30) * s; wins += `M${f1(wx)} ${f1(wy)} h${f1((6 + wr() * 10) * s)}`; }
            out.push(`<path d="${wins}" stroke="#ffd58f" stroke-opacity="${memory ? 0.35 : 0.75}" stroke-width="${f1(1.5 * s)}" stroke-dasharray="${f1(1.3 * s)} ${f1(1.6 * s)}"/>`);
        }
        return roofCol;
    };

    let near: Rgb;
    const city = f.built && f.built !== "town";
    if (f.sea) {
        const seaBottom = yH + 46 * s;
        const water = mix(sky.hor, sky.mid, 0.35), deep = mix(mix(sky.mid, hex("#0d2e40"), 0.45), hex("#06091a"), 1 - L);
        out.push(`<defs><linearGradient id="${id("sea")}" x1="0" y1="${yH}" x2="0" y2="${f1(seaBottom)}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${rgb(memory ? mix(sky.hor, [40, 45, 70], 0.3) : water)}"/><stop offset="1" stop-color="${rgb(memory ? hex("#121833") : deep)}"/></linearGradient></defs><rect x="0" y="${yH}" width="${W}" height="${f1(H - yH)}" fill="url(#${id("sea")})"/>`);
        const sr = seeded(scene, "swell"), swell = rgb(mix(water, WHITE, 0.35));
        for (let k = 0; k < 9; k += 1) {
            const t = (k + 1) / 10, y = yH + 3 * s + t * t * (seaBottom - yH - 6 * s), w = (30 + t * 90) * s, x = sr() * (W - w);
            const d = (5 + sr() * 4) * scene.tempo, dl = -sr() * 6;
            out.push(`<path d="M${f1(x)} ${f1(y)} h${f1(w)}" stroke="${swell}" stroke-opacity="${(0.25 + 0.2 * L).toFixed(2)}" stroke-width="${f1((0.6 + t) * s)}" stroke-linecap="round"${still ? "" : ` class="sk-swell" style="--d:${d.toFixed(1)}s;--dl:${dl.toFixed(1)}s;--a:${f1((3 + t * 6) * s)}px"`}/>`);
        }
        // the sun's or moon's glitter on the water, at its true place
        const body = scene.sunVisible && sunAlt < 60 ? { x: scene.sunPos.x, col: sunAlt < 10 ? "#ffd2a0" : "#fff6e0", a: 0.9 }
            : scene.moonVisible && scene.moonPos && !memory && sunAlt < -4 ? { x: scene.moonPos.x, col: "#e6ecff", a: 0.55 * theSky.moon.lit + 0.15 } : null;
        if (body && body.x > -10 && body.x < W + 10) {
            const g = seeded(scene, `glint${Math.floor(body.x)}`);
            for (let i = 0; i < 16; i += 1) {
                const t = i / 16, y = yH + 2 * s + t * (seaBottom - yH - 6 * s), half = (2 + t * 13 + g() * 4) * s, dx = (g() - 0.5) * 6 * s * (1 + t);
                const op = body.a * (0.5 + 0.5 * g()), d = (1 + g() * 1.6) * 1.5, dl = -g() * 2;
                out.push(`<rect x="${f1(body.x + dx - half)}" y="${f1(y)}" width="${f1(half * 2)}" height="${f1(Math.max(0.8, 1.1 * s))}" rx="1" fill="${body.col}" fill-opacity="${op.toFixed(2)}"${still ? "" : ` class="sk-glint" style="--d:${d.toFixed(2)}s;--dl:${dl.toFixed(2)}s"`}/>`);
            }
        }
        if (!memory && sunAlt > 2 && s > 0.6) {
            const dur = 260, y = yH + 14 * s, sail = rgb(lit(hex("#f4efe4"), 1)), hull = rgb(lit(hex("#3a3a40"), 1));
            out.push(`<g${still ? ` transform="translate(${f1(W * 0.3)} 0)"` : ` class="sk-drift" style="--d:${dur}s;--dl:${clockDelay(dur)}s;--from:-20px;--to:${f1(W + 20)}px"`}><path d="M0 ${f1(y)} l${f1(3 * s)} ${f1(-8 * s)} l0 ${f1(8 * s)}Z" fill="${sail}"/><path d="M${f1(-1.5 * s)} ${f1(y + 0.5 * s)} h${f1(7 * s)} l${f1(-1.2 * s)} ${f1(1.5 * s)} h${f1(-4.6 * s)}Z" fill="${hull}"/></g>`);
        }
        const left = rand() < 0.5;
        if (f.form !== "plains") {
            const hills = ridgeLayer("far", farKind, yH + 1, 26 * s, left ? W * 0.45 : -4, left ? W + 4 : W * 0.55, (t) => (left ? smooth(0, 0.5, t) : 1 - smooth(0.5, 1, t)));
            if (kind === "conifer") treesAlong(hills, 0.7, 3, 6);
        }
        if (city) near = coastCity();
        else {
            const shore = ridgeLayer("near", dunes ? "dunes" : "plains", seaBottom, 14 * s);
            out.push(`<path d="${shore.topPath}" fill="none" stroke="#ffffff" stroke-opacity="${(0.25 + 0.3 * L).toFixed(2)}" stroke-width="${f1(1.2 * s)}" stroke-dasharray="${f1(10 * s)} ${f1(6 * s)}"${still ? "" : ` class="sk-lap"`}/>`);
            if (f.built === "town") houses(shore, 10, 0.3);
            else treesAlong(shore, kind === "palm" ? 0.75 : 0.5, kind === "palm" ? 16 : 10, kind === "palm" ? 26 : 18, true);
            near = shore.col;
        }
    } else if (city) {
        near = inlandCity();
    } else {
        const far = ridgeLayer("far", farKind, yH, amp);
        if (snow && f.form === "mountains") wisps(far.pts, "#f4f7fa", 0.55);
        // a haze along the horizon: deeper, softer distance
        out.push(`<defs><linearGradient id="${id("hz")}" gradientUnits="userSpaceOnUse" x1="0" y1="${f1(yH - 6 * s)}" x2="0" y2="${f1(yH + 30 * s)}"><stop offset="0" stop-color="${rgb(sky.hor)}" stop-opacity="0"/><stop offset=".35" stop-color="${rgb(sky.hor)}" stop-opacity="${(0.32 + 0.1 * L).toFixed(2)}"/><stop offset="1" stop-color="${rgb(sky.hor)}" stop-opacity="0"/></linearGradient></defs><rect x="0" y="${f1(yH - 6 * s)}" width="${W}" height="${f1(36 * s)}" fill="url(#${id("hz")})"/>`);
        if (kind === "conifer" && f.form === "mountains") treesAlong(far, 0.45, 2, 4);
        if ((f.form === "hills" || f.form === "mountains") && (season === "wet" || (sunAlt > -6 && sunAlt < 9) || f.terraces)) mist(yH + 18 * s);
        const mid = ridgeLayer("mid", farKind === "mountains" ? "hills" : farKind, yH + 22 * s, Math.max(10 * s, amp * 0.75));
        if (f.terraces) terraces(mid);
        if (f.boulders) boulders(mid, 7);
        if (f.built === "town") houses(mid, 18, 0.36);
        if (kind && kind !== "palm") treesAlong(mid, kind === "acacia" ? 0.25 : f.dress === "cold" || f.dress === "green" || f.dress === "tropical" ? 0.75 : 0.4, 4, 8);
        const ground = ridgeLayer("near", dunes ? "dunes" : f.form === "plains" || f.neutral ? "plains" : "hills", yH + 60 * s, 18 * s);
        if (f.form === "plains" && !dunes && !f.neutral) fields(ground);
        if (f.terraces) terraces(ground);
        if (dunes) { ripples(ground); wisps(ground.pts, rgb(mix(ground.col, WHITE, 0.3)), 0.5); }
        if (f.boulders) boulders(ground, 4);
        if (kind) treesAlong(ground, kind === "acacia" ? 0.25 : 0.5, 12, 20, true);
        near = ground.col;
    }
    out.push(`</g>`);
    return { svg: out.join(""), nearColour: near };
}

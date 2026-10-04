/**
 * The sky (HERO.md §6, §7): its gradient, the twilight glow where the sun is, a city's glow, the glow
 * of anticipation and homecoming, the stars, the moon's glow, and the clouds.
 */
import { clamp, f1, hex, rgb, smooth } from "./colour";
import { circleD, clockDelay, footGlow, seeded, type Scene } from "./scene";

/** How much a city lights its own sky at night, by its size. */
export function cityGlow(scene: Scene): number {
    const built = scene.facts.built;
    return built ? { mega: 0.3, large: 0.26, city: 0.16, town: 0.08 }[built] : 0;
}

/**
 * The sky in three layers, each arriving in its turn (HERO.md §7): its colour and glows with the
 * shared clip and the clouds' gradients; the night (stars, meteors, the moon's glow); and the clouds.
 */
export function drawSky(scene: Scene): { readonly svg: string; readonly night: string; readonly clouds: string } {
    const { W, H, yH, top, s, sky, colours, memory, id, journey } = scene;
    const sunAlt = sky.sun.altitude;
    const out: string[] = [], night: string[] = [];
    out.push(`<defs><linearGradient id="${id("sky")}" x1="0" y1="0" x2="0" y2="${yH}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${rgb(colours.top)}"/><stop offset=".62" stop-color="${rgb(colours.mid)}"/><stop offset="1" stop-color="${rgb(colours.hor)}"/></linearGradient><clipPath id="${id("clip")}"><rect width="${W}" height="${yH}"/></clipPath></defs>`);
    out.push(`<rect width="${W}" height="${H}" fill="url(#${id("sky")})"/>`);
    // twilight on the horizon where the sun is, from 25° above to 16° below
    if (!memory && sunAlt > -16 && sunAlt < 25) {
        const g = Math.exp(-(((sunAlt - 1.5) / (sunAlt < 1.5 ? 6.5 : 9)) ** 2)) * 0.8;
        const col = rgb(sunAlt < -3 ? hex("#e07a8c") : hex("#ffa36b"));
        const gx = clamp(scene.sunPos.x, -W * 0.15, W * 1.15);
        out.push(`<defs><radialGradient id="${id("tw")}" cx="${f1(gx)}" cy="${yH}" r="${f1(W * 0.75)}" gradientUnits="userSpaceOnUse" gradientTransform="translate(${f1(gx)} ${yH}) scale(1 .62) translate(${f1(-gx)} ${-yH})"><stop offset="0" stop-color="${col}" stop-opacity="${g.toFixed(3)}"/><stop offset=".45" stop-color="${col}" stop-opacity="${(g * 0.35).toFixed(3)}"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient></defs><rect width="${W}" height="${yH}" fill="url(#${id("tw")})"/>`);
    }
    const glow = cityGlow(scene);
    if (glow && sunAlt < -4) out.push(footGlow(id("cg"), W / 2, yH, W * 2.2, rgb(hex("#f2a35e")), glow * (memory ? 0.4 : 1) * smooth(-4, -10, sunAlt), W));
    // anticipation grows through the last month; on the last day, home glows a little
    if (journey.phase === "before") out.push(footGlow(id("b"), 0, yH, W, rgb(scene.hueC(62)), 0.55 * clamp(1 - (journey.daysUntil ?? 30) / 30, 0, 1), W));
    if (journey.phase === "return") out.push(footGlow(id("l"), W, yH, W, rgb(scene.hueC(62)), 0.35, W));

    // stars, in three depths, fading in through twilight; fewer over a bright city and under a bright moon
    const v = memory ? 1 : smooth(4, 14, -sunAlt);
    if (v > 0.01) {
        const r = seeded(scene, "stars");
        const pollution = 1 - glow * 1.8;
        // the still stars are a few shapes, one for each colour and brightness; only the twinkling third are their own
        const still = new Map<string, string>();
        night.push(`<g class="sk-stars" opacity="${v.toFixed(3)}">`);
        ([[70, 0.45, 0.75, 0.55], [34, 0.8, 1.1, 0.75], [12, 1.2, 1.6, 0.95]] as const).forEach(([n, r0, r1, op], layer) => {
            const dim = (layer === 0 ? 1 - 0.6 * sky.moon.lit * scene.moonUp : 1) * (layer < 2 ? pollution : 1);
            for (let i = 0; i < n; i += 1) {
                const x = r() * W, y = top * 0.4 + r() * (yH - top * 0.4 - 6 * s), size = (r0 + r() * (r1 - r0)) * Math.max(0.7, s);
                const tint = r(), col = tint < 0.2 ? "#dfe8ff" : tint > 0.88 ? "#fff0d8" : "#fff";
                const twinkles = r() < 0.35;
                const d = (3 + r() * 6) * scene.tempo, dl = -r() * 8;
                const alpha = (op * dim).toFixed(2);
                if (scene.still || !twinkles) { const k = `${col}|${alpha}`; still.set(k, (still.get(k) ?? "") + circleD(x, y, size)); }
                else night.push(`<circle cx="${f1(x)}" cy="${f1(y)}" r="${size.toFixed(2)}" fill="${col}" fill-opacity="${alpha}" class="sk-tw" style="--d:${d.toFixed(1)}s;--dl:${dl.toFixed(1)}s"/>`);
            }
        });
        for (const [k, d] of still) { const [col, alpha] = k.split("|"); night.push(`<path d="${d}" fill="${col}" fill-opacity="${alpha}"/>`); }
        night.push(`</g>`);
    }
    night.push(`<g class="sk-meteors" clip-path="url(#${id("clip")})"></g>`);
    if (scene.moonUp && scene.moonVisible && scene.moonPos) {
        night.push(`<defs><radialGradient id="${id("mg")}"><stop offset="0" stop-color="#c9d4ff" stop-opacity="${(0.22 * sky.moon.lit).toFixed(3)}"/><stop offset="1" stop-color="#c9d4ff" stop-opacity="0"/></radialGradient></defs><circle cx="${f1(scene.moonPos.x)}" cy="${f1(scene.moonPos.y)}" r="${f1(80 * s)}" fill="url(#${id("mg")})" clip-path="url(#${id("clip")})"/>`);
    }
    const cloudLayer = memory ? { defs: "", html: "" } : clouds(scene);
    out.push(cloudLayer.defs);
    return { svg: out.join(""), night: night.join(""), clouds: cloudLayer.html };
}

/**
 * Clouds by the climate and season, lit by the moment. Each is its own small layer that the browser
 * moves without repainting, drifting continuously; a redraw never moves them (clock-phased).
 */
function clouds(scene: Scene): { readonly defs: string; readonly html: string } {
    const { W, yH, top, s, sky, id, still, facts, season } = scene, sunAlt = sky.sun.altitude;
    const r = seeded(scene, "clouds");
    let n = facts.dress === "desert" ? 1 : facts.dress === "dry" ? 2 : 3, a = facts.dress === "desert" ? 0.32 : 0.5, low = 0;
    if (season === "wet") { n = 5; a *= 1.35; low = 1; }
    if (season === "hot") a *= 0.7;
    let col: string, under: string, ua: number;
    if (sunAlt > 12) { col = "#ffffff"; under = season === "wet" ? "#9aa6b4" : "#e8eef4"; ua = season === "wet" ? 0.8 : 0.4; }
    else if (sunAlt > -2) { col = "#fff1e2"; under = "#f29d7a"; ua = 0.75; }
    else if (sunAlt > -10) { col = "#cf95a8"; under = "#7d6a9a"; ua = 0.5; a *= 0.7; }
    else { col = scene.moonUp ? "#8e9ac2" : "#5f6a92"; under = col; ua = 0.3; a *= scene.moonUp ? 0.32 : 0.2; }
    const c = rgb(hex(col)), u = rgb(hex(under));
    const defs = `<defs><radialGradient id="${id("cp")}"><stop offset="0" stop-color="${c}" stop-opacity="${a.toFixed(3)}"/><stop offset=".55" stop-color="${c}" stop-opacity="${(a * 0.55).toFixed(3)}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient><radialGradient id="${id("cu")}"><stop offset="0" stop-color="${u}" stop-opacity="${(a * ua).toFixed(3)}"/><stop offset="1" stop-color="${u}" stop-opacity="0"/></radialGradient></defs>`;
    const layers: string[] = [];
    for (let i = 0; i < n; i += 1) {
        const w = (70 + r() * 70) * s * (1 + low * 0.4), cy = top + 14 * s + r() * (yH * (low ? 0.4 : 0.55) - top) + low * 20 * s;
        const dur = (120 + r() * 90) * 1.4, off = r() * dur, x0 = -w, span = W + 2 * w;
        const sx = r() * W;
        const puffs: string[] = [];
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (let k = 0; k < 5 + low; k += 1) {
            const px = -w / 2 + (k + 0.5) * (w / (5 + low)) + (r() - 0.5) * 6 * s, py = cy + (r() - 0.5) * 6 * s - Math.sin(((k + 0.5) / 5) * Math.PI) * 7 * s;
            const rx = (16 + r() * 14) * s * (1 + low * 0.2), ry = rx * (0.55 + r() * 0.2);
            puffs.push(`<ellipse cx="${f1(px)}" cy="${f1(py + ry * 0.35)}" rx="${f1(rx * 1.1)}" ry="${f1(ry * 0.8)}" fill="url(#${id("cu")})"/><ellipse cx="${f1(px)}" cy="${f1(py)}" rx="${f1(rx)}" ry="${f1(ry)}" fill="url(#${id("cp")})"/>`);
            minX = Math.min(minX, px - rx * 1.1); maxX = Math.max(maxX, px + rx * 1.1);
            minY = Math.min(minY, py - ry); maxY = Math.max(maxY, py + ry * 1.15);
        }
        const bw = maxX - minX, bh = maxY - minY;
        const place = `left:${f1(minX)}px;top:${f1(minY)}px;width:${f1(bw)}px;height:${f1(bh)}px`;
        const move = still ? `transform:translateX(${f1(sx)}px)` : `--d:${dur.toFixed(0)}s;--dl:${clockDelay(dur, off)}s;--from:${f1(x0)}px;--to:${f1(x0 + span)}px`;
        layers.push(`<svg class="hero__cloud${still ? "" : " sk-drift"}" style="${place};${move}" viewBox="${f1(minX)} ${f1(minY)} ${f1(bw)} ${f1(bh)}" aria-hidden="true">${puffs.join("")}</svg>`);
    }
    return { defs, html: layers.join("") };
}

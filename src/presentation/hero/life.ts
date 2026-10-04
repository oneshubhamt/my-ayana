/**
 * Life and the season's weather (HERO.md §8): fireflies, butterflies, motes in the light, snow
 * sparkling, and rain or snow on the days of their season. Only where true, never many, never in
 * the sky of memories, and none when nothing may move. Birds and drifting leaves come and go on
 * their own timers (live.ts).
 */
import { clamp, f1 } from "./colour";
import { seeded, type Scene } from "./scene";
import { treeKind } from "./land";

export function drawLife(scene: Scene): string {
    const { W, H, yH, s, sky, season, facts: f, memory, still } = scene;
    if (memory || still) return `<g class="sk-life"></g>`;
    const sunAlt = sky.sun.altitude, r = seeded(scene, "life"), html: string[] = [];
    const humid = f.dress === "tropical" || season === "wet" || (f.dress === "green" && season !== "snow" && season !== "autumn");
    const wander = (amp: number, ampY: number, d: number) => `class="sk-wander" style="--d:${d.toFixed(1)}s;--dl:${(-r() * d).toFixed(1)}s;--x1:${f1((r() - 0.5) * amp)}px;--y1:${f1((r() - 0.5) * ampY)}px;--x2:${f1((r() - 0.5) * amp)}px;--y2:${f1((r() - 0.5) * ampY)}px;--x3:${f1((r() - 0.5) * amp)}px;--y3:${f1((r() - 0.5) * ampY)}px"`;
    // fireflies on warm, humid nights, away from cities
    if (sunAlt < -5 && humid && !f.built) {
        for (let i = 0; i < 9; i += 1) {
            const x = W * (0.35 + r() * 0.6), y = yH + (8 + r() * 60) * s, d = (8 + r() * 8) * scene.tempo;
            html.push(`<g transform="translate(${f1(x)} ${f1(y)})"><g ${wander(30 * s, 16 * s, d)}><g class="sk-blink" style="--d:${(1.8 + r() * 2.4).toFixed(1)}s;--dl:${(-r() * 4).toFixed(1)}s"><circle r="${f1(3.2 * s)}" fill="#e8ff9a" fill-opacity=".25"/><circle r="${f1(1 * s)}" fill="#f4ffc4"/></g></g></g>`);
        }
    }
    // butterflies by day in spring, the wet season and the tropics, away from cities
    if (sunAlt > 8 && (season === "spring" || season === "wet" || (f.dress === "tropical" && season !== "snow")) && !f.built) {
        for (let i = 0; i < 2; i += 1) {
            const x = W * (0.4 + r() * 0.5), y = yH + (14 + r() * 40) * s, d = 14 + r() * 8, col = ["#f2c14e", "#f5f1e6", "#e98b5f"][Math.floor(r() * 3)] ?? "#f2c14e";
            html.push(`<g transform="translate(${f1(x)} ${f1(y)})"><g ${wander(70 * s, 24 * s, d)}><g class="sk-flap" style="--d:.18s"><path d="M0 0 C-3 -3 -4 -1 -3 1 C-2 2 -1 1 0 0Z M0 0 C3 -3 4 -1 3 1 C2 2 1 1 0 0Z" fill="${col}" transform="scale(${f1(1.3 * s)})"/></g></g></g>`);
        }
    }
    // motes in the light: dust in heat and dry air, pollen in spring
    if (sunAlt > 5 && (season === "hot" || season === "spring" || f.dress === "dry" || f.dress === "desert")) {
        for (let i = 0; i < 9; i += 1) {
            const x = clamp(scene.sunPos.x + (r() - 0.5) * W * 0.6, 0, W), y = yH - r() * 60 * s, d = 7 + r() * 6;
            html.push(`<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1((0.5 + r() * 0.7) * s)}" fill="#fff8e0" class="sk-rise" style="--d:${d.toFixed(1)}s;--dl:${(-r() * d).toFixed(1)}s;--o:${(0.35 + r() * 0.4).toFixed(2)};--x1:${f1((r() - 0.3) * 20 * s)}px;--y1:${f1(-(20 + r() * 40) * s)}px"/>`);
        }
    }
    // seeds drifting on a temperate summer's day (round 11)
    const summer = (sky.place.latitude >= 0 ? [5, 6, 7, 8] : [11, 12, 1, 2]).includes(scene.month);
    if (sunAlt > 8 && summer && f.dress === "green" && !f.built) {
        for (let i = 0; i < 5; i += 1) {
            const x = W * (0.2 + r() * 0.7), y = yH - (10 + r() * 50) * s, d = 16 + r() * 10;
            html.push(`<g transform="translate(${f1(x)} ${f1(y)})"><circle r="${f1(0.9 * s)}" fill="#fffdf4" fill-opacity=".85" ${wander(80 * s, 30 * s, d)}/></g>`);
        }
    }
    // snow sparkling in the sun
    if (season === "snow" && sunAlt > 3) {
        for (let i = 0; i < 16; i += 1) html.push(`<circle cx="${f1(r() * W)}" cy="${f1(yH + (4 + r() * 70) * s)}" r="${f1(0.8 * s)}" fill="#fff" class="sk-tw" style="--d:${(1 + r() * 2).toFixed(1)}s;--dl:${(-r() * 3).toFixed(1)}s"/>`);
    }
    // the season's rain or snow, on the days it falls: fine, light and slow
    if (sky.falling === "rain") {
        const rr = seeded(scene, `rain${scene.journey.today}`), night = sunAlt < -4;
        let d = "";
        const drops: string[] = [];
        for (let i = 0; i < 34; i += 1) {
            const x = rr() * (W + 40 * s) - 20 * s, len = (7 + rr() * 7) * s, dur = 1.3 + rr() * 0.7;
            drops.push(`<path d="M${f1(x)} ${f1(-len)} l${f1(-len * 0.12)} ${f1(len)}" class="sk-fall" style="--d:${dur.toFixed(2)}s;--dl:${(-rr() * dur).toFixed(2)}s;--x1:${f1(-H * 0.12)}px;--y1:${f1(H + 2 * len)}px"/>`);
        }
        d = drops.join("");
        html.push(`<g stroke="#e6eef6" stroke-opacity="${night ? 0.22 : 0.34}" stroke-width="${f1(0.7 * s)}" stroke-linecap="round" fill="none">${d}</g>`);
    } else if (sky.falling === "snow") {
        const rr = seeded(scene, `snow${scene.journey.today}`);
        const flakes: string[] = [];
        for (let i = 0; i < 40; i += 1) {
            const x = rr() * W, dur = 9 + rr() * 6, size = (0.7 + rr() * 0.9) * s;
            flakes.push(`<circle cx="${f1(x)}" cy="${f1(-4 * s)}" r="${f1(size)}" class="sk-fall" style="--d:${dur.toFixed(1)}s;--dl:${(-rr() * dur).toFixed(1)}s;--x1:${f1((rr() - 0.5) * 40 * s)}px;--y1:${f1(H + 8 * s)}px"/>`);
        }
        html.push(`<g fill="#fff" fill-opacity=".8">${flakes.join("")}</g>`);
    }
    return `<g class="sk-life">${html.join("")}</g>`;
}

/** Whether leaves or petals drift through now and then. */
export function drifts(scene: Scene): "autumn" | "spring" | undefined {
    if (scene.memory || scene.still) return undefined;
    if (scene.season === "autumn" && treeKind(scene.facts) === "broad") return "autumn";
    if (scene.season === "spring") return "spring";
    return undefined;
}

/** Whether birds cross now: at dawn and dusk. */
export function birdsFly(scene: Scene): boolean {
    const alt = scene.sky.sun.altitude;
    return !scene.memory && !scene.still && alt > -4 && alt < 14;
}

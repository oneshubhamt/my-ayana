/**
 * The hero's colour: the sky's colours by the sun's height, and the refined look's grade, which
 * every colour passes through (HERO.md §13). Colours are [r, g, b] in 0–255.
 */

export type Rgb = readonly [number, number, number];

export const hex = (value: string): Rgb => [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16)) as unknown as Rgb;
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const smooth = (a: number, b: number, x: number): number => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
};
export const clamp = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x));
/** A number for SVG, to one decimal. */
export const f1 = (n: number): string => (Math.round(n * 10) / 10).toString();
export const WHITE: Rgb = [255, 255, 255];
export const BLACK: Rgb = [0, 0, 0];

/** Relative luminance (WCAG). */
export function lum(c: Rgb): number {
    const f = (v: number) => {
        const x = v / 255;
        return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
}
export function contrast(a: Rgb, b: Rgb): number {
    const x = lum(a) + 0.05, y = lum(b) + 0.05;
    return x > y ? x / y : y / x;
}
export function hsl(h: number, s: number, l: number): Rgb {
    const sat = s / 100, light = l / 100;
    const k = (n: number) => (n + h / 30) % 12, a = sat * Math.min(light, 1 - light);
    return [0, 8, 4].map((n) => 255 * (light - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)))) as unknown as Rgb;
}

type Grade = (c: Rgb) => Rgb;
let grade: Grade | undefined;

/** Draws with a grade in force: every `rgb()` inside passes through it. */
export function graded<T>(with_: Grade | undefined, draw: () => T): T {
    const before = grade;
    grade = with_;
    try {
        return draw();
    } finally {
        grade = before;
    }
}

/** A colour for SVG, through the grade. */
export function rgb(c: Rgb, alpha = 1): string {
    const g = grade ? grade(c) : c;
    const parts = g.map((v) => Math.round(Math.max(0, Math.min(255, v)))).join(" ");
    return `rgb(${parts}${alpha < 1 ? ` / ${Math.max(0, alpha).toFixed(3)}` : ""})`;
}

/**
 * A painterly grade: a little less saturation at bright noon, shadows warmed, highlights softened
 * toward paper. The past is graded like an old photograph: faded, warm, its blacks lifted.
 */
export function makeGrade(memory: boolean, sunAltitude: number): Grade {
    const sat = memory ? 0.26 : 0.03 + 0.06 * smooth(20, 60, sunAltitude);
    const shadow = hex(memory ? "#5e4632" : sunAltitude < -6 ? "#2c2440" : "#6a4836");
    const light = hex(memory ? "#f1dcb8" : "#fbf2e4");
    const sepia = hex("#c4a079");
    return (c) => {
        const l = lum(c), g = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
        let o: Rgb = [c[0] + (g - c[0]) * sat, c[1] + (g - c[1]) * sat, c[2] + (g - c[2]) * sat];
        o = mix(o, shadow, 0.08 * (1 - l) ** 2);
        o = mix(o, light, 0.05 * l * l);
        if (memory) {
            o = mix(o, sepia, 0.06);
            o = [10 + o[0] * 0.95, 10 + o[1] * 0.95, 10 + o[2] * 0.95];
        }
        return o;
    };
}

export interface SkyColours { readonly top: Rgb; readonly mid: Rgb; readonly hor: Rgb }

// The sky's three colours (top, middle, horizon) at fixed heights of the sun, blended between.
const SKY: readonly (readonly [number, Rgb, Rgb, Rgb])[] = ([
    [-90, "#050918", "#0a1330", "#141b40"], [-18, "#050918", "#0a1330", "#141b40"], [-12, "#08102b", "#131e47", "#252b59"],
    [-6, "#16204a", "#33366a", "#8a5878"], [-3, "#24356e", "#5a5c92", "#d98a72"], [0, "#355691", "#8c8bb0", "#f2a877"],
    [3, "#4f7fb5", "#adb5c8", "#f5c495"], [8, "#68a0cf", "#c2d6e1", "#f2d9b8"], [20, "#76b0da", "#c4e1ec", "#eee9dc"],
    [45, "#68a8d8", "#bcdff0", "#e9efe8"], [90, "#5fa2d6", "#b8ddf0", "#e6efe9"],
] as const).map(([a, t, m, h]) => [a, hex(t), hex(m), hex(h)] as const);

/** The sky's colours for the sun's true altitude, blended continuously. */
export function skyColours(altitude: number): SkyColours {
    let i = SKY.findIndex((s) => s[0] >= altitude);
    if (i <= 0) i = i === 0 ? 1 : SKY.length - 1;
    const a = SKY[i - 1]!, b = SKY[i]!, t = clamp((altitude - a[0]) / (b[0] - a[0]), 0, 1);
    return { top: mix(a[1], b[1], t), mid: mix(a[2], b[2], t), hor: mix(a[3], b[3], t) };
}

/** The sky of memories: a warm, faded night, like an old photograph. */
export const MEMORY_SKY: SkyColours = { top: hex("#141322"), mid: hex("#2a2234"), hor: hex("#553c3c") };

/**
 * Colour that means something: the hero sky follows the time of day at the
 * destination, and each journey keeps its own hue across the app.
 */

export type SkyName = "night" | "dawn" | "morning" | "day" | "golden" | "dusk";

export function skyFor(hour: number): SkyName {
    if (hour < 5 || hour >= 21) return "night";
    if (hour < 7) return "dawn";
    if (hour < 10) return "morning";
    if (hour < 16) return "day";
    if (hour < 19) return "golden";
    return "dusk";
}

// Curated hues that sit well on warm paper in both themes.
const HUES = [168, 18, 206, 284, 38, 142, 348, 228, 8, 190, 262, 96];

export function tripHue(seed: string): number {
    let hash = 2166136261;
    for (let index = 0; index < seed.length; index += 1) {
        hash ^= seed.charCodeAt(index);
        hash = Math.imul(hash, 16777619);
    }
    return HUES[(hash >>> 0) % HUES.length] ?? 168;
}

/** Where along the arc the traveller is: 0 before leaving, 1 once home. */
export function journeyProgress(dayNumber: number | undefined, dayCount: number, phase: "before" | "away" | "return" | "after", hour: number): number {
    if (phase === "before") return 0;
    if (phase === "after") return 1;
    const withinDay = Math.min(1, Math.max(0, hour / 24));
    const elapsed = ((dayNumber ?? 1) - 1 + withinDay) / Math.max(1, dayCount);
    return Math.min(0.97, Math.max(0.03, elapsed));
}

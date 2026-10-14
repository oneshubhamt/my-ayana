import { STORAGE } from "../../domain/storage";
/**
 * The hero's two choices in Settings (HERO.md §6, §13): which sky the journeys show (the living one, or
 * the earlier, simpler one), and how the moon is named (by tithi, or in English). Kept in this browser.
 */

export type SkyStyle = "living" | "simple";
export type MoonNames = "tithi" | "english";

const SKY_KEY = STORAGE.local.sky;
const MOON_KEY = STORAGE.local.moon;
export const HERO_PREFERENCE_EVENT = "ayana:heropreference";

function read<T extends string>(key: string, values: readonly T[], fallback: T): T {
    try {
        const value = localStorage.getItem(key);
        return values.find((option) => option === value) ?? fallback;
    }
    catch {
        return fallback;
    }
}
function write(key: string, value: string): void {
    try { localStorage.setItem(key, value); }
    catch { /* It lasts for this visit. */ }
    remembered = undefined;
    window.dispatchEvent(new CustomEvent(HERO_PREFERENCE_EVENT));
}

let remembered: { sky: SkyStyle; moon: MoonNames } | undefined;
const choices = () => (remembered ??= { sky: read(SKY_KEY, ["living", "simple"] as const, "living"), moon: read(MOON_KEY, ["tithi", "english"] as const, "tithi") });

/** The living sky by default; the earlier, simpler one by choice. */
export const skyStyle = (): SkyStyle => choices().sky;
/** Tithi by default (HERO.md §6). */
export const moonNames = (): MoonNames => choices().moon;
export const writeSkyStyle = (style: SkyStyle): void => write(SKY_KEY, style);
export const writeMoonNames = (names: MoonNames): void => write(MOON_KEY, names);

if (typeof window !== "undefined") window.addEventListener("storage", (event) => { if (event.key === SKY_KEY || event.key === MOON_KEY) remembered = undefined; });

const HINT_KEY = STORAGE.local.starsTip;
/** The one-time hint over the sky of memories (HERO.md §11): seen once a star has been tapped. */
export function starHintSeen(): boolean {
    try { return localStorage.getItem(HINT_KEY) === "seen"; }
    catch { return false; }
}
export function seeStarHint(): void {
    try { localStorage.setItem(HINT_KEY, "seen"); }
    catch { /* It is seen for this visit. */ }
}

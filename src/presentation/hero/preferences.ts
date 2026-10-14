import { STORAGE } from "../../domain/storage";
import { preference, writePreference, PREFERENCES_EVENT } from "../preferences";

export type SkyStyle = "living" | "simple";
export type MoonNames = "tithi" | "english";
export const HERO_PREFERENCE_EVENT = PREFERENCES_EVENT;
export const skyStyle = (): SkyStyle => preference("sky");
export const moonNames = (): MoonNames => preference("moon");
export const writeSkyStyle = (style: SkyStyle): Promise<void> => writePreference("sky", style);
export const writeMoonNames = (names: MoonNames): Promise<void> => writePreference("moon", names);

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

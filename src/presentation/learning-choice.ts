import { STORAGE } from "../domain/storage";
/**
 * Whether the + bar learns from your corrections: off unless switched on in Settings. On, a line you
 * keep as another kind than the bar guessed is remembered, and the next line of its shape reads as
 * you kept it. A choice for this device, like the reader; the corrections themselves are your data.
 */
const KEY = STORAGE.local.learning;

export function learningChoice(): boolean {
    try { return localStorage.getItem(KEY) === "on"; }
    catch { return false; }
}

export function writeLearningChoice(on: boolean): void {
    try { localStorage.setItem(KEY, on ? "on" : "off"); }
    catch { /* It lasts for this visit. */ }
}

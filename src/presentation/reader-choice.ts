import { STORAGE } from "../domain/storage";
import type { ReaderEngineName } from "../application";

/**
 * Which engine reads the + bar: the lattice, unless the first reader is chosen in Settings. The
 * first reader is kept, isolated, to compare against. A choice for this device, like the shortcut.
 */
export const READER_CHOICES: ReadonlyArray<{ readonly name: ReaderEngineName; readonly label: string; readonly hint: string }> = [
    { name: "lattice", label: "Lattice", hint: "Reads the whole line at once, and asks when it isn't sure" },
    { name: "rules", label: "First reader", hint: "Ordered rules, the first that fits wins: kept to compare" },
];

const KEY = STORAGE.local.reader;

export function readerChoice(): ReaderEngineName {
    try { return localStorage.getItem(KEY) === "rules" ? "rules" : "lattice"; }
    catch { return "lattice"; }
}

export function writeReaderChoice(name: ReaderEngineName): void {
    try { localStorage.setItem(KEY, name); }
    catch { /* It lasts for this visit. */ }
}

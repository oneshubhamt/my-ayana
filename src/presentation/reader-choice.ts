import type { ReaderEngineName } from "../application";

/**
 * Which engine reads the + bar: the lattice, unless the first reader is chosen in Settings while
 * it is being retired. A choice for this device, like the shortcut.
 */
export const READER_CHOICES: ReadonlyArray<{ readonly name: ReaderEngineName; readonly label: string; readonly hint: string }> = [
    { name: "lattice", label: "Lattice", hint: "Reads the whole line at once, and asks when it isn't sure" },
    { name: "rules", label: "Rules (retiring)", hint: "The first reader: ordered rules, the first that fits wins" },
];

const KEY = "ayana.reader";

export function readerChoice(): ReaderEngineName {
    try { return localStorage.getItem(KEY) === "rules" ? "rules" : "lattice"; }
    catch { return "lattice"; }
}

export function writeReaderChoice(name: ReaderEngineName): void {
    try { localStorage.setItem(KEY, name); }
    catch { /* It lasts for this visit. */ }
}

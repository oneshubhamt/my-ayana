import type { ReaderEngineName } from "../application";

/**
 * Which engine reads the + bar, chosen in Settings while the lattice engine is being built and
 * tried. A choice for this device, like the shortcut.
 */
export const READER_CHOICES: ReadonlyArray<{ readonly name: ReaderEngineName; readonly label: string; readonly hint: string }> = [
    { name: "rules", label: "Rules", hint: "Today's reader: ordered rules, the first that fits wins" },
    { name: "lattice", label: "Lattice (experimental)", hint: "Pieces ranked by shortest paths and probabilities" },
];

const KEY = "ayana.reader";

export function readerChoice(): ReaderEngineName {
    try { return localStorage.getItem(KEY) === "lattice" ? "lattice" : "rules"; }
    catch { return "rules"; }
}

export function writeReaderChoice(name: ReaderEngineName): void {
    try { localStorage.setItem(KEY, name); }
    catch { /* It lasts for this visit. */ }
}

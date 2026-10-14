import { preference, writePreference } from "./preferences";
import type { ReaderEngineName } from "../application";

export const READER_CHOICES: ReadonlyArray<{ readonly name: ReaderEngineName; readonly label: string; readonly hint: string }> = [
    { name: "lattice", label: "Lattice", hint: "Reads the whole line at once, and asks when it isn't sure" },
    { name: "rules", label: "First reader", hint: "Ordered rules, the first that fits wins: kept to compare" },
];

export const readerChoice = (): ReaderEngineName => preference("reader");
export const writeReaderChoice = (name: ReaderEngineName): Promise<void> => writePreference("reader", name);

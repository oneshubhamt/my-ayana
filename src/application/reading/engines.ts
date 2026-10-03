import { rulesEngine } from "../rules/rules";
import { latticeEngine } from "./engine";
import type { ReaderEngine, ReaderEngineName } from "./reading";

/** The engines that can read the + bar, by name: the lattice, and the first reader, kept isolated to compare against. */
export const READER_ENGINES: Readonly<Partial<Record<ReaderEngineName, ReaderEngine>>> = { rules: rulesEngine, lattice: latticeEngine };

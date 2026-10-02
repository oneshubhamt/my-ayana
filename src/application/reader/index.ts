import type { ReaderEngine, ReaderEngineName } from "./reading";
import { latticeEngine } from "./engine";
import { rulesEngine } from "../rules/rules";

export * from "./reading";
export { rulesEngine } from "../rules/rules";
export * from "./costs";
export * from "./vocabulary";
export * from "./forms";
export * from "./records";
export * from "./meaning";
export * from "./acts";
export * from "./spacing";
export * from "./scan";
export * from "./frames";
export * from "./rank";
export { latticeEngine, readByModel, readIntent, view as latticeView, type LatticeView } from "./engine";

/** The engines that can read the + bar, by name. */
export const READER_ENGINES: Readonly<Partial<Record<ReaderEngineName, ReaderEngine>>> = { rules: rulesEngine, lattice: latticeEngine };
export * from "./learn";
export * from "./items";
export * from "./omega";

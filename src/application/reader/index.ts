import type { ReaderEngine, ReaderEngineName } from "./reading";
import { rulesEngine } from "./rules";

export * from "./reading";
export { rulesEngine } from "./rules";

/** The engines that can read the + bar, by name. The lattice engine joins when it is built. */
export const READER_ENGINES: Readonly<Partial<Record<ReaderEngineName, ReaderEngine>>> = { rules: rulesEngine };

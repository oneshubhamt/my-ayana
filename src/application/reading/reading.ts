import type { Act } from "./act";
import type { Ask, AskContext } from "./ask";
import type { CaptureIntent, CaptureKind } from "./intent";
import type { ActCandidate } from "../services/act";
import type { Weights } from "../lattice/costs";
import type { Meaning } from "../language/meaning";
import type { RecordsIndex } from "../records/records";

/**
 * What a line in the + bar is, as one value, whichever engine read it. The screen shows it
 * and does what it says; it never decides between readings itself.
 */
export type LineReading =
    | { readonly as: "nothing" }
    | { readonly as: "ask"; readonly ask: Ask }
    /**
     * An act on something kept, until the journey's records say whether it names one; else `otherwise`.
     * `targets`: when the reader knew the records, the ones it means, by id, likeliest first: one, or a short list to pick from.
     */
    | { readonly as: "act"; readonly act: Act; readonly otherwise?: CaptureIntent; readonly targets?: readonly string[] }
    | { readonly as: "keep"; readonly intent: CaptureIntent; readonly unsure?: boolean };

/** Everything a reader needs besides the words: the clock, the journey in view, its habits and people, the journeys by name. */
export interface ReaderContext extends AskContext {
    /** The names of people you know, so a name in a line can be recognised as theirs. */
    readonly names?: readonly string[];
    /** The journey's records, indexed, so a line can name them by spelling, sound or meaning. */
    readonly records?: RecordsIndex;
    /** Word meanings, once loaded. */
    readonly meaning?: Meaning;
    /** The names of your things, so a run of things written without commas can be cut where yours end. */
    readonly things?: readonly string[];
    /** A cost table in place of the shipped one, while learning. */
    readonly weights?: Weights;
    /** A temperature in place of the shipped one, while calibrating. */
    readonly temperature?: number;
    /** The lines you corrected, by shape (`lineShape`), and the kind you kept each as: read so again, with *Learn from my corrections*. */
    readonly remembered?: ReadonlyMap<string, CaptureKind>;
}

export interface ReadOptions {
    /** A kind chosen by hand from the chips. */
    readonly kind?: CaptureKind;
    /** The other reading, once tapped. */
    readonly chosen?: CaptureIntent;
}

/** A way of reading a line. Engines differ in how; they all answer the same question. */
export interface ReaderEngine {
    readonly name: ReaderEngineName;
    read(text: string, context: ReaderContext, options?: ReadOptions): LineReading;
}

export type ReaderEngineName = "rules" | "lattice";

/** A reading once the records it may name are known: what the bar shows, and what Enter does. */
export type SettledReading =
    | { readonly as: "nothing" }
    | { readonly as: "ask"; readonly ask: Ask }
    /** One record, or the one picked: `chosen`. Several and none picked yet: the list waits. */
    | { readonly as: "act"; readonly act: Act; readonly candidates: readonly ActCandidate[]; readonly chosen?: ActCandidate }
    | { readonly as: "keep"; readonly intent: CaptureIntent; readonly unsure?: boolean };

/**
 * The one decision between readings, for the preview and for Enter alike. An act names one of
 * your records or it isn't an act: until its records are known (`candidates` undefined), and when
 * none match, the line reads as it always did.
 */
export function settle(reading: LineReading, candidates?: readonly ActCandidate[], picked?: number): SettledReading {
    if (reading.as !== "act") return reading;
    if (!candidates?.length) return reading.otherwise ? { as: "keep", intent: reading.otherwise } : { as: "nothing" };
    const chosen = candidates.length === 1 ? candidates[0] : picked !== undefined ? candidates[picked] : undefined;
    return { as: "act", act: reading.act, candidates, ...(chosen ? { chosen } : {}) };
}

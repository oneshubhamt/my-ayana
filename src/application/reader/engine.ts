import { parseAct } from "../act";
import { parseAsk } from "../ask";
import { captureAs, parseCapture, type CaptureIntent } from "../capture";
import { DECISION } from "./costs";
import { detailsOf } from "./details";
import { FRAMES } from "./frames";
import { chances, spread, uncertainty, type KindChance } from "./rank";
import type { LineReading, ReadOptions, ReaderContext, ReaderEngine } from "./reading";
import { scan, type Lattice } from "./scan";

/**
 * The lattice reader. The hard precedence comes first, written once: an explicit prefix
 * ("note: …"), then a question or a jump, then an act on something kept, then a new kind in its
 * own words. Every other line is read by the model: the lattice of pieces, each kind's frames,
 * and the probabilities of the kinds. The likeliest kind is the guess; entropy decides whether
 * the runner-up is offered as the "or", and whether the bar says it isn't sure.
 *
 * Once the kind is chosen, its details (the title, the day, the amount, the names) come from the
 * pieces of that kind's best reading (`details.ts`), so they always agree with what was decided.
 */

const PREFIXED = /^\s*(?:note|task|todo|pack|thing|plan|event|spent|expense|goal|intention|habit|person|journey|trip|document|doc)\s*[:\-]\s*\S/i;

/** The model's view of a line, for the reading and for anyone asking why. */
export interface LatticeView {
    readonly lattice: Lattice;
    readonly kinds: readonly KindChance[];
    /** From 0 (sure) to 1 (no idea). */
    readonly spread: number;
    /** The same, in bits: 1 is a fair coin toss. The decisions use this. */
    readonly bits: number;
}

export function view(text: string, context: ReaderContext): LatticeView {
    const lattice = scan(text, context);
    const kinds = chances(lattice, FRAMES);
    const probabilities = kinds.map((kind) => kind.probability);
    return { lattice, kinds, spread: spread(probabilities), bits: uncertainty(probabilities) };
}

/** The reading of a line as a kind, its details from that kind's best reading. Only an "or" of the same kind (another day) stays. */
function render(text: string, chance: KindChance, lattice: Lattice, context: ReaderContext): CaptureIntent {
    const built = detailsOf(text, chance.kind, chance.best, lattice, context);
    const { alternative, ...intent } = built;
    return alternative && alternative.kind === chance.kind ? built : intent;
}

/** A new kind said in its own words, which takes the guess whatever else the line could be. */
function ownWords(intent: CaptureIntent | undefined): boolean {
    return Boolean(intent && (intent.kind === "journey" || intent.kind === "document" || intent.checkIn || intent.visited || intent.budget || intent.remind));
}

export const latticeEngine: ReaderEngine = {
    name: "lattice",
    read(text: string, context: ReaderContext, options: ReadOptions = {}): LineReading {
        if (!text.trim()) return { as: "nothing" };
        if (options.chosen) return { as: "keep", intent: options.chosen };
        if (options.kind) return { as: "keep", intent: captureAs(text, options.kind, context) };
        const rules = parseCapture(text, context);
        if (!rules) return { as: "nothing" };
        if (PREFIXED.test(text)) return { as: "keep", intent: rules };
        const ask = parseAsk(text, context);
        if (ask) return { as: "ask", ask };
        const keep = ownWords(rules) ? rules : modelReading(text, context, rules);
        const act = context.inJourney ? parseAct(text, context) : undefined;
        if (act) return { as: "act", act, otherwise: keep };
        return { as: "keep", intent: keep, ...(keep.unsure ? { unsure: true } : {}) };
    },
};

function modelReading(text: string, context: ReaderContext, rules: CaptureIntent | undefined): CaptureIntent {
    const { lattice, kinds, bits } = view(text, context);
    const [first, second] = kinds;
    if (!first) return rules ?? { kind: "note", text };
    const guess = render(text, first, lattice, context);
    // A new kind the line may be (a document with its number, a journey over days) is offered when nothing closer is.
    const newKind = rules?.alternative && (rules.alternative.kind === "document" || rules.alternative.kind === "journey") ? rules.alternative : undefined;
    // The "or" is a choice between two: offered when the guess and the runner-up, between them, hold enough uncertainty.
    const offered = second && uncertainty([first.probability, second.probability], 2) >= DECISION.orBits ? render(text, second, lattice, context) : !guess.alternative ? newKind : undefined;
    const { alternative: _, ...plain } = offered ?? {};
    const intent: CaptureIntent = offered ? { ...guess, alternative: plain as CaptureIntent } : guess;
    return bits >= DECISION.unsureBits ? { ...intent, unsure: true } : intent;
}

import { parseAct } from "../act";
import { parseAsk } from "../ask";
import { captureAs, parseCapture, type CaptureIntent } from "../capture";
import { DECISION } from "./costs";
import { actTargets, doneByItsVerb } from "./acts";
import { detailsOf } from "./details";
import { grammarOf } from "./vocabulary";
import { FRAMES } from "./frames";
import { chances, spread, uncertainty, type KindChance } from "./rank";
import type { LineReading, ReadOptions, ReaderContext, ReaderEngine } from "./reading";
import { respaced, scan, type Lattice } from "./scan";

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

/** Contractions typed without their apostrophe, as quick typing and dictation often write them. */
const FULL: Readonly<Record<string, string>> = { whats: "what's", whos: "who's", wheres: "where's", hows: "how's", dont: "don't", cant: "can't", wont: "won't", im: "i'm", ive: "i've", didnt: "didn't", havent: "haven't" };
const CONTRACTIONS = new RegExp(String.raw`\b(?:${Object.keys(FULL).join("|")})\b`, "gi");

/** The line without the words that carry nothing at its start ("um okay", "so", "please"), its contractions whole. */
function withoutFillers(text: string): string {
    const words = text.trimStart().split(/(\s+)/);
    let at = 0;
    while (at < words.length && (/^\s*$/.test(words[at] ?? "") || grammarOf((words[at] ?? "").toLowerCase().replace(/[,.]$/, "")).every((role) => role === "filler") && grammarOf((words[at] ?? "").toLowerCase().replace(/[,.]$/, "")).length > 0)) at += 1;
    const rest = words.slice(at).join("").replace(CONTRACTIONS, (said) => FULL[said.toLowerCase()] ?? said);
    return rest.trim() ? rest : text;
}

const MARKED = /^\s*(make a note|make note|note down|note that|quick note|note|reminder)\b[\s,.:;-]+(\S.*)$/i;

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
    const kinds = chances(lattice, FRAMES, context.temperature ?? DECISION.temperature, context.weights);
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
    return Boolean(intent && (intent.kind === "journey" || intent.kind === "document" || intent.checkIn || intent.visited || intent.budget || intent.remind || intent.lists));
}

/** What the hard precedence decides before the model reads anything, or what the model is to read. */
type Precedence = { readonly decided: LineReading } | { readonly rules: CaptureIntent; readonly parted: string };

function precedence(text: string, context: ReaderContext): Precedence {
    // The hard precedence reads the line without the fillers dictation puts first: "okay so how much have we spent".
    const said = withoutFillers(text);
    const rules = parseCapture(said, context);
    if (!rules) return { decided: { as: "nothing" } };
    if (PREFIXED.test(said)) return { decided: { as: "keep", intent: rules } };
    // "Make a note, …", "note that …", "Reminder: …": the app's own word for a kind, first, is as plain as a prefix.
    const marked = MARKED.exec(said);
    if (marked?.[1] && marked[2]) return { decided: { as: "keep", intent: captureAs(marked[2], /^remind/i.test(marked[1]) ? "task" : "note", context) } };
    // Questions and acts read the words as the lattice parts them: "whatstomorrow", "packedcharger".
    const parted = respaced(said, context);
    const ask = parseAsk(parted, context);
    if (ask) return { decided: { as: "ask", ask } };
    return { rules, parted };
}

/**
 * Whether the model decides a line's kind: no prefix, question or new kind in its own words takes
 * it first. (An act still lets the model decide what the line is if it names nothing kept.) The
 * lines learning and calibration learn from.
 */
export function readByModel(text: string, context: ReaderContext): boolean {
    if (!text.trim()) return false;
    const first = precedence(text, context);
    return "rules" in first && !ownWords(first.rules);
}

export const latticeEngine: ReaderEngine = {
    name: "lattice",
    read(text: string, context: ReaderContext, options: ReadOptions = {}): LineReading {
        if (!text.trim()) return { as: "nothing" };
        if (options.chosen) return { as: "keep", intent: options.chosen };
        if (options.kind) return { as: "keep", intent: captureAs(text, options.kind, context) };
        const first = precedence(text, context);
        if ("decided" in first) return first.decided;
        const { rules, parted } = first;
        const keep = ownWords(rules) ? rules : modelReading(text, context, rules);
        const act = context.inJourney ? parseAct(parted, context) : undefined;
        const index = context.inJourney ? context.records : undefined;
        if (act && index) {
            // The journey's records are known: the act names the ones it means, or none, and then the line reads as it always did.
            const targets = actTargets(act, index);
            if (targets.ids.length) return { as: "act", act, otherwise: keep, targets: targets.ids };
        }
        else if (act) return { as: "act", act, otherwise: keep };
        else if (index) {
            const done = doneByItsVerb(parted, index);
            if (done) return { as: "act", act: done.act, otherwise: keep, targets: done.targets.ids };
        }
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
    // The "or" is a choice between two: offered when the guess and the runner-up, between them, hold enough
    // uncertainty, and always when the bar is unsure enough to ask ("Plan?"), so asking always comes with the other answer.
    const unsure = bits >= DECISION.unsureBits;
    const offered = second && (unsure || uncertainty([first.probability, second.probability], 2) >= DECISION.orBits) ? render(text, second, lattice, context) : !guess.alternative ? newKind : undefined;
    const { alternative: _, ...plain } = offered ?? {};
    const linked = linksOf(lattice, guess);
    const withLinks: CaptureIntent = linked.length ? { ...guess, links: linked } : guess;
    const intent: CaptureIntent = offered ? { ...withLinks, alternative: plain as CaptureIntent } : withLinks;
    return unsure ? { ...intent, unsure: true } : intent;
}

/**
 * What else of the journey a line names: the records and people it mentions besides its own
 * subject, each named once, the longest and closest match first. "Call Sujan once I reach
 * Hyderabad" links Sujan; "toothpaste ₹350" links the toothpaste on your list.
 */
function linksOf(lattice: Lattice, intent: CaptureIntent): NonNullable<CaptureIntent["links"]> {
    const own = new Set((intent.names ?? []).map((name) => name.toLowerCase()));
    const found: { from: number; to: number; kind: string; id: string; name: string; cost: number }[] = [];
    for (const piece of lattice.pieces) {
        if (piece.value.kind === "record") {
            const [hit] = piece.value.hits;
            if (hit && hit.level !== "meaning" && hit.coverage >= 0.5) found.push({ from: piece.from, to: piece.to, kind: hit.record.kind, id: hit.record.id, name: hit.record.name, cost: piece.cost });
        }
        else if (piece.value.kind === "name" && piece.value.known && !own.has(piece.value.name.toLowerCase())) {
            if (piece.value.id) found.push({ from: piece.from, to: piece.to, kind: "person", id: piece.value.id, name: piece.value.name, cost: piece.cost });
        }
    }
    found.sort((a, b) => (b.to - b.from) - (a.to - a.from) || a.cost - b.cost);
    const taken = new Set<number>();
    const links: { kind: string; id: string; name: string }[] = [];
    for (const each of found) {
        const covers = Array.from({ length: each.to - each.from }, (_, offset) => each.from + offset);
        if (covers.some((point) => taken.has(point)) || links.some((link) => link.id === each.id)) continue;
        covers.forEach((point) => taken.add(point));
        links.push({ kind: each.kind, id: each.id, name: each.name });
    }
    return links;
}

import { askedIn, jumpIn, type Ask } from "./ask";
import { meaningful, withoutLeading } from "../language/text";
import { asPrefixed, inOwnWords, marked, newKindOffer, prefixed, remindable, reminderIn, withNewKinds } from "./explicit";
import type { CaptureContext, CaptureIntent, CaptureKind } from "./intent";
import { lineShape } from "./corrections";
import { captureAs } from "./kinds";
import { costOf, DECISION, WEIGHTS } from "../lattice/costs";
import { actTargets, doneByItsVerb, parseAct } from "./act";
import { detailsOf } from "./details";
import { CONTRACTIONS, fills } from "../language/vocabulary";
import { FRAMES } from "../lattice/frames";
import { cheapest, chancesOf, spread, uncertainty, type KindChance } from "../lattice/rank";
import type { LineReading, ReadOptions, ReaderContext, ReaderEngine } from "./reading";
import { scan, type Lattice } from "../lattice/scan";
import { respaced } from "../lattice/tokens";
import { meantLine, respellings } from "../lattice/respell";

/**
 * The lattice reader. The hard precedence comes first, written once: an explicit prefix
 * ("note: …"), then a question or a jump, then a new kind in its own words (reading/explicit.ts),
 * then an act on something kept. A reminder at the end ("…, remind me") is read off the line
 * before it. Every other line is read by the model: the lattice of pieces, each kind's frames,
 * and the probabilities of the kinds. The likeliest kind is the guess; entropy decides whether
 * the runner-up is offered as the "or", and whether the bar says it isn't sure.
 *
 * Once the kind is chosen, its details (the title, the day, the amount, the names) come from the
 * pieces of that kind's best reading (`details.ts`), so they always agree with what was decided.
 */

const CONTRACTED = new RegExp(String.raw`\b(?:${Object.keys(CONTRACTIONS).join("|")})\b`, "gi");

/** The line without the words that carry nothing at its start ("um okay", "so", "please"), its contractions whole. */
function withoutFillers(text: string): string {
    return withoutLeading(text, fills).replace(CONTRACTED, (said) => CONTRACTIONS[said.toLowerCase()] ?? said);
}


/** The model's view of a line, for the reading and for anyone asking why. */
export interface LatticeView {
    readonly lattice: Lattice;
    readonly kinds: readonly KindChance[];
    /** How sure it is of the kind to keep, from 0 (sure) to 1 (no idea). */
    readonly spread: number;
    /** The same, in bits: 1 is a fair coin toss. The decisions use this. */
    readonly bits: number;
}

export function view(text: string, context: ReaderContext): LatticeView {
    // The line as typed, and as it may have been meant (respell.ts): each kind's reading is the cheapest over them all,
    // a respelling paying for its slips, so a word stands as typed unless the line reads clearly better otherwise.
    const weights = context.weights ?? WEIGHTS;
    const readings = respellings(text, context);
    const lattices = readings.map((reading) => scan(text, context, reading.tokens));
    const lattice = lattices[0] ?? scan(text, context);
    const paths = lattices.flatMap((each, at) => {
        const features = readings[at]?.features ?? [];
        const extra = costOf(features, weights);
        return FRAMES.map((frame) => {
            const path = cheapest(each, frame, weights);
            return path && features.length ? { ...path, cost: path.cost + extra, features: [...path.features, ...features] } : path;
        });
    });
    const kinds = chancesOf(paths, context.temperature ?? DECISION.temperature);
    // How sure the bar is of what to keep: a line kept is no question, so the question's chance is set aside.
    const probabilities = keptOnly(kinds).map((kind) => kind.probability);
    return { lattice, kinds, spread: spread(probabilities), bits: uncertainty(probabilities) };
}

/** The reading of a line as a kind, its details from that kind's best reading. Only an "or" of the same kind (another day) stays. */
/** A kind to keep and its chance, the question set aside. */
type KeepChance = KindChance & { readonly kind: CaptureKind };

function render(text: string, chance: KeepChance, context: ReaderContext): CaptureIntent {
    const built = detailsOf(text, chance.kind, chance.best, chance.best.lattice, context);
    const { alternative, ...intent } = built;
    return alternative && alternative.kind === chance.kind ? built : intent;
}

/** What decided a line: the hard precedence, a kind chosen by hand, or the model (with its view of the line). */
export type Why =
    | { readonly by: "nothing" | "chosen" | "prefix" | "marked" | "jump" | "own words" | "act" }
    | { readonly by: "model" | "remembered" | "question"; readonly view: LatticeView };

/** A reading, and why it reads so. */
interface Decided { readonly reading: LineReading; readonly why: Why }

/**
 * What the hard precedence decides before the model reads anything; or the line as the lattice
 * parts it, and a new kind said in its own words, which takes the guess whatever else the line
 * could be (an act on something kept still may).
 */
type Precedence = { readonly decided: Decided } | { readonly own?: CaptureIntent; readonly parted: string };

function precedence(text: string, context: ReaderContext): Precedence {
    // The hard precedence reads the line without the fillers dictation puts first: "okay so how much have we spent".
    const said = withoutFillers(text);
    if (!meaningful(said)) return { decided: { reading: { as: "nothing" }, why: { by: "nothing" } } };
    // A kind named first, with words after it: "note: …". A kind's name alone ("note:") is read like any other line.
    const prefix = prefixed(said);
    const prefixedIntent = prefix && asPrefixed(prefix, context);
    if (prefixedIntent) return { decided: { reading: { as: "keep", intent: withNewKinds(prefixedIntent, said, context) }, why: { by: "prefix" } } };
    // "Make a note, …", "note that …", "Reminder: …": the app's own word for a kind, first, is as plain as a prefix.
    const mark = marked(said);
    if (mark) return { decided: { reading: { as: "keep", intent: captureAs(mark.rest, mark.kind, context) }, why: { by: "marked" } } };
    // Jumps, questions and acts read the words as the lattice parts them: "whatstomorrow", "packedcharger".
    const parted = respaced(said, context);
    // "open Goa", "go to settings": the app's words for going somewhere, and somewhere to go.
    const meant = meantLine(said, context);
    const jump = jumpIn(parted, context) ?? (meant ? jumpIn(meant.line, context) : undefined);
    if (jump) return { decided: { reading: { as: "ask", ask: jump }, why: { by: "jump" } } };
    // A new kind in its own words, as typed or with a slip in them put right ("new jorney Goa 12-18 oct").
    const own = inOwnWords(said, context) ?? (meant ? inOwnWords(meant.line, context) : undefined);
    return own ? { own: withNewKinds(own, said, context), parted } : { parted };
}

/**
 * Whether the model decides a line's kind: no prefix, question or new kind in its own words takes
 * it first. (An act still lets the model decide what the line is if it names nothing kept.) The
 * lines learning and calibration learn from.
 */
export function readByModel(text: string, context: ReaderContext): boolean {
    if (!text.trim() || reminderOf(text, context)) return false;
    const first = precedence(text, context);
    return "parted" in first && !first.own;
}

/** A reminder asked for at the end, as typed or with its slips put right ("remnd me"): the line before it, and how long before. */
function reminderOf(text: string, context: ReaderContext): ReturnType<typeof reminderIn> {
    const said = withoutFillers(text);
    const typed = reminderIn(said);
    if (typed) return typed;
    const meant = meantLine(said, context);
    const reminder = meant ? reminderIn(meant.line) : undefined;
    // The words before it as typed: only the reminder's own words were put right.
    return reminder && meant ? { head: meant.typedUpTo(reminder.head.length), minutes: reminder.minutes } : undefined;
}

function decide(text: string, context: ReaderContext, options: ReadOptions = {}): Decided {
    if (!text.trim()) return { reading: { as: "nothing" }, why: { by: "nothing" } };
    if (options.chosen) return { reading: { as: "keep", intent: options.chosen }, why: { by: "chosen" } };
    if (options.kind) return { reading: { as: "keep", intent: captureAs(text, options.kind, context) }, why: { by: "chosen" } };
    // "dinner 8pm, remind me 30 min before": the line before the reminder is read, and a plan with a time is reminded.
    const reminder = reminderOf(text, context);
    if (reminder) {
        const head = decide(reminder.head, context);
        const { reading } = head;
        return reading.as === "keep" && remindable(reading.intent) ? { ...head, reading: { ...reading, intent: { ...reading.intent, remind: reminder.minutes } } } : head;
    }
    const first = precedence(text, context);
    if ("decided" in first) return first.decided;
    const { own, parted } = first;
    const model = own ? undefined : modelReading(text, parted, context);
    // A question the app can answer: what it asks, by the app's words in it.
    if (model && "ask" in model) return { reading: { as: "ask", ask: model.ask }, why: model.why };
    const keep = own ?? model?.intent ?? { kind: "note", text };
    const why: Why = model ? model.why : { by: "own words" };
    const meant = context.inJourney ? meantLine(withoutFillers(text), context) : undefined;
    const act = context.inJourney ? parseAct(parted, context) ?? (meant ? parseAct(meant.line, context) : undefined) : undefined;
    const index = context.inJourney ? context.records : undefined;
    if (act && index) {
        // The journey's records are known: the act names the ones it means, or none, and then the line reads as it always did.
        const targets = actTargets(act, index);
        if (targets.ids.length) return { reading: { as: "act", act, otherwise: keep, targets: targets.ids }, why: { by: "act" } };
    }
    else if (act) return { reading: { as: "act", act, otherwise: keep }, why: { by: "act" } };
    else if (index) {
        const done = doneByItsVerb(parted, index) ?? (meant ? doneByItsVerb(meant.line, index) : undefined);
        if (done) return { reading: { as: "act", act: done.act, otherwise: keep, targets: done.targets.ids }, why: { by: "act" } };
    }
    return { reading: { as: "keep", intent: keep, ...(keep.unsure ? { unsure: true } : {}) }, why };
}

export const latticeEngine: ReaderEngine = {
    name: "lattice",
    read: (text: string, context: ReaderContext, options: ReadOptions = {}): LineReading => decide(text, context, options).reading,
};

/** Why a line reads as it does: what decided it and, where the model did, its view of the line (each kind's best reading and chance). */
export function explain(text: string, context: ReaderContext, options: ReadOptions = {}): Why {
    return decide(text, context, options).why;
}

/**
 * What a line is, to keep, read where there is no + bar to preview it and no records at hand: a
 * line typed into a form, an inbox note, money said in the money sheet. Undefined for a question.
 */
export function readIntent(text: string, context: CaptureContext): CaptureIntent | undefined {
    const reading = latticeEngine.read(text, { journeys: [], ...context, inJourney: false });
    return reading.as === "keep" ? reading.intent : reading.as === "act" ? reading.otherwise : undefined;
}

/** The intent, with what else of the journey the line names. */
function withLinks(intent: CaptureIntent, lattice: Lattice): CaptureIntent {
    const links = linksOf(lattice, intent);
    return links.length ? { ...intent, links } : intent;
}

/** An intent with no "or" of its own. */
const alone = ({ alternative: _, ...intent }: CaptureIntent): CaptureIntent => intent;

/**
 * The model's reading of a line: a question, when the question frame is likeliest and the line
 * asks something the app keeps; else something to keep, decided among the kinds to keep alone.
 */
function modelReading(text: string, parted: string, context: ReaderContext): { readonly ask: Ask; readonly why: Why } | { readonly intent: CaptureIntent; readonly why: Why } {
    const seen = view(text, context);
    const { lattice } = seen;
    const kinds = keptOnly(seen.kinds);
    const [first, second] = kinds;
    // A line you corrected before reads as you kept it, the bar's own guess offered beside it.
    const yours = context.remembered?.get(lineShape(text));
    if (yours && first) {
        const mine = kinds.find((kind) => kind.kind === yours);
        const kept = withLinks(mine ? render(text, mine, context) : captureAs(text, yours, context), mine?.best.lattice ?? lattice);
        const intent = first.kind === yours ? kept : { ...kept, alternative: alone(render(text, first, context)) };
        return { intent, why: { by: "remembered", view: seen } };
    }
    const question = seen.kinds[0];
    // What a question asks, read from the line as its reading read it: "whats lft to pay" as "whats left to pay".
    const meant = question?.kind === "ask" ? meantLine(withoutFillers(text), context)?.line : undefined;
    const asked = question?.kind === "ask" ? askedIn(question.best.lattice === lattice ? parted : question.best.lattice.meant, context) ?? (meant ? askedIn(meant, context) : undefined) : undefined;
    if (asked) return { ask: asked, why: { by: "question", view: seen } };
    if (!first) return { intent: { kind: "note", text }, why: { by: "model", view: seen } };
    const guess = withLinks(render(text, first, context), first.best.lattice);
    // A new kind the line may be (a document with its number, a journey over days) is offered when nothing closer is.
    const newKind = guess.alternative ? undefined : newKindOffer(guess, text, context);
    // The "or" is a choice between two: offered when the guess and the runner-up, between them, hold enough
    // uncertainty, and always when the bar is unsure enough to ask ("Plan?"), so asking always comes with the other answer.
    const unsure = seen.bits >= DECISION.unsureBits;
    const offered = second && (unsure || uncertainty([first.probability, second.probability], 2) >= DECISION.orBits) ? render(text, second, context) : newKind;
    const intent: CaptureIntent = offered ? { ...guess, alternative: alone(offered) } : guess;
    return { intent: unsure ? { ...intent, unsure: true } : intent, why: { by: "model", view: seen } };
}

/** The kinds to keep, their chances among themselves: what a line is once it is no question. */
function keptOnly(kinds: readonly KindChance[]): KeepChance[] {
    const kept = kinds.filter((kind): kind is KeepChance => kind.kind !== "ask");
    const total = kept.reduce((sum, kind) => sum + kind.probability, 0);
    return total > 0 && kept.length < kinds.length ? kept.map((kind) => ({ ...kind, probability: kind.probability / total })) : kept;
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
            const [first] = piece.value.hits;
            for (const hit of piece.value.hits) if (first && hit.cost === first.cost && hit.level !== "meaning" && hit.coverage >= 0.5) found.push({ from: piece.from, to: piece.to, kind: hit.record.kind, id: hit.record.id, name: hit.record.name, cost: piece.cost });
        }
        else if (piece.value.kind === "name" && piece.value.known && !own.has(piece.value.name.toLowerCase())) {
            if (piece.value.id) found.push({ from: piece.from, to: piece.to, kind: "person", id: piece.value.id, name: piece.value.name, cost: piece.cost });
        }
    }
    found.sort((a, b) => (b.to - b.from) - (a.to - a.from) || a.cost - b.cost);
    const taken = new Set<number>();
    const links: NonNullable<CaptureIntent["links"]>[number][] = [];
    for (const each of found) {
        const covers = Array.from({ length: each.to - each.from }, (_, offset) => each.from + offset);
        if (covers.some((point) => taken.has(point)) || links.some((link) => link.id === each.id)) continue;
        covers.forEach((point) => taken.add(point));
        const choices = [...new Map(found.filter((other) => other.from === each.from && other.to === each.to && other.cost === each.cost).map(({ kind, id, name }) => [id, { kind, id, name }])).values()];
        const first = lattice.tokens[each.from], last = lattice.tokens[each.to - 1];
        links.push({ kind: each.kind, id: each.id, name: each.name, ...(first && last ? { start: first.start, end: last.end } : {}), ...(choices.length > 1 ? { choices } : {}) });
    }
    return links;
}

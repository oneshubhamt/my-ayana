import type { CaptureKind } from "../reading/intent";
import type { Feature } from "./costs";
import type { WordForm } from "../language/forms";
import type { Piece } from "./scan";
import type { CueRole, GrammarRole } from "../language/vocabulary";

/**
 * Stage 2: the shape of each kind of line, as a small weighted automaton over the lattice's
 * pieces. A frame says which pieces it may read and at what cost (`use`), which piece it expects
 * first (`lead`: content words before it cost more, `lead.late`, but are never refused), and
 * which must each appear somewhere (`needs`, at most two). Every path through the lattice that a
 * frame accepts is a candidate reading of the line as that kind.
 *
 * Frames are written over structure, never over what a word names: things are noun phrases,
 * notes are sentences, to-dos are instructions, money has an amount, plans have a day or a time.
 */
/** A kind the model reads a line as: one of the kinds to keep, or a question. */
export type ReadKind = CaptureKind | "ask";

export interface Frame {
    readonly name: string;
    /** The kind of thing this reading keeps, or "ask": a question. */
    readonly kind: ReadKind;
    readonly base: Feature;
    readonly use: (piece: Piece) => readonly Feature[] | undefined;
    readonly lead?: (piece: Piece) => boolean;
    readonly needs?: readonly ((piece: Piece) => boolean)[];
    /** After its lead, a plain word is what the lead acts on, and costs this instead: a long to-do stays a to-do. */
    readonly object?: Feature;
    /** What a word with content before the lead costs, in place of `lead.late`. */
    readonly late?: Feature;
}

const cue = (piece: Piece, ...roles: readonly CueRole[]) => piece.value.kind === "cue" && roles.includes(piece.value.role);
const is = (piece: Piece, kind: Piece["value"]["kind"]) => piece.value.kind === kind;
const grammar = (piece: Piece, ...roles: readonly GrammarRole[]) => piece.value.kind === "word" && Boolean(piece.value.grammar?.some((role) => roles.includes(role)));
const form = (piece: Piece, wanted: WordForm) => piece.value.kind === "word" && Boolean(piece.value.form?.includes(wanted));
const listMark = (piece: Piece) => piece.value.kind === "mark" && (piece.value.mark === ":" || piece.value.mark === ",");
const asks = (piece: Piece) => piece.value.kind === "word" && piece.value.asks === true;
/** "what a view", "such a day", "!", a smiling face: said with feeling, as notes are; nothing to pack, plan or do. */
const exclaims = (piece: Piece) => (piece.value.kind === "word" && piece.value.exclaims === true) || (piece.value.kind === "mark" && piece.value.feels === true);
/** A mark, read as itself: a colon or comma costs a little outside a list, an exclamation more. */
const marks = (piece: Piece): readonly Feature[] => listMark(piece) ? ["mark.list"] : exclaims(piece) ? ["mark", "exclaimed"] : ["mark"];
/** A word that asks wherever it stands ("what", "how much", "any"), or a question mark. */
const asking = (piece: Piece) => asks(piece) || grammar(piece, "question") || cue(piece, "ask") || (piece.value.kind === "mark" && piece.value.mark === "?");

/**
 * Words and punctuation, read as themselves: every frame may. Outside a list, a colon or comma
 * costs a little; a line opened as a question costs every frame but the note.
 */
const plain = (piece: Piece): readonly Feature[] | undefined =>
    is(piece, "word") ? (asks(piece) ? [...piece.features, "question.first"] : exclaims(piece) ? [...piece.features, "exclaimed"] : piece.features)
    : is(piece, "mark") ? marks(piece)
    : undefined;

/**
 * What may come before a frame's lead at no extra cost: days, times, punctuation, and the words
 * that carry no content ("um", "please", "so", "I", "we", "gonna"): "please call mom",
 * "so I need to call mom". Anything else before the lead costs `lead.late`.
 */
const beforeLead = (piece: Piece): boolean =>
    is(piece, "when") || is(piece, "span") || is(piece, "mark")
    || (piece.value.kind === "word" && Boolean(piece.value.grammar?.length) && Boolean(piece.value.grammar?.every((role) => role === "filler" || role === "subject" || role === "helper" || role === "conjunction" || role === "negation")));

/** A verb in the past ("skipped", "wrote") that is none of the app's words: what happened is no plan or to-do. */
const told = (piece: Piece) => form(piece, "past") && piece.value.kind === "word" && !piece.value.cue;
/** A word that judges where it stands ("great day", "hotel nice"). */
const judged = (piece: Piece) => piece.value.kind === "word" && piece.value.judges === true;
/** "is", "was": a plan or a to-do rarely says what something is. */
const copula = (piece: Piece) => piece.value.kind === "word" && /^(?:is|are|was|were)$/.test(piece.value.word);

/**
 * What a step through the lattice costs a frame, from where it stands: before its lead (content
 * costs `lead.late`), after it (a plain word costs the frame's `object`). Undefined if the frame
 * can't read the piece. The ranking and its brute-force test both use this.
 */
export function stepFeatures(frame: Frame, piece: Piece, led: boolean, used: readonly Feature[] | undefined = frame.use(piece)): readonly Feature[] | undefined {
    const features = used;
    if (!features) return undefined;
    if (!led && frame.lead && !frame.lead(piece) && !beforeLead(piece)) return [...features, frame.late ?? "lead.late"];
    if (led && frame.lead && frame.object && !frame.lead(piece) && features[0] === "word") return [frame.object, ...features.slice(1)];
    return features;
}

const dated = (piece: Piece) => (is(piece, "when") && !(piece.value.kind === "when" && piece.value.bare && !piece.value.meal)) || is(piece, "span");
/** Something an instruction acts on: a word that is neither a verb nor a little word, a name, a count. */
const content = (piece: Piece) => (piece.value.kind === "word" && !piece.value.grammar?.length && !piece.value.form?.includes("base")) || is(piece, "name") || is(piece, "quantity");
const meetsSomeone = (piece: Piece) => cue(piece, "met", "meet") || (piece.value.kind === "word" && piece.value.word === "with") || is(piece, "contact");
/**
 * "couldn't", "won't", "never": a line said in the negative is no plan or to-do. A bare "not" or
 * "don't" isn't counted: "tell the maid not to come" is still a to-do.
 */
const negated = (piece: Piece) => grammar(piece, "negation") && piece.value.kind === "word" && !/^(?:not|no|don'?t)$/.test(piece.value.word);
const expenseUse = (piece: Piece): readonly Feature[] | undefined => is(piece, "amount") ? piece.features
    : cue(piece, "spent", "budget") ? ["expense.spent"]
    : cue(piece, "pay") ? ["expense.pay"]
    : cue(piece, "bought") ? ["expense.bought"]
    : form(piece, "past") ? ["expense.past"]
    : piece.value.kind === "when" && piece.value.ahead ? [...piece.features, "expense.ahead"]
    // Money is spent on a day, rarely "at 8": a clock time alone is a plan's.
    : piece.value.kind === "when" && piece.value.hour !== undefined && !piece.value.date ? [...piece.features, "expense.clock"]
    : dated(piece) ? piece.features
    : plain(piece);

export const FRAMES: readonly Frame[] = [
    {
        name: "thing", kind: "thing", base: "frame.thing",
        use: (piece) => is(piece, "quantity") ? piece.features
            : piece.value.kind === "record" ? (piece.value.hits.some((hit) => hit.record.kind === "thing") ? ["thing.known", ...piece.features.slice(1)] : undefined)
            : judged(piece) ? [...(plain(piece) ?? []), "thing.judged"]
            // "wat a view": an exclamation, even in a line of bare words that could be a list.
            : exclaims(piece) ? plain(piece)
            : cue(piece, "pack") ? ["thing.pack"]
            : cue(piece, "buy") ? ["thing.buy"]
            : cue(piece, "bought") ? ["thing.bought"]
            : is(piece, "mark") ? (exclaims(piece) ? ["mark", "exclaimed"] : ["mark"])
            : piece.value.kind === "word" && piece.value.opens ? ["thing.listed"]
            : grammar(piece, "subject", "helper", "question", "negation") ? [...(plain(piece) ?? []), "thing.clause"]
            // "of" holds a noun phrase together ("2 decks of cards", "bottle of water"), so it costs a thing nothing extra.
            : grammar(piece, "determiner", "preposition", "conjunction") && !(piece.value.kind === "word" && (piece.value.word === "of" || piece.value.listed)) ? [...(plain(piece) ?? []), "thing.function"]
            : form(piece, "past") ? [...(plain(piece) ?? []), "thing.verb"]
            // A filler is a filler in every frame ("okay so three shirts …"), so it never sways the kind.
            : grammar(piece, "filler") ? plain(piece)
            : piece.value.kind === "word" && piece.value.listed ? ["thing.listed"]
            : plain(piece),
    },
    {
        name: "note", kind: "note", base: "frame.note",
        use: (piece) => piece.value.kind === "word" ? (piece.value.grammar?.includes("filler") && piece.value.grammar.length === 1 ? ["filler"] : piece.value.judges ? ["note.judged"] : /\d/.test(piece.value.word) ? ["note.word", "note.number"] : ["note.word"])
            : is(piece, "shape") ? ["note.shape"]
            : cue(piece, "noting") ? ["note.marked"]
            : is(piece, "mark") ? ["mark"]
            : undefined,
    },
    {
        name: "event", kind: "event", base: "frame.event",
        use: (piece) => is(piece, "when") || is(piece, "span") || is(piece, "quantity") ? piece.features
            // "meet the guide at 9": meeting is going somewhere, at a time; "plan to visit…" says it is a plan.
            : cue(piece, "meet", "planning") ? piece.features
            : piece.value.kind === "word" && piece.value.goes ? ["event.going"]
            : negated(piece) ? [...(plain(piece) ?? []), "event.negated"]
            : told(piece) ? [...(plain(piece) ?? []), "event.told"]
            : judged(piece) ? [...(plain(piece) ?? []), "plan.judged"]
            : copula(piece) ? [...(plain(piece) ?? []), "event.copula"]
            : plain(piece),
        needs: [dated],
    },
    {
        name: "task", kind: "task", base: "frame.task",
        use: (piece) => cue(piece, "task", "remind") ? ["task.lead"]
            : cue(piece, "buy") ? ["task.buy"]
            : form(piece, "base") ? (piece.value.kind === "word" && piece.value.goes ? ["task.lead", "task.going", ...piece.features.filter((feature) => feature === "slip")] : ["task.lead", ...piece.features.filter((feature) => feature === "slip")])
            : negated(piece) ? [...(plain(piece) ?? []), "task.negated"]
            : told(piece) ? [...(plain(piece) ?? []), "task.told"]
            : judged(piece) ? [...(plain(piece) ?? []), "plan.judged"]
            : is(piece, "span") ? [...piece.features, "task.span"]
            // A clock time is a plan's more than a to-do's ("surf lesson 9am"); "call mom at 6" still has its verb.
            : piece.value.kind === "when" && piece.value.hour !== undefined && !piece.value.bare ? [...piece.features, "task.clock"]
            : dated(piece) ? piece.features
            : plain(piece),
        lead: (piece) => cue(piece, "task", "remind", "buy") || form(piece, "base"),
        needs: [content],
        object: "object",
    },
    {
        // "before I go: renew insurance", or "buy gifts for Priya's children before I leave".
        name: "before", kind: "task", base: "frame.before",
        use: (piece) => cue(piece, "before") || dated(piece) ? piece.features : plain(piece),
        needs: [(piece) => cue(piece, "before")],
    },
    { name: "expense", kind: "expense", base: "frame.expense", use: expenseUse, needs: [(piece) => is(piece, "amount")] },
    { name: "pay", kind: "expense", base: "frame.pay", use: expenseUse, lead: (piece) => cue(piece, "pay") },
    {
        name: "person", kind: "person", base: "frame.person",
        use: (piece) => cue(piece, "met", "meet") || is(piece, "name") || is(piece, "contact") || dated(piece) ? piece.features
            : piece.value.kind === "word" && piece.value.word === "with" ? ["cue"]
            // "dinner with Ravi 8": a bare number after the names is the hour, not part of a name.
            : piece.value.kind === "when" && piece.value.bare ? ["person.hour"]
            : piece.value.kind === "word" && /\d/.test(piece.value.word) ? [...piece.features, "person.number"]
            : plain(piece),
        needs: [(piece) => is(piece, "name"), meetsSomeone],
    },
    {
        // "met Arjun, who runs the spice shop by the temple": after "met", the rest is about them.
        name: "met", kind: "person", base: "frame.person",
        use: (piece) => cue(piece, "met") || is(piece, "name") || is(piece, "contact") || dated(piece) ? piece.features : plain(piece),
        lead: (piece) => cue(piece, "met"),
        needs: [(piece) => is(piece, "name")],
        object: "object",
    },
    {
        name: "hope", kind: "rhythm", base: "frame.hope",
        use: (piece) => cue(piece, "hope") ? piece.features : plain(piece),
        lead: (piece) => cue(piece, "hope"),
        object: "object",
    },
    {
        // A cadence is decisive: "I want to do my paath every morning on this yatra" is a habit, however long.
        name: "habit", kind: "rhythm", base: "frame.habit",
        use: (piece) => cue(piece, "cadence") ? piece.features : piece.value.kind === "word" && piece.features[0] === "word" ? ["object", ...piece.features.slice(1)] : plain(piece),
        needs: [(piece) => cue(piece, "cadence")],
    },
    {
        // "what do we have tomorrow", "how much did we spend on food", "is the fort open on monday?": a question, by its shape.
        // Questions are made of little words, a day, a name; a word with content costs more, a sum or a count is no question's.
        name: "ask", kind: "ask", base: "frame.ask",
        use: (piece) => asking(piece) ? ["ask.word"]
            : is(piece, "when") || is(piece, "span") || is(piece, "name") || is(piece, "cue") ? piece.features
            : piece.value.kind === "word" && piece.value.grammar?.length ? ["ask.function"]
            : piece.value.kind === "word" ? [...piece.features, "ask.content"]
            : is(piece, "mark") ? ["mark"]
            : undefined,
        // A question opens with what asks; asked later ("spent how much on food") costs a little, a clause ("…even when it rained") a lot.
        lead: asking,
        late: "ask.late",
        needs: [asking],
    },
    {
        // "Lisbon trip 14-20 may", "planning a trip to Rajasthan in february": a journey, named with its days. On one day
        // only, a trip is likelier a plan ("day trip to Sintra friday"), so that costs more.
        name: "journey", kind: "journey", base: "frame.journey",
        use: (piece) => cue(piece, "trip", "journey", "planning") ? piece.features
            : is(piece, "span") ? piece.features
            : piece.value.kind === "when" && piece.value.date ? [...piece.features, "journey.day"]
            : piece.value.kind === "when" ? undefined
            : plain(piece),
        needs: [(piece) => cue(piece, "trip", "journey"), (piece) => is(piece, "span") || (piece.value.kind === "when" && Boolean(piece.value.date))],
    },
    {
        // "passport Z1234567 exp 2031": one of the app's document words and a reference.
        name: "document", kind: "document", base: "frame.document",
        use: (piece) => cue(piece, "document") || is(piece, "reference") || dated(piece) ? piece.features : plain(piece),
        needs: [(piece) => cue(piece, "document"), (piece) => is(piece, "reference")],
    },
];

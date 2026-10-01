import type { CaptureKind } from "../capture";
import type { Feature } from "./costs";
import type { Piece } from "./scan";
import type { CueRole } from "./vocabulary";

/**
 * Stage 2: the shape of each kind of line, as a small weighted automaton over the lattice's
 * pieces. A frame says which pieces it may read and at what cost (`use`), which piece it expects
 * first, after any days or times (`lead`: words before it cost more, `lead.late`, but are never
 * refused), and which must each appear somewhere (`needs`, at most two). Every path through the
 * lattice that a frame accepts is a candidate reading of the line as that kind.
 */
export interface Frame {
    readonly name: string;
    /** The kind of thing this reading keeps. */
    readonly kind: CaptureKind;
    readonly base: Feature;
    readonly use: (piece: Piece) => readonly Feature[] | undefined;
    readonly lead?: (piece: Piece) => boolean;
    readonly needs?: readonly ((piece: Piece) => boolean)[];
}

const cue = (piece: Piece, ...roles: readonly CueRole[]) => piece.value.kind === "cue" && roles.includes(piece.value.role);
const is = (piece: Piece, kind: Piece["value"]["kind"]) => piece.value.kind === kind;
const listMark = (piece: Piece) => piece.value.kind === "mark" && (piece.value.mark === ":" || piece.value.mark === ",");
/** Words and punctuation, read as themselves: every frame may. Outside a list, a colon or comma costs a little. */
const plain = (piece: Piece): readonly Feature[] | undefined => is(piece, "word") ? piece.features : is(piece, "mark") ? (listMark(piece) ? ["mark.list"] : ["mark"]) : undefined;
/** Little words that hold a sentence together: in a thing to pack they suggest prose instead. */
const FUNCTION = /^(?:the|a|an|of|at|in|on|to|from|for|with|and|but|was|is|are|were|it|its|this|that|we|i|my|our|so|very|all|by|as|be|been|has|had|what|how)$/;
const dated = (piece: Piece) => (is(piece, "when") && !(piece.value.kind === "when" && piece.value.bare && !piece.value.meal)) || is(piece, "span");
const money = (piece: Piece) => is(piece, "amount");
const withCurrency = (piece: Piece) => piece.value.kind === "amount" && piece.value.currency;
const spendingWord = (piece: Piece) => cue(piece, "spending", "pay", "spent");
const expenseUse = (piece: Piece): readonly Feature[] | undefined => is(piece, "amount") ? piece.features
    : cue(piece, "spending") ? ["spending.word"]
    : cue(piece, "pay") ? ["expense.pay"]
    : cue(piece, "spent") ? ["expense.spent"]
    : dated(piece) ? piece.features
    : plain(piece);

export const FRAMES: readonly Frame[] = [
    {
        name: "thing", kind: "thing", base: "frame.thing",
        use: (piece) => is(piece, "quantity") ? piece.features
            : cue(piece, "item") ? ["thing.item"]
            : cue(piece, "buy") ? ["thing.buy"]
            : cue(piece, "bought") ? ["thing.bought"]
            : is(piece, "mark") ? ["mark"]
            : piece.value.kind === "word" && FUNCTION.test(piece.value.word) ? [...piece.features, "thing.function"]
            : plain(piece),
    },
    {
        name: "note", kind: "note", base: "frame.note",
        use: (piece) => piece.value.kind === "word" ? (/\d/.test(piece.value.word) ? ["note.word", "note.number"] : ["note.word"]) : is(piece, "mark") ? ["mark"] : undefined,
    },
    {
        name: "event", kind: "event", base: "frame.event",
        use: (piece) => is(piece, "when") || is(piece, "span") ? piece.features : plain(piece),
        needs: [dated],
    },
    {
        name: "task", kind: "task", base: "frame.task",
        use: (piece) => cue(piece, "task", "remind") ? ["task.cue"]
            : cue(piece, "buy") ? ["task.buy"]
            : is(piece, "span") ? [...piece.features, "task.span"]
            : dated(piece) ? piece.features
            : plain(piece),
        lead: (piece) => cue(piece, "task", "remind", "buy"),
    },
    {
        name: "before", kind: "task", base: "frame.before",
        use: (piece) => cue(piece, "before") || dated(piece) ? piece.features : plain(piece),
        lead: (piece) => cue(piece, "before"),
    },
    { name: "expense", kind: "expense", base: "frame.expense", use: expenseUse, needs: [withCurrency] },
    { name: "spending", kind: "expense", base: "frame.spending", use: expenseUse, needs: [money, spendingWord] },
    { name: "pay", kind: "expense", base: "frame.pay", use: expenseUse, lead: (piece) => cue(piece, "pay") },
    {
        name: "person", kind: "person", base: "frame.person",
        use: (piece) => cue(piece, "met", "meet", "with") || is(piece, "name") || dated(piece) ? piece.features
            // "dinner with Ravi 8": a bare number after the names is the hour, not part of a name.
            : piece.value.kind === "when" && piece.value.bare ? ["person.hour"]
            : piece.value.kind === "word" && /\d/.test(piece.value.word) ? [...piece.features, "person.number"]
            : plain(piece),
        lead: (piece) => cue(piece, "met", "meet", "with"),
        needs: [(piece) => is(piece, "name")],
    },
    {
        name: "hope", kind: "rhythm", base: "frame.hope",
        use: (piece) => cue(piece, "hope") ? piece.features : plain(piece),
        lead: (piece) => cue(piece, "hope"),
    },
    {
        name: "habit", kind: "rhythm", base: "frame.habit",
        use: (piece) => cue(piece, "cadence") ? piece.features : plain(piece),
        needs: [(piece) => cue(piece, "cadence")],
    },
];

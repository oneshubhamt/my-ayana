/**
 * The one table: every feature a piece can carry, and its weight. A piece's cost is the sum of
 * its features' weights; a reading's cost is the sum along its path. Lower is likelier.
 *
 * These weights are set by hand for now. Phase 6 learns them from the labelled lines (see
 * PARSER.md, "Proving it's better") and ships the learned table in their place.
 */
export const WEIGHTS = {
    /** Any word, read as itself: the fallback every line can always be read with. */
    "word": 1,
    /** Punctuation: costs nothing to read. */
    "mark": 0,
    /** Reading past a strong cue ("met", "hope to", "buy") as a plain word: unlikely, since people mean them. */
    "cue.ignored": 0.8,
    /** A day and a time in one run of words: "friday 8pm", "tomorrow at 8". */
    "when.day-time": 0.15,
    /** A day: "tomorrow", "12 oct", "the 12th", "next friday". */
    "when.day": 0.2,
    /** A bare weekday ("friday"), which may mean the last one or the next. */
    "when.weekday": 0.3,
    /** A clock time with am, pm, noon or minutes: "8pm", "8:30", "noon". */
    "when.time": 0.2,
    /** A time said loosely, its half of the day read from the words: "at 8". */
    "time.loose": 0.4,
    /** A bare number that could be an hour: "dinner 8". Unlikely on its own. */
    "time.bare": 2.5,
    /** A meal and a small number after it, read as the meal at that hour: "dinner 8". */
    "time.meal": 0.8,
    /** The words held a slip, put right: "fridya", "tommorow". */
    "slip": 0.4,
    /** Several days: "12-18 oct", "fri to sun", "for 3 nights". */
    "span": 0.1,
    /** An amount with a currency: "₹450", "300 rs", "$12". */
    "amount": 0.1,
    /** An amount written in thousands: "2.5k". */
    "amount.thousands": 0.2,
    /** A bare number that could be money: "taxi 450". */
    "amount.bare": 1.2,
    /** A count of things: "3", "x4". */
    "quantity": 0.9,
    /** Someone you know, by name. */
    "name.known": 0.2,
    /** A capitalised word that may be a name. */
    "name.capitalised": 1.4,
    /** A word that decides a kind or an act (see the vocabulary). */
    "cue": 0.3,

    // Frames: the shape of each kind of line, and what its pieces cost within it.
    /** Something to pack: the reading every short line falls back to. */
    "frame.thing": 0.5,
    /** A word naming a belonging, inside a thing to pack. */
    "thing.item": 0.2,
    /** "buy", "get", "borrow" before a belonging: still to get. */
    "thing.buy": 0.6,
    /** "bought", "got", "picked up": picked up on the way. */
    "thing.bought": 0.2,
    /** A little word ("the", "at", "from") in a thing to pack: things are named, sentences are noted. */
    "thing.function": 0.5,
    /** A note: dear to start, cheap per word, so long lines are notes. */
    "frame.note": 4.6,
    "note.word": 0.5,
    /** A number in a note: counts belong to lists of things more than to sentences. */
    "note.number": 0.5,
    /** A plan: needs a day, a time or several days. */
    "frame.event": 0.6,
    /** A to-do: begins with a word for doing something. */
    "frame.task": 0.3,
    "task.cue": 0.2,
    "task.buy": 0.5,
    /** Several days in a to-do: something lasting days is a plan. */
    "task.span": 2,
    /** Something to do before leaving: "before I go: …". */
    "frame.before": 0.2,
    /** Money with a currency: "₹450 taxi". */
    "frame.expense": 0.2,
    /** Money without one, said with a spending word: "taxi 450", "paid 300 for lunch". */
    "frame.spending": 0.3,
    /** Money still to pay, maybe with no amount yet: "pay rent by the 2nd". */
    "frame.pay": 0.3,
    "spending.word": 0.3,
    "expense.pay": 0.2,
    "expense.spent": 0.2,
    /** Someone met or to meet: begins with met, meet, dinner with …, and names someone. */
    "frame.person": 0.3,
    /** A number among someone's words: names have no numbers. */
    "person.number": 2,
    /** A bare hour after the names: "dinner with Ravi 8". */
    "person.hour": 0.6,
    /** A word before a frame's lead ("please call mom", "I need to call"): expectations are costs, not walls. */
    "lead.late": 1.2,
    /** A colon or a comma outside a list of things: lines with them are mostly lists. */
    "mark.list": 0.6,
    /** An intention: begins with hope to, would love to …. */
    "frame.hope": 0.3,
    /** A habit: has a cadence, daily or weekly. */
    "frame.habit": 0,
} as const satisfies Readonly<Record<string, number>>;

/**
 * How the ranking turns costs into decisions. Probabilities are e^(−cost / temperature); the
 * entropy of the top readings, from 0 (certain) to 1 (no idea), decides whether the runner-up
 * is offered as the "or", and whether the bar says it isn't sure.
 */
export const DECISION = {
    /** Set by hand so the "or" comes about as often as genuine coin tosses do; phase 6 fits it to data (temperature scaling). */
    temperature: 0.7,
    /** Offer the "or" when the top readings are at least this spread. */
    orEntropy: 0.7,
    /** Ask rather than state the kind ("Plan?") when they are at least this spread. */
    unsureEntropy: 0.85,
} as const;

export type Feature = keyof typeof WEIGHTS;

export function costOf(features: readonly Feature[]): number {
    return features.reduce((sum, feature) => sum + WEIGHTS[feature], 0);
}

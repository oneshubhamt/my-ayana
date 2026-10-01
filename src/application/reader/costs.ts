/**
 * The one table: every feature a piece can carry, and its weight. A piece's cost is the sum of
 * its features' weights; a reading's cost is the sum along its path. Lower is likelier.
 *
 * These weights are set by hand for now. Phase 5 learns them from the labelled lines in
 * `qa/reference/phrases.json` and ships the learned table in their place.
 */
export const WEIGHTS = {
    /** Any word, read as itself: the fallback every line can always be read with. */
    "word": 1,
    /** Punctuation: costs nothing to read. */
    "mark": 0,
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
} as const satisfies Readonly<Record<string, number>>;

export type Feature = keyof typeof WEIGHTS;

export function costOf(features: readonly Feature[]): number {
    return features.reduce((sum, feature) => sum + WEIGHTS[feature], 0);
}

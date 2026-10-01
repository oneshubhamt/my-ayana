import { daysIn, fixSlips, whenIn } from "../capture";
import { costOf, type Feature } from "./costs";
import type { ReaderContext } from "./reading";
import { LONGEST_CUE, rolesOf, type CueRole } from "./vocabulary";

/**
 * Stage 1 of the lattice reader: the line is split into tokens, and scanners mark every run of
 * tokens that could be read as something (a time, a day, an amount, a count, a cue, a name, a
 * word), each piece with its features and cost. Nothing is decided here: overlapping and
 * competing pieces are all kept ("8" is a count, money and maybe an hour), for the frames and
 * the ranking to choose between.
 */

export interface Token {
    readonly text: string;
    readonly lower: string;
    /** Character offsets in the line: [start, end). */
    readonly start: number;
    readonly end: number;
    /** Punctuation: a comma, a colon, a question mark, a spaced dash. */
    readonly mark: boolean;
}

export type PieceValue =
    | { readonly kind: "word"; readonly word: string }
    | { readonly kind: "mark"; readonly mark: string }
    | { readonly kind: "when"; readonly date?: string; readonly hour?: number; readonly minute?: number; readonly dayFrom?: "weekday" | "named"; readonly otherDate?: string; readonly bare?: boolean }
    | { readonly kind: "span"; readonly date: string; readonly until: string }
    | { readonly kind: "amount"; readonly amount: number; readonly currency: boolean }
    | { readonly kind: "quantity"; readonly count: number }
    | { readonly kind: "cue"; readonly phrase: string; readonly role: CueRole }
    | { readonly kind: "name"; readonly name: string; readonly known: boolean };

/** A run of tokens [from, to) read one way, at a cost. */
export interface Piece {
    readonly from: number;
    readonly to: number;
    readonly value: PieceValue;
    readonly features: readonly Feature[];
    readonly cost: number;
}

/** Points are the gaps between tokens, 0 to n; pieces are edges that only go forward. */
export interface Lattice {
    readonly text: string;
    readonly tokens: readonly Token[];
    readonly pieces: readonly Piece[];
    /** The pieces leaving each point, for walking the lattice left to right. */
    readonly from: readonly (readonly Piece[])[];
}

const TOKEN = /[₹$€£¥]?\d[\d,.:/-]*[\p{L}]*|[\p{L}\p{N}][\p{L}\p{N}'’.\-]*[\p{L}\p{N}]|[\p{L}\p{N}]|[,;:?!()–—]|\s-\s|[✓✔@#₹$€£¥]/gu;
const MARK = /^(?:[,;:?!()–—]|\s-\s)$/;
const AMOUNT = /^(?:(₹|rs\.?|inr|\$|usd|€|eur|£|gbp|¥|jpy|aed|sgd|thb|rupees?|dollars?|bucks|euros?|dirhams?|baht|yen)\s*)?(\d[\d,]*(?:\.\d{1,2})?)\s*(k)?\s*(₹|rs\.?|inr|usd|eur|gbp|rupees?|dollars?|bucks|euros?|dirhams?|baht|yen)?$/i;
const COUNT = /^(?:(\d{1,3})|x(\d{1,3})|(\d{1,3})x)$/i;
/** A time said with am, pm, noon or minutes is precise; anything else was read loosely. */
const PRECISE_TIME = /\b(?:am|pm|a\.m|p\.m|noon|midday|midnight)\b|\d[:.]\d\d|\d\s*[ap]\.?m\b/i;
const LONGEST_WHEN = 5;
/** Words a day or a time can begin with; a run starting with anything else is never read as one. */
const WHEN_START = new Set([
    "today", "tonight", "tomorrow", "tmrw", "tmr", "yesterday", "day", "last", "next", "this", "on", "at", "around", "by", "the", "in", "noon", "midday", "midnight",
    "morning", "afternoon", "evening", "night", "weekend", "over", "from",
    "sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sun", "mon", "tue", "tues", "wed", "weds", "thu", "thur", "thurs", "fri", "sat",
    "jan", "january", "feb", "february", "mar", "march", "apr", "april", "may", "jun", "june", "jul", "july", "aug", "august", "sep", "sept", "september", "oct", "october", "nov", "november", "dec", "december",
]);
const mayStartWhen = (token: Token) => /\d/.test(token.text) || WHEN_START.has(token.lower) || fixSlips(token.lower) !== token.lower;
const LONGEST_SPAN = 6;

export function tokenize(text: string): Token[] {
    return [...text.matchAll(TOKEN)].map((match) => {
        const raw = match[0];
        const start = (match.index ?? 0) + (raw.length - raw.trimStart().length);
        const word = raw.trim();
        return { text: word, lower: word.toLowerCase().replace(/[’]/g, "'"), start, end: start + word.length, mark: MARK.test(raw) };
    });
}

function piece(from: number, to: number, value: PieceValue, features: readonly Feature[]): Piece {
    return { from, to, value, features, cost: costOf(features) };
}

/** Builds the lattice of a line: every way each run of its words could be read. */
export function scan(text: string, context: ReaderContext): Lattice {
    const tokens = tokenize(text);
    const pieces: Piece[] = [];
    const n = tokens.length;
    const words = (from: number, to: number) => tokens.slice(from, to);
    const span = (from: number, to: number) => text.slice(tokens[from]?.start ?? 0, tokens[to - 1]?.end ?? 0);
    const clean = (from: number, to: number) => !words(from, to).some((token) => token.mark);

    for (let from = 0; from < n; from += 1) {
        const token = tokens[from];
        if (!token) continue;
        // Every token can always be read as itself, so every line has at least one reading.
        pieces.push(token.mark ? piece(from, from + 1, { kind: "mark", mark: token.text }, ["mark"]) : piece(from, from + 1, { kind: "word", word: token.lower }, ["word"]));
        if (token.mark) continue;

        // A day, a time, or both, read by the same reader the rules engine trusts.
        for (let to = from + 1; mayStartWhen(token) && to <= Math.min(n, from + LONGEST_WHEN); to += 1) {
            if (!clean(from, to)) break;
            const words = span(from, to);
            const when = whenIn(words, context);
            if (!when || when.rest || (when.date === undefined && when.hour === undefined)) continue;
            const features: Feature[] = [when.date && when.hour !== undefined ? "when.day-time" : when.date ? (when.dayFrom === "weekday" ? "when.weekday" : "when.day") : "when.time"];
            if (when.hour !== undefined && !PRECISE_TIME.test(words) && !/\b(?:tonight|morning|afternoon|evening|night|in\s+\d|in\s+an?)\b/i.test(words)) features.push("time.loose");
            if (fixSlips(words).toLowerCase() !== words.toLowerCase()) features.push("slip");
            const { rest: _rest, ...value } = when;
            pieces.push(piece(from, to, { kind: "when", ...value }, features));
        }
        // Several days.
        for (let to = from + 2; mayStartWhen(token) && to <= Math.min(n, from + LONGEST_SPAN); to += 1) {
            if (!clean(from, to)) break;
            const days = daysIn(span(from, to), context);
            if (days && !days.rest) pieces.push(piece(from, to, { kind: "span", date: days.date, until: days.until }, ["span"]));
        }
        // An amount, with or without its currency, over up to three tokens: "₹450", "450 rs", "rs 450".
        for (let to = from + 1; to <= Math.min(n, from + 3); to += 1) {
            if (!clean(from, to)) break;
            const amount = AMOUNT.exec(span(from, to));
            if (!amount?.[2]) continue;
            const value = Number(amount[2].replace(/,/g, "")) * (amount[3] ? 1000 : 1);
            const currency = Boolean(amount[1] || amount[4]);
            if (!(value > 0)) continue;
            pieces.push(piece(from, to, { kind: "amount", amount: value, currency }, [currency ? "amount" : "amount.bare", ...(amount[3] ? ["amount.thousands" as const] : [])]));
        }
        // A count, and a bare number that might be an hour.
        const count = COUNT.exec(token.text);
        const number = Number(count?.[1] ?? count?.[2] ?? count?.[3]);
        if (count && number > 0) pieces.push(piece(from, from + 1, { kind: "quantity", count: number }, ["quantity"]));
        if (count?.[1] && number >= 1 && number <= 12) pieces.push(piece(from, from + 1, { kind: "when", hour: number, minute: 0, bare: true }, ["time.bare"]));

        // Cue phrases, longest first, each with every role it plays.
        for (let to = Math.min(n, from + LONGEST_CUE); to > from; to -= 1) {
            if (!clean(from, to)) continue;
            const phrase = words(from, to).map((each) => each.lower).join(" ");
            for (const role of rolesOf(phrase)) pieces.push(piece(from, to, { kind: "cue", phrase, role }, ["cue"]));
        }

        // Names: people you know, then a capitalised word that may be one.
        for (const name of context.names ?? []) {
            const length = name.trim().split(/\s+/).length;
            if (from + length <= n && words(from, from + length).map((each) => each.lower).join(" ") === name.trim().toLowerCase()) {
                pieces.push(piece(from, from + length, { kind: "name", name, known: true }, ["name.known"]));
            }
        }
        if (from > 0 && /^\p{Lu}\p{Ll}+$/u.test(token.text) && !rolesOf(token.lower).length && !(context.names ?? []).some((name) => name.toLowerCase() === token.lower)) {
            pieces.push(piece(from, from + 1, { kind: "name", name: token.text, known: false }, ["name.capitalised"]));
        }
    }

    pieces.sort((a, b) => a.from - b.from || a.to - b.to || a.cost - b.cost);
    const from: Piece[][] = Array.from({ length: n + 1 }, () => []);
    for (const each of pieces) from[each.from]?.push(each);
    return { text, tokens, pieces, from };
}

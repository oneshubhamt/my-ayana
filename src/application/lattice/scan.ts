import { daysIn, fixSlips, onTheClock, whenIn } from "../language/time";
import { Temporal } from "../foundation";
import { costOf, type Feature } from "./costs";
import { itemKnowledge } from "../things/runs";

/** The starter groups' things, by name: what a run of names may begin with. */
const STARTER_ITEMS = itemKnowledge();
import { formsOf, goes, verbSlipOf, type WordForm } from "../language/forms";
import { brokenWord, lexiconOf, parts, type Lexicon } from "../language/spacing";
import type { ReaderContext } from "../reading/reading";
import type { MatchLevel, RecordHit } from "../records/records";
import { grammarOf, LONGEST_CUE, rolesOf, type CueRole, type GrammarRole } from "../language/vocabulary";

/**
 * Stage 1 of the lattice reader: the line is split into tokens, and scanners mark every run of
 * tokens that could be read as something (a time, a day, an amount, a count, a duration, one of
 * the app's words, a name, the shape of a sentence or a question, a word), each piece with its
 * features and cost. Nothing is decided here: overlapping and competing pieces are all kept ("8"
 * is a count, money and maybe an hour), for the frames and the ranking to choose between.
 *
 * Nothing here knows what a word names. A word is read by its form (its ending, whether it is one
 * of the closed-class words), a number by its own evidence (its form, size, position and unit),
 * and a line by its shape.
 */

export interface Token {
    readonly text: string;
    readonly lower: string;
    /** Character offsets in the line: [start, end). */
    readonly start: number;
    readonly end: number;
    /** Punctuation: a comma, a colon, a question mark, a spaced dash. */
    readonly mark: boolean;
    /** Part of the same written word as the token before: "taxi450" is "taxi" and a glued "450". */
    readonly glued?: boolean;
}

export type PieceValue =
    /**
     * Any word, as itself, with what can be told from its form: `cue`, it begins one of the app's
     * strong words ("met", "hope to"); `grammar`, its closed-class roles; `form`, its likely verb form;
     * `goes`, a verb of going or doing ("drive", "see"); `asks`, it opens the line as a question does
     * ("what time…", "is the…"); `listed`, the line is written as a list ("socks, charger, 3 tees");
     * `judges`, by its meaning it judges, where it stands ("great day", "hotel nice"; not "warm jacket");
     * `joined`, several tokens read as one word: parts of a word written whole ("glued"), or a word
     * written with a space inside it ("spaced": "ba nk").
     */
    | { readonly kind: "word"; readonly word: string; readonly cue?: boolean; readonly grammar?: readonly GrammarRole[]; readonly form?: readonly WordForm[]; readonly goes?: boolean; readonly asks?: boolean; readonly listed?: boolean; readonly opens?: boolean; readonly judges?: boolean; readonly joined?: "glued" | "spaced" }
    | { readonly kind: "mark"; readonly mark: string }
    /**
     * `past`: the day has gone, which plans rarely are and money often is. `ahead`: a day named
     * to come ("tomorrow", "the 12th"), which money spent rarely is.
     */
    | { readonly kind: "when"; readonly date?: string; readonly hour?: number; readonly minute?: number; readonly dayFrom?: "weekday" | "named"; readonly otherDate?: string; readonly bare?: boolean; readonly meal?: boolean; readonly past?: boolean; readonly ahead?: boolean }
    | { readonly kind: "span"; readonly date: string; readonly until: string }
    | { readonly kind: "amount"; readonly amount: number; readonly currency: boolean }
    | { readonly kind: "quantity"; readonly count: number }
    /** A length of time: "3 hours", "two days". Never money, never a count of things. */
    | { readonly kind: "duration" }
    | { readonly kind: "cue"; readonly phrase: string; readonly role: CueRole }
    /** `id`: the person's record, when the name is one of the journey's people. */
    | { readonly kind: "name"; readonly name: string; readonly known: boolean; readonly id?: string }
    /** How to reach someone: a phone number or an email address, by its shape. */
    | { readonly kind: "contact" }
    /** A document's reference or expiry, by its shape: letters and digits mixed. */
    | { readonly kind: "reference" }
    /** One or more of the journey's records these words name, cheapest first. */
    | { readonly kind: "record"; readonly hits: readonly RecordHit[] }
    /** The shape of a sentence ("we loved", "the sunset was") or of a question ("what time", "is the"). */
    | { readonly kind: "shape"; readonly shape: "clause" | "question" };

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

const TOKEN = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+|\+?[₹$€£¥]?\d(?:[\d,.:/-]*\d)?[\p{L}]*|[\p{L}\p{N}][\p{L}\p{N}'’.\-]*[\p{L}\p{N}]|[\p{L}\p{N}]|[,;:?!()–—/=]|\s-\s|[✓✔@#₹$€£¥]|\p{Extended_Pictographic}/gu;
const MARK = /^(?:[,;:?!()–—/=]|\s-\s|\p{Extended_Pictographic})$/u;
/** Faces and gestures: an emoji that tells a feeling, as a sentence would. */
const FEELING = /^(?:[\u{1F600}-\u{1F64F}\u{1F910}-\u{1F92F}\u{1F970}-\u{1F97A}\u{2639}\u{263A}\u{2764}\u{1F44D}\u{1F44E}\u{1F4AA}])$/u;
const CURRENCIES = String.raw`₹|rs\.?|inr|\$|usd|€|eur|£|gbp|¥|jpy|aed|sgd|thb|vnd|lkr|npr|myr|idr|rupees?|dollars?|bucks|euros?|pounds?|quid|dirhams?|baht|dong|yen|ringgit`;
const AMOUNT = new RegExp(String.raw`^(?:(${CURRENCIES})\s*)?(\d[\d,]*(?:\.\d{1,2})?)\s*(k|lakhs?|lacs?)?\s*(${CURRENCIES.replace(String.raw`\$|`, "").replace("€|", "").replace("£|", "").replace("¥|", "")})?$`, "i");
const COUNT = /^(?:(\d{1,3})|x(\d{1,3})|(\d{1,3})x)$/i;
/** A time said with am, pm, noon or minutes is precise; anything else was read loosely. */
const PRECISE_TIME = /\b(?:am|pm|a\.m|p\.m|noon|midday|midnight)\b|\d[:.]\d\d|\d\s*[ap]\.?m\b/i;
const LONGEST_WHEN = 5;

/**
 * Remembered readings of days and times, by the words and the minute they were read in: typing a
 * line reads the same few words again at every keystroke, and the calendar is the costliest part.
 */
const remembered = new Map<string, unknown>();
function rememberedIn<T>(kind: string, said: string, context: ReaderContext, read: () => T): T {
    const key = `${kind}|${context.timeZone}|${Math.floor(context.now.getTime() / 60000)}|${said}`;
    if (remembered.has(key)) return remembered.get(key) as T;
    const value = read();
    if (remembered.size > 1000) remembered.clear();
    remembered.set(key, value);
    return value;
}
const TIME_UNIT = /^(?:hours?|hrs?|minutes?|mins?|days?|nights?|weeks?)$/;
const UNIT = /^(?:hours?|hrs?|minutes?|mins?|days?|nights?|weeks?|people|persons?|guests?|pax|km|kms|kg|kgs)$/;
const CLOCK_WORD = /^(?:at|by|around|till|until|from|before|after|@)$/;
/** Weekdays written short, which are also words: "sun cream", "sat down". Read as days only where a day can stand. */
const SHORT_DAY = /^(?:sun|mon|tue|wed|thu|fri|sat)$/;
/** Words a day or a time can begin with; a run starting with anything else is never read as one. */
const WHEN_START = new Set([
    "today", "tonight", "tomorrow", "tmrw", "tmr", "yesterday", "day", "last", "next", "this", "on", "at", "around", "by", "the", "in", "noon", "midday", "midnight",
    "morning", "afternoon", "evening", "night", "weekend", "over", "from",
    "sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sun", "mon", "tue", "tues", "wed", "weds", "thu", "thur", "thurs", "fri", "sat",
    "jan", "january", "feb", "february", "mar", "march", "apr", "april", "may", "jun", "june", "jul", "july", "aug", "august", "sep", "sept", "september", "oct", "october", "nov", "november", "dec", "december",
]);
/** Words that, right after a verb, finish it rather than begin a phrase: "check out", "pick up", "drop off". */
const PARTICLE = /^(?:up|out|off|down|back|away)$/;
const mayStartWhen = (token: Token) => /\d/.test(token.text) || WHEN_START.has(token.lower) || fixSlips(token.lower) !== token.lower;
const LONGEST_SPAN = 6;
/** What a match by each way costs a name or a record piece, on top of its own. */
const LEVEL_FEATURE: Readonly<Record<MatchLevel, readonly Feature[]>> = { exact: [], spelling: ["slip"], sound: ["name.sound"], meaning: ["record.meaning"] };
/** Words that name a day on their own. */
const DAY_WORD = /^(?:today|tonight|tomorrow|tmrw|tmr|yesterday|sunday|monday|tuesday|wednesday|thursday|friday|saturday)$/;
/** Numbers said as words, as dictation often writes them: "dinner at eight", "four hundred". */
const NUMBER_WORDS: Readonly<Record<string, number>> = {
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
    thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
    twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const SCALES: Readonly<Record<string, number>> = { hundred: 100, thousand: 1000, lakh: 100000, lakhs: 100000 };
const AM_PM = /^(?:am|pm|a\.m|p\.m|o'clock|oclock)$/;
/** A phone number (ten digits or more, perhaps with a country code) or an email address. */
const CONTACT = /^(?:\+?\d{10,13}|[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+)$/u;
/** A document's reference by its shape: letters and digits mixed, five or more, or an expiry month. */
const REFERENCE = /^(?:(?=[a-z0-9-]*\d)(?=[a-z0-9-]*[a-z])[a-z0-9][a-z0-9-]{4,}|\d{2}\/\d{4})$/i;
/** Times of day said by the sun: "fort at sunrise". */
const SUN_HOURS: Readonly<Record<string, number>> = { sunrise: 6, dawn: 6, sunset: 18, dusk: 18 };

/** The line's words and marks; with a lexicon, a word written as several ("dinnertomorrow", "taxi450") parted, each part after the first glued. */
export function tokenize(text: string, lexicon?: Lexicon): Token[] {
    const tokens = [...text.matchAll(TOKEN)].flatMap((match) => {
        const raw = match[0];
        const start = (match.index ?? 0) + (raw.length - raw.trimStart().length);
        const word = raw.trim();
        const mark = MARK.test(raw);
        const pieces = !mark && lexicon && /\p{L}/u.test(word) ? parts(word, lexicon) : [word];
        let at = start;
        return pieces.map((part, index): Token => {
            const token = { text: part, lower: part.toLowerCase().replace(/[’]/g, "'"), start: at, end: at + part.length, mark, ...(index > 0 ? { glued: true } : {}) };
            at += part.length;
            return token;
        });
    });
    if (!lexicon) return tokens;
    // A word with a stray space inside it ("ba nk", "tomo rrow") is one word again.
    const merged: Token[] = [];
    for (const token of tokens) {
        const before = merged[merged.length - 1];
        if (before && !before.mark && !token.mark && !token.glued && token.start - before.end === 1 && brokenWord(before.text, token.text, lexicon)) {
            const whole = `${before.text}${token.text}`;
            merged[merged.length - 1] = { text: whole, lower: whole.toLowerCase(), start: before.start, end: token.end, mark: false, ...(before.glued ? { glued: true } : {}) };
        }
        else merged.push(token);
    }
    return merged;
}

function piece(from: number, to: number, value: PieceValue, features: readonly Feature[]): Piece {
    return { from, to, value, features, cost: costOf(features) };
}

/** A number said in words, from a token on: "four hundred fifty" is 450 over three tokens. */
function spokenNumber(tokens: readonly Token[], from: number): { value: number; to: number } | undefined {
    let total = 0;
    let current = 0;
    let to = from;
    while (to < tokens.length) {
        const word = tokens[to]?.lower ?? "";
        const unit = NUMBER_WORDS[word];
        const scale = SCALES[word];
        if (unit !== undefined) current += unit;
        else if (scale !== undefined && (current || total)) { total += (current || 1) * scale; current = 0; }
        else if (word === "and" && to > from) { to += 1; continue; }
        else break;
        to += 1;
    }
    const value = total + current;
    return value > 0 && to > from && tokens[to - 1]?.lower !== "and" ? { value, to } : undefined;
}

/** The evidence a bare number carries as money: small sums are unlikely, large ones likelier. */
function amountSize(value: number): Feature[] {
    // A sum with cents ("3.50") is written as money is, whatever its size.
    if (!Number.isInteger(value)) return [];
    // A bare number of seven digits or more is likelier a phone number or a reference than a sum.
    return value < 10 ? ["amount.small"] : value < 100 ? ["amount.tens"] : value >= 1_000_000 ? ["amount.huge"] : [];
}

/** The next time a day and month come round (within a month gone, it is this year's); undefined if no such day. */
function calendarDate(day: number, month: number, today: string): string | undefined {
    if (month < 1 || month > 12 || day < 1) return undefined;
    let year = Number(today.slice(0, 4));
    const check = (y: number) => new Date(Date.UTC(y, month - 1, day)).getUTCDate() === day;
    if (!check(year)) return undefined;
    const date = (y: number) => `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    if (date(year) < Temporal.addDays(today, -30)) year += 1;
    return check(year) ? date(year) : undefined;
}

/**
 * Whether the line is written as a list: separated by commas, semicolons, spaced dashes or a
 * heading's colon, each part short (the words in brackets aside), with no money or clock time.
 */
function writtenAsList(tokens: readonly Token[]): boolean {
    const parts: number[] = [0];
    let depth = 0;
    let separators = 0;
    let starts = true;
    for (const [index, token] of tokens.entries()) {
        if (token.text === "(") depth += 1;
        else if (token.text === ")") depth = Math.max(0, depth - 1);
        // "a, b and c": the last "and" of a list with commas parts it too.
        else if (depth === 0 && ((token.mark && /^(?:,|;|:|\s-\s|–|—)$/.test(token.text)) || (separators > 0 && /^(?:and|&)$/.test(token.lower)))) { parts.push(0); separators += 1; starts = true; continue; }
        else if (depth === 0 && !token.mark) {
            parts[parts.length - 1] = (parts[parts.length - 1] ?? 0) + 1;
            // A part that starts with a verb is a to-do ("call bank, renew insurance"); one that ends in a sum is spending ("taxi 300, lunch 450").
            if (starts && formsOf(token.lower).includes("base")) return false;
            if (/^\d{2,}$/.test(token.text) && !tokens[index + 1]?.lower.match(/^[a-z]/)) return false;
            // So is one led by the app's words for money, or holding a sum no count of things reaches ("Spend 4000 on travel, especially taxis").
            if (starts && rolesOf(token.lower).some((role) => role === "spent" || role === "pay" || role === "bought" || role === "budget")) return false;
            if (/^\d{3,}$/.test(token.text.replace(/,/g, ""))) return false;
            starts = false;
        }
        if (/^[₹$€£¥]|\d[:.]\d\d|\d\s*[ap]m$/i.test(token.text)) return false;
    }
    return separators > 0 && parts.filter((count) => count > 0).length >= 2 && parts.every((count) => count <= 6);
}

/**
 * A line of noun phrases only: no verb, no subject, no helper, no question, no negation, no day or
 * time ("Trainers for the fort walks and my good sandals"). Such a line names things.
 */
function onlyNames(tokens: readonly Token[]): boolean {
    const content = tokens.filter((token) => !token.mark);
    if (content.length < 2) return false;
    return content.every((token, at) => {
        const roles = grammarOf(token.lower);
        const next = content[at + 1];
        const named = next && !grammarOf(next.lower).length && !/^\d/.test(next.text);
        if (roles.some((role) => role === "subject" || role === "helper" || role === "question" || role === "negation")) return false;
        // A count before a thing ("3 shirts", "three towels") counts it.
        if ((/^\d{1,2}$/.test(token.text) || NUMBER_WORDS[token.lower] !== undefined) && named) return true;
        // The app's own nouns (a passport, a lunch box) name things; its verbs don't.
        // A packing word inside a run, before a thing, names one ("carry bag", "travel pack").
        if (rolesOf(token.lower).some((role) => role !== "document" && role !== "meal" && !(role === "pack" && at > 0 && named))) return false;
        // An -ing word names an activity as readily as it does one ("parking", "sightseeing"): it doesn't make a sentence.
        // Nor does a verb's form after the first word ("luggage lock", "extension board"), or before a thing it
        // describes ("roasted chana", "dried mango"): there it is a noun or a describing word.
        const forms = formsOf(token.lower).filter((form) => form !== "gerund");
        // First, a verb's form names a thing when it begins a thing's name the reader knows ("travel pillow", "watch strap").
        const naming = at === 0 && next !== undefined && STARTER_ITEMS.knows([token.lower, next.lower]);
        if (forms.length && !naming && !(at > 0 && forms.every((form) => form === "base")) && !(named && forms.every((form) => form === "past"))) return false;
        // "socks x4": a count after the thing.
        if (/^x\d{1,3}$/i.test(token.text) && at > 0) return true;
        if (/\d/.test(token.text) || (at === 0 && verbSlipOf(token.lower))) return false;
        // A word of grammar is no name, and no day misspelt either ("the" is no "tue").
        if (roles.length) return true;
        // A day or a time, written whole, short, or with a slip ("fri", "firday", "tomorow"), or a number in words, is no name of a thing.
        if (WHEN_START.has(token.lower) || fixSlips(token.lower) !== token.lower || NUMBER_WORDS[token.lower] !== undefined || AM_PM.test(token.lower)) return false;
        return !/^(?:sunrise|sunset|dawn|dusk|tmrw|tomorow|tommorow)$/.test(token.lower);
    }) && !/^(?:the|my|our|your|his|her|their)$/.test(content[1]?.lower ?? "");
}

/**
 * The line with its glued words parted ("packedcharger" is "packed charger"), for the grammars that
 * read whole lines (questions, acts): they see the words as the lattice does.
 */
export function respaced(text: string, context: ReaderContext): string {
    const tokens = tokenize(text, lexiconOf(context.meaning, context.records));
    return tokens.map((token, index) => (index === 0 ? "" : token.glued ? " " : text.slice(tokens[index - 1]?.end ?? 0, token.start)) + token.text).join("");
}

/** Builds the lattice of a line: every way each run of its words could be read. */
export function scan(text: string, context: ReaderContext): Lattice {
    const lexicon = lexiconOf(context.meaning, context.records);
    const tokens = tokenize(text, lexicon);
    const pieces: Piece[] = [];
    const n = tokens.length;
    const words = (from: number, to: number) => tokens.slice(from, to);
    // The words of a run as the reader parts them: parts of a glued word spaced, a broken word whole.
    const span = (from: number, to: number) => tokens.slice(from, to).map((token, index) => (index === 0 ? "" : token.glued ? " " : text.slice(tokens[from + index - 1]?.end ?? token.start, token.start)) + token.text).join("");
    const clean = (from: number, to: number) => !words(from, to).some((token) => token.mark);
    const word = (at: number) => { const token = tokens[at]; return token && !token.mark ? token.lower : ""; };
    const isNumber = (at: number) => /^\d/.test(tokens[at]?.text ?? "") || NUMBER_WORDS[word(at)] !== undefined;
    const isDayWord = (at: number) => DAY_WORD.test(word(at));
    /**
     * A count after a word and before no noun of its own ("socks 3", "museum 2 tomorrow"): counts
     * are mostly written before the thing ("3 socks", "pack 2 shirts").
     */
    const countAfter = (at: number, end: number) => {
        if (at === 0 || tokens[at - 1]?.mark || grammarOf(word(at - 1)).length > 0) return false;
        const next = tokens[end];
        return !next || next.mark || isDayWord(end) || mayStartWhen(next) || isNumber(end) || grammarOf(next.lower).length > 0;
    };

    // Which tokens begin one of the app's strong words, so that reading them as plain words costs more.
    const strongCue: boolean[] = tokens.map((_, from) => {
        for (let to = Math.min(n, from + LONGEST_CUE); to > from; to -= 1) {
            if (!clean(from, to)) continue;
            const roles = rolesOf(words(from, to).map((each) => each.lower).join(" "));
            if (roles.some((role) => role !== "meal" && role !== "document")) return true;
        }
        return false;
    });
    // A list, or a line that says what follows is to pack ("pack my sunglasses and the beach towel"): its words are things.
    const firstWord = tokens.findIndex((token) => !token.mark && !grammarOf(token.lower).every((role) => role === "filler") || (!token.mark && !grammarOf(token.lower).length));
    // Dictation puts a clause before a list: "I need to pack …", "we should carry …", "we need blankets, …".
    // Past a subject and its helpers, the app's word for packing, or a run of names, lists things all the same.
    const packsAt = (from: number) => from >= 0 && [1, 2, 3].some((length) => rolesOf(tokens.slice(from, from + length).map((token) => token.lower).join(" ")).includes("pack"));
    let opening = Math.max(firstWord, 0);
    // And a short word of where or when for the whole line before it ("for the trip, I will carry …").
    const opens = (token: Token | undefined) => Boolean(token && (token.mark || grammarOf(token.lower).some((role) => role === "subject" || role === "helper" || role === "filler" || role === "preposition" || role === "determiner") || /^(?:trip|journey|holiday|vacation|stay|travel)$/.test(token.lower)));
    while (opening < n && opening - firstWord < 6 && opens(tokens[opening])) opening += 1;
    if (opening < n && !packsAt(opening) && !/^(?:need|want|have|got)$/.test(tokens[opening - 1]?.lower ?? "")) opening = Math.max(firstWord, 0);
    const introduced = opening > firstWord && firstWord >= 0;
    const packing = packsAt(firstWord) || (introduced && (packsAt(opening) || (tokens[opening - 1]?.lower === "to" ? false : packsAt(opening - 1))));
    // "we need blankets, pillows …": a helper of having or needing, without "to", before nothing but names.
    const needing = introduced && /^(?:need|want|have|got)$/.test(tokens[opening - 1]?.lower ?? "") && opening < n && onlyNames(tokens.slice(opening));
    const listed = writtenAsList(tokens) || packing || needing || onlyNames(tokens);
    const caselessLine = /\p{Lu}/u.test(text) && text === text.toUpperCase();
    const today = Temporal.dateInTimeZone(context.now, context.timeZone);
    /**
     * A word that judges, by its meaning and its place: a strong verdict anywhere ("great day"); a
     * milder one only where it says something of what came before ("hotel nice", "so tired"), not
     * before a noun it describes ("warm jacket").
     */
    const judgesHere = (at: number) => {
        // A capital inside a line is a name ("Delicate Arch"), which describes nothing.
        if (at > 0 && /^\p{Lu}/u.test(tokens[at]?.text ?? "") && !caselessLine) return false;
        // Grammar judges nothing: "eye stuff" is no verdict, however often "great stuff" is said.
        if (grammarOf(word(at)).length) return false;
        const strength = context.meaning?.judges(word(at));
        if (!strength) return false;
        if (strength === "strong") return true;
        const next = tokens[at + 1];
        return !next || next.mark || /^(?:is|are|was|were|so|very|too|really|quite|super|pretty)$/.test(word(at - 1));
    };
    const meetsSomeone = (at: number) => rolesOf(word(at)).some((role) => role === "met" || role === "meet") || word(at) === "with";

    // Each word's verb form, as read below: a particle after a verb is part of it ("check out", "pick up").
    const formAt: (readonly WordForm[])[] = [];
    for (let from = 0; from < n; from += 1) {
        const token = tokens[from];
        if (!token) continue;
        // Every token can always be read as itself, so every line has at least one reading.
        if (token.mark) {
            pieces.push(piece(from, from + 1, { kind: "mark", mark: token.text }, ["mark"]));
            if (FEELING.test(token.text)) pieces.push(piece(from, from + 1, { kind: "shape", shape: "clause" }, ["shape"]));
            continue;
        }
        const strong = strongCue[from] ?? false;
        const particle = PARTICLE.test(token.lower) && Boolean(formAt[from - 1]?.includes("base")) && !tokens[from - 1]?.mark;
        const grammar = particle ? [] : grammarOf(token.lower);
        // A word's form: by its ending; or, where an instruction's verb stands (first, or after "need to")
        // and before "the", "my", "a", a verb ("water the plants"); or a slip of a verb ("bok cab").
        const leading = tokens.slice(0, from).every((each) => grammarOf(each.lower).every((role) => role === "filler" || role === "subject")) || rolesOf(word(from - 1)).includes("task") || rolesOf(`${word(from - 2)} ${word(from - 1)}`).includes("task");
        const slipOf = leading ? verbSlipOf(token.lower) : undefined;
        const placed = leading && !grammar.length && !rolesOf(token.lower).length && /^[a-z]+$/.test(token.lower) && /^(?:the|my|our|your|his|her|their|them|him)$/.test(word(from + 1));
        const form: readonly WordForm[] = formsOf(token.lower).length ? formsOf(token.lower) : slipOf || placed ? ["base"] : [];
        formAt[from] = form;
        const filler = grammar.length > 0 && grammar.every((role) => role === "filler");
        const asks = from === 0 && (grammar.includes("question") || (grammar.includes("helper") && grammarOf(word(1)).some((role) => role === "subject" || role === "determiner")));
        pieces.push(piece(from, from + 1, {
            kind: "word", word: token.lower,
            ...(strong ? { cue: true } : {}),
            ...(grammar.length ? { grammar } : {}),
            ...(form.length ? { form } : {}),
            ...(form.includes("base") && goes(slipOf ?? token.lower) ? { goes: true } : {}),
            ...(asks ? { asks: true } : {}),
            ...(listed ? { listed: true } : {}),
            // The clause that introduces a list ("I need to …", "we need …") belongs to the list.
            ...((packing || needing) && introduced && from >= firstWord && from < opening ? { opens: true } : {}),
            ...(judgesHere(from) ? { judges: true } : {}),
        }, filler ? ["filler"] : [
            "word",
            ...(strong ? ["cue.ignored" as const] : []),
            // A number read as a plain word is a number left unexplained; money so read, more so.
            ...(/^[₹$€£¥]/.test(token.text) || (/\d/.test(token.text) && AMOUNT.exec(token.text)?.[4]) ? ["word.money" as const] : /\d/.test(token.text) ? ["word.number" as const] : []),
            // So is a day: "taxi 8 yesterday" read with "yesterday" as a plain word.
            ...(DAY_WORD.test(token.lower) ? ["word.day" as const] : []),
            ...(slipOf ? ["slip" as const] : []),
        ]));

        // The word as written, when it was parted ("taxi450", "dinnertomorrow"): still one way to read it, at a little cost.
        if (!token.glued && tokens[from + 1]?.glued) {
            let end = from + 1;
            while (tokens[end]?.glued) end += 1;
            const whole = text.slice(token.start, tokens[end - 1]?.end ?? token.end);
            pieces.push(piece(from, end, { kind: "word", word: whole.toLowerCase(), joined: "glued" }, ["word", "word.glued", ...(/\d/.test(whole) ? ["word.number" as const] : [])]));
            if (REFERENCE.test(whole)) pieces.push(piece(from, end, { kind: "reference" }, ["reference"]));
        }
        const after = tokens[from + 1];
        // A number written with a space inside it: "4 50" may be 450, "2 000" two thousand.
        if (/^\d{1,3}$/.test(token.text) && /^\d{2,3}$/.test(after?.text ?? "") && !after?.glued) {
            const value = Number(`${token.text}${after?.text ?? ""}`);
            pieces.push(piece(from, from + 2, { kind: "amount", amount: value, currency: false }, ["amount.bare", ...amountSize(value), "word.joined"]));
        }

        // A day, a time, or both, read by the same reader the rules engine trusts.
        for (let to = from + 1; mayStartWhen(token) && to <= Math.min(n, from + LONGEST_WHEN); to += 1) {
            if (!clean(from, to)) break;
            // "3000 per night", "₹500 a day": a rate, not a day or a time.
            if ((/^(?:per|a|an|each)$/.test(word(from - 1)) || tokens[from - 1]?.text === "/") && /^(?:night|day|morning|evening|week|person|head)s?$/.test(token.lower)) break;
            const said = span(from, to);
            const when = rememberedIn("when", said, context, () => whenIn(said, context));
            if (!when || when.rest || (when.date === undefined && when.hour === undefined)) continue;
            const features: Feature[] = [when.date && when.hour !== undefined ? "when.day-time" : when.date ? (when.dayFrom === "weekday" ? "when.weekday" : "when.day") : "when.time"];
            const loose = when.hour !== undefined && !PRECISE_TIME.test(said) && !/\b(?:tonight|morning|afternoon|evening|night|in\s+\d|in\s+an?)\b/i.test(said);
            if (loose) features.push("time.loose");
            // "dinner at 8", "dinner at 8:30", "dinner at 8 tomorrow": with no am or pm, the half of the day is read from
            // the whole line, not from these words alone. The hour as typed is the one the reading's hour came from.
            const typed = [...said.matchAll(/\d{1,2}/g)].map((each) => Number(each[0]));
            const spoken = when.hour === undefined ? undefined : typed.includes(when.hour) ? when.hour : typed.includes(when.hour - 12) ? when.hour - 12 : undefined;
            const unsaid = when.hour !== undefined && !/\b(?:am|pm|a\.m|p\.m|noon|midday|midnight)\b|\d\s*[ap]\.?m\b|\b0\d[:.]/i.test(said) && !/\b(?:tonight|morning|afternoon|evening|night|in\s+\d|in\s+an?)\b/i.test(said);
            if (fixSlips(said).toLowerCase() !== said.toLowerCase()) features.push("slip");
            // A short weekday followed by a word ("sun cream") is likelier that word's first half than a day.
            const next = tokens[to];
            if (to === from + 1 && SHORT_DAY.test(token.lower) && next && !next.mark && !isNumber(to) && !mayStartWhen(next) && !grammarOf(next.lower).length) features.push("when.short");
            const { rest: _rest, ...value } = when;
            const hour = unsaid && spoken !== undefined && spoken >= 1 && spoken <= 12 ? onTheClock(spoken, text) : value.hour;
            pieces.push(piece(from, to, { kind: "when", ...value, ...(hour !== undefined ? { hour } : {}), ...(value.date && value.date < today ? { past: true } : {}), ...(value.date && value.date > today && value.dayFrom !== "weekday" ? { ahead: true } : {}) }, features));
        }
        // Several days, which may be written with a dash between them: "fri - sun"; or a stay and its first day: "for 3 nights from friday".
        for (let to = from + 2; (mayStartWhen(token) || token.lower === "for") && to <= Math.min(n, from + LONGEST_SPAN); to += 1) {
            if (words(from, to).some((each) => each.mark && !/^(?:\s-\s|–|—|-)$/.test(each.text))) break;
            const said = span(from, to);
            const days = rememberedIn("days", said, context, () => daysIn(said, context));
            if (days && !days.rest) pieces.push(piece(from, to, { kind: "span", date: days.date, until: days.until }, ["span"]));
        }
        // An amount, with or without its currency, over up to three tokens: "₹450", "450 rs", "rs 450".
        for (let to = from + 1; to <= Math.min(n, from + 3); to += 1) {
            if (!clean(from, to)) break;
            const amount = AMOUNT.exec(span(from, to));
            if (!amount?.[2]) continue;
            const value = Number(amount[2].replace(/,/g, "")) * (!amount[3] ? 1 : /^l/i.test(amount[3]) ? 100000 : 1000);
            const currency = Boolean(amount[1] || amount[4]);
            if (!(value > 0)) continue;
            // "3 hours", "8 people": a number before a unit is a count of it, not money; "at 8" is a time.
            if (!currency && (UNIT.test(tokens[to]?.lower ?? "") || CLOCK_WORD.test(tokens[from - 1]?.lower ?? ""))) continue;
            // "for 400", "500 for the museum", "300 on lunch": a price.
            const priced = !currency && (word(from - 1) === "for" || tokens[from - 1]?.text === "=" || tokens[to]?.text === "/" || (from === 0 && /^(?:for|on)$/.test(word(to))));
            // A bare number first, before a word, is likelier a count: "10 diapers".
            const leadingCount = !currency && !priced && from === 0 && to < n && !tokens[to]?.mark;
            const features: Feature[] = currency ? ["amount"] : priced ? ["amount.priced", ...amountSize(value)] : ["amount.bare", ...amountSize(value), ...(leadingCount ? ["amount.first" as const] : [])];
            if (amount[3]) features.push("amount.thousands");
            pieces.push(piece(from, to, { kind: "amount", amount: value, currency }, features));
        }
        // A number as a count, a duration, or an hour: each by the number's own evidence.
        const count = COUNT.exec(token.text);
        const spoken = count ? undefined : spokenNumber(tokens, from);
        const number = count ? Number(count[1] ?? count[2] ?? count[3]) : spoken?.value ?? 0;
        const end = spoken?.to ?? from + 1;
        const plain = Boolean(count?.[1] || spoken);
        if (number > 0 && (count || spoken)) {
            if (TIME_UNIT.test(word(end))) pieces.push(piece(from, end + 1, { kind: "duration" }, ["duration"]));
            const marked = Boolean(count?.[2] || count?.[3]);
            if (marked || number < 100) {
                const features: Feature[] = [marked ? "quantity.marked" : "quantity"];
                if (!marked && number > 12) features.push("quantity.large");
                if (!marked && countAfter(from, end)) features.push("quantity.after");
                pieces.push(piece(from, end, { kind: "quantity", count: number }, features));
            }
            if (spoken) {
                // A number in words can be money too: "taxi four hundred".
                if (!UNIT.test(word(end)) && !CLOCK_WORD.test(word(from - 1))) pieces.push(piece(from, end, { kind: "amount", amount: number, currency: false }, word(from - 1) === "for" ? ["amount.priced", ...amountSize(number)] : ["amount.bare", ...amountSize(number)]));
                // "eight thirty", "at eight fifteen": an hour and its minutes, whatever the words add up to as a number (38).
                const hourSaid = NUMBER_WORDS[token.lower];
                const minutes = { fifteen: 15, thirty: 30, "forty five": 45, "forty-five": 45 }[`${word(from + 1)}${word(from + 1) === "forty" ? ` ${word(from + 2)}` : ""}`];
                if (hourSaid !== undefined && hourSaid >= 1 && hourSaid <= 12 && minutes !== undefined && (/^(?:at|around|by|@)$/.test(word(from - 1)) || isDayWord(from - 1) || isDayWord(from + (word(from + 1) === "forty" ? 3 : 2)))) {
                    const clockFrom = /^(?:at|around|by|@)$/.test(word(from - 1)) ? from - 1 : from;
                    pieces.push(piece(clockFrom, from + (word(from + 1) === "forty" ? 3 : 2), { kind: "when", hour: onTheClock(hourSaid, text), minute: minutes }, ["when.time", "time.loose"]));
                }
                // "at eight", "eight pm".
                if (end === from + 1 && number <= 12) {
                    if (AM_PM.test(word(end))) {
                        const pm = /^p/.test(word(end));
                        pieces.push(piece(from, end + 1, { kind: "when", hour: word(end).startsWith("o") ? onTheClock(number, text) : number % 12 + (pm ? 12 : 0), minute: 0 }, ["when.time"]));
                    }
                    if (CLOCK_WORD.test(word(from - 1)) && from > 0) pieces.push(piece(from - 1, end, { kind: "when", hour: onTheClock(number, text), minute: 0 }, ["when.time", "time.loose"]));
                }
            }
        }
        if (plain && number >= 1 && number <= 12 && end === from + 1 && !UNIT.test(word(end))) {
            // Beside a day ("museum 2 tomorrow", "tomorrow 8") a bare number is likelier its hour.
            const beside = isDayWord(from - 1) || isDayWord(end) || word(end) === "last";
            // Beside a day gone ("taxi 8 yesterday") it is likelier money: plans are mostly ahead.
            const gone = [word(from - 1), word(end)].some((each) => each === "yesterday" || each === "last");
            pieces.push(piece(from, from + 1, { kind: "when", hour: onTheClock(number, text), minute: 0, bare: true }, [beside ? (gone ? "time.gone" : "time.beside") : "time.bare"]));
        }
        // A meal and a small number after it: "dinner 8", read as the meal at that hour.
        const next = tokens[from + 1];
        const hour = next && /^\d{1,2}$/.test(next.text) ? Number(next.text) : 0;
        if (rolesOf(token.lower).includes("meal") && hour >= 1 && hour <= 12 && !UNIT.test(word(from + 2))) {
            pieces.push(piece(from, from + 2, { kind: "when", hour: onTheClock(hour, text), minute: 0, bare: true, meal: true }, ["time.meal"]));
        }

        if (CONTACT.test(token.text)) pieces.push(piece(from, from + 1, { kind: "contact" }, ["contact"]));
        // A reference: letters and digits mixed, five or more ("Z1234567", "HB-55120", "AB12C9"), or an expiry month ("03/2028").
        if (REFERENCE.test(token.text) && !token.glued && !tokens[from + 1]?.glued) pieces.push(piece(from, from + 1, { kind: "reference" }, ["reference"]));
        // A phone number written in two halves, as Indian numbers often are: "98200 45123".
        if (/^\d{5}$/.test(token.text) && /^\d{5}$/.test(tokens[from + 1]?.text ?? "")) pieces.push(piece(from, from + 2, { kind: "contact" }, ["contact"]));
        // A date in numbers: "12/11" is the 12th of November as most of the world writes it, or the 11th of December as the US does.
        const numeric = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/.exec(token.text);
        if (numeric) {
            const asDay = calendarDate(Number(numeric[1]), Number(numeric[2]), today);
            const asMonth = calendarDate(Number(numeric[2]), Number(numeric[1]), today);
            const date = asDay ?? asMonth;
            if (date) pieces.push(piece(from, from + 1, { kind: "when", date, dayFrom: "named", ...(asDay && asMonth && asMonth !== asDay ? { otherDate: asMonth } : {}), ...(date > today ? { ahead: true } : {}) }, ["when.day"]));
        }
        // A 24-hour time with no colon, as it is written in schedules: "0700", "0615"; or after "at": "at 1800".
        const clock = /^([01]\d|2[0-3])([0-5]\d)$/.exec(token.text);
        if (clock && (token.text.startsWith("0") || /^(?:at|by|@)$/.test(word(from - 1)))) pieces.push(piece(from, from + 1, { kind: "when", hour: Number(clock[1]), minute: Number(clock[2]) }, ["when.time"]));
        // "to be booked", "to be paid": an obligation said in the passive is a to-do.
        if (token.lower === "to" && word(from + 1) === "be" && formsOf(word(from + 2)).includes("past")) pieces.push(piece(from, from + 3, { kind: "cue", phrase: `to be ${word(from + 2)}`, role: "task" }, ["cue"]));
        const sun = SUN_HOURS[token.lower];
        if (sun !== undefined) pieces.push(piece(from, from + 1, { kind: "when", hour: sun, minute: 0 }, ["when.time", "time.loose"]));

        // The app's words, longest first, each with every role it plays.
        for (let to = Math.min(n, from + LONGEST_CUE); to > from; to -= 1) {
            if (!clean(from, to)) continue;
            const phrase = words(from, to).map((each) => each.lower).join(" ");
            for (const role of rolesOf(phrase)) pieces.push(piece(from, to, { kind: "cue", phrase, role }, ["cue"]));
        }

        // Names: people you know; a capitalised word that may be one; and, as dictation writes
        // names, a lower-case word right after "met", "meet" or "with".
        let knownName = false;
        for (const name of context.names ?? []) {
            const length = name.trim().split(/\s+/).length;
            if (from + length <= n && words(from, from + length).map((each) => each.lower).join(" ") === name.trim().toLowerCase()) {
                pieces.push(piece(from, from + length, { kind: "name", name, known: true }, ["name.known"]));
                knownName = true;
            }
        }
        // The journey's records, named by up to four words that begin and end with words of content:
        // people as names, found by spelling and sound too ("Laxmi" is Lakshmi); anything else as a record.
        if (context.records && !grammar.length && !/^\d/.test(token.text)) {
            for (let to = from + 1; to <= Math.min(n, from + 4); to += 1) {
                if (!clean(from, to)) break;
                const last = tokens[to - 1];
                if (!last || grammarOf(last.lower).length) continue;
                const said = words(from, to).map((each) => each.text);
                let found = context.records.find(said);
                // "tooth brush" for Toothbrush: two words written for one.
                if (!found.length && said.length === 2) found = context.records.find([said.join("")]);
                // Every word must meet a name, so once these words meet none, more words won't either.
                if (!found.length) break;
                for (const hit of found.filter((each) => each.record.kind === "person").slice(0, 2)) {
                    if (hit.coverage < 0.5) continue;
                    pieces.push(piece(from, to, { kind: "name", name: hit.record.name, known: true, id: hit.record.id }, ["name.known", ...LEVEL_FEATURE[hit.level]]));
                    knownName = true;
                }
                const hits = found.filter((hit) => hit.record.kind !== "person").slice(0, 6);
                const [first] = hits;
                if (first) pieces.push(piece(from, to, { kind: "record", hits }, ["record", ...LEVEL_FEATURE[first.level], ...(first.coverage < 1 ? ["record.partial" as const] : [])]));
            }
        }
        const nameLike = !knownName && !rolesOf(token.lower).length && !grammar.length && !/\d/.test(token.text);
        // In a line written all in capitals, a capital says nothing: names are found by position, as in dictation.
        const caseless = /\p{Lu}/u.test(text) && text === text.toUpperCase();
        const shown = caseless ? token.lower : token.text;
        // A capitalised word after a name and "and" or a comma is likely another: "Meera and Ravi".
        const another = /^(?:and|&|,)$/.test(tokens[from - 1]?.lower ?? "") && /^\p{Lu}/u.test(tokens[from - 2]?.text ?? "");
        // At the start of a line a capital is only the start of the line, unless a phone number or an email follows: "Lara hotel staff 9317751398".
        const reached = tokens.slice(from + 1).some((each) => CONTACT.test(each.text));
        if (nameLike && (from > 0 || reached) && (/^\p{Lu}\p{Ll}+$/u.test(token.text) || (caseless && reached && /^\p{L}+$/u.test(token.text)))) pieces.push(piece(from, from + 1, { kind: "name", name: caseless ? shown.charAt(0).toLocaleUpperCase() + shown.slice(1) : token.text, known: false }, meetsSomeone(from - 1) || another ? ["name.met"] : ["name.capitalised"]));
        else if (nameLike && from > 0 && /^\p{Ll}+$/u.test(shown) && meetsSomeone(from - 1) && !form.length) {
            pieces.push(piece(from, from + 1, { kind: "name", name: shown.charAt(0).toLocaleUpperCase() + shown.slice(1), known: false }, ["name.loose"]));
        }

        // The shape of a sentence: someone, then a verb ("we loved", "I was"), or a thing, then a
        // helper ("the sunset was"). And of a question: a question word, or a helper first ("is the").
        const subject = grammar.includes("subject");
        const verbAt = (at: number) => grammarOf(word(at)).includes("helper") || formsOf(word(at)).some((form) => form !== "gerund");
        if (subject && verbAt(from + 1)) pieces.push(piece(from, from + 2, { kind: "shape", shape: "clause" }, ["shape"]));
        // A bare noun then "is", "was", or a past verb: "wifi is weak", "kids loved the ride", "today was exhausting".
        if (!grammar.length && /^\p{L}+$/u.test(token.text) && !rolesOf(token.lower).length && (/^(?:is|are|was|were)$/.test(word(from + 1)) || (formsOf(word(from + 1)).includes("past") && !rolesOf(word(from + 1)).length))) {
            pieces.push(piece(from, from + 2, { kind: "shape", shape: "clause" }, ["shape"]));
        }
        // A feeling: "very hot", "too much crowd", "really good".
        if (grammar.includes("degree") && word(from + 1)) pieces.push(piece(from, from + 2, { kind: "shape", shape: "clause" }, ["shape"]));
        if (grammar.includes("determiner") && word(from + 1) && !grammarOf(word(from + 1)).length && grammarOf(word(from + 2)).includes("helper")) {
            pieces.push(piece(from, from + 3, { kind: "shape", shape: "clause" }, ["shape"]));
        }
        if (asks) pieces.push(piece(0, 1, { kind: "shape", shape: "question" }, ["shape"]));
        // A diary's dropped subject: a line opened by a past verb that is none of the app's words ("walked by the river").
        if (from === 0 && form.includes("past") && !strong && n > 1) pieces.push(piece(0, 1, { kind: "shape", shape: "clause" }, ["shape"]));
    }

    pieces.sort((a, b) => a.from - b.from || a.to - b.to || a.cost - b.cost);
    const from: Piece[][] = Array.from({ length: n + 1 }, () => []);
    for (const each of pieces) from[each.from]?.push(each);
    return { text, tokens, pieces, from };
}

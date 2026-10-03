import { brokenWord, lexiconOf, parts, type Lexicon } from "../language/spacing";
import type { ReaderContext } from "../reading/reading";
import { STARTER_WORDS } from "../things/starter-groups";

/**
 * The line's tokens: its words, numbers (with their currency and units) and marks. Where the
 * spaces go is weighed, not trusted (language/spacing.ts): a word written as several is parted,
 * each part after the first glued, and a word with a stray space inside it is whole again.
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
    /** Read as another word than typed (`lower`), a slip put right (respell.ts); `text` stays as typed. */
    readonly respelled?: boolean;
}

const TOKEN = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+|\+?[₹$€£¥]?\d(?:[\d,.:/-]*\d)?[\p{L}]*|[\p{L}\p{N}][\p{L}\p{N}'’.\-]*[\p{L}\p{N}]|[\p{L}\p{N}]|[,;:?!()–—/=]|\s-\s|[✓✔@#₹$€£¥]|\p{Extended_Pictographic}/gu;
const MARK = /^(?:[,;:?!()–—/=]|\s-\s|\p{Extended_Pictographic})$/u;

/** What the reader knows of words, for a line read in this context: the language's, your records', the starter things'. */
export function lexiconFor(context: ReaderContext): Lexicon {
    return lexiconOf(context.meaning, context.records, STARTER_WORDS);
}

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

/**
 * The line with its glued words parted ("packedcharger" is "packed charger"), for the grammars that
 * read whole lines (questions, acts): they see the words as the lattice does.
 */
export function respaced(text: string, context: ReaderContext): string {
    return spoken(text, tokenize(text, lexiconFor(context)));
}

/** The line as its tokens read it: glued words parted, a slip put right read as the word it was meant as. */
export function spoken(text: string, tokens: readonly Token[]): string {
    return tokens.map((token, index) => (index === 0 ? "" : token.glued ? " " : text.slice(tokens[index - 1]?.end ?? 0, token.start)) + (token.respelled ? token.lower : token.text)).join("");
}

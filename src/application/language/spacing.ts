import type { Meaning } from "./meaning";
import { formsOf } from "./forms";
import { spellings } from "./spelling";
import { DAY_WORDS, grammarOf, MONTHS, NUMBER_SCALES, NUMBER_WORDS, PARTS_OF_DAY, rolesOf, SHORT_MONTHS, WEEKDAYS } from "./vocabulary";


/**
 * Where the spaces go is part of what the reader weighs, not something it trusts (PARSER.md,
 * "Tolerant by design"). Typing and dictation glue words together ("dinnertomorrow", "taxi450")
 * and split them ("ba nk", "4 50"). So the line's words may be split further here, each part
 * marked as glued to the one before, and the scanner offers the words joined again as well: the
 * lattice keeps both, and the reading that explains the line better wins.
 *
 * A glued word is split only into words the reader knows: grammar, the app's words, verbs, the
 * words of your records, and, once loaded, the 20,000 commonest English words, commoner words
 * cheaper (a unigram model, solved by dynamic programming, the same shortest path as the lattice).
 */

/** What the reader knows of words: how likely each is, as a cost (lower is commoner), or undefined. */
export interface Lexicon {
    cost(word: string): number | undefined;
    /** Whether the commonest English words are known (the word meanings are loaded). */
    readonly broad: boolean;
    /** Whether a word is one of your records' words. */
    yours(word: string): boolean;
    /** Whether a word is one of them misspelt: a slip of a word you wrote, or of the app's own words or the grammar ("saurday"), is that word, not two glued. */
    resembles(word: string): boolean;
}

/** What may follow a number in the same word: a time, a size, an ordinal, a unit. */
const UNITS = /^(?:am|pm|kms?|kgs?|gms?|mah|ml|ltrs?|gb|mb|tb|st|nd|rd|th|x)$/i;
/** Words of time, closed classes all: days, parts of days, months ("may" is a helper verb first), lengths of time. */
const TIME = new Set([...DAY_WORDS, ...PARTS_OF_DAY, ...WEEKDAYS, ...MONTHS.filter((month) => month !== "may"), "noon", "midnight", "weekend", "week", "day", "days", "nights", "hour", "hours", "minute", "minutes", "weeks"]);
/**
 * Words, but no mark of a glue: short forms too like the start or end of other words ("mar" of
 * "marbles"), and numbers said as words, which are as often the end of another ("earphone",
 * "someone") and which dictation, the only writer of them, always spaces.
 */
const SHORT_TIME = new Set([...SHORT_MONTHS.filter((month) => month !== "may"), "min", "mins", "hr", "hrs", ...Object.keys(NUMBER_WORDS), ...Object.keys(NUMBER_SCALES)]);

/** Words known beyond the language: your records' words, as the records index knows them. */
export interface KnownWords {
    knows(word: string): boolean;
    resembles(word: string): boolean;
}

/** The lexicon: the language's words, your records' (`records`), and the starter things' single words (`starters`). */
export function lexiconOf(meaning?: Meaning, records?: KnownWords, starters: ReadonlySet<string> = new Set()): Lexicon {
    return {
        broad: Boolean(meaning),
        yours: (word) => Boolean(records?.knows(word)),
        resembles: (word) => Boolean(records?.resembles(word)) || spellings(word, meaning).length > 0,
        cost(word) {
            if (word.length === 1) return undefined;
            if (grammarOf(word).length || rolesOf(word).length || TIME.has(word) || SHORT_TIME.has(word)) return 1;
            if (records?.knows(word)) return 1;
            const rank = meaning?.rank(word);
            if (rank !== undefined) return 1 + (3 * Math.log(1 + rank)) / Math.log(20001);
            if (formsOf(word).includes("base")) return 1.5;
            // The starter groups' things are words the reader knows: "backpack" is no "back pack".
            if (starters.has(word)) return 2;
            return undefined;
        },
    };
}

/** A word that is structure, not content: a day or a time, one of the app's words, grammar other than a particle or a word for anything ("foodstuff"). */
const structural = (part: string) => TIME.has(part) || rolesOf(part).length > 0 || grammarOf(part).some((role) => role !== "preposition" && role !== "filler" && role !== "general");

/**
 * What a glued word may part into: words of three letters or more, or a short word of grammar
 * ("to", "at", "my"). Never a lone letter or a filler: "adapter" is not "adapt" and "er".
 */
const partable = (part: string) => part.length >= 3 ? true : part.length === 2 && grammarOf(part).length > 0 && !grammarOf(part).includes("filler");
/**
 * Whether letters can begin an English word: a vowel, one consonant, or a consonant pair words begin
 * with ("pl", "str" …), as Indian words written in Latin letters do too ("kh", "bh"). "thermals" is
 * no "the rmals": no word begins "rm".
 */
const ONSETS = /^(?:[aeiouy]|[bcdfghjklmnpqrstvwxz][aeiouy]|bh|bl|br|ch|cl|cr|dh|dr|dw|fl|fr|gh|gl|gr|gw|jh|kh|kl|kn|kr|ph|pl|pr|ps|qu|sc|sh|sk|sl|sm|sn|sp|sq|st|sv|sw|th|tr|ts|tw|vr|wh|wr)/;
const beginsAsWord = (letters: string) => ONSETS.test(letters);
/** "an" stands only before a vowel: "anjeer" is no "an jeer". */
const agrees = (parts: readonly string[]) => parts.every((part, index) => part !== "an" || /^[aeiouh]/.test(parts[index + 1] ?? "a"));

/**
 * The cheapest way to write a glued word as known words, or undefined when there is none or the
 * word is known whole. After one of the app's words, the rest may be a name nobody listed
 * ("meetravi" is meet Ravi).
 */
export function segment(word: string, lexicon: Lexicon): string[] | undefined {
    if (word.length < 5 || !/^[a-z]+$/.test(word) || lexicon.cost(word) !== undefined || lexicon.resembles(word)) return undefined;
    // A word that ends as a verb's form does ("allowed", "trekking") is one word with its ending, whether or not the reader knows it.
    if (formsOf(word).some((form) => form === "past" || form === "gerund")) return undefined;
    const best: { cost: number; from: number }[] = [{ cost: 0, from: -1 }];
    for (let end = 1; end <= word.length; end += 1) {
        best[end] = { cost: Infinity, from: -1 };
        for (let start = Math.max(0, end - 20); start < end; start += 1) {
            const before = best[start];
            const part = word.slice(start, end);
            const cost = partable(part) ? lexicon.cost(part) : undefined;
            if (!before || before.cost === Infinity || cost === undefined) continue;
            if (before.cost + cost < (best[end]?.cost ?? Infinity)) best[end] = { cost: before.cost + cost, from: start };
        }
    }
    const parts: string[] = [];
    for (let end = word.length; end > 0; end = best[end]?.from ?? 0) parts.unshift(word.slice(best[end]?.from ?? 0, end));
    // English writes compounds solid ("swimsuit", "homestay", "checkout"), and a compound parts into two words
    // as readily as two glued words do. What a glue leaves that a compound doesn't is structure: a day or a time
    // ("dinnertomorrow"), one of the app's words ("packedcharger"), a word of grammar other than a particle
    // ("whatstomorrow", "thecharger"), or a word of your own records ("phonecharger"). And one part has some
    // length: "forget" is no "for get", "together" no "to get her".
    const justified = parts.some((part) => structural(part) || lexicon.yours(part)) && parts.some((part) => part.length >= 4);
    if ((best[word.length]?.cost ?? Infinity) < Infinity && parts.length >= 2 && justified && agrees(parts)) return parts;
    // Structure glued to a word nobody listed, at either end: "removekite", "packedtoothbrush", "riverfriday",
    // "stretchdaily". Of grammar, only what stands before a noun ("thecharger", "mycharger"), and a
    // particle only before a time ("atnoon", "tofriday"): "ishaan" is no "is haan", "toothbursh" no "too thbursh". The word nobody listed has
    // four letters or more, by the same rule of some length: a shorter rest is likelier the end of a word the
    // reader doesn't know than a word of its own ("planned" is no "plan ned", "Beach" no "be ach", "firday"
    // no "fir day").
    for (let cut = word.length - 4; cut >= 2; cut -= 1) {
        const head = word.slice(0, cut);
        const tail = word.slice(cut);
        if (partable(head) && (rolesOf(head).length || TIME.has(head) || (grammarOf(head).includes("determiner") && agrees([head, tail]) && tail.length >= 5 && beginsAsWord(tail)) || (grammarOf(head).includes("preposition") && TIME.has(tail)))) return [head, tail];
    }
    for (let cut = 4; cut <= word.length - 3; cut += 1) {
        const head = word.slice(0, cut);
        const tail = word.slice(cut);
        if (TIME.has(tail) || rolesOf(tail).length) return [head, tail];
    }
    return undefined;
}

/**
 * Where a written word should part: between letters and the digits after them ("taxi450",
 * "at5", "homestay3200"), unless it is written as a code is (all capitals, "Z1234567") or is a
 * count ("x4"); and inside a glued word, at the cheapest known words.
 */
export function parts(written: string, lexicon: Lexicon): string[] {
    const code = written === written.toUpperCase() && /\p{Lu}/u.test(written);
    // Letters, then digits: "taxi450", "at5", "dinner8pm".
    const lettersFirst = /^(\p{L}+)(\d[\d,.:]*\p{L}*)$/u.exec(written);
    if (lettersFirst?.[1] && lettersFirst[2] && !/^x$/i.test(lettersFirst[1]) && !code) return [...parts(lettersFirst[1], lexicon), ...parts(lettersFirst[2], lexicon)];
    // Digits (with their currency), then a word that is no unit: "₹450taxi", "3tshirts" (but "8pm", "10k", "5km", "2nd" stay).
    const digitsFirst = /^([₹$€£¥]?\d[\d,.:/-]*)(\p{L}{3,})$/u.exec(written);
    if (digitsFirst?.[1] && digitsFirst[2] && !UNITS.test(digitsFirst[2]) && !code) return [digitsFirst[1], ...parts(digitsFirst[2], lexicon)];
    return segment(written.toLowerCase(), lexicon)?.map((part, index, all) => {
        // Keep the letters as written, so capitals (names) survive the split.
        const start = all.slice(0, index).join("").length;
        return written.slice(start, start + part.length);
    }) ?? [written];
}

/**
 * Whether two written words are one word with a stray space inside ("ba nk", "tomo rrow", "pass port"):
 * together they are a word the reader knows, and likelier as that word than as the two, by the same
 * unigram costs that part a glued word. A part that is no word at all is the likeliest case; two of
 * the language's own words ("go to", "to day") and a one-letter word ("a way") are written as meant.
 */
export function brokenWord(first: string, second: string, lexicon: Lexicon): boolean {
    if (!/^\p{L}+$/u.test(first) || !/^\p{L}+$/u.test(second)) return false;
    const [x, y] = [first.toLowerCase(), second.toLowerCase()];
    const [a, b, whole] = [lexicon.cost(x), lexicon.cost(y), lexicon.cost(`${x}${y}`)];
    if (whole === undefined || x.length === 1 || y.length === 1) return false;
    if (a === undefined || b === undefined) return true;
    // Two of the language's own words side by side, or one of the app's phrases ("go to", "to do"), are as meant; so is a word of one letter ("a way").
    const closed = (word: string) => grammarOf(word).length > 0 || rolesOf(word).length > 0 || TIME.has(word);
    return whole < a + b && !(closed(x) && closed(y)) && !rolesOf(`${x} ${y}`).length;
}

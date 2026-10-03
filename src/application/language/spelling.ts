import { memo } from "../foundation";
import { baseOf, VERBS } from "./forms";
import type { Meaning } from "./meaning";
import { APP_WORDS, CONTRACTIONS, EXCLAIMING, GRAMMAR_WORDS } from "./vocabulary";
import { BkTree, slipsBetween, slipsAllowed, soundKey, type SlipKind } from "./words";

/**
 * What a word may have been meant as, when it isn't a word as typed: the speller (PARSER.md,
 * "Spelling"). It never decides. A word as typed stands unless the whole line reads better with
 * one of the words proposed here, and the lattice weighs that, each proposal at the cost of its
 * slips. Nothing typed is ever changed in what is kept.
 *
 * Its words are the ones that tell the app what to do, in two tiers:
 * - **app**: the app's own words, the kinds' names, what a question can ask, days, months and
 *   times, numbers said as words, currencies ("bfeore", "cnacel", "fourty", "tomorow");
 * - **grammar**: the closed classes, and the common verbs ("becuase", "teh", "bok").
 *
 * The 20,000 commonest English words (the word meanings) only say which words are known as typed,
 * and so stand. Proposing them as well was measured: no line read better, and keystrokes slowed.
 *
 * A word is proposed by its slips (two letters swapped, a doubled letter, one missing, one extra, a
 * vowel for a vowel, one wrong: `slipsBetween`) or by its sound, as words are spelt by ear.
 *
 * A word typed as a word is never read as another ("lost" is not "list", "form" not "from"): it is
 * presumed meant. Reading real words as slips was measured and earned nothing, while it read lines
 * typed right as something else.
 */

export type SpellingTier = "app" | "grammar";

export interface Spelling {
    readonly word: string;
    readonly tier: SpellingTier;
    /** The slips between what was typed and this word; empty when found by sound alone. */
    readonly slips: readonly SlipKind[];
    /** Typed as it sounds: the same sound key. */
    readonly sound: boolean;
}

const STRUCTURE = new Set([...APP_WORDS, ...GRAMMAR_WORDS, ...VERBS]);
const tierOf = (word: string): SpellingTier => (APP_WORDS.has(word) ? "app" : "grammar");
/** The commonest words, by rank, whose endings make a word known: "booked" is book's. */
const COMMON = 10000;
/** How many proposals a word keeps, likeliest first. */
const MOST = 3;
const SLIP_ORDER: Readonly<Record<SlipKind, number>> = { swap: 0, doubled: 0, vowel: 1, missing: 1, extra: 1, wrong: 2 };
const TIER_ORDER: Readonly<Record<SpellingTier, number>> = { app: 0, grammar: 1 };

/** Words and their sounds, searchable by slips (a BK-tree) and by sound key. */
class Index {
    private readonly tree = new BkTree();
    private readonly bySound = new Map<string, string[]>();
    constructor(words: Iterable<string>) {
        for (const word of words) {
            this.tree.add(word);
            const key = soundKey(word);
            this.bySound.set(key, [...(this.bySound.get(key) ?? []), word]);
        }
    }
    within(word: string, most: number): readonly string[] {
        return most > 0 ? this.tree.within(word, most).filter((hit) => hit.distance > 0).map((hit) => hit.word) : [];
    }
    sounding(word: string): readonly string[] {
        return word.length >= 4 ? (this.bySound.get(soundKey(word)) ?? []).filter((other) => other !== word) : [];
    }
}

let structure: Index | undefined;
const structureIndex = () => (structure ??= new Index(STRUCTURE));

/** Whether a word is known as typed, so no slip need explain it: the reader's own words and their endings, the commonest words. */
export function knownWord(word: string, meaning?: Meaning): boolean {
    if (STRUCTURE.has(word) || Boolean(meaning?.has(word)) || word in CONTRACTIONS || EXCLAIMING.includes(word)) return true;
    // An ending on a common word ("booked", "packing", "tickets"), or an irregular past ("went"); an ending alone proves
    // nothing ("pakced"), nor one on a rare word ("hoing" is no hoe-ing).
    const common = (each: string) => each.length >= 3 && (STRUCTURE.has(each) || (meaning?.rank(each) ?? Infinity) < COMMON);
    return baseOf(word).some(common) || endingsOff(word).some(common);
}

/** The word with an ending taken off, each way it may have been added: "packing" → pack, packe; "stopped" → stop. */
function endingsOff(word: string): string[] {
    const ending = /(?:ing|ed|es|s)$/.exec(word)?.[0];
    if (!ending || word.length - ending.length < 2) return [];
    const root = word.slice(0, -ending.length);
    return [root, `${root}e`, root.replace(/(.)\1$/, "$1"), ...(ending === "es" && root.endsWith("i") ? [`${root.slice(0, -1)}y`] : [])];
}

/** The order proposals are kept in: the app's words first, then by how few and how likely the slips, then by sound. */
function order(a: Spelling, b: Spelling): number {
    const weight = (spelling: Spelling) => spelling.slips.reduce((sum, slip) => sum + 1 + SLIP_ORDER[slip] / 4, 0) - (spelling.sound ? 0.5 : 0);
    return weight(a) - weight(b) || TIER_ORDER[a.tier] - TIER_ORDER[b.tier] || a.word.localeCompare(b.word);
}

/**
 * The words a typed word may have meant, likeliest first; none when it is too short to tell, holds
 * anything but letters, or is one of the reader's own words as typed. Remembered by the word: a
 * line is read again at every keystroke.
 */
export function spellings(typed: string, meaning?: Meaning): readonly Spelling[] {
    return remembered(`${meaning ? "m" : "-"}|${typed}`, () => propose(typed, meaning));
}
const remembered = memo<string, readonly Spelling[]>(4000);

function propose(typed: string, meaning?: Meaning): readonly Spelling[] {
    // Typed as a word, however rare, it is presumed meant.
    if (!/^[a-z]{3,}$/.test(typed) || knownWord(typed, meaning)) return [];
    const found = new Map<string, Spelling>();
    const offer = (word: string, tier: SpellingTier, most: number) => {
        if (found.has(word) || word === typed) return;
        const slips = slipsBetween(typed, word, most);
        const sound = soundKey(typed) === soundKey(word);
        if (!slips && !sound) return;
        // Short words collide: under five letters a slip keeps the first letter, unless the first two were swapped ("hte").
        if (slips && typed.length < 5 && typed[0] !== word[0] && slips[0] !== "swap") return;
        // A short word nobody can vouch for may be a word the reader doesn't know ("fort", "lost", "Frida"): without the
        // commonest words to say it isn't one, only the slips that rarely make one word of another are read (a swap, a doubled letter).
        if (slips && typed.length <= 5 && !meaning && slips.some((slip) => slip !== "swap" && slip !== "doubled")) return;
        found.set(word, { word, tier, slips: slips ?? [], sound });
    };
    const index = structureIndex();
    const most = Math.max(1, slipsAllowed(typed, 4));
    for (const word of index.within(typed, most)) offer(word, tierOf(word), most);
    for (const word of index.sounding(typed)) offer(word, tierOf(word), 3);
    return [...found.values()].sort(order).slice(0, MOST);
}

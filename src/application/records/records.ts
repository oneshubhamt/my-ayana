import { memo } from "../foundation";
import type { Meaning } from "../language/meaning";
import { BkTree, contentWords, skeleton, slipsAllowed, soundKey, stem } from "../language/words";

/**
 * The records index: your words matched to the journey's own records (things, spending, money to
 * pay, plans, to-dos, people, habits), in four ways, each a little costlier than the one before,
 * so a closer kind of match always wins (PARSER.md, "The records index"):
 *
 * - exact: the same words, whatever their case, accents or plural ending;
 * - spelling: within a slip or two (Damerau–Levenshtein distance), found with a BK-tree rather
 *   than by comparing against every name;
 * - sound: the same phonetic key, after the rules for how Indian names are spelled in Latin
 *   letters ("Laxmi" is Lakshmi, "Mira" Meera, "Subham" Shubham);
 * - meaning: words near in meaning ("cab" for Taxi), when the word meanings are loaded, and only
 *   for a word that meets no name by its letters or its sound.
 *
 * A match's cost adds what each of your words needed, and what of the record's name your words
 * left out, rarer words weighing more (as in BM25), so "phone charger" names Phone charger alone
 * while "charger" names both chargers equally.
 */

export type KeptKind = "thing" | "expense" | "payable" | "plan" | "task" | "prep" | "person" | "habit" | "place" | "document";

/** One of the journey's records, by name. */
export interface Kept {
    readonly id: string;
    readonly kind: KeptKind;
    readonly name: string;
    readonly aliases?: readonly string[];
}

export type MatchLevel = "exact" | "spelling" | "sound" | "meaning";

export interface RecordHit {
    readonly record: Kept;
    /** The furthest any of your words had to go to meet the name. */
    readonly level: MatchLevel;
    /** How much of the name your words cover, rarer words weighing more: 1 is all of it. */
    readonly coverage: number;
    readonly cost: number;
}

export interface RecordsIndex {
    readonly kept: readonly Kept[];
    /** Whether a word is one of the words of your records' names. */
    knows(word: string): boolean;
    /** Whether a word is one of those words, or one of them misspelt or spelt by sound ("toothbursh"). */
    resembles(word: string): boolean;
    /** The records some words name, cheapest first; every content word must meet the name. */
    find(words: readonly string[], kinds?: readonly KeptKind[]): RecordHit[];
}

/** What each kind of match costs a word, and what leaving a whole name uncovered costs. */
const MATCH_COSTS = { exact: 0, spelling: 0.6, sound: 0.8, meaning: 1.2, uncovered: 1 } as const;
/** The fewest letters of a word cut short that can name a record's word. */
const SHORTEST_START = 4;
/** How near two words' meanings must be (cosine) to match by meaning. */
const MEANING_NEAR = 0.6;

const LEVELS: readonly MatchLevel[] = ["exact", "spelling", "sound", "meaning"];

/** The records index over a journey's records; word meanings are used when given. */
export function indexRecords(kept: readonly Kept[], meaning?: Meaning): RecordsIndex {
    const names = kept.flatMap((record) => [record.name, ...(record.aliases ?? [])].map((name) => ({ record, words: [...new Set(contentWords(name))] }))).filter((entry) => entry.words.length);
    // Meanings are of whole words, not stems ("sunglasses", not "sunglass"): each stem remembers how it was written.
    const surface = new Map<string, string>();
    for (const record of kept) for (const word of [record.name, ...(record.aliases ?? [])].join(" ").toLowerCase().split(/[^\p{L}\p{N}]+/u)) if (word && !surface.has(stem(word))) surface.set(stem(word), word);
    const meant = (word: string) => [word, surface.get(word)].filter((each): each is string => Boolean(each && meaning?.has(each)));
    // The names' words that have a meaning, with the forms to look them up by: the only words a meaning can lead to.
    const meaningful: (readonly [word: string, forms: string[]])[] = [];
    const documents = new Map<string, number>();
    for (const { words } of names) for (const word of words) documents.set(word, (documents.get(word) ?? 0) + 1);
    const weight = (word: string) => Math.log(1 + names.length / (documents.get(word) ?? 1));
    const vocabulary = [...documents.keys()];
    // Which names each word appears in, so a search visits only the names that share a word with it.
    const postings = new Map<string, number[]>();
    names.forEach(({ words }, at) => { for (const word of words) postings.set(word, [...(postings.get(word) ?? []), at]); });
    const tree = new BkTree();
    for (const word of vocabulary) tree.add(word);
    // The words in order, so the words a word cut short begins ("charg" begins "charger") are found by halving.
    const sorted = [...vocabulary].sort();
    const beginning = (start: string) => {
        let low = 0;
        let high = sorted.length;
        while (low < high) { const mid = (low + high) >> 1; if ((sorted[mid] ?? "") < start) low = mid + 1; else high = mid; }
        const words: string[] = [];
        for (let at = low; at < sorted.length && sorted[at]?.startsWith(start); at += 1) words.push(sorted[at] ?? "");
        return words;
    };
    for (const word of vocabulary) {
        const forms = meant(word);
        if (forms.length) meaningful.push([word, forms]);
    }
    const bySound = new Map<string, string[]>();
    const bySkeleton = new Map<string, string[]>();
    for (const word of vocabulary) {
        const key = soundKey(word);
        bySound.set(key, [...(bySound.get(key) ?? []), word]);
        const bones = skeleton(key);
        if (bones.replace(/[aeiou]/g, "").length >= 3) bySkeleton.set(bones, [...(bySkeleton.get(bones) ?? []), word]);
    }

    /** Every word of the names a word of yours could be, with the cheapest way it gets there. */
    const remembered = memo<string, Map<string, { level: MatchLevel; cost: number }>>(2000);
    const meets = (word: string) => remembered(word, () => {
        const found = new Map<string, { level: MatchLevel; cost: number }>();
        const offer = (other: string, level: MatchLevel, cost: number) => {
            const best = found.get(other);
            if (!best || cost < best.cost) found.set(other, { level, cost });
        };
        if (documents.has(word)) offer(word, "exact", MATCH_COSTS.exact);
        for (const { word: other, distance } of tree.within(word, slipsAllowed(word))) if (distance > 0) offer(other, "spelling", MATCH_COSTS.spelling * distance);
        // A word cut short, as a line looks while it is still being typed: "packed charg".
        if (word.length >= SHORTEST_START) for (const other of beginning(word)) if (other !== word) offer(other, "spelling", MATCH_COSTS.spelling);
        if (word.length >= 3) {
            const key = soundKey(word);
            for (const other of bySound.get(key) ?? []) offer(other, "sound", MATCH_COSTS.sound);
            for (const other of bySkeleton.get(skeleton(key)) ?? []) offer(other, "sound", MATCH_COSTS.sound);
        }
        // Meaning is the weakest way, tried only when the word meets no name by its letters or sound.
        const asked = found.size ? [] : meant(word);
        if (meaning && asked.length) {
            for (const [other, forms] of meaningful) {
                if (other === word) continue;
                let near = -1;
                for (const a of asked) for (const b of forms) near = Math.max(near, meaning.similarity(a, b));
                if (near >= MEANING_NEAR) offer(other, "meaning", MATCH_COSTS.meaning);
            }
        }
        return found;
    });

    const found = memo<string, RecordHit[]>(2000);
    return {
        kept,
        knows: (word) => documents.has(stem(word)),
        resembles: (word) => [...meets(stem(word.toLowerCase())).values()].some(({ level }) => level !== "meaning"),
        // Typing reads the same words again at every keystroke: what they name is remembered (the index doesn't change).
        find: (words, kinds) => found(`${kinds?.join(",") ?? ""}|${words.join(" ").toLowerCase()}`, () => search(words, kinds)),
    };
    function search(words: readonly string[], kinds: readonly KeptKind[] | undefined): RecordHit[] {
        // Each word as written is remembered too, so its meaning can be looked up whole.
        for (const word of words.flatMap((each) => each.toLowerCase().split(/[^\p{L}\p{N}]+/u))) if (word && !surface.has(stem(word))) surface.set(stem(word), word);
        const asked = [...new Set(words.flatMap((word) => contentWords(word)))];
        if (!asked.length) return [];
        // Only names reachable by the word with the fewest ways to match need looking at.
        const reach = asked.map((word) => [...meets(word).keys()].flatMap((other) => postings.get(other) ?? []));
        const narrowest = reach.reduce((a, b) => (b.length < a.length ? b : a));
        const hits: RecordHit[] = [];
        for (const at of new Set(narrowest)) {
            const entry = names[at];
            if (!entry) continue;
            const { record, words: named } = entry;
            if (kinds && !kinds.includes(record.kind)) continue;
            let cost = 0;
            let worst = 0;
            const covered = new Set<string>();
            let every = true;
            for (const word of asked) {
                const ways = meets(word);
                let best: { other: string; level: MatchLevel; cost: number } | undefined;
                for (const other of named) {
                    const way = ways.get(other);
                    if (way && (!best || way.cost < best.cost)) best = { other, ...way };
                }
                if (!best) { every = false; break; }
                cost += best.cost;
                worst = Math.max(worst, LEVELS.indexOf(best.level));
                covered.add(best.other);
            }
            if (!every) continue;
            const total = named.reduce((sum, word) => sum + weight(word), 0);
            const coverage = named.filter((word) => covered.has(word)).reduce((sum, word) => sum + weight(word), 0) / total;
            hits.push({ record, level: LEVELS[worst] ?? "exact", coverage, cost: cost + (1 - coverage) * MATCH_COSTS.uncovered });
        }
        const ordered = hits.sort((a, b) => a.cost - b.cost || b.coverage - a.coverage || a.record.name.localeCompare(b.record.name));
        const seen = new Set<string>();
        return ordered.filter((hit) => { const key = `${hit.record.kind}:${hit.record.id}`; if (seen.has(key)) return false; seen.add(key); return true; });
    }
}

/** The probabilities of the records a line could mean, from their costs: e^(−cost / temperature) over their sum. */
export function hitChances(hits: readonly RecordHit[], temperature: number): number[] {
    if (!hits.length) return [];
    const best = Math.min(...hits.map((hit) => hit.cost));
    const weights = hits.map((hit) => Math.exp(-(hit.cost - best) / temperature));
    const total = weights.reduce((sum, value) => sum + value, 0);
    return weights.map((value) => value / total);
}

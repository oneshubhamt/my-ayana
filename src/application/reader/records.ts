import type { Meaning } from "./meaning";
import { grammarOf } from "./vocabulary";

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

export type KeptKind = "thing" | "expense" | "payable" | "plan" | "task" | "prep" | "person" | "habit";

/** One of the journey's records, by name. */
export interface Kept {
    readonly id: string;
    readonly kind: KeptKind;
    readonly name: string;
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
export const MATCH_COSTS = { exact: 0, spelling: 0.6, sound: 0.8, meaning: 1.2, uncovered: 1 } as const;
/** The fewest letters of a word cut short that can name a record's word. */
const SHORTEST_START = 4;
/** How near two words' meanings must be (cosine) to match by meaning. */
export const MEANING_NEAR = 0.6;

const LEVELS: readonly MatchLevel[] = ["exact", "spelling", "sound", "meaning"];

/** A word as it is matched: lower case, no accents or apostrophes, no plural ending. */
export function stem(word: string): string {
    const plain = word.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/['’]s$/, "").replace(/[^a-z0-9]/g, "");
    if (plain.length > 4 && plain.endsWith("ies")) return `${plain.slice(0, -3)}y`;
    if (plain.length > 4 && /(?:ss|x|z|ch|sh)es$/.test(plain)) return plain.slice(0, -2);
    if (plain.length > 3 && plain.endsWith("s") && !plain.endsWith("ss") && !plain.endsWith("us")) return plain.slice(0, -1);
    return plain;
}

/** The words of a name or a line that can name something: no little words. */
export function contentWords(text: string): string[] {
    return text.split(/[^\p{L}\p{N}'’-]+/u).filter((word) => word && !grammarOf(word.toLowerCase().replace(/[’]/g, "'")).length).map(stem).filter(Boolean);
}

/**
 * A word's sound, as a key: first the ways Indian names are written in Latin letters are made one
 * ("ksh" and "x", "ee" and "i", "oo" and "u", "w" and "v", "ph" and "f", an "h" after a consonant),
 * then doubled letters are made single. Two spellings with the same key sound alike.
 */
export function soundKey(word: string): string {
    const key = stem(word)
        .replace(/ksh|x/g, "ks").replace(/ph/g, "f").replace(/ck|q/g, "k")
        .replace(/c(?=[eiy])/g, "s").replace(/c/g, "k")
        .replace(/sh/g, "s").replace(/([bdgjkpt])h/g, "$1").replace(/w/g, "v").replace(/z/g, "j")
        .replace(/ee|ie|ea|ii/g, "i").replace(/oo|ou|uu/g, "u").replace(/aa/g, "a").replace(/y(?=[^aeiou]|$)/g, "i")
        .replace(/(.)\1+/g, "$1");
    // A silent "h" at the end: "Krishnah", "Rajah".
    return key.length > 2 && key.endsWith("h") ? key.slice(0, -1) : key;
}

/** The consonants of a sound key, its first letter kept: "mohamed" and "muhamad" are both "mhmd". */
const skeleton = (key: string) => key.charAt(0) + key.slice(1).replace(/[aeiou]/g, "");

/** Three rows of the distance table, reused: the table is filled a row at a time, and a swap looks two rows back. */
let rows = [new Int32Array(32), new Int32Array(32), new Int32Array(32)] as const;

/** Damerau–Levenshtein distance (optimal string alignment): letters missing, extra, wrong or two swapped. */
export function slipDistance(a: string, b: string, most = 2): number {
    if (Math.abs(a.length - b.length) > most) return most + 1;
    if (rows[0].length <= b.length) rows = [new Int32Array(b.length + 1), new Int32Array(b.length + 1), new Int32Array(b.length + 1)];
    let [twoBack, above, row] = rows;
    for (let j = 0; j <= b.length; j += 1) above[j] = j;
    for (let i = 1; i <= a.length; i += 1) {
        row[0] = i;
        const ai = a.charCodeAt(i - 1);
        for (let j = 1; j <= b.length; j += 1) {
            const bj = b.charCodeAt(j - 1);
            let best = Math.min((above[j] as number) + 1, (row[j - 1] as number) + 1, (above[j - 1] as number) + (ai === bj ? 0 : 1));
            if (i > 1 && j > 1 && ai === b.charCodeAt(j - 2) && a.charCodeAt(i - 2) === bj) best = Math.min(best, (twoBack[j - 2] as number) + 1);
            row[j] = best;
        }
        [twoBack, above, row] = [above, row, twoBack];
    }
    return above[b.length] as number;
}

/** How many slips a word may hold and still be the word: none under four letters, one to seven, two from eight. */
const slipsAllowed = (word: string) => (word.length < 4 ? 0 : word.length < 8 ? 1 : 2);

/** A BK-tree over the names' words: finds every word within a distance without comparing against all of them. */
class BkTree {
    private root: { word: string; children: Map<number, BkTree["root"]> } | undefined;
    add(word: string): void {
        if (!this.root) { this.root = { word, children: new Map() }; return; }
        let node = this.root;
        for (;;) {
            const distance = slipDistance(word, node.word, 64);
            if (distance === 0) return;
            const child = node.children.get(distance);
            if (!child) { node.children.set(distance, { word, children: new Map() }); return; }
            node = child;
        }
    }
    within(word: string, most: number): { word: string; distance: number }[] {
        const found: { word: string; distance: number }[] = [];
        const stack = this.root ? [this.root] : [];
        while (stack.length) {
            const node = stack.pop();
            if (!node) break;
            const distance = slipDistance(word, node.word, 64);
            if (distance <= most) found.push({ word: node.word, distance });
            for (const [edge, child] of node.children) if (child && edge >= distance - most && edge <= distance + most) stack.push(child);
        }
        return found;
    }
}

/** The records index over a journey's records; word meanings are used when given. */
export function indexRecords(kept: readonly Kept[], meaning?: Meaning): RecordsIndex {
    const names = kept.map((record) => ({ record, words: [...new Set(contentWords(record.name))] })).filter((entry) => entry.words.length);
    // Meanings are of whole words, not stems ("sunglasses", not "sunglass"): each stem remembers how it was written.
    const surface = new Map<string, string>();
    for (const record of kept) for (const word of record.name.toLowerCase().split(/[^\p{L}\p{N}]+/u)) if (word && !surface.has(stem(word))) surface.set(stem(word), word);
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
    const remembered = new Map<string, Map<string, { level: MatchLevel; cost: number }>>();
    const meets = (word: string) => {
        const known = remembered.get(word);
        if (known) return known;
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
        if (remembered.size > 2000) remembered.clear();
        remembered.set(word, found);
        return found;
    };

    const found = new Map<string, RecordHit[]>();
    return {
        kept,
        knows: (word) => documents.has(stem(word)),
        resembles: (word) => [...meets(stem(word.toLowerCase())).values()].some(({ level }) => level !== "meaning"),
        find(words, kinds) {
            // Typing reads the same words again at every keystroke: what they name is remembered (the index doesn't change).
            const key = `${kinds?.join(",") ?? ""}|${words.join(" ").toLowerCase()}`;
            const known = found.get(key);
            if (known) return known;
            const hits = search(words, kinds);
            if (found.size > 2000) found.clear();
            found.set(key, hits);
            return hits;
        },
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
        return hits.sort((a, b) => a.cost - b.cost || b.coverage - a.coverage || a.record.name.localeCompare(b.record.name));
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

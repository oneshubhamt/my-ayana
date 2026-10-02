import { CATEGORY_KEYWORDS } from "./item-knowledge";
import type { Meaning } from "./reader/meaning";
import { slipDistance, stem } from "./reader/records";
import { grammarOf } from "./reader/vocabulary";

/**
 * Which group a thing belongs in, when nobody said: "soap" in Personal care, "theplas" in Food.
 * Not a list of words to look up: each group is given by its things, and a new thing joins the
 * group whose things it is nearest, by spelling or by meaning (the word meanings, see
 * reader/meaning.ts).
 *
 * - **Your groups first.** The things you have filed are the examples, under your names for the
 *   groups: someone who keeps a "Kitchen" group gets the plate in it, and someone whose
 *   toothbrush is in "Toiletries" gets the soap there, not in the starter "Personal care".
 * - **Starter examples** stand in until you have your own: a few things for each starter group.
 * - **A line agrees with itself.** Things written together are mostly of a kind: a thing nothing
 *   places takes the group most of its line is in ("brush, cheera, soap": cheera is a toiletry).
 * - **Sure, unsure or unsorted**: near one group and clearly nearer it than any other, it is
 *   filed; near but not clearly, it is filed and shown with a "?" to change; near none, it waits
 *   in Miscellaneous. It never files a thing confidently on little evidence.
 */

export interface GroupExample {
    readonly name: string;
    readonly group: string;
}

export interface GroupGuess {
    readonly group: string;
    /** Clearly nearer this group than any other: filed without a question. */
    readonly sure: boolean;
    /** What placed it: one of your things, the nearest things by meaning, or the rest of its line. */
    readonly by: "yours" | "near" | "line";
}

export interface Grouping {
    /** Your things, with the groups you keep them in. */
    readonly library?: readonly GroupExample[];
    readonly meaning?: Meaning;
}

/** Example things for the groups a new list starts with: the starter keyword table, and two groups it lacks. */
const STARTER: ReadonlyArray<readonly [group: string, examples: readonly string[]]> = [
    ...CATEGORY_KEYWORDS,
    ["Food", ["food", "snacks", "almonds", "nuts", "biscuits", "chocolate", "fruit", "bread", "tea", "coffee", "noodles", "chips", "cheese", "honey", "sugar", "dates", "oats", "cereal", "juice", "rice", "dal", "pickle", "spices", "seeds"]],
    ["Bedding", ["bedding", "blanket", "bedsheet", "sheet", "pillow", "pillowcase", "quilt", "mattress", "sleeping bag", "duvet", "linen", "comforter", "bedspread"]],
];

/** How near (0 to 1) a thing must be to a group's things to be placed there at all, and to be filed without a "?". */
export const GROUP_NEAR = 0.65;
export const GROUP_SURE = 0.85;
/** Meaning is blunter than spelling: placed by meaning alone, a thing must be nearer still. */
export const GROUP_NEAR_IN_MEANING = 0.85;
/** How much nearer the best group must be than the next to be sure. */
export const GROUP_MARGIN = 0.1;
/** How much of a line must agree to place a thing nothing else places. */
const LINE_SHARE = 2 / 3;

/** The words of a thing's name that say what it is: "2 pillow covers" is pillow and cover. */
function wordsOf(name: string): string[] {
    return name.toLowerCase().split(/[^\p{L}]+/u).filter((word) => word.length > 1 && !grammarOf(word).length);
}

const slipsAllowed = (word: string) => (word.length < 5 ? 0 : word.length < 8 ? 1 : 2);

export interface Grouper {
    groupFor(name: string): GroupGuess | undefined;
    /** Several things written together: each placed, and those nothing places taken by their line. */
    groupLine(names: readonly string[]): readonly (GroupGuess | undefined)[];
}

export function grouper({ library = [], meaning }: Grouping, limits: { readonly near?: number; readonly nearInMeaning?: number; readonly sure?: number; readonly margin?: number } = {}): Grouper {
    const { near: NEAR = GROUP_NEAR, nearInMeaning: NEAR_IN_MEANING = GROUP_NEAR_IN_MEANING, sure: SURE = GROUP_SURE, margin: MARGIN = GROUP_MARGIN } = limits;
    const nearWords = (a: string, b: string, byMeaning: boolean): number => {
        if (a === b || stem(a) === stem(b)) return 1;
        const most = Math.min(slipsAllowed(a), slipsAllowed(b));
        if (most && slipDistance(a, b, most) <= most) return 0.95;
        return meaning && byMeaning ? Math.max(0, meaning.similarity(a, b), meaning.similarity(stem(a), stem(b))) : 0;
    };
    /**
     * How near two names are, as wholes: each word of one matched to its nearest in the other, both
     * ways, averaged (an F-measure). "laundry bag" and "sleeping bag" share a word but not a meaning.
     */
    const near = (a: readonly string[], b: readonly string[], byMeaning = false): number => {
        if (!a.length || !b.length) return 0;
        const across = (x: readonly string[], y: readonly string[]) => x.reduce((sum, word) => sum + Math.max(...y.map((other) => nearWords(word, other, byMeaning))), 0) / x.length;
        const one = across(a, b);
        const other = across(b, a);
        return one + other > 0 ? (2 * one * other) / (one + other) : 0;
    };
    // Your groups stand in for the starter groups they match: if most of your "Toiletries" would have been
    // "Personal care", then Personal care's examples are Toiletries' too, and Personal care isn't offered.
    const yours = new Map<string, string[][]>();
    for (const { name, group } of library) {
        const words = wordsOf(name);
        if (words.length && group.trim()) yours.set(group, [...(yours.get(group) ?? []), words]);
    }
    const starter = STARTER.map(([group, examples]) => [group, examples.map(wordsOf)] as const);
    const starterOf = (words: readonly string[]) => {
        const scored = starter.map(([group, examples]) => ({ group, score: Math.max(0, ...examples.map((example) => near(words, example))) })).sort((x, y) => y.score - x.score);
        return scored[0] && scored[0].score >= SURE ? scored[0].group : undefined;
    };
    const standsFor = new Map<string, string>();
    for (const [group, things] of yours) {
        if (starter.some(([name]) => name === group)) { standsFor.set(group, group); continue; }
        const votes = new Map<string, number>();
        for (const words of things) { const g = starterOf(words); if (g) votes.set(g, (votes.get(g) ?? 0) + 1); }
        const [top] = [...votes.entries()].sort((x, y) => y[1] - x[1]);
        if (top && top[1] > things.length / 2 && !yours.has(top[0]) && ![...standsFor.values()].includes(top[0])) standsFor.set(top[0], group);
    }
    // The groups offered, each with its things: yours first, then the starter groups nobody's group stands for.
    const groups = new Map<string, { examples: string[][]; yours: string[][] }>();
    for (const [group, things] of yours) groups.set(group, { examples: [], yours: things });
    for (const [group, examples] of starter) {
        const name = standsFor.get(group) ?? group;
        const entry = groups.get(name) ?? { examples: [], yours: [] };
        groups.set(name, { ...entry, examples: [...entry.examples, ...examples] });
    }
    const remembered = new Map<string, GroupGuess | undefined>();
    const groupFor = (name: string): GroupGuess | undefined => {
        const key = name.toLowerCase();
        if (remembered.has(key)) return remembered.get(key);
        const words = wordsOf(name);
        let guess: GroupGuess | undefined;
        // Each group's nearness: its nearest thing, then its second nearest to break ties.
        const score = (byMeaning: boolean) => [...groups.entries()].map(([group, { examples, yours: own }]) => {
            const nearness = [...own, ...examples].map((thing) => near(words, thing, byMeaning)).sort((x, y) => y - x);
            const mine = own.length ? Math.max(...own.map((thing) => near(words, thing, byMeaning))) : 0;
            return { group, top: nearness[0] ?? 0, next: nearness[1] ?? 0, mine };
        }).sort((x, y) => y.top - x.top || y.next - x.next);
        if (words.length) {
            // By spelling first; by meaning only when spelling places it nowhere, as the records index does.
            let scored = score(false);
            let floor = NEAR;
            if (meaning && (scored[0]?.top ?? 0) < NEAR) { scored = score(true); floor = NEAR_IN_MEANING; }
            const [first, second] = scored;
            if (first && first.mine >= 0.95) guess = { group: first.group, sure: true, by: "yours" };
            else if (first && first.top >= floor) {
                const margin = first.top - (second?.top ?? 0);
                guess = { group: first.group, sure: first.top >= SURE && margin >= MARGIN, by: "near" };
            }
        }
        if (remembered.size > 2000) remembered.clear();
        remembered.set(key, guess);
        return guess;
    };
    const groupLine = (names: readonly string[]) => {
        const guesses = names.map(groupFor);
        return guesses.map((guess, index) => {
            if (guess) return guess;
            const others = guesses.filter((other, at) => at !== index && other);
            const votes = new Map<string, number>();
            for (const other of others) if (other) votes.set(other.group, (votes.get(other.group) ?? 0) + 1);
            const [top] = [...votes.entries()].sort((x, y) => y[1] - x[1]);
            return top && others.length >= 2 && top[1] >= LINE_SHARE * others.length ? { group: top[0], sure: false, by: "line" as const } : undefined;
        });
    };
    return { groupFor, groupLine };
}

/**
 * How things are grouped in this app: automatically (on unless switched off in Settings) and with
 * the word meanings once they have loaded. Set by the app; read wherever a thing is filed.
 */
let settings: { readonly automatic: boolean; readonly meaning?: Meaning } = { automatic: true };

export function configureGrouping(next: { readonly automatic?: boolean; readonly meaning?: Meaning }): void {
    settings = { ...settings, ...next };
}

export function groupingSettings(): { readonly automatic: boolean; readonly meaning?: Meaning } {
    return settings;
}

let last: { readonly key: string; readonly meaning: Meaning | undefined; readonly made: Grouper } | undefined;

/**
 * The groups for things written together, from your things as they are kept: undefined for a thing
 * no group fits, or for every thing when grouping is switched off. Your things in Miscellaneous
 * are no example of a group: that is where things wait to be sorted.
 */
export function groupsFor(names: readonly string[], kept: readonly { readonly name: string; readonly category?: string }[]): readonly (GroupGuess | undefined)[] {
    if (!settings.automatic) return names.map(() => undefined);
    const library = kept.flatMap((item) => {
        const group = item.category?.trim() ?? "";
        return group && group.toLowerCase() !== "miscellaneous" ? [{ name: item.name, group }] : [];
    });
    const key = library.map((example) => `${example.name}\u0000${example.group}`).join("\u0001");
    const made = last && last.key === key && last.meaning === settings.meaning ? last.made : grouper({ library, ...(settings.meaning ? { meaning: settings.meaning } : {}) });
    last = { key, meaning: settings.meaning, made };
    return made.groupLine(names);
}

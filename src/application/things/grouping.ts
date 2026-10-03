import { memo } from "../foundation";
import { STARTER_GROUPS } from "./starter-groups";
import type { Meaning } from "../language/meaning";
import { slipDistance, soundKey, stem } from "../language/words";
import { grammarOf } from "../language/vocabulary";

/**
 * Which group a thing belongs in, when nobody said: "soap" in Toiletries, "theplas" in Food & snacks.
 * Not a list of words to look up: each group is given by its things, and a new thing joins the
 * group whose things it is nearest, by spelling or by meaning (the word meanings, see
 * language/meaning.ts).
 *
 * - **Your groups first.** The things you have filed are the examples, under your names for the
 *   groups: someone who keeps a "Kitchen" group gets the plate in it, and someone whose
 *   toothbrush is in "Bathroom" gets the soap there, not in the starter "Toiletries".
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

/** Example things for the groups a new list starts with. */
const STARTER = STARTER_GROUPS;

/** How near (0 to 1) a thing must be to a group's things to be placed there at all, and to be filed without a "?". */
const GROUP_NEAR = 0.65;
const GROUP_SURE = 0.85;
/** Meaning is blunter than spelling: placed by meaning alone, a thing must be nearer still. */
const GROUP_NEAR_IN_MEANING = 0.8;
/** How much nearer the best group must be than the next to be sure. */
const GROUP_MARGIN = 0.1;
/** How much of its neighbours (the two each side) must agree to place a thing nothing else places. */
const LINE_SHARE = 2 / 3;
const NEIGHBOURS = 2;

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
    // Your groups stand in for the starter groups they match: if most of your "Bathroom" would have been
    // "Toiletries", then Toiletries' examples are Bathroom's too, and Toiletries isn't offered.
    const yours = new Map<string, string[][]>();
    for (const { name, group } of library) {
        const words = wordsOf(name);
        if (words.length && group.trim()) yours.set(group, [...(yours.get(group) ?? []), words]);
    }
    const starter = STARTER.map(([group, examples]) => [group, examples.map(wordsOf)] as const);
    // Every word of every example, its stem and sound worked out once: a word is compared with each of them once, not once per example.
    const vocabulary = [...new Set([...[...yours.values()].flat(2), ...starter.flatMap(([, examples]) => examples.flat())])].map((word) => {
        const root = stem(word);
        return { word, root, sound: soundKey(root) };
    });
    /**
     * How near a word is to each word of the examples: the same word 1, its plural 0.98; a slip of it
     * (letters missing, extra or swapped, counted on the stems: "ladoos" and "laddoo"), or the same sound
     * by the phonetic key the names use ("khajur", "khajoor"), 0.95; a word cut short of a long one
     * ("medicin") 0.9; else, when asked, the nearness of their meanings. Only the words it is near at all
     * are kept; nearness is the same both ways.
     */
    const nearTo = memo<string, ReadonlyMap<string, number>>(5000);
    const nearness = (a: string, byMeaning: boolean): ReadonlyMap<string, number> => nearTo(`${byMeaning ? "m" : "s"}|${a}`, () => {
        const x = stem(a);
        const sound = x.length >= 4 ? soundKey(x) : undefined;
        // A word with no meaning of its own (one still being typed, "toothpa") is near nothing by meaning.
        const meant = meaning && byMeaning && (meaning.has(a) || meaning.has(x)) ? meaning : undefined;
        const found = new Map<string, number>();
        for (const { word: b, root: y, sound: other } of vocabulary) {
            const most = Math.min(slipsAllowed(x), slipsAllowed(y));
            const score = a === b ? 1
                // The same word, but as plural or singular: a little less, so "glass" is the glass, not the glasses.
                : x === y ? 0.98
                : most && slipDistance(x, y, most) <= most ? 0.95
                : sound !== undefined && y.length >= 4 && sound === other ? 0.95
                : Math.min(x.length, y.length) >= 6 && (x.startsWith(y) || y.startsWith(x)) ? 0.9
                : meant ? Math.max(0, meant.similarity(a, b), meant.similarity(x, y)) : 0;
            if (score > 0) found.set(b, score);
        }
        return found;
    });
    /**
     * How near a name is to an example's name, as wholes: each word of one matched to its nearest in the
     * other, both ways, averaged (an F-measure). "laundry bag" and "sleeping bag" share a word but not a meaning.
     */
    const near = (a: readonly string[], b: readonly string[], byMeaning = false): number => {
        if (!a.length || !b.length) return 0;
        // A word written with a space inside ("tooth paste") is that word.
        if (a.length > 1 && b.length === 1 && a.join("") === b[0]) return 1;
        if (b.length > 1 && a.length === 1 && b.join("") === a[0]) return 1;
        const tables = a.map((word) => nearness(word, byMeaning));
        const one = tables.reduce((sum, table) => sum + Math.max(...b.map((other) => table.get(other) ?? 0)), 0) / a.length;
        const other = b.reduce((sum, word) => sum + Math.max(...tables.map((table) => table.get(word) ?? 0)), 0) / b.length;
        return one + other > 0 ? (2 * one * other) / (one + other) : 0;
    };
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
    const remembered = memo<string, GroupGuess | undefined>(2000);
    const groupFor = (name: string): GroupGuess | undefined => remembered(name.toLowerCase(), () => {
        const words = wordsOf(name);
        let guess: GroupGuess | undefined;
        // Each group's nearness: its nearest thing, then its second nearest to break ties.
        const score = (byMeaning: boolean) => [...groups.entries()].map(([group, { examples, yours: own }]) => {
            let [top, next, mine] = [0, 0, 0];
            for (const thing of own) {
                const value = near(words, thing, byMeaning);
                mine = Math.max(mine, value);
                if (value > top) [top, next] = [value, top];
                else if (value > next) next = value;
            }
            for (const thing of examples) {
                const value = near(words, thing, byMeaning);
                if (value > top) [top, next] = [value, top];
                else if (value > next) next = value;
            }
            return { group, top, next, mine };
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
                // Placed by meaning alone, it is never sure: meaning is the blunter evidence, so it asks.
                guess = { group: first.group, sure: floor === NEAR && first.top >= SURE && margin >= MARGIN, by: "near" };
            }
        }
        return guess;
    });
    /**
     * A thing nothing places takes the group its neighbours agree on: things written together are
     * mostly written a kind at a time ("brush cheera soap"), even in a line that mixes kinds, so the
     * two before it and the two after it are asked, the nearer counting more, and two-thirds must agree;
     * with too few of them, the whole line.
     */
    const groupLine = (names: readonly string[]) => {
        const guesses = names.map(groupFor);
        return guesses.map((guess, index) => {
            if (guess) return guess;
            const votes = new Map<string, number>();
            let weight = 0;
            for (let offset = -NEIGHBOURS; offset <= NEIGHBOURS; offset += 1) {
                const other = offset ? guesses[index + offset] : undefined;
                if (!other) continue;
                const each = 1 / Math.abs(offset);
                weight += each;
                votes.set(other.group, (votes.get(other.group) ?? 0) + each);
            }
            const [top] = [...votes.entries()].sort((x, y) => y[1] - x[1]);
            if (top && weight >= 1.5 && top[1] >= LINE_SHARE * weight) return { group: top[0], sure: false, by: "line" as const };
            // Too few neighbours to say (the first or last thing): the whole line, if two-thirds of it agree.
            const others = guesses.filter((other, at) => at !== index && other);
            const count = new Map<string, number>();
            for (const other of others) if (other) count.set(other.group, (count.get(other.group) ?? 0) + 1);
            const [most] = [...count.entries()].sort((x, y) => y[1] - x[1]);
            return most && others.length >= 2 && most[1] >= LINE_SHARE * others.length ? { group: most[0], sure: false, by: "line" as const } : undefined;
        });
    };
    return { groupFor, groupLine };
}

/**
 * How things are grouped in this app: automatically, unless switched off in Settings, and with the
 * word meanings once they have loaded. One is made as the app starts and handed to whatever files a
 * thing (the packing services, the + bar's preview), so the choice is never a hidden global.
 */
export class ThingGrouping {
    private automaticChoice = true;
    private meaning: Meaning | undefined;
    /** The grouper for your things as they are kept, made again only when they or the meanings change. */
    private made = memo<string, Grouper>(1);
    /** Your things as last given, and their grouper: the + bar gives the same list at every keystroke. */
    private last: { readonly kept: readonly unknown[]; readonly made: Grouper } | undefined;

    configure(next: { readonly automatic?: boolean; readonly meaning?: Meaning }): void {
        if (next.automatic !== undefined) this.automaticChoice = next.automatic;
        if (next.meaning && next.meaning !== this.meaning) { this.meaning = next.meaning; this.made = memo(1); this.last = undefined; }
    }

    /** Whether things are grouped for you. */
    get automatic(): boolean {
        return this.automaticChoice;
    }

    /**
     * The groups for things written together, from your things as they are kept: undefined for a thing
     * no group fits, or for every thing when grouping is switched off. Your things in Miscellaneous
     * are no example of a group: that is where things wait to be sorted.
     */
    groupsFor(names: readonly string[], kept: readonly { readonly name: string; readonly category?: string }[]): readonly (GroupGuess | undefined)[] {
        if (!this.automaticChoice) return names.map(() => undefined);
        if (this.last?.kept === kept) return this.last.made.groupLine(names);
        const library = kept.flatMap((item) => {
            const group = item.category?.trim() ?? "";
            return group && group.toLowerCase() !== "miscellaneous" ? [{ name: item.name, group }] : [];
        });
        const key = library.map((example) => `${example.name}\u0000${example.group}`).join("\u0001");
        const made = this.made(key, () => grouper({ library, ...(this.meaning ? { meaning: this.meaning } : {}) }));
        this.last = { kept, made };
        return made.groupLine(names);
    }
}

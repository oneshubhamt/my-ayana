import { STARTER_GROUPS } from "./starter-groups";
import { stem } from "../language/words";
import { grammarOf } from "../language/vocabulary";

/**
 * Where one thing ends and the next begins, in a run of things written without commas, as quick
 * typing and dictation leave them: "toothbrush toothpaste phone charger 3 shirts socks belt".
 *
 * The run is cut the cheapest way, by the same shortest path as the lattice: a thing the reader
 * knows by name (one of yours, or one of the starter groups' things) costs least, so "phone
 * charger" stays whole; a describing word joins the known thing after it ("steel tiffin", "woollen
 * cap") unless it is a thing itself ("laptop mouse" is two); two words nobody knows stay two
 * things, each its own guess. A count begins a thing and counts it ("3 shirts", "two towels",
 * "2 pairs of jeans"); "and", "a", "my", "the" and fillers stand between things.
 */

export interface ItemKnowledge {
    /** Whether a name, as words, is one the reader knows: one of yours, or a starter group's. */
    knows(words: readonly string[]): boolean;
}

const key = (words: readonly string[]) => words.map(stem).join(" ");
const STARTER_NAMES = new Set(STARTER_GROUPS.flatMap(([, examples]) => examples.map((example) => key(example.toLowerCase().split(/[^\p{L}]+/u).filter(Boolean)))));

export function itemKnowledge(yours: readonly string[] = []): ItemKnowledge {
    const names = new Set(yours.map((name) => key(name.toLowerCase().split(/[^\p{L}]+/u).filter(Boolean))));
    return { knows: (words) => { const k = key(words); return STARTER_NAMES.has(k) || names.has(k); } };
}

const NUMBER_WORDS: Readonly<Record<string, number>> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, a: 1, an: 1 };
/** Words that measure a thing rather than name it: "2 pairs of jeans" is 2 jeans. */
const MEASURES = /^(?:pairs?|sets?|packets?|pieces?|pcs)$/;

/** What each cut costs: a known thing, a describing word on a known thing, a word nobody knows. */
export const SPLIT_COSTS = { known: 0.5, describing: 0.5, describingThing: 0.6, unknown: 1, unknownMore: 0.5 };

export interface SplitThing {
    readonly name: string;
    readonly quantity?: number;
}

/**
 * The things in a run of words, in order; undefined when the run is one thing (nothing to split).
 * `words` are the line's words as written, the little words and fillers still in.
 */
export function splitThings(words: readonly string[], knowledge: ItemKnowledge, COST: typeof SPLIT_COSTS = SPLIT_COSTS): SplitThing[] | undefined {
    // Cut the run into stretches at the little words; a count starts a stretch and counts it.
    const stretches: { words: string[]; quantity?: number }[] = [];
    let current: { words: string[]; quantity?: number } = { words: [] };
    const close = () => { if (current.words.length) stretches.push(current); current = { words: [] }; };
    for (let at = 0; at < words.length; at += 1) {
        const written = words[at] ?? "";
        const lower = written.toLowerCase();
        const count = /^\d{1,3}$/.test(lower) ? Number(lower) : /^x\d{1,3}$/.test(lower) ? undefined : NUMBER_WORDS[lower];
        const roles = grammarOf(lower);
        if (count !== undefined && words[at + 1] && !grammarOf((words[at + 1] ?? "").toLowerCase()).length) {
            close();
            if (lower !== "a" && lower !== "an") current.quantity = count;
            continue;
        }
        // "socks x4": a count after the thing.
        const after = /^x(\d{1,3})$/.exec(lower);
        if (after?.[1]) { current.quantity = Number(after[1]); close(); continue; }
        if (MEASURES.test(lower) && words[at + 1]?.toLowerCase() === "of") { at += 1; continue; }
        // Little words stand between things; words for anything ("puja items", "baby stuff") are part of one.
        if (roles.length && lower !== "of" && !roles.every((role) => role === "general")) { close(); continue; }
        current.words.push(written);
    }
    close();
    // Within each stretch, the cheapest cut into things of one to three words.
    const things: SplitThing[] = [];
    for (const stretch of stretches) {
        const lower = stretch.words.map((word) => word.toLowerCase());
        const n = lower.length;
        const best: { cost: number; from: number }[] = [{ cost: 0, from: -1 }];
        for (let end = 1; end <= n; end += 1) {
            best[end] = { cost: Infinity, from: -1 };
            for (let start = Math.max(0, end - 3); start < end; start += 1) {
                const phrase = lower.slice(start, end);
                const head = phrase.slice(-1);
                const cost = knowledge.knows(phrase) ? COST.known
                    : phrase.length === 1 ? COST.unknown
                    // A describing word (or two) before a thing the reader knows: "steel tiffin", "woollen cap".
                    : knowledge.knows(head) ? COST.known + phrase.slice(0, -1).reduce((sum, word) => sum + (knowledge.knows([word]) ? COST.describingThing : COST.describing), 0)
                    : COST.unknown + COST.unknownMore * (phrase.length - 1);
                const total = (best[start]?.cost ?? Infinity) + cost;
                if (total < (best[end]?.cost ?? Infinity)) best[end] = { cost: total, from: start };
            }
        }
        const cuts: [number, number][] = [];
        for (let end = n; end > 0; end = best[end]?.from ?? 0) cuts.unshift([best[end]?.from ?? 0, end]);
        cuts.forEach(([start, end], index) => {
            const name = stretch.words.slice(start, end).join(" ");
            // The count belongs to the stretch's first thing: "3 shirts socks" is 3 shirts and socks.
            things.push({ name, ...(index === 0 && stretch.quantity !== undefined && stretch.quantity > 1 ? { quantity: stretch.quantity } : {}) });
        });
    }
    return things.length >= 2 ? things : undefined;
}

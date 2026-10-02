import type { Act, ActVerb } from "../act";
import { MOST_CANDIDATES } from "../services/act";
import { DECISION } from "./costs";
import { baseOf, formsOf } from "./forms";
import { uncertainty } from "./rank";
import { contentWords, hitChances, stem, type KeptKind, type MatchLevel, type RecordHit, type RecordsIndex } from "./records";

/**
 * Which of your records an act means, found by the records index: the act's words matched to the
 * records an act of that verb can change. Entropy over the matches decides how many to offer: when
 * one match holds nearly all the probability it is the guess, with its before → after; when they
 * are spread, the bar lists them to pick from rather than choose (PARSER.md, "How sure is the bar").
 */

const KINDS: Readonly<Record<ActVerb, readonly KeptKind[]>> = {
    pack: ["thing"], unpack: ["thing"], rename: ["thing"], quantity: ["thing"], move: ["thing", "plan", "task"],
    amount: ["expense", "payable"], done: ["task", "prep", "plan"], cancel: ["plan", "task", "prep"], met: ["person"], paid: ["payable"],
    remove: ["thing", "expense", "payable", "plan", "task", "prep"],
};

export interface Targets {
    /** Record ids, likeliest first: one is the guess; several, a list to pick from; none, no record of yours fits. */
    readonly ids: readonly string[];
    readonly level?: MatchLevel;
}

/** One record, or the few that share the probability: within a fifth of the likeliest, at most a short list. */
export function chooseTargets(hits: readonly RecordHit[]): Targets {
    const top = hits.slice(0, 12);
    const [first] = top;
    if (!first) return { ids: [] };
    const chances = hitChances(top, DECISION.temperature);
    if (uncertainty(chances, MOST_CANDIDATES) < DECISION.pickBits) return { ids: [first.record.id], level: first.level };
    const best = chances[0] ?? 1;
    return { ids: top.filter((_, index) => (chances[index] ?? 0) >= best / 5).slice(0, MOST_CANDIDATES).map((hit) => hit.record.id), level: first.level };
}

/** The records an act names. "move" to a time means a plan or a to-do; to a group, a thing. */
export function actTargets(act: Act, index: RecordsIndex): Targets {
    const kinds = act.verb === "move" ? (act.when ? ["plan", "task"] as const : ["thing"] as const) : KINDS[act.verb];
    return chooseTargets(index.find([act.target], kinds));
}

/**
 * A to-do's own verb, in the past, with its other words: "called the bank" is "Call the bank"
 * done, "insurance renewed" is "Renew insurance" done. Any verb, so long as the to-do begins with it.
 */
export function doneByItsVerb(text: string, index: RecordsIndex): { readonly act: Act; readonly targets: Targets } | undefined {
    const words = text.toLowerCase().split(/[^\p{L}\p{N}'’]+/u).filter(Boolean);
    for (const [at, word] of words.entries()) {
        if (!formsOf(word).includes("past")) continue;
        const bases = baseOf(word);
        if (!bases.length) continue;
        const rest = contentWords(words.filter((_, other) => other !== at).join(" "));
        if (!rest.length) continue;
        const hits = index.find(rest, ["task", "prep"]).filter((hit) => bases.includes(stem(hit.record.name.split(/\s+/)[0] ?? "")));
        const targets = chooseTargets(hits);
        const first = hits[0];
        if (first && targets.ids.length) return { act: { verb: "done", target: first.record.name.toLowerCase() }, targets };
    }
    return undefined;
}

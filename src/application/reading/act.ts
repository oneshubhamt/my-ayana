/**
 * Acting on what you already have, from the "+" bar: "packed charger", "taxi was 500",
 * "remove sunscreen", "met Ravi", "paid the homestay", "move dinner to 9pm".
 *
 * An act is recognised from an explicit verb, and the words it acts on are kept as a target
 * (`parseAct`, knowing nothing of your records). The records it names are found by the records
 * index (`actTargets`): one match is the guess, with what it will change; several are offered to
 * pick from; none, and the line reads exactly as before.
 */
import { DECISION } from "../lattice/costs";
import { uncertainty } from "../lattice/rank";
import { baseOf, formsOf } from "../language/forms";
import { whenIn } from "../language/time";
import { CURRENCY_NAMES, CURRENCY_SIGNS } from "../language/vocabulary";
import { contentWords, stem } from "../language/words";
import { hitChances, type KeptKind, type MatchLevel, type RecordHit, type RecordsIndex } from "../records/records";
import type { TripItemState } from "../../domain";
import { opensAsQuestion } from "./ask";
import type { CaptureContext } from "./intent";

export type ActVerb = "pack" | "unpack" | "remove" | "rename" | "quantity" | "move" | "amount" | "done" | "cancel" | "met" | "paid";

export interface Act {
    readonly verb: ActVerb;
    /** The words naming what to act on: "charger", "the taxi". */
    readonly target: string;
    /** rename: the new name; move: a group to move a thing into. */
    readonly to?: string;
    /** amount: the right amount; quantity: how many. */
    readonly amount?: number;
    /** move: a new day and/or time for a plan or a to-do. */
    readonly when?: { readonly date?: string; readonly hour?: number; readonly minute?: number };
}

/** What an act will change on one record, shown as before → after in the bar before anything happens. */
export type ActChange =
    | { readonly kind: "state"; readonly from: TripItemState; readonly to: TripItemState }
    | { readonly kind: "remove" }
    | { readonly kind: "rename"; readonly to: string }
    | { readonly kind: "quantity"; readonly from: number; readonly to: number }
    | { readonly kind: "group"; readonly from: string; readonly to: string }
    | { readonly kind: "amount"; readonly from?: number; readonly to: number }
    | { readonly kind: "done" }
    | { readonly kind: "when"; readonly from: string; readonly to: string; readonly allDay: boolean }
    | { readonly kind: "met"; readonly plan: string }
    | { readonly kind: "paid"; readonly amount?: number };

export type ActRecord = "thing" | "expense" | "plan" | "task" | "prep" | "payable" | "person";

/** One record an act could mean, and what it would change. */
export interface ActCandidate {
    readonly revisions?: readonly { readonly id: string; readonly revision: import("../../domain/graph/clocks").Revision }[];
    readonly record: ActRecord;
    readonly id: string;
    readonly name: string;
    readonly change: ActChange;
    readonly currency: string;
}

const AMOUNT = String.raw`(?:${CURRENCY_SIGNS}|${CURRENCY_NAMES})?\s*(\d[\d,]*(?:\.\d{1,2})?)\s*(k)?\s*(?:₹|${CURRENCY_NAMES})?`;
const VERBS: ReadonlyArray<readonly [ActVerb, RegExp]> = [
    ["pack", /^packed\s+(.+)$|^(.+?)\s+(?:is\s+|are\s+)?packed$/i],
    ["unpack", /^unpack(?:ed)?\s+(.+)$|^(.+?)\s+(?:is\s+|are\s+)?unpacked$/i],
    ["remove", /^(?:remove|delete|take off)\s+(.+?)(?:\s+from\s+(?:the\s+|my\s+)?(?:list|things|plans|money|bag))?$/i],
    ["rename", /^rename\s+(.+?)\s+(?:to|as)\s+(.+)$/i],
    ["quantity", /^(?:make|set)\s+(.+?)\s+(?:to\s+)?(\d{1,3})$|^(\d{1,3})\s+(.+?),?\s+not\s+\d{1,3}$/i],
    ["move", /^(?:move|shift|push)\s+(.+?)\s+to\s+(.+)$/i],
    ["amount", new RegExp(String.raw`^(.+?)\s+(?:was|cost|costs|is|came to)\s+(?:actually\s+|only\s+)?${AMOUNT}(?:,?\s*not\s+.+)?$|^change\s+(.+?)\s+to\s+${AMOUNT}$`, "i")],
    ["done", /^(?:done|did|finished|completed)\s*[:\-]?\s+(.+)$|^(.+?)\s+(?:is\s+)?(?:done|finished|completed)$/i],
    ["cancel", /^(?:cancel|call off|scrap)\s+(.+)$|^(.+?)\s+(?:is\s+)?(?:cancelled|canceled|off)$/i],
    ["met", /^met\s+(.+)$/i],
    ["paid", new RegExp(String.raw`^paid\s+(?:for\s+)?(.+?)(?:\s+${AMOUNT})?$|^(.+?)\s+(?:is\s+)?paid$`, "i")],
];

/** "met Ana at the café", "met Ravi yesterday": only the names say who. */
const AFTER_NAMES = /\s+(?:at|in|near|from|by|for|on|over|yesterday|today|tonight|this|last)\b.*$|\s[-–—]\s.*$|,.*$/i;
const clean = (words: string) => words.toLowerCase().replace(/[’]/g, "'").replace(/^(?:the|my|our|a|an)\s+/, "").replace(/\s+/g, " ").trim();
const amountOf = (digits: string | undefined, thousands: string | undefined) => digits ? Number(digits.replace(/,/g, "")) * (thousands ? 1000 : 1) : undefined;

/** An act on something you have, read from its verb; undefined when the line names no act. */
export function parseAct(input: string, context: CaptureContext): Act | undefined {
    const text = input.trim().replace(/[.!]+$/, "");
    // A question is asked, never acted on: "what haven't I packed".
    if (opensAsQuestion(text)) return undefined;
    for (const [verb, pattern] of VERBS) {
        const match = pattern.exec(text);
        if (!match) continue;
        const act = actFrom(verb, match, context);
        if (act && act.target) return act;
    }
    return undefined;
}

function actFrom(verb: ActVerb, match: RegExpExecArray, context: CaptureContext): Act | undefined {
    switch (verb) {
        case "rename":
            return match[1] && match[2] ? { verb, target: clean(match[1]), to: match[2].trim() } : undefined;
        case "quantity": {
            const target = match[1] ?? match[4];
            const count = Number(match[2] ?? match[3]);
            return target && count > 0 ? { verb, target: clean(target), amount: count } : undefined;
        }
        case "move": {
            if (!match[1] || !match[2]) return undefined;
            const when = whenIn(match[2], context);
            // "move dinner to 9pm" is a new time; "move cables to electronics" a group.
            if (when && !when.rest && (when.date || when.hour !== undefined)) {
                return { verb, target: clean(match[1]), when: { ...(when.date ? { date: when.date } : {}), ...(when.hour !== undefined ? { hour: when.hour, minute: when.minute ?? 0 } : {}) } };
            }
            return { verb, target: clean(match[1]), to: match[2].trim() };
        }
        case "amount": {
            const target = match[1] ?? match[4];
            const amount = amountOf(match[2] ?? match[5], match[3] ?? match[6]);
            return target && amount ? { verb, target: clean(target), amount } : undefined;
        }
        case "paid": {
            const target = match[1] ?? match[4];
            const amount = amountOf(match[2], match[3]);
            return target ? { verb, target: clean(target), ...(amount ? { amount } : {}) } : undefined;
        }
        case "met":
            return match[1] ? { verb, target: clean(match[1].replace(AFTER_NAMES, "")) } : undefined;
        default: {
            const target = match[1] ?? match[2];
            return target ? { verb, target: clean(target) } : undefined;
        }
    }
}

// ---------------------------------------------------------------- the records an act names

/** More matches than this, and the bar asks for more words rather than a long list. */
export const MOST_CANDIDATES = 4;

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
function chooseTargets(hits: readonly RecordHit[]): Targets {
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

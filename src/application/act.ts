/**
 * Acting on what you already have, from the "+" bar: "packed charger", "taxi was 500",
 * "remove sunscreen", "met Ravi", "paid the homestay", "move dinner to 9pm".
 *
 * Reading is only half of it, and this half knows nothing of your records: an act is
 * recognised from an explicit verb, and the words it acts on are kept as a target. Finding
 * the record is the other half (`ActService`): one match is the guess, with what it will
 * change; several are offered to pick from; none, and the line reads exactly as before.
 */
import { whenIn } from "./language/time";
import type { CaptureContext } from "./reading/intent";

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

const AMOUNT = String.raw`(?:₹|rs\.?|\$|€|£|¥)?\s*(\d[\d,]*(?:\.\d{1,2})?)\s*(k)?\s*(?:₹|rs\.?|rupees|dollars|euros)?`;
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

const QUESTION = /^(?:how|what|what's|whats|when|where|who|which|any|anything)\b|\?$/i;
/** "met Ana at the café", "met Ravi yesterday": only the names say who. */
const AFTER_NAMES = /\s+(?:at|in|near|from|by|for|on|over|yesterday|today|tonight|this|last)\b.*$|\s[-–—]\s.*$|,.*$/i;
const clean = (words: string) => words.toLowerCase().replace(/[’]/g, "'").replace(/^(?:the|my|our|a|an)\s+/, "").replace(/\s+/g, " ").trim();
const amountOf = (digits: string | undefined, thousands: string | undefined) => digits ? Number(digits.replace(/,/g, "")) * (thousands ? 1000 : 1) : undefined;

/** An act on something you have, read from its verb; undefined when the line names no act. */
export function parseAct(input: string, context: CaptureContext): Act | undefined {
    const text = input.trim().replace(/[.!]+$/, "");
    // A question is asked, never acted on: "what haven't I packed".
    if (QUESTION.test(text)) return undefined;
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

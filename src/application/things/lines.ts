import { guessItemCategory } from "../item-knowledge";
import { sentence, tidy } from "../language/text";

/**
 * Things written the way a packing list is written by hand: "3 pajamas", "socks x4", "trimmer
 * charger?", "cream (for the eyes)", "buy sunscreen", a line of them after a group heading
 * ("Toiletries: paste, razor?"), and a whole list, one group a line.
 */

export interface ThingLine {
    readonly name: string;
    readonly quantity?: number;
    readonly maybe?: boolean;
    readonly note?: string;
    readonly category?: string;
    /** Still to buy, borrow or find: "buy sunscreen", "adapter (to buy)". */
    readonly toGet?: boolean;
}

/** "buy sunscreen", "get a hat": a belonging still to get. */
export const TO_GET_PREFIX = /^(?:buy|get|borrow)\s+(?:a\s+|an\s+|some\s+|new\s+)?/i;
const TO_GET_NOTE = /^(?:to\s+)?(?:buy|get|borrow|find)$/i;

/** One written thing: "3 pajamas", "socks x4", "trimmer charger?", "cream (for the eyes)". */
export function thingFrom(raw: string): ThingLine | undefined {
    let text = tidy(raw.replace(/^(?:pack|bring|take|carry|don'?t forget)\s+(?:my\s+|the\s+)?/i, ""));
    const getPrefix = TO_GET_PREFIX.exec(text);
    if (getPrefix) text = tidy(text.slice(getPrefix[0].length));
    const maybe = /\?+$/.test(text);
    text = tidy(text.replace(/\?+$/, ""));
    const noteMatch = /^(.*?)\s*\(([^)]+)\)\s*$/.exec(text);
    const noteText = noteMatch?.[2] && !/^\d{1,3}$/.test(noteMatch[2].trim()) ? tidy(noteMatch[2]) : undefined;
    if (noteText !== undefined && noteMatch?.[1]) text = tidy(noteMatch[1]);
    const toGet = Boolean(getPrefix) || (noteText !== undefined && TO_GET_NOTE.test(noteText));
    const leading = /^(\d{1,3})\s*x?\s+(.+)$/i.exec(text);
    const trailing = leading ? null : /^(.+?)\s*(?:x\s*(\d{1,3})|\((\d{1,3})\))$/i.exec(text);
    const quantity = Number(leading?.[1] ?? trailing?.[2] ?? trailing?.[3] ?? 1);
    const name = sentence(leading?.[2] ?? trailing?.[1] ?? text);
    if (!name) return undefined;
    const category = guessItemCategory(name);
    return {
        name,
        ...(quantity > 1 ? { quantity } : {}),
        ...(maybe ? { maybe: true } : {}),
        ...(noteText && !TO_GET_NOTE.test(noteText) ? { note: noteText } : {}),
        ...(category ? { category } : {}),
        ...(toGet ? { toGet: true } : {}),
    };
}

// "Clothes - 3 pajamas, socks" or "Clothes: …": a heading, then the things.
export const GROUP_HEADING = /^([^,:\d][^,:]{0,38}?)\s*(?::|\s[-–—]\s)\s*(.+)$/;
export const LIST_SEPARATORS = /\s*[,;]\s*|\s+[-–—]\s+/;

/** Splits a run of things on commas and spaced dashes, but never inside "(a note, like this)". */
function splitList(body: string): string[] {
    const parts: string[] = [];
    let depth = 0;
    let start = 0;
    for (let index = 0; index < body.length; index += 1) {
        const char = body[index];
        if (char === "(") depth += 1;
        else if (char === ")") depth = Math.max(0, depth - 1);
        if (depth > 0) continue;
        const rest = body.slice(index);
        const separator = /^(?:\s*[,;]\s*|\s+[-–—]\s+)/.exec(rest);
        if (separator && (char === "," || char === ";" || /\s/.test(char ?? ""))) {
            parts.push(body.slice(start, index));
            index += separator[0].length - 1;
            start = index + 1;
        }
    }
    parts.push(body.slice(start));
    return parts;
}

/** Reads a written line of things, the way a packing list is written by hand. */
export function parseThingsLine(input: string): { readonly group?: string; readonly items: ThingLine[] } | undefined {
    const text = tidy(input);
    const heading = GROUP_HEADING.exec(text);
    const group = heading?.[1] && heading[2] ? sentence(heading[1]) : undefined;
    const body = heading?.[2] && group ? heading[2] : text;
    const items = splitList(body).map(thingFrom).filter((item): item is ThingLine => item !== undefined);
    if (!items.length || (!group && items.length < 2)) return undefined;
    return { ...(group ? { group } : {}), items };
}

/** One line of a written-out list: an optional group heading, then its things. */
export interface ListLine {
    readonly group?: string;
    readonly items: readonly ThingLine[];
}

/**
 * Reads a whole written list, one group per line, the way it's kept in a notes app:
 *
 *   Clothing: 3 t-shirts, socks, jacket?
 *   Toiletries - toothbrush, buy sunscreen, cream (for the eyes)
 *
 * A line without a heading is a run of things that keep their usual groups.
 */
export function parseList(text: string): ListLine[] {
    return text.split(/\r?\n/).flatMap((raw): ListLine[] => {
        const line = tidy(raw.replace(/^\s*[-*•]\s+/, ""));
        if (!line) return [];
        const heading = GROUP_HEADING.exec(line);
        const group = heading?.[1] && heading[2] ? sentence(heading[1]) : undefined;
        const body = group && heading?.[2] ? heading[2] : line;
        const items = splitList(body).map(thingFrom).filter((item): item is ThingLine => item !== undefined);
        return items.length ? [{ ...(group ? { group } : {}), items }] : [];
    });
}

/** One thing, written the way `parseList` reads it back: "buy 3 socks (wool)?". */
export function writeThing(thing: { readonly name: string; readonly quantity?: number; readonly maybe?: boolean; readonly note?: string; readonly toGet?: boolean }): string {
    return [
        thing.toGet ? "buy " : "",
        thing.quantity && thing.quantity > 1 ? `${thing.quantity} ` : "",
        thing.name,
        thing.note ? ` (${thing.note.replace(/[()]/g, "")})` : "",
        thing.maybe ? "?" : "",
    ].join("");
}


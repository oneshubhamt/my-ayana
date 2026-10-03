import { formsOf, verbSlipOf } from "../language/forms";
import { fixSlips } from "../language/time";
import { AM_PM, grammarOf, NUMBER_WORDS, rolesOf, WHEN_START } from "../language/vocabulary";
import { itemKnowledge } from "../things/runs";
import type { Token } from "./tokens";

/**
 * Whether a line lists things, by its shape: written as a list, a line of names only, or a line that
 * says what follows is to pack ("I need to pack …", "we need blankets, pillows …"), the clause that
 * introduces the list being part of it.
 */

/** The starter groups' things, by name: what a run of names may begin with. */
const STARTER_ITEMS = itemKnowledge();

/**
 * Whether the line is written as a list: separated by commas, semicolons, spaced dashes or a
 * heading's colon, each part short (the words in brackets aside), with no money or clock time.
 */
function writtenAsList(tokens: readonly Token[]): boolean {
    const parts: number[] = [0];
    let depth = 0;
    let separators = 0;
    let starts = true;
    for (const [index, token] of tokens.entries()) {
        if (token.text === "(") depth += 1;
        else if (token.text === ")") depth = Math.max(0, depth - 1);
        // "a, b and c": the last "and" of a list with commas parts it too.
        else if (depth === 0 && ((token.mark && /^(?:,|;|:|\s-\s|–|—)$/.test(token.text)) || (separators > 0 && /^(?:and|&)$/.test(token.lower)))) { parts.push(0); separators += 1; starts = true; continue; }
        else if (depth === 0 && !token.mark) {
            parts[parts.length - 1] = (parts[parts.length - 1] ?? 0) + 1;
            // A part that starts with a verb is a to-do ("call bank, renew insurance"); one that ends in a sum is spending ("taxi 300, lunch 450").
            if (starts && formsOf(token.lower).includes("base")) return false;
            if (/^\d{2,}$/.test(token.text) && !tokens[index + 1]?.lower.match(/^[a-z]/)) return false;
            // So is one led by the app's words for money, or holding a sum no count of things reaches ("Spend 4000 on travel, especially taxis").
            if (starts && rolesOf(token.lower).some((role) => role === "spent" || role === "pay" || role === "bought" || role === "budget")) return false;
            if (/^\d{3,}$/.test(token.text.replace(/,/g, ""))) return false;
            starts = false;
        }
        if (/^[₹$€£¥]|\d[:.]\d\d|\d\s*[ap]m$/i.test(token.text)) return false;
    }
    return separators > 0 && parts.filter((count) => count > 0).length >= 2 && parts.every((count) => count <= 6);
}

/**
 * A line of noun phrases only: no verb, no subject, no helper, no question, no negation, no day or
 * time ("Trainers for the fort walks and my good sandals"). Such a line names things.
 */
function onlyNames(tokens: readonly Token[]): boolean {
    const content = tokens.filter((token) => !token.mark);
    if (content.length < 2) return false;
    return content.every((token, at) => {
        const roles = grammarOf(token.lower);
        const next = content[at + 1];
        const named = next && !grammarOf(next.lower).length && !/^\d/.test(next.text);
        if (roles.some((role) => role === "subject" || role === "helper" || role === "question" || role === "negation")) return false;
        // A count before a thing ("3 shirts", "three towels") counts it.
        if ((/^\d{1,2}$/.test(token.text) || NUMBER_WORDS[token.lower] !== undefined) && named) return true;
        // The app's own nouns (a passport, a lunch box) name things; its verbs don't.
        // A packing word inside a run, before a thing, names one ("carry bag", "travel pack").
        if (rolesOf(token.lower).some((role) => role !== "document" && role !== "meal" && !(role === "pack" && at > 0 && named))) return false;
        // An -ing word names an activity as readily as it does one ("parking", "sightseeing"): it doesn't make a sentence.
        // Nor does a verb's form after the first word ("luggage lock", "extension board"), or before a thing it
        // describes ("roasted chana", "dried mango"): there it is a noun or a describing word.
        const forms = formsOf(token.lower).filter((form) => form !== "gerund");
        // First, a verb's form names a thing when it begins a thing's name the reader knows ("travel pillow", "watch strap").
        const naming = at === 0 && next !== undefined && STARTER_ITEMS.knows([token.lower, next.lower]);
        if (forms.length && !naming && !(at > 0 && forms.every((form) => form === "base")) && !(named && forms.every((form) => form === "past"))) return false;
        // "socks x4": a count after the thing.
        if (/^x\d{1,3}$/i.test(token.text) && at > 0) return true;
        if (/\d/.test(token.text) || (at === 0 && verbSlipOf(token.lower))) return false;
        // A word of grammar is no name, and no day misspelt either ("the" is no "tue").
        if (roles.length) return true;
        // A day or a time, written whole, short, or with a slip ("fri", "firday", "tomorow"), or a number in words, is no name of a thing.
        if (WHEN_START.has(token.lower) || fixSlips(token.lower) !== token.lower || NUMBER_WORDS[token.lower] !== undefined || AM_PM.test(token.lower)) return false;
        return !/^(?:sunrise|sunset|dawn|dusk|tmrw|tomorow|tommorow)$/.test(token.lower);
    }) && !/^(?:the|my|our|your|his|her|their)$/.test(content[1]?.lower ?? "");
}

/**
 * Whether the line lists things, and the clause that introduces its list, if it has one: those
 * words belong to the list, not to the things.
 */
export function listing(tokens: readonly Token[]): { readonly listed: boolean; readonly opening?: { readonly from: number; readonly to: number } } {
    const n = tokens.length;
    // A line that says what follows is to pack ("pack my sunglasses and the beach towel"): its words are things.
    const firstWord = tokens.findIndex((token) => !token.mark && !grammarOf(token.lower).every((role) => role === "filler") || (!token.mark && !grammarOf(token.lower).length));
    // Dictation puts a clause before a list: "I need to pack …", "we should carry …", "we need blankets, …".
    // Past a subject and its helpers, the app's word for packing, or a run of names, lists things all the same.
    const packsAt = (from: number) => from >= 0 && [1, 2, 3].some((length) => rolesOf(tokens.slice(from, from + length).map((token) => token.lower).join(" ")).includes("pack"));
    let opening = Math.max(firstWord, 0);
    // And a short word of where or when for the whole line before it ("for the trip, I will carry …").
    const opens = (token: Token | undefined) => Boolean(token && (token.mark || grammarOf(token.lower).some((role) => role === "subject" || role === "helper" || role === "filler" || role === "preposition" || role === "determiner") || /^(?:trip|journey|holiday|vacation|stay|travel)$/.test(token.lower)));
    while (opening < n && opening - firstWord < 6 && opens(tokens[opening])) opening += 1;
    if (opening < n && !packsAt(opening) && !/^(?:need|want|have|got)$/.test(tokens[opening - 1]?.lower ?? "")) opening = Math.max(firstWord, 0);
    const introduced = opening > firstWord && firstWord >= 0;
    const packing = packsAt(firstWord) || (introduced && (packsAt(opening) || (tokens[opening - 1]?.lower === "to" ? false : packsAt(opening - 1))));
    // "we need blankets, pillows …": a helper of having or needing, without "to", before nothing but names.
    const needing = introduced && /^(?:need|want|have|got)$/.test(tokens[opening - 1]?.lower ?? "") && opening < n && onlyNames(tokens.slice(opening));
    const listed = writtenAsList(tokens) || packing || needing || onlyNames(tokens);
    return { listed, ...((packing || needing) && introduced ? { opening: { from: firstWord, to: opening } } : {}) };
}

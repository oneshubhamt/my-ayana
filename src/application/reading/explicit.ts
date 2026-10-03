import { COUNTS, KIND_NAMES, MARKERS } from "../language/vocabulary";
import { sentence, tidy } from "../language/text";
import type { CaptureContext, CaptureIntent, CaptureKind } from "./intent";
import { asBudget, asCheckIn, asDocument, asJourney, asVisit, captureAs, DOCUMENT_MARKER, DOCUMENT_WORD, NEW_JOURNEY, orElse, referenceIn } from "./kinds";

/**
 * A line that says what it is in the app's own words, which no reading overrules: a kind named
 * first ("note: …", "plan - …"), a new journey ("new trip Goa 12-18 oct"), a document with its
 * number ("passport no. Z1234567"), one of the journey's habits kept ("did yoga"), a place
 * visited, the budget, and a reminder asked for at the end ("…, remind me 30 min before").
 */

const escaped = (phrase: string) => phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const longestFirst = (phrases: readonly string[]) => [...phrases].sort((a, b) => b.length - a.length).map(escaped).join("|");
const PREFIX = new RegExp(String.raw`^(${longestFirst(Object.keys(KIND_NAMES))})\s*[:\-]\s*`, "i");
const MARKED = new RegExp(String.raw`^\s*(${longestFirst(Object.keys(MARKERS))})\b[\s,.:;-]+(\S.*)$`, "i");

/** A kind named first, "note: …", "plan - …": the kind, and the words after it. */
export function prefixed(text: string): { readonly kind: CaptureKind | "goal"; readonly rest: string } | undefined {
    const prefix = PREFIX.exec(text);
    const kind = prefix ? KIND_NAMES[prefix[1]?.toLowerCase() ?? ""] : undefined;
    return prefix && kind ? { kind, rest: tidy(text.slice(prefix[0].length)) } : undefined;
}

/** "Make a note, …", "note that …", "Reminder: …": the kind the app's own word first names, and the words after it. */
export function marked(text: string): { readonly kind: "note" | "task"; readonly rest: string } | undefined {
    const match = MARKED.exec(text);
    const kind = match?.[1] ? MARKERS[match[1].toLowerCase()] : undefined;
    return kind && match?.[2] ? { kind, rest: match[2] } : undefined;
}

/** The words after a kind named first, as that kind: a goal is an intention for the journey. */
export function asPrefixed({ kind, rest }: { readonly kind: CaptureKind | "goal"; readonly rest: string }, context: CaptureContext): CaptureIntent | undefined {
    if (!rest) return undefined;
    return kind === "goal" ? { kind: "rhythm", text: sentence(rest) } : captureAs(rest, kind, context);
}

/** A new kind said in its own words: a journey, a document with its number, a habit kept, a place visited, the budget. */
export function inOwnWords(text: string, context: CaptureContext): CaptureIntent | undefined {
    const journey = NEW_JOURNEY.exec(text);
    if (journey) return asJourney(journey[1] ?? "", context);
    if (DOCUMENT_WORD.test(text) && referenceIn(text) && DOCUMENT_MARKER.test(text)) return asDocument(text);
    return asCheckIn(text, context) ?? asVisit(text, context) ?? asBudget(text);
}

const REMIND = /\s*[,;]?\s*(?:and\s+)?remind me(?:\s+(\d{1,3}|an?|one|half an?)\s*(minutes?|mins?|m|hours?|hrs?|h))?(?:\s+(?:before|earlier|ahead))?\s*$/i;

/**
 * "dinner 8pm, remind me 30 min before": the line before the reminder, and how long before.
 * "remind me" is half an hour before; "remind me an hour before" is sixty minutes.
 */
export function reminderIn(text: string): { readonly head: string; readonly minutes: number } | undefined {
    const match = REMIND.exec(text);
    if (!match || match.index === 0) return undefined;
    const count = !match[1] || !match[2] ? undefined : /^half/i.test(match[1]) ? 0.5 : COUNTS[match[1].toLowerCase()] ?? Number(match[1]);
    return { head: text.slice(0, match.index), minutes: count === undefined ? 30 : Math.round(count * (/^h/i.test(match[2] ?? "") ? 60 : 1)) };
}

/** A reminder is read off a plan with a time: without one there is nothing to remind before. */
export function remindable(intent: CaptureIntent | undefined): boolean {
    return Boolean(intent?.hasTime && (intent.kind === "event" || (intent.kind === "person" && intent.expected)));
}

/**
 * A new kind the line may be, offered beside the guess rather than taking it, so lines keep the
 * meaning they had: "passport Z1234567" stays a thing, with the document offered; a stay over days
 * with no journey in view offers a new journey.
 */
export function newKindOffer(read: CaptureIntent, text: string, context: CaptureContext): CaptureIntent | undefined {
    if (read.kind !== "document" && DOCUMENT_WORD.test(text) && referenceIn(text)) return asDocument(text);
    if (context.noJourney && read.kind === "event" && read.until && read.when) return { kind: "journey", text: read.text, when: read.when.slice(0, 10), until: read.until };
    return undefined;
}

/** The guess, with a new kind it may be offered beside it when nothing else is. */
export function withNewKinds(read: CaptureIntent, text: string, context: CaptureContext): CaptureIntent {
    if (read.alternative) return read;
    const offer = newKindOffer(read, text, context);
    return offer ? orElse(read, offer) : read;
}

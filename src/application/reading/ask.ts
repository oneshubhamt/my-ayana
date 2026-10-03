/**
 * Questions and jumps typed into the "+" bar, read locally like everything else. The rule is
 * one sentence: a line asks only when it starts with a question word (how, what, who, when,
 * any…) or with open, go to or show. Anything else is something to keep, read as before.
 *
 *   "how much did I spend on food"   → what was spent, on that
 *   "how much did I spend in Goa"    → the same, about another journey
 *   "what's tomorrow"                → what's on that day
 *   "what's next"                    → the next thing
 *   "what's left to pack"            → what this moment still waits for
 *   "what do I still owe"            → money still to pay
 *   "what's to do"                   → open to-dos
 *   "who am I meeting"               → people expected
 *   "open Goa", "go to settings"     → somewhere to go
 *
 * Nothing is saved: the bar shows the answer, and Enter goes where it lives. The kinds are
 * always offered beneath, so any line can still be kept as anything.
 */
import { dayIn } from "../language/time";
import { ASKED_ABOUT, ASKED_NOISE, ASKED_OF_A_DAY, grammarOf, rolesOf } from "../language/vocabulary";
import type { CaptureContext } from "./intent";

/** A part of a journey, as on its page. */
export type JourneyPart = "days" | "company" | "money" | "things" | "rhythm" | "journal";
/** A page outside any one journey. */
export type AppPlace = "home" | "journeys" | "library" | "settings" | "inbox" | "people" | "documents" | "guide";

/** A question about one journey: the one named in it ("in Goa"), else the one in view. */
interface About { readonly tripId?: string }

export type Ask =
    | { readonly kind: "go"; readonly tripId?: string; readonly part?: JourneyPart; readonly place?: AppPlace }
    | ({ readonly kind: "spent"; readonly on?: string; readonly day?: string } & About)
    | ({ readonly kind: "day"; readonly date: string } & About)
    | ({ readonly kind: "next" | "left" | "owed" | "todo" | "meeting" } & About);

export interface AskContext extends CaptureContext {
    /** Journeys by name, for "open Goa" and "in Goa". */
    readonly journeys: readonly { readonly id: string; readonly name: string }[];
    /** A journey is in view, so "people" is its people rather than everyone's. */
    readonly inJourney: boolean;
}

const PARTS: Readonly<Record<string, JourneyPart>> = {
    days: "days", plans: "days", timeline: "days", schedule: "days", itinerary: "days", calendar: "days",
    people: "company", places: "company", "people and places": "company", "people & places": "company", company: "company",
    money: "money", spending: "money", expenses: "money", budget: "money",
    things: "things", packing: "things", "packing list": "things", bag: "things",
    rhythm: "rhythm", habits: "rhythm", intentions: "rhythm",
    journal: "journal", notes: "journal", diary: "journal",
};
const PLACES: Readonly<Record<string, AppPlace>> = {
    home: "home", journeys: "journeys", "all journeys": "journeys", trips: "journeys",
    "your things": "library", "my things": "library", library: "library",
    settings: "settings", inbox: "inbox", everyone: "people", documents: "documents", docs: "documents",
    guide: "guide", help: "guide", "how ayana works": "guide",
};

const GO = /^(?:open|go to|goto|go|show me|show|take me to|jump to|switch to)\s+(?:the\s+|my\s+)?(.+)$/i;
const ON = /\b(?:on|for)\s+(?:the\s+|my\s+)?([a-z][a-z &'-]*?)\s*$/i;
const NOISE = new RegExp(String.raw`\b(?:${ASKED_NOISE.join("|")})\b`, "gi");

export const normalize = (text: string) => text.toLowerCase().replace(/[’]/g, "'").replace(/[?!.]+$/, "").replace(/\s+/g, " ").trim();
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const wordsOf = (text: string) => text.split(/\s+/).map((word) => word.replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, "")).filter(Boolean);

/** Whether a line opens as a question does: a question word first ("what", "any"), or a question mark at the end. */
export function opensAsQuestion(text: string): boolean {
    const [first = ""] = wordsOf(normalize(text));
    return grammarOf(first).includes("question") || rolesOf(first).includes("ask") || /\?\s*$/.test(text);
}

/** A jump: open, go to or show, then a page, a journey, or a part of one. Undefined when the words name nowhere to go. */
export function jumpIn(input: string, context: AskContext): Ask | undefined {
    const go = GO.exec(normalize(input));
    return go?.[1] ? destination(go[1], context) : undefined;
}

/**
 * What a question asks, read once the line is known to be a question: by the app's own words in
 * it (money still to pay, what's left, to-dos, who is expected, what was spent, what's next), or
 * a day with nothing else asked of it ("what do we have tomorrow"). Undefined when it asks
 * nothing the app keeps ("what time is checkout"): then the line is kept, as a note most often.
 */
export function askedIn(input: string, context: AskContext): Ask | undefined {
    const { tripId, words } = journeyIn(normalize(input), context);
    const about = tripId ? { tripId } : {};
    const said = ` ${wordsOf(words).join(" ")} `;
    const has = (phrase: string) => said.includes(` ${phrase} `);
    const day = dayIn(words, context);
    for (const [topic, phrases] of ASKED_ABOUT) {
        if (!phrases.some(has)) continue;
        // Who is expected is asked with "who"; what comes next has no day of its own ("next friday" is a day).
        if (topic === "meeting" && !/^(?:who|who's|am i|are we)\b/.test(words)) continue;
        if (topic === "next" && day) continue;
        return topic === "spent" ? { ...spentAsk(words, context), ...about } : { kind: topic, ...about };
    }
    // A day, and nothing asked of it but what is on it.
    const rest = day ? wordsOf(day.rest) : undefined;
    return day && rest?.every((word) => grammarOf(word).length > 0 || ASKED_OF_A_DAY.includes(word)) ? { kind: "day", date: day.date, ...about } : undefined;
}

/** What was spent: on what ("on food"), on which day. */
export function spentAsk(text: string, context: AskContext): Extract<Ask, { kind: "spent" }> {
    const plain = text.replace(NOISE, " ").replace(/\s+/g, " ").trim();
    const day = dayIn(plain, context);
    const words = day?.rest ?? plain;
    const on = ON.exec(words)?.[1]?.trim();
    return { kind: "spent", ...(on ? { on } : {}), ...(day ? { day: day.date } : {}) };
}

/** A journey named after "in", "on", "for" or "during", longest names first. */
export function journeyIn(text: string, context: AskContext): { tripId?: string; words: string } {
    for (const journey of [...context.journeys].sort((a, b) => b.name.length - a.name.length)) {
        const name = normalize(journey.name);
        if (!name) continue;
        const named = new RegExp(String.raw`\s+(?:in|on|for|during|at)\s+(?:the\s+|my\s+)?${escape(name)}(?:\s+(?:trip|journey))?(?=\s|$)`, "i").exec(text);
        if (named) return { tripId: journey.id, words: `${text.slice(0, named.index)}${text.slice(named.index + named[0].length)}`.trim() };
    }
    return { words: text };
}

/** After open, go to or show: a page, a journey by name, or a part of one ("goa money"). */
function destination(words: string, context: AskContext): Ask | undefined {
    const part = PARTS[words];
    if (part === "company" && !context.inJourney && (words === "people" || words === "company")) return { kind: "go", place: "people" };
    if (part) return { kind: "go", part };
    const place = PLACES[words];
    if (place) return { kind: "go", place };
    for (const journey of [...context.journeys].sort((a, b) => b.name.length - a.name.length)) {
        const name = normalize(journey.name);
        if (!name || !(words === name || words.startsWith(`${name} `) || words.startsWith(`${name}'s `))) continue;
        const rest = words.slice(name.length).replace(/^'s/, "").trim();
        if (!rest) return { kind: "go", tripId: journey.id };
        const named = PARTS[rest];
        if (named) return { kind: "go", tripId: journey.id, part: named };
    }
    // The start of a name is enough: "open hampi" for "Hampi with Meera".
    const partial = context.journeys.find((journey) => normalize(journey.name).startsWith(words));
    return partial ? { kind: "go", tripId: partial.id } : undefined;
}

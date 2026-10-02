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
import { dayIn } from "./language/time";
import type { CaptureContext } from "./reading/intent";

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

/** The gate: how a line that asks begins. */
const ASKING = /^(?:how|what|what's|whats|when|where|who|who's|whos|which|any|anything|do|did|open|go|show|take me|jump|switch)\b/i;
const GO = /^(?:open|go to|goto|go|show me|show|take me to|jump to|switch to)\s+(?:the\s+|my\s+)?(.+)$/i;
const SPENT = /^(?:how much|what(?:'s|s| is| did| have)?|show me)\b.*\b(?:spen[dt]|spending|paid|cost)\b|^how much\s+(?:on|for)\b/i;
const FILLER = /\b(?:so far|in total|altogether|this (?:trip|journey)|on this (?:trip|journey)|here)\b/gi;
const ON = /\b(?:on|for)\s+(?:the\s+|my\s+)?([a-z][a-z &'-]*?)\s*$/i;
const DAY = /^(?:what(?:'s|s| is)?\s+(?:on\s+|happening\s+|planned\s+|up\s+|the plan\s+)?(?:for\s+)?|what am i doing\s+|what do i have\s+|anything\s+(?:on\s+|planned\s+)?(?:for\s+)?|show me\s+)(.+)$/i;
const NEXT = /^(?:what(?:'s|s| is)\s+(?:next|coming up)|what now)$/i;
const LEFT = /^what(?:'s|s| is)\s+(?:still\s+)?(?:left|remaining)(?:\s+to\s+(?:pack|get))?$|^what (?:haven't i|have i not|do i still need to|still needs to be) pack(?:ed)?$|^(?:anything|what(?:'s|s| is)?)\s+(?:still\s+)?(?:left\s+)?to pack$|^what(?:'s|s| is) not packed$/i;
const OWED = /^(?:what|how much)\s+(?:do|does|did)\s+(?:i|we)\s+(?:still\s+)?(?:owe|have to pay|need to pay)\b|^do (?:i|we) (?:still )?owe\b|^what(?:'s|s| is)\s+(?:still\s+)?(?:to pay|owed|unpaid|due)$|^who (?:do|does) (?:i|we) (?:still\s+)?(?:owe|have to pay)\b/i;
const TODO = /^what(?:'s|s| is)\s+(?:left\s+|still\s+)?to do$|^what do i (?:still\s+)?(?:have|need) to do\b|^any\s+to-?dos?$|^what(?:'s|s| is) overdue$/i;
const MEETING = /^who(?:'s|s| is| am i| are we| do i| will i)?\s+(?:meeting|seeing|expected|coming|meet|see)\b/i;

const normalize = (text: string) => text.toLowerCase().replace(/[’]/g, "'").replace(/[?!.]+$/, "").replace(/\s+/g, " ").trim();
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** What a question or jump in the + bar asks for; undefined when the line is something to keep. */
export function parseAsk(input: string, context: AskContext): Ask | undefined {
    const text = normalize(input);
    if (!ASKING.test(text)) return undefined;
    const go = GO.exec(text);
    if (go?.[1]) {
        const place = destination(go[1], context);
        if (place) return place;
    }
    // "in Goa", "for the Hampi trip": the journey asked about, then the question without it.
    const { tripId, words } = journeyIn(text, context);
    const about = tripId ? { tripId } : {};
    if (NEXT.test(words)) return { kind: "next", ...about };
    if (LEFT.test(words)) return { kind: "left", ...about };
    if (OWED.test(words)) return { kind: "owed", ...about };
    if (TODO.test(words)) return { kind: "todo", ...about };
    if (MEETING.test(words)) return { kind: "meeting", ...about };
    if (SPENT.test(words)) return { ...spentAsk(words, context), ...about };
    const asked = DAY.exec(words)?.[1];
    const day = asked ? dayIn(asked, context) : undefined;
    return day && !day.rest ? { kind: "day", date: day.date, ...about } : undefined;
}

function spentAsk(text: string, context: AskContext): Extract<Ask, { kind: "spent" }> {
    const plain = text.replace(FILLER, " ").replace(/\s+/g, " ").trim();
    const day = dayIn(plain, context);
    const words = day?.rest ?? plain;
    const on = ON.exec(words)?.[1]?.trim();
    return { kind: "spent", ...(on ? { on } : {}), ...(day ? { day: day.date } : {}) };
}

/** A journey named after "in", "on", "for" or "during", longest names first. */
function journeyIn(text: string, context: AskContext): { tripId?: string; words: string } {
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

/**
 * Questions and jumps typed into the "+" bar, read locally like everything else:
 *
 *   "how much did I spend on food"  → what was spent, on that
 *   "what's tomorrow", "friday"     → what's on that day
 *   "what's next"                   → the next thing
 *   "what's left to pack"           → what this moment still waits for
 *   "what do I still owe"           → money still to pay
 *   "what's to do"                  → open to-dos
 *   "who am I meeting"              → people expected
 *   "open Goa", "money", "settings" → somewhere to go
 *
 * Nothing is saved: the bar shows the answer, and Enter goes where it lives.
 */
import { dayIn, type CaptureContext } from "./capture";
import { guessItemCategory } from "./item-knowledge";

/** A part of a journey, as on its page. */
export type JourneyPart = "days" | "company" | "money" | "things" | "rhythm" | "journal";
/** A page outside any one journey. */
export type AppPlace = "home" | "journeys" | "library" | "settings" | "inbox" | "people" | "documents" | "guide";

export type Ask =
    | { readonly kind: "go"; readonly tripId?: string; readonly part?: JourneyPart; readonly place?: AppPlace }
    | { readonly kind: "spent"; readonly on?: string; readonly day?: string }
    | { readonly kind: "day"; readonly date: string }
    | { readonly kind: "next" }
    | { readonly kind: "left" }
    | { readonly kind: "owed" }
    | { readonly kind: "todo" }
    | { readonly kind: "meeting" };

export interface AskContext extends CaptureContext {
    /** Journeys by name, for "open Goa". */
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
    settings: "settings", inbox: "inbox", "everyone": "people", documents: "documents", docs: "documents",
    guide: "guide", help: "guide", "how ayana works": "guide",
};
/** Written alone, these words mean the page, unless they are things one packs ("journal", "notes"). */
const ALONE = new Set(["days", "plans", "timeline", "schedule", "itinerary", "people", "places", "money", "spending", "expenses", "budget",
    "things", "packing", "rhythm", "habits", "intentions", "home", "journeys", "all journeys", "your things", "my things", "settings", "inbox", "help"]);

const GO = /^(?:open|go to|goto|go|show me|show|take me to|jump to|switch to|see)\s+(?:the\s+|my\s+)?(.+)$/i;
const SPENT = /^(?:how much|what(?:'s|s| is| did| have)?|total|show me)\b.*\b(?:spen[dt]|spending|paid|cost)\b|^how much\s+(?:on|for)\b/i;
const SPENT_ALONE = /^(?:total\s+)?spen(?:t|ding)(?:\s+(?:so far|today|yesterday))?(?:\s+on\s+[a-z][a-z &'-]{0,30}?)?(?:\s+(?:so far|today|yesterday))?$/i;
const FILLER = /\b(?:so far|in total|altogether|this (?:trip|journey)|on this (?:trip|journey)|here)\b/gi;
const ON = /\b(?:on|for)\s+(?:the\s+|my\s+)?([a-z][a-z &'-]*?)\s*$/i;
const DAY = /^(?:what(?:'s|s| is)?\s+(?:on\s+|happening\s+|planned\s+|up\s+|the plan\s+)?(?:for\s+)?|what am i doing\s+|what do i have\s+|anything\s+(?:on\s+)?|plans?\s+(?:for\s+)?|agenda\s+(?:for\s+)?|show me\s+|show\s+)(.+)$/i;
const NEXT = /^(?:what(?:'s|s| is)\s+next|next|what now|what's coming up|whats coming up|coming up)$/i;
const LEFT = /^(?:what(?:'s|s| is)\s+)?(?:still\s+)?(?:left|remaining)(?:\s+to\s+(?:pack|get))?$|^what (?:haven't i|have i not|do i still need to|still needs to be) pack(?:ed)?$|^(?:anything|what(?:'s|s| is)?)\s+(?:still\s+)?(?:left\s+)?to pack$|^(?:still\s+)?to pack$|^what(?:'s|s| is) not packed$/i;
const OWED = /^(?:what|how much)\s+(?:do|does|did)\s+(?:i|we)\s+(?:still\s+)?(?:owe|have to pay|need to pay)\b|^(?:what(?:'s|s| is)\s+)?(?:still\s+)?(?:to pay|owed|unpaid|due)$|^who (?:do|does) (?:i|we) (?:still\s+)?(?:owe|have to pay)\b/i;
const TODO = /^(?:what(?:'s|s| is)\s+)?(?:left\s+|still\s+)?to do$|^what do i (?:still\s+)?(?:have|need) to do\b|^(?:my|open|any)\s+to-?dos?$|^to-?dos$|^what(?:'s|s| is) overdue$/i;
const MEETING = /^who(?:'s|s| is| am i| are we| do i| will i)?\s+(?:meeting|seeing|expected|coming|meet|see)\b/i;

const normalize = (text: string) => text.toLowerCase().replace(/[’]/g, "'").replace(/[?!.]+$/, "").replace(/\s+/g, " ").trim();

/** What a question or jump in the + bar asks for; undefined when the line is something to keep. */
export function parseAsk(input: string, context: AskContext): Ask | undefined {
    const text = normalize(input);
    if (!text) return undefined;
    if (NEXT.test(text)) return { kind: "next" };
    if (LEFT.test(text)) return { kind: "left" };
    if (OWED.test(text)) return { kind: "owed" };
    if (TODO.test(text)) return { kind: "todo" };
    if (MEETING.test(text)) return { kind: "meeting" };
    if (SPENT.test(text) || SPENT_ALONE.test(text)) return spentAsk(text, context);

    // A day on its own, or asked about: "tomorrow", "what's on friday".
    const asked = DAY.exec(text)?.[1] ?? text;
    const day = dayIn(asked, context);
    if (day && !day.rest) return { kind: "day", date: day.date };

    const go = GO.exec(text);
    return destination(go?.[1] ?? text, context, Boolean(go));
}

function spentAsk(text: string, context: AskContext): Ask {
    const plain = text.replace(FILLER, " ").replace(/\s+/g, " ").trim();
    const day = dayIn(plain, context);
    const words = day?.rest ?? plain;
    const on = ON.exec(words)?.[1]?.trim();
    return { kind: "spent", ...(on ? { on } : {}), ...(day ? { day: day.date } : {}) };
}

/** "Goa", "Goa money", "money", "settings": a journey, a part of one, or a page. */
function destination(words: string, context: AskContext, asked: boolean): Ask | undefined {
    const known = (phrase: string, alone: boolean): Ask | undefined => {
        if (!asked && !alone) return undefined;
        const part = PARTS[phrase];
        if (part === "company" && !context.inJourney && (phrase === "people" || phrase === "company")) return { kind: "go", place: "people" };
        if (part) return { kind: "go", part };
        const place = PLACES[phrase];
        return place ? { kind: "go", place } : undefined;
    };
    const page = known(words, ALONE.has(words));
    if (page) return page;
    // A journey by name, alone or with a part: "goa", "open goa", "goa money".
    const journeys = [...context.journeys].sort((a, b) => b.name.length - a.name.length);
    for (const journey of journeys) {
        const name = normalize(journey.name);
        if (!name || !(words === name || words.startsWith(`${name} `) || words.startsWith(`${name}'s `))) continue;
        const rest = words.slice(name.length).replace(/^'s/, "").trim();
        if (!rest) return asked || !guessItemCategory(words) ? { kind: "go", tripId: journey.id } : undefined;
        const part = PARTS[rest];
        if (part) return { kind: "go", tripId: journey.id, part };
    }
    if (!asked) return undefined;
    // "open goa" with only the start of its name.
    const partial = context.journeys.find((journey) => normalize(journey.name).startsWith(words) || normalize(journey.name).includes(` ${words}`));
    return partial ? { kind: "go", tripId: partial.id } : undefined;
}

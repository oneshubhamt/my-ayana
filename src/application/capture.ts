/**
 * Understands a short phrase typed into the "+" bar, locally and instantly:
 *
 *   "charger"               → a thing to pack
 *   "3 t-shirts"            → a thing, quantity 3
 *   "₹450 taxi"             → an expense
 *   "dinner 8pm tomorrow"   → a plan (itinerary event)
 *   "call the bank friday"  → a task, due Friday
 *   "hope to see Hampi at dawn" → an intention (a goal for the journey)
 *   "stretch daily"         → a habit
 *   "met Ana at the café"   → someone met
 *   "meet Ravi friday 5pm"  → someone expected: a plan with them in it
 *   a longer sentence       → a note
 *
 * The guess is always shown before saving and can be changed with one tap.
 */
import type { DocumentKind, HabitCadence } from "../domain";
import { Temporal } from "./foundation";
import { guessItemCategory } from "./item-knowledge";

export type CaptureKind = "thing" | "expense" | "event" | "task" | "note" | "rhythm" | "person";
export const CAPTURE_KINDS: readonly CaptureKind[] = ["thing", "task", "event", "expense", "person", "rhythm", "note"];

export interface ThingLine {
    readonly name: string;
    readonly quantity?: number;
    readonly maybe?: boolean;
    readonly note?: string;
    readonly category?: string;
    /** Still to buy, borrow or find: "buy sunscreen", "adapter (to buy)". */
    readonly toGet?: boolean;
}

export interface CaptureContext {
    readonly now: Date;
    readonly timeZone: string;
}

export interface CaptureIntent {
    readonly kind: CaptureKind;
    /** Cleaned title, item name or note text. */
    readonly text: string;
    readonly quantity?: number;
    /** Written with a question mark: not decided yet. */
    readonly maybe?: boolean;
    /** Written in parentheses after a thing. */
    readonly note?: string;
    /** A whole written line: several things, optionally under a group heading. */
    readonly items?: readonly ThingLine[];
    readonly group?: string;
    /** A thing bought or picked up during the trip. */
    readonly acquired?: boolean;
    /** A thing still to buy, borrow or find before packing. */
    readonly toGet?: boolean;
    /** A to-do that belongs before leaving ("before I go: …"). */
    readonly beforeTrip?: boolean;
    /** Money still to pay ("pay the hotel ₹5000 by friday"), rather than spent. */
    readonly planned?: boolean;
    readonly amount?: number;
    readonly category?: string;
    /** Local wall-clock "YYYY-MM-DDTHH:mm" in the trip's time zone. */
    readonly when?: string;
    /** True when the phrase named a time, not only a day. */
    readonly hasTime?: boolean;
    /** Rhythm: a habit's cadence. Without one, the words are an intention for the journey. */
    readonly cadence?: HabitCadence;
    /** People: the names in the phrase ("dinner with Ravi and Meera"). */
    readonly names?: readonly string[];
    /** People: someone you're going to meet, rather than someone already met. */
    readonly expected?: boolean;
    /** People: where you met or will meet ("at the café"). */
    readonly place?: string;
    /** People: how you met ("guide at the fort"). */
    readonly detail?: string;
    /** People expected: the plan's title, "Dinner with Ravi". */
    readonly planTitle?: string;
    /** A plan over several days: its last day ("YYYY-MM-DD"), as in "sat to mon" or "for 3 nights". */
    readonly until?: string;
}

const CURRENCY = String.raw`(?:₹|rs\.?|inr|\$|usd|€|eur|£|gbp|¥|jpy|aed|sgd|thb)`;
const NUMBER = String.raw`(\d[\d,]*(?:\.\d{1,2})?)`;
const CURRENCY_WORD = /[₹$€£¥]|\b(?:rs\.?|inr|usd|eur|gbp|jpy|aed|sgd|thb)(?=\s|\d|$)/i;
const MONEY_LEADING = new RegExp(String.raw`^${CURRENCY}\s*${NUMBER}\s+(.+)$`, "i");
const MONEY_TRAILING = new RegExp(String.raw`^(.+?)\s+${CURRENCY}\s*${NUMBER}$`, "i");
const MONEY_SUFFIX_CURRENCY = new RegExp(String.raw`^${NUMBER}\s*${CURRENCY}\s+(.+)$`, "i");
const BARE_NUMBER_LEADING = new RegExp(String.raw`^${NUMBER}\s+(.+)$`);
const BARE_NUMBER_TRAILING = new RegExp(String.raw`^(.+?)\s+${NUMBER}$`);

const SPENDING: ReadonlyArray<readonly [category: string, words: readonly string[]]> = [
    ["Transport", ["taxi", "cab", "uber", "ola", "lyft", "grab", "metro", "subway", "bus", "train", "flight", "fuel", "petrol", "diesel", "gas", "parking", "toll", "auto", "rickshaw", "tuktuk", "ferry", "tram", "fare", "car"]],
    ["Food", ["dinner", "lunch", "breakfast", "brunch", "coffee", "tea", "chai", "snack", "snacks", "restaurant", "cafe", "drinks", "beer", "wine", "groceries", "food", "meal", "dessert", "ice cream", "water"]],
    ["Stay", ["hotel", "hostel", "airbnb", "room", "stay", "lodge", "homestay", "rent", "deposit"]],
    ["Activities", ["museum", "entry", "tour", "show", "tickets", "ticket", "concert", "park", "guide", "spa", "class"]],
    ["Shopping", ["souvenir", "souvenirs", "gift", "gifts", "shopping", "clothes", "market"]],
    ["Other", ["tip", "fee", "sim", "laundry", "atm", "charges", "visa"]],
];

const TASK_VERBS = [
    "call", "email", "mail", "book", "buy", "pay", "confirm", "cancel", "renew", "print", "send", "pick up", "pickup",
    "return", "collect", "check in", "check-in", "check out", "check-out", "submit", "apply", "message", "text", "whatsapp",
    "order", "reserve", "exchange", "withdraw", "top up", "recharge", "download", "upload", "fill", "sign", "schedule",
    "ask", "tell", "find", "get", "change", "update", "backup", "back up", "remind", "water the", "lock", "drop off",
];
const TASK_PATTERN = new RegExp(String.raw`^(?:remember to|don'?t forget to|need to|have to|must|todo:?|to do:?|task:?)?\s*(${TASK_VERBS.map((verb) => verb.replace(/[-]/g, "\\-")).join("|")})\b`, "i");
const EXPLICIT_PREFIX = /^(note|task|todo|pack|thing|plan|event|spent|expense|goal|intention|habit|person)\s*[:\-]\s*/i;

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const TIME_12H = /\b(?:at\s+)?(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)\b/i;
const TIME_24H = /\b(?:at\s+)?([01]?\d|2[0-3])[:.]([0-5]\d)\b/;
const DAY_WORDS = /\b(today|tonight|tomorrow|tmrw|tmr|day after tomorrow)\b/i;
const WEEKDAY = new RegExp(String.raw`\b(?:on\s+|this\s+|next\s+)?(${WEEKDAYS.join("|")}|${WEEKDAYS.map((day) => day.slice(0, 3)).join("|")})\b`, "i");
const DATE_DAY_MONTH = new RegExp(String.raw`\b(?:on\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+(${MONTHS.join("|")})[a-z]*\b`, "i");
const DATE_MONTH_DAY = new RegExp(String.raw`\b(?:on\s+)?(${MONTHS.join("|")})[a-z]*\s+(\d{1,2})(?:st|nd|rd|th)?\b`, "i");
const PART_OF_DAY = /\b(?:in the\s+)?(morning|afternoon|evening|night)\b/i;

const pad = (value: number) => String(value).padStart(2, "0");
const tidy = (text: string) => text.replace(/\s+/g, " ").replace(/^[\s,.;:–-]+|[\s,.;:–-]+$/g, "").trim();
const sentence = (text: string) => {
    const cleaned = tidy(text);
    return cleaned ? cleaned.charAt(0).toLocaleUpperCase() + cleaned.slice(1) : cleaned;
};
const parseAmount = (raw: string) => Number(raw.replace(/,/g, ""));

function guessSpendingCategory(text: string): string | undefined {
    const lower = text.toLocaleLowerCase();
    return SPENDING.find(([, words]) => words.some((word) => new RegExp(String.raw`\b${word}s?\b`).test(lower)))?.[0];
}

interface FoundWhen {
    readonly date: string;
    readonly hour: number;
    readonly minute: number;
    readonly hasTime: boolean;
    readonly rest: string;
}

const DAY_TOKEN = String.raw`(?:today|tonight|tomorrow|${WEEKDAYS.join("|")}|${WEEKDAYS.map((day) => day.slice(0, 3)).join("|")}|\d{1,2}(?:st|nd|rd|th)?\s+(?:${MONTHS.join("|")})[a-z]*|(?:${MONTHS.join("|")})[a-z]*\s+\d{1,2}(?:st|nd|rd|th)?)`;
const DAY_RANGE = new RegExp(String.raw`\b(?:from\s+)?(?:on\s+)?(${DAY_TOKEN})\s*(?:to|till|until|through|thru|–|—|-)\s*(?:the\s+)?(${DAY_TOKEN})\b`, "i");
const FOR_NIGHTS = /\bfor\s+(\d{1,2}|a|one|two|three|four|five|six|seven|eight|nine|ten)\s+(nights?|days?)\b/i;
const COUNTS: Readonly<Record<string, number>> = { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

/**
 * A day and time, and for a plan over several days its last day: "sat to mon",
 * "from friday till sunday", "for 3 nights". The range stays in the phrase as its first
 * day, so the rest of the reading is unchanged.
 */
function findWhenAndUntil(text: string, context: CaptureContext): { found: FoundWhen | undefined; until?: string } {
    let body = text;
    let lastToken: string | undefined;
    let nights: number | undefined;
    const range = DAY_RANGE.exec(body);
    if (range?.[1] && range[2]) {
        body = `${body.slice(0, range.index)} ${range[1]} ${body.slice(range.index + range[0].length)}`;
        lastToken = range[2];
    }
    else {
        const stay = FOR_NIGHTS.exec(body);
        if (stay?.[1] && stay[2]) {
            const count = COUNTS[stay[1].toLowerCase()] ?? Number(stay[1]);
            nights = /night/i.test(stay[2]) ? count : count - 1;
            body = `${body.slice(0, stay.index)} ${body.slice(stay.index + stay[0].length)}`;
        }
    }
    const found = findWhen(tidy(body), context);
    if (!found) return { found };
    let until: string | undefined;
    if (lastToken) {
        // The last day is read from the first: "fri to mon" is the Monday after that Friday.
        const from = { now: new Date(Temporal.localDateTimeToInstant(`${found.date}T12:00`, context.timeZone)), timeZone: context.timeZone };
        until = findWhen(lastToken, from)?.date;
    }
    else if (nights && nights > 0) {
        until = Temporal.addDays(found.date, nights);
    }
    return { found, ...(until && until > found.date ? { until } : {}) };
}

/** Finds a day and/or time in the phrase, returning it in trip-local terms and the phrase without it. */
function findWhen(text: string, context: CaptureContext): FoundWhen | undefined {
    const today = Temporal.dateInTimeZone(context.now, context.timeZone);
    let rest = text;
    let date: string | undefined;
    let hour: number | undefined;
    let minute = 0;
    const take = (pattern: RegExp): RegExpExecArray | null => {
        const match = pattern.exec(rest);
        if (match) rest = `${rest.slice(0, match.index)} ${rest.slice(match.index + match[0].length)}`;
        return match;
    };

    const time12 = take(TIME_12H);
    if (time12) {
        const base = Number(time12[1]) % 12;
        hour = time12[3]?.toLowerCase() === "pm" ? base + 12 : base;
        minute = Number(time12[2] ?? 0);
    }
    else {
        const time24 = take(TIME_24H);
        if (time24) { hour = Number(time24[1]); minute = Number(time24[2]); }
    }

    const dayWord = take(DAY_WORDS);
    if (dayWord) {
        const word = dayWord[1]?.toLowerCase() ?? "";
        const offset = word === "day after tomorrow" ? 2 : word.startsWith("tom") || word.startsWith("tm") ? 1 : 0;
        date = Temporal.addDays(today, offset);
        if (word === "tonight" && hour === undefined) hour = 20;
    }
    if (!date) {
        const weekday = take(WEEKDAY);
        if (weekday) {
            const name = weekday[1]?.toLowerCase() ?? "";
            const target = WEEKDAYS.findIndex((day) => day.startsWith(name.slice(0, 3)));
            const current = Temporal.isoDateAtNoon(today).getDay();
            let offset = (target - current + 7) % 7;
            if (/next\s/i.test(weekday[0]) && offset === 0) offset = 7;
            date = Temporal.addDays(today, offset);
        }
    }
    if (!date) {
        const dayMonth = take(DATE_DAY_MONTH);
        const monthDay = dayMonth ? null : take(DATE_MONTH_DAY);
        const day = Number(dayMonth?.[1] ?? monthDay?.[2]);
        const monthName = (dayMonth?.[2] ?? monthDay?.[1] ?? "").toLowerCase().slice(0, 3);
        const month = MONTHS.indexOf(monthName) + 1;
        if (month > 0 && day >= 1 && day <= 31) {
            const year = Number(today.slice(0, 4));
            let candidate = `${year}-${pad(month)}-${pad(day)}`;
            if (candidate < Temporal.addDays(today, -30)) candidate = `${year + 1}-${pad(month)}-${pad(day)}`;
            date = candidate;
        }
    }
    if (hour === undefined) {
        const part = take(PART_OF_DAY);
        if (part) hour = { morning: 9, afternoon: 14, evening: 18, night: 20 }[part[1]?.toLowerCase() as "morning"] ?? undefined;
        else if (!date) return undefined;
    }
    const hasTime = hour !== undefined;
    if (!date) {
        // A time with no day means the next time that clock time comes round.
        const clock = Temporal.zonedParts(context.now, context.timeZone);
        const passed = (hour ?? 0) < clock.hour || ((hour ?? 0) === clock.hour && minute <= clock.minute);
        date = passed ? Temporal.addDays(today, 1) : today;
    }
    return { date, hour: hour ?? 12, minute, hasTime, rest: tidy(rest.replace(/\s+(at|on|by)\s*$/i, "")) };
}

const TO_GET_PREFIX = /^(?:buy|get|borrow)\s+(?:a\s+|an\s+|some\s+|new\s+)?/i;
/** Bought as bookings, not belongings: "buy tickets" stays a to-do. */
const BOOKED = /\b(?:tickets?|pass(?:es)?|visas?|insurance|bookings?|reservations?|sim\s+recharge)\b/i;
const TO_GET_NOTE = /^(?:to\s+)?(?:buy|get|borrow|find)$/i;

/** One written thing: "3 pajamas", "socks x4", "trimmer charger?", "cream (for the eyes)". */
function thingFrom(raw: string): ThingLine | undefined {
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

function asThing(raw: string): CaptureIntent {
    const thing = thingFrom(raw);
    if (!thing) return { kind: "thing", text: sentence(raw) };
    const { name, ...rest } = thing;
    return { kind: "thing", text: name, ...rest };
}

// "Clothes - 3 pajamas, socks" or "Clothes: …": a heading, then the things.
const GROUP_HEADING = /^([^,:\d][^,:]{0,38}?)\s*(?::|\s[-–—]\s)\s*(.+)$/;
const LIST_SEPARATORS = /\s*[,;]\s*|\s+[-–—]\s+/;

/** Splits a run of things on commas and spaced dashes, but never inside "(a note, like this)". */
function splitThings(body: string): string[] {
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
    const items = splitThings(body).map(thingFrom).filter((item): item is ThingLine => item !== undefined);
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
        const items = splitThings(body).map(thingFrom).filter((item): item is ThingLine => item !== undefined);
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

function asThings(line: { readonly group?: string; readonly items: ThingLine[] }): CaptureIntent {
    const text = line.items.map((item) => item.name).join(", ");
    return { kind: "thing", text, items: line.items, ...(line.group ? { group: line.group } : {}) };
}

const BEFORE_TRIP = /^before\s+(?:i|we)\s+(?:go|leave)\s*[:,-]?\s*(.+)$|^(.+?)\s+before\s+(?:i|we)\s+(?:go|leave)$/i;

function asPlannedPayment(text: string, context: CaptureContext): CaptureIntent {
    const body = text.replace(/^(?:pay|owe)\s+(?:for\s+|the\s+)?/i, "");
    const found = findWhen(body, context);
    const rest = found?.rest ?? body;
    const money = findMoney(rest) ?? (() => {
        const match = /(\d[\d,]*(?:\.\d{1,2})?)/.exec(rest);
        return match?.[1] ? { amount: parseAmount(match[1]), rest: tidy(rest.replace(match[0], "").replace(CURRENCY_WORD, "")) } : undefined;
    })();
    const title = sentence((money?.rest ?? rest).replace(/\s+(?:by|before|on)$/i, ""));
    return {
        kind: "expense",
        planned: true,
        text: title || sentence(body),
        ...(money ? { amount: money.amount } : {}),
        ...(found ? { when: found.date } : {}),
    };
}

function looksLikeList(text: string, context: CaptureContext): boolean {
    if (!/,|;|\s[-–—]\s|:/.test(text)) return false;
    if (CURRENCY_WORD.test(text)) return false;
    // "fri - sun" is a span of days, not a list.
    if (DAY_RANGE.test(text)) return false;
    const when = findWhen(text, context);
    if (when?.hasTime) return false;
    // A list is short names; a sentence with a comma in it is prose.
    const body = GROUP_HEADING.exec(text)?.[2] ?? text;
    const parts = body.replace(/\([^)]*\)/g, "").split(LIST_SEPARATORS);
    return parts.every((part) => part.trim().split(/\s+/).length <= 5);
}

function asExpense(amount: number, text: string): CaptureIntent {
    const note = sentence(text);
    const category = guessSpendingCategory(note);
    return { kind: "expense", text: note, amount, ...(category ? { category } : {}) };
}

function withWhen(kind: "event" | "task", text: string, context: CaptureContext): CaptureIntent {
    const { found, until } = kind === "event" ? findWhenAndUntil(text, context) : { found: findWhen(text, context), until: undefined };
    if (!found) return { kind, text: sentence(text) };
    // A task given only a day is due that day; midnight marks "no particular time".
    const hour = kind === "task" && !found.hasTime ? 0 : found.hour;
    return {
        kind,
        text: sentence(found.rest || text),
        when: `${found.date}T${pad(hour)}:${pad(found.minute)}`,
        hasTime: found.hasTime,
        ...(until ? { until } : {}),
    };
}

function findMoney(text: string): { amount: number; rest: string } | undefined {
    const leading = MONEY_LEADING.exec(text);
    if (leading?.[1] && leading[2]) return { amount: parseAmount(leading[1]), rest: leading[2] };
    const suffix = MONEY_SUFFIX_CURRENCY.exec(text);
    if (suffix?.[1] && suffix[2]) return { amount: parseAmount(suffix[1]), rest: suffix[2] };
    const trailing = MONEY_TRAILING.exec(text);
    if (trailing?.[1] && trailing[2]) return { amount: parseAmount(trailing[2]), rest: trailing[1] };
    // Without a currency sign, only treat a number as money when the words are about spending.
    const bareLeading = BARE_NUMBER_LEADING.exec(text);
    const bareTrailing = BARE_NUMBER_TRAILING.exec(text);
    const bare = bareLeading?.[1] && bareLeading[2] ? { amount: parseAmount(bareLeading[1]), rest: bareLeading[2] }
        : bareTrailing?.[1] && bareTrailing[2] ? { amount: parseAmount(bareTrailing[2]), rest: bareTrailing[1] } : undefined;
    if (bare && guessSpendingCategory(bare.rest) && !guessItemCategory(bare.rest)) return bare;
    return undefined;
}

export function parseCapture(input: string, context: CaptureContext): CaptureIntent | undefined {
    let text = tidy(input);
    // Words or numbers make a line mean something; punctuation alone ("?", "-") does not.
    if (!MEANINGFUL.test(text)) return undefined;

    const prefix = EXPLICIT_PREFIX.exec(text);
    if (prefix) {
        text = tidy(text.slice(prefix[0].length));
        const word = prefix[1]?.toLowerCase() ?? "";
        if (word === "goal" || word === "intention") return text ? { kind: "rhythm", text: sentence(text) } : undefined;
        const forced = ({ note: "note", task: "task", todo: "task", pack: "thing", thing: "thing", plan: "event", event: "event", spent: "expense", expense: "expense", habit: "rhythm", person: "person" } as const)[word as "note"];
        if (text) return captureAs(text, forced, context);
    }

    const before = BEFORE_TRIP.exec(text);
    if (before) {
        const task = tidy((before[1] ?? "") || (before[2] ?? ""));
        if (task) return { ...withWhen("task", task, context), beforeTrip: true };
    }

    const person = asPerson(text, context);
    if (person) return person;

    const hope = HOPE.exec(text);
    if (hope?.[1]) return { kind: "rhythm", text: sentence(hope[1]) };
    const habit = asHabit(text);
    if (habit) return habit;

    if (looksLikeList(text, context) && !TASK_PATTERN.test(text)) {
        const line = parseThingsLine(text);
        if (line) return asThings(line);
    }

    if (/^(?:pay|owe)\b/i.test(text)) return asPlannedPayment(text, context);

    const bought = /^(?:bought|got|picked up)\s+(?:a\s+|an\s+|some\s+)?(.+)$/i.exec(text);
    if (bought?.[1] && !findMoney(text)) return { ...asThing(bought[1]), acquired: true };

    const money = findMoney(text);
    if (money && money.amount > 0) return asExpense(money.amount, money.rest);

    // "buy sunscreen" is a belonging still to get; "buy tickets" stays a to-do.
    const toGet = TO_GET_PREFIX.exec(text);
    const wanted = toGet ? text.slice(toGet[0].length) : "";
    if (toGet && !findWhen(text, context) && !BOOKED.test(wanted) && guessItemCategory(wanted)) return asThing(text);

    // Something lasting several days is a plan, never a to-do: "book fair fri to sun".
    if ((DAY_RANGE.test(text) || FOR_NIGHTS.test(text)) && findWhen(text, context)) return withWhen("event", text, context);

    const words = text.split(/\s+/).length;
    if (words >= 9 || text.length > 70) return { kind: "note", text: sentence(text) };
    if (TASK_PATTERN.test(text)) {
        return withWhen("task", text.replace(/^(?:remember to|don'?t forget to|need to|have to|must|todo:?|to do:?|task:?)\s*/i, ""), context);
    }
    if (findWhen(text, context)) return withWhen("event", text, context);
    return asThing(text);
}

/** Re-reads the phrase as a specific kind, when the guess was wrong. */
export function captureAs(input: string, kind: CaptureKind, context: CaptureContext): CaptureIntent {
    const text = tidy(input);
    switch (kind) {
        case "thing": {
            const line = parseThingsLine(text);
            return line ? asThings(line) : asThing(text);
        }
        case "note": return { kind, text: sentence(text) };
        case "rhythm": {
            const hope = HOPE.exec(text);
            return asHabit(text) ?? { kind, text: sentence(hope?.[1] ?? text) };
        }
        case "person": return asPerson(text, context) ?? asPersonLoosely(text, context);
        case "task": return withWhen("task", text, context);
        case "event": return withWhen("event", text, context);
        case "expense": {
            const money = findMoney(text) ?? (() => {
                const match = /(\d[\d,]*(?:\.\d{1,2})?)/.exec(text);
                return match?.[1] ? { amount: parseAmount(match[1]), rest: tidy(text.replace(match[0], "").replace(new RegExp(CURRENCY, "i"), "")) } : undefined;
            })();
            return money ? asExpense(money.amount, money.rest || text) : { kind, text: sentence(text) };
        }
    }
}

// ---------------------------------------------------------------- rhythm and people

/** "hope to see the sunrise", "I'd love to learn a dosa recipe": an intention for the journey. */
const MEANINGFUL = /[\p{L}\p{N}]/u;
const HOPE = /^(?:i\s*|i['’]?m\s+|i\s+am\s+)?(?:hope|hoping|wish|wishing|would love|['’]d love|really want|dream|dreaming)\s+(?:to|of)\s+(.+)$/i;
const HABIT_TRAILING = /\s*(?:,\s*)?(daily|every ?day|each day|every (?:morning|evening|night)|weekly|every ?week|once a week)\s*$/i;
const HABIT_LEADING = /^(?:every|each)\s+(day|morning|evening|night|week)\s*[:,-]?\s+(.+)$/i;

/** A habit's words and cadence, as written: "stretch daily", "every morning: meditate". */
function habitParts(text: string): { title: string; cadence: HabitCadence } | undefined {
    const leading = HABIT_LEADING.exec(text);
    if (leading?.[1] && leading[2]) return { title: tidy(leading[2]), cadence: leading[1].toLowerCase() === "week" ? "weekly" : "daily" };
    const trailing = HABIT_TRAILING.exec(text);
    if (trailing?.[1] && trailing.index > 0) return { title: tidy(text.slice(0, trailing.index)), cadence: /week/i.test(trailing[1]) ? "weekly" : "daily" };
    return undefined;
}

function asHabit(text: string): CaptureIntent | undefined {
    const parts = habitParts(text);
    return parts ? { kind: "rhythm", text: sentence(parts.title), cadence: parts.cadence } : undefined;
}

const MET = /^(?:met|ran into|bumped into|made friends with)\s+(.+)$/i;
const EXPECT = /^(meet|meeting|staying with|stay with|(?:breakfast|lunch|dinner|coffee|tea|drinks|chai) with)\s+(.+)$/i;
/** "the guide", "a friend", "my sister": a description, not a name, so the phrase stays a plain plan. */
const NOT_A_NAME = /^(?:the|a|an|my|our|your|his|her|their|some|someone|people|everyone)\b/i;
const NAME_END = /\s+(?:at|in|near|from|by|for|who|about|over|on)\s+|\s[-–—]\s|,\s*(?![A-Z][a-z]*\s*(?:,|and\b|$))|:\s*/;

/** "Ana and Luis at the café" → names, and what follows them. */
function splitNames(text: string): { names: string[]; rest: string; joiner: string } {
    const end = NAME_END.exec(text);
    const head = end ? text.slice(0, end.index) : text;
    const rest = end ? text.slice(end.index + end[0].length) : "";
    const names = head.split(/\s*(?:,|&|\band\b)\s*/i).map((name) => tidy(name)).filter(Boolean)
        .map((name) => name.split(/\s+/).map((word) => word.charAt(0).toLocaleUpperCase() + word.slice(1)).join(" "));
    return { names, rest: tidy(rest), joiner: end ? end[0].trim().toLowerCase() : "" };
}

function asPerson(text: string, context: CaptureContext): CaptureIntent | undefined {
    const met = MET.exec(text);
    if (met?.[1] && !NOT_A_NAME.test(met[1])) {
        const { names, rest, joiner } = splitNames(met[1]);
        if (!names.length || names.some((name) => name.split(" ").length > 4)) return undefined;
        return {
            kind: "person", text: names.join(", "), names,
            ...(rest && joiner === "at" ? { place: rest } : rest ? { detail: rest } : {}),
        };
    }
    const expect = EXPECT.exec(text);
    if (expect?.[1] && expect[2]) {
        const { found, until } = findWhenAndUntil(expect[2], context);
        const body = found?.rest ?? expect[2];
        if (NOT_A_NAME.test(body)) return undefined;
        const { names, rest, joiner } = splitNames(body);
        if (!names.length || names.some((name) => name.split(" ").length > 3)) return undefined;
        const verb = expect[1].toLowerCase() === "meeting" ? "meet" : expect[1].toLowerCase() === "stay with" ? "staying with" : expect[1].toLowerCase();
        return {
            kind: "person", expected: true, text: names.join(", "), names,
            planTitle: sentence(`${verb} ${names.join(" and ")}`),
            ...(rest && joiner === "at" ? { place: rest } : rest ? { detail: rest } : {}),
            ...(found ? { when: `${found.date}T${found.hasTime ? `${pad(found.hour)}:${pad(found.minute)}` : "00:00"}`, hasTime: found.hasTime } : {}),
            ...(until ? { until } : {}),
        };
    }
    return undefined;
}

/** Chosen as "Person" by hand: with a day it's someone to meet, otherwise someone met ("Ana - guide"). */
function asPersonLoosely(text: string, context: CaptureContext): CaptureIntent {
    const { found, until } = findWhenAndUntil(text, context);
    if (found) {
        const { names, rest, joiner } = splitNames(found.rest || text);
        const list = names.length ? names : [sentence(found.rest || text)];
        return {
            kind: "person", expected: true, text: list.join(", "), names: list, planTitle: sentence(`meet ${list.join(" and ")}`),
            ...(rest && joiner === "at" ? { place: rest } : {}),
            when: `${found.date}T${found.hasTime ? `${pad(found.hour)}:${pad(found.minute)}` : "00:00"}`, hasTime: found.hasTime,
            ...(until ? { until } : {}),
        };
    }
    const { name, detail } = splitDetail(text);
    return { kind: "person", text: sentence(name), names: [sentence(name)], ...(detail ? { detail } : {}) };
}

/** "Ana - guide at the fort" → a name and a detail. */
export function splitDetail(text: string): { name: string; detail?: string } {
    const match = /^(.+?)\s*(?:\s[-–—]\s|:|,)\s*(.+)$/.exec(text.trim());
    return match?.[1] && match[2] ? { name: match[1].trim(), detail: match[2].trim() } : { name: text.trim() };
}

/** "Meditate daily" → a daily habit called "Meditate". */
export function parseHabit(text: string): { title: string; cadence: HabitCadence } {
    const title = text.trim();
    return habitParts(title) ?? { title, cadence: "flexible" };
}

/** "Passport - Z123" is a passport; "hotel booking" a booking. */
export function guessDocumentKind(text: string): DocumentKind {
    if (/\bpassport\b/i.test(text)) return "passport";
    if (/\b(?:ticket|boarding pass|e-?ticket|pnr)\b/i.test(text)) return "ticket";
    if (/\b(?:booking|reservation|voucher|confirmation)\b/i.test(text)) return "booking";
    if (/\binsurance\b/i.test(text)) return "insurance";
    if (/\b(?:permit|visa|licen[cs]e)\b/i.test(text)) return "permit";
    return "other";
}

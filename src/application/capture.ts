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

export type CaptureKind = "thing" | "expense" | "event" | "task" | "note" | "rhythm" | "person" | "journey" | "document";
export const CAPTURE_KINDS: readonly CaptureKind[] = ["thing", "task", "event", "expense", "person", "rhythm", "note", "journey", "document"];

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
    /** The habits of the journey in view, by title, so "did yoga" is that habit kept. */
    readonly habits?: readonly string[];
    /** No journey is in view, so a line over several days may be a new journey. */
    readonly noJourney?: boolean;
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
    /** A block of several lists, each its own group or none ("Clothes - …; Toiletries: …"): every thing is in `items` too. */
    readonly lists?: readonly ListLine[];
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
    /** Local wall-clock "YYYY-MM-DDTHH:mm" in the trip's time zone; for money, only the day ("YYYY-MM-DD"). */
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
    /**
     * Another reading just as likely, offered beside the guess: "dinner 8" (eight o'clock, or eight
     * spent), "next friday" said on a Tuesday (this Friday, or the one after), "tursday".
     */
    readonly alternative?: CaptureIntent;
    /** The reader isn't sure of the kind: the preview asks rather than states it ("Plan?"). */
    readonly unsure?: boolean;
    /** Records of the journey the line names besides its subject: "call Ravi once I reach Hyderabad" links Ravi. */
    readonly links?: readonly { readonly kind: string; readonly id: string; readonly name: string }[];
    /** Rhythm: one of the journey's habits (by its title) kept on a day, rather than a new one. */
    readonly checkIn?: boolean;
    /** People and places: somewhere visited, rather than someone met. */
    readonly visited?: boolean;
    /** Money: the journey's budget, rather than spending. */
    readonly budget?: boolean;
    /** A plan's reminder, in minutes before it. */
    readonly remind?: number;
    /** Documents: what kind, its reference, and when it expires, as written. */
    readonly documentKind?: DocumentKind;
    readonly reference?: string;
    readonly expires?: string;
}

const CURRENCY = String.raw`(?:₹|rs\.?|inr|\$|usd|€|eur|£|gbp|¥|jpy|aed|sgd|thb|rupees?|dollars?|bucks|euros?|dirhams?|baht|yen)`;
const NUMBER = String.raw`(\d[\d,]*(?:\.\d{1,2})?)`;
const CURRENCY_WORD = /[₹$€£¥]|\b(?:rs\.?|inr|usd|eur|gbp|jpy|aed|sgd|thb|rupees?|dollars?|bucks|euros?|dirhams?|baht|yen)(?=\s|\d|$)/i;
const MONEY_LEADING = new RegExp(String.raw`^${CURRENCY}\s*${NUMBER}\s+(.+)$`, "i");
const MONEY_TRAILING = new RegExp(String.raw`^(.+?)\s+${CURRENCY}\s*${NUMBER}$`, "i");
const MONEY_SUFFIX_CURRENCY = new RegExp(String.raw`^${NUMBER}\s*${CURRENCY}\s+(.+)$`, "i");
const MONEY_LAST_SUFFIX_CURRENCY = new RegExp(String.raw`^(.+?)\s+${NUMBER}\s*${CURRENCY}$`, "i");
const BARE_NUMBER_LEADING = new RegExp(String.raw`^${NUMBER}\s+(.+)$`);
const BARE_NUMBER_TRAILING = new RegExp(String.raw`^(.+?)\s+${NUMBER}$`);
/** "2k", "1.5k": thousands, as amounts are often written. */
const THOUSANDS = /(\d+(?:\.\d+)?)\s?k\b/gi;
/** "dinner at 8" is a time, not eight spent. */
const BEFORE_A_CLOCK = /\b(?:at|by|around|from|till|until|before|after)$|@$/i;
const SPENT = /^(?:spent|paid)\s+(.+)$/i;
/** "spent 3 hours at the fort" is time, not money. */
const TIME_SPENT = /^(?:hours?|hrs?|minutes?|mins?|days?|nights?|weeks?)\b/i;
/** Meals and drinks happen at a time: "dinner 8" is more likely eight o'clock than eight spent. */
const MEAL = /\b(?:breakfast|brunch|lunch|dinner|supper|drinks)\b/i;

/** The app's spending groups and the words it starts each with: soft hints, which word meanings extend. */
export const SPENDING: ReadonlyArray<readonly [category: string, words: readonly string[]]> = [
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
const TASK_LEAD = /^(?:remember to|don'?t forget to|need to|have to|must|todo:?|to do:?|task:?)\s*/i;
const EXPLICIT_PREFIX = /^(note|task|todo|pack|thing|plan|event|spent|expense|goal|intention|habit|person|journey|trip|document|doc)\s*[:\-]\s*/i;

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const WEEKDAY_WORDS = [...WEEKDAYS, "tues", "weds", "thurs", "thur", ...WEEKDAYS.map((day) => day.slice(0, 3))]
    // "sun hat" and "sun cream" are things to pack, not Sunday.
    .map((word) => (word === "sun" ? String.raw`sun(?!\s+(?:hat|cream|block|dress|lotion|glasses|shade|cap|screen))` : word)).join("|");
/** A month, whole or short, and nothing longer: "2 decks" is not the 2nd of December. */
const MONTH = String.raw`(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)`;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const TIME_12H = /\b(?:at\s+|around\s+|by\s+)?(\d{1,2})(?:[:.](\d{2}))?\s*([ap])\.?m\b\.?/i;
const TIME_24H = /\b(?:at\s+|around\s+|by\s+)?(0\d|1\d|2[0-3]|\d)[:.]([0-5]\d)\b/;
const NOON = /\b(?:at\s+|around\s+|by\s+)?(noon|midday|midnight)\b/i;
/** A bare hour that is plainly a time: "at 8", "around 5", "@7", "6 o'clock". */
const AT_HOUR = new RegExp(String.raw`(?:\b(?:at|around|by)\s+|@\s*)(\d{1,2})(?:\s*o['’]?clock)?(?![\d:.]|\s*(?:st|nd|rd|th|%|[ap]\.?m\b))(?!\s+(?:of\s+)?${MONTH}\b)(?=\s|[,.;!?]|$)|\b(\d{1,2})\s*o['’]?clock\b`, "i");
/** "dinner 8", "lunch 1 tomorrow": a meal's number is its hour (but "dinner 8 people" is not). */
const MEAL_HOUR = /\b(?:breakfast|brunch|lunch|dinner|supper|drinks)\s+(\d{1,2})(?![\d:.,]|\s*(?:st|nd|rd|th|%|x\b|people|persons|guests|pax|of\b))\b/i;
const TRAILING_HOUR = /(?:^|\s)(\d{1,2})\s*$/;
const DAY_WORDS = /\b(today|tonight|tomorrow|tmrw|tmr|day after tomorrow|day before yesterday|yesterday|last night)\b/i;
const WEEKDAY = new RegExp(String.raw`\b(?:on\s+)?(?:this\s+|next\s+|last\s+)?(${WEEKDAY_WORDS})\b`, "i");
const WEEK_WORDS = /\b(?:on\s+|over\s+|this\s+)?(?:the\s+)?(next\s+week(?:end)?|weekend)\b/i;
const DATE_DAY_MONTH = new RegExp(String.raw`\b(?:on\s+)?(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?(${MONTH})\b`, "i");
const DATE_MONTH_DAY = new RegExp(String.raw`\b(?:on\s+)?(${MONTH})\s+(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)?\b`, "i");
/** "on the 12th", "by the 5th": a day of the month, with no month named. */
const ORDINAL_DAY = /\b(?:on|by|the|till|until)\s+(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)\b/i;
const RELATIVE = /\bin\s+(\d{1,3}|an?|one|two|three|four|five|six|seven|eight|nine|ten)\s+(minutes?|mins?|hours?|hrs?|days?|weeks?)\b/i;
const PART_OF_DAY = /\b(?:in the\s+)?(morning|afternoon|evening|night)\b/i;

/** Common ways of writing a day word that are more than one slip away. */
const DAY_ALIASES: Readonly<Record<string, string>> = {
    tommorow: "tomorrow", "2moro": "tomorrow", "2morrow": "tomorrow", tmw: "tomorrow",
    tonite: "tonight", "2nite": "tonight", yday: "yesterday", wensday: "wednesday",
};
const SLIP_WORDS = [...WEEKDAYS, "tomorrow", "tonight", "yesterday", "january", "february", "august", "september", "october", "november", "december"];
/** Real words one slip from a day or month. */
const NOT_SLIPS = new Set(["sundae", "sundry", "sunray", "augusta"]);

const pad = (value: number) => String(value).padStart(2, "0");
export const tidy = (text: string) => text.replace(/\s+/g, " ").replace(/^[\s,.;:–-]+|[\s,.;:–-]+$/g, "").trim();
export const sentence = (text: string) => {
    const cleaned = tidy(text);
    return cleaned ? cleaned.charAt(0).toLocaleUpperCase() + cleaned.slice(1) : cleaned;
};
const parseAmount = (raw: string) => Number(raw.replace(/,/g, ""));

/** One letter wrong, missing, extra or swapped with its neighbour. A missing letter only counts in longer words, so "Frida" stays a name. */
function oneSlipFrom(typed: string, word: string): boolean {
    if (typed === word) return false;
    if (typed.length === word.length) {
        const differ = [...typed].flatMap((char, index) => (char === word[index] ? [] : [index]));
        const [first = 0, second = 0] = differ;
        return differ.length === 1 || (differ.length === 2 && second === first + 1 && typed[first] === word[second] && typed[second] === word[first]);
    }
    if (typed.length === word.length - 1 && word.length < 7) return false;
    const [long, short] = typed.length > word.length ? [typed, word] : [word, typed];
    if (long.length - short.length !== 1) return false;
    for (let index = 0; index < short.length; index += 1) {
        if (short[index] !== long[index]) return short.slice(index) === long.slice(index + 1);
    }
    return true;
}

/** How likely a slip is: two letters swapped, then one missing, one extra, one wrong. */
function slipRank(typed: string, word: string): number {
    if (typed.length < word.length) return 1;
    if (typed.length > word.length) return 2;
    return [...typed].filter((char, index) => char !== word[index]).length === 2 ? 0 : 3;
}

/**
 * Puts right a slip in a day or month ("fridya", "tommorow", "septmber"), so the date reader
 * sees it. A slip as close to two words ("tursday") is read as the likelier, and the other
 * reading comes second.
 */
function slipReadings(text: string): [string, string?] {
    let second: string | undefined;
    const fixed = text.replace(/[a-z0-9]+/gi, (token, offset: number) => {
        const lower = token.toLowerCase();
        const alias = DAY_ALIASES[lower];
        if (alias) return alias;
        if (lower.length < 5 || NOT_SLIPS.has(lower) || SLIP_WORDS.includes(lower)) return token;
        const [first, other] = SLIP_WORDS.filter((word) => oneSlipFrom(lower, word)).sort((a, b) => slipRank(lower, a) - slipRank(lower, b));
        if (first && other && second === undefined) second = `${text.slice(0, offset)}${other}${text.slice(offset + token.length)}`;
        return first ?? token;
    });
    return second === undefined ? [fixed] : [fixed, fixSlips(second)];
}

export function fixSlips(text: string): string {
    return slipReadings(text)[0];
}

/** "at 8" names no half of the day; the words around it usually do. */
export function onTheClock(hour: number, words: string): number {
    if (hour > 12) return hour;
    if (/\b(?:morning|breakfast|brunch)\b/i.test(words)) return hour;
    if (/\b(?:afternoon|evening|tonight|night|dinner|supper|drinks)\b/i.test(words)) return hour === 12 ? 12 : hour + 12;
    if (/\blunch\b/i.test(words)) return hour >= 11 ? hour : hour + 12;
    // Seven to noon reads as the morning; one to six as the afternoon.
    return hour >= 7 ? hour : hour + 12;
}

/** The next time a day of the month comes round: on the 30th, "the 2nd" is next month's. */
function nextDayOfMonth(today: string, day: number): string | undefined {
    let year = Number(today.slice(0, 4));
    let month = Number(today.slice(5, 7)) + (day < Number(today.slice(8, 10)) ? 1 : 0);
    for (let tries = 0; tries < 3; tries += 1, month += 1) {
        if (month > 12) { month = 1; year += 1; }
        if (new Date(Date.UTC(year, month - 1, day)).getUTCDate() === day) return `${year}-${pad(month)}-${pad(day)}`;
    }
    return undefined;
}

function guessSpendingCategory(text: string): string | undefined {
    const lower = text.toLocaleLowerCase();
    return SPENDING.find(([, words]) => words.some((word) => new RegExp(String.raw`\b${word}s?\b`).test(lower)))?.[0];
}

interface FoundWhen {
    readonly date: string;
    readonly hour: number;
    readonly minute: number;
    readonly hasTime: boolean;
    /** How the day was named, if it was: a bare weekday ("friday"), or otherwise ("tomorrow", "12 oct", "next friday"). */
    readonly dayFrom?: "weekday" | "named";
    /** Another day the words could as well mean: "next friday" said on a Tuesday, "tursday". */
    readonly otherDate?: string;
    readonly rest: string;
}

interface WhenOptions {
    /** A bare number at the end is a clock time, as in a line chosen as a plan by hand: "coffee 4". */
    readonly trailingHour?: boolean;
    /** The whole phrase, whose words tell morning from evening: "dinner with Ravi at 8". */
    readonly words?: string;
}

const DAY_TOKEN = String.raw`(?:today|tonight|tomorrow|${WEEKDAY_WORDS}|\d{1,2}(?:st|nd|rd|th)?\s+${MONTH}|${MONTH}\s+\d{1,2}(?:st|nd|rd|th)?)`;
const DAY_RANGE = new RegExp(String.raw`\b(?:from\s+)?(?:on\s+)?(${DAY_TOKEN})\s*(?:to|till|until|through|thru|–|—|-)\s*(?:the\s+)?(${DAY_TOKEN})\b`, "i");
const SPAN_SEPARATOR = String.raw`\s*(?:-|–|—|to|till|until|through|thru)\s*`;
/** "12-18 oct", "12th to 18th of october": days of one month. */
const RANGE_IN_MONTH = new RegExp(String.raw`\b(?:from\s+)?(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)?${SPAN_SEPARATOR}(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?(${MONTH})\b`, "i");
/** "oct 12-18". */
const MONTH_RANGE = new RegExp(String.raw`\b(?:from\s+)?(${MONTH})\s+(\d{1,2})(?:st|nd|rd|th)?${SPAN_SEPARATOR}(\d{1,2})(?:st|nd|rd|th)?\b`, "i");
const FOR_NIGHTS = /\bfor\s+(\d{1,2}|a|one|two|three|four|five|six|seven|eight|nine|ten)\s+(nights?|days?)\b/i;
const COUNTS: Readonly<Record<string, number>> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

/** A span written with a dash or "to" between days: "fri - sun", "12-18 oct". */
function spansDays(text: string): boolean {
    const fixed = fixSlips(text);
    return DAY_RANGE.test(fixed) || RANGE_IN_MONTH.test(fixed) || MONTH_RANGE.test(fixed);
}

/**
 * A day and time, and for a plan over several days its last day: "sat to mon",
 * "from friday till sunday", "12-18 oct", "for 3 nights". The range stays in the phrase
 * as its first day, so the rest of the reading is unchanged.
 */
function findWhenAndUntil(text: string, context: CaptureContext, options: WhenOptions = {}): { found: FoundWhen | undefined; until?: string } {
    const [primary, slipped] = slipReadings(text);
    const reading = spanIn(primary, context, { ...options, words: options.words ?? text });
    if (!reading.found || !slipped || reading.found.otherDate) return reading;
    const other = spanIn(slipped, context, { ...options, words: options.words ?? text }).found;
    return other && other.date !== reading.found.date ? { ...reading, found: { ...reading.found, otherDate: other.date } } : reading;
}

function spanIn(fixed: string, context: CaptureContext, options: WhenOptions): { found: FoundWhen | undefined; until?: string } {
    let body = fixed;
    let lastToken: string | undefined;
    let nights: number | undefined;
    const replace = (match: RegExpExecArray, first: string, last: string) => {
        body = `${body.slice(0, match.index)} ${first} ${body.slice(match.index + match[0].length)}`;
        lastToken = last;
    };
    const inMonth = RANGE_IN_MONTH.exec(body);
    const monthFirst = inMonth ? null : MONTH_RANGE.exec(body);
    const range = inMonth || monthFirst ? null : DAY_RANGE.exec(body);
    if (inMonth?.[1] && inMonth[2] && inMonth[3]) replace(inMonth, `${inMonth[1]} ${inMonth[3]}`, `${inMonth[2]} ${inMonth[3]}`);
    else if (monthFirst?.[1] && monthFirst[2] && monthFirst[3]) replace(monthFirst, `${monthFirst[2]} ${monthFirst[1]}`, `${monthFirst[3]} ${monthFirst[1]}`);
    else if (range?.[1] && range[2]) replace(range, range[1], range[2]);
    else {
        const stay = FOR_NIGHTS.exec(body);
        if (stay?.[1] && stay[2]) {
            const count = COUNTS[stay[1].toLowerCase()] ?? Number(stay[1]);
            nights = /night/i.test(stay[2]) ? count : count - 1;
            body = `${body.slice(0, stay.index)} ${body.slice(stay.index + stay[0].length)}`;
        }
    }
    const found = readWhen(tidy(body), context, options);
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
function findWhen(input: string, context: CaptureContext, options: WhenOptions = {}): FoundWhen | undefined {
    const [text, slipped] = slipReadings(input);
    const found = readWhen(text, context, options);
    if (!found || !slipped || found.otherDate) return found;
    const other = readWhen(slipped, context, options);
    return other && other.date !== found.date ? { ...found, otherDate: other.date } : found;
}

function readWhen(text: string, context: CaptureContext, options: WhenOptions): FoundWhen | undefined {
    const words = options.words ? fixSlips(options.words) : text;
    const today = Temporal.dateInTimeZone(context.now, context.timeZone);
    const weekday = Temporal.isoDateAtNoon(today).getDay();
    let rest = text;
    let date: string | undefined;
    let dayFrom: FoundWhen["dayFrom"];
    let otherDate: string | undefined;
    let hour: number | undefined;
    let minute = 0;
    let evening = false;
    let loose = false;
    const take = (pattern: RegExp, keep: (match: RegExpExecArray) => string = () => ""): RegExpExecArray | null => {
        const match = pattern.exec(rest);
        if (match) rest = `${rest.slice(0, match.index)} ${keep(match)} ${rest.slice(match.index + match[0].length)}`;
        return match;
    };
    const on = (day: string, from: "weekday" | "named" = "named") => { date = day; dayFrom = from; };

    const later = take(RELATIVE);
    if (later?.[1] && later[2]) {
        const count = COUNTS[later[1].toLowerCase()] ?? Number(later[1]);
        const unit = later[2].toLowerCase();
        if (/^(?:min|hour|hr)/.test(unit)) {
            const instant = new Date(context.now.getTime() + count * (unit.startsWith("min") ? 60_000 : 3_600_000));
            const clock = Temporal.zonedParts(instant, context.timeZone);
            on(Temporal.dateInTimeZone(instant, context.timeZone));
            hour = clock.hour;
            minute = clock.minute;
        }
        else on(Temporal.addDays(today, unit.startsWith("week") ? count * 7 : count));
    }

    if (hour === undefined) {
        const time12 = take(TIME_12H);
        const time24 = time12 ? null : take(TIME_24H);
        const midday = time12 || time24 ? null : take(NOON);
        if (time12) {
            hour = Number(time12[1]) % 12 + (time12[3]?.toLowerCase() === "p" ? 12 : 0);
            minute = Number(time12[2] ?? 0);
        }
        else if (time24?.[1]) {
            // "08:30" is the morning as written; "8:30" is read like "at 8".
            hour = time24[1].startsWith("0") ? Number(time24[1]) : onTheClock(Number(time24[1]), words);
            minute = Number(time24[2]);
        }
        else if (midday?.[1]) hour = midday[1].toLowerCase() === "midnight" ? 0 : 12;
    }

    const dayWord = date ? null : take(DAY_WORDS);
    if (dayWord?.[1]) {
        const word = dayWord[1].toLowerCase();
        const offset = word === "day after tomorrow" ? 2 : word === "day before yesterday" ? -2
            : word === "yesterday" || word === "last night" ? -1 : word.startsWith("tom") || word.startsWith("tm") ? 1 : 0;
        on(Temporal.addDays(today, offset));
        evening = word === "tonight" || word === "last night";
    }
    if (!date) {
        const day = take(WEEKDAY);
        if (day?.[1]) {
            const name = day[1].toLowerCase().slice(0, 3);
            const target = WEEKDAYS.findIndex((weekdayName) => weekdayName.startsWith(name));
            const ahead = (target - weekday + 7) % 7;
            if (/\blast\s/i.test(day[0])) on(Temporal.addDays(today, -((weekday - target + 7) % 7 || 7)));
            else if (/\bnext\s/i.test(day[0])) {
                // "next friday" said on a Tuesday: this Friday, or the one after.
                on(Temporal.addDays(today, ahead || 7));
                if (ahead > 0) otherDate = Temporal.addDays(today, ahead + 7);
            }
            else on(Temporal.addDays(today, ahead), "weekday");
        }
    }
    if (!date) {
        const week = take(WEEK_WORDS);
        if (week?.[1]) {
            const word = week[1].toLowerCase().replace(/\s+/g, " ");
            // Sunday is still the weekend; "next" is always the next one to come.
            const saturday = weekday === 0 ? 0 : 6 - weekday;
            const offset = word === "next week" ? (1 - weekday + 7) % 7 || 7
                : word === "next weekend" ? (weekday === 0 ? 6 : weekday === 6 ? 7 : saturday)
                : saturday;
            on(Temporal.addDays(today, offset));
            // On a weekday, "next weekend" may be the coming one or the one after.
            if (word === "next weekend" && weekday >= 1 && weekday <= 5) otherDate = Temporal.addDays(today, offset + 7);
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
            on(candidate);
        }
    }
    if (!date) {
        const ordinal = take(ORDINAL_DAY);
        const day = ordinal ? nextDayOfMonth(today, Number(ordinal[1])) : undefined;
        if (day) on(day);
    }

    if (hour === undefined) {
        // "dinner 8" keeps its meal; only the hour is taken.
        const said = take(AT_HOUR) ?? take(MEAL_HOUR, (match) => match[0].replace(/\d+$/, "")) ?? (options.trailingHour ? take(TRAILING_HOUR) : null);
        const value = Number(said?.[1] ?? said?.[2]);
        if (said && value >= 1 && value <= 23) {
            hour = onTheClock(value, words);
            loose = true;
        }
    }
    if (hour === undefined) {
        const part = take(PART_OF_DAY);
        if (part) hour = { morning: 9, afternoon: 14, evening: 18, night: 20 }[part[1]?.toLowerCase() as "morning"] ?? undefined;
        else if (evening) hour = 20;
        else if (!date) return undefined;
    }
    // "at 8 in the evening": the words that told the hour are part of the time.
    else if (loose) take(PART_OF_DAY);
    const hasTime = hour !== undefined;
    if (!date) {
        // A time with no day means the next time that clock time comes round.
        const clock = Temporal.zonedParts(context.now, context.timeZone);
        const passed = (hour ?? 0) < clock.hour || ((hour ?? 0) === clock.hour && minute <= clock.minute);
        date = passed ? Temporal.addDays(today, 1) : today;
    }
    return { date, hour: hour ?? 12, minute, hasTime, ...(dayFrom ? { dayFrom } : {}), ...(otherDate ? { otherDate } : {}), rest: tidy(rest.replace(/\s+(at|on|by|around)\s*$/i, "")) };
}

/** A day named in the words ("tomorrow", "on friday", "the 12th"), and the words without it. For questions to the + bar. */
export function dayIn(text: string, context: CaptureContext): { readonly date: string; readonly rest: string } | undefined {
    const found = findWhen(text, context);
    return found?.dayFrom && !found.hasTime ? { date: found.date, rest: found.rest } : undefined;
}

/** A day and/or a time in the words ("friday 9pm", "9pm", "tomorrow"), for moving a plan. */
export function whenIn(text: string, context: CaptureContext): { readonly date?: string; readonly hour?: number; readonly minute?: number; readonly dayFrom?: "weekday" | "named"; readonly otherDate?: string; readonly rest: string } | undefined {
    const found = findWhen(text, context);
    if (!found) return undefined;
    return {
        ...(found.dayFrom ? { date: found.date, dayFrom: found.dayFrom } : {}),
        ...(found.hasTime ? { hour: found.hour, minute: found.minute } : {}),
        ...(found.otherDate ? { otherDate: found.otherDate } : {}),
        rest: found.rest,
    };
}

/** Several days ("12-18 oct", "fri to sun", "friday for 3 nights"): the first and the last, and the words without them. */
export function daysIn(text: string, context: CaptureContext): { readonly date: string; readonly until: string; readonly rest: string } | undefined {
    const { found, until } = findWhenAndUntil(text, context);
    return found && until ? { date: found.date, until, rest: found.rest } : undefined;
}

/** The kind of spending some words are about: "taxis" are Transport. */
export function spendingCategoryOf(words: string): string | undefined {
    return guessSpendingCategory(words);
}

/** The day money was spent or someone was met: a bare weekday is the last one; a day still to come is not a past day. */
function dayGone(found: FoundWhen, context: CaptureContext): string | undefined {
    const today = Temporal.dateInTimeZone(context.now, context.timeZone);
    if (found.date <= today) return found.date;
    return found.dayFrom === "weekday" ? Temporal.addDays(found.date, -7) : undefined;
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

/**
 * A block of several lists, written or pasted as one: lines broken by new lines, semicolons, or a
 * full stop before a capital ("Medicines - crocin, dolo; Clothes - 3 shirts. Books"). It is a block
 * only if it says so: some part has a heading of its own, or every part is a list of two or more
 * things ("brush; soap; paste" stays one list). Nothing in it may be money, a time or a stretch of
 * days, and no part may read as a sentence: then it is no list of things at all.
 */
function listBlock(input: string, context: CaptureContext): CaptureIntent | undefined {
    // Read at every keystroke: a line with no break in it is no block, and costs nothing more.
    if (!/[;\r\n]|\.\s+\p{Lu}/u.test(input)) return undefined;
    const parts = input.split(/\s*[;\r\n]+\s*|(?<=[\p{L}\d)?])\.\s+(?=\p{Lu})/u).map((part) => tidy(part.replace(/^\s*[-*•]\s+/, ""))).filter((part) => MEANINGFUL.test(part));
    if (parts.length < 2) return undefined;
    const lines: ListLine[] = [];
    for (const part of parts) {
        if (CURRENCY_WORD.test(part)) return undefined;
        const heading = GROUP_HEADING.exec(part);
        const named = heading?.[1] && heading[2] && !EXPLICIT_PREFIX.test(part) ? heading[1] : undefined;
        const body = named && heading?.[2] ? heading[2] : part;
        // A list is short names; a part with a long run of words is a sentence.
        if (!body.replace(/\([^)]*\)/g, "").split(LIST_SEPARATORS).every((name) => name.trim().split(/\s+/).length <= 5)) return undefined;
        if (spansDays(part) || findWhen(part, context)) return undefined;
        const items = splitThings(body).map(thingFrom).filter((item): item is ThingLine => item !== undefined);
        if (!items.length) return undefined;
        lines.push({ ...(named ? { group: sentence(named) } : {}), items });
    }
    if (!lines.some((line) => line.group) && !lines.every((line) => line.items.length >= 2)) return undefined;
    const items = lines.flatMap((line) => line.items);
    return { kind: "thing", text: items.map((item) => item.name).join(", "), items, lists: lines };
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
    return onOtherDay({
        kind: "expense",
        planned: true,
        text: title || sentence(body),
        ...(money ? { amount: money.amount } : {}),
        ...(found ? { when: found.date } : {}),
    }, found);
}

function looksLikeList(text: string, context: CaptureContext): boolean {
    if (!/,|;|\s[-–—]\s|:/.test(text)) return false;
    if (CURRENCY_WORD.test(text)) return false;
    // "fri - sun" is a span of days, not a list.
    if (spansDays(text)) return false;
    const when = findWhen(text, context);
    if (when?.hasTime) return false;
    // A list is short names; a sentence with a comma in it is prose.
    const body = GROUP_HEADING.exec(text)?.[2] ?? text;
    const parts = body.replace(/\([^)]*\)/g, "").split(LIST_SEPARATORS);
    return parts.every((part) => part.trim().split(/\s+/).length <= 5);
}

function asExpense(amount: number, text: string, day?: string): CaptureIntent {
    const note = sentence(text);
    const category = guessSpendingCategory(note);
    return { kind: "expense", text: note, amount, ...(category ? { category } : {}), ...(day ? { when: day } : {}) };
}

/** Money spent, on the day it names: "₹450 taxi yesterday". Money for a day still to come is money still to pay. */
function asSpending(money: FoundMoney, context: CaptureContext): CaptureIntent {
    const found = findWhen(money.rest, context);
    return found?.dayFrom ? spentOn(money.amount, found.rest || money.rest, found, context) : asExpense(money.amount, money.rest);
}

function spentOn(amount: number, words: string, found: FoundWhen, context: CaptureContext): CaptureIntent {
    const day = dayGone(found, context);
    return day ? asExpense(amount, words, day) : { kind: "expense", planned: true, text: sentence(words), amount, when: found.date };
}

function withWhen(kind: "event" | "task", text: string, context: CaptureContext, options: WhenOptions = {}): CaptureIntent {
    const { found, until } = kind === "event" ? findWhenAndUntil(text, context, options) : { found: findWhen(text, context, options), until: undefined };
    const title = (words: string) => sentence(kind === "task" ? words.replace(TASK_LEAD, "") : words);
    if (!found) return { kind, text: title(text) };
    // A task given only a day is due that day; midnight marks "no particular time".
    const hour = kind === "task" && !found.hasTime ? 0 : found.hour;
    return onOtherDay({
        kind,
        text: title(found.rest || text),
        when: `${found.date}T${pad(hour)}:${pad(found.minute)}`,
        hasTime: found.hasTime,
        ...(until ? { until } : {}),
    }, found);
}

/** When the words could as well mean another day, the same reading on that day is offered. */
function onOtherDay(intent: CaptureIntent, found: FoundWhen | undefined): CaptureIntent {
    if (!found?.otherDate || !intent.when) return intent;
    const shift = Temporal.dayDistance(found.date, found.otherDate);
    return orElse(intent, {
        ...intent,
        when: `${found.otherDate}${intent.when.slice(10)}`,
        ...(intent.until ? { until: Temporal.addDays(intent.until, shift) } : {}),
    });
}

/** The guess, with the other reading offered beside it. */
function orElse(guess: CaptureIntent, other: CaptureIntent): CaptureIntent {
    const { alternative, ...reading } = other;
    return { ...guess, alternative: reading };
}

interface FoundMoney {
    readonly amount: number;
    readonly rest: string;
    /** A bare number after the words, with no currency: "coffee 4". */
    readonly bareAfter?: boolean;
}

/** An amount and what it was for. With `spent`, a bare number is money whatever the words ("spent 450 on a sweater"). */
function findMoney(raw: string, spent = false): FoundMoney | undefined {
    const text = raw.replace(THOUSANDS, (_, digits: string) => String(Math.round(Number(digits) * 1000)));
    const found = moneyIn(text, spent);
    return found && { ...found, rest: tidy(found.rest.replace(/^(?:on|for)\s+/i, "").replace(/\s+(?:on|for|at)$/i, "")) };
}

function moneyIn(text: string, spent: boolean): FoundMoney | undefined {
    const leading = MONEY_LEADING.exec(text);
    if (leading?.[1] && leading[2]) return { amount: parseAmount(leading[1]), rest: leading[2] };
    const suffix = MONEY_SUFFIX_CURRENCY.exec(text);
    if (suffix?.[1] && suffix[2]) return { amount: parseAmount(suffix[1]), rest: suffix[2] };
    const trailing = MONEY_TRAILING.exec(text);
    if (trailing?.[1] && trailing[2]) return { amount: parseAmount(trailing[2]), rest: trailing[1] };
    const lastSuffix = MONEY_LAST_SUFFIX_CURRENCY.exec(text);
    if (lastSuffix?.[1] && lastSuffix[2]) return { amount: parseAmount(lastSuffix[2]), rest: lastSuffix[1] };
    // Without a currency sign, only treat a number as money when the words are about spending.
    const bareLeading = BARE_NUMBER_LEADING.exec(text);
    const bareTrailing = BARE_NUMBER_TRAILING.exec(text);
    const bare: FoundMoney | undefined = bareLeading?.[1] && bareLeading[2] ? { amount: parseAmount(bareLeading[1]), rest: bareLeading[2] }
        : bareTrailing?.[1] && bareTrailing[2] && !BEFORE_A_CLOCK.test(bareTrailing[1]) ? { amount: parseAmount(bareTrailing[2]), rest: bareTrailing[1], bareAfter: true } : undefined;
    if (bare && (spent || (guessSpendingCategory(bare.rest) && !guessItemCategory(bare.rest)))) return bare;
    return undefined;
}

export function parseCapture(input: string, context: CaptureContext): CaptureIntent | undefined {
    const block = listBlock(input, context);
    if (block) return block;
    const text = tidy(input);
    // "dinner 8pm, remind me 30 min before": the reminder is read off a plan with a time.
    const remind = REMIND.exec(text);
    const reminded = remind && remind.index > 0 ? readCapture(text.slice(0, remind.index), context) : undefined;
    // Without a time there is nothing to remind before; the words still aren't part of the title.
    const read = reminded?.hasTime && (reminded.kind === "event" || (reminded.kind === "person" && reminded.expected))
        ? { ...reminded, remind: reminderMinutes(remind) }
        : reminded ?? readCapture(text, context);
    return read && offerNewKinds(read, text, context);
}

/**
 * A new kind takes the guess only when the line is unmistakable: an explicit word, or something
 * of yours ("did yoga" with a yoga habit). Otherwise it is offered beside the guess, so lines
 * keep the meaning they had: "passport Z1234567" stays a thing, with the document offered;
 * a stay over days with no journey in view offers a new journey.
 */
function offerNewKinds(read: CaptureIntent, text: string, context: CaptureContext): CaptureIntent {
    if (read.alternative) return read;
    if (read.kind !== "document" && DOCUMENT_WORD.test(text) && referenceIn(text)) return orElse(read, asDocument(text));
    if (context.noJourney && read.kind === "event" && read.until && read.when) {
        return orElse(read, { kind: "journey", text: read.text, when: read.when.slice(0, 10), until: read.until });
    }
    return read;
}

function readCapture(input: string, context: CaptureContext): CaptureIntent | undefined {
    let text = tidy(input);
    // Words or numbers make a line mean something; punctuation alone ("?", "-") does not.
    if (!MEANINGFUL.test(text)) return undefined;

    const prefix = EXPLICIT_PREFIX.exec(text);
    if (prefix) {
        text = tidy(text.slice(prefix[0].length));
        const word = prefix[1]?.toLowerCase() ?? "";
        if (word === "goal" || word === "intention") return text ? { kind: "rhythm", text: sentence(text) } : undefined;
        const forced = ({ note: "note", task: "task", todo: "task", pack: "thing", thing: "thing", plan: "event", event: "event", spent: "expense", expense: "expense", habit: "rhythm", person: "person", journey: "journey", trip: "journey", document: "document", doc: "document" } as const)[word as "note"];
        if (text) return captureAs(text, forced, context);
    }

    const journey = NEW_JOURNEY.exec(text);
    if (journey) return asJourney(journey[1] ?? "", context);
    if (DOCUMENT_WORD.test(text) && referenceIn(text) && DOCUMENT_MARKER.test(text)) return asDocument(text);
    const kept = asCheckIn(text, context);
    if (kept) return kept;
    const visit = asVisit(text, context);
    if (visit) return visit;
    const budget = asBudget(text);
    if (budget) return budget;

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

    const spent = SPENT.exec(text);
    const paid = spent?.[1] ? findMoney(spent[1], true) : undefined;
    if (paid && paid.amount > 0 && !TIME_SPENT.test(paid.rest)) return asSpending(paid, context);

    const bought = /^(?:bought|got|picked up)\s+(?:a\s+|an\s+|some\s+)?(.+)$/i.exec(text);
    if (bought?.[1] && !findMoney(text)) return { ...asThing(bought[1]), acquired: true };

    const money = findMoney(text);
    if (money && money.amount > 0) {
        if (money.bareAfter && Number.isInteger(money.amount) && money.amount <= 12) {
            // "dinner 8", "coffee 4": a time or an amount. Both are offered; a meal is more likely a time.
            const time = withWhen("event", text, context, { trailingHour: true });
            return MEAL.test(money.rest) ? orElse(time, asSpending(money, context)) : orElse(asSpending(money, context), time);
        }
        return asSpending(money, context);
    }
    // "lunch 300 friday": the day can come after the amount.
    const day = findWhen(text, context);
    const beforeDay = day?.dayFrom && !day.hasTime ? findMoney(day.rest) : undefined;
    if (day && beforeDay && beforeDay.amount > 0) {
        if (beforeDay.bareAfter && Number.isInteger(beforeDay.amount) && beforeDay.amount <= 12) {
            // "museum 2 tomorrow": two o'clock or two to pay. Before a day to come it is more likely a time;
            // after a day gone ("taxi 8 yesterday"), money.
            const time = withWhen("event", text, context, { trailingHour: true });
            const money = spentOn(beforeDay.amount, beforeDay.rest, day, context);
            return day.date >= Temporal.dateInTimeZone(context.now, context.timeZone) ? orElse(time, money) : orElse(money, time);
        }
        return spentOn(beforeDay.amount, beforeDay.rest, day, context);
    }

    // "buy sunscreen" is a belonging still to get; "buy tickets" stays a to-do.
    const toGet = TO_GET_PREFIX.exec(text);
    const wanted = toGet ? text.slice(toGet[0].length) : "";
    if (toGet && !findWhen(text, context) && !BOOKED.test(wanted) && guessItemCategory(wanted)) return asThing(text);

    // Something lasting several days is a plan, never a to-do: "book fair fri to sun".
    if ((spansDays(text) || FOR_NIGHTS.test(text)) && findWhen(text, context)) return withWhen("event", text, context);

    const words = text.split(/\s+/).length;
    if (words >= 9 || text.length > 70) return { kind: "note", text: sentence(text) };
    const when = findWhen(text, context);
    // The day can come first: "tomorrow call the bank", "in 2 days renew insurance".
    if (TASK_PATTERN.test(text) || (when && TASK_PATTERN.test(when.rest))) return withWhen("task", text, context);
    if (when) return withWhen("event", text, context);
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
            return asCheckIn(text, context) ?? asHabit(text) ?? { kind, text: sentence(hope?.[1] ?? text) };
        }
        case "person": return asVisit(text, context) ?? asPerson(text, context) ?? asPersonLoosely(text, context);
        case "journey": return asJourney(NEW_JOURNEY.exec(text)?.[1] ?? text, context);
        case "document": return asDocument(text);
        // Chosen as a plan or to-do by hand, a bare number at the end is its hour: "coffee 4".
        case "task": return withWhen("task", text, context, { trailingHour: true });
        case "event": return withWhen("event", text, context, { trailingHour: true });
        case "expense": {
            const money = findMoney(text) ?? (() => {
                const match = /(\d[\d,]*(?:\.\d{1,2})?)/.exec(text);
                return match?.[1] ? { amount: parseAmount(match[1]), rest: tidy(text.replace(match[0], "").replace(CURRENCY_WORD, "")) } : undefined;
            })();
            return money ? asSpending({ ...money, rest: money.rest || text }, context) : { kind, text: sentence(text) };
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
        // "met Ana yesterday at the café": the day is when, not part of her name.
        const found = findWhen(met[1], context, { words: text });
        const day = found ? dayGone(found, context) : undefined;
        const { names, rest, joiner } = splitNames(found?.rest || met[1]);
        if (!names.length || names.some((name) => name.split(" ").length > 4 || /\d/.test(name))) return undefined;
        return {
            kind: "person", text: names.join(", "), names,
            ...(rest && joiner === "at" ? { place: rest } : rest ? { detail: rest } : {}),
            ...(found && day && (found.dayFrom || found.hasTime) ? { when: `${day}T${pad(found.hour)}:${pad(found.minute)}`, hasTime: found.hasTime } : {}),
        };
    }
    const expect = EXPECT.exec(text);
    if (expect?.[1] && expect[2]) {
        const { found, until } = findWhenAndUntil(expect[2], context, { trailingHour: true, words: text });
        const body = found?.rest ?? expect[2];
        if (NOT_A_NAME.test(body)) return undefined;
        const { names, rest, joiner } = splitNames(body);
        // A number is never part of a name: "coffee with Ana 3.5" is money.
        if (!names.length || names.some((name) => name.split(" ").length > 3 || /\d/.test(name))) return undefined;
        const verb = expect[1].toLowerCase() === "meeting" ? "meet" : expect[1].toLowerCase() === "stay with" ? "staying with" : expect[1].toLowerCase();
        return onOtherDay({
            kind: "person", expected: true, text: names.join(", "), names,
            planTitle: sentence(`${verb} ${names.join(" and ")}`),
            ...(rest && joiner === "at" ? { place: rest } : rest ? { detail: rest } : {}),
            ...(found ? { when: `${found.date}T${found.hasTime ? `${pad(found.hour)}:${pad(found.minute)}` : "00:00"}`, hasTime: found.hasTime } : {}),
            ...(until ? { until } : {}),
        }, found);
    }
    return undefined;
}

/** Someone met or to meet, when the line says so in the app's words ("met …", "meet …", "dinner with …"). */
export function personIn(text: string, context: CaptureContext): CaptureIntent | undefined {
    return asPerson(tidy(text), context);
}

/** Chosen as "Person" by hand: with a day it's someone to meet, otherwise someone met ("Ana - guide"). */
function asPersonLoosely(text: string, context: CaptureContext): CaptureIntent {
    const { found, until } = findWhenAndUntil(text, context, { trailingHour: true });
    if (found) {
        const { names, rest, joiner } = splitNames(found.rest || text);
        const list = names.length ? names : [sentence(found.rest || text)];
        return onOtherDay({
            kind: "person", expected: true, text: list.join(", "), names: list, planTitle: sentence(`meet ${list.join(" and ")}`),
            ...(rest && joiner === "at" ? { place: rest } : {}),
            when: `${found.date}T${found.hasTime ? `${pad(found.hour)}:${pad(found.minute)}` : "00:00"}`, hasTime: found.hasTime,
            ...(until ? { until } : {}),
        }, found);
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

// ---------------------------------------------------------------- journeys, documents, habits kept, places, budget, reminders

const NEW_JOURNEY = /^(?:new|start a|plan a)\s+(?:journey|trip)\b\s*[:\-]?\s*(.*)$/i;

/** "Goa 12-18 oct": a journey's name and its days, the first and the last. */
function asJourney(words: string, context: CaptureContext): CaptureIntent {
    const { found, until } = findWhenAndUntil(words, context);
    const name = sentence((found?.rest ?? words).replace(/^(?:to|for)\s+/i, ""));
    return { kind: "journey", text: name || "New journey", ...(found ? { when: found.date, until: until ?? found.date } : {}) };
}

const DOCUMENT_WORD = /\b(?:passport|visa|tickets?|boarding pass|e-?ticket|pnr|booking|reservation|voucher|confirmation|insurance|permit|licen[cs]e|id card|aadhaar|pan card)\b/i;
/** Words that say a line is about a document's details: "no.", "ref", "PNR", "expires". */
const DOCUMENT_MARKER = /(?:\b(?:no\.?|number|ref(?:erence)?|pnr|code|expires?|expiry|valid (?:till|until|to))\b|#)/i;
/** A reference: five or more letters and digits, with at least one digit ("Z1234567", "AB12CD9"). */
const REFERENCE = /\b(?=[A-Z0-9-]*\d)[A-Z0-9][A-Z0-9-]{4,}\b/gi;
const EXPIRES = /\b(?:expires?|expiry|exp\.?|valid (?:till|until|to))\s*(?:on\s+|in\s+)?(.+)$/i;
const DOCUMENT_TITLES: Readonly<Record<DocumentKind, string>> = { passport: "Passport", ticket: "Ticket", booking: "Booking", insurance: "Insurance", permit: "Permit", other: "Document" };

/** A reference in the words, but not a date ("12-18") or a year. */
function referenceIn(text: string): string | undefined {
    return [...text.matchAll(REFERENCE)].map((match) => match[0]).find((token) => !/^\d{1,2}-\d{1,2}$/.test(token) && !/^\d{4}$/.test(token));
}

/** "passport Z1234567 expires 2031", "doc: Goa flight PNR AB12CD". */
function asDocument(text: string): CaptureIntent {
    const body = tidy(text.replace(/^(?:document|doc)\s*[:\-]\s*/i, ""));
    const expiry = EXPIRES.exec(body);
    const before = expiry ? tidy(body.slice(0, expiry.index)) : body;
    const reference = referenceIn(before);
    const documentKind = guessDocumentKind(body);
    const words = tidy((reference ? before.replace(reference, " ") : before).replace(/(?:\b(?:no\.?|number|ref(?:erence)?|code|pnr)\b|#)\s*[:\-]?/gi, " "));
    return {
        kind: "document",
        text: sentence(words) || DOCUMENT_TITLES[documentKind],
        documentKind,
        ...(reference ? { reference: reference.toUpperCase() } : {}),
        ...(expiry?.[1] ? { expires: tidy(expiry[1]) } : {}),
    };
}

const KEPT = /^(?:did|done|kept|finished|✓|✔)\s*[:\-]?\s*(.+)$|^(.+?)\s*(?:done|✓|✔)$/i;

/** "stretched" for "Stretch", "walked by the river" for "Walk by the river". */
function pastOf(said: string, title: string): boolean {
    const [typed = "", ...rest] = said.split(" ");
    const [word = "", ...others] = title.split(" ");
    if (rest.join(" ") !== others.join(" ") || word.length < 2) return false;
    return typed === `${word}ed` || typed === `${word}d` || typed === `${word}${word.slice(-1)}ed` || (word.endsWith("y") && typed === `${word.slice(0, -1)}ied`);
}

/** "did yoga", "yoga done", "stretched yesterday": one of the journey's own habits, kept on a day. */
function asCheckIn(text: string, context: CaptureContext): CaptureIntent | undefined {
    if (!context.habits?.length) return undefined;
    const found = findWhen(text, context);
    const words = found?.dayFrom ? found.rest : text;
    const kept = KEPT.exec(words);
    const said = tidy(kept?.[1] ?? kept?.[2] ?? words).toLowerCase().replace(/^(?:my|the|some)\s+/, "");
    const habit = context.habits.find((title) => {
        const name = title.toLowerCase();
        const same = said === name || said.startsWith(`${name} `) || name.startsWith(`${said} `);
        return kept ? same : pastOf(said, name);
    });
    if (!habit) return undefined;
    const day = found?.dayFrom ? dayGone(found, context) : undefined;
    return { kind: "rhythm", checkIn: true, text: habit, ...(day ? { when: day } : {}) };
}

const VISITED = /^(?:visited|been to|went to see)\s+(.+)$/i;

/** "visited the fort yesterday": a place, and when. */
function asVisit(text: string, context: CaptureContext): CaptureIntent | undefined {
    const visited = VISITED.exec(text);
    if (!visited?.[1]) return undefined;
    const found = findWhen(visited[1], context);
    const day = found?.dayFrom ? dayGone(found, context) : undefined;
    const place = sentence(found?.dayFrom ? found.rest : visited[1]);
    if (!place) return undefined;
    return { kind: "person", visited: true, text: place, place, ...(day ? { when: `${day}T12:00` } : {}) };
}

const BUDGET = /^(?:(?:trip|journey|total|my|our|the)\s+)?budget(?:\s+is|\s+of)?\s*[:\-]?\s*(.+)$|^(.+?)\s+budget$/i;
const BUDGET_AMOUNT = /^(?:₹|rs\.?|inr|\$|usd|€|eur|£|gbp|¥)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k)?\s*(?:₹|rs\.?|inr|rupees|dollars|euros|usd|eur)?$/i;

/** "budget 20k", "₹40,000 budget": the journey's budget, set. */
function asBudget(text: string): CaptureIntent | undefined {
    const budget = BUDGET.exec(text);
    const amount = BUDGET_AMOUNT.exec(tidy(budget?.[1] ?? budget?.[2] ?? ""));
    if (!amount?.[1]) return undefined;
    const value = parseAmount(amount[1]) * (amount[2] ? 1000 : 1);
    return value > 0 ? { kind: "expense", budget: true, text: "Budget", amount: value } : undefined;
}

const REMIND = /\s*[,;]?\s*(?:and\s+)?remind me(?:\s+(\d{1,3}|an?|one|half an?)\s*(minutes?|mins?|m|hours?|hrs?|h))?(?:\s+(?:before|earlier|ahead))?\s*$/i;

/** "remind me" is half an hour before; "remind me an hour before" is sixty minutes. */
function reminderMinutes(match: RegExpExecArray | null): number {
    if (!match?.[1] || !match[2]) return 30;
    const count = /^half/i.test(match[1]) ? 0.5 : COUNTS[match[1].toLowerCase()] ?? Number(match[1]);
    return Math.round(count * (/^h/i.test(match[2]) ? 60 : 1));
}

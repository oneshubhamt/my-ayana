import { Temporal } from "../foundation";
import { pad, tidy } from "./text";

/**
 * Days and times as they are written: "friday 9pm", "tomorrow", "the 12th", "in 2 hours",
 * "12-18 oct", "fri to sun", "for 3 nights", with the slips quick typing leaves in them
 * ("fridya", "tommorow"). Read in the journey's time zone, and given back with the words that
 * remain, so the rest of a line can be read on its own.
 */

/** Now, and where: what a day or time is read against. */
export interface Clock {
    readonly now: Date;
    readonly timeZone: string;
}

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
    // Words for a part of the day: the morning's (breakfast, waking, sunrise) and the evening's (dinner, sunset).
    if (/\b(?:morning|breakfast|brunch|wake|wakes|waking|woke|alarm|sunrise|dawn)\b/i.test(words)) return hour;
    if (/\b(?:afternoon|evening|tonight|night|dinner|supper|drinks|sunset|dusk)\b/i.test(words)) return hour === 12 ? 12 : hour + 12;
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


export interface FoundWhen {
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

export interface WhenOptions {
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
export const FOR_NIGHTS = /\bfor\s+(\d{1,2}|a|one|two|three|four|five|six|seven|eight|nine|ten)\s+(nights?|days?)\b/i;
/** Counts said in words, as days, nights and minutes are counted. */
export const COUNTS: Readonly<Record<string, number>> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

/** A span written with a dash or "to" between days: "fri - sun", "12-18 oct". */
export function spansDays(text: string): boolean {
    const fixed = fixSlips(text);
    return DAY_RANGE.test(fixed) || RANGE_IN_MONTH.test(fixed) || MONTH_RANGE.test(fixed);
}

/**
 * A day and time, and for a plan over several days its last day: "sat to mon",
 * "from friday till sunday", "12-18 oct", "for 3 nights". The range stays in the phrase
 * as its first day, so the rest of the reading is unchanged.
 */
export function findWhenAndUntil(text: string, context: Clock, options: WhenOptions = {}): { found: FoundWhen | undefined; until?: string } {
    const [primary, slipped] = slipReadings(text);
    const reading = spanIn(primary, context, { ...options, words: options.words ?? text });
    if (!reading.found || !slipped || reading.found.otherDate) return reading;
    const other = spanIn(slipped, context, { ...options, words: options.words ?? text }).found;
    return other && other.date !== reading.found.date ? { ...reading, found: { ...reading.found, otherDate: other.date } } : reading;
}

function spanIn(fixed: string, context: Clock, options: WhenOptions): { found: FoundWhen | undefined; until?: string } {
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
    const read = readWhen(tidy(body), context, options);
    if (!read) return { found: read };
    // "for 3 nights from friday": a stay's first day; the "from" is no part of what remains.
    const found = nights ? { ...read, rest: tidy(read.rest.replace(/(?:^|\s+)from\s*$/i, "")) } : read;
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
export function findWhen(input: string, context: Clock, options: WhenOptions = {}): FoundWhen | undefined {
    const [text, slipped] = slipReadings(input);
    const found = readWhen(text, context, options);
    if (!found || !slipped || found.otherDate) return found;
    const other = readWhen(slipped, context, options);
    return other && other.date !== found.date ? { ...found, otherDate: other.date } : found;
}

function readWhen(text: string, context: Clock, options: WhenOptions): FoundWhen | undefined {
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
        date = nextClock(hour ?? 0, minute, context);
    }
    return { date, hour: hour ?? 12, minute, hasTime, ...(dayFrom ? { dayFrom } : {}), ...(otherDate ? { otherDate } : {}), rest: tidy(rest.replace(/(?:^|\s+)(?:at|on|by|around)\s*$/i, "")) };
}

/** The next time a clock time comes round: today if it is still to come, else tomorrow. */
export function nextClock(hour: number, minute: number, context: Clock): string {
    const today = Temporal.dateInTimeZone(context.now, context.timeZone);
    const clock = Temporal.zonedParts(context.now, context.timeZone);
    const passed = hour < clock.hour || (hour === clock.hour && minute <= clock.minute);
    return passed ? Temporal.addDays(today, 1) : today;
}

/** A day named in the words ("tomorrow", "on friday", "the 12th"), and the words without it. For questions to the + bar. */
export function dayIn(text: string, context: Clock): { readonly date: string; readonly rest: string } | undefined {
    const found = findWhen(text, context);
    return found?.dayFrom && !found.hasTime ? { date: found.date, rest: found.rest } : undefined;
}

/** A day and/or a time in the words ("friday 9pm", "9pm", "tomorrow"), for moving a plan. */
export function whenIn(text: string, context: Clock): { readonly date?: string; readonly hour?: number; readonly minute?: number; readonly dayFrom?: "weekday" | "named"; readonly otherDate?: string; readonly rest: string } | undefined {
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
export function daysIn(text: string, context: Clock): { readonly date: string; readonly until: string; readonly rest: string } | undefined {
    const { found, until } = findWhenAndUntil(text, context);
    return found && until ? { date: found.date, until, rest: found.rest } : undefined;
}

/** The day money was spent or someone was met: a bare weekday is the last one; a day still to come is not a past day. */
export function dayGone(found: FoundWhen, context: Clock): string | undefined {
    const today = Temporal.dateInTimeZone(context.now, context.timeZone);
    if (found.date <= today) return found.date;
    return found.dayFrom === "weekday" ? Temporal.addDays(found.date, -7) : undefined;
}


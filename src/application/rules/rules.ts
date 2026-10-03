import { parseAct } from "../reading/act";
import { journeyIn, jumpIn, normalize, spentAsk, type Ask, type AskContext } from "../reading/ask";
import { Temporal } from "../foundation";
import { guessItemCategory } from "../things/knowledge";
import { anyAmount, CURRENCY_WORD } from "../language/money";
import { meaningful, sentence, tidy } from "../language/text";
import { dayIn, findWhen, FOR_NIGHTS, spansDays, type Clock } from "../language/time";
import { asPrefixed, inOwnWords, prefixed, remindable, reminderIn, withNewKinds } from "../reading/explicit";
import type { CaptureContext, CaptureIntent } from "../reading/intent";
import { asHabit, asHope, asPerson, asSpending, asThing, asThings, captureAs, moneyOf, onOtherDay, orElse, spentOn, withWhen } from "../reading/kinds";
import type { LineReading, ReadOptions, ReaderContext, ReaderEngine } from "../reading/reading";
import { GROUP_HEADING, parseThingsLine, TO_GET_PREFIX } from "../things/lines";

/**
 * The first reader, kept beside the lattice, isolated, to compare against: ordered rules, the first that
 * fits wins. A question first, then an act on something kept (with a journey in view), then
 * something to keep. Nothing else depends on this folder: the reading builders it uses are
 * shared (reading/), and removing it is removing the folder and its entry in READER_ENGINES.
 */
export const rulesEngine: ReaderEngine = {
    name: "rules",
    read(text: string, context: ReaderContext, options: ReadOptions = {}): LineReading {
        if (!text.trim()) return { as: "nothing" };
        if (options.chosen) return { as: "keep", intent: options.chosen };
        if (options.kind) return { as: "keep", intent: captureAs(text, options.kind, context) };
        const ask = parseAsk(text, context);
        if (ask) return { as: "ask", ask };
        const keep = parseCapture(text, context);
        const act = context.inJourney ? parseAct(text, context) : undefined;
        if (act) return { as: "act", act, ...(keep ? { otherwise: keep } : {}) };
        return keep ? { as: "keep", intent: keep } : { as: "nothing" };
    },
};

/** The first reader's questions: a fixed list of ways to ask, each a pattern. */
const ASKING = /^(?:how|what|what's|whats|when|where|who|who's|whos|which|any|anything|do|did|open|go|show|take me|jump|switch)\b/i;
const SPENT_ASKED = /^(?:how much|what(?:'s|s| is| did| have)?|show me)\b.*\b(?:spen[dt]|spending|paid|cost)\b|^how much\s+(?:on|for)\b/i;
const DAY = /^(?:what(?:'s|s| is)?\s+(?:on\s+|happening\s+|planned\s+|up\s+|the plan\s+)?(?:for\s+)?|what am i doing\s+|what do i have\s+|anything\s+(?:on\s+|planned\s+)?(?:for\s+)?|show me\s+)(.+)$/i;
const NEXT = /^(?:what(?:'s|s| is)\s+(?:next|coming up)|what now)$/i;
const LEFT = /^what(?:'s|s| is)\s+(?:still\s+)?(?:left|remaining)(?:\s+to\s+(?:pack|get))?$|^what (?:haven't i|have i not|do i still need to|still needs to be) pack(?:ed)?$|^(?:anything|what(?:'s|s| is)?)\s+(?:still\s+)?(?:left\s+)?to pack$|^what(?:'s|s| is) not packed$/i;
const OWED = /^(?:what|how much)\s+(?:do|does|did)\s+(?:i|we)\s+(?:still\s+)?(?:owe|have to pay|need to pay)\b|^do (?:i|we) (?:still )?owe\b|^what(?:'s|s| is)\s+(?:still\s+)?(?:to pay|owed|unpaid|due)$|^who (?:do|does) (?:i|we) (?:still\s+)?(?:owe|have to pay)\b/i;
const TODO = /^what(?:'s|s| is)\s+(?:left\s+|still\s+)?to do$|^what do i (?:still\s+)?(?:have|need) to do\b|^any\s+to-?dos?$|^what(?:'s|s| is) overdue$/i;
const MEETING = /^who(?:'s|s| is| am i| are we| do i| will i)?\s+(?:meeting|seeing|expected|coming|meet|see)\b/i;

/** What a question or jump in the + bar asks for, as the first reader read it; undefined when the line is something to keep. */
export function parseAsk(input: string, context: AskContext): Ask | undefined {
    const text = normalize(input);
    if (!ASKING.test(text)) return undefined;
    const jump = jumpIn(text, context);
    if (jump) return jump;
    const { tripId, words } = journeyIn(text, context);
    const about = tripId ? { tripId } : {};
    if (NEXT.test(words)) return { kind: "next", ...about };
    if (LEFT.test(words)) return { kind: "left", ...about };
    if (OWED.test(words)) return { kind: "owed", ...about };
    if (TODO.test(words)) return { kind: "todo", ...about };
    if (MEETING.test(words)) return { kind: "meeting", ...about };
    if (SPENT_ASKED.test(words)) return { ...spentAsk(words, context), ...about };
    const asked = DAY.exec(words)?.[1];
    const day = asked ? dayIn(asked, context) : undefined;
    return day && !day.rest ? { kind: "day", date: day.date, ...about } : undefined;
}

const LIST_SEPARATORS = /\s*[,;]\s*|\s+[-–—]\s+/;

/** Money still to pay, said with "pay" or "owe" first: "pay the hotel ₹5000 by friday". */
function asPlannedPayment(text: string, context: CaptureContext): CaptureIntent {
    const body = text.replace(/^(?:pay|owe)\s+(?:for\s+|the\s+)?/i, "");
    const found = findWhen(body, context);
    const rest = found?.rest ?? body;
    const money = moneyOf(rest) ?? anyAmount(rest);
    const title = sentence((money?.rest ?? rest).replace(/\s+(?:by|before|on)$/i, ""));
    return onOtherDay({
        kind: "expense",
        planned: true,
        text: title || sentence(body),
        ...(money ? { amount: money.amount } : {}),
        ...(found ? { when: found.date } : {}),
    }, found);
}

const TASK_VERBS = [
    "call", "email", "mail", "book", "buy", "pay", "confirm", "cancel", "renew", "print", "send", "pick up", "pickup",
    "return", "collect", "check in", "check-in", "check out", "check-out", "submit", "apply", "message", "text", "whatsapp",
    "order", "reserve", "exchange", "withdraw", "top up", "recharge", "download", "upload", "fill", "sign", "schedule",
    "ask", "tell", "find", "get", "change", "update", "backup", "back up", "remind", "water the", "lock", "drop off",
];
const TASK_PATTERN = new RegExp(String.raw`^(?:remember to|don'?t forget to|need to|have to|must|todo:?|to do:?|task:?)?\s*(${TASK_VERBS.map((verb) => verb.replace(/[-]/g, "\\-")).join("|")})\b`, "i");
const BEFORE_TRIP = /^before\s+(?:i|we)\s+(?:go|leave)\s*[:,-]?\s*(.+)$|^(.+?)\s+before\s+(?:i|we)\s+(?:go|leave)$/i;
const SPENT = /^(?:spent|paid)\s+(.+)$/i;
/** "spent 3 hours at the fort" is time, not money. */
const TIME_SPENT = /^(?:hours?|hrs?|minutes?|mins?|days?|nights?|weeks?)\b/i;
/** Meals and drinks happen at a time: "dinner 8" is more likely eight o'clock than eight spent. */
const MEAL = /\b(?:breakfast|brunch|lunch|dinner|supper|drinks)\b/i;
/** Bought as bookings, not belongings: "buy tickets" stays a to-do. */
const BOOKED = /\b(?:tickets?|pass(?:es)?|visas?|insurance|bookings?|reservations?|sim\s+recharge)\b/i;

export function parseCapture(input: string, context: CaptureContext): CaptureIntent | undefined {
    const text = tidy(input);
    // "dinner 8pm, remind me 30 min before": the reminder is read off a plan with a time.
    const reminder = reminderIn(text);
    const reminded = reminder ? readCapture(reminder.head, context) : undefined;
    // Without a time there is nothing to remind before; the words still aren't part of the title.
    const read = reminder && remindable(reminded) && reminded ? { ...reminded, remind: reminder.minutes } : reminded ?? readCapture(text, context);
    return read && withNewKinds(read, text, context);
}

function looksLikeList(text: string, context: Clock): boolean {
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

function readCapture(input: string, context: CaptureContext): CaptureIntent | undefined {
    let text = tidy(input);
    if (!meaningful(text)) return undefined;

    const prefix = prefixed(text);
    if (prefix) {
        text = prefix.rest;
        if (prefix.kind === "goal" && !text) return undefined;
        if (text) return asPrefixed(prefix, context);
    }

    const own = inOwnWords(text, context);
    if (own) return own;

    const before = BEFORE_TRIP.exec(text);
    if (before) {
        const task = tidy((before[1] ?? "") || (before[2] ?? ""));
        if (task) return { ...withWhen("task", task, context), beforeTrip: true };
    }

    const person = asPerson(text, context);
    if (person) return person;

    const hope = asHope(text) ?? asHabit(text);
    if (hope) return hope;

    if (looksLikeList(text, context) && !TASK_PATTERN.test(text)) {
        const line = parseThingsLine(text);
        if (line) return asThings(line);
    }

    if (/^(?:pay|owe)\b/i.test(text)) return asPlannedPayment(text, context);

    const spent = SPENT.exec(text);
    const paid = spent?.[1] ? moneyOf(spent[1], true) : undefined;
    if (paid && paid.amount > 0 && !TIME_SPENT.test(paid.rest)) return asSpending(paid, context);

    const bought = /^(?:bought|got|picked up)\s+(?:a\s+|an\s+|some\s+)?(.+)$/i.exec(text);
    if (bought?.[1] && !moneyOf(text)) return { ...asThing(bought[1]), acquired: true };

    const money = moneyOf(text);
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
    const beforeDay = day?.dayFrom && !day.hasTime ? moneyOf(day.rest) : undefined;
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

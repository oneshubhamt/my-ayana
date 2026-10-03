import type { DocumentKind, HabitCadence } from "../../domain";
import { Temporal } from "../foundation";
import { guessItemCategory } from "../things/knowledge";
import { anyAmount, findMoney, parseAmount, spendingCategoryOf, type FoundMoney } from "../language/money";
import { pad, sentence, tidy } from "../language/text";
import { BUDGET_OWNERS, BUDGET_WORDS, CURRENCY_NAMES, CURRENCY_SIGNS, DAILY, DOCUMENT_MARKERS, DOCUMENT_WORDS, DONE_WITH, EXPIRY_WORDS, HOPING, JOURNEY_NAMES, JOURNEY_PLANNING, JOURNEY_STARTS, KEPT_AFTER, KEPT_WORDS, MEET_PHRASES, MET_PHRASES, NAME_ENDS, NOT_NAMES, TASK_LEADS, VISIT_PHRASES, WEEKLY } from "../language/vocabulary";
import { dayGone, findWhen, findWhenAndUntil, type FoundWhen, type WhenOptions } from "../language/time";
import { parseThingsLine, thingFrom, type ThingLine } from "../things/lines";
import type { CaptureContext, CaptureIntent, CaptureKind } from "./intent";

/**
 * Each kind, built from its words: a thing ("3 t-shirts"), money ("₹450 taxi"), a plan ("dinner
 * 8pm tomorrow"), a to-do ("call the bank friday"), a habit ("stretch daily"), an intention ("hope
 * to see Hampi at dawn"), someone met ("met Ana at the café") or to meet ("meet Ravi friday 5pm"),
 * a place visited, a journey, a document, a habit kept, the budget. Every reader shares these:
 * the lattice once it has chosen a kind, and a kind chosen by hand (`captureAs`).
 */

/** Phrases as a pattern's alternatives, longest first so the longest one said is the one read. */
const anyOf = (phrases: readonly string[]) => [...phrases].sort((a, b) => b.length - a.length).map((phrase) => phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+")).join("|");

const TASK_LEAD = new RegExp(String.raw`^(?:${anyOf(TASK_LEADS)})\b:?\s*`, "i");

/** An amount and what it was for. With `spent`, a bare number is money whatever the words ("spent 450 on a sweater"); without, only beside words about spending that name no belonging. */
export function moneyOf(raw: string, spent = false): FoundMoney | undefined {
    return findMoney(raw, (rest) => spent || Boolean(spendingCategoryOf(rest) && !guessItemCategory(rest)));
}

// ---------------------------------------------------------------- things


export function asThing(raw: string): CaptureIntent {
    const thing = thingFrom(raw);
    if (!thing) return { kind: "thing", text: sentence(raw) };
    const { name, ...rest } = thing;
    return { kind: "thing", text: name, ...rest };
}

export function asThings(line: { readonly group?: string; readonly items: ThingLine[] }): CaptureIntent {
    const text = line.items.map((item) => item.name).join(", ");
    return { kind: "thing", text, items: line.items, ...(line.group ? { group: line.group } : {}) };
}

// ---------------------------------------------------------------- money


function asExpense(amount: number, text: string, day?: string): CaptureIntent {
    const note = sentence(text);
    const category = spendingCategoryOf(note);
    return { kind: "expense", text: note, amount, ...(category ? { category } : {}), ...(day ? { when: day } : {}) };
}

/** Money spent, on the day it names: "₹450 taxi yesterday". Money for a day still to come is money still to pay. */
export function asSpending(money: FoundMoney, context: CaptureContext): CaptureIntent {
    const found = findWhen(money.rest, context);
    return found?.dayFrom ? spentOn(money.amount, found.rest || money.rest, found, context) : asExpense(money.amount, money.rest);
}

export function spentOn(amount: number, words: string, found: FoundWhen, context: CaptureContext): CaptureIntent {
    const day = dayGone(found, context);
    return day ? asExpense(amount, words, day) : { kind: "expense", planned: true, text: sentence(words), amount, when: found.date };
}

// ---------------------------------------------------------------- plans and to-dos

export function withWhen(kind: "event" | "task", text: string, context: CaptureContext, options: WhenOptions = {}): CaptureIntent {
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

/** When the words could as well mean another day ("next friday" early in the week), the same reading on that day is offered. */
export function onOtherDay(intent: CaptureIntent, day: { readonly date?: string; readonly otherDate?: string } | undefined): CaptureIntent {
    if (!day?.otherDate || !day.date || !intent.when) return intent;
    const shift = Temporal.dayDistance(day.date, day.otherDate);
    return orElse(intent, {
        ...intent,
        when: `${day.otherDate}${intent.when.slice(10)}`,
        ...(intent.until ? { until: Temporal.addDays(intent.until, shift) } : {}),
    });
}

/** The guess, with the other reading offered beside it. */
export function orElse(guess: CaptureIntent, other: CaptureIntent): CaptureIntent {
    const { alternative, ...reading } = other;
    return { ...guess, alternative: reading };
}

// ---------------------------------------------------------------- a kind chosen by hand

/** Re-reads the phrase as a specific kind, when the guess was wrong. */
export function captureAs(input: string, kind: CaptureKind, context: CaptureContext): CaptureIntent {
    const text = tidy(input);
    switch (kind) {
        case "thing": {
            const line = parseThingsLine(text);
            return line ? asThings(line) : asThing(text);
        }
        case "note": return { kind, text: sentence(text) };
        case "rhythm": return asCheckIn(text, context) ?? asHabit(text) ?? asHope(text) ?? { kind, text: sentence(text) };
        case "person": return asVisit(text, context) ?? asPerson(text, context) ?? asPersonLoosely(text, context);
        case "journey": return asJourney(NEW_JOURNEY.exec(text)?.[1] ?? text, context);
        case "document": return asDocument(text);
        // Chosen as a plan or to-do by hand, a bare number at the end is its hour: "coffee 4".
        case "task": return withWhen("task", text, context, { trailingHour: true });
        case "event": return withWhen("event", text, context, { trailingHour: true });
        case "expense": {
            const money = moneyOf(text) ?? anyAmount(text);
            return money ? asSpending({ ...money, rest: money.rest || text }, context) : { kind, text: sentence(text) };
        }
    }
}

// ---------------------------------------------------------------- rhythm and people

/** "hope to see the sunrise", "I'd love to learn a dosa recipe": an intention for the journey. */
const HOPE = new RegExp(String.raw`^(?:i\s*|i['’]?m\s+|i\s+am\s+)?(?:${anyOf(HOPING)})\s+(?:to|of)\s+(.+)$`, "i");
const HABIT_TRAILING = new RegExp(String.raw`\s*(?:,\s*)?(${anyOf([...DAILY, ...WEEKLY])})\s*$`, "i");
/** A cadence said first, "every morning: meditate": the cadences of two words, "every" or "each" first. */
const HABIT_LEADING = new RegExp(String.raw`^(${anyOf([...DAILY, ...WEEKLY].filter((cadence) => /^(?:every|each) \S+$/.test(cadence)))})\s*[:,-]?\s+(.+)$`, "i");
const cadenceOf = (said: string): HabitCadence => (WEEKLY.includes(said.toLowerCase().replace(/\s+/g, " ")) ? "weekly" : "daily");

/** A habit's words and cadence, as written: "stretch daily", "every morning: meditate". */
function habitParts(text: string): { title: string; cadence: HabitCadence } | undefined {
    const leading = HABIT_LEADING.exec(text);
    if (leading?.[1] && leading[2]) return { title: tidy(leading[2]), cadence: cadenceOf(leading[1]) };
    const trailing = HABIT_TRAILING.exec(text);
    if (trailing?.[1] && trailing.index > 0) return { title: tidy(text.slice(0, trailing.index)), cadence: cadenceOf(trailing[1]) };
    return undefined;
}

export function asHabit(text: string): CaptureIntent | undefined {
    const parts = habitParts(text);
    return parts ? { kind: "rhythm", text: sentence(parts.title), cadence: parts.cadence } : undefined;
}

/** An intention, in the words of a hope: "hope to see the sunrise" is "See the sunrise". */
export function asHope(text: string): CaptureIntent | undefined {
    const hope = HOPE.exec(text);
    return hope?.[1] ? { kind: "rhythm", text: sentence(hope[1]) } : undefined;
}

const MET = new RegExp(String.raw`^(?:${anyOf(MET_PHRASES)})\s+(.+)$`, "i");
const EXPECT = new RegExp(String.raw`^(${anyOf(MEET_PHRASES)}|(?:${anyOf(DONE_WITH)})\s+with)\s+(.+)$`, "i");
/** "the guide", "a friend", "my sister": a description, not a name, so the phrase stays a plain plan. */
const NOT_A_NAME = new RegExp(String.raw`^(?:${anyOf(NOT_NAMES)})\b`, "i");
const NAME_END = new RegExp(String.raw`\s+(?:${anyOf(NAME_ENDS)})\s+|\s[-–—]\s|,\s*(?![A-Z][a-z]*\s*(?:,|and\b|$))|:\s*`);

/** "Ana and Luis at the café" → names, and what follows them. */
function splitNames(text: string): { names: string[]; rest: string; joiner: string } {
    const end = NAME_END.exec(text);
    const head = end ? text.slice(0, end.index) : text;
    const rest = end ? text.slice(end.index + end[0].length) : "";
    const names = head.split(/\s*(?:,|&|\band\b)\s*/i).map((name) => tidy(name)).filter(Boolean)
        .map((name) => name.split(/\s+/).map((word) => word.charAt(0).toLocaleUpperCase() + word.slice(1)).join(" "));
    return { names, rest: tidy(rest), joiner: end ? end[0].trim().toLowerCase() : "" };
}

export function asPerson(text: string, context: CaptureContext): CaptureIntent | undefined {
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

// ---------------------------------------------------------------- journeys, documents, habits kept, places, budget

export const NEW_JOURNEY = new RegExp(String.raw`^(?:${anyOf(JOURNEY_STARTS)})\s+(?:${anyOf(JOURNEY_NAMES)})\b\s*[:\-]?\s*(.*)$`, "i");

/** Where a journey's words begin: "planning a trip to Rajasthan" and "Lisbon trip" are Rajasthan and Lisbon. */
const JOURNEY_WORD = new RegExp(String.raw`\b(?:${anyOf(JOURNEY_NAMES)})\b`, "i");
const PLANNING_FIRST = new RegExp(String.raw`^(?:(?:${anyOf(JOURNEY_PLANNING)})\s+)?(?:(?:a|an|our|my|the)\s+)?(?:new\s+)?`, "i");

/** A journey's name from the words around the word for it: after "to" or "for" if they follow it, else what comes before it. */
function journeyName(words: string): string {
    const said = tidy(words);
    const at = JOURNEY_WORD.exec(said);
    if (!at) return said.replace(/^(?:to|for)\s+/i, "");
    const after = tidy(said.slice(at.index + at[0].length));
    const before = tidy(said.slice(0, at.index).replace(PLANNING_FIRST, ""));
    const destination = /^(?:to|for|in)\s+(.+)$/i.exec(after)?.[1];
    return tidy(destination ?? (before || after));
}

/** "Goa 12-18 oct": a journey's name and its days, the first and the last. */
export function asJourney(words: string, context: CaptureContext): CaptureIntent {
    const { found, until } = findWhenAndUntil(words, context);
    const name = sentence(journeyName(found?.rest ?? words));
    return { kind: "journey", text: name || "New journey", ...(found ? { when: found.date, until: until ?? found.date } : {}) };
}

export const DOCUMENT_WORD = new RegExp(String.raw`\b(?:${[...DOCUMENT_WORDS].sort((a, b) => b.length - a.length).join("|")})\b`, "i");
/** Words that say a line is about a document's details: "no.", "ref", "PNR", "expires". */
export const DOCUMENT_MARKER = new RegExp(String.raw`(?:\b(?:${anyOf(DOCUMENT_MARKERS)})\b|#)`, "i");
/** A reference: five or more letters and digits, with at least one digit ("Z1234567", "AB12CD9"). */
const REFERENCE = /\b(?=[A-Z0-9-]*\d)[A-Z0-9][A-Z0-9-]{4,}\b/gi;
const EXPIRES = new RegExp(String.raw`\b(?:${anyOf(EXPIRY_WORDS)})\.?\s*(?:on\s+|in\s+)?(.+)$`, "i");
const DOCUMENT_TITLES: Readonly<Record<DocumentKind, string>> = { passport: "Passport", ticket: "Ticket", booking: "Booking", insurance: "Insurance", permit: "Permit", other: "Document" };

/** A reference in the words, but not a date ("12-18") or a year. */
export function referenceIn(text: string): string | undefined {
    // A long number in groups of four, as identity and card numbers are written: "4521 7788 9031".
    const grouped = /\b\d{4}(?:[ -]\d{4}){2,3}\b/.exec(text)?.[0];
    if (grouped) return grouped;
    return [...text.matchAll(REFERENCE)].map((match) => match[0]).find((token) => !/^\d{1,2}-\d{1,2}$/.test(token) && !/^\d{4}$/.test(token));
}

/** "passport Z1234567 expires 2031", "doc: Goa flight PNR AB12CD". */
export function asDocument(text: string): CaptureIntent {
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

const KEPT = new RegExp(String.raw`^(?:${anyOf(KEPT_WORDS)}|✓|✔)\s*[:\-]?\s*(.+)$|^(.+?)\s*(?:${anyOf(KEPT_AFTER)}|✓|✔)$`, "i");

/** "stretched" for "Stretch", "walked by the river" for "Walk by the river". */
function pastOf(said: string, title: string): boolean {
    const [typed = "", ...rest] = said.split(" ");
    const [word = "", ...others] = title.split(" ");
    if (rest.join(" ") !== others.join(" ") || word.length < 2) return false;
    return typed === `${word}ed` || typed === `${word}d` || typed === `${word}${word.slice(-1)}ed` || (word.endsWith("y") && typed === `${word.slice(0, -1)}ied`);
}

/** "did yoga", "yoga done", "stretched yesterday": one of the journey's own habits, kept on a day. */
export function asCheckIn(text: string, context: CaptureContext): CaptureIntent | undefined {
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

const VISITED = new RegExp(String.raw`^(?:${anyOf(VISIT_PHRASES)})\s+(.+)$`, "i");

/** "visited the fort yesterday": a place, and when. */
export function asVisit(text: string, context: CaptureContext): CaptureIntent | undefined {
    const visited = VISITED.exec(text);
    if (!visited?.[1]) return undefined;
    const found = findWhen(visited[1], context);
    const day = found?.dayFrom ? dayGone(found, context) : undefined;
    const place = sentence(found?.dayFrom ? found.rest : visited[1]);
    if (!place) return undefined;
    return { kind: "person", visited: true, text: place, place, ...(day ? { when: `${day}T12:00` } : {}) };
}

const BUDGET = new RegExp(String.raw`^(?:(?:${anyOf(BUDGET_OWNERS)})\s+)?(?:${anyOf(BUDGET_WORDS)})(?:\s+is|\s+of)?\s*[:\-]?\s*(.+)$|^(.+?)\s+(?:${anyOf(BUDGET_WORDS)})$`, "i");
const BUDGET_AMOUNT = new RegExp(String.raw`^(?:${CURRENCY_SIGNS}|${CURRENCY_NAMES})?\s*(\d[\d,]*(?:\.\d+)?)\s*(k)?\s*(?:₹|${CURRENCY_NAMES})?$`, "i");

/** "budget 20k", "₹40,000 budget": the journey's budget, set. */
export function asBudget(text: string): CaptureIntent | undefined {
    const budget = BUDGET.exec(text);
    const amount = BUDGET_AMOUNT.exec(tidy(budget?.[1] ?? budget?.[2] ?? ""));
    if (!amount?.[1]) return undefined;
    const value = parseAmount(amount[1]) * (amount[2] ? 1000 : 1);
    return value > 0 ? { kind: "expense", budget: true, text: "Budget", amount: value } : undefined;
}

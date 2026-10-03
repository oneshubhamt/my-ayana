import { SPENDING, spendingCategoryOf } from "../language/money";
import { pad, sentence, tidy, withoutLeading } from "../language/text";
import { dayGone, nextClock, onTheClock } from "../language/time";
import type { CaptureContext, CaptureIntent, CaptureKind } from "./intent";
import { captureAs, onOtherDay, personIn } from "./kinds";
import { contentWords } from "../language/words";
import type { RecordsIndex } from "../records/records";
import type { Meaning } from "../language/meaning";
import { memo } from "../foundation";
import type { FramePath } from "../lattice/rank";
import type { Lattice, Piece } from "../lattice/scan";
import { CONTACT_WORDS, fills, rolesOf, type CueRole } from "../language/vocabulary";
import { itemKnowledge, splitThings, type ItemKnowledge } from "../things/runs";

/**
 * Once the model has chosen a kind, its details come from the pieces of that kind's best reading:
 * the amount is the amount piece the reading used, the day and time its day and time pieces, the
 * names its name pieces, the title the words left over. So the details always agree with the
 * reading that won ("museum 2 tomorrow" read as two to pay keeps 2 as the amount, not the hour).
 *
 * Shaping that is pure structure (splitting a list of things, a habit's cadence, a hope's words)
 * is the kinds' own builders' (kinds.ts), which hold no word lists that decide a kind; the
 * spending group is a soft hint, as PARSER.md allows.
 */

const isWord = (piece: Piece) => piece.value.kind === "word";
const roles = (piece: Piece) => (piece.value.kind === "word" ? piece.value.grammar ?? [] : []);
/** A word with no content of its own: "um", "please", "okay". */
const empty = (piece: Piece) => roles(piece).length > 0 && roles(piece).every((role) => role === "filler");
const cueRole = (piece: Piece) => (piece.value.kind === "cue" ? piece.value.role : undefined);
/**
 * Whether a piece is one of the app's words in one of these roles, read as the app's word or as a
 * plain one: a title shouldn't depend on which of two equal readings of "bought" won by a hair.
 */
const says = (piece: Piece, roles: readonly CueRole[]) => roles.includes(cueRole(piece) as CueRole) || (piece.value.kind === "word" && rolesOf(piece.value.word).some((role) => roles.includes(role)));

/**
 * The words of the pieces kept, as written, joined as they stood in the line; a word written with a
 * space inside it is written whole ("ba nk" is "bank"), and parts of a glued word are spaced
 * ("phonecharger" is "phone charger").
 */
function wordsOf(lattice: Lattice, pieces: readonly Piece[]): string {
    let text = "";
    let last: number | undefined;
    for (const piece of pieces) {
        for (let at = piece.from; at < piece.to; at += 1) {
            const token = lattice.tokens[at];
            if (!token) continue;
            const previous = lattice.tokens[at - 1];
            const between = last === undefined ? "" : last === at ? (token.glued ? " " : lattice.text.slice(previous?.end ?? token.start, token.start)) : " ";
            if (piece.value.kind === "word" && piece.value.joined === "spaced") {
                if (at === piece.from) text += between + piece.value.word;
            }
            else text += between + token.text;
            last = at + 1;
        }
    }
    return text;
}

/** A title from the leftover words: no filler first, no preposition left dangling at either end. */
function titled(text: string): string {
    const trimmed = withoutLeading(tidy(text), (word) => fills(word) || /^(?:and|then),?$/i.test(word))
        .replace(/\s+(?:at|on|by|around|for|from|in|till|until|to|of)$/i, "");
    return sentence(trimmed);
}

interface Moment {
    readonly date?: string;
    readonly hour?: number;
    readonly minute: number;
    readonly until?: string;
    readonly dayFrom?: "weekday" | "named";
    readonly otherDate?: string;
}

/** The day and time a reading's pieces name, put together: "museum 2 tomorrow" is 2 and tomorrow. */
function momentOf(pieces: readonly Piece[], context: CaptureContext): Moment | undefined {
    let moment: { date?: string; hour?: number; minute: number; until?: string; dayFrom?: "weekday" | "named"; otherDate?: string } | undefined;
    // An hour that came with a day ("tonight" is 8 pm when no time is said) gives way to a clock time said beside it.
    let hourFromDay = false;
    for (const piece of pieces) {
        const value = piece.value;
        if (value.kind === "span") moment = { ...moment, minute: moment?.minute ?? 0, date: moment?.date ?? value.date, until: value.until };
        if (value.kind !== "when") continue;
        moment ??= { minute: 0 };
        if (value.date && !moment.date) {
            moment.date = value.date;
            if (value.dayFrom) moment.dayFrom = value.dayFrom;
            if (value.otherDate) moment.otherDate = value.otherDate;
        }
        if (value.hour !== undefined && (moment.hour === undefined || (hourFromDay && !value.date))) {
            moment.hour = value.hour;
            moment.minute = value.minute ?? 0;
            hourFromDay = Boolean(value.date);
        }
    }
    if (!moment) return undefined;
    if (!moment.date && moment.hour !== undefined) moment.date = nextClock(moment.hour, moment.minute, context);
    return moment.date ? moment : undefined;
}

/**
 * The same reading at the other half of the day, where nothing in the line says which: "flight at 6"
 * may be six in the morning or the evening. The default reads seven to twelve as the morning and one
 * to six as the afternoon; at its border, five to seven, either is as likely, so the other is offered.
 */
function otherHalf(intent: CaptureIntent, text: string, context: CaptureContext): CaptureIntent {
    if (!intent.when || intent.hasTime === false || intent.alternative || intent.when.length < 16) return intent;
    const hour = Number(intent.when.slice(11, 13));
    const said = hour % 12;
    if (said < 5 || said > 7) return intent;
    // Said outright (an am or pm, a 24-hour clock, a part of the day), or decided by the line's words: nothing to offer.
    if (/\b(?:am|pm|a\.m|p\.m|o'?clock|noon|midnight)\b|\d\s*[ap]\.?m\b|\b(?:1[3-9]|2[0-3]|0\d)[:.]?\d\d\b/i.test(text)) return intent;
    if (onTheClock(said, text) !== (said >= 7 ? said : said + 12)) return intent;
    const other = (hour + 12) % 24;
    const date = intent.when.slice(0, 10);
    const minute = Number(intent.when.slice(14, 16));
    // No day named (the day is just the next time that hour comes): the other half's own next time. A day named: that day.
    const day = nextClock(hour, minute, context) === date ? nextClock(other, minute, context) : date;
    return { ...intent, alternative: { ...intent, when: `${day}T${String(other).padStart(2, "0")}${intent.when.slice(13)}` } };
}

const timed = (kind: CaptureKind, moment: Moment) => {
    const hasTime = moment.hour !== undefined;
    // A to-do given only a day is due that day; midnight marks "no particular time". A plan's day alone is noon.
    const clock = hasTime ? `${pad(moment.hour ?? 0)}:${pad(moment.minute)}` : kind === "task" ? "00:00" : "12:00";
    return { when: `${moment.date}T${clock}`, hasTime, ...(moment.until ? { until: moment.until } : {}) };
};

/** Pieces that are the line's words, not its days, times, amounts or the app's words. */
const isDay = (piece: Piece) => piece.value.kind === "when" || piece.value.kind === "span";
/** "dinner 8" read as the meal at eight: the meal stays in the title. */
const mealWord = (lattice: Lattice, piece: Piece): Piece[] => (piece.value.kind === "when" && piece.value.meal
    ? [{ from: piece.from, to: piece.from + 1, value: { kind: "word", word: lattice.tokens[piece.from]?.lower ?? "" }, features: [], cost: 0 }]
    : []);

function eventOrTask(kind: "event" | "task", text: string, path: FramePath, lattice: Lattice, context: CaptureContext): CaptureIntent {
    const before = path.frame.name === "before";
    let pieces = path.pieces.flatMap((piece) => (isDay(piece) ? mealWord(lattice, piece) : [piece]));
    if (kind === "task") {
        // The to-do's words start at its verb: "so I need to call mom" is "Call mom".
        const lead = pieces.findIndex((piece) => path.frame.lead?.(piece));
        if (lead >= 0) pieces = pieces.slice(lead);
        pieces = pieces.filter((piece) => !["task", "remind", "before"].includes(cueRole(piece) ?? ""));
    }
    const moment = momentOf(path.pieces, context);
    const title = titled(wordsOf(lattice, pieces.filter((piece) => !empty(piece)))) || sentence(text);
    const intent: CaptureIntent = { kind, text: title, ...(moment ? timed(kind, moment) : {}), ...(before ? { beforeTrip: true } : {}) };
    return onOtherDay(intent, moment);
}

function expense(text: string, path: FramePath, lattice: Lattice, context: CaptureContext): CaptureIntent {
    const amount = path.pieces.find((piece) => piece.value.kind === "amount");
    const moment = momentOf(path.pieces, context);
    const words = path.pieces.filter((piece) => !isDay(piece) && piece !== amount && !says(piece, ["spent", "pay", "bought"]) && !empty(piece));
    const title = titled(wordsOf(lattice, words).replace(/^(?:on|for|the|a|an|some)\s+/i, "").replace(/^(?:the|a|an|some)\s+/i, "")) || sentence(text);
    // "pay", "owe": money still to pay, on the day named, not the last one gone.
    const owed = path.frame.name === "pay" || path.pieces.some((piece) => cueRole(piece) === "pay");
    const day = moment && !owed ? dayGone(moment, context) : undefined;
    const planned = owed || Boolean(moment && !day);
    const value = amount?.value.kind === "amount" ? amount.value.amount : undefined;
    // "budget 50k", "2 lakh budget": the journey's budget.
    if (path.pieces.some((piece) => cueRole(piece) === "budget") && value !== undefined) return { kind: "expense", budget: true, text: "Budget", amount: value };
    if (planned) return { kind: "expense", planned: true, text: title, ...(value !== undefined ? { amount: value } : {}), ...(moment?.date ? { when: moment.date } : {}) };
    // The starter words first; then, for a word they don't know, its meaning: "tram" is nearest Transport.
    const category = spendingCategoryOf(title) ?? groupByMeaning(title, (context as { readonly meaning?: Meaning }).meaning);
    return { kind: "expense", text: title, ...(value !== undefined ? { amount: value } : {}), ...(category ? { category } : {}), ...(day ? { when: day } : {}) };
}

/** The spending group a title's words are nearest in meaning, the last word (the head of a phrase) first. */
function groupByMeaning(title: string, meaning: Meaning | undefined): string | undefined {
    if (!meaning) return undefined;
    const groups = SPENDING.filter(([group]) => group !== "Other");
    // Whole words, as meanings are of whole words ("noodles", not "noodle").
    for (const word of title.toLowerCase().split(/[^\p{L}]+/u).filter((each) => each && contentWords(each).length).reverse()) {
        const group = meaning.groupOf(word, groups);
        if (group) return group;
    }
    return undefined;
}

/** "met", "meet", "with": a person read as someone met or to meet. */
const meeting = (piece: Piece) => cueRole(piece) === "met" || cueRole(piece) === "meet" || (piece.value.kind === "word" && piece.value.word === "with");

/** The phone number and the email a reading holds: "98200 45123", "ana@mail.com". */
function contactOf(path: FramePath, lattice: Lattice): { phone?: string; email?: string } {
    const said = path.pieces.filter((piece) => piece.value.kind === "contact").map((piece) => wordsOf(lattice, [piece]).trim());
    const email = said.find((words) => words.includes("@"));
    const phone = said.find((words) => !words.includes("@"));
    return { ...(phone ? { phone } : {}), ...(email ? { email } : {}) };
}

/** The line without its phone number and email, so neither is read as a place or a detail. */
function withoutContact(text: string, { phone, email }: { phone?: string; email?: string }): string {
    return tidy([phone, email].reduce<string>((line, said) => (said ? line.replace(said, " ").replace(/\+\d{1,3}\s*$/, " ") : line), text));
}

function person(text: string, path: FramePath, lattice: Lattice, context: CaptureContext): CaptureIntent {
    const contact = contactOf(path, lattice);
    // Said in the app's words ("met Ana and Luis - surfers", "dinner with Meera and Ravi at …"), the
    // shared builder splits the names, the place and the detail; any other shape is read from the pieces.
    const said = personIn(withoutContact(text, contact), context);
    if (said) return { ...said, ...contact };
    const names = path.pieces.filter((piece) => piece.value.kind === "name");
    if (!names.length) return captureAs(text, "person", context);
    const list = names.map((piece) => (piece.value.kind === "name" ? piece.value.name : ""));
    // "Ravi 98765 43210", "Ravi's number is …": someone's details, kept with them; no meeting, no plan.
    if ((contact.phone || contact.email) && !path.pieces.some((piece) => meeting(piece))) {
        // Anything else said of them ("Lara hotel staff …") is a detail; the words for a number or an email are not.
        const said = path.pieces.filter((piece) => piece.value.kind === "word" && !piece.value.grammar?.length && !CONTACT_WORDS.includes(piece.value.word) && !names.some((name) => name.from <= piece.from && piece.to <= name.to));
        const detail = titled(wordsOf(lattice, said)).replace(/^./, (first) => first.toLocaleLowerCase());
        return { kind: "person", text: list.join(", "), names: list, ...contact, ...(detail ? { detail } : {}), contactOnly: true };
    }
    const met = path.pieces.some((piece) => cueRole(piece) === "met");
    const moment = momentOf(path.pieces, context);
    const lastName = names[names.length - 1] as Piece;
    const after = path.pieces.filter((piece) => piece.from >= lastName.to && !isDay(piece) && !empty(piece));
    const at = after[0] && isWord(after[0]) && after[0].value.kind === "word" && after[0].value.word === "at";
    const rest = titled(wordsOf(lattice, at ? after.slice(1) : after)).replace(/^./, (first) => first.toLocaleLowerCase());
    const where = rest ? (at || !met ? { place: rest } : { detail: rest }) : {};
    if (met) {
        const day = moment ? dayGone(moment, context) : undefined;
        return { kind: "person", text: list.join(", "), names: list, ...where, ...(moment && day ? { when: `${day}T${pad(moment.hour ?? 12)}:${pad(moment.minute)}`, hasTime: moment.hour !== undefined } : {}) };
    }
    const meet = path.pieces.find((piece) => cueRole(piece) === "meet");
    const firstName = names[0] as Piece;
    const withWord = path.pieces.find((piece) => piece.value.kind === "word" && piece.value.word === "with" && piece.to <= firstName.from);
    const verb = meet?.value.kind === "cue" ? meet.value.phrase.replace(/^meeting$/, "meet").replace(/^stay with$/, "staying with") : undefined;
    const doing = withWord ? titled(wordsOf(lattice, path.pieces.filter((piece) => piece.to <= withWord.from && !isDay(piece) && !empty(piece)))) : "";
    const planTitle = sentence(verb ? `${verb} ${list.join(" and ")}` : doing ? `${doing} with ${list.join(" and ")}` : `meet ${list.join(" and ")}`);
    const intent: CaptureIntent = {
        kind: "person", expected: true, text: list.join(", "), names: list, planTitle, ...where,
        ...(moment ? { when: `${moment.date}T${moment.hour !== undefined ? `${pad(moment.hour)}:${pad(moment.minute)}` : "00:00"}`, hasTime: moment.hour !== undefined, ...(moment.until ? { until: moment.until } : {}) } : {}),
    };
    return onOtherDay(intent, moment);
}

function thing(text: string, path: FramePath, lattice: Lattice, context: CaptureContext): CaptureIntent {
    const cueAt = path.pieces.findIndex((piece) => cueRole(piece) === "bought" || cueRole(piece) === "buy");
    const cue = path.pieces[cueAt];
    const leading = cueAt >= 0 && path.pieces.slice(0, cueAt).every((piece) => empty(piece) || roles(piece).length > 0);
    if (cue && leading) {
        const rest = wordsOf(lattice, path.pieces.slice(cueAt + 1)).replace(/^(?:a|an|some|the|new)\s+/i, "");
        const read = captureAs(rest || text, "thing", context);
        return cueRole(cue) === "bought" ? { ...read, acquired: true } : { ...read, toGet: true };
    }
    const read = captureAs(titled(wordsOf(lattice, path.pieces.filter((piece) => !empty(piece)))) || text, "thing", context);
    return runOfThings(read, path, lattice, context) ?? read;
}

/** The things known by name, made once for each set of your things and journey's records: a line is read at every keystroke. */
const knowledgeMade = memo<readonly string[] | undefined, (records: RecordsIndex | undefined, make: () => ItemKnowledge) => ItemKnowledge>(4);
function knowledgeFor(things: readonly string[] | undefined, records: RecordsIndex | undefined): ItemKnowledge {
    return knowledgeMade(things, () => memo(4))(records, () => itemKnowledge([...(things ?? []), ...(records?.kept.filter((record) => record.kind === "thing").map((record) => record.name) ?? [])]));
}

/**
 * A run of things written without commas ("toothbrush toothpaste phone charger 3 shirts"), or a part
 * of a list that is one ("laptop mouse, notebook pen visiting cards"): cut into its things where one
 * ends and the next begins (items.ts), each with its count. Your things, and the journey's, are known
 * by name beside the starter groups'. Undefined when nothing needs cutting.
 */
function runOfThings(read: CaptureIntent, path: FramePath, lattice: Lattice, context: CaptureContext & { readonly things?: readonly string[]; readonly records?: RecordsIndex }): CaptureIntent | undefined {
    const knowledge = knowledgeFor(context.things, context.records);
    const cut = (words: readonly string[]) => (words.length >= 3 ? splitThings(words, knowledge) : undefined);
    if (read.items?.length) {
        // A list with commas: each part as written, unless a part is itself a run.
        let changed = false;
        const items = read.items.flatMap((item) => {
            const parts = cut(item.name.split(/\s+/));
            if (!parts) return [item];
            changed = true;
            return parts.map((part) => ({ name: sentence(part.name), ...(part.quantity ? { quantity: part.quantity } : {}) }));
        });
        return changed ? { ...read, text: items.map((item) => item.name).join(", "), items } : undefined;
    }
    // No commas: the words of the reading, past the clause that introduces them ("I need to pack …").
    // The app's word for packing or buying is the cue only before the first thing; after it, it is part of a name ("carry bag").
    const first = path.pieces.findIndex((piece) => !empty(piece) && !(piece.value.kind === "word" && piece.value.opens) && !["pack", "buy", "bought"].includes(cueRole(piece) ?? ""));
    const pieces = path.pieces.filter((piece, at) => !empty(piece) && !(piece.value.kind === "word" && piece.value.opens) && !(at < first && ["pack", "buy", "bought"].includes(cueRole(piece) ?? "")));
    const words = wordsOf(lattice, pieces).split(/\s+/).filter((word) => /[\p{L}\d]/u.test(word));
    const parts = cut(words);
    if (!parts) return undefined;
    const items = parts.map((part) => ({ name: sentence(part.name), ...(part.quantity ? { quantity: part.quantity } : {}) }));
    const { quantity: _quantity, category: _category, ...rest } = read;
    return { ...rest, text: items.map((item) => item.name).join(", "), items };
}

/** The reading of a line as a kind, from that kind's best path. */
export function detailsOf(text: string, kind: CaptureKind, path: FramePath | undefined, lattice: Lattice, context: CaptureContext): CaptureIntent {
    if (!path) return captureAs(text, kind, context);
    switch (kind) {
        case "event":
        case "task": return otherHalf(eventOrTask(kind, text, path, lattice, context), text, context);
        case "expense": return expense(text, path, lattice, context);
        case "person": return person(text, path, lattice, context);
        case "thing": return thing(text, path, lattice, context);
        case "document": return captureAs(text, "document", context);
        default: return captureAs(text, kind, context);
    }
}

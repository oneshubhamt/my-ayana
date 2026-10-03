/**
 * The one table: every feature a piece can carry, and its weight. A piece's cost is the sum of
 * its features' weights; a reading's cost is the sum along its path. Lower is likelier.
 *
 * The table below is set by hand: each weight a reason, written down. It is the prior learning
 * starts from and is pulled back toward (learn.ts); the app reads with `WEIGHTS`, the hand-set
 * table with the learned values (`learned.ts`, written by `node qa/learn.mjs --write`) in place.
 */
import { LEARNED } from "./learned";

export const HAND_SET = {
    /** Any word, read as itself: the fallback every line can always be read with. */
    "word": 1,
    /** A word that carries nothing ("um", "okay", "please"): nearly free, and the same in every frame, so it never sways the kind. */
    "filler": 0.1,
    /** A number read as a plain word: a number left unexplained. */
    "word.number": 1,
    /** A day read as a plain word: a day left unexplained. */
    "word.day": 0.6,
    /** Money read as a plain word: a ₹ amount is money wherever it sits. */
    "word.money": 1.5,
    /** A word read as written although it parts into known words ("dinnertomorrow"): likelier glued. */
    "word.glued": 0.6,
    /** Two written numbers read as one amount ("taxi 4 50"): likelier one number with a stray space. */
    "word.joined": 0.4,
    /** Punctuation: costs nothing to read. */
    "mark": 0,
    /** Reading past one of the app's strong words ("met", "hope to", "buy") as a plain word: unlikely, since people mean them. */
    "cue.ignored": 0.8,
    /** A day and a time in one run of words: "friday 8pm", "tomorrow at 8". */
    "when.day-time": 0.15,
    /** A day: "tomorrow", "12 oct", "the 12th", "next friday". */
    "when.day": 0.2,
    /** A bare weekday ("friday"), which may mean the last one or the next. */
    "when.weekday": 0.3,
    /** A short weekday followed by a word ("sun cream"): likelier the word's first half. */
    "when.short": 2,
    /** A clock time with am, pm, noon or minutes: "8pm", "8:30", "noon". */
    "when.time": 0.2,
    /** A time said loosely, its half of the day read from the words: "at 8". */
    "time.loose": 0.4,
    /** A bare number that could be an hour: "dinner 8". Unlikely on its own. */
    "time.bare": 2.5,
    /** A bare number beside a day: "museum 2 tomorrow", likelier two o'clock. */
    "time.beside": 0.8,
    /** A bare number beside a day gone: "taxi 8 yesterday", likelier money, as plans are mostly ahead. */
    "time.gone": 2,
    /** A meal and a small number after it, read as the meal at that hour: "dinner 8". */
    "time.meal": 0.8,
    /** The words held a slip, put right: "fridya", "tommorow". */
    "slip": 0.4,
    /**
     * A word read as another than typed, a slip put right (respell.ts): what was typed is presumed
     * meant, so reading it otherwise costs, and more for each slip it takes, by how likely that slip is.
     */
    "respelled": 0.6,
    /** Put right as a grammar word or a verb, rather than one of the app's own words. */
    "respelled.grammar": 0.2,
    /** Each slip, likeliest cheapest: two letters swapped, a doubled letter, one missing, one extra, a vowel for a vowel, one wrong; or typed as it sounds. */
    "slip.swap": 0.2,
    "slip.doubled": 0.2,
    "slip.missing": 0.4,
    "slip.extra": 0.4,
    "slip.vowel": 0.4,
    "slip.wrong": 0.8,
    "slip.sound": 0.4,
    /** Several days: "12-18 oct", "fri to sun", "for 3 nights". */
    "span": 0.1,
    /** A length of time: "3 hours", "two days". */
    "duration": 0.2,
    /** An amount with a currency: "₹450", "300 rs", "$12". */
    "amount": 0.1,
    /** An amount written in thousands: "2.5k". */
    "amount.thousands": 0.2,
    /** A bare number read as money: "zorp 450". Its size adds evidence below. */
    "amount.bare": 1.2,
    /** A bare sum under ten: few things cost that little, so likelier a count or an hour. */
    "amount.small": 1.1,
    /** A bare number of seven digits or more read as money: likelier a phone number or a reference. */
    "amount.huge": 2,
    /** A bare sum under a hundred. */
    "amount.tens": 0.3,
    /** A bare number first in the line, before a word: likelier a count ("10 diapers"). */
    "amount.first": 0.5,
    /** A number after "for": "bought a hat for 400" is a price. */
    "amount.priced": 0.3,
    /** A count of things: "3", "two". */
    "quantity": 0.9,
    /** A count marked as one: "x4", "3x". */
    "quantity.marked": 0.3,
    /** A count over twelve: lists rarely hold that many of a thing. */
    "quantity.large": 0.8,
    /** A count after the thing, at the end: "socks 3" (written, but less often than "3 socks"). */
    "quantity.after": 0.5,
    /** Someone you know, by name. */
    "name.known": 0.2,
    /** A capitalised word that may be a name. */
    "name.capitalised": 1.4,
    /** A capitalised word right after "met", "meet" or "with": likelier a name than one anywhere else. */
    "name.met": 0.5,
    /** A title and the name after it: "Dr Mehta". A title says a name follows. */
    "name.titled": 0.3,
    /** A lower-case word after "met", "meet" or "with", as dictation writes names. */
    "name.loose": 1.6,
    /** A document's reference by its shape: "Z1234567". */
    "reference": 0.3,
    /** A phone number or an email address. */
    "contact": 0.1,
    /** A record of the journey, named: "the charger" when a charger is on your list. */
    "record": 0.3,
    /** A record named by only part of its name: "charger" for Phone charger. */
    "record.partial": 0.3,
    /** A record named by meaning, not by its words: "the cab" for Taxi. */
    "record.meaning": 0.8,
    /** A name found by its sound: "Laxmi" for Lakshmi. */
    "name.sound": 0.5,
    /** One of the app's own words (see the vocabulary). */
    "cue": 0.3,
    /** The shape of a sentence or a question, read as one piece. */
    "shape": 0.3,

    // Frames: the shape of each kind of line, and what its pieces cost within it.
    /** Something to pack: the reading every short line falls back to. */
    "frame.thing": 0.5,
    /** A word after an instruction's verb, a hope, "met" or a cadence: what it is about, expected, so cheaper than a word anywhere. */
    "object": 0.6,
    /** One of the app's documents with its reference: "passport Z1234567". */
    "frame.document": 0.3,
    /** "pack", "don't forget my": the app's word for things to pack. */
    "thing.pack": 0.1,
    /** A word in a line written as a list: lists are things. */
    "thing.listed": 0.5,
    /** A thing already on your list, named: "buy sunscreen" with sunscreen on it is that thing, still to get. */
    "thing.known": 0.2,
    /** A word that judges, in a thing to pack ("hotel nice"): things are named, not judged. */
    "thing.judged": 3,
    /** A word that judges, in a note: what notes are for. */
    "note.judged": 0.1,
    /** A word that judges, in a plan or a to-do: they rarely judge. */
    "plan.judged": 1,
    /** "buy", "get", "borrow": still to get. */
    "thing.buy": 0.6,
    /** "bought", "got", "picked up": picked up on the way. */
    "thing.bought": 0.2,
    /** A little word ("the", "at", "from") in a thing to pack: things are named, sentences are noted. */
    "thing.function": 0.5,
    /** A subject, a helper verb, a question word or a "not" in a thing to pack: things have none. */
    "thing.clause": 1,
    /** A verb form in a thing to pack: "rented", "loved". */
    "thing.verb": 1.5,
    /** A note: dear to start, cheap per word, so long lines and sentences are notes. */
    "frame.note": 3.5,
    "note.word": 0.6,
    /** A number in a note: counts belong to lists of things more than to sentences. */
    "note.number": 0.5,
    /** "Make a note", "note": the app's word for a note, said in the line. */
    "note.marked": 0.1,
    /** A sentence's or a question's shape, inside a note. */
    "note.shape": 0.2,
    /** A question asked first ("what time is checkout") read as anything but a note. */
    "question.first": 2.5,
    /** A plan: needs a day, a time or several days. */
    "frame.event": 0.6,
    /** A verb of going or doing in a plan: "drive to Sintra friday", "visit the fort tomorrow". */
    "event.going": 0.2,
    /** A verb in the past in a plan ("skipped the gym today"): what happened is no plan. */
    "event.told": 1,
    /** "is", "was" in a plan ("the road is unhinged at 2am"): plans rarely say what something is. */
    "event.copula": 0.6,
    /** A line in the negative ("I won't be able to visit the museum on the 14th"): no plan. */
    "event.negated": 3,
    /** A to-do: begins with a verb, or "need to", "remember to", "remind me to". */
    "frame.task": 0.3,
    "task.lead": 0.2,
    /** A verb of going or doing leading a to-do ("drive to Sintra friday 9am"): likelier a plan when there is a day. */
    "task.going": 0.8,
    /** A clock time in a to-do: plans have times more often than to-dos do. */
    "task.clock": 0.4,
    /** A verb in the past in a to-do ("I wrote diary today"): what happened is no to-do. */
    "task.told": 1,
    /** A line in the negative ("I couldn't write my answers today"): no to-do. */
    "task.negated": 3,
    "task.buy": 0.5,
    /** Several days in a to-do: something lasting days is a plan. */
    "task.span": 2,
    /** A word before a frame's lead ("tomorrow we must…" aside): expectations are costs, not walls. */
    "lead.late": 1.2,
    /** Something to do before leaving: "before I go: …". */
    "frame.before": 0.2,
    /** Money: needs an amount, whatever it was for. */
    "frame.expense": 0.3,
    /** Money still to pay, maybe with no amount yet: "pay rent by the 2nd". */
    "frame.pay": 0.3,
    "expense.pay": 0.2,
    "expense.spent": 0.2,
    /** Money on a day named to come ("taxi 300 tomorrow"): money to pay, likelier said with "pay". */
    "expense.ahead": 0.5,
    /** A clock time with no day in money: "table for 4 at 8" is a plan. */
    "expense.clock": 0.8,
    /** "bought", "got" with an amount: it was paid for. */
    "expense.bought": 0.3,
    /** A past verb with an amount: "rented a scooter 500". */
    "expense.past": 0.4,
    /** Someone met or to meet: names someone, with met, meet or with. */
    "frame.person": 0.3,
    /** A number among someone's words: names have no numbers. */
    "person.number": 2,
    /** A bare hour after the names: "dinner with Ravi 8". */
    "person.hour": 0.6,
    /** Said with feeling ("what a view", "!", a smiling face) in anything but a note: things, plans and to-dos aren't exclaimed. */
    "exclaimed": 1.5,
    /** A colon or a comma outside a list of things: lines with them are mostly lists. */
    "mark.list": 0.6,
    /** An intention: begins with hope to, would love to …. */
    "frame.hope": 0.3,
    /** A question: asked by its shape, a question word or a question mark. */
    "frame.ask": 1,
    /** A question word ("what", "how much", "any"), a helper first ("is the …", "do we …"), or a question mark. */
    "ask.word": 0,
    /** A little word in a question: questions are made of them. */
    "ask.function": 0.1,
    /** A word with content in a question: the app answers about what it keeps, so questions are short. */
    "ask.content": 0.4,
    /** A word before what asks: a question opens with it ("spent how much on food" is still one; "…even when it rained" is no question). */
    "ask.late": 1,
    /** A new journey: the word for one ("trip", "holiday") and its days. */
    "frame.journey": 1,
    /** A journey on a single day, not over several: likelier a plan ("day trip to Sintra friday"). */
    "journey.day": 1.5,
    /** A habit: has a cadence, daily or weekly. */
    "frame.habit": 0,
} as const satisfies Readonly<Record<string, number>>;

/**
 * How the ranking turns costs into decisions. Probabilities are e^(−cost / temperature); the
 * entropy of the top readings, in bits, decides whether the runner-up is offered as the "or", and
 * whether the bar says it isn't sure.
 */
export const DECISION = {
    /** Fitted to the labelled lines (temperature scaling, in learned.ts), so the bar's confidence matches how often it is right; 0.6 by hand before. */
    temperature: LEARNED.temperature ?? 0.6,
    /**
     * Offer the "or" when the guess and the runner-up hold at least this many bits between them (0.85: about
     * 73 to 27). Chosen with the learned table as 0.9 was with the hand-set one: the lowest that offers it
     * on clear lines no more often (4% of them, across the tuned sets).
     */
    orBits: 0.85,
    /** Name one record when the matches hold fewer bits than this; else list them to pick from. */
    pickBits: 0.8,
    /** Ask rather than state the kind ("Plan?") when the top three readings hold this many bits or more (0.97: a two-way toss closer than 58 to 42). */
    unsureBits: 0.97,
} as const;

export type Feature = keyof typeof HAND_SET;

/** A table of weights, one a feature: the shipped one, or one being learned. */
export type Weights = Readonly<Record<Feature, number>>;

/** The table the app reads with: the hand-set one, with what learning found in place. */
export const WEIGHTS: Weights = { ...HAND_SET, ...LEARNED.weights };

export function costOf(features: readonly Feature[], weights: Weights = WEIGHTS): number {
    let sum = 0;
    for (const feature of features) sum += weights[feature];
    return sum;
}

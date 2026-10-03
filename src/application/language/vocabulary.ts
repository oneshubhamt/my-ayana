/**
 * The only words the lattice reader lists, in two groups (PARSER.md, "Grammar, not word lists"):
 *
 * - **Grammar**: the closed classes of English, small and the same for everyone: pronouns,
 *   articles, prepositions, helper verbs, question words, fillers.
 * - **The app's own words**: the words for its kinds and acts, finite because what the app does
 *   is finite: met, paid, packed, hope to, daily, remind me.
 * - **Time, number and money**: the days, months and parts of a day, numbers said as words, units
 *   of time, and currencies: closed classes too, the same for everyone.
 *
 * Words for things in the world (charger, museum, taxi) are never listed here: a line is read by
 * its structure, so a word nobody listed reads as well as one somebody did.
 */
import type { AppPlace, JourneyPart } from "../reading/ask";
import type { CaptureKind } from "../reading/intent";

export type GrammarRole =
    /** Someone doing something: "I", "we", "they". */
    | "subject"
    /** Before a noun: "a", "the", "my", "some". */
    | "determiner"
    | "preposition"
    /** Helper verbs: "was", "is", "will", "gonna". */
    | "helper"
    | "question"
    | "conjunction"
    | "negation"
    /** Words that strengthen the next: "very", "too", "really". */
    | "degree"
    /** Words that carry nothing for the reading: "um", "okay so", "please", "just". */
    | "filler"
    /** Words that stand for anything at all, as pronouns stand for nouns: "stuff", "things", "something". */
    | "general";

const GRAMMAR: ReadonlyArray<readonly [role: GrammarRole, words: readonly string[]]> = [
    ["subject", ["i", "we", "you", "he", "she", "they", "it", "i'm", "im", "we're", "you're", "they're", "it's", "i've", "we've", "i'd", "we'd", "i'll", "we'll", "there"]],
    ["determiner", ["a", "an", "the", "my", "our", "your", "his", "her", "their", "its", "some", "this", "that", "these", "those", "any", "all", "every", "each", "another", "more", "few", "much", "many"]],
    ["preposition", ["at", "in", "on", "for", "with", "from", "to", "by", "near", "of", "about", "into", "onto", "over", "under", "after", "before", "around", "till", "until", "via", "per", "without", "through", "across", "inside", "outside", "off", "up", "out"]],
    ["helper", ["am", "is", "are", "was", "were", "be", "been", "being", "has", "have", "had", "will", "would", "shall", "should", "can", "could", "may", "might", "must", "do", "does", "did", "gonna", "wanna", "gotta", "going", "got", "need", "want", "isn't", "wasn't", "aren't", "weren't", "won't", "can't", "couldn't", "shouldn't", "didn't", "don't", "doesn't"]],
    ["question", ["what", "when", "where", "who", "why", "how", "which", "whose", "what's", "whats", "where's", "wheres", "who's", "whos", "when's", "how's"]],
    ["conjunction", ["and", "or", "but", "then", "also", "plus", "because", "if", "while", "&"]],
    ["negation", ["not", "no", "never", "nothing", "couldn't", "couldnt", "can't", "cant", "won't", "wont", "didn't", "didnt", "don't", "dont", "wasn't", "isn't", "shouldn't", "unable"]],
    ["general", ["stuff", "thing", "things", "something", "anything", "everything", "item", "items"]],
    ["degree", ["very", "too", "really", "quite", "super", "extremely", "pretty", "totally", "absolutely"]],
    ["filler", ["um", "umm", "uh", "uhh", "er", "erm", "hmm", "okay", "ok", "okk", "so", "please", "pls", "plz", "kindly", "just", "actually", "basically", "like", "well", "oh", "hey", "hi", "yeah", "yes", "alright", "right", "fine", "now", "lol", "haha", "ngl", "omg", "tbh", "btw", "imo", "fyi", "pls", "plss"]],
];

const BY_GRAMMAR = new Map<string, GrammarRole[]>();
for (const [role, words] of GRAMMAR) for (const word of words) BY_GRAMMAR.set(word, [...(BY_GRAMMAR.get(word) ?? []), role]);

/** The grammatical roles a word plays, if it is one of the closed-class words. */
export function grammarOf(word: string): readonly GrammarRole[] {
    return BY_GRAMMAR.get(word) ?? [];
}

/** Whether a word only fills ("um", "okay so", "please"): it carries nothing for the reading. */
export function fills(word: string): boolean {
    const roles = grammarOf(word.toLowerCase().replace(/[,.]$/, ""));
    return roles.length > 0 && roles.every((role) => role === "filler");
}

/** Words that open an exclamation before "a" or "an": "what a view", "such a day", and "wat", as quick typing writes it. */
export const EXCLAIMING: readonly string[] = ["what", "wat", "such"];

/** The app's words for someone's details, said beside them: "Ravi's number …", "Sunil email …". */
export const CONTACT_WORDS: readonly string[] = ["number", "no", "phone", "mobile", "cell", "contact", "email", "mail", "whatsapp", "ph"];

/** Contractions typed without their apostrophe, as quick typing and dictation often write them. */
export const CONTRACTIONS: Readonly<Record<string, string>> = { whats: "what's", whos: "who's", wheres: "where's", hows: "how's", dont: "don't", cant: "can't", wont: "won't", im: "i'm", ive: "i've", didnt: "didn't", havent: "haven't" };

/** The app's own words, by the kind or act they belong to. */
export type CueRole =
    | "prefix" | "ask" | "go" | "act" | "meet" | "met" | "hope" | "cadence" | "before"
    /** The app's words for its kinds, said in a sentence rather than as a prefix: "make a note", "reminder", "plan". */
    | "noting" | "planning" | "document"
    /** The words for a journey itself: "trip", "journey", "holiday". With days, a new journey; on one day, maybe only a plan ("day trip"). */
    | "trip"
    | "pack" | "buy" | "bought" | "pay" | "spent" | "task" | "journey" | "visit" | "budget" | "remind"
    /** Meals: times of day, like "morning", so "dinner 8" is likelier eight o'clock. */
    | "meal";

/** What makes a line a to-do, said first; the to-do is what follows: "need to call the bank", "todo: passport photos". */
export const TASK_LEADS: readonly string[] = ["remember to", "don't forget to", "dont forget to", "need to", "have to", "must", "todo", "to do", "task"];
/** The words of a hope, before "to" or "of": "hope to see the sunrise", "I'd love to learn a dosa recipe". */
export const HOPING: readonly string[] = ["hope", "hoping", "wish", "wishing", "would love", "'d love", "’d love", "really want", "dream", "dreaming"];
/** How often a habit is kept, as written: "stretch daily", "every morning: meditate", "call home once a week". */
export const DAILY: readonly string[] = ["daily", "every day", "everyday", "each day", "every morning", "every evening", "every night"];
export const WEEKLY: readonly string[] = ["weekly", "every week", "everyweek", "once a week"];
/** Someone met, or to meet: "met Ana", "ran into Ravi"; "meet Ravi", "staying with Meera". */
export const MET_PHRASES: readonly string[] = ["met", "ran into", "bumped into", "made friends with"];
export const MEET_PHRASES: readonly string[] = ["meet", "meeting", "staying with", "stay with"];
/** What is done together, before "with" and the names: "dinner with Ravi", "chai with Meera". */
export const DONE_WITH: readonly string[] = ["breakfast", "lunch", "dinner", "coffee", "tea", "drinks", "chai"];
/** Words that describe someone rather than name them: "met the guide", "dinner with my sister". */
export const NOT_NAMES: readonly string[] = ["the", "a", "an", "my", "our", "your", "his", "her", "their", "some", "someone", "people", "everyone"];
/** Titles said before a name, which belong to it: "Dr Mehta", "Mr. Kapoor", "Smt Lakshmi". */
export const HONORIFICS: readonly string[] = ["dr", "mr", "mrs", "ms", "miss", "mx", "prof", "sir", "madam", "shri", "sri", "smt", "capt", "fr", "sr"];
/** Words after the names that begin what is said of them: "Ana at the café", "Ravi who runs the shop". */
export const NAME_ENDS: readonly string[] = ["at", "in", "near", "from", "by", "for", "who", "about", "over", "on"];
/** A place visited: "visited the fort". */
export const VISIT_PHRASES: readonly string[] = ["visited", "been to", "went to see"];
/** A new journey, said so: "new trip Goa 12-18 oct", "plan a journey to Hampi". */
export const JOURNEY_STARTS: readonly string[] = ["new", "start a", "plan a"];
export const JOURNEY_NAMES: readonly string[] = ["journey", "trip", "vacation", "holiday", "holidays"];
/** Words that begin a journey being planned or begun, before its name: "planning a trip to …", "starting our journey". */
export const JOURNEY_PLANNING: readonly string[] = ["planning", "plan", "planned", "start", "starting", "begin", "beginning", "make", "new", "going on"];
/** One of the journey's habits kept: "did yoga", "yoga done", "✓ walk". */
export const KEPT_WORDS: readonly string[] = ["did", "done", "kept", "finished"];
export const KEPT_AFTER: readonly string[] = ["done"];
/** The journey's budget, and whose it is: "trip budget 50k", "budget is 2 lakh". */
export const BUDGET_WORDS: readonly string[] = ["budget"];
export const BUDGET_OWNERS: readonly string[] = ["trip", "journey", "total", "my", "our", "the"];
/** Words that say a line gives a document's details: "passport no. Z1234567", "PNR 4521873", "valid till 2031". */
export const DOCUMENT_MARKERS: readonly string[] = ["no", "number", "ref", "reference", "pnr", "code", "expires", "expire", "expiry", "valid till", "valid until", "valid to"];
export const EXPIRY_WORDS: readonly string[] = ["expires", "expire", "expiry", "exp", "valid till", "valid until", "valid to"];

/** The parts of a journey by the names they are asked for: "open money", "show goa journal". */
export const APP_PARTS: Readonly<Record<string, JourneyPart>> = {
    days: "days", plans: "days", timeline: "days", schedule: "days", itinerary: "days", calendar: "days",
    people: "company", places: "company", "people and places": "company", "people & places": "company", company: "company",
    money: "money", spending: "money", expenses: "money", budget: "money",
    things: "things", packing: "things", "packing list": "things", bag: "things",
    rhythm: "rhythm", habits: "rhythm", intentions: "rhythm",
    journal: "journal", notes: "journal", diary: "journal",
};
/** The app's pages outside any journey, by their names: "go to settings". */
export const APP_PLACES: Readonly<Record<string, AppPlace>> = {
    home: "home", journeys: "journeys", "all journeys": "journeys", trips: "journeys",
    "your things": "library", "my things": "library", library: "library",
    settings: "settings", inbox: "inbox", everyone: "people", documents: "documents", docs: "documents",
    guide: "guide", help: "guide", "how ayana works": "guide",
};

/** The app's names for its kinds, written first with a colon or a dash ("note: …", "plan - …"), and the kind each names; a goal is an intention. */
export const KIND_NAMES: Readonly<Record<string, CaptureKind | "goal">> = {
    note: "note", task: "task", todo: "task", pack: "thing", thing: "thing", plan: "event", event: "event", spent: "expense", expense: "expense",
    goal: "goal", intention: "goal", habit: "rhythm", person: "person", journey: "journey", trip: "journey", document: "document", doc: "document",
};

/** The app's words for a note or a reminder, said first and followed by what it is: "make a note, …", "note that …", "Reminder: …". */
export const MARKERS: Readonly<Record<string, "note" | "task">> = {
    "make a note": "note", "make note": "note", "note down": "note", "note that": "note", "quick note": "note", note: "note", reminder: "task",
};

/** The kinds of document the app keeps, by name: they make a document only with a reference ("passport Z1234567"). */
export const DOCUMENT_WORDS: readonly string[] = ["passport", "visa", "ticket", "tickets", "e-ticket", "eticket", "boarding pass", "pnr", "booking", "reservation", "voucher", "confirmation", "insurance", "permit", "licence", "license", "policy", "aadhaar", "pan card", "id card"];

const CUES: ReadonlyArray<readonly [role: CueRole, phrases: readonly string[]]> = [
    ["prefix", Object.keys(KIND_NAMES)],
    ["ask", ["how much", "how many", "what", "what's", "whats", "when", "where", "who", "who's", "whos", "which", "any", "anything"]],
    ["go", ["open", "go to", "goto", "show", "show me", "take me to", "jump to", "switch to"]],
    ["act", ["packed", "unpacked", "unpack", "remove", "delete", "take off", "rename", "make", "move", "shift", "was", "cost", "change", "done", "did", "finished", "completed", "cancel", "call off", "scrap", "cancelled", "canceled", "paid"]],
    ["meet", MEET_PHRASES],
    ["met", MET_PHRASES],
    ["hope", ["hope to", "hoping to", "hope of", "wish to", "would love to", "i'd love to", "really want to", "dream of", "i hope to", "i'm hoping to", "i am hoping to", "we hope to", "we're hoping to", "i wish to", "i'd like to", "i want to", "we want to", "want to", "i wanna"]],
    ["cadence", ["daily", "every day", "everyday", "each day", "every morning", "every evening", "every night", "every afternoon", "weekly", "every week", "once a week", "twice a week", "thrice a week", "every weekend", "twice a day", "every alternate day", "every other day", "alternate days", "on alternate days"]],
    ["noting", ["note", "make a note", "make note", "note that", "note down", "quick note", "noted", "journal"]],
    ["planning", ["plan", "plans to", "plan to", "planning to", "plan is to", "the plan is"]],
    ["before", ["before i go", "before we go", "before i leave", "before we leave", "before leaving", "before the trip", "before the journey", "before we start", "before go", "before leave", "before trip"]],
    ["pack", ["pack", "don't forget", "dont forget", "don't forget my", "dont forget my", "carry", "bring my", "take my", "need to carry", "need to pack", "packing list", "pack list", "things to pack", "stuff to pack", "to pack", "to carry", "carrying", "bringing", "taking my"]],
    ["document", DOCUMENT_WORDS],
    ["buy", ["buy", "get", "borrow"]],
    ["bought", ["bought", "got", "picked up"]],
    ["pay", ["pay", "owe"]],
    ["spent", ["spent", "paid", "spend"]],
    // The phrases that make a line a to-do whatever verb follows; the verbs themselves are read by their form.
    ["task", ["remember to", "remember", "reminder", "don't forget to", "dont forget to", "need to", "have to", "has to", "must", "gotta", "got to", "should", "todo", "to do", "remind me to"]],
    ["journey", JOURNEY_STARTS.flatMap((start) => JOURNEY_NAMES.map((name) => `${start} ${name}`))],
    ["trip", JOURNEY_NAMES],
    ["visit", VISIT_PHRASES],
    ["budget", BUDGET_WORDS],
    ["remind", ["remind me"]],
    ["meal", ["breakfast", "brunch", "lunch", "dinner", "supper", "drinks"]],
];

/**
 * What a question to the + bar can ask about, by the app's words for each, the first a question
 * holds deciding: money still to pay, to-dos, who is expected, what was spent, what's left to
 * pack, what's next; and "how much" alone, what was spent.
 */
export const ASKED_ABOUT: ReadonlyArray<readonly [topic: "owed" | "todo" | "meeting" | "spent" | "left" | "next", phrases: readonly string[]]> = [
    ["owed", ["owe", "owed", "owing", "unpaid", "to pay", "haven't paid", "havent paid", "not paid", "not yet paid", "yet to pay"]],
    ["todo", ["to do", "todo", "todos", "to-do", "to-dos", "tasks", "overdue", "due"]],
    ["meeting", ["meeting", "seeing", "expected", "coming", "meet", "see"]],
    ["spent", ["spend", "spent", "spending", "cost", "costs", "paid", "pay", "total"]],
    ["left", ["left", "remaining", "pack", "packed", "packing", "to get"]],
    ["next", ["next", "coming up", "now"]],
    ["spent", ["how much"]],
];
/** What may be asked of a day besides the day itself: "what's planned for friday", "anything happening tomorrow". */
export const ASKED_OF_A_DAY: readonly string[] = ["planned", "plan", "plans", "happening", "doing", "schedule", "agenda", "lined"];
/** Words in a question about money that say nothing of what it was spent on: "so far", "on this trip". */
export const ASKED_NOISE: readonly string[] = ["so far", "in total", "altogether", "this (?:trip|journey)", "on this (?:trip|journey)", "here"];

/** The longest cue phrase, in words: how far the scanner looks ahead. */
export const LONGEST_CUE = Math.max(...CUES.flatMap(([, phrases]) => phrases.map((phrase) => phrase.split(" ").length)));

const BY_PHRASE = new Map<string, CueRole[]>();
for (const [role, phrases] of CUES) for (const phrase of phrases) BY_PHRASE.set(phrase, [...(BY_PHRASE.get(phrase) ?? []), role]);

/** The roles a phrase plays, if it is one of the app's words: "met" is only met; "paid" both an act and spending. */
export function rolesOf(phrase: string): readonly CueRole[] {
    return BY_PHRASE.get(phrase) ?? [];
}

// ---------------------------------------------------------------- time, number and money

export const WEEKDAYS: readonly string[] = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
/** Weekdays written short, which are also words ("sun cream", "sat down"): days only where a day can stand. */
export const SHORT_WEEKDAYS: readonly string[] = [...WEEKDAYS.map((day) => day.slice(0, 3)), "tues", "weds", "thur", "thurs"];
export const MONTHS: readonly string[] = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
export const SHORT_MONTHS: readonly string[] = [...MONTHS.map((month) => month.slice(0, 3)), "sept"];
/** Words that name a day by where it stands from today. */
export const DAY_WORDS: readonly string[] = ["today", "tonight", "tomorrow", "tmrw", "tmr", "yesterday"];
export const PARTS_OF_DAY: readonly string[] = ["morning", "afternoon", "evening", "night"];
/** Lengths of time, as a pattern: "3 hours", "two days". */
export const TIME_UNIT = /^(?:hours?|hrs?|minutes?|mins?|days?|nights?|weeks?)$/;

/** Numbers said as words, as dictation writes them: "dinner at eight", "two towels". */
export const NUMBER_WORDS: Readonly<Record<string, number>> = {
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
    thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
    twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
/** Words that multiply the number before them: "four hundred", "2 lakh". */
export const NUMBER_SCALES: Readonly<Record<string, number>> = { hundred: 100, thousand: 1000, lakh: 100000, lakhs: 100000 };
/** Counts in words, "a" and "an" among them: "an hour", "a pair of socks". */
export const COUNTS: Readonly<Record<string, number>> = { a: 1, an: 1, ...NUMBER_WORDS };

/** Currencies, by sign, code and name, as a pattern's source: the signs first, as they are written before the amount. */
export const CURRENCY_SIGNS = String.raw`₹|\$|€|£|¥`;
/** Currencies' names said as words: "450 rupees", "twenty bucks". */
export const CURRENCY_WORDS: readonly string[] = ["rupee", "rupees", "dollar", "dollars", "bucks", "euro", "euros", "pound", "pounds", "quid", "dirham", "dirhams", "baht", "dong", "yen", "ringgit"];
export const CURRENCY_NAMES = [String.raw`rs\.?`, "inr", "usd", "eur", "gbp", "jpy", "aed", "sgd", "thb", "vnd", "lkr", "npr", "myr", "idr", ...[...CURRENCY_WORDS].sort((a, b) => b.length - a.length)].join("|");
/** Words a day or a time can begin with; a run of words starting with anything else is never read as one. */
export const WHEN_START: ReadonlySet<string> = new Set([
    ...DAY_WORDS, ...PARTS_OF_DAY, ...WEEKDAYS, ...SHORT_WEEKDAYS, ...MONTHS, ...SHORT_MONTHS,
    "day", "last", "next", "this", "on", "at", "around", "by", "the", "in", "noon", "midday", "midnight", "weekend", "over", "from",
]);
/** The words that say which half of the day an hour is in, or that it is on the hour. */
export const AM_PM = /^(?:am|pm|a\.m|p\.m|o'clock|oclock)$/;

// ---------------------------------------------------------------- for the speller

const wordsIn = (phrases: readonly string[]) => phrases.flatMap((phrase) => phrase.split(/[\s-]+/)).filter((word) => /^[a-z']{3,}$/.test(word));

/**
 * The words that tell the app what to do, which a slip must never hide: the app's own words, the
 * kinds' names, what a question can ask, days, months and times, numbers said as words, currencies.
 * The speller reads a slip of one of these first ("bfeore I go", "cnacel dinner", "fourty").
 */
export const APP_WORDS: ReadonlySet<string> = new Set(wordsIn([
    ...CUES.flatMap(([, phrases]) => phrases), ...Object.keys(KIND_NAMES), ...Object.keys(MARKERS),
    ...ASKED_ABOUT.flatMap(([, phrases]) => phrases), ...ASKED_OF_A_DAY, ...CONTACT_WORDS, ...DOCUMENT_WORDS,
    ...WEEKDAYS, ...MONTHS, ...DAY_WORDS, ...PARTS_OF_DAY, "noon", "midnight", "weekend", "hour", "hours", "minute", "minutes", "day", "days", "night", "nights", "week", "weeks",
    ...Object.keys(NUMBER_WORDS), ...Object.keys(NUMBER_SCALES), ...CURRENCY_WORDS, ...Object.keys(APP_PARTS), ...Object.keys(APP_PLACES),
]));
/** The closed-class words of English, as the speller knows them: "becuase", "teh", "wich". */
export const GRAMMAR_WORDS: ReadonlySet<string> = new Set(wordsIn(GRAMMAR.flatMap(([, words]) => words)));

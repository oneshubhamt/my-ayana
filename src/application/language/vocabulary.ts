/**
 * The only words the lattice reader lists, in two groups (PARSER.md, "Grammar, not word lists"):
 *
 * - **Grammar**: the closed classes of English, small and the same for everyone: pronouns,
 *   articles, prepositions, helper verbs, question words, fillers.
 * - **The app's own words**: the words for its kinds and acts, finite because what the app does
 *   is finite: met, paid, packed, hope to, daily, remind me.
 *
 * Words for things in the world (charger, museum, taxi) are never listed here: a line is read by
 * its structure, so a word nobody listed reads as well as one somebody did.
 */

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

/** The app's own words, by the kind or act they belong to. */
export type CueRole =
    | "prefix" | "ask" | "go" | "act" | "meet" | "met" | "hope" | "cadence" | "before"
    /** The app's words for its kinds, said in a sentence rather than as a prefix: "make a note", "reminder", "plan". */
    | "noting" | "planning" | "contact" | "document"
    | "pack" | "buy" | "bought" | "pay" | "spent" | "task" | "journey" | "visit" | "budget" | "remind"
    /** Meals: times of day, like "morning", so "dinner 8" is likelier eight o'clock. */
    | "meal";

export const CUES: ReadonlyArray<readonly [role: CueRole, phrases: readonly string[]]> = [
    ["prefix", ["note", "task", "todo", "pack", "thing", "plan", "event", "spent", "expense", "goal", "intention", "habit", "person", "journey", "trip", "document", "doc"]],
    ["ask", ["how much", "how many", "what", "what's", "whats", "when", "where", "who", "who's", "whos", "which", "any", "anything"]],
    ["go", ["open", "go to", "goto", "show", "show me", "take me to", "jump to", "switch to"]],
    ["act", ["packed", "unpacked", "unpack", "remove", "delete", "take off", "rename", "make", "move", "shift", "was", "cost", "change", "done", "did", "finished", "completed", "cancel", "call off", "scrap", "cancelled", "canceled", "paid"]],
    ["meet", ["meet", "meeting", "staying with", "stay with"]],
    ["met", ["met", "ran into", "bumped into", "made friends with"]],
    ["hope", ["hope to", "hoping to", "hope of", "wish to", "would love to", "i'd love to", "really want to", "dream of", "i hope to", "i'm hoping to", "i am hoping to", "we hope to", "we're hoping to", "i wish to", "i'd like to", "i want to", "we want to", "want to", "i wanna"]],
    ["cadence", ["daily", "every day", "everyday", "each day", "every morning", "every evening", "every night", "every afternoon", "weekly", "every week", "once a week", "twice a week", "thrice a week", "every weekend", "twice a day", "every alternate day", "every other day", "alternate days", "on alternate days"]],
    ["noting", ["note", "make a note", "make note", "note that", "note down", "quick note", "noted", "journal"]],
    ["planning", ["plan", "plans to", "plan to", "planning to", "plan is to", "the plan is"]],
    ["before", ["before i go", "before we go", "before i leave", "before we leave", "before leaving", "before the trip", "before the journey", "before we start", "before go", "before leave", "before trip"]],
    ["pack", ["pack", "don't forget", "dont forget", "don't forget my", "dont forget my", "carry", "bring my", "take my", "need to carry", "need to pack", "packing list", "pack list", "things to pack", "stuff to pack", "to pack", "to carry", "carrying", "bringing", "taking my"]],
    // The kinds of document the app keeps, by name: they make a document only with a reference ("passport Z1234567").
    ["document", ["passport", "visa", "ticket", "boarding pass", "pnr", "booking", "reservation", "voucher", "insurance", "permit", "licence", "license", "policy", "aadhaar", "pan card", "id card"]],
    ["buy", ["buy", "get", "borrow"]],
    ["bought", ["bought", "got", "picked up"]],
    ["pay", ["pay", "owe"]],
    ["spent", ["spent", "paid", "spend"]],
    // The phrases that make a line a to-do whatever verb follows; the verbs themselves are read by their form.
    ["task", ["remember to", "remember", "reminder", "don't forget to", "dont forget to", "need to", "have to", "has to", "must", "gotta", "got to", "should", "todo", "to do", "remind me to"]],
    ["journey", ["new journey", "new trip", "start a journey", "plan a trip"]],
    ["visit", ["visited", "been to", "went to see"]],
    ["budget", ["budget"]],
    ["remind", ["remind me"]],
    ["meal", ["breakfast", "brunch", "lunch", "dinner", "supper", "drinks"]],
];

/** The longest cue phrase, in words: how far the scanner looks ahead. */
export const LONGEST_CUE = Math.max(...CUES.flatMap(([, phrases]) => phrases.map((phrase) => phrase.split(" ").length)));

const BY_PHRASE = new Map<string, CueRole[]>();
for (const [role, phrases] of CUES) for (const phrase of phrases) BY_PHRASE.set(phrase, [...(BY_PHRASE.get(phrase) ?? []), role]);

/** The roles a phrase plays, if it is one of the app's words: "met" is only met; "paid" both an act and spending. */
export function rolesOf(phrase: string): readonly CueRole[] {
    return BY_PHRASE.get(phrase) ?? [];
}

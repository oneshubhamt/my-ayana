import { grammarOf } from "./vocabulary";

/**
 * A word's likely part of speech, from its form: what a reader can tell about a word without
 * knowing what it names. "rented" happened, "kayaking" is an activity, "call" at the start of a
 * line is an instruction. Taggers read unknown words the same way: by their endings and where
 * they stand.
 *
 * Two small tables back the endings: the irregular past forms of English (a closed set every
 * learner memorises), and common verbs in their base form (part-of-speech knowledge, as a
 * dictionary marks it, not knowledge of the world). A verb in neither is still read by its form
 * and position, only less surely.
 */
export type WordForm =
    /** It happened: "rented", "went", "bought". */
    | "past"
    /** An activity: "kayaking", "snorkelling". */
    | "gerund"
    /** A verb as an instruction: "call", "book", "renew". */
    | "base";

const IRREGULAR_PAST = new Set([
    "went", "bought", "got", "ate", "saw", "took", "had", "made", "came", "left", "paid", "spent", "met", "lost", "found", "gave",
    "sat", "slept", "swam", "drank", "flew", "rode", "drove", "ran", "wrote", "felt", "kept", "brought", "caught", "sent", "told",
    "thought", "won", "wore", "broke", "chose", "forgot", "began", "built", "did", "drew", "fell", "fought", "froze", "grew",
    "heard", "hid", "held", "hurt", "knew", "led", "lent", "lit", "meant", "rang", "rose", "said", "sang", "sold", "stood",
    "stole", "stuck", "taught", "threw", "understood", "woke", "became", "dug", "fed", "hung", "laid", "shook", "shot", "spoke",
    "spun", "swung", "tore", "wept", "wound", "climbed",
]);

/** Words ending in -ed or -ing that are not verb forms. */
const NOT_VERB_FORMS = new Set([
    "bed", "red", "shed", "wed", "fed", "led", "hundred", "naked", "wicked", "sacred", "beloved", "kindred", "rugged", "jagged",
    "thing", "things", "ring", "king", "spring", "string", "sing", "bring", "swing", "wing", "sting", "sling", "morning", "evening",
    "ceiling", "during", "nothing", "something", "anything", "everything", "wedding", "building", "pudding", "ping", "darling",
    "sibling", "duckling", "dumpling", "dumplings", "awning", "lightning", "icing", "stuffing", "filling", "earring", "earrings",
    "clothing", "bedding", "lodging", "parking", "booking", "bookings", "meeting", "sightseeing", "shopping", "tailoring",
]);

/**
 * Common verbs in their base form, in two classes a reader knows apart (as in Levin's verb
 * classes): errands, which make a to-do ("call", "book", "renew"), and going and doing, which with
 * a day or a time make a plan ("drive", "hike", "see"). The app's own verbs (pack, pay, buy, get,
 * meet) are its words, read in the vocabulary, not here.
 */
const ERRAND_VERBS = new Set([
    "call", "email", "mail", "book", "confirm", "cancel", "renew", "print", "send", "return", "collect", "submit", "apply",
    "message", "text", "whatsapp", "order", "reserve", "exchange", "withdraw", "recharge", "download", "upload", "fill", "sign",
    "schedule", "ask", "tell", "find", "change", "update", "backup", "lock", "check", "pick", "drop", "wash", "clean", "charge",
    "fix", "repair", "write", "phone", "ring", "contact", "arrange", "organise", "organize", "prepare", "sort", "transfer",
    "convert", "register", "enrol", "enroll", "hire", "rent", "borrow", "lend", "share", "post", "ship", "pickup", "verify",
    "photocopy", "scan", "save", "store", "keep", "remove", "replace", "install", "set", "turn", "switch", "water", "feed",
    "make", "do", "research", "compare", "decide", "choose", "test", "open", "close", "finish", "complete", "review", "list",
    "remind", "inform", "notify", "invite", "thank", "tip", "top", "reply", "respond", "follow", "chase", "settle", "split",
    "refund", "claim", "report", "file", "learn", "read", "cook",
]);
const GOING_VERBS = new Set([
    "go", "drive", "ride", "fly", "walk", "visit", "see", "explore", "hike", "swim", "try", "watch", "eat", "drink", "travel",
    "head", "leave", "board", "catch", "climb", "surf", "dive", "run", "cycle", "trek", "sail", "attend", "join", "start",
    "stop", "wake", "sleep", "relax", "shop", "dance", "play",
]);

/** The forms a word may have; most words have none. */
export function formsOf(word: string): readonly WordForm[] {
    if (grammarOf(word).length || !/^[a-z][a-z'-]*$/.test(word) || NOT_VERB_FORMS.has(word)) return [];
    const forms: WordForm[] = [];
    if (IRREGULAR_PAST.has(word) || (word.length >= 5 && /ed$/.test(word) && !/eed$/.test(word))) forms.push("past");
    if (word.length >= 5 && /ing$/.test(word)) forms.push("gerund");
    if (ERRAND_VERBS.has(word) || GOING_VERBS.has(word)) forms.push("base");
    return forms;
}

/** Whether a base-form verb is going or doing ("drive", "see"), which with a day or a time is likelier a plan than a to-do. */
export function goes(word: string): boolean {
    return GOING_VERBS.has(word);
}

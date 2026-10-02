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

/** The base form of the commonest irregular pasts, so "sent the documents" can be the to-do "Send the documents" done. */
const IRREGULAR_BASE: Readonly<Record<string, string>> = {
    went: "go", bought: "buy", got: "get", ate: "eat", saw: "see", took: "take", made: "make", left: "leave", paid: "pay", spent: "spend",
    met: "meet", found: "find", gave: "give", sent: "send", told: "tell", brought: "bring", kept: "keep", wrote: "write", did: "do",
    drove: "drive", rode: "ride", flew: "fly", ran: "run", sold: "sell", taught: "teach", caught: "catch", chose: "choose", read: "read",
};

/** The base forms a past form may come from: "called" call, "cancelled" cancel, "tried" try, "sent" send. */
export function baseOf(past: string): readonly string[] {
    const irregular = IRREGULAR_BASE[past];
    if (irregular) return [irregular];
    if (!/ed$/.test(past) || past.length < 4) return [];
    const stem = past.slice(0, -2);
    return [...new Set([stem, past.slice(0, -1), ...(past.endsWith("ied") ? [`${past.slice(0, -3)}y`] : []), ...(/(.)\1$/.test(stem) ? [stem.slice(0, -1)] : [])])];
}

/**
 * Words ending in -ed or -ing that are not verb forms. Nouns made from verbs ("booking", "parking",
 * "sightseeing") are not listed: an -ing word is read as able to name an activity, wherever it stands.
 */
const NOT_VERB_FORMS = new Set([
    // Words ending in -ed that are no past: a closed handful of English.
    "bed", "red", "shed", "wed", "fed", "led", "hundred", "naked", "wicked", "sacred", "beloved", "kindred", "rugged", "jagged",
    // Words ending in -ing that are no verb form at all, as "thing" or "morning" are.
    "thing", "things", "king", "spring", "string", "sing", "bring", "swing", "wing", "sting", "sling", "morning", "evening",
    "ceiling", "during", "nothing", "something", "anything", "everything", "ping",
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
    "fix", "repair", "write", "ring", "contact", "arrange", "organise", "organize", "prepare", "sort", "transfer",
    "convert", "register", "enrol", "enroll", "hire", "rent", "borrow", "lend", "share", "pickup", "verify",
    "photocopy", "save", "keep", "remove", "replace", "install", "feed",
    "make", "do", "research", "compare", "decide", "choose", "open", "close", "finish", "complete", "review", "list",
    "remind", "inform", "notify", "invite", "thank", "reply", "respond", "follow", "chase", "settle", "split",
    "refund", "claim", "learn", "read", "cook",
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

/**
 * One typing slip apart, the first letter kept, and only slips that can't turn one real word into
 * another: two letters swapped, or a doubled letter typed once or thrice ("bok", "calll"). A letter
 * added, dropped or changed anywhere else would make "charger" a slip of "charge", "sim" of "swim"
 * and "massage" of "message".
 */
function oneSlip(typed: string, word: string): boolean {
    if (typed === word || typed[0] !== word[0] || Math.abs(typed.length - word.length) > 1) return false;
    if (typed.length === word.length) {
        const differ = [...typed].flatMap((char, index) => (char === word[index] ? [] : [index]));
        const [first = 0, second = 0] = differ;
        const swapped = differ.length === 2 && second === first + 1 && typed[first] === word[second] && typed[second] === word[first];
        return swapped;
    }
    const [long, short] = typed.length > word.length ? [typed, word] : [word, typed];
    for (let index = 0; index < short.length; index += 1) {
        if (short[index] !== long[index]) return short.slice(index) === long.slice(index + 1) && (long[index] === long[index - 1] || long[index] === long[index + 1]);
    }
    return long[long.length - 1] === long[long.length - 2];
}

const VERBS = [...ERRAND_VERBS, ...GOING_VERBS];
/** The verb a word is a slip of, if exactly one: "bok" is book, "calll" call. */
export function verbSlipOf(word: string): string | undefined {
    if (word.length < 3 || grammarOf(word).length || formsOf(word).length || !/^[a-z]+$/.test(word)) return undefined;
    const near = VERBS.filter((verb) => verb.length >= 4 && oneSlip(word, verb));
    return near.length === 1 ? near[0] : undefined;
}

/** Whether a base-form verb is going or doing ("drive", "see"), which with a day or a time is likelier a plan than a to-do. */
export function goes(word: string): boolean {
    return GOING_VERBS.has(word);
}

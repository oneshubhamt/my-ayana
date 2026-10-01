/**
 * The words that decide what a line is, each with the role it plays. The lattice engine's own
 * table: the scanners mark these as cue pieces, and the frames (phase 3) read lines by them.
 */
export type CueRole =
    | "prefix" | "ask" | "go" | "act" | "meet" | "with" | "met" | "hope" | "cadence" | "before"
    | "buy" | "bought" | "pay" | "spent" | "task" | "journey" | "document" | "visit" | "budget" | "remind"
    /** Meals and drinks, which happen at a time: "dinner 8" is likelier eight o'clock. */
    | "meal"
    /** Words naming a thing one packs ("charger", "socks"), from the app's own knowledge of belongings. */
    | "item"
    /** Words about spending ("taxi", "coffee", "hotel"), from the app's own spending groups. */
    | "spending";

export const CUES: ReadonlyArray<readonly [role: CueRole, phrases: readonly string[]]> = [
    ["prefix", ["note", "task", "todo", "pack", "thing", "plan", "event", "spent", "expense", "goal", "intention", "habit", "person", "journey", "trip", "document", "doc"]],
    ["ask", ["how much", "how many", "what", "what's", "whats", "when", "where", "who", "who's", "whos", "which", "any", "anything"]],
    ["go", ["open", "go to", "goto", "show", "show me", "take me to", "jump to", "switch to"]],
    ["act", ["packed", "unpacked", "unpack", "remove", "delete", "take off", "rename", "make", "move", "shift", "was", "cost", "change", "done", "did", "finished", "completed", "cancel", "call off", "scrap", "cancelled", "canceled", "paid"]],
    ["meet", ["meet", "meeting", "staying with", "stay with"]],
    ["with", ["breakfast with", "lunch with", "dinner with", "coffee with", "tea with", "drinks with", "chai with"]],
    ["met", ["met", "ran into", "bumped into", "made friends with"]],
    ["hope", ["hope to", "hoping to", "hope of", "wish to", "would love to", "i'd love to", "really want to", "dream of", "i hope to", "i'm hoping to", "i am hoping to", "we hope to", "we're hoping to", "i wish to", "i'd like to"]],
    ["cadence", ["daily", "every day", "everyday", "each day", "every morning", "every evening", "every night", "weekly", "every week", "once a week"]],
    ["before", ["before i go", "before we go", "before i leave", "before we leave"]],
    ["buy", ["buy", "get", "borrow"]],
    ["bought", ["bought", "got", "picked up"]],
    ["pay", ["pay", "owe"]],
    ["spent", ["spent"]],
    ["task", ["call", "email", "mail", "book", "confirm", "renew", "print", "send", "pick up", "return", "collect", "check in", "check out", "submit", "apply", "message", "text", "order", "reserve", "exchange", "withdraw", "top up", "recharge", "download", "upload", "fill", "sign", "schedule", "ask", "tell", "find", "update", "back up", "remind", "lock", "drop off", "remember to", "don't forget to", "need to", "have to", "must", "cancel"]],
    ["journey", ["new journey", "new trip", "start a journey", "plan a trip"]],
    ["document", ["passport", "visa", "ticket", "tickets", "boarding pass", "pnr", "booking", "reservation", "voucher", "insurance", "permit", "licence", "license"]],
    ["visit", ["visited", "been to", "went to see"]],
    ["budget", ["budget"]],
    ["remind", ["remind me"]],
    ["meal", ["breakfast", "brunch", "lunch", "dinner", "supper", "drinks"]],
];

/** The longest cue phrase, in words: how far the scanner looks ahead. */
export const LONGEST_CUE = Math.max(...CUES.flatMap(([, phrases]) => phrases.map((phrase) => phrase.split(" ").length)));

const BY_PHRASE = new Map<string, CueRole[]>();
for (const [role, phrases] of CUES) for (const phrase of phrases) BY_PHRASE.set(phrase, [...(BY_PHRASE.get(phrase) ?? []), role]);

/** The roles a phrase plays, if it is a cue: "met" is only met; "pay" both a task word and paying. */
export function rolesOf(phrase: string): readonly CueRole[] {
    return BY_PHRASE.get(phrase) ?? [];
}

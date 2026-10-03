import { tidy } from "./text";
import { CURRENCY_NAMES, CURRENCY_SIGNS } from "./vocabulary";

/**
 * Amounts as they are written: "₹450 taxi", "taxi 450 rs", "2k", "$12.50", and what the money was
 * for. A number with no currency is money only when the caller says the words make it so: "spent
 * 450 on a sweater" is, "3 shirts" is not.
 */

const CURRENCY = String.raw`(?:${CURRENCY_SIGNS}|${CURRENCY_NAMES})`;
const NUMBER = String.raw`(\d[\d,]*(?:\.\d{1,2})?)`;
/** A currency anywhere in the words: a sign, or a code or name standing alone. */
export const CURRENCY_WORD = new RegExp(String.raw`[₹$€£¥]|\b(?:${CURRENCY_NAMES})(?=\s|\d|$)`, "i");
const MONEY_LEADING = new RegExp(String.raw`^${CURRENCY}\s*${NUMBER}\s+(.+)$`, "i");
const MONEY_TRAILING = new RegExp(String.raw`^(.+?)\s+${CURRENCY}\s*${NUMBER}$`, "i");
const MONEY_SUFFIX_CURRENCY = new RegExp(String.raw`^${NUMBER}\s*${CURRENCY}\s+(.+)$`, "i");
const MONEY_LAST_SUFFIX_CURRENCY = new RegExp(String.raw`^(.+?)\s+${NUMBER}\s*${CURRENCY}$`, "i");
const BARE_NUMBER_LEADING = new RegExp(String.raw`^${NUMBER}\s+(.+)$`);
const BARE_NUMBER_TRAILING = new RegExp(String.raw`^(.+?)\s+${NUMBER}$`);
/** "2k", "1.5k": thousands, as amounts are often written. */
const THOUSANDS = /(\d+(?:\.\d+)?)\s?k\b/gi;
/** "dinner at 8" is a time, not eight spent. */
const BEFORE_A_CLOCK = /\b(?:at|by|around|from|till|until|before|after)$|@$/i;

/** The app's spending groups and the words it starts each with: soft hints, which word meanings extend. */
export const SPENDING: ReadonlyArray<readonly [category: string, words: readonly string[]]> = [
    ["Transport", ["taxi", "cab", "uber", "ola", "lyft", "grab", "metro", "subway", "bus", "train", "flight", "fuel", "petrol", "diesel", "gas", "parking", "toll", "auto", "rickshaw", "tuktuk", "ferry", "tram", "fare", "car"]],
    ["Food", ["dinner", "lunch", "breakfast", "brunch", "coffee", "tea", "chai", "snack", "snacks", "restaurant", "cafe", "drinks", "beer", "wine", "groceries", "food", "meal", "dessert", "ice cream", "water"]],
    ["Stay", ["hotel", "hostel", "airbnb", "room", "stay", "lodge", "homestay", "rent", "deposit"]],
    ["Activities", ["museum", "entry", "tour", "show", "tickets", "ticket", "concert", "park", "guide", "spa", "class"]],
    ["Shopping", ["souvenir", "souvenirs", "gift", "gifts", "shopping", "clothes", "market"]],
    ["Other", ["tip", "fee", "sim", "laundry", "atm", "charges", "visa"]],
];

/** The kind of spending some words are about, by the starter words: "taxis" are Transport. */
export function spendingCategoryOf(words: string): string | undefined {
    const lower = words.toLocaleLowerCase();
    return SPENDING.find(([, starters]) => starters.some((word) => new RegExp(String.raw`\b${word}s?\b`).test(lower)))?.[0];
}

export const parseAmount = (raw: string) => Number(raw.replace(/,/g, ""));

export interface FoundMoney {
    readonly amount: number;
    readonly rest: string;
    /** A bare number after the words, with no currency: "coffee 4". */
    readonly bareAfter?: boolean;
}

/**
 * An amount and what it was for. A bare number, with no currency, is money when `bare` says the
 * words around it make it so.
 */
export function findMoney(raw: string, bare: (rest: string) => boolean): FoundMoney | undefined {
    const text = raw.replace(THOUSANDS, (_, digits: string) => String(Math.round(Number(digits) * 1000)));
    const found = moneyIn(text, bare);
    return found && { ...found, rest: tidy(found.rest.replace(/^(?:on|for)\s+/i, "").replace(/\s+(?:on|for|at)$/i, "")) };
}

function moneyIn(text: string, isMoney: (rest: string) => boolean): FoundMoney | undefined {
    const leading = MONEY_LEADING.exec(text);
    if (leading?.[1] && leading[2]) return { amount: parseAmount(leading[1]), rest: leading[2] };
    const suffix = MONEY_SUFFIX_CURRENCY.exec(text);
    if (suffix?.[1] && suffix[2]) return { amount: parseAmount(suffix[1]), rest: suffix[2] };
    const trailing = MONEY_TRAILING.exec(text);
    if (trailing?.[1] && trailing[2]) return { amount: parseAmount(trailing[2]), rest: trailing[1] };
    const lastSuffix = MONEY_LAST_SUFFIX_CURRENCY.exec(text);
    if (lastSuffix?.[1] && lastSuffix[2]) return { amount: parseAmount(lastSuffix[2]), rest: lastSuffix[1] };
    // Without a currency sign, a number is money only when the words around it make it so.
    const bareLeading = BARE_NUMBER_LEADING.exec(text);
    const bareTrailing = BARE_NUMBER_TRAILING.exec(text);
    const bare: FoundMoney | undefined = bareLeading?.[1] && bareLeading[2] ? { amount: parseAmount(bareLeading[1]), rest: bareLeading[2] }
        : bareTrailing?.[1] && bareTrailing[2] && !BEFORE_A_CLOCK.test(bareTrailing[1]) ? { amount: parseAmount(bareTrailing[2]), rest: bareTrailing[1], bareAfter: true } : undefined;
    if (bare && isMoney(bare.rest)) return bare;
    return undefined;
}

/** Any number in the words, as the amount, for a line that is money whatever it says: "pay the hotel 5000". */
export function anyAmount(text: string): FoundMoney | undefined {
    const match = /(\d[\d,]*(?:\.\d{1,2})?)/.exec(text);
    return match?.[1] ? { amount: parseAmount(match[1]), rest: tidy(text.replace(match[0], "").replace(CURRENCY_WORD, "")) } : undefined;
}

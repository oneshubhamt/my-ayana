import type { Expense, Payable, TripMoneySettings } from "../domain";
import { sumMoney, type SumTotal } from "../domain/graph/money";
import { amountFromDecimal, currency as checkedCurrency, minorDigits, moneyValue } from "../domain/graph/values";

/** Service projections carry the exact sum; decimal numbers are display conveniences only. */
export function totalMoney(rows: readonly (Expense | Payable)[], settings: Pick<TripMoneySettings, "currency" | "rates">): SumTotal {
    return sumMoney(rows.map((row) => ({ value: moneyValue({ state: "paid" in row && !row.paid ? "planned" as const : "done" as const,
        direction: row.direction ?? "out", ...(row.sum ? { amount: row.sum } : row.amount === undefined ? {} : { amount: amountFromDecimal(String(row.amount), row.currency ?? settings.currency) }) }),
        ...(row.homeAmount?.currency === settings.currency ? { homeAmount: row.homeAmount } : {}) })), settings.currency, settings.rates);
}
export function homeDecimal(total: SumTotal): number | undefined { return total.home ? total.home.minor / (10 ** minorDigits(total.home.currency)) : undefined; }

/** Carry explicit currency and decimal text across the reader boundary without changing its scoring. */
export function capturedMoney(original: string, numeric: number | undefined): { currency?: string; amount?: string | number } {
    const explicit = new Set<string>();
    for (const match of original.matchAll(/(?:^|\s)([a-z]{3})\s*(?=\d)|\d[\d,.]*\s*([a-z]{3})(?=\s|$)/gi)) {
        try { explicit.add(checkedCurrency((match[1] ?? match[2]!).toUpperCase())); } catch { /* ordinary words */ }
    }
    const hasCode = explicit.size > 0;
    for (const [pattern, code] of [[/₹|\brupees?\b|\brs\.?\s*\d/i, "INR"], [/\$|\bdollars?\b/i, "USD"], [/€|\beuros?\b/i, "EUR"], [/£|\bpounds?\b/i, "GBP"], [/¥|\byen\b/i, "JPY"]] as const) if (pattern.test(original) && !hasCode) explicit.add(code);
    if (explicit.size > 1) throw new Error("Keep one currency per sum.");
    const candidates = [...original.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((match) => match[0].replace(/,/g, "")).filter((text) => Number(text) === numeric);
    const amount = numeric === undefined ? undefined : candidates[0] ?? numeric;
    return { ...(explicit.size ? { currency: [...explicit][0]! } : {}), ...(amount === undefined ? {} : { amount }) };
}

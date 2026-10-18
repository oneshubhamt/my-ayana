import { ContractError } from "./codec";
import { amount, currency, moneyValue, type Amount, type CurrencyTotal, type MoneyValue } from "./values";

export interface ExchangeRate { readonly currency: string; readonly numerator: number; readonly denominator: number }
export interface SumForTotal { readonly value: MoneyValue; readonly homeAmount?: Amount }
export interface SumTotal {
    readonly currencies: readonly CurrencyTotal[];
    readonly unknown: number;
    readonly missingRates: readonly string[];
    readonly converted: boolean;
    readonly home?: CurrencyTotal;
}
function exact(value: bigint): number {
    const result = Number(value);
    if (!Number.isSafeInteger(result)) throw new ContractError("The total exceeds the exact range.");
    return result;
}
/** Round an individual positive sum once, ties to even, with no intermediate float. */
export function convertAmount(sum: Amount, home: string, rates: readonly ExchangeRate[], override?: Amount): Amount | undefined {
    const source = amount(sum); currency(home);
    if (override) {
        const cost = amount(override);
        if (!cost.minor || cost.currency !== home || source.currency === home) throw new ContractError("The actual home cost needs a foreign sum and the home currency.");
        return cost;
    }
    if (source.currency === home) return source;
    const rate = rates.find((row) => row.currency === source.currency);
    if (!rate) return undefined;
    if (!Number.isSafeInteger(rate.numerator) || rate.numerator <= 0 || !Number.isSafeInteger(rate.denominator) || rate.denominator <= 0) throw new ContractError("The exchange rate must be a positive exact ratio.");
    const n = BigInt(source.minor) * BigInt(rate.numerator), d = BigInt(rate.denominator), q = n / d, r = n % d;
    const rounded = q + (r * 2n > d || (r * 2n === d && q % 2n === 1n) ? 1n : 0n);
    return amount({ minor: exact(rounded), currency: home });
}
/** A native breakdown always survives. A home total exists only when every known sum converts. */
export function sumMoney(sums: readonly SumForTotal[], home: string, rates: readonly ExchangeRate[] = []): SumTotal {
    currency(home);
    const totals = new Map<string, bigint>(), missing = new Set<string>();
    let unknown = 0, homeMinor = 0n, converted = false;
    for (const sum of sums) {
        const value = moneyValue(sum.value);
        if (!value.amount) { unknown++; continue; }
        const amount = value.amount, sign = value.direction === "out" ? 1n : -1n;
        totals.set(amount.currency, (totals.get(amount.currency) ?? 0n) + sign * BigInt(amount.minor));
        const result = convertAmount(amount, home, rates, sum.homeAmount);
        if (!result) missing.add(amount.currency);
        else homeMinor += sign * BigInt(result.minor);
        if (amount.currency !== home) converted = true;
    }
    const checkedHome = exact(homeMinor);
    return Object.freeze({ currencies: Object.freeze([...totals].sort(([a], [b]) => a.localeCompare(b)).map(([currency, minor]) => Object.freeze({ currency, minor: exact(minor) }))), unknown,
        missingRates: Object.freeze([...missing].sort()), converted: converted && !missing.size,
        ...(!missing.size ? { home: Object.freeze({ currency: home, minor: checkedHome }) } : {}) });
}

export function budgetBalance(limit: Amount, spending: SumTotal): CurrencyTotal | undefined {
    const checked = amount(limit);
    if (!spending.home || spending.home.currency !== checked.currency) return undefined;
    return Object.freeze({ currency: checked.currency, minor: exact(BigInt(checked.minor) - BigInt(spending.home.minor)) });
}
export function allocatedBudget(limits: readonly Amount[], home: string): CurrencyTotal {
    const minor = limits.reduce((total, raw) => { const limit = amount(raw); if (limit.currency !== home) throw new ContractError("Allocated budgets need one currency."); return total + BigInt(limit.minor); }, 0n);
    return Object.freeze({ currency: currency(home), minor: exact(minor) });
}

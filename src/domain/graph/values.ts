import { ContractError, integer, member, object } from "./codec";
import { CURRENCY_MINOR_UNITS } from "./currencies";

declare const dayBrand: unique symbol;
/** A Gregorian calendar date; it carries no implicit instant or device time zone. */
export type Day = string & { readonly [dayBrand]: true };

// Days are checked very often (every record read); the few distinct ones are remembered.
const knownDays = new Map<string, Temporal.PlainDate>();

function plainDay(value: unknown): Temporal.PlainDate {
    if (typeof value !== "string") throw new ContractError("Invalid calendar day.");
    const known = knownDays.get(value);
    if (known) return known;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) throw new ContractError("Invalid calendar day.");
    let date: Temporal.PlainDate;
    try { date = Temporal.PlainDate.from(value); }
    catch { throw new ContractError("Invalid calendar day."); }
    if (knownDays.size >= 4096) knownDays.clear();
    knownDays.set(value, date);
    return date;
}

export function day(value: unknown): Day {
    plainDay(value);
    return value as Day;
}

/** Calendar days, counted with Temporal: no elapsed-time claim about a local day. */
export function addDays(value: Day, count: number): Day {
    const date = plainDay(value);
    if (!Number.isSafeInteger(count)) throw new ContractError("Invalid calendar-day count.");
    let result: Temporal.PlainDate;
    try { result = date.add({ days: count }); }
    catch { throw new ContractError("Calendar day is out of range."); }
    if (result.year < 1 || result.year > 9999) throw new ContractError("Calendar day is out of range.");
    return day(result.toString());
}

export function daysBetween(from: Day, to: Day): number {
    const start = plainDay(from), end = plainDay(to);
    return start.until(end, { largestUnit: "days" }).days;
}

/** The day's start in UTC as epoch milliseconds: an ordinal for packing a day's points, not a local midnight. */
export function utcDayStart(value: Day): number {
    return plainDay(value).toZonedDateTime("UTC").epochMilliseconds;
}

/** The UTC calendar day an instant falls on (how a trail is cut into days). */
export function utcDay(milliseconds: number): Day {
    return day(Temporal.Instant.fromEpochMilliseconds(milliseconds).toZonedDateTimeISO("UTC").toPlainDate().toString());
}

/** The day of the week: 1 for Monday to 7 for Sunday. */
export function isoWeekday(value: Day): number {
    return plainDay(value).dayOfWeek;
}

export function daysInMonth(value: Day): number {
    return plainDay(value).daysInMonth;
}

/** Both dates are included, matching Ayana's stays and journey dates. */
export interface DaySpan { readonly first: Day; readonly last: Day }

export function daySpan(value: unknown): DaySpan {
    const fields = object(value, ["first", "last"]);
    const first = day(fields["first"]), last = day(fields["last"]);
    if (last < first) throw new ContractError("The last day precedes the first.");
    return Object.freeze({ first, last });
}

export function intersectDays(left: DaySpan, right: DaySpan): DaySpan | undefined {
    const a = daySpan(left), b = daySpan(right);
    const first = a.first > b.first ? a.first : b.first;
    const last = a.last < b.last ? a.last : b.last;
    return first <= last ? daySpan({ first, last }) : undefined;
}

export interface Position {
    readonly latitude: number;
    readonly longitude: number;
    readonly accuracy: number;
}

export function position(value: unknown): Position {
    const fields = object(value, ["latitude", "longitude", "accuracy"]);
    const latitude = fields["latitude"], longitude = fields["longitude"], accuracy = fields["accuracy"];
    if (typeof latitude !== "number" || !Number.isFinite(latitude) || Math.abs(latitude) > 90
        || typeof longitude !== "number" || !Number.isFinite(longitude) || Math.abs(longitude) > 180
        || typeof accuracy !== "number" || !Number.isFinite(accuracy) || accuracy < 0) throw new ContractError("Invalid position.");
    return Object.freeze({ latitude: latitude === 0 ? 0 : latitude, longitude: longitude === 0 ? 0 : longitude, accuracy: accuracy === 0 ? 0 : accuracy });
}

export function currency(value: unknown): string {
    if (typeof value !== "string" || !Object.prototype.hasOwnProperty.call(CURRENCY_MINOR_UNITS, value)) throw new ContractError("Unsupported currency.");
    return value;
}

export function minorDigits(code: string): number {
    const digits = CURRENCY_MINOR_UNITS[currency(code)];
    if (digits === undefined) throw new ContractError("Currency precision is unavailable.");
    return digits;
}

/** Non-negative magnitudes. Direction supplies the sign; totals can be negative. */
export interface Amount { readonly minor: number; readonly currency: string }

export function amount(value: unknown): Amount {
    const fields = object(value, ["minor", "currency"]);
    return Object.freeze({ minor: integer(fields["minor"], "amount"), currency: currency(fields["currency"]) });
}

/** Parse decimal text without first rounding it through floating-point arithmetic. */
export function amountFromDecimal(decimal: string, code: string): Amount {
    const digits = minorDigits(code);
    const match = /^(0|[1-9]\d*)(?:\.(\d+))?$/.exec(decimal);
    if (!match || (match[2]?.length ?? 0) > digits) throw new ContractError("Use an exact amount in the currency's smallest unit.");
    const units = `${match[1]}${(match[2] ?? "").padEnd(digits, "0")}`;
    return amount({ minor: Number(units), currency: code });
}

export function amountToDecimal(value: Amount): string {
    const checked = amount(value), digits = minorDigits(checked.currency);
    const units = String(checked.minor).padStart(digits + 1, "0");
    return digits ? `${units.slice(0, -digits)}.${units.slice(-digits)}` : units;
}

export type MoneyValue =
    | { readonly state: "planned"; readonly direction: "in" | "out"; readonly amount?: Amount }
    | { readonly state: "done"; readonly direction: "in" | "out"; readonly amount: Amount };

/** An unknown planned amount is not zero. A recorded sum must have an amount. */
export function moneyValue(value: unknown): MoneyValue {
    const fields = object(value, ["state", "direction", "amount"]);
    const state = member(fields["state"], ["planned", "done"], "money state");
    const direction = member(fields["direction"], ["in", "out"], "money direction");
    if (fields["amount"] === undefined) {
        if (state === "done") throw new ContractError("A recorded sum needs an amount.");
        return Object.freeze({ state, direction });
    }
    const known = amount(fields["amount"]);
    if (known.minor === 0) throw new ContractError("A sum must be positive.");
    return Object.freeze({ state, direction, amount: known });
}

export interface CurrencyTotal { readonly currency: string; readonly minor: number }

/** Net outflow: incoming money subtracts. Planned and unknown sums never become spending. */
export function moneyTotals(values: readonly MoneyValue[]): readonly CurrencyTotal[] {
    const totals = new Map<string, bigint>();
    for (const value of values) {
        const checked = moneyValue(value);
        if (checked.state !== "done") continue;
        const signed = BigInt(checked.amount.minor) * (checked.direction === "out" ? 1n : -1n);
        totals.set(checked.amount.currency, (totals.get(checked.amount.currency) ?? 0n) + signed);
    }
    return Object.freeze([...totals].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([code, total]) => {
        const minor = Number(total);
        if (!Number.isSafeInteger(minor)) throw new ContractError("Currency total exceeds the exact range.");
        return Object.freeze({ currency: code, minor });
    }));
}

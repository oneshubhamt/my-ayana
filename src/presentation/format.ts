import { minorDigits, type Amount, type CurrencyTotal } from "../domain/graph/values";
import type { SumTotal } from "../domain/graph/money";
import { instantMilliseconds } from "../domain/graph/record-values";
import { Time } from "../application";

/** A calendar day as an instant to format in UTC: noon there, the same day for everyone. */
const noon = (date: string) => Time.noon(date, "UTC").epochMilliseconds;

const numberFormats = new Map<string, Intl.NumberFormat>();
function numberFormat(options: Intl.NumberFormatOptions): Intl.NumberFormat {
    const key = JSON.stringify(options);
    let cached = numberFormats.get(key);
    if (!cached) { cached = new Intl.NumberFormat(undefined, options); numberFormats.set(key, cached); }
    return cached;
}

export function money(amount: number | undefined, currency: string): string {
    if (amount === undefined) return "Currencies separate";
    const digits = minorDigits(currency), whole = Number.isInteger(amount);
    return numberFormat({ style: "currency", currency, minimumFractionDigits: whole ? 0 : digits, maximumFractionDigits: digits }).format(amount);
}
/** Intl accepts exact decimal strings in our supported runtime; never divide an integer sum by a float. */
export function moneyAmount(value: Amount | CurrencyTotal): string {
    const digits = minorDigits(value.currency), units = String(Math.abs(value.minor)).padStart(digits + 1, "0");
    const decimal = `${value.minor < 0 ? "-" : ""}${digits ? `${units.slice(0, -digits)}.${units.slice(-digits)}` : units}`;
    return numberFormat({ style: "currency", currency: value.currency, minimumFractionDigits: value.minor % (10 ** digits) ? digits : 0, maximumFractionDigits: digits }).format(decimal as unknown as number);
}
export function moneyTotal(total: SumTotal): string {
    if (!total.currencies.length && total.unknown) return `${total.unknown} amount${total.unknown === 1 ? "" : "s"} unknown`;
    const text = total.home ? moneyAmount(total.home) : total.currencies.map(moneyAmount).join(" + ");
    return `${text || "Amount unknown"}${total.converted ? " converted" : ""}${total.unknown ? ` · ${total.unknown} unknown` : ""}`;
}


export function dateRange(start: string | undefined, end: string | undefined): string {
    if (!start || !end) return "Dates open";
    const format = Time.formatter(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
    try {
        const ranged = format as Intl.DateTimeFormat & { formatRange(start: number, end: number): string };
        return start === end ? format.format(noon(start)) : ranged.formatRange(noon(start), noon(end));
    }
    catch {
        return `${format.format(noon(start))} – ${format.format(noon(end))}`;
    }
}


export function dayName(date: string, today: string): string {
    const distance = Time.dayDistance(today, date);
    if (distance === 0) return "Today";
    if (distance === 1) return "Tomorrow";
    if (distance === -1) return "Yesterday";
    const options: Intl.DateTimeFormatOptions = distance > 0 && distance < 7
        ? { weekday: "long" }
        : { weekday: "short", day: "numeric", month: "short" };
    return Time.formatDay(date, options);
}

export function clock(instant: string, timeZone: string): string {
    return Time.format(instant, timeZone, { hour: "numeric", minute: "2-digit" });
}

export function localClock(hour: number, minute: number): string {
    // A wall-clock time alone: shown as that time on a plain day, in UTC, so no zone moves it.
    const at = Temporal.PlainDate.from("2000-01-01").toZonedDateTime({ timeZone: "UTC", plainTime: { hour, minute } });
    return Time.format(at.toInstant(), "UTC", { hour: "numeric", minute: "2-digit" });
}

/** "in 45 min", "in 3 h", "in 2 days". */
export function until(instant: string, now: Temporal.Instant = Time.now()): string {
    const minutes = Math.round((instantMilliseconds(instant) - now.epochMilliseconds) / 60000);
    if (minutes < -1) return "now";
    if (minutes < 1) return "now";
    if (minutes < 60) return `in ${minutes} min`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) {
        const rest = minutes % 60;
        return rest && hours < 4 ? `in ${hours} h ${rest} min` : `in ${hours} h`;
    }
    return "";
}

/** "just now", "5 min ago", "yesterday", "3 Oct". */
export function ago(instant: string, now: Temporal.Instant = Time.now()): string {
    const minutes = Math.round((now.epochMilliseconds - instantMilliseconds(instant)) / 60000);
    if (minutes < 1) return "just now";
    if (minutes < 60) return `${minutes} min ago`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `${hours} h ago`;
    const days = Math.round(hours / 24);
    if (days === 1) return "yesterday";
    if (days < 7) return `${days} days ago`;
    return Time.format(instant, Time.systemTimeZone(), { day: "numeric", month: "short" });
}

export function plural(count: number, one: string, many = `${one}s`): string {
    return `${count} ${count === 1 ? one : many}`;
}

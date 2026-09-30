import { Temporal } from "../application";

const noon = (date: string) => Temporal.isoDateAtNoon(date);

const numberFormats = new Map<string, Intl.NumberFormat>();
function numberFormat(options: Intl.NumberFormatOptions): Intl.NumberFormat {
    const key = JSON.stringify(options);
    let cached = numberFormats.get(key);
    if (!cached) { cached = new Intl.NumberFormat(undefined, options); numberFormats.set(key, cached); }
    return cached;
}

export function money(amount: number, currency: string): string {
    const whole = Math.abs(amount % 1) < 0.005;
    try {
        return numberFormat({ style: "currency", currency, minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 }).format(amount);
    }
    catch {
        return `${currency} ${amount.toFixed(whole ? 0 : 2)}`;
    }
}

export function currencySymbol(currency: string): string {
    try {
        return numberFormat({ style: "currency", currency, currencyDisplay: "narrowSymbol" })
            .formatToParts(0).find((part) => part.type === "currency")?.value ?? currency;
    }
    catch {
        return currency;
    }
}

export function dateRange(start: string, end: string): string {
    const format = Temporal.formatter(undefined, { day: "numeric", month: "short", year: "numeric" });
    try {
        const ranged = format as Intl.DateTimeFormat & { formatRange(start: Date, end: Date): string };
        return start === end ? format.format(noon(start)) : ranged.formatRange(noon(start), noon(end));
    }
    catch {
        return `${format.format(noon(start))} – ${format.format(noon(end))}`;
    }
}

export function shortDate(date: string): string {
    return Temporal.formatter(undefined, { day: "numeric", month: "short" }).format(noon(date));
}

export function dayName(date: string, today: string): string {
    const distance = Temporal.dayDistance(today, date);
    if (distance === 0) return "Today";
    if (distance === 1) return "Tomorrow";
    if (distance === -1) return "Yesterday";
    const options: Intl.DateTimeFormatOptions = distance > 0 && distance < 7
        ? { weekday: "long" }
        : { weekday: "short", day: "numeric", month: "short" };
    return Temporal.formatter(undefined, options).format(noon(date));
}

export function clock(instant: string, timeZone: string): string {
    return Temporal.formatter(undefined, { hour: "numeric", minute: "2-digit", timeZone }).format(new Date(instant));
}

export function localClock(hour: number, minute: number): string {
    const date = new Date(2000, 0, 1, hour, minute);
    return Temporal.formatter(undefined, { hour: "numeric", minute: "2-digit" }).format(date);
}

/** "in 45 min", "in 3 h", "in 2 days". */
export function until(instant: string, now: Date = new Date()): string {
    const minutes = Math.round((new Date(instant).getTime() - now.getTime()) / 60000);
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
export function ago(instant: string, now: Date = new Date()): string {
    const minutes = Math.round((now.getTime() - new Date(instant).getTime()) / 60000);
    if (minutes < 1) return "just now";
    if (minutes < 60) return `${minutes} min ago`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `${hours} h ago`;
    const days = Math.round(hours / 24);
    if (days === 1) return "yesterday";
    if (days < 7) return `${days} days ago`;
    return Temporal.formatter(undefined, { day: "numeric", month: "short" }).format(new Date(instant));
}

export function plural(count: number, one: string, many = `${one}s`): string {
    return `${count} ${count === 1 ? one : many}`;
}

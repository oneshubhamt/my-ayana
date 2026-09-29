import * as Application from "../application";
import type {
    HabitCadence,
    ISODate,
    ISOInstant,
    Person,
    TripKind,
} from "../domain";
import { escapeHtml } from "./primitives";

export interface FormatApi {
    time(iso: ISOInstant | string, twoDigitHour?: boolean, timeZone?: string): string;
    compactDateTime(iso: ISOInstant | string, twoDigitHour?: boolean, timeZone?: string): string;
    date(iso: ISODate | string, includeYear?: boolean): string;
    weekdayDate(iso: ISODate | string, includeYear?: boolean): string;
    timelineDate(iso: ISODate | string): string;
    dateTime(iso: ISOInstant | string | null | undefined, timeZone?: string): string;
    currency(amount: number, currencyCode: string): string;
    dateRange(startIso: ISODate | string, endIso: ISODate | string): string;
    localDateTimeInput(iso: ISOInstant | string | null | undefined, timeZone?: string): string;
    personLabel(person: Person): string;
    timeZoneOptions(): string;
    tripStatus(status: "active" | "upcoming" | "past"): string;
    derivedTripStatus(status: "not-started" | "needs-attention" | "ready" | "complete" | "in-progress"): string;
    tripStatusPhase(phase: "departure" | "return" | "closure" | "active"): string;
    tripKind(kind: TripKind): string;
    habitCadence(cadence: HabitCadence): string;
}

export const Format = {} as FormatApi;
{
    function isoDate(iso: any) {
        return Application.Temporal.isoDateAtNoon(iso);
    }
    function time(iso: any, twoDigitHour: any = false, timeZone: any) {
        return Application.Temporal.formatTripDateTime(iso, timeZone ?? Application.Temporal.systemTimeZone(), { hour: twoDigitHour ? "2-digit" : "numeric", minute: "2-digit" });
    }
    Format.time = time;
    function compactDateTime(iso: any, twoDigitHour: any = false, timeZone: any) {
        return Application.Temporal.formatTripDateTime(iso, timeZone ?? Application.Temporal.systemTimeZone(), {
            day: "numeric", month: "short", hour: twoDigitHour ? "2-digit" : "numeric", minute: "2-digit"
        });
    }
    Format.compactDateTime = compactDateTime;
    function date(iso: any, includeYear: any = true) {
        return new Intl.DateTimeFormat(undefined, {
            day: "numeric",
            month: "short",
            ...(includeYear ? { year: "numeric" } : {})
        }).format(isoDate(iso));
    }
    Format.date = date;
    function weekdayDate(iso: any, includeYear: any = false) {
        return new Intl.DateTimeFormat(undefined, {
            weekday: "long",
            day: "numeric",
            month: "long",
            ...(includeYear ? { year: "numeric" } : {})
        }).format(isoDate(iso));
    }
    Format.weekdayDate = weekdayDate;
    function timelineDate(iso: any) {
        return new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(isoDate(iso));
    }
    Format.timelineDate = timelineDate;
    function dateTime(iso: any, timeZone: any) {
        if (!iso) return "";
        return Application.Temporal.formatTripDateTime(iso, timeZone ?? Application.Temporal.systemTimeZone(), {
            day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit"
        });
    }
    Format.dateTime = dateTime;
    function currency(amount: any, currencyCode: any) {
        try {
            return new Intl.NumberFormat(undefined, { style: "currency", currency: currencyCode, maximumFractionDigits: 2 }).format(amount);
        }
        catch {
            return `${currencyCode} ${amount.toFixed(2)}`;
        }
    }
    Format.currency = currency;
    function dateRange(startIso: any, endIso: any) {
        const start = isoDate(startIso);
        const end = isoDate(endIso);
        const formatter = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" });
        if (startIso === endIso)
            return formatter.format(start);
        const rangeFormatter: any = formatter;
        return typeof rangeFormatter.formatRange === "function"
            ? rangeFormatter.formatRange(start, end)
            : `${formatter.format(start)} – ${formatter.format(end)}`;
    }
    Format.dateRange = dateRange;
    function localDateTimeInput(iso: any, timeZone: any) {
        if (!iso) return "";
        return Application.Temporal.instantToTripLocal(iso, timeZone ?? Application.Temporal.systemTimeZone());
    }
    Format.localDateTimeInput = localDateTimeInput;
    function personLabel(person: any) {
        const detail = person.email || person.phone || person.otherContact || person.socialLink || `ID ${String(person.id).slice(-6)}`;
        return `${person.name} · ${detail}`;
    }
    Format.personLabel = personLabel;
    function timeZoneOptions() {
        const current = Application.Temporal.systemTimeZone();
        let zones = [current, "UTC"];
        try {
            if (typeof (Intl as any).supportedValuesOf === "function") zones = [current, ...(Intl as any).supportedValuesOf("timeZone"), "UTC"];
        }
        catch { /* Keep the compact fallback list. */ }
        return [...new Set(zones)].map((zone: any) => `<option value="${escapeHtml(zone)}"></option>`).join("");
    }
    Format.timeZoneOptions = timeZoneOptions;
    function tripStatus(status: any) {
        return status === "active" ? "Active" : status === "upcoming" ? "Upcoming" : "Past";
    }
    Format.tripStatus = tripStatus;
    function derivedTripStatus(status: any) {
        return status === "not-started" ? "Not started" : status === "needs-attention" ? "Needs attention" : status === "ready" ? "Ready" : status === "complete" ? "Complete" : "In progress";
    }
    Format.derivedTripStatus = derivedTripStatus;
    function tripStatusPhase(phase: any) {
        return phase === "departure" ? "Departure readiness" : phase === "return" ? "Return readiness" : phase === "closure" ? "Closure status" : "Trip attention";
    }
    Format.tripStatusPhase = tripStatusPhase;
    function tripKind(kind: any) {
        return kind === "extended" ? "Extended stay" : "Short trip";
    }
    Format.tripKind = tripKind;
    function habitCadence(cadence: any) {
        return cadence === "daily" ? "Daily" : cadence === "weekly" ? "Weekly" : "Flexible";
    }
    Format.habitCadence = habitCadence;
}

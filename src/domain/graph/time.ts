import { ContractError, integer, member, object, optional } from "./codec";
import { recordedInstant, timeZone, type RecordedInstant, type TimeZone } from "./record-values";
import { addDays, day, daySpan, type Day, type DaySpan } from "./values";

declare const timeBrand: unique symbol;
/** Canonical local time, with millisecond precision; no offset or implicit zone. */
export type LocalTime = string & { readonly [timeBrand]: true };

export function localTime(value: unknown): LocalTime {
    if (typeof value !== "string" || !/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{3})?)?$/.test(value)) throw new ContractError("Invalid local clock time.");
    return (value.length === 5 ? `${value}:00.000` : value.length === 8 ? `${value}.000` : value) as LocalTime;
}

export interface ClockTime { readonly day: Day; readonly time: LocalTime; readonly zone: TimeZone; readonly disambiguation: "compatible" }

export function clockTime(value: unknown): ClockTime {
    const fields = object(value, ["day", "time", "zone", "disambiguation"]);
    return Object.freeze({ day: day(fields["day"]), time: localTime(fields["time"]), zone: timeZone(fields["zone"]),
        disambiguation: member(fields["disambiguation"], ["compatible"], "DST disambiguation") });
}

// The project targets ES2020; these are the narrow native Temporal surfaces we use.
// Keep the platform boundary here, without global declarations or a heuristic fallback.
interface NativeDate {
    readonly year: number; readonly month: number; readonly day: number;
    add(duration: { months: number }, options: { overflow: "constrain" | "reject" }): NativeDate;
    toString(): string;
}
interface NativeZoned {
    readonly epochMilliseconds: number;
    readonly year: number; readonly month: number; readonly day: number;
    readonly hour: number; readonly minute: number; readonly second: number; readonly millisecond: number;
}
interface NativeTemporal {
    readonly PlainDate: { from(value: string): NativeDate };
    readonly ZonedDateTime: { from(value: Record<string, string | number>, options: { overflow: "reject"; disambiguation: "compatible" }): NativeZoned };
    readonly Instant: { fromEpochMilliseconds(value: number): { toZonedDateTimeISO(zone: string): NativeZoned } };
}

function temporal(): NativeTemporal {
    const api = (globalThis as typeof globalThis & { Temporal?: NativeTemporal }).Temporal;
    if (!api?.ZonedDateTime || !api.PlainDate || !api.Instant) throw new ContractError("Native Temporal is required for zoned time.");
    return api;
}

/** Compatible: the earlier occurrence in a fold; shift forward by the gap's size. */
export function resolveClock(value: ClockTime): RecordedInstant {
    const checked = clockTime(value);
    const [year, month, date] = checked.day.split("-").map(Number);
    const [hour, minute, seconds] = checked.time.split(":");
    const [second, millisecond] = seconds!.split(".").map(Number);
    const zoned = temporal().ZonedDateTime.from({ year: year!, month: month!, day: date!, hour: Number(hour), minute: Number(minute),
        second: second!, millisecond: millisecond!, timeZone: checked.zone, calendar: "iso8601" }, { overflow: "reject", disambiguation: checked.disambiguation });
    return recordedInstant({ milliseconds: zoned.epochMilliseconds, zone: checked.zone });
}

/** Projection into an explicit zone, not an inverse across a fold: retain the observed instant. */
export function clockAt(value: RecordedInstant): ClockTime {
    const checked = recordedInstant(value), zoned = temporal().Instant.fromEpochMilliseconds(checked.milliseconds).toZonedDateTimeISO(checked.zone);
    const pad = (n: number, width = 2) => String(n).padStart(width, "0");
    return clockTime({ day: `${pad(zoned.year, 4)}-${pad(zoned.month)}-${pad(zoned.day)}`,
        time: `${pad(zoned.hour)}:${pad(zoned.minute)}:${pad(zoned.second)}.${pad(zoned.millisecond, 3)}`, zone: checked.zone, disambiguation: "compatible" });
}

/** Month arithmetic always names its overflow policy; recurrence skips invalid dates instead. */
export function addMonths(value: Day, months: number, overflow: "constrain" | "reject"): Day {
    day(value);
    integer(months, "calendar months", -120_000);
    if (months > 120_000) throw new ContractError("Calendar month count is out of range.");
    member(overflow, ["constrain", "reject"], "month overflow");
    const api = temporal();
    try { return day(api.PlainDate.from(value).add({ months }, { overflow }).toString()); }
    catch { throw new ContractError("Calendar month result is out of range."); }
}

export interface Duration { readonly unit: "minutes" | "days"; readonly value: number }
export function duration(value: unknown): Duration {
    const fields = object(value, ["unit", "value"]);
    const unit = member(fields["unit"], ["minutes", "days"], "duration unit"), count = integer(fields["value"], "duration");
    if (count > (unit === "days" ? 36_600 : 52_704_000)) throw new ContractError("Duration is out of range.");
    return Object.freeze({ unit, value: count });
}

export interface Reminder { readonly lead: Duration; readonly snoozedUntil?: RecordedInstant }
export function reminder(value: unknown): Reminder {
    const fields = object(value, ["lead", "snoozedUntil"]);
    return Object.freeze({ lead: duration(fields["lead"]), ...optional("snoozedUntil", fields["snoozedUntil"], recordedInstant) });
}

export function reminderAt(start: ClockTime, value: Reminder): RecordedInstant {
    const at = clockTime(start), checked = reminder(value);
    if (checked.snoozedUntil) return checked.snoozedUntil;
    if (checked.lead.unit === "days") return resolveClock(clockTime({ ...at, day: addDays(at.day, -checked.lead.value) }));
    const resolved = resolveClock(at);
    return recordedInstant({ ...resolved, milliseconds: resolved.milliseconds - checked.lead.value * 60_000 });
}

export type When =
    | { readonly type: "day" | "by-day"; readonly day: Day }
    | { readonly type: "days"; readonly span: DaySpan }
    | { readonly type: "clock"; readonly start: ClockTime; readonly end?: ClockTime }
    | { readonly type: "by-clock"; readonly at: ClockTime }
    | { readonly type: "before-leaving" | "arrival" };

export function when(value: unknown): When {
    const fields = object(value, ["type", "day", "span", "start", "end", "at"]);
    const type = member(fields["type"], ["day", "by-day", "days", "clock", "by-clock", "before-leaving", "arrival"], "when");
    switch (type) {
        case "day": case "by-day": object(value, ["type", "day"]); return Object.freeze({ type, day: day(fields["day"]) });
        case "days": object(value, ["type", "span"]); return Object.freeze({ type, span: daySpan(fields["span"]) });
        case "by-clock": object(value, ["type", "at"]); return Object.freeze({ type, at: clockTime(fields["at"]) });
        case "clock": {
            object(value, ["type", "start", "end"]);
            const start = clockTime(fields["start"]), end = optional("end", fields["end"], clockTime);
            if (end.end && resolveClock(end.end).milliseconds <= resolveClock(start).milliseconds) throw new ContractError("An interval must end after it starts in UTC.");
            return Object.freeze({ type, start, ...end });
        }
        case "before-leaving": case "arrival": object(value, ["type"]); return Object.freeze({ type });
    }
}

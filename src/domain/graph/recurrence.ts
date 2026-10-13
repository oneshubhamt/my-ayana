import { ContractError, integer, list, member, object, optional } from "./codec";
import { recordId, semanticId, type UUID } from "./identity";
import { timeZone, type RecordedInstant, type TimeZone } from "./record-values";
import { localTime, resolveClock, type LocalTime } from "./time";
import { addDays, day, daysBetween, daySpan, intersectDays, type Day, type DaySpan } from "./values";

export interface Nominal { readonly day: Day; readonly time?: LocalTime }
export interface RecurrenceAnchor extends Nominal { readonly zone: TimeZone }

export function nominal(value: unknown): Nominal {
    const fields = object(value, ["day", "time"]);
    return Object.freeze({ day: day(fields["day"]), ...optional("time", fields["time"], localTime) });
}
export function recurrenceAnchor(value: unknown): RecurrenceAnchor {
    const fields = object(value, ["day", "time", "zone"]);
    return Object.freeze({ day: day(fields["day"]), zone: timeZone(fields["zone"]), ...optional("time", fields["time"], localTime) });
}
export function occurrenceKey(value: Nominal): string {
    const checked = nominal(value);
    return checked.time === undefined ? `day:${checked.day}` : `time:${checked.day}T${checked.time}`;
}
export function occurrenceId(intent: UUID, value: Nominal): Promise<UUID> {
    return semanticId(recordId(intent), ["occurrence", occurrenceKey(value)]);
}

interface Move { readonly from: Nominal; readonly to: Nominal }
interface RepeatBase {
    readonly scope: "journey" | "independent";
    readonly until?: Day;
}
export interface Schedule extends RepeatBase {
    readonly type: "schedule";
    readonly frequency: "day" | "week" | "month";
    readonly interval: number;
    readonly weekdays?: readonly number[];
    readonly monthDays?: readonly number[];
    /** Omitted: use the anchor's clock time, or one all-day occurrence. */
    readonly times?: readonly LocalTime[];
    readonly count?: number;
    readonly except: readonly Nominal[];
    readonly also: readonly Nominal[];
    readonly moves: readonly Move[];
}
export interface Quota extends RepeatBase {
    readonly type: "quota";
    readonly unit: "day" | "week" | "month";
    readonly target?: number;
}
export type Repeat = Schedule | Quota;
export const MAX_RECURRENCE_DAYS = 36_600;
export const MAX_OCCURRENCES = 10_000;
const MAX_RECURRENCE_CANDIDATES = 100_000;

function unique<T>(values: readonly T[], key: (value: T) => string): readonly T[] {
    const keys = values.map(key);
    if (new Set(keys).size !== keys.length) throw new ContractError("Duplicate recurrence value.");
    return Object.freeze([...values].sort((a, b) => key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
}
function bounded(value: unknown, label: string, maximum: number): number {
    const checked = integer(value, label, 1);
    if (checked > maximum) throw new ContractError(`${label} is too large.`);
    return checked;
}

export function repeat(value: unknown): Repeat {
    const fields = object(value, ["type", "scope", "until", "frequency", "interval", "weekdays", "monthDays", "times", "count", "except", "also", "moves", "unit", "target"]);
    const type = member(fields["type"], ["schedule", "quota"], "repeat type");
    const base = { scope: member(fields["scope"], ["journey", "independent"], "repeat scope"), ...optional("until", fields["until"], day) };
    if (type === "quota") {
        object(value, ["type", "scope", "until", "unit", "target"]);
        return Object.freeze({ type, ...base, unit: member(fields["unit"], ["day", "week", "month"], "quota period"),
            ...optional("target", fields["target"], (raw) => bounded(raw, "quota target", 1_000_000)) });
    }
    object(value, ["type", "scope", "until", "frequency", "interval", "weekdays", "monthDays", "times", "count", "except", "also", "moves"]);
    const frequency = member(fields["frequency"], ["day", "week", "month"], "repeat frequency");
    const weekdays = optional("weekdays", fields["weekdays"], (raw) => unique(list(raw, (n) => bounded(n, "ISO weekday", 7), 7), String));
    const monthDays = optional("monthDays", fields["monthDays"], (raw) => unique(list(raw, (n) => {
        const result = integer(n, "month day", -31);
        if (result === 0 || result > 31) throw new ContractError("Invalid month day.");
        return result;
    }, 62), String));
    if (weekdays.weekdays?.length === 0 || (frequency === "week" && !weekdays.weekdays)) throw new ContractError("Weekly schedules need selected weekdays.");
    if (frequency === "month" ? !monthDays.monthDays?.length || weekdays.weekdays !== undefined : monthDays.monthDays !== undefined) throw new ContractError("Month-day selections belong to monthly schedules.");
    const times = optional("times", fields["times"], (raw) => unique(list(raw, localTime, 96), String));
    if (times.times?.length === 0) throw new ContractError("An intraday schedule needs times.");
    const count = optional("count", fields["count"], (raw) => bounded(raw, "occurrence count", MAX_OCCURRENCES));
    if (count.count !== undefined && base.until !== undefined) throw new ContractError("Choose an occurrence count or an end day.");
    const except = unique(list(fields["except"], nominal, 1000), occurrenceKey);
    const also = unique(list(fields["also"], nominal, 1000), occurrenceKey);
    const moves = unique(list(fields["moves"], (raw) => {
        const fields = object(raw, ["from", "to"]);
        const from = nominal(fields["from"]), to = nominal(fields["to"]);
        if (occurrenceKey(from) === occurrenceKey(to)) throw new ContractError("A move must change the actual time.");
        return Object.freeze({ from, to });
    }, 1000), (move) => occurrenceKey(move.from));
    if (moves.some((move) => except.some((excluded) => occurrenceKey(excluded) === occurrenceKey(move.from)))) throw new ContractError("An excluded occurrence cannot also move.");
    return Object.freeze({ type, ...base, frequency, interval: bounded(fields["interval"], "repeat interval", 1200), ...weekdays, ...monthDays, ...times, ...count, except, also, moves });
}

/** Alarm-style windows become the same finite list of civil times as explicit selections. */
export function timesEvery(first: LocalTime, last: LocalTime, minutes: number): readonly LocalTime[] {
    const start = localTime(first), end = localTime(last), step = bounded(minutes, "intraday minutes", 1440);
    if (start > end) throw new ContractError("An intraday window cannot cross midnight.");
    const base = Date.parse(`2000-01-01T${start}Z`), finish = Date.parse(`2000-01-01T${end}Z`);
    const count = Math.floor((finish - base) / (step * 60_000)) + 1;
    if (count > 96) throw new ContractError("Too many times in a day.");
    return Object.freeze(Array.from({ length: count }, (_, i) => localTime(new Date(base + i * step * 60_000).toISOString().slice(11, 23))));
}

function weekday(value: Day): number { return (new Date(`${value}T00:00:00Z`).getUTCDay() + 6) % 7 + 1; }
function monthLength(value: Day): number {
    const year = Number(value.slice(0, 4)), month = Number(value.slice(5, 7));
    return month === 2 ? (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31;
}
function monthIndex(value: Day): number { return Number(value.slice(0, 4)) * 12 + Number(value.slice(5, 7)) - 1; }

function eligible(rule: Schedule, start: Day, candidate: Day): boolean {
    if (rule.weekdays && !rule.weekdays.includes(weekday(candidate))) return false;
    if (rule.frequency === "day") return daysBetween(start, candidate) % rule.interval === 0;
    if (rule.frequency === "week") return Math.floor((daysBetween(start, candidate) + weekday(start) - 1) / 7) % rule.interval === 0;
    return (monthIndex(candidate) - monthIndex(start)) % rule.interval === 0
        && rule.monthDays!.some((date) => (date > 0 ? date : monthLength(candidate) + date + 1) === Number(candidate.slice(8)));
}

function activeSpan(rule: Repeat, anchor: RecurrenceAnchor, owner?: DaySpan): DaySpan | undefined {
    if (rule.until && rule.until < anchor.day) throw new ContractError("The repeat ends before its anchor.");
    const span = daySpan({ first: anchor.day, last: rule.until ?? "9999-12-31" });
    if (rule.scope === "independent") return span;
    if (owner === undefined) throw new ContractError("This repeat needs its journey's dates.");
    return intersectDays(span, daySpan(owner));
}

/** Context checks are also used by record validation without expanding unbounded schedules. */
export function validateRepeatContext(value: Repeat, start: RecurrenceAnchor, owner?: DaySpan): void {
    const rule = repeat(value), anchor = recurrenceAnchor(start);
    const active = activeSpan(rule, anchor, owner);
    if (rule.type === "quota") {
        if (anchor.time !== undefined) throw new ContractError("A quota has a calendar anchor, not due times.");
        return;
    }
    if (rule.times && anchor.time === undefined) throw new ContractError("Intraday times need a timed anchor.");
    if (rule.times && !rule.times.includes(anchor.time!)) throw new ContractError("The anchor time must be one of the scheduled times.");
    if (!eligible(rule, anchor.day, anchor.day)) throw new ContractError("The anchor must match the selected weekdays or month days.");
    const timed = anchor.time !== undefined;
    const baseCandidate = (value: Nominal) => value.day >= anchor.day && (!rule.until || value.day <= rule.until)
        && eligible(rule, anchor.day, value.day) && (timed ? (rule.times ?? [anchor.time!]).includes(value.time!) : value.time === undefined)
        && (value.day !== anchor.day || (value.time ?? "") >= (anchor.time ?? ""));
    for (const item of [...rule.except, ...rule.also, ...rule.moves.flatMap((move) => [move.from, move.to])]) {
        if ((item.time !== undefined) !== timed) throw new ContractError("An exception must keep the schedule's date/time precision.");
    }
    for (const item of rule.also) {
        if (!active || item.day < active.first || item.day > active.last) throw new ContractError("An added occurrence is outside the repeat's bounds.");
    }
    for (const move of rule.moves) {
        if (!active || move.from.day < active.first || move.from.day > active.last) throw new ContractError("A moved source is outside the repeat's bounds.");
        if (!rule.also.some((item) => occurrenceKey(item) === occurrenceKey(move.from)) && !baseCandidate(move.from)) throw new ContractError("A move must name a scheduled occurrence.");
    }
    if (rule.count !== undefined) {
        const added = new Set(rule.also.map(occurrenceKey));
        const pending = new Set(rule.moves.map((move) => occurrenceKey(move.from)).filter((key) => !added.has(key)));
        const times = rule.times ?? [anchor.time];
        let generated = 0;
        for (let offset = 0; pending.size && generated < rule.count; offset += 1) {
            if (offset >= MAX_RECURRENCE_DAYS) throw new ContractError("Counted move validation exceeds the supported horizon.");
            const candidate = addDays(anchor.day, offset);
            if (!eligible(rule, anchor.day, candidate)) continue;
            for (const time of times) {
                if (offset === 0 && time !== undefined && time < anchor.time!) continue;
                if (generated >= rule.count) break;
                generated += 1;
                pending.delete(occurrenceKey(nominal({ day: candidate, ...optional("time", time, localTime) })));
            }
        }
        if (pending.size) throw new ContractError("A moved occurrence is outside the counted schedule.");
    }
}

export interface Occurrence {
    readonly key: string;
    readonly nominal: Nominal;
    readonly actual: Nominal;
    readonly at?: RecordedInstant;
}

/**
 * Query by requested civil day after explicit moves, before DST resolution. COUNT counts the base rule before
 * exclusions; additions are a set union; exclusions win. Moves preserve nominal keys.
 * Results are starts, not expanded plan-duration intervals. Bounds fail, never truncate.
 */
export function occurrences(value: Schedule, start: RecurrenceAnchor, range: DaySpan, owner?: DaySpan): readonly Occurrence[] {
    const decoded = repeat(value);
    if (decoded.type !== "schedule") throw new ContractError("A quota has no scheduled occurrences.");
    const rule = decoded, anchor = recurrenceAnchor(start), query = daySpan(range);
    validateRepeatContext(rule, anchor, owner);
    if (daysBetween(query.first, query.last) >= 3660) throw new ContractError("Occurrence queries are limited to ten years.");
    const active = activeSpan(rule, anchor, owner);
    if (!active) return Object.freeze([]);
    const moveMap = new Map(rule.moves.map((move) => [occurrenceKey(move.from), move.to]));
    const excluded = new Set(rule.except.map(occurrenceKey));
    const nominals = new Map<string, Nominal>();
    const end = query.last < active.last ? query.last : active.last;
    // Without COUNT, membership is arithmetic: old habits do not rescan their history.
    const first = rule.count === undefined ? (query.first > active.first ? query.first : active.first) : anchor.day;
    const times = rule.times ?? [anchor.time];
    let generated = 0;
    outer: for (let offset = 0, days = daysBetween(first, end); offset <= days; offset += 1) {
        if (rule.count !== undefined && generated >= rule.count) break;
        if (offset >= MAX_RECURRENCE_DAYS) throw new ContractError("Recurrence scan exceeds the supported horizon.");
        const candidate = addDays(first, offset);
        if (!eligible(rule, anchor.day, candidate)) continue;
        for (const time of times) {
            if (candidate === anchor.day && time !== undefined && time < anchor.time!) continue;
            if (rule.count !== undefined && generated >= rule.count) break outer;
            generated += 1;
            if (generated > MAX_RECURRENCE_CANDIDATES) throw new ContractError("Recurrence candidate limit exceeded.");
            const occurrence = nominal({ day: candidate, ...optional("time", time, localTime) });
            const key = occurrenceKey(occurrence);
            if (candidate >= active.first && (candidate >= query.first || moveMap.has(key))) nominals.set(key, occurrence);
        }
    }
    for (const item of rule.also) nominals.set(occurrenceKey(item), item);
    // Context validation proved membership, including COUNT. Fetch moved sources directly
    // so a move from outside the query never requires scanning the intervening years.
    for (const move of rule.moves) nominals.set(occurrenceKey(move.from), move.from);
    const result: Occurrence[] = [];
    for (const [key, original] of nominals) {
        if (excluded.has(key)) continue;
        const actual = moveMap.get(key) ?? original;
        if (actual.day < query.first || actual.day > query.last) continue;
        if (result.length >= MAX_OCCURRENCES) throw new ContractError("Too many occurrences in one query.");
        result.push(Object.freeze({ key, nominal: original, actual,
            ...(actual.time === undefined ? {} : { at: resolveClock({ day: actual.day, time: actual.time, zone: anchor.zone, disambiguation: "compatible" }) }) }));
    }
    return Object.freeze(result.sort((a, b) => {
        if (a.at && b.at && a.at.milliseconds !== b.at.milliseconds) return a.at.milliseconds < b.at.milliseconds ? -1 : 1;
        const left = `${a.actual.day}T${a.actual.time ?? ""}`, right = `${b.actual.day}T${b.actual.time ?? ""}`;
        return left < right ? -1 : left > right ? 1 : a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
    }));
}

/** ISO weeks start Monday; calendar months are not rolling thirty-day windows. */
export function quotaSpan(value: Quota, start: RecurrenceAnchor, on: Day, owner?: DaySpan): DaySpan | undefined {
    const decoded = repeat(value);
    if (decoded.type !== "quota") throw new ContractError("Expected a quota.");
    const anchor = recurrenceAnchor(start), date = day(on);
    validateRepeatContext(decoded, anchor, owner);
    const active = activeSpan(decoded, anchor, owner);
    if (!active || date < active.first || date > active.last) return undefined;
    const ordinal = daysBetween(day("0001-01-01"), date);
    const first = decoded.unit === "month" ? day(`${date.slice(0, 7)}-01`) : addDays(date, -Math.min(ordinal, decoded.unit === "week" ? weekday(date) - 1 : 0));
    const remaining = daysBetween(first, day("9999-12-31"));
    const length = decoded.unit === "month" ? monthLength(date) : decoded.unit === "week" ? 7 : 1;
    return intersectDays(active, daySpan({ first, last: addDays(first, Math.min(length - 1, remaining)) }));
}

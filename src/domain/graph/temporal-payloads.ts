import { recordId, type UUID } from "./identity";
import { boolean, ContractError, integer, list, member, object, optional, text } from "./codec";
import { nominal, recurrenceAnchor, repeat, validateRepeatContext, type Nominal, type RecurrenceAnchor, type Repeat } from "./recurrence";
import { recordedInstant, timeZone, type RecordedInstant, type TimeZone } from "./record-values";
import { clockAt, reminder, when, type Reminder, type When } from "./time";
import { day, position, type Day, type Position } from "./values";

export type IntentStatus = { readonly state: "open" } | { readonly state: "done" | "reached" | "cancelled"; readonly at: RecordedInstant };
export function intentStatus(value: unknown): IntentStatus {
    const fields = object(value, ["state", "at"]);
    const state = member(fields["state"], ["open", "done", "reached", "cancelled"], "intent state");
    if (state === "open") {
        if (fields["at"] !== undefined) throw new ContractError("An open intent has no completion or cancellation time.");
        return Object.freeze({ state });
    }
    return Object.freeze({ state, at: recordedInstant(fields["at"]) });
}

export interface IntentData {
    readonly name: string;
    readonly end: "action" | "state";
    readonly status: IntentStatus;
    readonly important: boolean;
    readonly when?: When;
    readonly repeat?: Repeat;
    /** The only anchor for a habit without a calendar plan; absent when the plan supplies one. */
    readonly rhythmStart?: RecurrenceAnchor;
    /** An explicit zone for day-based repetition; otherwise its journey supplies the zone. */
    readonly zone?: TimeZone;
    readonly reminder?: Reminder;
    readonly notes?: string;
}

export function intentAnchor(data: IntentData, journeyZone?: TimeZone): RecurrenceAnchor {
    if (!data.repeat) throw new ContractError("The intent does not repeat.");
    if (data.rhythmStart) return recurrenceAnchor(data.rhythmStart);
    const at = data.when;
    if (at?.type === "clock") return recurrenceAnchor({ day: at.start.day, time: at.start.time, zone: at.start.zone });
    if (at?.type === "day" || at?.type === "days") return recurrenceAnchor({ day: at.type === "days" ? at.span.first : at.day, zone: data.zone ?? journeyZone });
    throw new ContractError("A repeating intent needs a calendar plan or a rhythm start.");
}

export function intentData(value: unknown): IntentData {
    const fields = object(value, ["name", "end", "status", "important", "when", "repeat", "rhythmStart", "zone", "reminder", "notes"]);
    const result: IntentData = Object.freeze({ name: text(fields["name"], "intent name", 500),
        end: member(fields["end"], ["action", "state"], "intent end"), status: intentStatus(fields["status"]), important: boolean(fields["important"]),
        ...optional("when", fields["when"], when), ...optional("repeat", fields["repeat"], repeat),
        ...optional("rhythmStart", fields["rhythmStart"], recurrenceAnchor), ...optional("zone", fields["zone"], timeZone),
        ...optional("reminder", fields["reminder"], reminder), ...optional("notes", fields["notes"], (raw) => text(raw, "intent notes", 100_000)),
    });
    if ((result.status.state === "done" && result.end !== "action") || (result.status.state === "reached" && result.end !== "state")) throw new ContractError("The completion state does not match the intent's end.");
    if (result.repeat) {
        if (result.status.state === "done" || result.status.state === "reached") throw new ContractError("A repeating intent is kept through moments, never completed as a whole.");
        if (result.when && result.rhythmStart) throw new ContractError("A plan and a rhythm cannot both supply the repeat anchor.");
        if (!result.when && !result.rhythmStart) throw new ContractError("A habit needs its rhythm start.");
        if (result.when && !["day", "days", "clock"].includes(result.when.type)) throw new ContractError("Only calendar plans can repeat; deadlines and arrival triggers cannot.");
    } else if (result.rhythmStart) throw new ContractError("A rhythm start requires a repeat rule.");
    if (result.zone && (!result.repeat || (result.when?.type !== "day" && result.when?.type !== "days"))) throw new ContractError("Only day-based repetition needs a separate zone.");
    const timed = result.when?.type === "clock" || result.when?.type === "by-clock" || result.rhythmStart?.time !== undefined;
    if (result.reminder && !timed) throw new ContractError("A reminder needs a clock time; a day or arrival does not invent one.");
    return result;
}

export interface MomentData {
    readonly name?: string;
    readonly notes?: string;
    readonly occurred?: { readonly type: "day"; readonly day: Day } | { readonly type: "instant"; readonly at: RecordedInstant };
    readonly quantity?: number;
    readonly position?: Position;
    /** Historical nominal identity survives losing the ordinary 'from' relationship. */
    readonly nominal?: Nominal;
    readonly nominalIntent?: UUID;
}

function occurred(value: unknown): NonNullable<MomentData["occurred"]> {
    const fields = object(value, ["type", "day", "at"]);
    const type = member(fields["type"], ["day", "instant"], "moment time");
    if (type === "day") { object(value, ["type", "day"]); return Object.freeze({ type, day: day(fields["day"]) }); }
    object(value, ["type", "at"]);
    return Object.freeze({ type, at: recordedInstant(fields["at"]) });
}
export function momentData(value: unknown): MomentData {
    const fields = object(value, ["name", "notes", "occurred", "quantity", "position", "nominal", "nominalIntent"]);
    if ((fields["nominal"] === undefined) !== (fields["nominalIntent"] === undefined)) throw new ContractError("A nominal occurrence retains its intent namespace.");
    return Object.freeze({ ...optional("nominalIntent", fields["nominalIntent"], recordId), ...optional("name", fields["name"], (raw) => text(raw, "moment name", 500)),
        ...optional("notes", fields["notes"], (raw) => text(raw, "moment notes", 100_000)),
        ...optional("occurred", fields["occurred"], occurred), ...optional("quantity", fields["quantity"], (raw) => integer(raw, "moment quantity", 1)),
        ...optional("position", fields["position"], position), ...optional("nominal", fields["nominal"], nominal) });
}

export interface WritingSession { readonly first: RecordedInstant; readonly last: RecordedInstant; readonly position?: Position }
function writingSession(value: unknown): WritingSession {
    const fields = object(value, ["first", "last", "position"]);
    const first = recordedInstant(fields["first"]), last = recordedInstant(fields["last"]);
    if (first.milliseconds > last.milliseconds || first.zone !== last.zone || clockAt(first).day !== clockAt(last).day) throw new ContractError("A writing session stays on one local day in one zone.");
    return Object.freeze({ first, last, ...optional("position", fields["position"], position) });
}
function writingKey(value: WritingSession): string {
    return JSON.stringify([clockAt(value.first).day, value.first.zone, value.position ?? null]);
}
/** Coalescing uses an exact geotag, including accuracy; it never guesses a named place. */
export function writingSessions(value: unknown): readonly WritingSession[] {
    const entries = list(value, writingSession, 10_000), grouped = new Map<string, WritingSession>();
    for (const entry of entries) {
        const key = writingKey(entry), previous = grouped.get(key);
        grouped.set(key, previous ? Object.freeze({ ...previous,
            first: previous.first.milliseconds < entry.first.milliseconds ? previous.first : entry.first,
            last: previous.last.milliseconds > entry.last.milliseconds ? previous.last : entry.last }) : entry);
    }
    return Object.freeze([...grouped.values()].sort((a, b) => a.first.milliseconds - b.first.milliseconds || (writingKey(a) < writingKey(b) ? -1 : 1)));
}
export function noteData(value: unknown) {
    const fields = object(value, ["type", "text", "pinned", "importantUntil", "sessions"]);
    if (typeof fields["text"] !== "string" || fields["text"].length > 1_000_000 || fields["text"].length > 0 && !fields["text"].trim()) throw new ContractError("Invalid note text.");
    return Object.freeze({ type: member(fields["type"], ["journal", "note", "decision", "reflection", "final-reflection"], "note type"),
        text: fields["text"].trim(), pinned: boolean(fields["pinned"]),
        ...optional("importantUntil", fields["importantUntil"], day), sessions: writingSessions(fields["sessions"]) });
}

/** Owner-aware checks run only once the complete graph's ownership has been validated. */
export function validateIntentContext(data: IntentData, owner?: { readonly zone: TimeZone; readonly dates?: { readonly first: Day; readonly last: Day } }): void {
    if (data.when?.type === "before-leaving" && !owner) throw new ContractError("Before leaving needs a journey.");
    if (data.repeat) validateRepeatContext(data.repeat, intentAnchor(data, owner?.zone), owner?.dates);
}

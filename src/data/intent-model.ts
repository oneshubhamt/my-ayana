import { isChange } from "../domain/graph/persistence";
import { occurrences, occurrenceKey, quotaSpan } from "../domain/graph/recurrence";
import { atArrivalPlace } from "../domain/graph/arrival";
import { unpackTrail } from "../domain/graph/trail";
import type { Habit, HabitCheckIn, ItineraryEvent, WorkItem, Encounter, ISOInstant } from "../domain";
import { LEGACY_STORES } from "../domain/storage";
import { ContractError } from "../domain/graph/codec";
import { recordId, uuid7, type UUID } from "../domain/graph/identity";
import { isLive, type GraphSnapshot } from "../domain/graph/persistence";
import type { GraphRecord, RecordOf } from "../domain/graph/records";
import type { Revision } from "../domain/graph/clocks";
import type { Role } from "../domain/graph/schema";
import { intentData, intentAnchor, type IntentData } from "../domain/graph/temporal-payloads";
import { clockAt, clockTime, resolveClock, type When } from "../domain/graph/time";
import { day } from "../domain/graph/values";
import { instantMilliseconds, instantText, recordedInstant, timeZone } from "../domain/graph/record-values";
import type { LibraryWrite } from "./library-model";

export const INTENT_COLLECTIONS = [LEGACY_STORES.workItems, LEGACY_STORES.habits, LEGACY_STORES.habitCheckIns, LEGACY_STORES.itineraryEvents, LEGACY_STORES.encounters] as const;
const as = <T extends string>(value: string): T => value as T;
const iso = (milliseconds: number) => instantText(milliseconds) as ISOInstant;
const optional = <K extends string, T>(key: K, value: T | undefined) => value === undefined ? {} : { [key]: value } as { [P in K]: T };
const calendar = (when: When | undefined) => when && ["day", "days", "clock"].includes(when.type);
export function intentZone(row: RecordOf<"intent">, records: readonly GraphRecord[]): string {
    const owner = records.find((value) => value.id === row.owner);
    return row.data.when?.type === "clock" ? row.data.when.start.zone : row.data.when?.type === "by-clock" ? row.data.when.at.zone : row.data.rhythmStart?.zone ?? row.data.zone ?? (owner?.kind === "journey" ? owner.data.zone : "UTC");
}
/** Reopening retracts only the untouched moment made by that completion. Edited history stays linked. */
export function untouchedCompletion(snapshot: GraphSnapshot, moment: RecordOf<"moment">, intent: RecordOf<"intent">): boolean {
    const status = intent.data.status;
    if (status.state !== "done" && status.state !== "reached") return false;
    if (moment.data.occurred?.type !== "instant" || moment.data.occurred.at.milliseconds !== status.at.milliseconds) return false;
    return snapshot.events.some((event) => isChange(event) && event.records.some((delta) => delta.before === null && JSON.stringify(delta.after) === JSON.stringify(moment)))
        && !snapshot.links.some((link) => !link.deleted && link.to === moment.id);
}
export function intentStart(when: When, zone: string): number | undefined {
    if (when.type === "clock") return resolveClock(when.start).milliseconds;
    if (when.type === "by-clock") return resolveClock(when.at).milliseconds;
    if (when.type === "day" || when.type === "by-day" || when.type === "days") return resolveClock(clockTime({ day: when.type === "days" ? when.span.first : when.day, time: "00:00", zone, disambiguation: "compatible" })).milliseconds;
    return undefined;
}
/** Different screens select facets of the same record; their views never own separate state. */
export function projectIntents(snapshot: Pick<GraphSnapshot, "records" | "links">): {
    workItems: WorkItem[]; habits: Habit[]; habitCheckIns: HabitCheckIn[]; itineraryEvents: ItineraryEvent[]; encounters: Encounter[];
} {
    const records = snapshot.records.filter(isLive), links = snapshot.links.filter((row) => !row.deleted), byId = new Map(records.map((row) => [row.id, row]));
    const targets = (id: string, role: Role) => links.filter((row) => row.from === id && row.role === role).map((row) => row.to);
    const workItems: WorkItem[] = [], habits: Habit[] = [], habitCheckIns: HabitCheckIn[] = [], itineraryEvents: ItineraryEvent[] = [], encounters: Encounter[] = [];
    for (const row of records) {
        const base = { revision: row.revision, createdAt: iso(row.createdAt.milliseconds), updatedAt: iso(row.stamp.wall) };
        if (row.kind === "intent") {
            const data = row.data, zone = intentZone(row, records), when = data.when;
            // Journey surfaces select owned records; everyday intents remain whole in the graph API.
            if (!row.owner) continue;
            const common = { ...base, tripId: as<WorkItem["tripId"]>(row.owner), title: data.name, completed: data.status.state === "done" || data.status.state === "reached", cancelled: data.status.state === "cancelled", intent: data };
            const journey = byId.get(row.owner);
            const arrivalPlaceId = when?.type === "arrival" ? targets(row.id, "at")[0] : undefined;
            const arrivalPlace = arrivalPlaceId ? byId.get(recordId(arrivalPlaceId)) : undefined;
            const position = arrivalPlace?.kind === "place" ? arrivalPlace.data.position : undefined;
            const arrival = position ? records.filter((record): record is RecordOf<"trail"> => record.kind === "trail" && record.owner === row.owner)
                .flatMap((trail) => unpackTrail(trail.data.day, trail.data.points)).filter((point) => point.milliseconds >= row.createdAt.milliseconds && atArrivalPlace(point, position)).sort((a, b) => a.milliseconds - b.milliseconds)[0] : undefined;
            if (data.repeat) habits.push({ ...common, timeZone: as(zone), ...(journey?.kind === "journey" && journey.data.dates ? { bounds: journey.data.dates } : {}), id: as(row.id), cadence: data.repeat.type === "schedule" ? (data.repeat.frequency === "week" ? "weekly" : "daily") : data.repeat.target === undefined ? "flexible" : data.repeat.unit === "week" ? "weekly" : "daily" });
            if (when && calendar(when)) {
                const place = byId.get(recordId(targets(row.id, "at")[0] ?? row.id));
                const start = intentStart(when, zone)!;
                itineraryEvents.push({ ...common, id: as(row.id), startsAt: iso(start), timeZone: as(zone), personIds: targets(row.id, "with").map((id) => as(id)),
                    documentIds: links.filter((link) => link.to === row.id && link.role === "for" && byId.get(recordId(link.from))?.kind === "document").map((link) => as(link.from)), expenseIds: links.filter((link) => link.to === row.id && link.role === "for" && byId.get(recordId(link.from))?.kind === "money").map((link) => as(link.from)),
                    ...optional("location", place?.kind === "place" ? place.data.name : undefined), ...optional("notes", data.notes),
                    ...(when.type !== "clock" ? { allDay: true } : {}), ...(when.type === "days" ? { endDate: as<NonNullable<ItineraryEvent["endDate"]>>(when.span.last) } : when.type === "clock" && when.end && clockAt(recordedInstant({ ...resolveClock(when.end), zone: when.start.zone })).day > when.start.day ? { endDate: as<NonNullable<ItineraryEvent["endDate"]>>(clockAt(recordedInstant({ ...resolveClock(when.end), zone: when.start.zone })).day) } : {}),
                    ...(data.reminder?.lead.unit === "minutes" ? { reminderMinutesBefore: data.reminder.lead.value as NonNullable<ItineraryEvent["reminderMinutesBefore"]> } : {}) });
            }
            if (data.end === "state" && !data.repeat) workItems.push({ ...common, id: as(row.id), kind: "goal", ...(data.status.state === "reached" ? { completedAt: iso(data.status.at.milliseconds) } : {}) });
            else if (!calendar(when) && !data.repeat) {
                if (when?.type === "before-leaving") workItems.push({ ...common, id: as(row.id), kind: "preparation" });
                else workItems.push({ ...common, id: as(row.id), kind: "task", ...(when?.type === "by-day" ? { dueOnDay: true } : {}), priority: data.important ? "important" : "normal", ...optional("note", data.notes),
                    ...(arrivalPlace?.kind === "place" ? { arrivalPlace: arrivalPlace.data.name } : {}), ...(arrival ? { dueAt: iso(arrival.milliseconds) } : when && intentStart(when, zone) !== undefined ? { dueAt: iso(intentStart(when, zone)!) } : {}) });
            }
        } else if (row.kind === "moment") {
            const sourceId = targets(row.id, "from")[0], source = sourceId ? byId.get(recordId(sourceId)) : undefined;
            if (!row.owner) continue;
            const occurred = row.data.occurred;
            if (source?.kind === "intent" && source.data.repeat && occurred) {
                const date = occurred.type === "day" ? occurred.day : clockAt({ ...occurred.at, zone: timeZone(intentZone(source, records)) }).day;
                habitCheckIns.push({ ...base, id: as(row.id), tripId: as(row.owner), habitId: as(source.id), date: as(date), ...optional("quantity", row.data.quantity), ...optional("nominal", row.data.nominal) });
            }
            const people = targets(row.id, "with"), placeId = targets(row.id, "at")[0], place = placeId ? byId.get(recordId(placeId)) : undefined;
            const followUp = records.find((intent) => intent.kind === "intent" && links.some((link) => link.from === intent.id && link.to === row.id && link.role === "from"));
            for (const person of people) encounters.push({ ...base, id: as(row.id), tripId: as(row.owner), personId: as(person), personIds: people.map((id) => as(id)),
                ...optional("occurredAt", occurred?.type === "instant" ? iso(occurred.at.milliseconds) : undefined), ...optional("place", place?.kind === "place" ? place.data.name : undefined),
                ...optional("context", row.data.name), ...optional("notes", row.data.notes), ...optional("followUpNote", followUp?.kind === "intent" ? followUp.data.name : undefined),
                ...(source?.kind === "intent" ? { fromPlanId: as<NonNullable<Encounter["fromPlanId"]>>(source.id) } : {}) });
        }
    }
    return { workItems, habits, habitCheckIns, itineraryEvents, encounters };
}
export interface LibraryBuilder {
    snapshot: GraphSnapshot; byId: Map<UUID, GraphRecord>;
    markInbox(id: UUID, inbox: boolean): void;
    save(id: UUID, kind: GraphRecord["kind"], data: object, revision: Revision | undefined, owner?: UUID): void;
    relationship(from: UUID, role: Role, targets: readonly string[]): void;
    putLinks: { from: UUID; role: Role; to: UUID; suggested?: boolean }[];
    removeLinks: { from: string; role: Role; to: string }[];
    remove: Set<UUID>; expect: Map<UUID, Revision | null>; transitions: UUID[];
}
/** Explicit edits from the existing capture/editor vocabulary become facet edits. */
export function writeIntentCollection(operation: LibraryWrite, b: LibraryBuilder): boolean {
    if (!(INTENT_COLLECTIONS as readonly string[]).includes(operation.storeName)) return false;
    const id = recordId(operation.kind === "delete" ? operation.key : "id" in operation.record ? operation.record.id : undefined), previous = b.byId.get(id);
    const kind = operation.storeName === "habitCheckIns" || operation.storeName === "encounters" ? "moment" : "intent";
    if (previous && previous.kind !== kind) throw new ContractError("This edit names a different kind of record.");
    if (operation.kind === "delete") { if (previous) { b.remove.add(id); b.expect.set(id, previous.revision); } return true; }
    const value = operation.record as WorkItem | Habit | HabitCheckIn | ItineraryEvent | Encounter;
    const owner = recordId(value.tripId), journey = b.byId.get(owner);
    if (journey?.kind !== "journey") throw new ContractError("The journey no longer exists.");
    const zone = journey.data.zone;
    const newPlaces = new Map<string, UUID>();
    const place = (name?: string) => {
        if (!name?.trim()) return [];
        const match = [...b.byId.values()].find((row) => row.kind === "place" && row.data.name.toLocaleLowerCase() === name.trim().toLocaleLowerCase());
        if (match) return [match.id];
        const key = name.trim().toLocaleLowerCase(), placeId = newPlaces.get(key) ?? uuid7();
        if (!newPlaces.has(key)) { b.save(placeId, "place", { name: name.trim(), aliases: [] }, undefined); newPlaces.set(key, placeId); }
        return [placeId];
    };
    if (operation.storeName === "habitCheckIns") {
        const check = value as HabitCheckIn, source = b.byId.get(recordId(check.habitId));
        if (source?.kind !== "intent" || !source.data.repeat || source.owner !== owner) throw new ContractError("This keeping needs its repeating intent in the same journey.");
        if (source.data.status.state !== "open") throw new ContractError("Only an open rhythm can be kept.");
        const rule = source.data.repeat, anchor = intentAnchor(source.data, zone), date = day(check.date);
        if (rule.type === "schedule") {
            if (!check.nominal || (check.quantity ?? 1) !== 1 || !occurrences(rule, anchor, { first: date, last: date }, journey.data.dates).some((item) => item.key === occurrenceKey(check.nominal!))) throw new ContractError("Choose an occurrence scheduled on this day.");
        } else if (check.nominal || !quotaSpan(rule, anchor, date, journey.data.dates)) throw new ContractError("This keeping is outside its quota period.");
        b.save(id, "moment", { name: source.data.name, occurred: { type: "day", day: check.date }, ...optional("quantity", check.quantity), ...(check.nominal ? { nominal: check.nominal, nominalIntent: source.id } : {}) }, check.revision, owner);
        b.relationship(id, "from", [source.id]); return true;
    }
    if (operation.storeName === "encounters") {
        const meeting = value as Encounter;
        b.save(id, "moment", { ...(previous?.kind === "moment" ? previous.data : {}), name: meeting.context, notes: meeting.notes, occurred: meeting.occurredAt ? { type: "instant", at: { milliseconds: instantMilliseconds(meeting.occurredAt), zone } } : previous?.kind === "moment" && previous.data.occurred?.type === "day" ? previous.data.occurred : undefined }, meeting.revision, owner);
        b.relationship(id, "with", meeting.personIds ?? [meeting.personId]); b.relationship(id, "at", place(meeting.place)); b.relationship(id, "from", meeting.fromPlanId ? [meeting.fromPlanId] : []);
        const follow = [...b.byId.values()].find((row) => row.kind === "intent" && b.snapshot.links.some((link) => !link.deleted && link.from === row.id && link.to === id && link.role === "from"));
        if (meeting.followUpNote) { const followId = follow?.id ?? uuid7(); b.save(followId, "intent", { ...(follow?.kind === "intent" ? follow.data : { end: "action", status: { state: "open" }, important: false }), name: meeting.followUpNote }, follow?.revision, owner); b.relationship(followId, "from", [id]); }
        else if (follow) { b.remove.add(follow.id); b.expect.set(follow.id, follow.revision); }
        return true;
    }
    const old = previous?.kind === "intent" ? previous : undefined;
    let data: IntentData = old?.data ?? intentData({ name: "Intent", end: "action", important: false, status: { state: "open" } });
    const item = value as WorkItem | Habit | ItineraryEvent;
    data = { ...data, name: item.title };
    if (operation.storeName === "habits") {
        const habit = item as Habit;
        if (!old || projectIntents(b.snapshot).habits.find((row) => row.id === habit.id)?.cadence !== habit.cadence) {
            const anchorDay = journey.data.dates?.first ?? clockAt(recordedInstant({ milliseconds: instantMilliseconds(habit.createdAt), zone })).day;
            const rule = habit.cadence === "daily" ? { type: "schedule", scope: journey.data.dates ? "journey" : "independent", frequency: "day", interval: 1, except: [], also: [], moves: [] } : { type: "quota", scope: journey.data.dates ? "journey" : "independent", unit: habit.cadence === "weekly" ? "week" : "day", ...(habit.cadence === "weekly" ? { target: 1 } : {}) };
            data = intentData({ ...data, repeat: rule, ...(data.when ? {} : { rhythmStart: { day: anchorDay, zone } }) });
        }
    } else {
        const complete = (item as WorkItem | ItineraryEvent).completed;
        const status = complete && (data.status.state === "done" || data.status.state === "reached") ? data.status : complete ? { state: data.end === "state" || ("kind" in item && item.kind === "goal") ? "reached" : "done", at: recordedInstant({ milliseconds: instantMilliseconds("completedAt" in item && item.completedAt ? item.completedAt : item.updatedAt), zone }) } : data.status.state === "cancelled" ? data.status : { state: "open" };
        if (operation.storeName === "itineraryEvents") {
            const plan = item as ItineraryEvent, start = clockAt(recordedInstant({ milliseconds: instantMilliseconds(plan.startsAt), zone: timeZone(plan.timeZone ?? zone) }));
            let when: When = plan.allDay ? plan.endDate ? { type: "days", span: { first: start.day, last: day(plan.endDate) } } : { type: "day", day: start.day } : { type: "clock", start, ...(plan.endDate ? { end: clockTime({ ...start, day: plan.endDate }) } : {}) };
            const projected = old ? projectIntents(b.snapshot).itineraryEvents.find((row) => String(row.id) === id) : undefined;
            if (when.type === "clock" && data.when?.type === "clock" && data.when.end && (plan.endDate === projected?.endDate || String(plan.endDate) === clockAt(recordedInstant({ milliseconds: resolveClock(data.when.end).milliseconds + resolveClock(when.start).milliseconds - resolveClock(data.when.start).milliseconds, zone: when.start.zone })).day)) {
                const duration = resolveClock(data.when.end).milliseconds - resolveClock(data.when.start).milliseconds;
                when = { ...when, end: clockAt(recordedInstant({ milliseconds: resolveClock(when.start).milliseconds + duration, zone: data.when.end.zone })) };
            }
            const reminder = projected && plan.reminderMinutesBefore === projected.reminderMinutesBefore ? data.reminder : plan.reminderMinutesBefore === undefined ? undefined : { lead: { unit: "minutes", value: plan.reminderMinutesBefore } };
            data = intentData({ ...data, when, rhythmStart: undefined, ...(data.repeat && when.type !== "clock" ? { zone: start.zone } : { zone: undefined }), notes: plan.notes, reminder, status: data.repeat ? data.status : status });
            for (const link of b.snapshot.links) if (!link.deleted && link.to === id && link.role === "for" && b.byId.get(recordId(link.from))?.kind === "money" && !plan.expenseIds.includes(as(link.from))) { b.removeLinks.push({ from: link.from, role: link.role, to: link.to }); const source = b.byId.get(recordId(link.from)); if (source) b.expect.set(source.id, source.revision); }
            for (const expense of plan.expenseIds) { const source = b.byId.get(recordId(expense)); if (source) b.expect.set(source.id, source.revision); b.putLinks.push({ from: recordId(expense), role: "for", to: id }); }
            b.relationship(id, "with", plan.personIds); b.relationship(id, "at", place(plan.location));
            for (const link of b.snapshot.links) if (!link.deleted && link.to === id && link.role === "for" && b.byId.get(recordId(link.from))?.kind === "document" && !plan.documentIds.includes(as(link.from))) { b.removeLinks.push({ from: link.from, role: link.role, to: link.to }); const source = b.byId.get(recordId(link.from)); if (source) b.expect.set(source.id, source.revision); }
            for (const document of plan.documentIds) { const source = b.byId.get(recordId(document)); if (source) b.expect.set(source.id, source.revision); b.putLinks.push({ from: recordId(document), role: "for", to: id }); }
        } else {
            const work = item as WorkItem;
            let when = work.kind === "preparation" ? { type: "before-leaving" } : work.kind === "task" && work.dueAt ? work.dueOnDay ? { type: "by-day", day: clockAt(recordedInstant({ milliseconds: instantMilliseconds(work.dueAt), zone })).day } : { type: "by-clock", at: clockAt(recordedInstant({ milliseconds: instantMilliseconds(work.dueAt), zone })) } : data.when?.type === "arrival" ? data.when : undefined;
            if (work.kind === "task" && old && (work.dueOnDay ?? false) === (old.data.when?.type === "by-day") && work.dueAt === projectIntents(b.snapshot).workItems.filter((row) => row.kind === "task").find((row) => String(row.id) === id)?.dueAt) when = data.when;
            data = intentData({ ...data, end: work.kind === "goal" ? "state" : "action", status, ...(work.kind === "goal" ? {} : { when }), ...(work.kind === "task" ? { important: work.priority === "important", notes: work.note } : {}) });
        }
    }
    b.save(id, "intent", data, item.revision, owner);
    if (old && JSON.stringify(old.data.status) !== JSON.stringify(data.status)) b.transitions.push(id);
    // A one-off completion and its observed history commit together.
    if (!data.repeat && old?.data.status.state !== data.status.state) {
        const moments = [...b.byId.values()].filter((row) => row.kind === "moment" && b.snapshot.links.some((link) => !link.deleted && link.from === row.id && link.to === id && link.role === "from"));
        if (data.status.state === "open" && old) { for (const moment of moments) if (moment.kind === "moment" && untouchedCompletion(b.snapshot, moment, old)) { b.remove.add(moment.id); b.expect.set(moment.id, moment.revision); } }
        else if (data.status.state === "done" || data.status.state === "reached") {
            const momentId = uuid7(); b.save(momentId, "moment", { name: data.name, occurred: { type: "instant", at: data.status.at } }, undefined, owner); b.relationship(momentId, "from", [id]);
            const plan = operation.storeName === "itineraryEvents" ? item as ItineraryEvent : undefined;
            if (plan) { b.relationship(momentId, "with", plan.personIds); b.relationship(momentId, "at", place(plan.location)); }
        }
    }
    return true;
}

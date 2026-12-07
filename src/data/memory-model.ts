import type { DomainEntityMap, ISOInstant, InboxItem, JournalEntry, PlaceVisit } from "../domain";
import { ContractError } from "../domain/graph/codec";
import { recordId } from "../domain/graph/identity";
import { isLive, type GraphSnapshot } from "../domain/graph/persistence";
import { writingSessions } from "../domain/graph/temporal-payloads";
import type { LibraryBuilder } from "./intent-model";
import type { LibraryWrite } from "./library-model";
import { instantText, instantMilliseconds, nowMilliseconds } from "../domain/graph/record-values";

export const MEMORY_COLLECTIONS = ["journalEntries", "placeVisits", "inboxItems"] as const;
const as = <T extends string>(value: string): T => value as T;
const iso = (milliseconds: number) => instantText(milliseconds) as ISOInstant;
const optional = <K extends string, T>(key: K, value: T | undefined) => value === undefined ? {} : { [key]: value } as { [P in K]: T };

/** Meetings and visits select the same moment; the inbox selects a flag on any record. */
export function projectMemory(snapshot: Pick<GraphSnapshot, "records" | "links">) {
    const records = snapshot.records.filter(isLive), links = snapshot.links.filter((row) => !row.deleted);
    const journalEntries: JournalEntry[] = [], placeVisits: PlaceVisit[] = [], inboxItems: InboxItem[] = [];
    for (const row of records) {
        const base = { revision: row.revision, createdAt: iso(row.createdAt.milliseconds), updatedAt: iso(row.stamp.wall) };
        if (row.inbox) inboxItems.push({ ...base, id: as(row.id), content: row.kind === "note" ? row.data.text || "Attached file" : "name" in row.data && row.data.name ? row.data.name : row.kind,
            kind: row.kind, ...optional("owner", row.owner) });
        if (!row.owner) continue;
        if (row.kind === "note") journalEntries.push({ ...base, id: as(row.id), tripId: as(row.owner), type: row.data.type, content: row.data.text,
            occurredAt: iso(row.data.sessions[0]?.first.milliseconds ?? row.createdAt.milliseconds), sessions: row.data.sessions,
            ...(row.data.pinned ? { pinnedToToday: true } : {}), ...optional("importantUntil", row.data.importantUntil as JournalEntry["importantUntil"]), mentions: links.filter((link) => link.from === row.id && link.role === "mentions").map((link) => link.to) });
        if (row.kind === "moment") {
            const placeId = links.find((link) => link.from === row.id && link.role === "at")?.to;
            if (placeId) placeVisits.push({ ...base, id: as(row.id), tripId: as(row.owner), placeId: as(placeId),
                ...optional("occurredAt", row.data.occurred?.type === "instant" ? iso(row.data.occurred.at.milliseconds) : undefined),
                ...optional("context", row.data.name), ...optional("notes", row.data.notes) });
        }
    }
    return { journalEntries, placeVisits, inboxItems };
}

export function writeMemoryCollection(operation: LibraryWrite, b: LibraryBuilder): boolean {
    if (!(MEMORY_COLLECTIONS as readonly string[]).includes(operation.storeName)) return false;
    const id = recordId(operation.kind === "delete" ? operation.key : "id" in operation.record ? operation.record.id : undefined), old = b.byId.get(id);
    const kind = operation.storeName === "placeVisits" ? "moment" : "note";
    if (old && (operation.storeName === "inboxItems" ? !old.inbox : old.kind !== kind)) throw new ContractError("This record no longer belongs to this view.");
    if (operation.kind === "delete") { if (old) { b.remove.add(id); b.expect.set(id, old.revision); } return true; }
    if (operation.storeName === "inboxItems") {
        const value = operation.record as InboxItem;
        if (old && old.kind !== "note") throw new ContractError("Open this record's editor to change its words.");
        const at = { milliseconds: old ? nowMilliseconds() : instantMilliseconds(value.createdAt), zone: Temporal.Now.timeZoneId() };
        b.save(id, "note", { ...(old?.kind === "note" ? old.data : { type: "note", pinned: false }), text: value.content,
            sessions: writingSessions([...(old?.kind === "note" ? old.data.sessions : []), ...(old?.kind !== "note" || old.data.text !== value.content.trim() ? [{ first: at, last: at }] : [])]) }, value.revision, old?.owner);
        b.markInbox(id, true); return true;
    }
    const value = operation.record as DomainEntityMap["journalEntries"] | DomainEntityMap["placeVisits"], owner = recordId(value.tripId), journey = b.byId.get(owner);
    if (journey?.kind !== "journey") throw new ContractError("The journey no longer exists.");
    if (operation.storeName === "journalEntries") {
        const note = value as JournalEntry;
        const at = { milliseconds: old ? nowMilliseconds() : instantMilliseconds(note.occurredAt), zone: Temporal.Now.timeZoneId() };
        const previous = old?.kind === "note" ? old.data : undefined;
        const sessions = writingSessions([...(previous?.sessions ?? []), ...(!previous || previous.text !== note.content ? [{ first: at, last: at }] : [])]);
        b.save(id, "note", { type: note.type, text: note.content, pinned: !!note.pinnedToToday, ...optional("importantUntil", note.importantUntil), sessions }, note.revision, owner);
    } else {
        const visit = value as PlaceVisit;
        b.save(id, "moment", { ...(old?.kind === "moment" ? old.data : {}), name: visit.context, notes: visit.notes,
            occurred: visit.occurredAt ? { type: "instant", at: { milliseconds: instantMilliseconds(visit.occurredAt), zone: journey.data.zone } } : old?.kind === "moment" && old.data.occurred?.type === "day" ? old.data.occurred : undefined }, visit.revision, owner);
        b.relationship(id, "at", [visit.placeId]);
    }
    return true;
}

import { detachGraphAction } from "../domain/graph/actions";
import { checkMomentIdentity } from "../domain/graph/moments";
import type { AppDatabase } from "./database";
import { ContractError } from "../domain/graph/codec";
import { recordId, uuid7, type UUID } from "../domain/graph/identity";
import type { Revision } from "../domain/graph/clocks";
import { isLive } from "../domain/graph/persistence";
import { momentData, noteData, writingSessions, type MomentData, type WritingSession } from "../domain/graph/temporal-payloads";
import type { Role } from "../domain/graph/schema";
import { nowMilliseconds } from "../domain/graph/record-values";

export interface MemoryEdit {
    readonly id?: string; readonly revision?: Revision; readonly inbox?: boolean; readonly owner?: string | null;
    /** Omitted roles retain their links. An empty list explicitly clears one role. */
    readonly links?: Partial<Record<Role, readonly string[]>>;
}
export interface NoteEdit extends MemoryEdit {
    readonly text: string; readonly type?: ReturnType<typeof noteData>["type"];
    readonly pinned?: boolean; readonly importantUntil?: string | null;
    /** A writing observation, never a named-place or continuous-stay inference. */
    readonly writing?: WritingSession;
}

/** Full note/moment commands, including unowned memories used by Everyday. */
export class MemoryRepository {
    constructor(private readonly database: AppDatabase) {}
    async saveNote(input: NoteEdit) { const checked = detachGraphAction(input) as NoteEdit; return this.save("note", checked, checked); }
    async saveMoment(data: MomentData, input: MemoryEdit = {}) { return this.save("moment", momentData(data), detachGraphAction(input) as MemoryEdit); }
    private async save(kind: "note" | "moment", data: NoteEdit | MomentData, input: MemoryEdit) {
        const id = input.id ? recordId(input.id) : uuid7();
        if (kind === "moment") await checkMomentIdentity({ id, data });
        const result = await this.database.graph.editFeatures((snapshot) => {
            const old = snapshot.records.find((row) => row.id === id && isLive(row));
            if (old && (!isLive(old) || old.kind !== kind)) throw new ContractError("This memory changed kind.");
            let payload: object;
            if (kind === "note") {
                const note = data as NoteEdit, previous = old && isLive(old) && old.kind === "note" ? old.data : undefined;
                const now = { milliseconds: nowMilliseconds(), zone: Temporal.Now.timeZoneId() };
                const wrote = !previous || previous.text !== note.text.trim();
                payload = noteData({ type: note.type ?? previous?.type ?? "note", text: note.text, pinned: note.pinned ?? previous?.pinned ?? false,
                    importantUntil: note.importantUntil === null ? undefined : note.importantUntil ?? previous?.importantUntil,
                    sessions: writingSessions([...(previous?.sessions ?? []), ...(wrote ? [note.writing ?? { first: now, last: now }] : [])]) });
            } else payload = momentData(data);
            const owner = input.owner === undefined && old && isLive(old) ? old.owner : input.owner;
            if (kind === "note" && (payload as ReturnType<typeof noteData>).type === "final-reflection" && owner && snapshot.records.some((row) => isLive(row) && row.id !== id && row.kind === "note" && row.owner === owner && row.data.type === "final-reflection")) throw new ContractError("This journey already has a final reflection. Reopen it before saving.");
            const putLinks = Object.entries(input.links ?? {}).flatMap(([role, ids]) => ids.map((to) => ({ from: id, role, to: recordId(to) })));
            const removeLinks = snapshot.links.filter((link) => !link.deleted && link.from === id && input.links?.[link.role] !== undefined && !input.links[link.role]!.includes(link.to)).map(({ from, role, to }) => ({ from, role, to }));
            return { action: { expect: [{ id, revision: input.revision ?? null }], put: [{ id, kind, data: payload, inbox: input.inbox ?? (old && isLive(old) ? old.inbox : false), ...(owner ? { owner: recordId(owner) } : {}) }], putLinks, removeLinks }, writes: [] };
        });
        return { record: result.snapshot.records.find((row) => row.id === id && isLive(row))!, eventId: result.event?.id };
    }
    undo(id: UUID) { return this.database.graph.undo(id); }
}

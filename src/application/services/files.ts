import type { AppDatabase } from "../../data/database";
import { readVerified, thumbnail, writeVerified, type FileStorage } from "../../data/files";
import { processFile } from "../../data/file-processing";
import { withRecoveryLock } from "../../data/recovery-lock";
import { fileData, retainedFiles } from "../../domain/graph/files";
import { graphSnapshot, isLive, type GraphSnapshot } from "../../domain/graph/persistence";
import { recordId, uuid7 } from "../../domain/graph/identity";
import type { Revision } from "../../domain/graph/clocks";
import type { RecordOf } from "../../domain/graph/records";
import { ContractError } from "../../domain/graph/codec";

export class FileService {
    constructor(private readonly database: AppDatabase, private readonly storage: FileStorage, private readonly snapshots: () => Promise<readonly GraphSnapshot[]>) {}
    available() { return this.storage.available(); }
    async list(owner?: string): Promise<readonly RecordOf<"file">[]> {
        const rows = owner ? await this.database.graph.owned(recordId(owner), "file") : await this.database.graph.byKind("file");
        return rows.filter((row): row is RecordOf<"file"> => row.kind === "file");
    }
    async add(file: Blob, name: string, owner?: string, signal?: AbortSignal) {
        if (!this.available()) throw new Error("To keep files, open Ayana from localhost or its website, with browser storage enabled.");
        return withRecoveryLock(async () => {
            const base = await this.database.graph.snapshot(), parent = owner ? base.records.filter(isLive).find((row) => row.id === owner) : undefined;
            if (owner && (!parent || parent.kind === "file")) throw new ContractError("Choose an existing record for this file.");
            const prepared = await processFile(file, "prepare", signal); signal?.throwIfAborted();
            const id = uuid7(), data = fileData({ name: name.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0,160) || "Attachment", type: prepared.blob.type, size: prepared.blob.size, hash: prepared.hash,
                ...(prepared.width ? { width: prepared.width, height: prepared.height } : {}) });
            const verified = await writeVerified(this.storage, { id, data }, prepared.blob); signal?.throwIfAborted();
            const result = await this.database.graph.commit({ expect: [{ id, revision: null }, ...(parent ? [{ id: parent.id, revision: parent.revision }] : [])], put: [{ id, kind: "file", data, inbox: !owner, ...(owner ? { owner } : {}) }] }, verified);
            return { record: result.snapshot.records.filter(isLive).find((row) => row.id === id) as RecordOf<"file">, undo: result.event?.id };
        });
    }
    /** A loose/journey file can become a file-only note without duplicating its bytes. */
    async makeNote(id: string, revision: Revision) {
        const result = await this.database.graph.editFeatures((snapshot) => {
            const rows = snapshot.records.filter(isLive), file = rows.find((row) => row.id === id);
            if (!file || file.kind !== "file") throw new ContractError("This file is no longer here.");
            const owner = file.owner ? rows.find((row) => row.id === file.owner) : undefined;
            if (owner && owner.kind !== "journey") throw new ContractError("This file already belongs to another record.");
            const note = uuid7();
            return { writes: [], action: { expect: [{ id, revision }, { id: note, revision: null }], put: [
                { id: note, kind: "note", inbox: file.inbox, ...(file.owner ? { owner: file.owner } : {}), data: { type: "note", text: "", pinned: false, sessions: [] } },
                { id, kind: "file", owner: note, inbox: false, data: file.data },
            ] } };
        });
        return result.event?.id;
    }
    async targets() {
        return (await this.database.graph.snapshot()).records.filter(isLive).map((row) => ({ id: row.id, kind: row.kind, name: "name" in row.data && row.data.name ? row.data.name : row.kind === "note" ? row.data.text.slice(0,80) || "Note" : row.kind }));
    }
    async showing(id: string) { return (await this.database.graph.related(recordId(id))).outgoing.filter((link) => link.role === "shows").map((link) => link.to); }
    async open(id: string): Promise<{ record: RecordOf<"file">; blob: Blob }> {
        return withRecoveryLock(async () => {
            const row = (await this.list()).find((row) => row.id === id);
            if (!row) throw new Error("This file is no longer here.");
            const blob = await readVerified(this.storage, row);
            // A viewer/download owns an independent snapshot, not a live OPFS handle.
            return { record: row, blob: new Blob([await blob.arrayBuffer()], { type: row.data.type }) };
        });
    }
    async thumbnail(id: string) {
        return withRecoveryLock(async () => { const row = (await this.list()).find((row) => row.id === id); return row ? thumbnail(this.storage, row) : undefined; });
    }
    async remove(id: string, revision: Revision) { return (await this.database.graph.commit({ expect: [{ id, revision }], remove: [id] })).event?.id; }
    async undo(id: string) { await this.database.graph.undo(recordId(id)); }
    async describe(id: string, revision: Revision, name: string, shows: readonly string[]) {
        const row = (await this.list()).find((row) => row.id === id);
        if (!row) throw new Error("This file is no longer here.");
        const related = await this.database.graph.related(row.id);
        return this.database.graph.commit({ expect: [{ id, revision }], put: [{ id, kind: "file", ...(row.owner ? { owner: row.owner } : {}), inbox: row.inbox, data: { ...row.data, name } }],
            removeLinks: related.outgoing.filter((link) => link.role === "shows").map(({ from, role, to }) => ({ from, role, to })), putLinks: shows.map((to) => ({ from: id, role: "shows", to })) });
    }
    /** Logical deletion never removes bytes. A complete retention scan is required before any physical removal. */
    async sweep(): Promise<{ removed: number; retained: number }> {
        if (!this.available()) return { removed: 0, retained: 0 };
        return withRecoveryLock(async () => {
            const originals = await this.storage.keys(), thumbnails = await this.storage.keys(true);
            if (!originals.length && !thumbnails.length) return { removed: 0, retained: 0 };
            const snapshots = [await this.database.graph.snapshot(), ...await this.snapshots()];
            const retained = new Set(snapshots.flatMap((snapshot) => retainedFiles(graphSnapshot(snapshot)).map((row) => row.id)));
            let removed = 0;
            for (const cache of [false, true]) for (const id of cache ? thumbnails : originals) {
                if (!retained.has(recordId(id))) { await this.storage.remove(id, cache); if (!cache) removed++; await new Promise<void>((resolve) => setTimeout(resolve, 0)); }
            }
            return { removed, retained: retained.size };
        });
    }
}

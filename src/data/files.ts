import { STORAGE } from "../domain/storage";
import { recordId } from "../domain/graph/identity";
import type { RecordOf } from "../domain/graph/records";
import { processFile } from "./file-processing";
import { identifyFile } from "./file-types";
import { hashBlob } from "./file-hash.js";
import { fileContent } from "../domain/graph/files";
declare const verifiedFile: unique symbol;
export type VerifiedFile = { readonly [verifiedFile]: true };
const publications = new WeakMap<VerifiedFile, { id: string; content: string }>();
export function verifiedPublication(proof: VerifiedFile | undefined, row: RecordOf<"file">): boolean {
    const value = proof && publications.get(proof); return !!value && value.id === row.id && value.content === fileContent(row);
}

export interface FileStorage {
    available(): boolean;
    read(id: string, thumbnail?: boolean): Promise<Blob | undefined>;
    write(id: string, blob: Blob, thumbnail?: boolean): Promise<void>;
    keys(thumbnail?: boolean): Promise<readonly string[]>;
    remove(id: string, thumbnail?: boolean): Promise<void>;
}
/** Study Director's OPFS-first publication protocol, adapted to graph UUIDs and Ayana's lifetime lock. */
export class OpfsFileStorage implements FileStorage {
    available() { return typeof location !== "undefined" && location.protocol !== "file:" && typeof navigator.storage?.getDirectory === "function" && !!navigator.locks; }
    private async directory(thumbnail = false) {
        if (!this.available()) throw new Error("To keep files, open Ayana from localhost or its website, with browser storage enabled.");
        return (await navigator.storage.getDirectory()).getDirectoryHandle(thumbnail ? STORAGE.files.thumbnails : STORAGE.files.originals, { create: true });
    }
    async read(id: string, thumbnail = false): Promise<Blob | undefined> {
        recordId(id);
        try { return await (await (await this.directory(thumbnail)).getFileHandle(id)).getFile(); }
        catch (error) { if (error instanceof DOMException && error.name === "NotFoundError") return undefined; throw error; }
    }
    async write(id: string, blob: Blob, thumbnail = false): Promise<void> {
        recordId(id);
        const handle = await (await this.directory(thumbnail)).getFileHandle(id, { create: true });
        const writer = await handle.createWritable();
        try {
            for (let offset = 0; offset < blob.size; offset += 1024 ** 2) await writer.write(await blob.slice(offset, offset + 1024 ** 2).arrayBuffer());
            await writer.close();
        } catch (error) { await writer.abort().catch(() => undefined); throw error; }
    }
    async keys(thumbnail = false): Promise<string[]> {
        const directory = await this.directory(thumbnail) as FileSystemDirectoryHandle & { entries(): AsyncIterable<[string, FileSystemHandle]> };
        const ids: string[] = [];
        for await (const [name, handle] of directory.entries()) if (handle.kind === "file") {
            try { recordId(name); ids.push(name); } catch { /* Unknown paths are never ours to remove. */ }
        }
        return ids;
    }
    async remove(id: string, thumbnail = false) {
        recordId(id);
        try { await (await this.directory(thumbnail)).removeEntry(id); }
        catch (error) { if (!(error instanceof DOMException) || error.name !== "NotFoundError") throw error; }
    }
}

export async function verifyFile(row: Pick<RecordOf<"file">, "id" | "data">, blob: Blob): Promise<void> {
    const type = await identifyFile(blob).catch(() => undefined);
    if (blob.size !== row.data.size || type !== row.data.type || await hashBlob(blob) !== row.data.hash) throw new Error(`“${row.data.name}” is damaged. Restore it from a backup.`);
}
export async function readVerified(storage: FileStorage, row: Pick<RecordOf<"file">, "id" | "data">): Promise<Blob> {
    const blob = await storage.read(row.id);
    if (!blob) throw new Error(`“${row.data.name}” is missing. Restore it from a backup.`);
    await verifyFile(row, blob);
    return blob.slice(0, blob.size, row.data.type);
}
export async function writeVerified(storage: FileStorage, row: Pick<RecordOf<"file">, "id" | "data">, blob: Blob): Promise<VerifiedFile> {
    await verifyFile(row, blob);
    const old = await storage.read(row.id);
    if (old) {
        try { await verifyFile(row, old); return publication(row); }
        catch { /* A verified backup can repair damaged bytes under the lifetime lock. */ }
    }
    await storage.write(row.id, blob);
    await readVerified(storage, row);
    return publication(row);
}
function publication(row: Pick<RecordOf<"file">, "id" | "data">): VerifiedFile {
    const proof = Object.freeze({}) as VerifiedFile;
    publications.set(proof, { id: row.id, content: JSON.stringify([row.data.type, row.data.size, row.data.hash, row.data.width, row.data.height]) });
    return proof;
}
export async function thumbnail(storage: FileStorage, row: Pick<RecordOf<"file">, "id" | "data">): Promise<Blob | undefined> {
    if (!row.data.type.startsWith("image/")) return undefined;
    const cached = await storage.read(row.id, true);
    if (cached?.size) {
        try { const image = await createImageBitmap(cached); image.close(); return cached.slice(0,cached.size,"image/webp"); } catch { /* Derived bytes can be rebuilt. */ }
    }
    const prepared = await processFile(await readVerified(storage, row), "thumbnail");
    await storage.write(row.id, prepared.blob, true); return prepared.blob;
}

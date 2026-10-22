import { FILE_LIMITS, retainedFiles } from "../domain/graph/files";
import { validateBackup, type BackupEnvelope } from "./backup";
import { readVerified, verifyFile, type FileStorage } from "./files";
import { processFile } from "./file-processing";
/** Framing adapted from Study Director attachments.js (53e5bf1): magic, length, SHA-256 manifest, raw byte parts. */
const MAGIC = new TextEncoder().encode("AYAF01\r\n"), HEADER = 44;
export interface FileArchive { readonly backup: BackupEnvelope; readonly contents: ReadonlyMap<string, Blob> }
export async function makeArchive(backup: BackupEnvelope, storage: FileStorage): Promise<Blob> {
    const rows = retainedFiles(backup.graph), bytes = new TextEncoder().encode(JSON.stringify(backup));
    const total = HEADER + bytes.length + rows.reduce((sum, row) => sum + row.data.size, 0);
    if (bytes.length > FILE_LIMITS.manifest || total > FILE_LIMITS.archive) throw new Error("This backup exceeds the 512 MiB archive limit.");
    const header = new Uint8Array(HEADER); header.set(MAGIC); new DataView(header.buffer).setUint32(8, bytes.length, true);
    header.set(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), 12);
    const parts: BlobPart[] = [header, bytes];
    // Detach OPFS snapshots before releasing the lifetime lock; subsequent cleanup cannot break a download.
    for (const row of rows) parts.push(await (await readVerified(storage, row)).arrayBuffer());
    return new Blob(parts, { type: "application/octet-stream" });
}
export async function inspectArchive(file: Blob): Promise<FileArchive> {
    if (file.size < HEADER || file.size > FILE_LIMITS.archive) throw new Error("Choose an Ayana backup up to 512 MiB.");
    const header = new Uint8Array(await file.slice(0, HEADER).arrayBuffer());
    if (MAGIC.some((value, index) => header[index] !== value)) throw new Error("This is not an Ayana file backup.");
    const length = new DataView(header.buffer).getUint32(8, true);
    if (!length || length > FILE_LIMITS.manifest || HEADER + length > file.size) throw new Error("The backup manifest is incomplete.");
    const bytes = await file.slice(HEADER, HEADER + length).arrayBuffer();
    const checksum = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    if (checksum.some((value, index) => header[12 + index] !== value)) throw new Error("The backup manifest failed verification.");
    const backup = validateBackup(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)));
    const contents = new Map<string, Blob>(); let offset = HEADER + length;
    for (const row of retainedFiles(backup.graph)) {
        const blob = file.slice(offset, offset + row.data.size, row.data.type); offset += row.data.size;
        await verifyFile(row, blob); contents.set(row.id, blob);
        if (row.data.type.startsWith("image/")) {
            const image = await processFile(blob, "prepare");
            if (image.width !== row.data.width || image.height !== row.data.height || image.hash !== row.data.hash) throw new Error("An archived image disagrees with its dimensions or normalization limits.");
        }
    }
    if (offset !== file.size) throw new Error("The backup is truncated or has unexpected bytes.");
    return { backup, contents };
}

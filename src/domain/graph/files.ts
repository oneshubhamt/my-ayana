import { ContractError, integer, member, object, optional, text } from "./codec";
import { isChange, isLive, type GraphSnapshot } from "./persistence";
import type { RecordOf } from "./records";

export const FILE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif", "application/pdf", "audio/mpeg", "audio/wav", "audio/ogg", "audio/flac", "audio/mp4", "audio/webm"] as const;
export const FILE_LIMITS = Object.freeze({ image: 12 * 1024 ** 2, other: 64 * 1024 ** 2, side: 4096, pixels: 12_000_000, archive: 512 * 1024 ** 2, manifest: 64 * 1024 ** 2 });
export type FileType = typeof FILE_TYPES[number];
export const fileLimit = (type: string) => type.startsWith("image/") ? FILE_LIMITS.image : FILE_LIMITS.other;
export function fileData(value: unknown) {
    const fields = object(value, ["name", "type", "size", "hash", "width", "height"]);
    const type = member(fields["type"], FILE_TYPES, "file type"), name = text(fields["name"], "file name", 160), hash = text(fields["hash"], "file checksum", 64);
    if (/[\u0000-\u001f\u007f]/.test(name) || !/^[a-f0-9]{64}$/.test(hash)) throw new ContractError("Invalid file name or checksum.");
    const size = integer(fields["size"], "file bytes", 1);
    if (size > fileLimit(type)) throw new ContractError("This file exceeds its size limit.");
    const width = optional("width", fields["width"], (value) => integer(value, "image width", 1));
    const height = optional("height", fields["height"], (value) => integer(value, "image height", 1));
    if ((width.width ?? 0) > FILE_LIMITS.side || (height.height ?? 0) > FILE_LIMITS.side) throw new ContractError("This image exceeds its dimension limit.");
    if (type.startsWith("image/") ? !width.width || !height.height || width.width * height.height > FILE_LIMITS.pixels : width.width || height.height) throw new ContractError("Invalid image dimensions.");
    return Object.freeze({ name, type, size, hash, ...width, ...height });
}
export const fileContent = (row: RecordOf<"file">) => JSON.stringify([row.data.type, row.data.size, row.data.hash, row.data.width, row.data.height]);
/** Undo history is a durable reference too. Fail closed if one identity describes different bytes. */
export function retainedFiles(snapshot: GraphSnapshot): readonly RecordOf<"file">[] {
    const files = new Map<string, RecordOf<"file">>();
    const add = (row: GraphSnapshot["records"][number] | undefined | null) => {
        if (!row || !isLive(row) || row.kind !== "file") return;
        const prior = files.get(row.id);
        if (prior && fileContent(prior) !== fileContent(row)) throw new ContractError("A file identity cannot name different content.");
        files.set(row.id, row);
    };
    for (const event of snapshot.events) if (isChange(event)) for (const delta of event.records) { add(delta.before); add(delta.after); }
    for (const event of snapshot.events) if ("type" in event && event.type === "history") for (const row of event.records) { add(row.first); add(row.latest); }
    snapshot.records.forEach(add);
    return [...files.values()].sort((a, b) => a.id.localeCompare(b.id));
}

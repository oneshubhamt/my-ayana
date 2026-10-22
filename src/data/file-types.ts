import { ContractError } from "../domain/graph/codec";
import { fileLimit, type FileType } from "../domain/graph/files";

/** Signature detection adapted from Study Director attachments.js (53e5bf1); never trust a suffix or declared MIME. */
export async function identifyFile(file: Blob): Promise<FileType> {
    const bytes = new Uint8Array(await file.slice(0,4096).arrayBuffer());
    const at = (value: string, offset = 0) => [...value].every((char, index) => bytes[offset + index] === char.charCodeAt(0));
    let type: FileType | undefined;
    if (at("%PDF-")) type = "application/pdf";
    else if (at("\x89PNG\r\n\x1a\n")) type = "image/png";
    else if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) type = "image/jpeg";
    else if (at("GIF87a") || at("GIF89a")) type = "image/gif";
    else if (at("RIFF") && at("WEBP", 8)) type = "image/webp";
    else if (at("RIFF") && at("WAVE", 8)) type = "audio/wav";
    else if (at("fLaC")) type = "audio/flac";
    else if (at("OggS") && (new TextDecoder().decode(bytes).includes("OpusHead") || new TextDecoder().decode(bytes).includes("vorbis"))) type = "audio/ogg";
    else if (at("ID3") || bytes[0] === 255 && bytes[1] !== undefined && (bytes[1] & 0xe6) === 0xe2) type = "audio/mpeg";
    else if (at("ftyp", 4)) {
        const brands = new TextDecoder().decode(bytes.slice(8,64));
        if (/avif|avis/.test(brands)) type = "image/avif";
        else if (/heic|heix|hevc|hevx|mif1/.test(brands)) throw new ContractError("Save this HEIC photo as JPEG or PNG, then add it again.");
        else if (/M4A |M4B |F4A /.test(brands)) type = "audio/mp4";
    } else if (at("\x1a\x45\xdf\xa3") && new TextDecoder().decode(bytes).includes("webm")) type = "audio/webm";
    if (!type) throw new ContractError("Choose a JPEG, PNG, WebP, AVIF, GIF, PDF, MP3, WAV, Ogg, FLAC, M4A or WebM audio file.");
    if (!file.size || file.size > fileLimit(type)) throw new ContractError("Images can be up to 12 MiB; PDFs and audio up to 64 MiB.");
    return type;
}

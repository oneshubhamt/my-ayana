import { hashBlob } from "./file-hash.js";
import { identifyFile } from "./file-types";
export interface PreparedFile { readonly blob: Blob; readonly hash: string; readonly width?: number; readonly height?: number }
/** No permanent worker or queue. Cancellation/timeout terminates this operation and releases its memory. */
export async function processFile(blob: Blob, operation: "prepare" | "thumbnail" | "hash", signal?: AbortSignal): Promise<PreparedFile> {
    signal?.throwIfAborted();
    if (typeof Worker === "undefined") {
        const type = await identifyFile(blob);
        if (type.startsWith("image/") && operation !== "hash") throw new Error("This browser cannot prepare images. Try a browser with image worker support.");
        return { blob: blob.slice(0, blob.size, type), hash: await hashBlob(blob) };
    }
    return new Promise((resolve, reject) => {
        const worker = new Worker(new URL("file-worker.js", document.baseURI));
        const finish = (result?: PreparedFile, error?: unknown) => { clearTimeout(timer); signal?.removeEventListener("abort", abort); worker.terminate(); if (error) reject(error); else resolve(result!); };
        const abort = () => finish(undefined, new DOMException("File preparation cancelled.", "AbortError"));
        const timer = setTimeout(() => finish(undefined, new Error("File preparation timed out. Please try again.")), 120_000);
        signal?.addEventListener("abort", abort, { once: true });
        worker.onmessage = ({ data }: MessageEvent<{ error?: string; result?: PreparedFile }>) => data.error ? finish(undefined, new Error(data.error)) : finish(data.result);
        worker.onerror = (event) => { event.preventDefault(); finish(undefined, new Error("File processing failed. Please try again.")); };
        worker.onmessageerror = () => finish(undefined, new Error("The file worker returned unreadable data."));
        try { worker.postMessage({ blob, operation }); if (signal?.aborted) abort(); } catch (error) { finish(undefined, error); }
    });
}

import { prepareImage } from "./file-images";
import { hashBlob } from "./file-hash.js";
import { identifyFile } from "./file-types";
const worker = self as unknown as { onmessage: ((event: MessageEvent) => void) | null; postMessage: (value: unknown) => void };
worker.onmessage = (event) => {
    const { blob, operation } = event.data as { blob: Blob; operation: "prepare" | "thumbnail" | "hash" };
    void (async () => {
        if (operation === "hash") return { blob, hash: await hashBlob(blob) };
        const type = await identifyFile(blob), typed = blob.slice(0, blob.size, type);
        const image = type.startsWith("image/") ? await prepareImage(typed, operation === "thumbnail") : { blob: typed };
        return { ...image, hash: await hashBlob(image.blob) };
    })().then((result) => worker.postMessage({ result }), (error: unknown) => worker.postMessage({ error: error instanceof Error ? error.message : "File processing failed." }));
};

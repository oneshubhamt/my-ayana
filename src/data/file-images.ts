import { FILE_LIMITS } from "../domain/graph/files";

/** Adapted from Study Director rich-text/image-processing.ts at 53e5bf1. Runs in a short-lived worker. */
export async function prepareImage(file: Blob, thumbnail = false): Promise<{ blob: Blob; width: number; height: number }> {
    const source = await createImageBitmap(file);
    let canvas: OffscreenCanvas | undefined;
    try {
        const { width, height } = source;
        if (!width || !height) throw new Error("This image has no dimensions.");
        const side = thumbnail ? 384 : FILE_LIMITS.side;
        const scale = Math.min(1, side / width, side / height, Math.sqrt(FILE_LIMITS.pixels / (width * height)));
        if (scale >= 1 && !thumbnail) return { blob: file, width, height };
        if (file.type === "image/gif" && !thumbnail) throw new Error("This GIF is too large. Save a smaller GIF or a still image.");
        const nextWidth = Math.max(1, Math.floor(width * scale)), nextHeight = Math.max(1, Math.floor(height * scale));
        canvas = new OffscreenCanvas(nextWidth, nextHeight);
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Image resizing is unavailable.");
        context.imageSmoothingQuality = "high"; context.drawImage(source, 0, 0, nextWidth, nextHeight);
        const blob = await canvas.convertToBlob({ type: "image/webp", quality: thumbnail ? 0.8 : 0.92 });
        if (!blob.size || blob.size > FILE_LIMITS.image) throw new Error("The resized image is too large.");
        return { blob, width: nextWidth, height: nextHeight };
    } finally { source.close(); if (canvas) { canvas.width = 1; canvas.height = 1; } }
}

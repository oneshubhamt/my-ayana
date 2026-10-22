import type { ScreenContext } from "../contracts";
import { html, errorMessage, formValue } from "../dom";
import { openSheet, confirmSheet, toast } from "../ui";
import type { RecordOf } from "../../domain/graph/records";

const size = (bytes: number) => bytes < 1024 ** 2 ? `${Math.ceil(bytes / 1024)} KiB` : `${(bytes / 1024 ** 2).toFixed(1)} MiB`;
const accept = "image/jpeg,image/png,image/webp,image/avif,image/gif,application/pdf,audio/mpeg,audio/wav,audio/ogg,audio/flac,audio/mp4,audio/webm,.m4a,.opus";
export async function openFiles(context: ScreenContext, owner?: string, title = "Files"): Promise<void> {
    const service = context.deps.files;
    let rows = await service.list(owner), busy = false, closed = false;
    const abort = new AbortController(), urls = new Map<string, string>();
    const body = (error = "") => html`<div class="form" data-files>
        <p class="muted">Photos, PDFs and audio${owner ? ` for ${title}` : ". New files wait in the inbox"}.</p>
        ${service.available() ? html`<label class="btn btn--primary">${busy ? "Keeping file…" : "Add a file"}<input class="visually-hidden" type="file" accept="${accept}" data-add-file ${busy ? "disabled" : ""}></label>
        <p class="muted small">Images up to 12 MiB. PDFs and audio up to 64 MiB.</p>` : html`<p class="notice">To keep files, open Ayana from localhost or its website, with browser storage enabled.</p>`}
        <p class="form__error" role="alert">${error}</p>
        ${rows.length ? html`<ul class="cards-list">${rows.map((row) => html`<li><button class="person-row" type="button" data-act="open-file" data-id="${row.id}">
            ${urls.has(row.id) ? html`<img class="file-thumbnail" src="${urls.get(row.id)}" alt="">` : ""}
            <span class="person-row__text"><strong>${row.data.name}</strong><small>${row.data.type.startsWith("audio/") ? "Audio" : row.data.type === "application/pdf" ? "PDF" : "Image"} · ${size(row.data.size)}</small></span></button></li>`)}</ul>` : html`<p class="muted">Nothing attached yet.</p>`}
        <button class="btn btn--quiet" type="button" data-act="tidy-files" ${busy ? "disabled" : ""}>Clean unused file storage</button>
    </div>`;
    const refresh = async () => { rows = await service.list(owner); if (!closed) sheet.update(body()); };
    const sheet = openSheet({ title, body: body(), onClose: () => { closed = true; abort.abort(); for (const url of urls.values()) URL.revokeObjectURL(url); },
        onAction: async (action) => {
            if (busy) return false;
            try {
                if (action.dataset.act === "open-file") { const row = rows.find((row) => row.id === action.dataset.id); if (row) await previewFile(context, row, refresh); }
                if (action.dataset.act === "tidy-files") { const result = await service.sweep(); toast(result.removed ? `Removed ${result.removed} unused files` : "File storage is tidy"); }
            } catch (error) { if (!closed) sheet.update(body(errorMessage(error))); }
            return false;
        } });
    sheet.element.addEventListener("change", (event) => {
        const input = event.target;
        if (!(input instanceof HTMLInputElement) || !input.hasAttribute("data-add-file") || !input.files?.[0] || busy) return;
        const file = input.files[0]; busy = true; sheet.update(body());
        void service.add(file, file.name, owner, abort.signal).then(async (result) => {
            context.changed(); busy = false; await refresh();
            if (!closed) toast("File kept", result.undo ? { label: "Undo", run: async () => { await service.undo(result.undo!); context.changed(); await refresh(); } } : undefined, "good");
        }).catch((error: unknown) => { busy = false; if (!closed) sheet.update(body(errorMessage(error))); });
    });
    for (const row of rows.filter((row) => row.data.type.startsWith("image/")).slice(0,24)) {
        if (closed) break;
        try { const blob = await service.thumbnail(row.id); if (blob && !closed) urls.set(row.id, URL.createObjectURL(blob)); } catch { /* Opening a file reports its missing/damaged bytes. */ }
    }
    if (!closed && !busy) sheet.update(body());
}
async function previewFile(context: ScreenContext, row: RecordOf<"file">, refresh: () => Promise<void>) {
    let url: string | undefined, failure = "";
    const targets = await context.deps.files.targets();
    const canMakeNote = !row.owner || targets.some((target) => target.id === row.owner && target.kind === "journey");
    try { url = URL.createObjectURL((await context.deps.files.open(row.id)).blob); }
    catch (error) { failure = errorMessage(error); }
    const sheet = openSheet({ title: row.data.name, body: html`<div class="form">
        ${failure ? html`<p class="notice" role="alert">${failure}</p>` : row.data.type.startsWith("image/") ? html`<img class="file-preview" src="${url}" alt="${row.data.name}">`
            : row.data.type.startsWith("audio/") ? html`<audio class="file-preview" src="${url}" controls preload="metadata" aria-label="${row.data.name}"></audio><p class="muted small" data-audio-status>If this browser cannot play it, download it to use another player.</p>`
                : html`<a class="btn btn--primary" href="${url}" target="_blank" rel="noopener">Open PDF</a><p class="muted small">Opens with your browser's PDF viewer.</p>`}
        <button class="btn btn--quiet" type="button" data-act="download-file" ${failure ? "disabled" : ""}>Download</button>
        <button class="btn btn--quiet" type="button" data-act="file-details">Name & what it shows</button>
        ${canMakeNote ? html`<button class="btn btn--quiet" type="button" data-act="file-note">Keep as a note</button>` : ""}
        <button class="btn btn--quiet btn--danger-text" type="button" data-act="remove-file">Remove file</button>
    </div>`, onClose: () => { const audio = sheet.element.querySelector("audio"); audio?.pause(); if (url) URL.revokeObjectURL(url); },
        onAction: async (action) => {
            try {
                if (action.dataset.act === "download-file") { const { blob } = await context.deps.files.open(row.id); await context.deps.backupDestination.write({ filename: row.data.name, mediaType: row.data.type, content: blob }); }
                if (action.dataset.act === "file-details") {
                    const shows = await context.deps.files.showing(row.id);
                    openSheet({ title: "File details", body: html`<form class="form"><label class="field"><span class="field__label">Name</span><input name="name" maxlength="160" value="${row.data.name}" required></label>
                        <label class="field"><span class="field__label">What it shows (optional)</span><select name="shows" multiple size="6">${targets.filter((target) => target.id !== row.id).map((target) => html`<option value="${target.id}" ${shows.some((id) => id === target.id) ? "selected" : ""}>${target.name} · ${target.kind}</option>`)}</select></label>
                        <p class="form__error" role="alert"></p><button class="btn btn--primary" type="submit">Save details</button></form>`, onSubmit: async (form, details) => {
                            try { const selected = form.querySelector<HTMLSelectElement>("[name=shows]")!; await context.deps.files.describe(row.id, row.revision, formValue(form,"name"), [...selected.selectedOptions].map((option) => option.value)); context.changed(); await refresh(); sheet.close(); return true; }
                            catch (error) { details.element.querySelector("[role=alert]")!.textContent = errorMessage(error); return false; }
                        } });
                }
                if (action.dataset.act === "file-note") {
                    const undo = await context.deps.files.makeNote(row.id, row.revision); context.changed(); await refresh();
                    toast("Kept as a note", undo ? { label: "Undo", run: async () => { await context.deps.files.undo(undo); context.changed(); await refresh(); } } : undefined); return true;
                }
                if (action.dataset.act === "remove-file" && await confirmSheet("Remove this file?", "It leaves this record. Undo and retained snapshots can still recover it.", "Remove", true)) {
                    const undo = await context.deps.files.remove(row.id, row.revision); context.changed(); await refresh();
                    toast("File removed", undo ? { label: "Undo", run: async () => { await context.deps.files.undo(undo); context.changed(); await refresh(); } } : undefined); return true;
                }
            } catch (error) { toast(errorMessage(error), undefined, "bad"); }
            return false;
        } });
    sheet.element.querySelector("audio")?.addEventListener("error", () => { const status = sheet.element.querySelector("[data-audio-status]"); if (status) status.textContent = "This browser cannot play this audio. Download it to use another player."; });
}

export async function openFile(context: ScreenContext, id: string, refresh: () => Promise<void>): Promise<void> {
    const row = (await context.deps.files.list()).find((row) => row.id === id);
    if (row) await previewFile(context, row, refresh);
}

import { openFile } from "../views/files-sheet";
import { capturedMoney } from "../../application/money";
import { Temporal, guessDocumentKind, readIntent, type InboxCatalog, type InboxDestination, type InboxOrganizeInput } from "../../application";
import type { HabitCadence, InboxItemId, TripId } from "../../domain";
import type { Screen, ScreenContext } from "../contracts";
import { closestAction, errorMessage, formValue, haptic, html, morph, type SafeHtml } from "../dom";
import { ago } from "../format";
import { icon } from "../icons";
import { emptyNote, openSheet, toast } from "../ui";

const DESTINATIONS: ReadonlyArray<{ readonly value: InboxDestination; readonly label: string }> = [
    { value: "keep", label: "Keep as it is" },
    { value: "packing", label: "Pack" },
    { value: "task", label: "To do" },
    { value: "preparation", label: "Before you go" },
    { value: "itinerary", label: "Plan" },
    { value: "expense", label: "Spend" },
    { value: "note", label: "Note" },
    { value: "goal", label: "Goal" },
    { value: "habit", label: "Habit" },
    { value: "person", label: "Person" },
    { value: "place", label: "Place" },
    { value: "document", label: "Document" },
];

/** Things captured with no journey to go to. Tap one to send it somewhere. */
export class InboxScreen implements Screen {
    private root: HTMLElement | null = null;
    private catalog: InboxCatalog | undefined;

    constructor(private readonly context: ScreenContext) {}

    async mount(root: HTMLElement): Promise<void> {
        this.root = root;
        this.context.setCaptureTarget(undefined);
        root.addEventListener("click", (event) => { void this.onClick(event); });
        await this.refresh();
    }

    async refresh(): Promise<void> {
        this.catalog = await this.context.deps.inbox.catalog();
        this.paint();
    }

    private paint(): void {
        if (!this.root || !this.catalog) return;
        const items = this.catalog.items;
        morph(this.root, html`<div class="page">
            <nav class="topbar"><a class="topbar__back" href="#/">${icon("back")}<span>Home</span></a></nav>
            <header class="page-head">
                <h1 class="page-head__title" tabindex="-1" data-focus-target>Inbox</h1>
                <p class="page-head__lead">Things waiting for a decision. Choose a home and a kind when you are ready.</p>
            </header>
            ${items.length === 0 ? emptyNote("Inbox clear", "Nothing waiting.") : html`<ul class="inbox" role="list">${items.map((item) => html`
                <li class="inbox__row" data-key="${item.id}">
                    <p>${item.content}</p>
                    <small>${ago(item.createdAt)}</small>
                    <div class="inbox__actions">
                        ${item.kind === "file" ? html`<button class="btn btn--quiet btn--small" type="button" data-act="open-file" data-id="${item.id}">Open file</button>` : ""}
                        <button class="btn btn--soft btn--small" type="button" data-act="sort" data-id="${item.id}">Move to…</button>
                        <button class="icon-btn icon-btn--sm" type="button" data-act="delete" data-id="${item.id}" aria-label="Delete">${icon("trash")}</button>
                    </div>
                </li>`)}</ul>`}
        </div>`);
    }

    /** Send an inbox note where it belongs, with a sensible first guess. The text can be tidied on the way. */
    private organize(id: InboxItemId, content: string): void {
        const trips = this.catalog?.trips ?? [];
        const item = this.catalog?.items.find((row) => row.id === id);
        let tripId: string | undefined = item?.owner ?? trips[0]?.id;
        let reviewed: string | undefined;
        const guess = readIntent(content, { now: new Date(), timeZone: trips[0]?.timeZone ?? Temporal.systemTimeZone() });
        let money: ReturnType<typeof capturedMoney> = {};
        try { money = capturedMoney(content, guess?.amount); } catch { /* Ambiguous sums need explicit editor values; other destinations remain available. */ }
        const fromKind: Record<string, InboxDestination> = { thing: "packing", task: "task", event: "itinerary", expense: "expense", note: "note" };
        let destination: InboxDestination = guess?.beforeTrip ? "preparation" : fromKind[guess?.kind ?? "note"] ?? "note";
        if (item?.kind !== "note") destination = "keep";
        let cadence: HabitCadence = "flexible";
        // A document belongs to every journey unless one is chosen.
        let documentTrip: TripId | undefined;
        const body = (message = "") => html`<form class="form">
            <label class="field"><span class="field__label">Note</span><textarea name="content" rows="2" maxlength="1000000" ${destination === "keep" ? "readonly" : "required"}>${content}</textarea></label>
            <fieldset class="choices"><legend class="field__label">What is it</legend>
                ${DESTINATIONS.filter((option) => item?.kind !== "file" || option.value === "keep").map((option) => html`<button class="chip ${destination === option.value ? "is-on" : ""}" type="button" data-act="dest" data-value="${option.value}">${option.label}</button>`)}
            </fieldset>
            ${destination === "document" ? html`<fieldset class="choices choices--scroll"><legend class="field__label">Keep it for</legend>
                <button class="chip ${documentTrip ? "" : "is-on"}" type="button" data-act="doc-trip" data-value="">Every journey</button>
                ${trips.map((trip) => html`<button class="chip ${documentTrip === trip.id ? "is-on" : ""}" type="button" data-act="doc-trip" data-value="${trip.id}">${trip.name}</button>`)}
            </fieldset>
            <div class="field-row">
                <label class="field"><span class="field__label">Number</span><input name="reference" maxlength="180" autocomplete="off"></label>
                <label class="field"><span class="field__label">Link</span><input name="url" type="url" maxlength="1000" placeholder="https://"></label>
            </div>` : html`<fieldset class="choices choices--scroll"><legend class="field__label">Journey</legend>
                <button class="chip ${tripId ? "" : "is-on"}" type="button" data-act="trip" data-value="">Everyday</button>
                ${trips.map((trip) => html`<button class="chip ${tripId === trip.id ? "is-on" : ""}" type="button" data-act="trip" data-value="${trip.id}">${trip.name}</button>`)}
            </fieldset>`}
            ${destination === "itinerary" ? html`<label class="field"><span class="field__label">When</span><input type="datetime-local" name="when" required value="${guess?.when ?? ""}"></label>` : ""}
            ${destination === "expense" ? html`<div class="field-row"><label class="field"><span class="field__label">Amount</span><input name="amount" inputmode="decimal" required value="${money.amount ?? ""}"></label>
                <label class="field"><span class="field__label">Currency (optional)</span><input name="currency" maxlength="3" placeholder="Journey currency" value="${money.currency ?? ""}"></label>
                <label class="field"><span class="field__label">Category</span><input name="category" maxlength="80" value="${guess?.category ?? ""}"></label></div>` : ""}
            ${destination === "habit" ? html`<fieldset class="choices"><legend class="field__label">How often</legend>${(["daily", "weekly", "flexible"] as const).map((value) => html`<button class="chip ${cadence === value ? "is-on" : ""}" type="button" data-act="cadence" data-value="${value}">${value === "flexible" ? "When it fits" : value === "daily" ? "Daily" : "Weekly"}</button>`)}</fieldset>` : ""}
            <p class="form__error" role="alert">${message}</p>
            <div class="sheet__actions"><button class="btn btn--primary" type="submit">Move it</button></div>
        </form>`;
        // Chips repaint the sheet; whatever was typed stays.
        const repaint = (sheet: { element: HTMLElement; update(body: SafeHtml): void }, message = "") => {
            const typed = [...sheet.element.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input[name], textarea[name]")].map((field) => [field.name, field.value] as const);
            sheet.update(body(message));
            for (const [name, value] of typed) {
                const field = sheet.element.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${name}"]`);
                if (field) field.value = value;
            }
        };
        openSheet({
            title: "Move to…",
            body: body(),
            onAction: (action, sheet) => {
                const value = action.dataset.value ?? "";
                if (action.dataset.act === "dest") destination = value as InboxDestination;
                else if (action.dataset.act === "trip") tripId = value || undefined;
                else if (action.dataset.act === "doc-trip") documentTrip = value ? value as TripId : undefined;
                else if (action.dataset.act === "cadence") cadence = value as HabitCadence;
                else return false;
                haptic(4);
                repaint(sheet);
                return false;
            },
            onSubmit: async (form, sheet) => {
                const amount = formValue(form, "amount").trim();
                const text = formValue(form, "content").trim();
                try {
                    const input: InboxOrganizeInput = {
                        content: text, ...(item?.revision ? { revision: item.revision } : {}),
                        destination,
                        ...(destination === "document"
                            ? {
                                documentKind: guessDocumentKind(text),
                                documentScope: documentTrip ? "trip" : "global",
                                ...(documentTrip ? { tripId: documentTrip } : {}),
                                documentReference: formValue(form, "reference"),
                                documentUrl: formValue(form, "url"),
                            }
                            : tripId ? { tripId } : {}),
                        ...(destination === "itinerary" ? { startsAtLocal: formValue(form, "when") } : {}),
                        ...(destination === "expense" && amount ? { amount, ...(formValue(form, "currency").trim() ? { currency: formValue(form, "currency").trim().toUpperCase() } : {}), categoryName: formValue(form, "category") } : {}),
                        ...(destination === "habit" ? { cadence } : {}),
                    };
                    const preview = await this.context.deps.inbox.preview(id, input);
                    if (preview.blocked.length) throw new Error(preview.blocked.join(" "));
                    const signature = JSON.stringify([input, preview.removals]);
                    if (preview.removals.length && reviewed !== signature) {
                        reviewed = signature;
                        repaint(sheet, `Moving this will remove: ${preview.removals.map((row) => row.label).join("; ")}. Press Move it again to confirm.`);
                        return false;
                    }
                    const eventId = await this.context.deps.inbox.organize(id, { ...input, acceptedRemovals: preview.removals.map((row) => row.key) });
                    this.context.changed();
                    await this.refresh();
                    toast(`Moved to ${this.context.deps.inbox.destinationLabel(destination)}`, eventId ? { label: "Undo", run: async () => { await this.context.deps.inbox.undo(eventId); await this.refresh(); } } : undefined, "good");
                    return true;
                }
                catch (error) {
                    repaint(sheet, errorMessage(error));
                    return false;
                }
            },
        });
    }

    private async onClick(event: Event): Promise<void> {
        const action = closestAction(event);
        const item = this.catalog?.items.find((candidate) => candidate.id === (action?.dataset.id as InboxItemId));
        if (!action || !item) return;
        try {
            if (action.dataset.act === "open-file") { await openFile(this.context, item.id, () => this.refresh()); return; }
            if (action.dataset.act === "delete") {
                await this.context.deps.inbox.delete(item.id);
                toast("Deleted", { label: "Undo", run: async () => { await this.context.deps.inbox.restore(item); await this.refresh(); } });
                await this.refresh();
            }
            if (action.dataset.act === "sort") this.organize(item.id, item.content);
        }
        catch (error) {
            toast(errorMessage(error), undefined, "bad");
        }
    }
}

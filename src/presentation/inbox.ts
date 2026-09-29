import type { InboxItemId, TripId } from "../domain";
import type { PresentationContainer } from "./contracts";
import * as Application from "../application";
import { Format } from "./format";
import { Accessibility, escapeHtml } from "./primitives";

export class InboxScreen {
    declare private readonly service: Application.InboxService;
    declare private readonly router: Application.HashRouter;
    declare private container: HTMLElement | null;
    declare private catalog: Application.InboxCatalog | null;
    constructor(service: Application.InboxService, router: Application.HashRouter) {
        this.service = service;
        this.router = router;
        this.container = null;
        this.catalog = null;
    }
    async mount(container: PresentationContainer): Promise<void> {
        const expectedHash = this.router.routeFor("inbox").hash;
        this.container = container;
        container.innerHTML = `<div class="screen" data-screen="inbox-loading"><div class="loading-state" role="status" aria-live="polite">Opening Inbox…</div></div>`;
        try {
            const catalog = await this.service.catalog();
            if (window.location.hash !== expectedHash)
                return;
            this.catalog = catalog;
            container.innerHTML = this.render(catalog);
            this.bind(container);
        }
        catch (error: any) {
            console.error("Inbox failed to load.", error);
            if (window.location.hash === expectedHash) {
                container.innerHTML = `<div class="screen" data-screen="inbox-error"><section class="empty-state tc-card tc-empty-state"><p class="empty-state__label">Inbox is unavailable</p><p>Ayana could not read your captured information from local storage.</p></section></div>`;
            }
        }
    }
    private bind(container: any) {
        const captureForm = container.querySelector("[data-inbox-capture-form]");
        captureForm?.addEventListener("submit", (event: any) => {
            event.preventDefault();
            void this.capture(captureForm);
        });
        container.onclick = (event: any) => {
            const target = event.target;
            if (!(target instanceof Element))
                return;
            const organize: any = target.closest("[data-inbox-organize]");
            if (organize?.dataset.inboxOrganize) {
                this.openOrganizeDialog(organize.dataset.inboxOrganize);
                return;
            }
            const remove: any = target.closest("[data-inbox-delete]");
            if (remove?.dataset.inboxDelete)
                void this.remove(remove.dataset.inboxDelete);
        };
        const dialog = container.querySelector("[data-inbox-dialog]");
        const organizeForm = dialog?.querySelector("[data-inbox-organize-form]");
        organizeForm?.addEventListener("submit", (event: any) => {
            event.preventDefault();
            void this.organize(organizeForm);
        });
        organizeForm?.querySelector("[name='destination']")?.addEventListener("change", () => {
            this.syncOrganizeFields(organizeForm);
        });
        organizeForm?.querySelector("[name='documentScope']")?.addEventListener("change", () => {
            this.syncOrganizeFields(organizeForm);
        });
        dialog?.querySelector("[data-inbox-dialog-close]")?.addEventListener("click", () => dialog.close());
    }
    private render(catalog: any) {
        const count = catalog.items.length;
        return `
<div class="screen inbox-screen" data-screen="inbox" data-inbox-region>
  <header class="screen-header inbox-header">
    <p class="eyebrow">Capture first · organise later</p>
    <h1>Inbox</h1>
    <p>Put travel information here without deciding what it is yet. Move it into its natural home when convenient.</p>
  </header>

  <section class="inbox-capture tc-card" aria-labelledby="inbox-capture-title">
    <div class="inbox-capture__heading"><div><p class="kicker">Quick capture</p><h2 id="inbox-capture-title">Add anything</h2></div><span class="tc-chip">${count} unresolved</span></div>
    <form class="inbox-capture__form" data-inbox-capture-form>
      <label class="form-field inbox-capture__field"><span class="sr-only">Inbox item</span><textarea class="tc-field" name="content" rows="2" maxlength="1200" placeholder="Restaurant recommendation, booking reference, address, buy umbrella…" required></textarea></label>
      <button class="tc-button tc-button--primary" type="submit">Capture</button>
    </form>
    <p class="form-message" data-inbox-message role="status" aria-live="polite"></p>
  </section>

  <section class="inbox-list-section" aria-labelledby="inbox-list-title">
    <header class="today-section-heading"><div><p class="kicker">Unresolved</p><h2 id="inbox-list-title">Captured information</h2></div><span>${count ? "Newest first · organise only when useful." : "Nothing waiting to be organised."}</span></header>
    ${count ? `<div class="inbox-list tc-card">${catalog.items.map((item: any) => this.renderItem(item)).join("")}</div>` : this.renderEmpty()}
  </section>

  ${this.renderOrganizeDialog(catalog)}
</div>`;
    }
    private renderItem(item: any) {
        return `<article class="inbox-row" data-inbox-item-id="${escapeHtml(item.id)}">
<div class="inbox-row__content"><p>${escapeHtml(item.content)}</p><small>Captured ${escapeHtml(this.formatCapturedAt(item.createdAt))}</small></div>
<div class="inbox-row__actions"><button class="tc-button tc-button--quiet" type="button" data-inbox-organize="${escapeHtml(item.id)}">Organise</button><button class="tc-button tc-button--quiet" type="button" data-inbox-delete="${escapeHtml(item.id)}">Delete</button></div>
      </article>`;
    }
    private renderEmpty() {
        return `<div class="inbox-empty tc-card tc-empty-state"><p class="empty-state__label">Inbox clear</p><p>Capture something whenever organising it immediately would slow you down.</p></div>`;
    }
    private renderOrganizeDialog(catalog: any) {
        const tripOptions = catalog.trips.map((trip: any) => `<option value="${escapeHtml(trip.id)}">${escapeHtml(trip.name)}</option>`).join("");
        const noTrips = catalog.trips.length === 0;
        const destinationOptions = noTrips
            ? `<optgroup label="Global"><option value="document">Document record</option></optgroup>`
            : `<optgroup label="Plan"><option value="preparation">Preparation</option><option value="task">Task</option><option value="itinerary">Itinerary event</option><option value="goal">Goal</option><option value="habit">Habit</option></optgroup><optgroup label="Packing"><option value="packing">Packing item</option></optgroup><optgroup label="Money"><option value="expense">Expense</option></optgroup><optgroup label="Remember"><option value="note">Note</option><option value="person">Person encountered</option><option value="place">Place visited</option></optgroup><optgroup label="Global"><option value="document">Document record</option></optgroup>`;
        return `<dialog class="inbox-dialog tc-dialog" data-inbox-dialog aria-labelledby="inbox-organize-title">
<form class="inbox-dialog__body" data-inbox-organize-form>
  <input type="hidden" name="itemId" />
  <header class="trip-dialog__header inbox-dialog__header"><div><p class="kicker">Organise later</p><h2 id="inbox-organize-title">Move to its natural home</h2></div><button class="dialog-close" type="button" data-inbox-dialog-close aria-label="Close">×</button></header>
  <div class="inbox-dialog__fields">
    <label class="form-field"><span>Captured information</span><textarea class="tc-field" name="content" rows="3" maxlength="1200" required></textarea></label>
    <div class="inbox-dialog__grid">
      ${noTrips ? "" : `<label class="form-field" data-inbox-trip-field><span>Trip</span><select class="tc-field" name="tripId" required>${tripOptions}</select></label>`}
      <label class="form-field"><span>Move to</span><select class="tc-field" name="destination" required>${destinationOptions}</select></label>
    </div>
    ${noTrips ? `<div class="inbox-dialog__no-trips" data-inbox-trip-guidance><strong>No trip available for trip documents</strong><p>You can still save this capture as a reusable Document. Create a trip first for trip-specific tickets, bookings and references.</p></div>` : ""}
    <label class="form-field inbox-organize-extra" data-inbox-itinerary-field hidden><span>When?</span><input class="tc-field" type="datetime-local" name="startsAtLocal" /></label>
    <label class="form-field inbox-organize-extra" data-inbox-habit-field hidden><span>Cadence</span><select class="tc-field" name="cadence"><option value="flexible">Flexible</option><option value="daily">Daily</option><option value="weekly">Weekly</option></select></label>
    <div class="inbox-organize-extra inbox-money-fields" data-inbox-money-field hidden><label class="form-field"><span>Amount</span><input class="tc-field" type="number" name="amount" min="0.01" step="0.01" inputmode="decimal" /></label><label class="form-field"><span>Category</span><input class="tc-field" type="text" name="categoryName" maxlength="80" placeholder="Optional" /></label></div>
    <div class="inbox-organize-extra inbox-document-fields" data-inbox-document-field hidden><label class="form-field"><span>Document scope</span><select class="tc-field" name="documentScope">${noTrips ? `<option value="reusable">Reusable document</option>` : `<option value="trip">This trip</option><option value="reusable">Reusable across trips</option>`}</select></label><label class="form-field"><span>Document type</span><select class="tc-field" name="documentKind"><option value="other">Other</option><option value="passport">Passport</option><option value="ticket">Ticket</option><option value="booking">Booking</option><option value="insurance">Insurance</option><option value="permit">Permit</option></select></label><label class="form-field"><span>Reference</span><input class="tc-field" type="text" name="documentReference" maxlength="180" /></label><label class="form-field"><span>External link</span><input class="tc-field" type="url" name="documentUrl" maxlength="1000" placeholder="https://…" /></label><label class="form-field"><span>Notes</span><textarea class="tc-field" name="documentNotes" rows="2" maxlength="1500"></textarea></label></div>
    <p class="form-message" data-inbox-dialog-message role="status" aria-live="polite"></p>
  </div>
  <footer class="inbox-dialog__footer"><span class="inbox-dialog__hint">The Inbox copy is removed only after the destination record is saved.</span><button class="tc-button tc-button--primary" type="submit">Move item</button></footer>
</form>
      </dialog>`;
    }
    private async capture(form: any) {
        const field = form.elements.namedItem("content");
        const button = form.querySelector("button[type='submit']");
        if (!(field instanceof HTMLTextAreaElement) || !button)
            return;
        button.disabled = true;
        this.setMessage("", false);
        try {
            await this.service.capture(field.value);
            field.value = "";
            await this.refresh();
            this.setMessage("Captured.", false);
            this.container?.querySelector<HTMLTextAreaElement>("[data-inbox-capture-form] textarea")?.focus();
        }
        catch (error: any) {
            this.setMessage(this.errorMessage(error), true);
            button.disabled = false;
        }
    }
    private openOrganizeDialog(id: any) {
        if (!this.container || !this.catalog)
            return;
        const item = this.catalog.items.find((candidate: any) => candidate.id === id);
        const dialog = this.container.querySelector<HTMLDialogElement>("[data-inbox-dialog]");
        const form = dialog?.querySelector<HTMLFormElement>("[data-inbox-organize-form]");
        if (!item || !dialog || !form)
            return;
        const idField = form.elements.namedItem("itemId");
        const content = form.elements.namedItem("content");
        if (idField instanceof HTMLInputElement)
            idField.value = item.id;
        if (content instanceof HTMLTextAreaElement)
            content.value = item.content;
        const message = form.querySelector("[data-inbox-dialog-message]");
        if (message) {
            message.textContent = "";
            message.classList.remove("is-error");
        }
        this.syncOrganizeFields(form);
        Accessibility.openDialog(dialog);
        window.setTimeout(() => content instanceof HTMLTextAreaElement && content.focus(), 0);
    }
    private syncOrganizeFields(form: any) {
        const destination = form.elements.namedItem("destination");
        const value = destination instanceof HTMLSelectElement ? destination.value : "";
        const itinerary = form.querySelector("[data-inbox-itinerary-field]");
        const habit = form.querySelector("[data-inbox-habit-field]");
        const money = form.querySelector("[data-inbox-money-field]");
        const documentFields = form.querySelector("[data-inbox-document-field]");
        const tripField = form.querySelector("[data-inbox-trip-field]");
        const trip = form.elements.namedItem("tripId");
        const documentScope = form.elements.namedItem("documentScope");
        const isDocument = value === "document";
        const isTripDocument = isDocument && documentScope instanceof HTMLSelectElement && documentScope.value === "trip";
        if (itinerary)
            itinerary.hidden = value !== "itinerary";
        if (habit)
            habit.hidden = value !== "habit";
        if (money)
            money.hidden = value !== "expense";
        if (documentFields)
            documentFields.hidden = !isDocument;
        if (tripField)
            tripField.hidden = isDocument && !isTripDocument;
        if (trip instanceof HTMLSelectElement)
            trip.required = !isDocument || isTripDocument;
        const when = form.elements.namedItem("startsAtLocal");
        if (when instanceof HTMLInputElement)
            when.required = value === "itinerary";
        const amount = form.elements.namedItem("amount");
        if (amount instanceof HTMLInputElement)
            amount.required = value === "expense";
    }
    private async organize(form: any) {
        const itemId = form.elements.namedItem("itemId");
        const content = form.elements.namedItem("content");
        const tripId = form.elements.namedItem("tripId");
        const destination = form.elements.namedItem("destination");
        const when = form.elements.namedItem("startsAtLocal");
        const cadence = form.elements.namedItem("cadence");
        const amount = form.elements.namedItem("amount");
        const categoryName = form.elements.namedItem("categoryName");
        const documentScope = form.elements.namedItem("documentScope");
        const documentKind = form.elements.namedItem("documentKind");
        const documentReference = form.elements.namedItem("documentReference");
        const documentUrl = form.elements.namedItem("documentUrl");
        const documentNotes = form.elements.namedItem("documentNotes");
        const submit = form.querySelector("button[type='submit']");
        const message = form.querySelector("[data-inbox-dialog-message]");
        if (!(itemId instanceof HTMLInputElement) || !(content instanceof HTMLTextAreaElement) || !(destination instanceof HTMLSelectElement) || !submit)
            return;
        submit.disabled = true;
        if (message) {
            message.textContent = "";
            message.classList.remove("is-error");
        }
        try {
            const current = await this.service.get(itemId.value as InboxItemId);
            if (!current)
                throw new Error("Inbox item not found.");
            if (content.value !== current.content)
                await this.service.update(current.id, content.value);
            const input: Application.InboxOrganizeInput = {
                destination: destination.value as Application.InboxDestination,
                ...(tripId instanceof HTMLSelectElement && tripId.value
                    ? { tripId: tripId.value as TripId }
                    : {}),
                ...(when instanceof HTMLInputElement && when.value
                    ? { startsAtLocal: when.value }
                    : {}),
                ...(cadence instanceof HTMLSelectElement
                    ? { cadence: cadence.value }
                    : {}),
                ...(amount instanceof HTMLInputElement && amount.value
                    ? { amount: Number(amount.value) }
                    : {}),
                ...(categoryName instanceof HTMLInputElement && categoryName.value.trim()
                    ? { categoryName: categoryName.value }
                    : {}),
                ...(documentScope instanceof HTMLSelectElement
                    ? { documentScope: documentScope.value as "global" | "trip" }
                    : {}),
                ...(documentKind instanceof HTMLSelectElement
                    ? { documentKind: documentKind.value }
                    : {}),
                ...(documentReference instanceof HTMLInputElement && documentReference.value.trim()
                    ? { documentReference: documentReference.value }
                    : {}),
                ...(documentUrl instanceof HTMLInputElement && documentUrl.value.trim()
                    ? { documentUrl: documentUrl.value }
                    : {}),
                ...(documentNotes instanceof HTMLTextAreaElement && documentNotes.value.trim()
                    ? { documentNotes: documentNotes.value }
                    : {}),
            };
            await this.service.organize(itemId.value as InboxItemId, input);
            form.closest("dialog")?.close();
            await this.refresh();
            this.setMessage(`Moved to ${this.service.destinationLabel(input.destination)}.`, false);
        }
        catch (error: any) {
            if (message) {
                message.textContent = this.errorMessage(error);
                message.classList.add("is-error");
            }
            submit.disabled = false;
        }
    }
    private async remove(id: any) {
        if (!window.confirm("Delete this Inbox item?"))
            return;
        try {
            await this.service.delete(id);
            await this.refresh();
            Accessibility.announce("Inbox item deleted.");
        }
        catch (error: any) {
            this.setMessage(this.errorMessage(error), true);
        }
    }
    private async refresh() {
        if (!this.container)
            return;
        this.catalog = await this.service.catalog();
        this.container.innerHTML = this.render(this.catalog);
        this.bind(this.container);
    }
    private setMessage(text: any, error: any) {
        const message = this.container?.querySelector("[data-inbox-message]");
        if (!message)
            return;
        message.textContent = text;
        message.classList.toggle("is-error", error);
    }
    private errorMessage(error: any) {
        return error instanceof Error ? error.message : "That Inbox action could not be completed.";
    }
    private formatCapturedAt(iso: any) {
        const date = new Date(iso);
        const now = new Date();
        const sameDay = date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate();
        return sameDay ? Format.time(iso) : Format.compactDateTime(iso);
    }
}

import type { ExpenseId, PersonId } from "../domain";
import * as Application from "../application";
import { Format } from "./format";
import { TripScopedController } from "./money";
import { Accessibility, Feedback, escapeHtml } from "./primitives";

const REMINDER_OPTIONS = [
    { value: "", label: "No reminder" },
    { value: "0", label: "At event time" },
    { value: "15", label: "15 minutes before" },
    { value: "30", label: "30 minutes before" },
    { value: "60", label: "1 hour before" },
    { value: "120", label: "2 hours before" },
    { value: "1440", label: "1 day before" }
];
export class ItineraryController extends TripScopedController {
    declare private readonly itinerary: Application.ItineraryService;
    declare private currentCatalog: Application.ItineraryCatalog | null;
    constructor(itinerary: Application.ItineraryService) {
        super();
        this.itinerary = itinerary;
        this.currentCatalog = null;
    }
    render(catalog: Application.ItineraryCatalog): string {
        this.currentCatalog = catalog;
        return `${this.renderPanel(catalog)}${this.renderEditorDialog()}`;
    }
    handleClick(container: HTMLElement, target: Element): boolean {
        const button = target.closest<HTMLElement>("[data-itinerary-action]");
        if (!button)
            return false;
        const action = button.dataset.itineraryAction;
        const eventId = button.dataset.itineraryId;
        if (action === "edit" && eventId)
            void this.openEditor(container, eventId);
        if (action === "cancel-edit")
            this.editorDialog(container)?.close();
        if (action === "delete" && eventId)
            void this.deleteEvent(container, eventId, button);
        return true;
    }
    handleChange(container: HTMLElement, target: HTMLInputElement): boolean {
        if (!(target instanceof HTMLInputElement) || !target.matches("[data-itinerary-toggle]"))
            return false;
        const eventId = target.dataset.itineraryId;
        if (eventId)
            void this.toggleCompleted(container, eventId, target.checked, target);
        return true;
    }
    handleSubmit(container: HTMLElement, form: HTMLFormElement): boolean {
        if (form.matches("[data-itinerary-add-form]")) {
            void this.addEvent(container, form);
            return true;
        }
        if (form.matches("[data-itinerary-edit-form]")) {
            void this.saveEdit(container, form);
            return true;
        }
        return false;
    }
    private renderPanel(catalog: any) {
        const { entries, summary } = catalog;
        const status = summary.total === 0
            ? "No events yet"
            : summary.nextStartsAt
                ? `Next · ${Format.compactDateTime(summary.nextStartsAt, true, summary.nextTimeZone ?? catalog.timeZone)}`
                : `${summary.total} ${summary.total === 1 ? "event" : "events"} recorded`;
        const groups = this.groupEntries(entries);
        return `
<section class="itinerary tc-card" aria-labelledby="itinerary-title" data-itinerary-panel>
  <header class="itinerary__header">
    <div>
      <p class="kicker">Itinerary</p>
      <h3 id="itinerary-title">Timeline</h3>
      <p>Anchor the journey with what happens and when. Add context only when it is useful.</p>
    </div>
    <div class="itinerary__summary" aria-live="polite">
      <strong>${escapeHtml(status)}</strong>
      <span>${summary.upcoming} upcoming · ${summary.completed} completed · ${summary.past} past</span>
    </div>
  </header>

  <form class="itinerary-add" data-itinerary-add-form novalidate>
    <div class="itinerary-add__primary">
      <label class="form-field">
        <span>What?</span>
        <input class="tc-field" type="text" name="title" maxlength="180" autocomplete="off" placeholder="e.g. Train to Jaipur" required />
      </label>
      <label class="form-field">
        <span>When?</span>
        <input class="tc-field" type="datetime-local" name="startsAtLocal" required />
      </label>
      <button class="tc-button tc-button--primary itinerary-add__button" type="submit" data-itinerary-add-save>Add</button>
    </div>
    <details class="itinerary-more">
      <summary>Location, reminder, people, documents &amp; notes</summary>
      ${this.renderOptionalFields(undefined, catalog.expenseOptions)}
    </details>
    <p class="form-error itinerary-add__error" data-itinerary-add-error role="alert" aria-live="assertive"></p>
  </form>

  ${entries.length > 0 ? `
    <div class="itinerary-timeline" aria-label="Trip itinerary">
      ${groups.map((group: any) => this.renderDay(group.dateKey, group.entries)).join("")}
    </div>` : `
    <div class="itinerary-empty">
      <p>No itinerary events yet.</p>
      <span>Add the first fixed point in the journey. A transport booking, check-in, meeting or activity is enough.</span>
    </div>`}
</section>`;
    }
    private renderOptionalFields(entry: any, expenseOptions: any = []) {
        const event = entry?.event;
        const documents = entry?.documents.map((document: any) => document.title).join(", ") ?? "";
        const selectedPersonIds = new Set(entry?.event.personIds ?? []);
        const selectedExpenseIds = new Set(entry?.event.expenseIds ?? []);
        const peopleOptions = this.currentCatalog?.peopleOptions ?? [];
        return `
<div class="itinerary-more__fields">
  <label class="form-field itinerary-field--wide">
    <span>Where?</span>
    <input class="tc-field" type="text" name="location" maxlength="180" autocomplete="off" placeholder="Optional location" value="${escapeHtml(event?.location ?? "")}" />
  </label>
  <label class="form-field">
    <span>Reminder</span>
    <select class="tc-field" name="reminderMinutesBefore">
      ${REMINDER_OPTIONS.map((option: any) => `<option value="${option.value}"${String(event?.reminderMinutesBefore ?? "") === option.value ? " selected" : ""}>${option.label}</option>`).join("")}
    </select>
  </label>
  <label class="form-field">
    <span>Time zone override</span>
    <input class="tc-field" type="text" name="timeZone" maxlength="64" autocomplete="off" placeholder="Trip default · ${escapeHtml(this.currentCatalog?.timeZone ?? Application.Temporal.systemTimeZone())}" value="${escapeHtml(event?.timeZone ?? "")}" />
  </label>
  ${peopleOptions.length ? `<fieldset class="form-field form-field--fieldset itinerary-field--wide"><legend>People</legend><div class="itinerary-expense-options">${peopleOptions.map((person: any) => `<label><input type="checkbox" name="personIds" value="${escapeHtml(person.id)}"${selectedPersonIds.has(person.id) ? " checked" : ""} /><span>${escapeHtml(Format.personLabel(person))}</span></label>`).join("")}</div><small>People are linked by saved identity. Add a new permanent contact in Remember or More first.</small></fieldset>` : `<p class="itinerary-more__hint itinerary-field--wide">No saved people yet. Add a permanent contact in Remember or More before linking someone to the itinerary.</p>`}
  <label class="form-field itinerary-field--wide">
    <span>Related documents</span>
    <input class="tc-field" type="text" name="documents" maxlength="700" autocomplete="off" placeholder="e.g. Train ticket, hotel booking" value="${escapeHtml(documents)}" />
  </label>
  ${expenseOptions.length ? `<fieldset class="form-field form-field--fieldset itinerary-field--wide"><legend>Related expenses</legend><div class="itinerary-expense-options">${expenseOptions.map(({ expense, category }: any) => `<label><input type="checkbox" name="expenseIds" value="${escapeHtml(expense.id)}"${selectedExpenseIds.has(expense.id) ? " checked" : ""} /><span>${escapeHtml(category?.name ?? "Expense")} · ${escapeHtml(String(expense.amount))}${expense.note ? ` · ${escapeHtml(this.preview(expense.note, 60))}` : ""}</span></label>`).join("")}</div></fieldset>` : ""}
  <label class="form-field itinerary-field--wide">
    <span>Notes</span>
    <textarea class="tc-field itinerary-notes" name="notes" maxlength="1200" rows="3" placeholder="Optional">${escapeHtml(event?.notes ?? "")}</textarea>
  </label>
  <p class="itinerary-more__hint itinerary-field--wide">People are reusable records. Related documents reuse a saved global or same-trip record when possible; a new name creates a trip-owned document. Linked expenses remain canonical in Money.</p>
</div>`;
    }
    private renderDay(dateKey: any, entries: any) {
        return `
<section class="itinerary-day" data-itinerary-day="${escapeHtml(dateKey)}">
  <header class="itinerary-day__header">
    <span>${escapeHtml(Format.timelineDate(dateKey))}</span>
    <small>${entries.length} ${entries.length === 1 ? "event" : "events"}</small>
  </header>
  <div class="itinerary-day__events" role="list">
    ${entries.map((entry: any) => this.renderEvent(entry)).join("")}
  </div>
</section>`;
    }
    private renderEvent(entry: any) {
        const { event, people, documents, expenses } = entry;
        const id = escapeHtml(event.id);
        const metadata: any[] = [];
        if (event.location)
            metadata.push(event.location);
        if (event.reminderMinutesBefore !== undefined)
            metadata.push(this.reminderLabel(event.reminderMinutesBefore));
        if (event.timeZone) metadata.push(event.timeZone);
        if (people.length > 0)
            metadata.push(people.map((person: any) => person.name).join(", "));
        if (documents.length > 0)
            metadata.push(documents.map((document: any) => document.title).join(", "));
        if (expenses.length > 0)
            metadata.push(`${expenses.length} linked ${expenses.length === 1 ? "expense" : "expenses"}`);
        if (event.notes)
            metadata.push(this.preview(event.notes, 140));
        return `
<article class="itinerary-event${event.completed ? " is-complete" : ""}" role="listitem" data-object-kind="itinerary" data-event-state="${event.completed ? "complete" : "open"}" data-itinerary-event="${id}">
  <label class="itinerary-event__check"><input type="checkbox" data-itinerary-toggle data-itinerary-id="${id}"${event.completed ? " checked" : ""} aria-label="${event.completed ? "Undo" : "Complete"} ${escapeHtml(event.title)}"/><span aria-hidden="true"></span></label>
  <time class="itinerary-event__time" datetime="${escapeHtml(event.startsAt)}">${escapeHtml(Format.time(event.startsAt, true, entry.timeZone))}</time>
  <div class="itinerary-event__body">
    <strong class="itinerary-event__title">${escapeHtml(event.title)}</strong>
    ${metadata.length > 0 ? `<div class="itinerary-event__meta">${metadata.map((value: any) => `<span>${escapeHtml(value)}</span>`).join("")}</div>` : ""}
  </div>
  <button class="itinerary-event__edit" type="button" data-itinerary-action="edit" data-itinerary-id="${id}" aria-label="Edit ${escapeHtml(event.title)}">Edit</button>
</article>`;
    }
    private renderEditorDialog() {
        return `
<dialog class="itinerary-dialog tc-dialog" data-itinerary-editor aria-labelledby="itinerary-editor-title">
  <form data-itinerary-edit-form novalidate>
    <header class="trip-dialog__header">
      <div>
        <p class="kicker">Itinerary</p>
        <h2 id="itinerary-editor-title">Edit event</h2>
      </div>
      <button class="dialog-close" type="button" data-itinerary-action="cancel-edit" aria-label="Close">×</button>
    </header>
    <div class="itinerary-dialog__body">
      <div class="itinerary-editor__primary">
        <label class="form-field itinerary-field--wide">
          <span>What?</span>
          <input class="tc-field" type="text" name="title" maxlength="180" autocomplete="off" required />
        </label>
        <label class="form-field itinerary-field--wide">
          <span>When?</span>
          <input class="tc-field" type="datetime-local" name="startsAtLocal" required />
        </label>
      </div>
      <details class="itinerary-more" open>
        <summary>Additional details</summary>
        <div data-itinerary-edit-optional></div>
      </details>
      <p class="form-error" data-itinerary-edit-error role="alert" aria-live="assertive"></p>
    </div>
    <footer class="itinerary-dialog__footer">
      <button class="tc-button tc-button--danger-quiet" type="button" data-itinerary-action="delete">Delete event</button>
      <span class="itinerary-dialog__spacer"></span>
      <button class="tc-button" type="button" data-itinerary-action="cancel-edit">Cancel</button>
      <button class="tc-button tc-button--primary" type="submit" data-itinerary-edit-save>Save</button>
    </footer>
  </form>
</dialog>`;
    }
    private async addEvent(container: any, form: any) {
        const tripId = this.tripId;
        const save = form.querySelector("[data-itinerary-add-save]");
        if (!tripId || save?.disabled)
            return;
        if (save)
            save.disabled = true;
        this.setError(form, "[data-itinerary-add-error]", "");
        try {
            const created = await this.itinerary.create(tripId, this.formInput(form));
            await this.refresh(container, tripId, { selector: `[data-itinerary-event="${created.id}"]`, kind: "enter" });
            container.querySelector('[data-itinerary-add-form] input[name="title"]')?.focus();
        }
        catch (error: any) {
            const message = error instanceof Application.ItineraryValidationError
                ? error.message
                : "The itinerary event could not be added. Please try again.";
            if (!(error instanceof Application.ItineraryValidationError))
                console.error("Itinerary event creation failed.", error);
            this.setError(form, "[data-itinerary-add-error]", message);
        }
        finally {
            if (save)
                save.disabled = false;
        }
    }
    private async toggleCompleted(container: any, eventId: any, completed: any, checkbox: any) {
        const tripId = this.tripId;
        if (!tripId || checkbox.disabled)
            return;
        checkbox.disabled = true;
        try {
            const event = await this.itinerary.get(eventId);
            if (!event || event.tripId !== tripId)
                return;
            await this.itinerary.setCompleted(eventId, completed);
            await this.refresh(container, tripId, { selector: `[data-itinerary-event="${eventId}"]`, kind: "state" });
            Accessibility.announce(completed ? "Itinerary item completed." : "Itinerary item reopened.");
        }
        catch (error: any) {
            console.error("Itinerary completion update failed.", error);
            checkbox.checked = !completed;
            checkbox.disabled = false;
        }
    }
    private async openEditor(container: any, eventId: any) {
        const tripId = this.tripId;
        try {
            const entry = await this.itinerary.entry(eventId);
            const dialog = this.editorDialog(container);
            const form = dialog?.querySelector("[data-itinerary-edit-form]");
            if (!tripId || !entry || entry.event.tripId !== tripId || !dialog || !form)
                return;
            form.dataset.itineraryId = eventId;
            const title = form.elements.namedItem("title");
            const startsAt = form.elements.namedItem("startsAtLocal");
            if (title)
                title.value = entry.event.title;
            if (startsAt)
                startsAt.value = Format.localDateTimeInput(entry.event.startsAt, entry.timeZone);
            const optional = form.querySelector("[data-itinerary-edit-optional]");
            if (optional)
                optional.innerHTML = this.renderOptionalFields(entry, this.currentCatalog?.expenseOptions ?? []);
            const remove = form.querySelector('[data-itinerary-action="delete"]');
            if (remove)
                remove.dataset.itineraryId = eventId;
            this.setError(form, "[data-itinerary-edit-error]", "");
            Accessibility.openDialog(dialog);
            window.setTimeout(() => title?.focus(), 0);
        }
        catch (error: any) {
            console.error("Itinerary event could not be opened.", error);
        }
    }
    private async saveEdit(container: any, form: any) {
        const tripId = this.tripId;
        const eventId = form.dataset.itineraryId;
        const save = form.querySelector("[data-itinerary-edit-save]");
        if (!tripId || !eventId || save?.disabled)
            return;
        if (save)
            save.disabled = true;
        this.setError(form, "[data-itinerary-edit-error]", "");
        try {
            const existing = await this.itinerary.get(eventId);
            if (!existing || existing.tripId !== tripId)
                throw new Error("Itinerary event not found.");
            await this.itinerary.update(eventId, this.formInput(form));
            this.editorDialog(container)?.close();
            await this.refresh(container, tripId, { selector: `[data-itinerary-event="${eventId}"]`, kind: "state" });
        }
        catch (error: any) {
            const message = error instanceof Application.ItineraryValidationError
                ? error.message
                : "The itinerary event could not be saved. Please try again.";
            if (!(error instanceof Application.ItineraryValidationError))
                console.error("Itinerary event update failed.", error);
            this.setError(form, "[data-itinerary-edit-error]", message);
        }
        finally {
            if (save)
                save.disabled = false;
        }
    }
    private async deleteEvent(container: any, eventId: any, button: any) {
        const tripId = this.tripId;
        if (!tripId || button.disabled)
            return;
        button.disabled = true;
        const row = container.querySelector(`[data-itinerary-event="${eventId}"]`);
        try {
            const existing = await this.itinerary.get(eventId);
            if (!existing || existing.tripId !== tripId) {
                button.disabled = false;
                return;
            }
            this.editorDialog(container)?.close();
            await Feedback.leave(row);
            await this.itinerary.delete(eventId);
            await this.refresh(container, tripId);
            Accessibility.announce("Itinerary event deleted.");
        }
        catch (error: any) {
            row?.classList.remove("is-leaving");
            console.error("Itinerary event deletion failed.", error);
            button.disabled = false;
        }
    }
    private formInput(form: any): Application.ItineraryInput {
        const data = new FormData(form);
        const reminderRaw = String(data.get("reminderMinutesBefore") ?? "");
        return {
            title: String(data.get("title") ?? ""),
            startsAtLocal: String(data.get("startsAtLocal") ?? ""),
            timeZone: String(data.get("timeZone") ?? ""),
            location: String(data.get("location") ?? ""),
            reminderMinutesBefore: reminderRaw === "" ? null : Number(reminderRaw),
            personIds: data.getAll("personIds").map(String) as PersonId[],
            documents: String(data.get("documents") ?? ""),
            expenseIds: data.getAll("expenseIds").map(String) as ExpenseId[],
            notes: String(data.get("notes") ?? "")
        };
    }
    private async refresh(container: any, tripId: any, feedback: any = undefined) {
        if (this.tripId !== tripId)
            return;
        const region = container.querySelector("[data-itinerary-region]");
        if (!region)
            return;
        const catalog = await this.itinerary.catalog(tripId);
        if (this.tripId !== tripId || !region.isConnected)
            return;
        region.innerHTML = this.render(catalog);
        Feedback.reveal(region, feedback);
        await this.notifyTripDataChanged(container, tripId);
    }
    private groupEntries(entries: any) {
        const groups: Map<any, any> = new Map();
        entries.forEach((entry: any) => {
            const key = Application.Temporal.dateInTimeZone(new Date(entry.event.startsAt), entry.timeZone);
            const group = groups.get(key) ?? [];
            group.push(entry);
            groups.set(key, group);
        });
        return Array.from(groups, ([dateKey, groupEntries]: any) => ({ dateKey, entries: groupEntries }));
    }
    private preview(value: any, maxLength: any) {
        return value.length <= maxLength ? value : `${value.slice(0, maxLength - 1).trimEnd()}…`;
    }
    private reminderLabel(minutes: any) {
        if (minutes === 0)
            return "Reminder at event time";
        if (minutes === 60)
            return "Reminder 1 hour before";
        if (minutes === 120)
            return "Reminder 2 hours before";
        if (minutes === 1440)
            return "Reminder 1 day before";
        return `Reminder ${minutes} minutes before`;
    }
    private editorDialog(container: any) {
        return container.querySelector("[data-itinerary-editor]");
    }
    private setError(form: any, selector: any, message: any) {
        const error = form.querySelector(selector);
        if (error)
            error.textContent = message;
    }
}

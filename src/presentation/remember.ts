import type { Person, Place } from "../domain";
import * as Application from "../application";
import { Format } from "./format";
import { TripScopedController } from "./money";
import { Accessibility, Feedback, escapeHtml } from "./primitives";

export class RememberController extends TripScopedController {
    declare private readonly service: Application.RememberService;
    declare private timeZone: string;
    declare private peopleOptions: Person[];
    declare private placeOptions: Place[];
    constructor(service: Application.RememberService) {
        super();
        this.service = service;
    }
    render(catalog: Application.RememberCatalog): string {
        this.timeZone = catalog.timeZone ?? Application.Temporal.systemTimeZone();
        this.peopleOptions = catalog.peopleOptions ?? [];
        this.placeOptions = catalog.placeOptions ?? [];
        return `
<div class="remember-workspace" data-workspace-stage="remember" data-remember-region>
  <section class="remember-intro" aria-labelledby="workspace-stage-title">
    <div>
      <p class="kicker">Record · Memory</p>
      <h2 id="workspace-stage-title">Preserve what mattered</h2>
      <p>Keep only what is worth remembering: experiences, decisions, people and places.</p>
    </div>
    <span class="tc-chip${catalog.summary.hasFinalReflection ? " tc-chip--accent" : ""}">${catalog.summary.hasFinalReflection ? "Reflected" : "Open record"}</span>
  </section>

  <section class="remember-pulse tc-card" aria-label="Memory summary">
    ${this.metric("Entries", String(catalog.summary.journalEntries), "journal, notes & decisions")}
    ${this.metric("People", String(catalog.summary.peopleMet), "encounters on this trip")}
    ${this.metric("Places", String(catalog.summary.placesVisited), "places remembered")}
    ${this.metric("Reflection", catalog.summary.hasFinalReflection ? "Saved" : "Open", catalog.summary.hasFinalReflection ? "final trip reflection" : "finish when ready")}
  </section>

  <section class="remember-journal tc-card" aria-labelledby="remember-journal-title">
    <header class="remember-panel__header">
      <div><p class="kicker">Journal & notes</p><h3 id="remember-journal-title">Record the journey</h3><p>Notes, decisions and reflections share one chronological record.</p></div>
      <span class="tc-chip">${catalog.summary.journalEntries}</span>
    </header>
    ${this.renderJournalCapture()}
    ${catalog.journalEntries.length ? `<div class="remember-journal-list" role="list">${catalog.journalEntries.map((entry: any) => this.renderJournalEntry(entry)).join("")}</div>` : this.empty("Nothing recorded yet.", "There is no missing-day penalty. Write only when something matters.")}
  </section>

  <div class="remember-grid">
    <section class="remember-panel tc-card" aria-labelledby="remember-people-title">
      <header class="remember-panel__header"><div><p class="kicker">People</p><h3 id="remember-people-title">People met</h3><p>Permanent contact · trip encounter.</p></div><span class="tc-chip">${catalog.summary.peopleMet}</span></header>
      ${this.renderPersonCapture()}
      ${catalog.encounters.length ? `<div class="remember-compact-list">${catalog.encounters.map((entry: any) => this.renderEncounter(entry)).join("")}</div>` : this.empty("No encounters yet.", "Add someone when the meeting is worth preserving.")}
    </section>

    <section class="remember-panel tc-card" aria-labelledby="remember-places-title">
      <header class="remember-panel__header"><div><p class="kicker">Places</p><h3 id="remember-places-title">Places remembered</h3><p>Permanent place · trip visit.</p></div><span class="tc-chip">${catalog.summary.placesVisited}</span></header>
      ${this.renderPlaceCapture()}
      ${catalog.places.length ? `<div class="remember-compact-list">${catalog.places.map((entry: any) => this.renderPlace(entry)).join("")}</div>` : this.empty("No places recorded yet.", "Keep only the places you want in the long-term story of this trip.")}
    </section>
  </div>

  <section class="remember-reflection tc-card" aria-labelledby="remember-reflection-title">
    <header class="remember-panel__header"><div><p class="kicker">Final reflection</p><h3 id="remember-reflection-title">Close the story</h3><p>An optional closing reflection for the trip.</p></div>${catalog.finalReflection ? `<span class="tc-chip tc-chip--accent">Saved</span>` : `<span class="tc-chip">Optional</span>`}</header>
    <form class="remember-reflection-form" data-remember-final-form novalidate>
      <textarea class="tc-field remember-textarea remember-textarea--reflection" name="content" maxlength="6000" placeholder="What do you want to carry forward from this trip?">${escapeHtml(catalog.finalReflection?.content ?? "")}</textarea>
      <div class="remember-form-footer"><p class="form-error" data-remember-error role="alert" aria-live="assertive"></p><button class="tc-button tc-button--primary" type="submit">${catalog.finalReflection ? "Save reflection" : "Add final reflection"}</button></div>
    </form>
  </section>
  ${this.renderJournalDialog()}
  ${this.renderEncounterDialog()}
  ${this.renderPlaceDialog()}
</div>`;
    }
    handleClick(container: HTMLElement, target: Element): boolean {
        const button = target.closest<HTMLElement>("[data-remember-action]");
        if (!button)
            return false;
        const action = button.dataset.rememberAction;
        const id = button.dataset.id;
        if (action === "edit-journal" && id)
            void this.openJournalEditor(container, id);
        if (action === "close-journal")
            this.dialog(container, "journal")?.close();
        if (action === "delete-journal" && id)
            void this.deleteJournal(container, id, button);
        if (action === "edit-encounter" && id)
            void this.openEncounterEditor(container, id);
        if (action === "close-encounter")
            this.dialog(container, "encounter")?.close();
        if (action === "delete-encounter" && id)
            void this.deleteEncounter(container, id, button);
        if (action === "edit-place" && id)
            void this.openPlaceEditor(container, id);
        if (action === "close-place")
            this.dialog(container, "place")?.close();
        if (action === "delete-place" && id)
            void this.deletePlace(container, id, button);
        return true;
    }
    handleInput(_container: HTMLElement, target: Element): boolean {
        if (!(target instanceof HTMLInputElement)) return false;
        const selector = target.matches("[data-remember-person-search]") ? "[data-remember-person-select]" : target.matches("[data-remember-place-search]") ? "[data-remember-place-select]" : null;
        if (!selector) return false;
        const select = target.closest<HTMLElement>("form")?.querySelector(selector);
        if (!(select instanceof HTMLSelectElement)) return false;
        const query = target.value.trim().toLocaleLowerCase();
        [...select.options].forEach((option: any, index: any) => { if (index > 0) option.hidden = Boolean(query) && !option.textContent.toLocaleLowerCase().includes(query); });
        return true;
    }
    handleSubmit(container: HTMLElement, form: HTMLFormElement): boolean {
        if (form.matches("[data-remember-journal-add]")) {
            void this.saveJournalAdd(container, form);
            return true;
        }
        if (form.matches("[data-remember-journal-edit]")) {
            void this.saveJournalEdit(container, form);
            return true;
        }
        if (form.matches("[data-remember-final-form]")) {
            void this.saveFinalReflection(container, form);
            return true;
        }
        if (form.matches("[data-remember-person-add]")) {
            void this.saveEncounterAdd(container, form);
            return true;
        }
        if (form.matches("[data-remember-encounter-edit]")) {
            void this.saveEncounterEdit(container, form);
            return true;
        }
        if (form.matches("[data-remember-place-add]")) {
            void this.savePlaceAdd(container, form);
            return true;
        }
        if (form.matches("[data-remember-place-edit]")) {
            void this.savePlaceEdit(container, form);
            return true;
        }
        return false;
    }
    private metric(label: any, value: any, detail: any) {
        return `<div class="remember-metric tc-metric"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong><small>${escapeHtml(detail)}</small></div>`;
    }
    private renderJournalCapture() {
        return `
<form class="remember-capture remember-capture--journal" data-remember-journal-add novalidate>
  <div class="remember-capture__main">
    <select class="tc-field" name="type" aria-label="Entry type">
      <option value="journal">Journal</option><option value="note">Note</option><option value="decision">Decision</option><option value="reflection">Reflection</option>
    </select>
    <textarea class="tc-field remember-textarea" name="content" maxlength="6000" required placeholder="Write something worth keeping…"></textarea>
    <button class="tc-button tc-button--primary" type="submit">Add</button>
  </div>
  <details class="remember-more"><summary>More</summary><div class="remember-more-grid"><label class="form-field"><span>When</span><input class="tc-field" type="datetime-local" name="occurredAtLocal" /></label><label class="form-field"><span>Important until</span><input class="tc-field" type="date" name="importantUntil" /></label><label class="form-field remember-span-2"><span><input type="checkbox" name="pinnedToToday" /> Show in Today</span><small>Leave the date blank to keep it visible until you clear this.</small></label></div></details>
  <p class="form-error" data-remember-error role="alert" aria-live="assertive"></p>
</form>`;
    }
    private renderJournalEntry(entry: any) {
        return `
<article class="remember-journal-entry" role="listitem" data-object-kind="journal" data-remember-kind="journal" data-journal-type="${escapeHtml(entry.type)}" data-remember-id="${escapeHtml(entry.id)}">
  <div class="remember-journal-entry__meta"><span class="tc-chip">${escapeHtml(this.service.journalTypeLabel(entry.type))}</span>${entry.pinnedToToday ? `<span class="tc-chip tc-chip--accent">Today${entry.importantUntil ? ` · until ${escapeHtml(Format.date(entry.importantUntil, false))}` : ""}</span>` : ""}<time datetime="${escapeHtml(entry.occurredAt)}">${escapeHtml(Format.dateTime(entry.occurredAt, this.timeZone))}</time></div>
  <p>${escapeHtml(entry.content).replace(/\n/g, "<br>")}</p>
  <button class="tc-button tc-button--quiet" type="button" data-remember-action="edit-journal" data-id="${escapeHtml(entry.id)}">Edit</button>
</article>`;
    }
    private renderPersonCapture() {
        return `
<form class="remember-capture" data-remember-person-add novalidate>
  <div class="remember-inline-add"><input class="tc-field" name="name" maxlength="120" placeholder="New person's name" /><button class="tc-button" type="submit">Add</button></div>
  <details class="remember-more"><summary>More</summary><div class="remember-more-grid">
    ${this.renderPersonPicker()}
    <p class="itinerary-more__hint remember-span-2">Choose a saved person to reuse that identity, or leave it on “Create new person”. Name and contact fields below are used only for a new person.</p>
    <label class="form-field"><span>Phone</span><input class="tc-field" name="phone" maxlength="80" /></label>
    <label class="form-field"><span>Email</span><input class="tc-field" type="email" name="email" maxlength="180" /></label>
    <label class="form-field"><span>Other contact</span><input class="tc-field" name="otherContact" maxlength="240" placeholder="Signal, WhatsApp, address…" /></label>
    <label class="form-field"><span>Social link</span><input class="tc-field" type="url" name="socialLink" maxlength="500" placeholder="https://…" /></label>
    <label class="form-field remember-span-2"><span>Person notes</span><textarea class="tc-field remember-textarea" name="personNotes" maxlength="1500"></textarea></label>
    <label class="form-field"><span>When met</span><input class="tc-field" type="datetime-local" name="occurredAtLocal" /></label>
    <label class="form-field"><span>Where met</span><input class="tc-field" name="place" maxlength="180" /></label>
    <label class="form-field remember-span-2"><span>Context</span><input class="tc-field" name="context" maxlength="500" placeholder="How you met / what you discussed" /></label>
    <label class="form-field remember-span-2"><span>Encounter notes</span><textarea class="tc-field remember-textarea" name="notes" maxlength="1500"></textarea></label>
    <label class="form-field remember-span-2"><span>Follow-up note</span><input class="tc-field" name="followUpNote" maxlength="500" placeholder="Context only; create a Task for an action" /><small>Keep actionable follow-ups in Tasks so there is one source of truth.</small></label>
  </div></details>
  <p class="form-error" data-remember-error role="alert" aria-live="assertive"></p>
</form>`;
    }
    private renderPersonPicker(selectedId: any = "") {
        const options = this.peopleOptions ?? [];
        return `<label class="form-field remember-span-2"><span>Saved person</span><input class="tc-field" type="search" data-remember-person-search autocomplete="off" placeholder="Search saved people" /><select class="tc-field" name="personId" data-remember-person-select><option value="">Create new person</option>${options.map((person: any) => `<option value="${escapeHtml(person.id)}"${person.id === selectedId ? " selected" : ""}>${escapeHtml(Format.personLabel(person))}</option>`).join("")}</select></label>`;
    }
    private renderEncounter(entry: any) {
        const meta = [entry.encounter.occurredAt ? Format.dateTime(entry.encounter.occurredAt, this.timeZone) : "", entry.encounter.place, entry.encounter.context].filter(Boolean);
        const contact = [entry.person.phone, entry.person.email, entry.person.otherContact].filter(Boolean).join(" · ");
        return `<article class="remember-compact-row" data-object-kind="person" data-remember-kind="person" data-remember-id="${escapeHtml(entry.encounter.id)}"><div><strong>${escapeHtml(entry.person.name)}</strong>${contact ? `<small>${escapeHtml(contact)}</small>` : ""}${meta.length ? `<span>${meta.map((item: any) => escapeHtml(String(item))).join(" · ")}</span>` : ""}${entry.encounter.notes ? `<p>${escapeHtml(entry.encounter.notes)}</p>` : ""}${entry.encounter.followUpNote ? `<p><strong>Follow-up note:</strong> ${escapeHtml(entry.encounter.followUpNote)}</p>` : ""}</div><button class="tc-button tc-button--quiet" type="button" data-remember-action="edit-encounter" data-id="${escapeHtml(entry.encounter.id)}">Edit</button></article>`;
    }
    private renderPlaceCapture() {
        return `
<form class="remember-capture" data-remember-place-add novalidate>
  <div class="remember-inline-add"><input class="tc-field" name="name" maxlength="180" placeholder="New place name" /><button class="tc-button" type="submit">Add</button></div>
  <details class="remember-more"><summary>More</summary><div class="remember-more-grid">
    ${this.renderPlacePicker()}
    <p class="itinerary-more__hint remember-span-2">Choose a saved place to reuse that identity, or leave it on “Create new place”. Duplicate place names are allowed.</p>
    <label class="form-field"><span>When</span><input class="tc-field" type="datetime-local" name="occurredAtLocal" /></label>
    <label class="form-field"><span>Context</span><input class="tc-field" name="context" maxlength="500" placeholder="Visit, meal, meeting…" /></label>
    <label class="form-field remember-span-2"><span>Notes</span><textarea class="tc-field remember-textarea" name="notes" maxlength="1500"></textarea></label>
  </div></details>
  <p class="form-error" data-remember-error role="alert" aria-live="assertive"></p>
</form>`;
    }
    private renderPlacePicker(selectedId: any = "") {
        const options = this.placeOptions ?? [];
        return `<label class="form-field remember-span-2"><span>Saved place</span><input class="tc-field" type="search" data-remember-place-search autocomplete="off" placeholder="Search saved places" /><select class="tc-field" name="placeId" data-remember-place-select><option value="">Create new place</option>${options.map((place: any) => `<option value="${escapeHtml(place.id)}"${place.id === selectedId ? " selected" : ""}>${escapeHtml(`${place.name} · ID ${String(place.id).slice(-6)}`)}</option>`).join("")}</select></label>`;
    }
    private renderPlace(entry: any) {
        const meta = [entry.visit.occurredAt ? Format.dateTime(entry.visit.occurredAt, this.timeZone) : "", entry.visit.context].filter(Boolean);
        return `<article class="remember-compact-row" data-object-kind="place" data-remember-kind="place" data-remember-id="${escapeHtml(entry.visit.id)}"><div><strong>${escapeHtml(entry.place.name)}</strong>${meta.length ? `<span>${meta.map((item: any) => escapeHtml(String(item))).join(" · ")}</span>` : ""}${entry.visit.notes ? `<p>${escapeHtml(entry.visit.notes)}</p>` : ""}</div><button class="tc-button tc-button--quiet" type="button" data-remember-action="edit-place" data-id="${escapeHtml(entry.visit.id)}">Edit</button></article>`;
    }
    private empty(title: any, detail: any) { return `<div class="remember-empty"><p>${escapeHtml(title)}</p><span>${escapeHtml(detail)}</span></div>`; }
    private renderJournalDialog() {
        return `<dialog class="remember-dialog tc-dialog" data-remember-dialog="journal" aria-labelledby="remember-journal-edit-title"><form data-remember-journal-edit novalidate><header class="remember-dialog__header"><div><p class="kicker">Journal</p><h3 id="remember-journal-edit-title">Edit entry</h3></div><button class="dialog-close" type="button" data-remember-action="close-journal" aria-label="Close">×</button></header><div class="remember-dialog__body"><label class="form-field"><span>Type</span><select class="tc-field" name="type"><option value="journal">Journal</option><option value="note">Note</option><option value="decision">Decision</option><option value="reflection">Reflection</option></select></label><label class="form-field"><span>When</span><input class="tc-field" type="datetime-local" name="occurredAtLocal" /></label><label class="form-field"><span>Important until</span><input class="tc-field" type="date" name="importantUntil" /></label><label class="form-field"><span><input type="checkbox" name="pinnedToToday" /> Show in Today</span></label><label class="form-field"><span>Entry</span><textarea class="tc-field remember-textarea remember-textarea--dialog" name="content" maxlength="6000"></textarea></label><p class="form-error" data-remember-error role="alert"></p></div><footer class="remember-dialog__footer"><button class="tc-button tc-button--danger-quiet" type="button" data-remember-action="delete-journal">Delete</button><span></span><button class="tc-button" type="button" data-remember-action="close-journal">Cancel</button><button class="tc-button tc-button--primary" type="submit">Save</button></footer></form></dialog>`;
    }
    private renderEncounterDialog() {
        return `<dialog class="remember-dialog tc-dialog" data-remember-dialog="encounter" aria-labelledby="remember-encounter-edit-title"><form data-remember-encounter-edit novalidate><header class="remember-dialog__header"><div><p class="kicker">Person + encounter</p><h3 id="remember-encounter-edit-title">Edit person met</h3></div><button class="dialog-close" type="button" data-remember-action="close-encounter" aria-label="Close">×</button></header><div class="remember-dialog__body remember-more-grid">${this.renderPersonPicker()}<p class="itinerary-more__hint remember-span-2">Use the saved identity, or choose “Create new person” to make a separate person even with the same name.</p><label class="form-field"><span>Name for new person</span><input class="tc-field" name="name" maxlength="120" /></label><label class="form-field"><span>Phone</span><input class="tc-field" name="phone" maxlength="80" /></label><label class="form-field"><span>Email</span><input class="tc-field" type="email" name="email" maxlength="180" /></label><label class="form-field"><span>Other contact</span><input class="tc-field" name="otherContact" maxlength="240" /></label><label class="form-field"><span>Social link</span><input class="tc-field" type="url" name="socialLink" maxlength="500" /></label><label class="form-field remember-span-2"><span>Person notes</span><textarea class="tc-field remember-textarea" name="personNotes" maxlength="1500"></textarea></label><label class="form-field"><span>When met</span><input class="tc-field" type="datetime-local" name="occurredAtLocal" /></label><label class="form-field remember-span-2"><span>Where met</span><input class="tc-field" name="place" maxlength="180" /></label><label class="form-field remember-span-2"><span>Context</span><input class="tc-field" name="context" maxlength="500" /></label><label class="form-field remember-span-2"><span>Encounter notes</span><textarea class="tc-field remember-textarea" name="notes" maxlength="1500"></textarea></label><label class="form-field remember-span-2"><span>Follow-up note</span><input class="tc-field" name="followUpNote" maxlength="500" /><small>Context only. Create a Task for an action that must be completed.</small></label><p class="form-error remember-span-2" data-remember-error role="alert"></p></div><footer class="remember-dialog__footer"><button class="tc-button tc-button--danger-quiet" type="button" data-remember-action="delete-encounter">Delete encounter</button><span></span><button class="tc-button" type="button" data-remember-action="close-encounter">Cancel</button><button class="tc-button tc-button--primary" type="submit">Save</button></footer></form></dialog>`;
    }
    private renderPlaceDialog() {
        return `<dialog class="remember-dialog tc-dialog" data-remember-dialog="place" aria-labelledby="remember-place-edit-title"><form data-remember-place-edit novalidate><header class="remember-dialog__header"><div><p class="kicker">Place + visit</p><h3 id="remember-place-edit-title">Edit place remembered</h3></div><button class="dialog-close" type="button" data-remember-action="close-place" aria-label="Close">×</button></header><div class="remember-dialog__body remember-more-grid">${this.renderPlacePicker()}<p class="itinerary-more__hint remember-span-2">Use the saved identity, or choose “Create new place” to make a separate place even with the same name.</p><label class="form-field remember-span-2"><span>Name for new place</span><input class="tc-field" name="name" maxlength="180" /></label><label class="form-field"><span>When</span><input class="tc-field" type="datetime-local" name="occurredAtLocal" /></label><label class="form-field"><span>Context</span><input class="tc-field" name="context" maxlength="500" /></label><label class="form-field remember-span-2"><span>Notes</span><textarea class="tc-field remember-textarea" name="notes" maxlength="1500"></textarea></label><p class="form-error remember-span-2" data-remember-error role="alert"></p></div><footer class="remember-dialog__footer"><button class="tc-button tc-button--danger-quiet" type="button" data-remember-action="delete-place">Delete visit</button><span></span><button class="tc-button" type="button" data-remember-action="close-place">Cancel</button><button class="tc-button tc-button--primary" type="submit">Save</button></footer></form></dialog>`;
    }
    private async saveJournalAdd(container: any, form: any) {
        const tripId = this.tripId;
        if (!tripId)
            return;
        await this.runForm(container, form, async (data: any) => this.service.createJournalEntry(tripId, this.journalInput(data)), (entry: any) => ({ selector: `[data-remember-id="${entry.id}"]`, kind: "enter" }));
    }
    private async saveJournalEdit(container: any, form: any) {
        const id = form.dataset.id;
        if (!id)
            return;
        await this.runForm(container, form, async (data: any) => { await this.service.updateJournalEntry(id, this.journalInput(data)); this.dialog(container, "journal")?.close(); }, () => ({ selector: `[data-remember-id="${id}"]`, kind: "state" }));
    }
    private async saveFinalReflection(container: any, form: any) {
        const tripId = this.tripId;
        if (!tripId)
            return;
        await this.runForm(container, form, async (data: any) => { await this.service.saveFinalReflection(tripId, String(data.get("content") ?? "")); });
    }
    private async saveEncounterAdd(container: any, form: any) {
        const tripId = this.tripId;
        if (!tripId)
            return;
        await this.runForm(container, form, async (data: any) => this.service.createEncounter(tripId, this.encounterInput(data)), (entry: any) => ({ selector: `[data-remember-id="${entry.id}"]`, kind: "enter" }));
    }
    private async saveEncounterEdit(container: any, form: any) {
        const id = form.dataset.id;
        if (!id)
            return;
        await this.runForm(container, form, async (data: any) => { await this.service.updateEncounter(id, this.encounterInput(data)); this.dialog(container, "encounter")?.close(); }, () => ({ selector: `[data-remember-id="${id}"]`, kind: "state" }));
    }
    private async savePlaceAdd(container: any, form: any) {
        const tripId = this.tripId;
        if (!tripId)
            return;
        await this.runForm(container, form, async (data: any) => this.service.createPlaceVisit(tripId, this.placeInput(data)), (entry: any) => ({ selector: `[data-remember-id="${entry.id}"]`, kind: "enter" }));
    }
    private async savePlaceEdit(container: any, form: any) {
        const id = form.dataset.id;
        if (!id)
            return;
        await this.runForm(container, form, async (data: any) => { await this.service.updatePlaceVisit(id, this.placeInput(data)); this.dialog(container, "place")?.close(); }, () => ({ selector: `[data-remember-id="${id}"]`, kind: "state" }));
    }
    private async runForm(container: any, form: any, operation: any, feedbackFactory: any = undefined) {
        const button = form.querySelector('button[type="submit"]');
        if (button?.disabled)
            return;
        if (button)
            button.disabled = true;
        this.setError(form, "");
        try {
            const result = await operation(new FormData(form));
            await this.refresh(container, feedbackFactory?.(result));
        }
        catch (error: any) {
            const message = error instanceof Application.RememberValidationError ? error.message : "This memory could not be saved.";
            if (!(error instanceof Application.RememberValidationError))
                console.error("Remember save failed.", error);
            this.setError(form, message);
        }
        finally {
            if (button)
                button.disabled = false;
        }
    }
    private journalInput(data: any) {
        return { type: String(data.get("type") ?? "journal"), content: String(data.get("content") ?? ""), occurredAtLocal: String(data.get("occurredAtLocal") ?? ""), pinnedToToday: data.has("pinnedToToday"), importantUntil: String(data.get("importantUntil") ?? "") };
    }
    private encounterInput(data: any) {
        return { personId: String(data.get("personId") ?? ""), name: String(data.get("name") ?? ""), phone: String(data.get("phone") ?? ""), email: String(data.get("email") ?? ""), otherContact: String(data.get("otherContact") ?? ""), socialLink: String(data.get("socialLink") ?? ""), personNotes: String(data.get("personNotes") ?? ""), occurredAtLocal: String(data.get("occurredAtLocal") ?? ""), place: String(data.get("place") ?? ""), context: String(data.get("context") ?? ""), notes: String(data.get("notes") ?? ""), followUpNote: String(data.get("followUpNote") ?? "") };
    }
    private placeInput(data: any) {
        return { placeId: String(data.get("placeId") ?? ""), name: String(data.get("name") ?? ""), occurredAtLocal: String(data.get("occurredAtLocal") ?? ""), context: String(data.get("context") ?? ""), notes: String(data.get("notes") ?? "") };
    }
    private async openJournalEditor(container: any, id: any) {
        const entry = await this.service.journalEntry(id);
        const dialog = this.dialog(container, "journal");
        const form = dialog?.querySelector("[data-remember-journal-edit]");
        if (!entry || !dialog || !form)
            return;
        form.dataset.id = id;
        this.value(form, "type", entry.type);
        this.value(form, "content", entry.content);
        this.value(form, "occurredAtLocal", Format.localDateTimeInput(entry.occurredAt, this.timeZone));
        this.value(form, "importantUntil", entry.importantUntil ?? "");
        const pinned = form.elements.namedItem("pinnedToToday");
        if (pinned instanceof HTMLInputElement)
            pinned.checked = Boolean(entry.pinnedToToday);
        const del = form.querySelector('[data-remember-action="delete-journal"]');
        if (del)
            del.dataset.id = id;
        this.setError(form, "");
        Accessibility.openDialog(dialog);
    }
    private async openEncounterEditor(container: any, id: any) {
        const [encounter, person] = await Promise.all([this.service.encounterEntry(id), this.service.personForEncounter(id)]);
        const dialog = this.dialog(container, "encounter");
        const form = dialog?.querySelector("[data-remember-encounter-edit]");
        if (!encounter || !person || !dialog || !form)
            return;
        form.dataset.id = id;
        this.value(form, "personId", person.id);
        this.value(form, "name", person.name);
        this.value(form, "phone", person.phone ?? "");
        this.value(form, "email", person.email ?? "");
        this.value(form, "otherContact", person.otherContact ?? "");
        this.value(form, "socialLink", person.socialLink ?? "");
        this.value(form, "personNotes", person.notes ?? "");
        this.value(form, "occurredAtLocal", Format.localDateTimeInput(encounter.occurredAt, this.timeZone));
        this.value(form, "place", encounter.place ?? "");
        this.value(form, "context", encounter.context ?? "");
        this.value(form, "notes", encounter.notes ?? "");
        this.value(form, "followUpNote", encounter.followUpNote ?? "");
        const del = form.querySelector('[data-remember-action="delete-encounter"]');
        if (del)
            del.dataset.id = id;
        this.setError(form, "");
        Accessibility.openDialog(dialog);
    }
    private async openPlaceEditor(container: any, id: any) {
        const [visit, place] = await Promise.all([this.service.placeVisit(id), this.service.placeForVisit(id)]);
        const dialog = this.dialog(container, "place");
        const form = dialog?.querySelector("[data-remember-place-edit]");
        if (!visit || !place || !dialog || !form)
            return;
        form.dataset.id = id;
        this.value(form, "placeId", place.id);
        this.value(form, "name", place.name);
        this.value(form, "occurredAtLocal", Format.localDateTimeInput(visit.occurredAt, this.timeZone));
        this.value(form, "context", visit.context ?? "");
        this.value(form, "notes", visit.notes ?? "");
        const del = form.querySelector('[data-remember-action="delete-place"]');
        if (del)
            del.dataset.id = id;
        this.setError(form, "");
        Accessibility.openDialog(dialog);
    }
    private async deleteJournal(container: any, id: any, button: any) { await this.runDelete(container, button, () => this.service.deleteJournalEntry(id), "Journal deletion failed.", `[data-remember-id="${id}"]`, "Journal entry deleted."); }
    private async deleteEncounter(container: any, id: any, button: any) { await this.runDelete(container, button, () => this.service.deleteEncounter(id), "Encounter deletion failed.", `[data-remember-id="${id}"]`, "Encounter deleted."); }
    private async deletePlace(container: any, id: any, button: any) { await this.runDelete(container, button, () => this.service.deletePlaceVisit(id), "Place visit deletion failed.", `[data-remember-id="${id}"]`, "Place visit deleted."); }
    private async runDelete(container: any, button: any, operation: any, label: any, selector: any, announcement: any = "Record deleted.") {
        if (button.disabled)
            return;
        button.disabled = true;
        const row = selector ? container.querySelector(selector) : null;
        try {
            await Feedback.leave(row);
            await operation();
            await this.refresh(container);
            Accessibility.announce(announcement);
        }
        catch (error: any) {
            row?.classList.remove("is-leaving");
            console.error(label, error);
            button.disabled = false;
        }
    }
    private async refresh(container: any, feedback: any = undefined) {
        const tripId = this.tripId;
        const region = container.querySelector("[data-remember-region]");
        if (!tripId || !region)
            return;
        region.outerHTML = this.render(await this.service.catalog(tripId));
        Feedback.reveal(container.querySelector("[data-remember-region]"), feedback);
    }
    private dialog(container: any, kind: any) { return container.querySelector(`[data-remember-dialog="${kind}"]`); }
    private setError(form: any, message: any) { const el = form.querySelector("[data-remember-error]"); if (el)
        el.textContent = message; }
    private value(form: any, name: any, value: any) { const field = form.elements.namedItem(name); if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement || field instanceof HTMLSelectElement)
        field.value = value; }
}

import type { DocumentId, ItemId, PersonId } from "../domain";
import * as Application from "../application";
import type { BackupDestination } from "../domain";
import { Format } from "./format";
import { kernel } from "./kernel";
import { RoutePresentation } from "./navigation";
import { Accessibility, escapeHtml } from "./primitives";

class MoreSectionController {
    declare protected container: HTMLElement | null;
    declare private readonly refreshSection: () => Promise<void>;
    constructor(refresh: () => Promise<void>) {
        this.refreshSection = refresh;
        this.container = null;
    }
    useContainer(container: any) { this.container = container; }
    async refresh(): Promise<void> { await this.refreshSection(); }
    setInput(form: any, name: any, value: any) { const input = form.elements.namedItem(name); if (input instanceof HTMLInputElement)
        input.value = value; }
    setTextarea(form: any, name: any, value: any) { const input = form.elements.namedItem(name); if (input instanceof HTMLTextAreaElement)
        input.value = value; }
    setMessage(form: any, text: any, error: any) { const message = form.querySelector("[data-more-message]"); if (message) {
        message.textContent = text;
        message.classList.toggle("is-error", error);
    } }
    setDialogMessage(form: any, text: any) { const message = form.querySelector("[data-more-dialog-message]"); if (message) {
        message.textContent = text;
        message.classList.toggle("is-error", Boolean(text));
    } }
    usageLabel(count: any, singular: any) { return count ? `Used on ${count} ${count === 1 ? singular : `${singular}s`}` : `Not used on a ${singular}`; }
    empty(title: any, description: any) { return `<div class="more-empty tc-empty-state"><p class="empty-state__label">${escapeHtml(title)}</p><p>${escapeHtml(description)}</p></div>`; }
    errorMessage(error: any) { return error instanceof Error ? error.message : "Something went wrong."; }
    async deletePermanentRecord(kind: any, id: any, service: any) {
        if (!window.confirm(`Delete this permanent ${kind} record?`)) return;
        try {
            await service.delete(id);
            await this.refresh();
            Accessibility.announce(`${kind.charAt(0).toUpperCase() + kind.slice(1)} deleted.`);
        }
        catch (error: any) { window.alert(this.errorMessage(error)); }
    }
}
class MoreItemsController extends MoreSectionController {
    declare private readonly items: Application.ItemLibraryService;
    declare private itemEntries: Application.ItemLibraryCatalogEntry[];
    constructor(items: Application.ItemLibraryService, refresh: () => Promise<void>) {
        super(refresh);
        this.items = items;
        this.itemEntries = [];
    }
    async render() { return this.renderItems(await this.items.catalog()); }
    renderItems(entries: any) {
        this.itemEntries = entries;
        const categories = Application.ItemCategories.list(entries.map((entry: any) => entry.item));
        const groups = this.groupItemsByCategory(entries);
        return `<section class="more-section tc-card" aria-labelledby="more-items-title">
<header class="more-section__header"><div><p class="kicker">Permanent belongings</p><h2 id="more-items-title">Item Library</h2><p>Save an item once, categorise it, and reuse it across trips.</p></div><span class="tc-chip">${entries.length} ${entries.length === 1 ? "item" : "items"}</span></header>
<form class="more-inline-form more-item-create" data-more-item-create novalidate>
  <label class="form-field"><span>Item</span><input class="tc-field" name="name" maxlength="140" required placeholder="e.g. Sunscreen" /></label>
  <label class="form-field"><span>Category</span><input class="tc-field" name="category" maxlength="80" list="more-item-categories" value="Miscellaneous" required /></label>
  <button class="tc-button tc-button--primary" type="submit">Add item</button>
  <datalist id="more-item-categories">${categories.map((category: any) => `<option value="${escapeHtml(category)}"></option>`).join("")}</datalist>
  <p class="form-message" data-more-message role="status" aria-live="polite"></p>
</form>
${entries.length ? `<div class="more-item-groups">${groups.map(({ category, items }: any) => `<section class="more-item-group"><header><strong>${escapeHtml(category)}</strong><span>${items.length}</span></header><div class="more-entity-list">${items.map((entry: any) => `<article class="more-entity-row" data-more-item-id="${escapeHtml(entry.item.id)}"><div><strong>${escapeHtml(entry.item.name)}</strong><span>${escapeHtml(this.usageLabel(entry.tripCount, "trip"))}${entry.referenceCount > entry.tripCount ? ` · ${entry.referenceCount} trip records` : ""}</span></div><div class="more-entity-actions"><button class="tc-button tc-button--quiet" type="button" data-more-item-edit="${escapeHtml(entry.item.id)}">Edit</button><button class="tc-button tc-button--quiet" type="button" data-more-item-delete="${escapeHtml(entry.item.id)}">Delete</button></div></article>`).join("")}</div></section>`).join("")}</div>` : this.empty("No permanent items yet", "Add something you commonly travel with. Categories can be standard or your own.")}
      </section>${this.renderItemDialog(categories)}`;
    }
    groupItemsByCategory(entries: any) {
        const groups: Map<any, any> = new Map();
        entries.forEach((entry: any) => {
            const category = Application.ItemCategories.value(entry.item);
            const group = groups.get(category) ?? [];
            group.push(entry);
            groups.set(category, group);
        });
        const preferred = Application.ItemCategories.defaults;
        return Array.from(groups, ([category, items]: any) => ({ category, items }))
            .sort((a: any, b: any) => {
            const ai = preferred.indexOf(a.category), bi = preferred.indexOf(b.category);
            if (ai >= 0 || bi >= 0)
                return (ai < 0 ? Number.MAX_SAFE_INTEGER : ai) - (bi < 0 ? Number.MAX_SAFE_INTEGER : bi);
            return a.category.localeCompare(b.category, undefined, { sensitivity: "base" });
        });
    }
    renderItemDialog(categories: any = Application.ItemCategories.defaults) {
        return `<dialog class="tc-dialog more-dialog" data-more-item-dialog aria-labelledby="more-item-edit-title"><form method="dialog"><button class="dialog-close" aria-label="Close" value="cancel">×</button></form><form data-more-item-edit-form novalidate><input type="hidden" name="id" /><div class="dialog-header"><p class="kicker">Item Library</p><h2 id="more-item-edit-title">Edit item</h2></div><div class="dialog-body more-dialog-grid"><label class="form-field more-span-all"><span>Item</span><input class="tc-field" name="name" maxlength="140" required /></label><label class="form-field more-span-all"><span>Category</span><input class="tc-field" name="category" maxlength="80" list="more-item-edit-categories" required /></label><datalist id="more-item-edit-categories">${categories.map((category: any) => `<option value="${escapeHtml(category)}"></option>`).join("")}</datalist><p class="form-message more-span-all" data-more-dialog-message role="status" aria-live="polite"></p></div><div class="dialog-footer"><button class="tc-button" type="button" data-more-dialog-close>Cancel</button><button class="tc-button tc-button--primary" type="submit">Save</button></div></form></dialog>`;
    }
    async createItem(form: any) {
        const name = form.elements.namedItem("name"), category = form.elements.namedItem("category");
        if (!(name instanceof HTMLInputElement) || !(category instanceof HTMLInputElement))
            return;
        try {
            await this.items.create({ name: name.value, category: category.value });
            await this.refresh();
        }
        catch (error: any) {
            this.setMessage(form, this.errorMessage(error), true);
        }
    }
    async updateItem(form: any) {
        const id = form.elements.namedItem("id"), name = form.elements.namedItem("name"), category = form.elements.namedItem("category");
        if (!(id instanceof HTMLInputElement) || !(name instanceof HTMLInputElement) || !(category instanceof HTMLInputElement))
            return;
        try {
            await this.items.update(id.value as ItemId, { name: name.value, category: category.value });
            form.closest("dialog")?.close();
            await this.refresh();
        }
        catch (error: any) {
            this.setDialogMessage(form, this.errorMessage(error));
        }
    }
    openItemDialog(id: any) {
        if (!this.container)
            return;
        const entry = this.itemEntries.find((candidate: any) => candidate.item.id === id);
        const dialog = this.container.querySelector("[data-more-item-dialog]");
        const form = dialog?.querySelector("[data-more-item-edit-form]");
        if (!entry || !dialog || !form)
            return;
        this.setInput(form, "id", entry.item.id);
        this.setInput(form, "name", entry.item.name);
        this.setInput(form, "category", Application.ItemCategories.value(entry.item));
        this.setDialogMessage(form, "");
        Accessibility.openDialog(dialog);
    }
    handleClick(event: any) {
        const target = event.target;
        if (!(target instanceof Element) || !this.container) return;
        const edit: any = target.closest("[data-more-item-edit]");
        if (edit?.dataset.moreItemEdit) { this.openItemDialog(edit.dataset.moreItemEdit); return; }
        const remove: any = target.closest("[data-more-item-delete]");
        if (remove?.dataset.moreItemDelete) { void this.deleteItem(remove.dataset.moreItemDelete); return; }
        if (target.closest("[data-more-dialog-close]")) target.closest("dialog")?.close();
    }
    handleSubmit(event: any) {
        const form = event.target;
        if (!(form instanceof HTMLFormElement)) return;
        if (form.matches("[data-more-item-create]")) { event.preventDefault(); void this.createItem(form); }
        else if (form.matches("[data-more-item-edit-form]")) { event.preventDefault(); void this.updateItem(form); }
    }
    async deleteItem(id: any) { await this.deletePermanentRecord("item", id, this.items); }
}
class MorePeopleController extends MoreSectionController {
    declare private readonly people: Application.PeopleService;
    declare private personEntries: Application.PeopleCatalogEntry[];
    constructor(people: Application.PeopleService, refresh: () => Promise<void>) {
        super(refresh);
        this.people = people;
        this.personEntries = [];
    }
    async render() { return this.renderPeople(await this.people.catalog()); }
    renderPeople(entries: any) {
        this.personEntries = entries;
        return `<section class="more-section tc-card" aria-labelledby="more-people-title">
<header class="more-section__header"><div><p class="kicker">Permanent contacts</p><h2 id="more-people-title">People</h2><p>A person remains reusable; encounters and itinerary relationships continue to belong to individual trips.</p></div><span class="tc-chip">${entries.length} ${entries.length === 1 ? "person" : "people"}</span></header>
<form class="more-create-grid" data-more-person-create novalidate>
  <label class="form-field"><span>Name</span><input class="tc-field" name="name" maxlength="120" required placeholder="e.g. Amit Sharma" /></label>
  <label class="form-field"><span>Phone</span><input class="tc-field" name="phone" maxlength="80" inputmode="tel" placeholder="Optional" /></label>
  <label class="form-field"><span>Email</span><input class="tc-field" type="email" name="email" maxlength="180" placeholder="Optional" /></label>
  <details class="more-details more-span-all"><summary>+ More</summary><div class="more-document-more"><label class="form-field"><span>Other contact</span><input class="tc-field" name="otherContact" maxlength="240" /></label><label class="form-field"><span>Social link</span><input class="tc-field" type="url" name="socialLink" maxlength="500" placeholder="https://…" /></label><label class="form-field more-span-all"><span>Notes</span><textarea class="tc-field" name="notes" maxlength="1500" rows="3"></textarea></label></div></details>
  <button class="tc-button tc-button--primary" type="submit">Add person</button>
  <p class="form-message more-span-all" data-more-message role="status" aria-live="polite"></p>
</form>
${entries.length ? `<div class="more-entity-list">${entries.map((entry: any) => this.renderPersonRow(entry)).join("")}</div>` : this.empty("No people saved yet", "Add permanent contacts here or create them explicitly from Remember; itinerary links reuse saved people.")}
      </section>${this.renderPersonDialog()}`;
    }
    renderPersonRow(entry: any) {
        const contact = [entry.person.phone, entry.person.email, entry.person.otherContact].filter(Boolean).join(" · ");
        const identityHint = contact || `ID ${String(entry.person.id).slice(-6)}`;
        const relationship = `${this.usageLabel(entry.tripCount, "trip")} · ${entry.encounterCount} ${entry.encounterCount === 1 ? "encounter" : "encounters"} · ${entry.itineraryCount} itinerary`;
        return `<article class="more-entity-row tc-list-row more-entity-row--rich" data-more-person-id="${escapeHtml(entry.person.id)}"><div><strong>${escapeHtml(entry.person.name)}</strong><small>${escapeHtml(identityHint)}</small>${entry.person.socialLink ? `<a class="more-external-link" href="${escapeHtml(entry.person.socialLink)}" target="_blank" rel="noopener noreferrer">Open social/contact link</a>` : ""}${entry.person.notes ? `<p>${escapeHtml(entry.person.notes)}</p>` : ""}<span>${escapeHtml(relationship)}</span></div><div class="more-entity-actions"><button class="tc-button tc-button--quiet" type="button" data-more-person-edit="${escapeHtml(entry.person.id)}">Edit</button><button class="tc-button tc-button--quiet" type="button" data-more-person-delete="${escapeHtml(entry.person.id)}">Delete</button></div></article>`;
    }
    renderPersonDialog() {
        return `<dialog class="tc-dialog more-dialog" data-more-person-dialog aria-labelledby="more-person-edit-title"><form method="dialog"><button class="dialog-close" aria-label="Close" value="cancel">×</button></form><form data-more-person-edit-form novalidate><input type="hidden" name="id" /><div class="dialog-header"><p class="kicker">People</p><h2 id="more-person-edit-title">Edit person</h2></div><div class="dialog-body more-dialog-grid"><label class="form-field more-span-all"><span>Name</span><input class="tc-field" name="name" maxlength="120" required /></label><label class="form-field"><span>Phone</span><input class="tc-field" name="phone" maxlength="80" inputmode="tel" /></label><label class="form-field"><span>Email</span><input class="tc-field" type="email" name="email" maxlength="180" /></label><label class="form-field"><span>Other contact</span><input class="tc-field" name="otherContact" maxlength="240" /></label><label class="form-field"><span>Social link</span><input class="tc-field" type="url" name="socialLink" maxlength="500" /></label><label class="form-field more-span-all"><span>Notes</span><textarea class="tc-field" name="notes" maxlength="1500" rows="4"></textarea></label><p class="form-message more-span-all" data-more-dialog-message role="status" aria-live="polite"></p></div><div class="dialog-footer"><button class="tc-button" type="button" data-more-dialog-close>Cancel</button><button class="tc-button tc-button--primary" type="submit">Save</button></div></form></dialog>`;
    }
    async createPerson(form: any) {
        const name = form.elements.namedItem("name"), phone = form.elements.namedItem("phone"), email = form.elements.namedItem("email"), otherContact = form.elements.namedItem("otherContact"), socialLink = form.elements.namedItem("socialLink"), notes = form.elements.namedItem("notes");
        if (!(name instanceof HTMLInputElement) || !(phone instanceof HTMLInputElement) || !(email instanceof HTMLInputElement))
            return;
        try {
            await this.people.create({ name: name.value, phone: phone.value, email: email.value, ...(otherContact instanceof HTMLInputElement ? { otherContact: otherContact.value } : {}), ...(socialLink instanceof HTMLInputElement ? { socialLink: socialLink.value } : {}), ...(notes instanceof HTMLTextAreaElement ? { notes: notes.value } : {}) });
            await this.refresh();
        }
        catch (error: any) {
            this.setMessage(form, this.errorMessage(error), true);
        }
    }
    async updatePerson(form: any) {
        const id = form.elements.namedItem("id"), name = form.elements.namedItem("name"), phone = form.elements.namedItem("phone"), email = form.elements.namedItem("email"), otherContact = form.elements.namedItem("otherContact"), socialLink = form.elements.namedItem("socialLink"), notes = form.elements.namedItem("notes");
        if (!(id instanceof HTMLInputElement) || !(name instanceof HTMLInputElement) || !(phone instanceof HTMLInputElement) || !(email instanceof HTMLInputElement))
            return;
        try {
            await this.people.update(id.value as PersonId, { name: name.value, phone: phone.value, email: email.value, ...(otherContact instanceof HTMLInputElement ? { otherContact: otherContact.value } : {}), ...(socialLink instanceof HTMLInputElement ? { socialLink: socialLink.value } : {}), ...(notes instanceof HTMLTextAreaElement ? { notes: notes.value } : {}) });
            form.closest("dialog")?.close();
            await this.refresh();
        }
        catch (error: any) {
            this.setDialogMessage(form, this.errorMessage(error));
        }
    }
    openPersonDialog(id: any) {
        if (!this.container)
            return;
        const entry = this.personEntries.find((candidate: any) => candidate.person.id === id);
        const dialog = this.container.querySelector("[data-more-person-dialog]");
        const form = dialog?.querySelector("[data-more-person-edit-form]");
        if (!entry || !dialog || !form)
            return;
        this.setInput(form, "id", entry.person.id);
        this.setInput(form, "name", entry.person.name);
        this.setInput(form, "phone", entry.person.phone ?? "");
        this.setInput(form, "email", entry.person.email ?? "");
        this.setInput(form, "otherContact", entry.person.otherContact ?? "");
        this.setInput(form, "socialLink", entry.person.socialLink ?? "");
        this.setTextarea(form, "notes", entry.person.notes ?? "");
        this.setDialogMessage(form, "");
        Accessibility.openDialog(dialog);
    }
    handleClick(event: any) {
        const target = event.target;
        if (!(target instanceof Element) || !this.container) return;
        const edit: any = target.closest("[data-more-person-edit]");
        if (edit?.dataset.morePersonEdit) { this.openPersonDialog(edit.dataset.morePersonEdit); return; }
        const remove: any = target.closest("[data-more-person-delete]");
        if (remove?.dataset.morePersonDelete) { void this.deletePerson(remove.dataset.morePersonDelete); return; }
        if (target.closest("[data-more-dialog-close]")) target.closest("dialog")?.close();
    }
    handleSubmit(event: any) {
        const form = event.target;
        if (!(form instanceof HTMLFormElement)) return;
        if (form.matches("[data-more-person-create]")) { event.preventDefault(); void this.createPerson(form); }
        else if (form.matches("[data-more-person-edit-form]")) { event.preventDefault(); void this.updatePerson(form); }
    }
    async deletePerson(id: any) { await this.deletePermanentRecord("person", id, this.people); }
}
class MoreDocumentsController extends MoreSectionController {
    declare private readonly documents: Application.DocumentService;
    declare private documentEntries: Application.DocumentCatalogEntry[];
    constructor(documents: Application.DocumentService, refresh: () => Promise<void>) {
        super(refresh);
        this.documents = documents;
        this.documentEntries = [];
    }
    async render() { return this.renderDocuments(await this.documents.catalog()); }
    renderDocuments(entries: any) {
        this.documentEntries = entries;
        return `<section class="more-section tc-card" aria-labelledby="more-documents-title">
<header class="more-section__header"><div><p class="kicker">References, not file storage</p><h2 id="more-documents-title">Documents</h2><p>Reusable records such as passports live across trips; tickets and bookings created from a trip remain owned by that trip. PDFs, scans and large files stay outside the app.</p></div><span class="tc-chip">${entries.length} ${entries.length === 1 ? "document" : "documents"}</span></header>
<form class="more-document-create" data-more-document-create novalidate>
  <div class="more-document-create__primary">
    <label class="form-field"><span>Reusable document</span><input class="tc-field" name="title" maxlength="180" required placeholder="e.g. Passport" /></label>
    <label class="form-field"><span>Type</span><select class="tc-field" name="kind">${this.documentKindOptions("other")}</select></label>
    <button class="tc-button tc-button--primary" type="submit">Add document</button>
  </div>
  <details class="more-details"><summary>+ More</summary><div class="more-document-more">
    <label class="form-field"><span>Reference number</span><input class="tc-field" name="referenceNumber" maxlength="180" /></label>
    <label class="form-field"><span>External file/link</span><input class="tc-field" type="url" name="externalUrl" maxlength="1000" placeholder="https://…" /></label>
    <label class="form-field more-span-all"><span>Notes</span><textarea class="tc-field" name="notes" maxlength="1500" rows="3"></textarea></label>
  </div></details>
  <p class="form-message" data-more-message role="status" aria-live="polite"></p>
</form>
${entries.length ? `<div class="more-entity-list">${entries.map((entry: any) => this.renderDocumentRow(entry)).join("")}</div>` : this.empty("No document records yet", "Add reusable records here. Documents created from Itinerary or Inbox can remain owned by their trip.")}
      </section>${this.renderDocumentDialog()}`;
    }
    renderDocumentRow(entry: any) {
        const document = entry.document;
        const scope = document.reusable === false ? `Trip · ${entry.ownerTrip?.name ?? "Trip-owned"}` : "Reusable across trips";
        const details = [this.documents.kindLabel(document.kind), scope, document.referenceNumber].filter(Boolean).join(" · ");
        const usage = document.reusable === false
            ? `${entry.itineraryCount} itinerary ${entry.itineraryCount === 1 ? "link" : "links"}`
            : `${this.usageLabel(entry.tripCount, "trip")} · ${entry.itineraryCount} itinerary ${entry.itineraryCount === 1 ? "link" : "links"}`;
        return `<article class="more-entity-row tc-list-row more-entity-row--rich" data-more-document-id="${escapeHtml(document.id)}"><div><strong>${escapeHtml(document.title)}</strong><small>${escapeHtml(details)}</small><span>${escapeHtml(usage)}</span>${document.externalUrl ? `<a class="more-external-link" href="${escapeHtml(document.externalUrl)}" target="_blank" rel="noopener noreferrer">Open external link</a>` : ""}</div><div class="more-entity-actions"><button class="tc-button tc-button--quiet" type="button" data-more-document-edit="${escapeHtml(document.id)}">Edit</button><button class="tc-button tc-button--quiet" type="button" data-more-document-delete="${escapeHtml(document.id)}">Delete</button></div></article>`;
    }
    renderDocumentDialog() {
        return `<dialog class="tc-dialog more-dialog" data-more-document-dialog aria-labelledby="more-document-edit-title"><form method="dialog"><button class="dialog-close" aria-label="Close" value="cancel">×</button></form><form data-more-document-edit-form novalidate><input type="hidden" name="id" /><div class="dialog-header"><p class="kicker">Documents</p><h2 id="more-document-edit-title">Edit document</h2></div><div class="dialog-body more-dialog-grid"><label class="form-field"><span>Title</span><input class="tc-field" name="title" maxlength="180" required /></label><label class="form-field"><span>Type</span><select class="tc-field" name="kind">${this.documentKindOptions("other")}</select></label><label class="form-field"><span>Reference number</span><input class="tc-field" name="referenceNumber" maxlength="180" /></label><label class="form-field"><span>External file/link</span><input class="tc-field" type="url" name="externalUrl" maxlength="1000" /></label><label class="form-field more-span-all"><span>Notes</span><textarea class="tc-field" name="notes" maxlength="1500" rows="4"></textarea></label><p class="form-message more-span-all" data-more-dialog-message role="status" aria-live="polite"></p></div><div class="dialog-footer"><button class="tc-button" type="button" data-more-dialog-close>Cancel</button><button class="tc-button tc-button--primary" type="submit">Save</button></div></form></dialog>`;
    }
    documentKindOptions(selected: any) {
        const options = [["other", "Reference"], ["passport", "Passport"], ["ticket", "Ticket"], ["booking", "Booking"], ["insurance", "Insurance"], ["permit", "Permit"]];
        return options.map(([value, label]: any) => `<option value="${value}" ${value === selected ? "selected" : ""}>${label}</option>`).join("");
    }
    async createDocument(form: any) {
        try {
            await this.documents.create(this.documentInput(form));
            await this.refresh();
        }
        catch (error: any) {
            this.setMessage(form, this.errorMessage(error), true);
        }
    }
    async updateDocument(form: any) {
        const id = form.elements.namedItem("id");
        if (!(id instanceof HTMLInputElement))
            return;
        try {
            await this.documents.update(id.value as DocumentId, this.documentInput(form));
            form.closest("dialog")?.close();
            await this.refresh();
        }
        catch (error: any) {
            this.setDialogMessage(form, this.errorMessage(error));
        }
    }
    openDocumentDialog(id: any) {
        if (!this.container)
            return;
        const entry = this.documentEntries.find((candidate: any) => candidate.document.id === id);
        const dialog = this.container.querySelector<HTMLDialogElement>("[data-more-document-dialog]");
        const form = dialog?.querySelector<HTMLFormElement>("[data-more-document-edit-form]");
        if (!entry || !dialog || !form)
            return;
        const document = entry.document;
        this.setInput(form, "id", document.id);
        this.setInput(form, "title", document.title);
        this.setInput(form, "referenceNumber", document.referenceNumber ?? "");
        this.setInput(form, "externalUrl", document.externalUrl ?? "");
        this.setTextarea(form, "notes", document.notes ?? "");
        const kind = form.elements.namedItem("kind");
        if (kind instanceof HTMLSelectElement)
            kind.value = document.kind ?? "other";
        this.setDialogMessage(form, "");
        Accessibility.openDialog(dialog);
    }
    documentInput(form: any) {
        const title = form.elements.namedItem("title"), kind = form.elements.namedItem("kind"), reference = form.elements.namedItem("referenceNumber"), external = form.elements.namedItem("externalUrl"), notes = form.elements.namedItem("notes");
        if (!(title instanceof HTMLInputElement) || !(kind instanceof HTMLSelectElement) || !(reference instanceof HTMLInputElement) || !(external instanceof HTMLInputElement) || !(notes instanceof HTMLTextAreaElement))
            throw new Error("Document form is incomplete.");
        return { title: title.value, kind: kind.value, referenceNumber: reference.value, externalUrl: external.value, notes: notes.value };
    }
    handleClick(event: any) {
        const target = event.target;
        if (!(target instanceof Element) || !this.container) return;
        const edit: any = target.closest("[data-more-document-edit]");
        if (edit?.dataset.moreDocumentEdit) { this.openDocumentDialog(edit.dataset.moreDocumentEdit); return; }
        const remove: any = target.closest("[data-more-document-delete]");
        if (remove?.dataset.moreDocumentDelete) { void this.deleteDocument(remove.dataset.moreDocumentDelete); return; }
        if (target.closest("[data-more-dialog-close]")) target.closest("dialog")?.close();
    }
    handleSubmit(event: any) {
        const form = event.target;
        if (!(form instanceof HTMLFormElement)) return;
        if (form.matches("[data-more-document-create]")) { event.preventDefault(); void this.createDocument(form); }
        else if (form.matches("[data-more-document-edit-form]")) { event.preventDefault(); void this.updateDocument(form); }
    }
    async deleteDocument(id: any) { await this.deletePermanentRecord("document", id, this.documents); }
}
class MoreExportController extends MoreSectionController {
    declare private readonly backup: Application.BackupService;
    declare private readonly destination: BackupDestination;
    constructor(
        backup: Application.BackupService,
        destination: BackupDestination,
        refresh: () => Promise<void>,
    ) {
        super(refresh);
        this.backup = backup;
        this.destination = destination;
    }
    async render() { return this.renderExport(await this.backup.summary()); }
    renderExport(summary: any) {
        const { recordCount, tripCount, databaseVersion } = summary;
        return `<section class="more-export tc-card" aria-labelledby="more-export-title">
<div class="more-export__copy"><p class="kicker">Data portability</p><h2 id="more-export-title">Backup & restore</h2><p>Create a complete structured JSON backup, or restore one by replacing the current Ayana dataset after validation.</p></div>
<div class="more-export__stats"><div><strong>${tripCount}</strong><span>${tripCount === 1 ? "trip" : "trips"}</span></div><div><strong>${recordCount}</strong><span>user records</span></div><div><strong>v${databaseVersion}</strong><span>schema</span></div></div>
<div class="more-export__action"><button class="tc-button tc-button--primary" type="button" data-more-export-json>Export JSON</button><button class="tc-button" type="button" data-more-restore-json>Restore JSON</button><input type="file" accept="application/json,.json" data-more-restore-file hidden/><p class="form-message" data-more-export-message role="status" aria-live="polite"></p></div>
<div class="more-export__note tc-panel"><strong>Restore is replace-all and transactional.</strong><p>Ayana validates the backup identity, schema, record shapes, unique keys and references before writing. Restore then replaces all current user-data stores in one transaction, so a failed restore leaves the existing database intact.</p></div>
<div class="more-export__note tc-panel"><strong>Plaintext privacy boundary.</strong><p>Manual JSON backups are plaintext and may contain journals, contacts, financial history and document references. Ayana does not upload them. Any future automatic cloud backup must either encrypt backup contents or require an explicit plaintext opt-in; silent raw-data upload is not permitted.</p></div>
      </section>`;
    }
    messageElement() { return this.container?.querySelector("[data-more-export-message]") ?? null; }
    setStatus(text: any, error: any = false) {
        const message = this.messageElement();
        if (!message) return;
        message.textContent = text;
        message.classList.toggle("is-error", error);
    }
    async downloadBackup() {
        if (!this.container) return;
        try {
            const backup = await this.backup.exportBackup(kernel.themePreference());
            const content = this.backup.encodeBackup(backup);
            const receipt = await this.destination.write({
                filename: `ayana-backup-${Application.Temporal.localIsoDate()}.json`,
                mediaType: "application/json",
                content,
            });
            this.setStatus(`${backup.data.trips?.length ?? 0} trips exported · ${this.formatBytes(receipt.bytes)}`);
        }
        catch (error: any) {
            this.setStatus(this.errorMessage(error), true);
        }
    }
    async restoreFile(file: any) {
        try {
            const text = await file.text();
            const inspected = this.backup.inspectBackup(text);
            const current = await this.backup.summary();
            const exported = Format.dateTime(inspected.exportedAt);
            const confirmed = window.confirm(`Restore backup from ${exported}?\n\nThis will replace ${current.recordCount} current user records with ${inspected.recordCount} backup records (${inspected.tripCount} trips). This cannot be merged or partially applied.`);
            if (!confirmed) { this.setStatus("Restore cancelled."); return; }
            this.setStatus("Validating and restoring…");
            const restored = await this.backup.restoreBackup(text);
            kernel.setThemePreference(restored.themePreference);
            this.setStatus(`${restored.tripCount} trips restored · ${restored.recordCount} records. Reloading…`);
            setTimeout(() => window.location.reload(), 50);
        }
        catch (error: any) {
            this.setStatus(this.errorMessage(error), true);
        }
    }
    formatBytes(value: any) { return value < 1024 ? `${value} B` : `${Math.max(1, Math.round(value / 1024))} KB`; }
    handleClick(event: any) {
        const target = event.target;
        if (!(target instanceof Element)) return;
        if (target.closest("[data-more-export-json]")) { void this.downloadBackup(); return; }
        if (target.closest("[data-more-restore-json]")) this.container?.querySelector<HTMLInputElement>("[data-more-restore-file]")?.click();
    }
    handleChange(event: any) {
        const target = event.target;
        if (!(target instanceof HTMLInputElement) || !target.matches("[data-more-restore-file]")) return;
        const file = target.files?.[0];
        target.value = "";
        if (file) void this.restoreFile(file);
    }
}
class MoreSettingsController extends MoreSectionController {
    declare private readonly settings: Application.SettingsService;
    constructor(settings: Application.SettingsService, refresh: () => Promise<void>) { super(refresh); this.settings = settings; }
    async render() { return this.renderSettings(await this.settings.getDefaultCurrency()); }
    renderSettings(defaultCurrency: any) {
        const themePreference = kernel.themePreference();
        const active = kernel.activeThemeId() === "travel-dark" ? "Dark" : "Light";
        return `<section class="more-settings tc-card" aria-labelledby="more-settings-title">
<header class="more-section__header"><div><p class="kicker">Global preferences</p><h2 id="more-settings-title">Settings</h2></div><span class="tc-chip" data-more-active-theme>${escapeHtml(active)} now</span></header>
<form class="more-settings-form" data-more-settings-form novalidate>
  <label class="form-field"><span>Theme</span><select class="tc-field" name="themePreference"><option value="system" ${themePreference === "system" ? "selected" : ""}>System</option><option value="light" ${themePreference === "light" ? "selected" : ""}>Light</option><option value="dark" ${themePreference === "dark" ? "selected" : ""}>Dark</option></select><small>Colour mode. Applies immediately.</small></label>
  <label class="form-field"><span>Default currency</span><input class="tc-field" name="defaultCurrency" minlength="3" maxlength="3" value="${escapeHtml(defaultCurrency)}" autocomplete="off" required /><small>Used only when a trip creates its first Money record. Supports three-letter currencies with two decimal places.</small></label>
  <p class="form-message" data-more-settings-message role="status" aria-live="polite"></p>
</form>
      </section>`;
    }
    async saveSetting(form: any, name: any) {
        const theme = form.elements.namedItem("themePreference"), currency = form.elements.namedItem("defaultCurrency");
        if (!(theme instanceof HTMLSelectElement) || !(currency instanceof HTMLInputElement))
            return;
        const message = form.querySelector("[data-more-settings-message]");
        try {
            if (name === "themePreference") {
                if (theme.value !== "system" && theme.value !== "light" && theme.value !== "dark")
                    throw new Error("Choose a valid theme.");
                kernel.setThemePreference(theme.value);
                const chip = this.container?.querySelector("[data-more-active-theme]");
                if (chip)
                    chip.textContent = `${kernel.activeThemeId() === "travel-dark" ? "Dark" : "Light"} now`;
            }
            if (name === "defaultCurrency") {
                const savedCurrency = await this.settings.setDefaultCurrency(currency.value);
                currency.value = savedCurrency;
            }
            if (message) {
                message.textContent = "Saved";
                message.classList.remove("is-error");
            }
        }
        catch (error: any) {
            if (message) {
                message.textContent = this.errorMessage(error);
                message.classList.add("is-error");
            }
        }
    }
    async saveSettings(form: any) {
        await this.saveSetting(form, "themePreference");
        await this.saveSetting(form, "defaultCurrency");
    }
    handleChange(event: any) {
        const target = event.target;
        if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement)) return;
        const form: any = target.closest("[data-more-settings-form]");
        if (!(form instanceof HTMLFormElement)) return;
        if (target.name === "themePreference" || target.name === "defaultCurrency") void this.saveSetting(form, target.name);
    }
    handleSubmit(event: any) {
        const form = event.target;
        if (form instanceof HTMLFormElement && form.matches("[data-more-settings-form]")) { event.preventDefault(); void this.saveSettings(form); }
    }
}
interface MoreController {
    useContainer(container: HTMLElement): void;
    render(): string | Promise<string>;
    handleClick?(event: Event): void;
    handleChange?(event: Event): void;
    handleSubmit?(event: Event): void;
}
const moreSections = () => Application.ROUTE_VOCABULARY.more.map((id) => ({ id, ...RoutePresentation.more[id] }));
export class MoreScreen {
    declare private readonly router: Application.HashRouter;
    declare private section: Application.MoreSection;
    declare private container: HTMLElement | null;
    declare private readonly controllers: Readonly<Record<Application.MoreSection, MoreController>>;
    declare private activeController: MoreController | null;
    constructor(services: import("./contracts").AppShellDependencies["more"], router: Application.HashRouter) {
        this.router = router;
        this.section = Application.ROUTE_VOCABULARY.more[0] as Application.MoreSection;
        this.container = null;
        const refresh = () => this.refresh();
        this.controllers = Object.freeze({
            items: new MoreItemsController(services.items, refresh),
            people: new MorePeopleController(services.people, refresh),
            documents: new MoreDocumentsController(services.documents, refresh),
            export: new MoreExportController(services.backup, services.backupDestination, refresh),
            settings: new MoreSettingsController(services.settings, refresh)
        });
        this.activeController = null;
    }
    async mount(container: HTMLElement, route: Extract<Application.ResolvedRoute, { kind: "more" }>): Promise<void> {
        const expectedHash = route.hash;
        this.container = container;
        this.section = route.section;
        const controller = this.controllers[route.section];
        if (!controller) throw new Error(`Unknown More section: ${route.section}`);
        this.activeController = controller;
        controller.useContainer(container);
        const body = await controller.render();
        if (window.location.hash !== expectedHash) return;
        container.innerHTML = `<div class="screen more-screen" data-screen="more" data-more-section="${escapeHtml(route.section)}">
<header class="screen-header more-header">
  <p class="eyebrow">Cross-trip resources</p>
  <h1>More</h1>
  <p>Manage permanent travel knowledge, keep a portable backup, and adjust the few preferences that apply across trips.</p>
</header>
${this.renderSectionNavigation(route.section)}
<div class="more-body" data-more-body>${body}</div>
      </div>`;
        container.onclick = (event: MouseEvent) => this.activeController?.handleClick?.(event);
        container.onchange = (event: Event) => this.activeController?.handleChange?.(event);
        container.onsubmit = (event: SubmitEvent) => this.activeController?.handleSubmit?.(event);
    }
    private renderSectionNavigation(active: Application.MoreSection): string {
        return `<nav class="more-nav tc-card tc-tabs" aria-label="More sections">${moreSections().map((section) => `<a class="more-nav__item tc-tab ${section.id === active ? "is-active" : ""}" href="${this.router.moreHash(section.id)}" ${section.id === active ? 'aria-current="page"' : ""}><strong>${escapeHtml(section.label)}</strong><small>${escapeHtml(section.description)}</small></a>`).join("")}</nav>`;
    }
    private async refresh(): Promise<void> {
        if (!this.container) return;
        const hash = this.router.moreHash(this.section);
        await this.mount(this.container, { kind: "more", name: "more", section: this.section, hash });
    }
}

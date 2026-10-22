import { openFiles } from "../views/files-sheet";
import { openIdentitySheet } from "../views/identity-sheet";
import { guessDocumentKind, splitDetail, type DocumentCatalogEntry, type PeopleCatalogEntry } from "../../application";
import type { DocumentId, DocumentKind, PersonId } from "../../domain";
import type { Screen, ScreenContext } from "../contracts";
import { closestAction, errorMessage, formValue, haptic, html, morph, type SafeHtml } from "../dom";
import { plural } from "../format";
import { icon } from "../icons";
import { confirmSheet, openSheet, toast } from "../ui";
import { adder } from "./section";

function frame(title: string, lead: string, content: SafeHtml): SafeHtml {
    return html`<div class="page">
        <nav class="topbar"><a class="topbar__back" href="#/settings">${icon("back")}<span>Settings</span></a></nav>
        <header class="page-head">
            <h1 class="page-head__title" tabindex="-1" data-focus-target>${title}</h1>
            <p class="page-head__lead">${lead}</p>
        </header>
        ${content}
    </div>`;
}

/** Everyone you've met on any journey, with their contact details. */
export class PeopleDirectoryScreen implements Screen {
    private root: HTMLElement | null = null;
    private entries: PeopleCatalogEntry[] = [];

    constructor(private readonly context: ScreenContext) {}

    async mount(root: HTMLElement): Promise<void> {
        this.root = root;
        this.context.setCaptureTarget(undefined);
        root.addEventListener("click", (event) => {
            const action = closestAction(event);
            if (!action || action.closest("dialog")) return;
            const entry = this.entries.find((candidate) => candidate.person.id === action.dataset.id);
            if (entry) this.open(entry);
        });
        root.addEventListener("submit", async (event) => {
            event.preventDefault();
            const form = event.target;
            if (!(form instanceof HTMLFormElement)) return;
            const { name, detail } = splitDetail(formValue(form, "line"));
            if (!name) return;
            try {
                await this.context.deps.people.create({ name, ...(detail ? { notes: detail } : {}) });
                haptic(6);
                this.context.changed();
                await this.refresh();
            }
            catch (error) {
                toast(errorMessage(error), undefined, "bad");
            }
        });
        await this.refresh();
    }

    async refresh(): Promise<void> {
        this.entries = await this.context.deps.people.catalog();
        if (!this.root) return;
        morph(this.root, frame("People", "Everyone from your journeys, in one place.", html`
            <section class="card">
                ${this.entries.length ? html`<ul class="cards-list" role="list">${this.entries.map((entry) => html`<li data-key="${entry.person.id}">
                    <button class="person-row" type="button" data-act="person" data-id="${entry.person.id}">
                        <span class="avatar" aria-hidden="true">${entry.person.name.charAt(0).toLocaleUpperCase()}</span>
                        <span class="person-row__text"><strong>${entry.person.name}</strong><small>${[entry.person.phone, entry.person.email, entry.tripCount ? `met on ${plural(entry.tripCount, "journey")}` : ""].filter(Boolean).join(" · ")}</small></span>
                    </button>
                </li>`)}</ul>` : html`<p class="muted">People you add on a journey appear here.</p>`}
                ${adder("person", "Name - a note", "Add a person")}
            </section>`));
    }

    private open(entry: PeopleCatalogEntry): void {
        const person = entry.person;
        const body = (message = "") => html`<form class="form">
            <label class="field field--hero"><span class="field__label">Name</span><input name="name" maxlength="120" required value="${person.name}"></label>
            <div class="field-row">
                <label class="field"><span class="field__label">Phone</span><input name="phone" type="tel" maxlength="80" value="${person.phone ?? ""}"></label>
                <label class="field"><span class="field__label">Email</span><input name="email" type="email" maxlength="180" value="${person.email ?? ""}"></label>
            </div>
            <label class="field"><span class="field__label">Other contact</span><input name="other" maxlength="240" placeholder="WhatsApp, address…" value="${person.otherContact ?? ""}"></label>
            <label class="field"><span class="field__label">Link</span><input name="social" type="url" maxlength="500" placeholder="https://" value="${person.socialLink ?? ""}"></label>
            <label class="field"><span class="field__label">Notes</span><textarea name="notes" rows="3" maxlength="1500">${person.notes ?? ""}</textarea></label>
            <p class="form__error" role="alert">${message}</p>
            <div class="sheet__actions">
                <button class="btn btn--quiet" type="button" data-act="identity">Names & duplicates</button>
                <button class="btn btn--quiet btn--danger-text" type="button" data-act="delete">Delete</button>
                <button class="btn btn--primary" type="submit">Save</button>
            </div>
        </form>`;
        openSheet({
            title: person.name,
            body: body(),
            onSubmit: async (form, sheet) => {
                try {
                    await this.context.deps.people.update(person.id, {
                        name: formValue(form, "name"), phone: formValue(form, "phone"), email: formValue(form, "email"),
                        otherContact: formValue(form, "other"), socialLink: formValue(form, "social"), notes: formValue(form, "notes"),
                    });
                    this.context.changed();
                    await this.refresh();
                    return true;
                }
                catch (error) {
                    sheet.update(body(errorMessage(error)));
                    return false;
                }
            },
            onAction: async (action, sheet) => {
                if (action.dataset.act === "identity") { void openIdentitySheet(this.context, person.id, () => this.refresh()); return true; }
                if (action.dataset.act !== "delete" || !(await confirmSheet(`Delete ${person.name}?`, "They'll be removed from your People.", "Delete", true))) return false;
                try {
                    await this.context.deps.people.delete(person.id as PersonId);
                    this.context.changed();
                    await this.refresh();
                    return true;
                }
                catch (error) {
                    sheet.update(body(errorMessage(error)));
                    return false;
                }
            },
        });
    }
}

const KINDS: ReadonlyArray<{ readonly kind: DocumentKind; readonly label: string }> = [
    { kind: "passport", label: "Passport" },
    { kind: "ticket", label: "Ticket" },
    { kind: "booking", label: "Booking" },
    { kind: "insurance", label: "Insurance" },
    { kind: "permit", label: "Permit" },
    { kind: "other", label: "Other" },
];

/** Passports, tickets and bookings: references and numbers, not files. */
export class DocumentsScreen implements Screen {
    private root: HTMLElement | null = null;
    private entries: DocumentCatalogEntry[] = [];

    constructor(private readonly context: ScreenContext) {}

    async mount(root: HTMLElement): Promise<void> {
        this.root = root;
        this.context.setCaptureTarget(undefined);
        root.addEventListener("click", (event) => {
            const action = closestAction(event);
            if (!action || action.closest("dialog")) return;
            const entry = this.entries.find((candidate) => candidate.document.id === action.dataset.id);
            if (entry) this.open(entry);
        });
        root.addEventListener("submit", async (event) => {
            event.preventDefault();
            const form = event.target;
            if (!(form instanceof HTMLFormElement)) return;
            const { name, detail } = splitDetail(formValue(form, "line"));
            if (!name) return;
            const kind = guessDocumentKind(name);
            try {
                await this.context.deps.documents.create({ title: name, kind, reusable: true, ...(detail ? { referenceNumber: detail } : {}) });
                haptic(6);
                this.context.changed();
                await this.refresh();
            }
            catch (error) {
                toast(errorMessage(error), undefined, "bad");
            }
        });
        await this.refresh();
    }

    async refresh(): Promise<void> {
        this.entries = await this.context.deps.documents.catalog();
        if (!this.root) return;
        morph(this.root, frame("Documents", "Numbers and references you might need on the road. Plans can link to them.", html`
            <section class="card">
                ${this.entries.length ? html`<ul class="cards-list" role="list">${this.entries.map((entry) => html`<li data-key="${entry.document.id}">
                    <button class="person-row" type="button" data-id="${entry.document.id}" data-act="document">
                        <span class="avatar avatar--place" aria-hidden="true">${icon(entry.document.kind === "passport" ? "passport" : "note", "icon icon--sm")}</span>
                        <span class="person-row__text"><strong>${entry.document.title}</strong><small>${[KINDS.find((option) => option.kind === entry.document.kind)?.label, entry.document.referenceNumber, entry.ownerTrip ? entry.ownerTrip.name : ""].filter(Boolean).join(" · ")}</small></span>
                    </button>
                </li>`)}</ul>` : html`<p class="muted">For example <em>Passport - Z1234567</em>.</p>`}
                ${adder("document", "Passport - number", "Add a document")}
            </section>`));
    }

    private open(entry: DocumentCatalogEntry): void {
        const document = entry.document;
        let kind = document.kind;
        const body = (message = "") => html`<form class="form">
            <label class="field field--hero"><span class="field__label">Title</span><input name="title" maxlength="180" required value="${document.title}"></label>
            <fieldset class="choices"><legend class="field__label">Kind</legend>${KINDS.map((option) => html`<button class="chip ${kind === option.kind ? "is-on" : ""}" type="button" data-act="kind" data-kind="${option.kind}">${option.label}</button>`)}</fieldset>
            <label class="field"><span class="field__label">Number or reference</span><input name="reference" maxlength="180" value="${document.referenceNumber ?? ""}"></label>
            <label class="field"><span class="field__label">Link</span><input name="url" type="url" maxlength="1000" placeholder="https://" value="${document.externalUrl ?? ""}"></label>
            <label class="field"><span class="field__label">Notes</span><textarea name="notes" rows="3" maxlength="1500">${document.notes ?? ""}</textarea></label>
            ${entry.itineraryCount ? html`<p class="muted small">Linked to ${plural(entry.itineraryCount, "plan")}.</p>` : ""}
            ${document.reusable === false ? html`<button class="btn btn--quiet" type="button" data-act="make-reusable">Keep for other journeys</button>` : ""}
            <p class="form__error" role="alert">${message}</p>
            <button class="btn btn--quiet" type="button" data-act="files">Photos, PDFs & audio</button>
            <div class="sheet__actions">
                <button class="btn btn--quiet btn--danger-text" type="button" data-act="delete">Delete</button>
                <button class="btn btn--primary" type="submit">Save</button>
            </div>
        </form>`;
        openSheet({
            title: document.title,
            body: body(),
            onSubmit: async (form, sheet) => {
                try {
                    await this.context.deps.documents.update(document.id, {
                        title: formValue(form, "title"), kind, referenceNumber: formValue(form, "reference"),
                        externalUrl: formValue(form, "url"), notes: formValue(form, "notes"),
                    });
                    this.context.changed();
                    await this.refresh();
                    return true;
                }
                catch (error) {
                    sheet.update(body(errorMessage(error)));
                    return false;
                }
            },
            onAction: async (action, sheet) => {
                if (action.dataset.act === "files") { await openFiles(this.context, document.id, document.title); return false; }
                if (action.dataset.act === "make-reusable") {
                    try {
                        await this.context.deps.documents.makeReusable(document.id);
                        this.context.changed();
                        await this.refresh();
                        return true;
                    } catch (error) { sheet.update(body(errorMessage(error))); return false; }
                }

                if (action.dataset.act === "kind") {
                    kind = action.dataset.kind as DocumentKind;
                    const values = Object.fromEntries(["title", "reference", "url", "notes"].map((name) => [name, formValue(sheet.element.querySelector("form") as HTMLFormElement, name)]));
                    sheet.update(body());
                    const next = sheet.element.querySelector("form");
                    if (next) for (const [name, value] of Object.entries(values)) {
                        const field = next.elements.namedItem(name);
                        if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) field.value = value;
                    }
                    return false;
                }
                if (action.dataset.act !== "delete" || !(await confirmSheet(`Delete ${document.title}?`, "It and its attached files will be removed from your documents.", "Delete", true))) return false;
                try {
                    await this.context.deps.documents.delete(document.id as DocumentId);
                    this.context.changed();
                    await this.refresh();
                    return true;
                }
                catch (error) {
                    sheet.update(body(errorMessage(error)));
                    return false;
                }
            },
        });
    }
}

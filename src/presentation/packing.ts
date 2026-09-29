import * as Application from "../application";
import { TripScopedController } from "./money";
import { Accessibility, Feedback, escapeHtml } from "./primitives";

const PACKING_STATE_UI: any = {
    need: { label: "Need", shortLabel: "Need", advanceLabel: "Mark ready" },
    ready: { label: "Ready", shortLabel: "Ready", advanceLabel: "Pack" },
    packed: { label: "Packed", shortLabel: "Packed", advanceLabel: "With me" },
    "with-me": { label: "With me", shortLabel: "With me", advanceLabel: "Return pack" },
    "return-packed": { label: "Return packed", shortLabel: "Return", advanceLabel: "Home" },
    home: { label: "Home", shortLabel: "Home", advanceLabel: null }
};
const PACKING_STATE_ORDER = [
    "need", "ready", "packed", "with-me", "return-packed", "home"
];
export class PackingController extends TripScopedController {
    declare private readonly packing: Application.PackingService;
    constructor(packing: Application.PackingService) {
        super();
        this.packing = packing;
    }
    render(catalog: Application.PackingCatalog): string {
        return `${this.renderPanel(catalog)}${this.renderEditorDialog()}${this.renderLibraryDialog(catalog)}`;
    }
    handleClick(container: HTMLElement, target: Element): boolean {
        const button = target.closest<HTMLElement>("[data-packing-action]");
        if (!button)
            return false;
        const action = button.dataset.packingAction;
        const tripItemId = button.dataset.packingId;
        const itemId = button.dataset.itemId;
        if (action === "library")
            (() => { const dialog = this.libraryDialog(container); if (dialog) Accessibility.openDialog(dialog); })();
        if (action === "close-library")
            this.libraryDialog(container)?.close();
        if (action === "add-library" && itemId)
            void this.addLibraryItem(container, itemId, button);
        if (action === "advance" && tripItemId)
            void this.advance(container, tripItemId, button);
        if (action === "edit" && tripItemId)
            void this.openEditor(container, tripItemId);
        if (action === "cancel-edit")
            this.editorDialog(container)?.close();
        if (action === "remove" && tripItemId)
            void this.removeFromTrip(container, tripItemId, button);
        return true;
    }
    handleChange(_container: HTMLElement, _target: HTMLInputElement): boolean {
        return false;
    }
    handleSubmit(container: HTMLElement, form: HTMLFormElement): boolean {
        if (form.matches("[data-packing-add-form]")) {
            void this.addItem(container, form);
            return true;
        }
        if (form.matches("[data-packing-edit-form]")) {
            void this.saveEdit(container, form);
            return true;
        }
        return false;
    }
    private renderPanel(catalog: any) {
        const { entries, library, summary } = catalog;
        const status = summary.total === 0
            ? "No items yet"
            : summary.notPacked === 0
                ? "Packing ready"
                : `${summary.notPacked} ${summary.notPacked === 1 ? "item" : "items"} not packed`;
        const availableLibraryCount = library.filter((entry: any) => !entry.onTrip).length;
        return `
<section class="packing tc-card" aria-labelledby="packing-title" data-packing-panel>
  <header class="packing__header">
    <div>
      <p class="kicker">Packing</p>
      <h3 id="packing-title">What travels with you</h3>
      <p>Reuse permanent items across trips while this journey keeps its own quantity, lifecycle and optional location details.</p>
    </div>
    <div class="packing__summary" aria-live="polite">
      <strong>${escapeHtml(status)}</strong>
      <span>${summary.departureReady} of ${summary.total} packed or beyond</span>
    </div>
  </header>

  <div class="packing-progress" role="progressbar" aria-label="Packing completion" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${summary.completionPercent}">
    <span style="width:${summary.completionPercent}%"></span>
  </div>

  <div class="packing-states" aria-label="Item lifecycle summary">
    ${PACKING_STATE_ORDER.map((state: any) => `
      <div class="packing-state-summary" data-packing-state-summary="${state}" data-count="${summary.counts[state]}">
        <strong>${summary.counts[state]}</strong>
        <span>${PACKING_STATE_UI[state].shortLabel}</span>
      </div>`).join("")}
  </div>

  <form class="packing-add" data-packing-add-form novalidate>
    <div class="packing-add__primary">
      <label class="form-field packing-add__name"><span>Item</span><input id="packing-new-item" class="tc-field" type="text" name="name" maxlength="120" autocomplete="off" list="packing-library-suggestions" placeholder="e.g. Sunscreen" /></label>
      <label class="form-field packing-add__category"><span>Category</span><input class="tc-field" type="text" name="category" maxlength="80" list="packing-category-suggestions" value="Miscellaneous" /></label>
      <label class="form-field packing-add__quantity"><span>Qty</span><input class="tc-field" type="number" name="quantity" min="1" max="9999" step="1" inputmode="numeric" value="1" aria-label="Quantity" /></label>
      <button class="tc-button tc-button--primary" type="submit" data-packing-add-save>Add</button>
    </div>
    <datalist id="packing-library-suggestions">${library.filter((entry: any) => !entry.onTrip).map((entry: any) => `<option value="${escapeHtml(entry.item.name)}"></option>`).join("")}</datalist>
    <datalist id="packing-category-suggestions">${catalog.categories.map((category: any) => `<option value="${escapeHtml(category)}"></option>`).join("")}</datalist>
    <div class="packing-add__secondary">
      <details class="packing-add__more">
        <summary>More</summary>
        <label><input type="checkbox" name="acquiredDuringTrip" /> Acquired during this trip</label>
      </details>
      <button class="packing-library-link" type="button" data-packing-action="library">Item library · ${library.length}${availableLibraryCount !== library.length ? ` · ${availableLibraryCount} available` : ""}</button>
    </div>
    <p class="form-error packing-add__error" data-packing-add-error role="alert" aria-live="assertive"></p>
  </form>

  ${entries.length > 0 ? `
    <div class="packing-category-list" aria-label="Packing items by category">
      ${this.groupEntriesByCategory(entries).map(({ category, entries }: any) => `<section class="packing-category"><header class="packing-category__header"><strong>${escapeHtml(category)}</strong><span>${entries.length}</span></header><div class="packing-list" role="list">${entries.map((entry: any) => this.renderEntry(entry)).join("")}</div></section>`).join("")}
    </div>` : `
    <div class="packing-empty">
      <p>No trip items yet.</p>
      <span>Add something new or reuse an item from your permanent library.</span>
    </div>`}
</section>`;
    }
    private renderEntry(entry: any) {
        const { item, tripItem } = entry;
        const id = escapeHtml(tripItem.id);
        const name = escapeHtml(item.name);
        const state = PACKING_STATE_UI[tripItem.state];
        const meta = [
            tripItem.quantity > 1 ? `Qty ${tripItem.quantity}` : null,
            tripItem.acquiredDuringTrip ? "Acquired here" : null,
            tripItem.bag ? `Bag · ${tripItem.bag}` : null,
            tripItem.location ? `At · ${tripItem.location}` : null
        ].filter((value): value is string => Boolean(value));
        return `
<article class="packing-item" role="listitem" data-packing-item="${id}" data-packing-state="${tripItem.state}">
  <div class="packing-item__body">
    <span class="packing-item__name">${name}</span>
    <small>${meta.length > 0 ? meta.map(escapeHtml).join(" · ") : "Quantity 1"}</small>
  </div>
  <div class="packing-item__controls">
    <span class="packing-item__state tc-chip" data-packing-state-label>${escapeHtml(state.label)}</span>
    ${state.advanceLabel ? `<button class="packing-item__advance" type="button" data-packing-action="advance" data-packing-id="${id}">${escapeHtml(state.advanceLabel)}</button>` : ""}
    <button class="packing-item__edit" type="button" data-packing-action="edit" data-packing-id="${id}" aria-label="Edit ${name}">Edit</button>
  </div>
</article>`;
    }
    private renderEditorDialog() {
        return `
<dialog class="packing-dialog tc-dialog" data-packing-editor aria-labelledby="packing-editor-title">
  <form data-packing-edit-form novalidate>
    <header class="trip-dialog__header">
      <div>
        <p class="kicker">Trip item</p>
        <h2 id="packing-editor-title" data-packing-editor-name>Edit item</h2>
      </div>
      <button class="dialog-close" type="button" data-packing-action="cancel-edit" aria-label="Close">×</button>
    </header>
    <div class="packing-dialog__body">
      <div class="packing-editor__primary">
        <label class="form-field">
          <span>Quantity</span>
          <input class="tc-field" type="number" name="quantity" min="1" max="9999" step="1" inputmode="numeric" required />
        </label>
        <label class="form-field">
          <span>State</span>
          <select class="tc-field" name="state" required>
            ${PACKING_STATE_ORDER.map((state: any) => `<option value="${state}">${escapeHtml(PACKING_STATE_UI[state].label)}</option>`).join("")}
          </select>
        </label>
      </div>

      <label class="packing-editor__acquired">
        <input type="checkbox" name="acquiredDuringTrip" />
        <span><strong>Acquired during this trip</strong><small>The permanent item remains reusable after this journey.</small></span>
      </label>

      <details class="packing-editor__more">
        <summary>Bag, location &amp; notes</summary>
        <div class="packing-editor__optional">
          <label class="form-field">
            <span>Bag</span>
            <input class="tc-field" type="text" name="bag" maxlength="100" autocomplete="off" placeholder="e.g. Cabin backpack" />
          </label>
          <label class="form-field">
            <span>Temporary location</span>
            <input class="tc-field" type="text" name="location" maxlength="120" autocomplete="off" placeholder="e.g. Hotel desk" />
          </label>
          <label class="form-field">
            <span>Notes</span>
            <textarea class="tc-field packing-editor__notes" name="notes" maxlength="600" rows="3" placeholder="Optional"></textarea>
          </label>
        </div>
      </details>
      <p class="form-error" data-packing-edit-error role="alert" aria-live="assertive"></p>
    </div>
    <footer class="packing-dialog__footer">
      <button class="tc-button tc-button--danger-quiet packing-dialog__remove" type="button" data-packing-action="remove">Remove from trip</button>
      <span class="packing-dialog__spacer"></span>
      <button class="tc-button" type="button" data-packing-action="cancel-edit">Cancel</button>
      <button class="tc-button tc-button--primary" type="submit" data-packing-edit-save>Save</button>
    </footer>
  </form>
</dialog>`;
    }
    private renderLibraryDialog(catalog: any) {
        return `
<dialog class="packing-library-dialog tc-dialog" data-packing-library-dialog aria-labelledby="packing-library-title">
  <header class="trip-dialog__header">
    <div>
      <p class="kicker">Permanent items</p>
      <h2 id="packing-library-title">Item library</h2>
    </div>
    <button class="dialog-close" type="button" data-packing-action="close-library" aria-label="Close">×</button>
  </header>
  <div class="packing-library-dialog__body">
    <p class="packing-library-dialog__intro">Items are stored once and can be reused across trips. Removing an item from this trip does not remove it from the library.</p>
    ${catalog.library.length > 0 ? `
      <div class="packing-library-list" role="list">
        ${catalog.library.map(({ item, onTrip }: any) => `
          <div class="packing-library-row" role="listitem" data-library-item="${escapeHtml(item.id)}">
            <span><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(Application.ItemCategories.value(item))}</small></span>
            <button class="tc-button" type="button" data-packing-action="add-library" data-item-id="${escapeHtml(item.id)}"${onTrip ? " disabled" : ""}>${onTrip ? "Added" : "Add"}</button>
          </div>`).join("")}
      </div>` : `
      <div class="packing-library-empty">
        <p>Your library is empty.</p>
        <span>It grows automatically as you add items to trips.</span>
      </div>`}
  </div>
</dialog>`;
    }
    private async addItem(container: any, form: any) {
        const tripId = this.tripId;
        const save = form.querySelector("[data-packing-add-save]");
        if (!tripId || save?.disabled)
            return;
        if (save)
            save.disabled = true;
        this.setAddError(form, "");
        try {
            const data = new FormData(form);
            const created = await this.packing.add(tripId, {
                name: String(data.get("name") ?? ""),
                category: String(data.get("category") ?? ""),
                quantity: Number(data.get("quantity") ?? 1),
                acquiredDuringTrip: data.get("acquiredDuringTrip") === "on"
            });
            await this.refresh(container, tripId, { selector: `[data-packing-item="${created.tripItem.id}"]`, kind: "enter" });
            container.querySelector('[data-packing-add-form] input[name="name"]')?.focus();
        }
        catch (error: any) {
            const message = error instanceof Application.PackingValidationError
                ? error.message
                : "The item could not be added. Please try again.";
            if (!(error instanceof Application.PackingValidationError))
                console.error("Packing item creation failed.", error);
            this.setAddError(form, message);
        }
        finally {
            if (save)
                save.disabled = false;
        }
    }
    private async addLibraryItem(container: any, itemId: any, button: any) {
        const tripId = this.tripId;
        if (!tripId || button.disabled)
            return;
        button.disabled = true;
        try {
            const created = await this.packing.addLibraryItem(tripId, itemId);
            this.libraryDialog(container)?.close();
            await this.refresh(container, tripId, { selector: `[data-packing-item="${created.tripItem.id}"]`, kind: "enter" });
        }
        catch (error: any) {
            if (error instanceof Application.PackingValidationError) {
                console.warn(error.message);
            }
            else {
                console.error("Library item could not be added to trip.", error);
            }
            button.disabled = false;
        }
    }
    private async advance(container: any, tripItemId: any, button: any) {
        const tripId = this.tripId;
        if (!tripId || button.disabled)
            return;
        button.disabled = true;
        try {
            const tripItem = await this.packing.getTripItem(tripItemId);
            if (!tripItem || tripItem.tripId !== tripId)
                return;
            await this.packing.advance(tripItemId);
            await this.refresh(container, tripId, { selector: `[data-packing-item="${tripItemId}"]`, kind: "state" });
            Accessibility.announce("Packing item updated.");
        }
        catch (error: any) {
            console.error("Packing lifecycle update failed.", error);
            button.disabled = false;
        }
    }
    private async openEditor(container: any, tripItemId: any) {
        const tripId = this.tripId;
        try {
            const tripItem = await this.packing.getTripItem(tripItemId);
            if (!tripId || !tripItem || tripItem.tripId !== tripId)
                return;
            const item = await this.packing.getItem(tripItem.itemId);
            const dialog = this.editorDialog(container);
            const form = dialog?.querySelector("[data-packing-edit-form]");
            if (!item || !dialog || !form)
                return;
            form.dataset.packingId = tripItem.id;
            const heading = dialog.querySelector("[data-packing-editor-name]");
            if (heading)
                heading.textContent = item.name;
            form.elements.namedItem("quantity")?.setAttribute("value", String(tripItem.quantity));
            const quantity = form.elements.namedItem("quantity");
            const state = form.elements.namedItem("state");
            const acquired = form.elements.namedItem("acquiredDuringTrip");
            const bag = form.elements.namedItem("bag");
            const location = form.elements.namedItem("location");
            const notes = form.elements.namedItem("notes");
            const remove = form.querySelector('[data-packing-action="remove"]');
            if (quantity)
                quantity.value = String(tripItem.quantity);
            if (state)
                state.value = tripItem.state;
            if (acquired)
                acquired.checked = tripItem.acquiredDuringTrip;
            if (bag)
                bag.value = tripItem.bag ?? "";
            if (location)
                location.value = tripItem.location ?? "";
            if (notes)
                notes.value = tripItem.notes ?? "";
            if (remove)
                remove.dataset.packingId = tripItem.id;
            this.setEditError(form, "");
            Accessibility.openDialog(dialog);
            window.setTimeout(() => quantity?.focus(), 0);
        }
        catch (error: any) {
            console.error("Packing item could not be opened.", error);
        }
    }
    private async saveEdit(container: any, form: any) {
        const tripId = this.tripId;
        const tripItemId = form.dataset.packingId;
        const save = form.querySelector("[data-packing-edit-save]");
        if (!tripId || !tripItemId || save?.disabled)
            return;
        if (save)
            save.disabled = true;
        this.setEditError(form, "");
        try {
            const existing = await this.packing.getTripItem(tripItemId);
            if (!existing || existing.tripId !== tripId)
                throw new Error("Trip item not found.");
            const data = new FormData(form);
            await this.packing.updateTripItem(tripItemId, {
                quantity: Number(data.get("quantity") ?? 1),
                state: String(data.get("state") ?? "need"),
                acquiredDuringTrip: data.get("acquiredDuringTrip") === "on",
                bag: String(data.get("bag") ?? ""),
                location: String(data.get("location") ?? ""),
                notes: String(data.get("notes") ?? "")
            });
            this.editorDialog(container)?.close();
            await this.refresh(container, tripId, { selector: `[data-packing-item="${tripItemId}"]`, kind: "state" });
        }
        catch (error: any) {
            const message = error instanceof Application.PackingValidationError
                ? error.message
                : "The item could not be saved. Please try again.";
            if (!(error instanceof Application.PackingValidationError))
                console.error("Packing item edit failed.", error);
            this.setEditError(form, message);
        }
        finally {
            if (save)
                save.disabled = false;
        }
    }
    private async removeFromTrip(container: any, tripItemId: any, button: any) {
        const tripId = this.tripId;
        if (!tripId || button.disabled)
            return;
        button.disabled = true;
        const row = container.querySelector(`[data-packing-item="${tripItemId}"]`);
        try {
            const existing = await this.packing.getTripItem(tripItemId);
            if (!existing || existing.tripId !== tripId) {
                button.disabled = false;
                return;
            }
            this.editorDialog(container)?.close();
            await Feedback.leave(row);
            await this.packing.removeFromTrip(tripItemId);
            await this.refresh(container, tripId);
            Accessibility.announce("Packing item removed from trip.");
        }
        catch (error: any) {
            row?.classList.remove("is-leaving");
            console.error("Packing item could not be removed from trip.", error);
            button.disabled = false;
        }
    }
    private groupEntriesByCategory(entries: any) {
        const groups: Map<any, any> = new Map();
        entries.forEach((entry: any) => {
            const category = Application.ItemCategories.value(entry.item);
            const group = groups.get(category) ?? [];
            group.push(entry);
            groups.set(category, group);
        });
        const preferred = Application.ItemCategories.defaults;
        return Array.from(groups, ([category, groupEntries]: any) => ({ category, entries: groupEntries }))
            .sort((a: any, b: any) => {
            const ai = preferred.indexOf(a.category), bi = preferred.indexOf(b.category);
            if (ai >= 0 || bi >= 0)
                return (ai < 0 ? Number.MAX_SAFE_INTEGER : ai) - (bi < 0 ? Number.MAX_SAFE_INTEGER : bi);
            return a.category.localeCompare(b.category, undefined, { sensitivity: "base" });
        });
    }
    private async refresh(container: any, tripId: any, feedback: any = undefined) {
        if (this.tripId !== tripId)
            return;
        const region = container.querySelector("[data-packing-region]");
        if (!region)
            return;
        const catalog = await this.packing.catalog(tripId);
        if (this.tripId !== tripId)
            return;
        region.innerHTML = this.render(catalog);
        Feedback.reveal(region, feedback);
        await this.notifyTripDataChanged(container, tripId);
    }
    private setAddError(form: any, message: any) {
        const error = form.querySelector("[data-packing-add-error]");
        if (error)
            error.textContent = message;
    }
    private setEditError(form: any, message: any) {
        const error = form.querySelector("[data-packing-edit-error]");
        if (error)
            error.textContent = message;
    }
    private editorDialog(container: any) {
        return container.querySelector("[data-packing-editor]");
    }
    private libraryDialog(container: any) {
        return container.querySelector("[data-packing-library-dialog]");
    }
}

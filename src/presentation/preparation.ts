import * as Application from "../application";
import { TripScopedController } from "./money";
import { Accessibility, escapeHtml } from "./primitives";

export class PreparationController extends TripScopedController {
    declare private readonly preparation: Application.PreparationService;
    constructor(preparation: Application.PreparationService) {
        super();
        this.preparation = preparation;
    }
    render(catalog: Application.PreparationCatalog): string {
        return `${this.renderPanel(catalog)}${this.renderEditorDialog()}`;
    }
    handleClick(container: HTMLElement, target: Element): boolean {
        const button = target.closest<HTMLElement>("[data-preparation-action]");
        if (!button)
            return false;
        const action = button.dataset.preparationAction;
        const taskId = button.dataset.preparationId;
        if (action === "edit" && taskId)
            void this.openEditor(container, taskId);
        if (action === "cancel-edit")
            this.editorDialog(container)?.close();
        if (action === "delete" && taskId)
            void this.deleteTask(container, taskId, button);
        return true;
    }
    handleChange(container: HTMLElement, target: HTMLInputElement): boolean {
        if (!target.matches("[data-preparation-toggle]"))
            return false;
        const taskId = target.dataset.preparationId;
        if (taskId)
            void this.toggleTask(container, taskId, target.checked, target);
        return true;
    }
    handleSubmit(container: HTMLElement, form: HTMLFormElement): boolean {
        if (form.matches("[data-preparation-add-form]")) {
            void this.addTask(container, form);
            return true;
        }
        if (form.matches("[data-preparation-edit-form]")) {
            void this.saveEdit(container, form);
            return true;
        }
        return false;
    }
    private renderPanel(catalog: any) {
        const { items, summary } = catalog;
        const statusLabel = summary.total === 0
            ? "No tasks yet"
            : summary.complete
                ? "Preparation complete"
                : `${summary.outstanding} ${summary.outstanding === 1 ? "task" : "tasks"} outstanding`;
        return `
<section class="preparation tc-card" aria-labelledby="preparation-title" data-preparation-panel>
  <header class="preparation__header">
    <div>
      <p class="kicker">Preparation</p>
      <h3 id="preparation-title">Before you go</h3>
      <p>Keep concrete pre-departure obligations here. Complete them once; other surfaces can derive their status later.</p>
    </div>
    <div class="preparation__summary" aria-live="polite">
      <strong>${escapeHtml(statusLabel)}</strong>
      <span>${summary.completed} of ${summary.total} complete</span>
    </div>
  </header>

  <div class="preparation-progress tc-progress" role="progressbar" aria-label="Preparation completion" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${summary.completionPercent}">
    <span style="width:${summary.completionPercent}%"></span>
  </div>

  <form class="preparation-add" data-preparation-add-form novalidate>
    <label class="visually-hidden" for="preparation-new-task">Add preparation task</label>
    <input id="preparation-new-task" class="tc-field" type="text" name="title" maxlength="180" autocomplete="off" placeholder="Add a preparation task…" />
    <button class="tc-button tc-button--primary" type="submit" data-preparation-add-save>Add</button>
    <p class="form-error preparation-add__error" data-preparation-add-error role="alert" aria-live="assertive"></p>
  </form>

  ${items.length > 0 ? `
    <div class="preparation-list" role="list" aria-label="Preparation tasks">
      ${items.map((task: any) => this.renderTask(task)).join("")}
    </div>` : `
    <div class="preparation-empty">
      <p>No preparation tasks yet.</p>
      <span>Examples: confirm accommodation, download a ticket, arrange medicines.</span>
    </div>`}
</section>`;
    }
    private renderTask(task: any) {
        const id = escapeHtml(task.id);
        const title = escapeHtml(task.title);
        return `
<div class="preparation-task${task.completed ? " is-complete" : ""}" role="listitem" data-preparation-task="${id}">
  <label class="preparation-task__check">
    <input type="checkbox" data-preparation-toggle data-preparation-id="${id}"${task.completed ? " checked" : ""} aria-label="Mark ${title} ${task.completed ? "not complete" : "complete"}" />
    <span aria-hidden="true"></span>
  </label>
  <div class="preparation-task__body">
    <span class="preparation-task__title">${title}</span>
    ${task.completed ? '<small>Completed</small>' : '<small>Needs attention</small>'}
  </div>
  <button class="preparation-task__edit" type="button" data-preparation-action="edit" data-preparation-id="${id}" aria-label="Edit ${title}">Edit</button>
</div>`;
    }
    private renderEditorDialog() {
        return `
<dialog class="preparation-dialog tc-dialog" data-preparation-editor aria-labelledby="preparation-editor-title">
  <form data-preparation-edit-form novalidate>
    <header class="trip-dialog__header">
      <div>
        <p class="kicker">Preparation</p>
        <h2 id="preparation-editor-title">Edit task</h2>
      </div>
      <button class="dialog-close" type="button" data-preparation-action="cancel-edit" aria-label="Close">×</button>
    </header>
    <div class="preparation-dialog__body">
      <label class="form-field">
        <span>Task</span>
        <input class="tc-field" type="text" name="title" maxlength="180" autocomplete="off" required />
      </label>
      <p class="form-error" data-preparation-edit-error role="alert" aria-live="assertive"></p>
    </div>
    <footer class="preparation-dialog__footer">
      <button class="tc-button tc-button--danger-quiet preparation-dialog__delete" type="button" data-preparation-action="delete">Delete task</button>
      <span class="preparation-dialog__spacer"></span>
      <button class="tc-button" type="button" data-preparation-action="cancel-edit">Cancel</button>
      <button class="tc-button tc-button--primary" type="submit" data-preparation-edit-save>Save</button>
    </footer>
  </form>
</dialog>`;
    }
    private async addTask(container: any, form: any) {
        const tripId = this.tripId;
        const save = form.querySelector("[data-preparation-add-save]");
        if (!tripId || save?.disabled)
            return;
        if (save)
            save.disabled = true;
        this.setAddError(form, "");
        try {
            const data = new FormData(form);
            await this.preparation.create(tripId, { title: String(data.get("title") ?? "") });
            await this.refresh(container, tripId);
            container.querySelector('[data-preparation-add-form] input[name="title"]')?.focus();
        }
        catch (error: any) {
            const message = error instanceof Application.PreparationValidationError
                ? error.message
                : "The preparation task could not be added. Please try again.";
            if (!(error instanceof Application.PreparationValidationError)) {
                console.error("Preparation task creation failed.", error);
            }
            this.setAddError(form, message);
        }
        finally {
            if (save)
                save.disabled = false;
        }
    }
    private async toggleTask(container: any, taskId: any, completed: any, checkbox: any) {
        const tripId = this.tripId;
        if (!tripId || checkbox.disabled)
            return;
        checkbox.disabled = true;
        try {
            const task = await this.preparation.get(taskId);
            if (!task || task.tripId !== tripId)
                return;
            await this.preparation.setCompleted(taskId, completed);
            await this.refresh(container, tripId);
            Accessibility.announce(completed ? "Preparation task completed." : "Preparation task reopened.");
        }
        catch (error: any) {
            console.error("Preparation task update failed.", error);
            checkbox.checked = !completed;
            checkbox.disabled = false;
        }
    }
    private async openEditor(container: any, taskId: any) {
        const tripId = this.tripId;
        try {
            const task = await this.preparation.get(taskId);
            const dialog = this.editorDialog(container);
            const form = dialog?.querySelector("[data-preparation-edit-form]");
            if (!tripId || !task || task.tripId !== tripId || !dialog || !form)
                return;
            form.dataset.preparationId = task.id;
            this.setEditError(form, "");
            const title = form.elements.namedItem("title");
            const remove = form.querySelector('[data-preparation-action="delete"]');
            if (title)
                title.value = task.title;
            if (remove)
                remove.dataset.preparationId = task.id;
            Accessibility.openDialog(dialog);
            window.setTimeout(() => title?.focus(), 0);
        }
        catch (error: any) {
            console.error("Preparation task could not be opened.", error);
        }
    }
    private async saveEdit(container: any, form: any) {
        const tripId = this.tripId;
        const taskId = form.dataset.preparationId;
        const save = form.querySelector("[data-preparation-edit-save]");
        if (!tripId || !taskId || save?.disabled)
            return;
        if (save)
            save.disabled = true;
        this.setEditError(form, "");
        try {
            const task = await this.preparation.get(taskId);
            if (!task || task.tripId !== tripId)
                throw new Error("Preparation task not found.");
            const data = new FormData(form);
            await this.preparation.update(taskId, { title: String(data.get("title") ?? "") });
            this.editorDialog(container)?.close();
            await this.refresh(container, tripId);
        }
        catch (error: any) {
            const message = error instanceof Application.PreparationValidationError
                ? error.message
                : "The preparation task could not be saved. Please try again.";
            if (!(error instanceof Application.PreparationValidationError)) {
                console.error("Preparation task edit failed.", error);
            }
            this.setEditError(form, message);
        }
        finally {
            if (save)
                save.disabled = false;
        }
    }
    private async deleteTask(container: any, taskId: any, button: any) {
        const tripId = this.tripId;
        if (!tripId || button.disabled)
            return;
        button.disabled = true;
        try {
            const task = await this.preparation.get(taskId);
            if (!task || task.tripId !== tripId)
                return;
            await this.preparation.delete(taskId);
            this.editorDialog(container)?.close();
            await this.refresh(container, tripId);
            Accessibility.announce("Preparation task deleted.");
        }
        catch (error: any) {
            console.error("Preparation task deletion failed.", error);
            button.disabled = false;
        }
    }
    private async refresh(container: any, tripId: any) {
        if (this.tripId !== tripId)
            return;
        const region = container.querySelector("[data-preparation-region]");
        if (!region)
            return;
        const catalog = await this.preparation.catalog(tripId);
        if (this.tripId !== tripId)
            return;
        region.innerHTML = this.render(catalog);
        await this.notifyTripDataChanged(container, tripId);
    }
    private setAddError(form: any, message: any) {
        const error = form.querySelector("[data-preparation-add-error]");
        if (error)
            error.textContent = message;
    }
    private setEditError(form: any, message: any) {
        const error = form.querySelector("[data-preparation-edit-error]");
        if (error)
            error.textContent = message;
    }
    private editorDialog(container: any) {
        return container.querySelector("[data-preparation-editor]");
    }
}

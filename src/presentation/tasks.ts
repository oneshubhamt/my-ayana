import * as Application from "../application";
import { Format } from "./format";
import { TripScopedController } from "./money";
import { Accessibility, escapeHtml } from "./primitives";

export class TaskController extends TripScopedController {
    declare private readonly tasks: Application.TaskService;
    declare private timeZone: string;
    constructor(tasks: Application.TaskService) {
        super();
        this.tasks = tasks;
    }
    render(catalog: Application.TaskCatalog): string { this.timeZone = catalog.timeZone ?? Application.Temporal.systemTimeZone(); return `${this.renderPanel(catalog)}${this.renderEditorDialog()}`; }
    handleClick(container: HTMLElement, target: Element): boolean {
        const button = target.closest<HTMLElement>("[data-task-action]");
        if (!button) return false;
        const action = button.dataset.taskAction;
        const id = button.dataset.taskId;
        if (action === "edit" && id) void this.openEditor(container, id);
        if (action === "cancel-edit") this.editorDialog(container)?.close();
        if (action === "delete" && id) void this.deleteTask(container, id, button);
        return true;
    }
    handleChange(container: HTMLElement, target: HTMLInputElement): boolean {
        if (!target.matches("[data-task-toggle]")) return false;
        const id = target.dataset.taskId;
        if (id) void this.toggleTask(container, id, target.checked, target);
        return true;
    }
    handleSubmit(container: HTMLElement, form: HTMLFormElement): boolean {
        if (form.matches("[data-task-add-form]")) { void this.addTask(container, form); return true; }
        if (form.matches("[data-task-edit-form]")) { void this.saveEdit(container, form); return true; }
        return false;
    }
    private renderPanel(catalog: any) {
        const { items, summary } = catalog;
        const statusLabel = summary.total === 0 ? "No tasks yet" : summary.complete ? "Tasks complete" : `${summary.outstanding} ${summary.outstanding === 1 ? "task" : "tasks"} outstanding`;
        return `
<section class="preparation tc-card tasks-panel" aria-labelledby="tasks-title" data-task-panel>
  <header class="preparation__header">
    <div><p class="kicker">Tasks</p><h3 id="tasks-title">Operational actions</h3><p>Use Tasks for things to do during the trip or stay. Preparation remains only for getting ready; Goals remain outcomes to achieve.</p></div>
    <div class="preparation__summary" aria-live="polite"><strong>${escapeHtml(statusLabel)}</strong><span>${summary.importantOutstanding ? `${summary.importantOutstanding} important · ` : ""}${summary.completed} of ${summary.total} complete</span></div>
  </header>
  <div class="preparation-progress tc-progress" role="progressbar" aria-label="Task completion" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${summary.completionPercent}"><span style="width:${summary.completionPercent}%"></span></div>
  <form class="preparation-add" data-task-add-form novalidate>
    <label class="visually-hidden" for="task-new-title">Add task</label>
    <input id="task-new-title" class="tc-field" type="text" name="title" maxlength="180" autocomplete="off" placeholder="Add a task…" />
    <button class="tc-button tc-button--primary" type="submit" data-task-add-save>Add</button>
    <p class="form-error preparation-add__error" data-task-add-error role="alert" aria-live="assertive"></p>
  </form>
  ${items.length ? `<div class="preparation-list" role="list" aria-label="Trip tasks">${items.map((task: any) => this.renderTask(task)).join("")}</div>` : `<div class="preparation-empty"><p>No operational tasks yet.</p><span>Examples: call the landlord, submit a document, buy groceries, follow up with someone.</span></div>`}
</section>`;
    }
    private renderTask(task: any) {
        const id = escapeHtml(task.id);
        const title = escapeHtml(task.title);
        const meta = [task.priority === "important" ? "Important" : "", task.dueAt ? `Due ${Format.compactDateTime(task.dueAt, false, this.timeZone)}` : "", task.completed ? "Completed" : ""].filter(Boolean).join(" · ") || "Open task";
        return `<div class="preparation-task${task.completed ? " is-complete" : ""}" role="listitem" data-task-row="${id}"><label class="preparation-task__check"><input type="checkbox" data-task-toggle data-task-id="${id}"${task.completed ? " checked" : ""} aria-label="Mark ${title} ${task.completed ? "not complete" : "complete"}"/><span aria-hidden="true"></span></label><div class="preparation-task__body"><span class="preparation-task__title">${title}</span><small>${escapeHtml(meta)}</small></div><button class="preparation-task__edit" type="button" data-task-action="edit" data-task-id="${id}" aria-label="Edit ${title}">Edit</button></div>`;
    }
    private renderEditorDialog() {
        return `<dialog class="preparation-dialog tc-dialog" data-task-editor aria-labelledby="task-editor-title"><form data-task-edit-form novalidate><header class="trip-dialog__header"><div><p class="kicker">Task</p><h2 id="task-editor-title">Edit task</h2></div><button class="dialog-close" type="button" data-task-action="cancel-edit" aria-label="Close">×</button></header><div class="preparation-dialog__body"><label class="form-field"><span>Task</span><input class="tc-field" type="text" name="title" maxlength="180" autocomplete="off" required/></label><label class="form-field"><span>Due</span><input class="tc-field" type="datetime-local" name="dueAtLocal"/></label><label class="form-field"><span>Priority</span><select class="tc-field" name="priority"><option value="normal">Normal</option><option value="important">Important</option></select></label><label class="form-field"><span>Note</span><textarea class="tc-field" name="note" rows="3" maxlength="1200"></textarea></label><p class="form-error" data-task-edit-error role="alert" aria-live="assertive"></p></div><footer class="preparation-dialog__footer"><button class="tc-button tc-button--danger-quiet preparation-dialog__delete" type="button" data-task-action="delete">Delete task</button><span class="preparation-dialog__spacer"></span><button class="tc-button" type="button" data-task-action="cancel-edit">Cancel</button><button class="tc-button tc-button--primary" type="submit" data-task-edit-save>Save</button></footer></form></dialog>`;
    }
    private async addTask(container: any, form: any) {
        const tripId = this.tripId;
        const save = form.querySelector("[data-task-add-save]");
        if (!tripId || save?.disabled) return;
        if (save) save.disabled = true;
        this.setError(form, "[data-task-add-error]", "");
        try {
            const data = new FormData(form);
            await this.tasks.create(tripId, { title: String(data.get("title") ?? "") });
            await this.refresh(container, tripId);
            container.querySelector('[data-task-add-form] input[name="title"]')?.focus();
            Accessibility.announce("Task added.");
        } catch (error: any) {
            this.setError(form, "[data-task-add-error]", error instanceof Application.TaskValidationError ? error.message : "The task could not be added. Please try again.");
            if (!(error instanceof Application.TaskValidationError)) console.error("Task creation failed.", error);
        } finally { if (save) save.disabled = false; }
    }
    private async toggleTask(container: any, id: any, completed: any, checkbox: any) {
        const tripId = this.tripId;
        if (!tripId || checkbox.disabled) return;
        checkbox.disabled = true;
        try {
            const task = await this.tasks.get(id);
            if (!task || task.tripId !== tripId) return;
            await this.tasks.setCompleted(id, completed);
            await this.refresh(container, tripId);
            Accessibility.announce(completed ? "Task completed." : "Task reopened.");
        } catch (error: any) { console.error("Task update failed.", error); checkbox.checked = !completed; checkbox.disabled = false; }
    }
    private async openEditor(container: any, id: any) {
        const tripId = this.tripId;
        const task = await this.tasks.get(id);
        const dialog = this.editorDialog(container);
        const form = dialog?.querySelector("[data-task-edit-form]");
        if (!tripId || !task || task.tripId !== tripId || !dialog || !form) return;
        form.dataset.taskId = task.id;
        const title = form.elements.namedItem("title"), due = form.elements.namedItem("dueAtLocal"), priority = form.elements.namedItem("priority"), note = form.elements.namedItem("note");
        if (title instanceof HTMLInputElement) title.value = task.title;
        if (due instanceof HTMLInputElement) due.value = Format.localDateTimeInput(task.dueAt, this.timeZone);
        if (priority instanceof HTMLSelectElement) priority.value = task.priority ?? "normal";
        if (note instanceof HTMLTextAreaElement) note.value = task.note ?? "";
        const remove = form.querySelector('[data-task-action="delete"]');
        if (remove) remove.dataset.taskId = task.id;
        this.setError(form, "[data-task-edit-error]", "");
        Accessibility.openDialog(dialog);
        window.setTimeout(() => title?.focus(), 0);
    }
    private async saveEdit(container: any, form: any) {
        const tripId = this.tripId, id = form.dataset.taskId, save = form.querySelector("[data-task-edit-save]");
        if (!tripId || !id || save?.disabled) return;
        if (save) save.disabled = true;
        this.setError(form, "[data-task-edit-error]", "");
        try {
            const task = await this.tasks.get(id);
            if (!task || task.tripId !== tripId) throw new Error("Task not found.");
            const data = new FormData(form);
            await this.tasks.update(id, { title: String(data.get("title") ?? ""), dueAtLocal: String(data.get("dueAtLocal") ?? ""), priority: String(data.get("priority") ?? "normal"), note: String(data.get("note") ?? "") });
            this.editorDialog(container)?.close();
            await this.refresh(container, tripId);
        } catch (error: any) {
            this.setError(form, "[data-task-edit-error]", error instanceof Application.TaskValidationError ? error.message : "The task could not be saved. Please try again.");
            if (!(error instanceof Application.TaskValidationError)) console.error("Task edit failed.", error);
        } finally { if (save) save.disabled = false; }
    }
    private async deleteTask(container: any, id: any, button: any) {
        const tripId = this.tripId;
        if (!tripId || button.disabled) return;
        button.disabled = true;
        try {
            const task = await this.tasks.get(id);
            if (!task || task.tripId !== tripId) return;
            await this.tasks.delete(id);
            this.editorDialog(container)?.close();
            await this.refresh(container, tripId);
            Accessibility.announce("Task deleted.");
        } catch (error: any) { console.error("Task deletion failed.", error); button.disabled = false; }
    }
    private async refresh(container: any, tripId: any) {
        if (this.tripId !== tripId) return;
        const region = container.querySelector("[data-task-region]");
        if (!region) return;
        const catalog = await this.tasks.catalog(tripId);
        if (this.tripId !== tripId) return;
        region.innerHTML = this.render(catalog);
        await this.notifyTripDataChanged(container, tripId);
    }
    private setError(form: any, selector: any, message: any) { const error = form.querySelector(selector); if (error) error.textContent = message; }
    private editorDialog(container: any) { return container.querySelector("[data-task-editor]"); }
}

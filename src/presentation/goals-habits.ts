import * as Application from "../application";
import { Format } from "./format";
import { TripScopedController } from "./money";
import { Accessibility, Feedback, escapeHtml } from "./primitives";

export class GoalsHabitsController extends TripScopedController {
    declare private readonly service: Application.GoalsHabitsService;
    constructor(service: Application.GoalsHabitsService) {
        super();
        this.service = service;
    }
    render(catalog: Application.GoalsHabitsCatalog): string {
        return `${this.renderPanel(catalog)}${this.renderGoalDialog()}${this.renderHabitDialog()}`;
    }
    handleClick(container: HTMLElement, target: Element): boolean {
        const goalButton = target.closest<HTMLElement>("[data-goal-action]");
        if (goalButton) {
            const action = goalButton.dataset.goalAction;
            const id = goalButton.dataset.goalId;
            if (action === "edit" && id)
                void this.openGoalEditor(container, id);
            if (action === "cancel-edit")
                this.goalDialog(container)?.close();
            if (action === "delete" && id)
                void this.deleteGoal(container, id, goalButton);
            return true;
        }
        const habitButton = target.closest<HTMLElement>("[data-habit-action]");
        if (!habitButton)
            return false;
        const action = habitButton.dataset.habitAction;
        const id = habitButton.dataset.habitId;
        if (action === "edit" && id)
            void this.openHabitEditor(container, id);
        if (action === "cancel-edit")
            this.habitDialog(container)?.close();
        if (action === "delete" && id)
            void this.deleteHabit(container, id, habitButton);
        return true;
    }
    handleChange(container: HTMLElement, target: HTMLInputElement): boolean {
        if (!(target instanceof HTMLInputElement) || !target.matches("[data-goal-toggle]"))
            return false;
        const id = target.dataset.goalId;
        if (id)
            void this.toggleGoal(container, id, target.checked, target);
        return true;
    }
    handleSubmit(container: HTMLElement, form: HTMLFormElement): boolean {
        if (form.matches("[data-goal-add-form]")) {
            void this.addGoal(container, form);
            return true;
        }
        if (form.matches("[data-goal-edit-form]")) {
            void this.saveGoal(container, form);
            return true;
        }
        if (form.matches("[data-habit-add-form]")) {
            void this.addHabit(container, form);
            return true;
        }
        if (form.matches("[data-habit-edit-form]")) {
            void this.saveHabit(container, form);
            return true;
        }
        return false;
    }
    private renderPanel(catalog: any) {
        const { goals, habits, summary } = catalog;
        const habitMarkers = habits.slice(0, 12).map((habit: any) => `<span data-cadence="${escapeHtml(habit.cadence)}"></span>`).join("");
        const goalStatus = summary.goalsTotal === 0
            ? "No goals yet"
            : summary.goalsOutstanding === 0
                ? "Goals complete"
                : `${summary.goalsOutstanding} ${summary.goalsOutstanding === 1 ? "goal" : "goals"} outstanding`;
        const habitStatus = summary.habitsTotal === 0
            ? "No habits yet"
            : `${summary.habitsTotal} ${summary.habitsTotal === 1 ? "habit" : "habits"} to maintain`;
        return `
<section class="goals-habits tc-card" aria-labelledby="goals-habits-title" data-goals-habits-panel>
  <header class="goals-habits__header">
    <div>
      <p class="kicker">Goals &amp; habits</p>
      <h3 id="goals-habits-title">Purpose and continuity</h3>
      <p>Goals are finite outcomes. Habits are recurring routines. Keep both light enough that the trip remains a trip, not another bureaucracy.</p>
    </div>
    <div class="goals-habits__summary" aria-live="polite">
      <strong>${escapeHtml(goalStatus)}</strong>
      <span>${escapeHtml(habitStatus)}</span>
    </div>
  </header>

  <div class="goals-habits__grid">
    <section class="goals-pane" aria-labelledby="goals-title">
      <header class="goals-pane__header">
        <div><h4 id="goals-title">Goals</h4><p>Finite things to accomplish on this trip.</p></div>
        <span class="tc-chip">${summary.goalsCompleted}/${summary.goalsTotal} complete</span>
      </header>
      <div class="goals-progress pane-state-line" role="progressbar" aria-label="Goal completion" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${summary.goalCompletionPercent}"><span style="width:${summary.goalCompletionPercent}%"></span></div>
      <form class="goal-add" data-goal-add-form novalidate>
        <label class="visually-hidden" for="goal-new-title">Add goal</label>
        <input id="goal-new-title" class="tc-field" type="text" name="title" maxlength="180" autocomplete="off" placeholder="Add a goal…" />
        <button class="tc-button tc-button--primary" type="submit" data-goal-add-save>Add</button>
        <p class="form-error goals-habits__form-error" data-goal-add-error role="alert" aria-live="assertive"></p>
      </form>
      ${goals.length ? `<div class="goal-list" role="list" aria-label="Trip goals">${goals.map((goal: any) => this.renderGoal(goal)).join("")}</div>` : `<div class="goals-habits__empty"><p>No goals yet.</p><span>Examples: attend the conference, finish an administrative task, visit family.</span></div>`}
    </section>

    <section class="habits-pane" aria-labelledby="habits-title">
      <header class="habits-pane__header">
        <div><h4 id="habits-title">Habits</h4><p>Recurring routines worth maintaining while away. Check-ins happen in Travel.</p></div>
        <span class="tc-chip">${summary.habitsTotal} total</span>
      </header>
      <div class="habits-rhythm pane-state-line" aria-label="${summary.habitsTotal} routines defined">${habitMarkers}</div>
      <form class="habit-add" data-habit-add-form novalidate>
        <label class="visually-hidden" for="habit-new-title">Add habit</label>
        <input id="habit-new-title" class="tc-field" type="text" name="title" maxlength="180" autocomplete="off" placeholder="Add a habit…" />
        <label class="visually-hidden" for="habit-new-cadence">Habit cadence</label>
        <select id="habit-new-cadence" class="tc-field" name="cadence" aria-label="Habit cadence">
          <option value="daily">Daily</option>
          <option value="weekly">Weekly</option>
          <option value="flexible">Flexible</option>
        </select>
        <button class="tc-button tc-button--primary" type="submit" data-habit-add-save>Add</button>
        <p class="form-error goals-habits__form-error" data-habit-add-error role="alert" aria-live="assertive"></p>
      </form>
      ${habits.length ? `<div class="habit-list" role="list" aria-label="Trip habits">${habits.map((habit: any) => this.renderHabit(habit)).join("")}</div>` : `<div class="goals-habits__empty"><p>No habits yet.</p><span>Examples: meditation, exercise, study, medication, journaling, reading.</span></div>`}
    </section>
  </div>
</section>`;
    }
    private renderGoal(goal: any) {
        const id = escapeHtml(goal.id);
        const title = escapeHtml(goal.title);
        return `
<div class="goal-row${goal.completed ? " is-complete" : ""}" role="listitem" data-object-kind="goal" data-goal-state="${goal.completed ? "complete" : "open"}" data-goal-row="${id}">
  <label class="goal-row__check">
    <input type="checkbox" data-goal-toggle data-goal-id="${id}"${goal.completed ? " checked" : ""} aria-label="Mark ${title} ${goal.completed ? "not complete" : "complete"}" />
    <span aria-hidden="true"></span>
  </label>
  <div class="goal-row__body"><span class="goal-row__title">${title}</span><small>${goal.completed ? "Completed" : "To accomplish"}</small></div>
  <button class="goal-row__edit" type="button" data-goal-action="edit" data-goal-id="${id}" aria-label="Edit ${title}">Edit</button>
</div>`;
    }
    private renderHabit(habit: any) {
        const id = escapeHtml(habit.id);
        const title = escapeHtml(habit.title);
        return `
<div class="habit-row" role="listitem" data-object-kind="habit" data-habit-row="${id}" data-habit-cadence="${habit.cadence}">
  <div class="habit-row__body"><span class="habit-row__title">${title}</span><small>Recurring routine</small></div>
  <span class="tc-chip habit-row__cadence">${escapeHtml(Format.habitCadence(habit.cadence))}</span>
  <button class="habit-row__edit" type="button" data-habit-action="edit" data-habit-id="${id}" aria-label="Edit ${title}">Edit</button>
</div>`;
    }
    private renderGoalDialog() {
        return `
<dialog class="goal-dialog tc-dialog" data-goal-editor aria-labelledby="goal-editor-title">
  <form data-goal-edit-form novalidate>
    <header class="trip-dialog__header"><div><p class="kicker">Goal</p><h2 id="goal-editor-title">Edit goal</h2></div><button class="dialog-close" type="button" data-goal-action="cancel-edit" aria-label="Close">×</button></header>
    <div class="goals-habits-dialog__body"><label class="form-field"><span>Goal</span><input class="tc-field" type="text" name="title" maxlength="180" autocomplete="off" required /></label><p class="form-error" data-goal-edit-error role="alert" aria-live="assertive"></p></div>
    <footer class="goals-habits-dialog__footer"><button class="tc-button tc-button--danger-quiet goals-habits-dialog__delete" type="button" data-goal-action="delete">Delete goal</button><span class="goals-habits-dialog__spacer"></span><button class="tc-button" type="button" data-goal-action="cancel-edit">Cancel</button><button class="tc-button tc-button--primary" type="submit" data-goal-edit-save>Save</button></footer>
  </form>
</dialog>`;
    }
    private renderHabitDialog() {
        return `
<dialog class="habit-dialog tc-dialog" data-habit-editor aria-labelledby="habit-editor-title">
  <form data-habit-edit-form novalidate>
    <header class="trip-dialog__header"><div><p class="kicker">Habit</p><h2 id="habit-editor-title">Edit habit</h2></div><button class="dialog-close" type="button" data-habit-action="cancel-edit" aria-label="Close">×</button></header>
    <div class="goals-habits-dialog__body">
      <label class="form-field"><span>Habit</span><input class="tc-field" type="text" name="title" maxlength="180" autocomplete="off" required /></label>
      <label class="form-field"><span>Cadence</span><select class="tc-field" name="cadence"><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="flexible">Flexible</option></select></label>
      <p class="form-error" data-habit-edit-error role="alert" aria-live="assertive"></p>
    </div>
    <footer class="goals-habits-dialog__footer"><button class="tc-button tc-button--danger-quiet goals-habits-dialog__delete" type="button" data-habit-action="delete">Delete habit</button><span class="goals-habits-dialog__spacer"></span><button class="tc-button" type="button" data-habit-action="cancel-edit">Cancel</button><button class="tc-button tc-button--primary" type="submit" data-habit-edit-save>Save</button></footer>
  </form>
</dialog>`;
    }
    private async addGoal(container: any, form: any) {
        const tripId = this.tripId;
        const save = form.querySelector("[data-goal-add-save]");
        if (!tripId || save?.disabled)
            return;
        if (save)
            save.disabled = true;
        this.setError(form, "[data-goal-add-error]", "");
        try {
            const data = new FormData(form);
            const created = await this.service.createGoal(tripId, { title: String(data.get("title") ?? "") });
            await this.refresh(container, tripId, { selector: `[data-goal-row="${created.id}"]`, kind: "enter" }, false);
            container.querySelector('[data-goal-add-form] input[name="title"]')?.focus();
        }
        catch (error: any) {
            const message = error instanceof Application.GoalsHabitsValidationError ? error.message : "The goal could not be added. Please try again.";
            if (!(error instanceof Application.GoalsHabitsValidationError))
                console.error("Goal creation failed.", error);
            this.setError(form, "[data-goal-add-error]", message);
        }
        finally {
            if (save)
                save.disabled = false;
        }
    }
    private async addHabit(container: any, form: any) {
        const tripId = this.tripId;
        const save = form.querySelector("[data-habit-add-save]");
        if (!tripId || save?.disabled)
            return;
        if (save)
            save.disabled = true;
        this.setError(form, "[data-habit-add-error]", "");
        try {
            const created = await this.service.createHabit(tripId, this.habitInput(form));
            await this.refresh(container, tripId, { selector: `[data-habit-row="${created.id}"]`, kind: "enter" });
            container.querySelector('[data-habit-add-form] input[name="title"]')?.focus();
        }
        catch (error: any) {
            const message = error instanceof Application.GoalsHabitsValidationError ? error.message : "The habit could not be added. Please try again.";
            if (!(error instanceof Application.GoalsHabitsValidationError))
                console.error("Habit creation failed.", error);
            this.setError(form, "[data-habit-add-error]", message);
        }
        finally {
            if (save)
                save.disabled = false;
        }
    }
    private async toggleGoal(container: any, id: any, completed: any, checkbox: any) {
        const tripId = this.tripId;
        if (!tripId || checkbox.disabled)
            return;
        checkbox.disabled = true;
        try {
            const goal = await this.service.goal(id);
            if (!goal || goal.tripId !== tripId)
                return;
            await this.service.setGoalCompleted(id, completed);
            await this.refresh(container, tripId, { selector: `[data-goal-row="${id}"]`, kind: "state" }, false);
            Accessibility.announce(completed ? "Goal completed." : "Goal reopened.");
        }
        catch (error: any) {
            console.error("Goal update failed.", error);
            checkbox.checked = !completed;
            checkbox.disabled = false;
        }
    }
    private async openGoalEditor(container: any, id: any) {
        const tripId = this.tripId;
        try {
            const goal = await this.service.goal(id);
            const dialog = this.goalDialog(container);
            const form = dialog?.querySelector("[data-goal-edit-form]");
            if (!tripId || !goal || goal.tripId !== tripId || !dialog || !form)
                return;
            form.dataset.goalId = id;
            const title = form.elements.namedItem("title");
            const remove = form.querySelector('[data-goal-action="delete"]');
            if (title)
                title.value = goal.title;
            if (remove)
                remove.dataset.goalId = id;
            this.setError(form, "[data-goal-edit-error]", "");
            Accessibility.openDialog(dialog);
            window.setTimeout(() => title?.focus(), 0);
        }
        catch (error: any) {
            console.error("Goal could not be opened.", error);
        }
    }
    private async openHabitEditor(container: any, id: any) {
        const tripId = this.tripId;
        try {
            const habit = await this.service.habit(id);
            const dialog = this.habitDialog(container);
            const form = dialog?.querySelector("[data-habit-edit-form]");
            if (!tripId || !habit || habit.tripId !== tripId || !dialog || !form)
                return;
            form.dataset.habitId = id;
            const title = form.elements.namedItem("title");
            const cadence = form.elements.namedItem("cadence");
            const remove = form.querySelector('[data-habit-action="delete"]');
            if (title)
                title.value = habit.title;
            if (cadence)
                cadence.value = habit.cadence;
            if (remove)
                remove.dataset.habitId = id;
            this.setError(form, "[data-habit-edit-error]", "");
            Accessibility.openDialog(dialog);
            window.setTimeout(() => title?.focus(), 0);
        }
        catch (error: any) {
            console.error("Habit could not be opened.", error);
        }
    }
    private async saveGoal(container: any, form: any) {
        const tripId = this.tripId;
        const id = form.dataset.goalId;
        const save = form.querySelector("[data-goal-edit-save]");
        if (!tripId || !id || save?.disabled)
            return;
        if (save)
            save.disabled = true;
        this.setError(form, "[data-goal-edit-error]", "");
        try {
            const goal = await this.service.goal(id);
            if (!goal || goal.tripId !== tripId)
                throw new Error("Goal not found.");
            const data = new FormData(form);
            await this.service.updateGoal(id, { title: String(data.get("title") ?? "") });
            this.goalDialog(container)?.close();
            await this.refresh(container, tripId, { selector: `[data-goal-row="${id}"]`, kind: "state" }, false);
            Accessibility.announce("Goal updated.");
        }
        catch (error: any) {
            const message = error instanceof Application.GoalsHabitsValidationError ? error.message : "The goal could not be saved. Please try again.";
            if (!(error instanceof Application.GoalsHabitsValidationError))
                console.error("Goal update failed.", error);
            this.setError(form, "[data-goal-edit-error]", message);
        }
        finally {
            if (save)
                save.disabled = false;
        }
    }
    private async saveHabit(container: any, form: any) {
        const tripId = this.tripId;
        const id = form.dataset.habitId;
        const save = form.querySelector("[data-habit-edit-save]");
        if (!tripId || !id || save?.disabled)
            return;
        if (save)
            save.disabled = true;
        this.setError(form, "[data-habit-edit-error]", "");
        try {
            const habit = await this.service.habit(id);
            if (!habit || habit.tripId !== tripId)
                throw new Error("Habit not found.");
            await this.service.updateHabit(id, this.habitInput(form));
            this.habitDialog(container)?.close();
            await this.refresh(container, tripId, { selector: `[data-habit-row="${id}"]`, kind: "state" });
            Accessibility.announce("Habit updated.");
        }
        catch (error: any) {
            const message = error instanceof Application.GoalsHabitsValidationError ? error.message : "The habit could not be saved. Please try again.";
            if (!(error instanceof Application.GoalsHabitsValidationError))
                console.error("Habit update failed.", error);
            this.setError(form, "[data-habit-edit-error]", message);
        }
        finally {
            if (save)
                save.disabled = false;
        }
    }
    private async deleteGoal(container: any, id: any, button: any) {
        const tripId = this.tripId;
        if (!tripId || button.disabled)
            return;
        button.disabled = true;
        const row = container.querySelector(`[data-goal-row="${id}"]`);
        try {
            const goal = await this.service.goal(id);
            if (!goal || goal.tripId !== tripId) {
                button.disabled = false;
                return;
            }
            this.goalDialog(container)?.close();
            await Feedback.leave(row);
            await this.service.deleteGoal(id);
            await this.refresh(container, tripId, undefined, false);
            Accessibility.announce("Goal deleted.");
        }
        catch (error: any) {
            row?.classList.remove("is-leaving");
            console.error("Goal deletion failed.", error);
            button.disabled = false;
        }
    }
    private async deleteHabit(container: any, id: any, button: any) {
        const tripId = this.tripId;
        if (!tripId || button.disabled)
            return;
        button.disabled = true;
        const row = container.querySelector(`[data-habit-row="${id}"]`);
        try {
            const habit = await this.service.habit(id);
            if (!habit || habit.tripId !== tripId) {
                button.disabled = false;
                return;
            }
            this.habitDialog(container)?.close();
            await Feedback.leave(row);
            await this.service.deleteHabit(id);
            await this.refresh(container, tripId);
            Accessibility.announce("Habit deleted.");
        }
        catch (error: any) {
            row?.classList.remove("is-leaving");
            console.error("Habit deletion failed.", error);
            button.disabled = false;
        }
    }
    private habitInput(form: any) {
        const data = new FormData(form);
        return {
            title: String(data.get("title") ?? ""),
            cadence: String(data.get("cadence") ?? "daily")
        };
    }
    private async refresh(container: any, tripId: any, feedback: any = undefined, invalidateDerived: any = true) {
        if (this.tripId !== tripId)
            return;
        const region = container.querySelector("[data-goals-habits-region]");
        if (!region)
            return;
        const catalog = await this.service.catalog(tripId);
        if (this.tripId !== tripId || !region.isConnected)
            return;
        region.innerHTML = this.render(catalog);
        Feedback.reveal(region, feedback);
        if (invalidateDerived)
            await this.notifyTripDataChanged(container, tripId);
    }
    private goalDialog(container: any) { return container.querySelector("[data-goal-editor]"); }
    private habitDialog(container: any) { return container.querySelector("[data-habit-editor]"); }
    private setError(form: any, selector: any, message: any) {
        const element = form.querySelector(selector);
        if (element)
            element.textContent = message;
    }
}

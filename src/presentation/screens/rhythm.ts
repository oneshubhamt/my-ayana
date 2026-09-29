import { Temporal, parseHabit, type GoalsHabitsCatalog, type HabitStatus } from "../../application";
import type { Habit, HabitCadence, HabitId, ISODate, Trip, TripId, WorkItemId } from "../../domain";
import type { Screen, ScreenContext } from "../contracts";
import { closestAction, errorMessage, formValue, haptic, html, morph } from "../dom";
import { icon } from "../icons";
import { confirmSheet, emptyNote, openSheet, toast } from "../ui";
import { adder, sectionFrame } from "./section";

const CADENCES: ReadonlyArray<{ readonly cadence: HabitCadence; readonly label: string }> = [
    { cadence: "daily", label: "Daily" },
    { cadence: "weekly", label: "Weekly" },
    { cadence: "flexible", label: "When it fits" },
];

/** Goals to reach and habits to keep while away. Quiet unless you use them. */
export class RhythmScreen implements Screen {
    private root: HTMLElement | null = null;
    private trip: Trip | undefined;
    private catalog: GoalsHabitsCatalog | undefined;
    private statuses: HabitStatus[] = [];
    private today = "";

    constructor(private readonly context: ScreenContext, private readonly tripId: TripId) {}

    async mount(root: HTMLElement): Promise<void> {
        this.root = root;
        root.addEventListener("click", (event) => { void this.onClick(event); });
        root.addEventListener("submit", (event) => {
            event.preventDefault();
            if (event.target instanceof HTMLFormElement) void this.onSubmit(event.target);
        });
        await this.refresh();
    }

    async refresh(): Promise<void> {
        this.trip = await this.context.deps.trips.get(this.tripId);
        if (!this.trip) {
            this.context.setCaptureTarget(undefined);
            if (this.root) morph(this.root, html`<div class="page">${emptyNote("This journey isn't here", "It may have been deleted.")}</div>`);
            return;
        }
        this.context.setCaptureTarget(this.trip);
        const [catalog, travel] = await Promise.all([
            this.context.deps.goalsHabits.catalog(this.tripId),
            this.context.deps.travel.catalog(this.trip),
        ]);
        this.catalog = catalog;
        this.statuses = travel.habits;
        this.today = travel.context.today;
        this.paint();
    }

    private paint(): void {
        if (!this.root || !this.trip || !this.catalog) return;
        const trip = this.trip;
        const active = Temporal.classifyTrip(trip, this.today) === "active";
        morph(this.root, sectionFrame(trip, "Rhythm", "A few goals to reach and habits to keep while you're away.", html`
            <section class="card">
                <h2 class="card__title">Goals</h2>
                ${this.catalog.goals.length ? html`<ul class="timeline__list" role="list">${this.catalog.goals.map((goal) => html`<li class="moment ${goal.completed ? "is-done" : ""}" data-key="${goal.id}">
                    <button class="moment__tick" type="button" data-act="goal-done" data-id="${goal.id}" data-done="${goal.completed ? "1" : "0"}" aria-pressed="${goal.completed ? "true" : "false"}" aria-label="${goal.completed ? "Reopen" : "Done"}: ${goal.title}"><span class="tick" aria-hidden="true">${icon("check", "icon icon--tick")}</span></button>
                    <button class="moment__body" type="button" data-act="goal" data-id="${goal.id}"><span></span><span class="moment__title">${goal.title}</span></button>
                </li>`)}</ul>` : html`<p class="muted">Something to do or see before you're back.</p>`}
                ${adder("goal", "See the sunrise at the ghat", "Add a goal")}
            </section>
            <section class="card">
                <h2 class="card__title">Habits</h2>
                ${this.statuses.length ? html`<ul class="timeline__list" role="list">${this.statuses.map((status) => html`<li class="moment ${status.satisfied ? "is-done" : ""}" data-key="${status.habit.id}">
                    <button class="moment__tick" type="button" data-act="check" data-id="${status.habit.id}" data-done="${status.satisfied ? "1" : "0"}" ${active ? "" : "disabled"} aria-pressed="${status.satisfied ? "true" : "false"}" aria-label="${status.periodLabel}: ${status.habit.title}"><span class="tick" aria-hidden="true">${icon("check", "icon icon--tick")}</span></button>
                    <button class="moment__body" type="button" data-act="habit" data-id="${status.habit.id}"><span class="moment__time">${CADENCES.find((option) => option.cadence === status.habit.cadence)?.label}</span><span class="moment__title">${status.habit.title}</span></button>
                </li>`)}</ul>${active ? "" : html`<p class="muted small">Check-ins open once the journey starts.</p>`}` : html`<p class="muted">Write the cadence at the end: <em>meditate daily</em>, <em>call home weekly</em>.</p>`}
                ${adder("habit", "Walk 5 km daily", "Add a habit")}
            </section>
        `));
    }

    private async onSubmit(form: HTMLFormElement): Promise<void> {
        const text = formValue(form, "line").trim();
        if (!text) return;
        try {
            if (form.dataset.form === "goal") await this.context.deps.goalsHabits.createGoal(this.tripId, { title: text });
            else await this.context.deps.goalsHabits.createHabit(this.tripId, parseHabit(text));
            haptic(6);
            this.context.changed();
            await this.refresh();
            this.root?.querySelector<HTMLInputElement>(`[data-form="${form.dataset.form}"] input`)?.focus();
        }
        catch (error) {
            toast(errorMessage(error), undefined, "bad");
        }
    }

    private openGoal(id: WorkItemId): void {
        const goal = this.catalog?.goals.find((candidate) => candidate.id === id);
        if (!goal) return;
        openSheet({
            title: "Goal",
            className: "sheet--compact",
            body: html`<form class="form"><label class="field field--hero"><span class="field__label">Goal</span><input name="title" maxlength="180" required value="${goal.title}"></label>
                <div class="sheet__actions"><button class="btn btn--quiet btn--danger-text" type="button" data-act="delete">Delete</button><button class="btn btn--primary" type="submit">Save</button></div></form>`,
            onSubmit: async (form) => {
                await this.context.deps.goalsHabits.updateGoal(id, { title: formValue(form, "title") });
                this.context.changed();
                await this.refresh();
                return true;
            },
            onAction: async (action) => {
                if (action.dataset.act !== "delete" || !(await confirmSheet("Delete this goal?", goal.title, "Delete", true))) return false;
                await this.context.deps.goalsHabits.deleteGoal(id);
                this.context.changed();
                await this.refresh();
                return true;
            },
        });
    }

    private openHabit(habit: Habit): void {
        let cadence = habit.cadence;
        const body = () => html`<form class="form"><label class="field field--hero"><span class="field__label">Habit</span><input name="title" maxlength="180" required value="${habit.title}"></label>
            <fieldset class="choices"><legend class="field__label">How often</legend>
                ${CADENCES.map((option) => html`<button class="chip ${cadence === option.cadence ? "is-on" : ""}" type="button" data-act="cadence" data-cadence="${option.cadence}">${option.label}</button>`)}
            </fieldset>
            <div class="sheet__actions"><button class="btn btn--quiet btn--danger-text" type="button" data-act="delete">Delete</button><button class="btn btn--primary" type="submit">Save</button></div></form>`;
        openSheet({
            title: "Habit",
            body: body(),
            onSubmit: async (form) => {
                await this.context.deps.goalsHabits.updateHabit(habit.id, { title: formValue(form, "title"), cadence });
                this.context.changed();
                await this.refresh();
                return true;
            },
            onAction: async (action, sheet) => {
                if (action.dataset.act === "cadence") {
                    const title = sheet.element.querySelector("input")?.value;
                    cadence = action.dataset.cadence as HabitCadence;
                    sheet.update(body());
                    const input = sheet.element.querySelector("input");
                    if (input && title !== undefined) input.value = title;
                    return false;
                }
                if (action.dataset.act !== "delete" || !(await confirmSheet("Delete this habit?", "Its check-ins go with it.", "Delete", true))) return false;
                await this.context.deps.goalsHabits.deleteHabit(habit.id);
                this.context.changed();
                await this.refresh();
                return true;
            },
        });
    }

    private async onClick(event: Event): Promise<void> {
        const action = closestAction(event);
        if (!action || action.closest("dialog") || !this.trip) return;
        const id = action.dataset.id ?? "";
        try {
            switch (action.dataset.act) {
                case "goal-done":
                    haptic();
                    await this.context.deps.goalsHabits.setGoalCompleted(id as WorkItemId, action.dataset.done !== "1");
                    break;
                case "check":
                    haptic();
                    await this.context.deps.travel.setHabitSatisfied(id as HabitId, this.tripId, this.today as ISODate, action.dataset.done !== "1");
                    break;
                case "goal":
                    this.openGoal(id as WorkItemId);
                    return;
                case "habit": {
                    const habit = this.catalog?.habits.find((candidate) => candidate.id === id);
                    if (habit) this.openHabit(habit);
                    return;
                }
                default:
                    return;
            }
            this.context.changed();
            await this.refresh();
        }
        catch (error) {
            toast(errorMessage(error), undefined, "bad");
        }
    }
}

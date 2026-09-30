import { anticipate } from "../anticipate";
import { Temporal, parseHabit, type DayMark, type GoalsHabitsCatalog, type JourneyGlance, type HabitStatus } from "../../application";
import type { Habit, HabitCadence, HabitId, ISODate, Trip, TripId, WorkItemId } from "../../domain";
import type { Screen, ScreenContext } from "../contracts";
import { closestAction, errorMessage, formValue, haptic, html, morph, type SafeHtml } from "../dom";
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
    private glance: JourneyGlance | undefined;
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
        const [catalog, travel, journey] = await Promise.all([
            this.context.deps.goalsHabits.catalog(this.tripId),
            this.context.deps.travel.catalog(this.trip),
            this.context.deps.journeys.journey(this.tripId),
        ]);
        this.catalog = catalog;
        this.glance = journey?.glance;
        this.statuses = travel.habits;
        this.today = travel.context.today;
        this.paint();
    }

    private paint(): void {
        if (!this.root || !this.trip || !this.catalog) return;
        const trip = this.trip;
        const active = Temporal.classifyTrip(trip, this.today) === "active";
        const days = this.glance?.days ?? [];
        const head = (glyph: "sparkle" | "check", title: string, sub: string) => html`<header class="chapter__head">
            <span class="chapter__medal" aria-hidden="true">${icon(glyph, "icon icon--sm")}</span>
            <div class="chapter__titles"><h2 class="card__title">${title}</h2><p class="card__sub">${sub}</p></div>
        </header>`;
        const kept = this.statuses.filter((status) => status.satisfied).length;
        morph(this.root, sectionFrame(trip, "Rhythm", "A few habits to keep and goals to reach while you're away.", html`
            <section class="card chapter">
                ${head("sparkle", "Habits", this.statuses.length ? `${kept} of ${this.statuses.length} kept ${active ? "today" : ""}`.trim() : "End a line with daily or weekly")}
                ${this.statuses.length ? html`<ul class="habit-rows" role="list">${this.statuses.map((status) => this.habitRow(status, days, active))}</ul>
                    ${active ? "" : html`<p class="muted small">Check-ins open once the journey starts.</p>`}` : html`<p class="muted">For example <em>meditate daily</em>, <em>call home weekly</em>.</p>`}
                ${adder("habit", "Walk 5 km daily", "Add a habit")}
            </section>
            <section class="card chapter">
                ${head("check", "Goals", this.catalog.goals.length ? `${this.catalog.goals.filter((goal) => goal.completed).length} of ${this.catalog.goals.length} reached` : "Something to do or see before you're back")}
                ${this.catalog.goals.length ? html`<ul class="loose__list" role="list">${this.catalog.goals.map((goal) => html`<li class="moment ${goal.completed ? "is-done" : ""}" data-key="${goal.id}">
                    <button class="moment__tick" type="button" data-act="goal-done" data-id="${goal.id}" data-done="${goal.completed ? "1" : "0"}" aria-pressed="${goal.completed ? "true" : "false"}" aria-label="${goal.completed ? "Reopen" : "Done"}: ${goal.title}"><span class="tick" aria-hidden="true">${icon("check", "icon icon--tick")}</span></button>
                    <button class="moment__body" type="button" data-act="goal" data-id="${goal.id}"><span class="moment__title">${goal.title}</span></button>
                </li>`)}</ul>` : ""}
                ${adder("goal", "See the sunrise at the ghat", "Add a goal")}
            </section>
        `));
    }

    /** A habit with the whole journey laid out as days: kept, missed, today, still ahead. */
    private habitRow(status: HabitStatus, days: readonly DayMark[], active: boolean): SafeHtml {
        const marks = this.glance?.rhythm.habits.find((habit) => habit.status.habit.id === status.habit.id)?.days ?? [];
        const keptDays = marks.filter(Boolean).length;
        const letter = (date: string) => ["S", "M", "T", "W", "T", "F", "S"][new Date(`${date}T12:00:00Z`).getUTCDay()] ?? "";
        return html`<li class="habit-row ${status.satisfied ? "is-kept" : ""}" data-key="${status.habit.id}">
            <div class="habit-row__top">
                <button class="moment__tick" type="button" data-act="check" data-id="${status.habit.id}" data-done="${status.satisfied ? "1" : "0"}" ${active ? "" : "disabled"} aria-pressed="${status.satisfied ? "true" : "false"}" aria-label="${status.periodLabel}: ${status.habit.title}"><span class="tick" aria-hidden="true">${icon("check", "icon icon--tick")}</span></button>
                <button class="moment__body" type="button" data-act="habit" data-id="${status.habit.id}">
                    <span class="beat__title">${status.habit.title}<small>${CADENCES.find((option) => option.cadence === status.habit.cadence)?.label}${marks.length ? ` · kept ${keptDays} of ${marks.length} days` : ""}</small></span>
                </button>
            </div>
            ${days.length > 1 ? html`<div class="habit-row__days" aria-hidden="true">${days.map((day, index) => {
                const state = day.isToday ? (marks[index] ? "is-kept is-today" : "is-today") : index < marks.length ? (marks[index] ? "is-kept" : "is-missed") : "is-ahead";
                return html`<span class="habit-day ${state}"><i></i><small>${letter(day.date)}</small></span>`;
            })}</div>` : ""}
        </li>`;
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
                case "goal-done": {
                    haptic();
                    const done = action.dataset.done !== "1";
                    anticipate(action);
                    await this.context.deps.goalsHabits.setGoalCompleted(id as WorkItemId, done);
                    break;
                }
                case "check": {
                    haptic();
                    const done = action.dataset.done !== "1";
                    anticipate(action);
                    await this.context.deps.travel.setHabitSatisfied(id as HabitId, this.tripId, this.today as ISODate, done);
                    break;
                }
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
            await this.refresh().catch(() => undefined);
        }
    }
}

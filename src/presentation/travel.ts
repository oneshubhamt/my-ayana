import type { ISODate, Trip, TripId } from "../domain";
import type { PresentationContainer, TripDataChangedHandler } from "./contracts";
import type { PresentationContainer } from "./contracts";
import * as Application from "../application";
import { tripPresentationEmphasis } from "./emphasis";
import { Format } from "./format";
import { Accessibility, escapeHtml } from "./primitives";

export class TravelController {
    declare private readonly service: Application.TravelService;
    declare private readonly router: Application.HashRouter;
    declare private trip: Trip | null;
    declare private today: ISODate | null;
    declare private tripDataChanged: ((container: PresentationContainer, tripId: TripId) => void | Promise<void>) | null;
    constructor(service: Application.TravelService, router: Application.HashRouter) {
        this.service = service;
        this.router = router;
        this.trip = null;
        this.today = null;
        this.tripDataChanged = null;
    }
    useTrip(trip: Trip | null): void {
        this.trip = trip;
        if (!trip) this.today = null;
    }
    setTripDataChangedHandler(handler: TripDataChangedHandler | null): void {
        this.tripDataChanged = handler;
    }
    async notifyTripDataChanged(container: any, tripId: any) {
        if (!tripId || !this.tripDataChanged)
            return;
        try { await this.tripDataChanged(container, tripId); }
        catch (error) { console.error("Trip derived summary refresh failed.", error); }
    }
    render(catalog: Application.TravelCatalog): string {
        const { context, summary } = catalog;
        this.today = context.today;
        const emphasis = tripPresentationEmphasis(catalog.trip.kind);
        const active = context.status === "active";
        const contextLine = context.status === "active" && context.dayNumber
            ? `Day ${context.dayNumber} of ${context.dayCount}`
            : context.status === "upcoming"
                ? `Starts ${Format.date(catalog.trip.startDate)}`
                : `Ended ${Format.date(catalog.trip.endDate)}`;
        const next = summary.nextEvent;
        const nextValue = next ? Format.time(next.event.startsAt, false, next.timeZone) : "—";
        const nextLabel = next ? next.event.title : "No upcoming event";
        const habitsValue = active ? `${summary.habitsSatisfied}/${summary.habitsDue}` : "—";
        const habitsLabel = active ? "due habits complete" : "habit check-ins paused";
        const metrics: any = {
            next: `<div class="travel-metric tc-metric travel-metric--next" data-travel-metric="next"><span>Next</span><strong>${escapeHtml(nextValue)}</strong><small>${escapeHtml(nextLabel)}</small></div>`,
            tasks: `<div class="travel-metric tc-metric" data-travel-metric="tasks"><span>Tasks</span><strong>${summary.taskCount}</strong><small>still outstanding</small></div>`,
            habits: `<div class="travel-metric tc-metric" data-travel-metric="habits"><span>Habits</span><strong>${escapeHtml(habitsValue)}</strong><small>${escapeHtml(habitsLabel)}</small></div>`,
            items: `<div class="travel-metric tc-metric" data-travel-metric="items"><span>Items</span><strong>${summary.itemAttentionCount}</strong><small>${summary.withMeCount} currently with you</small></div>`
        };
        const panels: any = {
            events: this.renderEvents(catalog),
            tasks: this.renderTasks(catalog),
            habits: this.renderHabits(catalog),
            items: this.renderItems(catalog)
        };
        return `
<div class="travel-workspace travel-workspace--${catalog.trip.kind}" data-workspace-stage="travel" data-trip-emphasis="${catalog.trip.kind}" data-travel-region>
  <section class="travel-intro" aria-labelledby="workspace-stage-title">
    <div>
      <p class="kicker">${escapeHtml(emphasis.travel.eyebrow)}</p>
      <h2 id="workspace-stage-title">${escapeHtml(emphasis.travel.title)}</h2>
      <p>${escapeHtml(emphasis.travel.description)}</p>
    </div>
    <span class="tc-chip${active ? " tc-chip--accent" : ""}">${escapeHtml(contextLine)}</span>
  </section>

  ${context.status === "active" ? "" : this.renderTemporalNotice(catalog)}

  <section class="travel-pulse tc-card" aria-label="Today's operational summary">
    ${emphasis.travel.metricOrder.map((metric: any) => metrics[metric]).join("")}
  </section>

  ${this.renderTripStatus(catalog)}
  ${this.renderMoneySignal(catalog)}
  ${this.renderAttention(catalog)}

  <div class="travel-grid travel-grid--${catalog.trip.kind}">
    ${emphasis.travel.panelOrder.map((panel: any) => panels[panel]).join("")}
  </div>
</div>`;
    }
    handleClick(container: PresentationContainer, target: Element): boolean {
        const button = target.closest("[data-travel-item-action]");
        if (!button)
            return false;
        const id = button.dataset.tripItemId;
        if (button.dataset.travelItemAction === "advance" && id)
            void this.advanceItem(container, id, button);
        return true;
    }
    handleChange(container: PresentationContainer, target: HTMLInputElement): boolean {
        if (target.matches("[data-travel-prep-toggle]")) {
            const id = target.dataset.prepId;
            if (id)
                void this.setPreparation(container, id, target.checked, target);
            return true;
        }
        if (target.matches("[data-travel-task-toggle]")) {
            const id = target.dataset.taskId;
            if (id) void this.setTask(container, id, target.checked, target);
            return true;
        }
        if (target.matches("[data-travel-goal-toggle]")) {
            const id = target.dataset.goalId;
            if (id)
                void this.setGoal(container, id, target.checked, target);
            return true;
        }
        if (target.matches("[data-travel-habit-toggle]")) {
            const id = target.dataset.habitId;
            if (id)
                void this.setHabit(container, id, target.checked, target);
            return true;
        }
        return false;
    }
    private renderTripStatus(catalog: any) {
        const tripStatus = catalog.tripStatus;
        const detail = tripStatus.issues.length ? tripStatus.issues.join(" · ") : this.phaseClearMessage(tripStatus.phase);
        return `<section class="travel-status-signal tc-card" aria-label="Trip status"><div><p class="kicker">${escapeHtml(Format.tripStatusPhase(tripStatus.phase))}</p><h3>${escapeHtml(Format.derivedTripStatus(tripStatus.status))}</h3><p>${escapeHtml(detail)}</p></div><a class="tc-button" href="${this.router.tripWorkspaceHash(catalog.trip.id, tripStatus.phase === "return" || tripStatus.phase === "closure" ? "return" : "plan")}">Open ${tripStatus.phase === "return" || tripStatus.phase === "closure" ? "Return" : "Plan"}</a></section>`;
    }
    private renderMoneySignal(catalog: any) {
        const { money, duePayables } = catalog;
        const summary = money.summary;
        if (summary.actual === 0 && summary.planned === undefined && summary.payableCount === 0) return "";
        const currency = money.settings.currency;
        const details = [`${Format.currency(summary.spentToday, currency)} today`];
        if (summary.remaining !== undefined) details.push(`${Format.currency(summary.remaining, currency)} remaining`);
        if (duePayables.length) details.push(`${duePayables.length} ${duePayables.length === 1 ? "payment" : "payments"} due`);
        else if (summary.payableCount) details.push(`${summary.payableCount} outstanding ${summary.payableCount === 1 ? "payment" : "payments"}`);
        return `<section class="travel-status-signal tc-card" aria-label="Trip money snapshot"><div><p class="kicker">Money</p><h3>${escapeHtml(Format.currency(summary.actual, currency))} spent</h3><p>${escapeHtml(details.join(" · "))}</p></div><a class="tc-button" href="${this.router.tripMoneyHash(catalog.trip.id)}">Open Money</a></section>`;
    }
    private renderAttention(catalog: any) {
        if (!catalog.preparationOutstanding.length && !catalog.activeReminders.length && !catalog.importantNotes.length) return "";
        const counts: any[] = [];
        if (catalog.preparationOutstanding.length) counts.push(`${catalog.preparationOutstanding.length} preparation`);
        if (catalog.activeReminders.length) counts.push(`${catalog.activeReminders.length} ${catalog.activeReminders.length === 1 ? "reminder" : "reminders"}`);
        if (catalog.importantNotes.length) counts.push(`${catalog.importantNotes.length} important ${catalog.importantNotes.length === 1 ? "note" : "notes"}`);
        return `<section class="travel-panel tc-card" aria-labelledby="travel-attention-title"><header class="travel-panel__header"><div><p class="kicker">Attention</p><h3 id="travel-attention-title">What matters right now</h3><p>${escapeHtml(counts.join(" · "))}</p></div></header>${catalog.preparationOutstanding.length ? `<div class="travel-item-group"><p class="travel-subhead">Preparation still unresolved</p><div class="travel-check-list">${catalog.preparationOutstanding.map((task: any) => this.renderPreparationCheck(task)).join("")}</div></div>` : ""}${catalog.activeReminders.length ? `<div class="travel-upcoming"><p class="travel-subhead">Reminders</p>${catalog.activeReminders.map((item: any) => `<div class="travel-upcoming__row"><time datetime="${escapeHtml(item.entry.event.startsAt)}">${item.minutesUntilStart === 0 ? "Now" : `In ${item.minutesUntilStart} min`}</time><span><strong>${escapeHtml(item.entry.event.title)}</strong>${item.entry.event.location ? ` · ${escapeHtml(item.entry.event.location)}` : ""}</span></div>`).join("")}</div>` : ""}${catalog.importantNotes.length ? `<div class="travel-upcoming"><p class="travel-subhead">Important notes</p>${catalog.importantNotes.map((entry: any) => `<div class="travel-upcoming__row"><span>${entry.importantUntil ? `Until ${escapeHtml(Format.date(entry.importantUntil, false))}` : "Until cleared"}</span><span>${escapeHtml(entry.content)}</span></div>`).join("")}</div>` : ""}</section>`;
    }
    private renderPreparationCheck(task: any) {
        return `<label class="travel-check-row"><input type="checkbox" data-travel-prep-toggle data-prep-id="${escapeHtml(task.id)}" aria-label="Complete preparation ${escapeHtml(task.title)}"/><span class="travel-check-row__box" aria-hidden="true"></span><span class="travel-check-row__body"><strong>${escapeHtml(task.title)}</strong><small>Preparation</small></span></label>`;
    }
    private phaseClearMessage(phase: any) { return phase === "departure" ? "No departure blocker is currently unresolved." : phase === "return" ? "No return blocker is currently unresolved." : phase === "closure" ? "Trip records are reconciled." : "Nothing currently requires special attention."; }
    private renderTemporalNotice(catalog: any) {
        const upcoming = catalog.context.status === "upcoming";
        return `
<aside class="travel-notice" role="note">
  <strong>${upcoming ? "This trip has not started yet." : "This trip is in the past."}</strong>
  <span>${upcoming ? "The operational view is previewing your source data. Habit check-ins begin once the trip is active." : "The operational snapshot remains readable, but habit check-ins are no longer due."}</span>
</aside>`;
    }
    private renderEvents(catalog: any) {
        const extended = catalog.trip.kind === "extended";
        const nextTodayId = catalog.todayEvents.find((entry: any) => new Date(entry.event.startsAt).getTime() >= Date.now())?.event.id;
        return `
<section class="travel-panel travel-events tc-card" aria-labelledby="travel-events-title" data-travel-panel="events">
  <header class="travel-panel__header">
    <div><p class="kicker">${extended ? "Appointments" : "Current events"}</p><h3 id="travel-events-title">${extended ? "Today & coming up" : "Today"}</h3><p>${escapeHtml(Format.weekdayDate(catalog.context.today))}</p></div>
    <a class="travel-panel__link" href="${this.router.tripWorkspaceHash(catalog.trip.id, "plan")}">Edit itinerary</a>
  </header>
  ${catalog.todayEvents.length ? `
    <div class="travel-event-list" role="list">
      ${catalog.todayEvents.map((entry: any) => this.renderTodayEvent(entry, entry.event.id === nextTodayId)).join("")}
    </div>` : `<div class="travel-empty"><p>No events today.</p><span>${extended ? "A quiet day does not make an extended stay incomplete; upcoming appointments remain below." : "Your day is open unless another source record needs attention."}</span></div>`}
  ${catalog.upcomingEvents.length ? `
    <div class="travel-upcoming">
      <p class="travel-subhead">Coming up</p>
      ${catalog.upcomingEvents.map((entry: any) => this.renderUpcomingEvent(entry)).join("")}
    </div>` : ""}
</section>`;
    }
    private renderTodayEvent(entry: any, next: any) {
        const past = new Date(entry.event.startsAt).getTime() < Date.now();
        const state = entry.event.completed ? "Complete" : next ? "Next" : past ? "Past" : "Later";
        const meta = [entry.event.location, entry.people.map((person: any) => person.name).join(", ")].filter(Boolean);
        return `
<article class="travel-event${entry.event.completed ? " is-complete" : ""}${past ? " is-past" : ""}${next ? " is-next" : ""}" role="listitem">
  <time datetime="${escapeHtml(entry.event.startsAt)}">${escapeHtml(Format.time(entry.event.startsAt, false, entry.timeZone))}</time>
  <div><strong>${escapeHtml(entry.event.title)}</strong>${meta.length ? `<small>${meta.map(escapeHtml).join(" · ")}</small>` : ""}</div>
  <span class="tc-chip${next ? " tc-chip--accent" : ""}">${state}</span>
</article>`;
    }
    private renderUpcomingEvent(entry: any) {
        const meta = entry.event.location ? ` · ${entry.event.location}` : "";
        return `<div class="travel-upcoming__row"><time datetime="${escapeHtml(entry.event.startsAt)}">${escapeHtml(Format.compactDateTime(entry.event.startsAt, false, entry.timeZone))}</time><span>${escapeHtml(entry.event.title)}${escapeHtml(meta)}</span></div>`;
    }
    private renderTasks(catalog: any) {
        const extended = catalog.trip.kind === "extended";
        const total = catalog.tasksOutstanding.length + catalog.goalsOutstanding.length;
        const completedTotal = catalog.tasksCompleted.length + catalog.goalsCompleted.length;
        const summary = total ? `${catalog.tasksOutstanding.length} ${catalog.tasksOutstanding.length === 1 ? "task" : "tasks"} · ${catalog.goalsOutstanding.length} ${catalog.goalsOutstanding.length === 1 ? "goal" : "goals"}` : "Nothing outstanding";
        return `<section class="travel-panel travel-tasks tc-card" aria-labelledby="travel-tasks-title" data-travel-panel="tasks"><header class="travel-panel__header"><div><p class="kicker">${extended ? "Ongoing obligations" : "Current work"}</p><h3 id="travel-tasks-title">Tasks &amp; goals</h3><p>${escapeHtml(summary)}</p></div><a class="travel-panel__link" href="${this.router.tripWorkspaceHash(catalog.trip.id, "plan")}">Open Plan</a></header>${total ? `<div class="travel-check-list">${catalog.tasksOutstanding.map((task: any) => this.renderTaskCheck(task.id, task.title, "Task", "task", false)).join("")}${catalog.goalsOutstanding.map((goal: any) => this.renderTaskCheck(goal.id, goal.title, "Goal", "goal", false)).join("")}</div>` : `<div class="travel-empty"><p>Nothing needs action here.</p></div>`}${completedTotal ? `<details class="completed-records"><summary>Completed · ${completedTotal}</summary><div class="travel-check-list completed-records__list">${catalog.tasksCompleted.map((task: any) => this.renderTaskCheck(task.id, task.title, "Task", "task", true)).join("")}${catalog.goalsCompleted.map((goal: any) => this.renderTaskCheck(goal.id, goal.title, "Goal", "goal", true)).join("")}</div></details>` : ""}</section>`;
    }
    private renderTaskCheck(id: any, title: any, label: any, kind: any, completed: any = false) {
        const attribute = kind === "task" ? `data-travel-task-toggle data-task-id="${escapeHtml(id)}"` : `data-travel-goal-toggle data-goal-id="${escapeHtml(id)}"`;
        return `<label class="travel-check-row${completed ? " is-complete" : ""}"><input type="checkbox" ${attribute}${completed ? " checked" : ""} aria-label="${completed ? "Undo" : "Complete"} ${escapeHtml(title)}"/><span class="travel-check-row__box" aria-hidden="true"></span><span class="travel-check-row__body"><strong>${escapeHtml(title)}</strong><small>${label}${completed ? " · Completed" : ""}</small></span></label>`;
    }
    private renderHabits(catalog: any) {
        const active = catalog.context.status === "active";
        const extended = catalog.trip.kind === "extended";
        return `
<section class="travel-panel travel-habits tc-card" aria-labelledby="travel-habits-title" data-travel-panel="habits">
  <header class="travel-panel__header">
    <div><p class="kicker">${extended ? "Routines" : "Habits"}</p><h3 id="travel-habits-title">${extended ? "Maintain the rhythm" : "Maintain gently"}</h3><p>${active ? "Check in from here; the habit definition stays in Plan." : "Check-ins are active only during the trip."}</p></div>
    <a class="travel-panel__link" href="${this.router.tripWorkspaceHash(catalog.trip.id, "plan")}">Edit habits</a>
  </header>
  ${catalog.habits.length ? `<div class="travel-habit-list">${catalog.habits.map((item: any) => this.renderHabit(item, active)).join("")}</div>` : `<div class="travel-empty"><p>No habits configured.</p><span>Add only routines that are genuinely useful while away.</span></div>`}
</section>`;
    }
    private renderHabit(item: any, active: any) {
        const { habit } = item;
        const label = habit.cadence === "daily" ? "Daily" : habit.cadence === "weekly" ? "Weekly" : "Flexible";
        const state = item.satisfied ? "Complete" : item.due ? "Due" : habit.cadence === "flexible" ? "Optional" : "Paused";
        return `
<label class="travel-habit-row${item.satisfied ? " is-complete" : ""}">
  <input type="checkbox" data-travel-habit-toggle data-habit-id="${escapeHtml(habit.id)}"${item.satisfied ? " checked" : ""}${active ? "" : " disabled"} aria-label="${item.satisfied ? "Undo" : "Complete"} ${escapeHtml(habit.title)} ${escapeHtml(item.periodLabel.toLowerCase())}" />
  <span class="travel-check-row__box" aria-hidden="true"></span>
  <span class="travel-habit-row__body"><strong>${escapeHtml(habit.title)}</strong><small>${escapeHtml(label)} · ${escapeHtml(item.periodLabel)}</small></span>
  <span class="tc-chip${item.due && !item.satisfied ? " tc-chip--accent" : ""}">${state}</span>
</label>`;
    }
    private renderItems(catalog: any) {
        const extended = catalog.trip.kind === "extended";
        return `
<section class="travel-panel travel-items tc-card" aria-labelledby="travel-items-title" data-travel-panel="items">
  <header class="travel-panel__header">
    <div><p class="kicker">Items</p><h3 id="travel-items-title">${extended ? "Current belongings" : "What is with you"}</h3><p>${catalog.withMe.length} with you · ${catalog.packingAttention.length} need attention</p></div>
    <a class="travel-panel__link" href="${this.router.tripWorkspaceHash(catalog.trip.id, "plan")}">Open Packing</a>
  </header>
  ${catalog.packingAttention.length ? `<div class="travel-item-group"><p class="travel-subhead">Needs attention</p>${catalog.packingAttention.map((entry: any) => this.renderAttentionItem(entry)).join("")}</div>` : ""}
  ${catalog.withMe.length ? `<div class="travel-item-group"><p class="travel-subhead">With you</p>${catalog.withMe.map((entry: any) => this.renderWithMeItem(entry)).join("")}</div>` : ""}
  ${catalog.packingAttention.length === 0 && catalog.withMe.length === 0 ? `<div class="travel-empty"><p>No current items to show.</p><span>Packing remains the source of truth for item state.</span></div>` : ""}
</section>`;
    }
    private renderAttentionItem(entry: any) {
        const { item, tripItem } = entry;
        const action = tripItem.state === "need" ? "Mark ready" : tripItem.state === "ready" ? "Pack" : "With me";
        const state = tripItem.state === "need" ? "Need" : tripItem.state === "ready" ? "Ready" : "Packed";
        return `
<div class="travel-item-row">
  <div><strong>${escapeHtml(item.name)}</strong><small>${tripItem.quantity > 1 ? `Qty ${tripItem.quantity} · ` : ""}${state}</small></div>
  <button class="tc-button tc-button--quiet" type="button" data-travel-item-action="advance" data-trip-item-id="${escapeHtml(tripItem.id)}">${action}</button>
</div>`;
    }
    private renderWithMeItem(entry: any) {
        const details = [entry.tripItem.quantity > 1 ? `Qty ${entry.tripItem.quantity}` : "", entry.tripItem.bag ?? "", entry.tripItem.location ?? "", entry.tripItem.acquiredDuringTrip ? "Acquired here" : ""].filter(Boolean);
        return `<div class="travel-item-row travel-item-row--static"><div><strong>${escapeHtml(entry.item.name)}</strong><small>${details.length ? details.map(escapeHtml).join(" · ") : "With me"}</small></div><span class="tc-chip">With me</span></div>`;
    }
    private async setPreparation(container: any, id: any, completed: any, input: any) {
        input.disabled = true;
        try {
            await this.service.setPreparationCompleted(id, completed);
            await this.refresh(container);
        }
        catch (error) {
            console.error("Travel preparation update failed.", error);
            input.checked = !completed;
            input.disabled = false;
        }
    }
    private async setTask(container: any, id: any, completed: any, input: any) {
        input.disabled = true;
        try {
            await this.service.setTaskCompleted(id, completed);
            await this.refresh(container);
        }
        catch (error) {
            console.error("Travel task update failed.", error);
            input.checked = !completed;
            input.disabled = false;
        }
    }
    private async setGoal(container: any, id: any, completed: any, input: any) {
        input.disabled = true;
        try {
            await this.service.setGoalCompleted(id, completed);
            await this.refresh(container, false);
        }
        catch (error) {
            console.error("Travel goal update failed.", error);
            input.checked = !completed;
            input.disabled = false;
        }
    }
    private async setHabit(container: any, id: any, completed: any, input: any) {
        const trip = this.trip;
        if (!trip)
            return;
        input.disabled = true;
        try {
            const tripDate = this.today ?? Application.Temporal.dateInTimeZone(new Date(), trip.timeZone ?? Application.Temporal.systemTimeZone());
            await this.service.setHabitSatisfied(id, trip.id, tripDate, completed);
            await this.refresh(container);
            Accessibility.announce(completed ? "Habit completed." : "Habit reopened.");
        }
        catch (error) {
            console.error("Habit check-in failed.", error);
            input.checked = !completed;
            input.disabled = false;
        }
    }
    private async advanceItem(container: any, id: any, button: any) {
        if (button.disabled)
            return;
        button.disabled = true;
        try {
            await this.service.advanceItem(id);
            await this.refresh(container);
        }
        catch (error) {
            console.error("Travel item update failed.", error);
            button.disabled = false;
        }
    }
    private async refresh(container: any, invalidateDerived: any = true) {
        const trip = this.trip;
        const region = container.querySelector("[data-travel-region]");
        if (!trip || !region)
            return;
        const catalog = await this.service.catalog(trip);
        region.outerHTML = this.render(catalog);
        if (invalidateDerived)
            await this.notifyTripDataChanged(container, trip.id);
    }
}

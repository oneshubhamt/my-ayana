import type { ISODate } from "../domain";
import type { PresentationContainer } from "./contracts";
import * as Application from "../application";
import { Format } from "./format";
import { Accessibility, escapeHtml } from "./primitives";

export class GlobalTodayScreen {
    declare private readonly service: Application.GlobalTodayService;
    declare private readonly router: Application.HashRouter;
    declare private today: ISODate;
    constructor(service: Application.GlobalTodayService, router: Application.HashRouter) {
        this.service = service;
        this.router = router;
        this.today = Application.Temporal.localIsoDate();
    }
    async mount(container: PresentationContainer): Promise<void> {
        const expectedHash = this.router.routeFor("today").hash;
        container.innerHTML = `<div class="screen" data-screen="today-loading"><div class="loading-state" role="status" aria-live="polite">Reading what matters today…</div></div>`;
        try {
            const catalog = await this.service.catalog();
            if (window.location.hash !== expectedHash)
                return;
            this.today = catalog.today;
            container.innerHTML = this.render(catalog);
            this.bind(container);
        }
        catch (error: any) {
            console.error("Global Today failed to load.", error);
            if (window.location.hash === expectedHash) {
                container.innerHTML = `<div class="screen" data-screen="today-error"><section class="empty-state tc-card tc-empty-state"><p class="empty-state__label">Today is unavailable</p><p>Ayana could not derive the current operational view from local data.</p></section></div>`;
            }
        }
    }
    private bind(container: any) {
        container.onchange = (event: any) => {
            const input = event.target;
            if (!(input instanceof HTMLInputElement))
                return;
            if (input.matches("[data-today-prep-toggle]")) {
                const id = input.dataset.prepId;
                if (id)
                    void this.setPreparation(container, id, input.checked, input);
                return;
            }
            if (input.matches("[data-today-task-toggle]")) {
                const id = input.dataset.taskId;
                if (id) void this.setTask(container, id, input.checked, input);
                return;
            }
            if (input.matches("[data-today-goal-toggle]")) {
                const id = input.dataset.goalId;
                if (id)
                    void this.setGoal(container, id, input.checked, input);
                return;
            }
            if (input.matches("[data-today-habit-toggle]")) {
                const id = input.dataset.habitId;
                const tripId = input.dataset.tripId;
                const date = input.dataset.habitDate;
                if (id && tripId && date)
                    void this.setHabit(container, id, tripId, date, input.checked, input);
            }
        };
        container.onclick = (event: any) => {
            const target = event.target;
            if (!(target instanceof Element))
                return;
            const button: any = target.closest("[data-today-item-action]");
            const id = button?.dataset.tripItemId;
            if (button && id)
                void this.advanceItem(container, id, button);
        };
    }
    private render(catalog: any) {
        if (catalog.focusTrips.length === 0)
            return this.renderEmpty(catalog.today);
        const activeCount = catalog.activeTrips.length;
        const focusLine = activeCount > 0
            ? `${activeCount} active ${activeCount === 1 ? "trip" : "trips"}${catalog.nextTrip ? " · next trip in view" : ""}`
            : "No active trip · looking ahead to your next trip";
        const next = catalog.summary.nextEvent;
        const habitsValue = catalog.summary.habitsDue > 0 ? `${catalog.summary.habitsSatisfied}/${catalog.summary.habitsDue}` : "—";
        const habitsLabel = catalog.summary.habitsDue > 0 ? "due habits complete" : "no habits due";
        return `
<div class="screen today-screen" data-screen="today" data-today-region>
  <header class="screen-header today-header">
    <div><p class="eyebrow">Cross-trip operational view</p><h1>Today</h1><p>What matters across active and upcoming travel.</p></div>
    <div class="today-header__meta"><strong>${escapeHtml(Format.weekdayDate(catalog.today))}</strong><span>${escapeHtml(focusLine)}</span></div>
  </header>

  <section class="travel-pulse tc-card today-pulse" aria-label="Cross-trip operational summary">
    <div class="travel-metric tc-metric travel-metric--next"><span>Next</span><strong>${escapeHtml(next ? Format.time(next.entry.event.startsAt, false, next.entry.timeZone) : "—")}</strong><small>${escapeHtml(next ? `${next.entry.event.title} · ${next.trip.name}` : "No upcoming event")}</small></div>
    <div class="travel-metric tc-metric"><span>Tasks</span><strong>${catalog.summary.taskCount}</strong><small>outstanding across focus trips</small></div>
    <div class="travel-metric tc-metric"><span>Habits</span><strong>${escapeHtml(habitsValue)}</strong><small>${escapeHtml(habitsLabel)}</small></div>
    <div class="travel-metric tc-metric"><span>Items</span><strong>${catalog.summary.itemAttentionCount}</strong><small>${catalog.summary.withMeCount} currently with you</small></div>
  </section>

  ${this.renderAttention(catalog)}
  ${this.renderFocusTrips(catalog)}

  <div class="today-grid">
    ${this.renderSchedule(catalog)}
    ${this.renderHabits(catalog)}
    ${this.renderTasks(catalog)}
    ${this.renderMoney(catalog)}
    ${this.renderItems(catalog)}
  </div>
</div>`;
    }
    private renderEmpty(today: any) {
        return `
<div class="screen today-screen" data-screen="today" data-today-region>
  <header class="screen-header today-header"><div><p class="eyebrow">Cross-trip operational view</p><h1>Today</h1><p>What matters now will be derived from your active and upcoming travel.</p></div><div class="today-header__meta"><strong>${escapeHtml(Format.weekdayDate(today))}</strong><span>No current travel context</span></div></header>
  <section class="today-empty tc-card tc-empty-state"><p class="empty-state__label">Nothing needs your attention here yet</p><p>Create a trip and Today will automatically synthesize its itinerary, preparation, tasks, goals, habits, packing and relevant money signals.</p><a class="tc-button tc-button--primary" href="${this.router.routeFor("trips").hash}">Open Trips</a></section>
</div>`;
    }
    private renderAttention(catalog: any) {
        if (catalog.preparationAttention.length === 0 && catalog.reminders.length === 0 && catalog.importantNotes.length === 0) return "";
        const counts: any[] = [];
        if (catalog.preparationAttention.length) counts.push(`${catalog.preparationAttention.length} preparation`);
        if (catalog.reminders.length) counts.push(`${catalog.reminders.length} ${catalog.reminders.length === 1 ? "reminder" : "reminders"}`);
        if (catalog.importantNotes.length) counts.push(`${catalog.importantNotes.length} important ${catalog.importantNotes.length === 1 ? "note" : "notes"}`);
        return `<section class="travel-panel today-attention tc-card" aria-labelledby="today-attention-title"><header class="travel-panel__header"><div><p class="kicker">Attention</p><h3 id="today-attention-title">What needs noticing now</h3><p>${escapeHtml(counts.join(" · "))}</p></div></header>${catalog.preparationAttention.length ? `<div class="travel-item-group"><p class="travel-subhead">Preparation still unresolved</p><div class="travel-check-list">${catalog.preparationAttention.map((item: any) => `<label class="travel-check-row"><input type="checkbox" data-today-prep-toggle data-prep-id="${escapeHtml(item.task.id)}" aria-label="Complete preparation ${escapeHtml(item.task.title)}"/><span class="travel-check-row__box" aria-hidden="true"></span><span class="travel-check-row__body"><strong>${escapeHtml(item.task.title)}</strong><small>Preparation · ${escapeHtml(item.trip.name)}</small></span></label>`).join("")}</div></div>` : ""}${catalog.reminders.length ? `<div class="travel-item-group"><p class="travel-subhead">Reminders</p>${catalog.reminders.map((item: any) => { const reminder = item.reminder; const meta = [item.trip.name, reminder.entry.event.location].filter(Boolean).join(" · "); return `<div class="travel-item-row travel-item-row--static"><div><strong>${escapeHtml(reminder.entry.event.title)}</strong><small>${escapeHtml(meta)}</small></div><span class="tc-chip tc-chip--accent">${reminder.minutesUntilStart <= 0 ? "Now" : `In ${reminder.minutesUntilStart} min`}</span></div>`; }).join("")}</div>` : ""}${catalog.importantNotes.length ? `<div class="travel-item-group"><p class="travel-subhead">Important notes</p>${catalog.importantNotes.map((item: any) => `<div class="travel-item-row travel-item-row--static"><div><strong>${escapeHtml(item.entry.content)}</strong><small>${escapeHtml(item.trip.name)} · ${item.entry.importantUntil ? `Until ${escapeHtml(Format.date(item.entry.importantUntil, false))}` : "Until cleared"}</small></div><a class="tc-button tc-button--quiet" href="${this.router.tripWorkspaceHash(item.trip.id, "remember")}">Open</a></div>`).join("")}</div>` : ""}</section>`;
    }
    private renderFocusTrips(catalog: any) {
        return `
<section class="today-focus" aria-labelledby="today-focus-title">
  <header class="today-section-heading"><div><p class="kicker">Travel context</p><h2 id="today-focus-title">Trips in focus</h2></div><span>${catalog.activeTrips.length ? "Active travel first; nearest upcoming trip also stays visible." : "Your nearest upcoming trip is the current planning horizon."}</span></header>
  <div class="today-focus__grid">${catalog.focusTrips.map((focus: any) => this.renderFocusTrip(focus)).join("")}</div>
</section>`;
    }
    private renderFocusTrip(focus: any) {
        const { trip, catalog } = focus;
        const active = focus.scope === "active";
        const context = active && catalog.context.dayNumber
            ? `Day ${catalog.context.dayNumber} of ${catalog.context.dayCount}`
            : `Starts ${Format.date(trip.startDate)}`;
        return `
<article class="today-trip tc-card${active ? " is-active" : ""}">
  <div class="today-trip__top"><span class="tc-chip${active ? " tc-chip--accent" : ""}">${active ? "Active" : "Next trip"}</span><span>${trip.kind === "extended" ? "Extended stay" : "Short trip"}</span></div>
  <h3>${escapeHtml(trip.name)}</h3>
  <p>${escapeHtml(context)}</p>
  <div class="today-trip__signals"><span><strong>${catalog.summary.taskCount}</strong> tasks</span><span><strong>${catalog.summary.itemAttentionCount}</strong> items</span>${active ? `<span><strong>${catalog.summary.habitsSatisfied}/${catalog.summary.habitsDue}</strong> habits</span>` : ""}</div>
  <a class="today-trip__link" href="${this.router.tripWorkspaceHash(trip.id, "travel")}">Open Travel</a>
</article>`;
    }
    private renderSchedule(catalog: any) {
        return `
<section class="travel-panel today-schedule tc-card" aria-labelledby="today-schedule-title">
  <header class="travel-panel__header"><div><p class="kicker">Current events</p><h3 id="today-schedule-title">Schedule</h3><p>${catalog.todayEvents.length ? `${catalog.todayEvents.length} ${catalog.todayEvents.length === 1 ? "event" : "events"} today` : "No active-trip events today"}</p></div></header>
  ${catalog.todayEvents.length ? `<div class="today-event-list">${catalog.todayEvents.map((item: any) => this.renderEvent(item, true)).join("")}</div>` : `<div class="travel-empty"><p>No events on today's active-trip timelines.</p><span>Future itinerary entries remain visible below.</span></div>`}
  ${catalog.upcomingEvents.length ? `<div class="travel-upcoming"><p class="travel-subhead">Coming up</p>${catalog.upcomingEvents.map((item: any) => this.renderUpcomingEvent(item)).join("")}</div>` : ""}
</section>`;
    }
    private renderEvent(item: any, showState: any) {
        const past = new Date(item.entry.event.startsAt).getTime() < Date.now();
        const meta = [item.trip.name, item.entry.event.location].filter(Boolean);
        return `<article class="travel-event${item.entry.event.completed ? " is-complete" : ""}${past ? " is-past" : ""}"><time datetime="${escapeHtml(item.entry.event.startsAt)}">${escapeHtml(Format.time(item.entry.event.startsAt, false, item.entry.timeZone))}</time><div><strong>${escapeHtml(item.entry.event.title)}</strong><small>${meta.map(escapeHtml).join(" · ")}</small></div>${showState ? `<a class="tc-chip" href="${this.router.tripWorkspaceHash(item.trip.id, "travel")}">${item.entry.event.completed ? "Complete" : past ? "Past" : "Open"}</a>` : ""}</article>`;
    }
    private renderUpcomingEvent(item: any) {
        return `<div class="travel-upcoming__row"><time datetime="${escapeHtml(item.entry.event.startsAt)}">${escapeHtml(Format.compactDateTime(item.entry.event.startsAt, false, item.entry.timeZone))}</time><span><strong>${escapeHtml(item.entry.event.title)}</strong> · ${escapeHtml(item.trip.name)}${item.entry.event.location ? ` · ${escapeHtml(item.entry.event.location)}` : ""}</span></div>`;
    }
    private renderTasks(catalog: any) {
        const outstanding = catalog.tasks.length + catalog.goals.length;
        const completed = catalog.completedTasks.length + catalog.completedGoals.length;
        const summary = outstanding ? `${catalog.tasks.length} ${catalog.tasks.length === 1 ? "task" : "tasks"} · ${catalog.goals.length} ${catalog.goals.length === 1 ? "goal" : "goals"}` : "Nothing outstanding";
        return `<section class="travel-panel today-tasks tc-card" aria-labelledby="today-tasks-title"><header class="travel-panel__header"><div><p class="kicker">Current work</p><h3 id="today-tasks-title">Tasks &amp; goals</h3><p>${escapeHtml(summary)}</p></div></header>${outstanding ? `<div class="travel-check-list">${catalog.tasks.map((item: any) => this.renderTask(item)).join("")}${catalog.goals.map((item: any) => this.renderGoal(item)).join("")}</div>` : `<div class="travel-empty"><p>Nothing needs action here.</p></div>`}${completed ? `<details class="completed-records"><summary>Completed · ${completed}</summary><div class="travel-check-list completed-records__list">${catalog.completedTasks.map((item: any) => this.renderTask(item)).join("")}${catalog.completedGoals.map((item: any) => this.renderGoal(item)).join("")}</div></details>` : ""}</section>`;
    }
    private renderTask(item: any) {
        const task = item.task;
        const meta = ["Task", item.trip.name, task.priority === "important" ? "Important" : "", task.dueAt ? `Due ${Format.compactDateTime(task.dueAt, false, item.trip.timeZone)}` : "", item.completed ? "Completed" : ""].filter(Boolean).join(" · ");
        return `<label class="travel-check-row${item.completed ? " is-complete" : ""}"><input type="checkbox" data-today-task-toggle data-task-id="${escapeHtml(task.id)}"${item.completed ? " checked" : ""} aria-label="${item.completed ? "Undo" : "Complete"} ${escapeHtml(task.title)}"/><span class="travel-check-row__box" aria-hidden="true"></span><span class="travel-check-row__body"><strong>${escapeHtml(task.title)}</strong><small>${escapeHtml(meta)}</small></span></label>`;
    }
    private renderGoal(item: any) {
        return `<label class="travel-check-row${item.completed ? " is-complete" : ""}"><input type="checkbox" data-today-goal-toggle data-goal-id="${escapeHtml(item.goal.id)}"${item.completed ? " checked" : ""} aria-label="${item.completed ? "Undo" : "Complete"} ${escapeHtml(item.goal.title)}"/><span class="travel-check-row__box" aria-hidden="true"></span><span class="travel-check-row__body"><strong>${escapeHtml(item.goal.title)}</strong><small>Goal · ${escapeHtml(item.trip.name)}${item.completed ? " · Completed" : ""}</small></span></label>`;
    }
    private renderMoney(catalog: any) {
        if (!catalog.moneySignals.length) return `<section class="travel-panel today-money tc-card" aria-labelledby="today-money-title"><header class="travel-panel__header"><div><p class="kicker">Money</p><h3 id="today-money-title">Current spending</h3><p>No spending or payment signal in the current travel context.</p></div></header></section>`;
        return `<section class="travel-panel today-money tc-card" aria-labelledby="today-money-title"><header class="travel-panel__header"><div><p class="kicker">Money</p><h3 id="today-money-title">Current spending</h3><p>Amounts remain per trip and currency rather than being combined incorrectly.</p></div></header><div class="travel-item-group">${catalog.moneySignals.map((signal: any) => { const summary = signal.money.summary, currency = signal.money.settings.currency; const meta = [`${Format.currency(summary.spentToday, currency)} today`]; if (summary.remaining !== undefined) meta.push(`${Format.currency(summary.remaining, currency)} remaining`); if (signal.duePayables.length) meta.push(`${signal.duePayables.length} due ${signal.duePayables.length === 1 ? "payment" : "payments"}`); else if (summary.payableCount) meta.push(`${summary.payableCount} outstanding ${summary.payableCount === 1 ? "payment" : "payments"}`); return `<div class="travel-item-row travel-item-row--static"><div><strong>${escapeHtml(signal.trip.name)}</strong><small>${escapeHtml(meta.join(" · "))}</small></div><a class="tc-button tc-button--quiet" href="${this.router.tripMoneyHash(signal.trip.id)}">Money</a></div>`; }).join("")}</div></section>`;
    }
    private renderHabits(catalog: any) {
        return `
<section class="travel-panel today-habits tc-card" aria-labelledby="today-habits-title">
  <header class="travel-panel__header"><div><p class="kicker">Habits</p><h3 id="today-habits-title">Across active trips</h3><p>${catalog.activeTrips.length ? "Only active-trip habits are executable here." : "No active trip, so no habits are due."}</p></div></header>
  ${catalog.habits.length ? `<div class="travel-habit-list">${catalog.habits.map((habit: any) => this.renderHabit(habit)).join("")}</div>` : `<div class="travel-empty"><p>No active-trip habits.</p><span>Habits become operational when their trip is active.</span></div>`}
</section>`;
    }
    private renderHabit(item: any) {
        const { habit } = item.status;
        const cadence = habit.cadence === "daily" ? "Daily" : habit.cadence === "weekly" ? "Weekly" : "Flexible";
        const state = item.status.satisfied ? "Complete" : item.status.due ? "Due" : "Optional";
        return `<label class="travel-habit-row${item.status.satisfied ? " is-complete" : ""}"><input type="checkbox" data-today-habit-toggle data-habit-id="${escapeHtml(habit.id)}" data-trip-id="${escapeHtml(item.trip.id)}" data-habit-date="${escapeHtml(item.date)}"${item.status.satisfied ? " checked" : ""} aria-label="${item.status.satisfied ? "Undo" : "Complete"} ${escapeHtml(habit.title)}"/><span class="travel-check-row__box" aria-hidden="true"></span><span class="travel-habit-row__body"><strong>${escapeHtml(habit.title)}</strong><small>${escapeHtml(cadence)} · ${escapeHtml(item.trip.name)}</small></span><span class="tc-chip${item.status.due && !item.status.satisfied ? " tc-chip--accent" : ""}">${state}</span></label>`;
    }
    private renderItems(catalog: any) {
        return `
<section class="travel-panel today-items tc-card" aria-labelledby="today-items-title">
  <header class="travel-panel__header"><div><p class="kicker">Items</p><h3 id="today-items-title">Belongings needing context</h3><p>${catalog.packingAttention.length} need attention · ${catalog.withMe.length} with you</p></div></header>
  ${catalog.packingAttention.length ? `<div class="travel-item-group"><p class="travel-subhead">Needs attention</p>${catalog.packingAttention.map((item: any) => this.renderAttentionItem(item)).join("")}</div>` : ""}
  ${catalog.withMe.length ? `<div class="travel-item-group"><p class="travel-subhead">With you</p>${catalog.withMe.map((item: any) => this.renderWithMeItem(item)).join("")}</div>` : ""}
  ${catalog.packingAttention.length === 0 && catalog.withMe.length === 0 ? `<div class="travel-empty"><p>No current items to show.</p><span>Packing remains the source of truth.</span></div>` : ""}
</section>`;
    }
    private renderAttentionItem(item: any) {
        const { tripItem } = item.entry;
        const action = tripItem.state === "need" ? "Mark ready" : tripItem.state === "ready" ? "Pack" : "With me";
        const state = tripItem.state === "need" ? "Need" : tripItem.state === "ready" ? "Ready" : "Packed";
        return `<div class="travel-item-row"><div><strong>${escapeHtml(item.entry.item.name)}</strong><small>${escapeHtml(state)} · ${escapeHtml(item.trip.name)}</small></div><button class="tc-button tc-button--quiet" type="button" data-today-item-action="advance" data-trip-item-id="${escapeHtml(tripItem.id)}">${action}</button></div>`;
    }
    private renderWithMeItem(item: any) {
        return `<div class="travel-item-row travel-item-row--static"><div><strong>${escapeHtml(item.entry.item.name)}</strong><small>With me · ${escapeHtml(item.trip.name)}</small></div><span class="tc-chip">With me</span></div>`;
    }
    private async setPreparation(container: any, id: any, completed: any, input: any) {
        input.disabled = true;
        try {
            await this.service.setPreparationCompleted(id, completed);
            await this.refresh(container);
        }
        catch (error: any) {
            console.error("Today preparation update failed.", error);
            input.checked = !completed;
            input.disabled = false;
        }
    }
    private async setTask(container: any, id: any, completed: any, input: any) {
        input.disabled = true;
        try { await this.service.setTaskCompleted(id, completed); await this.refresh(container); }
        catch (error: any) { console.error("Today task update failed.", error); input.checked = !completed; input.disabled = false; }
    }
    private async setGoal(container: any, id: any, completed: any, input: any) {
        input.disabled = true;
        try {
            await this.service.setGoalCompleted(id, completed);
            await this.refresh(container);
        }
        catch (error: any) {
            console.error("Today goal update failed.", error);
            input.checked = !completed;
            input.disabled = false;
        }
    }
    private async setHabit(container: any, id: any, tripId: any, date: any, completed: any, input: any) {
        input.disabled = true;
        try {
            await this.service.setHabitSatisfied(id, tripId, date, completed);
            await this.refresh(container);
            Accessibility.announce(completed ? "Habit completed." : "Habit reopened.");
        }
        catch (error: any) {
            console.error("Today habit check-in failed.", error);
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
        catch (error: any) {
            console.error("Today item update failed.", error);
            button.disabled = false;
        }
    }
    private async refresh(container: any) {
        const catalog = await this.service.catalog();
        this.today = catalog.today;
        const region = container.querySelector("[data-today-region]");
        if (region)
            region.outerHTML = this.render(catalog);
    }
}

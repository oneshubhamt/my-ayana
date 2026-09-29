import type { HabitCheckInRepository } from "../../data";
import type { HabitCadence, HabitCheckInId, HabitId, ISODate, Trip, TripId, TripItemId, WorkItemId } from "../../domain";
import { Records, Temporal } from "../foundation";
import { TripSelectors } from "../selectors";
import type { TripReadModelService, TripSnapshotLoader } from "../snapshots";
import type {
  GlobalTodayCatalog,
  GlobalTodayEvent,
  GlobalTodayFocus,
  GoalRecord,
  PreparationRecord,
  ReturnCatalog,
  TaskRecord,
  TravelCatalog,
} from "./models";
import type { PackingService } from "./packing";
import type { TripService } from "./trips";
import type { GoalsHabitsService, PreparationService, TaskService } from "./work-items";
import type { TripItem } from "../../domain";

export class TravelService {
    constructor(
        private readonly preparation: PreparationService,
        private readonly tasks: TaskService,
        private readonly packing: PackingService,
        private readonly goalsHabits: GoalsHabitsService,
        private readonly habitCheckIns: HabitCheckInRepository,
        private readonly snapshotLoader: TripSnapshotLoader,
    ) {}
    async catalog(trip: Trip, now: Date = new Date()): Promise<TravelCatalog> {
        const snapshot = await this.snapshotLoader.load(trip.id, "travel");
        return TripSelectors.selectTravel(snapshot, trip, now);
    }
    setPreparationCompleted(id: WorkItemId, completed: boolean): Promise<PreparationRecord> {
        return this.preparation.setCompleted(id, completed);
    }
    setTaskCompleted(id: WorkItemId, completed: boolean): Promise<TaskRecord> {
        return this.tasks.setCompleted(id, completed);
    }
    setGoalCompleted(id: WorkItemId, completed: boolean): Promise<GoalRecord> {
        return this.goalsHabits.setGoalCompleted(id, completed);
    }
    advanceItem(id: TripItemId): Promise<TripItem> {
        return this.packing.advance(id);
    }
    async setHabitSatisfied(habitId: HabitId, tripId: TripId, date: ISODate, satisfied: boolean): Promise<void> {
        const habit = await this.goalsHabits.habit(habitId);
        if (!habit || habit.tripId !== tripId)
            throw new Error("Habit not found for this trip.");
        const existing = await this.habitCheckIns.listForHabit(habitId);
        const matching = existing.filter((checkIn) => inHabitPeriod(checkIn.date, date, habit.cadence));
        if (!satisfied) {
            await Promise.all(matching.map((checkIn) => this.habitCheckIns.delete(checkIn.id)));
            return;
        }
        if (matching.length > 0)
            return;
        await this.habitCheckIns.save({
            id: Records.createId<HabitCheckInId>("habit-checkin"),
            tripId,
            habitId,
            date,
            createdAt: Records.now(),
        });
    }
}

function inHabitPeriod(checkInDate: ISODate, referenceDate: ISODate, cadence: HabitCadence): boolean {
    if (cadence === "daily" || cadence === "flexible")
        return checkInDate === referenceDate;
    const start = Temporal.startOfIsoWeek(referenceDate);
    const end = Temporal.addDays(start, 6);
    return checkInDate >= start && checkInDate <= end;
}

type TripScoped<T> = T & { readonly trip: Trip };
const byEventStart = (a: { readonly entry: { readonly event: { readonly startsAt: string } } }, b: { readonly entry: { readonly event: { readonly startsAt: string } } }) =>
    a.entry.event.startsAt.localeCompare(b.entry.event.startsAt);

export class GlobalTodayService {
    constructor(
        private readonly trips: TripService,
        private readonly readModels: TripReadModelService,
        private readonly travel: TravelService,
    ) {}
    async catalog(now: Date = new Date()): Promise<GlobalTodayCatalog> {
        const today = Temporal.localIsoDate(now);
        const tripCatalog = await this.trips.catalog("all");
        const activeTrips = tripCatalog.items.filter((trip) => this.trips.classify(trip, now) === "active");
        const nextUpcoming = tripCatalog.items
            .filter((trip) => this.trips.classify(trip, now) === "upcoming")
            .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.name.localeCompare(b.name, undefined, { sensitivity: "base" }))[0];
        const focusSources: Array<{ trip: Trip; scope: GlobalTodayFocus["scope"] }> = activeTrips.map((trip) => ({ trip, scope: "active" }));
        if (nextUpcoming) focusSources.push({ trip: nextUpcoming, scope: "next" });
        const catalogs = await this.readModels.todayTrips(focusSources.map((focus) => focus.trip), now);
        const focusTrips: GlobalTodayFocus[] = focusSources.flatMap(({ trip, scope }) => {
            const catalog = catalogs.get(trip.id);
            return catalog ? [{ trip, scope, catalog }] : [];
        });
        const activeFocus = focusTrips.filter((focus) => focus.scope === "active");
        const nextFocus = focusTrips.find((focus) => focus.scope === "next");
        const each = <T>(sources: readonly GlobalTodayFocus[], pick: (focus: GlobalTodayFocus) => readonly T[]) =>
            sources.flatMap((focus) => pick(focus).map((value) => ({ trip: focus.trip, value })));
        const todayEvents: GlobalTodayEvent[] = each(activeFocus, (focus) => focus.catalog.todayEvents)
            .map(({ trip, value }): GlobalTodayEvent => ({ trip, entry: value, timing: "today" }))
            .sort(byEventStart);
        const upcomingEvents: GlobalTodayEvent[] = each(focusTrips, (focus) => focus.catalog.upcomingEvents)
            .map(({ trip, value }): GlobalTodayEvent => ({ trip, entry: value, timing: "upcoming" }))
            .sort(byEventStart)
            .slice(0, 8);
        const tasks = each(focusTrips, (focus) => focus.catalog.tasksOutstanding).map(({ trip, value }) => ({ trip, task: value, completed: false as const }));
        const completedTasks = each(focusTrips, (focus) => focus.catalog.tasksCompleted).map(({ trip, value }) => ({ trip, task: value, completed: true as const }));
        const goals = each(focusTrips, (focus) => focus.catalog.goalsOutstanding).map(({ trip, value }) => ({ trip, goal: value, completed: false as const }));
        const completedGoals = each(focusTrips, (focus) => focus.catalog.goalsCompleted).map(({ trip, value }) => ({ trip, goal: value, completed: true as const }));
        const preparationAttention = each(focusTrips, (focus) => focus.catalog.preparationOutstanding).map(({ trip, value }) => ({ trip, task: value }));
        const habits = activeFocus.flatMap((focus) => focus.catalog.habits.map((status) => ({ trip: focus.trip, status, date: focus.catalog.context.today })));
        const packingAttention = each(focusTrips, (focus) => focus.catalog.packingAttention).map(({ trip, value }) => ({ trip, entry: value }));
        const withMe = each(activeFocus, (focus) => focus.catalog.withMe).map(({ trip, value }) => ({ trip, entry: value }));
        const reminders = each(focusTrips, (focus) => focus.catalog.activeReminders).map(({ trip, value }) => ({ trip, reminder: value }));
        const importantNotes = each(focusTrips, (focus) => focus.catalog.importantNotes).map(({ trip, value }) => ({ trip, entry: value }));
        const moneySignals = focusTrips
            .map((focus) => ({ trip: focus.trip, money: focus.catalog.money, duePayables: focus.catalog.duePayables }))
            .filter(({ money, duePayables }) => money.summary.actual > 0 || money.summary.planned !== undefined || money.summary.payableCount > 0 || duePayables.length > 0);
        const dueHabits = habits.filter(({ status }) => status.due);
        const nextEvent = this.nextEvent(focusTrips, now);
        return {
            today,
            activeTrips: activeFocus,
            ...(nextFocus ? { nextTrip: nextFocus } : {}),
            focusTrips,
            summary: {
                taskCount: tasks.length,
                goalCount: goals.length,
                preparationAttentionCount: preparationAttention.length,
                habitsDue: dueHabits.length,
                habitsSatisfied: dueHabits.filter(({ status }) => status.satisfied).length,
                itemAttentionCount: packingAttention.length,
                withMeCount: withMe.length,
                reminderCount: reminders.length,
                importantNoteCount: importantNotes.length,
                paymentDueCount: moneySignals.reduce((sum, signal) => sum + signal.duePayables.length, 0),
                ...(nextEvent ? { nextEvent } : {}),
            },
            todayEvents, upcomingEvents, tasks, completedTasks, goals, completedGoals, preparationAttention,
            habits, packingAttention, withMe, reminders, importantNotes, moneySignals,
        };
    }
    setPreparationCompleted(id: WorkItemId, completed: boolean): Promise<PreparationRecord> { return this.travel.setPreparationCompleted(id, completed); }
    setTaskCompleted(id: WorkItemId, completed: boolean): Promise<TaskRecord> { return this.travel.setTaskCompleted(id, completed); }
    setGoalCompleted(id: WorkItemId, completed: boolean): Promise<GoalRecord> { return this.travel.setGoalCompleted(id, completed); }
    setHabitSatisfied(habitId: HabitId, tripId: TripId, date: ISODate, satisfied: boolean): Promise<void> { return this.travel.setHabitSatisfied(habitId, tripId, date, satisfied); }
    advanceItem(id: TripItemId): Promise<TripItem> { return this.travel.advanceItem(id); }
    private nextEvent(focusTrips: readonly GlobalTodayFocus[], now: Date): GlobalTodayEvent | undefined {
        const candidate = focusTrips
            .flatMap((focus): Array<TripScoped<{ entry: NonNullable<TravelCatalog["summary"]["nextEvent"]> }>> =>
                focus.catalog.summary.nextEvent ? [{ trip: focus.trip, entry: focus.catalog.summary.nextEvent }] : [])
            .sort(byEventStart)[0];
        if (!candidate) return undefined;
        const timeZone = candidate.entry.timeZone ?? Temporal.resolveEventTimeZone(candidate.entry.event, candidate.trip);
        const eventDate = Temporal.dateInTimeZone(new Date(candidate.entry.event.startsAt), timeZone);
        const today = Temporal.dateInTimeZone(now, candidate.trip.timeZone ?? Temporal.systemTimeZone());
        return { ...candidate, timing: eventDate === today ? "today" : "upcoming" };
    }
}

export class ReturnService {
    constructor(
        private readonly tasks: TaskService,
        private readonly packing: PackingService,
        private readonly snapshotLoader: TripSnapshotLoader,
    ) {}
    async catalog(trip: Trip, now: Date = new Date()): Promise<ReturnCatalog> {
        const snapshot = await this.snapshotLoader.load(trip.id, "return");
        return TripSelectors.selectReturn(snapshot, trip, now);
    }
    setTaskCompleted(id: WorkItemId, completed: boolean): Promise<TaskRecord> {
        return this.tasks.setCompleted(id, completed);
    }
    advanceItem(id: TripItemId): Promise<TripItem> {
        return this.packing.advance(id);
    }
}

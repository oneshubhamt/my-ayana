import {
  AppSettingsRepository,
  BackupRepository,
  CategoryBudgetRepository,
  DATA_LIMITS,
  DocumentRepository,
  EncounterRepository,
  ExpenseCategoryRepository,
  ExpenseRepository,
  GoalRepository,
  HabitCheckInRepository,
  HabitRepository,
  InboxRepository,
  ItemRepository,
  ItineraryRepository,
  JournalRepository,
  PayableRepository,
  PersonRepository,
  PlaceRepository,
  PlaceVisitRepository,
  PreparationRepository,
  TaskRepository,
  TripAggregateRepository,
  TripItemRepository,
  TripMoneySettingsRepository,
  TripRepository,
} from "../data";
import type {
  CategoryBudget,
  CategoryBudgetId,
  Document,
  DocumentId,
  DocumentKind,
  Encounter,
  EncounterId,
  Expense,
  ExpenseCategory,
  ExpenseCategoryId,
  ExpenseId,
  Goal,
  Habit,
  HabitCadence,
  HabitCheckIn,
  HabitId,
  InboxItem,
  InboxItemId,
  ItineraryEvent,
  ItineraryEventId,
  Item,
  ItemId,
  JournalEntry,
  JournalEntryId,
  JournalEntryType,
  Payable,
  PayableId,
  Person,
  PersonId,
  Place,
  PlaceId,
  PlaceVisit,
  PlaceVisitId,
  Preparation,
  ReminderMinutesBefore,
  Task,
  TaskPriority,
  ThemePreference,
  Trip,
  TripId,
  TripItem,
  TripItemId,
  TripItemState,
  TripKind,
  WorkItemId,
} from "../domain";
import {
  Dates,
  ItemCategories,
  Records,
  Reusable,
  Temporal,
  Text,
  normalizeCurrencyCode,
  normalizeTwoDecimalCurrencyCode,
} from "./foundation";
import { TripReadModelService, TripSelectors, TripSnapshotLoader } from "./snapshots";

export class PreparationValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "PreparationValidationError";
    }
}

export class PreparationService {
    constructor(private readonly repository: PreparationRepository) {}
    async catalog(tripId: any) {
        return TripSelectors.selectPreparation({ preparationTasks: await this.repository.listForTrip(tripId) });
    }
    get(id: any) {
        return this.repository.get(id);
    }
    async create(tripId: any, input: any) {
        const title = this.validateTitle(input.title);
        const timestamp = new Date().toISOString();
        const task: any = {
            id: Records.createId("prep"),
            tripId,
            title,
            completed: false,
            createdAt: timestamp,
            updatedAt: timestamp
        };
        await this.repository.save(task);
        return task;
    }
    async update(id: any, input: any) {
        const existing = await this.requireTask(id);
        const task: any = {
            ...existing,
            title: this.validateTitle(input.title),
            updatedAt: new Date().toISOString()
        };
        await this.repository.save(task);
        return task;
    }
    async setCompleted(id: any, completed: any) {
        const existing = await this.requireTask(id);
        if (existing.completed === completed)
            return existing;
        const task: any = {
            ...existing,
            completed,
            updatedAt: new Date().toISOString()
        };
        await this.repository.save(task);
        return task;
    }
    delete(id: any) {
        return this.repository.delete(id);
    }
                            validateTitle(value: any) {
        return Text.required(value, 180, "Add something that needs to be done.", "Keep the preparation task under 180 characters.", (message: any) => new PreparationValidationError(message));
    }
    async requireTask(id: any) {
        return Records.require(this.repository.get(id), "Preparation task not found.");
    }
}

const TASK_PRIORITIES = ["normal", "important"];
export class TaskValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "TaskValidationError";
    }
}

export class TaskService {
    constructor(
        private readonly repository: TaskRepository,
        private readonly tripRepository: TripRepository,
    ) {}
    async catalog(tripId: any) {
        const [tasks, trip] = await Promise.all([this.repository.listForTrip(tripId), this.tripRepository.get(tripId)]);
        const catalog = TripSelectors.selectTasks({ tasks });
        catalog.timeZone = trip?.timeZone ?? Temporal.systemTimeZone();
        return catalog;
    }
    get(id: any) {
        return this.repository.get(id);
    }
    async create(tripId: any, input: any) {
        const timestamp = new Date().toISOString();
        const task: any = {
            id: Records.createId("task"),
            tripId,
            title: this.validateTitle(input.title),
            completed: false,
            priority: this.validatePriority(input.priority ?? "normal"),
            createdAt: timestamp,
            updatedAt: timestamp
        };
        const dueAt = await this.normalizeDueAt(tripId, input.dueAtLocal);
        if (dueAt) task.dueAt = dueAt;
        Text.setOptional(task, "note", this.validateNote(input.note));
        await this.repository.save(task);
        return task;
    }
    async update(id: any, input: any) {
        const existing = await this.requireTask(id);
        const task: any = {
            ...existing,
            title: this.validateTitle(input.title),
            priority: this.validatePriority(input.priority ?? "normal"),
            updatedAt: new Date().toISOString()
        };
        const dueAt = await this.normalizeDueAt(existing.tripId, input.dueAtLocal);
        if (dueAt) task.dueAt = dueAt; else delete task.dueAt;
        Text.setOptional(task, "note", this.validateNote(input.note));
        await this.repository.save(task);
        return task;
    }
    async setCompleted(id: any, completed: any) {
        const existing = await this.requireTask(id);
        if (existing.completed === completed) return existing;
        const task: any = { ...existing, completed, updatedAt: new Date().toISOString() };
        await this.repository.save(task);
        return task;
    }
    delete(id: any) {
        return this.repository.delete(id);
    }
    validateTitle(value: any) {
        return Text.required(value, 180, "Add a task to do.", "Keep the task under 180 characters.", (message: any) => new TaskValidationError(message));
    }
    validatePriority(value: any) {
        if (!TASK_PRIORITIES.includes(value)) throw new TaskValidationError("Choose a valid task priority.");
        return value;
    }
    validateNote(value: any) {
        const normalized = value?.replace(/\r\n?/g, "\n").trim();
        if (normalized && normalized.length > 1200) throw new TaskValidationError("Keep the task note under 1,200 characters.");
        return normalized;
    }
    async normalizeDueAt(tripId: any, value: any) {
        if (!value?.trim()) return undefined;
        const trip = await Records.require(this.tripRepository.get(tripId), "Trip not found.");
        return Dates.optionalLocalDateTimeToIso(value, trip.timeZone ?? Temporal.systemTimeZone(), "Choose a valid task date and time.", (message: any) => new TaskValidationError(message));
    }
    async requireTask(id: any) {
        return Records.require(this.repository.get(id), "Task not found.");
    }
}

const HABIT_CADENCES = ["daily", "weekly", "flexible"];
export class GoalsHabitsValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "GoalsHabitsValidationError";
    }
}

export class GoalsHabitsService {
    constructor(
        private readonly goals: GoalRepository,
        private readonly habits: HabitRepository,
        private readonly habitCheckIns: HabitCheckInRepository,
    ) {}
    async catalog(tripId: any) {
        const [goals, habits] = await Promise.all([this.goals.listForTrip(tripId), this.habits.listForTrip(tripId)]);
        return TripSelectors.selectGoalsHabits({ goals, habits });
    }
    goal(id: any) {
        return this.goals.get(id);
    }
    habit(id: any) {
        return this.habits.get(id);
    }
    async createGoal(tripId: any, input: any) {
        const timestamp = new Date().toISOString();
        const goal: any = {
            id: Records.createId("goal"),
            tripId,
            title: this.validateTitle(input.title, "goal"),
            completed: false,
            createdAt: timestamp,
            updatedAt: timestamp
        };
        await this.goals.save(goal);
        return goal;
    }
    async updateGoal(id: any, input: any) {
        const existing = await this.requireGoal(id);
        const goal: any = {
            ...existing,
            title: this.validateTitle(input.title, "goal"),
            updatedAt: new Date().toISOString()
        };
        await this.goals.save(goal);
        return goal;
    }
    async setGoalCompleted(id: any, completed: any) {
        const existing = await this.requireGoal(id);
        if (existing.completed === completed)
            return existing;
        const goal: any = { ...existing, completed, updatedAt: new Date().toISOString() };
        await this.goals.save(goal);
        return goal;
    }
    deleteGoal(id: any) {
        return this.goals.delete(id);
    }
    async createHabit(tripId: any, input: any) {
        const timestamp = new Date().toISOString();
        const habit: any = {
            id: Records.createId("habit"),
            tripId,
            title: this.validateTitle(input.title, "habit"),
            cadence: this.validateCadence(input.cadence),
            createdAt: timestamp,
            updatedAt: timestamp
        };
        await this.habits.save(habit);
        return habit;
    }
    async updateHabit(id: any, input: any) {
        const existing = await this.requireHabit(id);
        const habit: any = {
            ...existing,
            title: this.validateTitle(input.title, "habit"),
            cadence: this.validateCadence(input.cadence),
            updatedAt: new Date().toISOString()
        };
        await this.habits.save(habit);
        return habit;
    }
    async deleteHabit(id: any) {
        const checkIns = await this.habitCheckIns.listForHabit(id);
        await this.habits.deleteWithCheckIns(id, checkIns);
    }
                                        validateTitle(value: any, kind: any) {
        return Text.required(value, 180, kind === "goal" ? "Add a goal to accomplish." : "Add a habit to maintain.", `Keep the ${kind} under 180 characters.`, (message: any) => new GoalsHabitsValidationError(message));
    }
    validateCadence(value: any) {
        if (!HABIT_CADENCES.includes(value))
            throw new GoalsHabitsValidationError("Choose a valid habit cadence.");
        return value;
    }
    async requireGoal(id: any) {
        return Records.require(this.goals.get(id), "Goal not found.");
    }
    async requireHabit(id: any) {
        return Records.require(this.habits.get(id), "Habit not found.");
    }
}

const PACKING_STATES = [
    "need",
    "ready",
    "packed",
    "with-me",
    "return-packed",
    "home"
];
export class PackingValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "PackingValidationError";
    }
}

export class PackingService {
    constructor(
        private readonly itemRepository: ItemRepository,
        private readonly tripItemRepository: TripItemRepository,
    ) {}
    async catalog(tripId: any) {
        const [items, tripItems] = await Promise.all([this.itemRepository.list(), this.tripItemRepository.listForTrip(tripId)]);
        return TripSelectors.selectPacking({ items, tripItems });
    }
    getTripItem(id: any) {
        return this.tripItemRepository.get(id);
    }
    getItem(id: any) {
        return this.itemRepository.get(id);
    }
    async add(tripId: any, input: any) {
        const name = this.validateName(input.name);
        const quantity = this.validateQuantity(input.quantity);
        const category = ItemCategories.normalize(input.category, (message: any) => new PackingValidationError(message));
        const existingItems = await this.itemRepository.list();
        const itemIndex = Reusable.indexByName(existingItems, (candidate: any) => candidate.name);
        const resolvedItem = await Reusable.resolveByName(name, itemIndex, () => {
            const timestamp = new Date().toISOString();
            return { id: Records.createId("item"), name, category, createdAt: timestamp, updatedAt: timestamp };
        }, (item: any) => this.itemRepository.save(item));
        const item = resolvedItem.record;
        const createdItem = resolvedItem.created;
        const tripItems = await this.tripItemRepository.listForTrip(tripId);
        if (tripItems.some((candidate: any) => candidate.itemId === item.id)) {
            if (createdItem)
                await this.itemRepository.delete(item.id);
            throw new PackingValidationError("That item is already on this trip.");
        }
        const tripItem = this.createTripItem(tripId, item.id, quantity, input.acquiredDuringTrip);
        try {
            await this.tripItemRepository.save(tripItem);
        }
        catch (error) {
            if (createdItem)
                await this.itemRepository.delete(item.id);
            throw error;
        }
        return { item, tripItem };
    }
    async addLibraryItem(tripId: any, itemId: any) {
        const item = await Records.require(this.itemRepository.get(itemId), "Item not found.");
        const tripItems = await this.tripItemRepository.listForTrip(tripId);
        if (tripItems.some((candidate: any) => candidate.itemId === item.id)) {
            throw new PackingValidationError("That item is already on this trip.");
        }
        const tripItem = this.createTripItem(tripId, item.id, 1, false);
        await this.tripItemRepository.save(tripItem);
        return { item, tripItem };
    }
    async updateTripItem(id: any, input: any) {
        const existing = await this.requireTripItem(id);
        const next: any = {
            ...existing,
            quantity: this.validateQuantity(input.quantity),
            state: this.validateState(input.state),
            acquiredDuringTrip: input.acquiredDuringTrip,
            updatedAt: new Date().toISOString()
        };
        this.applyOptional(next, "bag", input.bag, 100, "Keep the bag name under 100 characters.");
        this.applyOptional(next, "location", input.location, 120, "Keep the location under 120 characters.");
        this.applyOptional(next, "notes", input.notes, 600, "Keep notes under 600 characters.");
        await this.tripItemRepository.save(next);
        return next;
    }
    async advance(id: any) {
        const existing = await this.requireTripItem(id);
        const currentIndex = PACKING_STATES.indexOf(existing.state);
        if (currentIndex < 0 || currentIndex === PACKING_STATES.length - 1)
            return existing;
        const state = PACKING_STATES[currentIndex + 1];
        if (!state)
            return existing;
        const next: any = {
            ...existing,
            state,
            updatedAt: new Date().toISOString()
        };
        await this.tripItemRepository.save(next);
        return next;
    }
    removeFromTrip(id: any) {
        return this.tripItemRepository.delete(id);
    }
    createTripItem(tripId: any, itemId: any, quantity: any, acquiredDuringTrip: any) {
        const timestamp = new Date().toISOString();
        return {
            id: Records.createId("trip-item"),
            tripId,
            itemId,
            state: acquiredDuringTrip ? "with-me" : "need",
            quantity,
            acquiredDuringTrip,
            createdAt: timestamp,
            updatedAt: timestamp
        };
    }
    async requireTripItem(id: any) {
        return Records.require(this.tripItemRepository.get(id), "Trip item not found.");
    }
                validateName(value: any) {
        return Text.required(value, 120, "Add an item name.", "Keep the item name under 120 characters.", (message: any) => new PackingValidationError(message));
    }
    validateQuantity(value: any) {
        if (!Number.isInteger(value) || value < 1 || value > DATA_LIMITS.tripItemQuantity) {
            throw new PackingValidationError("Quantity must be a whole number from 1 to 9,999.");
        }
        return value;
    }
    validateState(value: any) {
        if (!PACKING_STATES.includes(value))
            throw new PackingValidationError("Choose a valid item state.");
        return value;
    }
    applyOptional(target: any, key: any, value: any, maxLength: any, message: any) {
        Text.setOptional(target, key, Text.optional(value, maxLength, message, (error: any) => new PackingValidationError(error)));
    }
}

const REMINDER_VALUES = [0, 15, 30, 60, 120, 1440];
export class ItineraryValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "ItineraryValidationError";
    }
}

export class ItineraryService {
    constructor(
        private readonly itineraryRepository: ItineraryRepository,
        private readonly documents: DocumentService,
        private readonly snapshotLoader: TripSnapshotLoader,
        private readonly tripRepository: TripRepository,
    ) {}
    async catalog(tripId: any) {
        const now = new Date();
        const [snapshot, trip] = await Promise.all([
            this.snapshotLoader.load(tripId, "itinerary"),
            this.tripRepository.get(tripId)
        ]);
        return TripSelectors.selectItinerary(snapshot, now, trip ?? { timeZone: Temporal.systemTimeZone() });
    }
    get(id: any) {
        return this.itineraryRepository.get(id);
    }
    async entry(id: any) {
        const event = await this.itineraryRepository.get(id);
        if (!event)
            return undefined;
        const [snapshot, trip] = await Promise.all([
            this.snapshotLoader.load(event.tripId, "itinerary"),
            this.tripRepository.get(event.tripId)
        ]);
        const catalog = TripSelectors.selectItinerary(snapshot, new Date(), trip ?? { timeZone: Temporal.systemTimeZone() });
        return catalog.entries.find((entry: any) => entry.event.id === id);
    }
    async create(tripId: any, input: any) {
        const normalized = await this.normalize(input, tripId);
        const timestamp = new Date().toISOString();
        const event: any = {
            id: Records.createId("event"),
            tripId,
            title: normalized.title,
            startsAt: normalized.startsAt,
            personIds: normalized.personIds,
            documentIds: normalized.documentIds,
            expenseIds: normalized.expenseIds,
            completed: false,
            createdAt: timestamp,
            updatedAt: timestamp
        };
        Text.setOptional(event, "location", normalized.location);
        Text.setOptional(event, "timeZone", normalized.timeZone);
        if (normalized.reminderMinutesBefore !== undefined)
            event.reminderMinutesBefore = normalized.reminderMinutesBefore;
        Text.setOptional(event, "notes", normalized.notes);
        await this.itineraryRepository.save(event);
        return event;
    }
    async update(id: any, input: any) {
        const existing = await Records.require(this.itineraryRepository.get(id), "Itinerary event not found.");
        const normalized = await this.normalize(input, existing.tripId);
        const next: any = {
            ...existing,
            title: normalized.title,
            startsAt: normalized.startsAt,
            personIds: normalized.personIds,
            documentIds: normalized.documentIds,
            expenseIds: normalized.expenseIds,
            updatedAt: new Date().toISOString()
        };
        Text.setOptional(next, "location", normalized.location);
        Text.setOptional(next, "timeZone", normalized.timeZone);
        if (normalized.reminderMinutesBefore === undefined)
            delete next.reminderMinutesBefore;
        else
            next.reminderMinutesBefore = normalized.reminderMinutesBefore;
        Text.setOptional(next, "notes", normalized.notes);
        await this.itineraryRepository.save(next);
        return next;
    }
    delete(id: any) {
        return this.itineraryRepository.delete(id);
    }
    async setCompleted(id: any, completed: any) {
        const existing = await Records.require(this.itineraryRepository.get(id), "Itinerary event not found.");
        if (Boolean(existing.completed) === completed)
            return existing;
        const next: any = { ...existing, completed, updatedAt: new Date().toISOString() };
        await this.itineraryRepository.save(next);
        return next;
    }
                async normalize(input: any, tripId: any) {
        const title = Text.required(input.title, 180, "Add what is happening.", "Keep this under 180 characters.", (message: any) => new ItineraryValidationError(message));
        const trip = await Records.require(this.tripRepository.get(tripId), "Trip not found.");
        const tripTimeZone = trip.timeZone ?? Temporal.systemTimeZone();
        const override = input.timeZone?.trim();
        if (override && !Temporal.isValidTimeZone(override))
            throw new ItineraryValidationError("Choose a valid IANA time zone or leave the event on the trip time zone.");
        const effectiveTimeZone = override || tripTimeZone;
        const startsAt = Dates.localDateTimeToIso(input.startsAtLocal, effectiveTimeZone, "Add when it happens.", "Choose a valid date and time for the selected time zone.", (message: any) => new ItineraryValidationError(message));
        const timeZone = override && override !== tripTimeZone ? override : undefined;
        const location = Text.optional(input.location, 180, "Keep the location under 180 characters.", (message: any) => new ItineraryValidationError(message));
        const notes = Text.optional(input.notes, 1200, "Keep notes under 1,200 characters.", (message: any) => new ItineraryValidationError(message));
        const reminderMinutesBefore = this.normalizeReminder(input.reminderMinutesBefore);
        const personIds = [...new Set(input.personIds ?? [])];
        const documentTitles = this.parseRelationshipNames(input.documents ?? "", 180, "document");
        const [snapshot, documentIds] = await Promise.all([
            this.snapshotLoader.load(tripId, "itinerary"),
            this.documents.resolveForItinerary(tripId, documentTitles)
        ]);
        const validPersonIds = new Set(snapshot.people.map((person: any) => person.id));
        if (personIds.some((id: any) => !validPersonIds.has(id)))
            throw new ItineraryValidationError("Choose saved people for this event.");
        const validExpenseIds = new Set(snapshot.expenses.map((expense: any) => expense.id));
        const expenseIds = [...new Set(input.expenseIds ?? [])];
        if (expenseIds.some((id: any) => !validExpenseIds.has(id)))
            throw new ItineraryValidationError("Choose expenses from this trip.");
        return { title, startsAt, timeZone, location, reminderMinutesBefore, personIds, documentIds, expenseIds, notes };
    }
    normalizeReminder(value: any) {
        if (value === null || value === undefined || Number.isNaN(value))
            return undefined;
        if (!REMINDER_VALUES.includes(value)) {
            throw new ItineraryValidationError("Choose a valid reminder time.");
        }
        return value;
    }
    parseRelationshipNames(raw: any, maxLength: any, label: any) {
        const seen = new Set();
        const values: any[] = [];
        for (const part of raw.split(",")) {
            const value = part.trim().replace(/\s+/g, " ");
            if (!value)
                continue;
            if (value.length > maxLength)
                throw new ItineraryValidationError(`Keep each ${label} name under ${maxLength} characters.`);
            const key = Text.key(value);
            if (!seen.has(key)) {
                seen.add(key);
                values.push(value);
            }
        }
        return values;
    }
}

export class TravelService {
    constructor(
        private readonly preparation: PreparationService,
        private readonly tasks: TaskService,
        private readonly packing: PackingService,
        private readonly goalsHabits: GoalsHabitsService,
        private readonly habitCheckIns: HabitCheckInRepository,
        private readonly snapshotLoader: TripSnapshotLoader,
    ) {}
    async catalog(trip: any, now: any = new Date()) {
        const snapshot = await this.snapshotLoader.load(trip.id, "travel");
        return TripSelectors.selectTravel(snapshot, trip, now);
    }
    setPreparationCompleted(id: any, completed: any) {
        return this.preparation.setCompleted(id, completed);
    }
    setTaskCompleted(id: any, completed: any) {
        return this.tasks.setCompleted(id, completed);
    }
    setGoalCompleted(id: any, completed: any) {
        return this.goalsHabits.setGoalCompleted(id, completed);
    }
    advanceItem(id: any) {
        return this.packing.advance(id);
    }
    async setHabitSatisfied(habitId: any, tripId: any, date: any, satisfied: any) {
        const habit = await this.goalsHabits.habit(habitId);
        if (!habit || habit.tripId !== tripId)
            throw new Error("Habit not found for this trip.");
        const existing = await this.habitCheckIns.listForHabit(habitId);
        const matching = existing.filter((checkIn: any) => this.inHabitPeriod(checkIn.date, date, habit.cadence));
        if (!satisfied) {
            await Promise.all(matching.map((checkIn: any) => this.habitCheckIns.delete(checkIn.id)));
            return;
        }
        if (matching.length > 0)
            return;
        const timestamp = new Date().toISOString();
        await this.habitCheckIns.save({
            id: Records.createId("habit-checkin"),
            tripId,
            habitId,
            date,
            createdAt: timestamp
        });
    }
                inHabitPeriod(checkInDate: any, referenceDate: any, cadence: any) {
        if (cadence === "daily" || cadence === "flexible")
            return checkInDate === referenceDate;
        const start = Temporal.startOfIsoWeek(referenceDate);
        const end = Temporal.addDays(start, 6);
        return checkInDate >= start && checkInDate <= end;
    }
}

export class GlobalTodayService {
    constructor(
        private readonly trips: TripService,
        private readonly readModels: TripReadModelService,
        private readonly travel: TravelService,
    ) {}
    async catalog(now: any = new Date()) {
        const today = Temporal.localIsoDate(now);
        const tripCatalog = await this.trips.catalog("all");
        const activeTrips = tripCatalog.items.filter((trip: any) => this.trips.classify(trip, now) === "active");
        const nextUpcoming = tripCatalog.items
            .filter((trip: any) => this.trips.classify(trip, now) === "upcoming")
            .sort((a: any, b: any) => a.startDate.localeCompare(b.startDate) || a.name.localeCompare(b.name, undefined, { sensitivity: "base" }))[0];
        const focusSources = [...activeTrips.map((trip: any) => ({ trip, scope: "active" }))];
        if (nextUpcoming) focusSources.push({ trip: nextUpcoming, scope: "next" });
        const catalogs = await this.readModels.todayTrips(focusSources.map((focus: any) => focus.trip), now);
        const focusTrips = focusSources.map(({ trip, scope }: any) => ({ trip, scope, catalog: catalogs.get(trip.id) }));
        const activeFocus = focusTrips.filter((focus: any) => focus.scope === "active");
        const nextFocus = focusTrips.find((focus: any) => focus.scope === "next");
        const todayEvents = activeFocus
            .flatMap((focus: any) => focus.catalog.todayEvents.map((entry: any) => ({ trip: focus.trip, entry, timing: "today" })))
            .sort((a: any, b: any) => a.entry.event.startsAt.localeCompare(b.entry.event.startsAt));
        const upcomingEvents = focusTrips
            .flatMap((focus: any) => focus.catalog.upcomingEvents.map((entry: any) => ({ trip: focus.trip, entry, timing: "upcoming" })))
            .sort((a: any, b: any) => a.entry.event.startsAt.localeCompare(b.entry.event.startsAt)).slice(0, 8);
        const tasks = focusTrips.flatMap((focus: any) => focus.catalog.tasksOutstanding.map((task: any) => ({ trip: focus.trip, task, completed: false })));
        const completedTasks = focusTrips.flatMap((focus: any) => focus.catalog.tasksCompleted.map((task: any) => ({ trip: focus.trip, task, completed: true })));
        const goals = focusTrips.flatMap((focus: any) => focus.catalog.goalsOutstanding.map((goal: any) => ({ trip: focus.trip, goal, completed: false })));
        const completedGoals = focusTrips.flatMap((focus: any) => focus.catalog.goalsCompleted.map((goal: any) => ({ trip: focus.trip, goal, completed: true })));
        const preparationAttention = focusTrips.flatMap((focus: any) => focus.catalog.preparationOutstanding.map((task: any) => ({ trip: focus.trip, task })));
        const habits = activeFocus.flatMap((focus: any) => focus.catalog.habits.map((status: any) => ({ trip: focus.trip, status, date: focus.catalog.context.today })));
        const packingAttention = focusTrips.flatMap((focus: any) => focus.catalog.packingAttention.map((entry: any) => ({ trip: focus.trip, entry })));
        const withMe = activeFocus.flatMap((focus: any) => focus.catalog.withMe.map((entry: any) => ({ trip: focus.trip, entry })));
        const reminders = focusTrips.flatMap((focus: any) => focus.catalog.activeReminders.map((reminder: any) => ({ trip: focus.trip, reminder })));
        const importantNotes = focusTrips.flatMap((focus: any) => focus.catalog.importantNotes.map((entry: any) => ({ trip: focus.trip, entry })));
        const moneySignals = focusTrips
            .map((focus: any) => ({ trip: focus.trip, money: focus.catalog.money, duePayables: focus.catalog.duePayables }))
            .filter(({ money, duePayables }: any) => money.summary.actual > 0 || money.summary.planned !== undefined || money.summary.payableCount > 0 || duePayables.length > 0);
        const dueHabits = habits.filter(({ status }: any) => status.due);
        const nextEvent = this.nextEvent(focusTrips, now);
        const summary: any = {
            taskCount: tasks.length,
            goalCount: goals.length,
            preparationAttentionCount: preparationAttention.length,
            habitsDue: dueHabits.length,
            habitsSatisfied: dueHabits.filter(({ status }: any) => status.satisfied).length,
            itemAttentionCount: packingAttention.length,
            withMeCount: withMe.length,
            reminderCount: reminders.length,
            importantNoteCount: importantNotes.length,
            paymentDueCount: moneySignals.reduce((sum: any, signal: any) => sum + signal.duePayables.length, 0)
        };
        if (nextEvent) summary.nextEvent = nextEvent;
        return { today, activeTrips: activeFocus, ...(nextFocus ? { nextTrip: nextFocus } : {}), focusTrips, summary, todayEvents, upcomingEvents, tasks, completedTasks, goals, completedGoals, preparationAttention, habits, packingAttention, withMe, reminders, importantNotes, moneySignals };
    }
    setPreparationCompleted(id: any, completed: any) { return this.travel.setPreparationCompleted(id, completed); }
    setTaskCompleted(id: any, completed: any) { return this.travel.setTaskCompleted(id, completed); }
    setGoalCompleted(id: any, completed: any) { return this.travel.setGoalCompleted(id, completed); }
    setHabitSatisfied(habitId: any, tripId: any, date: any, satisfied: any) { return this.travel.setHabitSatisfied(habitId, tripId, date, satisfied); }
    advanceItem(id: any) { return this.travel.advanceItem(id); }
    nextEvent(focusTrips: any, now: any) {
        const candidates = focusTrips
            .flatMap((focus: any) => focus.catalog.summary.nextEvent ? [{ trip: focus.trip, entry: focus.catalog.summary.nextEvent }] : [])
            .sort((a: any, b: any) => a.entry.event.startsAt.localeCompare(b.entry.event.startsAt));
        const candidate = candidates[0];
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
    async catalog(trip: any, now: any = new Date()) {
        const snapshot = await this.snapshotLoader.load(trip.id, "return");
        return TripSelectors.selectReturn(snapshot, trip, now);
    }
    setTaskCompleted(id: any, completed: any) {
        return this.tasks.setCompleted(id, completed);
    }
    advanceItem(id: any) {
        return this.packing.advance(id);
    }
}

const JOURNAL_TYPES = ["journal", "note", "decision", "reflection"];
export class RememberValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "RememberValidationError";
    }
}

export class RememberService {
    constructor(
        private readonly journal: JournalRepository,
        private readonly people: PersonRepository,
        private readonly encounters: EncounterRepository,
        private readonly places: PlaceRepository,
        private readonly placeVisits: PlaceVisitRepository,
        private readonly tripRepository: TripRepository,
    ) {}
    async catalog(tripId: any) {
        const [journalEntries, encounters, people, placeVisits, places, trip] = await Promise.all([
            this.journal.listForTrip(tripId),
            this.encounters.listForTrip(tripId),
            this.people.list(),
            this.placeVisits.listForTrip(tripId),
            this.places.list(),
            this.tripRepository.get(tripId)
        ]);
        return TripSelectors.selectRemember({ journalEntries, encounters, people, placeVisits, places }, trip ?? { timeZone: Temporal.systemTimeZone() });
    }
    journalEntry(id: any) {
        return this.journal.get(id);
    }
    async createJournalEntry(tripId: any, input: any) {
        const normalized = this.normalizeJournal(input, await this.timeZoneForTrip(tripId));
        const timestamp = new Date().toISOString();
        const entry: any = {
            id: Records.createId("journal"), tripId, type: normalized.type, content: normalized.content,
            occurredAt: normalized.occurredAt, createdAt: timestamp, updatedAt: timestamp
        };
        if (normalized.pinnedToToday)
            entry.pinnedToToday = true;
        Text.setOptional(entry, "importantUntil", normalized.importantUntil);
        await this.journal.save(entry);
        return entry;
    }
    async updateJournalEntry(id: any, input: any) {
        const existing = await Records.require(this.journal.get(id), "Journal entry not found.");
        if (existing.type === "final-reflection")
            throw new RememberValidationError("Edit the final reflection in its dedicated field.");
        const normalized = this.normalizeJournal(input, await this.timeZoneForTrip(existing.tripId));
        const entry: any = {
            ...existing, type: normalized.type, content: normalized.content, occurredAt: normalized.occurredAt,
            updatedAt: new Date().toISOString()
        };
        if (normalized.pinnedToToday)
            entry.pinnedToToday = true;
        else
            delete entry.pinnedToToday;
        Text.setOptional(entry, "importantUntil", normalized.importantUntil);
        await this.journal.save(entry);
        return entry;
    }
    deleteJournalEntry(id: any) { return this.journal.delete(id); }
    async saveFinalReflection(tripId: any, contentValue: any) {
        const content = this.normalizeRequiredText(contentValue, 6000, "Write a final reflection before saving it.", "Keep the final reflection under 6,000 characters.", false);
        const entries = await this.journal.listForTrip(tripId);
        const existing = entries.find((entry: any) => entry.type === "final-reflection");
        const timestamp = new Date().toISOString();
        const entry = existing
            ? { ...existing, content, updatedAt: timestamp }
            : { id: Records.createId("reflection"), tripId, type: "final-reflection", content, occurredAt: timestamp, createdAt: timestamp, updatedAt: timestamp };
        await this.journal.save(entry);
        return entry;
    }
    encounterEntry(id: any) { return this.encounters.get(id); }
    async createEncounter(tripId: any, input: any) {
        const normalized = this.normalizeEncounter(input, await this.timeZoneForTrip(tripId));
        const personState = await this.resolvePerson(normalized);
        const person = personState.record;
        const timestamp = new Date().toISOString();
        const encounter: any = { id: Records.createId("encounter"), tripId, personId: person.id, createdAt: timestamp, updatedAt: timestamp };
        Text.setOptional(encounter, "occurredAt", normalized.occurredAt);
        Text.setOptional(encounter, "place", normalized.place);
        Text.setOptional(encounter, "context", normalized.context);
        Text.setOptional(encounter, "notes", normalized.notes);
        Text.setOptional(encounter, "followUpNote", normalized.followUpNote);
        if (personState.created)
            await this.encounters.saveWithNewPerson(person, encounter);
        else
            await this.encounters.save(encounter);
        return encounter;
    }
    async updateEncounter(id: any, input: any) {
        const existing = await Records.require(this.encounters.get(id), "Encounter not found.");
        const normalized = this.normalizeEncounter(input, await this.timeZoneForTrip(existing.tripId));
        const personState = await this.resolvePerson(normalized);
        const person = personState.record;
        const encounter: any = { ...existing, personId: person.id, updatedAt: new Date().toISOString() };
        Text.setOptional(encounter, "occurredAt", normalized.occurredAt);
        Text.setOptional(encounter, "place", normalized.place);
        Text.setOptional(encounter, "context", normalized.context);
        Text.setOptional(encounter, "notes", normalized.notes);
        Text.setOptional(encounter, "followUpNote", normalized.followUpNote);
        if (personState.created)
            await this.encounters.saveWithNewPerson(person, encounter);
        else
            await this.encounters.save(encounter);
        return encounter;
    }
    deleteEncounter(id: any) { return this.encounters.delete(id); }
    async personForEncounter(id: any) {
        const encounter = await this.encounters.get(id);
        return encounter ? this.people.get(encounter.personId) : undefined;
    }
    placeVisit(id: any) { return this.placeVisits.get(id); }
    async createPlaceVisit(tripId: any, input: any) {
        const normalized = this.normalizePlaceVisit(input, await this.timeZoneForTrip(tripId));
        const placeState = await this.resolvePlace(normalized);
        const place = placeState.record;
        const timestamp = new Date().toISOString();
        const visit: any = { id: Records.createId("visit"), tripId, placeId: place.id, createdAt: timestamp, updatedAt: timestamp };
        Text.setOptional(visit, "occurredAt", normalized.occurredAt);
        Text.setOptional(visit, "context", normalized.context);
        Text.setOptional(visit, "notes", normalized.notes);
        await this.placeVisits.saveWithLifecycle(visit, placeState.created ? place : undefined);
        return visit;
    }
    async updatePlaceVisit(id: any, input: any) {
        const existing = await Records.require(this.placeVisits.get(id), "Place visit not found.");
        const normalized = this.normalizePlaceVisit(input, await this.timeZoneForTrip(existing.tripId));
        const placeState = await this.resolvePlace(normalized);
        const place = placeState.record;
        const visit: any = { ...existing, placeId: place.id, updatedAt: new Date().toISOString() };
        Text.setOptional(visit, "occurredAt", normalized.occurredAt);
        Text.setOptional(visit, "context", normalized.context);
        Text.setOptional(visit, "notes", normalized.notes);
        await this.placeVisits.saveWithLifecycle(visit, placeState.created ? place : undefined, existing.placeId);
        return visit;
    }
    async deletePlaceVisit(id: any) {
        const visit = await this.placeVisits.get(id);
        if (visit)
            await this.placeVisits.deleteWithLifecycle(visit);
    }
    async placeForVisit(id: any) {
        const visit = await this.placeVisits.get(id);
        return visit ? this.places.get(visit.placeId) : undefined;
    }
    journalTypeLabel(type: any) {
        if (type === "journal")
            return "Journal";
        if (type === "note")
            return "Note";
        if (type === "decision")
            return "Decision";
        if (type === "reflection")
            return "Reflection";
        return "Final reflection";
    }
    normalizeJournal(input: any, timeZone: any) {
        if (!JOURNAL_TYPES.includes(input.type))
            throw new RememberValidationError("Choose a valid journal entry type.");
        const content = this.normalizeRequiredText(input.content, 6000, "Write something worth keeping.", "Keep the entry under 6,000 characters.", false);
        const occurredAt = this.normalizeOptionalDateTimeShared(input.occurredAtLocal, timeZone) ?? new Date().toISOString();
        const importantUntil = input.importantUntil?.trim();
        if (importantUntil && !Dates.isIsoDate(importantUntil))
            throw new RememberValidationError("Choose a valid important-until date.");
        return { type: input.type, content, occurredAt, pinnedToToday: Boolean(input.pinnedToToday), ...(importantUntil ? { importantUntil } : {}) };
    }
    normalizeEncounter(input: any, timeZone: any) {
        const result: any = {};
        const personId = input.personId?.trim();
        if (personId)
            result.personId = personId;
        else
            result.name = this.normalizeRequiredText(input.name, 120, "Add the person's name or choose a saved person.", "Keep the name under 120 characters.", true);
        Text.assignOptional(result, "phone", this.normalizeOptionalTextShared(input.phone, 80, "Keep the phone number under 80 characters."));
        const email = this.normalizeOptionalTextShared(input.email, 180, "Keep the email under 180 characters.");
        if (email && !/^\S+@\S+\.\S+$/.test(email))
            throw new RememberValidationError("Enter a valid email address or leave it blank.");
        Text.assignOptional(result, "email", email);
        Text.assignOptional(result, "otherContact", this.normalizeOptionalTextShared(input.otherContact, 240, "Keep other contact details under 240 characters."));
        const socialLink = this.normalizeOptionalTextShared(input.socialLink, 500, "Keep the social link under 500 characters.", false);
        if (socialLink && !/^https?:\/\//i.test(socialLink))
            throw new RememberValidationError("Social links must start with http:// or https://.");
        Text.assignOptional(result, "socialLink", socialLink);
        Text.assignOptional(result, "personNotes", this.normalizeOptionalTextShared(input.personNotes, 1500, "Keep person notes under 1,500 characters.", false));
        Text.assignOptional(result, "occurredAt", this.normalizeOptionalDateTimeShared(input.occurredAtLocal, timeZone));
        Text.assignOptional(result, "place", this.normalizeOptionalTextShared(input.place, 180, "Keep where you met under 180 characters."));
        Text.assignOptional(result, "context", this.normalizeOptionalTextShared(input.context, 500, "Keep the context under 500 characters."));
        Text.assignOptional(result, "notes", this.normalizeOptionalTextShared(input.notes, 1500, "Keep encounter notes under 1,500 characters.", false));
        Text.assignOptional(result, "followUpNote", this.normalizeOptionalTextShared(input.followUpNote, 500, "Keep the follow-up note under 500 characters.", false));
        return result;
    }
    normalizePlaceVisit(input: any, timeZone: any) {
        const result: any = {};
        const placeId = input.placeId?.trim();
        if (placeId)
            result.placeId = placeId;
        else
            result.name = this.normalizeRequiredText(input.name, 180, "Add the place name or choose a saved place.", "Keep the place name under 180 characters.", true);
        Text.assignOptional(result, "occurredAt", this.normalizeOptionalDateTimeShared(input.occurredAtLocal, timeZone));
        Text.assignOptional(result, "context", this.normalizeOptionalTextShared(input.context, 500, "Keep the context under 500 characters."));
        Text.assignOptional(result, "notes", this.normalizeOptionalTextShared(input.notes, 1500, "Keep place notes under 1,500 characters.", false));
        return result;
    }
    async resolvePerson(input: any) {
        if (input.personId) {
            const person = await this.people.get(input.personId);
            if (!person)
                throw new RememberValidationError("Choose a valid saved person or create a new one.");
            return { record: person, created: false };
        }
        const timestamp = new Date().toISOString();
        const person: any = { id: Records.createId("person"), name: input.name, createdAt: timestamp, updatedAt: timestamp };
        for (const [field, source] of [["phone", "phone"], ["email", "email"], ["otherContact", "otherContact"], ["socialLink", "socialLink"], ["notes", "personNotes"]])
            Text.setOptional(person, field, input[source!]);
        return { record: person, created: true };
    }
    async resolvePlace(input: any) {
        if (input.placeId) {
            const place = await this.places.get(input.placeId);
            if (!place)
                throw new RememberValidationError("Choose a valid saved place or create a new one.");
            return { record: place, created: false };
        }
        const timestamp = new Date().toISOString();
        return { record: { id: Records.createId("place"), name: input.name, createdAt: timestamp, updatedAt: timestamp }, created: true };
    }
    normalizeOptionalDateTimeShared(value: any, timeZone: any) {
        return Dates.optionalLocalDateTimeToIso(value, timeZone, "Choose a valid date and time for this trip's time zone.", (message: any) => new RememberValidationError(message));
    }
    async timeZoneForTrip(tripId: any) {
        const trip = await Records.require(this.tripRepository.get(tripId), "Trip not found.");
        return trip.timeZone ?? Temporal.systemTimeZone();
    }
    normalizeRequiredText(value: any, max: any, emptyMessage: any, longMessage: any, collapseWhitespace: any) {
        return Text.required(value, max, emptyMessage, longMessage, (message: any) => new RememberValidationError(message), collapseWhitespace);
    }
    normalizeOptionalTextShared(value: any, max: any, longMessage: any, collapseWhitespace: any = true) {
        return Text.optional(value, max, longMessage, (message: any) => new RememberValidationError(message), collapseWhitespace);
    }
            }

export class TripValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "TripValidationError";
    }
}

export class TripService {
    constructor(
        private readonly repository: TripRepository,
        private readonly aggregateRepository: TripAggregateRepository,
    ) {}
    async catalog(filter: any = "all") {
        const trips = await this.repository.list();
        return {
            items: this.sortTrips(trips.filter((trip: any) => this.matchesFilter(trip, filter))),
            counts: this.countTrips(trips)
        };
    }
    get(id: any) {
        return this.repository.get(id);
    }
    async create(input: any) {
        const normalized = this.validateAndNormalize(input);
        const timestamp = new Date().toISOString();
        const trip: any = {
            id: Records.createId("trip"),
            ...normalized,
            createdAt: timestamp,
            updatedAt: timestamp
        };
        await this.repository.save(trip);
        return trip;
    }
    async update(id: any, input: any) {
        const existing = await Records.require(this.repository.get(id), "Trip not found.");
        const normalized = this.validateAndNormalize(input);
        const trip: any = {
            ...existing,
            ...normalized,
            updatedAt: new Date().toISOString()
        };
        await this.repository.save(trip);
        return trip;
    }
    delete(id: any) {
        return this.aggregateRepository.delete(id);
    }
    classify(trip: any, reference: any = new Date()) {
        const today = typeof reference === "string" ? reference : Temporal.dateInTimeZone(reference, trip.timeZone ?? Temporal.systemTimeZone());
        return Temporal.classifyTrip(trip, today);
    }
    countTrips(trips: any) {
        const counts: any = { all: trips.length, active: 0, upcoming: 0, extended: 0, past: 0 };
        trips.forEach((trip: any) => {
            counts[this.classify(trip)] += 1;
            if (trip.kind === "extended")
                counts.extended += 1;
        });
        return counts;
    }
    matchesFilter(trip: any, filter: any) {
        if (filter === "all")
            return true;
        if (filter === "extended")
            return trip.kind === "extended";
        return this.classify(trip) === filter;
    }
    sortTrips(trips: any) {
        const statusRank: any = {
            active: 0,
            upcoming: 1,
            past: 2
        };
        return [...trips].sort((a: any, b: any) => {
            const aStatus = this.classify(a);
            const bStatus = this.classify(b);
            const rankDifference = statusRank[aStatus] - statusRank[bStatus];
            if (rankDifference !== 0)
                return rankDifference;
            if (aStatus === "past" && bStatus === "past") {
                const byEnd = b.endDate.localeCompare(a.endDate);
                if (byEnd !== 0)
                    return byEnd;
            }
            else {
                const byStart = a.startDate.localeCompare(b.startDate);
                if (byStart !== 0)
                    return byStart;
            }
            return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
        });
    }
    validateAndNormalize(input: any) {
        const name = Text.required(input.name, 120, "Give this trip a name.", "Keep the trip name under 120 characters.", (message: any) => new TripValidationError(message));
        if (input.kind !== "short" && input.kind !== "extended")
            throw new TripValidationError("Choose a valid trip type.");
        if (!Dates.isIsoDate(input.startDate) || !Dates.isIsoDate(input.endDate))
            throw new TripValidationError("Choose valid start and end dates.");
        if (input.endDate < input.startDate)
            throw new TripValidationError("End date cannot be before the start date.");
        const timeZone = input.timeZone?.trim() || Temporal.systemTimeZone();
        if (!Temporal.isValidTimeZone(timeZone))
            throw new TripValidationError("Choose a valid IANA time zone, such as Asia/Kolkata or Europe/London.");
        return { name, kind: input.kind, startDate: input.startDate, endDate: input.endDate, timeZone };
    }
}

export class InboxValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "InboxValidationError";
    }
}

export class InboxDestinationHandlers {
    constructor(services: any) {
        this.handlers = new Map([
            ["preparation", { label: "Preparation", tripRequired: true, move: (item: any, input: any, trip: any) => services.preparation.create(trip.id, { title: item.content }) }],
            ["task", { label: "Task", tripRequired: true, move: (item: any, input: any, trip: any) => services.tasks.create(trip.id, { title: item.content }) }],
            ["packing", { label: "Packing", tripRequired: true, move: (item: any, input: any, trip: any) => services.packing.add(trip.id, { name: item.content, quantity: 1, acquiredDuringTrip: false }) }],
            ["itinerary", {
                    label: "Itinerary", tripRequired: true, move: (item: any, input: any, trip: any) => {
                        if (!input.startsAtLocal?.trim())
                            throw new InboxValidationError("Add when this event happens.");
                        return services.itinerary.create(trip.id, { title: item.content, startsAtLocal: input.startsAtLocal });
                    }
                }],
            ["goal", { label: "Goal", tripRequired: true, move: (item: any, input: any, trip: any) => services.goalsHabits.createGoal(trip.id, { title: item.content }) }],
            ["habit", { label: "Habit", tripRequired: true, move: (item: any, input: any, trip: any) => services.goalsHabits.createHabit(trip.id, { title: item.content, cadence: input.cadence ?? "flexible" }) }],
            ["note", { label: "Remember · Note", tripRequired: true, move: (item: any, input: any, trip: any) => services.remember.createJournalEntry(trip.id, { type: "note", content: item.content }) }],
            ["person", { label: "Remember · Person", tripRequired: true, move: (item: any, input: any, trip: any) => services.remember.createEncounter(trip.id, { name: item.content }) }],
            ["place", { label: "Remember · Place", tripRequired: true, move: (item: any, input: any, trip: any) => services.remember.createPlaceVisit(trip.id, { name: item.content }) }],
            ["expense", {
                    label: "Money · Expense", tripRequired: true, move: (item: any, input: any, trip: any) => {
                        if (input.amount === undefined)
                            throw new InboxValidationError("Add the expense amount.");
                        return services.money.createExpense(trip.id, {
                            amount: input.amount,
                            ...(input.categoryName?.trim() ? { categoryName: input.categoryName } : {}),
                            note: item.content
                        });
                    }
                }],
            ["document", {
                    label: "Document", tripRequired: false, move: (item: any, input: any) => services.documents.create({
                        title: item.content,
                        kind: input.documentKind ?? "other",
                        reusable: input.documentScope !== "trip",
                        ...(input.documentScope === "trip" ? { tripId: input.tripId } : {}),
                        ...(input.documentReference?.trim() ? { referenceNumber: input.documentReference } : {}),
                        ...(input.documentUrl?.trim() ? { externalUrl: input.documentUrl } : {}),
                        ...(input.documentNotes?.trim() ? { notes: input.documentNotes } : {})
                    })
                }]
        ]);
    }
    has(destination: any) {
        return this.handlers.has(destination);
    }
    requiresTrip(destination: any) {
        return this.require(destination).tripRequired;
    }
    move(destination: any, item: any, input: any, trip: any) {
        return this.require(destination).move(item, input, trip);
    }
    label(destination: any) {
        return this.require(destination).label;
    }
    require(destination: any) {
        const handler = this.handlers.get(destination);
        if (!handler)
            throw new InboxValidationError("Choose where this Inbox item belongs.");
        return handler;
    }
}

export class InboxService {
    constructor(
        private readonly repository: InboxRepository,
        private readonly trips: TripService,
        private readonly destinations: InboxDestinationHandlers,
    ) {}
    async catalog() {
        const [items, tripCatalog] = await Promise.all([this.repository.list(), this.trips.catalog("all")]);
        return {
            items: [...items].sort((a: any, b: any) => b.createdAt.localeCompare(a.createdAt)),
            trips: tripCatalog.items
        };
    }
    get(id: any) {
        return this.repository.get(id);
    }
    async capture(contentValue: any) {
        const timestamp = new Date().toISOString();
        const item: any = {
            id: Records.createId("inbox"),
            content: this.validateContent(contentValue),
            createdAt: timestamp,
            updatedAt: timestamp
        };
        await this.repository.save(item);
        return item;
    }
    async update(id: any, contentValue: any) {
        const existing = await this.requireItem(id);
        const item: any = {
            ...existing,
            content: this.validateContent(contentValue),
            updatedAt: new Date().toISOString()
        };
        await this.repository.save(item);
        return item;
    }
    delete(id: any) {
        return this.repository.delete(id);
    }
    async organize(id: any, input: any) {
        const item = await this.requireItem(id);
        if (!this.destinations.has(input.destination))
            throw new InboxValidationError("Choose where this Inbox item belongs.");
        let trip: any;
        if (this.destinations.requiresTrip(input.destination)) {
            if (!input.tripId)
                throw new InboxValidationError("Choose a trip for this destination.");
            trip = await this.trips.get(input.tripId);
            if (!trip)
                throw new InboxValidationError("Choose a valid trip.");
        }
        await this.destinations.move(input.destination, item, input, trip);
        await this.repository.delete(item.id);
    }
    destinationLabel(destination: any) {
        return this.destinations.label(destination);
    }
    validateContent(value: any) {
        const content = value.replace(/\r\n?/g, "\n").trim();
        if (!content)
            throw new InboxValidationError("Capture something before adding it.");
        if (content.length > 1200)
            throw new InboxValidationError("Keep an Inbox item under 1,200 characters.");
        return content;
    }
    async requireItem(id: any) {
        return Records.require(this.repository.get(id), "Inbox item not found.");
    }
}

export class MoneyValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "MoneyValidationError";
    }
}

export class MoneyService {
    constructor(
        private readonly settingsRepository: TripMoneySettingsRepository,
        private readonly categoryRepository: ExpenseCategoryRepository,
        private readonly categoryBudgetRepository: CategoryBudgetRepository,
        private readonly expenseRepository: ExpenseRepository,
        private readonly payableRepository: PayableRepository,
        private readonly appSettingsRepository: AppSettingsRepository,
        private readonly itineraryRepository: ItineraryRepository,
        private readonly tripRepository: TripRepository,
    ) {}
    async catalog(tripId: any, now: any = new Date()) {
        const [moneySettings, expenseCategories, categoryBudgets, expenses, payables, defaultCurrency, trip] = await Promise.all([
            this.settingsRepository.get(tripId),
            this.categoryRepository.list(),
            this.categoryBudgetRepository.listForTrip(tripId),
            this.expenseRepository.listForTrip(tripId),
            this.payableRepository.listForTrip(tripId),
            this.appSettingsRepository.getDefaultCurrency(),
            this.tripRepository.get(tripId)
        ]);
        return TripSelectors.selectMoneySummary({
            tripId, moneySettings, expenseCategories, categoryBudgets, expenses, payables, defaultCurrency
        }, now, trip?.timeZone ?? Temporal.systemTimeZone());
    }
    async ensureCanonicalSettingsForWrite(tripId: any) {
        const existing = await this.settingsRepository.get(tripId);
        if (existing) {
            if (!normalizeTwoDecimalCurrencyCode(existing.currency))
                throw new MoneyValidationError(`This trip uses legacy currency ${existing.currency}. Historical Money is preserved read-only; clear its Money records, then choose a supported two-decimal currency before adding or editing Money.`);
            return { settings: existing, created: false };
        }
        const currency = this.validateCurrency(await this.appSettingsRepository.getDefaultCurrency());
        const timestamp = new Date().toISOString();
        return {
            settings: { tripId, currency, createdAt: timestamp, updatedAt: timestamp },
            created: true
        };
    }
    hasMoneyData(settings: any, categoryBudgets: any, expenses: any, payables: any) {
        return settings?.budgetAmount !== undefined || categoryBudgets.length > 0 || expenses.length > 0 || payables.length > 0;
    }
    async saveSettings(tripId: any, input: any) {
        const [existing, categoryBudgets, expenses, payables] = await Promise.all([
            this.settingsRepository.get(tripId),
            this.categoryBudgetRepository.listForTrip(tripId),
            this.expenseRepository.listForTrip(tripId),
            this.payableRepository.listForTrip(tripId)
        ]);
        const hasMoneyData = this.hasMoneyData(existing, categoryBudgets, expenses, payables);
        const existingCurrency = existing ? normalizeCurrencyCode(existing.currency) : null;
        const legacyCurrency = existingCurrency && !normalizeTwoDecimalCurrencyCode(existingCurrency) ? existingCurrency : null;
        let currency: any;
        if (legacyCurrency && hasMoneyData) {
            const requestedCurrency = normalizeCurrencyCode(input.currency);
            if (requestedCurrency !== legacyCurrency)
                throw new MoneyValidationError(`Trip currency is locked to legacy ${legacyCurrency} while Money records exist. Clear those records first, then choose a supported two-decimal currency.`);
            if (input.budgetAmount !== undefined && input.budgetAmount !== existing?.budgetAmount)
                throw new MoneyValidationError(`Historical ${legacyCurrency} Money is read-only. Clear the existing trip budget before changing monetary values.`);
            currency = legacyCurrency;
        }
        else {
            currency = this.validateCurrency(input.currency);
            if (hasMoneyData) {
                const canonicalCurrency = existing?.currency ?? this.validateCurrency(await this.appSettingsRepository.getDefaultCurrency());
                if (currency !== canonicalCurrency)
                    throw new MoneyValidationError(`Trip currency is locked to ${canonicalCurrency} while Money records exist. Clear the trip budget, category budgets, expenses and planned payments before changing it.`);
            }
        }
        const timestamp = new Date().toISOString();
        const next: any = {
            tripId,
            currency,
            createdAt: existing?.createdAt ?? timestamp,
            updatedAt: timestamp
        };
        if (input.budgetAmount !== undefined)
            next.budgetAmount = this.validateNonNegativeAmount(input.budgetAmount, "Trip budget");
        await this.settingsRepository.save(next);
        return next;
    }
    async saveCategoryBudget(tripId: any, input: any) {
        const categoryName = this.validateCategoryName(input.categoryName);
        const amount = this.validatePositiveAmount(input.amount, "Category budget");
        const [categoryState, settingsState, budgets] = await Promise.all([
            this.prepareCategory(categoryName),
            this.ensureCanonicalSettingsForWrite(tripId),
            this.categoryBudgetRepository.listForTrip(tripId)
        ]);
        const category = categoryState.record;
        const existing = budgets.find((budget: any) => budget.categoryId === category.id);
        const timestamp = new Date().toISOString();
        const budget = existing
            ? { ...existing, amount, updatedAt: timestamp }
            : { id: Records.createId("category-budget"), tripId, categoryId: category.id, amount, createdAt: timestamp, updatedAt: timestamp };
        await this.settingsRepository.saveCategoryBudget(settingsState.created ? settingsState.settings : undefined, categoryState.created ? category : undefined, budget);
        return budget;
    }
    async deleteCategoryBudget(id: any) {
        const budget = await this.categoryBudgetRepository.get(id);
        if (!budget) return;
        await this.categoryBudgetRepository.delete(id);
        await this.cleanupCategoryIfUnused(budget.categoryId);
    }
    async createExpense(tripId: any, input: any) {
        const trip = await Records.require(this.tripRepository.get(tripId), "Trip not found.");
        const defaultOccurredOn = Temporal.dateInTimeZone(new Date(), trip.timeZone ?? Temporal.systemTimeZone());
        const normalized = this.normalizeExpense(input, defaultOccurredOn);
        const [categoryState, settingsState] = await Promise.all([
            normalized.categoryName ? this.prepareCategory(normalized.categoryName) : Promise.resolve(undefined),
            this.ensureCanonicalSettingsForWrite(tripId)
        ]);
        const category = categoryState?.record;
        const timestamp = new Date().toISOString();
        const expense: any = {
            id: Records.createId("expense"),
            tripId,
            amount: normalized.amount,
            occurredOn: normalized.occurredOn,
            createdAt: timestamp,
            updatedAt: timestamp
        };
        if (category)
            expense.categoryId = category.id;
        Text.setOptional(expense, "place", normalized.place);
        Text.setOptional(expense, "note", normalized.note);
        Text.setOptional(expense, "paymentMethod", normalized.paymentMethod);
        await this.settingsRepository.saveExpense(settingsState.created ? settingsState.settings : undefined, categoryState?.created ? category : undefined, expense);
        return expense;
    }
    async updateExpense(id: any, input: any) {
        const existing = await Records.require(this.expenseRepository.get(id), "Expense not found.");
        const normalized = this.normalizeExpense(input, existing.occurredOn);
        const [categoryState, settingsState] = await Promise.all([
            normalized.categoryName ? this.prepareCategory(normalized.categoryName) : Promise.resolve(undefined),
            this.ensureCanonicalSettingsForWrite(existing.tripId)
        ]);
        const category = categoryState?.record;
        const expense: any = {
            ...existing,
            amount: normalized.amount,
            occurredOn: normalized.occurredOn,
            updatedAt: new Date().toISOString()
        };
        if (category)
            expense.categoryId = category.id;
        else
            delete expense.categoryId;
        Text.setOptional(expense, "place", normalized.place);
        Text.setOptional(expense, "note", normalized.note);
        Text.setOptional(expense, "paymentMethod", normalized.paymentMethod);
        await this.settingsRepository.saveExpense(settingsState.created ? settingsState.settings : undefined, categoryState?.created ? category : undefined, expense);
        if (existing.categoryId && existing.categoryId !== expense.categoryId)
            await this.cleanupCategoryIfUnused(existing.categoryId);
        return expense;
    }
    expense(id: any) {
        return this.expenseRepository.get(id);
    }
    async deleteExpense(id: any) {
        const expense = await this.expenseRepository.get(id);
        if (!expense)
            return;
        const timestamp = new Date().toISOString();
        const [events, payables] = await Promise.all([
            this.itineraryRepository.listForTrip(expense.tripId),
            this.payableRepository.listForTrip(expense.tripId)
        ]);
        const changedEvents = events
            .filter((event: any) => (event.expenseIds ?? []).includes(id))
            .map((event: any) => ({ ...event, expenseIds: (event.expenseIds ?? []).filter((expenseId: any) => expenseId !== id), updatedAt: timestamp }));
        const changedPayables = payables
            .filter((payable: any) => payable.expenseId === id)
            .map((payable: any) => {
            const next: any = { ...payable, updatedAt: timestamp };
            delete next.expenseId;
            return next;
        });
        await this.expenseRepository.deleteWithReferenceUpdates(id, changedEvents, changedPayables);
        if (expense.categoryId)
            await this.cleanupCategoryIfUnused(expense.categoryId);
    }
    async categoryForExpense(id: any) {
        const expense = await this.expenseRepository.get(id);
        return expense?.categoryId ? this.categoryRepository.get(expense.categoryId) : undefined;
    }
    async createPayable(tripId: any, input: any) {
        const normalized = this.normalizePayable(input);
        const [categoryState, settingsState] = await Promise.all([
            normalized.categoryName ? this.prepareCategory(normalized.categoryName) : Promise.resolve(undefined),
            this.ensureCanonicalSettingsForWrite(tripId)
        ]);
        const category = categoryState?.record;
        const timestamp = new Date().toISOString();
        const payable: any = {
            id: Records.createId("payable"), tripId, title: normalized.title, paid: false, createdAt: timestamp, updatedAt: timestamp
        };
        if (normalized.amount !== undefined)
            payable.amount = normalized.amount;
        if (category)
            payable.categoryId = category.id;
        Text.setOptional(payable, "dueDate", normalized.dueDate);
        Text.setOptional(payable, "notes", normalized.notes);
        await this.settingsRepository.savePayable(settingsState.created ? settingsState.settings : undefined, categoryState?.created ? category : undefined, payable);
        return payable;
    }
    async deletePayable(id: any) {
        const payable = await this.payableRepository.get(id);
        if (!payable) return;
        await this.payableRepository.delete(id);
        if (payable.categoryId)
            await this.cleanupCategoryIfUnused(payable.categoryId);
    }
    async setPayablePaid(id: any, paid: any, createExpense: any = false) {
        const existing = await Records.require(this.payableRepository.get(id), "Payment not found.");
        if (!paid && existing.expenseId && await this.expenseRepository.get(existing.expenseId)) {
            throw new MoneyValidationError("This payment is linked to an expense. Remove that expense before marking it unpaid.");
        }
        const settingsState = await this.ensureCanonicalSettingsForWrite(existing.tripId);
        const timestamp = new Date().toISOString();
        const next: any = { ...existing, paid, updatedAt: timestamp };
        if (paid && createExpense && !next.expenseId) {
            if (next.amount === undefined)
                throw new MoneyValidationError("Add an amount before recording this payment as an expense.");
            const trip = await this.tripRepository.get(next.tripId);
            const expense: any = {
                id: Records.createId("expense"), tripId: next.tripId, amount: next.amount, occurredOn: Temporal.dateInTimeZone(new Date(), trip?.timeZone ?? Temporal.systemTimeZone()),
                note: `Paid: ${next.title}`, createdAt: timestamp, updatedAt: timestamp
            };
            if (next.categoryId)
                expense.categoryId = next.categoryId;
            next.expenseId = expense.id;
            if (settingsState.created)
                await this.settingsRepository.savePaidExpense(settingsState.settings, next, expense);
            else
                await this.payableRepository.savePaidWithExpense(next, expense);
            return next;
        }
        if (settingsState.created)
            await this.settingsRepository.savePayable(settingsState.settings, undefined, next);
        else
            await this.payableRepository.save(next);
        return next;
    }
    normalizePayable(input: any) {
        const result: any = {
            title: Text.required(input.title, 180, "Add what needs to be paid.", "Keep the payment title under 180 characters.", (message: any) => new MoneyValidationError(message))
        };
        if (input.amount !== undefined)
            result.amount = this.validatePositiveAmount(input.amount, "Payment amount");
        const categoryName = input.categoryName?.trim();
        if (categoryName)
            result.categoryName = this.validateCategoryName(categoryName);
        if (input.dueDate?.trim())
            result.dueDate = this.validateDate(input.dueDate);
        Text.assignOptional(result, "notes", this.normalizeOptionalText(input.notes, 1200, "Keep payment notes under 1,200 characters.", false));
        return result;
    }
    normalizeExpense(input: any, defaultOccurredOn: any) {
        const result: any = {
            amount: this.validatePositiveAmount(input.amount, "Expense amount"),
            occurredOn: this.validateDate(input.occurredOn ?? defaultOccurredOn)
        };
        const categoryName = input.categoryName?.trim();
        if (categoryName)
            result.categoryName = this.validateCategoryName(categoryName);
        Text.assignOptional(result, "place", this.normalizeOptionalText(input.place, 180, "Keep the place under 180 characters."));
        Text.assignOptional(result, "note", this.normalizeOptionalText(input.note, 1200, "Keep the expense note under 1,200 characters.", false));
        Text.assignOptional(result, "paymentMethod", this.normalizeOptionalText(input.paymentMethod, 100, "Keep the payment method under 100 characters."));
        return result;
    }
    async categoryUsage(categoryId: any) {
        const category = await Records.require(this.categoryRepository.get(categoryId), "Expense category not found.");
        const [budgets, expenses, payables] = await Promise.all([
            this.categoryBudgetRepository.listForCategory(categoryId),
            this.expenseRepository.listForCategory(categoryId),
            this.payableRepository.listForCategory(categoryId)
        ]);
        return { category, budgetCount: budgets.length, expenseCount: expenses.length, payableCount: payables.length, referenceCount: budgets.length + expenses.length + payables.length };
    }
    async renameCategory(categoryId: any, name: any) {
        const existing = await Records.require(this.categoryRepository.get(categoryId), "Expense category not found.");
        const normalized = this.validateCategoryName(name);
        const targetKey = Text.key(normalized);
        const collision = (await this.categoryRepository.list()).find((category: any) => category.id !== categoryId && Text.key(category.name) === targetKey);
        if (collision)
            throw new MoneyValidationError(`A category named ${collision.name} already exists.`);
        if (existing.name === normalized)
            return existing;
        const next: any = { ...existing, name: normalized, updatedAt: new Date().toISOString() };
        await this.categoryRepository.save(next);
        return next;
    }
    async deleteCategory(categoryId: any) {
        const usage = await this.categoryUsage(categoryId);
        if (usage.referenceCount > 0)
            throw new MoneyValidationError(`This category is still used by ${usage.referenceCount} Money record${usage.referenceCount === 1 ? "" : "s"}. Remove or reassign those references first.`);
        await this.categoryRepository.delete(categoryId);
    }
    async cleanupCategoryIfUnused(categoryId: any) {
        if (!categoryId) return;
        const [budgets, expenses, payables] = await Promise.all([
            this.categoryBudgetRepository.listForCategory(categoryId),
            this.expenseRepository.listForCategory(categoryId),
            this.payableRepository.listForCategory(categoryId)
        ]);
        if (budgets.length === 0 && expenses.length === 0 && payables.length === 0)
            await this.categoryRepository.delete(categoryId);
    }
    async prepareCategory(name: any) {
        const index = Reusable.indexByName(await this.categoryRepository.list(), (category: any) => category.name);
        const existing = index.get(Text.key(name));
        if (existing) return { record: existing, created: false };
        const timestamp = new Date().toISOString();
        return { record: { id: Records.createId("expense-category"), name, createdAt: timestamp, updatedAt: timestamp }, created: true };
    }
    validateCategoryName(value: any) {
        return Text.required(value, 80, "Add a category name.", "Keep the category under 80 characters.", (message: any) => new MoneyValidationError(message));
    }
    validateCurrency(value: any) {
        const normalized = normalizeTwoDecimalCurrencyCode(value);
        if (!normalized)
            throw new MoneyValidationError("Use a supported three-letter currency with two decimal places, such as INR, USD or EUR.");
        return normalized;
    }
    validatePositiveAmount(value: any, label: any) {
        if (!Number.isFinite(value) || value <= 0 || value > DATA_LIMITS.moneyAmount) {
            throw new MoneyValidationError(`${label} must be greater than zero.`);
        }
        return Math.round(value * 100) / 100;
    }
    validateNonNegativeAmount(value: any, label: any) {
        if (!Number.isFinite(value) || value < 0 || value > DATA_LIMITS.moneyAmount) {
            throw new MoneyValidationError(`${label} must be zero or greater.`);
        }
        return Math.round(value * 100) / 100;
    }
    validateDate(value: any) {
        if (!Dates.isIsoDate(value))
            throw new MoneyValidationError("Choose a valid expense date.");
        return value;
    }
    normalizeOptionalText(value: any, max: any, message: any, collapseWhitespace: any = true) {
        return Text.optional(value, max, message, (error: any) => new MoneyValidationError(error), collapseWhitespace);
    }
}

export class ResourceValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "ResourceValidationError";
    }
}

const ResourceValidation: any = {
    unique(entries: any, name: any, exceptId: any = undefined) {
        const key = Text.key(name);
        if (entries.some((entry: any) => entry.id !== exceptId && Text.key(entry.name) === key))
            throw new ResourceValidationError("A permanent record with this name already exists.");
    },
    requiredName(value: any, max: any, emptyMessage: any) {
        return Text.required(value, max, emptyMessage, `Keep this under ${max} characters.`, (message: any) => new ResourceValidationError(message));
    },
    optionalText(value: any, max: any, longMessage: any, collapseWhitespace: any = true) {
        return Text.optional(value, max, longMessage, (message: any) => new ResourceValidationError(message), collapseWhitespace);
    }
};
export class ItemLibraryService {
    constructor(
        private readonly items: ItemRepository,
        private readonly tripItems: TripItemRepository,
    ) {}
    async catalog() {
        const [items, tripItems] = await Promise.all([this.items.list(), this.tripItems.list()]);
        const usage = new Map();
        tripItems.forEach((entry: any) => {
            const current = usage.get(entry.itemId) ?? { trips: new Set(), references: 0 };
            current.trips.add(entry.tripId); current.references += 1; usage.set(entry.itemId, current);
        });
        return items.map((item: any) => {
            const itemUsage = usage.get(item.id);
            return { item, tripCount: itemUsage?.trips.size ?? 0, referenceCount: itemUsage?.references ?? 0 };
        }).sort((a: any, b: any) => a.item.name.localeCompare(b.item.name, undefined, { sensitivity: "base" }));
    }
    async create(name: any, category: any) {
        const normalized = ResourceValidation.requiredName(name, 140, "Add an item name.");
        const normalizedCategory = ItemCategories.normalize(category, (message: any) => new ResourceValidationError(message));
        ResourceValidation.unique((await this.items.list()).map((item: any) => ({ id: item.id, name: item.name })), normalized);
        const timestamp = new Date().toISOString();
        const item: any = { id: Records.createId("item"), name: normalized, category: normalizedCategory, createdAt: timestamp, updatedAt: timestamp };
        await this.items.save(item); return item;
    }
    async update(id: any, name: any, category: any) {
        const existing = await Records.require(this.items.get(id), "Item not found.");
        const normalized = ResourceValidation.requiredName(name, 140, "Add an item name.");
        const normalizedCategory = ItemCategories.normalize(category, (message: any) => new ResourceValidationError(message));
        ResourceValidation.unique((await this.items.list()).map((item: any) => ({ id: item.id, name: item.name })), normalized, id);
        const item: any = { ...existing, name: normalized, category: normalizedCategory, updatedAt: new Date().toISOString() };
        await this.items.save(item); return item;
    }
    async delete(id: any) {
        if ((await this.tripItems.list()).some((entry: any) => entry.itemId === id))
            throw new ResourceValidationError("Remove this item from its trips before deleting it from the Item Library.");
        await this.items.delete(id);
    }
}

export class PeopleService {
    constructor(
        private readonly people: PersonRepository,
        private readonly encounters: EncounterRepository,
        private readonly itinerary: ItineraryRepository,
    ) {}
    async catalog() {
        const [people, encounters, itinerary] = await Promise.all([this.people.list(), this.encounters.list(), this.itinerary.list()]);
        const usage = new Map();
        const entryFor = (personId: any) => { const entry = usage.get(personId) ?? { trips: new Set(), encounters: 0, itinerary: 0 }; usage.set(personId, entry); return entry; };
        encounters.forEach((encounter: any) => { const entry = entryFor(encounter.personId); entry.trips.add(encounter.tripId); entry.encounters += 1; });
        itinerary.forEach((event: any) => event.personIds.forEach((personId: any) => { const entry = entryFor(personId); entry.trips.add(event.tripId); entry.itinerary += 1; }));
        return people.map((person: any) => {
            const personUsage = usage.get(person.id);
            return { person, tripCount: personUsage?.trips.size ?? 0, encounterCount: personUsage?.encounters ?? 0, itineraryCount: personUsage?.itinerary ?? 0 };
        }).sort((a: any, b: any) => a.person.name.localeCompare(b.person.name, undefined, { sensitivity: "base" }));
    }
    normalize(input: any) {
        const result: any = { name: ResourceValidation.requiredName(input.name, 120, "Add the person's name.") };
        Text.assignOptional(result, "phone", ResourceValidation.optionalText(input.phone, 80, "Keep the phone number under 80 characters."));
        const email = ResourceValidation.optionalText(input.email, 180, "Keep the email under 180 characters.");
        if (email && !/^\S+@\S+\.\S+$/.test(email)) throw new ResourceValidationError("Enter a valid email address or leave it blank.");
        Text.assignOptional(result, "email", email);
        Text.assignOptional(result, "otherContact", ResourceValidation.optionalText(input.otherContact, 240, "Keep other contact details under 240 characters."));
        const socialLink = ResourceValidation.optionalText(input.socialLink, 500, "Keep the social link under 500 characters.", false);
        if (socialLink && !/^https?:\/\//i.test(socialLink)) throw new ResourceValidationError("Social links must start with http:// or https://.");
        Text.assignOptional(result, "socialLink", socialLink);
        Text.assignOptional(result, "notes", ResourceValidation.optionalText(input.notes, 1500, "Keep person notes under 1,500 characters.", false));
        return result;
    }
    async create(input: any) {
        const normalized = this.normalize(input);
        const timestamp = new Date().toISOString();
        const person: any = { id: Records.createId("person"), name: normalized.name, createdAt: timestamp, updatedAt: timestamp };
        for (const key of ["phone", "email", "otherContact", "socialLink", "notes"]) Text.setOptional(person, key, normalized[key]);
        await this.people.save(person); return person;
    }
    async update(id: any, input: any) {
        const existing = await Records.require(this.people.get(id), "Person not found.");
        const normalized = this.normalize(input);
        const person: any = { ...existing, name: normalized.name, updatedAt: new Date().toISOString() };
        for (const key of ["phone", "email", "otherContact", "socialLink", "notes"]) Text.setOptional(person, key, normalized[key]);
        await this.people.save(person); return person;
    }
    async delete(id: any) {
        const [encounters, itinerary] = await Promise.all([this.encounters.list(), this.itinerary.list()]);
        if (encounters.some((entry: any) => entry.personId === id) || itinerary.some((event: any) => event.personIds.includes(id)))
            throw new ResourceValidationError("This person is still referenced by a trip. Remove those trip relationships before deleting the permanent contact.");
        await this.people.delete(id);
    }
}

export class DocumentService {
    constructor(
        private readonly documents: DocumentRepository,
        private readonly itinerary: ItineraryRepository,
        private readonly trips: TripRepository,
    ) {}
    list() {
        return this.documents.list();
    }
    get(id: any) {
        return this.documents.get(id);
    }
    async catalog() {
        const [documents, itinerary, trips] = await Promise.all([this.documents.list(), this.itinerary.list(), this.trips.list()]);
        const usage = new Map();
        itinerary.forEach((event: any) => event.documentIds.forEach((documentId: any) => {
            const entry = usage.get(documentId) ?? { trips: new Set(), itinerary: 0 };
            entry.trips.add(event.tripId);
            entry.itinerary += 1;
            usage.set(documentId, entry);
        }));
        const tripById = new Map(trips.map((trip: any) => [trip.id, trip]));
        return documents.map((document: any) => {
            const documentUsage = usage.get(document.id);
            const reusable = document.reusable !== false;
            return {
                document,
                scope: reusable ? "global" : "trip",
                ownerTrip: !reusable && document.tripId ? tripById.get(document.tripId) : undefined,
                tripCount: documentUsage?.trips.size ?? 0,
                itineraryCount: documentUsage?.itinerary ?? 0
            };
        }).sort((a: any, b: any) => a.document.title.localeCompare(b.document.title, undefined, { sensitivity: "base" }));
    }
    normalize(input: any) {
        const kinds = ["passport", "ticket", "booking", "insurance", "permit", "other"];
        const kind = input.kind ?? "other";
        if (!kinds.includes(kind)) throw new ResourceValidationError("Choose a valid document type.");
        const result: any = { title: ResourceValidation.requiredName(input.title, 180, "Add a document title."), kind };
        Text.assignOptional(result, "referenceNumber", ResourceValidation.optionalText(input.referenceNumber, 180, "Keep the reference under 180 characters."));
        const externalUrl = ResourceValidation.optionalText(input.externalUrl, 1000, "Keep the link under 1,000 characters.", false);
        if (externalUrl) {
            let url: any;
            try { url = new URL(externalUrl); }
            catch { throw new ResourceValidationError("Enter a valid http or https link."); }
            if (url.protocol !== "http:" && url.protocol !== "https:") throw new ResourceValidationError("Document links must use http or https.");
            result.externalUrl = url.toString();
        }
        Text.assignOptional(result, "notes", ResourceValidation.optionalText(input.notes, 1500, "Keep document notes under 1,500 characters.", false));
        return result;
    }
    async normalizeLifecycle(input: any) {
        const reusable = input.reusable !== false;
        if (reusable)
            return { reusable: true };
        const tripId = String(input.tripId ?? "").trim();
        if (!tripId)
            throw new ResourceValidationError("Choose a trip for a trip-specific document.");
        if (!(await this.trips.get(tripId)))
            throw new ResourceValidationError("Choose a valid trip for this document.");
        return { reusable: false, tripId };
    }
    sameScope(document: any, lifecycle: any) {
        if (lifecycle.reusable)
            return document.reusable !== false;
        return document.reusable === false && document.tripId === lifecycle.tripId;
    }
    async create(input: any) {
        const [normalized, lifecycle, existing] = await Promise.all([
            Promise.resolve(this.normalize(input)),
            this.normalizeLifecycle(input),
            this.documents.list()
        ]);
        ResourceValidation.unique(existing.filter((document: any) => this.sameScope(document, lifecycle)).map((document: any) => ({ id: document.id, name: document.title })), normalized.title);
        const timestamp = new Date().toISOString();
        const document: any = {
            id: Records.createId("document"),
            title: normalized.title,
            kind: normalized.kind,
            reusable: lifecycle.reusable,
            createdAt: timestamp,
            updatedAt: timestamp
        };
        if (!lifecycle.reusable)
            document.tripId = lifecycle.tripId;
        Text.setOptional(document, "referenceNumber", normalized.referenceNumber);
        Text.setOptional(document, "externalUrl", normalized.externalUrl);
        Text.setOptional(document, "notes", normalized.notes);
        await this.documents.save(document);
        return document;
    }
    createTripDocument(tripId: any, input: any) {
        return this.create({ ...input, reusable: false, tripId });
    }
    async update(id: any, input: any) {
        const existing = await Records.require(this.documents.get(id), "Document not found.");
        const normalized = this.normalize(input);
        const lifecycle: any = { reusable: existing.reusable !== false, ...(existing.reusable === false ? { tripId: existing.tripId } : {}) };
        ResourceValidation.unique((await this.documents.list()).filter((document: any) => this.sameScope(document, lifecycle)).map((document: any) => ({ id: document.id, name: document.title })), normalized.title, id);
        const document: any = { ...existing, title: normalized.title, kind: normalized.kind, reusable: lifecycle.reusable, updatedAt: new Date().toISOString() };
        if (lifecycle.reusable)
            delete document.tripId;
        else
            document.tripId = lifecycle.tripId;
        Text.setOptional(document, "referenceNumber", normalized.referenceNumber);
        Text.setOptional(document, "externalUrl", normalized.externalUrl);
        Text.setOptional(document, "notes", normalized.notes);
        await this.documents.save(document);
        return document;
    }
    async resolveForItinerary(tripId: any, titles: any) {
        if (titles.length === 0)
            return [];
        if (!(await this.trips.get(tripId)))
            throw new ResourceValidationError("Trip not found for related documents.");
        const documents = await this.documents.list();
        const index = (records: any) => Reusable.indexByName(records, (document: any) => document.title);
        const tripDocuments = index(documents.filter((document: any) => document.reusable === false && document.tripId === tripId));
        const reusableDocuments = index(documents.filter((document: any) => document.reusable !== false));
        const ids: any[] = [];
        for (const title of titles) {
            const key = Text.key(title);
            const existing = tripDocuments.get(key) ?? reusableDocuments.get(key);
            if (existing) {
                ids.push(existing.id);
                continue;
            }
            const created = await this.createTripDocument(tripId, { title, kind: "other" });
            tripDocuments.set(key, created);
            ids.push(created.id);
        }
        return ids;
    }
    async delete(id: any) {
        if ((await this.itinerary.list()).some((event: any) => event.documentIds.includes(id)))
            throw new ResourceValidationError("This document is still linked to an itinerary event. Remove that relationship before deleting the document record.");
        await this.documents.delete(id);
    }
    kindLabel(kind: any) {
        if (kind === "passport") return "Passport";
        if (kind === "ticket") return "Ticket";
        if (kind === "booking") return "Booking";
        if (kind === "insurance") return "Insurance";
        if (kind === "permit") return "Permit";
        return "Reference";
    }
}

export class SettingsService {
    constructor(private readonly settings: AppSettingsRepository) {}
    getDefaultCurrency() { return this.settings.getDefaultCurrency(); }
    async setDefaultCurrency(value: any) {
        const currency = normalizeTwoDecimalCurrencyCode(value);
        if (!currency) throw new ResourceValidationError("Use a supported three-letter currency with two decimal places, such as INR, USD or EUR.");
        await this.settings.setDefaultCurrency(currency); return currency;
    }
}

export const BackupPrivacyContract = Object.freeze({
    manualExport: "plaintext-user-initiated",
    automaticCloudBackup: "encrypted-or-explicit-plaintext-opt-in",
    localDatabaseEncryptionRequired: false,
    silentCloudUploadAllowed: false
});
export class BackupService {
    constructor(
        private readonly backupRepository: BackupRepository,
        private readonly settings: AppSettingsRepository,
    ) {}
    summary() {
        return this.backupRepository.summary();
    }
    async exportBackup(themePreference: any) {
        return {
            format: this.backupRepository.backupContract().format,
            formatVersion: this.backupRepository.backupContract().formatVersion,
            databaseSchemaVersion: this.backupRepository.databaseVersion(),
            exportedAt: new Date().toISOString(),
            settings: { themePreference, defaultCurrency: await this.settings.getDefaultCurrency() },
            data: await this.backupRepository.exportData()
        };
    }
    parse(text: any) {
        let value: any;
        try { value = JSON.parse(text); }
        catch { throw new Error("Backup is not valid JSON."); }
        return this.backupRepository.validateBackup(value);
    }
    inspectBackup(text: any) {
        const backup = this.parse(text);
        const defaultCurrency = normalizeTwoDecimalCurrencyCode(backup.settings.defaultCurrency);
        if (!defaultCurrency) throw new Error("Backup default currency is not supported by the current two-decimal Money model.");
        const recordCount = Object.values(backup.data).reduce((total: any, records: any) => total + records.length, 0);
        return {
            backup,
            recordCount,
            tripCount: backup.data.trips.length,
            exportedAt: backup.exportedAt,
            defaultCurrency,
            themePreference: backup.settings.themePreference
        };
    }
    async restoreBackup(text: any) {
        const inspected = this.inspectBackup(text);
        await this.backupRepository.restoreData(inspected.backup.data, inspected.defaultCurrency);
        return {
            recordCount: inspected.recordCount,
            tripCount: inspected.tripCount,
            exportedAt: inspected.exportedAt,
            defaultCurrency: inspected.defaultCurrency,
            themePreference: inspected.themePreference
        };
    }
}

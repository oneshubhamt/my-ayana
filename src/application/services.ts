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
  HabitId,
  InboxItem,
  InboxItemId,
  ISODate,
  ISOInstant,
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
  BackupCodec,
  Trip,
  TripId,
  TripItem,
  TripItemId,
  TripItemState,
  TripMoneySettings,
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

export interface CompletionCatalogSummary {
    readonly total: number;
    readonly completed: number;
    readonly outstanding: number;
    readonly completionPercent: number;
    readonly complete: boolean;
}

export interface PreparationCatalog {
    readonly items: PreparationRecord[];
    readonly summary: CompletionCatalogSummary;
}

export interface TaskCatalog {
    readonly items: TaskRecord[];
    readonly summary: CompletionCatalogSummary & {
        readonly importantOutstanding: number;
        readonly scheduledOutstanding: number;
    };
    readonly timeZone: string;
}

export interface GoalsHabitsCatalog {
    readonly goals: GoalRecord[];
    readonly habits: Habit[];
    readonly summary: {
        readonly goalsTotal: number;
        readonly goalsCompleted: number;
        readonly goalsOutstanding: number;
        readonly goalCompletionPercent: number;
        readonly habitsTotal: number;
        readonly dailyHabits: number;
        readonly weeklyHabits: number;
        readonly flexibleHabits: number;
    };
}

export interface PackingEntry {
    readonly item: Item;
    readonly tripItem: TripItem;
}

export interface PackingCatalog {
    readonly entries: PackingEntry[];
    readonly library: Array<{ readonly item: Item; readonly onTrip: boolean }>;
    readonly categories: string[];
    readonly summary: {
        readonly total: number;
        readonly notPacked: number;
        readonly departureReady: number;
        readonly completionPercent: number;
        readonly counts: Record<TripItemState, number>;
    };
}

export interface MoneyExpenseEntry {
    readonly expense: Expense;
    readonly category?: ExpenseCategory;
}

export interface MoneyPayableEntry {
    readonly payable: Payable;
    readonly category?: ExpenseCategory;
    readonly linkedExpense?: Expense;
}

export interface MoneyCategorySummary {
    readonly category: ExpenseCategory;
    readonly budget?: CategoryBudget;
    readonly actual: number;
    readonly remaining?: number;
}

export interface MoneyCategoryManagement {
    readonly category: ExpenseCategory;
    readonly budgetCount: number;
    readonly expenseCount: number;
    readonly payableCount: number;
    readonly referenceCount: number;
}

export interface MoneyCatalog {
    readonly tripId: TripId;
    readonly settings: TripMoneySettings;
    readonly expenses: MoneyExpenseEntry[];
    readonly payables: MoneyPayableEntry[];
    readonly categories: ExpenseCategory[];
    readonly categorySummaries: MoneyCategorySummary[];
    readonly categoryManagement: MoneyCategoryManagement[];
    readonly uncategorizedActual: number;
    readonly currencyLocked: boolean;
    readonly summary: {
        readonly actual: number;
        readonly allocated: number;
        readonly spentToday: number;
        readonly payableCount: number;
        readonly payableAmount: number;
        readonly planned?: number;
        readonly remaining?: number;
    };
}

export interface ItineraryEntry {
    readonly event: ItineraryEvent;
    readonly timeZone: string;
    readonly people: Person[];
    readonly documents: Document[];
    readonly expenses: MoneyExpenseEntry[];
}

export interface ItineraryCatalog {
    readonly entries: ItineraryEntry[];
    readonly peopleOptions: Person[];
    readonly expenseOptions: MoneyExpenseEntry[];
    readonly summary: {
        readonly total: number;
        readonly completed: number;
        readonly upcoming: number;
        readonly past: number;
        readonly nextStartsAt?: ISOInstant;
        readonly nextTimeZone?: string;
    };
    readonly timeZone: string;
}

export interface HabitStatus {
    readonly habit: Habit;
    readonly satisfied: boolean;
    readonly due: boolean;
    readonly periodLabel: string;
}

export interface TripStatusModel {
    readonly status: "not-started" | "ready" | "needs-attention" | "in-progress" | "complete";
    readonly phase: "departure" | "active" | "return" | "closure";
    readonly issues: string[];
    readonly preparationTotal: number;
    readonly preparationOutstanding: number;
    readonly packingTotal: number;
    readonly packingOutstanding: number;
    readonly tasksTotal: number;
    readonly tasksOutstanding: number;
    readonly habitsOutstanding: number;
    readonly remindersOutstanding: number;
    readonly payablesTotal: number;
    readonly payablesOutstanding: number;
    readonly spentToday: number;
    readonly remainingBudget?: number;
}

export interface TravelReminder {
    readonly entry: ItineraryEntry;
    readonly triggerAt: ISOInstant;
    readonly minutesUntilStart: number;
}

export interface TravelCatalog {
    readonly trip: Trip;
    readonly context: {
        readonly status: TripTemporalStatus;
        readonly today: ISODate;
        readonly dayCount: number;
        readonly dayNumber?: number;
    };
    readonly summary: {
        readonly taskCount: number;
        readonly goalCount: number;
        readonly preparationAttentionCount: number;
        readonly habitsDue: number;
        readonly habitsSatisfied: number;
        readonly itemAttentionCount: number;
        readonly withMeCount: number;
        readonly reminderCount: number;
        readonly importantNoteCount: number;
        readonly spentToday: number;
        readonly payableDueCount: number;
        readonly remainingBudget?: number;
        readonly nextEvent?: ItineraryEntry;
    };
    readonly todayEvents: ItineraryEntry[];
    readonly upcomingEvents: ItineraryEntry[];
    readonly preparationOutstanding: PreparationRecord[];
    readonly preparationCompleted: PreparationRecord[];
    readonly tasksOutstanding: TaskRecord[];
    readonly tasksCompleted: TaskRecord[];
    readonly goalsOutstanding: GoalRecord[];
    readonly goalsCompleted: GoalRecord[];
    readonly habits: HabitStatus[];
    readonly packingAttention: PackingEntry[];
    readonly withMe: PackingEntry[];
    readonly activeReminders: TravelReminder[];
    readonly importantNotes: JournalEntry[];
    readonly duePayables: MoneyPayableEntry[];
    readonly money: MoneyCatalog;
    readonly tripStatus: TripStatusModel;
}

export interface ReturnCatalog {
    readonly trip: Trip;
    readonly context: {
        readonly status: TripTemporalStatus;
        readonly today: ISODate;
        readonly dayOffset: number;
    };
    readonly summary: {
        readonly toPack: number;
        readonly returnPacked: number;
        readonly home: number;
        readonly trackedItems: number;
        readonly needsStatus: number;
        readonly obligations: number;
        readonly paymentCount: number;
        readonly reconciliationPercent: number;
        readonly clear: boolean;
    };
    readonly needsReturnPacking: PackingEntry[];
    readonly returnPacked: PackingEntry[];
    readonly home: PackingEntry[];
    readonly needsStatus: PackingEntry[];
    readonly notCarried: PackingEntry[];
    readonly tasksOutstanding: TaskRecord[];
    readonly tasksCompleted: TaskRecord[];
    readonly outstandingPayables: MoneyPayableEntry[];
    readonly duePayables: MoneyPayableEntry[];
    readonly departureEvents: ItineraryEntry[];
    readonly money: MoneyCatalog;
}

export interface RememberCatalog {
    readonly timeZone: string;
    readonly journalEntries: JournalEntry[];
    readonly encounters: Array<{ readonly encounter: Encounter; readonly person: Person }>;
    readonly places: Array<{ readonly visit: PlaceVisit; readonly place: Place }>;
    readonly peopleOptions: Person[];
    readonly placeOptions: Place[];
    readonly summary: {
        readonly journalEntries: number;
        readonly peopleMet: number;
        readonly placesVisited: number;
        readonly hasFinalReflection: boolean;
    };
    readonly finalReflection?: JournalEntry;
}

export interface TripCatalog {
    readonly items: Trip[];
    readonly counts: {
        readonly all: number;
        readonly active: number;
        readonly upcoming: number;
        readonly extended: number;
        readonly past: number;
    };
}

export interface InboxCatalog {
    readonly items: InboxItem[];
    readonly trips: Trip[];
}

export interface ItemLibraryCatalogEntry {
    readonly item: Item;
    readonly tripCount: number;
    readonly referenceCount: number;
}

export interface PeopleCatalogEntry {
    readonly person: Person;
    readonly tripCount: number;
    readonly encounterCount: number;
    readonly itineraryCount: number;
}

export interface DocumentCatalogEntry {
    readonly document: Document;
    readonly scope: "global" | "trip";
    readonly ownerTrip?: Trip;
    readonly tripCount: number;
    readonly itineraryCount: number;
}

export interface GlobalTodayEvent {
    readonly trip: Trip;
    readonly entry: ItineraryEntry;
    readonly timing: "today" | "upcoming";
}

export interface GlobalTodayFocus {
    readonly trip: Trip;
    readonly scope: "active" | "next";
    readonly catalog: TravelCatalog;
}

export interface GlobalTodayCatalog {
    readonly today: ISODate;
    readonly activeTrips: GlobalTodayFocus[];
    readonly nextTrip?: GlobalTodayFocus;
    readonly focusTrips: GlobalTodayFocus[];
    readonly summary: {
        readonly taskCount: number;
        readonly goalCount: number;
        readonly preparationAttentionCount: number;
        readonly habitsDue: number;
        readonly habitsSatisfied: number;
        readonly itemAttentionCount: number;
        readonly withMeCount: number;
        readonly reminderCount: number;
        readonly importantNoteCount: number;
        readonly paymentDueCount: number;
        readonly nextEvent?: GlobalTodayEvent;
    };
    readonly todayEvents: GlobalTodayEvent[];
    readonly upcomingEvents: GlobalTodayEvent[];
    readonly tasks: Array<{ readonly trip: Trip; readonly task: TaskRecord; readonly completed: false }>;
    readonly completedTasks: Array<{ readonly trip: Trip; readonly task: TaskRecord; readonly completed: true }>;
    readonly goals: Array<{ readonly trip: Trip; readonly goal: GoalRecord; readonly completed: false }>;
    readonly completedGoals: Array<{ readonly trip: Trip; readonly goal: GoalRecord; readonly completed: true }>;
    readonly preparationAttention: Array<{ readonly trip: Trip; readonly task: PreparationRecord }>;
    readonly habits: Array<{ readonly trip: Trip; readonly status: HabitStatus; readonly date: ISODate }>;
    readonly packingAttention: Array<{ readonly trip: Trip; readonly entry: PackingEntry }>;
    readonly withMe: Array<{ readonly trip: Trip; readonly entry: PackingEntry }>;
    readonly reminders: Array<{ readonly trip: Trip; readonly reminder: TravelReminder }>;
    readonly importantNotes: Array<{ readonly trip: Trip; readonly entry: JournalEntry }>;
    readonly moneySignals: Array<{ readonly trip: Trip; readonly money: MoneyCatalog; readonly duePayables: MoneyPayableEntry[] }>;
}

export interface BackupInspection {
    readonly backup: import("../data").BackupEnvelope;
    readonly recordCount: number;
    readonly tripCount: number;
    readonly exportedAt: string;
    readonly defaultCurrency: string;
    readonly themePreference: ThemePreference;
}

export type BackupRestoreResult = Omit<BackupInspection, "backup">;

type PreparationRecord = Omit<Preparation, "kind">;
type TaskRecord = Omit<Task, "kind">;
type GoalRecord = Omit<Goal, "kind">;
type TripFilter = "all" | "active" | "upcoming" | "extended" | "past";
type TripTemporalStatus = "active" | "upcoming" | "past";

export interface PreparationInput { readonly title?: string; }
export interface TaskInput {
    readonly title?: string;
    readonly priority?: TaskPriority | string;
    readonly dueAtLocal?: string;
    readonly note?: string;
}
export interface GoalInput { readonly title?: string; }
export interface HabitInput { readonly title?: string; readonly cadence?: HabitCadence | string; }
export interface PackingAddInput {
    readonly name?: string;
    readonly quantity?: number;
    readonly category?: string;
    readonly acquiredDuringTrip: boolean;
}
export interface TripItemUpdateInput {
    readonly quantity?: number;
    readonly state?: TripItemState | string;
    readonly acquiredDuringTrip: boolean;
    readonly bag?: string;
    readonly location?: string;
    readonly notes?: string;
}
export interface ItineraryInput {
    readonly title?: string;
    readonly startsAtLocal?: string;
    readonly timeZone?: string;
    readonly location?: string;
    readonly notes?: string;
    readonly reminderMinutesBefore?: number | null;
    readonly personIds?: readonly PersonId[];
    readonly documents?: string;
    readonly expenseIds?: readonly ExpenseId[];
}
export interface JournalInput {
    readonly type?: JournalEntryType | string;
    readonly content?: string;
    readonly occurredAtLocal?: string;
    readonly importantUntil?: string;
    readonly pinnedToToday?: boolean;
}
export interface EncounterInput {
    readonly personId?: string;
    readonly name?: string;
    readonly phone?: string;
    readonly email?: string;
    readonly otherContact?: string;
    readonly socialLink?: string;
    readonly personNotes?: string;
    readonly occurredAtLocal?: string;
    readonly place?: string;
    readonly context?: string;
    readonly notes?: string;
    readonly followUpNote?: string;
}
export interface PlaceVisitInput {
    readonly placeId?: string;
    readonly name?: string;
    readonly occurredAtLocal?: string;
    readonly context?: string;
    readonly notes?: string;
}
export interface TripInput {
    readonly name?: string;
    readonly kind?: TripKind | string;
    readonly startDate?: string;
    readonly endDate?: string;
    readonly timeZone?: string;
}
export type InboxDestination =
    | "preparation" | "task" | "packing" | "itinerary" | "goal" | "habit"
    | "note" | "person" | "place" | "expense" | "document";
export interface InboxOrganizeInput {
    readonly destination: InboxDestination;
    readonly tripId?: TripId;
    readonly startsAtLocal?: string;
    readonly cadence?: HabitCadence | string;
    readonly amount?: number;
    readonly categoryName?: string;
    readonly documentKind?: DocumentKind | string;
    readonly documentScope?: "global" | "trip";
    readonly documentReference?: string;
    readonly documentUrl?: string;
    readonly documentNotes?: string;
}
export interface MoneySettingsInput { readonly currency?: string; readonly budgetAmount?: number; }
export interface CategoryBudgetInput { readonly categoryName?: string; readonly amount?: number; }
export interface ExpenseInput {
    readonly amount?: number;
    readonly occurredOn?: string;
    readonly categoryName?: string;
    readonly place?: string;
    readonly note?: string;
    readonly paymentMethod?: string;
}
export interface PayableInput {
    readonly title?: string;
    readonly amount?: number;
    readonly categoryName?: string;
    readonly dueDate?: string;
    readonly notes?: string;
}
export interface PersonInput {
    readonly name?: string;
    readonly phone?: string;
    readonly email?: string;
    readonly otherContact?: string;
    readonly socialLink?: string;
    readonly notes?: string;
}
export interface DocumentInput {
    readonly title?: string;
    readonly kind?: DocumentKind | string;
    readonly reusable?: boolean;
    readonly tripId?: TripId | string;
    readonly referenceNumber?: string;
    readonly externalUrl?: string;
    readonly notes?: string;
}
interface InboxDestinationServices {
    readonly preparation: PreparationService;
    readonly tasks: TaskService;
    readonly packing: PackingService;
    readonly itinerary: ItineraryService;
    readonly goalsHabits: GoalsHabitsService;
    readonly remember: RememberService;
    readonly money: MoneyService;
    readonly documents: DocumentService;
}
interface InboxDestinationHandler {
    readonly label: string;
    readonly tripRequired: boolean;
    readonly move: (item: InboxItem, input: InboxOrganizeInput, trip?: Trip) => unknown | Promise<unknown>;
}

export class PreparationValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "PreparationValidationError";
    }
}

export class PreparationService {
    constructor(private readonly repository: PreparationRepository) {}
    async catalog(tripId: TripId): Promise<PreparationCatalog> {
        return TripSelectors.selectPreparation({ preparationTasks: await this.repository.listForTrip(tripId) });
    }
    get(id: WorkItemId): Promise<PreparationRecord | undefined> {
        return this.repository.get(id);
    }
    async create(tripId: TripId, input: PreparationInput): Promise<PreparationRecord> {
        const title = this.validateTitle(input.title);
        const timestamp = new Date().toISOString() as ISOInstant;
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
    async update(id: WorkItemId, input: PreparationInput): Promise<PreparationRecord> {
        const existing = await this.requireTask(id);
        const task: any = {
            ...existing,
            title: this.validateTitle(input.title),
            updatedAt: new Date().toISOString() as ISOInstant
        };
        await this.repository.save(task);
        return task;
    }
    async setCompleted(id: WorkItemId, completed: boolean): Promise<PreparationRecord> {
        const existing = await this.requireTask(id);
        if (existing.completed === completed)
            return existing;
        const task: any = {
            ...existing,
            completed,
            updatedAt: new Date().toISOString() as ISOInstant
        };
        await this.repository.save(task);
        return task;
    }
    delete(id: WorkItemId): Promise<void> {
        return this.repository.delete(id);
    }
    private validateTitle(value: any) {
        return Text.required(value, 180, "Add something that needs to be done.", "Keep the preparation task under 180 characters.", (message: any) => new PreparationValidationError(message));
    }
    private async requireTask(id: WorkItemId): Promise<PreparationRecord> {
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
    async catalog(tripId: TripId): Promise<TaskCatalog> {
        const [tasks, trip] = await Promise.all([this.repository.listForTrip(tripId), this.tripRepository.get(tripId)]);
        return {
            ...TripSelectors.selectTasks({ tasks }),
            timeZone: trip?.timeZone ?? Temporal.systemTimeZone(),
        };
    }
    get(id: WorkItemId): Promise<TaskRecord | undefined> {
        return this.repository.get(id);
    }
    async create(tripId: TripId, input: TaskInput): Promise<TaskRecord> {
        const timestamp = new Date().toISOString() as ISOInstant;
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
    async update(id: WorkItemId, input: TaskInput): Promise<TaskRecord> {
        const existing = await this.requireTask(id);
        const task: any = {
            ...existing,
            title: this.validateTitle(input.title),
            priority: this.validatePriority(input.priority ?? "normal"),
            updatedAt: new Date().toISOString() as ISOInstant
        };
        const dueAt = await this.normalizeDueAt(existing.tripId, input.dueAtLocal);
        if (dueAt) task.dueAt = dueAt; else delete task.dueAt;
        Text.setOptional(task, "note", this.validateNote(input.note));
        await this.repository.save(task);
        return task;
    }
    async setCompleted(id: WorkItemId, completed: boolean): Promise<TaskRecord> {
        const existing = await this.requireTask(id);
        if (existing.completed === completed) return existing;
        const task: any = { ...existing, completed, updatedAt: new Date().toISOString() as ISOInstant };
        await this.repository.save(task);
        return task;
    }
    delete(id: WorkItemId): Promise<void> {
        return this.repository.delete(id);
    }
    private validateTitle(value: any) {
        return Text.required(value, 180, "Add a task to do.", "Keep the task under 180 characters.", (message: any) => new TaskValidationError(message));
    }
    private validatePriority(value: any) {
        if (!TASK_PRIORITIES.includes(value)) throw new TaskValidationError("Choose a valid task priority.");
        return value;
    }
    private validateNote(value: any) {
        const normalized = value?.replace(/\r\n?/g, "\n").trim();
        if (normalized && normalized.length > 1200) throw new TaskValidationError("Keep the task note under 1,200 characters.");
        return normalized;
    }
    private async normalizeDueAt(tripId: TripId, value: any) {
        if (!value?.trim()) return undefined;
        const trip = await Records.require(this.tripRepository.get(tripId), "Trip not found.");
        return Dates.optionalLocalDateTimeToIso(value, trip.timeZone ?? Temporal.systemTimeZone(), "Choose a valid task date and time.", (message: any) => new TaskValidationError(message));
    }
    private async requireTask(id: WorkItemId): Promise<TaskRecord> {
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
    async catalog(tripId: TripId): Promise<GoalsHabitsCatalog> {
        const [goals, habits] = await Promise.all([this.goals.listForTrip(tripId), this.habits.listForTrip(tripId)]);
        return TripSelectors.selectGoalsHabits({ goals, habits });
    }
    goal(id: WorkItemId): Promise<GoalRecord | undefined> {
        return this.goals.get(id);
    }
    habit(id: HabitId): Promise<Habit | undefined> {
        return this.habits.get(id);
    }
    async createGoal(tripId: TripId, input: GoalInput): Promise<GoalRecord> {
        const timestamp = new Date().toISOString() as ISOInstant;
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
    async updateGoal(id: WorkItemId, input: GoalInput): Promise<GoalRecord> {
        const existing = await this.requireGoal(id);
        const goal: any = {
            ...existing,
            title: this.validateTitle(input.title, "goal"),
            updatedAt: new Date().toISOString() as ISOInstant
        };
        await this.goals.save(goal);
        return goal;
    }
    async setGoalCompleted(id: WorkItemId, completed: boolean): Promise<GoalRecord> {
        const existing = await this.requireGoal(id);
        if (existing.completed === completed)
            return existing;
        const goal: any = { ...existing, completed, updatedAt: new Date().toISOString() as ISOInstant };
        await this.goals.save(goal);
        return goal;
    }
    deleteGoal(id: WorkItemId): Promise<void> {
        return this.goals.delete(id);
    }
    async createHabit(tripId: TripId, input: HabitInput): Promise<Habit> {
        const timestamp = new Date().toISOString() as ISOInstant;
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
    async updateHabit(id: HabitId, input: HabitInput): Promise<Habit> {
        const existing = await this.requireHabit(id);
        const habit: any = {
            ...existing,
            title: this.validateTitle(input.title, "habit"),
            cadence: this.validateCadence(input.cadence),
            updatedAt: new Date().toISOString() as ISOInstant
        };
        await this.habits.save(habit);
        return habit;
    }
    async deleteHabit(id: HabitId): Promise<void> {
        const checkIns = await this.habitCheckIns.listForHabit(id);
        await this.habits.deleteWithCheckIns(id, checkIns);
    }
    private validateTitle(value: any, kind: "goal" | "habit") {
        return Text.required(value, 180, kind === "goal" ? "Add a goal to accomplish." : "Add a habit to maintain.", `Keep the ${kind} under 180 characters.`, (message: any) => new GoalsHabitsValidationError(message));
    }
    private validateCadence(value: any) {
        if (!HABIT_CADENCES.includes(value))
            throw new GoalsHabitsValidationError("Choose a valid habit cadence.");
        return value;
    }
    private async requireGoal(id: WorkItemId): Promise<GoalRecord> {
        return Records.require(this.goals.get(id), "Goal not found.");
    }
    private async requireHabit(id: HabitId): Promise<Habit> {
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
    async catalog(tripId: TripId): Promise<PackingCatalog> {
        const [items, tripItems] = await Promise.all([this.itemRepository.list(), this.tripItemRepository.listForTrip(tripId)]);
        return TripSelectors.selectPacking({ items, tripItems });
    }
    getTripItem(id: TripItemId): Promise<TripItem | undefined> {
        return this.tripItemRepository.get(id);
    }
    getItem(id: ItemId): Promise<Item | undefined> {
        return this.itemRepository.get(id);
    }
    async add(tripId: TripId, input: PackingAddInput): Promise<{ item: Item; tripItem: TripItem }> {
        const name = this.validateName(input.name);
        const quantity = this.validateQuantity(input.quantity);
        const category = ItemCategories.normalize(input.category, (message: any) => new PackingValidationError(message));
        const existingItems = await this.itemRepository.list();
        const itemIndex = Reusable.indexByName(existingItems, (candidate: any) => candidate.name);
        const resolvedItem = await Reusable.resolveByName(name, itemIndex, () => {
            const timestamp = new Date().toISOString() as ISOInstant;
            return { id: Records.createId<ItemId>("item"), name, category, createdAt: timestamp, updatedAt: timestamp };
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
    async addLibraryItem(tripId: TripId, itemId: ItemId): Promise<{ item: Item; tripItem: TripItem }> {
        const item = await Records.require(this.itemRepository.get(itemId), "Item not found.");
        const tripItems = await this.tripItemRepository.listForTrip(tripId);
        if (tripItems.some((candidate: any) => candidate.itemId === item.id)) {
            throw new PackingValidationError("That item is already on this trip.");
        }
        const tripItem = this.createTripItem(tripId, item.id, 1, false);
        await this.tripItemRepository.save(tripItem);
        return { item, tripItem };
    }
    async updateTripItem(id: TripItemId, input: TripItemUpdateInput): Promise<TripItem> {
        const existing = await this.requireTripItem(id);
        const next: any = {
            ...existing,
            quantity: this.validateQuantity(input.quantity),
            state: this.validateState(input.state),
            acquiredDuringTrip: input.acquiredDuringTrip,
            updatedAt: new Date().toISOString() as ISOInstant
        };
        this.applyOptional(next, "bag", input.bag, 100, "Keep the bag name under 100 characters.");
        this.applyOptional(next, "location", input.location, 120, "Keep the location under 120 characters.");
        this.applyOptional(next, "notes", input.notes, 600, "Keep notes under 600 characters.");
        await this.tripItemRepository.save(next);
        return next;
    }
    async advance(id: TripItemId): Promise<TripItem> {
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
            updatedAt: new Date().toISOString() as ISOInstant
        };
        await this.tripItemRepository.save(next);
        return next;
    }
    removeFromTrip(id: TripItemId): Promise<void> {
        return this.tripItemRepository.delete(id);
    }
    private createTripItem(tripId: TripId, itemId: ItemId, quantity: number, acquiredDuringTrip: boolean): TripItem {
        const timestamp = new Date().toISOString() as ISOInstant;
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
    private async requireTripItem(id: TripItemId): Promise<TripItem> {
        return Records.require(this.tripItemRepository.get(id), "Trip item not found.");
    }
    private validateName(value: any) {
        return Text.required(value, 120, "Add an item name.", "Keep the item name under 120 characters.", (message: any) => new PackingValidationError(message));
    }
    private validateQuantity(value: any) {
        if (!Number.isInteger(value) || value < 1 || value > DATA_LIMITS.tripItemQuantity) {
            throw new PackingValidationError("Quantity must be a whole number from 1 to 9,999.");
        }
        return value;
    }
    private validateState(value: any) {
        if (!PACKING_STATES.includes(value))
            throw new PackingValidationError("Choose a valid item state.");
        return value;
    }
    private applyOptional(target: any, key: any, value: any, maxLength: any, message: any) {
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
    async catalog(tripId: TripId): Promise<ItineraryCatalog> {
        const now = new Date();
        const [snapshot, trip] = await Promise.all([
            this.snapshotLoader.load(tripId, "itinerary"),
            this.tripRepository.get(tripId)
        ]);
        return TripSelectors.selectItinerary(snapshot, now, trip ?? { timeZone: Temporal.systemTimeZone() });
    }
    get(id: ItineraryEventId): Promise<ItineraryEvent | undefined> {
        return this.itineraryRepository.get(id);
    }
    async entry(id: ItineraryEventId): Promise<ItineraryEntry | undefined> {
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
    async create(tripId: TripId, input: ItineraryInput): Promise<ItineraryEvent> {
        const normalized = await this.normalize(input, tripId);
        const timestamp = new Date().toISOString() as ISOInstant;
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
    async update(id: ItineraryEventId, input: ItineraryInput): Promise<ItineraryEvent> {
        const existing = await Records.require(this.itineraryRepository.get(id), "Itinerary event not found.");
        const normalized = await this.normalize(input, existing.tripId);
        const next: any = {
            ...existing,
            title: normalized.title,
            startsAt: normalized.startsAt,
            personIds: normalized.personIds,
            documentIds: normalized.documentIds,
            expenseIds: normalized.expenseIds,
            updatedAt: new Date().toISOString() as ISOInstant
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
    delete(id: ItineraryEventId): Promise<void> {
        return this.itineraryRepository.delete(id);
    }
    async setCompleted(id: ItineraryEventId, completed: boolean): Promise<ItineraryEvent> {
        const existing = await Records.require(this.itineraryRepository.get(id), "Itinerary event not found.");
        if (Boolean(existing.completed) === completed)
            return existing;
        const next: any = { ...existing, completed, updatedAt: new Date().toISOString() as ISOInstant };
        await this.itineraryRepository.save(next);
        return next;
    }
    private async normalize(input: ItineraryInput, tripId: TripId) {
        const title = Text.required(input.title, 180, "Add what is happening.", "Keep this under 180 characters.", (message: any) => new ItineraryValidationError(message));
        const trip = await Records.require(this.tripRepository.get(tripId), "Trip not found.");
        const tripTimeZone = trip.timeZone ?? Temporal.systemTimeZone();
        const override = input.timeZone?.trim();
        if (override && !Temporal.isValidTimeZone(override))
            throw new ItineraryValidationError("Choose a valid IANA time zone or leave the event on the trip time zone.");
        const effectiveTimeZone = override || tripTimeZone;
        const startsAt = Dates.localDateTimeToIso(input.startsAtLocal ?? "", effectiveTimeZone, "Add when it happens.", "Choose a valid date and time for the selected time zone.", (message: any) => new ItineraryValidationError(message));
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
    private normalizeReminder(value: number | null | undefined): ReminderMinutesBefore | undefined {
        if (value === null || value === undefined || Number.isNaN(value))
            return undefined;
        if (!REMINDER_VALUES.includes(value)) {
            throw new ItineraryValidationError("Choose a valid reminder time.");
        }
        return value as ReminderMinutesBefore;
    }
    private parseRelationshipNames(raw: string, maxLength: number, label: string): string[] {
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
    async catalog(trip: Trip, now: Date = new Date()): Promise<TravelCatalog> {
        const snapshot = await this.snapshotLoader.load(trip.id, "travel");
        return TripSelectors.selectTravel(snapshot, trip, now);
    }
    setPreparationCompleted(id: WorkItemId, completed: boolean): ReturnType<PreparationService["setCompleted"]> {
        return this.preparation.setCompleted(id, completed);
    }
    setTaskCompleted(id: WorkItemId, completed: boolean): ReturnType<TaskService["setCompleted"]> {
        return this.tasks.setCompleted(id, completed);
    }
    setGoalCompleted(id: WorkItemId, completed: boolean): ReturnType<GoalsHabitsService["setGoalCompleted"]> {
        return this.goalsHabits.setGoalCompleted(id, completed);
    }
    advanceItem(id: TripItemId): ReturnType<PackingService["advance"]> {
        return this.packing.advance(id);
    }
    async setHabitSatisfied(habitId: HabitId, tripId: TripId, date: ISODate, satisfied: boolean): Promise<void> {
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
        const timestamp = new Date().toISOString() as ISOInstant;
        await this.habitCheckIns.save({
            id: Records.createId("habit-checkin"),
            tripId,
            habitId,
            date,
            createdAt: timestamp
        });
    }
    private inHabitPeriod(checkInDate: ISODate, referenceDate: ISODate, cadence: HabitCadence) {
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
    async catalog(now: Date = new Date()): Promise<GlobalTodayCatalog> {
        const today = Temporal.localIsoDate(now);
        const tripCatalog = await this.trips.catalog("all");
        const activeTrips = tripCatalog.items.filter((trip: any) => this.trips.classify(trip, now) === "active");
        const nextUpcoming = tripCatalog.items
            .filter((trip: any) => this.trips.classify(trip, now) === "upcoming")
            .sort((a: any, b: any) => a.startDate.localeCompare(b.startDate) || a.name.localeCompare(b.name, undefined, { sensitivity: "base" }))[0];
        const focusSources = [...activeTrips.map((trip: any) => ({ trip, scope: "active" }))];
        if (nextUpcoming) focusSources.push({ trip: nextUpcoming, scope: "next" });
        const catalogs = await this.readModels.todayTrips(focusSources.map((focus: any) => focus.trip), now);
        const focusTrips = focusSources.map(({ trip, scope }: any) => ({ trip, scope, catalog: catalogs.get(trip.id)! }));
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
    setPreparationCompleted(id: WorkItemId, completed: boolean): ReturnType<TravelService["setPreparationCompleted"]> { return this.travel.setPreparationCompleted(id, completed); }
    setTaskCompleted(id: WorkItemId, completed: boolean): ReturnType<TravelService["setTaskCompleted"]> { return this.travel.setTaskCompleted(id, completed); }
    setGoalCompleted(id: WorkItemId, completed: boolean): ReturnType<TravelService["setGoalCompleted"]> { return this.travel.setGoalCompleted(id, completed); }
    setHabitSatisfied(habitId: HabitId, tripId: TripId, date: ISODate, satisfied: boolean): ReturnType<TravelService["setHabitSatisfied"]> { return this.travel.setHabitSatisfied(habitId, tripId, date, satisfied); }
    advanceItem(id: TripItemId): ReturnType<TravelService["advanceItem"]> { return this.travel.advanceItem(id); }
    private nextEvent(focusTrips: any, now: Date) {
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
    async catalog(trip: Trip, now: Date = new Date()): Promise<ReturnCatalog> {
        const snapshot = await this.snapshotLoader.load(trip.id, "return");
        return TripSelectors.selectReturn(snapshot, trip, now);
    }
    setTaskCompleted(id: WorkItemId, completed: boolean): ReturnType<TaskService["setCompleted"]> {
        return this.tasks.setCompleted(id, completed);
    }
    advanceItem(id: TripItemId): ReturnType<PackingService["advance"]> {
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
    async catalog(tripId: TripId): Promise<RememberCatalog> {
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
    journalEntry(id: JournalEntryId): Promise<JournalEntry | undefined> {
        return this.journal.get(id);
    }
    async createJournalEntry(tripId: TripId, input: JournalInput): Promise<JournalEntry> {
        const normalized = this.normalizeJournal(input, await this.timeZoneForTrip(tripId));
        const timestamp = new Date().toISOString() as ISOInstant;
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
    async updateJournalEntry(id: JournalEntryId, input: JournalInput): Promise<JournalEntry> {
        const existing = await Records.require(this.journal.get(id), "Journal entry not found.");
        if (existing.type === "final-reflection")
            throw new RememberValidationError("Edit the final reflection in its dedicated field.");
        const normalized = this.normalizeJournal(input, await this.timeZoneForTrip(existing.tripId));
        const entry: any = {
            ...existing, type: normalized.type, content: normalized.content, occurredAt: normalized.occurredAt,
            updatedAt: new Date().toISOString() as ISOInstant
        };
        if (normalized.pinnedToToday)
            entry.pinnedToToday = true;
        else
            delete entry.pinnedToToday;
        Text.setOptional(entry, "importantUntil", normalized.importantUntil);
        await this.journal.save(entry);
        return entry;
    }
    deleteJournalEntry(id: JournalEntryId): Promise<void> { return this.journal.delete(id); }
    async saveFinalReflection(tripId: TripId, contentValue: string): Promise<JournalEntry> {
        const content = this.normalizeRequiredText(contentValue, 6000, "Write a final reflection before saving it.", "Keep the final reflection under 6,000 characters.", false);
        const entries = await this.journal.listForTrip(tripId);
        const existing = entries.find((entry: any) => entry.type === "final-reflection");
        const timestamp = new Date().toISOString() as ISOInstant;
        const entry: JournalEntry = existing
            ? { ...existing, content, updatedAt: timestamp }
            : { id: Records.createId("reflection"), tripId, type: "final-reflection", content, occurredAt: timestamp, createdAt: timestamp, updatedAt: timestamp };
        await this.journal.save(entry);
        return entry;
    }
    encounterEntry(id: EncounterId): Promise<Encounter | undefined> { return this.encounters.get(id); }
    async createEncounter(tripId: TripId, input: EncounterInput): Promise<Encounter> {
        const normalized = this.normalizeEncounter(input, await this.timeZoneForTrip(tripId));
        const personState = await this.resolvePerson(normalized);
        const person = personState.record;
        const timestamp = new Date().toISOString() as ISOInstant;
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
    async updateEncounter(id: EncounterId, input: EncounterInput): Promise<Encounter> {
        const existing = await Records.require(this.encounters.get(id), "Encounter not found.");
        const normalized = this.normalizeEncounter(input, await this.timeZoneForTrip(existing.tripId));
        const personState = await this.resolvePerson(normalized);
        const person = personState.record;
        const encounter: any = { ...existing, personId: person.id, updatedAt: new Date().toISOString() as ISOInstant };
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
    deleteEncounter(id: EncounterId): Promise<void> { return this.encounters.delete(id); }
    async personForEncounter(id: EncounterId): Promise<Person | undefined> {
        const encounter = await this.encounters.get(id);
        return encounter ? this.people.get(encounter.personId) : undefined;
    }
    placeVisit(id: PlaceVisitId): Promise<PlaceVisit | undefined> { return this.placeVisits.get(id); }
    async createPlaceVisit(tripId: TripId, input: PlaceVisitInput): Promise<PlaceVisit> {
        const normalized = this.normalizePlaceVisit(input, await this.timeZoneForTrip(tripId));
        const placeState = await this.resolvePlace(normalized);
        const place = placeState.record;
        const timestamp = new Date().toISOString() as ISOInstant;
        const visit: any = { id: Records.createId("visit"), tripId, placeId: place.id, createdAt: timestamp, updatedAt: timestamp };
        Text.setOptional(visit, "occurredAt", normalized.occurredAt);
        Text.setOptional(visit, "context", normalized.context);
        Text.setOptional(visit, "notes", normalized.notes);
        await this.placeVisits.saveWithLifecycle(visit, placeState.created ? place : undefined);
        return visit;
    }
    async updatePlaceVisit(id: PlaceVisitId, input: PlaceVisitInput): Promise<PlaceVisit> {
        const existing = await Records.require(this.placeVisits.get(id), "Place visit not found.");
        const normalized = this.normalizePlaceVisit(input, await this.timeZoneForTrip(existing.tripId));
        const placeState = await this.resolvePlace(normalized);
        const place = placeState.record;
        const visit: any = { ...existing, placeId: place.id, updatedAt: new Date().toISOString() as ISOInstant };
        Text.setOptional(visit, "occurredAt", normalized.occurredAt);
        Text.setOptional(visit, "context", normalized.context);
        Text.setOptional(visit, "notes", normalized.notes);
        await this.placeVisits.saveWithLifecycle(visit, placeState.created ? place : undefined, existing.placeId);
        return visit;
    }
    async deletePlaceVisit(id: PlaceVisitId): Promise<void> {
        const visit = await this.placeVisits.get(id);
        if (visit)
            await this.placeVisits.deleteWithLifecycle(visit);
    }
    async placeForVisit(id: PlaceVisitId): Promise<Place | undefined> {
        const visit = await this.placeVisits.get(id);
        return visit ? this.places.get(visit.placeId) : undefined;
    }
    journalTypeLabel(type: JournalEntryType | string): string {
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
    private normalizeJournal(input: JournalInput, timeZone: string) {
        if (!JOURNAL_TYPES.includes(input.type as string))
            throw new RememberValidationError("Choose a valid journal entry type.");
        const content = this.normalizeRequiredText(input.content, 6000, "Write something worth keeping.", "Keep the entry under 6,000 characters.", false);
        const occurredAt = this.normalizeOptionalDateTimeShared(input.occurredAtLocal, timeZone) ?? new Date().toISOString() as ISOInstant;
        const importantUntil = input.importantUntil?.trim();
        if (importantUntil && !Dates.isIsoDate(importantUntil))
            throw new RememberValidationError("Choose a valid important-until date.");
        return { type: input.type as Exclude<JournalEntryType, "final-reflection">, content, occurredAt, pinnedToToday: Boolean(input.pinnedToToday), ...(importantUntil ? { importantUntil } : {}) };
    }
    private normalizeEncounter(input: EncounterInput, timeZone: string) {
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
    private normalizePlaceVisit(input: PlaceVisitInput, timeZone: string) {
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
    private async resolvePerson(input: any) {
        if (input.personId) {
            const person = await this.people.get(input.personId);
            if (!person)
                throw new RememberValidationError("Choose a valid saved person or create a new one.");
            return { record: person, created: false };
        }
        const timestamp = new Date().toISOString() as ISOInstant;
        const person: any = { id: Records.createId("person"), name: input.name, createdAt: timestamp, updatedAt: timestamp };
        for (const [field, source] of [["phone", "phone"], ["email", "email"], ["otherContact", "otherContact"], ["socialLink", "socialLink"], ["notes", "personNotes"]] as const)
            Text.setOptional(person, field, input[source]);
        return { record: person, created: true };
    }
    private async resolvePlace(input: any) {
        if (input.placeId) {
            const place = await this.places.get(input.placeId);
            if (!place)
                throw new RememberValidationError("Choose a valid saved place or create a new one.");
            return { record: place, created: false };
        }
        const timestamp = new Date().toISOString() as ISOInstant;
        return { record: { id: Records.createId<PlaceId>("place"), name: input.name, createdAt: timestamp, updatedAt: timestamp }, created: true };
    }
    private normalizeOptionalDateTimeShared(value: any, timeZone: string) {
        return Dates.optionalLocalDateTimeToIso(value, timeZone, "Choose a valid date and time for this trip's time zone.", (message: any) => new RememberValidationError(message));
    }
    private async timeZoneForTrip(tripId: TripId): Promise<string> {
        const trip = await Records.require(this.tripRepository.get(tripId), "Trip not found.");
        return trip.timeZone ?? Temporal.systemTimeZone();
    }
    private normalizeRequiredText(value: any, max: number, emptyMessage: string, longMessage: string, collapseWhitespace: boolean) {
        return Text.required(value, max, emptyMessage, longMessage, (message: any) => new RememberValidationError(message), collapseWhitespace);
    }
    private normalizeOptionalTextShared(value: any, max: number, longMessage: string, collapseWhitespace: boolean = true) {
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
    async catalog(filter: TripFilter = "all"): Promise<TripCatalog> {
        const trips = await this.repository.list();
        return {
            items: this.sortTrips(trips.filter((trip: any) => this.matchesFilter(trip, filter))),
            counts: this.countTrips(trips)
        };
    }
    get(id: TripId): Promise<Trip | undefined> {
        return this.repository.get(id);
    }
    async create(input: TripInput): Promise<Trip> {
        const normalized = this.validateAndNormalize(input);
        const timestamp = new Date().toISOString() as ISOInstant;
        const trip: any = {
            id: Records.createId("trip"),
            ...normalized,
            createdAt: timestamp,
            updatedAt: timestamp
        };
        await this.repository.save(trip);
        return trip;
    }
    async update(id: TripId, input: TripInput): Promise<Trip> {
        const existing = await Records.require(this.repository.get(id), "Trip not found.");
        const normalized = this.validateAndNormalize(input);
        const trip: any = {
            ...existing,
            ...normalized,
            updatedAt: new Date().toISOString() as ISOInstant
        };
        await this.repository.save(trip);
        return trip;
    }
    delete(id: TripId): Promise<void> {
        return this.aggregateRepository.delete(id);
    }
    classify(trip: Trip, reference: Date | string = new Date()): TripTemporalStatus {
        const today = typeof reference === "string" ? reference : Temporal.dateInTimeZone(reference, trip.timeZone ?? Temporal.systemTimeZone());
        return Temporal.classifyTrip(trip, today);
    }
    private countTrips(trips: readonly Trip[]) {
        const counts: any = { all: trips.length, active: 0, upcoming: 0, extended: 0, past: 0 };
        trips.forEach((trip: any) => {
            counts[this.classify(trip)] += 1;
            if (trip.kind === "extended")
                counts.extended += 1;
        });
        return counts;
    }
    private matchesFilter(trip: Trip, filter: TripFilter): boolean {
        if (filter === "all")
            return true;
        if (filter === "extended")
            return trip.kind === "extended";
        return this.classify(trip) === filter;
    }
    private sortTrips(trips: readonly Trip[]): Trip[] {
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
    private validateAndNormalize(input: TripInput) {
        const name = Text.required(input.name, 120, "Give this trip a name.", "Keep the trip name under 120 characters.", (message: any) => new TripValidationError(message));
        if (input.kind !== "short" && input.kind !== "extended")
            throw new TripValidationError("Choose a valid trip type.");
        if (!Dates.isIsoDate(input.startDate) || !Dates.isIsoDate(input.endDate))
            throw new TripValidationError("Choose valid start and end dates.");
        if ((input.endDate as string) < (input.startDate as string))
            throw new TripValidationError("End date cannot be before the start date.");
        const timeZone = input.timeZone?.trim() || Temporal.systemTimeZone();
        if (!Temporal.isValidTimeZone(timeZone))
            throw new TripValidationError("Choose a valid IANA time zone, such as Asia/Kolkata or Europe/London.");
        return { name, kind: input.kind, startDate: input.startDate as ISODate, endDate: input.endDate as ISODate, timeZone };
    }
}

export class InboxValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "InboxValidationError";
    }
}

export class InboxDestinationHandlers {
    private readonly handlers: Map<InboxDestination, InboxDestinationHandler>;

    constructor(services: InboxDestinationServices) {
        this.handlers = new Map<InboxDestination, InboxDestinationHandler>([
            ["preparation", { label: "Preparation", tripRequired: true, move: (item, _input, trip) => services.preparation.create(trip!.id, { title: item.content }) }],
            ["task", { label: "Task", tripRequired: true, move: (item, _input, trip) => services.tasks.create(trip!.id, { title: item.content }) }],
            ["packing", { label: "Packing", tripRequired: true, move: (item, _input, trip) => services.packing.add(trip!.id, { name: item.content, quantity: 1, acquiredDuringTrip: false }) }],
            ["itinerary", {
                    label: "Itinerary", tripRequired: true, move: (item, input, trip) => {
                        if (!input.startsAtLocal?.trim())
                            throw new InboxValidationError("Add when this event happens.");
                        return services.itinerary.create(trip!.id, { title: item.content, startsAtLocal: input.startsAtLocal });
                    }
                }],
            ["goal", { label: "Goal", tripRequired: true, move: (item, _input, trip) => services.goalsHabits.createGoal(trip!.id, { title: item.content }) }],
            ["habit", { label: "Habit", tripRequired: true, move: (item, input, trip) => services.goalsHabits.createHabit(trip!.id, { title: item.content, cadence: input.cadence ?? "flexible" }) }],
            ["note", { label: "Remember · Note", tripRequired: true, move: (item, _input, trip) => services.remember.createJournalEntry(trip!.id, { type: "note", content: item.content }) }],
            ["person", { label: "Remember · Person", tripRequired: true, move: (item, _input, trip) => services.remember.createEncounter(trip!.id, { name: item.content }) }],
            ["place", { label: "Remember · Place", tripRequired: true, move: (item, _input, trip) => services.remember.createPlaceVisit(trip!.id, { name: item.content }) }],
            ["expense", {
                    label: "Money · Expense", tripRequired: true, move: (item: any, input: any, trip: any) => {
                        if (input.amount === undefined)
                            throw new InboxValidationError("Add the expense amount.");
                        return services.money.createExpense(trip!.id, {
                            amount: input.amount,
                            ...(input.categoryName?.trim() ? { categoryName: input.categoryName } : {}),
                            note: item.content
                        });
                    }
                }],
            ["document", {
                    label: "Document", tripRequired: false, move: (item, input) => services.documents.create({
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
    has(destination: InboxDestination): boolean {
        return this.handlers.has(destination);
    }
    requiresTrip(destination: InboxDestination): boolean {
        return this.require(destination).tripRequired;
    }
    move(destination: InboxDestination, item: InboxItem, input: InboxOrganizeInput, trip?: Trip): unknown | Promise<unknown> {
        return this.require(destination).move(item, input, trip);
    }
    label(destination: InboxDestination): string {
        return this.require(destination).label;
    }
    private require(destination: InboxDestination): InboxDestinationHandler {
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
    async catalog(): Promise<InboxCatalog> {
        const [items, tripCatalog] = await Promise.all([this.repository.list(), this.trips.catalog("all")]);
        return {
            items: [...items].sort((a: any, b: any) => b.createdAt.localeCompare(a.createdAt)),
            trips: tripCatalog.items
        };
    }
    get(id: InboxItemId): Promise<InboxItem | undefined> {
        return this.repository.get(id);
    }
    async capture(contentValue: string): Promise<InboxItem> {
        const timestamp = new Date().toISOString() as ISOInstant;
        const item: any = {
            id: Records.createId("inbox"),
            content: this.validateContent(contentValue),
            createdAt: timestamp,
            updatedAt: timestamp
        };
        await this.repository.save(item);
        return item;
    }
    async update(id: InboxItemId, contentValue: string): Promise<InboxItem> {
        const existing = await this.requireItem(id);
        const item: any = {
            ...existing,
            content: this.validateContent(contentValue),
            updatedAt: new Date().toISOString() as ISOInstant
        };
        await this.repository.save(item);
        return item;
    }
    delete(id: InboxItemId): Promise<void> {
        return this.repository.delete(id);
    }
    async organize(id: InboxItemId, input: InboxOrganizeInput): Promise<void> {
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
    destinationLabel(destination: InboxDestination): string {
        return this.destinations.label(destination);
    }
    private validateContent(value: string): string {
        const content = value.replace(/\r\n?/g, "\n").trim();
        if (!content)
            throw new InboxValidationError("Capture something before adding it.");
        if (content.length > 1200)
            throw new InboxValidationError("Keep an Inbox item under 1,200 characters.");
        return content;
    }
    private async requireItem(id: InboxItemId): Promise<InboxItem> {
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
    async catalog(tripId: TripId, now: Date = new Date()): Promise<MoneyCatalog> {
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
    private async ensureCanonicalSettingsForWrite(tripId: TripId) {
        const existing = await this.settingsRepository.get(tripId);
        if (existing) {
            if (!normalizeTwoDecimalCurrencyCode(existing.currency))
                throw new MoneyValidationError(`This trip uses legacy currency ${existing.currency}. Historical Money is preserved read-only; clear its Money records, then choose a supported two-decimal currency before adding or editing Money.`);
            return { settings: existing, created: false };
        }
        const currency = this.validateCurrency(await this.appSettingsRepository.getDefaultCurrency());
        const timestamp = new Date().toISOString() as ISOInstant;
        return {
            settings: { tripId, currency, createdAt: timestamp, updatedAt: timestamp } as TripMoneySettings,
            created: true
        };
    }
    private hasMoneyData(settings: any, categoryBudgets: readonly CategoryBudget[], expenses: readonly Expense[], payables: readonly Payable[]): boolean {
        return settings?.budgetAmount !== undefined || categoryBudgets.length > 0 || expenses.length > 0 || payables.length > 0;
    }
    async saveSettings(tripId: TripId, input: MoneySettingsInput): Promise<TripMoneySettings> {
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
        const timestamp = new Date().toISOString() as ISOInstant;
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
    async saveCategoryBudget(tripId: TripId, input: CategoryBudgetInput): Promise<CategoryBudget> {
        const categoryName = this.validateCategoryName(input.categoryName);
        const amount = this.validatePositiveAmount(input.amount, "Category budget");
        const [categoryState, settingsState, budgets] = await Promise.all([
            this.prepareCategory(categoryName),
            this.ensureCanonicalSettingsForWrite(tripId),
            this.categoryBudgetRepository.listForTrip(tripId)
        ]);
        const category = categoryState.record;
        const existing = budgets.find((budget: any) => budget.categoryId === category.id);
        const timestamp = new Date().toISOString() as ISOInstant;
        const budget = existing
            ? { ...existing, amount, updatedAt: timestamp }
            : { id: Records.createId<CategoryBudgetId>("category-budget"), tripId, categoryId: category.id, amount, createdAt: timestamp, updatedAt: timestamp };
        await this.settingsRepository.saveCategoryBudget(settingsState.created ? settingsState.settings : undefined, categoryState.created ? category : undefined, budget);
        return budget;
    }
    async deleteCategoryBudget(id: CategoryBudgetId): Promise<void> {
        const budget = await this.categoryBudgetRepository.get(id);
        if (!budget) return;
        await this.categoryBudgetRepository.delete(id);
        await this.cleanupCategoryIfUnused(budget.categoryId);
    }
    async createExpense(tripId: TripId, input: ExpenseInput): Promise<Expense> {
        const trip = await Records.require(this.tripRepository.get(tripId), "Trip not found.");
        const defaultOccurredOn = Temporal.dateInTimeZone(new Date(), trip.timeZone ?? Temporal.systemTimeZone());
        const normalized = this.normalizeExpense(input, defaultOccurredOn);
        const [categoryState, settingsState] = await Promise.all([
            normalized.categoryName ? this.prepareCategory(normalized.categoryName) : Promise.resolve(undefined),
            this.ensureCanonicalSettingsForWrite(tripId)
        ]);
        const category = categoryState?.record;
        const timestamp = new Date().toISOString() as ISOInstant;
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
    async updateExpense(id: ExpenseId, input: ExpenseInput): Promise<Expense> {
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
            updatedAt: new Date().toISOString() as ISOInstant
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
    expense(id: ExpenseId): Promise<Expense | undefined> {
        return this.expenseRepository.get(id);
    }
    async deleteExpense(id: ExpenseId): Promise<void> {
        const expense = await this.expenseRepository.get(id);
        if (!expense)
            return;
        const timestamp = new Date().toISOString() as ISOInstant;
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
    async categoryForExpense(id: ExpenseId): Promise<ExpenseCategory | undefined> {
        const expense = await this.expenseRepository.get(id);
        return expense?.categoryId ? this.categoryRepository.get(expense.categoryId) : undefined;
    }
    async createPayable(tripId: TripId, input: PayableInput): Promise<Payable> {
        const normalized = this.normalizePayable(input);
        const [categoryState, settingsState] = await Promise.all([
            normalized.categoryName ? this.prepareCategory(normalized.categoryName) : Promise.resolve(undefined),
            this.ensureCanonicalSettingsForWrite(tripId)
        ]);
        const category = categoryState?.record;
        const timestamp = new Date().toISOString() as ISOInstant;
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
    async deletePayable(id: PayableId): Promise<void> {
        const payable = await this.payableRepository.get(id);
        if (!payable) return;
        await this.payableRepository.delete(id);
        if (payable.categoryId)
            await this.cleanupCategoryIfUnused(payable.categoryId);
    }
    async setPayablePaid(id: PayableId, paid: boolean, createExpense: boolean = false): Promise<Payable> {
        const existing = await Records.require(this.payableRepository.get(id), "Payment not found.");
        if (!paid && existing.expenseId && await this.expenseRepository.get(existing.expenseId)) {
            throw new MoneyValidationError("This payment is linked to an expense. Remove that expense before marking it unpaid.");
        }
        const settingsState = await this.ensureCanonicalSettingsForWrite(existing.tripId);
        const timestamp = new Date().toISOString() as ISOInstant;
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
    private normalizePayable(input: PayableInput) {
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
    private normalizeExpense(input: ExpenseInput, defaultOccurredOn: string) {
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
    private async categoryUsage(categoryId: ExpenseCategoryId) {
        const category = await Records.require(this.categoryRepository.get(categoryId), "Expense category not found.");
        const [budgets, expenses, payables] = await Promise.all([
            this.categoryBudgetRepository.listForCategory(categoryId),
            this.expenseRepository.listForCategory(categoryId),
            this.payableRepository.listForCategory(categoryId)
        ]);
        return { category, budgetCount: budgets.length, expenseCount: expenses.length, payableCount: payables.length, referenceCount: budgets.length + expenses.length + payables.length };
    }
    async renameCategory(categoryId: ExpenseCategoryId, name: string): Promise<ExpenseCategory> {
        const existing = await Records.require(this.categoryRepository.get(categoryId), "Expense category not found.");
        const normalized = this.validateCategoryName(name);
        const targetKey = Text.key(normalized);
        const collision = (await this.categoryRepository.list()).find((category: any) => category.id !== categoryId && Text.key(category.name) === targetKey);
        if (collision)
            throw new MoneyValidationError(`A category named ${collision.name} already exists.`);
        if (existing.name === normalized)
            return existing;
        const next: any = { ...existing, name: normalized, updatedAt: new Date().toISOString() as ISOInstant };
        await this.categoryRepository.save(next);
        return next;
    }
    async deleteCategory(categoryId: ExpenseCategoryId): Promise<void> {
        const usage = await this.categoryUsage(categoryId);
        if (usage.referenceCount > 0)
            throw new MoneyValidationError(`This category is still used by ${usage.referenceCount} Money record${usage.referenceCount === 1 ? "" : "s"}. Remove or reassign those references first.`);
        await this.categoryRepository.delete(categoryId);
    }
    private async cleanupCategoryIfUnused(categoryId: ExpenseCategoryId | undefined): Promise<void> {
        if (!categoryId) return;
        const [budgets, expenses, payables] = await Promise.all([
            this.categoryBudgetRepository.listForCategory(categoryId),
            this.expenseRepository.listForCategory(categoryId),
            this.payableRepository.listForCategory(categoryId)
        ]);
        if (budgets.length === 0 && expenses.length === 0 && payables.length === 0)
            await this.categoryRepository.delete(categoryId);
    }
    private async prepareCategory(name: string) {
        const index = Reusable.indexByName(await this.categoryRepository.list(), (category: any) => category.name);
        const existing = index.get(Text.key(name));
        if (existing) return { record: existing, created: false };
        const timestamp = new Date().toISOString() as ISOInstant;
        return { record: { id: Records.createId<ExpenseCategoryId>("expense-category"), name, createdAt: timestamp, updatedAt: timestamp }, created: true };
    }
    private validateCategoryName(value: any) {
        return Text.required(value, 80, "Add a category name.", "Keep the category under 80 characters.", (message: any) => new MoneyValidationError(message));
    }
    private validateCurrency(value: any) {
        const normalized = normalizeTwoDecimalCurrencyCode(value);
        if (!normalized)
            throw new MoneyValidationError("Use a supported three-letter currency with two decimal places, such as INR, USD or EUR.");
        return normalized;
    }
    private validatePositiveAmount(value: any, label: string) {
        if (!Number.isFinite(value) || value <= 0 || value > DATA_LIMITS.moneyAmount) {
            throw new MoneyValidationError(`${label} must be greater than zero.`);
        }
        return Math.round(value * 100) / 100;
    }
    private validateNonNegativeAmount(value: any, label: string) {
        if (!Number.isFinite(value) || value < 0 || value > DATA_LIMITS.moneyAmount) {
            throw new MoneyValidationError(`${label} must be zero or greater.`);
        }
        return Math.round(value * 100) / 100;
    }
    private validateDate(value: any) {
        if (!Dates.isIsoDate(value))
            throw new MoneyValidationError("Choose a valid expense date.");
        return value;
    }
    private normalizeOptionalText(value: any, max: number, message: string, collapseWhitespace: boolean = true) {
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
    async catalog(): Promise<ItemLibraryCatalogEntry[]> {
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
    async create(name: string, category?: string): Promise<Item> {
        const normalized = ResourceValidation.requiredName(name, 140, "Add an item name.");
        const normalizedCategory = ItemCategories.normalize(category, (message: any) => new ResourceValidationError(message));
        ResourceValidation.unique((await this.items.list()).map((item: any) => ({ id: item.id, name: item.name })), normalized);
        const timestamp = new Date().toISOString() as ISOInstant;
        const item: any = { id: Records.createId("item"), name: normalized, category: normalizedCategory, createdAt: timestamp, updatedAt: timestamp };
        await this.items.save(item); return item;
    }
    async update(id: ItemId, name: string, category?: string): Promise<Item> {
        const existing = await Records.require(this.items.get(id), "Item not found.");
        const normalized = ResourceValidation.requiredName(name, 140, "Add an item name.");
        const normalizedCategory = ItemCategories.normalize(category, (message: any) => new ResourceValidationError(message));
        ResourceValidation.unique((await this.items.list()).map((item: any) => ({ id: item.id, name: item.name })), normalized, id);
        const item: any = { ...existing, name: normalized, category: normalizedCategory, updatedAt: new Date().toISOString() as ISOInstant };
        await this.items.save(item); return item;
    }
    async delete(id: ItemId): Promise<void> {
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
    async catalog(): Promise<PeopleCatalogEntry[]> {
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
    private normalize(input: PersonInput) {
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
    async create(input: PersonInput): Promise<Person> {
        const normalized = this.normalize(input);
        const timestamp = new Date().toISOString() as ISOInstant;
        const person: any = { id: Records.createId("person"), name: normalized.name, createdAt: timestamp, updatedAt: timestamp };
        for (const key of ["phone", "email", "otherContact", "socialLink", "notes"]) Text.setOptional(person, key, normalized[key]);
        await this.people.save(person); return person;
    }
    async update(id: PersonId, input: PersonInput): Promise<Person> {
        const existing = await Records.require(this.people.get(id), "Person not found.");
        const normalized = this.normalize(input);
        const person: any = { ...existing, name: normalized.name, updatedAt: new Date().toISOString() as ISOInstant };
        for (const key of ["phone", "email", "otherContact", "socialLink", "notes"]) Text.setOptional(person, key, normalized[key]);
        await this.people.save(person); return person;
    }
    async delete(id: PersonId): Promise<void> {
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
    list(): Promise<Document[]> {
        return this.documents.list();
    }
    get(id: DocumentId): Promise<Document | undefined> {
        return this.documents.get(id);
    }
    async catalog(): Promise<DocumentCatalogEntry[]> {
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
                scope: reusable ? ("global" as const) : ("trip" as const),
                ownerTrip: !reusable && document.tripId ? tripById.get(document.tripId) : undefined,
                tripCount: documentUsage?.trips.size ?? 0,
                itineraryCount: documentUsage?.itinerary ?? 0
            };
        }).sort((a: any, b: any) => a.document.title.localeCompare(b.document.title, undefined, { sensitivity: "base" }));
    }
    private normalize(input: DocumentInput) {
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
    private async normalizeLifecycle(input: DocumentInput) {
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
    private sameScope(document: Document, lifecycle: { reusable: boolean; tripId?: string }): boolean {
        if (lifecycle.reusable)
            return document.reusable !== false;
        return document.reusable === false && document.tripId === lifecycle.tripId;
    }
    async create(input: DocumentInput): Promise<Document> {
        const [normalized, lifecycle, existing] = await Promise.all([
            Promise.resolve(this.normalize(input)),
            this.normalizeLifecycle(input),
            this.documents.list()
        ]);
        ResourceValidation.unique(existing.filter((document: any) => this.sameScope(document, lifecycle)).map((document: any) => ({ id: document.id, name: document.title })), normalized.title);
        const timestamp = new Date().toISOString() as ISOInstant;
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
    createTripDocument(tripId: TripId, input: Omit<DocumentInput, "reusable" | "tripId">): Promise<Document> {
        return this.create({ ...input, reusable: false, tripId });
    }
    async update(id: DocumentId, input: DocumentInput): Promise<Document> {
        const existing = await Records.require(this.documents.get(id), "Document not found.");
        const normalized = this.normalize(input);
        const lifecycle: any = { reusable: existing.reusable !== false, ...(existing.reusable === false ? { tripId: existing.tripId } : {}) };
        ResourceValidation.unique((await this.documents.list()).filter((document: any) => this.sameScope(document, lifecycle)).map((document: any) => ({ id: document.id, name: document.title })), normalized.title, id);
        const document: any = { ...existing, title: normalized.title, kind: normalized.kind, reusable: lifecycle.reusable, updatedAt: new Date().toISOString() as ISOInstant };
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
    async resolveForItinerary(tripId: TripId, titles: readonly string[]): Promise<DocumentId[]> {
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
    async delete(id: DocumentId): Promise<void> {
        if ((await this.itinerary.list()).some((event: any) => event.documentIds.includes(id)))
            throw new ResourceValidationError("This document is still linked to an itinerary event. Remove that relationship before deleting the document record.");
        await this.documents.delete(id);
    }
    kindLabel(kind: DocumentKind | string): string {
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
    getDefaultCurrency(): Promise<string> { return this.settings.getDefaultCurrency(); }
    async setDefaultCurrency(value: string): Promise<string> {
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
        private readonly codec: BackupCodec<import("../data").BackupEnvelope>,
    ) {}
    summary(): ReturnType<BackupRepository["summary"]> {
        return this.backupRepository.summary();
    }
    async exportBackup(themePreference: ThemePreference): Promise<import("../data").BackupEnvelope> {
        return {
            format: this.backupRepository.backupContract().format,
            formatVersion: this.backupRepository.backupContract().formatVersion,
            databaseSchemaVersion: this.backupRepository.databaseVersion() as import("../data").BackupEnvelope["databaseSchemaVersion"],
            exportedAt: new Date().toISOString() as ISOInstant,
            settings: { themePreference, defaultCurrency: await this.settings.getDefaultCurrency() },
            data: await this.backupRepository.exportData()
        };
    }
    serializeBackup(themePreference: ThemePreference): Promise<string> {
        return this.exportBackup(themePreference).then((backup) => this.codec.encode(backup));
    }
    parse(text: string): import("../data").BackupEnvelope {
        let value: unknown;
        try { value = this.codec.decode(text); }
        catch { throw new Error("Backup is not valid JSON."); }
        return this.backupRepository.validateBackup(value);
    }
    inspectBackup(text: string): BackupInspection {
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
    async restoreBackup(text: string): Promise<BackupRestoreResult> {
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

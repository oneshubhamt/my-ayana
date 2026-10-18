import type { BackupEnvelope } from "../../data";
import type {
  CategoryBudget,
  Document,
  DocumentKind,
  Encounter,
  Expense,
  ExpenseCategory,
  ExpenseId,
  Habit,
  HabitCadence,
  InboxItem,
  ISODate,
  ISOInstant,
  ItineraryEvent,
  Item,
  JournalEntry,
  JournalEntryType,
  Payable,
  Person,
  PersonId,
  Place,
  PlaceVisit,
  TaskPriority,
  ThemePreference,
  Trip,
  TripId,
  TripItem,
  TripItemState,
  TripMoneySettings,
  TripKind,
} from "../../domain";
import type { GoalView, PreparationView, TaskView } from "../contracts";

export type PreparationRecord = PreparationView;
export type TaskRecord = TaskView;
export type GoalRecord = GoalView;
export type TripFilter = "all" | "active" | "upcoming" | "extended" | "past";
export type TripTemporalStatus = "active" | "upcoming" | "past" | "unscheduled";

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

}

export interface MoneyCategorySummary {
    readonly total: import("../../domain/graph/money").SumTotal;
    readonly category: ExpenseCategory;
    readonly budget?: CategoryBudget;
    readonly actual: number | undefined;
    readonly remaining?: number;
}

export interface MoneyCategoryManagement {
    readonly category: ExpenseCategory;
    readonly budgetCount: number;
    readonly expenseCount: number;
    readonly payableCount: number;
    readonly referenceCount: number;
}

export interface BudgetReport {
    readonly record: import("../../domain/graph/records").RecordOf<"budget">;
    readonly category?: ExpenseCategory;
    readonly total: import("../../domain/graph/money").SumTotal;
    readonly remaining?: import("../../domain/graph/values").CurrencyTotal;
}
export interface MoneyCatalog {
    readonly budgets?: readonly BudgetReport[];
    readonly tripId: TripId;
    readonly settings: TripMoneySettings;
    readonly expenses: MoneyExpenseEntry[];
    readonly payables: MoneyPayableEntry[];
    readonly categories: ExpenseCategory[];
    readonly categorySummaries: MoneyCategorySummary[];
    readonly categoryManagement: MoneyCategoryManagement[];
    readonly uncategorizedActual: number | undefined;
    readonly currencyLocked: boolean;
    readonly summary: {
        readonly total: import("../../domain/graph/money").SumTotal;
        readonly pending: import("../../domain/graph/money").SumTotal;
        readonly today: import("../../domain/graph/money").SumTotal;
        readonly actual: number | undefined;
        readonly allocated: number;
        readonly spentToday: number | undefined;
        readonly payableCount: number;
        readonly payableAmount: number | undefined;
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
    readonly spentToday: number | undefined;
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
        readonly spentToday: number | undefined;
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




export interface BackupInspection {
    readonly backup: BackupEnvelope;
    readonly recordCount: number;
    readonly tripCount: number;
    readonly exportedAt: string;
    readonly defaultCurrency: string;
    readonly themePreference: ThemePreference;
}

export type BackupRestoreResult = Omit<BackupInspection, "backup">;

export interface PreparationInput { readonly title?: string; }
export interface TaskInput {
    readonly dueOnDay?: boolean;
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
export interface ItemInput {
    readonly name?: string;
    readonly category?: string;
    readonly essential?: boolean;
    readonly defaultQuantity?: number | undefined;
}
export interface TripItemUpdateInput {
    readonly bagId?: TripItem["bagId"] | "";
    readonly placeId?: TripItem["placeId"] | "";
    readonly personId?: TripItem["personId"] | "";
    readonly intentIds?: readonly string[];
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
    /** The whole day: only the date of startsAtLocal counts. */
    readonly allDay?: boolean;
    /** Last day, for a plan that spans several days ("YYYY-MM-DD"); empty for one day. */
    readonly endDate?: string;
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
    readonly parentId?: TripId;
    readonly landscape?: import("../../domain").Landscape;
    readonly rates?: Trip["rates"];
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
export interface MoneySettingsInput { readonly expected?: Pick<TripMoneySettings, "revision" | "budgetId" | "budgetRevision">; readonly currency?: string; readonly budgetAmount?: string | number; }
export interface BudgetInput { readonly id?: string; readonly revision?: import("../../domain/graph/clocks").Revision; readonly amount: string | number; readonly currency?: string; readonly categoryName?: string; readonly first?: string; readonly last?: string; }
export interface CategoryBudgetInput { readonly categoryName?: string; readonly amount?: string | number; }
export interface MoneyInput {
    readonly revision?: import("../../domain/graph/clocks").Revision;
    readonly amount?: string | number;
    readonly currency?: string;
    readonly direction?: "in" | "out";
    readonly homeCost?: string | number | null;
    readonly place?: string;
    readonly paymentMethod?: string;
    readonly forId?: string | null;
    readonly people?: readonly string[];
}
export interface ExpenseInput extends MoneyInput {
    readonly notes?: string;
    readonly occurredOn?: string;
    readonly categoryName?: string;
    readonly place?: string;
    readonly note?: string;
    readonly paymentMethod?: string;
}
export interface MoneyEntryInput extends PayableInput { readonly state: "planned" | "done"; readonly occurredOn?: string; }
export interface PayableInput extends MoneyInput {
    readonly dueAtLocal?: string;
    readonly timeZone?: string;
    readonly reminderMinutesBefore?: number | null;
    readonly title?: string;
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

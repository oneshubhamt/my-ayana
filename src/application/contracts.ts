import type {
  CategoryBudget,
  Document,
  Encounter,
  Expense,
  ExpenseCategory,
  Goal,
  Habit,
  HabitCheckIn,
  ItineraryEvent,
  Item,
  JournalEntry,
  Payable,
  Person,
  Place,
  PlaceVisit,
  Preparation,
  Task,
  TripId,
  TripItem,
  TripMoneySettings,
  TripWhereabouts,
} from "../domain";
import type {
  AppSettingsRepository,
  CategoryBudgetRepository,
  DocumentRepository,
  EncounterRepository,
  ExpenseCategoryRepository,
  ExpenseRepository,
  HabitCheckInRepository,
  HabitRepository,
  ItemRepository,
  ItineraryRepository,
  JournalRepository,
  PayableRepository,
  PersonRepository,
  PlaceRepository,
  PlaceVisitRepository,
  TripItemRepository,
  TripMoneySettingsRepository,
  TripWhereaboutsRepository,
  WorkItemRepository,
} from "../data";

export type TripSnapshotProfile = "itinerary" | "travel" | "journey";


export type PreparationView = Omit<Preparation, "kind">;
export type TaskView = Omit<Task, "kind">;
export type GoalView = Omit<Goal, "kind">;

export interface TripSnapshot {
  tripId: TripId;
  preparationTasks: PreparationView[];
  tasks: TaskView[];
  items: Item[];
  tripItems: TripItem[];
  itineraryEvents: ItineraryEvent[];
  goals: GoalView[];
  habits: Habit[];
  habitCheckIns: HabitCheckIn[];
  journalEntries: JournalEntry[];
  encounters: Encounter[];
  people: Person[];
  placeVisits: PlaceVisit[];
  places: Place[];
  documents: Document[];
  moneySettings: TripMoneySettings | undefined;
  /** Where the journey last was, and its landscape if chosen (HERO.md §5). */
  whereabouts: TripWhereabouts | undefined;
  expenseCategories: ExpenseCategory[];
  categoryBudgets: CategoryBudget[];
  expenses: Expense[];
  payables: Payable[];
  defaultCurrency: string;
}

export type TripSnapshotField = Exclude<keyof TripSnapshot, "tripId">;

export interface TripSnapshotRepositories {
  workItems: Pick<WorkItemRepository, "listForTrip">;
  items: Pick<ItemRepository, "list">;
  tripItems: Pick<TripItemRepository, "listForTrip">;
  itinerary: Pick<ItineraryRepository, "listForTrip">;
  habits: Pick<HabitRepository, "listForTrip">;
  habitCheckIns: Pick<HabitCheckInRepository, "listForTrip">;
  journal: Pick<JournalRepository, "listForTrip">;
  encounters: Pick<EncounterRepository, "listForTrip">;
  people: Pick<PersonRepository, "list">;
  placeVisits: Pick<PlaceVisitRepository, "listForTrip">;
  places: Pick<PlaceRepository, "list">;
  documents: Pick<DocumentRepository, "list">;
  moneySettings: Pick<TripMoneySettingsRepository, "get">;
  whereabouts: Pick<TripWhereaboutsRepository, "get">;
  expenseCategories: Pick<ExpenseCategoryRepository, "list">;
  categoryBudgets: Pick<CategoryBudgetRepository, "listForTrip">;
  expenses: Pick<ExpenseRepository, "listForTrip">;
  payables: Pick<PayableRepository, "listForTrip">;
  appSettings: Pick<AppSettingsRepository, "getDefaultCurrency">;
}

/** Screens of the app. Trip pages are one scrolling journey; money and belongings live inside them. */
export type ResolvedRoute =
  | { readonly name: "home"; readonly hash: string }
  | { readonly name: "journeys"; readonly hash: string }
  | { readonly name: "things"; readonly hash: string }
  | { readonly name: "settings"; readonly hash: string }
  | { readonly name: "inbox"; readonly hash: string }
  | { readonly name: "people"; readonly hash: string }
  | { readonly name: "documents"; readonly hash: string }
  | { readonly name: "guide"; readonly hash: string }
  | { readonly name: "trip"; readonly tripId: TripId; readonly hash: string }
  | { readonly name: "trip-section"; readonly tripId: TripId; readonly section: TripSection; readonly hash: string };

/** The quieter layers of a journey. */
export type TripSection = "things" | "journal" | "rhythm" | "people";


export interface StorageStatus {
  readonly databaseOk: boolean;
  readonly persistenceStatus: "unsupported" | "granted" | "not-granted";
}

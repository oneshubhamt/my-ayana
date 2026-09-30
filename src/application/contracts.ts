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
  WorkItemRepository,
} from "../data";

export type TripSnapshotProfile =
  | "plan"
  | "itinerary"
  | "travel"
  | "return"
  | "remember"
  | "remember-content"
  | "money"
  | "today"
  | "journey";

export type TripLifecycle = "plan" | "travel" | "return" | "remember";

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

export type RouteName = ResolvedRoute["name"];

export interface StorageStatus {
  readonly databaseOk: boolean;
  readonly persistenceStatus: "unsupported" | "granted" | "not-granted";
}

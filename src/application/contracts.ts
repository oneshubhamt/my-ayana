import type {
  CategoryBudget,
  Document,
  Encounter,
  Expense,
  ExpenseCategory,
  Goal,
  Habit,
  HabitCheckIn,
  InboxItem,
  ItineraryEvent,
  Item,
  JournalEntry,
  Payable,
  Person,
  Place,
  PlaceVisit,
  Preparation,
  Task,
  Trip,
  TripId,
  TripItem,
  TripMoneySettings,
  WorkItem,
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
  | "today";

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

export type TopLevelRouteName = "trips" | "today" | "inbox" | "more";
export type MoreSection = "items" | "people" | "documents" | "export" | "settings";

export type ResolvedRoute =
  | { readonly kind: "top-level"; readonly name: TopLevelRouteName; readonly hash: string }
  | { readonly kind: "more"; readonly name: "more"; readonly section: MoreSection; readonly hash: string }
  | { readonly kind: "trip"; readonly name: "trip"; readonly tripId: string; readonly lifecycle: TripLifecycle; readonly hash: string }
  | { readonly kind: "trip-money"; readonly name: "money"; readonly tripId: string; readonly hash: string };

export interface StorageStatus {
  readonly databaseOk: boolean;
  readonly persistenceStatus: "unsupported" | "granted" | "not-granted";
}

export type TripLike = Trip;
export type WorkItemLike = WorkItem;
export type InboxItemLike = InboxItem;

import type {
  CategoryBudget,
  Document,
  Encounter,
  Expense,
  ExpenseCategory,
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
  Trip,
  TripItem,
  TripMoneySettings,
  WorkItem,
} from "./records";

export interface PersistedUserRecordMap {
  readonly trips: Trip;
  readonly inboxItems: InboxItem;
  readonly workItems: WorkItem;
  readonly habits: Habit;
  readonly habitCheckIns: HabitCheckIn;
  readonly items: Item;
  readonly tripItems: TripItem;
  readonly people: Person;
  readonly encounters: Encounter;
  readonly itineraryEvents: ItineraryEvent;
  readonly documents: Document;
  readonly journalEntries: JournalEntry;
  readonly places: Place;
  readonly placeVisits: PlaceVisit;
  readonly tripMoneySettings: TripMoneySettings;
  readonly expenseCategories: ExpenseCategory;
  readonly categoryBudgets: CategoryBudget;
  readonly expenses: Expense;
  readonly payables: Payable;
}

export type PersistedUserStoreName = keyof PersistedUserRecordMap;
export type PersistedUserRecord = PersistedUserRecordMap[PersistedUserStoreName];

import type {
  CategoryBudget,
  Correction,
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
  TripWhereabouts,
  WorkItem,
} from "./records";

export interface DomainEntityMap {
  readonly trips: Trip;
  readonly inboxItems: InboxItem;
  readonly corrections: Correction;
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
  readonly tripWhereabouts: TripWhereabouts;
  readonly expenseCategories: ExpenseCategory;
  readonly categoryBudgets: CategoryBudget;
  readonly expenses: Expense;
  readonly payables: Payable;
}

export type DomainEntityName = keyof DomainEntityMap;
export type DomainEntity = DomainEntityMap[DomainEntityName];

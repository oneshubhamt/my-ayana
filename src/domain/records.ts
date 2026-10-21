import type {
  CategoryBudgetId,
  CorrectionId,
  DocumentId,
  EncounterId,
  ExpenseCategoryId,
  ExpenseId,
  HabitCheckInId,
  HabitId,
  InboxItemId,
  ItineraryEventId,
  ItemId,
  JournalEntryId,
  PayableId,
  PersonId,
  PlaceId,
  PlaceVisitId,
  TripId,
  TripItemId,
  WorkItemId,
} from "./ids";
import type {
  CurrencyCode,
  DocumentKind,
  HabitCadence,
  IanaTimeZone,
  ISODate,
  ISOInstant,
  JournalEntryType,
  ReminderMinutesBefore,
  TaskPriority,
  TripItemState,
  TripKind,
} from "./primitives";

/** Screen/service record; graph-backed views carry their read revision for checked edits. */
export interface TimestampedRecord {
  readonly revision?: import("./graph/clocks").Revision;
  readonly createdAt: ISOInstant;
  readonly updatedAt: ISOInstant;
}

export interface Trip extends TimestampedRecord {
  readonly id: TripId;
  readonly name: string;
  readonly kind: TripKind;
  readonly startDate?: ISODate;
  readonly endDate?: ISODate;
  readonly parentId?: TripId;
  readonly landscape?: Landscape;
  readonly rates?: readonly { readonly currency: string; readonly numerator: number; readonly denominator: number }[];
  readonly timeZone: IanaTimeZone;
}

export interface InboxItem extends TimestampedRecord {
  readonly kind?: import("./graph/schema").Kind;
  readonly owner?: string;
  readonly id: InboxItemId;
  readonly content: string;
}

/**
 * A line the + bar read as one kind and you kept as another, kept for *Learn from my corrections*:
 * the next line of its shape reads as you kept it.
 */
export interface Correction {
  readonly id: CorrectionId;
  readonly text: string;
  /** The kind you kept the line as. */
  readonly kind: string;
  /** The kind the bar guessed. */
  readonly guessed: string;
  readonly createdAt: ISOInstant;
}

export interface IntentFacets {
  readonly intent?: import("./graph/temporal-payloads").IntentData;
  readonly cancelled?: boolean;
}

interface WorkItemBase extends TimestampedRecord, IntentFacets {
  readonly id: WorkItemId;
  readonly tripId: TripId;
  readonly title: string;
  readonly completed: boolean;
}

export interface Preparation extends WorkItemBase {
  readonly kind: "preparation";
}

export interface Task extends WorkItemBase {
  readonly arrivalPlace?: string;
  readonly dueOnDay?: boolean;
  readonly kind: "task";
  readonly priority?: TaskPriority;
  readonly dueAt?: ISOInstant;
  readonly note?: string;
}

export interface Goal extends WorkItemBase {
  readonly kind: "goal";
  /** When it was achieved; cleared if it's opened again. */
  readonly completedAt?: ISOInstant;
}

export type WorkItem = Preparation | Task | Goal;

export interface Habit extends TimestampedRecord, IntentFacets {
  readonly timeZone?: IanaTimeZone;
  readonly bounds?: import("./graph/values").DaySpan;
  readonly id: HabitId;
  readonly tripId: TripId;
  readonly title: string;
  readonly cadence: HabitCadence;
}

export interface HabitCheckIn {
  readonly revision?: import("./graph/clocks").Revision;
  readonly quantity?: number;
  readonly nominal?: import("./graph/recurrence").Nominal;
  readonly id: HabitCheckInId;
  readonly tripId: TripId;
  readonly habitId: HabitId;
  readonly date: ISODate;
  readonly createdAt: ISOInstant;
}

export interface Item extends TimestampedRecord {
  readonly aliases?: readonly string[];
  readonly id: ItemId;
  readonly name: string;
  readonly category: string;
  /** Stable identity of the group; category is its display name. */
  readonly groupId?: string;
  readonly groupRevision?: import("./graph/clocks").Revision;
  /** Always brought: new trips start with these items. */
  readonly essential?: boolean;
  /** Quantity used when the item is added to a trip. */
  readonly defaultQuantity?: number;
  /** Its group was guessed and not yet confirmed (shown with a "?"), or none fitted: until you move or confirm it. */
  readonly guessed?: boolean;
}

export interface TripItem extends TimestampedRecord {
  readonly id: TripItemId;
  readonly tripId: TripId;
  readonly itemId: ItemId;
  readonly state: TripItemState;
  readonly quantity: number;
  readonly acquiredDuringTrip: boolean;
  readonly previousState?: Exclude<TripItemState, "lost">;
  readonly bagId?: TripItemId;
  readonly placeId?: PlaceId;
  readonly personId?: PersonId;
  readonly intentIds?: readonly string[];
  /** Display names derived from links. */
  readonly bag?: string;
  readonly location?: string;
  readonly notes?: string;
  /** Not decided yet ("trimmer charger?"): shown softly and left out of progress. */
  readonly maybe?: boolean;
  /** Still to buy, borrow or find before it can be packed. */
  readonly toGet?: boolean;
  /** Place in the written list, once the whole list has been written out; otherwise the order added. */
  readonly position?: number;
}

export interface Person extends TimestampedRecord {
  readonly aliases?: readonly string[];
  readonly id: PersonId;
  readonly name: string;
  readonly phone?: string;
  readonly email?: string;
  readonly otherContact?: string;
  readonly socialLink?: string;
  readonly notes?: string;
}

export interface Encounter extends TimestampedRecord {
  readonly personIds?: readonly PersonId[];
  readonly id: EncounterId;
  readonly tripId: TripId;
  readonly personId: PersonId;
  readonly occurredAt?: ISOInstant;
  readonly place?: string;
  readonly context?: string;
  readonly notes?: string;
  readonly followUpNote?: string;
  /** The plan whose tick recorded this meeting; unticking it takes the meeting back if it's untouched. */
  readonly fromPlanId?: ItineraryEventId;
}

export interface ItineraryEvent extends TimestampedRecord, IntentFacets {
  readonly nominal?: import("./graph/recurrence").Nominal;
  readonly occurrenceDate?: ISODate;
  readonly id: ItineraryEventId;
  readonly tripId: TripId;
  readonly title: string;
  readonly startsAt: ISOInstant;
  readonly personIds: readonly PersonId[];
  readonly documentIds: readonly DocumentId[];
  readonly expenseIds: readonly ExpenseId[];
  readonly completed: boolean;
  readonly location?: string;
  readonly reminderMinutesBefore?: ReminderMinutesBefore;
  readonly notes?: string;
  readonly timeZone?: IanaTimeZone;
  /** Belongs to the whole day rather than a time (stored at local midnight). */
  readonly allDay?: boolean;
  /** The last day of a plan that spans several days ("staying with Meera sat to mon"), inclusive. */
  readonly endDate?: ISODate;
}

interface DocumentBase extends TimestampedRecord {
  readonly id: DocumentId;
  readonly title: string;
  readonly kind: DocumentKind;
  readonly referenceNumber?: string;
  readonly externalUrl?: string;
  readonly notes?: string;
}

export interface ReusableDocument extends DocumentBase {
  readonly reusable: true;
  readonly tripId?: never;
}

export interface TripDocument extends DocumentBase {
  readonly reusable: false;
  readonly tripId: TripId;
}

export type Document = ReusableDocument | TripDocument;

export interface JournalEntry extends TimestampedRecord {
  readonly sessions?: readonly import("./graph/temporal-payloads").WritingSession[];
  readonly mentions?: readonly string[];
  readonly id: JournalEntryId;
  readonly tripId: TripId;
  readonly type: JournalEntryType;
  readonly content: string;
  readonly occurredAt: ISOInstant;
  readonly pinnedToToday?: boolean;
  readonly importantUntil?: ISODate;
}

export interface Place extends TimestampedRecord {
  readonly aliases?: readonly string[];
  readonly id: PlaceId;
  readonly name: string;
}

export interface PlaceVisit extends TimestampedRecord {
  readonly id: PlaceVisitId;
  readonly tripId: TripId;
  readonly placeId: PlaceId;
  readonly occurredAt?: ISOInstant;
  readonly context?: string;
  readonly notes?: string;
}

export interface TripMoneySettings extends TimestampedRecord {
  readonly rates?: readonly { readonly currency: string; readonly numerator: number; readonly denominator: number }[];
  readonly budgetLimit?: import("./graph/values").Amount;
  readonly tripId: TripId;
  readonly currency: CurrencyCode;
  readonly budgetAmount?: number;
  readonly budgetId?: string;
  readonly budgetRevision?: import("./graph/clocks").Revision;
}

/** The landscapes a journey's land can be chosen as, when the automatic one is wrong (HERO.md §10). */
export type Landscape = "green hills" | "meadow" | "alpine" | "palm coast" | "tea terraces" | "boulder hills" | "desert" | "city";

/**
 * A journey's whereabouts (HERO.md §5): where it last was, read from the phone while it was under way,
 * and the landscape its traveller chose, if the automatic one was wrong. One per journey, only once
 * there is something to keep. Named so, because a place (one visited) and a location (where a thing
 * is) already mean other things in Ayana.
 */
export interface TripWhereabouts extends TimestampedRecord {
  readonly tripId: TripId;
  /** The latest position: all four together, or none. */
  readonly latitude?: number;
  readonly longitude?: number;
  /** How far off the phone said it might be, in metres. */
  readonly accuracy?: number;
  /** When the phone gave it. */
  readonly seenAt?: ISOInstant;
  /** The phone's time zone then. */
  readonly timeZone?: IanaTimeZone;
  readonly landscape?: Landscape;
}

export interface ExpenseCategory extends TimestampedRecord {
  readonly id: ExpenseCategoryId;
  readonly name: string;
}

export interface CategoryBudget extends TimestampedRecord {
  readonly limit: import("./graph/values").Amount;
  readonly span?: import("./graph/values").DaySpan;
  readonly id: CategoryBudgetId;
  readonly tripId: TripId;
  readonly categoryId: ExpenseCategoryId;
  readonly amount: number;
}

export interface MoneyFacets {
  readonly forId?: string;
  readonly sum?: import("./graph/values").Amount;
  readonly direction: "in" | "out";
  readonly currency: string;
  readonly homeAmount?: import("./graph/values").Amount;
  readonly dueAt?: import("./graph/time").ClockTime;
  readonly reminder?: import("./graph/time").Reminder;
}

export interface Expense extends TimestampedRecord, MoneyFacets {
  readonly sum: import("./graph/values").Amount;
  readonly id: ExpenseId;
  readonly tripId: TripId;
  readonly amount: number;
  readonly occurredOn: ISODate;
  readonly categoryId?: ExpenseCategoryId;
  readonly place?: string;
  readonly note?: string;
  readonly paymentMethod?: string;
}

export interface Payable extends TimestampedRecord, MoneyFacets {
  readonly occurredOn?: ISODate;
  readonly paymentMethod?: string;
  readonly place?: string;
  readonly id: PayableId;
  readonly tripId: TripId;
  readonly title: string;
  readonly paid: boolean;
  readonly amount?: number;
  readonly categoryId?: ExpenseCategoryId;
  readonly dueDate?: ISODate;
  readonly notes?: string;

}

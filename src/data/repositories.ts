import type {
  CategoryBudget,
  CategoryBudgetId,
  Encounter,
  Expense,
  ExpenseCategory,
  ExpenseCategoryId,
  ExpenseId,
  Goal,
  HabitCheckIn,
  HabitId,
  ItineraryEvent,
  Payable,
  Place,
  PlaceVisit,
  Preparation,
  Task,
  TripId,
  TripMoneySettings,
  WorkItem,
  WorkItemId,
} from "../domain";
import { AppDatabase, type AtomicWrite } from "./database";
import {
  STORES,
  type DatabaseRecordMap,
  type UserStoreName,
} from "./schema";

export class EntityRepository<K extends UserStoreName> {
  constructor(
    protected readonly database: AppDatabase,
    protected readonly store: K,
  ) {}

  list(): Promise<DatabaseRecordMap[K][]> {
    return this.database.getAll(this.store);
  }

  get(id: IDBValidKey): Promise<DatabaseRecordMap[K] | undefined> {
    return this.database.getRecord(this.store, id);
  }

  async save(entity: DatabaseRecordMap[K]): Promise<void> {
    await this.database.putRecord(this.store, entity);
  }

  delete(id: IDBValidKey): Promise<void> {
    return this.database.deleteRecord(this.store, id);
  }
}

export class TripScopedRepository<
  K extends UserStoreName,
> extends EntityRepository<K> {
  listForTrip(tripId: TripId): Promise<DatabaseRecordMap[K][]> {
    return this.database.getAllFromIndex(this.store, "byTripId", tripId);
  }
}

export class TripRepository extends EntityRepository<typeof STORES.trips> {
  constructor(database: AppDatabase) {
    super(database, STORES.trips);
  }
}

export class TripAggregateRepository {
  constructor(private readonly database: AppDatabase) {}

  delete(tripId: TripId): Promise<void> {
    return this.database.deleteTripAggregate(tripId);
  }
}

export class InboxRepository extends EntityRepository<
  typeof STORES.inboxItems
> {
  constructor(database: AppDatabase) {
    super(database, STORES.inboxItems);
  }
}

type WorkItemKind = WorkItem["kind"];
type WorkItemFor<K extends WorkItemKind> = Extract<WorkItem, { kind: K }>;
type LegacyWorkItem<K extends WorkItemKind> = Omit<WorkItemFor<K>, "kind">;

const WORK_ITEM_KINDS: readonly WorkItemKind[] = [
  "preparation",
  "task",
  "goal",
];

export class WorkItemRepository extends TripScopedRepository<
  typeof STORES.workItems
> {
  constructor(database: AppDatabase) {
    super(database, STORES.workItems);
  }

  async listForTripKind<K extends WorkItemKind>(
    tripId: TripId,
    kind: K,
  ): Promise<LegacyWorkItem<K>[]> {
    return (await super.listForTrip(tripId))
      .filter((item): item is WorkItemFor<K> => item.kind === kind)
      .map(stripKind);
  }

  async getKind<K extends WorkItemKind>(
    id: WorkItemId,
    kind: K,
  ): Promise<LegacyWorkItem<K> | undefined> {
    const item = await super.get(id);
    return item?.kind === kind ? stripKind(item as WorkItemFor<K>) : undefined;
  }

  saveKind<K extends WorkItemKind>(
    kind: K,
    entity: LegacyWorkItem<K>,
  ): Promise<void> {
    if (!WORK_ITEM_KINDS.includes(kind)) {
      throw new Error(`Unknown work-item kind: ${kind}`);
    }
    return super.save({ ...entity, kind } as WorkItemFor<K>);
  }
}

function stripKind<K extends WorkItemKind>(
  item: WorkItemFor<K>,
): LegacyWorkItem<K> {
  const { kind: _kind, ...entity } = item;
  return entity as LegacyWorkItem<K>;
}

class TypedWorkItemRepository<K extends WorkItemKind> {
  constructor(
    private readonly repository: WorkItemRepository,
    private readonly kind: K,
  ) {}

  listForTrip(tripId: TripId): Promise<LegacyWorkItem<K>[]> {
    return this.repository.listForTripKind(tripId, this.kind);
  }

  get(id: WorkItemId): Promise<LegacyWorkItem<K> | undefined> {
    return this.repository.getKind(id, this.kind);
  }

  save(entity: LegacyWorkItem<K>): Promise<void> {
    return this.repository.saveKind(this.kind, entity);
  }

  async delete(id: WorkItemId): Promise<void> {
    if (await this.repository.getKind(id, this.kind)) {
      await this.repository.delete(id);
    }
  }
}

export class PreparationRepository extends TypedWorkItemRepository<"preparation"> {
  constructor(repository: WorkItemRepository) {
    super(repository, "preparation");
  }
}

export class TaskRepository extends TypedWorkItemRepository<"task"> {
  constructor(repository: WorkItemRepository) {
    super(repository, "task");
  }
}

export class GoalRepository extends TypedWorkItemRepository<"goal"> {
  constructor(repository: WorkItemRepository) {
    super(repository, "goal");
  }
}

export class HabitRepository extends TripScopedRepository<typeof STORES.habits> {
  constructor(database: AppDatabase) {
    super(database, STORES.habits);
  }

  deleteWithCheckIns(id: HabitId, checkIns: readonly HabitCheckIn[]): Promise<void> {
    return this.database.writeAtomically([
      ...checkIns.map(
        (checkIn): AtomicWrite => ({
          kind: "delete",
          storeName: STORES.habitCheckIns,
          key: checkIn.id,
        }),
      ),
      { kind: "delete", storeName: STORES.habits, key: id },
    ]);
  }
}

export class HabitCheckInRepository extends TripScopedRepository<
  typeof STORES.habitCheckIns
> {
  constructor(database: AppDatabase) {
    super(database, STORES.habitCheckIns);
  }

  listForHabit(habitId: HabitId): Promise<HabitCheckIn[]> {
    return this.database.getAllFromIndex(
      STORES.habitCheckIns,
      "byHabitId",
      habitId,
    );
  }
}

export class ItemRepository extends EntityRepository<typeof STORES.items> {
  constructor(database: AppDatabase) {
    super(database, STORES.items);
  }
}

export class TripItemRepository extends TripScopedRepository<
  typeof STORES.tripItems
> {
  constructor(database: AppDatabase) {
    super(database, STORES.tripItems);
  }
}

export class PersonRepository extends EntityRepository<typeof STORES.people> {
  constructor(database: AppDatabase) {
    super(database, STORES.people);
  }
}

export class EncounterRepository extends TripScopedRepository<
  typeof STORES.encounters
> {
  constructor(database: AppDatabase) {
    super(database, STORES.encounters);
  }

  saveWithNewPerson(
    person: DatabaseRecordMap[typeof STORES.people],
    encounter: Encounter,
  ): Promise<void> {
    return this.database.writeAtomically([
      { kind: "put", storeName: STORES.people, record: person },
      { kind: "put", storeName: STORES.encounters, record: encounter },
    ]);
  }
}

export class PlaceRepository extends EntityRepository<typeof STORES.places> {
  constructor(database: AppDatabase) {
    super(database, STORES.places);
  }
}

export class PlaceVisitRepository extends TripScopedRepository<
  typeof STORES.placeVisits
> {
  constructor(database: AppDatabase) {
    super(database, STORES.placeVisits);
  }

  saveWithLifecycle(
    visit: PlaceVisit,
    newPlace?: Place,
    oldPlaceId?: Place["id"],
  ): Promise<void> {
    return this.database.savePlaceVisitLifecycle(visit, newPlace, oldPlaceId);
  }

  deleteWithLifecycle(visit: PlaceVisit): Promise<void> {
    return this.database.deletePlaceVisitLifecycle(visit);
  }
}

export class JournalRepository extends TripScopedRepository<
  typeof STORES.journalEntries
> {
  constructor(database: AppDatabase) {
    super(database, STORES.journalEntries);
  }
}

export class DocumentRepository extends EntityRepository<
  typeof STORES.documents
> {
  constructor(database: AppDatabase) {
    super(database, STORES.documents);
  }
}

export class ItineraryRepository extends TripScopedRepository<
  typeof STORES.itineraryEvents
> {
  constructor(database: AppDatabase) {
    super(database, STORES.itineraryEvents);
  }
}

type MoneyRecordStore =
  | typeof STORES.expenses
  | typeof STORES.categoryBudgets
  | typeof STORES.payables;
type MoneyRecord = Expense | CategoryBudget | Payable;

export class TripMoneySettingsRepository {
  constructor(private readonly database: AppDatabase) {}

  get(tripId: TripId): Promise<TripMoneySettings | undefined> {
    return this.database.getRecord(STORES.tripMoneySettings, tripId);
  }

  async save(settings: TripMoneySettings): Promise<void> {
    await this.database.putRecord(STORES.tripMoneySettings, settings);
  }

  private commitMoneyRecord(
    storeName: MoneyRecordStore,
    record: MoneyRecord,
    settings?: TripMoneySettings,
    category?: ExpenseCategory,
  ): Promise<void> {
    const operations: AtomicWrite[] = [];
    if (settings) {
      operations.push({
        kind: "put",
        storeName: STORES.tripMoneySettings,
        record: settings,
      });
    }
    if (category) {
      operations.push({
        kind: "put",
        storeName: STORES.expenseCategories,
        record: category,
      });
    }
    operations.push({ kind: "put", storeName, record });
    return this.database.writeAtomically(operations);
  }

  saveExpense(
    settings: TripMoneySettings | undefined,
    category: ExpenseCategory | undefined,
    expense: Expense,
  ): Promise<void> {
    return this.commitMoneyRecord(STORES.expenses, expense, settings, category);
  }

  saveCategoryBudget(
    settings: TripMoneySettings | undefined,
    category: ExpenseCategory | undefined,
    budget: CategoryBudget,
  ): Promise<void> {
    return this.commitMoneyRecord(
      STORES.categoryBudgets,
      budget,
      settings,
      category,
    );
  }

  savePayable(
    settings: TripMoneySettings | undefined,
    category: ExpenseCategory | undefined,
    payable: Payable,
  ): Promise<void> {
    return this.commitMoneyRecord(STORES.payables, payable, settings, category);
  }

  savePaidExpense(
    settings: TripMoneySettings | undefined,
    payable: Payable,
    expense: Expense,
  ): Promise<void> {
    const operations: AtomicWrite[] = [];
    if (settings) {
      operations.push({
        kind: "put",
        storeName: STORES.tripMoneySettings,
        record: settings,
      });
    }
    operations.push(
      { kind: "put", storeName: STORES.payables, record: payable },
      { kind: "put", storeName: STORES.expenses, record: expense },
    );
    return this.database.writeAtomically(operations);
  }
}

export class ExpenseCategoryRepository extends EntityRepository<
  typeof STORES.expenseCategories
> {
  constructor(database: AppDatabase) {
    super(database, STORES.expenseCategories);
  }
}

export class CategoryBudgetRepository extends TripScopedRepository<
  typeof STORES.categoryBudgets
> {
  constructor(database: AppDatabase) {
    super(database, STORES.categoryBudgets);
  }

  listForCategory(categoryId: ExpenseCategoryId): Promise<CategoryBudget[]> {
    return this.database.getAllFromIndex(
      STORES.categoryBudgets,
      "byCategoryId",
      categoryId,
    );
  }
}

export class ExpenseRepository extends TripScopedRepository<
  typeof STORES.expenses
> {
  constructor(database: AppDatabase) {
    super(database, STORES.expenses);
  }

  listForCategory(categoryId: ExpenseCategoryId): Promise<Expense[]> {
    return this.database.getAllFromIndex(
      STORES.expenses,
      "byCategoryId",
      categoryId,
    );
  }

  deleteWithReferenceUpdates(
    id: ExpenseId,
    itineraryEvents: readonly ItineraryEvent[],
    payables: readonly Payable[],
  ): Promise<void> {
    return this.database.writeAtomically([
      { kind: "delete", storeName: STORES.expenses, key: id },
      ...itineraryEvents.map(
        (event): AtomicWrite => ({
          kind: "put",
          storeName: STORES.itineraryEvents,
          record: event,
        }),
      ),
      ...payables.map(
        (payable): AtomicWrite => ({
          kind: "put",
          storeName: STORES.payables,
          record: payable,
        }),
      ),
    ]);
  }
}

export class PayableRepository extends TripScopedRepository<
  typeof STORES.payables
> {
  constructor(database: AppDatabase) {
    super(database, STORES.payables);
  }

  listForCategory(categoryId: ExpenseCategoryId): Promise<Payable[]> {
    return this.database.getAllFromIndex(
      STORES.payables,
      "byCategoryId",
      categoryId,
    );
  }

  savePaidWithExpense(payable: Payable, expense: Expense): Promise<void> {
    return this.database.writeAtomically([
      { kind: "put", storeName: STORES.expenses, record: expense },
      { kind: "put", storeName: STORES.payables, record: payable },
    ]);
  }
}

export const DEFAULT_CURRENCY_KEY = "settings.defaultCurrency";

export class AppSettingsRepository {
  constructor(private readonly database: AppDatabase) {}

  async getDefaultCurrency(): Promise<string> {
    const value = await this.database.getMeta(DEFAULT_CURRENCY_KEY);
    return typeof value === "string" && /^[A-Z]{3}$/.test(value)
      ? value
      : "INR";
  }

  setDefaultCurrency(currency: string): Promise<void> {
    return this.database.setMeta(DEFAULT_CURRENCY_KEY, currency);
  }
}

export class StorageInfoRepository {
  constructor(private readonly database: AppDatabase) {}

  healthCheck(): Promise<boolean> {
    return this.database.healthCheck();
  }
}

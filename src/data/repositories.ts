import { TrailRepository } from "./trails";
import { isLive } from "../domain/graph/persistence";
import { libraryName } from "./library-model";
import type { UUID } from "../domain/graph/identity";
import type { PortableSettings, SettingKey } from "../domain/graph/settings";
import type {
  CategoryBudget,
  DomainEntityMap,
  Document,
  Encounter,
  Expense,
  ExpenseCategory,
  ExpenseCategoryId,
  ExpenseId,
  HabitCheckIn,
  HabitId,
  ItineraryEvent,
  Payable,
  Place,
  PlaceVisit,
  TripId,
  TripMoneySettings,
  StorageHealthProvider,
  Item,
  TripItem,
  TripItemId,
  WorkItem,
  WorkItemId,
} from "../domain";
import { AppDatabase, type AtomicWrite } from "./database";
import { PersistedRecordAdapters } from "./records";
import { GraphRepository } from "./graph-store";
import { STORAGE } from "../domain/storage";
import type { ThemePreference } from "../domain";
import {
  STORES,
  type DatabaseRecordMap,
  type UserStoreName,
} from "./schema";

class EntityRepository<K extends UserStoreName> {
  constructor(
    protected readonly database: AppDatabase,
    protected readonly store: K,
  ) {}

  async list(): Promise<DomainEntityMap[K][]> {
    return PersistedRecordAdapters.listToDomain(
      this.store,
      await this.database.getAll(this.store),
    );
  }

  async get(id: IDBValidKey): Promise<DomainEntityMap[K] | undefined> {
    const record = await this.database.getRecord(this.store, id);
    return record === undefined
      ? undefined
      : PersistedRecordAdapters.toDomain(this.store, record);
  }

  async save(entity: DomainEntityMap[K]): Promise<void> {
    await this.database.putRecord(
      this.store,
      PersistedRecordAdapters.toPersisted(this.store, entity) as DatabaseRecordMap[K],
    );
  }

  async restoreEntity(entity: DomainEntityMap[K]): Promise<void> {
    if (!("id" in entity)) throw new Error("This record has no identity.");
    const snapshot = await this.database.graph.snapshot(), current = snapshot.records.find((row) => row.id === String(entity.id));
    if (!current || isLive(current)) { await this.save(entity); return; }
    const event = [...snapshot.events].reverse().find((event) => event.records.some((delta) => delta.after.id === String(entity.id) && JSON.stringify(delta.after) === JSON.stringify(current) && delta.before && isLive(delta.before) && JSON.stringify(delta.before.revision) === JSON.stringify("revision" in entity ? entity.revision : undefined)));
    if (!event) throw new Error("This removed record changed; its undo is no longer available.");
    await this.database.graph.undo(event.id);
  }

  delete(id: IDBValidKey): Promise<void> {
    return this.database.deleteRecord(this.store, id);
  }
}

class TripScopedRepository<
  K extends UserStoreName,
> extends EntityRepository<K> {
  async listForTrip(tripId: TripId): Promise<DomainEntityMap[K][]> {
    return PersistedRecordAdapters.listToDomain(
      this.store,
      await this.database.getAllFromIndex(this.store, "byTripId", tripId),
    );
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
type WorkItemWithoutKind<K extends WorkItemKind> = Omit<WorkItemFor<K>, "kind">;

const WORK_ITEM_KINDS: readonly WorkItemKind[] = [
  "preparation",
  "task",
  "goal",
];

/** Your corrections of the + bar, for *Learn from my corrections*: forgotten all at once, or one by one. */
export class CorrectionRepository extends EntityRepository<
  typeof STORES.corrections
> {
  constructor(database: AppDatabase) {
    super(database, STORES.corrections);
  }

  /** Several corrections kept or let go together: all or none. */
  replace(save: readonly DomainEntityMap["corrections"][], remove: readonly IDBValidKey[]): Promise<void> {
    return this.database.writeAtomically([
      ...save.map((correction) => persistedPut(STORES.corrections, correction)),
      ...remove.map((key): AtomicWrite => ({ kind: "delete", storeName: STORES.corrections, key })),
    ]);
  }
}

export class WorkItemRepository extends TripScopedRepository<
  typeof STORES.workItems
> {
  constructor(database: AppDatabase) {
    super(database, STORES.workItems);
  }

  async listForTripKind<K extends WorkItemKind>(
    tripId: TripId,
    kind: K,
  ): Promise<WorkItemWithoutKind<K>[]> {
    return (await super.listForTrip(tripId))
      .filter((item): item is WorkItemFor<K> => item.kind === kind)
      .map(stripKind);
  }

  async getKind<K extends WorkItemKind>(
    id: WorkItemId,
    kind: K,
  ): Promise<WorkItemWithoutKind<K> | undefined> {
    const item = await super.get(id);
    return item?.kind === kind ? stripKind(item as WorkItemFor<K>) : undefined;
  }

  saveKind<K extends WorkItemKind>(
    kind: K,
    entity: WorkItemWithoutKind<K>,
  ): Promise<void> {
    if (!WORK_ITEM_KINDS.includes(kind)) {
      throw new Error(`Unknown work-item kind: ${kind}`);
    }
    return super.save({ ...entity, kind } as WorkItemFor<K>);
  }
}

function stripKind<K extends WorkItemKind>(
  item: WorkItemFor<K>,
): WorkItemWithoutKind<K> {
  const { kind: _kind, ...entity } = item;
  return entity as WorkItemWithoutKind<K>;
}

class TypedWorkItemRepository<K extends WorkItemKind> {
  constructor(
    private readonly repository: WorkItemRepository,
    private readonly kind: K,
  ) {}

  listForTrip(tripId: TripId): Promise<WorkItemWithoutKind<K>[]> {
    return this.repository.listForTripKind(tripId, this.kind);
  }

  get(id: WorkItemId): Promise<WorkItemWithoutKind<K> | undefined> {
    return this.repository.getKind(id, this.kind);
  }

  save(entity: WorkItemWithoutKind<K>): Promise<void> {
    return this.repository.saveKind(this.kind, entity);
  }

  restore(entity: WorkItemWithoutKind<K>): Promise<void> { return this.repository.restoreEntity({ ...entity, kind: this.kind } as WorkItemFor<K>); }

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

  async listForHabit(habitId: HabitId): Promise<HabitCheckIn[]> {
    return PersistedRecordAdapters.listToDomain(
      STORES.habitCheckIns,
      await this.database.getAllFromIndex(
        STORES.habitCheckIns,
        "byHabitId",
        habitId,
      ),
    );
  }
}

export class ItemRepository extends EntityRepository<typeof STORES.items> {
  constructor(database: AppDatabase) { super(database, STORES.items); }
  async saveMany(items: readonly Item[]): Promise<UUID | undefined> {
    if (!items.length) return undefined;
    return (await this.database.commitCollections(items.map((item) => persistedPut(STORES.items, item)))).event?.id;
  }
  async undo(event: UUID): Promise<void> { await this.database.graph.undo(event); }
  async renameGroup(from: string, to: string): Promise<{ group: string; moved: number }> {
    let result = { group: to, moved: 0 };
    await this.database.graph.editFeatures((snapshot) => {
      const live = snapshot.records.filter(isLive), groups = live.filter((record) => record.kind === "group");
      const source = groups.find((record) => libraryName(record.data.name) === libraryName(from));
      const target = groups.find((record) => libraryName(record.data.name) === libraryName(to));
      if (!source) return { writes: [] };
      const incoming = snapshot.links.filter((link) => !link.deleted && link.to === source.id);
      result = { group: target?.data.name ?? to, moved: incoming.filter((link) => live.some((record) => record.id === link.from && record.kind === "thing")).length };
      if (target && target.id !== source.id) {
        const changed = new Set([source.id, ...incoming.map((link) => link.from)]);
        return { action: { expect: live.filter((record) => changed.has(record.id)).map((record) => ({ id: record.id, revision: record.revision })), remove: [source.id],
          putLinks: incoming.map((link) => ({ from: link.from, role: link.role, to: target.id, ...(link.suggested ? { suggested: true } : {}) })) }, writes: [] };
      }
      return { action: { expect: [{ id: source.id, revision: source.revision }], put: [{ id: source.id, kind: "group", inbox: source.inbox, data: { name: to } }] }, writes: [] };
    });
    return result;
  }
}

export class TripItemRepository extends TripScopedRepository<
  typeof STORES.tripItems
> {
  constructor(database: AppDatabase) {
    super(database, STORES.tripItems);
  }

  async relationshipChoices(tripId: TripId) {
    const [items, carried, places, people, intents] = await Promise.all([this.database.getAll(STORES.items), this.listForTrip(tripId), this.database.getAll(STORES.places), this.database.getAll(STORES.people), this.database.graph.byKind("intent")]);
    return { bags: carried.map((row) => ({ id: row.id, name: items.find((item) => item.id === row.itemId)?.name ?? "Thing" })), places, people,
      intents: intents.flatMap((row) => row.kind === "intent" && (!row.owner || row.owner === String(tripId)) ? [{ id: row.id, name: row.data.name }] : []) };
  }
  async remove(id: TripItemId): Promise<UUID | undefined> {
    return (await this.database.commitCollections([{ kind: "delete", storeName: STORES.tripItems, key: id }])).event?.id;
  }
  async undo(id: UUID): Promise<void> { await this.database.graph.undo(id); }

  /** Saves new permanent items and trip items together: all or nothing. */
  /** Library items and trip items written together, with trip items removed, in one transaction. */
  saveBatch(items: readonly Item[], tripItems: readonly TripItem[], removedTripItemIds: readonly TripItemId[] = []): Promise<void> {
    if (items.length === 0 && tripItems.length === 0 && removedTripItemIds.length === 0) return Promise.resolve();
    return this.database.writeAtomically([
      ...items.map((item) => persistedPut(STORES.items, item)),
      ...tripItems.map((tripItem) => persistedPut(STORES.tripItems, tripItem)),
      ...removedTripItemIds.map((key): AtomicWrite => ({ kind: "delete", storeName: STORES.tripItems, key })),
    ]);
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
    person: DomainEntityMap[typeof STORES.people],
    encounter: Encounter,
  ): Promise<void> {
    return this.database.writeAtomically([
      persistedPut(STORES.people, person),
      persistedPut(STORES.encounters, encounter),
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
  ): Promise<void> {
    return this.database.savePlaceVisitLifecycle(
      PersistedRecordAdapters.toPersisted(STORES.placeVisits, visit),
      newPlace === undefined
        ? undefined
        : PersistedRecordAdapters.toPersisted(STORES.places, newPlace),
    );
  }

  deleteWithLifecycle(visit: PlaceVisit): Promise<void> {
    return this.database.deletePlaceVisitLifecycle(
      PersistedRecordAdapters.toPersisted(STORES.placeVisits, visit),
    );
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
  saveWithDocuments(event: ItineraryEvent, documents: readonly Document[]): Promise<void> {
    return this.database.writeAtomically([
      ...documents.map((document) => persistedPut(STORES.documents, document)),
      persistedPut(STORES.itineraryEvents, event),
    ]);
  }
}

type MoneyRecordStore =
  | typeof STORES.expenses
  | typeof STORES.categoryBudgets
  | typeof STORES.payables;
type MoneyRecord = Expense | CategoryBudget | Payable;

function persistedPut<K extends UserStoreName>(
  storeName: K,
  record: DomainEntityMap[K],
): AtomicWrite {
  return {
    kind: "put",
    storeName,
    record: PersistedRecordAdapters.toPersisted(storeName, record),
  };
}

/** Each journey's whereabouts (HERO.md §5): its latest position and its landscape, if chosen. */
export class TripWhereaboutsRepository {
  constructor(private readonly database: AppDatabase) {}
  get(id: TripId) { return this.database.getRecord(STORES.tripWhereabouts, id); }
  list() { return this.database.getAll(STORES.tripWhereabouts); }

  append(point: import("../domain/graph/trail").TrailPoint, tripId: TripId, zone: string): Promise<boolean> {
    return new TrailRepository(this.database).append(tripId, point, zone);
  }
  points(tripId: TripId) { return new TrailRepository(this.database).points(tripId); }
  forget(tripId?: TripId) { return new TrailRepository(this.database).forget(tripId); }
  async landscape(tripId: TripId, landscape: import("../domain").Landscape | undefined): Promise<void> {
    await this.database.graph.editFeatures((snapshot) => {
      const journey = snapshot.records.find((row) => isLive(row) && row.kind === "journey" && row.id === String(tripId));
      if (!journey || !isLive(journey) || journey.kind !== "journey") return { writes: [] };
      return { writes: [], action: { expect: [{ id: journey.id, revision: journey.revision }], put: [{ id: journey.id, kind: "journey", inbox: journey.inbox, data: { ...journey.data, landscape } }] } };
    });
  }
}

export class TripMoneySettingsRepository {
  constructor(private readonly database: AppDatabase) {}

  async get(tripId: TripId): Promise<TripMoneySettings | undefined> {
    const record = await this.database.getRecord(STORES.tripMoneySettings, tripId);
    return record === undefined
      ? undefined
      : PersistedRecordAdapters.toDomain(STORES.tripMoneySettings, record);
  }

  async save(settings: TripMoneySettings): Promise<void> {
    await this.database.putRecord(
      STORES.tripMoneySettings,
      PersistedRecordAdapters.toPersisted(STORES.tripMoneySettings, settings),
    );
  }

  private commitMoneyRecord(
    storeName: MoneyRecordStore,
    record: MoneyRecord,
    settings?: TripMoneySettings,
    category?: ExpenseCategory,
  ): Promise<void> {
    const operations: AtomicWrite[] = [];
    if (settings) {
      operations.push(persistedPut(STORES.tripMoneySettings, settings));
    }
    if (category) {
      operations.push(persistedPut(STORES.expenseCategories, category));
    }
    operations.push(persistedPut(storeName, record as DomainEntityMap[MoneyRecordStore]));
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
      operations.push(persistedPut(STORES.tripMoneySettings, settings));
    }
    operations.push(
      persistedPut(STORES.payables, payable),
      persistedPut(STORES.expenses, expense),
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

  async listForCategory(categoryId: ExpenseCategoryId): Promise<CategoryBudget[]> {
    return PersistedRecordAdapters.listToDomain(
      STORES.categoryBudgets,
      await this.database.getAllFromIndex(
        STORES.categoryBudgets,
        "byCategoryId",
        categoryId,
      ),
    );
  }
}

export class ExpenseRepository extends TripScopedRepository<
  typeof STORES.expenses
> {
  constructor(database: AppDatabase) {
    super(database, STORES.expenses);
  }

  async listForCategory(categoryId: ExpenseCategoryId): Promise<Expense[]> {
    return PersistedRecordAdapters.listToDomain(
      STORES.expenses,
      await this.database.getAllFromIndex(
        STORES.expenses,
        "byCategoryId",
        categoryId,
      ),
    );
  }

  /** Spending put back as it was, with its category if that went with it, and its links to plans and payments. */
  restoreWithReferences(
    expense: Expense,
    category: ExpenseCategory | undefined,
    itineraryEvents: readonly ItineraryEvent[],
    payables: readonly Payable[],
  ): Promise<void> {
    return this.database.restoreCollections([
      ...(category ? [persistedPut(STORES.expenseCategories, category)] : []),
      persistedPut(STORES.expenses, expense),
      ...itineraryEvents.map((event): AtomicWrite => persistedPut(STORES.itineraryEvents, event)),
      ...payables.map((payable): AtomicWrite => persistedPut(STORES.payables, payable)),
    ]);
  }

  deleteWithReferenceUpdates(
    id: ExpenseId,
    itineraryEvents: readonly ItineraryEvent[],
    payables: readonly Payable[],
  ): Promise<void> {
    return this.database.writeAtomically([
      { kind: "delete", storeName: STORES.expenses, key: id },
      ...itineraryEvents.map(
        (event): AtomicWrite => (persistedPut(STORES.itineraryEvents, event)),
      ),
      ...payables.map(
        (payable): AtomicWrite => (persistedPut(STORES.payables, payable)),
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

  async listForCategory(categoryId: ExpenseCategoryId): Promise<Payable[]> {
    return PersistedRecordAdapters.listToDomain(
      STORES.payables,
      await this.database.getAllFromIndex(
        STORES.payables,
        "byCategoryId",
        categoryId,
      ),
    );
  }

  /** Money to pay put back as it was, with its category if that went with it. */
  restore(payable: Payable, category: ExpenseCategory | undefined): Promise<void> {
    return this.database.restoreCollections([
      ...(category ? [persistedPut(STORES.expenseCategories, category)] : []),
      persistedPut(STORES.payables, payable),
    ]);
  }

  savePaidWithExpense(payable: Payable, expense: Expense): Promise<void> {
    return this.database.writeAtomically([
      persistedPut(STORES.expenses, expense),
      persistedPut(STORES.payables, payable),
    ]);
  }
}

export class AppSettingsRepository {
  private readonly graph: GraphRepository;
  private lastExport: string | null = null;
  constructor(private readonly database: AppDatabase) { this.graph = new GraphRepository(database); }

  preferences(): Promise<PortableSettings> { return this.graph.preferences(); }
  getPreference<K extends SettingKey>(key: K): Promise<PortableSettings[K]> { return this.graph.getSetting(key); }
  setPreference<K extends SettingKey>(key: K, value: PortableSettings[K]): Promise<void> { return this.graph.setSetting(key, value); }

  async getDefaultCurrency(): Promise<string> {
    return this.graph.getSetting("defaultCurrency");
  }

  setDefaultCurrency(currency: string): Promise<void> {
    return this.graph.setSetting("defaultCurrency", currency);
  }

  async getTheme(): Promise<ThemePreference> { return await this.graph.getSetting("theme") as ThemePreference; }
  setTheme(value: ThemePreference): Promise<void> { return this.graph.setSetting("theme", value); }
  onChange(listener: () => void): () => void {
    return this.database.onChange((stores) => { if (stores === "all" || stores.includes(STORAGE.graph.settings)) listener(); });
  }

  async getLastExportedAt(): Promise<string | undefined> {
    let value: string | null = this.lastExport;
    try { if (typeof window !== "undefined") value = localStorage.getItem(STORAGE.local.lastExport) ?? value; } catch { /* unavailable in this host */ }
    return typeof value === "string" && Number.isFinite(Date.parse(value)) ? value : undefined;
  }

  setLastExportedAt(instant: string): Promise<void> {
    this.lastExport = instant;
    try { if (typeof window !== "undefined") localStorage.setItem(STORAGE.local.lastExport, instant); } catch { /* device-only hint */ }
    return Promise.resolve();
  }
}

export class StorageInfoRepository implements StorageHealthProvider {
  constructor(private readonly database: AppDatabase) {}

  healthCheck(): Promise<boolean> {
    return this.database.healthCheck();
  }
}

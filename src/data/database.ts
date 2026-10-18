import { checkMomentIdentity } from "../domain/graph/moments";
import { GraphRepository } from "./graph-store";
import { isLibraryCollection, libraryAction, type LibraryWrite } from "./library-model";
import { detachGraphAction } from "../domain/graph/actions";
import { isLive } from "../domain/graph/persistence";
import { MONEY_FEATURES, unusedCategories } from "./library-integrity";
import { FEATURE_REFERENCE_STORES, guardFeatureWrites } from "./feature-guards";
import { changeDependencies } from "../domain/graph/changes";
import type { ChangeEvent } from "../domain/graph/persistence";
import type { TripId } from "../domain";
import { STORAGE } from "../domain/storage";
import type { PersistedUserRecordMap } from "./records";
import {
  DATABASE_NAME,
  DATABASE_VERSION,
  STORES,
  ensureCurrentSchema,
  type DatabaseRecordMap,
  type AppMetaRecord,
  type StoreName,
  USER_STORES,
} from "./schema";

export type AtomicWrite =
  | {
      readonly kind: "put";
      readonly storeName: StoreName;
      readonly record: DatabaseRecordMap[StoreName];
    }
  | {
      readonly kind: "delete";
      readonly storeName: StoreName;
      readonly key: IDBValidKey;
    };

function transactionCompletion(
  transaction: IDBTransaction,
  failureMessage: string,
  abortMessage: string,
): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error ?? new Error(failureMessage));
    transaction.onabort = () =>
      reject(transaction.error ?? new Error(abortMessage));
  });
}

async function abortTransactionAndDrain(
  transaction: IDBTransaction,
  completed: Promise<void>,
): Promise<void> {
  try {
    transaction.abort();
  } catch {
    // IndexedDB may already have completed or aborted.
  }
  try {
    await completed;
  } catch {
    // Drain the aborted transaction before rethrowing the original error.
  }
}

/** Freezes a record read from storage, so shared cached copies can never be changed in place. */
function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const inner of Object.values(value as Record<string, unknown>)) deepFreeze(inner);
  }
  return value;
}

const CACHE_CHANNEL = STORAGE.channel;

export class AppDatabase {
  public db: IDBDatabase | null = null;
  private graphRepository?: GraphRepository;
  get graph(): GraphRepository { return this.graphRepository ??= new GraphRepository(this); }
  /**
   * Reads are remembered until a write touches their store, so a screen that
   * refreshes after one change reads only what changed. Other tabs are told
   * about every write, so their memory never goes stale.
   */
  private readonly reads = new Map<string, Promise<unknown>>();
  /** Counts writes (here or in another tab), so "has anything changed since…" is one comparison. */
  private changes = 0;
  get generation(): number {
    this.listenForOtherTabs();
    return this.changes;
  }
  private channel: BroadcastChannel | null | undefined;
  private readonly listeners = new Set<(stores: readonly string[] | "all", dependencies?: readonly string[]) => void>();
  onChange(listener: (stores: readonly string[] | "all", dependencies?: readonly string[]) => void): () => void {
    this.listenForOtherTabs();
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  /** Publish only after commit, with the changed graph identities and query ranges. */
  graphCommitted(event?: ChangeEvent, features?: readonly string[]): void {
    this.listenForOtherTabs();
    if (!event) { this.forget(features?.length ? features : "all"); return; }
    const stores: string[] = [STORAGE.graph.events, ...(features ?? [])];
    if (event.records.length) stores.push(STORAGE.graph.records);
    if (event.links.length) stores.push(STORAGE.graph.links);
    if (event.settings.length) stores.push(STORAGE.graph.settings);
    this.forget(stores, true, changeDependencies(event));
  }

  private remembered<T>(store: StoreName, key: string, read: () => Promise<T>): Promise<T> {
    this.listenForOtherTabs();
    const id = `${store}\u0000${key}`;
    let pending = this.reads.get(id) as Promise<T> | undefined;
    if (!pending) {
      pending = read().then(deepFreeze);
      this.reads.set(id, pending);
      pending.catch(() => { if (this.reads.get(id) === pending) this.reads.delete(id); });
    }
    return pending;
  }

  private forget(stores: Iterable<string> | "all", tell = true, dependencies?: readonly string[]): void {
    this.changes += 1;
    const names = stores === "all" ? null : new Set<string>(stores);
    for (const id of [...this.reads.keys()]) {
      if (!names || names.has(id.slice(0, id.indexOf("\u0000")))) this.reads.delete(id);
    }
    for (const listener of this.listeners) { try { listener(names ? [...names] : "all", dependencies); } catch { /* A view cannot invalidate a committed write. */ } }
    if (tell) {
      try { this.channel?.postMessage(dependencies && names ? { type: "graph", stores: [...names], dependencies } : names ? [...names] : "all"); }
      catch { /* Other tabs re-read on their next load. */ }
    }
  }

  private listenForOtherTabs(): void {
    if (this.channel !== undefined) return;
    this.channel = null;
    if (typeof window === "undefined" || typeof BroadcastChannel !== "function") return;
    try {
      this.channel = new BroadcastChannel(CACHE_CHANNEL);
      this.channel.onmessage = (event: MessageEvent<unknown>) => {
        const data = event.data;
        if (typeof data === "object" && data !== null && "type" in data && data.type === "graph" && "stores" in data && "dependencies" in data
            && Array.isArray(data.stores) && data.stores.every((name) => typeof name === "string")
            && Array.isArray(data.dependencies) && data.dependencies.length <= 200_000 && data.dependencies.every((key) => typeof key === "string")) {
          this.forget(data.stores as string[], false, data.dependencies as string[]);
        } else this.forget(Array.isArray(data) && data.every((name) => typeof name === "string") ? data as string[] : "all", false);
      };
    }
    catch {
      this.channel = null;
    }
  }

  /** Runs a write, then forgets what it may have changed, whether it succeeded or not. */
  private async writing<T>(stores: Iterable<StoreName> | "all", write: () => Promise<T>): Promise<T> {
    try { return await write(); }
    finally { this.forget(stores); }
  }

  async open(): Promise<IDBDatabase> {
    if (this.db) {
      return this.db;
    }

    this.db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);

      request.onupgradeneeded = () => {
        const transaction = request.transaction;
        if (!transaction) {
          throw new Error("IndexedDB upgrade transaction is unavailable.");
        }
        ensureCurrentSchema(request.result, transaction);
      };

      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => {
          database.close();
          if (this.db === database) {
            this.db = null;
          }
          this.forget("all", false);
        };
        resolve(database);
      };

      request.onerror = () =>
        reject(request.error ?? new Error("IndexedDB failed to open."));
      request.onblocked = () =>
        reject(new Error("IndexedDB upgrade is blocked by another open tab."));
    });

    return this.db;
  }

  close(): void {
    this.db?.close();
    this.db = null;
    this.forget("all", false);
  }

  async getAll<K extends StoreName>(
    storeName: K,
  ): Promise<DatabaseRecordMap[K][]> {
    if (isLibraryCollection(storeName)) {
      const values = await this.graph.collection(storeName);
      if (storeName === STORES.itineraryEvents) {
        const expenses = await this.getAll(STORES.expenses);
        return values.map((value) => ({ ...value, expenseIds: expenses.filter((expense) => "id" in value && expense.intentId === value.id).map((expense) => expense.id) })) as unknown as DatabaseRecordMap[K][];
      }
      return [...values] as unknown as DatabaseRecordMap[K][];
    }
    const records = await this.remembered(storeName, "*", async () => {
      const database = await this.open();
      const request = database
        .transaction(storeName, "readonly")
        .objectStore(storeName)
        .getAll();
      return (await this.requestToPromise(request)) as DatabaseRecordMap[K][];
    });
    return records.slice();
  }

  async getRecord<K extends StoreName>(
    storeName: K,
    key: IDBValidKey,
  ): Promise<DatabaseRecordMap[K] | undefined> {
    if (isLibraryCollection(storeName)) return (await this.getAll(storeName)).find((record) => ("id" in record ? record.id : "tripId" in record ? record.tripId : undefined) === key) as DatabaseRecordMap[K] | undefined;
    const read = async () => {
      const database = await this.open();
      const request = database
        .transaction(storeName, "readonly")
        .objectStore(storeName)
        .get(key);
      return (await this.requestToPromise(request)) as
        | DatabaseRecordMap[K]
        | undefined;
    };
    return typeof key === "string" || typeof key === "number"
      ? this.remembered(storeName, `=${typeof key}:${key}`, read)
      : read();
  }

  async getAllFromIndex<K extends StoreName>(
    storeName: K,
    indexName: string,
    query: IDBValidKey | IDBKeyRange,
  ): Promise<DatabaseRecordMap[K][]> {
    if (isLibraryCollection(storeName)) {
      if (!["byTripId", "byHabitId"].includes(indexName) || typeof query !== "string") throw new Error("Unsupported library query.");
      return (await this.getAll(storeName)).filter((record) => indexName === "byHabitId" ? "habitId" in record && record.habitId === query : "tripId" in record && record.tripId === query) as DatabaseRecordMap[K][];
    }
    const read = async () => {
      const database = await this.open();
      const request = database
        .transaction(storeName, "readonly")
        .objectStore(storeName)
        .index(indexName)
        .getAll(query);
      return (await this.requestToPromise(request)) as DatabaseRecordMap[K][];
    };
    const records = typeof query === "string" || typeof query === "number"
      ? await this.remembered(storeName, `${indexName}:${typeof query}:${query}`, read)
      : await read();
    return records.slice();
  }

  async putRecord<K extends StoreName>(
    storeName: K,
    record: DatabaseRecordMap[K],
  ): Promise<IDBValidKey> {
    if (storeName !== STORES.appMeta) {
      await this.writeAtomically([{ kind: "put", storeName, record }]);
      return ("id" in record ? record.id : "tripId" in record ? record.tripId : "") as IDBValidKey;
    }
    return this.writing([storeName], async () => {
      const database = await this.open();
      return this.requestToPromise(
        database.transaction(storeName, "readwrite").objectStore(storeName).put(record),
      );
    });
  }

  async deleteRecord(
    storeName: StoreName,
    key: IDBValidKey,
  ): Promise<void> {
    if (isLibraryCollection(storeName) || MONEY_FEATURES.includes(storeName)) { await this.commitCollections([{ kind: "delete", storeName, key }]); return; }
    await this.writing([storeName], async () => {
      const database = await this.open();
      await this.requestToPromise(
        database.transaction(storeName, "readwrite").objectStore(storeName).delete(key),
      );
    });
  }

  async writeAtomically(operations: readonly AtomicWrite[]): Promise<void> {
    if (operations.length === 0) {
      return;
    }
    if (operations.some((operation) => isLibraryCollection(operation.storeName) || MONEY_FEATURES.includes(operation.storeName))) { await this.commitCollections(operations); return; }
    await this.writing(operations.map((operation) => operation.storeName), () => this.writeAtomicallyNow(operations));
  }

  async commitCollections(operations: readonly AtomicWrite[]) {
    const detached = detachGraphAction(operations) as readonly AtomicWrite[];
    for (const write of detached) if (write.kind === "put" && write.storeName === STORES.habitCheckIns && "habitId" in write.record && write.record.nominal) await checkMomentIdentity({ id: write.record.id, data: { nominal: write.record.nominal, nominalIntent: write.record.habitId } });
    return this.graph.editFeatures((snapshot, rows) => {
      const writes = [...detached.filter((write) => !isLibraryCollection(write.storeName))];
      for (const edit of detached) if (edit.storeName === STORES.itineraryEvents) {
        const id = edit.kind === "delete" ? edit.key : "id" in edit.record ? edit.record.id : undefined;
        const selected = edit.kind === "put" && "expenseIds" in edit.record ? edit.record.expenseIds : [];
        const costs = rows[STORES.expenses] as readonly DatabaseRecordMap["expenses"][];
        for (const cost of costs) if (cost.intentId === id || selected.includes(cost.id)) {
          if (writes.some((write) => write.storeName === STORES.expenses && (write.kind === "delete" ? write.key : "id" in write.record ? write.record.id : undefined) === cost.id)) continue;
          const { intentId: _old, ...rest } = cost;
          writes.push({ kind: "put", storeName: STORES.expenses, record: { ...rest, ...(selected.includes(cost.id) ? { intentId: id } : {}) } as DatabaseRecordMap["expenses"] });
        }
      }
      const library = detached.filter((write) => isLibraryCollection(write.storeName)) as readonly LibraryWrite[];
      return { action: libraryAction(snapshot, [...library, ...unusedCategories(snapshot, rows, writes)]), writes };
    });
  }

  async restoreCollections(operations: readonly AtomicWrite[]): Promise<void> {
    const detached = detachGraphAction(operations) as readonly AtomicWrite[];
    await this.graph.editFeatures((snapshot) => {
      const library = detached.filter((write) => isLibraryCollection(write.storeName)) as readonly LibraryWrite[];
      const restored = library.filter((write) => {
        if (write.kind !== "put" || !("id" in write.record)) return false;
        const id = String(write.record.id);
        return snapshot.records.some((record) => record.id === id && !isLive(record));
      });
      if (!restored.length) return { action: libraryAction(snapshot, library), writes: detached.filter((write) => !isLibraryCollection(write.storeName)) };
      const write = restored[0]!;
      if (restored.length !== 1 || library.length !== 1 || write.kind !== "put" || write.storeName !== STORES.expenseCategories || !("id" in write.record)) throw new Error("This restore needs its original graph action.");
      const record = write.record, tombstone = snapshot.records.find((row) => row.id === String(record.id))!;
      const deletion = snapshot.events.find((event) => event.records.some((delta) => delta.after.id === String(record.id) && JSON.stringify(delta.after) === JSON.stringify(tombstone)
        && delta.before && isLive(delta.before) && delta.before.kind === "category" && "name" in record && delta.before.data.name === record.name && JSON.stringify(delta.before.revision) === JSON.stringify(record.revision)));
      if (!deletion) throw new Error("The category changed since it was removed.");
      return { undo: deletion.id, writes: detached.filter((write) => !isLibraryCollection(write.storeName)) };
    });
  }

  private async writeAtomicallyNow(operations: readonly AtomicWrite[]): Promise<void> {

    const database = await this.open();
    const storeNames = [
      ...new Set([...operations.map((operation) => operation.storeName), ...FEATURE_REFERENCE_STORES]),
    ];
    const transaction = database.transaction(storeNames, "readwrite");
    let guardFailure: Error | undefined;
    const completed = transactionCompletion(transaction, "IndexedDB transaction failed.", "IndexedDB transaction was aborted.");

    try {
      for (const operation of operations) {
        const store = transaction.objectStore(operation.storeName);
        if (operation.kind === "put") {
          store.put(operation.record);
        } else {
          store.delete(operation.key);
        }
      }
      guardFeatureWrites(transaction, operations, (error) => { guardFailure = error; transaction.abort(); });
    } catch (error) {
      await abortTransactionAndDrain(transaction, completed);
      throw error;
    }
    try { await completed; } catch (error) { throw guardFailure ?? error; }
  }

  async deleteTripAggregate(tripId: TripId): Promise<void> {
    await this.graph.editFeatures((snapshot, rows) => {
      const writes: AtomicWrite[] = [];
      for (const storeName of USER_STORES) for (const raw of rows[storeName] ?? []) {
        if (typeof raw === "object" && raw !== null && "tripId" in raw && raw.tripId === tripId) {
          writes.push({ kind: "delete", storeName, key: "id" in raw ? raw.id as string : tripId });
        }
      }
      return { action: libraryAction(snapshot, [{ kind: "delete", storeName: STORES.trips, key: tripId }]), writes };
    });
  }

  async savePlaceVisitLifecycle(visit: PersistedUserRecordMap[typeof STORES.placeVisits], newPlace?: PersistedUserRecordMap[typeof STORES.places]): Promise<void> {
    await this.placeLifecycle(visit, false, newPlace);
  }
  async deletePlaceVisitLifecycle(visit: PersistedUserRecordMap[typeof STORES.placeVisits]): Promise<void> {
    await this.placeLifecycle(visit, true);
  }
  private async placeLifecycle(visit: PersistedUserRecordMap[typeof STORES.placeVisits], deleting: boolean, newPlace?: PersistedUserRecordMap[typeof STORES.places]): Promise<void> {
    await this.graph.editFeatures((snapshot) => {
      const edits: LibraryWrite[] = newPlace ? [{ kind: "put", storeName: STORES.places, record: newPlace }] : [];
      return { action: libraryAction(snapshot, edits), writes: [deleting ? { kind: "delete", storeName: STORES.placeVisits, key: visit.id } : { kind: "put", storeName: STORES.placeVisits, record: visit }] };
    });
  }

  async setMeta(key: string, value: unknown): Promise<void> {
    await this.putRecord(STORES.appMeta, {
      key,
      value,
      updatedAt: new Date().toISOString(),
    });
  }

  async getMeta(key: string): Promise<unknown> {
    const record = await this.getRecord(STORES.appMeta, key);
    return record?.value;
  }

  async healthCheck(): Promise<boolean> {
    return this.writing([STORES.appMeta], () => this.healthCheckNow());
  }

  private async healthCheckNow(): Promise<boolean> {
    const database = await this.open();
    const marker = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const key = `${STORAGE.healthPrefix}${marker}`;
    const transaction = database.transaction(STORES.appMeta, "readwrite");
    const store = transaction.objectStore(STORES.appMeta);

    return new Promise((resolve, reject) => {
      let matched = false;
      transaction.oncomplete = () => resolve(matched);
      transaction.onerror = () =>
        reject(transaction.error ?? new Error("IndexedDB health check failed."));
      transaction.onabort = () =>
        reject(
          transaction.error ?? new Error("IndexedDB health check was aborted."),
        );

      store.put({ key, value: marker, updatedAt: new Date().toISOString() });
      const read = store.get(key);
      read.onsuccess = () => {
        const result = read.result as AppMetaRecord | undefined;
        matched = result?.value === marker;
        store.delete(key);
      };
      read.onerror = () => {
        try {
          transaction.abort();
        } catch {
          // IndexedDB may already have aborted.
        }
      };
    });
  }

  private requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(request.error ?? new Error("IndexedDB request failed."));
    });
  }
}

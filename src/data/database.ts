import type { Place, TripId } from "../domain";
import type { PersistedUserRecordMap } from "./records";
import {
  DATABASE_NAME,
  DATABASE_VERSION,
  STORES,
  TRIP_AGGREGATE_STORES,
  TRIP_SCOPED_INDEX_STORES,
  ensureCurrentSchema,
  type AppMetaRecord,
  type DatabaseRecordMap,
  type StoreName,
  type UserStoreName,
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

export async function abortTransactionAndDrain(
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

export class AppDatabase {
  public db: IDBDatabase | null = null;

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
  }

  async getAll<K extends StoreName>(
    storeName: K,
  ): Promise<DatabaseRecordMap[K][]> {
    const database = await this.open();
    const request = database
      .transaction(storeName, "readonly")
      .objectStore(storeName)
      .getAll();
    return (await this.requestToPromise(request)) as DatabaseRecordMap[K][];
  }

  async getRecord<K extends StoreName>(
    storeName: K,
    key: IDBValidKey,
  ): Promise<DatabaseRecordMap[K] | undefined> {
    const database = await this.open();
    const request = database
      .transaction(storeName, "readonly")
      .objectStore(storeName)
      .get(key);
    return (await this.requestToPromise(request)) as
      | DatabaseRecordMap[K]
      | undefined;
  }

  async getAllFromIndex<K extends StoreName>(
    storeName: K,
    indexName: string,
    query: IDBValidKey | IDBKeyRange,
  ): Promise<DatabaseRecordMap[K][]> {
    const database = await this.open();
    const request = database
      .transaction(storeName, "readonly")
      .objectStore(storeName)
      .index(indexName)
      .getAll(query);
    return (await this.requestToPromise(request)) as DatabaseRecordMap[K][];
  }

  async putRecord<K extends StoreName>(
    storeName: K,
    record: DatabaseRecordMap[K],
  ): Promise<IDBValidKey> {
    const database = await this.open();
    return this.requestToPromise(
      database.transaction(storeName, "readwrite").objectStore(storeName).put(record),
    );
  }

  async deleteRecord(
    storeName: StoreName,
    key: IDBValidKey,
  ): Promise<void> {
    const database = await this.open();
    await this.requestToPromise(
      database.transaction(storeName, "readwrite").objectStore(storeName).delete(key),
    );
  }

  async writeAtomically(operations: readonly AtomicWrite[]): Promise<void> {
    if (operations.length === 0) {
      return;
    }

    const database = await this.open();
    const storeNames = [
      ...new Set(operations.map((operation) => operation.storeName)),
    ];
    const transaction = database.transaction(storeNames, "readwrite");
    const completed = transactionCompletion(
      transaction,
      "IndexedDB transaction failed.",
      "IndexedDB transaction was aborted.",
    );

    try {
      for (const operation of operations) {
        const store = transaction.objectStore(operation.storeName);
        if (operation.kind === "put") {
          store.put(operation.record);
        } else {
          store.delete(operation.key);
        }
      }
    } catch (error) {
      await abortTransactionAndDrain(transaction, completed);
      throw error;
    }

    await completed;
  }

  async replaceUserDataAtomically(
    dataByStore: Partial<Record<UserStoreName, readonly unknown[]>>,
    metaRecords: readonly AppMetaRecord[] = [],
  ): Promise<void> {
    const userStores = Object.keys(dataByStore) as UserStoreName[];
    const storeNames: StoreName[] = [
      ...new Set<StoreName>([
        ...userStores,
        ...(metaRecords.length > 0 ? [STORES.appMeta] : []),
      ]),
    ];
    const database = await this.open();
    const transaction = database.transaction(storeNames, "readwrite");
    const completed = transactionCompletion(
      transaction,
      "Restore transaction failed.",
      "Restore transaction was aborted.",
    );

    try {
      for (const storeName of userStores) {
        const store = transaction.objectStore(storeName);
        store.clear();
        for (const record of dataByStore[storeName] ?? []) {
          store.put(record);
        }
      }
      if (metaRecords.length > 0) {
        const meta = transaction.objectStore(STORES.appMeta);
        for (const record of metaRecords) {
          meta.put(record);
        }
      }
    } catch (error) {
      await abortTransactionAndDrain(transaction, completed);
      throw error;
    }

    await completed;
  }

  async deleteTripAggregate(tripId: TripId): Promise<void> {
    const database = await this.open();
    const transaction = database.transaction(
      [...TRIP_AGGREGATE_STORES],
      "readwrite",
    );
    const completed = transactionCompletion(
      transaction,
      "Trip aggregate deletion failed.",
      "Trip aggregate deletion was aborted.",
    );

    const deleteIndexedRecords = (storeName: UserStoreName): Promise<void> =>
      new Promise((resolve, reject) => {
        const request = transaction
          .objectStore(storeName)
          .index("byTripId")
          .openCursor(tripId);
        request.onerror = () =>
          reject(
            request.error ??
              new Error(`Failed to delete trip-owned records from ${storeName}.`),
          );
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor) {
            resolve();
            return;
          }
          cursor.delete();
          cursor.continue();
        };
      });

    const indexedDeletes = TRIP_SCOPED_INDEX_STORES.map((storeName) =>
      deleteIndexedRecords(storeName),
    );

    try {
      transaction.objectStore(STORES.tripMoneySettings).delete(tripId);
      transaction.objectStore(STORES.trips).delete(tripId);
      await Promise.all([completed, ...indexedDeletes]);
    } catch (error) {
      await abortTransactionAndDrain(transaction, completed);
      throw error;
    }
  }

  async savePlaceVisitLifecycle(
    visit: PersistedUserRecordMap[typeof STORES.placeVisits],
    newPlace?: PersistedUserRecordMap[typeof STORES.places],
    oldPlaceId?: Place["id"],
  ): Promise<void> {
    const database = await this.open();
    const transaction = database.transaction(
      [STORES.places, STORES.placeVisits],
      "readwrite",
    );
    const completed = transactionCompletion(
      transaction,
      "Place visit transaction failed.",
      "Place visit transaction was aborted.",
    );
    const visitStore = transaction.objectStore(STORES.placeVisits);
    const placeStore = transaction.objectStore(STORES.places);

    try {
      if (newPlace) {
        placeStore.put(newPlace);
      }
      visitStore.put(visit);
      if (oldPlaceId && oldPlaceId !== visit.placeId) {
        const count = visitStore.index("byPlaceId").count(oldPlaceId);
        count.onsuccess = () => {
          if (count.result === 0) {
            placeStore.delete(oldPlaceId);
          }
        };
        count.onerror = () => {
          try {
            transaction.abort();
          } catch {
            // IndexedDB may already have aborted.
          }
        };
      }
      await completed;
    } catch (error) {
      await abortTransactionAndDrain(transaction, completed);
      throw error;
    }
  }

  async deletePlaceVisitLifecycle(
    visit: PersistedUserRecordMap[typeof STORES.placeVisits],
  ): Promise<void> {
    const database = await this.open();
    const transaction = database.transaction(
      [STORES.places, STORES.placeVisits],
      "readwrite",
    );
    const completed = transactionCompletion(
      transaction,
      "Place visit deletion failed.",
      "Place visit deletion was aborted.",
    );
    const visitStore = transaction.objectStore(STORES.placeVisits);
    const placeStore = transaction.objectStore(STORES.places);

    try {
      visitStore.delete(visit.id);
      const count = visitStore.index("byPlaceId").count(visit.placeId);
      count.onsuccess = () => {
        if (count.result === 0) {
          placeStore.delete(visit.placeId);
        }
      };
      count.onerror = () => {
        try {
          transaction.abort();
        } catch {
          // IndexedDB may already have aborted.
        }
      };
      await completed;
    } catch (error) {
      await abortTransactionAndDrain(transaction, completed);
      throw error;
    }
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
    const database = await this.open();
    const marker = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const key = `foundation-health:${marker}`;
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

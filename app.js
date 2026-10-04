"use strict";
(() => {
  var __defProp = Object.defineProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };

  // src/data/connected.ts
  var JsonBackupCodec = class {
    encode(value) {
      return JSON.stringify(value, null, 2);
    }
    decode(serialized) {
      return JSON.parse(serialized);
    }
  };

  // src/data/records.ts
  var PersistedRecordAdapters = Object.freeze({
    toDomain(_store, record) {
      return record;
    },
    toPersisted(_store, record) {
      return record;
    },
    listToDomain(store, records2) {
      return records2.map((record) => this.toDomain(store, record));
    }
  });

  // src/data/schema.ts
  var DATABASE_NAME = "ayana";
  var DATABASE_VERSION = 16;
  var DATA_LIMITS = Object.freeze({
    moneyAmount: 1e12,
    tripItemQuantity: 9999
  });
  var STORES = Object.freeze({
    trips: "trips",
    inboxItems: "inboxItems",
    corrections: "corrections",
    workItems: "workItems",
    habits: "habits",
    habitCheckIns: "habitCheckIns",
    items: "items",
    tripItems: "tripItems",
    people: "people",
    encounters: "encounters",
    itineraryEvents: "itineraryEvents",
    documents: "documents",
    journalEntries: "journalEntries",
    places: "places",
    placeVisits: "placeVisits",
    tripMoneySettings: "tripMoneySettings",
    expenseCategories: "expenseCategories",
    categoryBudgets: "categoryBudgets",
    expenses: "expenses",
    payables: "payables",
    appMeta: "appMeta"
  });
  var USER_STORES = Object.freeze(
    Object.values(STORES).filter(
      (store) => store !== STORES.appMeta
    )
  );
  var TRIP_AGGREGATE_STORES = Object.freeze([
    STORES.trips,
    STORES.workItems,
    STORES.habits,
    STORES.habitCheckIns,
    STORES.tripItems,
    STORES.encounters,
    STORES.itineraryEvents,
    STORES.documents,
    STORES.journalEntries,
    STORES.placeVisits,
    STORES.tripMoneySettings,
    STORES.categoryBudgets,
    STORES.expenses,
    STORES.payables
  ]);
  var TRIP_SCOPED_INDEX_STORES = Object.freeze([
    STORES.workItems,
    STORES.habits,
    STORES.habitCheckIns,
    STORES.tripItems,
    STORES.encounters,
    STORES.itineraryEvents,
    STORES.documents,
    STORES.journalEntries,
    STORES.placeVisits,
    STORES.categoryBudgets,
    STORES.expenses,
    STORES.payables
  ]);
  var STORE_DEFINITIONS = [
    { name: STORES.trips, options: { keyPath: "id" } },
    { name: STORES.inboxItems, options: { keyPath: "id" } },
    { name: STORES.corrections, options: { keyPath: "id" } },
    { name: STORES.workItems, options: { keyPath: "id" }, indexes: [{ name: "byTripId", keyPath: "tripId" }] },
    { name: STORES.habits, options: { keyPath: "id" }, indexes: [{ name: "byTripId", keyPath: "tripId" }] },
    {
      name: STORES.habitCheckIns,
      options: { keyPath: "id" },
      indexes: [
        { name: "byTripId", keyPath: "tripId" },
        { name: "byHabitId", keyPath: "habitId" },
        { name: "byHabitAndDate", keyPath: ["habitId", "date"], options: { unique: true } }
      ]
    },
    { name: STORES.items, options: { keyPath: "id" } },
    {
      name: STORES.tripItems,
      options: { keyPath: "id" },
      indexes: [
        { name: "byTripId", keyPath: "tripId" },
        { name: "byTripAndItem", keyPath: ["tripId", "itemId"], options: { unique: true } }
      ]
    },
    { name: STORES.people, options: { keyPath: "id" } },
    { name: STORES.encounters, options: { keyPath: "id" }, indexes: [{ name: "byTripId", keyPath: "tripId" }] },
    { name: STORES.itineraryEvents, options: { keyPath: "id" }, indexes: [{ name: "byTripId", keyPath: "tripId" }] },
    { name: STORES.documents, options: { keyPath: "id" }, indexes: [{ name: "byTripId", keyPath: "tripId" }] },
    { name: STORES.journalEntries, options: { keyPath: "id" }, indexes: [{ name: "byTripId", keyPath: "tripId" }] },
    { name: STORES.places, options: { keyPath: "id" } },
    {
      name: STORES.placeVisits,
      options: { keyPath: "id" },
      indexes: [
        { name: "byTripId", keyPath: "tripId" },
        { name: "byPlaceId", keyPath: "placeId" }
      ]
    },
    { name: STORES.tripMoneySettings, options: { keyPath: "tripId" } },
    { name: STORES.expenseCategories, options: { keyPath: "id" } },
    {
      name: STORES.categoryBudgets,
      options: { keyPath: "id" },
      indexes: [
        { name: "byTripId", keyPath: "tripId" },
        { name: "byCategoryId", keyPath: "categoryId" },
        { name: "byTripAndCategory", keyPath: ["tripId", "categoryId"], options: { unique: true } }
      ]
    },
    {
      name: STORES.expenses,
      options: { keyPath: "id" },
      indexes: [
        { name: "byTripId", keyPath: "tripId" },
        { name: "byCategoryId", keyPath: "categoryId" }
      ]
    },
    {
      name: STORES.payables,
      options: { keyPath: "id" },
      indexes: [
        { name: "byTripId", keyPath: "tripId" },
        { name: "byCategoryId", keyPath: "categoryId" }
      ]
    },
    { name: STORES.appMeta, options: { keyPath: "key" } }
  ];
  function ensureStore(database, transaction, definition) {
    const store = database.objectStoreNames.contains(definition.name) ? transaction.objectStore(definition.name) : database.createObjectStore(definition.name, definition.options);
    const desired = new Map((definition.indexes ?? []).map((index) => [index.name, index]));
    for (const existing of Array.from(store.indexNames)) {
      if (!desired.has(existing)) {
        store.deleteIndex(existing);
      }
    }
    for (const index of desired.values()) {
      if (!store.indexNames.contains(index.name)) {
        store.createIndex(index.name, index.keyPath, index.options);
      }
    }
  }
  function ensureCurrentSchema(database, transaction) {
    for (const definition of STORE_DEFINITIONS) {
      ensureStore(database, transaction, definition);
    }
  }

  // src/data/database.ts
  function transactionCompletion(transaction, failureMessage, abortMessage) {
    return new Promise((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error(failureMessage));
      transaction.onabort = () => reject(transaction.error ?? new Error(abortMessage));
    });
  }
  async function abortTransactionAndDrain(transaction, completed) {
    try {
      transaction.abort();
    } catch {
    }
    try {
      await completed;
    } catch {
    }
  }
  function deepFreeze(value) {
    if (value && typeof value === "object" && !Object.isFrozen(value)) {
      Object.freeze(value);
      for (const inner of Object.values(value)) deepFreeze(inner);
    }
    return value;
  }
  var CACHE_CHANNEL = "ayana.database";
  var AppDatabase = class {
    constructor() {
      this.db = null;
      /**
       * Reads are remembered until a write touches their store, so a screen that
       * refreshes after one change reads only what changed. Other tabs are told
       * about every write, so their memory never goes stale.
       */
      this.reads = /* @__PURE__ */ new Map();
      /** Counts writes (here or in another tab), so "has anything changed since…" is one comparison. */
      this.changes = 0;
    }
    get generation() {
      this.listenForOtherTabs();
      return this.changes;
    }
    remembered(store, key3, read) {
      this.listenForOtherTabs();
      const id = `${store}\0${key3}`;
      let pending = this.reads.get(id);
      if (!pending) {
        pending = read().then(deepFreeze);
        this.reads.set(id, pending);
        pending.catch(() => {
          if (this.reads.get(id) === pending) this.reads.delete(id);
        });
      }
      return pending;
    }
    forget(stores, tell = true) {
      this.changes += 1;
      const names = stores === "all" ? null : new Set(stores);
      for (const id of [...this.reads.keys()]) {
        if (!names || names.has(id.slice(0, id.indexOf("\0")))) this.reads.delete(id);
      }
      if (tell) {
        try {
          this.channel?.postMessage(names ? [...names] : "all");
        } catch {
        }
      }
    }
    listenForOtherTabs() {
      if (this.channel !== void 0) return;
      this.channel = null;
      if (typeof window === "undefined" || typeof BroadcastChannel !== "function") return;
      try {
        this.channel = new BroadcastChannel(CACHE_CHANNEL);
        this.channel.onmessage = (event) => {
          const data = event.data;
          this.forget(Array.isArray(data) ? data : "all", false);
        };
      } catch {
        this.channel = null;
      }
    }
    /** Runs a write, then forgets what it may have changed, whether it succeeded or not. */
    async writing(stores, write) {
      try {
        return await write();
      } finally {
        this.forget(stores);
      }
    }
    async open() {
      if (this.db) {
        return this.db;
      }
      this.db = await new Promise((resolve, reject) => {
        const request2 = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
        request2.onupgradeneeded = () => {
          const transaction = request2.transaction;
          if (!transaction) {
            throw new Error("IndexedDB upgrade transaction is unavailable.");
          }
          ensureCurrentSchema(request2.result, transaction);
        };
        request2.onsuccess = () => {
          const database = request2.result;
          database.onversionchange = () => {
            database.close();
            if (this.db === database) {
              this.db = null;
            }
            this.forget("all", false);
          };
          resolve(database);
        };
        request2.onerror = () => reject(request2.error ?? new Error("IndexedDB failed to open."));
        request2.onblocked = () => reject(new Error("IndexedDB upgrade is blocked by another open tab."));
      });
      return this.db;
    }
    close() {
      this.db?.close();
      this.db = null;
      this.forget("all", false);
    }
    async getAll(storeName) {
      const records2 = await this.remembered(storeName, "*", async () => {
        const database = await this.open();
        const request2 = database.transaction(storeName, "readonly").objectStore(storeName).getAll();
        return await this.requestToPromise(request2);
      });
      return records2.slice();
    }
    async getRecord(storeName, key3) {
      const read = async () => {
        const database = await this.open();
        const request2 = database.transaction(storeName, "readonly").objectStore(storeName).get(key3);
        return await this.requestToPromise(request2);
      };
      return typeof key3 === "string" || typeof key3 === "number" ? this.remembered(storeName, `=${typeof key3}:${key3}`, read) : read();
    }
    async getAllFromIndex(storeName, indexName, query2) {
      const read = async () => {
        const database = await this.open();
        const request2 = database.transaction(storeName, "readonly").objectStore(storeName).index(indexName).getAll(query2);
        return await this.requestToPromise(request2);
      };
      const records2 = typeof query2 === "string" || typeof query2 === "number" ? await this.remembered(storeName, `${indexName}:${typeof query2}:${query2}`, read) : await read();
      return records2.slice();
    }
    async putRecord(storeName, record) {
      return this.writing([storeName], async () => {
        const database = await this.open();
        return this.requestToPromise(
          database.transaction(storeName, "readwrite").objectStore(storeName).put(record)
        );
      });
    }
    async deleteRecord(storeName, key3) {
      await this.writing([storeName], async () => {
        const database = await this.open();
        await this.requestToPromise(
          database.transaction(storeName, "readwrite").objectStore(storeName).delete(key3)
        );
      });
    }
    async writeAtomically(operations) {
      if (operations.length === 0) {
        return;
      }
      await this.writing(operations.map((operation) => operation.storeName), () => this.writeAtomicallyNow(operations));
    }
    async writeAtomicallyNow(operations) {
      const database = await this.open();
      const storeNames = [
        ...new Set(operations.map((operation) => operation.storeName))
      ];
      const transaction = database.transaction(storeNames, "readwrite");
      const completed = transactionCompletion(
        transaction,
        "IndexedDB transaction failed.",
        "IndexedDB transaction was aborted."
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
    async replaceUserDataAtomically(dataByStore, metaRecords = []) {
      return this.writing("all", () => this.replaceUserDataAtomicallyNow(dataByStore, metaRecords));
    }
    async replaceUserDataAtomicallyNow(dataByStore, metaRecords = []) {
      const userStores = Object.keys(dataByStore);
      const storeNames = [
        .../* @__PURE__ */ new Set([
          ...userStores,
          ...metaRecords.length > 0 ? [STORES.appMeta] : []
        ])
      ];
      const database = await this.open();
      const transaction = database.transaction(storeNames, "readwrite");
      const completed = transactionCompletion(
        transaction,
        "Restore transaction failed.",
        "Restore transaction was aborted."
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
    async deleteTripAggregate(tripId) {
      return this.writing("all", () => this.deleteTripAggregateNow(tripId));
    }
    async deleteTripAggregateNow(tripId) {
      const database = await this.open();
      const transaction = database.transaction(
        [...TRIP_AGGREGATE_STORES],
        "readwrite"
      );
      const completed = transactionCompletion(
        transaction,
        "Trip aggregate deletion failed.",
        "Trip aggregate deletion was aborted."
      );
      const deleteIndexedRecords = (storeName) => new Promise((resolve, reject) => {
        const request2 = transaction.objectStore(storeName).index("byTripId").openCursor(tripId);
        request2.onerror = () => reject(
          request2.error ?? new Error(`Failed to delete trip-owned records from ${storeName}.`)
        );
        request2.onsuccess = () => {
          const cursor = request2.result;
          if (!cursor) {
            resolve();
            return;
          }
          cursor.delete();
          cursor.continue();
        };
      });
      const indexedDeletes = TRIP_SCOPED_INDEX_STORES.map(
        (storeName) => deleteIndexedRecords(storeName)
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
    async savePlaceVisitLifecycle(visit, newPlace, oldPlaceId) {
      return this.writing([STORES.places, STORES.placeVisits], () => this.savePlaceVisitLifecycleNow(visit, newPlace, oldPlaceId));
    }
    async savePlaceVisitLifecycleNow(visit, newPlace, oldPlaceId) {
      const database = await this.open();
      const transaction = database.transaction(
        [STORES.places, STORES.placeVisits],
        "readwrite"
      );
      const completed = transactionCompletion(
        transaction,
        "Place visit transaction failed.",
        "Place visit transaction was aborted."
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
            }
          };
        }
        await completed;
      } catch (error) {
        await abortTransactionAndDrain(transaction, completed);
        throw error;
      }
    }
    async deletePlaceVisitLifecycle(visit) {
      return this.writing([STORES.places, STORES.placeVisits], () => this.deletePlaceVisitLifecycleNow(visit));
    }
    async deletePlaceVisitLifecycleNow(visit) {
      const database = await this.open();
      const transaction = database.transaction(
        [STORES.places, STORES.placeVisits],
        "readwrite"
      );
      const completed = transactionCompletion(
        transaction,
        "Place visit deletion failed.",
        "Place visit deletion was aborted."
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
          }
        };
        await completed;
      } catch (error) {
        await abortTransactionAndDrain(transaction, completed);
        throw error;
      }
    }
    async setMeta(key3, value) {
      await this.putRecord(STORES.appMeta, {
        key: key3,
        value,
        updatedAt: (/* @__PURE__ */ new Date()).toISOString()
      });
    }
    async getMeta(key3) {
      const record = await this.getRecord(STORES.appMeta, key3);
      return record?.value;
    }
    async healthCheck() {
      return this.writing([STORES.appMeta], () => this.healthCheckNow());
    }
    async healthCheckNow() {
      const database = await this.open();
      const marker = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const key3 = `foundation-health:${marker}`;
      const transaction = database.transaction(STORES.appMeta, "readwrite");
      const store = transaction.objectStore(STORES.appMeta);
      return new Promise((resolve, reject) => {
        let matched = false;
        transaction.oncomplete = () => resolve(matched);
        transaction.onerror = () => reject(transaction.error ?? new Error("IndexedDB health check failed."));
        transaction.onabort = () => reject(
          transaction.error ?? new Error("IndexedDB health check was aborted.")
        );
        store.put({ key: key3, value: marker, updatedAt: (/* @__PURE__ */ new Date()).toISOString() });
        const read = store.get(key3);
        read.onsuccess = () => {
          const result = read.result;
          matched = result?.value === marker;
          store.delete(key3);
        };
        read.onerror = () => {
          try {
            transaction.abort();
          } catch {
          }
        };
      });
    }
    requestToPromise(request2) {
      return new Promise((resolve, reject) => {
        request2.onsuccess = () => resolve(request2.result);
        request2.onerror = () => reject(request2.error ?? new Error("IndexedDB request failed."));
      });
    }
  };

  // src/data/integrity.ts
  var asRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value) ? value : {};
  var hasOwn = (value, key3) => Object.prototype.hasOwnProperty.call(value, key3);
  var records = (data, store) => (data[store] ?? []).map(asRecord);
  var REFERENCE_RELATIONSHIPS = Object.freeze([
    { name: "habits.tripId→trips.id", fromStore: STORES.habits, fromField: "tripId", toStore: STORES.trips, toField: "id" },
    { name: "habitCheckIns.tripId→trips.id", fromStore: STORES.habitCheckIns, fromField: "tripId", toStore: STORES.trips, toField: "id" },
    { name: "habitCheckIns.habitId→habits.id", fromStore: STORES.habitCheckIns, fromField: "habitId", toStore: STORES.habits, toField: "id" },
    { name: "tripItems.tripId→trips.id", fromStore: STORES.tripItems, fromField: "tripId", toStore: STORES.trips, toField: "id" },
    { name: "tripItems.itemId→items.id", fromStore: STORES.tripItems, fromField: "itemId", toStore: STORES.items, toField: "id" },
    { name: "encounters.tripId→trips.id", fromStore: STORES.encounters, fromField: "tripId", toStore: STORES.trips, toField: "id" },
    { name: "encounters.personId→people.id", fromStore: STORES.encounters, fromField: "personId", toStore: STORES.people, toField: "id" },
    { name: "itineraryEvents.tripId→trips.id", fromStore: STORES.itineraryEvents, fromField: "tripId", toStore: STORES.trips, toField: "id" },
    { name: "itineraryEvents.personIds[]→people.id", fromStore: STORES.itineraryEvents, fromField: "personIds", toStore: STORES.people, toField: "id", array: true },
    {
      name: "documents.tripId→trips.id",
      fromStore: STORES.documents,
      fromField: "tripId",
      toStore: STORES.trips,
      toField: "id",
      optional: true,
      requiredWhen: (record) => record.reusable === false
    },
    { name: "itineraryEvents.documentIds[]→documents.id", fromStore: STORES.itineraryEvents, fromField: "documentIds", toStore: STORES.documents, toField: "id", array: true },
    { name: "itineraryEvents.expenseIds[]→expenses.id", fromStore: STORES.itineraryEvents, fromField: "expenseIds", toStore: STORES.expenses, toField: "id", array: true },
    { name: "journalEntries.tripId→trips.id", fromStore: STORES.journalEntries, fromField: "tripId", toStore: STORES.trips, toField: "id" },
    { name: "placeVisits.tripId→trips.id", fromStore: STORES.placeVisits, fromField: "tripId", toStore: STORES.trips, toField: "id" },
    { name: "placeVisits.placeId→places.id", fromStore: STORES.placeVisits, fromField: "placeId", toStore: STORES.places, toField: "id" },
    { name: "tripMoneySettings.tripId→trips.id", fromStore: STORES.tripMoneySettings, fromField: "tripId", toStore: STORES.trips, toField: "id" },
    { name: "categoryBudgets.tripId→trips.id", fromStore: STORES.categoryBudgets, fromField: "tripId", toStore: STORES.trips, toField: "id" },
    { name: "categoryBudgets.categoryId→expenseCategories.id", fromStore: STORES.categoryBudgets, fromField: "categoryId", toStore: STORES.expenseCategories, toField: "id" },
    { name: "expenses.tripId→trips.id", fromStore: STORES.expenses, fromField: "tripId", toStore: STORES.trips, toField: "id" },
    { name: "expenses.categoryId→expenseCategories.id", fromStore: STORES.expenses, fromField: "categoryId", toStore: STORES.expenseCategories, toField: "id", optional: true },
    { name: "payables.tripId→trips.id", fromStore: STORES.payables, fromField: "tripId", toStore: STORES.trips, toField: "id" },
    { name: "payables.categoryId→expenseCategories.id", fromStore: STORES.payables, fromField: "categoryId", toStore: STORES.expenseCategories, toField: "id", optional: true },
    { name: "payables.expenseId→expenses.id", fromStore: STORES.payables, fromField: "expenseId", toStore: STORES.expenses, toField: "id", optional: true },
    { name: "workItems.tripId→trips.id", fromStore: STORES.workItems, fromField: "tripId", toStore: STORES.trips, toField: "id" }
  ]);
  var UNIQUE_INTEGRITY_CONSTRAINTS = Object.freeze([
    { name: "habitCheckIns.habitId+date", store: STORES.habitCheckIns, fields: ["habitId", "date"] },
    { name: "tripItems.tripId+itemId", store: STORES.tripItems, fields: ["tripId", "itemId"] },
    { name: "categoryBudgets.tripId+categoryId", store: STORES.categoryBudgets, fields: ["tripId", "categoryId"] }
  ]);
  var labelKey = (value) => typeof value === "string" ? value.trim().replace(/\s+/g, " ").toLocaleLowerCase() : "";
  function analyzeIntegrity(data = {}) {
    const counts = {};
    const details = [];
    const add = (name, recordId, value, reason) => {
      counts[name] = (counts[name] ?? 0) + 1;
      details.push({
        relationship: name,
        recordId: recordId ?? null,
        value,
        reason
      });
    };
    for (const relationship of REFERENCE_RELATIONSHIPS) {
      const targets = new Set(
        records(data, relationship.toStore).map((record) => record[relationship.toField]).filter((value) => value !== void 0 && value !== null)
      );
      counts[relationship.name] = 0;
      for (const record of records(data, relationship.fromStore)) {
        const raw = record[relationship.fromField];
        const values = relationship.array ? Array.isArray(raw) ? raw : [] : [raw];
        for (const value of values) {
          if (value === void 0 || value === null || value === "") {
            const required2 = !relationship.optional || relationship.requiredWhen?.(record) === true;
            if (required2 && !relationship.array) {
              add(
                relationship.name,
                record.id ?? record.tripId,
                value,
                "missing-required-reference"
              );
            }
            continue;
          }
          if (!targets.has(value)) {
            add(
              relationship.name,
              record.id ?? record.tripId,
              value,
              "dangling-reference"
            );
          }
        }
      }
    }
    for (const constraint of UNIQUE_INTEGRITY_CONSTRAINTS) {
      const seen = /* @__PURE__ */ new Set();
      counts[constraint.name] = 0;
      for (const record of records(data, constraint.store)) {
        const key3 = constraint.fields.map((field) => String(record[field] ?? "")).join("\0");
        if (seen.has(key3)) {
          add(constraint.name, record.id, key3, "duplicate-unique-key");
        }
        seen.add(key3);
      }
    }
    const checkCanonicalLabels = (name, source, keyFor) => {
      const seen = /* @__PURE__ */ new Set();
      counts[name] = 0;
      for (const record of source) {
        const key3 = keyFor(record);
        if (!key3) {
          continue;
        }
        if (seen.has(key3)) {
          add(name, record.id, key3, "duplicate-canonical-label");
        }
        seen.add(key3);
      }
    };
    checkCanonicalLabels(
      "items.canonicalName",
      records(data, STORES.items),
      (record) => labelKey(record.name)
    );
    checkCanonicalLabels(
      "expenseCategories.canonicalName",
      records(data, STORES.expenseCategories),
      (record) => labelKey(record.name)
    );
    checkCanonicalLabels(
      "documents.scope+canonicalTitle",
      records(data, STORES.documents),
      (record) => `${record.reusable === false ? `trip:${String(record.tripId ?? "")}` : "global"}\0${labelKey(record.title)}`
    );
    const maps = Object.fromEntries(
      USER_STORES.map((store) => [
        store,
        new Map(
          records(data, store).map((record) => [
            record.id ?? record.tripId,
            record
          ])
        )
      ])
    );
    counts["documents.ownership"] = 0;
    for (const document2 of records(data, STORES.documents)) {
      if (document2.reusable === false && !document2.tripId) {
        add(
          "documents.ownership",
          document2.id,
          document2.tripId,
          "trip-document-missing-tripId"
        );
      }
      if (document2.reusable === true && hasOwn(document2, "tripId")) {
        add(
          "documents.ownership",
          document2.id,
          document2.tripId,
          "reusable-document-has-tripId"
        );
      }
    }
    const moneySettingsTrips = new Set(
      records(data, STORES.tripMoneySettings).map((record) => record.tripId)
    );
    counts["money.canonicalSettings"] = 0;
    for (const store of [
      STORES.categoryBudgets,
      STORES.expenses,
      STORES.payables
    ]) {
      for (const record of records(data, store)) {
        if (record.tripId && !moneySettingsTrips.has(record.tripId)) {
          add(
            "money.canonicalSettings",
            record.id,
            record.tripId,
            "missing-canonical-money-settings"
          );
        }
      }
    }
    counts["habitCheckIns.tripConsistency"] = 0;
    for (const checkIn of records(data, STORES.habitCheckIns)) {
      const habit = maps[STORES.habits].get(checkIn.habitId);
      if (habit && habit.tripId !== checkIn.tripId) {
        add(
          "habitCheckIns.tripConsistency",
          checkIn.id,
          checkIn.habitId,
          "cross-trip-reference"
        );
      }
    }
    counts["itineraryEvents.documentTripConsistency"] = 0;
    counts["itineraryEvents.expenseTripConsistency"] = 0;
    for (const event of records(data, STORES.itineraryEvents)) {
      for (const documentId of Array.isArray(event.documentIds) ? event.documentIds : []) {
        const document2 = maps[STORES.documents].get(documentId);
        if (document2?.reusable === false && document2.tripId !== event.tripId) {
          add(
            "itineraryEvents.documentTripConsistency",
            event.id,
            documentId,
            "cross-trip-reference"
          );
        }
      }
      for (const expenseId of Array.isArray(event.expenseIds) ? event.expenseIds : []) {
        const expense2 = maps[STORES.expenses].get(expenseId);
        if (expense2 && expense2.tripId !== event.tripId) {
          add(
            "itineraryEvents.expenseTripConsistency",
            event.id,
            expenseId,
            "cross-trip-reference"
          );
        }
      }
    }
    counts["payables.expenseTripConsistency"] = 0;
    for (const payable of records(data, STORES.payables)) {
      if (!payable.expenseId) {
        continue;
      }
      const expense2 = maps[STORES.expenses].get(payable.expenseId);
      if (expense2 && expense2.tripId !== payable.tripId) {
        add(
          "payables.expenseTripConsistency",
          payable.id,
          payable.expenseId,
          "cross-trip-reference"
        );
      }
    }
    const referencedPlaces = new Set(
      records(data, STORES.placeVisits).map((record) => record.placeId)
    );
    counts["places.lifecycle"] = 0;
    for (const place of records(data, STORES.places)) {
      if (!referencedPlaces.has(place.id)) {
        add(
          "places.lifecycle",
          place.id,
          place.id,
          "orphan-convenience-entity"
        );
      }
    }
    const referencedCategories = new Set(
      [
        ...records(data, STORES.categoryBudgets).map((record) => record.categoryId),
        ...records(data, STORES.expenses).map((record) => record.categoryId),
        ...records(data, STORES.payables).map((record) => record.categoryId)
      ].filter(Boolean)
    );
    counts["expenseCategories.lifecycle"] = 0;
    for (const category of records(data, STORES.expenseCategories)) {
      if (!referencedCategories.has(category.id)) {
        add(
          "expenseCategories.lifecycle",
          category.id,
          category.id,
          "orphan-convenience-entity"
        );
      }
    }
    return {
      total: details.length,
      counts,
      details
    };
  }

  // src/data/repositories.ts
  var EntityRepository = class {
    constructor(database, store) {
      this.database = database;
      this.store = store;
    }
    async list() {
      return PersistedRecordAdapters.listToDomain(
        this.store,
        await this.database.getAll(this.store)
      );
    }
    async get(id) {
      const record = await this.database.getRecord(this.store, id);
      return record === void 0 ? void 0 : PersistedRecordAdapters.toDomain(this.store, record);
    }
    async save(entity) {
      await this.database.putRecord(
        this.store,
        PersistedRecordAdapters.toPersisted(this.store, entity)
      );
    }
    delete(id) {
      return this.database.deleteRecord(this.store, id);
    }
  };
  var TripScopedRepository = class extends EntityRepository {
    async listForTrip(tripId) {
      return PersistedRecordAdapters.listToDomain(
        this.store,
        await this.database.getAllFromIndex(this.store, "byTripId", tripId)
      );
    }
  };
  var TripRepository = class extends EntityRepository {
    constructor(database) {
      super(database, STORES.trips);
    }
  };
  var TripAggregateRepository = class {
    constructor(database) {
      this.database = database;
    }
    delete(tripId) {
      return this.database.deleteTripAggregate(tripId);
    }
  };
  var InboxRepository = class extends EntityRepository {
    constructor(database) {
      super(database, STORES.inboxItems);
    }
  };
  var WORK_ITEM_KINDS = [
    "preparation",
    "task",
    "goal"
  ];
  var CorrectionRepository = class extends EntityRepository {
    constructor(database) {
      super(database, STORES.corrections);
    }
    /** Several corrections kept or let go together: all or none. */
    replace(save, remove) {
      return this.database.writeAtomically([
        ...save.map((correction) => persistedPut(STORES.corrections, correction)),
        ...remove.map((key3) => ({ kind: "delete", storeName: STORES.corrections, key: key3 }))
      ]);
    }
  };
  var WorkItemRepository = class extends TripScopedRepository {
    constructor(database) {
      super(database, STORES.workItems);
    }
    async listForTripKind(tripId, kind) {
      return (await super.listForTrip(tripId)).filter((item) => item.kind === kind).map(stripKind);
    }
    async getKind(id, kind) {
      const item = await super.get(id);
      return item?.kind === kind ? stripKind(item) : void 0;
    }
    saveKind(kind, entity) {
      if (!WORK_ITEM_KINDS.includes(kind)) {
        throw new Error(`Unknown work-item kind: ${kind}`);
      }
      return super.save({ ...entity, kind });
    }
  };
  function stripKind(item) {
    const { kind: _kind, ...entity } = item;
    return entity;
  }
  var TypedWorkItemRepository = class {
    constructor(repository, kind) {
      this.repository = repository;
      this.kind = kind;
    }
    listForTrip(tripId) {
      return this.repository.listForTripKind(tripId, this.kind);
    }
    get(id) {
      return this.repository.getKind(id, this.kind);
    }
    save(entity) {
      return this.repository.saveKind(this.kind, entity);
    }
    async delete(id) {
      if (await this.repository.getKind(id, this.kind)) {
        await this.repository.delete(id);
      }
    }
  };
  var PreparationRepository = class extends TypedWorkItemRepository {
    constructor(repository) {
      super(repository, "preparation");
    }
  };
  var TaskRepository = class extends TypedWorkItemRepository {
    constructor(repository) {
      super(repository, "task");
    }
  };
  var GoalRepository = class extends TypedWorkItemRepository {
    constructor(repository) {
      super(repository, "goal");
    }
  };
  var HabitRepository = class extends TripScopedRepository {
    constructor(database) {
      super(database, STORES.habits);
    }
    deleteWithCheckIns(id, checkIns) {
      return this.database.writeAtomically([
        ...checkIns.map(
          (checkIn) => ({
            kind: "delete",
            storeName: STORES.habitCheckIns,
            key: checkIn.id
          })
        ),
        { kind: "delete", storeName: STORES.habits, key: id }
      ]);
    }
  };
  var HabitCheckInRepository = class extends TripScopedRepository {
    constructor(database) {
      super(database, STORES.habitCheckIns);
    }
    async listForHabit(habitId) {
      return PersistedRecordAdapters.listToDomain(
        STORES.habitCheckIns,
        await this.database.getAllFromIndex(
          STORES.habitCheckIns,
          "byHabitId",
          habitId
        )
      );
    }
  };
  var ItemRepository = class extends EntityRepository {
    constructor(database) {
      super(database, STORES.items);
    }
  };
  var TripItemRepository = class extends TripScopedRepository {
    constructor(database) {
      super(database, STORES.tripItems);
    }
    /** Saves new permanent items and trip items together: all or nothing. */
    /** Library items and trip items written together, with trip items removed, in one transaction. */
    saveBatch(items, tripItems, removedTripItemIds = []) {
      if (items.length === 0 && tripItems.length === 0 && removedTripItemIds.length === 0) return Promise.resolve();
      return this.database.writeAtomically([
        ...items.map((item) => persistedPut(STORES.items, item)),
        ...tripItems.map((tripItem) => persistedPut(STORES.tripItems, tripItem)),
        ...removedTripItemIds.map((key3) => ({ kind: "delete", storeName: STORES.tripItems, key: key3 }))
      ]);
    }
  };
  var PersonRepository = class extends EntityRepository {
    constructor(database) {
      super(database, STORES.people);
    }
  };
  var EncounterRepository = class extends TripScopedRepository {
    constructor(database) {
      super(database, STORES.encounters);
    }
    saveWithNewPerson(person2, encounter) {
      return this.database.writeAtomically([
        persistedPut(STORES.people, person2),
        persistedPut(STORES.encounters, encounter)
      ]);
    }
  };
  var PlaceRepository = class extends EntityRepository {
    constructor(database) {
      super(database, STORES.places);
    }
  };
  var PlaceVisitRepository = class extends TripScopedRepository {
    constructor(database) {
      super(database, STORES.placeVisits);
    }
    saveWithLifecycle(visit, newPlace, oldPlaceId) {
      return this.database.savePlaceVisitLifecycle(
        PersistedRecordAdapters.toPersisted(STORES.placeVisits, visit),
        newPlace === void 0 ? void 0 : PersistedRecordAdapters.toPersisted(STORES.places, newPlace),
        oldPlaceId
      );
    }
    deleteWithLifecycle(visit) {
      return this.database.deletePlaceVisitLifecycle(
        PersistedRecordAdapters.toPersisted(STORES.placeVisits, visit)
      );
    }
  };
  var JournalRepository = class extends TripScopedRepository {
    constructor(database) {
      super(database, STORES.journalEntries);
    }
  };
  var DocumentRepository = class extends EntityRepository {
    constructor(database) {
      super(database, STORES.documents);
    }
  };
  var ItineraryRepository = class extends TripScopedRepository {
    constructor(database) {
      super(database, STORES.itineraryEvents);
    }
  };
  function persistedPut(storeName, record) {
    return {
      kind: "put",
      storeName,
      record: PersistedRecordAdapters.toPersisted(storeName, record)
    };
  }
  var TripMoneySettingsRepository = class {
    constructor(database) {
      this.database = database;
    }
    async get(tripId) {
      const record = await this.database.getRecord(STORES.tripMoneySettings, tripId);
      return record === void 0 ? void 0 : PersistedRecordAdapters.toDomain(STORES.tripMoneySettings, record);
    }
    async save(settings) {
      await this.database.putRecord(
        STORES.tripMoneySettings,
        PersistedRecordAdapters.toPersisted(STORES.tripMoneySettings, settings)
      );
    }
    commitMoneyRecord(storeName, record, settings, category) {
      const operations = [];
      if (settings) {
        operations.push(persistedPut(STORES.tripMoneySettings, settings));
      }
      if (category) {
        operations.push(persistedPut(STORES.expenseCategories, category));
      }
      operations.push(persistedPut(storeName, record));
      return this.database.writeAtomically(operations);
    }
    saveExpense(settings, category, expense2) {
      return this.commitMoneyRecord(STORES.expenses, expense2, settings, category);
    }
    saveCategoryBudget(settings, category, budget) {
      return this.commitMoneyRecord(
        STORES.categoryBudgets,
        budget,
        settings,
        category
      );
    }
    savePayable(settings, category, payable) {
      return this.commitMoneyRecord(STORES.payables, payable, settings, category);
    }
    savePaidExpense(settings, payable, expense2) {
      const operations = [];
      if (settings) {
        operations.push(persistedPut(STORES.tripMoneySettings, settings));
      }
      operations.push(
        persistedPut(STORES.payables, payable),
        persistedPut(STORES.expenses, expense2)
      );
      return this.database.writeAtomically(operations);
    }
  };
  var ExpenseCategoryRepository = class extends EntityRepository {
    constructor(database) {
      super(database, STORES.expenseCategories);
    }
  };
  var CategoryBudgetRepository = class extends TripScopedRepository {
    constructor(database) {
      super(database, STORES.categoryBudgets);
    }
    async listForCategory(categoryId) {
      return PersistedRecordAdapters.listToDomain(
        STORES.categoryBudgets,
        await this.database.getAllFromIndex(
          STORES.categoryBudgets,
          "byCategoryId",
          categoryId
        )
      );
    }
  };
  var ExpenseRepository = class extends TripScopedRepository {
    constructor(database) {
      super(database, STORES.expenses);
    }
    async listForCategory(categoryId) {
      return PersistedRecordAdapters.listToDomain(
        STORES.expenses,
        await this.database.getAllFromIndex(
          STORES.expenses,
          "byCategoryId",
          categoryId
        )
      );
    }
    /** Spending put back as it was, with its category if that went with it, and its links to plans and payments. */
    restoreWithReferences(expense2, category, itineraryEvents, payables) {
      return this.database.writeAtomically([
        ...category ? [persistedPut(STORES.expenseCategories, category)] : [],
        persistedPut(STORES.expenses, expense2),
        ...itineraryEvents.map((event) => persistedPut(STORES.itineraryEvents, event)),
        ...payables.map((payable) => persistedPut(STORES.payables, payable))
      ]);
    }
    deleteWithReferenceUpdates(id, itineraryEvents, payables) {
      return this.database.writeAtomically([
        { kind: "delete", storeName: STORES.expenses, key: id },
        ...itineraryEvents.map(
          (event) => persistedPut(STORES.itineraryEvents, event)
        ),
        ...payables.map(
          (payable) => persistedPut(STORES.payables, payable)
        )
      ]);
    }
  };
  var PayableRepository = class extends TripScopedRepository {
    constructor(database) {
      super(database, STORES.payables);
    }
    async listForCategory(categoryId) {
      return PersistedRecordAdapters.listToDomain(
        STORES.payables,
        await this.database.getAllFromIndex(
          STORES.payables,
          "byCategoryId",
          categoryId
        )
      );
    }
    /** Money to pay put back as it was, with its category if that went with it. */
    restore(payable, category) {
      return this.database.writeAtomically([
        ...category ? [persistedPut(STORES.expenseCategories, category)] : [],
        persistedPut(STORES.payables, payable)
      ]);
    }
    savePaidWithExpense(payable, expense2) {
      return this.database.writeAtomically([
        persistedPut(STORES.expenses, expense2),
        persistedPut(STORES.payables, payable)
      ]);
    }
  };
  var DEFAULT_CURRENCY_KEY = "settings.defaultCurrency";
  var LAST_EXPORT_KEY = "backup.lastExportedAt";
  var AppSettingsRepository = class {
    constructor(database) {
      this.database = database;
    }
    async getDefaultCurrency() {
      const value = await this.database.getMeta(DEFAULT_CURRENCY_KEY);
      return typeof value === "string" && /^[A-Z]{3}$/.test(value) ? value : "INR";
    }
    setDefaultCurrency(currency) {
      return this.database.setMeta(DEFAULT_CURRENCY_KEY, currency);
    }
    async getLastExportedAt() {
      const value = await this.database.getMeta(LAST_EXPORT_KEY);
      return typeof value === "string" && Number.isFinite(Date.parse(value)) ? value : void 0;
    }
    setLastExportedAt(instant) {
      return this.database.setMeta(LAST_EXPORT_KEY, instant);
    }
  };
  var StorageInfoRepository = class {
    constructor(database) {
      this.database = database;
    }
    healthCheck() {
      return this.database.healthCheck();
    }
  };

  // src/data/backup.ts
  var BACKUP_FORMAT = "ayana.backup";
  var BACKUP_FORMAT_VERSION = 1;
  var BackupContract = Object.freeze({
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_FORMAT_VERSION
  });
  var BACKUP_RECORD_SCHEMAS = Object.freeze({
    [STORES.trips]: { key: "id", required: ["id", "name", "kind", "startDate", "endDate", "timeZone", "createdAt", "updatedAt"], optional: [] },
    [STORES.inboxItems]: { key: "id", required: ["id", "content", "createdAt", "updatedAt"], optional: [] },
    [STORES.corrections]: { key: "id", required: ["id", "text", "kind", "guessed", "createdAt"], optional: [] },
    [STORES.workItems]: { key: "id", required: ["id", "tripId", "kind", "title", "completed", "createdAt", "updatedAt"], optional: ["priority", "dueAt", "note", "completedAt"] },
    [STORES.habits]: { key: "id", required: ["id", "tripId", "title", "cadence", "createdAt", "updatedAt"], optional: [] },
    [STORES.habitCheckIns]: { key: "id", required: ["id", "tripId", "habitId", "date", "createdAt"], optional: [] },
    [STORES.items]: { key: "id", required: ["id", "name", "category", "createdAt", "updatedAt"], optional: ["essential", "defaultQuantity", "guessed"] },
    [STORES.tripItems]: { key: "id", required: ["id", "tripId", "itemId", "state", "quantity", "acquiredDuringTrip", "createdAt", "updatedAt"], optional: ["bag", "location", "notes", "maybe", "toGet", "position"] },
    [STORES.people]: { key: "id", required: ["id", "name", "createdAt", "updatedAt"], optional: ["phone", "email", "otherContact", "socialLink", "notes"] },
    [STORES.encounters]: { key: "id", required: ["id", "tripId", "personId", "createdAt", "updatedAt"], optional: ["occurredAt", "place", "context", "notes", "followUpNote", "fromPlanId"] },
    [STORES.itineraryEvents]: { key: "id", required: ["id", "tripId", "title", "startsAt", "personIds", "documentIds", "expenseIds", "completed", "createdAt", "updatedAt"], optional: ["location", "reminderMinutesBefore", "notes", "timeZone", "allDay", "endDate"] },
    [STORES.documents]: { key: "id", required: ["id", "title", "kind", "reusable", "createdAt", "updatedAt"], optional: ["tripId", "referenceNumber", "externalUrl", "notes"] },
    [STORES.journalEntries]: { key: "id", required: ["id", "tripId", "type", "content", "occurredAt", "createdAt", "updatedAt"], optional: ["pinnedToToday", "importantUntil"] },
    [STORES.places]: { key: "id", required: ["id", "name", "createdAt", "updatedAt"], optional: [] },
    [STORES.placeVisits]: { key: "id", required: ["id", "tripId", "placeId", "createdAt", "updatedAt"], optional: ["occurredAt", "context", "notes"] },
    [STORES.tripMoneySettings]: { key: "tripId", required: ["tripId", "currency", "createdAt", "updatedAt"], optional: ["budgetAmount"] },
    [STORES.expenseCategories]: { key: "id", required: ["id", "name", "createdAt", "updatedAt"], optional: [] },
    [STORES.categoryBudgets]: { key: "id", required: ["id", "tripId", "categoryId", "amount", "createdAt", "updatedAt"], optional: [] },
    [STORES.expenses]: { key: "id", required: ["id", "tripId", "amount", "occurredOn", "createdAt", "updatedAt"], optional: ["categoryId", "place", "note", "paymentMethod"] },
    [STORES.payables]: { key: "id", required: ["id", "tripId", "title", "paid", "createdAt", "updatedAt"], optional: ["amount", "categoryId", "dueDate", "notes", "expenseId"] }
  });
  var BACKUP_TEXT_LIMITS = Object.freeze({
    [STORES.trips]: { name: 120 },
    [STORES.inboxItems]: { content: 1200 },
    [STORES.corrections]: { text: 1200, kind: 20, guessed: 20 },
    [STORES.workItems]: { title: 180, note: 1200 },
    [STORES.habits]: { title: 180 },
    [STORES.items]: { name: 140, category: 80 },
    [STORES.tripItems]: { bag: 100, location: 120, notes: 600 },
    [STORES.people]: { name: 120, phone: 80, email: 180, otherContact: 240, socialLink: 500, notes: 1500 },
    [STORES.encounters]: { place: 180, context: 500, notes: 1500, followUpNote: 500 },
    [STORES.itineraryEvents]: { title: 180, location: 180, notes: 1200 },
    [STORES.documents]: { title: 180, referenceNumber: 180, externalUrl: 1e3, notes: 1500 },
    [STORES.journalEntries]: { content: 6e3 },
    [STORES.places]: { name: 180 },
    [STORES.placeVisits]: { context: 500, notes: 1500 },
    [STORES.expenseCategories]: { name: 80 },
    [STORES.expenses]: { place: 180, note: 1200, paymentMethod: 100 },
    [STORES.payables]: { title: 180, notes: 1200 }
  });
  var BackupValidationError = class extends Error {
    constructor(message, details = []) {
      super(message);
      this.details = details;
      this.name = "BackupValidationError";
    }
  };
  var isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
  var hasOwn2 = (value, key3) => Object.prototype.hasOwnProperty.call(value, key3);
  var isText = (value) => typeof value === "string";
  var isNonEmptyText = (value) => isText(value) && value.trim().length > 0;
  var isInstant = (value) => isText(value) && Number.isFinite(Date.parse(value));
  var isDate = (value) => {
    if (!isText(value) || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return false;
    }
    const date = /* @__PURE__ */ new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  };
  var isTimeZone = (value) => {
    if (!isNonEmptyText(value) || value.length > 64) {
      return false;
    }
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: value }).format();
      return true;
    } catch {
      return false;
    }
  };
  var isCurrencyCode = (value) => isText(value) && /^[A-Z]{3}$/.test(value);
  var isTwoDecimalCurrency = (value) => {
    if (!isCurrencyCode(value)) {
      return false;
    }
    try {
      const options = new Intl.NumberFormat("en", {
        style: "currency",
        currency: value
      }).resolvedOptions();
      return options.minimumFractionDigits === 2 && options.maximumFractionDigits === 2;
    } catch {
      return false;
    }
  };
  var isFiniteNumber = (value) => typeof value === "number" && Number.isFinite(value);
  var isNonNegativeNumber = (value) => isFiniteNumber(value) && value >= 0 && value <= DATA_LIMITS.moneyAmount;
  var isPositiveNumber = (value) => isFiniteNumber(value) && value > 0 && value <= DATA_LIMITS.moneyAmount;
  var isIdArray = (value) => Array.isArray(value) && value.every(isNonEmptyText) && new Set(value).size === value.length;
  var isCanonicalText = (store, field, value) => {
    const limit = BACKUP_TEXT_LIMITS[store]?.[field];
    return limit !== void 0 && isText(value) && value.trim().length > 0 && value.length <= limit;
  };
  function fieldIsValid(store, field, value) {
    if (["id", "tripId", "habitId", "itemId", "personId", "placeId", "categoryId", "expenseId", "fromPlanId"].includes(field)) return isNonEmptyText(value);
    if (["createdAt", "updatedAt", "startsAt", "dueAt", "occurredAt", "completedAt"].includes(field)) return isInstant(value);
    if (["startDate", "endDate", "date", "importantUntil", "occurredOn", "dueDate"].includes(field)) return isDate(value);
    if (field === "timeZone") return isTimeZone(value);
    if (store === STORES.corrections && (field === "kind" || field === "guessed")) return isNonEmptyText(value);
    if (["completed", "acquiredDuringTrip", "reusable", "paid", "pinnedToToday", "essential", "guessed", "maybe", "toGet", "allDay"].includes(field)) return typeof value === "boolean";
    if (field === "budgetAmount") return isNonNegativeNumber(value);
    if (field === "amount") return isPositiveNumber(value);
    if (field === "position") return Number.isInteger(value) && Number(value) >= 0 && Number(value) < 1e5;
    if (field === "quantity" || field === "defaultQuantity") return Number.isInteger(value) && Number(value) > 0 && Number(value) <= DATA_LIMITS.tripItemQuantity;
    if (field === "reminderMinutesBefore") return [0, 15, 30, 60, 120, 1440].includes(Number(value));
    if (["personIds", "documentIds", "expenseIds"].includes(field)) return isIdArray(value);
    if (field === "currency") return isTwoDecimalCurrency(value);
    if (field === "kind") {
      if (store === STORES.trips) return value === "short" || value === "extended";
      if (store === STORES.workItems) return value === "preparation" || value === "task" || value === "goal";
      if (store === STORES.documents) return ["passport", "ticket", "booking", "insurance", "permit", "other"].includes(String(value));
      return isNonEmptyText(value);
    }
    if (field === "cadence") return ["daily", "weekly", "flexible"].includes(String(value));
    if (field === "state") return ["need", "ready", "packed", "with-me", "return-packed", "home"].includes(String(value));
    if (field === "priority") return ["normal", "important"].includes(String(value));
    if (field === "type") return ["journal", "note", "decision", "reflection", "final-reflection"].includes(String(value));
    if (field === "email") {
      return isCanonicalText(store, field, value) && /^\S+@\S+\.\S+$/.test(value);
    }
    if (field === "socialLink" || field === "externalUrl") {
      if (!isCanonicalText(store, field, value)) {
        return false;
      }
      try {
        const url = new URL(value);
        return url.protocol === "http:" || url.protocol === "https:";
      } catch {
        return false;
      }
    }
    return isCanonicalText(store, field, value);
  }
  function validateRecord(store, record, schema, index, errors) {
    if (!isObject(record)) {
      errors.push(`${store}[${index}] must be an object.`);
      return;
    }
    const allowed = /* @__PURE__ */ new Set([...schema.required, ...schema.optional]);
    for (const field of schema.required) {
      if (!hasOwn2(record, field)) {
        errors.push(`${store}[${index}] is missing ${field}.`);
      } else if (!fieldIsValid(store, field, record[field])) {
        errors.push(`${store}[${index}].${field} has an invalid value.`);
      }
    }
    for (const field of schema.optional) {
      if (hasOwn2(record, field) && record[field] !== void 0 && !fieldIsValid(store, field, record[field])) {
        errors.push(`${store}[${index}].${field} has an invalid value.`);
      }
    }
    for (const field of Object.keys(record)) {
      if (!allowed.has(field)) {
        errors.push(`${store}[${index}] contains unsupported field ${field}.`);
      }
    }
    if (store === STORES.documents) {
      if (record.reusable === false && !isNonEmptyText(record.tripId)) {
        errors.push(`${store}[${index}] trip-owned document requires tripId.`);
      }
      if (record.reusable === true && hasOwn2(record, "tripId")) {
        errors.push(`${store}[${index}] reusable document must not contain tripId.`);
      }
    }
    if (store === STORES.workItems) {
      if (record.kind !== "task" && ["priority", "dueAt", "note"].some((field) => hasOwn2(record, field))) {
        errors.push(`${store}[${index}] non-task work item contains task-only fields.`);
      }
    }
    if (store === STORES.trips && typeof record.startDate === "string" && typeof record.endDate === "string" && record.endDate < record.startDate) {
      errors.push(`${store}[${index}] endDate is before startDate.`);
    }
  }
  function validateBackup(value) {
    if (!isObject(value)) {
      throw new BackupValidationError("Backup must be a JSON object.");
    }
    const errors = [];
    if (value.format !== BACKUP_FORMAT) {
      errors.push("Backup format identifier is not recognized.");
    }
    if (value.formatVersion !== BACKUP_FORMAT_VERSION) {
      errors.push(`Backup format version must be ${BACKUP_FORMAT_VERSION}.`);
    }
    if (value.databaseSchemaVersion !== DATABASE_VERSION) {
      errors.push(
        `Backup database schema v${String(value.databaseSchemaVersion ?? "?")} does not match Ayana v${DATABASE_VERSION}.`
      );
    }
    if (!isInstant(value.exportedAt)) {
      errors.push("Backup exportedAt must be a valid timestamp.");
    }
    if (!isObject(value.settings)) {
      errors.push("Backup settings are missing.");
    } else {
      if (!["system", "light", "dark"].includes(String(value.settings.themePreference))) {
        errors.push("Backup theme preference is invalid.");
      }
      if (!isTwoDecimalCurrency(value.settings.defaultCurrency)) {
        errors.push("Backup default currency is invalid for Ayana's two-decimal Money model.");
      }
      for (const field of Object.keys(value.settings)) {
        if (!["themePreference", "defaultCurrency"].includes(field)) {
          errors.push(`Backup settings contain unsupported field ${field}.`);
        }
      }
    }
    if (!isObject(value.data)) {
      errors.push("Backup data is missing.");
    } else {
      const expected = new Set(USER_STORES);
      for (const store of USER_STORES) {
        const storeData = value.data[store];
        if (!Array.isArray(storeData)) {
          errors.push(`Backup data.${store} must be an array.`);
          continue;
        }
        const schema = BACKUP_RECORD_SCHEMAS[store];
        storeData.forEach(
          (record, index) => validateRecord(store, record, schema, index, errors)
        );
        const seen = /* @__PURE__ */ new Set();
        for (const record of storeData) {
          if (!isObject(record)) {
            continue;
          }
          const key3 = record[schema.key];
          if (key3 === void 0 || key3 === null) {
            continue;
          }
          if (seen.has(key3)) {
            errors.push(`${store} contains duplicate primary key ${String(key3)}.`);
          }
          seen.add(key3);
        }
      }
      for (const store of Object.keys(value.data)) {
        if (!expected.has(store)) {
          errors.push(`Backup contains unknown store ${store}.`);
        }
      }
      const integrity = analyzeIntegrity(value.data);
      for (const detail of integrity.details) {
        errors.push(`${detail.relationship}: ${detail.reason}.`);
      }
    }
    if (errors.length > 0) {
      throw new BackupValidationError(
        `Backup validation failed: ${errors.slice(0, 3).join(" ")}`,
        errors
      );
    }
    return value;
  }
  var BackupRepository = class {
    constructor(database) {
      this.database = database;
    }
    async exportData() {
      const entries = await Promise.all(
        USER_STORES.map(async (store) => [store, await this.database.getAll(store)])
      );
      return Object.fromEntries(entries);
    }
    async summary() {
      const records2 = await Promise.all(
        USER_STORES.map((store) => this.database.getAll(store))
      );
      const tripIndex = USER_STORES.indexOf(STORES.trips);
      return {
        recordCount: records2.reduce((total, entries) => total + entries.length, 0),
        tripCount: tripIndex >= 0 ? records2[tripIndex]?.length ?? 0 : 0,
        databaseVersion: DATABASE_VERSION
      };
    }
    async restoreData(data, defaultCurrency) {
      await this.database.replaceUserDataAtomically(data, [
        {
          key: DEFAULT_CURRENCY_KEY,
          value: defaultCurrency,
          updatedAt: (/* @__PURE__ */ new Date()).toISOString()
        }
      ]);
    }
    backupContract() {
      return BackupContract;
    }
    validateBackup(value) {
      return validateBackup(value);
    }
    databaseVersion() {
      return DATABASE_VERSION;
    }
  };

  // src/data/checkpoints.ts
  var CHECKPOINT_DATABASE_NAME = "ayana-checkpoints";
  var CHECKPOINT_STORE = "checkpoints";
  function request(req) {
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error("Checkpoint storage failed."));
    });
  }
  var IndexedDbCheckpointRepository = class {
    constructor(name = CHECKPOINT_DATABASE_NAME) {
      this.name = name;
      this.database = null;
    }
    async save(checkpoint) {
      await this.write((store) => store.put(checkpoint));
    }
    async latest() {
      return (await this.list())[0];
    }
    async list() {
      const database = await this.open();
      const all = await request(database.transaction(CHECKPOINT_STORE, "readonly").objectStore(CHECKPOINT_STORE).getAll());
      return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    async get(id) {
      const database = await this.open();
      return await request(database.transaction(CHECKPOINT_STORE, "readonly").objectStore(CHECKPOINT_STORE).get(id));
    }
    async delete(id) {
      await this.write((store) => store.delete(id));
    }
    async write(operation) {
      const database = await this.open();
      await new Promise((resolve, reject) => {
        const transaction = database.transaction(CHECKPOINT_STORE, "readwrite");
        operation(transaction.objectStore(CHECKPOINT_STORE));
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error ?? new Error("Checkpoint storage failed."));
        transaction.onabort = () => reject(transaction.error ?? new Error("Checkpoint storage was aborted."));
      });
    }
    open() {
      this.database ?? (this.database = new Promise((resolve, reject) => {
        const opening = indexedDB.open(this.name, 1);
        opening.onupgradeneeded = () => {
          if (!opening.result.objectStoreNames.contains(CHECKPOINT_STORE))
            opening.result.createObjectStore(CHECKPOINT_STORE, { keyPath: "id" });
        };
        opening.onsuccess = () => resolve(opening.result);
        opening.onerror = () => reject(opening.error ?? new Error("Checkpoint storage failed to open."));
      }));
      return this.database;
    }
  };

  // src/application/foundation.ts
  var StoragePersistenceService = class {
    async request() {
      const storage = navigator.storage;
      if (!storage || typeof storage.persist !== "function")
        return "unsupported";
      try {
        if (typeof storage.persisted === "function" && await storage.persisted()) {
          return "granted";
        }
        return await storage.persist() ? "granted" : "not-granted";
      } catch {
        return "not-granted";
      }
    }
  };
  var StorageStatusService = class {
    constructor(storageInfo, persistence) {
      this.storageInfo = storageInfo;
      this.persistence = persistence;
    }
    async check() {
      const databaseOk = await this.storageInfo.healthCheck();
      const persistenceStatus = await this.persistence.request();
      return { databaseOk, persistenceStatus };
    }
  };
  var Records = {};
  {
    let createId2 = function(prefix) {
      if (typeof crypto.randomUUID === "function")
        return crypto.randomUUID();
      return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    }, patch2 = function(base, changes) {
      const next = { ...base };
      for (const [key3, value] of Object.entries(changes)) {
        if (value === void 0)
          delete next[key3];
        else
          next[key3] = value;
      }
      return next;
    };
    createId = createId2, patch = patch2;
    Records.createId = createId2;
    async function require2(value, message) {
      const record = await value;
      if (!record)
        throw new Error(message);
      return record;
    }
    Records.require = require2;
    Records.patch = patch2;
    Records.now = () => (/* @__PURE__ */ new Date()).toISOString();
  }
  var createId;
  var patch;
  var Text = {};
  {
    let required2 = function(value, maxLength, emptyMessage, longMessage, makeError, collapseWhitespace = true) {
      const trimmed = value?.trim() ?? "";
      const normalized = collapseWhitespace ? trimmed.replace(/\s+/g, " ") : trimmed.replace(/\r\n?/g, "\n");
      if (!normalized)
        throw makeError(emptyMessage);
      if (normalized.length > maxLength)
        throw makeError(longMessage);
      return normalized;
    }, optional2 = function(value, maxLength, longMessage, makeError, collapseWhitespace = true) {
      const trimmed = value?.trim() ?? "";
      const normalized = collapseWhitespace ? trimmed.replace(/\s+/g, " ") : trimmed.replace(/\r\n?/g, "\n");
      if (normalized.length > maxLength)
        throw makeError(longMessage);
      return normalized || void 0;
    }, key3 = function(value) {
      return value.trim().replace(/\s+/g, " ").toLocaleLowerCase();
    }, assignOptional2 = function(target, key4, value) {
      if (value !== void 0)
        target[key4] = value;
    }, setOptional2 = function(target, key4, value) {
      if (value === void 0)
        delete target[key4];
      else
        target[key4] = value;
    };
    required = required2, optional = optional2, key = key3, assignOptional = assignOptional2, setOptional = setOptional2;
    Text.required = required2;
    Text.optional = optional2;
    Text.key = key3;
    const collator = new Intl.Collator(void 0, { sensitivity: "base" });
    Text.compare = (a, b) => collator.compare(a, b);
    Text.assignOptional = assignOptional2;
    Text.setOptional = setOptional2;
  }
  var required;
  var optional;
  var key;
  var assignOptional;
  var setOptional;
  var Reusable = {};
  {
    let indexByName2 = function(records2, nameOf) {
      return new Map(records2.map((record) => [Text.key(nameOf(record)), record]));
    };
    indexByName = indexByName2;
    Reusable.indexByName = indexByName2;
    async function resolveByName(name, index, create, save) {
      const key3 = Text.key(name);
      const existing = index.get(key3);
      if (existing)
        return { record: existing, created: false };
      const record = create();
      await save(record);
      index.set(key3, record);
      return { record, created: true };
    }
    Reusable.resolveByName = resolveByName;
  }
  var indexByName;
  var Completion = {};
  {
    let summarize3 = function(items) {
      const total = items.length;
      const completed = items.filter((item) => item.completed).length;
      const outstanding = total - completed;
      return {
        total,
        completed,
        outstanding,
        percent: total === 0 ? 0 : Math.round(completed / total * 100),
        complete: total > 0 && outstanding === 0
      };
    };
    summarize = summarize3;
    Completion.summarize = summarize3;
  }
  var summarize;
  var Dates = {};
  {
    let isIsoDate2 = function(value) {
      if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
        return false;
      const [yearText, monthText, dayText] = value.split("-");
      const year = Number(yearText);
      const month = Number(monthText);
      const day = Number(dayText);
      const date = new Date(year, month - 1, day);
      return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
    }, localDateTimeToIso2 = function(value, timeZone, emptyMessage, invalidMessage, makeError) {
      const normalized = value.trim();
      if (!normalized)
        throw makeError(emptyMessage);
      try {
        return Temporal.localDateTimeToInstant(normalized, timeZone);
      } catch {
        throw makeError(invalidMessage);
      }
    }, optionalLocalDateTimeToIso2 = function(value, timeZone, invalidMessage, makeError) {
      const normalized = value?.trim();
      if (!normalized)
        return void 0;
      try {
        return Temporal.localDateTimeToInstant(normalized, timeZone);
      } catch {
        throw makeError(invalidMessage);
      }
    };
    isIsoDate = isIsoDate2, localDateTimeToIso = localDateTimeToIso2, optionalLocalDateTimeToIso = optionalLocalDateTimeToIso2;
    Dates.isIsoDate = isIsoDate2;
    Dates.localDateTimeToIso = localDateTimeToIso2;
    Dates.optionalLocalDateTimeToIso = optionalLocalDateTimeToIso2;
  }
  var isIsoDate;
  var localDateTimeToIso;
  var optionalLocalDateTimeToIso;
  function normalizeCurrencyCode(value) {
    const normalized = value?.trim().toUpperCase() ?? "";
    return /^[A-Z]{3}$/.test(normalized) ? normalized : null;
  }
  function normalizeTwoDecimalCurrencyCode(value) {
    const currency = normalizeCurrencyCode(value);
    if (!currency)
      return null;
    try {
      const options = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions();
      return options.minimumFractionDigits === 2 && options.maximumFractionDigits === 2 ? currency : null;
    } catch {
      return null;
    }
  }
  function memo(limit) {
    const kept2 = /* @__PURE__ */ new Map();
    return (key3, make) => {
      if (kept2.has(key3)) return kept2.get(key3);
      const value = make();
      if (kept2.size >= limit) kept2.clear();
      kept2.set(key3, value);
      return value;
    };
  }
  var Temporal = {};
  {
    let localIsoDate2 = function(date = /* @__PURE__ */ new Date()) {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const day = String(date.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    }, classifyTrip2 = function(trip, today = localIsoDate2()) {
      if (trip.endDate < today)
        return "past";
      if (trip.startDate > today)
        return "upcoming";
      return "active";
    }, dayDistance2 = function(start, end) {
      const [sy, sm, sd] = start.split("-").map(Number);
      const [ey, em, ed] = end.split("-").map(Number);
      return Math.round((Date.UTC(ey ?? 0, (em ?? 1) - 1, ed ?? 1) - Date.UTC(sy ?? 0, (sm ?? 1) - 1, sd ?? 1)) / 864e5);
    }, isoDateAtNoon2 = function(value) {
      const [year, month, day] = value.split("-").map(Number);
      return new Date(year ?? 0, (month ?? 1) - 1, day ?? 1, 12);
    }, addDays2 = function(value, days) {
      const date = isoDateAtNoon2(value);
      date.setDate(date.getDate() + days);
      return localIsoDate2(date);
    }, startOfIsoWeek2 = function(value) {
      const date = isoDateAtNoon2(value);
      const day = date.getDay() || 7;
      date.setDate(date.getDate() - day + 1);
      return localIsoDate2(date);
    }, formatter2 = function(locale, options) {
      return formatters(`${locale ?? ""}|${JSON.stringify(options)}`, () => new Intl.DateTimeFormat(locale, options));
    }, systemTimeZone2 = function() {
      const now2 = Date.now();
      if (systemZone && now2 - systemZone.at < 6e4) return systemZone.zone;
      let zone;
      try {
        zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      } catch {
        zone = "UTC";
      }
      systemZone = { zone, at: now2 };
      return zone;
    }, isValidTimeZone2 = function(value) {
      if (!value || typeof value !== "string") return false;
      if (validZones.has(value)) return true;
      try {
        formatter2("en-US", { timeZone: value }).format(0);
        validZones.add(value);
        return true;
      } catch {
        return false;
      }
    }, normalizeTimeZone2 = function(value, fallback = systemTimeZone2()) {
      const normalized = value?.trim();
      if (!normalized) return fallback;
      if (!isValidTimeZone2(normalized)) throw new RangeError("Invalid IANA time zone.");
      return normalized;
    }, zonedParts2 = function(date, timeZone) {
      return recentParts(`${date.getTime()}|${timeZone}`, () => {
        const parts2 = Object.fromEntries(formatter2("en-CA", {
          timeZone: normalizeTimeZone2(timeZone),
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hourCycle: "h23"
        }).formatToParts(date).filter((part) => part.type !== "literal").map((part) => [part.type, part.value]));
        return { year: Number(parts2.year), month: Number(parts2.month), day: Number(parts2.day), hour: Number(parts2.hour), minute: Number(parts2.minute), second: Number(parts2.second) };
      });
    }, dateInTimeZone2 = function(date = /* @__PURE__ */ new Date(), timeZone = systemTimeZone2()) {
      const parts2 = zonedParts2(date, timeZone);
      const pad2 = (value) => String(value).padStart(2, "0");
      return `${parts2.year}-${pad2(parts2.month)}-${pad2(parts2.day)}`;
    }, instantToTripLocal2 = function(instant, timeZone = systemTimeZone2()) {
      if (!instant) return "";
      const date = instant instanceof Date ? instant : new Date(instant);
      if (Number.isNaN(date.getTime())) return "";
      const parts2 = zonedParts2(date, timeZone);
      const pad2 = (value) => String(value).padStart(2, "0");
      return `${parts2.year}-${pad2(parts2.month)}-${pad2(parts2.day)}T${pad2(parts2.hour)}:${pad2(parts2.minute)}`;
    }, offsetMilliseconds2 = function(date, timeZone) {
      const parts2 = zonedParts2(date, timeZone);
      return Date.UTC(parts2.year, parts2.month - 1, parts2.day, parts2.hour, parts2.minute, parts2.second) - Math.floor(date.getTime() / 1e3) * 1e3;
    }, parseLocalDateTime2 = function(value) {
      const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
      if (!match) throw new RangeError("Invalid local date-time.");
      const [year = 0, month = 1, day = 1, hour = 0, minute = 0] = match.slice(1, 6).map(Number);
      const second = Number(match[6] ?? "0");
      const check = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
      if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day || check.getUTCHours() !== hour || check.getUTCMinutes() !== minute || check.getUTCSeconds() !== second)
        throw new RangeError("Invalid local date-time.");
      return { year, month, day, hour, minute, second };
    }, localDateTimeToInstant2 = function(value, timeZone = systemTimeZone2()) {
      const zone = normalizeTimeZone2(timeZone);
      const target = parseLocalDateTime2(value);
      const localUtc = Date.UTC(target.year, target.month - 1, target.day, target.hour, target.minute, target.second);
      const probes = [-864e5, -432e5, 0, 432e5, 864e5].map((delta) => new Date(localUtc + delta));
      const offsets = [...new Set(probes.map((probe) => offsetMilliseconds2(probe, zone)))];
      const matches = offsets.map((offset) => new Date(localUtc - offset)).filter((candidate) => {
        const parts2 = zonedParts2(candidate, zone);
        return parts2.year === target.year && parts2.month === target.month && parts2.day === target.day && parts2.hour === target.hour && parts2.minute === target.minute && parts2.second === target.second;
      }).sort((a, b) => a.getTime() - b.getTime());
      if (!matches.length) throw new RangeError("This local time does not exist in the selected time zone.");
      return matches[0].toISOString();
    }, resolveEventTimeZone2 = function(event, trip) {
      return normalizeTimeZone2(event?.timeZone, normalizeTimeZone2(trip?.timeZone));
    }, formatTripDateTime2 = function(instant, timeZone, options) {
      return formatter2(void 0, { ...options, timeZone: normalizeTimeZone2(timeZone) }).format(new Date(instant));
    };
    localIsoDate = localIsoDate2, classifyTrip = classifyTrip2, dayDistance = dayDistance2, isoDateAtNoon = isoDateAtNoon2, addDays = addDays2, startOfIsoWeek = startOfIsoWeek2, formatter = formatter2, systemTimeZone = systemTimeZone2, isValidTimeZone = isValidTimeZone2, normalizeTimeZone = normalizeTimeZone2, zonedParts = zonedParts2, dateInTimeZone = dateInTimeZone2, instantToTripLocal = instantToTripLocal2, offsetMilliseconds = offsetMilliseconds2, parseLocalDateTime = parseLocalDateTime2, localDateTimeToInstant = localDateTimeToInstant2, resolveEventTimeZone = resolveEventTimeZone2, formatTripDateTime = formatTripDateTime2;
    Temporal.localIsoDate = localIsoDate2;
    Temporal.classifyTrip = classifyTrip2;
    Temporal.dayDistance = dayDistance2;
    Temporal.isoDateAtNoon = isoDateAtNoon2;
    Temporal.addDays = addDays2;
    Temporal.startOfIsoWeek = startOfIsoWeek2;
    const formatters = memo(200);
    Temporal.formatter = formatter2;
    let systemZone;
    Temporal.systemTimeZone = systemTimeZone2;
    const validZones = /* @__PURE__ */ new Set();
    Temporal.isValidTimeZone = isValidTimeZone2;
    Temporal.normalizeTimeZone = normalizeTimeZone2;
    const recentParts = memo(256);
    Temporal.zonedParts = zonedParts2;
    Temporal.dateInTimeZone = dateInTimeZone2;
    Temporal.instantToTripLocal = instantToTripLocal2;
    Temporal.localDateTimeToInstant = localDateTimeToInstant2;
    Temporal.resolveEventTimeZone = resolveEventTimeZone2;
    Temporal.formatTripDateTime = formatTripDateTime2;
  }
  var localIsoDate;
  var classifyTrip;
  var dayDistance;
  var isoDateAtNoon;
  var addDays;
  var startOfIsoWeek;
  var formatter;
  var systemTimeZone;
  var isValidTimeZone;
  var normalizeTimeZone;
  var zonedParts;
  var dateInTimeZone;
  var instantToTripLocal;
  var offsetMilliseconds;
  var parseLocalDateTime;
  var localDateTimeToInstant;
  var resolveEventTimeZone;
  var formatTripDateTime;
  var DEFAULT_ITEM_CATEGORIES = Object.freeze([
    "Clothing",
    "Footwear",
    "Toiletries",
    "Medicines",
    "Electronics",
    "Documents & money",
    "Books & stationery",
    "Food & snacks",
    "Bedding & linen",
    "Kitchen",
    "Accessories",
    "Bags & organisers",
    "Outdoors & sport",
    "Laundry & cleaning",
    "Baby & kids",
    "Gifts",
    "Miscellaneous"
  ]);
  var ItemCategories = Object.freeze({
    defaults: DEFAULT_ITEM_CATEGORIES,
    value(item) {
      const value = typeof item?.category === "string" ? item.category.trim().replace(/\s+/g, " ") : "";
      return value || "Miscellaneous";
    },
    normalize(value, errorFactory) {
      const normalized = String(value ?? "").trim().replace(/\s+/g, " ") || "Miscellaneous";
      if (normalized.length > 80)
        throw errorFactory("Keep the item category under 80 characters.");
      return normalized;
    },
    list(items) {
      const seen = /* @__PURE__ */ new Set();
      const result = [];
      for (const value of [...DEFAULT_ITEM_CATEGORIES, ...items.map((item) => ItemCategories.value(item))]) {
        const key3 = value.toLocaleLowerCase();
        if (seen.has(key3))
          continue;
        seen.add(key3);
        result.push(value);
      }
      return result;
    }
  });

  // src/application/selectors.ts
  var FAR_FUTURE_INSTANT = "9999-12-31T23:59:59.999Z";
  var FAR_FUTURE_DATE = "9999-12-31";
  var byText = Text.compare;
  var openFirst = (a, b) => a.completed === b.completed ? 0 : a.completed ? 1 : -1;
  var byName = (a, b) => byText(a.name, b.name) || a.id.localeCompare(b.id);
  var plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
  var inStates = (...states) => (entry) => !entry.tripItem.maybe && states.includes(entry.tripItem.state);
  var sum = (values) => values.reduce((total, value) => total + value, 0);
  function indexById(records2) {
    return new Map(records2.map((record) => [record.id, record]));
  }
  function present(value) {
    return value !== void 0 && value !== null;
  }
  function selectPreparation(snapshot) {
    const items = [...snapshot.preparationTasks].sort((a, b) => openFirst(a, b) || a.createdAt.localeCompare(b.createdAt) || byText(a.title, b.title));
    const base = Completion.summarize(items);
    return {
      items,
      summary: { total: base.total, completed: base.completed, outstanding: base.outstanding, completionPercent: base.percent, complete: base.complete }
    };
  }
  function selectTasks(snapshot) {
    const important = (task) => task.priority === "important";
    const items = [...snapshot.tasks].sort((a, b) => openFirst(a, b) || (important(a) === important(b) ? 0 : important(a) ? -1 : 1) || (a.dueAt ?? FAR_FUTURE_INSTANT).localeCompare(b.dueAt ?? FAR_FUTURE_INSTANT) || a.createdAt.localeCompare(b.createdAt) || byText(a.title, b.title));
    const base = Completion.summarize(items);
    return {
      items,
      summary: {
        total: base.total,
        completed: base.completed,
        outstanding: base.outstanding,
        completionPercent: base.percent,
        importantOutstanding: items.filter((task) => !task.completed && important(task)).length,
        scheduledOutstanding: items.filter((task) => !task.completed && Boolean(task.dueAt)).length,
        complete: base.complete
      }
    };
  }
  function emptyPackingCounts() {
    return { need: 0, ready: 0, packed: 0, "with-me": 0, "return-packed": 0, home: 0 };
  }
  function writtenOrder(a, b) {
    const pa = a.tripItem.position;
    const pb = b.tripItem.position;
    if (pa !== void 0 && pb !== void 0 && pa !== pb) return pa - pb;
    if (pa !== void 0 && pb === void 0) return -1;
    if (pa === void 0 && pb !== void 0) return 1;
    return a.tripItem.createdAt.localeCompare(b.tripItem.createdAt) || byText(a.item.name, b.item.name);
  }
  function selectPacking(snapshot) {
    const itemsById = indexById(snapshot.items);
    const entries = snapshot.tripItems.map((tripItem) => {
      const item = itemsById.get(tripItem.itemId);
      return item ? { item, tripItem } : void 0;
    }).filter(present).sort(writtenOrder);
    const onTripIds = new Set(entries.map((entry) => entry.item.id));
    const counts = emptyPackingCounts();
    const decided = entries.filter((entry) => !entry.tripItem.maybe);
    decided.forEach(({ tripItem }) => {
      counts[tripItem.state] += 1;
    });
    const total = decided.length;
    const notPacked = counts.need + counts.ready;
    const departureReady = total - notPacked;
    return {
      entries,
      library: [...snapshot.items].sort((a, b) => byText(ItemCategories.value(a), ItemCategories.value(b)) || byText(a.name, b.name)).map((item) => ({ item, onTrip: onTripIds.has(item.id) })),
      categories: ItemCategories.list(snapshot.items),
      summary: { total, notPacked, departureReady, completionPercent: total === 0 ? 0 : Math.round(departureReady / total * 100), counts }
    };
  }
  var CADENCE_RANK = { daily: 0, weekly: 1, flexible: 2 };
  function selectGoalsHabits(snapshot) {
    const goals = [...snapshot.goals].sort((a, b) => openFirst(a, b) || a.createdAt.localeCompare(b.createdAt) || byText(a.title, b.title));
    const habits = [...snapshot.habits].sort((a, b) => CADENCE_RANK[a.cadence] - CADENCE_RANK[b.cadence] || a.createdAt.localeCompare(b.createdAt) || byText(a.title, b.title));
    const goalSummary = Completion.summarize(goals);
    return {
      goals,
      habits,
      summary: {
        goalsTotal: goalSummary.total,
        goalsCompleted: goalSummary.completed,
        goalsOutstanding: goalSummary.outstanding,
        goalCompletionPercent: goalSummary.percent,
        habitsTotal: habits.length,
        dailyHabits: habits.filter((habit) => habit.cadence === "daily").length,
        weeklyHabits: habits.filter((habit) => habit.cadence === "weekly").length,
        flexibleHabits: habits.filter((habit) => habit.cadence === "flexible").length
      }
    };
  }
  function selectMoneySummary(snapshot, now2, timeZone = Temporal.systemTimeZone()) {
    if (snapshot.moneyCatalog)
      return snapshot.moneyCatalog;
    const settings = snapshot.moneySettings ?? {
      tripId: snapshot.tripId,
      currency: snapshot.defaultCurrency || "INR",
      createdAt: now2.toISOString(),
      updatedAt: now2.toISOString()
    };
    const categoryById = indexById(snapshot.expenseCategories);
    const expenseById = indexById(snapshot.expenses);
    const expenses = snapshot.expenses.map((expense2) => {
      const category = expense2.categoryId ? categoryById.get(expense2.categoryId) : void 0;
      return category ? { expense: expense2, category } : { expense: expense2 };
    }).sort((a, b) => b.expense.occurredOn.localeCompare(a.expense.occurredOn) || b.expense.createdAt.localeCompare(a.expense.createdAt));
    const payables = snapshot.payables.map((payable) => {
      const category = payable.categoryId ? categoryById.get(payable.categoryId) : void 0;
      const linkedExpense = payable.expenseId ? expenseById.get(payable.expenseId) : void 0;
      return { payable, ...category ? { category } : {}, ...linkedExpense ? { linkedExpense } : {} };
    }).sort((a, b) => Number(a.payable.paid) - Number(b.payable.paid) || (a.payable.dueDate ?? FAR_FUTURE_DATE).localeCompare(b.payable.dueDate ?? FAR_FUTURE_DATE) || a.payable.title.localeCompare(b.payable.title));
    const actualByCategory = /* @__PURE__ */ new Map();
    let uncategorizedActual = 0;
    snapshot.expenses.forEach((expense2) => {
      if (!expense2.categoryId)
        uncategorizedActual += expense2.amount;
      else
        actualByCategory.set(expense2.categoryId, (actualByCategory.get(expense2.categoryId) ?? 0) + expense2.amount);
    });
    const budgetByCategory = new Map(snapshot.categoryBudgets.map((budget) => [budget.categoryId, budget]));
    const relevantCategoryIds = /* @__PURE__ */ new Set([
      ...snapshot.categoryBudgets.map((budget) => budget.categoryId),
      ...snapshot.expenses.flatMap((expense2) => expense2.categoryId ? [expense2.categoryId] : [])
    ]);
    const categorySummaries = [...relevantCategoryIds].map((categoryId) => {
      const category = categoryById.get(categoryId);
      if (!category)
        return void 0;
      const budget = budgetByCategory.get(categoryId);
      const actual2 = actualByCategory.get(categoryId) ?? 0;
      return { category, actual: actual2, ...budget ? { budget, remaining: budget.amount - actual2 } : {} };
    }).filter(present).sort((a, b) => byText(a.category.name, b.category.name));
    const categoryManagement = snapshot.expenseCategories.map((category) => {
      const budgetCount = snapshot.categoryBudgets.filter((budget) => budget.categoryId === category.id).length;
      const expenseCount = snapshot.expenses.filter((expense2) => expense2.categoryId === category.id).length;
      const payableCount = snapshot.payables.filter((payable) => payable.categoryId === category.id).length;
      return { category, budgetCount, expenseCount, payableCount, referenceCount: budgetCount + expenseCount + payableCount };
    }).sort((a, b) => byText(a.category.name, b.category.name));
    const actual = sum(snapshot.expenses.map((expense2) => expense2.amount));
    const today = Temporal.dateInTimeZone(now2, timeZone);
    const outstandingPayables = snapshot.payables.filter((payable) => !payable.paid);
    return {
      tripId: snapshot.tripId,
      settings,
      expenses,
      payables,
      categories: [...snapshot.expenseCategories].sort((a, b) => byText(a.name, b.name)),
      categorySummaries,
      categoryManagement,
      uncategorizedActual,
      currencyLocked: settings.budgetAmount !== void 0 || snapshot.categoryBudgets.length > 0 || snapshot.expenses.length > 0 || snapshot.payables.length > 0,
      summary: {
        actual,
        allocated: sum(snapshot.categoryBudgets.map((budget) => budget.amount)),
        spentToday: sum(snapshot.expenses.filter((expense2) => expense2.occurredOn === today).map((expense2) => expense2.amount)),
        payableCount: outstandingPayables.length,
        payableAmount: sum(outstandingPayables.map((payable) => payable.amount ?? 0)),
        ...settings.budgetAmount !== void 0 ? { planned: settings.budgetAmount, remaining: settings.budgetAmount - actual } : {}
      }
    };
  }
  function selectItinerary(snapshot, now2, trip) {
    const timeZone = trip.timeZone ?? Temporal.systemTimeZone();
    const money2 = selectMoneySummary(snapshot, now2, timeZone);
    const peopleById = indexById(snapshot.people);
    const documentsById = indexById(snapshot.documents);
    const expensesById = new Map(money2.expenses.map((entry) => [entry.expense.id, entry]));
    const events = [...snapshot.itineraryEvents].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    const entries = events.map((event) => ({
      event,
      timeZone: Temporal.resolveEventTimeZone(event, trip),
      people: event.personIds.map((id) => peopleById.get(id)).filter(present),
      documents: event.documentIds.map((id) => documentsById.get(id)).filter(present),
      expenses: (event.expenseIds ?? []).map((id) => expensesById.get(id)).filter(present)
    }));
    const nowIso = now2.toISOString();
    const upcoming = events.filter((event) => !event.completed && event.startsAt >= nowIso);
    const next = upcoming[0];
    return {
      entries,
      peopleOptions: [...snapshot.people].sort(byName),
      expenseOptions: money2.expenses,
      summary: {
        total: events.length,
        completed: events.filter((event) => Boolean(event.completed)).length,
        upcoming: upcoming.length,
        past: events.filter((event) => event.startsAt < nowIso).length,
        ...next ? { nextStartsAt: next.startsAt, nextTimeZone: Temporal.resolveEventTimeZone(next, trip) } : {}
      },
      timeZone
    };
  }
  function selectRemember(snapshot, trip) {
    const peopleById = indexById(snapshot.people);
    const placesById = indexById(snapshot.places);
    const journal = [...snapshot.journalEntries].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
    const finalReflection = journal.find((entry) => entry.type === "final-reflection");
    const journalEntries = journal.filter((entry) => entry.type !== "final-reflection");
    const newestFirst = (a, b) => (b.occurredAt ?? b.createdAt).localeCompare(a.occurredAt ?? a.createdAt);
    const encounters = snapshot.encounters.map((encounter) => {
      const person2 = peopleById.get(encounter.personId);
      return person2 ? { encounter, person: person2 } : void 0;
    }).filter(present).sort((a, b) => newestFirst(a.encounter, b.encounter));
    const places = snapshot.placeVisits.map((visit) => {
      const place = placesById.get(visit.placeId);
      return place ? { visit, place } : void 0;
    }).filter(present).sort((a, b) => newestFirst(a.visit, b.visit));
    return {
      timeZone: trip.timeZone ?? Temporal.systemTimeZone(),
      journalEntries,
      encounters,
      places,
      peopleOptions: [...snapshot.people].sort(byName),
      placeOptions: [...snapshot.places].sort(byName),
      summary: { journalEntries: journalEntries.length, peopleMet: encounters.length, placesVisited: places.length, hasFinalReflection: Boolean(finalReflection) },
      ...finalReflection ? { finalReflection } : {}
    };
  }
  function selectImportantNotes(journalEntries, today) {
    return journalEntries.filter((entry) => entry.type !== "final-reflection" && entry.pinnedToToday && (!entry.importantUntil || entry.importantUntil >= today)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  function taskDueDate(task, timeZone) {
    return task.dueAt ? Temporal.dateInTimeZone(new Date(task.dueAt), timeZone) : void 0;
  }
  var dueBy = (task, timeZone, cutoff) => {
    const due = taskDueDate(task, timeZone);
    return due !== void 0 && due <= cutoff;
  };
  function reminderWindow(event) {
    const startMs = new Date(event.startsAt).getTime();
    const minutes = event.reminderMinutesBefore ?? 0;
    return { startMs, triggerMs: startMs - minutes * 6e4, visibleUntilMs: minutes === 0 ? startMs + 15 * 6e4 : startMs };
  }
  function reminderIsActive(event, now2) {
    if (event.completed || event.reminderMinutesBefore === void 0) return false;
    const window2 = reminderWindow(event);
    return now2.getTime() >= window2.triggerMs && now2.getTime() <= window2.visibleUntilMs;
  }
  function inHabitPeriod(checkInDate, referenceDate, cadence) {
    if (cadence === "daily" || cadence === "flexible")
      return checkInDate === referenceDate;
    const start = Temporal.startOfIsoWeek(referenceDate);
    const end = Temporal.addDays(start, 6);
    return checkInDate >= start && checkInDate <= end;
  }
  function habitStatuses(habits, checkIns, today, active) {
    return [...habits].sort((a, b) => CADENCE_RANK[a.cadence] - CADENCE_RANK[b.cadence] || byText(a.title, b.title)).map((habit) => ({
      habit,
      satisfied: checkIns.some((checkIn) => checkIn.habitId === habit.id && inHabitPeriod(checkIn.date, today, habit.cadence)),
      due: active && habit.cadence !== "flexible",
      periodLabel: habit.cadence === "daily" ? "Today" : habit.cadence === "weekly" ? "This week" : "Optional today"
    }));
  }
  function selectTripStatus(snapshot, trip, reference = /* @__PURE__ */ new Date()) {
    const now2 = reference instanceof Date ? reference : Temporal.isoDateAtNoon(reference);
    const timeZone = trip.timeZone ?? Temporal.systemTimeZone();
    const today = Temporal.dateInTimeZone(now2, timeZone);
    const temporal = Temporal.classifyTrip(trip, today);
    const phase = temporal === "upcoming" ? "departure" : temporal === "past" ? "closure" : today === trip.endDate ? "return" : "active";
    const preparation = selectPreparation(snapshot);
    const tasks = selectTasks(snapshot);
    const packing = selectPacking(snapshot);
    const money2 = selectMoneySummary(snapshot, now2, timeZone);
    const preparationOutstanding = preparation.items.filter((task) => !task.completed).length;
    const packingOutstandingByPhase = {
      departure: packing.entries.filter(inStates("need", "ready")).length,
      active: packing.entries.filter(inStates("need", "ready", "packed")).length,
      return: packing.entries.filter(inStates("with-me", "packed")).length,
      closure: packing.entries.filter(inStates("packed", "with-me", "return-packed")).length
    };
    const openTasks = tasks.items.filter((task) => !task.completed);
    const tasksOutstandingByPhase = {
      departure: openTasks.filter((task) => dueBy(task, timeZone, trip.startDate)).length,
      active: openTasks.filter((task) => dueBy(task, timeZone, today)).length,
      return: openTasks.filter((task) => dueBy(task, timeZone, trip.endDate)).length,
      closure: openTasks.length
    };
    const payables = money2.payables.map((entry) => entry.payable);
    const unpaidDueBy = (cutoff) => payables.filter((payable) => !payable.paid && Boolean(payable.dueDate) && (payable.dueDate ?? "") <= cutoff).length;
    const payablesOutstandingByPhase = {
      departure: unpaidDueBy(trip.startDate),
      active: unpaidDueBy(today),
      return: payables.filter((payable) => !payable.paid && (!payable.dueDate || payable.dueDate <= trip.endDate)).length,
      closure: payables.filter((payable) => !payable.paid).length
    };
    const habitsOutstanding = phase === "active" ? habitStatuses(snapshot.habits, snapshot.habitCheckIns, today, true).filter((habit) => habit.due && !habit.satisfied).length : 0;
    const remindersOutstanding = phase === "active" ? snapshot.itineraryEvents.filter((event) => reminderIsActive(event, now2)).length : 0;
    const overBudget = phase === "active" && money2.summary.remaining !== void 0 && money2.summary.remaining < 0;
    const packingOutstanding = packingOutstandingByPhase[phase];
    const tasksOutstanding = tasksOutstandingByPhase[phase];
    const payablesOutstanding = payablesOutstandingByPhase[phase];
    const issues = [];
    let status;
    if (phase === "departure") {
      if (preparationOutstanding) issues.push(`${plural(preparationOutstanding, "preparation task", "preparation tasks")}`);
      if (packingOutstanding) issues.push(`${plural(packingOutstanding, "item", "items")} not departure-ready`);
      if (tasksOutstanding) issues.push(`${plural(tasksOutstanding, "task", "tasks")} due by departure`);
      if (payablesOutstanding) issues.push(`${plural(payablesOutstanding, "payment", "payments")} due by departure`);
      const relevantTotal = preparation.items.length + packing.summary.total + tasks.items.filter((task) => dueBy(task, timeZone, trip.startDate)).length + payables.filter((payable) => Boolean(payable.dueDate) && (payable.dueDate ?? "") <= trip.startDate).length;
      status = relevantTotal === 0 ? "not-started" : issues.length === 0 ? "ready" : "needs-attention";
    } else if (phase === "active") {
      if (preparationOutstanding) issues.push(`${preparationOutstanding} unresolved preparation ${preparationOutstanding === 1 ? "item" : "items"}`);
      if (tasksOutstanding) issues.push(`${tasksOutstanding} due ${tasksOutstanding === 1 ? "task" : "tasks"}`);
      if (habitsOutstanding) issues.push(`${habitsOutstanding} due ${habitsOutstanding === 1 ? "habit" : "habits"}`);
      if (packingOutstanding) issues.push(`${packingOutstanding} ${packingOutstanding === 1 ? "item needs" : "items need"} attention`);
      if (remindersOutstanding) issues.push(`${remindersOutstanding} active ${remindersOutstanding === 1 ? "reminder" : "reminders"}`);
      if (payablesOutstanding) issues.push(`${payablesOutstanding} due ${payablesOutstanding === 1 ? "payment" : "payments"}`);
      if (overBudget) issues.push("trip budget exceeded");
      status = issues.length ? "needs-attention" : "in-progress";
    } else if (phase === "return") {
      if (packingOutstanding) issues.push(`${plural(packingOutstanding, "item", "items")} still need return action`);
      if (tasksOutstanding) issues.push(`${plural(tasksOutstanding, "task", "tasks")} due by return`);
      if (payablesOutstanding) issues.push(`${plural(payablesOutstanding, "payment", "payments")} due by return`);
      status = issues.length ? "needs-attention" : "ready";
    } else {
      if (packingOutstanding) issues.push(`${packingOutstanding} carried ${packingOutstanding === 1 ? "item is" : "items are"} not confirmed home`);
      if (tasksOutstanding) issues.push(`${tasksOutstanding} open ${tasksOutstanding === 1 ? "task" : "tasks"}`);
      if (payablesOutstanding) issues.push(`${payablesOutstanding} outstanding ${payablesOutstanding === 1 ? "payment" : "payments"}`);
      status = issues.length ? "needs-attention" : "complete";
    }
    return {
      status,
      phase,
      issues,
      preparationTotal: preparation.items.length,
      preparationOutstanding,
      packingTotal: packing.summary.total,
      packingOutstanding,
      tasksTotal: tasks.items.length,
      tasksOutstanding,
      habitsOutstanding,
      remindersOutstanding,
      payablesTotal: payables.length,
      payablesOutstanding,
      spentToday: money2.summary.spentToday,
      ...money2.summary.remaining !== void 0 ? { remainingBudget: money2.summary.remaining } : {}
    };
  }
  function selectTravel(snapshot, trip, now2) {
    const timeZone = trip.timeZone ?? Temporal.systemTimeZone();
    const today = Temporal.dateInTimeZone(now2, timeZone);
    const preparation = selectPreparation(snapshot);
    const tasks = selectTasks(snapshot);
    const packing = selectPacking(snapshot);
    const itinerary = selectItinerary(snapshot, now2, trip);
    const goalsHabits = selectGoalsHabits(snapshot);
    const money2 = selectMoneySummary(snapshot, now2, timeZone);
    const tripStatus = selectTripStatus(snapshot, trip, now2);
    const importantNotes = selectImportantNotes(snapshot.journalEntries, today);
    const status = Temporal.classifyTrip(trip, today);
    const active = status === "active";
    const eventDate = (entry) => Temporal.dateInTimeZone(new Date(entry.event.startsAt), entry.timeZone);
    const todayEvents = itinerary.entries.filter((entry) => eventDate(entry) === today);
    const upcoming = itinerary.entries.filter((entry) => !entry.event.completed && new Date(entry.event.startsAt).getTime() >= now2.getTime());
    const upcomingEvents = upcoming.filter((entry) => eventDate(entry) !== today).slice(0, 4);
    const habits = habitStatuses(goalsHabits.habits, snapshot.habitCheckIns, today, active);
    const packingAttention = packing.entries.filter(inStates("need", "ready", "packed"));
    const withMe = packing.entries.filter(inStates("with-me"));
    const activeReminders = itinerary.entries.filter((entry) => reminderIsActive(entry.event, now2)).map((entry) => {
      const window2 = reminderWindow(entry.event);
      return {
        entry,
        triggerAt: new Date(window2.triggerMs).toISOString(),
        minutesUntilStart: Math.max(0, Math.ceil((window2.startMs - now2.getTime()) / 6e4))
      };
    }).sort((a, b) => a.entry.event.startsAt.localeCompare(b.entry.event.startsAt));
    const duePayables = money2.payables.filter(({ payable }) => !payable.paid && Boolean(payable.dueDate) && (payable.dueDate ?? "") <= today);
    const dueHabits = habits.filter((habit) => habit.due);
    const preparationOutstanding = preparation.items.filter((task) => !task.completed);
    const tasksOutstanding = tasks.items.filter((task) => !task.completed);
    const goalsOutstanding = goalsHabits.goals.filter((goal) => !goal.completed);
    const nextEvent = upcoming[0];
    return {
      trip,
      context: {
        status,
        today,
        dayCount: Temporal.dayDistance(trip.startDate, trip.endDate) + 1,
        ...active ? { dayNumber: Temporal.dayDistance(trip.startDate, today) + 1 } : {}
      },
      summary: {
        taskCount: tasksOutstanding.length,
        goalCount: goalsOutstanding.length,
        preparationAttentionCount: preparationOutstanding.length,
        habitsDue: dueHabits.length,
        habitsSatisfied: dueHabits.filter((habit) => habit.satisfied).length,
        itemAttentionCount: packingAttention.length,
        withMeCount: withMe.length,
        reminderCount: activeReminders.length,
        importantNoteCount: importantNotes.length,
        spentToday: money2.summary.spentToday,
        payableDueCount: duePayables.length,
        ...money2.summary.remaining !== void 0 ? { remainingBudget: money2.summary.remaining } : {},
        ...nextEvent ? { nextEvent } : {}
      },
      todayEvents,
      upcomingEvents,
      preparationOutstanding,
      preparationCompleted: preparation.items.filter((task) => task.completed),
      tasksOutstanding,
      tasksCompleted: tasks.items.filter((task) => task.completed),
      goalsOutstanding,
      goalsCompleted: goalsHabits.goals.filter((goal) => goal.completed),
      habits,
      packingAttention,
      withMe,
      activeReminders,
      importantNotes,
      duePayables,
      money: money2,
      tripStatus
    };
  }
  var TripSelectors = Object.freeze({
    selectPreparation,
    selectTasks,
    selectPacking,
    selectGoalsHabits,
    selectMoneySummary,
    selectItinerary,
    selectRemember,
    selectTripStatus,
    selectTravel
  });

  // src/application/things/knowledge.ts
  var CATEGORY_KEYWORDS = [
    ["Electronics", ["charger", "cable", "adapter", "adaptor", "phone", "laptop", "tablet", "ipad", "kindle", "headphone", "earphone", "earbuds", "airpods", "power bank", "powerbank", "camera", "battery", "batteries", "usb", "plug", "watch", "speaker", "hard drive", "sd card", "tripod", "mouse", "keyboard"]],
    ["Clothing", ["shirt", "t-shirt", "tee", "trouser", "pants", "jeans", "shorts", "dress", "skirt", "sock", "underwear", "jacket", "coat", "sweater", "hoodie", "scarf", "hat", "cap", "swimsuit", "swimwear", "belt", "gloves", "kurta", "saree", "pyjama", "pajama", "raincoat"]],
    ["Footwear", ["shoe", "sandal", "slipper", "boots", "sneakers"]],
    ["Toiletries", ["toothbrush", "toothpaste", "floss", "shampoo", "conditioner", "soap", "body wash", "deodorant", "razor", "shaver", "comb", "brush", "moisturiser", "moisturizer", "lotion", "sunscreen", "sunblock", "sun cream", "lip balm", "perfume", "cologne", "towel", "makeup", "cleanser", "hair tie", "nail clipper", "tissues", "wipes", "sanitizer", "sanitiser"]],
    ["Medicines", ["medicine", "tablet", "pills", "paracetamol", "ibuprofen", "aspirin", "antacid", "antihistamine", "inhaler", "insulin", "vitamins", "bandage", "band-aid", "plaster", "first aid", "ors", "prescription", "eye drops", "mosquito", "repellent"]],
    ["Documents & money", ["passport", "visa", "ticket", "boarding pass", "id card", "licence", "license", "insurance", "wallet", "cards", "cash", "itinerary", "aadhaar", "pan card", "forex"]],
    ["Books & stationery", ["book", "notebook", "journal", "pen"]]
  ];
  var ESCAPE = /[.*+?^${}()|[\]\\]/g;
  var MATCHERS = CATEGORY_KEYWORDS.map(([category, keywords]) => ({
    category,
    pattern: new RegExp(`\\b(${keywords.map((keyword) => keyword.replace(ESCAPE, "\\$&")).join("|")})s?\\b`, "i")
  }));
  function guessItemCategory(name) {
    const normalized = name.trim();
    if (!normalized) return void 0;
    if (/\b(pain|headache|fever|allergy)\b/i.test(normalized)) return "Medicines";
    return MATCHERS.find(({ pattern }) => pattern.test(normalized))?.category;
  }
  var STARTER_ITEMS = [
    { name: "Passport", category: "Documents & money", essential: true },
    { name: "Wallet", category: "Documents & money", essential: true },
    { name: "Phone", category: "Electronics", essential: true },
    { name: "Phone charger", category: "Electronics", essential: true },
    { name: "Power bank", category: "Electronics", essential: false },
    { name: "Travel adapter", category: "Electronics", essential: false },
    { name: "Earphones", category: "Electronics", essential: true },
    { name: "Laptop", category: "Electronics", essential: false },
    { name: "Laptop charger", category: "Electronics", essential: false },
    { name: "Toothbrush", category: "Toiletries", essential: true },
    { name: "Toothpaste", category: "Toiletries", essential: true },
    { name: "Deodorant", category: "Toiletries", essential: true },
    { name: "Sunscreen", category: "Toiletries", essential: false },
    { name: "Razor", category: "Toiletries", essential: false },
    { name: "Glasses", category: "Accessories", essential: false },
    { name: "Medicines", category: "Medicines", essential: true },
    { name: "T-shirts", category: "Clothing", essential: true },
    { name: "Underwear", category: "Clothing", essential: true },
    { name: "Socks", category: "Clothing", essential: true },
    { name: "Sleepwear", category: "Clothing", essential: false },
    { name: "Jacket", category: "Clothing", essential: false },
    { name: "Comfortable shoes", category: "Footwear", essential: false },
    { name: "Water bottle", category: "Kitchen", essential: false },
    { name: "House keys", category: "Documents & money", essential: true }
  ];

  // src/application/language/text.ts
  var pad = (value) => String(value).padStart(2, "0");
  var tidy = (text) => text.replace(/\s+/g, " ").replace(/^[\s,.;:–-]+|[\s,.;:–-]+$/g, "").trim();
  var sentence = (text) => {
    const cleaned = tidy(text);
    return cleaned ? cleaned.charAt(0).toLocaleUpperCase() + cleaned.slice(1) : cleaned;
  };
  var meaningful = (text) => /[\p{L}\p{N}]/u.test(text);
  function withoutLeading(text, drop) {
    const words2 = text.trimStart().split(/(\s+)/);
    let at = 0;
    while (at < words2.length && (/^\s*$/.test(words2[at] ?? "") || drop(words2[at] ?? ""))) at += 1;
    const rest = words2.slice(at).join("");
    return rest.trim() ? rest : text;
  }

  // src/application/things/lines.ts
  var TO_GET_PREFIX = /^(?:buy|get|borrow)\s+(?:a\s+|an\s+|some\s+|new\s+)?/i;
  var TO_GET_NOTE = /^(?:to\s+)?(?:buy|get|borrow|find)$/i;
  function thingFrom(raw) {
    let text = tidy(raw.replace(/^(?:pack|bring|take|carry|don'?t forget)\s+(?:my\s+|the\s+)?/i, ""));
    const getPrefix = TO_GET_PREFIX.exec(text);
    if (getPrefix) text = tidy(text.slice(getPrefix[0].length));
    const maybe = /\?+$/.test(text);
    text = tidy(text.replace(/\?+$/, ""));
    const noteMatch = /^(.*?)\s*\(([^)]+)\)\s*$/.exec(text);
    const noteText = noteMatch?.[2] && !/^\d{1,3}$/.test(noteMatch[2].trim()) ? tidy(noteMatch[2]) : void 0;
    if (noteText !== void 0 && noteMatch?.[1]) text = tidy(noteMatch[1]);
    const toGet = Boolean(getPrefix) || noteText !== void 0 && TO_GET_NOTE.test(noteText);
    const leading = /^(\d{1,3})\s*x?\s+(.+)$/i.exec(text);
    const trailing = leading ? null : /^(.+?)\s*(?:x\s*(\d{1,3})|\((\d{1,3})\))$/i.exec(text);
    const quantity = Number(leading?.[1] ?? trailing?.[2] ?? trailing?.[3] ?? 1);
    const name = sentence(leading?.[2] ?? trailing?.[1] ?? text);
    if (!name) return void 0;
    const category = guessItemCategory(name);
    return {
      name,
      ...quantity > 1 ? { quantity } : {},
      ...maybe ? { maybe: true } : {},
      ...noteText && !TO_GET_NOTE.test(noteText) ? { note: noteText } : {},
      ...category ? { category } : {},
      ...toGet ? { toGet: true } : {}
    };
  }
  var GROUP_HEADING = /^([^,:\d][^,:]{0,38}?)\s*(?::|\s[-–—]\s)\s*(.+)$/;
  function splitList(body) {
    const parts2 = [];
    let depth = 0;
    let start = 0;
    for (let index = 0; index < body.length; index += 1) {
      const char = body[index];
      if (char === "(") depth += 1;
      else if (char === ")") depth = Math.max(0, depth - 1);
      if (depth > 0) continue;
      const rest = body.slice(index);
      const separator = /^(?:\s*[,;]\s*|\s+[-–—]\s+)/.exec(rest);
      if (separator && (char === "," || char === ";" || /\s/.test(char ?? ""))) {
        parts2.push(body.slice(start, index));
        index += separator[0].length - 1;
        start = index + 1;
      }
    }
    parts2.push(body.slice(start));
    return parts2;
  }
  function parseThingsLine(input) {
    const text = tidy(input);
    const heading = GROUP_HEADING.exec(text);
    const group = heading?.[1] && heading[2] ? sentence(heading[1]) : void 0;
    const body = heading?.[2] && group ? heading[2] : text;
    const items = splitList(body).map(thingFrom).filter((item) => item !== void 0);
    if (!items.length || !group && items.length < 2) return void 0;
    return { ...group ? { group } : {}, items };
  }
  function parseList(text) {
    return text.split(/\r?\n/).flatMap((raw) => {
      const line = tidy(raw.replace(/^\s*[-*•]\s+/, ""));
      if (!line) return [];
      const heading = GROUP_HEADING.exec(line);
      const group = heading?.[1] && heading[2] ? sentence(heading[1]) : void 0;
      const body = group && heading?.[2] ? heading[2] : line;
      const items = splitList(body).map(thingFrom).filter((item) => item !== void 0);
      return items.length ? [{ ...group ? { group } : {}, items }] : [];
    });
  }
  function writeThing(thing2) {
    return [
      thing2.toGet ? "buy " : "",
      thing2.quantity && thing2.quantity > 1 ? `${thing2.quantity} ` : "",
      thing2.name,
      thing2.note ? ` (${thing2.note.replace(/[()]/g, "")})` : "",
      thing2.maybe ? "?" : ""
    ].join("");
  }

  // src/application/astronomy.ts
  var astronomy_exports = {};
  __export(astronomy_exports, {
    SHOWERS: () => SHOWERS,
    SUN_HORIZON: () => SUN_HORIZON,
    englishPhase: () => englishPhase,
    moonAt: () => moonAt,
    moonEvents: () => moonEvents,
    moonUp: () => moonUp,
    norm180: () => norm180,
    norm360: () => norm360,
    radiantAt: () => radiantAt,
    refraction: () => refraction,
    showerAt: () => showerAt,
    skyStage: () => skyStage,
    solarNoon: () => solarNoon,
    sunAt: () => sunAt,
    sunEvents: () => sunEvents,
    tithiAt: () => tithiAt,
    tithiName: () => tithiName,
    whenElongation: () => whenElongation
  });
  var D2R = Math.PI / 180;
  var R2D = 180 / Math.PI;
  var sin = (d) => Math.sin(d * D2R);
  var cos = (d) => Math.cos(d * D2R);
  var tan = (d) => Math.tan(d * D2R);
  var asin = (x) => Math.asin(Math.max(-1, Math.min(1, x))) * R2D;
  var acos = (x) => Math.acos(Math.max(-1, Math.min(1, x))) * R2D;
  var atan2 = (y, x) => Math.atan2(y, x) * R2D;
  var norm360 = (a) => (a % 360 + 360) % 360;
  var norm180 = (a) => {
    const b = norm360(a);
    return b > 180 ? b - 360 : b;
  };
  var julian = (ms) => ms / 864e5 + 24405875e-1;
  var DELTA_T = 69;
  var HOUR = 36e5;
  var DAY = 864e5;
  function sunEcliptic(jdTT) {
    const T = (jdTT - 2451545) / 36525;
    const L0 = 280.46646 + 36000.76983 * T + 3032e-7 * T * T;
    const M = 357.52911 + 35999.05029 * T - 1537e-7 * T * T;
    const e = 0.016708634 - 42037e-9 * T;
    const C = (1.914602 - 4817e-6 * T - 14e-6 * T * T) * sin(M) + (0.019993 - 101e-6 * T) * sin(2 * M) + 289e-6 * sin(3 * M);
    const nu = M + C;
    const R = 1.000001018 * (1 - e * e) / (1 + e * cos(nu));
    const omega = 125.04 - 1934.136 * T;
    const lambda = L0 + C - 569e-5 - 478e-5 * sin(omega);
    const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (59e-5 - 1813e-6 * T))) / 60) / 60;
    return { longitude: norm360(lambda), distance: R, obliquity: eps0 + 256e-5 * cos(omega) };
  }
  var LR = [
    [0, 0, 1, 0, 6288774, -20905355],
    [2, 0, -1, 0, 1274027, -3699111],
    [2, 0, 0, 0, 658314, -2955968],
    [0, 0, 2, 0, 213618, -569925],
    [0, 1, 0, 0, -185116, 48888],
    [0, 0, 0, 2, -114332, -3149],
    [2, 0, -2, 0, 58793, 246158],
    [2, -1, -1, 0, 57066, -152138],
    [2, 0, 1, 0, 53322, -170733],
    [2, -1, 0, 0, 45758, -204586],
    [0, 1, -1, 0, -40923, -129620],
    [1, 0, 0, 0, -34720, 108743],
    [0, 1, 1, 0, -30383, 104755],
    [2, 0, 0, -2, 15327, 10321],
    [0, 0, 1, 2, -12528, 0],
    [0, 0, 1, -2, 10980, 79661],
    [4, 0, -1, 0, 10675, -34782],
    [0, 0, 3, 0, 10034, -23210],
    [4, 0, -2, 0, 8548, -21636],
    [2, 1, -1, 0, -7888, 24208],
    [2, 1, 0, 0, -6766, 30824],
    [1, 0, -1, 0, -5163, -8379],
    [1, 1, 0, 0, 4987, -16675],
    [2, -1, 1, 0, 4036, -12831],
    [2, 0, 2, 0, 3994, -10445],
    [4, 0, 0, 0, 3861, -11650],
    [2, 0, -3, 0, 3665, 14403],
    [0, 1, -2, 0, -2689, -7003],
    [2, 0, -1, 2, -2602, 0],
    [2, -1, -2, 0, 2390, 10056],
    [1, 0, 1, 0, -2348, 6322],
    [2, -2, 0, 0, 2236, -9884],
    [0, 1, 2, 0, -2120, 5751],
    [0, 2, 0, 0, -2069, 0],
    [2, -2, -1, 0, 2048, -4950],
    [2, 0, 1, -2, -1773, 4130],
    [2, 0, 0, 2, -1595, 0],
    [4, -1, -1, 0, 1215, -3958],
    [0, 0, 2, 2, -1110, 0],
    [3, 0, -1, 0, -892, 3258],
    [2, 1, 1, 0, -810, 2616],
    [4, -1, -2, 0, 759, -1897],
    [0, 2, -1, 0, -713, -2117],
    [2, 2, -1, 0, -700, 2354]
  ];
  var LB = [
    [0, 0, 0, 1, 5128122],
    [0, 0, 1, 1, 280602],
    [0, 0, 1, -1, 277693],
    [2, 0, 0, -1, 173237],
    [2, 0, -1, 1, 55413],
    [2, 0, -1, -1, 46271],
    [2, 0, 0, 1, 32573],
    [0, 0, 2, 1, 17198],
    [2, 0, 1, -1, 9266],
    [0, 0, 2, -1, 8822],
    [2, -1, 0, -1, 8216],
    [2, 0, -2, -1, 4324],
    [2, 0, 1, 1, 4200],
    [2, 1, 0, -1, -3359],
    [2, -1, -1, 1, 2463],
    [2, -1, 0, 1, 2211],
    [2, -1, -1, -1, 2065],
    [0, 1, -1, -1, -1870],
    [4, 0, -1, -1, 1828],
    [0, 1, 0, 1, -1794],
    [0, 0, 0, 3, -1749],
    [0, 1, -1, 1, -1565],
    [1, 0, 0, 1, -1491],
    [0, 1, 1, 1, -1475],
    [0, 1, 1, -1, -1410],
    [0, 1, 0, -1, -1344],
    [1, 0, 0, -1, -1335],
    [0, 0, 3, 1, 1107],
    [4, 0, 0, -1, 1021],
    [4, 0, -1, 1, 833]
  ];
  function moonEcliptic(jdTT) {
    const T = (jdTT - 2451545) / 36525, T2 = T * T, T3 = T2 * T, T4 = T3 * T;
    const Lp = 218.3164477 + 481267.88123421 * T - 15786e-7 * T2 + T3 / 538841 - T4 / 65194e3;
    const D = 297.8501921 + 445267.1114034 * T - 18819e-7 * T2 + T3 / 545868 - T4 / 113065e3;
    const M = 357.5291092 + 35999.0502909 * T - 1536e-7 * T2 + T3 / 2449e4;
    const Mp = 134.9633964 + 477198.8675055 * T + 87414e-7 * T2 + T3 / 69699 - T4 / 14712e3;
    const F = 93.272095 + 483202.0175233 * T - 36539e-7 * T2 - T3 / 3526e3 + T4 / 86331e4;
    const A1 = 119.75 + 131.849 * T, A2 = 53.09 + 479264.29 * T, A3 = 313.45 + 481266.484 * T;
    const E = 1 - 2516e-6 * T - 74e-7 * T2;
    const eccentricity = (m) => Math.abs(m) === 1 ? E : Math.abs(m) === 2 ? E * E : 1;
    let sl = 0, sr = 0, sb = 0;
    for (const [d, m, mp, f, l, r] of LR) {
      const a = d * D + m * M + mp * Mp + f * F;
      sl += l * eccentricity(m) * sin(a);
      sr += r * eccentricity(m) * cos(a);
    }
    for (const [d, m, mp, f, b] of LB) sb += b * eccentricity(m) * sin(d * D + m * M + mp * Mp + f * F);
    sl += 3958 * sin(A1) + 1962 * sin(Lp - F) + 318 * sin(A2);
    sb += -2235 * sin(Lp) + 382 * sin(A3) + 175 * sin(A1 - F) + 175 * sin(A1 + F) + 127 * sin(Lp - Mp) - 115 * sin(Lp + Mp);
    const omega = 125.04452 - 1934.136261 * T, Ls = 280.4665 + 36000.7698 * T;
    const nutation = (-17.2 * sin(omega) - 1.32 * sin(2 * Ls) - 0.23 * sin(2 * Lp) + 0.21 * sin(2 * omega)) / 3600;
    return { longitude: norm360(Lp + sl / 1e6 + nutation), latitude: sb / 1e6, distance: 385000.56 + sr / 1e3 };
  }
  function equatorial(longitude, latitude, obliquity) {
    return {
      ra: norm360(atan2(sin(longitude) * cos(obliquity) - tan(latitude) * sin(obliquity), cos(longitude))),
      dec: asin(sin(latitude) * cos(obliquity) + cos(latitude) * sin(obliquity) * sin(longitude))
    };
  }
  function siderealTime(jdUT) {
    const T = (jdUT - 2451545) / 36525;
    return norm360(280.46061837 + 360.98564736629 * (jdUT - 2451545) + 387933e-9 * T * T - T * T * T / 3871e4);
  }
  function horizontal(ra, dec, lat, lon, jdUT) {
    const H = norm180(siderealTime(jdUT) + lon - ra);
    return {
      hourAngle: H,
      altitude: asin(sin(lat) * sin(dec) + cos(lat) * cos(dec) * cos(H)),
      azimuth: norm360(atan2(sin(H), cos(H) * sin(lat) - tan(dec) * cos(lat)) + 180)
    };
  }
  function refraction(altitude) {
    return altitude < -1.5 ? 0 : 1.02 / Math.tan((altitude + 10.3 / (altitude + 5.11)) * D2R) / 60;
  }
  function sunAt(ms, lat, lon) {
    const jdUT = julian(ms);
    const s = sunEcliptic(jdUT + DELTA_T / 86400);
    const eq = equatorial(s.longitude, 0, s.obliquity);
    return { ...horizontal(eq.ra, eq.dec, lat, lon, jdUT), rightAscension: eq.ra, declination: eq.dec };
  }
  function moonAt(ms, lat, lon) {
    const jdUT = julian(ms), jdTT = jdUT + DELTA_T / 86400;
    const s = sunEcliptic(jdTT), m = moonEcliptic(jdTT);
    const sunEq = equatorial(s.longitude, 0, s.obliquity), eq = equatorial(m.longitude, m.latitude, s.obliquity);
    const h = horizontal(eq.ra, eq.dec, lat, lon, jdUT);
    const parallax = asin(6378.14 / m.distance);
    const elongation = norm360(m.longitude - s.longitude);
    const psi = acos(cos(m.latitude) * cos(m.longitude - s.longitude));
    const sunKm = s.distance * 1495978707e-1;
    const phaseAngle = atan2(sunKm * sin(psi), m.distance - sunKm * cos(psi));
    const brightLimb = norm360(atan2(cos(sunEq.dec) * sin(sunEq.ra - eq.ra), sin(sunEq.dec) * cos(eq.dec) - cos(sunEq.dec) * sin(eq.dec) * cos(sunEq.ra - eq.ra)));
    const parallactic = atan2(sin(h.hourAngle), tan(lat) * cos(eq.dec) - sin(eq.dec) * cos(h.hourAngle));
    return {
      hourAngle: h.hourAngle,
      azimuth: h.azimuth,
      geocentricAltitude: h.altitude,
      altitude: h.altitude - parallax * cos(h.altitude),
      rightAscension: eq.ra,
      declination: eq.dec,
      parallax,
      lit: (1 + cos(phaseAngle)) / 2,
      waxing: elongation < 180,
      elongation,
      brightLimb,
      parallactic
    };
  }
  function crossings(f, t0, t1, step = 6e5) {
    const out = [];
    let a = t0, fa = f(a);
    for (let b = t0 + step; b < t1 + step; b += step) {
      const end = Math.min(b, t1), fb = f(end);
      if (fa <= 0 !== fb <= 0) {
        let lo = a, hi = end, flo = fa;
        for (let n = 0; n < 22; n += 1) {
          const mid = (lo + hi) / 2, fm = f(mid);
          if (flo <= 0 === fm <= 0) {
            lo = mid;
            flo = fm;
          } else hi = mid;
        }
        out.push({ at: (lo + hi) / 2, rising: fa <= 0 });
      }
      a = end;
      fa = fb;
      if (end >= t1) break;
    }
    return out;
  }
  var SUN_HORIZON = -0.8333;
  var moonHorizon = (parallax) => 0.7275 * parallax - 0.5667;
  function sunEvents(t0, t1, lat, lon) {
    return crossings((t) => sunAt(t, lat, lon).altitude - SUN_HORIZON, t0, t1);
  }
  function moonEvents(t0, t1, lat, lon) {
    return crossings((t) => {
      const m = moonAt(t, lat, lon);
      return m.geocentricAltitude - moonHorizon(m.parallax);
    }, t0, t1);
  }
  function moonUp(moon) {
    return moon.geocentricAltitude > moonHorizon(moon.parallax);
  }
  function solarNoon(t0, t1, lat, lon) {
    return crossings((t) => sunAt(t, lat, lon).hourAngle, t0, t1).find((c) => c.rising)?.at;
  }
  var TITHIS = ["Pratipada", "Dwitiya", "Tritiya", "Chaturthi", "Panchami", "Shashthi", "Saptami", "Ashtami", "Navami", "Dashami", "Ekadashi", "Dwadashi", "Trayodashi", "Chaturdashi"];
  function tithiName(index) {
    if (index === 14) return "Purnima";
    if (index === 29) return "Amavasya";
    return `${index < 15 ? "Shukla" : "Krishna"} ${TITHIS[index % 15] ?? ""}`;
  }
  var elongationAt = (ms) => moonAt(ms, 0, 0).elongation;
  function tithiAt(ms) {
    const index = Math.floor(elongationAt(ms) / 12), target = (index + 1) * 12;
    const end = crossings((t) => norm180(elongationAt(t) - target), ms, ms + 30 * HOUR, HOUR).find((c) => c.rising);
    return { index, name: tithiName(index), ...end ? { ends: end.at } : {} };
  }
  function whenElongation(degrees, from) {
    return crossings((t) => norm180(elongationAt(t) - degrees), from, from + 31 * DAY, 6 * HOUR).find((c) => c.rising)?.at;
  }
  function englishPhase(moon) {
    const e = moon.elongation;
    const name = e < 6 || e > 354 ? "New moon" : Math.abs(e - 180) < 6 ? "Full moon" : Math.abs(e - 90) < 6 ? "First quarter" : Math.abs(e - 270) < 6 ? "Last quarter" : `${moon.waxing ? "Waxing" : "Waning"} ${moon.lit < 0.5 ? "crescent" : "gibbous"}`;
    return { name, percent: Math.round(moon.lit * 100) };
  }
  var SHOWERS = [
    { name: "Quadrantids", peak: [1, 3], width: 2, ra: 230, dec: 49, zhr: 110 },
    { name: "Lyrids", peak: [4, 22], width: 3, ra: 271, dec: 34, zhr: 18 },
    { name: "Eta Aquariids", peak: [5, 6], width: 6, ra: 338, dec: -1, zhr: 50 },
    { name: "Delta Aquariids", peak: [7, 30], width: 8, ra: 340, dec: -16, zhr: 25 },
    { name: "Perseids", peak: [8, 12], width: 8, ra: 48, dec: 58, zhr: 100 },
    { name: "Orionids", peak: [10, 21], width: 6, ra: 95, dec: 16, zhr: 20 },
    { name: "Leonids", peak: [11, 17], width: 3, ra: 152, dec: 22, zhr: 15 },
    { name: "Geminids", peak: [12, 14], width: 4, ra: 112, dec: 33, zhr: 150 }
  ];
  function showerAt(ms) {
    const year = new Date(ms).getUTCFullYear();
    let best;
    for (const shower of SHOWERS) {
      for (const y of [year - 1, year, year + 1]) {
        const days = (ms - Date.UTC(y, shower.peak[0] - 1, shower.peak[1])) / DAY;
        if (Math.abs(days) > shower.width) continue;
        const strength = 1 - Math.abs(days) / shower.width;
        if (!best || strength * shower.zhr > best.strength * best.zhr) best = { ...shower, strength, atPeak: Math.abs(days) < 1 };
      }
    }
    return best;
  }
  function radiantAt(shower, ms, lat, lon) {
    return horizontal(shower.ra, shower.dec, lat, lon, julian(ms));
  }
  function skyStage(sunAltitude) {
    if (sunAltitude >= 6) return "day";
    if (sunAltitude >= -0.83) return "golden";
    if (sunAltitude >= -6) return "civil";
    if (sunAltitude >= -12) return "nautical";
    if (sunAltitude >= -18) return "astronomical";
    return "night";
  }

  // src/application/land.ts
  var IMAGINED = [
    { name: "green hills", form: "hills", high: false, climate: "Cfb", dress: "green", sea: false, boulders: false, terraces: false },
    { name: "meadow", form: "plains", high: false, climate: "Cfb", dress: "green", sea: false, boulders: false, terraces: false },
    { name: "alpine", form: "mountains", high: true, climate: "Dfc", dress: "cold", sea: false, boulders: false, terraces: false },
    { name: "palm coast", form: "plains", high: false, climate: "Am", dress: "tropical", sea: true, boulders: false, terraces: false },
    { name: "tea terraces", form: "hills", high: false, climate: "Cwb", dress: "tropical", sea: false, boulders: false, terraces: true },
    { name: "boulder hills", form: "hills", high: false, climate: "BSh", dress: "dry", sea: false, boulders: true, terraces: false }
  ];
  function seedOf(text) {
    let hash = 2166136261;
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }
  function imaginedLand(journeySeed) {
    const { name, ...facts } = IMAGINED[seedOf(`${journeySeed}·imagined`) % IMAGINED.length];
    return { ...facts, neutral: false, imagined: name };
  }
  var range = (from, to) => {
    const months = [];
    for (let m = from; ; m = m % 12 + 1) {
      months.push(m);
      if (m === to) break;
    }
    return months;
  };
  function seasonsOf(climate, high, latitude) {
    const far = Math.abs(latitude) >= 50;
    const spring = far ? range(4, 5) : range(3, 5), autumn = far ? range(9, 10) : range(9, 11);
    const group = climate[0] ?? "C", second = climate[1] ?? "", hot = climate.endsWith("h");
    if (climate === "Af") return {};
    if (group === "A") return { wet: range(6, 9), hot: range(3, 5) };
    if (group === "B") return hot ? { hot: range(5, 8) } : high ? { snow: range(11, 3) } : { hot: range(6, 7) };
    if (group === "C" && second === "s") return { ...high ? { snow: range(12, 2) } : {}, hot: range(6, 8), autumn, spring };
    if (group === "C" && second === "w") return { ...high ? { snow: range(12, 2) } : {}, wet: range(7, 9), autumn: range(10, 11), spring: range(3, 4) };
    if (group === "C") return { ...high ? { snow: range(12, 2) } : {}, autumn, spring };
    if (group === "D") return { snow: range(12, 3), ...second === "w" ? { wet: range(7, 8) } : {}, autumn: range(9, 10), spring: range(4, 5) };
    return { snow: range(10, 5) };
  }
  function seasonAt(facts, latitude, month) {
    const local = latitude < 0 ? (month + 5) % 12 + 1 : month;
    const seasons = seasonsOf(facts.climate, facts.high, latitude);
    return ["snow", "wet", "hot", "autumn", "spring"].find((season) => seasons[season]?.includes(local));
  }
  function fallsOn(facts, latitude, longitude, date) {
    const month = Number(date.slice(5, 7));
    const season = seasonAt(facts, latitude, month);
    if (season !== "wet" && season !== "snow") return void 0;
    const local = latitude < 0 ? (month + 5) % 12 + 1 : month;
    const months = seasonsOf(facts.climate, facts.high, latitude)[season] ?? [];
    const edge = months[0] === local || months[months.length - 1] === local;
    const chance = edge ? 0.55 : 0.85;
    const roll = seedOf(`${date}·${Math.round(latitude)}·${Math.round(longitude)}`) / 4294967296;
    return roll < chance ? season === "wet" ? "rain" : "snow" : void 0;
  }

  // src/application/zone-cities.ts
  var ZONE_TABLE = "Africa/Abidjan|5.32|-4.03;Africa/Accra|5.55|-0.22;Africa/Addis_Ababa|9.03|38.7;Africa/Algiers|36.78|3.05;Africa/Asmara|15.33|38.88;Africa/Bamako|12.65|-8;Africa/Bangui|4.37|18.58;Africa/Banjul|13.47|-16.65;Africa/Bissau|11.85|-15.58;Africa/Blantyre|-15.78|35;Africa/Brazzaville|-4.27|15.28;Africa/Bujumbura|-3.38|29.37;Africa/Cairo|30.05|31.25;Africa/Casablanca|33.65|-7.58;Africa/Ceuta|35.88|-5.32;Africa/Conakry|9.52|-13.72;Africa/Dakar|14.67|-17.43;Africa/Dar_es_Salaam|-6.8|39.28;Africa/Djibouti|11.6|43.15;Africa/Douala|4.05|9.7;Africa/El_Aaiun|27.15|-13.2;Africa/Freetown|8.5|-13.25;Africa/Gaborone|-24.65|25.92;Africa/Harare|-17.83|31.05;Africa/Johannesburg|-26.25|28;Africa/Juba|4.85|31.62;Africa/Kampala|0.32|32.42;Africa/Khartoum|15.6|32.53;Africa/Kigali|-1.95|30.07;Africa/Kinshasa|-4.3|15.3;Africa/Lagos|6.45|3.4;Africa/Libreville|0.38|9.45;Africa/Lome|6.13|1.22;Africa/Luanda|-8.8|13.23;Africa/Lubumbashi|-11.67|27.47;Africa/Lusaka|-15.42|28.28;Africa/Malabo|3.75|8.78;Africa/Maputo|-25.97|32.58;Africa/Maseru|-29.47|27.5;Africa/Mbabane|-26.3|31.1;Africa/Mogadishu|2.07|45.37;Africa/Monrovia|6.3|-10.78;Africa/Nairobi|-1.28|36.82;Africa/Ndjamena|12.12|15.05;Africa/Niamey|13.52|2.12;Africa/Nouakchott|18.1|-15.95;Africa/Ouagadougou|12.37|-1.52;Africa/Porto-Novo|6.48|2.62;Africa/Sao_Tome|0.33|6.73;Africa/Tripoli|32.9|13.18;Africa/Tunis|36.8|10.18;Africa/Windhoek|-22.57|17.1;America/Adak|51.88|-176.66;America/Anchorage|61.22|-149.9;America/Anguilla|18.2|-63.07;America/Antigua|17.05|-61.8;America/Araguaina|-7.2|-48.2;America/Argentina/Buenos_Aires|-34.6|-58.45;America/Argentina/Catamarca|-28.47|-65.78;America/Argentina/Cordoba|-31.4|-64.18;America/Argentina/Jujuy|-24.18|-65.3;America/Argentina/La_Rioja|-29.43|-66.85;America/Argentina/Mendoza|-32.88|-68.82;America/Argentina/Rio_Gallegos|-51.63|-69.22;America/Argentina/Salta|-24.78|-65.42;America/Argentina/San_Juan|-31.53|-68.52;America/Argentina/San_Luis|-33.32|-66.35;America/Argentina/Tucuman|-26.82|-65.22;America/Argentina/Ushuaia|-54.8|-68.3;America/Aruba|12.5|-69.97;America/Asuncion|-25.27|-57.67;America/Atikokan|48.76|-91.62;America/Bahia|-12.98|-38.52;America/Bahia_Banderas|20.8|-105.25;America/Barbados|13.1|-59.62;America/Belem|-1.45|-48.48;America/Belize|17.5|-88.2;America/Blanc-Sablon|51.42|-57.12;America/Boa_Vista|2.82|-60.67;America/Bogota|4.6|-74.08;America/Boise|43.61|-116.2;America/Cambridge_Bay|69.11|-105.05;America/Campo_Grande|-20.45|-54.62;America/Cancun|21.08|-86.77;America/Caracas|10.5|-66.93;America/Cayenne|4.93|-52.33;America/Cayman|19.3|-81.38;America/Chicago|41.85|-87.65;America/Chihuahua|28.63|-106.08;America/Ciudad_Juarez|31.73|-106.48;America/Costa_Rica|9.93|-84.08;America/Coyhaique|-45.57|-72.07;America/Creston|49.1|-116.52;America/Cuiaba|-15.58|-56.08;America/Curacao|12.18|-69;America/Danmarkshavn|76.77|-18.67;America/Dawson|64.07|-139.42;America/Dawson_Creek|55.77|-120.23;America/Denver|39.74|-104.98;America/Detroit|42.33|-83.05;America/Dominica|15.3|-61.4;America/Edmonton|53.55|-113.47;America/Eirunepe|-6.67|-69.87;America/El_Salvador|13.7|-89.2;America/Fort_Nelson|58.8|-122.7;America/Fortaleza|-3.72|-38.5;America/Glace_Bay|46.2|-59.95;America/Goose_Bay|53.33|-60.42;America/Grand_Turk|21.47|-71.13;America/Grenada|12.05|-61.75;America/Guadeloupe|16.23|-61.53;America/Guatemala|14.63|-90.52;America/Guayaquil|-2.17|-79.83;America/Guyana|6.8|-58.17;America/Halifax|44.65|-63.6;America/Havana|23.13|-82.37;America/Hermosillo|29.07|-110.97;America/Indiana/Indianapolis|39.77|-86.16;America/Indiana/Knox|41.3|-86.62;America/Indiana/Marengo|38.38|-86.34;America/Indiana/Petersburg|38.49|-87.28;America/Indiana/Tell_City|37.95|-86.76;America/Indiana/Vevay|38.75|-85.07;America/Indiana/Vincennes|38.68|-87.53;America/Indiana/Winamac|41.05|-86.6;America/Inuvik|68.35|-133.72;America/Iqaluit|63.73|-68.47;America/Jamaica|17.97|-76.79;America/Juneau|58.3|-134.42;America/Kentucky/Louisville|38.25|-85.76;America/Kentucky/Monticello|36.83|-84.85;America/Kralendijk|12.15|-68.28;America/La_Paz|-16.5|-68.15;America/Lima|-12.05|-77.05;America/Los_Angeles|34.05|-118.24;America/Lower_Princes|18.05|-63.05;America/Maceio|-9.67|-35.72;America/Managua|12.15|-86.28;America/Manaus|-3.13|-60.02;America/Marigot|18.07|-63.08;America/Martinique|14.6|-61.08;America/Matamoros|25.83|-97.5;America/Mazatlan|23.22|-106.42;America/Menominee|45.11|-87.61;America/Merida|20.97|-89.62;America/Metlakatla|55.13|-131.58;America/Mexico_City|19.4|-99.15;America/Miquelon|47.05|-56.33;America/Moncton|46.1|-64.78;America/Monterrey|25.67|-100.32;America/Montevideo|-34.91|-56.21;America/Montserrat|16.72|-62.22;America/Nassau|25.08|-77.35;America/New_York|40.71|-74.01;America/Nome|64.5|-165.41;America/Noronha|-3.85|-32.42;America/North_Dakota/Beulah|47.26|-101.78;America/North_Dakota/Center|47.12|-101.3;America/North_Dakota/New_Salem|46.85|-101.41;America/Nuuk|64.18|-51.73;America/Ojinaga|29.57|-104.42;America/Panama|8.97|-79.53;America/Paramaribo|5.83|-55.17;America/Phoenix|33.45|-112.07;America/Port_of_Spain|10.65|-61.52;America/Port-au-Prince|18.53|-72.33;America/Porto_Velho|-8.77|-63.9;America/Puerto_Rico|18.47|-66.11;America/Punta_Arenas|-53.15|-70.92;America/Rankin_Inlet|62.82|-92.08;America/Recife|-8.05|-34.9;America/Regina|50.4|-104.65;America/Resolute|74.7|-94.83;America/Rio_Branco|-9.97|-67.8;America/Santarem|-2.43|-54.87;America/Santiago|-33.45|-70.67;America/Santo_Domingo|18.47|-69.9;America/Sao_Paulo|-23.53|-46.62;America/Scoresbysund|70.48|-21.97;America/Sitka|57.18|-135.3;America/St_Barthelemy|17.88|-62.85;America/St_Johns|47.57|-52.72;America/St_Kitts|17.3|-62.72;America/St_Lucia|14.02|-61;America/St_Thomas|18.35|-64.93;America/St_Vincent|13.15|-61.23;America/Swift_Current|50.28|-107.83;America/Tegucigalpa|14.1|-87.22;America/Thule|76.57|-68.78;America/Tijuana|32.53|-117.02;America/Toronto|43.65|-79.38;America/Tortola|18.45|-64.62;America/Vancouver|49.27|-123.12;America/Whitehorse|60.72|-135.05;America/Winnipeg|49.88|-97.15;America/Yakutat|59.55|-139.73;Antarctica/Casey|-66.28|110.52;Antarctica/Davis|-68.58|77.97;Antarctica/DumontDUrville|-66.67|140.02;Antarctica/Macquarie|-54.5|158.95;Antarctica/Mawson|-67.6|62.88;Antarctica/McMurdo|-77.83|166.6;Antarctica/Palmer|-64.8|-64.1;Antarctica/Rothera|-67.57|-68.13;Antarctica/Syowa|-69.01|39.59;Antarctica/Troll|-72.01|2.53;Antarctica/Vostok|-78.4|106.9;Arctic/Longyearbyen|78|16;Asia/Aden|12.75|45.2;Asia/Almaty|43.25|76.95;Asia/Amman|31.95|35.93;Asia/Anadyr|64.75|177.48;Asia/Aqtau|44.52|50.27;Asia/Aqtobe|50.28|57.17;Asia/Ashgabat|37.95|58.38;Asia/Atyrau|47.12|51.93;Asia/Baghdad|33.35|44.42;Asia/Bahrain|26.38|50.58;Asia/Baku|40.38|49.85;Asia/Bangkok|13.75|100.52;Asia/Barnaul|53.37|83.75;Asia/Beirut|33.88|35.5;Asia/Bishkek|42.9|74.6;Asia/Brunei|4.93|114.92;Asia/Chita|52.05|113.47;Asia/Colombo|6.93|79.85;Asia/Damascus|33.5|36.3;Asia/Dhaka|23.72|90.42;Asia/Dili|-8.55|125.58;Asia/Dubai|25.3|55.3;Asia/Dushanbe|38.58|68.8;Asia/Famagusta|35.12|33.95;Asia/Gaza|31.5|34.47;Asia/Hebron|31.53|35.1;Asia/Ho_Chi_Minh|10.75|106.67;Asia/Hong_Kong|22.28|114.15;Asia/Hovd|48.02|91.65;Asia/Irkutsk|52.27|104.33;Asia/Jakarta|-6.17|106.8;Asia/Jayapura|-2.53|140.7;Asia/Jerusalem|31.78|35.22;Asia/Kabul|34.52|69.2;Asia/Kamchatka|53.02|158.65;Asia/Karachi|24.87|67.05;Asia/Kathmandu|27.72|85.32;Asia/Khandyga|62.66|135.55;Asia/Kolkata|22.53|88.37;Asia/Krasnoyarsk|56.02|92.83;Asia/Kuala_Lumpur|3.17|101.7;Asia/Kuching|1.55|110.33;Asia/Kuwait|29.33|47.98;Asia/Macau|22.2|113.54;Asia/Magadan|59.57|150.8;Asia/Makassar|-5.12|119.4;Asia/Manila|14.59|120.97;Asia/Muscat|23.6|58.58;Asia/Nicosia|35.17|33.37;Asia/Novokuznetsk|53.75|87.12;Asia/Novosibirsk|55.03|82.92;Asia/Omsk|55|73.4;Asia/Oral|51.22|51.35;Asia/Phnom_Penh|11.55|104.92;Asia/Pontianak|-0.03|109.33;Asia/Pyongyang|39.02|125.75;Asia/Qatar|25.28|51.53;Asia/Qostanay|53.2|63.62;Asia/Qyzylorda|44.8|65.47;Asia/Riyadh|24.63|46.72;Asia/Sakhalin|46.97|142.7;Asia/Samarkand|39.67|66.8;Asia/Seoul|37.55|126.97;Asia/Shanghai|31.23|121.47;Asia/Singapore|1.28|103.85;Asia/Srednekolymsk|67.47|153.72;Asia/Taipei|25.05|121.5;Asia/Tashkent|41.33|69.3;Asia/Tbilisi|41.72|44.82;Asia/Tehran|35.67|51.43;Asia/Thimphu|27.47|89.65;Asia/Tokyo|35.65|139.74;Asia/Tomsk|56.5|84.97;Asia/Ulaanbaatar|47.92|106.88;Asia/Urumqi|43.8|87.58;Asia/Ust-Nera|64.56|143.23;Asia/Vientiane|17.97|102.6;Asia/Vladivostok|43.17|131.93;Asia/Yakutsk|62|129.67;Asia/Yangon|16.78|96.17;Asia/Yekaterinburg|56.85|60.6;Asia/Yerevan|40.18|44.5;Atlantic/Azores|37.73|-25.67;Atlantic/Bermuda|32.28|-64.77;Atlantic/Canary|28.1|-15.4;Atlantic/Cape_Verde|14.92|-23.52;Atlantic/Faroe|62.02|-6.77;Atlantic/Madeira|32.63|-16.9;Atlantic/Reykjavik|64.15|-21.85;Atlantic/South_Georgia|-54.27|-36.53;Atlantic/St_Helena|-15.92|-5.7;Atlantic/Stanley|-51.7|-57.85;Australia/Adelaide|-34.92|138.58;Australia/Brisbane|-27.47|153.03;Australia/Broken_Hill|-31.95|141.45;Australia/Darwin|-12.47|130.83;Australia/Eucla|-31.72|128.87;Australia/Hobart|-42.88|147.32;Australia/Lindeman|-20.27|149;Australia/Lord_Howe|-31.55|159.08;Australia/Melbourne|-37.82|144.97;Australia/Perth|-31.95|115.85;Australia/Sydney|-33.87|151.22;Europe/Amsterdam|52.37|4.9;Europe/Andorra|42.5|1.52;Europe/Astrakhan|46.35|48.05;Europe/Athens|37.97|23.72;Europe/Belgrade|44.83|20.5;Europe/Berlin|52.5|13.37;Europe/Bratislava|48.15|17.12;Europe/Brussels|50.83|4.33;Europe/Bucharest|44.43|26.1;Europe/Budapest|47.5|19.08;Europe/Busingen|47.7|8.68;Europe/Chisinau|47|28.83;Europe/Copenhagen|55.67|12.58;Europe/Dublin|53.33|-6.25;Europe/Gibraltar|36.13|-5.35;Europe/Guernsey|49.45|-2.54;Europe/Helsinki|60.17|24.97;Europe/Isle_of_Man|54.15|-4.47;Europe/Istanbul|41.02|28.97;Europe/Jersey|49.18|-2.11;Europe/Kaliningrad|54.72|20.5;Europe/Kirov|58.6|49.65;Europe/Kyiv|50.43|30.52;Europe/Lisbon|38.72|-9.13;Europe/Ljubljana|46.05|14.52;Europe/London|51.51|-0.13;Europe/Luxembourg|49.6|6.15;Europe/Madrid|40.4|-3.68;Europe/Malta|35.9|14.52;Europe/Mariehamn|60.1|19.95;Europe/Minsk|53.9|27.57;Europe/Monaco|43.7|7.38;Europe/Moscow|55.76|37.62;Europe/Oslo|59.92|10.75;Europe/Paris|48.87|2.33;Europe/Podgorica|42.43|19.27;Europe/Prague|50.08|14.43;Europe/Riga|56.95|24.1;Europe/Rome|41.9|12.48;Europe/Samara|53.2|50.15;Europe/San_Marino|43.92|12.47;Europe/Sarajevo|43.87|18.42;Europe/Saratov|51.57|46.03;Europe/Simferopol|44.95|34.1;Europe/Skopje|41.98|21.43;Europe/Sofia|42.68|23.32;Europe/Stockholm|59.33|18.05;Europe/Tallinn|59.42|24.75;Europe/Tirane|41.33|19.83;Europe/Ulyanovsk|54.33|48.4;Europe/Vaduz|47.15|9.52;Europe/Vatican|41.9|12.45;Europe/Vienna|48.22|16.33;Europe/Vilnius|54.68|25.32;Europe/Volgograd|48.73|44.42;Europe/Warsaw|52.25|21;Europe/Zagreb|45.8|15.97;Europe/Zurich|47.38|8.53;Indian/Antananarivo|-18.92|47.52;Indian/Chagos|-7.33|72.42;Indian/Christmas|-10.42|105.72;Indian/Cocos|-12.17|96.92;Indian/Comoro|-11.68|43.27;Indian/Kerguelen|-49.35|70.22;Indian/Mahe|-4.67|55.47;Indian/Maldives|4.17|73.5;Indian/Mauritius|-20.17|57.5;Indian/Mayotte|-12.78|45.23;Indian/Reunion|-20.87|55.47;Pacific/Apia|-13.83|-171.73;Pacific/Auckland|-36.87|174.77;Pacific/Bougainville|-6.22|155.57;Pacific/Chatham|-43.95|-176.55;Pacific/Chuuk|7.42|151.78;Pacific/Easter|-27.15|-109.43;Pacific/Efate|-17.67|168.42;Pacific/Fakaofo|-9.37|-171.23;Pacific/Fiji|-18.13|178.42;Pacific/Funafuti|-8.52|179.22;Pacific/Galapagos|-0.9|-89.6;Pacific/Gambier|-23.13|-134.95;Pacific/Guadalcanal|-9.53|160.2;Pacific/Guam|13.47|144.75;Pacific/Honolulu|21.31|-157.86;Pacific/Kanton|-2.78|-171.72;Pacific/Kiritimati|1.87|-157.33;Pacific/Kosrae|5.32|162.98;Pacific/Kwajalein|9.08|167.33;Pacific/Majuro|7.15|171.2;Pacific/Marquesas|-9|-139.5;Pacific/Midway|28.22|-177.37;Pacific/Nauru|-0.52|166.92;Pacific/Niue|-19.02|-169.92;Pacific/Norfolk|-29.05|167.97;Pacific/Noumea|-22.27|166.45;Pacific/Pago_Pago|-14.27|-170.7;Pacific/Palau|7.33|134.48;Pacific/Pitcairn|-25.07|-130.08;Pacific/Pohnpei|6.97|158.22;Pacific/Port_Moresby|-9.5|147.17;Pacific/Rarotonga|-21.23|-159.77;Pacific/Saipan|15.2|145.75;Pacific/Tahiti|-17.53|-149.57;Pacific/Tarawa|1.42|173;Pacific/Tongatapu|-21.13|-175.2;Pacific/Wake|19.28|166.62;Pacific/Wallis|-13.3|-176.17";
  var ZONE_ALIASES = "Africa/Asmera|Africa/Asmara;Africa/Timbuktu|Africa/Bamako;America/Argentina/ComodRivadavia|America/Argentina/Catamarca;America/Atka|America/Adak;America/Buenos_Aires|America/Argentina/Buenos_Aires;America/Catamarca|America/Argentina/Catamarca;America/Coral_Harbour|America/Atikokan;America/Cordoba|America/Argentina/Cordoba;America/Ensenada|America/Tijuana;America/Fort_Wayne|America/Indiana/Indianapolis;America/Godthab|America/Nuuk;America/Indianapolis|America/Indiana/Indianapolis;America/Jujuy|America/Argentina/Jujuy;America/Knox_IN|America/Indiana/Knox;America/Louisville|America/Kentucky/Louisville;America/Mendoza|America/Argentina/Mendoza;America/Montreal|America/Toronto;America/Nipigon|America/Toronto;America/Pangnirtung|America/Iqaluit;America/Porto_Acre|America/Rio_Branco;America/Rainy_River|America/Winnipeg;America/Rosario|America/Argentina/Cordoba;America/Santa_Isabel|America/Tijuana;America/Shiprock|America/Denver;America/Thunder_Bay|America/Toronto;America/Virgin|America/St_Thomas;America/Yellowknife|America/Edmonton;Antarctica/South_Pole|Antarctica/McMurdo;Asia/Ashkhabad|Asia/Ashgabat;Asia/Calcutta|Asia/Kolkata;Asia/Choibalsan|Asia/Ulaanbaatar;Asia/Chongqing|Asia/Shanghai;Asia/Chungking|Asia/Shanghai;Asia/Dacca|Asia/Dhaka;Asia/Harbin|Asia/Shanghai;Asia/Istanbul|Europe/Istanbul;Asia/Kashgar|Asia/Urumqi;Asia/Katmandu|Asia/Kathmandu;Asia/Macao|Asia/Macau;Asia/Rangoon|Asia/Yangon;Asia/Saigon|Asia/Ho_Chi_Minh;Asia/Tel_Aviv|Asia/Jerusalem;Asia/Thimbu|Asia/Thimphu;Asia/Ujung_Pandang|Asia/Makassar;Asia/Ulan_Bator|Asia/Ulaanbaatar;Atlantic/Faeroe|Atlantic/Faroe;Atlantic/Jan_Mayen|Europe/Oslo;Australia/ACT|Australia/Sydney;Australia/Canberra|Australia/Sydney;Australia/Currie|Australia/Hobart;Australia/LHI|Australia/Lord_Howe;Australia/North|Australia/Darwin;Australia/NSW|Australia/Sydney;Australia/Queensland|Australia/Brisbane;Australia/South|Australia/Adelaide;Australia/Tasmania|Australia/Hobart;Australia/Victoria|Australia/Melbourne;Australia/West|Australia/Perth;Australia/Yancowinna|Australia/Broken_Hill;Brazil/Acre|America/Rio_Branco;Brazil/DeNoronha|America/Noronha;Brazil/East|America/Sao_Paulo;Brazil/West|America/Manaus;Canada/Atlantic|America/Halifax;Canada/Central|America/Winnipeg;Canada/Eastern|America/Toronto;Canada/Mountain|America/Edmonton;Canada/Newfoundland|America/St_Johns;Canada/Pacific|America/Vancouver;Canada/Saskatchewan|America/Regina;Canada/Yukon|America/Whitehorse;Chile/Continental|America/Santiago;Chile/EasterIsland|Pacific/Easter;Cuba|America/Havana;Egypt|Africa/Cairo;Eire|Europe/Dublin;Europe/Belfast|Europe/London;Europe/Kiev|Europe/Kyiv;Europe/Nicosia|Asia/Nicosia;Europe/Tiraspol|Europe/Chisinau;Europe/Uzhgorod|Europe/Kyiv;Europe/Zaporozhye|Europe/Kyiv;GB|Europe/London;GB-Eire|Europe/London;Hongkong|Asia/Hong_Kong;Iceland|Atlantic/Reykjavik;Iran|Asia/Tehran;Israel|Asia/Jerusalem;Jamaica|America/Jamaica;Japan|Asia/Tokyo;Kwajalein|Pacific/Kwajalein;Libya|Africa/Tripoli;Mexico/BajaNorte|America/Tijuana;Mexico/BajaSur|America/Mazatlan;Mexico/General|America/Mexico_City;Navajo|America/Denver;NZ|Pacific/Auckland;NZ-CHAT|Pacific/Chatham;Pacific/Enderbury|Pacific/Kanton;Pacific/Johnston|Pacific/Honolulu;Pacific/Ponape|Pacific/Pohnpei;Pacific/Samoa|Pacific/Pago_Pago;Pacific/Truk|Pacific/Chuuk;Pacific/Yap|Pacific/Chuuk;Poland|Europe/Warsaw;Portugal|Europe/Lisbon;PRC|Asia/Shanghai;ROC|Asia/Taipei;ROK|Asia/Seoul;Singapore|Asia/Singapore;Turkey|Europe/Istanbul;US/Alaska|America/Anchorage;US/Aleutian|America/Adak;US/Arizona|America/Phoenix;US/Central|America/Chicago;US/East-Indiana|America/Indiana/Indianapolis;US/Eastern|America/New_York;US/Hawaii|Pacific/Honolulu;US/Indiana-Starke|America/Indiana/Knox;US/Michigan|America/Detroit;US/Mountain|America/Denver;US/Pacific|America/Los_Angeles;US/Samoa|Pacific/Pago_Pago;W-SU|Europe/Moscow";

  // src/application/sky.ts
  var zoneIndex;
  var aliasIndex;
  function zoneCity(timeZone) {
    if (!zoneIndex || !aliasIndex) {
      zoneIndex = new Map(ZONE_TABLE.split(";").map((row) => {
        const [zone2 = "", lat = "0", lon = "0"] = row.split("|");
        return [zone2, [Number(lat), Number(lon)]];
      }));
      aliasIndex = new Map(ZONE_ALIASES.split(";").map((row) => {
        const [alias = "", zone2 = ""] = row.split("|");
        return [alias, zone2];
      }));
    }
    const zone = zoneIndex.has(timeZone) ? timeZone : aliasIndex.get(timeZone);
    const place = zone ? zoneIndex.get(zone) : void 0;
    if (!zone || !place) return void 0;
    const name = (zone.split("/").pop() ?? zone).replace(/_/g, " ");
    return { latitude: place[0], longitude: place[1], name };
  }
  function skyPlace(trip) {
    const timeZone = Temporal.normalizeTimeZone(trip.timeZone);
    const city = zoneCity(timeZone);
    if (city) return { latitude: city.latitude, longitude: city.longitude, source: "zone", approximate: true, name: city.name, timeZone };
    return { latitude: 0, longitude: zoneOffsetLongitude(timeZone) ?? 0, source: "zone", approximate: true, timeZone };
  }
  function zoneOffsetLongitude(timeZone) {
    try {
      const local = Date.parse(Temporal.localDateTimeToInstant("2026-01-01T12:00", timeZone));
      return (Date.UTC(2026, 0, 1, 12) - local) / 36e5 * 15;
    } catch {
      return void 0;
    }
  }
  function startOfLocalDay(date, timeZone) {
    for (const time of ["00:00", "01:00", "02:00"]) {
      try {
        return Date.parse(Temporal.localDateTimeToInstant(`${date}T${time}`, timeZone));
      } catch {
      }
    }
    return Date.parse(`${date}T00:00:00Z`);
  }
  function lastNightMoon(place, endDate) {
    const evening = startOfLocalDay(endDate, place.timeZone) + 17 * 36e5;
    const morning = startOfLocalDay(Temporal.addDays(endDate, 1), place.timeZone) + 7 * 36e5;
    let best;
    for (let t = evening; t <= morning; t += 10 * 6e4) {
      if (sunAt(t, place.latitude, place.longitude).altitude > -6) continue;
      const moon = moonAt(t, place.latitude, place.longitude);
      if (!best || moon.altitude > best.moon.altitude) best = { at: t, moon };
    }
    return best && best.moon.altitude > 2 ? best : void 0;
  }
  function selectSky(trip, now2, phase, known = {}) {
    const memo2 = known.place || known.land ? void 0 : `${trip.id}|${trip.timeZone ?? ""}|${trip.endDate}|${phase}|${Math.floor(now2.getTime() / 6e4)}`;
    const remembered4 = memo2 ? skies.get(memo2) : void 0;
    if (remembered4) return remembered4;
    const sky = computeSky(trip, now2, phase, known);
    if (memo2) {
      skies.set(memo2, sky);
      if (skies.size > 24) skies.delete(skies.keys().next().value ?? "");
    }
    return sky;
  }
  var skies = /* @__PURE__ */ new Map();
  function computeSky(trip, now2, phase, known) {
    const place = known.place ?? skyPlace(trip);
    const { latitude: lat, longitude: lon } = place;
    const at = now2.getTime();
    const today = Temporal.dateInTimeZone(now2, place.timeZone);
    const start = startOfLocalDay(today, place.timeZone), end = startOfLocalDay(Temporal.addDays(today, 1), place.timeZone);
    const sun = sunAt(at, lat, lon), moon = moonAt(at, lat, lon);
    const sunToday = sunEvents(start, end, lat, lon), moonToday = moonEvents(start, end, lat, lon);
    const sunrise = sunToday.find((c) => c.rising)?.at, sunset = sunToday.find((c) => !c.rising)?.at;
    const noon2 = solarNoon(start, end, lat, lon);
    const noonAltitude = noon2 === void 0 ? void 0 : sunAt(noon2, lat, lon).altitude;
    const moonrise = moonToday.find((c) => c.rising)?.at, moonset = moonToday.find((c) => !c.rising)?.at;
    const polar = sunrise === void 0 && sunset === void 0 ? (noonAltitude ?? sun.altitude) > 0 ? "day" : "night" : void 0;
    const shower = showerAt(at);
    const lastNight = phase === "after" ? lastNightMoon(place, trip.endDate) : void 0;
    const land = known.land ?? imaginedLand(trip.id);
    const season = seasonAt(land, lat, Number(today.slice(5, 7)));
    const falling = fallsOn(land, lat, lon, today);
    return {
      place,
      at,
      sun,
      moon,
      stage: skyStage(sun.altitude),
      day: { start, end },
      ...sunrise !== void 0 ? { sunrise } : {},
      ...sunset !== void 0 ? { sunset } : {},
      ...noon2 !== void 0 ? { solarNoon: noon2 } : {},
      ...noonAltitude !== void 0 ? { noonAltitude } : {},
      ...polar ? { polar } : {},
      ...moonrise !== void 0 ? { moonrise } : {},
      ...moonset !== void 0 ? { moonset } : {},
      tithi: tithiAt(at),
      ...shower ? { shower } : {},
      land,
      ...season ? { season } : {},
      ...falling ? { falling } : {},
      ...lastNight ? { lastNight } : {}
    };
  }

  // src/application/journey.ts
  var THINGS_MODES = Object.freeze({
    pack: { pending: ["need", "ready"], done: ["packed", "with-me", "return-packed", "home"], target: "packed", undo: "need" },
    away: { pending: ["packed"], done: ["with-me", "return-packed", "home"], target: "with-me", undo: "packed" },
    return: { pending: ["with-me", "packed"], done: ["return-packed", "home"], target: "return-packed", undo: "with-me" },
    home: { pending: ["return-packed", "with-me", "packed"], done: ["home"], target: "home", undo: "return-packed" }
  });
  var DEFAULT_MODE = Object.freeze({
    before: "pack",
    away: "away",
    return: "return",
    after: "home"
  });
  function suggestedMode(phase, counts) {
    const leftHome = counts["with-me"] + counts["return-packed"] + counts.home;
    if ((phase === "away" || phase === "return") && leftHome === 0 && counts.need + counts.ready > 0) return "pack";
    return DEFAULT_MODE[phase];
  }
  function planDays(event, timeZone) {
    const start = Temporal.dateInTimeZone(new Date(event.startsAt), timeZone);
    if (!event.endDate || event.endDate <= start) return [start];
    const days = [];
    for (let date = start; date <= event.endDate && days.length < 60; date = Temporal.addDays(date, 1)) days.push(date);
    return days;
  }
  function selectExpected(snapshot, trip, today) {
    const peopleById = new Map(snapshot.people.map((person2) => [person2.id, person2]));
    const met = new Set(snapshot.encounters.map((encounter) => encounter.personId));
    const soonest = /* @__PURE__ */ new Map();
    const plans = snapshot.itineraryEvents.filter((event) => !event.completed && event.personIds.length).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    for (const event of plans) {
      const zone = Temporal.resolveEventTimeZone(event, trip);
      for (const personId of event.personIds) {
        const person2 = peopleById.get(personId);
        if (!person2 || met.has(personId) || soonest.has(personId)) continue;
        soonest.set(personId, {
          id: person2.id,
          name: person2.name,
          planId: event.id,
          plan: event.title,
          at: event.startsAt,
          timeZone: zone,
          allDay: Boolean(event.allDay),
          ...event.location ? { location: event.location } : {},
          ...event.endDate ? { until: event.endDate } : {},
          // A stay counts on every one of its days.
          isToday: planDays(event, zone).includes(today)
        });
      }
    }
    return [...soonest.values()];
  }
  function selectGlance(snapshot, trip, today, habits) {
    const zone = trip.timeZone ?? Temporal.systemTimeZone();
    const dayCount = Math.max(1, Temporal.dayDistance(trip.startDate, trip.endDate) + 1);
    const dates = Array.from({ length: Math.min(dayCount, 120) }, (_, index) => Temporal.addDays(trip.startDate, index));
    const counts = /* @__PURE__ */ new Map();
    const bump = (date) => {
      if (date) counts.set(date, (counts.get(date) ?? 0) + 1);
    };
    for (const event of snapshot.itineraryEvents) planDays(event, Temporal.resolveEventTimeZone(event, trip)).forEach(bump);
    for (const task of snapshot.tasks) if (task.dueAt) bump(Temporal.dateInTimeZone(new Date(task.dueAt), zone));
    for (const payable of snapshot.payables ?? []) if (!payable.paid) bump(payable.dueDate);
    const spentOn2 = /* @__PURE__ */ new Map();
    for (const expense2 of snapshot.expenses) spentOn2.set(expense2.occurredOn, (spentOn2.get(expense2.occurredOn) ?? 0) + expense2.amount);
    const names = new Map(snapshot.expenseCategories.map((category) => [category.id, category.name]));
    const byCategory = /* @__PURE__ */ new Map();
    for (const expense2 of snapshot.expenses) {
      const name = expense2.categoryId && names.get(expense2.categoryId) || "Other";
      byCategory.set(name, (byCategory.get(name) ?? 0) + expense2.amount);
    }
    const budgets = new Map(snapshot.categoryBudgets.map((budget) => [names.get(budget.categoryId) ?? "", budget.amount]));
    for (const name of budgets.keys()) if (name && !byCategory.has(name)) byCategory.set(name, 0);
    const lastDay = today < trip.startDate ? void 0 : today > trip.endDate ? trip.endDate : today;
    const soFar = lastDay ? dates.filter((date) => date <= lastDay) : [];
    const kept2 = (habitId, date) => snapshot.habitCheckIns.some((checkIn) => checkIn.habitId === habitId && checkIn.date === date);
    const peopleById = new Map(snapshot.people.map((person2) => [person2.id, person2]));
    const placesById = new Map(snapshot.places.map((place) => [place.id, place]));
    const seenPeople = /* @__PURE__ */ new Set();
    const seenPlaces = /* @__PURE__ */ new Set();
    return {
      days: dates.map((date) => ({ date, count: counts.get(date) ?? 0, spent: spentOn2.get(date) ?? 0, isToday: date === today, isPast: date < today })),
      money: {
        spent: snapshot.expenses.reduce((sum2, expense2) => sum2 + expense2.amount, 0),
        ...snapshot.moneySettings?.budgetAmount !== void 0 ? { budget: snapshot.moneySettings.budgetAmount } : {},
        toPay: (snapshot.payables ?? []).filter((payable) => !payable.paid).reduce((sum2, payable) => sum2 + (payable.amount ?? 0), 0),
        categories: [...byCategory.entries()].map(([name, amount]) => ({ name, amount, ...budgets.has(name) ? { budget: budgets.get(name) ?? 0 } : {} })).sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name))
      },
      rhythm: {
        goals: snapshot.goals.map((goal) => ({ id: goal.id, title: goal.title, done: goal.completed, ...goal.completedAt ? { completedAt: goal.completedAt } : {} })),
        habits: habits.map((status) => ({ status, days: soFar.map((date) => kept2(status.habit.id, date)) }))
      },
      company: {
        people: [...snapshot.encounters].sort((a, b) => (b.occurredAt ?? b.createdAt).localeCompare(a.occurredAt ?? a.createdAt)).flatMap((encounter) => {
          const person2 = peopleById.get(encounter.personId);
          if (!person2 || seenPeople.has(person2.id)) return [];
          seenPeople.add(person2.id);
          return [{ id: person2.id, name: person2.name, ...encounter.context ? { context: encounter.context } : {} }];
        }),
        places: [...snapshot.placeVisits].sort((a, b) => (b.occurredAt ?? b.createdAt).localeCompare(a.occurredAt ?? a.createdAt)).flatMap((visit) => {
          const place = placesById.get(visit.placeId);
          if (!place || seenPlaces.has(place.id)) return [];
          seenPlaces.add(place.id);
          return [{ id: place.id, name: place.name }];
        }),
        expected: selectExpected(snapshot, trip, today)
      }
    };
  }
  function selectLeaving(snapshot, packing) {
    const toPack = selectThings(packing, "return").pending.length;
    const unpaid = (snapshot.payables ?? []).filter((payable) => !payable.paid);
    const openTasks = snapshot.tasks.filter((task) => !task.completed).length;
    return {
      toPack,
      unpaid: unpaid.length,
      unpaidAmount: unpaid.reduce((sum2, payable) => sum2 + (payable.amount ?? 0), 0),
      openTasks,
      clear: toPack === 0 && unpaid.length === 0 && openTasks === 0
    };
  }
  function journeyPhase(trip, today) {
    const temporal = Temporal.classifyTrip(trip, today);
    if (temporal === "upcoming") return "before";
    if (temporal === "past") return "after";
    return today === trip.endDate ? "return" : "away";
  }
  function selectThings(packing, mode) {
    const rule = THINGS_MODES[mode];
    const isPending = (entry) => rule.pending.includes(entry.tripItem.state);
    const isDone = (entry) => rule.done.includes(entry.tripItem.state);
    const decided = packing.entries.filter((entry) => !entry.tripItem.maybe);
    const maybe = packing.entries.filter((entry) => entry.tripItem.maybe && isPending(entry));
    const pending = decided.filter(isPending);
    const done = decided.filter(isDone);
    const aside = packing.entries.filter((entry) => !isPending(entry) && !isDone(entry));
    const inView = packing.entries.filter((entry) => isPending(entry) || isDone(entry));
    const groups = /* @__PURE__ */ new Map();
    for (const entry of inView) {
      const name = groupOf(entry);
      groups.set(name, [...groups.get(name) ?? [], entry]);
    }
    const total = pending.length + done.length;
    return {
      mode,
      // Groups appear in the order their first thing was written; things inside keep their order too.
      groups: [...groups.entries()].map(([name, entries]) => {
        const counted = entries.filter((entry) => !entry.tripItem.maybe);
        const finished = counted.filter(isDone).length;
        return { name, entries, done: finished, total: counted.length, complete: counted.length > 0 && finished === counted.length };
      }),
      maybe,
      pending,
      toGet: mode === "pack" ? [...pending, ...maybe].filter((entry) => entry.tripItem.toGet) : [],
      done,
      aside,
      total,
      percent: total === 0 ? 0 : Math.round(done.length / total * 100)
    };
  }
  function groupOf(entry) {
    return entry.item.category.trim() || "Miscellaneous";
  }
  function toggledState(state, mode) {
    const rule = THINGS_MODES[mode];
    if (rule.pending.includes(state)) return rule.target;
    if (state === rule.target) return rule.undo;
    return void 0;
  }
  function selectTimeline(snapshot, trip, now2, phase) {
    const timeZone = trip.timeZone ?? Temporal.systemTimeZone();
    const today = Temporal.dateInTimeZone(now2, timeZone);
    const byDate = /* @__PURE__ */ new Map();
    const overdue = [];
    const anytime = [];
    const push = (date, entry) => {
      const list = byDate.get(date) ?? [];
      list.push(entry);
      byDate.set(date, list);
    };
    const peopleById = new Map((snapshot.people ?? []).map((person2) => [person2.id, person2]));
    const met = new Set((snapshot.encounters ?? []).map((encounter) => encounter.personId));
    for (const event of snapshot.itineraryEvents) {
      const zone = Temporal.resolveEventTimeZone(event, trip);
      const days = planDays(event, zone);
      if ((days[days.length - 1] ?? "") < today) continue;
      const people = event.personIds.flatMap((id) => {
        const person2 = peopleById.get(id);
        return person2 ? [{ id: person2.id, name: person2.name, met: met.has(person2.id) }] : [];
      });
      days.forEach((date, index) => {
        if (date < today) return;
        push(date, {
          kind: "event",
          id: event.id,
          title: event.title,
          done: event.completed,
          at: event.startsAt,
          timeZone: zone,
          ...event.location ? { location: event.location } : {},
          ...event.allDay || index > 0 ? { allDay: true } : {},
          ...people.length ? { people } : {},
          ...days.length > 1 ? { span: { day: index + 1, of: days.length } } : {}
        });
      });
    }
    const recentlyDone = (updatedAt) => Temporal.dateInTimeZone(new Date(updatedAt), timeZone) === today;
    for (const task of snapshot.tasks) {
      if (task.completed && !recentlyDone(task.updatedAt)) continue;
      const entry = {
        kind: "task",
        id: task.id,
        title: task.title,
        done: task.completed,
        ...task.dueAt ? { at: task.dueAt, timeZone, ...isMidnight(task.dueAt, timeZone) ? { allDay: true } : {} } : {},
        ...task.priority === "important" ? { important: true } : {}
      };
      if (!task.dueAt) {
        anytime.push(entry);
        continue;
      }
      const date = Temporal.dateInTimeZone(new Date(task.dueAt), timeZone);
      if (date < today && !task.completed) overdue.push(entry);
      else if (date >= today) push(date, entry);
    }
    for (const payable of snapshot.payables ?? []) {
      if (payable.paid && !recentlyDone(payable.updatedAt)) continue;
      const entry = {
        kind: "payment",
        id: payable.id,
        title: payable.title,
        done: payable.paid,
        ...payable.amount !== void 0 ? { amount: payable.amount } : {}
      };
      if (!payable.dueDate) anytime.push(entry);
      else if (payable.dueDate < today) {
        if (!payable.paid) overdue.push(entry);
      } else push(payable.dueDate, entry);
    }
    const before = phase === "before" || phase === "away" ? snapshot.preparationTasks.filter((prep) => !prep.completed || recentlyDone(prep.updatedAt)).map((prep) => ({ kind: "prep", id: prep.id, title: prep.title, done: prep.completed })) : [];
    const byTime = (a, b) => (a.at ?? "").localeCompare(b.at ?? "") || a.title.localeCompare(b.title);
    const openFirst2 = (a, b) => Number(a.done) - Number(b.done);
    const groups = [];
    if (overdue.length) groups.push({ key: "overdue", entries: overdue.sort(byTime) });
    if (before.length) groups.push({ key: "before", entries: before.sort(openFirst2) });
    for (const date of [...byDate.keys()].sort()) groups.push({ key: "day", date, entries: (byDate.get(date) ?? []).sort(byTime) });
    if (anytime.length) groups.push({ key: "anytime", entries: anytime.sort((a, b) => openFirst2(a, b) || Number(Boolean(b.important)) - Number(Boolean(a.important))) });
    return groups;
  }
  function isMidnight(instant, timeZone) {
    const parts2 = Temporal.zonedParts(new Date(instant), timeZone);
    return parts2.hour === 0 && parts2.minute === 0;
  }
  function selectSuggestions(items, allTripItems, tripId, limit = 12) {
    const onTrip = new Set(allTripItems.filter((entry) => entry.tripId === tripId).map((entry) => entry.itemId));
    const tripsPerItem = /* @__PURE__ */ new Map();
    for (const entry of allTripItems) {
      if (entry.tripId === tripId) continue;
      const trips = tripsPerItem.get(entry.itemId) ?? /* @__PURE__ */ new Set();
      trips.add(entry.tripId);
      tripsPerItem.set(entry.itemId, trips);
    }
    return items.filter((item) => !onTrip.has(item.id)).map((item) => ({ item, reason: item.essential ? "essential" : "frequent", trips: tripsPerItem.get(item.id)?.size ?? 0 })).filter((suggestion) => suggestion.reason === "essential" || suggestion.trips > 0).sort((a, b) => Number(b.reason === "essential") - Number(a.reason === "essential") || b.trips - a.trips || a.item.name.localeCompare(b.item.name)).slice(0, limit);
  }
  function selectJourney(snapshot, trip, now2, context) {
    const timeZone = trip.timeZone ?? Temporal.systemTimeZone();
    const today = Temporal.dateInTimeZone(now2, timeZone);
    const temporal = Temporal.classifyTrip(trip, today);
    const phase = journeyPhase(trip, today);
    const packing = selectPacking(snapshot);
    const timeline = selectTimeline(snapshot, trip, now2, phase);
    const nowIso = now2.toISOString();
    const open = (entry) => !entry.done && entry.at !== void 0 && (entry.kind !== "event" || entry.allDay || (entry.at ?? "") >= nowIso);
    const nextGroup = timeline.find((group) => group.entries.some(open));
    const nextEntries = nextGroup?.entries.filter(open) ?? [];
    const next = nextEntries.find((entry) => !entry.allDay) ?? nextEntries[0];
    const clock2 = Temporal.zonedParts(now2, timeZone);
    const habits = habitStatuses(snapshot.habits, snapshot.habitCheckIns, today, temporal === "active");
    return {
      trip,
      temporal,
      phase,
      today,
      dayCount: Temporal.dayDistance(trip.startDate, trip.endDate) + 1,
      ...temporal === "active" ? { dayNumber: Temporal.dayDistance(trip.startDate, today) + 1 } : {},
      ...temporal === "upcoming" ? { daysUntil: Temporal.dayDistance(today, trip.startDate) } : {},
      ...temporal === "past" ? { daysSince: Temporal.dayDistance(trip.endDate, today) } : {},
      localHour: clock2.hour,
      localMinute: clock2.minute,
      sky: selectSky(trip, now2, phase),
      packing,
      suggestedMode: suggestedMode(phase, packing.summary.counts),
      things: selectThings(packing, context.mode ?? suggestedMode(phase, packing.summary.counts)),
      timeline,
      ...next ? { next } : {},
      ...phase === "return" ? { leaving: selectLeaving(snapshot, packing) } : {},
      money: selectMoneySummary(snapshot, now2, timeZone),
      notes: [...snapshot.journalEntries].filter((entry) => entry.type !== "final-reflection").sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)).slice(0, 5),
      pinned: snapshot.journalEntries.filter((entry) => entry.type !== "final-reflection" && entry.pinnedToToday && (!entry.importantUntil || entry.importantUntil >= today)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      reminders: snapshot.itineraryEvents.filter((event) => {
        if (event.completed || event.reminderMinutesBefore === void 0) return false;
        const window2 = reminderWindow(event);
        return now2.getTime() >= window2.triggerMs && now2.getTime() <= window2.visibleUntilMs;
      }).sort((a, b) => a.startsAt.localeCompare(b.startsAt)).map((event) => ({ kind: "event", id: event.id, title: event.title, done: false, at: event.startsAt, timeZone: Temporal.resolveEventTimeZone(event, trip), ...event.location ? { location: event.location } : {} })),
      status: selectTripStatus(snapshot, trip, now2),
      suggestions: selectSuggestions(snapshot.items, context.allTripItems, trip.id),
      habits,
      glance: selectGlance(snapshot, trip, today, habits),
      more: {
        journal: snapshot.journalEntries.filter((entry) => entry.type !== "final-reflection").length,
        goals: snapshot.goals.length,
        habits: snapshot.habits.length,
        people: snapshot.encounters.length,
        places: snapshot.placeVisits.length,
        reflection: snapshot.journalEntries.some((entry) => entry.type === "final-reflection")
      }
    };
  }
  function selectFocusTrip(trips, now2, unsettled) {
    const today = (trip) => Temporal.dateInTimeZone(now2, trip.timeZone ?? Temporal.systemTimeZone());
    const status = (trip) => Temporal.classifyTrip(trip, today(trip));
    const active = trips.filter((trip) => status(trip) === "active").sort((a, b) => a.endDate.localeCompare(b.endDate));
    if (active[0]) return active[0];
    const recentPast = trips.filter((trip) => status(trip) === "past" && unsettled.has(trip.id) && Temporal.dayDistance(trip.endDate, today(trip)) <= 14).sort((a, b) => b.endDate.localeCompare(a.endDate));
    if (recentPast[0]) return recentPast[0];
    return trips.filter((trip) => status(trip) === "upcoming").sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
  }
  function listText(packing) {
    const groups = /* @__PURE__ */ new Map();
    for (const entry of packing.entries) groups.set(groupOf(entry), [...groups.get(groupOf(entry)) ?? [], entry]);
    return [...groups.entries()].map(([group, entries]) => `${group}: ${entries.map(({ item, tripItem }) => writeThing({
      name: item.name,
      quantity: tripItem.quantity,
      ...tripItem.maybe ? { maybe: true } : {},
      ...tripItem.notes ? { note: tripItem.notes } : {},
      ...tripItem.toGet && (tripItem.state === "need" || tripItem.state === "ready") ? { toGet: true } : {}
    })).join(", ")}`).join("\n");
  }

  // src/application/language/vocabulary.ts
  var GRAMMAR = [
    ["subject", ["i", "we", "you", "he", "she", "they", "it", "i'm", "im", "we're", "you're", "they're", "it's", "i've", "we've", "i'd", "we'd", "i'll", "we'll", "there"]],
    ["determiner", ["a", "an", "the", "my", "our", "your", "his", "her", "their", "its", "some", "this", "that", "these", "those", "any", "all", "every", "each", "another", "more", "few", "much", "many"]],
    ["preposition", ["at", "in", "on", "for", "with", "from", "to", "by", "near", "of", "about", "into", "onto", "over", "under", "after", "before", "around", "till", "until", "via", "per", "without", "through", "across", "inside", "outside", "off", "up", "out"]],
    ["helper", ["am", "is", "are", "was", "were", "be", "been", "being", "has", "have", "had", "will", "would", "shall", "should", "can", "could", "may", "might", "must", "do", "does", "did", "gonna", "wanna", "gotta", "going", "got", "need", "want", "isn't", "wasn't", "aren't", "weren't", "won't", "can't", "couldn't", "shouldn't", "didn't", "don't", "doesn't"]],
    ["question", ["what", "when", "where", "who", "why", "how", "which", "whose", "what's", "whats", "where's", "wheres", "who's", "whos", "when's", "how's"]],
    ["conjunction", ["and", "or", "but", "then", "also", "plus", "because", "if", "while", "&"]],
    ["negation", ["not", "no", "never", "nothing", "couldn't", "couldnt", "can't", "cant", "won't", "wont", "didn't", "didnt", "don't", "dont", "wasn't", "isn't", "shouldn't", "unable"]],
    ["general", ["stuff", "thing", "things", "something", "anything", "everything", "item", "items"]],
    ["degree", ["very", "too", "really", "quite", "super", "extremely", "pretty", "totally", "absolutely"]],
    ["filler", ["um", "umm", "uh", "uhh", "er", "erm", "hmm", "okay", "ok", "okk", "so", "please", "pls", "plz", "kindly", "just", "actually", "basically", "like", "well", "oh", "hey", "hi", "yeah", "yes", "alright", "right", "fine", "now", "lol", "haha", "ngl", "omg", "tbh", "btw", "imo", "fyi", "pls", "plss"]]
  ];
  var BY_GRAMMAR = /* @__PURE__ */ new Map();
  for (const [role, words2] of GRAMMAR) for (const word of words2) BY_GRAMMAR.set(word, [...BY_GRAMMAR.get(word) ?? [], role]);
  function grammarOf(word) {
    return BY_GRAMMAR.get(word) ?? [];
  }
  function fills(word) {
    const roles2 = grammarOf(word.toLowerCase().replace(/[,.]$/, ""));
    return roles2.length > 0 && roles2.every((role) => role === "filler");
  }
  var EXCLAIMING = ["what", "wat", "such"];
  var CONTACT_WORDS = ["number", "no", "phone", "mobile", "cell", "contact", "email", "mail", "whatsapp", "ph"];
  var CONTRACTIONS = { whats: "what's", whos: "who's", wheres: "where's", hows: "how's", dont: "don't", cant: "can't", wont: "won't", im: "i'm", ive: "i've", didnt: "didn't", havent: "haven't" };
  var TASK_LEADS = ["remember to", "don't forget to", "dont forget to", "need to", "have to", "must", "todo", "to do", "task"];
  var HOPING = ["hope", "hoping", "wish", "wishing", "would love", "'d love", "’d love", "really want", "dream", "dreaming"];
  var DAILY = ["daily", "every day", "everyday", "each day", "every morning", "every evening", "every night"];
  var WEEKLY = ["weekly", "every week", "everyweek", "once a week"];
  var MET_PHRASES = ["met", "ran into", "bumped into", "made friends with"];
  var MEET_PHRASES = ["meet", "meeting", "staying with", "stay with"];
  var DONE_WITH = ["breakfast", "lunch", "dinner", "coffee", "tea", "drinks", "chai"];
  var NOT_NAMES = ["the", "a", "an", "my", "our", "your", "his", "her", "their", "some", "someone", "people", "everyone"];
  var HONORIFICS = ["dr", "mr", "mrs", "ms", "miss", "mx", "prof", "sir", "madam", "shri", "sri", "smt", "capt", "fr", "sr"];
  var NAME_ENDS = ["at", "in", "near", "from", "by", "for", "who", "about", "over", "on"];
  var VISIT_PHRASES = ["visited", "been to", "went to see"];
  var JOURNEY_STARTS = ["new", "start a", "plan a"];
  var JOURNEY_NAMES = ["journey", "trip", "vacation", "holiday", "holidays"];
  var JOURNEY_PLANNING = ["planning", "plan", "planned", "start", "starting", "begin", "beginning", "make", "new", "going on"];
  var KEPT_WORDS = ["did", "done", "kept", "finished"];
  var KEPT_AFTER = ["done"];
  var BUDGET_WORDS = ["budget"];
  var BUDGET_OWNERS = ["trip", "journey", "total", "my", "our", "the"];
  var DOCUMENT_MARKERS = ["no", "number", "ref", "reference", "pnr", "code", "expires", "expire", "expiry", "valid till", "valid until", "valid to"];
  var EXPIRY_WORDS = ["expires", "expire", "expiry", "exp", "valid till", "valid until", "valid to"];
  var APP_PARTS = {
    days: "days",
    plans: "days",
    timeline: "days",
    schedule: "days",
    itinerary: "days",
    calendar: "days",
    people: "company",
    places: "company",
    "people and places": "company",
    "people & places": "company",
    company: "company",
    money: "money",
    spending: "money",
    expenses: "money",
    budget: "money",
    things: "things",
    packing: "things",
    "packing list": "things",
    bag: "things",
    rhythm: "rhythm",
    habits: "rhythm",
    intentions: "rhythm",
    journal: "journal",
    notes: "journal",
    diary: "journal"
  };
  var APP_PLACES = {
    home: "home",
    journeys: "journeys",
    "all journeys": "journeys",
    trips: "journeys",
    "your things": "library",
    "my things": "library",
    library: "library",
    settings: "settings",
    inbox: "inbox",
    everyone: "people",
    documents: "documents",
    docs: "documents",
    guide: "guide",
    help: "guide",
    "how ayana works": "guide"
  };
  var KIND_NAMES = {
    note: "note",
    task: "task",
    todo: "task",
    pack: "thing",
    thing: "thing",
    plan: "event",
    event: "event",
    spent: "expense",
    expense: "expense",
    goal: "goal",
    intention: "goal",
    habit: "rhythm",
    person: "person",
    journey: "journey",
    trip: "journey",
    document: "document",
    doc: "document"
  };
  var MARKERS = {
    "make a note": "note",
    "make note": "note",
    "note down": "note",
    "note that": "note",
    "quick note": "note",
    note: "note",
    reminder: "task"
  };
  var DOCUMENT_WORDS = ["passport", "visa", "ticket", "tickets", "e-ticket", "eticket", "boarding pass", "pnr", "booking", "reservation", "voucher", "confirmation", "insurance", "permit", "licence", "license", "policy", "aadhaar", "pan card", "id card"];
  var CUES = [
    ["prefix", Object.keys(KIND_NAMES)],
    ["ask", ["how much", "how many", "what", "what's", "whats", "when", "where", "who", "who's", "whos", "which", "any", "anything"]],
    ["go", ["open", "go to", "goto", "show", "show me", "take me to", "jump to", "switch to"]],
    ["act", ["packed", "unpacked", "unpack", "remove", "delete", "take off", "rename", "make", "move", "shift", "was", "cost", "change", "done", "did", "finished", "completed", "cancel", "call off", "scrap", "cancelled", "canceled", "paid"]],
    ["meet", MEET_PHRASES],
    ["met", MET_PHRASES],
    ["hope", ["hope to", "hoping to", "hope of", "wish to", "would love to", "i'd love to", "really want to", "dream of", "i hope to", "i'm hoping to", "i am hoping to", "we hope to", "we're hoping to", "i wish to", "i'd like to", "i want to", "we want to", "want to", "i wanna"]],
    ["cadence", ["daily", "every day", "everyday", "each day", "every morning", "every evening", "every night", "every afternoon", "weekly", "every week", "once a week", "twice a week", "thrice a week", "every weekend", "twice a day", "every alternate day", "every other day", "alternate days", "on alternate days"]],
    ["noting", ["note", "make a note", "make note", "note that", "note down", "quick note", "noted", "journal"]],
    ["planning", ["plan", "plans to", "plan to", "planning to", "plan is to", "the plan is"]],
    ["before", ["before i go", "before we go", "before i leave", "before we leave", "before leaving", "before the trip", "before the journey", "before we start", "before go", "before leave", "before trip"]],
    ["pack", ["pack", "don't forget", "dont forget", "don't forget my", "dont forget my", "carry", "bring my", "take my", "need to carry", "need to pack", "packing list", "pack list", "things to pack", "stuff to pack", "to pack", "to carry", "carrying", "bringing", "taking my"]],
    ["document", DOCUMENT_WORDS],
    ["buy", ["buy", "get", "borrow"]],
    ["bought", ["bought", "got", "picked up"]],
    ["pay", ["pay", "owe"]],
    ["spent", ["spent", "paid", "spend"]],
    // The phrases that make a line a to-do whatever verb follows; the verbs themselves are read by their form.
    ["task", ["remember to", "remember", "reminder", "don't forget to", "dont forget to", "need to", "have to", "has to", "must", "gotta", "got to", "should", "todo", "to do", "remind me to"]],
    ["journey", JOURNEY_STARTS.flatMap((start) => JOURNEY_NAMES.map((name) => `${start} ${name}`))],
    ["trip", JOURNEY_NAMES],
    ["visit", VISIT_PHRASES],
    ["budget", BUDGET_WORDS],
    ["remind", ["remind me"]],
    ["meal", ["breakfast", "brunch", "lunch", "dinner", "supper", "drinks"]]
  ];
  var ASKED_ABOUT = [
    ["owed", ["owe", "owed", "owing", "unpaid", "to pay", "haven't paid", "havent paid", "not paid", "not yet paid", "yet to pay"]],
    ["todo", ["to do", "todo", "todos", "to-do", "to-dos", "tasks", "overdue", "due"]],
    ["meeting", ["meeting", "seeing", "expected", "coming", "meet", "see"]],
    ["spent", ["spend", "spent", "spending", "cost", "costs", "paid", "pay", "total"]],
    ["left", ["left", "remaining", "pack", "packed", "packing", "to get"]],
    ["next", ["next", "coming up", "now"]],
    ["spent", ["how much"]]
  ];
  var ASKED_OF_A_DAY = ["planned", "plan", "plans", "happening", "doing", "schedule", "agenda", "lined"];
  var ASKED_NOISE = ["so far", "in total", "altogether", "this (?:trip|journey)", "on this (?:trip|journey)", "here"];
  var LONGEST_CUE = Math.max(...CUES.flatMap(([, phrases]) => phrases.map((phrase) => phrase.split(" ").length)));
  var BY_PHRASE = /* @__PURE__ */ new Map();
  for (const [role, phrases] of CUES) for (const phrase of phrases) BY_PHRASE.set(phrase, [...BY_PHRASE.get(phrase) ?? [], role]);
  function rolesOf(phrase) {
    return BY_PHRASE.get(phrase) ?? [];
  }
  var WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  var SHORT_WEEKDAYS = [...WEEKDAYS.map((day) => day.slice(0, 3)), "tues", "weds", "thur", "thurs"];
  var MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
  var SHORT_MONTHS = [...MONTHS.map((month) => month.slice(0, 3)), "sept"];
  var DAY_WORDS = ["today", "tonight", "tomorrow", "tmrw", "tmr", "yesterday"];
  var PARTS_OF_DAY = ["morning", "afternoon", "evening", "night"];
  var TIME_UNIT = /^(?:hours?|hrs?|minutes?|mins?|days?|nights?|weeks?)$/;
  var NUMBER_WORDS = {
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
    eleven: 11,
    twelve: 12,
    thirteen: 13,
    fourteen: 14,
    fifteen: 15,
    sixteen: 16,
    seventeen: 17,
    eighteen: 18,
    nineteen: 19,
    twenty: 20,
    thirty: 30,
    forty: 40,
    fifty: 50,
    sixty: 60,
    seventy: 70,
    eighty: 80,
    ninety: 90
  };
  var NUMBER_SCALES = { hundred: 100, thousand: 1e3, lakh: 1e5, lakhs: 1e5 };
  var COUNTS = { a: 1, an: 1, ...NUMBER_WORDS };
  var CURRENCY_SIGNS = String.raw`₹|\$|€|£|¥`;
  var CURRENCY_WORDS = ["rupee", "rupees", "dollar", "dollars", "bucks", "euro", "euros", "pound", "pounds", "quid", "dirham", "dirhams", "baht", "dong", "yen", "ringgit"];
  var CURRENCY_NAMES = [String.raw`rs\.?`, "inr", "usd", "eur", "gbp", "jpy", "aed", "sgd", "thb", "vnd", "lkr", "npr", "myr", "idr", ...[...CURRENCY_WORDS].sort((a, b) => b.length - a.length)].join("|");
  var WHEN_START = /* @__PURE__ */ new Set([
    ...DAY_WORDS,
    ...PARTS_OF_DAY,
    ...WEEKDAYS,
    ...SHORT_WEEKDAYS,
    ...MONTHS,
    ...SHORT_MONTHS,
    "day",
    "last",
    "next",
    "this",
    "on",
    "at",
    "around",
    "by",
    "the",
    "in",
    "noon",
    "midday",
    "midnight",
    "weekend",
    "over",
    "from"
  ]);
  var AM_PM = /^(?:am|pm|a\.m|p\.m|o'clock|oclock)$/;
  var wordsIn = (phrases) => phrases.flatMap((phrase) => phrase.split(/[\s-]+/)).filter((word) => /^[a-z']{3,}$/.test(word));
  var APP_WORDS = new Set(wordsIn([
    ...CUES.flatMap(([, phrases]) => phrases),
    ...Object.keys(KIND_NAMES),
    ...Object.keys(MARKERS),
    ...ASKED_ABOUT.flatMap(([, phrases]) => phrases),
    ...ASKED_OF_A_DAY,
    ...CONTACT_WORDS,
    ...DOCUMENT_WORDS,
    ...WEEKDAYS,
    ...MONTHS,
    ...DAY_WORDS,
    ...PARTS_OF_DAY,
    "noon",
    "midnight",
    "weekend",
    "hour",
    "hours",
    "minute",
    "minutes",
    "day",
    "days",
    "night",
    "nights",
    "week",
    "weeks",
    ...Object.keys(NUMBER_WORDS),
    ...Object.keys(NUMBER_SCALES),
    ...CURRENCY_WORDS,
    ...Object.keys(APP_PARTS),
    ...Object.keys(APP_PLACES)
  ]));
  var GRAMMAR_WORDS = new Set(wordsIn(GRAMMAR.flatMap(([, words2]) => words2)));

  // src/application/language/words.ts
  function stem(word) {
    const plain2 = word.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/['’]s$/, "").replace(/[^a-z0-9]/g, "");
    if (plain2.length > 4 && plain2.endsWith("ies")) return `${plain2.slice(0, -3)}y`;
    if (plain2.length > 4 && /(?:ss|x|z|ch|sh)es$/.test(plain2)) return plain2.slice(0, -2);
    if (plain2.length > 3 && plain2.endsWith("s") && !plain2.endsWith("ss") && !plain2.endsWith("us")) return plain2.slice(0, -1);
    return plain2;
  }
  function contentWords(text) {
    return text.split(/[^\p{L}\p{N}'’-]+/u).filter((word) => word && !grammarOf(word.toLowerCase().replace(/[’]/g, "'")).length).map(stem).filter(Boolean);
  }
  function soundKey(word) {
    const key3 = stem(word).replace(/ksh|x/g, "ks").replace(/ph/g, "f").replace(/ck|q/g, "k").replace(/c(?=[eiy])/g, "s").replace(/c/g, "k").replace(/sh/g, "s").replace(/([bdgjkpt])h/g, "$1").replace(/w/g, "v").replace(/z/g, "j").replace(/ee|ie|ea|ii/g, "i").replace(/oo|ou|uu/g, "u").replace(/aa/g, "a").replace(/y(?=[^aeiou]|$)/g, "i").replace(/(.)\1+/g, "$1");
    return key3.length > 2 && key3.endsWith("h") ? key3.slice(0, -1) : key3;
  }
  var skeleton = (key3) => key3.charAt(0) + key3.slice(1).replace(/[aeiou]/g, "");
  var rows = [new Int32Array(32), new Int32Array(32), new Int32Array(32)];
  function slipDistance(a, b, most = 2) {
    if (Math.abs(a.length - b.length) > most) return most + 1;
    if (rows[0].length <= b.length) rows = [new Int32Array(b.length + 1), new Int32Array(b.length + 1), new Int32Array(b.length + 1)];
    let [twoBack, above, row] = rows;
    for (let j = 0; j <= b.length; j += 1) above[j] = j;
    for (let i = 1; i <= a.length; i += 1) {
      row[0] = i;
      const ai = a.charCodeAt(i - 1);
      for (let j = 1; j <= b.length; j += 1) {
        const bj = b.charCodeAt(j - 1);
        let best = Math.min(above[j] + 1, row[j - 1] + 1, above[j - 1] + (ai === bj ? 0 : 1));
        if (i > 1 && j > 1 && ai === b.charCodeAt(j - 2) && a.charCodeAt(i - 2) === bj) best = Math.min(best, twoBack[j - 2] + 1);
        row[j] = best;
      }
      [twoBack, above, row] = [above, row, twoBack];
    }
    return above[b.length];
  }
  var slipsAllowed = (word, shortest = 4) => word.length < shortest ? 0 : word.length < 8 ? 1 : 2;
  var VOWEL = /[aeiou]/;
  function slipsBetween(typed, word, most = 2) {
    if (typed === word) return [];
    if (slipDistance(typed, word, most) > most) return void 0;
    const n = typed.length;
    const m = word.length;
    const table = Array.from({ length: n + 1 }, (_, i2) => Array.from({ length: m + 1 }, (_2, j2) => i2 === 0 ? j2 : j2 === 0 ? i2 : 0));
    for (let i2 = 1; i2 <= n; i2 += 1) {
      for (let j2 = 1; j2 <= m; j2 += 1) {
        const same2 = typed[i2 - 1] === word[j2 - 1];
        let best = Math.min((table[i2 - 1]?.[j2] ?? 0) + 1, (table[i2]?.[j2 - 1] ?? 0) + 1, (table[i2 - 1]?.[j2 - 1] ?? 0) + (same2 ? 0 : 1));
        if (i2 > 1 && j2 > 1 && typed[i2 - 1] === word[j2 - 2] && typed[i2 - 2] === word[j2 - 1]) best = Math.min(best, (table[i2 - 2]?.[j2 - 2] ?? 0) + 1);
        table[i2][j2] = best;
      }
    }
    if ((table[n]?.[m] ?? most + 1) > most) return void 0;
    const kinds = [];
    let i = n;
    let j = m;
    const at = (a, b) => table[a]?.[b] ?? Infinity;
    while (i > 0 || j > 0) {
      const here = at(i, j);
      if (i > 1 && j > 1 && typed[i - 1] === word[j - 2] && typed[i - 2] === word[j - 1] && typed[i - 1] !== typed[i - 2] && at(i - 2, j - 2) + 1 === here) {
        kinds.push("swap");
        i -= 2;
        j -= 2;
        continue;
      }
      if (i > 0 && j > 0 && typed[i - 1] === word[j - 1] && at(i - 1, j - 1) === here) {
        i -= 1;
        j -= 1;
        continue;
      }
      if (j > 0 && at(i, j - 1) + 1 === here) {
        kinds.push(word[j - 1] === word[j - 2] || word[j - 1] === word[j] ? "doubled" : "missing");
        j -= 1;
        continue;
      }
      if (i > 0 && at(i - 1, j) + 1 === here) {
        kinds.push(typed[i - 1] === typed[i - 2] || typed[i - 1] === typed[i] ? "doubled" : "extra");
        i -= 1;
        continue;
      }
      const [a = "", b = ""] = [typed[i - 1], word[j - 1]];
      kinds.push(VOWEL.test(a) && VOWEL.test(b) ? "vowel" : "wrong");
      i -= 1;
      j -= 1;
    }
    return kinds.reverse();
  }
  var BkTree = class {
    add(word) {
      if (!this.root) {
        this.root = { word, children: /* @__PURE__ */ new Map() };
        return;
      }
      let node = this.root;
      for (; ; ) {
        const distance = slipDistance(word, node.word, 64);
        if (distance === 0) return;
        const child = node.children.get(distance);
        if (!child) {
          node.children.set(distance, { word, children: /* @__PURE__ */ new Map() });
          return;
        }
        node = child;
      }
    }
    within(word, most) {
      const found = [];
      const stack = this.root ? [this.root] : [];
      while (stack.length) {
        const node = stack.pop();
        if (!node) break;
        const distance = slipDistance(word, node.word, 64);
        if (distance <= most) found.push({ word: node.word, distance });
        for (const [edge, child] of node.children) if (child && edge >= distance - most && edge <= distance + most) stack.push(child);
      }
      return found;
    }
  };

  // src/application/language/forms.ts
  var IRREGULAR_PAST = /* @__PURE__ */ new Set([
    "went",
    "bought",
    "got",
    "ate",
    "saw",
    "took",
    "had",
    "made",
    "came",
    "left",
    "paid",
    "spent",
    "met",
    "lost",
    "found",
    "gave",
    "sat",
    "slept",
    "swam",
    "drank",
    "flew",
    "rode",
    "drove",
    "ran",
    "wrote",
    "felt",
    "kept",
    "brought",
    "caught",
    "sent",
    "told",
    "thought",
    "won",
    "wore",
    "broke",
    "chose",
    "forgot",
    "began",
    "built",
    "did",
    "drew",
    "fell",
    "fought",
    "froze",
    "grew",
    "heard",
    "hid",
    "held",
    "hurt",
    "knew",
    "led",
    "lent",
    "lit",
    "meant",
    "rang",
    "rose",
    "said",
    "sang",
    "sold",
    "stood",
    "stole",
    "stuck",
    "taught",
    "threw",
    "understood",
    "woke",
    "became",
    "dug",
    "fed",
    "hung",
    "laid",
    "shook",
    "shot",
    "spoke",
    "spun",
    "swung",
    "tore",
    "wept",
    "wound",
    "climbed"
  ]);
  var IRREGULAR_BASE = {
    went: "go",
    bought: "buy",
    got: "get",
    ate: "eat",
    saw: "see",
    took: "take",
    made: "make",
    left: "leave",
    paid: "pay",
    spent: "spend",
    met: "meet",
    found: "find",
    gave: "give",
    sent: "send",
    told: "tell",
    brought: "bring",
    kept: "keep",
    wrote: "write",
    did: "do",
    drove: "drive",
    rode: "ride",
    flew: "fly",
    ran: "run",
    sold: "sell",
    taught: "teach",
    caught: "catch",
    chose: "choose",
    read: "read"
  };
  function baseOf(past) {
    const irregular = IRREGULAR_BASE[past];
    if (irregular) return [irregular];
    if (!/ed$/.test(past) || past.length < 4) return [];
    const stem2 = past.slice(0, -2);
    return [.../* @__PURE__ */ new Set([stem2, past.slice(0, -1), ...past.endsWith("ied") ? [`${past.slice(0, -3)}y`] : [], .../(.)\1$/.test(stem2) ? [stem2.slice(0, -1)] : []])];
  }
  var NOT_VERB_FORMS = /* @__PURE__ */ new Set([
    // Words ending in -ed that are no past: a closed handful of English.
    "bed",
    "red",
    "shed",
    "wed",
    "fed",
    "led",
    "hundred",
    "naked",
    "wicked",
    "sacred",
    "beloved",
    "kindred",
    "rugged",
    "jagged",
    // Words ending in -ing that are no verb form at all, as "thing" or "morning" are.
    "thing",
    "things",
    "king",
    "spring",
    "string",
    "sing",
    "bring",
    "swing",
    "wing",
    "sting",
    "sling",
    "morning",
    "evening",
    "ceiling",
    "during",
    "nothing",
    "something",
    "anything",
    "everything",
    "ping"
  ]);
  var ERRAND_VERBS = /* @__PURE__ */ new Set([
    "call",
    "email",
    "mail",
    "book",
    "confirm",
    "cancel",
    "renew",
    "print",
    "send",
    "return",
    "collect",
    "submit",
    "apply",
    "message",
    "text",
    "whatsapp",
    "order",
    "reserve",
    "exchange",
    "withdraw",
    "recharge",
    "download",
    "upload",
    "fill",
    "sign",
    "schedule",
    "ask",
    "tell",
    "find",
    "change",
    "update",
    "backup",
    "lock",
    "check",
    "pick",
    "drop",
    "wash",
    "clean",
    "charge",
    "fix",
    "repair",
    "write",
    "ring",
    "contact",
    "arrange",
    "organise",
    "organize",
    "prepare",
    "sort",
    "transfer",
    "convert",
    "register",
    "enrol",
    "enroll",
    "hire",
    "rent",
    "borrow",
    "lend",
    "share",
    "pickup",
    "verify",
    "photocopy",
    "save",
    "keep",
    "remove",
    "replace",
    "install",
    "feed",
    "make",
    "do",
    "research",
    "compare",
    "decide",
    "choose",
    "open",
    "close",
    "finish",
    "complete",
    "review",
    "list",
    "remind",
    "inform",
    "notify",
    "invite",
    "thank",
    "reply",
    "respond",
    "follow",
    "chase",
    "settle",
    "split",
    "refund",
    "claim",
    "learn",
    "read",
    "cook"
  ]);
  var GOING_VERBS = /* @__PURE__ */ new Set([
    "go",
    "drive",
    "ride",
    "fly",
    "walk",
    "visit",
    "see",
    "explore",
    "hike",
    "swim",
    "try",
    "watch",
    "eat",
    "drink",
    "travel",
    "head",
    "leave",
    "board",
    "catch",
    "climb",
    "surf",
    "dive",
    "run",
    "cycle",
    "trek",
    "sail",
    "attend",
    "join",
    "start",
    "stop",
    "wake",
    "sleep",
    "relax",
    "shop",
    "dance",
    "play"
  ]);
  function formsOf(word) {
    if (grammarOf(word).length || !/^[a-z][a-z'-]*$/.test(word) || NOT_VERB_FORMS.has(word)) return [];
    const forms = [];
    if (IRREGULAR_PAST.has(word) || word.length >= 5 && /ed$/.test(word) && !/eed$/.test(word)) forms.push("past");
    if (word.length >= 5 && /ing$/.test(word)) forms.push("gerund");
    if (ERRAND_VERBS.has(word) || GOING_VERBS.has(word)) forms.push("base");
    return forms;
  }
  function oneSlip(typed, word) {
    if (typed === word || typed[0] !== word[0]) return false;
    const slips = slipsBetween(typed, word, 1);
    return slips?.length === 1 && (slips[0] === "swap" || slips[0] === "doubled");
  }
  var VERBS = [...ERRAND_VERBS, ...GOING_VERBS];
  function verbSlipOf(word) {
    if (word.length < 3 || grammarOf(word).length || formsOf(word).length || !/^[a-z]+$/.test(word)) return void 0;
    const near = VERBS.filter((verb) => verb.length >= 4 && oneSlip(word, verb));
    return near.length === 1 ? near[0] : void 0;
  }
  function goes(word) {
    return GOING_VERBS.has(word);
  }

  // src/application/language/meaning.ts
  var JUDGING = ["good", "great", "nice", "amazing", "beautiful", "lovely", "wonderful", "awesome", "bad", "terrible", "awful", "boring", "tired", "exhausted", "crowded", "noisy", "delicious", "horrible", "perfect", "stunning", "peaceful", "fantastic", "disappointing", "incredible", "rude", "friendly", "dirty", "expensive", "worst", "best", "fun", "sad", "happy", "scary"];
  var NAMING = ["charger", "towel", "ticket", "hotel", "table", "bag", "shirt", "phone", "passport", "bottle", "camera", "laptop", "shoes", "socks", "jacket", "umbrella", "wallet", "keys", "book", "pen", "taxi", "bus", "train", "museum", "fort", "beach", "lunch", "coffee", "market", "temple", "room", "bed", "road", "car", "boat", "map", "guide", "card", "cash", "water"];
  var JUDGING_MARGIN = 0.15;
  var STRONGLY = 0.22;
  var GROUP_NEAR = 0.5;
  var GROUP_MARGIN = 0.08;
  function meaningFrom(table) {
    const words2 = table.words.split(" ");
    const dimensions = table.dimensions;
    const bytes = Uint8Array.from(atob(table.data), (char) => char.charCodeAt(0));
    const at = new Map(words2.map((word, index) => [word, index]));
    const vectors = memo(5e3);
    const vector = (word) => {
      const index = at.get(word);
      return index === void 0 ? void 0 : vectors(word, () => unpack(index));
    };
    const unpack = (index) => {
      const out = new Float32Array(dimensions);
      let norm = 0;
      for (let d = 0; d < dimensions; d += 1) {
        const position = index * dimensions + d;
        const byte = bytes[position >> 1] ?? 0;
        const q = position % 2 === 0 ? byte >> 4 : byte & 15;
        const value = (q - 7.5) / 7.5 * (table.scale[d] ?? 1);
        out[d] = value;
        norm += value * value;
      }
      const length = Math.sqrt(norm) || 1;
      for (let d = 0; d < dimensions; d += 1) out[d] = (out[d] ?? 0) / length;
      return out;
    };
    const dot = (a, b) => {
      let sum2 = 0;
      for (let d = 0; d < dimensions; d += 1) sum2 += (a[d] ?? 0) * (b[d] ?? 0);
      return sum2;
    };
    const centre = (examples) => {
      const sum2 = new Float32Array(dimensions);
      let count = 0;
      for (const example of examples) {
        const v = vector(example);
        if (!v) continue;
        count += 1;
        for (let d = 0; d < dimensions; d += 1) sum2[d] = (sum2[d] ?? 0) + (v[d] ?? 0);
      }
      const length = Math.sqrt(dot(sum2, sum2)) || 1;
      return count ? sum2.map((value) => value / length) : void 0;
    };
    const average = (word, examples) => {
      const v = vector(word);
      const known = examples.map(vector).filter((each) => Boolean(each));
      return v && known.length ? known.reduce((sum2, each) => sum2 + dot(v, each), 0) / known.length : 0;
    };
    const centres = /* @__PURE__ */ new Map();
    const judged2 = memo(5e3);
    return {
      words: words2,
      has: (word) => at.has(word),
      rank: (word) => at.get(word),
      similarity: (a, b) => {
        const va = vector(a);
        const vb = vector(b);
        return va && vb ? dot(va, vb) : 0;
      },
      judges: (word) => {
        if (!at.has(word)) return void 0;
        return judged2(word, () => {
          const score = average(word, JUDGING) - average(word, NAMING);
          return score >= STRONGLY ? "strong" : score >= JUDGING_MARGIN ? "mild" : false;
        });
      },
      groupOf: (word, groups) => {
        const v = vector(word);
        if (!v) return void 0;
        const scored = groups.map(([group, examples]) => {
          const key3 = `${group}|${examples.join(" ")}`;
          if (!centres.has(key3)) centres.set(key3, centre(examples));
          const c = centres.get(key3);
          return { group, score: c ? dot(v, c) : -1 };
        }).sort((a, b) => b.score - a.score);
        const [first, second] = scored;
        return first && first.score >= GROUP_NEAR && first.score - (second?.score ?? -1) >= GROUP_MARGIN ? first.group : void 0;
      }
    };
  }

  // src/application/language/spelling.ts
  var STRUCTURE = /* @__PURE__ */ new Set([...APP_WORDS, ...GRAMMAR_WORDS, ...VERBS]);
  var tierOf = (word) => APP_WORDS.has(word) ? "app" : "grammar";
  var COMMON = 1e4;
  var MOST = 3;
  var SLIP_ORDER = { swap: 0, doubled: 0, vowel: 1, missing: 1, extra: 1, wrong: 2 };
  var TIER_ORDER = { app: 0, grammar: 1 };
  var Index = class {
    constructor(words2) {
      this.tree = new BkTree();
      this.bySound = /* @__PURE__ */ new Map();
      for (const word of words2) {
        this.tree.add(word);
        const key3 = soundKey(word);
        this.bySound.set(key3, [...this.bySound.get(key3) ?? [], word]);
      }
    }
    within(word, most) {
      return most > 0 ? this.tree.within(word, most).filter((hit) => hit.distance > 0).map((hit) => hit.word) : [];
    }
    sounding(word) {
      return word.length >= 4 ? (this.bySound.get(soundKey(word)) ?? []).filter((other) => other !== word) : [];
    }
  };
  var structure;
  var structureIndex = () => structure ?? (structure = new Index(STRUCTURE));
  function knownWord(word, meaning) {
    if (STRUCTURE.has(word) || Boolean(meaning?.has(word)) || word in CONTRACTIONS) return true;
    const common = (each) => each.length >= 3 && (STRUCTURE.has(each) || (meaning?.rank(each) ?? Infinity) < COMMON);
    return baseOf(word).some(common) || endingsOff(word).some(common);
  }
  function endingsOff(word) {
    const ending = /(?:ing|ed|es|s)$/.exec(word)?.[0];
    if (!ending || word.length - ending.length < 2) return [];
    const root = word.slice(0, -ending.length);
    return [root, `${root}e`, root.replace(/(.)\1$/, "$1"), ...ending === "es" && root.endsWith("i") ? [`${root.slice(0, -1)}y`] : []];
  }
  function order(a, b) {
    const weight = (spelling) => spelling.slips.reduce((sum2, slip) => sum2 + 1 + SLIP_ORDER[slip] / 4, 0) - (spelling.sound ? 0.5 : 0);
    return weight(a) - weight(b) || TIER_ORDER[a.tier] - TIER_ORDER[b.tier] || a.word.localeCompare(b.word);
  }
  function spellings(typed, meaning) {
    return remembered(`${meaning ? "m" : "-"}|${typed}`, () => propose(typed, meaning));
  }
  var remembered = memo(4e3);
  function propose(typed, meaning) {
    if (!/^[a-z]{3,}$/.test(typed) || knownWord(typed, meaning)) return [];
    const found = /* @__PURE__ */ new Map();
    const offer = (word, tier, most2) => {
      if (found.has(word) || word === typed) return;
      const slips = slipsBetween(typed, word, most2);
      const sound = soundKey(typed) === soundKey(word);
      if (!slips && !sound) return;
      if (slips && typed.length < 5 && typed[0] !== word[0] && slips[0] !== "swap") return;
      if (slips && typed.length <= 5 && !meaning && slips.some((slip) => slip !== "swap" && slip !== "doubled")) return;
      found.set(word, { word, tier, slips: slips ?? [], sound });
    };
    const index = structureIndex();
    const most = Math.max(1, slipsAllowed(typed, 4));
    for (const word of index.within(typed, most)) offer(word, tierOf(word), most);
    for (const word of index.sounding(typed)) offer(word, tierOf(word), 3);
    return [...found.values()].sort(order).slice(0, MOST);
  }

  // src/application/language/spacing.ts
  var UNITS = /^(?:am|pm|kms?|kgs?|gms?|mah|ml|ltrs?|gb|mb|tb|st|nd|rd|th|x)$/i;
  var TIME = /* @__PURE__ */ new Set([...DAY_WORDS, ...PARTS_OF_DAY, ...WEEKDAYS, ...MONTHS.filter((month) => month !== "may"), "noon", "midnight", "weekend", "week", "day", "days", "nights", "hour", "hours", "minute", "minutes", "weeks"]);
  var SHORT_TIME = /* @__PURE__ */ new Set([...SHORT_MONTHS.filter((month) => month !== "may"), "min", "mins", "hr", "hrs", ...Object.keys(NUMBER_WORDS), ...Object.keys(NUMBER_SCALES)]);
  function lexiconOf(meaning, records2, starters = /* @__PURE__ */ new Set()) {
    return {
      broad: Boolean(meaning),
      yours: (word) => Boolean(records2?.knows(word)),
      resembles: (word) => Boolean(records2?.resembles(word)) || spellings(word, meaning).length > 0,
      cost(word) {
        if (word.length === 1) return void 0;
        if (grammarOf(word).length || rolesOf(word).length || TIME.has(word) || SHORT_TIME.has(word)) return 1;
        if (records2?.knows(word)) return 1;
        const rank = meaning?.rank(word);
        if (rank !== void 0) return 1 + 3 * Math.log(1 + rank) / Math.log(20001);
        if (formsOf(word).includes("base")) return 1.5;
        if (starters.has(word)) return 2;
        return void 0;
      }
    };
  }
  var structural = (part) => TIME.has(part) || rolesOf(part).length > 0 || grammarOf(part).some((role) => role !== "preposition" && role !== "filler" && role !== "general");
  var partable = (part) => part.length >= 3 ? true : part.length === 2 && grammarOf(part).length > 0 && !grammarOf(part).includes("filler");
  var ONSETS = /^(?:[aeiouy]|[bcdfghjklmnpqrstvwxz][aeiouy]|bh|bl|br|ch|cl|cr|dh|dr|dw|fl|fr|gh|gl|gr|gw|jh|kh|kl|kn|kr|ph|pl|pr|ps|qu|sc|sh|sk|sl|sm|sn|sp|sq|st|sv|sw|th|tr|ts|tw|vr|wh|wr)/;
  var beginsAsWord = (letters) => ONSETS.test(letters);
  var agrees = (parts2) => parts2.every((part, index) => part !== "an" || /^[aeiouh]/.test(parts2[index + 1] ?? "a"));
  function segment(word, lexicon) {
    if (word.length < 5 || !/^[a-z]+$/.test(word) || lexicon.cost(word) !== void 0 || lexicon.resembles(word)) return void 0;
    if (formsOf(word).some((form2) => form2 === "past" || form2 === "gerund")) return void 0;
    const best = [{ cost: 0, from: -1 }];
    for (let end = 1; end <= word.length; end += 1) {
      best[end] = { cost: Infinity, from: -1 };
      for (let start = Math.max(0, end - 20); start < end; start += 1) {
        const before = best[start];
        const part = word.slice(start, end);
        const cost = partable(part) ? lexicon.cost(part) : void 0;
        if (!before || before.cost === Infinity || cost === void 0) continue;
        if (before.cost + cost < (best[end]?.cost ?? Infinity)) best[end] = { cost: before.cost + cost, from: start };
      }
    }
    const parts2 = [];
    for (let end = word.length; end > 0; end = best[end]?.from ?? 0) parts2.unshift(word.slice(best[end]?.from ?? 0, end));
    const justified = parts2.some((part) => structural(part) || lexicon.yours(part)) && parts2.some((part) => part.length >= 4);
    if ((best[word.length]?.cost ?? Infinity) < Infinity && parts2.length >= 2 && justified && agrees(parts2)) return parts2;
    for (let cut = word.length - 4; cut >= 2; cut -= 1) {
      const head = word.slice(0, cut);
      const tail = word.slice(cut);
      if (partable(head) && (rolesOf(head).length || TIME.has(head) || grammarOf(head).includes("determiner") && agrees([head, tail]) && tail.length >= 5 && beginsAsWord(tail) || grammarOf(head).includes("preposition") && TIME.has(tail))) return [head, tail];
    }
    for (let cut = 4; cut <= word.length - 3; cut += 1) {
      const head = word.slice(0, cut);
      const tail = word.slice(cut);
      if (TIME.has(tail) || rolesOf(tail).length) return [head, tail];
    }
    return void 0;
  }
  function parts(written, lexicon) {
    const code = written === written.toUpperCase() && /\p{Lu}/u.test(written);
    const lettersFirst = /^(\p{L}+)(\d[\d,.:]*\p{L}*)$/u.exec(written);
    if (lettersFirst?.[1] && lettersFirst[2] && !/^x$/i.test(lettersFirst[1]) && !code) return [...parts(lettersFirst[1], lexicon), ...parts(lettersFirst[2], lexicon)];
    const digitsFirst = /^([₹$€£¥]?\d[\d,.:/-]*)(\p{L}{3,})$/u.exec(written);
    if (digitsFirst?.[1] && digitsFirst[2] && !UNITS.test(digitsFirst[2]) && !code) return [digitsFirst[1], ...parts(digitsFirst[2], lexicon)];
    return segment(written.toLowerCase(), lexicon)?.map((part, index, all) => {
      const start = all.slice(0, index).join("").length;
      return written.slice(start, start + part.length);
    }) ?? [written];
  }
  function brokenWord(first, second, lexicon) {
    if (!/^\p{L}+$/u.test(first) || !/^\p{L}+$/u.test(second)) return false;
    const [x, y] = [first.toLowerCase(), second.toLowerCase()];
    const [a, b, whole] = [lexicon.cost(x), lexicon.cost(y), lexicon.cost(`${x}${y}`)];
    if (whole === void 0 || x.length === 1 || y.length === 1) return false;
    if (a === void 0 || b === void 0) return true;
    const closed = (word) => grammarOf(word).length > 0 || rolesOf(word).length > 0 || TIME.has(word);
    return whole < a + b && !(closed(x) && closed(y)) && !rolesOf(`${x} ${y}`).length;
  }

  // src/application/language/time.ts
  var WEEKDAY_WORDS = [...WEEKDAYS, ...SHORT_WEEKDAYS].map((word) => word === "sun" ? String.raw`sun(?!\s+(?:hat|cream|block|dress|lotion|glasses|shade|cap|screen))` : word).join("|");
  var MONTH = String.raw`(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)`;
  var TIME_12H = /\b(?:at\s+|around\s+|by\s+)?(\d{1,2})(?:[:.](\d{2}))?\s*([ap])\.?m\b\.?/i;
  var TIME_24H = /\b(?:at\s+|around\s+|by\s+)?(0\d|1\d|2[0-3]|\d)[:.]([0-5]\d)\b/;
  var NOON = /\b(?:at\s+|around\s+|by\s+)?(noon|midday|midnight)\b/i;
  var AT_HOUR = new RegExp(String.raw`(?:\b(?:at|around|by)\s+|@\s*)(\d{1,2})(?:\s*o['’]?clock)?(?![\d:.]|\s*(?:st|nd|rd|th|%|[ap]\.?m\b))(?!\s+(?:of\s+)?${MONTH}\b)(?=\s|[,.;!?]|$)|\b(\d{1,2})\s*o['’]?clock\b`, "i");
  var MEAL_HOUR = /\b(?:breakfast|brunch|lunch|dinner|supper|drinks)\s+(\d{1,2})(?![\d:.,]|\s*(?:st|nd|rd|th|%|x\b|people|persons|guests|pax|of\b))\b/i;
  var TRAILING_HOUR = /(?:^|\s)(\d{1,2})\s*$/;
  var DAY_WORDS2 = /\b(today|tonight|tomorrow|tmrw|tmr|day after tomorrow|day before yesterday|yesterday|last night)\b/i;
  var WEEKDAY = new RegExp(String.raw`\b(?:on\s+)?(?:this\s+|next\s+|last\s+)?(${WEEKDAY_WORDS})\b`, "i");
  var WEEK_WORDS = /\b(?:on\s+|over\s+|this\s+)?(?:the\s+)?(next\s+week(?:end)?|weekend)\b/i;
  var DATE_DAY_MONTH = new RegExp(String.raw`\b(?:on\s+)?(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?(${MONTH})\b`, "i");
  var DATE_MONTH_DAY = new RegExp(String.raw`\b(?:on\s+)?(${MONTH})\s+(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)?\b`, "i");
  var ORDINAL_DAY = /\b(?:on|by|the|till|until)\s+(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)\b/i;
  var RELATIVE = /\bin\s+(\d{1,3}|an?|one|two|three|four|five|six|seven|eight|nine|ten)\s+(minutes?|mins?|hours?|hrs?|days?|weeks?)\b/i;
  var PART_OF_DAY = /\b(?:in the\s+)?(morning|afternoon|evening|night)\b/i;
  var DAY_ALIASES = {
    tommorow: "tomorrow",
    "2moro": "tomorrow",
    "2morrow": "tomorrow",
    tmw: "tomorrow",
    tonite: "tonight",
    "2nite": "tonight",
    yday: "yesterday",
    wensday: "wednesday"
  };
  var SLIP_WORDS = [...WEEKDAYS, "tomorrow", "tonight", "yesterday", ...MONTHS.filter((month) => month.length >= 6)];
  var NOT_SLIPS = /* @__PURE__ */ new Set(["sundae", "sundry", "sunray", "augusta"]);
  function oneSlipFrom(typed, word) {
    const slips = typed === word ? void 0 : slipsBetween(typed, word, 1);
    return slips?.length === 1 && (typed.length >= word.length || word.length >= 7);
  }
  function slipRank(typed, word) {
    if (typed.length < word.length) return 1;
    if (typed.length > word.length) return 2;
    return slipsBetween(typed, word, 1)?.[0] === "swap" ? 0 : 3;
  }
  function slipReadings(text) {
    let second;
    const fixed = text.replace(/[a-z0-9]+/gi, (token2, offset) => {
      const lower = token2.toLowerCase();
      const alias = DAY_ALIASES[lower];
      if (alias) return alias;
      if (lower.length < 5 || NOT_SLIPS.has(lower) || SLIP_WORDS.includes(lower)) return token2;
      const [first, other] = SLIP_WORDS.filter((word) => oneSlipFrom(lower, word)).sort((a, b) => slipRank(lower, a) - slipRank(lower, b));
      if (first && other && second === void 0) second = `${text.slice(0, offset)}${other}${text.slice(offset + token2.length)}`;
      return first ?? token2;
    });
    return second === void 0 ? [fixed] : [fixed, fixSlips(second)];
  }
  function fixSlips(text) {
    return slipReadings(text)[0];
  }
  function onTheClock(hour, words2) {
    if (hour > 12) return hour;
    if (/\b(?:morning|breakfast|brunch|wake|wakes|waking|woke|alarm|sunrise|dawn)\b/i.test(words2)) return hour;
    if (/\b(?:afternoon|evening|tonight|night|dinner|supper|drinks|sunset|dusk)\b/i.test(words2)) return hour === 12 ? 12 : hour + 12;
    if (/\blunch\b/i.test(words2)) return hour >= 11 ? hour : hour + 12;
    return hour >= 7 ? hour : hour + 12;
  }
  function nextDayOfMonth(today, day) {
    let year = Number(today.slice(0, 4));
    let month = Number(today.slice(5, 7)) + (day < Number(today.slice(8, 10)) ? 1 : 0);
    for (let tries = 0; tries < 3; tries += 1, month += 1) {
      if (month > 12) {
        month = 1;
        year += 1;
      }
      if (new Date(Date.UTC(year, month - 1, day)).getUTCDate() === day) return `${year}-${pad(month)}-${pad(day)}`;
    }
    return void 0;
  }
  var DAY_TOKEN = String.raw`(?:today|tonight|tomorrow|${WEEKDAY_WORDS}|\d{1,2}(?:st|nd|rd|th)?\s+${MONTH}|${MONTH}\s+\d{1,2}(?:st|nd|rd|th)?)`;
  var DAY_RANGE = new RegExp(String.raw`\b(?:from\s+)?(?:on\s+)?(${DAY_TOKEN})\s*(?:to|till|until|through|thru|–|—|-)\s*(?:the\s+)?(${DAY_TOKEN})\b`, "i");
  var SPAN_SEPARATOR = String.raw`\s*(?:-|–|—|to|till|until|through|thru)\s*`;
  var RANGE_IN_MONTH = new RegExp(String.raw`\b(?:from\s+)?(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)?${SPAN_SEPARATOR}(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?(${MONTH})\b`, "i");
  var MONTH_RANGE = new RegExp(String.raw`\b(?:from\s+)?(${MONTH})\s+(\d{1,2})(?:st|nd|rd|th)?${SPAN_SEPARATOR}(\d{1,2})(?:st|nd|rd|th)?\b`, "i");
  var FOR_NIGHTS = /\bfor\s+(\d{1,2}|a|one|two|three|four|five|six|seven|eight|nine|ten)\s+(nights?|days?)\b/i;
  function spansDays(text) {
    const fixed = fixSlips(text);
    return DAY_RANGE.test(fixed) || RANGE_IN_MONTH.test(fixed) || MONTH_RANGE.test(fixed);
  }
  function findWhenAndUntil(text, context, options = {}) {
    const [primary, slipped] = slipReadings(text);
    const reading = spanIn(primary, context, { ...options, words: options.words ?? text });
    if (!reading.found || !slipped || reading.found.otherDate) return reading;
    const other = spanIn(slipped, context, { ...options, words: options.words ?? text }).found;
    return other && other.date !== reading.found.date ? { ...reading, found: { ...reading.found, otherDate: other.date } } : reading;
  }
  function spanIn(fixed, context, options) {
    let body = fixed;
    let lastToken;
    let nights;
    const replace = (match, first, last) => {
      body = `${body.slice(0, match.index)} ${first} ${body.slice(match.index + match[0].length)}`;
      lastToken = last;
    };
    const inMonth = RANGE_IN_MONTH.exec(body);
    const monthFirst = inMonth ? null : MONTH_RANGE.exec(body);
    const range2 = inMonth || monthFirst ? null : DAY_RANGE.exec(body);
    if (inMonth?.[1] && inMonth[2] && inMonth[3]) replace(inMonth, `${inMonth[1]} ${inMonth[3]}`, `${inMonth[2]} ${inMonth[3]}`);
    else if (monthFirst?.[1] && monthFirst[2] && monthFirst[3]) replace(monthFirst, `${monthFirst[2]} ${monthFirst[1]}`, `${monthFirst[3]} ${monthFirst[1]}`);
    else if (range2?.[1] && range2[2]) replace(range2, range2[1], range2[2]);
    else {
      const stay = FOR_NIGHTS.exec(body);
      if (stay?.[1] && stay[2]) {
        const count = COUNTS[stay[1].toLowerCase()] ?? Number(stay[1]);
        nights = /night/i.test(stay[2]) ? count : count - 1;
        body = `${body.slice(0, stay.index)} ${body.slice(stay.index + stay[0].length)}`;
      }
    }
    const read = readWhen(tidy(body), context, options);
    if (!read) return { found: read };
    const found = nights ? { ...read, rest: tidy(read.rest.replace(/(?:^|\s+)from\s*$/i, "")) } : read;
    let until2;
    if (lastToken) {
      const from = { now: new Date(Temporal.localDateTimeToInstant(`${found.date}T12:00`, context.timeZone)), timeZone: context.timeZone };
      until2 = findWhen(lastToken, from)?.date;
    } else if (nights && nights > 0) {
      until2 = Temporal.addDays(found.date, nights);
    }
    return { found, ...until2 && until2 > found.date ? { until: until2 } : {} };
  }
  function findWhen(input, context, options = {}) {
    const [text, slipped] = slipReadings(input);
    const found = readWhen(text, context, options);
    if (!found || !slipped || found.otherDate) return found;
    const other = readWhen(slipped, context, options);
    return other && other.date !== found.date ? { ...found, otherDate: other.date } : found;
  }
  function readWhen(text, context, options) {
    const words2 = options.words ? fixSlips(options.words) : text;
    const today = Temporal.dateInTimeZone(context.now, context.timeZone);
    const weekday2 = Temporal.isoDateAtNoon(today).getDay();
    let rest = text;
    let date;
    let dayFrom;
    let otherDate;
    let hour;
    let minute = 0;
    let evening = false;
    let loose = false;
    const take = (pattern, keep2 = () => "") => {
      const match = pattern.exec(rest);
      if (match) rest = `${rest.slice(0, match.index)} ${keep2(match)} ${rest.slice(match.index + match[0].length)}`;
      return match;
    };
    const on = (day, from = "named") => {
      date = day;
      dayFrom = from;
    };
    const later = take(RELATIVE);
    if (later?.[1] && later[2]) {
      const count = COUNTS[later[1].toLowerCase()] ?? Number(later[1]);
      const unit = later[2].toLowerCase();
      if (/^(?:min|hour|hr)/.test(unit)) {
        const instant = new Date(context.now.getTime() + count * (unit.startsWith("min") ? 6e4 : 36e5));
        const clock2 = Temporal.zonedParts(instant, context.timeZone);
        on(Temporal.dateInTimeZone(instant, context.timeZone));
        hour = clock2.hour;
        minute = clock2.minute;
      } else on(Temporal.addDays(today, unit.startsWith("week") ? count * 7 : count));
    }
    if (hour === void 0) {
      const time12 = take(TIME_12H);
      const time24 = time12 ? null : take(TIME_24H);
      const midday = time12 || time24 ? null : take(NOON);
      if (time12) {
        hour = Number(time12[1]) % 12 + (time12[3]?.toLowerCase() === "p" ? 12 : 0);
        minute = Number(time12[2] ?? 0);
      } else if (time24?.[1]) {
        hour = time24[1].startsWith("0") ? Number(time24[1]) : onTheClock(Number(time24[1]), words2);
        minute = Number(time24[2]);
      } else if (midday?.[1]) hour = midday[1].toLowerCase() === "midnight" ? 0 : 12;
    }
    const dayWord = date ? null : take(DAY_WORDS2);
    if (dayWord?.[1]) {
      const word = dayWord[1].toLowerCase();
      const offset = word === "day after tomorrow" ? 2 : word === "day before yesterday" ? -2 : word === "yesterday" || word === "last night" ? -1 : word.startsWith("tom") || word.startsWith("tm") ? 1 : 0;
      on(Temporal.addDays(today, offset));
      evening = word === "tonight" || word === "last night";
    }
    if (!date) {
      const day = take(WEEKDAY);
      if (day?.[1]) {
        const name = day[1].toLowerCase().slice(0, 3);
        const target = WEEKDAYS.findIndex((weekdayName) => weekdayName.startsWith(name));
        const ahead = (target - weekday2 + 7) % 7;
        if (/\blast\s/i.test(day[0])) on(Temporal.addDays(today, -((weekday2 - target + 7) % 7 || 7)));
        else if (/\bnext\s/i.test(day[0])) {
          on(Temporal.addDays(today, ahead || 7));
          if (ahead > 0) otherDate = Temporal.addDays(today, ahead + 7);
        } else on(Temporal.addDays(today, ahead), "weekday");
      }
    }
    if (!date) {
      const week = take(WEEK_WORDS);
      if (week?.[1]) {
        const word = week[1].toLowerCase().replace(/\s+/g, " ");
        const saturday = weekday2 === 0 ? 0 : 6 - weekday2;
        const offset = word === "next week" ? (1 - weekday2 + 7) % 7 || 7 : word === "next weekend" ? weekday2 === 0 ? 6 : weekday2 === 6 ? 7 : saturday : saturday;
        on(Temporal.addDays(today, offset));
        if (word === "next weekend" && weekday2 >= 1 && weekday2 <= 5) otherDate = Temporal.addDays(today, offset + 7);
      }
    }
    if (!date) {
      const dayMonth = take(DATE_DAY_MONTH);
      const monthDay = dayMonth ? null : take(DATE_MONTH_DAY);
      const day = Number(dayMonth?.[1] ?? monthDay?.[2]);
      const monthName = (dayMonth?.[2] ?? monthDay?.[1] ?? "").toLowerCase().slice(0, 3);
      const month = SHORT_MONTHS.indexOf(monthName) + 1;
      if (month > 0 && day >= 1 && day <= 31) {
        const year = Number(today.slice(0, 4));
        let candidate = `${year}-${pad(month)}-${pad(day)}`;
        if (candidate < Temporal.addDays(today, -30)) candidate = `${year + 1}-${pad(month)}-${pad(day)}`;
        on(candidate);
      }
    }
    if (!date) {
      const ordinal = take(ORDINAL_DAY);
      const day = ordinal ? nextDayOfMonth(today, Number(ordinal[1])) : void 0;
      if (day) on(day);
    }
    if (hour === void 0) {
      const said = take(AT_HOUR) ?? take(MEAL_HOUR, (match) => match[0].replace(/\d+$/, "")) ?? (options.trailingHour ? take(TRAILING_HOUR) : null);
      const value = Number(said?.[1] ?? said?.[2]);
      if (said && value >= 1 && value <= 23) {
        hour = onTheClock(value, words2);
        loose = true;
      }
    }
    if (hour === void 0) {
      const part = take(PART_OF_DAY);
      if (part) hour = { morning: 9, afternoon: 14, evening: 18, night: 20 }[part[1]?.toLowerCase()] ?? void 0;
      else if (evening) hour = 20;
      else if (!date) return void 0;
    } else if (loose) take(PART_OF_DAY);
    const hasTime = hour !== void 0;
    if (!date) {
      date = nextClock(hour ?? 0, minute, context);
    }
    return { date, hour: hour ?? 12, minute, hasTime, ...dayFrom ? { dayFrom } : {}, ...otherDate ? { otherDate } : {}, rest: tidy(rest.replace(/(?:^|\s+)(?:at|on|by|around)\s*$/i, "")) };
  }
  function nextClock(hour, minute, context) {
    const today = Temporal.dateInTimeZone(context.now, context.timeZone);
    const clock2 = Temporal.zonedParts(context.now, context.timeZone);
    const passed = hour < clock2.hour || hour === clock2.hour && minute <= clock2.minute;
    return passed ? Temporal.addDays(today, 1) : today;
  }
  function dayIn(text, context) {
    const found = findWhen(text, context);
    return found?.dayFrom && !found.hasTime ? { date: found.date, rest: found.rest } : void 0;
  }
  function whenIn(text, context) {
    const found = findWhen(text, context);
    if (!found) return void 0;
    return {
      ...found.dayFrom ? { date: found.date, dayFrom: found.dayFrom } : {},
      ...found.hasTime ? { hour: found.hour, minute: found.minute } : {},
      ...found.otherDate ? { otherDate: found.otherDate } : {},
      rest: found.rest
    };
  }
  function daysIn(text, context) {
    const { found, until: until2 } = findWhenAndUntil(text, context);
    return found && until2 ? { date: found.date, until: until2, rest: found.rest } : void 0;
  }
  function dayGone(day, context) {
    if (!day.date) return void 0;
    const today = Temporal.dateInTimeZone(context.now, context.timeZone);
    if (day.date <= today) return day.date;
    return day.dayFrom === "weekday" ? Temporal.addDays(day.date, -7) : void 0;
  }

  // src/application/language/money.ts
  var CURRENCY = String.raw`(?:${CURRENCY_SIGNS}|${CURRENCY_NAMES})`;
  var NUMBER = String.raw`(\d[\d,]*(?:\.\d{1,2})?)`;
  var CURRENCY_WORD = new RegExp(String.raw`[₹$€£¥]|\b(?:${CURRENCY_NAMES})(?=\s|\d|$)`, "i");
  var MONEY_LEADING = new RegExp(String.raw`^${CURRENCY}\s*${NUMBER}\s+(.+)$`, "i");
  var MONEY_TRAILING = new RegExp(String.raw`^(.+?)\s+${CURRENCY}\s*${NUMBER}$`, "i");
  var MONEY_SUFFIX_CURRENCY = new RegExp(String.raw`^${NUMBER}\s*${CURRENCY}\s+(.+)$`, "i");
  var MONEY_LAST_SUFFIX_CURRENCY = new RegExp(String.raw`^(.+?)\s+${NUMBER}\s*${CURRENCY}$`, "i");
  var BARE_NUMBER_LEADING = new RegExp(String.raw`^${NUMBER}\s+(.+)$`);
  var BARE_NUMBER_TRAILING = new RegExp(String.raw`^(.+?)\s+${NUMBER}$`);
  var THOUSANDS = /(\d+(?:\.\d+)?)\s?k\b/gi;
  var BEFORE_A_CLOCK = /\b(?:at|by|around|from|till|until|before|after)$|@$/i;
  var SPENDING = [
    ["Transport", ["taxi", "cab", "uber", "ola", "lyft", "grab", "metro", "subway", "bus", "train", "flight", "fuel", "petrol", "diesel", "gas", "parking", "toll", "auto", "rickshaw", "tuktuk", "ferry", "tram", "fare", "car"]],
    ["Food", ["dinner", "lunch", "breakfast", "brunch", "coffee", "tea", "chai", "snack", "snacks", "restaurant", "cafe", "drinks", "beer", "wine", "groceries", "food", "meal", "dessert", "ice cream", "water"]],
    ["Stay", ["hotel", "hostel", "airbnb", "room", "stay", "lodge", "homestay", "rent", "deposit"]],
    ["Activities", ["museum", "entry", "tour", "show", "tickets", "ticket", "concert", "park", "guide", "spa", "class"]],
    ["Shopping", ["souvenir", "souvenirs", "gift", "gifts", "shopping", "clothes", "market"]],
    ["Other", ["tip", "fee", "sim", "laundry", "atm", "charges", "visa"]]
  ];
  function spendingCategoryOf(words2) {
    const lower = words2.toLocaleLowerCase();
    return SPENDING.find(([, starters]) => starters.some((word) => new RegExp(String.raw`\b${word}s?\b`).test(lower)))?.[0];
  }
  var parseAmount = (raw) => Number(raw.replace(/,/g, ""));
  function findMoney(raw, bare) {
    const text = raw.replace(THOUSANDS, (_, digits) => String(Math.round(Number(digits) * 1e3)));
    const found = moneyIn(text, bare);
    return found && { ...found, rest: tidy(found.rest.replace(/^(?:on|for)\s+/i, "").replace(/\s+(?:on|for|at)$/i, "")) };
  }
  function moneyIn(text, isMoney) {
    const leading = MONEY_LEADING.exec(text);
    if (leading?.[1] && leading[2]) return { amount: parseAmount(leading[1]), rest: leading[2] };
    const suffix = MONEY_SUFFIX_CURRENCY.exec(text);
    if (suffix?.[1] && suffix[2]) return { amount: parseAmount(suffix[1]), rest: suffix[2] };
    const trailing = MONEY_TRAILING.exec(text);
    if (trailing?.[1] && trailing[2]) return { amount: parseAmount(trailing[2]), rest: trailing[1] };
    const lastSuffix = MONEY_LAST_SUFFIX_CURRENCY.exec(text);
    if (lastSuffix?.[1] && lastSuffix[2]) return { amount: parseAmount(lastSuffix[2]), rest: lastSuffix[1] };
    const bareLeading = BARE_NUMBER_LEADING.exec(text);
    const bareTrailing = BARE_NUMBER_TRAILING.exec(text);
    const bare = bareLeading?.[1] && bareLeading[2] ? { amount: parseAmount(bareLeading[1]), rest: bareLeading[2] } : bareTrailing?.[1] && bareTrailing[2] && !BEFORE_A_CLOCK.test(bareTrailing[1]) ? { amount: parseAmount(bareTrailing[2]), rest: bareTrailing[1], bareAfter: true } : void 0;
    if (bare && isMoney(bare.rest)) return bare;
    return void 0;
  }
  function anyAmount(text) {
    const match = /(\d[\d,]*(?:\.\d{1,2})?)/.exec(text);
    return match?.[1] ? { amount: parseAmount(match[1]), rest: tidy(text.replace(match[0], "").replace(CURRENCY_WORD, "")) } : void 0;
  }

  // src/application/things/starter-groups.ts
  var STARTER_GROUPS = [
    ["Clothing", [
      "clothes",
      "shirt",
      "t-shirt",
      "tee",
      "top",
      "blouse",
      "kurta",
      "kurti",
      "saree",
      "lehenga",
      "dupatta",
      "salwar",
      "churidar",
      "leggings",
      "jeans",
      "trousers",
      "pants",
      "shorts",
      "skirt",
      "dress",
      "nightwear",
      "pyjamas",
      "nightsuit",
      "nighty",
      "lungi",
      "dhoti",
      "underwear",
      "innerwear",
      "bra",
      "boxers",
      "vest",
      "socks",
      "stockings",
      "sweater",
      "cardigan",
      "hoodie",
      "jacket",
      "fleece",
      "down jacket",
      "thermals",
      "shawl",
      "stole",
      "muffler",
      "scarf",
      "gloves",
      "woollen cap",
      "beanie",
      "raincoat",
      "poncho",
      "blazer",
      "suit",
      "tie",
      "formal shirt",
      "sherwani",
      "swimsuit",
      "swimwear",
      "trunks",
      "track pants",
      "tracksuit",
      "gym clothes",
      "sports bra",
      "petticoat",
      "camisole",
      "jumper",
      "coat",
      "windcheater"
    ]],
    ["Footwear", [
      "walking shoes",
      "sports shoes",
      "school shoes",
      "ballet flats",
      "wedges",
      "stilettos",
      "kitten heels",
      "brogues",
      "oxfords",
      "derby shoes",
      "canvas shoes",
      "espadrilles",
      "ankle boots",
      "rain boots",
      "clogs",
      "mules",
      "paduka",
      "slides",
      "trekking sandals",
      "spare laces",
      "shoe horn",
      "shoe deodoriser",
      "shoe brush",
      "shoes",
      "sandals",
      "slippers",
      "chappals",
      "flip flops",
      "floaters",
      "sneakers",
      "running shoes",
      "hiking boots",
      "trekking shoes",
      "boots",
      "snow boots",
      "heels",
      "formal shoes",
      "loafers",
      "crocs",
      "kolhapuri",
      "juttis",
      "mojaris",
      "bathroom slippers",
      "gumboots",
      "water shoes",
      "shoe bag",
      "shoe polish",
      "insoles",
      "socks for shoes"
    ]],
    ["Toiletries", [
      "toiletries",
      "toothbrush",
      "brush",
      "toothpaste",
      "tongue cleaner",
      "floss",
      "mouthwash",
      "soap",
      "body wash",
      "shower gel",
      "shampoo",
      "conditioner",
      "hair oil",
      "comb",
      "hairbrush",
      "hair ties",
      "hair clips",
      "face wash",
      "cleanser",
      "moisturiser",
      "cold cream",
      "sunscreen",
      "lip balm",
      "deodorant",
      "perfume",
      "attar",
      "talcum powder",
      "razor",
      "shaving cream",
      "aftershave",
      "trimmer",
      "nail cutter",
      "tweezers",
      "cotton buds",
      "cotton pads",
      "makeup",
      "kajal",
      "lipstick",
      "foundation",
      "makeup remover",
      "sanitary pads",
      "tampons",
      "menstrual cup",
      "wet wipes",
      "tissues",
      "hand sanitiser",
      "towel",
      "face towel",
      "loofah",
      "mirror",
      "contact lens solution",
      "hair dryer",
      "body lotion",
      "vaseline",
      "bindi",
      "sindoor",
      "mehndi",
      "toiletry bag"
    ]],
    ["Medicines", [
      "medicines",
      "first aid kit",
      "paracetamol",
      "crocin",
      "dolo",
      "ibuprofen",
      "painkiller",
      "antacid",
      "digene",
      "eno",
      "ors",
      "electral",
      "antibiotics",
      "antiseptic cream",
      "dettol",
      "betadine",
      "savlon",
      "band aid",
      "bandage",
      "crepe bandage",
      "cotton roll",
      "thermometer",
      "cough syrup",
      "lozenges",
      "vicks",
      "balm",
      "moov",
      "volini",
      "eye drops",
      "ear drops",
      "nasal spray",
      "inhaler",
      "insulin",
      "glucometer",
      "bp machine",
      "vitamins",
      "multivitamin",
      "allergy tablets",
      "cetirizine",
      "motion sickness tablets",
      "avomine",
      "diamox",
      "loperamide",
      "mosquito repellent",
      "odomos",
      "prescription",
      "pill box",
      "hot water bag",
      "knee cap",
      "ointment",
      "gel",
      "cream for rash",
      "homeopathy",
      "ayurvedic medicine"
    ]],
    ["Electronics", [
      "electronics",
      "phone",
      "mobile",
      "phone charger",
      "charger",
      "charging cable",
      "usb cable",
      "type c cable",
      "lightning cable",
      "power bank",
      "travel adapter",
      "universal adapter",
      "extension board",
      "laptop",
      "laptop charger",
      "tablet",
      "ipad",
      "kindle",
      "earphones",
      "headphones",
      "earbuds",
      "airpods",
      "smartwatch",
      "fitness band",
      "camera",
      "camera battery",
      "lens",
      "memory card",
      "sd card",
      "hard disk",
      "pen drive",
      "card reader",
      "tripod",
      "selfie stick",
      "gopro",
      "drone",
      "bluetooth speaker",
      "mouse",
      "keyboard",
      "hotspot",
      "wifi dongle",
      "trimmer charger",
      "batteries",
      "torch",
      "headlamp",
      "hair straightener",
      "electric kettle",
      "router",
      "sim card"
    ]],
    ["Documents & money", [
      "documents",
      "passport",
      "visa",
      "tickets",
      "boarding pass",
      "itinerary",
      "hotel booking",
      "id card",
      "aadhaar",
      "pan card",
      "voter id",
      "driving licence",
      "rc book",
      "insurance",
      "travel insurance",
      "vaccination certificate",
      "permit",
      "photocopies",
      "passport photos",
      "wallet",
      "purse",
      "cash",
      "money",
      "coins",
      "atm card",
      "debit card",
      "credit card",
      "forex card",
      "currency",
      "cheque book",
      "keys",
      "house keys",
      "car keys",
      "office id",
      "student id",
      "visiting cards",
      "document pouch",
      "address list"
    ]],
    ["Books & stationery", [
      "textbook",
      "comics",
      "audiobook",
      "travel journal",
      "planner",
      "calendar",
      "pens",
      "gel pen",
      "fountain pen",
      "ink",
      "refill",
      "ruler",
      "geometry box",
      "calculator",
      "paper",
      "a4 sheets",
      "clipboard",
      "post-its",
      "tape for paper",
      "paper clips",
      "binder clips",
      "drawing book",
      "watercolours",
      "brushes for painting",
      "bookmark",
      "reading light",
      "dictionary",
      "map",
      "books",
      "book",
      "novel",
      "guidebook",
      "magazine",
      "kindle",
      "e-reader",
      "notebook",
      "diary",
      "journal",
      "pen",
      "pencil",
      "eraser",
      "sharpener",
      "highlighter",
      "markers",
      "sticky notes",
      "files",
      "folder",
      "notepad",
      "colours",
      "sketchbook",
      "crayons",
      "stapler",
      "scissors for paper",
      "glue stick",
      "envelopes",
      "religious book",
      "gita",
      "prayer book"
    ]],
    ["Food & snacks", [
      "food",
      "snacks",
      "dry fruits",
      "almonds",
      "cashews",
      "walnuts",
      "raisins",
      "dates",
      "anjeer",
      "figs",
      "pistachios",
      "makhana",
      "chikki",
      "biscuits",
      "cookies",
      "rusk",
      "namkeen",
      "chips",
      "bhujia",
      "mathri",
      "khakhra",
      "thepla",
      "theplas",
      "laddoo",
      "sweets",
      "chocolate",
      "energy bars",
      "protein bars",
      "instant noodles",
      "maggi",
      "poha",
      "upma mix",
      "oats",
      "muesli",
      "cereal",
      "bread",
      "peanut butter",
      "jam",
      "honey",
      "jaggery",
      "sugar",
      "salt",
      "pickle",
      "chutney",
      "masala",
      "spices",
      "tea",
      "tea bags",
      "coffee",
      "milk powder",
      "fruits",
      "apples",
      "bananas",
      "lemons",
      "ginger",
      "garlic",
      "rice",
      "dal",
      "atta",
      "ghee",
      "oil",
      "cheese",
      "juice",
      "tetra pack",
      "glucose biscuits",
      "electrolyte powder"
    ]],
    ["Bedding & linen", [
      "sheets",
      "fitted sheet",
      "flat sheet",
      "bedspread",
      "bolster",
      "bolster cover",
      "cushion",
      "cushion cover",
      "quilt cover",
      "blanket cover",
      "sleeping mat",
      "inflatable pillow",
      "camping pillow",
      "floor mattress",
      "air mattress",
      "chatai",
      "durrie",
      "table cloth",
      "napkins",
      "kitchen towel",
      "beach towel",
      "bathrobe",
      "bedding",
      "blanket",
      "quilt",
      "razai",
      "dohar",
      "comforter",
      "duvet",
      "bedsheet",
      "bed cover",
      "pillow",
      "pillow cover",
      "pillowcase",
      "mattress",
      "mattress topper",
      "sleeping bag",
      "sleeping bag liner",
      "travel pillow",
      "neck pillow",
      "bath towel",
      "hand towel",
      "towels",
      "mosquito net",
      "curtains",
      "eye mask",
      "ear plugs",
      "shawl for sleeping"
    ]],
    ["Kitchen", [
      "kitchen",
      "water bottle",
      "bottle",
      "copper bottle",
      "steel bottle",
      "flask",
      "thermos",
      "tumbler",
      "glass",
      "mug",
      "cup",
      "plate",
      "bowl",
      "spoon",
      "fork",
      "knife",
      "cutlery",
      "spork",
      "lunch box",
      "tiffin",
      "dabba",
      "containers",
      "pressure cooker",
      "pan",
      "kadai",
      "pot",
      "induction",
      "electric cooker",
      "spatula",
      "ladle",
      "chopping board",
      "peeler",
      "can opener",
      "kettle",
      "tea strainer",
      "dish soap",
      "scrubber",
      "matchbox",
      "lighter",
      "foil",
      "cling wrap",
      "zip lock containers",
      "water purifier",
      "filter bottle"
    ]],
    ["Accessories", [
      "reading glasses",
      "sunglasses case",
      "spectacle case",
      "contact lenses",
      "wristwatch",
      "smart ring",
      "pendant",
      "nose pin",
      "toe rings",
      "payal",
      "hair clip",
      "scrunchie",
      "headband",
      "dupatta pin",
      "safety pin for saree",
      "beret",
      "fedora",
      "baseball cap",
      "gloves for driving",
      "pocket square",
      "wallet chain",
      "sling purse",
      "fanny pack",
      "lanyard",
      "neck warmer",
      "ear muffs",
      "rain hat",
      "fan",
      "hand fan",
      "accessories",
      "sunglasses",
      "glasses",
      "spectacles",
      "watch",
      "jewellery",
      "earrings",
      "necklace",
      "bangles",
      "bracelet",
      "ring",
      "chain",
      "mangalsutra",
      "anklet",
      "hair band",
      "cap",
      "hat",
      "sun hat",
      "belt",
      "tie pin",
      "cufflinks",
      "umbrella",
      "handkerchief",
      "bandana",
      "buff",
      "mask",
      "face mask",
      "keychain",
      "brooch",
      "clutch"
    ]],
    ["Bags & organisers", [
      "cabin bag",
      "check-in bag",
      "travel bag",
      "hiking backpack",
      "school bag",
      "messenger bag",
      "camera bag",
      "toiletry pouch",
      "cosmetic pouch",
      "jewellery pouch",
      "cable organiser",
      "shoe pouch",
      "travel organiser",
      "compression bags",
      "vacuum bags",
      "zip pouches",
      "mesh bags",
      "drawstring bag",
      "foldable bag",
      "jhola",
      "potli",
      "travel wallet",
      "passport holder",
      "neck pouch",
      "bag tags",
      "tsa lock",
      "combination lock",
      "luggage strap",
      "luggage scale",
      "trolley bag",
      "bags",
      "backpack",
      "daypack",
      "rucksack",
      "suitcase",
      "trolley",
      "duffel bag",
      "sling bag",
      "handbag",
      "tote bag",
      "laptop bag",
      "packing cubes",
      "pouch",
      "ziplock bags",
      "plastic bags",
      "shopping bag",
      "laundry bag",
      "dry bag",
      "rain cover",
      "luggage lock",
      "padlock",
      "cable lock",
      "luggage tag",
      "money belt",
      "waist pouch",
      "garment bag",
      "carry bag"
    ]],
    ["Outdoors & sport", [
      "trekking stick",
      "sleeping bag for camping",
      "camping chair",
      "camping table",
      "hammock",
      "lantern",
      "camp light",
      "bear spray",
      "water filter",
      "purification tablets",
      "first aid for trek",
      "gaiter",
      "rain poncho for trek",
      "trekking gloves",
      "balaclava",
      "snow goggles",
      "skis",
      "snowboard",
      "ski gloves",
      "wetsuit",
      "surfboard",
      "kayak paddle",
      "dumbbells",
      "jump rope",
      "gym bag",
      "sports shoes for gym",
      "shin guards",
      "tennis racket",
      "shuttlecocks",
      "cricket ball",
      "cards for games",
      "board game",
      "kite",
      "sports bottle",
      "cooler box",
      "ice box",
      "picnic mat",
      "picnic basket",
      "bike lock",
      "bicycle pump",
      "trekking poles",
      "walking stick",
      "tent",
      "camping mat",
      "yoga mat",
      "headlamp",
      "compass",
      "whistle",
      "carabiner",
      "rope",
      "gaiters",
      "crampons",
      "ice axe",
      "microspikes",
      "binoculars",
      "swimming goggles",
      "swim cap",
      "life jacket",
      "snorkel",
      "fins",
      "cycling helmet",
      "helmet",
      "gym gloves",
      "skipping rope",
      "resistance band",
      "football",
      "badminton racket",
      "cricket bat",
      "frisbee",
      "hydration pack",
      "trekking bag",
      "camp stove",
      "fishing rod",
      "multi tool",
      "pocket knife"
    ]],
    ["Laundry & cleaning", [
      "liquid detergent",
      "detergent pods",
      "bar soap for clothes",
      "bleach",
      "starch",
      "drying rack",
      "laundry basket",
      "bucket",
      "mug for bathing",
      "scrub brush",
      "dishcloth",
      "sponge",
      "wipes for surfaces",
      "dustpan",
      "vacuum",
      "air freshener",
      "naphthalene balls",
      "insect spray",
      "hit spray",
      "cockroach gel",
      "rat trap",
      "shoe cleaner",
      "fabric spray",
      "steam iron",
      "ironing board",
      "detergent",
      "washing powder",
      "laundry soap",
      "fabric softener",
      "hangers",
      "clothes pegs",
      "clothesline",
      "laundry net",
      "stain remover",
      "lint roller",
      "iron",
      "travel iron",
      "sewing kit",
      "safety pins",
      "needle and thread",
      "cleaning cloth",
      "duster",
      "broom",
      "mop",
      "disinfectant",
      "toilet cleaner",
      "room freshener",
      "garbage bags",
      "phenyl"
    ]],
    ["Baby & kids", [
      "baby bath",
      "baby shampoo",
      "baby soap",
      "baby towel",
      "swaddle",
      "muslin cloth",
      "nappy cream",
      "diaper bag",
      "bottle sterilizer",
      "breast pump",
      "nursing cover",
      "baby monitor",
      "baby food maker",
      "sippy cup",
      "kids tablet",
      "kids headphones",
      "story books",
      "crayons for kids",
      "puzzle",
      "lego",
      "building blocks",
      "doll",
      "toy car",
      "rattle",
      "car seat",
      "high chair",
      "baby sling",
      "night light",
      "kids medicine",
      "gripe water",
      "diapers",
      "nappies",
      "baby wipes",
      "baby food",
      "formula",
      "feeding bottle",
      "sipper",
      "bib",
      "baby clothes",
      "baby blanket",
      "pacifier",
      "teether",
      "baby lotion",
      "baby powder",
      "rash cream",
      "stroller",
      "pram",
      "baby carrier",
      "toys",
      "soft toy",
      "colouring book",
      "kids snacks",
      "school books",
      "baby oil",
      "changing mat",
      "potty seat"
    ]],
    ["Gifts", [
      "gift box",
      "gift hamper",
      "gift wrap",
      "greeting card",
      "shagun",
      "cash envelope",
      "chocolate hamper",
      "perfume gift",
      "sweets for relatives",
      "local specialities",
      "pickle jars for family",
      "silk saree gift",
      "shawl gift",
      "photo frame",
      "showpiece",
      "idol",
      "rakhi",
      "holi colours",
      "diwali gifts",
      "eid gifts",
      "christmas presents",
      "birthday gift",
      "tirth prasad",
      "temple offerings",
      "flowers for puja",
      "rudraksha",
      "rosary",
      "mala",
      "kumkum",
      "haldi",
      "camphor",
      "kalash",
      "gifts",
      "presents",
      "sweets box",
      "mithai",
      "dry fruit box",
      "souvenirs",
      "shagun envelope",
      "gift for host",
      "chocolates box",
      "flowers",
      "return gifts",
      "wedding gift",
      "prasad",
      "puja items",
      "agarbatti",
      "diya",
      "coconut",
      "chunri",
      "offerings"
    ]]
  ];
  var STARTER_WORDS = new Set(STARTER_GROUPS.flatMap(([, examples]) => examples.filter((example) => /^[a-z]+$/.test(example))));

  // src/application/things/runs.ts
  var key2 = (words2) => words2.map(stem).join(" ");
  var STARTER_NAMES = new Set(STARTER_GROUPS.flatMap(([, examples]) => examples.map((example) => key2(example.toLowerCase().split(/[^\p{L}]+/u).filter(Boolean)))));
  function itemKnowledge(yours = []) {
    const names = new Set(yours.map((name) => key2(name.toLowerCase().split(/[^\p{L}]+/u).filter(Boolean))));
    return { knows: (words2) => {
      const k = key2(words2);
      return STARTER_NAMES.has(k) || names.has(k);
    } };
  }
  var MEASURES = /^(?:pairs?|sets?|packets?|pieces?|pcs)$/;
  var COST = { known: 0.5, describing: 0.5, describingThing: 0.6, unknown: 1, unknownMore: 0.5 };
  function splitThings(words2, knowledge) {
    const stretches = [];
    let current = { words: [] };
    const close = () => {
      if (current.words.length) stretches.push(current);
      current = { words: [] };
    };
    for (let at = 0; at < words2.length; at += 1) {
      const written = words2[at] ?? "";
      const lower = written.toLowerCase();
      const count = /^\d{1,3}$/.test(lower) ? Number(lower) : /^x\d{1,3}$/.test(lower) ? void 0 : COUNTS[lower];
      const roles2 = grammarOf(lower);
      if (count !== void 0 && words2[at + 1] && !grammarOf((words2[at + 1] ?? "").toLowerCase()).length) {
        close();
        if (lower !== "a" && lower !== "an") current.quantity = count;
        continue;
      }
      const after = /^x(\d{1,3})$/.exec(lower);
      if (after?.[1]) {
        current.quantity = Number(after[1]);
        close();
        continue;
      }
      if (MEASURES.test(lower) && words2[at + 1]?.toLowerCase() === "of") {
        at += 1;
        continue;
      }
      if (roles2.length && lower !== "of" && !roles2.every((role) => role === "general")) {
        close();
        continue;
      }
      current.words.push(written);
    }
    close();
    const things = [];
    for (const stretch of stretches) {
      const lower = stretch.words.map((word) => word.toLowerCase());
      const n = lower.length;
      const best = [{ cost: 0, from: -1 }];
      for (let end = 1; end <= n; end += 1) {
        best[end] = { cost: Infinity, from: -1 };
        for (let start = Math.max(0, end - 3); start < end; start += 1) {
          const phrase = lower.slice(start, end);
          const head = phrase.slice(-1);
          const cost = knowledge.knows(phrase) ? COST.known : phrase.length === 1 ? COST.unknown : knowledge.knows(head) ? COST.known + phrase.slice(0, -1).reduce((sum2, word) => sum2 + (knowledge.knows([word]) ? COST.describingThing : COST.describing), 0) : COST.unknown + COST.unknownMore * (phrase.length - 1);
          const total = (best[start]?.cost ?? Infinity) + cost;
          if (total < (best[end]?.cost ?? Infinity)) best[end] = { cost: total, from: start };
        }
      }
      const cuts = [];
      for (let end = n; end > 0; end = best[end]?.from ?? 0) cuts.unshift([best[end]?.from ?? 0, end]);
      cuts.forEach(([start, end], index) => {
        const name = stretch.words.slice(start, end).join(" ");
        things.push({ name, ...index === 0 && stretch.quantity !== void 0 && stretch.quantity > 1 ? { quantity: stretch.quantity } : {} });
      });
    }
    return things.length >= 2 ? things : void 0;
  }

  // src/application/things/grouping.ts
  var STARTER = STARTER_GROUPS;
  var GROUP_NEAR2 = 0.65;
  var GROUP_SURE = 0.85;
  var GROUP_NEAR_IN_MEANING = 0.8;
  var GROUP_MARGIN2 = 0.1;
  var LINE_SHARE = 2 / 3;
  var NEIGHBOURS = 2;
  function wordsOf(name) {
    return name.toLowerCase().split(/[^\p{L}]+/u).filter((word) => word.length > 1 && !grammarOf(word).length);
  }
  function grouper({ library = [], meaning }, limits = {}) {
    const { near: NEAR = GROUP_NEAR2, nearInMeaning: NEAR_IN_MEANING = GROUP_NEAR_IN_MEANING, sure: SURE = GROUP_SURE, margin: MARGIN = GROUP_MARGIN2 } = limits;
    const yours = /* @__PURE__ */ new Map();
    for (const { name, group } of library) {
      const words2 = wordsOf(name);
      if (words2.length && group.trim()) yours.set(group, [...yours.get(group) ?? [], words2]);
    }
    const starter = STARTER.map(([group, examples]) => [group, examples.map(wordsOf)]);
    const vocabulary = [.../* @__PURE__ */ new Set([...[...yours.values()].flat(2), ...starter.flatMap(([, examples]) => examples.flat())])].map((word) => {
      const root = stem(word);
      return { word, root, sound: soundKey(root) };
    });
    const nearTo = memo(5e3);
    const nearness = (a, byMeaning) => nearTo(`${byMeaning ? "m" : "s"}|${a}`, () => {
      const x = stem(a);
      const sound = x.length >= 4 ? soundKey(x) : void 0;
      const meant2 = meaning && byMeaning && (meaning.has(a) || meaning.has(x)) ? meaning : void 0;
      const found = /* @__PURE__ */ new Map();
      for (const { word: b, root: y, sound: other } of vocabulary) {
        const most = Math.min(slipsAllowed(x, 5), slipsAllowed(y, 5));
        const score = a === b ? 1 : x === y ? 0.98 : most && slipDistance(x, y, most) <= most ? 0.95 : sound !== void 0 && y.length >= 4 && sound === other ? 0.95 : Math.min(x.length, y.length) >= 6 && (x.startsWith(y) || y.startsWith(x)) ? 0.9 : meant2 ? Math.max(0, meant2.similarity(a, b), meant2.similarity(x, y)) : 0;
        if (score > 0) found.set(b, score);
      }
      return found;
    });
    const near = (a, b, byMeaning = false) => {
      if (!a.length || !b.length) return 0;
      if (a.length > 1 && b.length === 1 && a.join("") === b[0]) return 1;
      if (b.length > 1 && a.length === 1 && b.join("") === a[0]) return 1;
      const tables = a.map((word) => nearness(word, byMeaning));
      const one = tables.reduce((sum2, table) => sum2 + Math.max(...b.map((other2) => table.get(other2) ?? 0)), 0) / a.length;
      const other = b.reduce((sum2, word) => sum2 + Math.max(...tables.map((table) => table.get(word) ?? 0)), 0) / b.length;
      return one + other > 0 ? 2 * one * other / (one + other) : 0;
    };
    const starterOf = (words2) => {
      const scored = starter.map(([group, examples]) => ({ group, score: Math.max(0, ...examples.map((example) => near(words2, example))) })).sort((x, y) => y.score - x.score);
      return scored[0] && scored[0].score >= SURE ? scored[0].group : void 0;
    };
    const standsFor = /* @__PURE__ */ new Map();
    for (const [group, things] of yours) {
      if (starter.some(([name]) => name === group)) {
        standsFor.set(group, group);
        continue;
      }
      const votes = /* @__PURE__ */ new Map();
      for (const words2 of things) {
        const g = starterOf(words2);
        if (g) votes.set(g, (votes.get(g) ?? 0) + 1);
      }
      const [top] = [...votes.entries()].sort((x, y) => y[1] - x[1]);
      if (top && top[1] > things.length / 2 && !yours.has(top[0]) && ![...standsFor.values()].includes(top[0])) standsFor.set(top[0], group);
    }
    const groups = /* @__PURE__ */ new Map();
    for (const [group, things] of yours) groups.set(group, { examples: [], yours: things });
    for (const [group, examples] of starter) {
      const name = standsFor.get(group) ?? group;
      const entry = groups.get(name) ?? { examples: [], yours: [] };
      groups.set(name, { ...entry, examples: [...entry.examples, ...examples] });
    }
    const remembered4 = memo(2e3);
    const groupFor = (name) => remembered4(name.toLowerCase(), () => {
      const words2 = wordsOf(name);
      let guess;
      const score = (byMeaning) => [...groups.entries()].map(([group, { examples, yours: own }]) => {
        let [top, next, mine] = [0, 0, 0];
        for (const thing2 of own) {
          const value = near(words2, thing2, byMeaning);
          mine = Math.max(mine, value);
          if (value > top) [top, next] = [value, top];
          else if (value > next) next = value;
        }
        for (const thing2 of examples) {
          const value = near(words2, thing2, byMeaning);
          if (value > top) [top, next] = [value, top];
          else if (value > next) next = value;
        }
        return { group, top, next, mine };
      }).sort((x, y) => y.top - x.top || y.next - x.next);
      if (words2.length) {
        let scored = score(false);
        let floor = NEAR;
        if (meaning && (scored[0]?.top ?? 0) < NEAR) {
          scored = score(true);
          floor = NEAR_IN_MEANING;
        }
        const [first, second] = scored;
        if (first && first.mine >= 0.95) guess = { group: first.group, sure: true, by: "yours" };
        else if (first && first.top >= floor) {
          const margin = first.top - (second?.top ?? 0);
          guess = { group: first.group, sure: floor === NEAR && first.top >= SURE && margin >= MARGIN, by: "near" };
        }
      }
      return guess;
    });
    const groupLine = (names) => {
      const guesses2 = names.map(groupFor);
      return guesses2.map((guess, index) => {
        if (guess) return guess;
        const votes = /* @__PURE__ */ new Map();
        let weight = 0;
        for (let offset = -NEIGHBOURS; offset <= NEIGHBOURS; offset += 1) {
          const other = offset ? guesses2[index + offset] : void 0;
          if (!other) continue;
          const each = 1 / Math.abs(offset);
          weight += each;
          votes.set(other.group, (votes.get(other.group) ?? 0) + each);
        }
        const [top] = [...votes.entries()].sort((x, y) => y[1] - x[1]);
        if (top && weight >= 1.5 && top[1] >= LINE_SHARE * weight) return { group: top[0], sure: false, by: "line" };
        const others = guesses2.filter((other, at) => at !== index && other);
        const count = /* @__PURE__ */ new Map();
        for (const other of others) if (other) count.set(other.group, (count.get(other.group) ?? 0) + 1);
        const [most] = [...count.entries()].sort((x, y) => y[1] - x[1]);
        return most && others.length >= 2 && most[1] >= LINE_SHARE * others.length ? { group: most[0], sure: false, by: "line" } : void 0;
      });
    };
    return { groupFor, groupLine };
  }
  var ThingGrouping = class {
    constructor() {
      this.automaticChoice = true;
      /** The grouper for your things as they are kept, made again only when they or the meanings change. */
      this.made = memo(1);
    }
    configure(next) {
      if (next.automatic !== void 0) this.automaticChoice = next.automatic;
      if (next.meaning && next.meaning !== this.meaning) {
        this.meaning = next.meaning;
        this.made = memo(1);
        this.last = void 0;
      }
    }
    /** Whether things are grouped for you. */
    get automatic() {
      return this.automaticChoice;
    }
    /**
     * The groups for things written together, from your things as they are kept: undefined for a thing
     * no group fits, or for every thing when grouping is switched off. Your things in Miscellaneous
     * are no example of a group: that is where things wait to be sorted.
     */
    groupsFor(names, kept2) {
      if (!this.automaticChoice) return names.map(() => void 0);
      if (this.last?.kept === kept2) return this.last.made.groupLine(names);
      const library = kept2.flatMap((item) => {
        const group = item.category?.trim() ?? "";
        return group && group.toLowerCase() !== "miscellaneous" ? [{ name: item.name, group }] : [];
      });
      const key3 = library.map((example) => `${example.name}\0${example.group}`).join("");
      const made = this.made(key3, () => grouper({ library, ...this.meaning ? { meaning: this.meaning } : {} }));
      this.last = { kept: kept2, made };
      return made.groupLine(names);
    }
  };

  // src/application/records/records.ts
  var MATCH_COSTS = { exact: 0, spelling: 0.6, sound: 0.8, meaning: 1.2, uncovered: 1 };
  var SHORTEST_START = 4;
  var MEANING_NEAR = 0.6;
  var LEVELS = ["exact", "spelling", "sound", "meaning"];
  function indexRecords(kept2, meaning) {
    const names = kept2.map((record) => ({ record, words: [...new Set(contentWords(record.name))] })).filter((entry) => entry.words.length);
    const surface = /* @__PURE__ */ new Map();
    for (const record of kept2) for (const word of record.name.toLowerCase().split(/[^\p{L}\p{N}]+/u)) if (word && !surface.has(stem(word))) surface.set(stem(word), word);
    const meant2 = (word) => [word, surface.get(word)].filter((each) => Boolean(each && meaning?.has(each)));
    const meaningful2 = [];
    const documents = /* @__PURE__ */ new Map();
    for (const { words: words2 } of names) for (const word of words2) documents.set(word, (documents.get(word) ?? 0) + 1);
    const weight = (word) => Math.log(1 + names.length / (documents.get(word) ?? 1));
    const vocabulary = [...documents.keys()];
    const postings = /* @__PURE__ */ new Map();
    names.forEach(({ words: words2 }, at) => {
      for (const word of words2) postings.set(word, [...postings.get(word) ?? [], at]);
    });
    const tree = new BkTree();
    for (const word of vocabulary) tree.add(word);
    const sorted = [...vocabulary].sort();
    const beginning = (start) => {
      let low = 0;
      let high = sorted.length;
      while (low < high) {
        const mid = low + high >> 1;
        if ((sorted[mid] ?? "") < start) low = mid + 1;
        else high = mid;
      }
      const words2 = [];
      for (let at = low; at < sorted.length && sorted[at]?.startsWith(start); at += 1) words2.push(sorted[at] ?? "");
      return words2;
    };
    for (const word of vocabulary) {
      const forms = meant2(word);
      if (forms.length) meaningful2.push([word, forms]);
    }
    const bySound = /* @__PURE__ */ new Map();
    const bySkeleton = /* @__PURE__ */ new Map();
    for (const word of vocabulary) {
      const key3 = soundKey(word);
      bySound.set(key3, [...bySound.get(key3) ?? [], word]);
      const bones = skeleton(key3);
      if (bones.replace(/[aeiou]/g, "").length >= 3) bySkeleton.set(bones, [...bySkeleton.get(bones) ?? [], word]);
    }
    const remembered4 = memo(2e3);
    const meets = (word) => remembered4(word, () => {
      const found2 = /* @__PURE__ */ new Map();
      const offer = (other, level, cost) => {
        const best = found2.get(other);
        if (!best || cost < best.cost) found2.set(other, { level, cost });
      };
      if (documents.has(word)) offer(word, "exact", MATCH_COSTS.exact);
      for (const { word: other, distance } of tree.within(word, slipsAllowed(word))) if (distance > 0) offer(other, "spelling", MATCH_COSTS.spelling * distance);
      if (word.length >= SHORTEST_START) {
        for (const other of beginning(word)) if (other !== word) offer(other, "spelling", MATCH_COSTS.spelling);
      }
      if (word.length >= 3) {
        const key3 = soundKey(word);
        for (const other of bySound.get(key3) ?? []) offer(other, "sound", MATCH_COSTS.sound);
        for (const other of bySkeleton.get(skeleton(key3)) ?? []) offer(other, "sound", MATCH_COSTS.sound);
      }
      const asked = found2.size ? [] : meant2(word);
      if (meaning && asked.length) {
        for (const [other, forms] of meaningful2) {
          if (other === word) continue;
          let near = -1;
          for (const a of asked) for (const b of forms) near = Math.max(near, meaning.similarity(a, b));
          if (near >= MEANING_NEAR) offer(other, "meaning", MATCH_COSTS.meaning);
        }
      }
      return found2;
    });
    const found = memo(2e3);
    return {
      kept: kept2,
      knows: (word) => documents.has(stem(word)),
      resembles: (word) => [...meets(stem(word.toLowerCase())).values()].some(({ level }) => level !== "meaning"),
      // Typing reads the same words again at every keystroke: what they name is remembered (the index doesn't change).
      find: (words2, kinds) => found(`${kinds?.join(",") ?? ""}|${words2.join(" ").toLowerCase()}`, () => search(words2, kinds))
    };
    function search(words2, kinds) {
      for (const word of words2.flatMap((each) => each.toLowerCase().split(/[^\p{L}\p{N}]+/u))) if (word && !surface.has(stem(word))) surface.set(stem(word), word);
      const asked = [...new Set(words2.flatMap((word) => contentWords(word)))];
      if (!asked.length) return [];
      const reach = asked.map((word) => [...meets(word).keys()].flatMap((other) => postings.get(other) ?? []));
      const narrowest = reach.reduce((a, b) => b.length < a.length ? b : a);
      const hits = [];
      for (const at of new Set(narrowest)) {
        const entry = names[at];
        if (!entry) continue;
        const { record, words: named } = entry;
        if (kinds && !kinds.includes(record.kind)) continue;
        let cost = 0;
        let worst = 0;
        const covered = /* @__PURE__ */ new Set();
        let every = true;
        for (const word of asked) {
          const ways = meets(word);
          let best;
          for (const other of named) {
            const way = ways.get(other);
            if (way && (!best || way.cost < best.cost)) best = { other, ...way };
          }
          if (!best) {
            every = false;
            break;
          }
          cost += best.cost;
          worst = Math.max(worst, LEVELS.indexOf(best.level));
          covered.add(best.other);
        }
        if (!every) continue;
        const total = named.reduce((sum2, word) => sum2 + weight(word), 0);
        const coverage = named.filter((word) => covered.has(word)).reduce((sum2, word) => sum2 + weight(word), 0) / total;
        hits.push({ record, level: LEVELS[worst] ?? "exact", coverage, cost: cost + (1 - coverage) * MATCH_COSTS.uncovered });
      }
      return hits.sort((a, b) => a.cost - b.cost || b.coverage - a.coverage || a.record.name.localeCompare(b.record.name));
    }
  }
  function hitChances(hits, temperature) {
    if (!hits.length) return [];
    const best = Math.min(...hits.map((hit) => hit.cost));
    const weights = hits.map((hit) => Math.exp(-(hit.cost - best) / temperature));
    const total = weights.reduce((sum2, value) => sum2 + value, 0);
    return weights.map((value) => value / total);
  }

  // src/application/lattice/learned.ts
  var LEARNED = {
    weights: {
      "frame.thing": 1.56,
      // 0.5 by hand
      "object": 0.71,
      // 0.6 by hand
      "frame.document": 0.22,
      // 0.3 by hand
      "thing.pack": 0,
      // 0.1 by hand
      "thing.listed": 0.75,
      // 0.5 by hand
      "thing.known": 0.9,
      // 0.2 by hand
      "thing.judged": 2.45,
      // 3 by hand
      "note.judged": 0.87,
      // 0.1 by hand
      "plan.judged": 0.57,
      // 1 by hand
      "thing.buy": 0.53,
      // 0.6 by hand
      "thing.bought": 0.1,
      // 0.2 by hand
      "thing.function": 0.01,
      // 0.5 by hand
      "thing.clause": 0.18,
      // 1 by hand
      "thing.verb": 1.34,
      // 1.5 by hand
      "frame.note": 2.89,
      // 3.5 by hand
      "note.word": 0.78,
      // 0.6 by hand
      "note.number": 1.14,
      // 0.5 by hand
      "note.marked": 1.08,
      // 0.1 by hand
      "note.shape": 0.54,
      // 0.2 by hand
      "question.first": 2.94,
      // 2.5 by hand
      "frame.event": 0.89,
      // 0.6 by hand
      "event.going": 0,
      // 0.2 by hand
      "event.told": 1.95,
      // 1 by hand
      "event.copula": 0.73,
      // 0.6 by hand
      "event.negated": 3.83,
      // 3 by hand
      "frame.task": 0.76,
      // 0.3 by hand
      "task.lead": 0,
      // 0.2 by hand
      "task.going": 1.27,
      // 0.8 by hand
      "task.clock": 0.61,
      // 0.4 by hand
      "task.told": 1.28,
      // 1 by hand
      "task.negated": 3.67,
      // 3 by hand
      "task.buy": 0.59,
      // 0.5 by hand
      "lead.late": 0.42,
      // 1.2 by hand
      "frame.before": 0,
      // 0.2 by hand
      "frame.expense": 0.34,
      // 0.3 by hand
      "frame.pay": 0,
      // 0.3 by hand
      "expense.pay": 0,
      // 0.2 by hand
      "expense.spent": 0,
      // 0.2 by hand
      "expense.ahead": 0.51,
      // 0.5 by hand
      "expense.clock": 1.26,
      // 0.8 by hand
      "expense.bought": 0.46,
      // 0.3 by hand
      "expense.past": 0,
      // 0.4 by hand
      "frame.person": 0.08,
      // 0.3 by hand
      "person.hour": 0.56,
      // 0.6 by hand
      "mark.list": 0.68,
      // 0.6 by hand
      "frame.hope": 0.21
      // 0.3 by hand
    }
  };

  // src/application/lattice/costs.ts
  var HAND_SET = {
    /** Any word, read as itself: the fallback every line can always be read with. */
    "word": 1,
    /** A word that carries nothing ("um", "okay", "please"): nearly free, and the same in every frame, so it never sways the kind. */
    "filler": 0.1,
    /** A number read as a plain word: a number left unexplained. */
    "word.number": 1,
    /** A day read as a plain word: a day left unexplained. */
    "word.day": 0.6,
    /** Money read as a plain word: a ₹ amount is money wherever it sits. */
    "word.money": 1.5,
    /** A word read as written although it parts into known words ("dinnertomorrow"): likelier glued. */
    "word.glued": 0.6,
    /** Two written numbers read as one amount ("taxi 4 50"): likelier one number with a stray space. */
    "word.joined": 0.4,
    /** Punctuation: costs nothing to read. */
    "mark": 0,
    /** Reading past one of the app's strong words ("met", "hope to", "buy") as a plain word: unlikely, since people mean them. */
    "cue.ignored": 0.8,
    /** A day and a time in one run of words: "friday 8pm", "tomorrow at 8". */
    "when.day-time": 0.15,
    /** A day: "tomorrow", "12 oct", "the 12th", "next friday". */
    "when.day": 0.2,
    /** A bare weekday ("friday"), which may mean the last one or the next. */
    "when.weekday": 0.3,
    /** A short weekday followed by a word ("sun cream"): likelier the word's first half. */
    "when.short": 2,
    /** A clock time with am, pm, noon or minutes: "8pm", "8:30", "noon". */
    "when.time": 0.2,
    /** A time said loosely, its half of the day read from the words: "at 8". */
    "time.loose": 0.4,
    /** A bare number that could be an hour: "dinner 8". Unlikely on its own. */
    "time.bare": 2.5,
    /** A bare number beside a day: "museum 2 tomorrow", likelier two o'clock. */
    "time.beside": 0.8,
    /** A bare number beside a day gone: "taxi 8 yesterday", likelier money, as plans are mostly ahead. */
    "time.gone": 2,
    /** A meal and a small number after it, read as the meal at that hour: "dinner 8". */
    "time.meal": 0.8,
    /** The words held a slip, put right: "fridya", "tommorow". */
    "slip": 0.4,
    /**
     * A word read as another than typed, a slip put right (respell.ts): what was typed is presumed
     * meant, so reading it otherwise costs, and more for each slip it takes, by how likely that slip is.
     */
    "respelled": 0.6,
    /** Put right as a grammar word or a verb, rather than one of the app's own words. */
    "respelled.grammar": 0.2,
    /** Each slip, likeliest cheapest: two letters swapped, a doubled letter, one missing, one extra, a vowel for a vowel, one wrong; or typed as it sounds. */
    "slip.swap": 0.2,
    "slip.doubled": 0.2,
    "slip.missing": 0.4,
    "slip.extra": 0.4,
    "slip.vowel": 0.4,
    "slip.wrong": 0.8,
    "slip.sound": 0.4,
    /** Several days: "12-18 oct", "fri to sun", "for 3 nights". */
    "span": 0.1,
    /** A length of time: "3 hours", "two days". */
    "duration": 0.2,
    /** An amount with a currency: "₹450", "300 rs", "$12". */
    "amount": 0.1,
    /** An amount written in thousands: "2.5k". */
    "amount.thousands": 0.2,
    /** A bare number read as money: "zorp 450". Its size adds evidence below. */
    "amount.bare": 1.2,
    /** A bare sum under ten: few things cost that little, so likelier a count or an hour. */
    "amount.small": 1.1,
    /** A bare number of seven digits or more read as money: likelier a phone number or a reference. */
    "amount.huge": 2,
    /** A bare sum under a hundred. */
    "amount.tens": 0.3,
    /** A bare number first in the line, before a word: likelier a count ("10 diapers"). */
    "amount.first": 0.5,
    /** A number after "for": "bought a hat for 400" is a price. */
    "amount.priced": 0.3,
    /** A count of things: "3", "two". */
    "quantity": 0.9,
    /** A count marked as one: "x4", "3x". */
    "quantity.marked": 0.3,
    /** A count over twelve: lists rarely hold that many of a thing. */
    "quantity.large": 0.8,
    /** A count after the thing, at the end: "socks 3" (written, but less often than "3 socks"). */
    "quantity.after": 0.5,
    /** Someone you know, by name. */
    "name.known": 0.2,
    /** A capitalised word that may be a name. */
    "name.capitalised": 1.4,
    /** A capitalised word right after "met", "meet" or "with": likelier a name than one anywhere else. */
    "name.met": 0.5,
    /** A title and the name after it: "Dr Mehta". A title says a name follows. */
    "name.titled": 0.3,
    /** A lower-case word after "met", "meet" or "with", as dictation writes names. */
    "name.loose": 1.6,
    /** A document's reference by its shape: "Z1234567". */
    "reference": 0.3,
    /** A phone number or an email address. */
    "contact": 0.1,
    /** A record of the journey, named: "the charger" when a charger is on your list. */
    "record": 0.3,
    /** A record named by only part of its name: "charger" for Phone charger. */
    "record.partial": 0.3,
    /** A record named by meaning, not by its words: "the cab" for Taxi. */
    "record.meaning": 0.8,
    /** A name found by its sound: "Laxmi" for Lakshmi. */
    "name.sound": 0.5,
    /** One of the app's own words (see the vocabulary). */
    "cue": 0.3,
    /** The shape of a sentence or a question, read as one piece. */
    "shape": 0.3,
    // Frames: the shape of each kind of line, and what its pieces cost within it.
    /** Something to pack: the reading every short line falls back to. */
    "frame.thing": 0.5,
    /** A word after an instruction's verb, a hope, "met" or a cadence: what it is about, expected, so cheaper than a word anywhere. */
    "object": 0.6,
    /** One of the app's documents with its reference: "passport Z1234567". */
    "frame.document": 0.3,
    /** "pack", "don't forget my": the app's word for things to pack. */
    "thing.pack": 0.1,
    /** A word in a line written as a list: lists are things. */
    "thing.listed": 0.5,
    /** A thing already on your list, named: "buy sunscreen" with sunscreen on it is that thing, still to get. */
    "thing.known": 0.2,
    /** A word that judges, in a thing to pack ("hotel nice"): things are named, not judged. */
    "thing.judged": 3,
    /** A word that judges, in a note: what notes are for. */
    "note.judged": 0.1,
    /** A word that judges, in a plan or a to-do: they rarely judge. */
    "plan.judged": 1,
    /** "buy", "get", "borrow": still to get. */
    "thing.buy": 0.6,
    /** "bought", "got", "picked up": picked up on the way. */
    "thing.bought": 0.2,
    /** A little word ("the", "at", "from") in a thing to pack: things are named, sentences are noted. */
    "thing.function": 0.5,
    /** A subject, a helper verb, a question word or a "not" in a thing to pack: things have none. */
    "thing.clause": 1,
    /** A verb form in a thing to pack: "rented", "loved". */
    "thing.verb": 1.5,
    /** A note: dear to start, cheap per word, so long lines and sentences are notes. */
    "frame.note": 3.5,
    "note.word": 0.6,
    /** A number in a note: counts belong to lists of things more than to sentences. */
    "note.number": 0.5,
    /** "Make a note", "note": the app's word for a note, said in the line. */
    "note.marked": 0.1,
    /** A sentence's or a question's shape, inside a note. */
    "note.shape": 0.2,
    /** A question asked first ("what time is checkout") read as anything but a note. */
    "question.first": 2.5,
    /** A plan: needs a day, a time or several days. */
    "frame.event": 0.6,
    /** A verb of going or doing in a plan: "drive to Sintra friday", "visit the fort tomorrow". */
    "event.going": 0.2,
    /** A verb in the past in a plan ("skipped the gym today"): what happened is no plan. */
    "event.told": 1,
    /** "is", "was" in a plan ("the road is unhinged at 2am"): plans rarely say what something is. */
    "event.copula": 0.6,
    /** A line in the negative ("I won't be able to visit the museum on the 14th"): no plan. */
    "event.negated": 3,
    /** A to-do: begins with a verb, or "need to", "remember to", "remind me to". */
    "frame.task": 0.3,
    "task.lead": 0.2,
    /** A verb of going or doing leading a to-do ("drive to Sintra friday 9am"): likelier a plan when there is a day. */
    "task.going": 0.8,
    /** A clock time in a to-do: plans have times more often than to-dos do. */
    "task.clock": 0.4,
    /** A verb in the past in a to-do ("I wrote diary today"): what happened is no to-do. */
    "task.told": 1,
    /** A line in the negative ("I couldn't write my answers today"): no to-do. */
    "task.negated": 3,
    "task.buy": 0.5,
    /** Several days in a to-do: something lasting days is a plan. */
    "task.span": 2,
    /** A word before a frame's lead ("tomorrow we must…" aside): expectations are costs, not walls. */
    "lead.late": 1.2,
    /** Something to do before leaving: "before I go: …". */
    "frame.before": 0.2,
    /** Money: needs an amount, whatever it was for. */
    "frame.expense": 0.3,
    /** Money still to pay, maybe with no amount yet: "pay rent by the 2nd". */
    "frame.pay": 0.3,
    "expense.pay": 0.2,
    "expense.spent": 0.2,
    /** Money on a day named to come ("taxi 300 tomorrow"): money to pay, likelier said with "pay". */
    "expense.ahead": 0.5,
    /** A clock time with no day in money: "table for 4 at 8" is a plan. */
    "expense.clock": 0.8,
    /** "bought", "got" with an amount: it was paid for. */
    "expense.bought": 0.3,
    /** A past verb with an amount: "rented a scooter 500". */
    "expense.past": 0.4,
    /** Someone met or to meet: names someone, with met, meet or with. */
    "frame.person": 0.3,
    /** A number among someone's words: names have no numbers. */
    "person.number": 2,
    /** A bare hour after the names: "dinner with Ravi 8". */
    "person.hour": 0.6,
    /** Said with feeling ("what a view", "!", a smiling face) in anything but a note: things, plans and to-dos aren't exclaimed. */
    "exclaimed": 1.5,
    /** A colon or a comma outside a list of things: lines with them are mostly lists. */
    "mark.list": 0.6,
    /** An intention: begins with hope to, would love to …. */
    "frame.hope": 0.3,
    /** A question: asked by its shape, a question word or a question mark. */
    "frame.ask": 1,
    /** A question word ("what", "how much", "any"), a helper first ("is the …", "do we …"), or a question mark. */
    "ask.word": 0,
    /** A little word in a question: questions are made of them. */
    "ask.function": 0.1,
    /** A word with content in a question: the app answers about what it keeps, so questions are short. */
    "ask.content": 0.4,
    /** A word before what asks: a question opens with it ("spent how much on food" is still one; "…even when it rained" is no question). */
    "ask.late": 1,
    /** A new journey: the word for one ("trip", "holiday") and its days. */
    "frame.journey": 1,
    /** A journey on a single day, not over several: likelier a plan ("day trip to Sintra friday"). */
    "journey.day": 1.5,
    /** A habit: has a cadence, daily or weekly. */
    "frame.habit": 0
  };
  var DECISION = {
    /** Fitted to the labelled lines (temperature scaling, in learned.ts), so the bar's confidence matches how often it is right; 0.6 by hand before. */
    temperature: LEARNED.temperature ?? 0.6,
    /**
     * Offer the "or" when the guess and the runner-up hold at least this many bits between them (0.85: about
     * 73 to 27). Chosen with the learned table as 0.9 was with the hand-set one: the lowest that offers it
     * on clear lines no more often (4% of them, across the tuned sets).
     */
    orBits: 0.85,
    /** Name one record when the matches hold fewer bits than this; else list them to pick from. */
    pickBits: 0.8,
    /** Ask rather than state the kind ("Plan?") when the top three readings hold this many bits or more (0.97: a two-way toss closer than 58 to 42). */
    unsureBits: 0.97
  };
  var WEIGHTS = { ...HAND_SET, ...LEARNED.weights };
  function costOf(features, weights = WEIGHTS) {
    let sum2 = 0;
    for (const feature of features) sum2 += weights[feature];
    return sum2;
  }

  // src/application/lattice/tokens.ts
  var TOKEN = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+|\+?[₹$€£¥]?\d(?:[\d,.:/-]*\d)?[\p{L}]*|[\p{L}\p{N}][\p{L}\p{N}'’.\-]*[\p{L}\p{N}]|[\p{L}\p{N}]|[,;:?!()–—/=]|\s-\s|[✓✔@#₹$€£¥]|\p{Extended_Pictographic}/gu;
  var MARK = /^(?:[,;:?!()–—/=]|\s-\s|\p{Extended_Pictographic})$/u;
  function lexiconFor(context) {
    return lexiconOf(context.meaning, context.records, STARTER_WORDS);
  }
  function tokenize(text, lexicon) {
    const tokens = [...text.matchAll(TOKEN)].flatMap((match) => {
      const raw = match[0];
      const start = (match.index ?? 0) + (raw.length - raw.trimStart().length);
      const word = raw.trim();
      const mark = MARK.test(raw);
      const pieces = !mark && lexicon && /\p{L}/u.test(word) ? parts(word, lexicon) : [word];
      let at = start;
      return pieces.map((part, index) => {
        const token2 = { text: part, lower: part.toLowerCase().replace(/[’]/g, "'"), start: at, end: at + part.length, mark, ...index > 0 ? { glued: true } : {} };
        at += part.length;
        return token2;
      });
    });
    if (!lexicon) return tokens;
    const merged = [];
    for (const token2 of tokens) {
      const before = merged[merged.length - 1];
      if (before && !before.mark && !token2.mark && !token2.glued && token2.start - before.end === 1 && brokenWord(before.text, token2.text, lexicon)) {
        const whole = `${before.text}${token2.text}`;
        merged[merged.length - 1] = { text: whole, lower: whole.toLowerCase(), start: before.start, end: token2.end, mark: false, ...before.glued ? { glued: true } : {} };
      } else merged.push(token2);
    }
    return merged;
  }
  function respaced(text, context) {
    return spoken(text, tokenize(text, lexiconFor(context)));
  }
  function spoken(text, tokens) {
    return tokens.map((token2, index) => (index === 0 ? "" : token2.glued ? " " : text.slice(tokens[index - 1]?.end ?? 0, token2.start)) + (token2.respelled ? token2.lower : token2.text)).join("");
  }

  // src/application/lattice/lists.ts
  var STARTER_ITEMS2 = itemKnowledge();
  function writtenAsList(tokens) {
    const parts2 = [0];
    let depth = 0;
    let separators = 0;
    let starts = true;
    for (const [index, token2] of tokens.entries()) {
      if (token2.text === "(") depth += 1;
      else if (token2.text === ")") depth = Math.max(0, depth - 1);
      else if (depth === 0 && (token2.mark && /^(?:,|;|:|\s-\s|–|—)$/.test(token2.text) || separators > 0 && /^(?:and|&)$/.test(token2.lower))) {
        parts2.push(0);
        separators += 1;
        starts = true;
        continue;
      } else if (depth === 0 && !token2.mark) {
        parts2[parts2.length - 1] = (parts2[parts2.length - 1] ?? 0) + 1;
        if (starts && formsOf(token2.lower).includes("base")) return false;
        if (/^\d{2,}$/.test(token2.text) && !tokens[index + 1]?.lower.match(/^[a-z]/)) return false;
        if (starts && rolesOf(token2.lower).some((role) => role === "spent" || role === "pay" || role === "bought" || role === "budget")) return false;
        if (/^\d{3,}$/.test(token2.text.replace(/,/g, ""))) return false;
        starts = false;
      }
      if (/^[₹$€£¥]|\d[:.]\d\d|\d\s*[ap]m$/i.test(token2.text)) return false;
    }
    return separators > 0 && parts2.filter((count) => count > 0).length >= 2 && parts2.every((count) => count <= 6);
  }
  function onlyNames(tokens) {
    const content2 = tokens.filter((token2) => !token2.mark);
    if (content2.length < 2) return false;
    return content2.every((token2, at) => {
      const roles2 = grammarOf(token2.lower);
      const next = content2[at + 1];
      const named = next && !grammarOf(next.lower).length && !/^\d/.test(next.text);
      if (roles2.some((role) => role === "subject" || role === "helper" || role === "question" || role === "negation")) return false;
      if ((/^\d{1,2}$/.test(token2.text) || NUMBER_WORDS[token2.lower] !== void 0) && named) return true;
      if (rolesOf(token2.lower).some((role) => role !== "document" && role !== "meal" && !(role === "pack" && at > 0 && named))) return false;
      const forms = formsOf(token2.lower).filter((form2) => form2 !== "gerund");
      const naming = at === 0 && next !== void 0 && STARTER_ITEMS2.knows([token2.lower, next.lower]);
      if (forms.length && !naming && !(at > 0 && forms.every((form2) => form2 === "base")) && !(named && forms.every((form2) => form2 === "past"))) return false;
      if (/^x\d{1,3}$/i.test(token2.text) && at > 0) return true;
      if (/\d/.test(token2.text) || at === 0 && verbSlipOf(token2.lower)) return false;
      if (roles2.length) return true;
      if (WHEN_START.has(token2.lower) || fixSlips(token2.lower) !== token2.lower || NUMBER_WORDS[token2.lower] !== void 0 || AM_PM.test(token2.lower)) return false;
      return !/^(?:sunrise|sunset|dawn|dusk|tmrw|tomorow|tommorow)$/.test(token2.lower);
    }) && !/^(?:the|my|our|your|his|her|their)$/.test(content2[1]?.lower ?? "");
  }
  function listing(tokens) {
    const n = tokens.length;
    const firstWord = tokens.findIndex((token2) => !token2.mark && !grammarOf(token2.lower).every((role) => role === "filler") || !token2.mark && !grammarOf(token2.lower).length);
    const packsAt = (from) => from >= 0 && [1, 2, 3].some((length) => rolesOf(tokens.slice(from, from + length).map((token2) => token2.lower).join(" ")).includes("pack"));
    let opening = Math.max(firstWord, 0);
    const opens = (token2) => Boolean(token2 && (token2.mark || grammarOf(token2.lower).some((role) => role === "subject" || role === "helper" || role === "filler" || role === "preposition" || role === "determiner") || /^(?:trip|journey|holiday|vacation|stay|travel)$/.test(token2.lower)));
    while (opening < n && opening - firstWord < 6 && opens(tokens[opening])) opening += 1;
    if (opening < n && !packsAt(opening) && !/^(?:need|want|have|got)$/.test(tokens[opening - 1]?.lower ?? "")) opening = Math.max(firstWord, 0);
    const introduced = opening > firstWord && firstWord >= 0;
    const packing = packsAt(firstWord) || introduced && (packsAt(opening) || (tokens[opening - 1]?.lower === "to" ? false : packsAt(opening - 1)));
    const needing = introduced && /^(?:need|want|have|got)$/.test(tokens[opening - 1]?.lower ?? "") && opening < n && onlyNames(tokens.slice(opening));
    const listed = writtenAsList(tokens) || packing || needing || onlyNames(tokens);
    return { listed, ...(packing || needing) && introduced ? { opening: { from: firstWord, to: opening } } : {} };
  }

  // src/application/lattice/scan.ts
  var POSSESSIVE = /['’]s$/i;
  var FEELING = /^(?:[\u{1F600}-\u{1F64F}\u{1F910}-\u{1F92F}\u{1F970}-\u{1F97A}\u{2639}\u{263A}\u{2764}\u{1F44D}\u{1F44E}\u{1F4AA}])$/u;
  var AMOUNT = new RegExp(String.raw`^(?:(${CURRENCY_SIGNS}|${CURRENCY_NAMES})\s*)?(\d[\d,]*(?:\.\d{1,2})?)\s*(k|lakhs?|lacs?)?\s*(₹|${CURRENCY_NAMES})?$`, "i");
  var COUNT = /^(?:(\d{1,3})|x(\d{1,3})|(\d{1,3})x)$/i;
  var PRECISE_TIME = /\b(?:am|pm|a\.m|p\.m|noon|midday|midnight)\b|\d[:.]\d\d|\d\s*[ap]\.?m\b/i;
  var LONGEST_WHEN = 5;
  var remembered2 = memo(1e3);
  function rememberedIn(kind, said, context, read) {
    return remembered2(`${kind}|${context.timeZone}|${Math.floor(context.now.getTime() / 6e4)}|${said}`, read);
  }
  var UNIT = /^(?:hours?|hrs?|minutes?|mins?|days?|nights?|weeks?|people|persons?|guests?|pax|km|kms|kg|kgs)$/;
  var CLOCK_WORD = /^(?:at|by|around|till|until|from|before|after|@)$/;
  var SHORT_DAY = new Set(WEEKDAYS.map((day) => day.slice(0, 3)));
  var PARTICLE = /^(?:up|out|off|down|back|away)$/;
  var mayStartWhen = (token2) => /\d/.test(token2.text) || WHEN_START.has(token2.lower) || fixSlips(token2.lower) !== token2.lower;
  var LONGEST_SPAN = 6;
  var LEVEL_FEATURE = { exact: [], spelling: ["slip"], sound: ["name.sound"], meaning: ["record.meaning"] };
  var DAY_WORD = /* @__PURE__ */ new Set([...DAY_WORDS, ...WEEKDAYS]);
  var CONTACT = /^(?:\+?\d{10,13}|[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+)$/u;
  var REFERENCE = /^(?:(?=[a-z0-9-]*\d)(?=[a-z0-9-]*[a-z])[a-z0-9][a-z0-9-]{4,}|\d{2}\/\d{4})$/i;
  var SUN_HOURS = { sunrise: 6, dawn: 6, sunset: 18, dusk: 18 };
  function piece(from, to, value, features) {
    return { from, to, value, features, cost: costOf(features) };
  }
  function spokenNumber(tokens, from) {
    let total = 0;
    let current = 0;
    let to = from;
    while (to < tokens.length) {
      const word = tokens[to]?.lower ?? "";
      const unit = NUMBER_WORDS[word];
      const scale = NUMBER_SCALES[word];
      if (unit !== void 0) current += unit;
      else if (scale !== void 0 && (current || total)) {
        total += (current || 1) * scale;
        current = 0;
      } else if (word === "and" && to > from) {
        to += 1;
        continue;
      } else break;
      to += 1;
    }
    const value = total + current;
    return value > 0 && to > from && tokens[to - 1]?.lower !== "and" ? { value, to } : void 0;
  }
  function amountSize(value) {
    if (!Number.isInteger(value)) return [];
    return value < 10 ? ["amount.small"] : value < 100 ? ["amount.tens"] : value >= 1e6 ? ["amount.huge"] : [];
  }
  function calendarDate(day, month, today) {
    if (month < 1 || month > 12 || day < 1) return void 0;
    let year = Number(today.slice(0, 4));
    const check = (y) => new Date(Date.UTC(y, month - 1, day)).getUTCDate() === day;
    if (!check(year)) return void 0;
    const date = (y) => `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    if (date(year) < Temporal.addDays(today, -30)) year += 1;
    return check(year) ? date(year) : void 0;
  }
  function scan(text, context, tokens = tokenize(text, lexiconFor(context))) {
    const pieces = [];
    const n = tokens.length;
    const words2 = (from2, to) => tokens.slice(from2, to);
    const span = (from2, to) => tokens.slice(from2, to).map((token2, index) => (index === 0 ? "" : token2.glued ? " " : text.slice(tokens[from2 + index - 1]?.end ?? token2.start, token2.start)) + (token2.respelled ? token2.lower : token2.text)).join("");
    const clean2 = (from2, to) => !words2(from2, to).some((token2) => token2.mark);
    const word = (at) => {
      const token2 = tokens[at];
      return token2 && !token2.mark ? token2.lower : "";
    };
    const isNumber = (at) => /^\d/.test(tokens[at]?.text ?? "") || NUMBER_WORDS[word(at)] !== void 0;
    const isDayWord = (at) => DAY_WORD.has(word(at));
    const phoneAt = (at) => {
      let end = at;
      let digits = 0;
      if (/^\+\d{1,3}$/.test(tokens[end]?.text ?? "")) {
        digits += (tokens[end]?.text.length ?? 1) - 1;
        end += 1;
      }
      while (/^\d{3,10}$/.test(tokens[end]?.text ?? "") && !tokens[end]?.glued) {
        digits += tokens[end]?.text.length ?? 0;
        end += 1;
      }
      return end - at >= 2 && digits >= 8 && digits <= 13 && !(at > 0 && /^\+?\d+$/.test(tokens[at - 1]?.text ?? "")) ? end : void 0;
    };
    const countAfter = (at, end) => {
      if (at === 0 || tokens[at - 1]?.mark || grammarOf(word(at - 1)).length > 0) return false;
      const next = tokens[end];
      return !next || next.mark || isDayWord(end) || mayStartWhen(next) || isNumber(end) || grammarOf(next.lower).length > 0;
    };
    const strongCue = tokens.map((_, from2) => {
      for (let to = Math.min(n, from2 + LONGEST_CUE); to > from2; to -= 1) {
        if (!clean2(from2, to)) continue;
        const roles2 = rolesOf(words2(from2, to).map((each) => each.lower).join(" "));
        if (roles2.some((role) => role !== "meal" && role !== "document" && role !== "trip")) return true;
      }
      return false;
    });
    const { listed, opening } = listing(tokens);
    const caselessLine = /\p{Lu}/u.test(text) && text === text.toUpperCase();
    const today = Temporal.dateInTimeZone(context.now, context.timeZone);
    const judgesHere = (at) => {
      if (at > 0 && /^\p{Lu}/u.test(tokens[at]?.text ?? "") && !caselessLine) return false;
      if (grammarOf(word(at)).length) return false;
      const strength = context.meaning?.judges(word(at));
      if (!strength) return false;
      if (strength === "strong") return true;
      const next = tokens[at + 1];
      return !next || next.mark || /^(?:is|are|was|were|so|very|too|really|quite|super|pretty)$/.test(word(at - 1));
    };
    const meetsSomeone2 = (at) => rolesOf(word(at)).some((role) => role === "met" || role === "meet") || word(at) === "with";
    const formAt = [];
    for (let from2 = 0; from2 < n; from2 += 1) {
      const token2 = tokens[from2];
      if (!token2) continue;
      if (token2.mark) {
        const feels = FEELING.test(token2.text) || token2.text === "!";
        pieces.push(piece(from2, from2 + 1, { kind: "mark", mark: token2.text, ...feels ? { feels: true } : {} }, ["mark"]));
        if (FEELING.test(token2.text)) pieces.push(piece(from2, from2 + 1, { kind: "shape", shape: "clause" }, ["shape"]));
        continue;
      }
      const strong = strongCue[from2] ?? false;
      const particle = PARTICLE.test(token2.lower) && Boolean(formAt[from2 - 1]?.includes("base")) && !tokens[from2 - 1]?.mark;
      const grammar2 = particle ? [] : grammarOf(token2.lower);
      const leading = tokens.slice(0, from2).every((each) => grammarOf(each.lower).every((role) => role === "filler" || role === "subject")) || rolesOf(word(from2 - 1)).includes("task") || rolesOf(`${word(from2 - 2)} ${word(from2 - 1)}`).includes("task");
      const slipOf = leading ? verbSlipOf(token2.lower) : void 0;
      const placed = leading && !grammar2.length && !rolesOf(token2.lower).length && /^[a-z]+$/.test(token2.lower) && /^(?:the|my|our|your|his|her|their|them|him)$/.test(word(from2 + 1));
      const form2 = formsOf(token2.lower).length ? formsOf(token2.lower) : slipOf || placed ? ["base"] : [];
      formAt[from2] = form2;
      const filler = grammar2.length > 0 && grammar2.every((role) => role === "filler");
      const exclaims2 = EXCLAIMING.includes(token2.lower) && /^an?$/.test(word(from2 + 1));
      const asks2 = from2 === 0 && !exclaims2 && (grammar2.includes("question") || grammar2.includes("helper") && grammarOf(word(1)).some((role) => role === "subject" || role === "determiner"));
      pieces.push(piece(from2, from2 + 1, {
        kind: "word",
        word: token2.lower,
        ...strong ? { cue: true } : {},
        ...grammar2.length ? { grammar: grammar2 } : {},
        ...form2.length ? { form: form2 } : {},
        ...form2.includes("base") && goes(slipOf ?? token2.lower) ? { goes: true } : {},
        ...asks2 ? { asks: true } : {},
        ...exclaims2 ? { exclaims: true } : {},
        ...listed ? { listed: true } : {},
        // The clause that introduces a list ("I need to …", "we need …") belongs to the list.
        ...opening && from2 >= opening.from && from2 < opening.to ? { opens: true } : {},
        ...judgesHere(from2) ? { judges: true } : {}
      }, filler ? ["filler"] : [
        "word",
        ...strong ? ["cue.ignored"] : [],
        // A number read as a plain word is a number left unexplained; money so read, more so.
        .../^[₹$€£¥]/.test(token2.text) || /\d/.test(token2.text) && AMOUNT.exec(token2.text)?.[4] ? ["word.money"] : /\d/.test(token2.text) ? ["word.number"] : [],
        // So is a day: "taxi 8 yesterday" read with "yesterday" as a plain word.
        ...DAY_WORD.has(token2.lower) ? ["word.day"] : [],
        ...slipOf ? ["slip"] : []
      ]));
      if (!token2.glued && tokens[from2 + 1]?.glued) {
        let end2 = from2 + 1;
        while (tokens[end2]?.glued) end2 += 1;
        const whole = text.slice(token2.start, tokens[end2 - 1]?.end ?? token2.end);
        pieces.push(piece(from2, end2, { kind: "word", word: whole.toLowerCase(), joined: "glued" }, ["word", "word.glued", .../\d/.test(whole) ? ["word.number"] : []]));
        if (REFERENCE.test(whole)) pieces.push(piece(from2, end2, { kind: "reference" }, ["reference"]));
      }
      const after = tokens[from2 + 1];
      if (/^\d{1,3}$/.test(token2.text) && /^\d{2,3}$/.test(after?.text ?? "") && !after?.glued) {
        const value = Number(`${token2.text}${after?.text ?? ""}`);
        pieces.push(piece(from2, from2 + 2, { kind: "amount", amount: value, currency: false }, ["amount.bare", ...amountSize(value), "word.joined"]));
      }
      for (let to = from2 + 1; mayStartWhen(token2) && to <= Math.min(n, from2 + LONGEST_WHEN); to += 1) {
        if (!clean2(from2, to)) break;
        if ((/^(?:per|a|an|each)$/.test(word(from2 - 1)) || tokens[from2 - 1]?.text === "/") && /^(?:night|day|morning|evening|week|person|head)s?$/.test(token2.lower)) break;
        const said = span(from2, to);
        const when2 = rememberedIn("when", said, context, () => whenIn(said, context));
        if (!when2 || when2.rest || when2.date === void 0 && when2.hour === void 0) continue;
        const features = [when2.date && when2.hour !== void 0 ? "when.day-time" : when2.date ? when2.dayFrom === "weekday" ? "when.weekday" : "when.day" : "when.time"];
        const loose = when2.hour !== void 0 && !PRECISE_TIME.test(said) && !/\b(?:tonight|morning|afternoon|evening|night|in\s+\d|in\s+an?)\b/i.test(said);
        if (loose) features.push("time.loose");
        const typed = [...said.matchAll(/\d{1,2}/g)].map((each) => Number(each[0]));
        const spoken3 = when2.hour === void 0 ? void 0 : typed.includes(when2.hour) ? when2.hour : typed.includes(when2.hour - 12) ? when2.hour - 12 : void 0;
        const unsaid = when2.hour !== void 0 && !/\b(?:am|pm|a\.m|p\.m|noon|midday|midnight)\b|\d\s*[ap]\.?m\b|\b0\d[:.]/i.test(said) && !/\b(?:tonight|morning|afternoon|evening|night|in\s+\d|in\s+an?)\b/i.test(said);
        if (fixSlips(said).toLowerCase() !== said.toLowerCase()) features.push("slip");
        const next2 = tokens[to];
        if (to === from2 + 1 && SHORT_DAY.has(token2.lower) && next2 && !next2.mark && !isNumber(to) && !mayStartWhen(next2) && !grammarOf(next2.lower).length) features.push("when.short");
        const { rest: _rest, ...value } = when2;
        const hour2 = unsaid && spoken3 !== void 0 && spoken3 >= 1 && spoken3 <= 12 ? onTheClock(spoken3, text) : value.hour;
        pieces.push(piece(from2, to, { kind: "when", ...value, ...hour2 !== void 0 ? { hour: hour2 } : {}, ...value.date && value.date < today ? { past: true } : {}, ...value.date && value.date > today && value.dayFrom !== "weekday" ? { ahead: true } : {} }, features));
      }
      for (let to = from2 + 2; (mayStartWhen(token2) || token2.lower === "for") && to <= Math.min(n, from2 + LONGEST_SPAN); to += 1) {
        if (words2(from2, to).some((each) => each.mark && !/^(?:\s-\s|–|—|-)$/.test(each.text))) break;
        const said = span(from2, to);
        const days = rememberedIn("days", said, context, () => daysIn(said, context));
        if (days && !days.rest) pieces.push(piece(from2, to, { kind: "span", date: days.date, until: days.until }, ["span"]));
      }
      for (let to = from2 + 1; to <= Math.min(n, from2 + 3); to += 1) {
        if (!clean2(from2, to)) break;
        const amount = AMOUNT.exec(span(from2, to));
        if (!amount?.[2]) continue;
        const value = Number(amount[2].replace(/,/g, "")) * (!amount[3] ? 1 : /^l/i.test(amount[3]) ? 1e5 : 1e3);
        const currency = Boolean(amount[1] || amount[4]);
        if (!(value > 0)) continue;
        if (!currency && (UNIT.test(tokens[to]?.lower ?? "") || CLOCK_WORD.test(tokens[from2 - 1]?.lower ?? ""))) continue;
        const priced = !currency && (word(from2 - 1) === "for" || tokens[from2 - 1]?.text === "=" || tokens[to]?.text === "/" || from2 === 0 && /^(?:for|on)$/.test(word(to)));
        const leadingCount = !currency && !priced && from2 === 0 && to < n && !tokens[to]?.mark;
        const features = currency ? ["amount"] : priced ? ["amount.priced", ...amountSize(value)] : ["amount.bare", ...amountSize(value), ...leadingCount ? ["amount.first"] : []];
        if (amount[3]) features.push("amount.thousands");
        pieces.push(piece(from2, to, { kind: "amount", amount: value, currency }, features));
      }
      const count = COUNT.exec(token2.text);
      const spoken2 = count ? void 0 : spokenNumber(tokens, from2);
      const number = count ? Number(count[1] ?? count[2] ?? count[3]) : spoken2?.value ?? 0;
      const end = spoken2?.to ?? from2 + 1;
      const plain2 = Boolean(count?.[1] || spoken2);
      if (number > 0 && (count || spoken2)) {
        if (TIME_UNIT.test(word(end))) pieces.push(piece(from2, end + 1, { kind: "duration" }, ["duration"]));
        const marked2 = Boolean(count?.[2] || count?.[3]);
        if (marked2 || number < 100) {
          const features = [marked2 ? "quantity.marked" : "quantity"];
          if (!marked2 && number > 12) features.push("quantity.large");
          if (!marked2 && countAfter(from2, end)) features.push("quantity.after");
          pieces.push(piece(from2, end, { kind: "quantity", count: number }, features));
        }
        if (spoken2) {
          if (!UNIT.test(word(end)) && !CLOCK_WORD.test(word(from2 - 1))) pieces.push(piece(from2, end, { kind: "amount", amount: number, currency: false }, word(from2 - 1) === "for" ? ["amount.priced", ...amountSize(number)] : ["amount.bare", ...amountSize(number)]));
          const hourSaid = NUMBER_WORDS[token2.lower];
          const minutes = { fifteen: 15, thirty: 30, "forty five": 45, "forty-five": 45 }[`${word(from2 + 1)}${word(from2 + 1) === "forty" ? ` ${word(from2 + 2)}` : ""}`];
          if (hourSaid !== void 0 && hourSaid >= 1 && hourSaid <= 12 && minutes !== void 0 && (/^(?:at|around|by|@)$/.test(word(from2 - 1)) || isDayWord(from2 - 1) || isDayWord(from2 + (word(from2 + 1) === "forty" ? 3 : 2)))) {
            const clockFrom = /^(?:at|around|by|@)$/.test(word(from2 - 1)) ? from2 - 1 : from2;
            pieces.push(piece(clockFrom, from2 + (word(from2 + 1) === "forty" ? 3 : 2), { kind: "when", hour: onTheClock(hourSaid, text), minute: minutes }, ["when.time", "time.loose"]));
          }
          if (end === from2 + 1 && number <= 12) {
            if (AM_PM.test(word(end))) {
              const pm = /^p/.test(word(end));
              pieces.push(piece(from2, end + 1, { kind: "when", hour: word(end).startsWith("o") ? onTheClock(number, text) : number % 12 + (pm ? 12 : 0), minute: 0 }, ["when.time"]));
            }
            if (CLOCK_WORD.test(word(from2 - 1)) && from2 > 0) pieces.push(piece(from2 - 1, end, { kind: "when", hour: onTheClock(number, text), minute: 0 }, ["when.time", "time.loose"]));
          }
        }
      }
      if (plain2 && number >= 1 && number <= 12 && end === from2 + 1 && !UNIT.test(word(end))) {
        const beside = isDayWord(from2 - 1) || isDayWord(end) || word(end) === "last";
        const gone = [word(from2 - 1), word(end)].some((each) => each === "yesterday" || each === "last");
        pieces.push(piece(from2, from2 + 1, { kind: "when", hour: onTheClock(number, text), minute: 0, bare: true }, [beside ? gone ? "time.gone" : "time.beside" : "time.bare"]));
      }
      const next = tokens[from2 + 1];
      const hour = next && /^\d{1,2}$/.test(next.text) ? Number(next.text) : 0;
      if (rolesOf(token2.lower).includes("meal") && hour >= 1 && hour <= 12 && !UNIT.test(word(from2 + 2))) {
        pieces.push(piece(from2, from2 + 2, { kind: "when", hour: onTheClock(hour, text), minute: 0, bare: true, meal: true }, ["time.meal"]));
      }
      if (CONTACT.test(token2.text)) pieces.push(piece(from2, from2 + 1, { kind: "contact" }, ["contact"]));
      if (REFERENCE.test(token2.text) && !token2.glued && !tokens[from2 + 1]?.glued) pieces.push(piece(from2, from2 + 1, { kind: "reference" }, ["reference"]));
      const phone = phoneAt(from2);
      if (phone) pieces.push(piece(from2, phone, { kind: "contact" }, ["contact"]));
      let groups = 0;
      while (groups < 4 && /^\d{4}$/.test(tokens[from2 + groups]?.text ?? "")) groups += 1;
      if (groups >= 3 && (from2 === 0 || !/^\d{4}$/.test(tokens[from2 - 1]?.text ?? ""))) pieces.push(piece(from2, from2 + groups, { kind: "reference" }, ["reference"]));
      const numeric = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/.exec(token2.text);
      if (numeric) {
        const asDay = calendarDate(Number(numeric[1]), Number(numeric[2]), today);
        const asMonth = calendarDate(Number(numeric[2]), Number(numeric[1]), today);
        const date = asDay ?? asMonth;
        if (date) pieces.push(piece(from2, from2 + 1, { kind: "when", date, dayFrom: "named", ...asDay && asMonth && asMonth !== asDay ? { otherDate: asMonth } : {}, ...date > today ? { ahead: true } : {} }, ["when.day"]));
      }
      const clock2 = /^([01]\d|2[0-3])([0-5]\d)$/.exec(token2.text);
      if (clock2 && (token2.text.startsWith("0") || /^(?:at|by|@)$/.test(word(from2 - 1)))) pieces.push(piece(from2, from2 + 1, { kind: "when", hour: Number(clock2[1]), minute: Number(clock2[2]) }, ["when.time"]));
      if (token2.lower === "to" && word(from2 + 1) === "be" && formsOf(word(from2 + 2)).includes("past")) pieces.push(piece(from2, from2 + 3, { kind: "cue", phrase: `to be ${word(from2 + 2)}`, role: "task" }, ["cue"]));
      const sun = SUN_HOURS[token2.lower];
      if (sun !== void 0) pieces.push(piece(from2, from2 + 1, { kind: "when", hour: sun, minute: 0 }, ["when.time", "time.loose"]));
      for (let to = Math.min(n, from2 + LONGEST_CUE); to > from2; to -= 1) {
        if (!clean2(from2, to)) continue;
        const phrase = words2(from2, to).map((each) => each.lower).join(" ");
        for (const role of rolesOf(phrase)) pieces.push(piece(from2, to, { kind: "cue", phrase, role }, ["cue"]));
      }
      let knownName = false;
      for (const name of context.names ?? []) {
        const length = name.trim().split(/\s+/).length;
        if (from2 + length <= n && words2(from2, from2 + length).map((each) => each.lower).join(" ").replace(POSSESSIVE, "") === name.trim().toLowerCase()) {
          pieces.push(piece(from2, from2 + length, { kind: "name", name, known: true }, ["name.known"]));
          knownName = true;
        }
      }
      const titled2 = tokens[from2 + 1];
      if (HONORIFICS.includes(token2.lower) && titled2 && !titled2.mark && /^\p{L}{2,}$/u.test(titled2.text) && !grammarOf(titled2.lower).length && !rolesOf(titled2.lower).length) {
        const capital = (said) => said.charAt(0).toLocaleUpperCase() + said.slice(1).toLocaleLowerCase();
        pieces.push(piece(from2, from2 + 2, { kind: "name", name: `${capital(token2.text)} ${capital(titled2.text)}`, known: false }, ["name.titled"]));
      }
      if (context.records && !grammar2.length && !/^\d/.test(token2.text)) {
        for (let to = from2 + 1; to <= Math.min(n, from2 + 4); to += 1) {
          if (!clean2(from2, to)) break;
          const last = tokens[to - 1];
          if (!last || grammarOf(last.lower).length) continue;
          const said = words2(from2, to).map((each) => each.text);
          let found = context.records.find(said);
          if (!found.length && said.length === 2) found = context.records.find([said.join("")]);
          if (!found.length) break;
          for (const hit of found.filter((each) => each.record.kind === "person").slice(0, 2)) {
            if (hit.coverage < 0.5) continue;
            pieces.push(piece(from2, to, { kind: "name", name: hit.record.name, known: true, id: hit.record.id }, ["name.known", ...LEVEL_FEATURE[hit.level]]));
            knownName = true;
          }
          const hits = found.filter((hit) => hit.record.kind !== "person").slice(0, 6);
          const [first] = hits;
          if (first) pieces.push(piece(from2, to, { kind: "record", hits }, ["record", ...LEVEL_FEATURE[first.level], ...first.coverage < 1 ? ["record.partial"] : []]));
        }
      }
      const nameLike = !knownName && !rolesOf(token2.lower).length && !grammar2.length && !/\d/.test(token2.text);
      const caseless = /\p{Lu}/u.test(text) && text === text.toUpperCase();
      const shown = caseless ? token2.lower : token2.text;
      const another = /^(?:and|&|,)$/.test(tokens[from2 - 1]?.lower ?? "") && /^\p{Lu}/u.test(tokens[from2 - 2]?.text ?? "");
      const reached = tokens.slice(from2 + 1).some((each, at) => CONTACT.test(each.text) || phoneAt(from2 + 1 + at) !== void 0);
      const bare = shown.replace(POSSESSIVE, "");
      if (nameLike && (from2 > 0 || reached) && (/^\p{Lu}\p{Ll}+$/u.test(bare) || caseless && reached && /^\p{L}+$/u.test(bare))) pieces.push(piece(from2, from2 + 1, { kind: "name", name: caseless ? bare.charAt(0).toLocaleUpperCase() + bare.slice(1) : bare, known: false }, meetsSomeone2(from2 - 1) || another ? ["name.met"] : ["name.capitalised"]));
      else if (nameLike && from2 === 0 && reached && /^\p{Ll}+$/u.test(bare) && !form2.length) {
        pieces.push(piece(from2, from2 + 1, { kind: "name", name: bare.charAt(0).toLocaleUpperCase() + bare.slice(1), known: false }, ["name.loose"]));
      } else if (nameLike && from2 > 0 && /^\p{Ll}+$/u.test(shown) && meetsSomeone2(from2 - 1) && !form2.length) {
        pieces.push(piece(from2, from2 + 1, { kind: "name", name: shown.charAt(0).toLocaleUpperCase() + shown.slice(1), known: false }, ["name.loose"]));
      }
      const subject = grammar2.includes("subject");
      const verbAt = (at) => grammarOf(word(at)).includes("helper") || formsOf(word(at)).some((form3) => form3 !== "gerund");
      if (subject && verbAt(from2 + 1)) pieces.push(piece(from2, from2 + 2, { kind: "shape", shape: "clause" }, ["shape"]));
      if (!grammar2.length && /^\p{L}+$/u.test(token2.text) && !rolesOf(token2.lower).length && (/^(?:is|are|was|were)$/.test(word(from2 + 1)) || formsOf(word(from2 + 1)).includes("past") && !rolesOf(word(from2 + 1)).length)) {
        pieces.push(piece(from2, from2 + 2, { kind: "shape", shape: "clause" }, ["shape"]));
      }
      if (grammar2.includes("degree") && word(from2 + 1)) pieces.push(piece(from2, from2 + 2, { kind: "shape", shape: "clause" }, ["shape"]));
      if (grammar2.includes("determiner") && word(from2 + 1) && !grammarOf(word(from2 + 1)).length && grammarOf(word(from2 + 2)).includes("helper")) {
        pieces.push(piece(from2, from2 + 3, { kind: "shape", shape: "clause" }, ["shape"]));
      }
      if (asks2) pieces.push(piece(0, 1, { kind: "shape", shape: "question" }, ["shape"]));
      if (EXCLAIMING.includes(token2.lower) && /^an?$/.test(word(from2 + 1))) pieces.push(piece(from2, from2 + 2, { kind: "shape", shape: "clause" }, ["shape"]));
      if (from2 === 0 && form2.includes("past") && !strong && n > 1) pieces.push(piece(0, 1, { kind: "shape", shape: "clause" }, ["shape"]));
    }
    pieces.sort((a, b) => a.from - b.from || a.to - b.to || a.cost - b.cost);
    const from = Array.from({ length: n + 1 }, () => []);
    for (const each of pieces) from[each.from]?.push(each);
    return { text, meant: spoken(text, tokens), tokens, pieces, from };
  }

  // src/application/lattice/respell.ts
  var CAPITALISED = /* @__PURE__ */ new Set([...WEEKDAYS, ...MONTHS]);
  var MOST_READINGS = 5;
  function featuresOf(spelling, weights = WEIGHTS) {
    const base = ["respelled", ...spelling.tier === "grammar" ? ["respelled.grammar"] : []];
    const bySlips = spelling.slips.length ? spelling.slips.map((slip) => `slip.${slip}`) : void 0;
    const bySound = spelling.sound ? ["slip.sound"] : void 0;
    const how = !bySlips ? bySound ?? [] : !bySound ? bySlips : costOf(bySound, weights) < costOf(bySlips, weights) ? bySound : bySlips;
    return [...base, ...how];
  }
  function respellings(text, context) {
    const last = recent.find((each) => each.text === text && each.meaning === context.meaning && each.records === context.records && each.names === context.names && each.weights === context.weights);
    if (last) return last.readings;
    const readings = respell(text, context);
    recent.unshift({ text, meaning: context.meaning, records: context.records, names: context.names, weights: context.weights, readings });
    recent.length = Math.min(recent.length, 8);
    return readings;
  }
  var recent = [];
  function respell(text, context) {
    const lexicon = lexiconFor(context);
    const tokens = tokenize(text, lexicon);
    const weights = context.weights ?? WEIGHTS;
    const names = new Set((context.names ?? []).flatMap((name) => name.toLowerCase().split(/\s+/)));
    const caseless = /\p{Lu}/u.test(text) && text === text.toUpperCase();
    const options = tokens.map((token2, at) => {
      if (token2.mark || token2.glued || tokens[at + 1]?.glued) return [];
      if (at > 0 && /^\p{Lu}/u.test(token2.text) && !caseless) return [];
      const word = token2.lower;
      if (names.has(word) || lexicon.yours(word) || STARTER_WORDS.has(word)) return [];
      const named = /^\p{Lu}/u.test(token2.text) && !caseless;
      const typing = at === tokens.length - 1;
      return spellings(word, context.meaning).filter((spelling) => !(named && CAPITALISED.has(spelling.word))).filter((spelling) => !(typing && spelling.word.startsWith(word))).map((spelling) => {
        const features = featuresOf(spelling, weights);
        return { spelling, features, cost: costOf(features, weights) };
      }).sort((a, b) => a.cost - b.cost);
    });
    const reading = (choice) => ({
      tokens: tokens.map((token2, at) => {
        const each = options[at]?.[choice.get(at) ?? -1];
        return each ? { ...token2, lower: each.spelling.word, respelled: true } : token2;
      }),
      features: [...choice].flatMap(([at, which]) => options[at]?.[which]?.features ?? [])
    });
    const words2 = options.flatMap((each, at) => each.length ? [at] : []);
    const readings = [{ tokens, features: [] }];
    if (words2.length) readings.push(reading(new Map(words2.map((at) => [at, 0]))));
    const alone2 = words2.flatMap((at) => (options[at] ?? []).map((option, which) => ({ at, which, cost: option.cost }))).sort((a, b) => a.cost - b.cost);
    for (const { at, which } of alone2) {
      if (readings.length >= MOST_READINGS) break;
      if (words2.length === 1 && which === 0 && readings.length > 1) continue;
      readings.push(reading(/* @__PURE__ */ new Map([[at, which]])));
    }
    return readings.slice(0, MOST_READINGS);
  }
  function meantLine(text, context) {
    return meant(`${context.meaning ? "m" : "-"}|${text}`, () => {
      const reading = respellings(text, context).find((each) => each.features.length);
      if (!reading) return void 0;
      const { tokens } = reading;
      return {
        line: spoken(text, tokens),
        // The tokens are the typed ones, one for one: the typed line ends where the token that begins past the point does.
        typedUpTo: (at) => {
          const index = tokens.findIndex((_, each) => spoken(text, tokens.slice(0, each + 1)).length > at);
          return index < 0 ? text : text.slice(0, tokens[index]?.start ?? text.length);
        }
      };
    });
  }
  var meant = memo(200);

  // src/application/lattice/frames.ts
  var cue = (piece2, ...roles2) => piece2.value.kind === "cue" && roles2.includes(piece2.value.role);
  var is = (piece2, kind) => piece2.value.kind === kind;
  var grammar = (piece2, ...roles2) => piece2.value.kind === "word" && Boolean(piece2.value.grammar?.some((role) => roles2.includes(role)));
  var form = (piece2, wanted) => piece2.value.kind === "word" && Boolean(piece2.value.form?.includes(wanted));
  var listMark = (piece2) => piece2.value.kind === "mark" && (piece2.value.mark === ":" || piece2.value.mark === ",");
  var asks = (piece2) => piece2.value.kind === "word" && piece2.value.asks === true;
  var exclaims = (piece2) => piece2.value.kind === "word" && piece2.value.exclaims === true || piece2.value.kind === "mark" && piece2.value.feels === true;
  var marks = (piece2) => listMark(piece2) ? ["mark.list"] : exclaims(piece2) ? ["mark", "exclaimed"] : ["mark"];
  var asking = (piece2) => asks(piece2) || grammar(piece2, "question") || cue(piece2, "ask") || piece2.value.kind === "mark" && piece2.value.mark === "?";
  var plain = (piece2) => is(piece2, "word") ? asks(piece2) ? [...piece2.features, "question.first"] : exclaims(piece2) ? [...piece2.features, "exclaimed"] : piece2.features : is(piece2, "mark") ? marks(piece2) : void 0;
  var beforeLead = (piece2) => is(piece2, "when") || is(piece2, "span") || is(piece2, "mark") || piece2.value.kind === "word" && Boolean(piece2.value.grammar?.length) && Boolean(piece2.value.grammar?.every((role) => role === "filler" || role === "subject" || role === "helper" || role === "conjunction" || role === "negation"));
  var told = (piece2) => form(piece2, "past") && piece2.value.kind === "word" && !piece2.value.cue;
  var judged = (piece2) => piece2.value.kind === "word" && piece2.value.judges === true;
  var copula = (piece2) => piece2.value.kind === "word" && /^(?:is|are|was|were)$/.test(piece2.value.word);
  function stepFeatures(frame2, piece2, led, used = frame2.use(piece2)) {
    const features = used;
    if (!features) return void 0;
    if (!led && frame2.lead && !frame2.lead(piece2) && !beforeLead(piece2)) return [...features, frame2.late ?? "lead.late"];
    if (led && frame2.lead && frame2.object && !frame2.lead(piece2) && features[0] === "word") return [frame2.object, ...features.slice(1)];
    return features;
  }
  var dated = (piece2) => is(piece2, "when") && !(piece2.value.kind === "when" && piece2.value.bare && !piece2.value.meal) || is(piece2, "span");
  var content = (piece2) => piece2.value.kind === "word" && !piece2.value.grammar?.length && !piece2.value.form?.includes("base") || is(piece2, "name") || is(piece2, "quantity");
  var meetsSomeone = (piece2) => cue(piece2, "met", "meet") || piece2.value.kind === "word" && piece2.value.word === "with" || is(piece2, "contact");
  var negated = (piece2) => grammar(piece2, "negation") && piece2.value.kind === "word" && !/^(?:not|no|don'?t)$/.test(piece2.value.word);
  var expenseUse = (piece2) => is(piece2, "amount") ? piece2.features : cue(piece2, "spent", "budget") ? ["expense.spent"] : cue(piece2, "pay") ? ["expense.pay"] : cue(piece2, "bought") ? ["expense.bought"] : form(piece2, "past") ? ["expense.past"] : piece2.value.kind === "when" && piece2.value.ahead ? [...piece2.features, "expense.ahead"] : piece2.value.kind === "when" && piece2.value.hour !== void 0 && !piece2.value.date ? [...piece2.features, "expense.clock"] : dated(piece2) ? piece2.features : plain(piece2);
  var FRAMES = [
    {
      name: "thing",
      kind: "thing",
      base: "frame.thing",
      use: (piece2) => is(piece2, "quantity") ? piece2.features : piece2.value.kind === "record" ? piece2.value.hits.some((hit) => hit.record.kind === "thing") ? ["thing.known", ...piece2.features.slice(1)] : void 0 : judged(piece2) ? [...plain(piece2) ?? [], "thing.judged"] : exclaims(piece2) ? plain(piece2) : cue(piece2, "pack") ? ["thing.pack"] : cue(piece2, "buy") ? ["thing.buy"] : cue(piece2, "bought") ? ["thing.bought"] : is(piece2, "mark") ? exclaims(piece2) ? ["mark", "exclaimed"] : ["mark"] : piece2.value.kind === "word" && piece2.value.opens ? ["thing.listed"] : grammar(piece2, "subject", "helper", "question", "negation") ? [...plain(piece2) ?? [], "thing.clause"] : grammar(piece2, "determiner", "preposition", "conjunction") && !(piece2.value.kind === "word" && (piece2.value.word === "of" || piece2.value.listed)) ? [...plain(piece2) ?? [], "thing.function"] : form(piece2, "past") ? [...plain(piece2) ?? [], "thing.verb"] : grammar(piece2, "filler") ? plain(piece2) : piece2.value.kind === "word" && piece2.value.listed ? ["thing.listed"] : plain(piece2)
    },
    {
      name: "note",
      kind: "note",
      base: "frame.note",
      use: (piece2) => piece2.value.kind === "word" ? piece2.value.grammar?.includes("filler") && piece2.value.grammar.length === 1 ? ["filler"] : piece2.value.judges ? ["note.judged"] : /\d/.test(piece2.value.word) ? ["note.word", "note.number"] : ["note.word"] : is(piece2, "shape") ? ["note.shape"] : cue(piece2, "noting") ? ["note.marked"] : is(piece2, "mark") ? ["mark"] : void 0
    },
    {
      name: "event",
      kind: "event",
      base: "frame.event",
      use: (piece2) => is(piece2, "when") || is(piece2, "span") || is(piece2, "quantity") ? piece2.features : cue(piece2, "meet", "planning") ? piece2.features : piece2.value.kind === "word" && piece2.value.goes ? ["event.going"] : negated(piece2) ? [...plain(piece2) ?? [], "event.negated"] : told(piece2) ? [...plain(piece2) ?? [], "event.told"] : judged(piece2) ? [...plain(piece2) ?? [], "plan.judged"] : copula(piece2) ? [...plain(piece2) ?? [], "event.copula"] : plain(piece2),
      needs: [dated]
    },
    {
      name: "task",
      kind: "task",
      base: "frame.task",
      use: (piece2) => cue(piece2, "task", "remind") ? ["task.lead"] : cue(piece2, "buy") ? ["task.buy"] : form(piece2, "base") ? piece2.value.kind === "word" && piece2.value.goes ? ["task.lead", "task.going", ...piece2.features.filter((feature) => feature === "slip")] : ["task.lead", ...piece2.features.filter((feature) => feature === "slip")] : negated(piece2) ? [...plain(piece2) ?? [], "task.negated"] : told(piece2) ? [...plain(piece2) ?? [], "task.told"] : judged(piece2) ? [...plain(piece2) ?? [], "plan.judged"] : is(piece2, "span") ? [...piece2.features, "task.span"] : piece2.value.kind === "when" && piece2.value.hour !== void 0 && !piece2.value.bare ? [...piece2.features, "task.clock"] : dated(piece2) ? piece2.features : plain(piece2),
      lead: (piece2) => cue(piece2, "task", "remind", "buy") || form(piece2, "base"),
      needs: [content],
      object: "object"
    },
    {
      // "before I go: renew insurance", or "buy gifts for Priya's children before I leave".
      name: "before",
      kind: "task",
      base: "frame.before",
      use: (piece2) => cue(piece2, "before") || dated(piece2) ? piece2.features : plain(piece2),
      needs: [(piece2) => cue(piece2, "before")]
    },
    { name: "expense", kind: "expense", base: "frame.expense", use: expenseUse, needs: [(piece2) => is(piece2, "amount")] },
    { name: "pay", kind: "expense", base: "frame.pay", use: expenseUse, lead: (piece2) => cue(piece2, "pay") },
    {
      name: "person",
      kind: "person",
      base: "frame.person",
      use: (piece2) => cue(piece2, "met", "meet") || is(piece2, "name") || is(piece2, "contact") || dated(piece2) ? piece2.features : piece2.value.kind === "word" && piece2.value.word === "with" ? ["cue"] : piece2.value.kind === "when" && piece2.value.bare ? ["person.hour"] : piece2.value.kind === "word" && /\d/.test(piece2.value.word) ? [...piece2.features, "person.number"] : plain(piece2),
      needs: [(piece2) => is(piece2, "name"), meetsSomeone]
    },
    {
      // "met Arjun, who runs the spice shop by the temple": after "met", the rest is about them.
      name: "met",
      kind: "person",
      base: "frame.person",
      use: (piece2) => cue(piece2, "met") || is(piece2, "name") || is(piece2, "contact") || dated(piece2) ? piece2.features : plain(piece2),
      lead: (piece2) => cue(piece2, "met"),
      needs: [(piece2) => is(piece2, "name")],
      object: "object"
    },
    {
      name: "hope",
      kind: "rhythm",
      base: "frame.hope",
      use: (piece2) => cue(piece2, "hope") ? piece2.features : plain(piece2),
      lead: (piece2) => cue(piece2, "hope"),
      object: "object"
    },
    {
      // A cadence is decisive: "I want to do my paath every morning on this yatra" is a habit, however long.
      name: "habit",
      kind: "rhythm",
      base: "frame.habit",
      use: (piece2) => cue(piece2, "cadence") ? piece2.features : piece2.value.kind === "word" && piece2.features[0] === "word" ? ["object", ...piece2.features.slice(1)] : plain(piece2),
      needs: [(piece2) => cue(piece2, "cadence")]
    },
    {
      // "what do we have tomorrow", "how much did we spend on food", "is the fort open on monday?": a question, by its shape.
      // Questions are made of little words, a day, a name; a word with content costs more, a sum or a count is no question's.
      name: "ask",
      kind: "ask",
      base: "frame.ask",
      use: (piece2) => asking(piece2) ? ["ask.word"] : is(piece2, "when") || is(piece2, "span") || is(piece2, "name") || is(piece2, "cue") ? piece2.features : piece2.value.kind === "word" && piece2.value.grammar?.length ? ["ask.function"] : piece2.value.kind === "word" ? [...piece2.features, "ask.content"] : is(piece2, "mark") ? ["mark"] : void 0,
      // A question opens with what asks; asked later ("spent how much on food") costs a little, a clause ("…even when it rained") a lot.
      lead: asking,
      late: "ask.late",
      needs: [asking]
    },
    {
      // "Lisbon trip 14-20 may", "planning a trip to Rajasthan in february": a journey, named with its days. On one day
      // only, a trip is likelier a plan ("day trip to Sintra friday"), so that costs more.
      name: "journey",
      kind: "journey",
      base: "frame.journey",
      use: (piece2) => cue(piece2, "trip", "journey", "planning") ? piece2.features : is(piece2, "span") ? piece2.features : piece2.value.kind === "when" && piece2.value.date ? [...piece2.features, "journey.day"] : piece2.value.kind === "when" ? void 0 : plain(piece2),
      needs: [(piece2) => cue(piece2, "trip", "journey"), (piece2) => is(piece2, "span") || piece2.value.kind === "when" && Boolean(piece2.value.date)]
    },
    {
      // "passport Z1234567 exp 2031": one of the app's document words and a reference.
      name: "document",
      kind: "document",
      base: "frame.document",
      use: (piece2) => cue(piece2, "document") || is(piece2, "reference") || dated(piece2) ? piece2.features : plain(piece2),
      needs: [(piece2) => cue(piece2, "document"), (piece2) => is(piece2, "reference")]
    }
  ];

  // src/application/lattice/rank.ts
  var STATES = 8;
  var LEAD = 4;
  var ALL_NEEDS = (frame2) => (1 << (frame2.needs?.length ?? 0)) - 1;
  function movesOf(lattice, frame2) {
    const n = lattice.tokens.length;
    const moves = Array.from({ length: (n + 1) * STATES }, () => []);
    for (let point = 0; point < n; point += 1) {
      for (const piece2 of lattice.from[point] ?? []) {
        const used = frame2.use(piece2);
        if (!used) continue;
        const met = (frame2.needs ?? []).reduce((bits, need, index) => need(piece2) ? bits | 1 << index : bits, 0);
        const before = stepFeatures(frame2, piece2, false, used) ?? [];
        const after = stepFeatures(frame2, piece2, true, used) ?? [];
        const leads = Boolean(frame2.lead?.(piece2));
        for (let state = 0; state < STATES; state += 1) {
          const led = Boolean(state & LEAD);
          const next = state | met | (!led && leads ? LEAD : 0);
          moves[point * STATES + state]?.push({ next: piece2.to * STATES + next, piece: piece2, features: led ? after : before });
        }
      }
    }
    return moves;
  }
  var startOf = (frame2) => frame2.lead ? 0 : LEAD;
  var accepting = (lattice, frame2) => lattice.tokens.length * STATES + LEAD + ALL_NEEDS(frame2);
  function cheapest(lattice, frame2, weights = WEIGHTS) {
    if (!lattice.tokens.length) return void 0;
    return walk(movesOf(lattice, frame2), lattice, frame2, weights);
  }
  function walk(moves, lattice, frame2, weights = WEIGHTS) {
    if (!lattice.tokens.length) return void 0;
    const weighed = /* @__PURE__ */ new Map();
    const weigh = (features2) => {
      let cost = weighed.get(features2);
      if (cost === void 0) weighed.set(features2, cost = costOf(features2, weights));
      return cost;
    };
    const best = new Array(moves.length).fill(Infinity);
    const back = new Array(moves.length).fill(void 0);
    const from = new Array(moves.length).fill(-1);
    best[startOf(frame2)] = 0;
    for (let at = 0; at < moves.length; at += 1) {
      const here = best[at] ?? Infinity;
      if (here === Infinity) continue;
      for (const step of moves[at] ?? []) {
        const cost = here + weigh(step.features);
        if (cost < (best[step.next] ?? Infinity)) {
          best[step.next] = cost;
          back[step.next] = step;
          from[step.next] = at;
        }
      }
    }
    const end = accepting(lattice, frame2);
    if ((best[end] ?? Infinity) === Infinity) return void 0;
    const pieces = [];
    const features = [];
    for (let at = end; at !== startOf(frame2) && back[at]; at = from[at] ?? -1) {
      pieces.unshift(back[at].piece);
      features.unshift(...back[at].features);
    }
    return { frame: frame2, lattice, cost: (best[end] ?? 0) + costOf([frame2.base], weights), pieces, features: [frame2.base, ...features] };
  }
  var logAdd = (a, b) => a === -Infinity ? b : b === -Infinity ? a : Math.max(a, b) + Math.log1p(Math.exp(-Math.abs(a - b)));
  function chancesOf(paths, temperature = DECISION.temperature) {
    const byKind = /* @__PURE__ */ new Map();
    for (const best of paths) {
      if (!best) continue;
      const current = byKind.get(best.frame.kind);
      if (!current || best.cost < current.cost) byKind.set(best.frame.kind, best);
    }
    const scores = [...byKind.entries()].map(([kind, best]) => ({ kind, best, score: -best.cost / temperature }));
    const total = scores.reduce((sum2, entry) => logAdd(sum2, entry.score), -Infinity);
    return scores.map(({ kind, best, score }) => ({ kind, probability: Math.exp(score - total), best })).sort((a, b) => b.probability - a.probability || a.best.cost - b.best.cost);
  }
  function spread(probabilities, top = 3) {
    const head = probabilities.slice(0, top);
    const sum2 = head.reduce((total, p) => total + p, 0);
    if (head.length < 2 || sum2 <= 0) return 0;
    const entropy = head.reduce((total, p) => p > 0 ? total - p / sum2 * Math.log2(p / sum2) : total, 0);
    return entropy / Math.log2(head.length);
  }
  function uncertainty(probabilities, top = 3) {
    const head = probabilities.slice(0, top);
    const sum2 = head.reduce((total, p) => total + p, 0);
    if (head.length < 2 || sum2 <= 0) return 0;
    return head.reduce((total, p) => p > 0 ? total - p / sum2 * Math.log2(p / sum2) : total, 0);
  }

  // src/application/lattice/learn.ts
  var MODEL_KINDS = new Set(FRAMES.map((frame2) => frame2.kind));
  var FEATURES = Object.keys(HAND_SET);

  // src/application/reading/intent.ts
  var CAPTURE_KINDS = ["thing", "task", "event", "expense", "person", "rhythm", "note", "journey", "document"];

  // src/application/reading/reading.ts
  function settle(reading, candidates, picked) {
    if (reading.as !== "act") return reading;
    if (!candidates?.length) return reading.otherwise ? { as: "keep", intent: reading.otherwise } : { as: "nothing" };
    const chosen = candidates.length === 1 ? candidates[0] : picked !== void 0 ? candidates[picked] : void 0;
    return { as: "act", act: reading.act, candidates, ...chosen ? { chosen } : {} };
  }

  // src/application/reading/kinds.ts
  var anyOf = (phrases) => [...phrases].sort((a, b) => b.length - a.length).map((phrase) => phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+")).join("|");
  var TASK_LEAD = new RegExp(String.raw`^(?:${anyOf(TASK_LEADS)})\b:?\s*`, "i");
  function moneyOf(raw, spent = false) {
    return findMoney(raw, (rest) => spent || Boolean(spendingCategoryOf(rest) && !guessItemCategory(rest)));
  }
  function asThing(raw) {
    const thing2 = thingFrom(raw);
    if (!thing2) return { kind: "thing", text: sentence(raw) };
    const { name, ...rest } = thing2;
    return { kind: "thing", text: name, ...rest };
  }
  function asThings(line) {
    const text = line.items.map((item) => item.name).join(", ");
    return { kind: "thing", text, items: line.items, ...line.group ? { group: line.group } : {} };
  }
  function asExpense(amount, text, day) {
    const note = sentence(text);
    const category = spendingCategoryOf(note);
    return { kind: "expense", text: note, amount, ...category ? { category } : {}, ...day ? { when: day } : {} };
  }
  function asSpending(money2, context) {
    const found = findWhen(money2.rest, context);
    return found?.dayFrom ? spentOn(money2.amount, found.rest || money2.rest, found, context) : asExpense(money2.amount, money2.rest);
  }
  function spentOn(amount, words2, found, context) {
    const day = dayGone(found, context);
    return day ? asExpense(amount, words2, day) : { kind: "expense", planned: true, text: sentence(words2), amount, when: found.date };
  }
  function withWhen(kind, text, context, options = {}) {
    const { found, until: until2 } = kind === "event" ? findWhenAndUntil(text, context, options) : { found: findWhen(text, context, options), until: void 0 };
    const title = (words2) => sentence(kind === "task" ? words2.replace(TASK_LEAD, "") : words2);
    if (!found) return { kind, text: title(text) };
    const hour = kind === "task" && !found.hasTime ? 0 : found.hour;
    return onOtherDay({
      kind,
      text: title(found.rest || text),
      when: `${found.date}T${pad(hour)}:${pad(found.minute)}`,
      hasTime: found.hasTime,
      ...until2 ? { until: until2 } : {}
    }, found);
  }
  function onOtherDay(intent, day) {
    if (!day?.otherDate || !day.date || !intent.when) return intent;
    const shift = Temporal.dayDistance(day.date, day.otherDate);
    return orElse(intent, {
      ...intent,
      when: `${day.otherDate}${intent.when.slice(10)}`,
      ...intent.until ? { until: Temporal.addDays(intent.until, shift) } : {}
    });
  }
  function orElse(guess, other) {
    const { alternative, ...reading } = other;
    return { ...guess, alternative: reading };
  }
  function captureAs(input, kind, context) {
    const text = tidy(input);
    switch (kind) {
      case "thing": {
        const line = parseThingsLine(text);
        return line ? asThings(line) : asThing(text);
      }
      case "note":
        return { kind, text: sentence(text) };
      case "rhythm":
        return asCheckIn(text, context) ?? asHabit(text) ?? asHope(text) ?? { kind, text: sentence(text) };
      case "person":
        return asVisit(text, context) ?? asPerson(text, context) ?? asPersonLoosely(text, context);
      case "journey":
        return asJourney(NEW_JOURNEY.exec(text)?.[1] ?? text, context);
      case "document":
        return asDocument(text);
      // Chosen as a plan or to-do by hand, a bare number at the end is its hour: "coffee 4".
      case "task":
        return withWhen("task", text, context, { trailingHour: true });
      case "event":
        return withWhen("event", text, context, { trailingHour: true });
      case "expense": {
        const money2 = moneyOf(text) ?? anyAmount(text);
        return money2 ? asSpending({ ...money2, rest: money2.rest || text }, context) : { kind, text: sentence(text) };
      }
    }
  }
  var HOPE = new RegExp(String.raw`^(?:i\s*|i['’]?m\s+|i\s+am\s+)?(?:${anyOf(HOPING)})\s+(?:to|of)\s+(.+)$`, "i");
  var HABIT_TRAILING = new RegExp(String.raw`\s*(?:,\s*)?(${anyOf([...DAILY, ...WEEKLY])})\s*$`, "i");
  var HABIT_LEADING = new RegExp(String.raw`^(${anyOf([...DAILY, ...WEEKLY].filter((cadence) => /^(?:every|each) \S+$/.test(cadence)))})\s*[:,-]?\s+(.+)$`, "i");
  var cadenceOf = (said) => WEEKLY.includes(said.toLowerCase().replace(/\s+/g, " ")) ? "weekly" : "daily";
  function habitParts(text) {
    const leading = HABIT_LEADING.exec(text);
    if (leading?.[1] && leading[2]) return { title: tidy(leading[2]), cadence: cadenceOf(leading[1]) };
    const trailing = HABIT_TRAILING.exec(text);
    if (trailing?.[1] && trailing.index > 0) return { title: tidy(text.slice(0, trailing.index)), cadence: cadenceOf(trailing[1]) };
    return void 0;
  }
  function asHabit(text) {
    const parts2 = habitParts(text);
    return parts2 ? { kind: "rhythm", text: sentence(parts2.title), cadence: parts2.cadence } : void 0;
  }
  function asHope(text) {
    const hope = HOPE.exec(text);
    return hope?.[1] ? { kind: "rhythm", text: sentence(hope[1]) } : void 0;
  }
  var MET = new RegExp(String.raw`^(?:${anyOf(MET_PHRASES)})\s+(.+)$`, "i");
  var EXPECT = new RegExp(String.raw`^(${anyOf(MEET_PHRASES)}|(?:${anyOf(DONE_WITH)})\s+with)\s+(.+)$`, "i");
  var NOT_A_NAME = new RegExp(String.raw`^(?:${anyOf(NOT_NAMES)})\b`, "i");
  var NAME_END = new RegExp(String.raw`\s+(?:${anyOf(NAME_ENDS)})\s+|\s[-–—]\s|,\s*(?![A-Z][a-z]*\s*(?:,|and\b|$))|:\s*`);
  function splitNames(text) {
    const end = NAME_END.exec(text);
    const head = end ? text.slice(0, end.index) : text;
    const rest = end ? text.slice(end.index + end[0].length) : "";
    const names = head.split(/\s*(?:,|&|\band\b)\s*/i).map((name) => tidy(name)).filter(Boolean).map((name) => name.split(/\s+/).map((word) => word.charAt(0).toLocaleUpperCase() + word.slice(1)).join(" "));
    return { names, rest: tidy(rest), joiner: end ? end[0].trim().toLowerCase() : "" };
  }
  function asPerson(text, context) {
    const met = MET.exec(text);
    if (met?.[1] && !NOT_A_NAME.test(met[1])) {
      const found = findWhen(met[1], context, { words: text });
      const day = found ? dayGone(found, context) : void 0;
      const { names, rest, joiner } = splitNames(found?.rest || met[1]);
      if (!names.length || names.some((name) => name.split(" ").length > 4 || /\d/.test(name))) return void 0;
      return {
        kind: "person",
        text: names.join(", "),
        names,
        ...rest && joiner === "at" ? { place: rest } : rest ? { detail: rest } : {},
        ...found && day && (found.dayFrom || found.hasTime) ? { when: `${day}T${pad(found.hour)}:${pad(found.minute)}`, hasTime: found.hasTime } : {}
      };
    }
    const expect = EXPECT.exec(text);
    if (expect?.[1] && expect[2]) {
      const { found, until: until2 } = findWhenAndUntil(expect[2], context, { trailingHour: true, words: text });
      const body = found?.rest ?? expect[2];
      if (NOT_A_NAME.test(body)) return void 0;
      const { names, rest, joiner } = splitNames(body);
      if (!names.length || names.some((name) => name.split(" ").length > 3 || /\d/.test(name))) return void 0;
      const verb = expect[1].toLowerCase() === "meeting" ? "meet" : expect[1].toLowerCase() === "stay with" ? "staying with" : expect[1].toLowerCase();
      return onOtherDay({
        kind: "person",
        expected: true,
        text: names.join(", "),
        names,
        planTitle: sentence(`${verb} ${names.join(" and ")}`),
        ...rest && joiner === "at" ? { place: rest } : rest ? { detail: rest } : {},
        ...found ? { when: `${found.date}T${found.hasTime ? `${pad(found.hour)}:${pad(found.minute)}` : "00:00"}`, hasTime: found.hasTime } : {},
        ...until2 ? { until: until2 } : {}
      }, found);
    }
    return void 0;
  }
  function personIn(text, context) {
    return asPerson(tidy(text), context);
  }
  function asPersonLoosely(text, context) {
    const { found, until: until2 } = findWhenAndUntil(text, context, { trailingHour: true });
    if (found) {
      const { names, rest, joiner } = splitNames(found.rest || text);
      const list = names.length ? names : [sentence(found.rest || text)];
      return onOtherDay({
        kind: "person",
        expected: true,
        text: list.join(", "),
        names: list,
        planTitle: sentence(`meet ${list.join(" and ")}`),
        ...rest && joiner === "at" ? { place: rest } : {},
        when: `${found.date}T${found.hasTime ? `${pad(found.hour)}:${pad(found.minute)}` : "00:00"}`,
        hasTime: found.hasTime,
        ...until2 ? { until: until2 } : {}
      }, found);
    }
    const { name, detail } = splitDetail(text);
    return { kind: "person", text: sentence(name), names: [sentence(name)], ...detail ? { detail } : {} };
  }
  function splitDetail(text) {
    const match = /^(.+?)\s*(?:\s[-–—]\s|:|,)\s*(.+)$/.exec(text.trim());
    return match?.[1] && match[2] ? { name: match[1].trim(), detail: match[2].trim() } : { name: text.trim() };
  }
  function parseHabit(text) {
    const title = text.trim();
    return habitParts(title) ?? { title, cadence: "flexible" };
  }
  function guessDocumentKind(text) {
    if (/\bpassport\b/i.test(text)) return "passport";
    if (/\b(?:ticket|boarding pass|e-?ticket|pnr)\b/i.test(text)) return "ticket";
    if (/\b(?:booking|reservation|voucher|confirmation)\b/i.test(text)) return "booking";
    if (/\binsurance\b/i.test(text)) return "insurance";
    if (/\b(?:permit|visa|licen[cs]e)\b/i.test(text)) return "permit";
    return "other";
  }
  var NEW_JOURNEY = new RegExp(String.raw`^(?:${anyOf(JOURNEY_STARTS)})\s+(?:${anyOf(JOURNEY_NAMES)})\b\s*[:\-]?\s*(.*)$`, "i");
  var JOURNEY_WORD = new RegExp(String.raw`\b(?:${anyOf(JOURNEY_NAMES)})\b`, "i");
  var PLANNING_FIRST = new RegExp(String.raw`^(?:(?:${anyOf(JOURNEY_PLANNING)})\s+)?(?:(?:a|an|our|my|the)\s+)?(?:new\s+)?`, "i");
  function journeyName(words2) {
    const said = tidy(words2);
    const at = JOURNEY_WORD.exec(said);
    if (!at) return said.replace(/^(?:to|for)\s+/i, "");
    const after = tidy(said.slice(at.index + at[0].length));
    const before = tidy(said.slice(0, at.index).replace(PLANNING_FIRST, ""));
    const destination2 = /^(?:to|for|in)\s+(.+)$/i.exec(after)?.[1];
    return tidy(destination2 ?? (before || after));
  }
  function asJourney(words2, context) {
    const { found, until: until2 } = findWhenAndUntil(words2, context);
    const name = sentence(journeyName(found?.rest ?? words2));
    return { kind: "journey", text: name || "New journey", ...found ? { when: found.date, until: until2 ?? found.date } : {} };
  }
  var DOCUMENT_WORD = new RegExp(String.raw`\b(?:${[...DOCUMENT_WORDS].sort((a, b) => b.length - a.length).join("|")})\b`, "i");
  var DOCUMENT_MARKER = new RegExp(String.raw`(?:\b(?:${anyOf(DOCUMENT_MARKERS)})\b|#)`, "i");
  var REFERENCE2 = /\b(?=[A-Z0-9-]*\d)[A-Z0-9][A-Z0-9-]{4,}\b/gi;
  var EXPIRES = new RegExp(String.raw`\b(?:${anyOf(EXPIRY_WORDS)})\.?\s*(?:on\s+|in\s+)?(.+)$`, "i");
  var DOCUMENT_TITLES = { passport: "Passport", ticket: "Ticket", booking: "Booking", insurance: "Insurance", permit: "Permit", other: "Document" };
  function referenceIn(text) {
    const grouped = /\b\d{4}(?:[ -]\d{4}){2,3}\b/.exec(text)?.[0];
    if (grouped) return grouped;
    return [...text.matchAll(REFERENCE2)].map((match) => match[0]).find((token2) => !/^\d{1,2}-\d{1,2}$/.test(token2) && !/^\d{4}$/.test(token2));
  }
  function asDocument(text) {
    const body = tidy(text.replace(/^(?:document|doc)\s*[:\-]\s*/i, ""));
    const expiry = EXPIRES.exec(body);
    const before = expiry ? tidy(body.slice(0, expiry.index)) : body;
    const reference = referenceIn(before);
    const documentKind = guessDocumentKind(body);
    const words2 = tidy((reference ? before.replace(reference, " ") : before).replace(/(?:\b(?:no\.?|number|ref(?:erence)?|code|pnr)\b|#)\s*[:\-]?/gi, " "));
    return {
      kind: "document",
      text: sentence(words2) || DOCUMENT_TITLES[documentKind],
      documentKind,
      ...reference ? { reference: reference.toUpperCase() } : {},
      ...expiry?.[1] ? { expires: tidy(expiry[1]) } : {}
    };
  }
  var KEPT = new RegExp(String.raw`^(?:${anyOf(KEPT_WORDS)}|✓|✔)\s*[:\-]?\s*(.+)$|^(.+?)\s*(?:${anyOf(KEPT_AFTER)}|✓|✔)$`, "i");
  function pastOf(said, title) {
    const [typed = "", ...rest] = said.split(" ");
    const [word = "", ...others] = title.split(" ");
    if (rest.join(" ") !== others.join(" ") || word.length < 2) return false;
    return typed === `${word}ed` || typed === `${word}d` || typed === `${word}${word.slice(-1)}ed` || word.endsWith("y") && typed === `${word.slice(0, -1)}ied`;
  }
  function asCheckIn(text, context) {
    if (!context.habits?.length) return void 0;
    const found = findWhen(text, context);
    const words2 = found?.dayFrom ? found.rest : text;
    const kept2 = KEPT.exec(words2);
    const said = tidy(kept2?.[1] ?? kept2?.[2] ?? words2).toLowerCase().replace(/^(?:my|the|some)\s+/, "");
    const habit = context.habits.find((title) => {
      const name = title.toLowerCase();
      const same2 = said === name || said.startsWith(`${name} `) || name.startsWith(`${said} `);
      return kept2 ? same2 : pastOf(said, name);
    });
    if (!habit) return void 0;
    const day = found?.dayFrom ? dayGone(found, context) : void 0;
    return { kind: "rhythm", checkIn: true, text: habit, ...day ? { when: day } : {} };
  }
  var VISITED = new RegExp(String.raw`^(?:${anyOf(VISIT_PHRASES)})\s+(.+)$`, "i");
  function asVisit(text, context) {
    const visited = VISITED.exec(text);
    if (!visited?.[1]) return void 0;
    const found = findWhen(visited[1], context);
    const day = found?.dayFrom ? dayGone(found, context) : void 0;
    const place = sentence(found?.dayFrom ? found.rest : visited[1]);
    if (!place) return void 0;
    return { kind: "person", visited: true, text: place, place, ...day ? { when: `${day}T12:00` } : {} };
  }
  var BUDGET = new RegExp(String.raw`^(?:(?:${anyOf(BUDGET_OWNERS)})\s+)?(?:${anyOf(BUDGET_WORDS)})(?:\s+is|\s+of)?\s*[:\-]?\s*(.+)$|^(.+?)\s+(?:${anyOf(BUDGET_WORDS)})$`, "i");
  var BUDGET_AMOUNT = new RegExp(String.raw`^(?:${CURRENCY_SIGNS}|${CURRENCY_NAMES})?\s*(\d[\d,]*(?:\.\d+)?)\s*(k)?\s*(?:₹|${CURRENCY_NAMES})?$`, "i");
  function asBudget(text) {
    const budget = BUDGET.exec(text);
    const amount = BUDGET_AMOUNT.exec(tidy(budget?.[1] ?? budget?.[2] ?? ""));
    if (!amount?.[1]) return void 0;
    const value = parseAmount(amount[1]) * (amount[2] ? 1e3 : 1);
    return value > 0 ? { kind: "expense", budget: true, text: "Budget", amount: value } : void 0;
  }

  // src/application/reading/explicit.ts
  var escaped = (phrase) => phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  var longestFirst = (phrases) => [...phrases].sort((a, b) => b.length - a.length).map(escaped).join("|");
  var PREFIX = new RegExp(String.raw`^(${longestFirst(Object.keys(KIND_NAMES))})\s*[:\-]\s*`, "i");
  var MARKED = new RegExp(String.raw`^\s*(${longestFirst(Object.keys(MARKERS))})\b[\s,.:;-]+(\S.*)$`, "i");
  function prefixed(text) {
    const prefix = PREFIX.exec(text);
    const kind = prefix ? KIND_NAMES[prefix[1]?.toLowerCase() ?? ""] : void 0;
    return prefix && kind ? { kind, rest: tidy(text.slice(prefix[0].length)) } : void 0;
  }
  function marked(text) {
    const match = MARKED.exec(text);
    const kind = match?.[1] ? MARKERS[match[1].toLowerCase()] : void 0;
    return kind && match?.[2] ? { kind, rest: match[2] } : void 0;
  }
  function asPrefixed({ kind, rest }, context) {
    if (!rest) return void 0;
    return kind === "goal" ? { kind: "rhythm", text: sentence(rest) } : captureAs(rest, kind, context);
  }
  function inOwnWords(text, context) {
    const journey = NEW_JOURNEY.exec(text);
    if (journey) return asJourney(journey[1] ?? "", context);
    if (DOCUMENT_WORD.test(text) && referenceIn(text) && DOCUMENT_MARKER.test(text)) return asDocument(text);
    return asCheckIn(text, context) ?? asVisit(text, context) ?? asBudget(text);
  }
  var REMIND = /\s*[,;]?\s*(?:and\s+)?remind me(?:\s+(\d{1,3}|an?|one|half an?)\s*(minutes?|mins?|m|hours?|hrs?|h))?(?:\s+(?:before|earlier|ahead))?\s*$/i;
  function reminderIn(text) {
    const match = REMIND.exec(text);
    if (!match || match.index === 0) return void 0;
    const count = !match[1] || !match[2] ? void 0 : /^half/i.test(match[1]) ? 0.5 : COUNTS[match[1].toLowerCase()] ?? Number(match[1]);
    return { head: text.slice(0, match.index), minutes: count === void 0 ? 30 : Math.round(count * (/^h/i.test(match[2] ?? "") ? 60 : 1)) };
  }
  function remindable(intent) {
    return Boolean(intent?.hasTime && (intent.kind === "event" || intent.kind === "person" && intent.expected));
  }
  function newKindOffer(read, text, context) {
    if (read.kind !== "document" && DOCUMENT_WORD.test(text) && referenceIn(text)) return asDocument(text);
    if (context.noJourney && read.kind === "event" && read.until && read.when) return { kind: "journey", text: read.text, when: read.when.slice(0, 10), until: read.until };
    return void 0;
  }
  function withNewKinds(read, text, context) {
    if (read.alternative) return read;
    const offer = newKindOffer(read, text, context);
    return offer ? orElse(read, offer) : read;
  }

  // src/application/reading/corrections.ts
  var DAYS = /* @__PURE__ */ new Set([...DAY_WORDS, ...WEEKDAYS, ...SHORT_WEEKDAYS, ...MONTHS, ...SHORT_MONTHS]);
  var isKind = (kind) => CAPTURE_KINDS.includes(kind);
  function lineShape(text) {
    return text.toLowerCase().replace(/[’]/g, "'").split(/[^\p{L}\p{N}'₹$€£¥]+/u).filter(Boolean).map((word) => /\d/.test(word) ? "#" : DAYS.has(word) ? "@" : word).join(" ");
  }
  function rememberCorrections(corrections) {
    const remembered4 = /* @__PURE__ */ new Map();
    for (const { text, kind } of corrections) if (isKind(kind)) remembered4.set(lineShape(text), kind);
    return remembered4;
  }

  // src/application/reading/ask.ts
  var GO = /^(?:open|go to|goto|go|show me|show|take me to|jump to|switch to)\s+(?:the\s+|my\s+)?(.+)$/i;
  var ON = /\b(?:on|for)\s+(?:the\s+|my\s+)?([a-z][a-z &'-]*?)\s*$/i;
  var NOISE = new RegExp(String.raw`\b(?:${ASKED_NOISE.join("|")})\b`, "gi");
  var normalize = (text) => text.toLowerCase().replace(/[’]/g, "'").replace(/[?!.]+$/, "").replace(/\s+/g, " ").trim();
  var escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  var wordsOf2 = (text) => text.split(/\s+/).map((word) => word.replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, "")).filter(Boolean);
  function opensAsQuestion(text) {
    const [first = ""] = wordsOf2(normalize(text));
    return grammarOf(first).includes("question") || rolesOf(first).includes("ask") || /\?\s*$/.test(text);
  }
  function jumpIn(input, context) {
    const go = GO.exec(normalize(input));
    return go?.[1] ? destination(go[1], context) : void 0;
  }
  function askedIn(input, context) {
    const { tripId, words: words2 } = journeyIn(normalize(input), context);
    const about = tripId ? { tripId } : {};
    const said = ` ${wordsOf2(words2).join(" ")} `;
    const has = (phrase) => said.includes(` ${phrase} `);
    const day = dayIn(words2, context);
    for (const [topic, phrases] of ASKED_ABOUT) {
      if (!phrases.some(has)) continue;
      if (topic === "meeting" && !/^(?:who|who's|am i|are we)\b/.test(words2)) continue;
      if (topic === "next" && day) continue;
      return topic === "spent" ? { ...spentAsk(words2, context), ...about } : { kind: topic, ...about };
    }
    const rest = day ? wordsOf2(day.rest) : void 0;
    return day && rest?.every((word) => grammarOf(word).length > 0 || ASKED_OF_A_DAY.includes(word)) ? { kind: "day", date: day.date, ...about } : void 0;
  }
  function spentAsk(text, context) {
    const plain2 = text.replace(NOISE, " ").replace(/\s+/g, " ").trim();
    const day = dayIn(plain2, context);
    const words2 = day?.rest ?? plain2;
    const on = ON.exec(words2)?.[1]?.trim();
    return { kind: "spent", ...on ? { on } : {}, ...day ? { day: day.date } : {} };
  }
  function journeyIn(text, context) {
    for (const journey of [...context.journeys].sort((a, b) => b.name.length - a.name.length)) {
      const name = normalize(journey.name);
      if (!name) continue;
      const named = new RegExp(String.raw`\s+(?:in|on|for|during|at)\s+(?:the\s+|my\s+)?${escape(name)}(?:\s+(?:trip|journey))?(?=\s|$)`, "i").exec(text);
      if (named) return { tripId: journey.id, words: `${text.slice(0, named.index)}${text.slice(named.index + named[0].length)}`.trim() };
    }
    return { words: text };
  }
  function destination(words2, context) {
    const part = APP_PARTS[words2];
    if (part === "company" && !context.inJourney && (words2 === "people" || words2 === "company")) return { kind: "go", place: "people" };
    if (part) return { kind: "go", part };
    const place = APP_PLACES[words2];
    if (place) return { kind: "go", place };
    for (const journey of [...context.journeys].sort((a, b) => b.name.length - a.name.length)) {
      const name = normalize(journey.name);
      if (!name || !(words2 === name || words2.startsWith(`${name} `) || words2.startsWith(`${name}'s `))) continue;
      const rest = words2.slice(name.length).replace(/^'s/, "").trim();
      if (!rest) return { kind: "go", tripId: journey.id };
      const named = APP_PARTS[rest];
      if (named) return { kind: "go", tripId: journey.id, part: named };
    }
    const partial = context.journeys.find((journey) => normalize(journey.name).startsWith(words2));
    return partial ? { kind: "go", tripId: partial.id } : void 0;
  }

  // src/application/reading/act.ts
  var AMOUNT2 = String.raw`(?:${CURRENCY_SIGNS}|${CURRENCY_NAMES})?\s*(\d[\d,]*(?:\.\d{1,2})?)\s*(k)?\s*(?:₹|${CURRENCY_NAMES})?`;
  var VERBS2 = [
    ["pack", /^packed\s+(.+)$|^(.+?)\s+(?:is\s+|are\s+)?packed$/i],
    ["unpack", /^unpack(?:ed)?\s+(.+)$|^(.+?)\s+(?:is\s+|are\s+)?unpacked$/i],
    ["remove", /^(?:remove|delete|take off)\s+(.+?)(?:\s+from\s+(?:the\s+|my\s+)?(?:list|things|plans|money|bag))?$/i],
    ["rename", /^rename\s+(.+?)\s+(?:to|as)\s+(.+)$/i],
    ["quantity", /^(?:make|set)\s+(.+?)\s+(?:to\s+)?(\d{1,3})$|^(\d{1,3})\s+(.+?),?\s+not\s+\d{1,3}$/i],
    ["move", /^(?:move|shift|push)\s+(.+?)\s+to\s+(.+)$/i],
    ["amount", new RegExp(String.raw`^(.+?)\s+(?:was|cost|costs|is|came to)\s+(?:actually\s+|only\s+)?${AMOUNT2}(?:,?\s*not\s+.+)?$|^change\s+(.+?)\s+to\s+${AMOUNT2}$`, "i")],
    ["done", /^(?:done|did|finished|completed)\s*[:\-]?\s+(.+)$|^(.+?)\s+(?:is\s+)?(?:done|finished|completed)$/i],
    ["cancel", /^(?:cancel|call off|scrap)\s+(.+)$|^(.+?)\s+(?:is\s+)?(?:cancelled|canceled|off)$/i],
    ["met", /^met\s+(.+)$/i],
    ["paid", new RegExp(String.raw`^paid\s+(?:for\s+)?(.+?)(?:\s+${AMOUNT2})?$|^(.+?)\s+(?:is\s+)?paid$`, "i")]
  ];
  var AFTER_NAMES = /\s+(?:at|in|near|from|by|for|on|over|yesterday|today|tonight|this|last)\b.*$|\s[-–—]\s.*$|,.*$/i;
  var clean = (words2) => words2.toLowerCase().replace(/[’]/g, "'").replace(/^(?:the|my|our|a|an)\s+/, "").replace(/\s+/g, " ").trim();
  var amountOf = (digits, thousands) => digits ? Number(digits.replace(/,/g, "")) * (thousands ? 1e3 : 1) : void 0;
  function parseAct(input, context) {
    const text = input.trim().replace(/[.!]+$/, "");
    if (opensAsQuestion(text)) return void 0;
    for (const [verb, pattern] of VERBS2) {
      const match = pattern.exec(text);
      if (!match) continue;
      const act = actFrom(verb, match, context);
      if (act && act.target) return act;
    }
    return void 0;
  }
  function actFrom(verb, match, context) {
    switch (verb) {
      case "rename":
        return match[1] && match[2] ? { verb, target: clean(match[1]), to: match[2].trim() } : void 0;
      case "quantity": {
        const target = match[1] ?? match[4];
        const count = Number(match[2] ?? match[3]);
        return target && count > 0 ? { verb, target: clean(target), amount: count } : void 0;
      }
      case "move": {
        if (!match[1] || !match[2]) return void 0;
        const when2 = whenIn(match[2], context);
        if (when2 && !when2.rest && (when2.date || when2.hour !== void 0)) {
          return { verb, target: clean(match[1]), when: { ...when2.date ? { date: when2.date } : {}, ...when2.hour !== void 0 ? { hour: when2.hour, minute: when2.minute ?? 0 } : {} } };
        }
        return { verb, target: clean(match[1]), to: match[2].trim() };
      }
      case "amount": {
        const target = match[1] ?? match[4];
        const amount = amountOf(match[2] ?? match[5], match[3] ?? match[6]);
        return target && amount ? { verb, target: clean(target), amount } : void 0;
      }
      case "paid": {
        const target = match[1] ?? match[4];
        const amount = amountOf(match[2], match[3]);
        return target ? { verb, target: clean(target), ...amount ? { amount } : {} } : void 0;
      }
      case "met":
        return match[1] ? { verb, target: clean(match[1].replace(AFTER_NAMES, "")) } : void 0;
      default: {
        const target = match[1] ?? match[2];
        return target ? { verb, target: clean(target) } : void 0;
      }
    }
  }
  var MOST_CANDIDATES = 4;
  var KINDS = {
    pack: ["thing"],
    unpack: ["thing"],
    rename: ["thing"],
    quantity: ["thing"],
    move: ["thing", "plan", "task"],
    amount: ["expense", "payable"],
    done: ["task", "prep", "plan"],
    cancel: ["plan", "task", "prep"],
    met: ["person"],
    paid: ["payable"],
    remove: ["thing", "expense", "payable", "plan", "task", "prep"]
  };
  function chooseTargets(hits) {
    const top = hits.slice(0, 12);
    const [first] = top;
    if (!first) return { ids: [] };
    const chances = hitChances(top, DECISION.temperature);
    if (uncertainty(chances, MOST_CANDIDATES) < DECISION.pickBits) return { ids: [first.record.id], level: first.level };
    const best = chances[0] ?? 1;
    return { ids: top.filter((_, index) => (chances[index] ?? 0) >= best / 5).slice(0, MOST_CANDIDATES).map((hit) => hit.record.id), level: first.level };
  }
  function actTargets(act, index) {
    const kinds = act.verb === "move" ? act.when ? ["plan", "task"] : ["thing"] : KINDS[act.verb];
    return chooseTargets(index.find([act.target], kinds));
  }
  function doneByItsVerb(text, index) {
    const words2 = text.toLowerCase().split(/[^\p{L}\p{N}'’]+/u).filter(Boolean);
    for (const [at, word] of words2.entries()) {
      if (!formsOf(word).includes("past")) continue;
      const bases = baseOf(word);
      if (!bases.length) continue;
      const rest = contentWords(words2.filter((_, other) => other !== at).join(" "));
      if (!rest.length) continue;
      const hits = index.find(rest, ["task", "prep"]).filter((hit) => bases.includes(stem(hit.record.name.split(/\s+/)[0] ?? "")));
      const targets = chooseTargets(hits);
      const first = hits[0];
      if (first && targets.ids.length) return { act: { verb: "done", target: first.record.name.toLowerCase() }, targets };
    }
    return void 0;
  }

  // src/application/reading/details.ts
  var isWord = (piece2) => piece2.value.kind === "word";
  var roles = (piece2) => piece2.value.kind === "word" ? piece2.value.grammar ?? [] : [];
  var empty = (piece2) => roles(piece2).length > 0 && roles(piece2).every((role) => role === "filler");
  var cueRole = (piece2) => piece2.value.kind === "cue" ? piece2.value.role : void 0;
  var says = (piece2, roles2) => roles2.includes(cueRole(piece2)) || piece2.value.kind === "word" && rolesOf(piece2.value.word).some((role) => roles2.includes(role));
  function wordsOf3(lattice, pieces) {
    let text = "";
    let last;
    for (const piece2 of pieces) {
      for (let at = piece2.from; at < piece2.to; at += 1) {
        const token2 = lattice.tokens[at];
        if (!token2) continue;
        const previous = lattice.tokens[at - 1];
        const between = last === void 0 ? "" : last === at ? token2.glued ? " " : lattice.text.slice(previous?.end ?? token2.start, token2.start) : " ";
        if (piece2.value.kind === "word" && piece2.value.joined === "spaced") {
          if (at === piece2.from) text += between + piece2.value.word;
        } else text += between + token2.text;
        last = at + 1;
      }
    }
    return text;
  }
  function titled(text) {
    const trimmed = withoutLeading(tidy(text), (word) => fills(word) || /^(?:and|then),?$/i.test(word)).replace(/\s+(?:at|on|by|around|for|from|in|till|until|to|of)$/i, "");
    return sentence(trimmed);
  }
  function momentOf(pieces, context) {
    let moment2;
    let hourFromDay = false;
    for (const piece2 of pieces) {
      const value = piece2.value;
      if (value.kind === "span") moment2 = { ...moment2, minute: moment2?.minute ?? 0, date: moment2?.date ?? value.date, until: value.until };
      if (value.kind !== "when") continue;
      moment2 ?? (moment2 = { minute: 0 });
      if (value.date && !moment2.date) {
        moment2.date = value.date;
        if (value.dayFrom) moment2.dayFrom = value.dayFrom;
        if (value.otherDate) moment2.otherDate = value.otherDate;
      }
      if (value.hour !== void 0 && (moment2.hour === void 0 || hourFromDay && !value.date)) {
        moment2.hour = value.hour;
        moment2.minute = value.minute ?? 0;
        hourFromDay = Boolean(value.date);
      }
    }
    if (!moment2) return void 0;
    if (!moment2.date && moment2.hour !== void 0) moment2.date = nextClock(moment2.hour, moment2.minute, context);
    return moment2.date ? moment2 : void 0;
  }
  function otherHalf(intent, text, context) {
    if (!intent.when || intent.hasTime === false || intent.alternative || intent.when.length < 16) return intent;
    const hour = Number(intent.when.slice(11, 13));
    const said = hour % 12;
    if (said < 5 || said > 7) return intent;
    if (/\b(?:am|pm|a\.m|p\.m|o'?clock|noon|midnight)\b|\d\s*[ap]\.?m\b|\b(?:1[3-9]|2[0-3]|0\d)[:.]?\d\d\b/i.test(text)) return intent;
    if (onTheClock(said, text) !== (said >= 7 ? said : said + 12)) return intent;
    const other = (hour + 12) % 24;
    const date = intent.when.slice(0, 10);
    const minute = Number(intent.when.slice(14, 16));
    const day = nextClock(hour, minute, context) === date ? nextClock(other, minute, context) : date;
    return { ...intent, alternative: { ...intent, when: `${day}T${String(other).padStart(2, "0")}${intent.when.slice(13)}` } };
  }
  var timed = (kind, moment2) => {
    const hasTime = moment2.hour !== void 0;
    const clock2 = hasTime ? `${pad(moment2.hour ?? 0)}:${pad(moment2.minute)}` : kind === "task" ? "00:00" : "12:00";
    return { when: `${moment2.date}T${clock2}`, hasTime, ...moment2.until ? { until: moment2.until } : {} };
  };
  var isDay = (piece2) => piece2.value.kind === "when" || piece2.value.kind === "span";
  var mealWord = (lattice, piece2) => piece2.value.kind === "when" && piece2.value.meal ? [{ from: piece2.from, to: piece2.from + 1, value: { kind: "word", word: lattice.tokens[piece2.from]?.lower ?? "" }, features: [], cost: 0 }] : [];
  function eventOrTask(kind, text, path, lattice, context) {
    const before = path.frame.name === "before";
    let pieces = path.pieces.flatMap((piece2) => isDay(piece2) ? mealWord(lattice, piece2) : [piece2]);
    if (kind === "task") {
      const lead = pieces.findIndex((piece2) => path.frame.lead?.(piece2));
      if (lead >= 0) pieces = pieces.slice(lead);
      pieces = pieces.filter((piece2) => !["task", "remind", "before"].includes(cueRole(piece2) ?? ""));
    }
    const moment2 = momentOf(path.pieces, context);
    const title = titled(wordsOf3(lattice, pieces.filter((piece2) => !empty(piece2)))) || sentence(text);
    const intent = { kind, text: title, ...moment2 ? timed(kind, moment2) : {}, ...before ? { beforeTrip: true } : {} };
    return onOtherDay(intent, moment2);
  }
  function expense(text, path, lattice, context) {
    const amount = path.pieces.find((piece2) => piece2.value.kind === "amount");
    const moment2 = momentOf(path.pieces, context);
    const words2 = path.pieces.filter((piece2) => !isDay(piece2) && piece2 !== amount && !says(piece2, ["spent", "pay", "bought"]) && !empty(piece2));
    const title = titled(wordsOf3(lattice, words2).replace(/^(?:on|for|the|a|an|some)\s+/i, "").replace(/^(?:the|a|an|some)\s+/i, "")) || sentence(text);
    const owed = path.frame.name === "pay" || path.pieces.some((piece2) => cueRole(piece2) === "pay");
    const day = moment2 && !owed ? dayGone(moment2, context) : void 0;
    const planned = owed || Boolean(moment2 && !day);
    const value = amount?.value.kind === "amount" ? amount.value.amount : void 0;
    if (path.pieces.some((piece2) => cueRole(piece2) === "budget") && value !== void 0) return { kind: "expense", budget: true, text: "Budget", amount: value };
    if (planned) return { kind: "expense", planned: true, text: title, ...value !== void 0 ? { amount: value } : {}, ...moment2?.date ? { when: moment2.date } : {} };
    const category = spendingCategoryOf(title) ?? groupByMeaning(title, context.meaning);
    return { kind: "expense", text: title, ...value !== void 0 ? { amount: value } : {}, ...category ? { category } : {}, ...day ? { when: day } : {} };
  }
  function groupByMeaning(title, meaning) {
    if (!meaning) return void 0;
    const groups = SPENDING.filter(([group]) => group !== "Other");
    for (const word of title.toLowerCase().split(/[^\p{L}]+/u).filter((each) => each && contentWords(each).length).reverse()) {
      const group = meaning.groupOf(word, groups);
      if (group) return group;
    }
    return void 0;
  }
  var meeting = (piece2) => cueRole(piece2) === "met" || cueRole(piece2) === "meet" || piece2.value.kind === "word" && piece2.value.word === "with";
  function contactOf(path, lattice) {
    const said = path.pieces.filter((piece2) => piece2.value.kind === "contact").map((piece2) => wordsOf3(lattice, [piece2]).trim());
    const email = said.find((words2) => words2.includes("@"));
    const phone = said.find((words2) => !words2.includes("@"));
    return { ...phone ? { phone } : {}, ...email ? { email } : {} };
  }
  function withoutContact(text, { phone, email }) {
    return tidy([phone, email].reduce((line, said) => said ? line.replace(said, " ").replace(/\+\d{1,3}\s*$/, " ") : line, text));
  }
  function person(text, path, lattice, context) {
    const contact = contactOf(path, lattice);
    const said = personIn(withoutContact(text, contact), context);
    if (said) return { ...said, ...contact };
    const names = path.pieces.filter((piece2) => piece2.value.kind === "name");
    if (!names.length) return captureAs(text, "person", context);
    const list = names.map((piece2) => piece2.value.kind === "name" ? piece2.value.name : "");
    if ((contact.phone || contact.email) && !path.pieces.some((piece2) => meeting(piece2))) {
      const said2 = path.pieces.filter((piece2) => piece2.value.kind === "word" && !piece2.value.grammar?.length && !CONTACT_WORDS.includes(piece2.value.word) && !names.some((name) => name.from <= piece2.from && piece2.to <= name.to));
      const detail = titled(wordsOf3(lattice, said2)).replace(/^./, (first) => first.toLocaleLowerCase());
      return { kind: "person", text: list.join(", "), names: list, ...contact, ...detail ? { detail } : {}, contactOnly: true };
    }
    const met = path.pieces.some((piece2) => cueRole(piece2) === "met");
    const moment2 = momentOf(path.pieces, context);
    const lastName = names[names.length - 1];
    const after = path.pieces.filter((piece2) => piece2.from >= lastName.to && !isDay(piece2) && !empty(piece2));
    const at = after[0] && isWord(after[0]) && after[0].value.kind === "word" && after[0].value.word === "at";
    const rest = titled(wordsOf3(lattice, at ? after.slice(1) : after)).replace(/^./, (first) => first.toLocaleLowerCase());
    const where = rest ? at || !met ? { place: rest } : { detail: rest } : {};
    if (met) {
      const day = moment2 ? dayGone(moment2, context) : void 0;
      return { kind: "person", text: list.join(", "), names: list, ...where, ...moment2 && day ? { when: `${day}T${pad(moment2.hour ?? 12)}:${pad(moment2.minute)}`, hasTime: moment2.hour !== void 0 } : {} };
    }
    const meet = path.pieces.find((piece2) => cueRole(piece2) === "meet");
    const firstName = names[0];
    const withWord = path.pieces.find((piece2) => piece2.value.kind === "word" && piece2.value.word === "with" && piece2.to <= firstName.from);
    const verb = meet?.value.kind === "cue" ? meet.value.phrase.replace(/^meeting$/, "meet").replace(/^stay with$/, "staying with") : void 0;
    const doing = withWord ? titled(wordsOf3(lattice, path.pieces.filter((piece2) => piece2.to <= withWord.from && !isDay(piece2) && !empty(piece2)))) : "";
    const planTitle = sentence(verb ? `${verb} ${list.join(" and ")}` : doing ? `${doing} with ${list.join(" and ")}` : `meet ${list.join(" and ")}`);
    const intent = {
      kind: "person",
      expected: true,
      text: list.join(", "),
      names: list,
      planTitle,
      ...where,
      ...moment2 ? { when: `${moment2.date}T${moment2.hour !== void 0 ? `${pad(moment2.hour)}:${pad(moment2.minute)}` : "00:00"}`, hasTime: moment2.hour !== void 0, ...moment2.until ? { until: moment2.until } : {} } : {}
    };
    return onOtherDay(intent, moment2);
  }
  function thing(text, path, lattice, context) {
    const cueAt = path.pieces.findIndex((piece2) => cueRole(piece2) === "bought" || cueRole(piece2) === "buy");
    const cue2 = path.pieces[cueAt];
    const leading = cueAt >= 0 && path.pieces.slice(0, cueAt).every((piece2) => empty(piece2) || roles(piece2).length > 0);
    if (cue2 && leading) {
      const rest = wordsOf3(lattice, path.pieces.slice(cueAt + 1)).replace(/^(?:a|an|some|the|new)\s+/i, "");
      const read2 = captureAs(rest || text, "thing", context);
      return cueRole(cue2) === "bought" ? { ...read2, acquired: true } : { ...read2, toGet: true };
    }
    const read = captureAs(titled(wordsOf3(lattice, path.pieces.filter((piece2) => !empty(piece2)))) || text, "thing", context);
    return runOfThings(read, path, lattice, context) ?? read;
  }
  var knowledgeMade = memo(4);
  function knowledgeFor(things, records2) {
    return knowledgeMade(things, () => memo(4))(records2, () => itemKnowledge([...things ?? [], ...records2?.kept.filter((record) => record.kind === "thing").map((record) => record.name) ?? []]));
  }
  function runOfThings(read, path, lattice, context) {
    const knowledge = knowledgeFor(context.things, context.records);
    const cut = (words3) => words3.length >= 3 ? splitThings(words3, knowledge) : void 0;
    if (read.items?.length) {
      let changed = false;
      const items2 = read.items.flatMap((item) => {
        const parts3 = cut(item.name.split(/\s+/));
        if (!parts3) return [item];
        changed = true;
        return parts3.map((part) => ({ name: sentence(part.name), ...part.quantity ? { quantity: part.quantity } : {} }));
      });
      return changed ? { ...read, text: items2.map((item) => item.name).join(", "), items: items2 } : void 0;
    }
    const first = path.pieces.findIndex((piece2) => !empty(piece2) && !(piece2.value.kind === "word" && piece2.value.opens) && !["pack", "buy", "bought"].includes(cueRole(piece2) ?? ""));
    const pieces = path.pieces.filter((piece2, at) => !empty(piece2) && !(piece2.value.kind === "word" && piece2.value.opens) && !(at < first && ["pack", "buy", "bought"].includes(cueRole(piece2) ?? "")));
    const words2 = wordsOf3(lattice, pieces).split(/\s+/).filter((word) => /[\p{L}\d]/u.test(word));
    const parts2 = cut(words2);
    if (!parts2) return void 0;
    const items = parts2.map((part) => ({ name: sentence(part.name), ...part.quantity ? { quantity: part.quantity } : {} }));
    const { quantity: _quantity, category: _category, ...rest } = read;
    return { ...rest, text: items.map((item) => item.name).join(", "), items };
  }
  function detailsOf(text, kind, path, lattice, context) {
    if (!path) return captureAs(text, kind, context);
    switch (kind) {
      case "event":
      case "task":
        return otherHalf(eventOrTask(kind, text, path, lattice, context), text, context);
      case "expense":
        return expense(text, path, lattice, context);
      case "person":
        return person(text, path, lattice, context);
      case "thing":
        return thing(text, path, lattice, context);
      case "document":
        return captureAs(text, "document", context);
      default:
        return captureAs(text, kind, context);
    }
  }

  // src/application/reading/engine.ts
  var CONTRACTED = new RegExp(String.raw`\b(?:${Object.keys(CONTRACTIONS).join("|")})\b`, "gi");
  function withoutFillers(text) {
    return withoutLeading(text, fills).replace(CONTRACTED, (said) => CONTRACTIONS[said.toLowerCase()] ?? said);
  }
  function view(text, context) {
    const weights = context.weights ?? WEIGHTS;
    const readings = respellings(text, context);
    const lattices = readings.map((reading) => scan(text, context, reading.tokens));
    const lattice = lattices[0] ?? scan(text, context);
    const paths = lattices.flatMap((each, at) => {
      const features = readings[at]?.features ?? [];
      const extra = costOf(features, weights);
      return FRAMES.map((frame2) => {
        const path = cheapest(each, frame2, weights);
        return path && features.length ? { ...path, cost: path.cost + extra, features: [...path.features, ...features] } : path;
      });
    });
    const kinds = chancesOf(paths, context.temperature ?? DECISION.temperature);
    const probabilities = keptOnly(kinds).map((kind) => kind.probability);
    return { lattice, kinds, spread: spread(probabilities), bits: uncertainty(probabilities) };
  }
  function render(text, chance, context) {
    const built = detailsOf(text, chance.kind, chance.best, chance.best.lattice, context);
    const { alternative, ...intent } = built;
    return alternative && alternative.kind === chance.kind ? built : intent;
  }
  function precedence(text, context) {
    const said = withoutFillers(text);
    if (!meaningful(said)) return { decided: { reading: { as: "nothing" }, why: { by: "nothing" } } };
    const prefix = prefixed(said);
    const prefixedIntent = prefix && asPrefixed(prefix, context);
    if (prefixedIntent) return { decided: { reading: { as: "keep", intent: withNewKinds(prefixedIntent, said, context) }, why: { by: "prefix" } } };
    const mark = marked(said);
    if (mark) return { decided: { reading: { as: "keep", intent: captureAs(mark.rest, mark.kind, context) }, why: { by: "marked" } } };
    const parted = respaced(said, context);
    const meant2 = meantLine(said, context);
    const jump = jumpIn(parted, context) ?? (meant2 ? jumpIn(meant2.line, context) : void 0);
    if (jump) return { decided: { reading: { as: "ask", ask: jump }, why: { by: "jump" } } };
    const own = inOwnWords(said, context) ?? (meant2 ? inOwnWords(meant2.line, context) : void 0);
    return own ? { own: withNewKinds(own, said, context), parted } : { parted };
  }
  function reminderOf(text, context) {
    const said = withoutFillers(text);
    const typed = reminderIn(said);
    if (typed) return typed;
    const meant2 = meantLine(said, context);
    const reminder = meant2 ? reminderIn(meant2.line) : void 0;
    return reminder && meant2 ? { head: meant2.typedUpTo(reminder.head.length), minutes: reminder.minutes } : void 0;
  }
  function decide(text, context, options = {}) {
    if (!text.trim()) return { reading: { as: "nothing" }, why: { by: "nothing" } };
    if (options.chosen) return { reading: { as: "keep", intent: options.chosen }, why: { by: "chosen" } };
    if (options.kind) return { reading: { as: "keep", intent: captureAs(text, options.kind, context) }, why: { by: "chosen" } };
    const reminder = reminderOf(text, context);
    if (reminder) {
      const head = decide(reminder.head, context);
      const { reading } = head;
      return reading.as === "keep" && remindable(reading.intent) ? { ...head, reading: { ...reading, intent: { ...reading.intent, remind: reminder.minutes } } } : head;
    }
    const first = precedence(text, context);
    if ("decided" in first) return first.decided;
    const { own, parted } = first;
    const model = own ? void 0 : modelReading(text, parted, context);
    if (model && "ask" in model) return { reading: { as: "ask", ask: model.ask }, why: model.why };
    const keep2 = own ?? model?.intent ?? { kind: "note", text };
    const why = model ? model.why : { by: "own words" };
    const meant2 = context.inJourney ? meantLine(withoutFillers(text), context) : void 0;
    const act = context.inJourney ? parseAct(parted, context) ?? (meant2 ? parseAct(meant2.line, context) : void 0) : void 0;
    const index = context.inJourney ? context.records : void 0;
    if (act && index) {
      const targets = actTargets(act, index);
      if (targets.ids.length) return { reading: { as: "act", act, otherwise: keep2, targets: targets.ids }, why: { by: "act" } };
    } else if (act) return { reading: { as: "act", act, otherwise: keep2 }, why: { by: "act" } };
    else if (index) {
      const done = doneByItsVerb(parted, index) ?? (meant2 ? doneByItsVerb(meant2.line, index) : void 0);
      if (done) return { reading: { as: "act", act: done.act, otherwise: keep2, targets: done.targets.ids }, why: { by: "act" } };
    }
    return { reading: { as: "keep", intent: keep2, ...keep2.unsure ? { unsure: true } : {} }, why };
  }
  var latticeEngine = {
    name: "lattice",
    read: (text, context, options = {}) => decide(text, context, options).reading
  };
  function readIntent(text, context) {
    const reading = latticeEngine.read(text, { journeys: [], ...context, inJourney: false });
    return reading.as === "keep" ? reading.intent : reading.as === "act" ? reading.otherwise : void 0;
  }
  function withLinks(intent, lattice) {
    const links = linksOf(lattice, intent);
    return links.length ? { ...intent, links } : intent;
  }
  var alone = ({ alternative: _, ...intent }) => intent;
  function modelReading(text, parted, context) {
    const seen = view(text, context);
    const { lattice } = seen;
    const kinds = keptOnly(seen.kinds);
    const [first, second] = kinds;
    const yours = context.remembered?.get(lineShape(text));
    if (yours && first) {
      const mine = kinds.find((kind) => kind.kind === yours);
      const kept2 = withLinks(mine ? render(text, mine, context) : captureAs(text, yours, context), mine?.best.lattice ?? lattice);
      const intent2 = first.kind === yours ? kept2 : { ...kept2, alternative: alone(render(text, first, context)) };
      return { intent: intent2, why: { by: "remembered", view: seen } };
    }
    const question = seen.kinds[0];
    const meant2 = question?.kind === "ask" ? meantLine(withoutFillers(text), context)?.line : void 0;
    const asked = question?.kind === "ask" ? askedIn(question.best.lattice === lattice ? parted : question.best.lattice.meant, context) ?? (meant2 ? askedIn(meant2, context) : void 0) : void 0;
    if (asked) return { ask: asked, why: { by: "question", view: seen } };
    if (!first) return { intent: { kind: "note", text }, why: { by: "model", view: seen } };
    const guess = withLinks(render(text, first, context), first.best.lattice);
    const newKind = guess.alternative ? void 0 : newKindOffer(guess, text, context);
    const unsure = seen.bits >= DECISION.unsureBits;
    const offered = second && (unsure || uncertainty([first.probability, second.probability], 2) >= DECISION.orBits) ? render(text, second, context) : newKind;
    const intent = offered ? { ...guess, alternative: alone(offered) } : guess;
    return { intent: unsure ? { ...intent, unsure: true } : intent, why: { by: "model", view: seen } };
  }
  function keptOnly(kinds) {
    const kept2 = kinds.filter((kind) => kind.kind !== "ask");
    const total = kept2.reduce((sum2, kind) => sum2 + kind.probability, 0);
    return total > 0 && kept2.length < kinds.length ? kept2.map((kind) => ({ ...kind, probability: kind.probability / total })) : kept2;
  }
  function linksOf(lattice, intent) {
    const own = new Set((intent.names ?? []).map((name) => name.toLowerCase()));
    const found = [];
    for (const piece2 of lattice.pieces) {
      if (piece2.value.kind === "record") {
        const [hit] = piece2.value.hits;
        if (hit && hit.level !== "meaning" && hit.coverage >= 0.5) found.push({ from: piece2.from, to: piece2.to, kind: hit.record.kind, id: hit.record.id, name: hit.record.name, cost: piece2.cost });
      } else if (piece2.value.kind === "name" && piece2.value.known && !own.has(piece2.value.name.toLowerCase())) {
        if (piece2.value.id) found.push({ from: piece2.from, to: piece2.to, kind: "person", id: piece2.value.id, name: piece2.value.name, cost: piece2.cost });
      }
    }
    found.sort((a, b) => b.to - b.from - (a.to - a.from) || a.cost - b.cost);
    const taken = /* @__PURE__ */ new Set();
    const links = [];
    for (const each of found) {
      const covers = Array.from({ length: each.to - each.from }, (_, offset) => each.from + offset);
      if (covers.some((point) => taken.has(point)) || links.some((link) => link.id === each.id)) continue;
      covers.forEach((point) => taken.add(point));
      links.push({ kind: each.kind, id: each.id, name: each.name });
    }
    return links;
  }

  // src/application/rules/rules.ts
  var rulesEngine = {
    name: "rules",
    read(text, context, options = {}) {
      if (!text.trim()) return { as: "nothing" };
      if (options.chosen) return { as: "keep", intent: options.chosen };
      if (options.kind) return { as: "keep", intent: captureAs(text, options.kind, context) };
      const ask = parseAsk(text, context);
      if (ask) return { as: "ask", ask };
      const keep2 = parseCapture(text, context);
      const act = context.inJourney ? parseAct(text, context) : void 0;
      if (act) return { as: "act", act, ...keep2 ? { otherwise: keep2 } : {} };
      return keep2 ? { as: "keep", intent: keep2 } : { as: "nothing" };
    }
  };
  var ASKING = /^(?:how|what|what's|whats|when|where|who|who's|whos|which|any|anything|do|did|open|go|show|take me|jump|switch)\b/i;
  var SPENT_ASKED = /^(?:how much|what(?:'s|s| is| did| have)?|show me)\b.*\b(?:spen[dt]|spending|paid|cost)\b|^how much\s+(?:on|for)\b/i;
  var DAY2 = /^(?:what(?:'s|s| is)?\s+(?:on\s+|happening\s+|planned\s+|up\s+|the plan\s+)?(?:for\s+)?|what am i doing\s+|what do i have\s+|anything\s+(?:on\s+|planned\s+)?(?:for\s+)?|show me\s+)(.+)$/i;
  var NEXT = /^(?:what(?:'s|s| is)\s+(?:next|coming up)|what now)$/i;
  var LEFT = /^what(?:'s|s| is)\s+(?:still\s+)?(?:left|remaining)(?:\s+to\s+(?:pack|get))?$|^what (?:haven't i|have i not|do i still need to|still needs to be) pack(?:ed)?$|^(?:anything|what(?:'s|s| is)?)\s+(?:still\s+)?(?:left\s+)?to pack$|^what(?:'s|s| is) not packed$/i;
  var OWED = /^(?:what|how much)\s+(?:do|does|did)\s+(?:i|we)\s+(?:still\s+)?(?:owe|have to pay|need to pay)\b|^do (?:i|we) (?:still )?owe\b|^what(?:'s|s| is)\s+(?:still\s+)?(?:to pay|owed|unpaid|due)$|^who (?:do|does) (?:i|we) (?:still\s+)?(?:owe|have to pay)\b/i;
  var TODO = /^what(?:'s|s| is)\s+(?:left\s+|still\s+)?to do$|^what do i (?:still\s+)?(?:have|need) to do\b|^any\s+to-?dos?$|^what(?:'s|s| is) overdue$/i;
  var MEETING = /^who(?:'s|s| is| am i| are we| do i| will i)?\s+(?:meeting|seeing|expected|coming|meet|see)\b/i;
  function parseAsk(input, context) {
    const text = normalize(input);
    if (!ASKING.test(text)) return void 0;
    const jump = jumpIn(text, context);
    if (jump) return jump;
    const { tripId, words: words2 } = journeyIn(text, context);
    const about = tripId ? { tripId } : {};
    if (NEXT.test(words2)) return { kind: "next", ...about };
    if (LEFT.test(words2)) return { kind: "left", ...about };
    if (OWED.test(words2)) return { kind: "owed", ...about };
    if (TODO.test(words2)) return { kind: "todo", ...about };
    if (MEETING.test(words2)) return { kind: "meeting", ...about };
    if (SPENT_ASKED.test(words2)) return { ...spentAsk(words2, context), ...about };
    const asked = DAY2.exec(words2)?.[1];
    const day = asked ? dayIn(asked, context) : void 0;
    return day && !day.rest ? { kind: "day", date: day.date, ...about } : void 0;
  }
  var LIST_SEPARATORS = /\s*[,;]\s*|\s+[-–—]\s+/;
  function asPlannedPayment(text, context) {
    const body = text.replace(/^(?:pay|owe)\s+(?:for\s+|the\s+)?/i, "");
    const found = findWhen(body, context);
    const rest = found?.rest ?? body;
    const money2 = moneyOf(rest) ?? anyAmount(rest);
    const title = sentence((money2?.rest ?? rest).replace(/\s+(?:by|before|on)$/i, ""));
    return onOtherDay({
      kind: "expense",
      planned: true,
      text: title || sentence(body),
      ...money2 ? { amount: money2.amount } : {},
      ...found ? { when: found.date } : {}
    }, found);
  }
  var TASK_VERBS = [
    "call",
    "email",
    "mail",
    "book",
    "buy",
    "pay",
    "confirm",
    "cancel",
    "renew",
    "print",
    "send",
    "pick up",
    "pickup",
    "return",
    "collect",
    "check in",
    "check-in",
    "check out",
    "check-out",
    "submit",
    "apply",
    "message",
    "text",
    "whatsapp",
    "order",
    "reserve",
    "exchange",
    "withdraw",
    "top up",
    "recharge",
    "download",
    "upload",
    "fill",
    "sign",
    "schedule",
    "ask",
    "tell",
    "find",
    "get",
    "change",
    "update",
    "backup",
    "back up",
    "remind",
    "water the",
    "lock",
    "drop off"
  ];
  var TASK_PATTERN = new RegExp(String.raw`^(?:remember to|don'?t forget to|need to|have to|must|todo:?|to do:?|task:?)?\s*(${TASK_VERBS.map((verb) => verb.replace(/[-]/g, "\\-")).join("|")})\b`, "i");
  var BEFORE_TRIP = /^before\s+(?:i|we)\s+(?:go|leave)\s*[:,-]?\s*(.+)$|^(.+?)\s+before\s+(?:i|we)\s+(?:go|leave)$/i;
  var SPENT = /^(?:spent|paid)\s+(.+)$/i;
  var TIME_SPENT = /^(?:hours?|hrs?|minutes?|mins?|days?|nights?|weeks?)\b/i;
  var MEAL = /\b(?:breakfast|brunch|lunch|dinner|supper|drinks)\b/i;
  var BOOKED = /\b(?:tickets?|pass(?:es)?|visas?|insurance|bookings?|reservations?|sim\s+recharge)\b/i;
  function parseCapture(input, context) {
    const text = tidy(input);
    const reminder = reminderIn(text);
    const reminded = reminder ? readCapture(reminder.head, context) : void 0;
    const read = reminder && remindable(reminded) && reminded ? { ...reminded, remind: reminder.minutes } : reminded ?? readCapture(text, context);
    return read && withNewKinds(read, text, context);
  }
  function looksLikeList(text, context) {
    if (!/,|;|\s[-–—]\s|:/.test(text)) return false;
    if (CURRENCY_WORD.test(text)) return false;
    if (spansDays(text)) return false;
    const when2 = findWhen(text, context);
    if (when2?.hasTime) return false;
    const body = GROUP_HEADING.exec(text)?.[2] ?? text;
    const parts2 = body.replace(/\([^)]*\)/g, "").split(LIST_SEPARATORS);
    return parts2.every((part) => part.trim().split(/\s+/).length <= 5);
  }
  function readCapture(input, context) {
    let text = tidy(input);
    if (!meaningful(text)) return void 0;
    const prefix = prefixed(text);
    if (prefix) {
      text = prefix.rest;
      if (prefix.kind === "goal" && !text) return void 0;
      if (text) return asPrefixed(prefix, context);
    }
    const own = inOwnWords(text, context);
    if (own) return own;
    const before = BEFORE_TRIP.exec(text);
    if (before) {
      const task = tidy((before[1] ?? "") || (before[2] ?? ""));
      if (task) return { ...withWhen("task", task, context), beforeTrip: true };
    }
    const person2 = asPerson(text, context);
    if (person2) return person2;
    const hope = asHope(text) ?? asHabit(text);
    if (hope) return hope;
    if (looksLikeList(text, context) && !TASK_PATTERN.test(text)) {
      const line = parseThingsLine(text);
      if (line) return asThings(line);
    }
    if (/^(?:pay|owe)\b/i.test(text)) return asPlannedPayment(text, context);
    const spent = SPENT.exec(text);
    const paid = spent?.[1] ? moneyOf(spent[1], true) : void 0;
    if (paid && paid.amount > 0 && !TIME_SPENT.test(paid.rest)) return asSpending(paid, context);
    const bought = /^(?:bought|got|picked up)\s+(?:a\s+|an\s+|some\s+)?(.+)$/i.exec(text);
    if (bought?.[1] && !moneyOf(text)) return { ...asThing(bought[1]), acquired: true };
    const money2 = moneyOf(text);
    if (money2 && money2.amount > 0) {
      if (money2.bareAfter && Number.isInteger(money2.amount) && money2.amount <= 12) {
        const time = withWhen("event", text, context, { trailingHour: true });
        return MEAL.test(money2.rest) ? orElse(time, asSpending(money2, context)) : orElse(asSpending(money2, context), time);
      }
      return asSpending(money2, context);
    }
    const day = findWhen(text, context);
    const beforeDay = day?.dayFrom && !day.hasTime ? moneyOf(day.rest) : void 0;
    if (day && beforeDay && beforeDay.amount > 0) {
      if (beforeDay.bareAfter && Number.isInteger(beforeDay.amount) && beforeDay.amount <= 12) {
        const time = withWhen("event", text, context, { trailingHour: true });
        const money3 = spentOn(beforeDay.amount, beforeDay.rest, day, context);
        return day.date >= Temporal.dateInTimeZone(context.now, context.timeZone) ? orElse(time, money3) : orElse(money3, time);
      }
      return spentOn(beforeDay.amount, beforeDay.rest, day, context);
    }
    const toGet = TO_GET_PREFIX.exec(text);
    const wanted = toGet ? text.slice(toGet[0].length) : "";
    if (toGet && !findWhen(text, context) && !BOOKED.test(wanted) && guessItemCategory(wanted)) return asThing(text);
    if ((spansDays(text) || FOR_NIGHTS.test(text)) && findWhen(text, context)) return withWhen("event", text, context);
    const words2 = text.split(/\s+/).length;
    if (words2 >= 9 || text.length > 70) return { kind: "note", text: sentence(text) };
    const when2 = findWhen(text, context);
    if (TASK_PATTERN.test(text) || when2 && TASK_PATTERN.test(when2.rest)) return withWhen("task", text, context);
    if (when2) return withWhen("event", text, context);
    return asThing(text);
  }

  // src/application/reading/engines.ts
  var READER_ENGINES = { rules: rulesEngine, lattice: latticeEngine };

  // src/application/snapshots.ts
  var TRIP_SNAPSHOT_PROFILES = Object.freeze({
    itinerary: ["itineraryEvents", "people", "documents", "moneySettings", "expenseCategories", "categoryBudgets", "expenses", "payables", "defaultCurrency"],
    travel: ["preparationTasks", "tasks", "items", "tripItems", "itineraryEvents", "people", "documents", "goals", "habits", "habitCheckIns", "journalEntries", "moneySettings", "expenseCategories", "categoryBudgets", "expenses", "payables", "defaultCurrency"],
    journey: ["preparationTasks", "tasks", "items", "tripItems", "itineraryEvents", "people", "documents", "goals", "habits", "habitCheckIns", "journalEntries", "encounters", "placeVisits", "places", "moneySettings", "expenseCategories", "categoryBudgets", "expenses", "payables", "defaultCurrency"]
  });
  var TRIP_SNAPSHOT_SHARED_FIELDS = /* @__PURE__ */ new Set(["items", "people", "places", "documents", "expenseCategories", "defaultCurrency"]);
  var TripSnapshotLoader = class {
    constructor(repositories) {
      this.repositories = repositories;
    }
    async load(tripId, profile) {
      const fields = this.fields(profile);
      const shared = await this.loadShared(fields);
      return this.loadTrip(tripId, fields, shared);
    }
    fields(profile) {
      const configured = TRIP_SNAPSHOT_PROFILES[profile];
      if (!configured)
        throw new Error(`Unknown trip snapshot profile: ${profile}`);
      return new Set(configured);
    }
    empty(tripId) {
      return {
        tripId,
        preparationTasks: [],
        tasks: [],
        items: [],
        tripItems: [],
        itineraryEvents: [],
        goals: [],
        habits: [],
        habitCheckIns: [],
        journalEntries: [],
        encounters: [],
        people: [],
        placeVisits: [],
        places: [],
        documents: [],
        moneySettings: void 0,
        expenseCategories: [],
        categoryBudgets: [],
        expenses: [],
        payables: [],
        defaultCurrency: "INR"
      };
    }
    async loadShared(fields) {
      const shared = {};
      const jobs = [];
      const load = (field, job) => {
        if (fields.has(field))
          jobs.push(job().then((value) => {
            shared[field] = value;
          }));
      };
      load("items", () => this.repositories.items.list());
      load("people", () => this.repositories.people.list());
      load("places", () => this.repositories.places.list());
      load("documents", () => this.repositories.documents.list());
      load("expenseCategories", () => this.repositories.expenseCategories.list());
      load("defaultCurrency", () => this.repositories.appSettings.getDefaultCurrency());
      await Promise.all(jobs);
      return shared;
    }
    async loadTrip(tripId, fields, shared) {
      const snapshot = { ...this.empty(tripId), ...shared };
      const jobs = [];
      const load = (field, job) => {
        if (fields.has(field) && !TRIP_SNAPSHOT_SHARED_FIELDS.has(field))
          jobs.push(job().then((value) => {
            snapshot[field] = value;
          }));
      };
      if (fields.has("preparationTasks") || fields.has("tasks") || fields.has("goals")) {
        jobs.push(this.repositories.workItems.listForTrip(tripId).then((workItems) => {
          for (const workItem of workItems) {
            const { kind, ...item } = workItem;
            if (kind === "preparation" && fields.has("preparationTasks")) snapshot.preparationTasks.push(item);
            else if (kind === "task" && fields.has("tasks")) snapshot.tasks.push(item);
            else if (kind === "goal" && fields.has("goals")) snapshot.goals.push(item);
          }
        }));
      }
      load("tripItems", () => this.repositories.tripItems.listForTrip(tripId));
      load("itineraryEvents", () => this.repositories.itinerary.listForTrip(tripId));
      load("habits", () => this.repositories.habits.listForTrip(tripId));
      load("habitCheckIns", () => this.repositories.habitCheckIns.listForTrip(tripId));
      load("journalEntries", () => this.repositories.journal.listForTrip(tripId));
      load("encounters", () => this.repositories.encounters.listForTrip(tripId));
      load("placeVisits", () => this.repositories.placeVisits.listForTrip(tripId));
      load("moneySettings", () => this.repositories.moneySettings.get(tripId));
      load("categoryBudgets", () => this.repositories.categoryBudgets.listForTrip(tripId));
      load("expenses", () => this.repositories.expenses.listForTrip(tripId));
      load("payables", () => this.repositories.payables.listForTrip(tripId));
      await Promise.all(jobs);
      return snapshot;
    }
  };

  // src/application/services/validation.ts
  var ResourceValidationError = class extends Error {
    constructor(message) {
      super(message);
      this.name = "ResourceValidationError";
    }
  };
  var ResourceValidation = Object.freeze({
    unique(entries, name, exceptId) {
      const key3 = Text.key(name);
      if (entries.some((entry) => entry.id !== exceptId && Text.key(entry.name) === key3))
        throw new ResourceValidationError("A permanent record with this name already exists.");
    },
    requiredName(value, max, emptyMessage) {
      return Text.required(value, max, emptyMessage, `Keep this under ${max} characters.`, (message) => new ResourceValidationError(message));
    },
    optionalText(value, max, longMessage, collapseWhitespace = true) {
      return Text.optional(value, max, longMessage, (message) => new ResourceValidationError(message), collapseWhitespace);
    }
  });
  function oneOf(value, allowed, fail) {
    if (!allowed.includes(value))
      throw fail();
    return value;
  }

  // src/application/services/work-items.ts
  var PreparationValidationError = class extends Error {
    constructor(message) {
      super(message);
      this.name = "PreparationValidationError";
    }
  };
  var PreparationService = class {
    constructor(repository) {
      this.repository = repository;
    }
    get(id) {
      return this.repository.get(id);
    }
    async create(tripId, input) {
      const timestamp = Records.now();
      const task = {
        id: Records.createId("prep"),
        tripId,
        title: this.validateTitle(input.title),
        completed: false,
        createdAt: timestamp,
        updatedAt: timestamp
      };
      await this.repository.save(task);
      return task;
    }
    async update(id, input) {
      const existing = await this.requireTask(id);
      const task = Records.patch(existing, { title: this.validateTitle(input.title), updatedAt: Records.now() });
      await this.repository.save(task);
      return task;
    }
    async setCompleted(id, completed) {
      const existing = await this.requireTask(id);
      if (existing.completed === completed)
        return existing;
      const task = Records.patch(existing, { completed, updatedAt: Records.now() });
      await this.repository.save(task);
      return task;
    }
    /** Puts a removed to-do back exactly as it was, for undo. */
    restore(record) {
      return this.repository.save(record);
    }
    delete(id) {
      return this.repository.delete(id);
    }
    validateTitle(value) {
      return Text.required(value, 180, "Add something that needs to be done.", "Keep the preparation task under 180 characters.", (message) => new PreparationValidationError(message));
    }
    requireTask(id) {
      return Records.require(this.repository.get(id), "Preparation task not found.");
    }
  };
  var TASK_PRIORITIES = ["normal", "important"];
  var isTaskPriority = (value) => TASK_PRIORITIES.includes(value);
  var TaskValidationError = class extends Error {
    constructor(message) {
      super(message);
      this.name = "TaskValidationError";
    }
  };
  var TaskService = class {
    constructor(repository, tripRepository) {
      this.repository = repository;
      this.tripRepository = tripRepository;
    }
    get(id) {
      return this.repository.get(id);
    }
    async create(tripId, input) {
      const timestamp = Records.now();
      const base = {
        id: Records.createId("task"),
        tripId,
        title: this.validateTitle(input.title),
        completed: false,
        priority: this.validatePriority(input.priority ?? "normal"),
        createdAt: timestamp,
        updatedAt: timestamp
      };
      const task = Records.patch(base, {
        dueAt: await this.normalizeDueAt(tripId, input.dueAtLocal),
        note: this.validateNote(input.note)
      });
      await this.repository.save(task);
      return task;
    }
    async update(id, input) {
      const existing = await this.requireTask(id);
      const task = Records.patch(existing, {
        title: this.validateTitle(input.title),
        priority: this.validatePriority(input.priority ?? "normal"),
        dueAt: await this.normalizeDueAt(existing.tripId, input.dueAtLocal),
        note: this.validateNote(input.note),
        updatedAt: Records.now()
      });
      await this.repository.save(task);
      return task;
    }
    async setCompleted(id, completed) {
      const existing = await this.requireTask(id);
      if (existing.completed === completed) return existing;
      const task = Records.patch(existing, { completed, updatedAt: Records.now() });
      await this.repository.save(task);
      return task;
    }
    /** Puts a removed to-do back exactly as it was, for undo. */
    restore(record) {
      return this.repository.save(record);
    }
    delete(id) {
      return this.repository.delete(id);
    }
    validateTitle(value) {
      return Text.required(value, 180, "Add a task to do.", "Keep the task under 180 characters.", (message) => new TaskValidationError(message));
    }
    validatePriority(value) {
      if (!isTaskPriority(value)) throw new TaskValidationError("Choose a valid task priority.");
      return value;
    }
    validateNote(value) {
      const normalized = value?.replace(/\r\n?/g, "\n").trim();
      if (normalized && normalized.length > 1200) throw new TaskValidationError("Keep the task note under 1,200 characters.");
      return normalized || void 0;
    }
    async normalizeDueAt(tripId, value) {
      if (!value?.trim()) return void 0;
      const trip = await Records.require(this.tripRepository.get(tripId), "Trip not found.");
      return Dates.optionalLocalDateTimeToIso(value, trip.timeZone ?? Temporal.systemTimeZone(), "Choose a valid task date and time.", (message) => new TaskValidationError(message));
    }
    requireTask(id) {
      return Records.require(this.repository.get(id), "Task not found.");
    }
  };
  var HABIT_CADENCES = ["daily", "weekly", "flexible"];
  var isHabitCadence = (value) => HABIT_CADENCES.includes(value);
  var GoalsHabitsValidationError = class extends Error {
    constructor(message) {
      super(message);
      this.name = "GoalsHabitsValidationError";
    }
  };
  var GoalsHabitsService = class {
    constructor(goals, habits, habitCheckIns) {
      this.goals = goals;
      this.habits = habits;
      this.habitCheckIns = habitCheckIns;
    }
    async catalog(tripId) {
      const [goals, habits] = await Promise.all([this.goals.listForTrip(tripId), this.habits.listForTrip(tripId)]);
      return TripSelectors.selectGoalsHabits({ goals, habits });
    }
    habit(id) {
      return this.habits.get(id);
    }
    async createGoal(tripId, input) {
      const timestamp = Records.now();
      const goal = {
        id: Records.createId("goal"),
        tripId,
        title: this.validateTitle(input.title, "goal"),
        completed: false,
        createdAt: timestamp,
        updatedAt: timestamp
      };
      await this.goals.save(goal);
      return goal;
    }
    async updateGoal(id, input) {
      const existing = await this.requireGoal(id);
      const goal = Records.patch(existing, { title: this.validateTitle(input.title, "goal"), updatedAt: Records.now() });
      await this.goals.save(goal);
      return goal;
    }
    async setGoalCompleted(id, completed) {
      const existing = await this.requireGoal(id);
      if (existing.completed === completed)
        return existing;
      const now2 = Records.now();
      const goal = Records.patch(existing, { completed, completedAt: completed ? now2 : void 0, updatedAt: now2 });
      await this.goals.save(goal);
      return goal;
    }
    deleteGoal(id) {
      return this.goals.delete(id);
    }
    async createHabit(tripId, input) {
      const timestamp = Records.now();
      const habit = {
        id: Records.createId("habit"),
        tripId,
        title: this.validateTitle(input.title, "habit"),
        cadence: this.validateCadence(input.cadence),
        createdAt: timestamp,
        updatedAt: timestamp
      };
      await this.habits.save(habit);
      return habit;
    }
    async updateHabit(id, input) {
      const existing = await this.requireHabit(id);
      const habit = Records.patch(existing, {
        title: this.validateTitle(input.title, "habit"),
        cadence: this.validateCadence(input.cadence),
        updatedAt: Records.now()
      });
      await this.habits.save(habit);
      return habit;
    }
    async deleteHabit(id) {
      const checkIns = await this.habitCheckIns.listForHabit(id);
      await this.habits.deleteWithCheckIns(id, checkIns);
    }
    validateTitle(value, kind) {
      return Text.required(value, 180, kind === "goal" ? "Add a goal to accomplish." : "Add a habit to maintain.", `Keep the ${kind} under 180 characters.`, (message) => new GoalsHabitsValidationError(message));
    }
    validateCadence(value) {
      if (!isHabitCadence(value))
        throw new GoalsHabitsValidationError("Choose a valid habit cadence.");
      return value;
    }
    requireGoal(id) {
      return Records.require(this.goals.get(id), "Goal not found.");
    }
    requireHabit(id) {
      return Records.require(this.habits.get(id), "Habit not found.");
    }
  };

  // src/application/services/packing.ts
  function gotten(state) {
    return state === "need" || state === "ready" ? {} : { toGet: void 0 };
  }
  var PACKING_STATES = ["need", "ready", "packed", "with-me", "return-packed", "home"];
  var isTripItemState = (value) => PACKING_STATES.includes(value);
  var lastStamp = 0;
  function stamps(count) {
    const base = Math.max(Date.now(), lastStamp + 1);
    lastStamp = base + Math.max(0, count - 1);
    return Array.from({ length: count }, (_, index) => new Date(base + index).toISOString());
  }
  var PackingValidationError = class extends Error {
    constructor(message) {
      super(message);
      this.name = "PackingValidationError";
    }
  };
  var PackingService = class {
    constructor(itemRepository, tripItemRepository, grouping) {
      this.itemRepository = itemRepository;
      this.tripItemRepository = tripItemRepository;
      this.grouping = grouping;
    }
    getTripItem(id) {
      return this.tripItemRepository.get(id);
    }
    async add(tripId, input) {
      const name = this.validateName(input.name);
      const quantity = this.validateQuantity(input.quantity);
      const library = await this.itemRepository.list();
      const guess = input.category?.trim() ? void 0 : this.grouping.groupsFor([name], library)[0];
      const category = ItemCategories.normalize(input.category?.trim() || guess?.group, (message) => new PackingValidationError(message));
      const unsure = !input.category?.trim() && this.grouping.automatic && !guess?.sure;
      const itemIndex = Reusable.indexByName(library, (candidate) => candidate.name);
      const resolved = await Reusable.resolveByName(name, itemIndex, () => {
        const timestamp = Records.now();
        return { id: Records.createId("item"), name, category, createdAt: timestamp, updatedAt: timestamp, ...unsure ? { guessed: true } : {} };
      }, (item2) => this.itemRepository.save(item2));
      const item = resolved.record;
      const tripItems = await this.tripItemRepository.listForTrip(tripId);
      if (tripItems.some((candidate) => candidate.itemId === item.id)) {
        if (resolved.created)
          await this.itemRepository.delete(item.id);
        throw new PackingValidationError("That item is already on this trip.");
      }
      const tripItem = this.createTripItem(tripId, item.id, quantity, input.acquiredDuringTrip);
      try {
        await this.tripItemRepository.save(tripItem);
      } catch (error) {
        if (resolved.created)
          await this.itemRepository.delete(item.id);
        throw error;
      }
      return { item, tripItem };
    }
    /** Adds library items that are not on the trip yet, in one atomic write. Returns how many were added. */
    async addItems(tripId, itemIds) {
      const [items, tripItems] = await Promise.all([this.itemRepository.list(), this.tripItemRepository.listForTrip(tripId)]);
      const byId = new Map(items.map((item) => [item.id, item]));
      const onTrip = new Set(tripItems.map((tripItem) => tripItem.itemId));
      const chosen = [...new Set(itemIds)].map((id) => byId.get(id)).filter((item) => item !== void 0 && !onTrip.has(item.id));
      const times = stamps(chosen.length);
      const additions = chosen.map((item, index) => this.createTripItem(tripId, item.id, item.defaultQuantity ?? 1, false, times[index]));
      await this.tripItemRepository.saveBatch([], additions);
      return additions.length;
    }
    /** Puts every "always bring" item on the trip. */
    async addEssentials(tripId) {
      const items = await this.itemRepository.list();
      return this.addItems(tripId, items.filter((item) => item.essential).map((item) => item.id));
    }
    /** Brings over everything from another trip, with its quantities, as fresh "to pack" items. */
    async copyFromTrip(tripId, sourceTripId) {
      if (tripId === sourceTripId) return 0;
      const [source, current] = await Promise.all([this.tripItemRepository.listForTrip(sourceTripId), this.tripItemRepository.listForTrip(tripId)]);
      const onTrip = new Set(current.map((tripItem) => tripItem.itemId));
      const chosen = source.filter((tripItem) => !tripItem.acquiredDuringTrip && !onTrip.has(tripItem.itemId)).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      const times = stamps(chosen.length);
      const additions = chosen.map((tripItem, index) => Records.patch(
        this.createTripItem(tripId, tripItem.itemId, tripItem.quantity, false, times[index]),
        { notes: tripItem.notes, bag: tripItem.bag }
      ));
      await this.tripItemRepository.saveBatch([], additions);
      return additions.length;
    }
    /** Moves several items of one trip to the same state at once. */
    async setStates(tripId, ids, state) {
      const validState = this.validateState(state);
      const wanted = new Set(ids);
      const timestamp = Records.now();
      const changed = (await this.tripItemRepository.listForTrip(tripId)).filter((tripItem) => wanted.has(tripItem.id) && tripItem.state !== validState).map((tripItem) => Records.patch(tripItem, { state: validState, ...gotten(validState), updatedAt: timestamp }));
      await this.tripItemRepository.saveBatch([], changed);
      return changed.length;
    }
    async setState(id, state) {
      const existing = await this.requireTripItem(id);
      const validState = this.validateState(state);
      if (existing.state === validState) return existing;
      const next = Records.patch(existing, { state: validState, ...gotten(validState), updatedAt: Records.now() });
      await this.tripItemRepository.save(next);
      return next;
    }
    /**
     * Adds a written line of things in one atomic step, in order. Things already on the
     * trip are updated (quantity, maybe, note) rather than duplicated. When a group is
     * named, the things move into it, so the list reads the way it was written.
     */
    async addDrafts(tripId, drafts, group) {
      const [result] = await this.addLines(tripId, [{ ...group ? { group } : {}, items: drafts }]);
      return result ?? { added: 0, updated: 0 };
    }
    /**
     * Adds several written lines at once, each with its own group or none, in one atomic step:
     * a pasted list is kept whole or not at all. Each line is grouped as a line.
     */
    async addLines(tripId, lines) {
      const fail = (message) => new PackingValidationError(message);
      const [items, tripItems] = await Promise.all([this.itemRepository.list(), this.tripItemRepository.listForTrip(tripId)]);
      const itemsByKey = Reusable.indexByName(items, (item) => item.name);
      const onTrip = new Map(tripItems.map((tripItem) => [tripItem.itemId, tripItem]));
      const itemWrites = /* @__PURE__ */ new Map();
      const tripItemWrites = /* @__PURE__ */ new Map();
      const results = [];
      for (const line of lines) {
        const groupName = line.group?.trim() ? matchCategory(capitalize(ItemCategories.normalize(line.group, fail)), items) : void 0;
        const merged = /* @__PURE__ */ new Map();
        for (const draft of line.items.filter((candidate) => candidate.name.trim())) {
          const key3 = Text.key(draft.name);
          const previous = merged.get(key3);
          merged.set(key3, previous ? { ...previous, ...draft, name: previous.name, quantity: (previous.quantity ?? 1) + (draft.quantity ?? 1) } : draft);
        }
        const unique = [...merged.values()];
        const guessed = groupName ? [] : this.grouping.groupsFor(unique.map((draft) => draft.name), items);
        const times = stamps(unique.length);
        let added = 0;
        let updated = 0;
        unique.forEach((draft, index) => {
          const name = this.validateName(draft.name);
          const at = times[index] ?? Records.now();
          let item = itemsByKey.get(Text.key(name));
          if (!item) {
            const guess = guessed[index];
            const category = ItemCategories.normalize(groupName ?? guess?.group ?? (this.grouping.automatic ? draft.category : void 0), fail);
            const unsure = !groupName && !draft.category && this.grouping.automatic && !guess?.sure;
            item = { id: Records.createId("item"), name, category: matchCategory(category, items), createdAt: at, updatedAt: at, ...unsure ? { guessed: true } : {} };
            itemsByKey.set(Text.key(name), item);
            itemWrites.set(item.id, item);
          } else if (groupName && Text.key(ItemCategories.value(item)) !== Text.key(groupName)) {
            item = Records.patch(item, { category: groupName, updatedAt: at });
            itemsByKey.set(Text.key(name), item);
            itemWrites.set(item.id, item);
          }
          const note = this.optional(draft.note, 600, "Keep notes under 600 characters.");
          const existing = onTrip.get(item.id);
          if (existing) {
            const next = Records.patch(existing, {
              quantity: draft.quantity ? this.validateQuantity(draft.quantity) : existing.quantity,
              maybe: draft.maybe || void 0,
              toGet: draft.toGet || existing.toGet,
              notes: note ?? existing.notes,
              updatedAt: at
            });
            onTrip.set(item.id, next);
            tripItemWrites.set(next.id, next);
            updated += 1;
            return;
          }
          const created = Records.patch(
            this.createTripItem(tripId, item.id, this.validateQuantity(draft.quantity ?? item.defaultQuantity ?? 1), Boolean(draft.acquired), at),
            { maybe: draft.maybe || void 0, toGet: draft.toGet || void 0, notes: note }
          );
          onTrip.set(item.id, created);
          tripItemWrites.set(created.id, created);
          added += 1;
        });
        results.push({ added, updated, ...groupName ? { group: groupName } : {} });
      }
      await this.tripItemRepository.saveBatch([...itemWrites.values()], [...tripItemWrites.values()]);
      return results;
    }
    async setToGet(id, toGet) {
      const existing = await this.requireTripItem(id);
      const next = Records.patch(existing, { toGet: toGet || void 0, updatedAt: Records.now() });
      await this.tripItemRepository.save(next);
      return next;
    }
    async setMaybe(id, maybe) {
      const existing = await this.requireTripItem(id);
      const next = Records.patch(existing, { maybe: maybe || void 0, updatedAt: Records.now() });
      await this.tripItemRepository.save(next);
      return next;
    }
    /** Decides a "maybe" by packing it: sets the state and clears the doubt in one step. */
    async settle(id, state) {
      const existing = await this.requireTripItem(id);
      const valid = this.validateState(state);
      const next = Records.patch(existing, { state: valid, maybe: void 0, ...gotten(valid), updatedAt: Records.now() });
      await this.tripItemRepository.save(next);
      return next;
    }
    async updateTripItem(id, input) {
      const existing = await this.requireTripItem(id);
      const state = this.validateState(input.state);
      const next = Records.patch(existing, {
        quantity: this.validateQuantity(input.quantity),
        state,
        ...gotten(state),
        acquiredDuringTrip: input.acquiredDuringTrip,
        bag: this.optional(input.bag, 100, "Keep the bag name under 100 characters."),
        location: this.optional(input.location, 120, "Keep the location under 120 characters."),
        notes: this.optional(input.notes, 600, "Keep notes under 600 characters."),
        updatedAt: Records.now()
      });
      await this.tripItemRepository.save(next);
      return next;
    }
    removeFromTrip(id) {
      return this.tripItemRepository.delete(id);
    }
    /** Puts a thing taken off a journey back exactly as it was, for undo. */
    restoreTripItem(tripItem) {
      return this.tripItemRepository.save(tripItem);
    }
    /**
     * Makes the trip's list match a written-out list, in one atomic step. The text is the
     * truth for what is on the list, its groups, quantities, maybes, notes and "to get";
     * where each thing is on the journey (packed, with you…) is kept. Things no longer
     * written are taken off this trip. With `preview`, nothing is saved.
     */
    async writeList(tripId, lines, preview = false) {
      const fail = (message) => new PackingValidationError(message);
      const [items, tripItems] = await Promise.all([this.itemRepository.list(), this.tripItemRepository.listForTrip(tripId)]);
      const itemsByKey = Reusable.indexByName(items, (item) => item.name);
      const itemsById = new Map(items.map((item) => [item.id, item]));
      const onTrip = new Map(tripItems.map((tripItem) => [tripItem.itemId, tripItem]));
      const wanted = /* @__PURE__ */ new Map();
      const guessed = /* @__PURE__ */ new Map();
      for (const line of lines) {
        if (line.group?.trim()) continue;
        this.grouping.groupsFor(line.items.map((draft) => draft.name), items).forEach((guess, index) => {
          const draft = line.items[index];
          if (guess && draft) guessed.set(Text.key(draft.name), guess);
        });
      }
      for (const line of lines) {
        const group = line.group?.trim() ? matchCategory(capitalize(ItemCategories.normalize(line.group, fail)), items) : void 0;
        for (const draft of line.items) {
          const key3 = Text.key(draft.name);
          if (!key3) continue;
          const previous = wanted.get(key3);
          wanted.set(key3, previous ? { ...previous, draft: { ...previous.draft, quantity: (previous.draft.quantity ?? 1) + (draft.quantity ?? 1) } } : { draft, ...group ? { group } : {} });
        }
      }
      const times = stamps(wanted.size);
      const itemWrites = /* @__PURE__ */ new Map();
      const tripItemWrites = [];
      const kept2 = /* @__PURE__ */ new Set();
      const added = [];
      const updated = [];
      let position = 0;
      for (const { draft, group } of wanted.values()) {
        const at = times[position] ?? Records.now();
        const name = this.validateName(draft.name);
        let item = itemsByKey.get(Text.key(name));
        let regrouped = false;
        if (!item) {
          const guess = guessed.get(Text.key(name));
          const category = ItemCategories.normalize(group ?? guess?.group ?? (this.grouping.automatic ? draft.category : void 0), fail);
          const unsure = !group && !draft.category && this.grouping.automatic && !guess?.sure;
          item = { id: Records.createId("item"), name, category: matchCategory(category, items), createdAt: at, updatedAt: at, ...unsure ? { guessed: true } : {} };
          itemsByKey.set(Text.key(name), item);
          itemWrites.set(item.id, item);
        } else if (group && Text.key(ItemCategories.value(item)) !== Text.key(group)) {
          item = Records.patch(item, { category: group, updatedAt: at });
          itemWrites.set(item.id, item);
          regrouped = true;
        }
        const quantity = this.validateQuantity(draft.quantity ?? 1);
        const notes = this.optional(draft.note, 600, "Keep notes under 600 characters.");
        const existing = onTrip.get(item.id);
        if (existing) {
          const unpacked = existing.state === "need" || existing.state === "ready";
          const toGet = draft.toGet && unpacked || void 0;
          const changed = regrouped || existing.quantity !== quantity || Boolean(existing.maybe) !== Boolean(draft.maybe) || (existing.notes ?? "") !== (notes ?? "") || unpacked && Boolean(existing.toGet) !== Boolean(toGet);
          if (changed) updated.push(item.name);
          if (changed || existing.position !== position) {
            tripItemWrites.push(Records.patch(existing, {
              quantity,
              maybe: draft.maybe || void 0,
              notes,
              toGet: unpacked ? toGet : existing.toGet,
              position,
              ...changed ? { updatedAt: at } : {}
            }));
          }
          kept2.add(existing.id);
        } else {
          tripItemWrites.push(Records.patch(this.createTripItem(tripId, item.id, quantity, false, at), {
            maybe: draft.maybe || void 0,
            toGet: draft.toGet || void 0,
            notes,
            position
          }));
          added.push(item.name);
        }
        position += 1;
      }
      const removed = tripItems.filter((tripItem) => !kept2.has(tripItem.id));
      if (!preview) await this.tripItemRepository.saveBatch([...itemWrites.values()], tripItemWrites, removed.map((tripItem) => tripItem.id));
      return { added, updated, removed: removed.map((tripItem) => itemsById.get(tripItem.itemId)?.name ?? "something") };
    }
    createTripItem(tripId, itemId, quantity, acquiredDuringTrip, at) {
      const timestamp = at ?? stamps(1)[0] ?? Records.now();
      return {
        id: Records.createId("trip-item"),
        tripId,
        itemId,
        state: acquiredDuringTrip ? "with-me" : "need",
        quantity,
        acquiredDuringTrip,
        createdAt: timestamp,
        updatedAt: timestamp
      };
    }
    requireTripItem(id) {
      return Records.require(this.tripItemRepository.get(id), "Trip item not found.");
    }
    validateName(value) {
      return Text.required(value, 140, "Add an item name.", "Keep the item name under 140 characters.", (message) => new PackingValidationError(message));
    }
    validateQuantity(value) {
      if (value === void 0 || !Number.isInteger(value) || value < 1 || value > DATA_LIMITS.tripItemQuantity) {
        throw new PackingValidationError("Quantity must be a whole number from 1 to 9,999.");
      }
      return value;
    }
    validateState(value) {
      if (!isTripItemState(value))
        throw new PackingValidationError("Choose a valid item state.");
      return value;
    }
    optional(value, maxLength, message) {
      return Text.optional(value, maxLength, message, (error) => new PackingValidationError(error));
    }
  };
  var ItemLibraryService = class {
    constructor(items, tripItems, grouping) {
      this.items = items;
      this.tripItems = tripItems;
      this.grouping = grouping;
    }
    /** Every thing you keep, with its group: the examples new things are grouped by. */
    examples() {
      return this.items.list();
    }
    async catalog() {
      const [items, tripItems] = await Promise.all([this.items.list(), this.tripItems.list()]);
      const usage = /* @__PURE__ */ new Map();
      tripItems.forEach((entry) => {
        const current = usage.get(entry.itemId) ?? { trips: /* @__PURE__ */ new Set(), references: 0 };
        current.trips.add(entry.tripId);
        current.references += 1;
        usage.set(entry.itemId, current);
      });
      return items.map((item) => {
        const itemUsage = usage.get(item.id);
        return { item, tripCount: itemUsage?.trips.size ?? 0, referenceCount: itemUsage?.references ?? 0 };
      }).sort((a, b) => Text.compare(a.item.name, b.item.name));
    }
    async create(input) {
      const normalized = await this.normalize(input);
      const timestamp = Records.now();
      const item = Records.patch(
        { id: Records.createId("item"), name: normalized.name, category: normalized.category, createdAt: timestamp, updatedAt: timestamp },
        { essential: normalized.essential, defaultQuantity: normalized.defaultQuantity }
      );
      await this.items.save(item);
      return item;
    }
    async update(id, input) {
      const existing = await Records.require(this.items.get(id), "Item not found.");
      const normalized = await this.normalize({ essential: existing.essential ?? false, defaultQuantity: existing.defaultQuantity, ...input }, id);
      const item = Records.patch(existing, { ...normalized, guessed: void 0, updatedAt: Records.now() });
      await this.items.save(item);
      return item;
    }
    /** Your groups for these things are right as they stand: their guesses become yours. */
    async confirmGroups(ids) {
      const wanted = new Set(ids);
      const timestamp = Records.now();
      const confirmed = (await this.items.list()).filter((item) => wanted.has(item.id) && item.guessed).map((item) => Records.patch(item, { guessed: void 0, updatedAt: timestamp }));
      await this.tripItems.saveBatch(confirmed, []);
      return confirmed.length;
    }
    /**
     * Sort my unsorted things: for things the app left in Miscellaneous (never one you put there),
     * the group each now fits, by the things you have grouped since. Nothing is changed.
     */
    async sortProposals(ids) {
      const items = await this.items.list();
      const within = ids ? new Set(ids) : void 0;
      const unsorted = items.filter((item) => item.guessed && ItemCategories.value(item) === "Miscellaneous" && (!within || within.has(item.id)));
      return unsorted.flatMap((item) => {
        const guess = this.grouping.groupsFor([item.name], items.filter((other) => other.id !== item.id))[0];
        return guess ? [{ itemId: item.id, name: item.name, group: guess.group }] : [];
      });
    }
    /** Moves things into groups in one step, as the person chose; returns how they were, for Undo. */
    async applyGroups(moves) {
      const fail = (message) => new ResourceValidationError(message);
      const items = await this.items.list();
      const byId = new Map(items.map((item) => [item.id, item]));
      const timestamp = Records.now();
      const before = [];
      const after = [];
      for (const { itemId, group } of moves) {
        const item = byId.get(itemId);
        if (!item) continue;
        before.push(item);
        after.push(Records.patch(item, { category: matchCategory(ItemCategories.normalize(group, fail), items), guessed: void 0, updatedAt: timestamp }));
      }
      await this.tripItems.saveBatch(after, []);
      return before;
    }
    /** Puts things back exactly as they were (for Undo). */
    async restoreItems(items) {
      await this.tripItems.saveBatch(items, []);
    }
    async setEssential(id, essential) {
      const existing = await Records.require(this.items.get(id), "Item not found.");
      const item = Records.patch(existing, { essential: essential || void 0, updatedAt: Records.now() });
      await this.items.save(item);
      return item;
    }
    /** Fills an empty library with common belongings in one step. Skips names that already exist. */
    async addStarterItems() {
      const existing = new Set((await this.items.list()).map((item) => Text.key(item.name)));
      const timestamp = Records.now();
      const additions = STARTER_ITEMS.filter((starter) => !existing.has(Text.key(starter.name))).map((starter) => Records.patch(
        { id: Records.createId("item"), name: starter.name, category: starter.category, createdAt: timestamp, updatedAt: timestamp },
        { essential: starter.essential || void 0 }
      ));
      await this.tripItems.saveBatch(additions, []);
      return additions.length;
    }
    /** Renames a group everywhere. Naming it like another group merges the two. */
    async renameGroup(from, to) {
      const items = await this.items.list();
      const target = matchCategory(capitalize(ItemCategories.normalize(to, (message) => new ResourceValidationError(message))), items.filter((item) => Text.key(ItemCategories.value(item)) !== Text.key(from)));
      const timestamp = Records.now();
      const moved = items.filter((item) => Text.key(ItemCategories.value(item)) === Text.key(from) && ItemCategories.value(item) !== target).map((item) => Records.patch(item, { category: target, updatedAt: timestamp }));
      await this.tripItems.saveBatch(moved, []);
      return { group: target, moved: moved.length };
    }
    async delete(id) {
      if ((await this.tripItems.list()).some((entry) => entry.itemId === id))
        throw new ResourceValidationError("Remove this item from its trips before deleting it from the Item Library.");
      await this.items.delete(id);
    }
    async normalize(input, exceptId) {
      const name = ResourceValidation.requiredName(input.name, 140, "Add an item name.");
      const library = await this.items.list();
      const category = ItemCategories.normalize(input.category?.trim() || this.grouping.groupsFor([name], library)[0]?.group, (message) => new ResourceValidationError(message));
      ResourceValidation.unique(library.map((item) => ({ id: item.id, name: item.name })), name, exceptId);
      const quantity = input.defaultQuantity;
      if (quantity !== void 0 && (!Number.isInteger(quantity) || quantity < 1 || quantity > DATA_LIMITS.tripItemQuantity))
        throw new ResourceValidationError("Quantity must be a whole number from 1 to 9,999.");
      return { name, category, essential: input.essential ? true : void 0, defaultQuantity: quantity === 1 ? void 0 : quantity };
    }
  };
  function matchCategory(name, items) {
    const key3 = Text.key(name);
    return ItemCategories.list(items).find((category) => Text.key(category) === key3) ?? name;
  }
  function capitalize(name) {
    return name.charAt(0).toLocaleUpperCase() + name.slice(1);
  }

  // src/application/services/itinerary.ts
  var REMINDER_VALUES = [0, 15, 30, 60, 120, 1440];
  var ItineraryValidationError = class extends Error {
    constructor(message) {
      super(message);
      this.name = "ItineraryValidationError";
    }
  };
  var ItineraryService = class {
    constructor(itineraryRepository, documents, snapshotLoader, tripRepository, meetings) {
      this.itineraryRepository = itineraryRepository;
      this.documents = documents;
      this.snapshotLoader = snapshotLoader;
      this.tripRepository = tripRepository;
      this.meetings = meetings;
    }
    async catalog(tripId) {
      const [snapshot, trip] = await Promise.all([
        this.snapshotLoader.load(tripId, "itinerary"),
        this.tripRepository.get(tripId)
      ]);
      return TripSelectors.selectItinerary(snapshot, /* @__PURE__ */ new Date(), trip ?? { timeZone: Temporal.systemTimeZone() });
    }
    get(id) {
      return this.itineraryRepository.get(id);
    }
    async create(tripId, input) {
      const { title, startsAt, personIds, documentIds, expenseIds, ...optional2 } = await this.normalize(input, tripId);
      const timestamp = Records.now();
      const event = Records.patch({
        id: Records.createId("event"),
        tripId,
        title,
        startsAt,
        personIds,
        documentIds,
        expenseIds,
        completed: false,
        createdAt: timestamp,
        updatedAt: timestamp
      }, optional2);
      await this.itineraryRepository.save(event);
      return event;
    }
    async update(id, input) {
      const existing = await Records.require(this.itineraryRepository.get(id), "Itinerary event not found.");
      const normalized = await this.normalize(input, existing.tripId);
      const next = Records.patch(existing, { ...normalized, updatedAt: Records.now() });
      await this.itineraryRepository.save(next);
      return next;
    }
    delete(id) {
      return this.itineraryRepository.delete(id);
    }
    /** Puts a removed plan back exactly as it was, for undo. */
    async restore(event) {
      await this.itineraryRepository.save(event);
    }
    /** Moves a plan to another day or time and nothing else; a plan over several days keeps its length. */
    async reschedule(id, startsAtLocal, allDay) {
      const existing = await Records.require(this.itineraryRepository.get(id), "Itinerary event not found.");
      const trip = await Records.require(this.tripRepository.get(existing.tripId), "Trip not found.");
      const zone = existing.timeZone ?? trip.timeZone ?? Temporal.systemTimeZone();
      const fail = (message) => new ItineraryValidationError(message);
      const startsAt = Dates.localDateTimeToIso(allDay ? `${startsAtLocal.slice(0, 10)}T00:00` : startsAtLocal, zone, "Add when it happens.", "Choose a valid date and time.", fail);
      const shift = Temporal.dayDistance(Temporal.dateInTimeZone(new Date(existing.startsAt), zone), Temporal.dateInTimeZone(new Date(startsAt), zone));
      const endDate = existing.endDate ? Temporal.addDays(existing.endDate, shift) : void 0;
      const next = Records.patch(existing, { startsAt, allDay: allDay || void 0, endDate, updatedAt: Records.now() });
      await this.itineraryRepository.save(next);
      return next;
    }
    async setCompleted(id, completed) {
      const existing = await Records.require(this.itineraryRepository.get(id), "Itinerary event not found.");
      if (Boolean(existing.completed) === completed)
        return existing;
      const next = Records.patch(existing, { completed, updatedAt: Records.now() });
      await this.itineraryRepository.save(next);
      if (completed) await this.meetings?.meetFromPlan(next);
      else await this.meetings?.unmeetFromPlan(next);
      return next;
    }
    async normalize(input, tripId) {
      const fail = (message) => new ItineraryValidationError(message);
      const title = Text.required(input.title, 180, "Add what is happening.", "Keep this under 180 characters.", fail);
      const trip = await Records.require(this.tripRepository.get(tripId), "Trip not found.");
      const tripTimeZone = trip.timeZone ?? Temporal.systemTimeZone();
      const override = input.timeZone?.trim();
      if (override && !Temporal.isValidTimeZone(override))
        throw new ItineraryValidationError("Choose a valid IANA time zone or leave the event on the trip time zone.");
      const effectiveTimeZone = override || tripTimeZone;
      const allDay = Boolean(input.allDay);
      const local = input.startsAtLocal ?? "";
      const startsAt = Dates.localDateTimeToIso(allDay && local.length >= 10 ? `${local.slice(0, 10)}T00:00` : local, effectiveTimeZone, "Add when it happens.", "Choose a valid date and time for the selected time zone.", fail);
      const startDate = Temporal.dateInTimeZone(new Date(startsAt), effectiveTimeZone);
      const rawEnd = input.endDate?.trim();
      if (rawEnd && !Dates.isIsoDate(rawEnd))
        throw new ItineraryValidationError("Choose a valid last day.");
      if (rawEnd && rawEnd < startDate)
        throw new ItineraryValidationError("The last day can't come before the first.");
      const endDate = rawEnd && rawEnd > startDate ? rawEnd : void 0;
      const timeZone = override && override !== tripTimeZone ? override : void 0;
      const personIds = [...new Set(input.personIds ?? [])];
      const expenseIds = [...new Set(input.expenseIds ?? [])];
      const documentTitles = this.parseRelationshipNames(input.documents ?? "", 180, "document");
      const [snapshot, documentIds] = await Promise.all([
        this.snapshotLoader.load(tripId, "itinerary"),
        this.documents.resolveForItinerary(tripId, documentTitles)
      ]);
      const validPersonIds = new Set(snapshot.people.map((person2) => person2.id));
      if (personIds.some((id) => !validPersonIds.has(id)))
        throw new ItineraryValidationError("Choose saved people for this event.");
      const validExpenseIds = new Set(snapshot.expenses.map((expense2) => expense2.id));
      if (expenseIds.some((id) => !validExpenseIds.has(id)))
        throw new ItineraryValidationError("Choose expenses from this trip.");
      return {
        title,
        startsAt,
        personIds,
        documentIds,
        expenseIds,
        timeZone,
        location: Text.optional(input.location, 180, "Keep the location under 180 characters.", fail),
        // A reminder needs a time to count back from.
        reminderMinutesBefore: allDay ? void 0 : this.normalizeReminder(input.reminderMinutesBefore),
        allDay: allDay || void 0,
        endDate,
        notes: Text.optional(input.notes, 1200, "Keep notes under 1,200 characters.", fail)
      };
    }
    normalizeReminder(value) {
      if (value === null || value === void 0 || Number.isNaN(value))
        return void 0;
      if (!REMINDER_VALUES.includes(value))
        throw new ItineraryValidationError("Choose a valid reminder time.");
      return value;
    }
    parseRelationshipNames(raw, maxLength, label2) {
      const seen = /* @__PURE__ */ new Set();
      const values = [];
      for (const part of raw.split(",")) {
        const value = part.trim().replace(/\s+/g, " ");
        if (!value)
          continue;
        if (value.length > maxLength)
          throw new ItineraryValidationError(`Keep each ${label2} name under ${maxLength} characters.`);
        const key3 = Text.key(value);
        if (!seen.has(key3)) {
          seen.add(key3);
          values.push(value);
        }
      }
      return values;
    }
  };

  // src/application/services/travel.ts
  var TravelService = class {
    constructor(goalsHabits, habitCheckIns, snapshotLoader) {
      this.goalsHabits = goalsHabits;
      this.habitCheckIns = habitCheckIns;
      this.snapshotLoader = snapshotLoader;
    }
    async catalog(trip, now2 = /* @__PURE__ */ new Date()) {
      const snapshot = await this.snapshotLoader.load(trip.id, "travel");
      return TripSelectors.selectTravel(snapshot, trip, now2);
    }
    async setHabitSatisfied(habitId, tripId, date, satisfied) {
      const habit = await this.goalsHabits.habit(habitId);
      if (!habit || habit.tripId !== tripId)
        throw new Error("Habit not found for this trip.");
      const existing = await this.habitCheckIns.listForHabit(habitId);
      const matching = existing.filter((checkIn) => inHabitPeriod2(checkIn.date, date, habit.cadence));
      if (!satisfied) {
        await Promise.all(matching.map((checkIn) => this.habitCheckIns.delete(checkIn.id)));
        return;
      }
      if (matching.length > 0)
        return;
      await this.habitCheckIns.save({
        id: Records.createId("habit-checkin"),
        tripId,
        habitId,
        date,
        createdAt: Records.now()
      });
    }
  };
  function inHabitPeriod2(checkInDate, referenceDate, cadence) {
    if (cadence === "daily" || cadence === "flexible")
      return checkInDate === referenceDate;
    const start = Temporal.startOfIsoWeek(referenceDate);
    const end = Temporal.addDays(start, 6);
    return checkInDate >= start && checkInDate <= end;
  }

  // src/application/services/remember.ts
  var JOURNAL_TYPES = ["journal", "note", "decision", "reflection"];
  var RememberValidationError = class extends Error {
    constructor(message) {
      super(message);
      this.name = "RememberValidationError";
    }
  };
  var RememberService = class {
    constructor(journal, people, encounters, places, placeVisits, tripRepository) {
      this.journal = journal;
      this.people = people;
      this.encounters = encounters;
      this.places = places;
      this.placeVisits = placeVisits;
      this.tripRepository = tripRepository;
    }
    async catalog(tripId) {
      const [journalEntries, encounters, people, placeVisits, places, trip] = await Promise.all([
        this.journal.listForTrip(tripId),
        this.encounters.listForTrip(tripId),
        this.people.list(),
        this.placeVisits.listForTrip(tripId),
        this.places.list(),
        this.tripRepository.get(tripId)
      ]);
      return TripSelectors.selectRemember({ journalEntries, encounters, people, placeVisits, places }, trip ?? { timeZone: Temporal.systemTimeZone() });
    }
    async createJournalEntry(tripId, input) {
      const { pinnedToToday, importantUntil, ...normalized } = this.normalizeJournal(input, await this.timeZoneForTrip(tripId));
      const timestamp = Records.now();
      const entry = Records.patch(
        { id: Records.createId("journal"), tripId, ...normalized, createdAt: timestamp, updatedAt: timestamp },
        { pinnedToToday: pinnedToToday || void 0, importantUntil }
      );
      await this.journal.save(entry);
      return entry;
    }
    async updateJournalEntry(id, input) {
      const existing = await Records.require(this.journal.get(id), "Journal entry not found.");
      if (existing.type === "final-reflection")
        throw new RememberValidationError("Edit the final reflection in its dedicated field.");
      const { pinnedToToday, ...normalized } = this.normalizeJournal(input, await this.timeZoneForTrip(existing.tripId));
      const entry = Records.patch(existing, { ...normalized, pinnedToToday: pinnedToToday || void 0, updatedAt: Records.now() });
      await this.journal.save(entry);
      return entry;
    }
    deleteJournalEntry(id) {
      return this.journal.delete(id);
    }
    async saveFinalReflection(tripId, contentValue) {
      const content2 = this.requiredText(contentValue, 6e3, "Write a final reflection before saving it.", "Keep the final reflection under 6,000 characters.", false);
      const entries = await this.journal.listForTrip(tripId);
      const existing = entries.find((entry2) => entry2.type === "final-reflection");
      const timestamp = Records.now();
      const entry = existing ? { ...existing, content: content2, updatedAt: timestamp } : { id: Records.createId("reflection"), tripId, type: "final-reflection", content: content2, occurredAt: timestamp, createdAt: timestamp, updatedAt: timestamp };
      await this.journal.save(entry);
      return entry;
    }
    async createEncounter(tripId, input) {
      const { person: personInput, ...details } = this.normalizeEncounter(input, await this.timeZoneForTrip(tripId));
      const personState = await this.resolvePerson(personInput);
      const timestamp = Records.now();
      const encounter = Records.patch(
        { id: Records.createId("encounter"), tripId, personId: personState.record.id, createdAt: timestamp, updatedAt: timestamp },
        details
      );
      await this.saveEncounter(encounter, personState);
      return encounter;
    }
    async updateEncounter(id, input) {
      const existing = await Records.require(this.encounters.get(id), "Encounter not found.");
      const { person: personInput, ...details } = this.normalizeEncounter(input, await this.timeZoneForTrip(existing.tripId));
      const personState = await this.resolvePerson(personInput);
      const encounter = Records.patch(existing, { personId: personState.record.id, ...details, fromPlanId: void 0, updatedAt: Records.now() });
      await this.saveEncounter(encounter, personState);
      return encounter;
    }
    deleteEncounter(id) {
      return this.encounters.delete(id);
    }
    /**
     * A plan with people in it has happened: everyone on it who hasn't been met yet on this
     * journey is now met, at the plan's time and place. Meeting someone twice stays one face.
     */
    async meetFromPlan(event) {
      if (!event.personIds.length) return 0;
      const met = new Set((await this.encounters.listForTrip(event.tripId)).map((encounter) => encounter.personId));
      let added = 0;
      for (const personId of event.personIds) {
        if (met.has(personId) || !await this.people.get(personId)) continue;
        const timestamp = Records.now();
        await this.encounters.save(Records.patch(
          { id: Records.createId("encounter"), tripId: event.tripId, personId, createdAt: timestamp, updatedAt: timestamp },
          { occurredAt: event.startsAt, place: event.location, context: event.title, fromPlanId: event.id }
        ));
        met.add(personId);
        added += 1;
      }
      return added;
    }
    /**
     * The plan was unticked: the meetings its tick recorded are taken back, so those faces are
     * expected again. A meeting you've since written into (a note, a follow-up, a change) stays.
     */
    async unmeetFromPlan(event) {
      const recorded = (await this.encounters.listForTrip(event.tripId)).filter((encounter) => encounter.fromPlanId === event.id);
      for (const encounter of recorded) await this.encounters.delete(encounter.id);
      return recorded.length;
    }
    async createPlaceVisit(tripId, input) {
      const { placeId, name, ...details } = this.normalizePlaceVisit(input, await this.timeZoneForTrip(tripId));
      const placeState = await this.resolvePlace(placeId, name);
      const timestamp = Records.now();
      const visit = Records.patch(
        { id: Records.createId("visit"), tripId, placeId: placeState.record.id, createdAt: timestamp, updatedAt: timestamp },
        details
      );
      await this.placeVisits.saveWithLifecycle(visit, placeState.created ? placeState.record : void 0);
      return visit;
    }
    async updatePlaceVisit(id, input) {
      const existing = await Records.require(this.placeVisits.get(id), "Place visit not found.");
      const { placeId, name, ...details } = this.normalizePlaceVisit(input, await this.timeZoneForTrip(existing.tripId));
      const placeState = await this.resolvePlace(placeId, name);
      const visit = Records.patch(existing, { placeId: placeState.record.id, ...details, updatedAt: Records.now() });
      await this.placeVisits.saveWithLifecycle(visit, placeState.created ? placeState.record : void 0, existing.placeId);
      return visit;
    }
    async deletePlaceVisit(id) {
      const visit = await this.placeVisits.get(id);
      if (visit)
        await this.placeVisits.deleteWithLifecycle(visit);
    }
    async saveEncounter(encounter, personState) {
      if (personState.created)
        await this.encounters.saveWithNewPerson(personState.record, encounter);
      else
        await this.encounters.save(encounter);
    }
    normalizeJournal(input, timeZone) {
      const type = oneOf(input.type, JOURNAL_TYPES, () => new RememberValidationError("Choose a valid journal entry type."));
      const content2 = this.requiredText(input.content, 6e3, "Write something worth keeping.", "Keep the entry under 6,000 characters.", false);
      const occurredAt = this.optionalDateTime(input.occurredAtLocal, timeZone) ?? Records.now();
      const rawImportantUntil = input.importantUntil?.trim();
      let importantUntil;
      if (rawImportantUntil) {
        if (!Dates.isIsoDate(rawImportantUntil))
          throw new RememberValidationError("Choose a valid important-until date.");
        importantUntil = rawImportantUntil;
      }
      return { type, content: content2, occurredAt, pinnedToToday: Boolean(input.pinnedToToday), importantUntil };
    }
    normalizeEncounter(input, timeZone) {
      const personId = input.personId?.trim();
      const email = this.optionalText(input.email, 180, "Keep the email under 180 characters.");
      if (email && !/^\S+@\S+\.\S+$/.test(email))
        throw new RememberValidationError("Enter a valid email address or leave it blank.");
      const socialLink = this.optionalText(input.socialLink, 500, "Keep the social link under 500 characters.", false);
      if (socialLink && !/^https?:\/\//i.test(socialLink))
        throw new RememberValidationError("Social links must start with http:// or https://.");
      const person2 = {
        ...personId ? { personId } : { name: this.requiredText(input.name, 120, "Add the person's name or choose a saved person.", "Keep the name under 120 characters.", true) },
        phone: this.optionalText(input.phone, 80, "Keep the phone number under 80 characters."),
        email,
        otherContact: this.optionalText(input.otherContact, 240, "Keep other contact details under 240 characters."),
        socialLink,
        notes: this.optionalText(input.personNotes, 1500, "Keep person notes under 1,500 characters.", false)
      };
      return {
        person: person2,
        occurredAt: this.optionalDateTime(input.occurredAtLocal, timeZone),
        place: this.optionalText(input.place, 180, "Keep where you met under 180 characters."),
        context: this.optionalText(input.context, 500, "Keep the context under 500 characters."),
        notes: this.optionalText(input.notes, 1500, "Keep encounter notes under 1,500 characters.", false),
        followUpNote: this.optionalText(input.followUpNote, 500, "Keep the follow-up note under 500 characters.", false)
      };
    }
    normalizePlaceVisit(input, timeZone) {
      const placeId = input.placeId?.trim();
      return {
        ...placeId ? { placeId } : { name: this.requiredText(input.name, 180, "Add the place name or choose a saved place.", "Keep the place name under 180 characters.", true) },
        occurredAt: this.optionalDateTime(input.occurredAtLocal, timeZone),
        context: this.optionalText(input.context, 500, "Keep the context under 500 characters."),
        notes: this.optionalText(input.notes, 1500, "Keep place notes under 1,500 characters.", false)
      };
    }
    async resolvePerson(input) {
      const { personId, name, ...details } = input;
      if (personId) {
        const person3 = await this.people.get(personId);
        if (!person3)
          throw new RememberValidationError("Choose a valid saved person or create a new one.");
        return { record: person3, created: false };
      }
      const known = name ? (await this.people.list()).find((person3) => Text.key(person3.name) === Text.key(name)) : void 0;
      if (known) return { record: known, created: false };
      const timestamp = Records.now();
      const person2 = Records.patch({ id: Records.createId("person"), name: name ?? "", createdAt: timestamp, updatedAt: timestamp }, details);
      return { record: person2, created: true };
    }
    async resolvePlace(placeId, name) {
      if (placeId) {
        const place = await this.places.get(placeId);
        if (!place)
          throw new RememberValidationError("Choose a valid saved place or create a new one.");
        return { record: place, created: false };
      }
      const timestamp = Records.now();
      return { record: { id: Records.createId("place"), name: name ?? "", createdAt: timestamp, updatedAt: timestamp }, created: true };
    }
    optionalDateTime(value, timeZone) {
      return Dates.optionalLocalDateTimeToIso(value, timeZone, "Choose a valid date and time for this trip's time zone.", (message) => new RememberValidationError(message));
    }
    async timeZoneForTrip(tripId) {
      const trip = await Records.require(this.tripRepository.get(tripId), "Trip not found.");
      return trip.timeZone ?? Temporal.systemTimeZone();
    }
    requiredText(value, max, emptyMessage, longMessage, collapseWhitespace) {
      return Text.required(value, max, emptyMessage, longMessage, (message) => new RememberValidationError(message), collapseWhitespace);
    }
    optionalText(value, max, longMessage, collapseWhitespace = true) {
      return Text.optional(value, max, longMessage, (message) => new RememberValidationError(message), collapseWhitespace);
    }
  };

  // src/application/services/trips.ts
  var TripValidationError = class extends Error {
    constructor(message) {
      super(message);
      this.name = "TripValidationError";
    }
  };
  var STATUS_RANK = { active: 0, upcoming: 1, past: 2 };
  var TripService = class {
    constructor(repository, aggregateRepository) {
      this.repository = repository;
      this.aggregateRepository = aggregateRepository;
    }
    async catalog(filter = "all") {
      const trips = await this.repository.list();
      return {
        items: this.sortTrips(trips.filter((trip) => this.matchesFilter(trip, filter))),
        counts: this.countTrips(trips)
      };
    }
    get(id) {
      return this.repository.get(id);
    }
    async create(input) {
      const timestamp = Records.now();
      const trip = {
        id: Records.createId("trip"),
        ...this.validateAndNormalize(input),
        createdAt: timestamp,
        updatedAt: timestamp
      };
      await this.repository.save(trip);
      return trip;
    }
    async update(id, input) {
      const existing = await Records.require(this.repository.get(id), "Trip not found.");
      const trip = Records.patch(existing, { ...this.validateAndNormalize(input), updatedAt: Records.now() });
      await this.repository.save(trip);
      return trip;
    }
    delete(id) {
      return this.aggregateRepository.delete(id);
    }
    classify(trip, reference = /* @__PURE__ */ new Date()) {
      const today = typeof reference === "string" ? reference : Temporal.dateInTimeZone(reference, trip.timeZone ?? Temporal.systemTimeZone());
      return Temporal.classifyTrip(trip, today);
    }
    countTrips(trips) {
      const counts = { all: trips.length, active: 0, upcoming: 0, extended: 0, past: 0 };
      trips.forEach((trip) => {
        counts[this.classify(trip)] += 1;
        if (trip.kind === "extended")
          counts.extended += 1;
      });
      return counts;
    }
    matchesFilter(trip, filter) {
      if (filter === "all")
        return true;
      if (filter === "extended")
        return trip.kind === "extended";
      return this.classify(trip) === filter;
    }
    sortTrips(trips) {
      return [...trips].sort((a, b) => {
        const aStatus = this.classify(a);
        const bStatus = this.classify(b);
        const rankDifference = STATUS_RANK[aStatus] - STATUS_RANK[bStatus];
        if (rankDifference !== 0)
          return rankDifference;
        const byDate = aStatus === "past" && bStatus === "past" ? b.endDate.localeCompare(a.endDate) : a.startDate.localeCompare(b.startDate);
        return byDate || Text.compare(a.name, b.name);
      });
    }
    validateAndNormalize(input) {
      const name = Text.required(input.name, 120, "Give this trip a name.", "Keep the trip name under 120 characters.", (message) => new TripValidationError(message));
      if (input.kind !== "short" && input.kind !== "extended")
        throw new TripValidationError("Choose a valid trip type.");
      const kind = input.kind;
      if (!Dates.isIsoDate(input.startDate) || !Dates.isIsoDate(input.endDate))
        throw new TripValidationError("Choose valid start and end dates.");
      const startDate = input.startDate;
      const endDate = input.endDate;
      if (endDate < startDate)
        throw new TripValidationError("End date cannot be before the start date.");
      const timeZone = input.timeZone?.trim() || Temporal.systemTimeZone();
      if (!Temporal.isValidTimeZone(timeZone))
        throw new TripValidationError("Choose a valid IANA time zone, such as Asia/Kolkata or Europe/London.");
      return { name, kind, startDate, endDate, timeZone };
    }
  };

  // src/application/services/inbox.ts
  var InboxValidationError = class extends Error {
    constructor(message) {
      super(message);
      this.name = "InboxValidationError";
    }
  };
  function requireTrip(trip) {
    if (!trip)
      throw new InboxValidationError("Choose a trip for this destination.");
    return trip;
  }
  var InboxDestinationHandlers = class {
    constructor(services) {
      const tripHandler = (label2, move) => ({
        label: label2,
        tripRequired: true,
        move: (item, input, trip) => move(item, input, requireTrip(trip))
      });
      this.handlers = /* @__PURE__ */ new Map([
        ["preparation", tripHandler("Preparation", (item, _input, trip) => services.preparation.create(trip.id, { title: item.content }))],
        ["task", tripHandler("Task", (item, _input, trip) => services.tasks.create(trip.id, { title: item.content }))],
        ["packing", tripHandler("Packing", (item, _input, trip) => services.packing.add(trip.id, { name: item.content, quantity: 1, acquiredDuringTrip: false }))],
        ["itinerary", tripHandler("Itinerary", async (item, input, trip) => {
          if (!input.startsAtLocal?.trim())
            throw new InboxValidationError("Add when this event happens.");
          return services.itinerary.create(trip.id, { title: item.content, startsAtLocal: input.startsAtLocal });
        })],
        ["goal", tripHandler("Goal", (item, _input, trip) => services.goalsHabits.createGoal(trip.id, { title: item.content }))],
        ["habit", tripHandler("Habit", (item, input, trip) => services.goalsHabits.createHabit(trip.id, { title: item.content, cadence: input.cadence ?? "flexible" }))],
        ["note", tripHandler("Remember · Note", (item, _input, trip) => services.remember.createJournalEntry(trip.id, { type: "note", content: item.content }))],
        ["person", tripHandler("Remember · Person", (item, _input, trip) => services.remember.createEncounter(trip.id, { name: item.content }))],
        ["place", tripHandler("Remember · Place", (item, _input, trip) => services.remember.createPlaceVisit(trip.id, { name: item.content }))],
        ["expense", tripHandler("Money · Expense", async (item, input, trip) => {
          if (input.amount === void 0)
            throw new InboxValidationError("Add the expense amount.");
          return services.money.createExpense(trip.id, {
            amount: input.amount,
            ...input.categoryName?.trim() ? { categoryName: input.categoryName } : {},
            note: item.content
          });
        })],
        ["document", {
          label: "Document",
          tripRequired: false,
          move: (item, input) => services.documents.create({
            title: item.content,
            kind: input.documentKind ?? "other",
            reusable: input.documentScope !== "trip",
            ...input.documentScope === "trip" && input.tripId ? { tripId: input.tripId } : {},
            ...input.documentReference?.trim() ? { referenceNumber: input.documentReference } : {},
            ...input.documentUrl?.trim() ? { externalUrl: input.documentUrl } : {},
            ...input.documentNotes?.trim() ? { notes: input.documentNotes } : {}
          })
        }]
      ]);
    }
    has(destination2) {
      return this.handlers.has(destination2);
    }
    requiresTrip(destination2) {
      return this.require(destination2).tripRequired;
    }
    move(destination2, item, input, trip) {
      return this.require(destination2).move(item, input, trip);
    }
    label(destination2) {
      return this.require(destination2).label;
    }
    require(destination2) {
      const handler = this.handlers.get(destination2);
      if (!handler)
        throw new InboxValidationError("Choose where this Inbox item belongs.");
      return handler;
    }
  };
  var InboxService = class {
    constructor(repository, trips, destinations) {
      this.repository = repository;
      this.trips = trips;
      this.destinations = destinations;
    }
    async catalog() {
      const [items, tripCatalog] = await Promise.all([this.repository.list(), this.trips.catalog("all")]);
      return {
        items: [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        trips: tripCatalog.items
      };
    }
    async capture(contentValue) {
      const timestamp = Records.now();
      const item = {
        id: Records.createId("inbox"),
        content: this.validateContent(contentValue),
        createdAt: timestamp,
        updatedAt: timestamp
      };
      await this.repository.save(item);
      return item;
    }
    async update(id, contentValue) {
      const existing = await this.requireItem(id);
      const item = Records.patch(existing, { content: this.validateContent(contentValue), updatedAt: Records.now() });
      await this.repository.save(item);
      return item;
    }
    delete(id) {
      return this.repository.delete(id);
    }
    async organize(id, input) {
      const item = await this.requireItem(id);
      if (!this.destinations.has(input.destination))
        throw new InboxValidationError("Choose where this Inbox item belongs.");
      let trip;
      if (this.destinations.requiresTrip(input.destination)) {
        if (!input.tripId)
          throw new InboxValidationError("Choose a trip for this destination.");
        trip = await this.trips.get(input.tripId);
        if (!trip)
          throw new InboxValidationError("Choose a valid trip.");
      }
      await this.destinations.move(input.destination, item, input, trip);
      await this.repository.delete(item.id);
    }
    destinationLabel(destination2) {
      return this.destinations.label(destination2);
    }
    validateContent(value) {
      const content2 = value.replace(/\r\n?/g, "\n").trim();
      if (!content2)
        throw new InboxValidationError("Capture something before adding it.");
      if (content2.length > 1200)
        throw new InboxValidationError("Keep an Inbox item under 1,200 characters.");
      return content2;
    }
    requireItem(id) {
      return Records.require(this.repository.get(id), "Inbox item not found.");
    }
  };

  // src/application/services/money.ts
  var MoneyValidationError = class extends Error {
    constructor(message) {
      super(message);
      this.name = "MoneyValidationError";
    }
  };
  var MoneyService = class {
    constructor(settingsRepository, categoryRepository, categoryBudgetRepository, expenseRepository, payableRepository, appSettingsRepository, itineraryRepository, tripRepository) {
      this.settingsRepository = settingsRepository;
      this.categoryRepository = categoryRepository;
      this.categoryBudgetRepository = categoryBudgetRepository;
      this.expenseRepository = expenseRepository;
      this.payableRepository = payableRepository;
      this.appSettingsRepository = appSettingsRepository;
      this.itineraryRepository = itineraryRepository;
      this.tripRepository = tripRepository;
    }
    async catalog(tripId, now2 = /* @__PURE__ */ new Date()) {
      const [moneySettings, expenseCategories, categoryBudgets, expenses, payables, defaultCurrency, trip] = await Promise.all([
        this.settingsRepository.get(tripId),
        this.categoryRepository.list(),
        this.categoryBudgetRepository.listForTrip(tripId),
        this.expenseRepository.listForTrip(tripId),
        this.payableRepository.listForTrip(tripId),
        this.appSettingsRepository.getDefaultCurrency(),
        this.tripRepository.get(tripId)
      ]);
      return TripSelectors.selectMoneySummary({
        tripId,
        moneySettings,
        expenseCategories,
        categoryBudgets,
        expenses,
        payables,
        defaultCurrency
      }, now2, trip?.timeZone ?? Temporal.systemTimeZone());
    }
    async saveSettings(tripId, input) {
      const [existing, categoryBudgets, expenses, payables] = await Promise.all([
        this.settingsRepository.get(tripId),
        this.categoryBudgetRepository.listForTrip(tripId),
        this.expenseRepository.listForTrip(tripId),
        this.payableRepository.listForTrip(tripId)
      ]);
      const hasMoneyData = existing?.budgetAmount !== void 0 || categoryBudgets.length > 0 || expenses.length > 0 || payables.length > 0;
      const currency = this.validateCurrency(input.currency);
      if (hasMoneyData) {
        const canonicalCurrency = existing?.currency ?? this.validateCurrency(await this.appSettingsRepository.getDefaultCurrency());
        if (currency !== canonicalCurrency)
          throw new MoneyValidationError(`Trip currency is locked to ${canonicalCurrency} while Money records exist. Clear the trip budget, category budgets, expenses and planned payments before changing it.`);
      }
      const timestamp = Records.now();
      const next = Records.patch(
        { tripId, currency, createdAt: existing?.createdAt ?? timestamp, updatedAt: timestamp },
        { budgetAmount: input.budgetAmount === void 0 ? void 0 : this.validateNonNegativeAmount(input.budgetAmount, "Trip budget") }
      );
      await this.settingsRepository.save(next);
      return next;
    }
    async saveCategoryBudget(tripId, input) {
      const categoryName = this.validateCategoryName(input.categoryName);
      const amount = this.validatePositiveAmount(input.amount, "Category budget");
      const [categoryState, settingsState, budgets] = await Promise.all([
        this.prepareCategory(categoryName),
        this.ensureCanonicalSettingsForWrite(tripId),
        this.categoryBudgetRepository.listForTrip(tripId)
      ]);
      const category = categoryState.record;
      const existing = budgets.find((budget2) => budget2.categoryId === category.id);
      const timestamp = Records.now();
      const budget = existing ? { ...existing, amount, updatedAt: timestamp } : { id: Records.createId("category-budget"), tripId, categoryId: category.id, amount, createdAt: timestamp, updatedAt: timestamp };
      await this.settingsRepository.saveCategoryBudget(this.createdOnly(settingsState), this.createdOnly(categoryState), budget);
      return budget;
    }
    async deleteCategoryBudget(id) {
      const budget = await this.categoryBudgetRepository.get(id);
      if (!budget) return;
      await this.categoryBudgetRepository.delete(id);
      await this.cleanupCategoryIfUnused(budget.categoryId);
    }
    async createExpense(tripId, input) {
      const trip = await Records.require(this.tripRepository.get(tripId), "Trip not found.");
      const { categoryName, amount, occurredOn, ...details } = this.normalizeExpense(input, Temporal.dateInTimeZone(/* @__PURE__ */ new Date(), trip.timeZone ?? Temporal.systemTimeZone()));
      const [categoryState, settingsState] = await Promise.all([
        categoryName ? this.prepareCategory(categoryName) : Promise.resolve(void 0),
        this.ensureCanonicalSettingsForWrite(tripId)
      ]);
      const timestamp = Records.now();
      const expense2 = Records.patch(
        { id: Records.createId("expense"), tripId, amount, occurredOn, createdAt: timestamp, updatedAt: timestamp },
        { categoryId: categoryState?.record.id, ...details }
      );
      await this.settingsRepository.saveExpense(this.createdOnly(settingsState), this.createdOnly(categoryState), expense2);
      return expense2;
    }
    async updateExpense(id, input) {
      const existing = await Records.require(this.expenseRepository.get(id), "Expense not found.");
      const { categoryName, ...fields } = this.normalizeExpense(input, existing.occurredOn);
      const [categoryState, settingsState] = await Promise.all([
        categoryName ? this.prepareCategory(categoryName) : Promise.resolve(void 0),
        this.ensureCanonicalSettingsForWrite(existing.tripId)
      ]);
      const expense2 = Records.patch(existing, { ...fields, categoryId: categoryState?.record.id, updatedAt: Records.now() });
      await this.settingsRepository.saveExpense(this.createdOnly(settingsState), this.createdOnly(categoryState), expense2);
      if (existing.categoryId && existing.categoryId !== expense2.categoryId)
        await this.cleanupCategoryIfUnused(existing.categoryId);
      return expense2;
    }
    /** Removes spending, and says what went with it, so `restoreExpense` can put it back exactly. */
    async deleteExpense(id) {
      const expense2 = await this.expenseRepository.get(id);
      if (!expense2)
        return void 0;
      const category = expense2.categoryId ? await this.categoryRepository.get(expense2.categoryId) : void 0;
      const timestamp = Records.now();
      const [events, payables] = await Promise.all([
        this.itineraryRepository.listForTrip(expense2.tripId),
        this.payableRepository.listForTrip(expense2.tripId)
      ]);
      const changedEvents = events.filter((event) => (event.expenseIds ?? []).includes(id)).map((event) => Records.patch(event, { expenseIds: (event.expenseIds ?? []).filter((expenseId) => expenseId !== id), updatedAt: timestamp }));
      const changedPayables = payables.filter((payable) => payable.expenseId === id).map((payable) => Records.patch(payable, { expenseId: void 0, updatedAt: timestamp }));
      await this.expenseRepository.deleteWithReferenceUpdates(id, changedEvents, changedPayables);
      if (expense2.categoryId)
        await this.cleanupCategoryIfUnused(expense2.categoryId);
      return { expense: expense2, ...category ? { category } : {}, eventIds: changedEvents.map((event) => event.id), payableIds: changedPayables.map((payable) => payable.id) };
    }
    /** Puts removed spending back with its own identity, its category and its links, in one write. */
    async restoreExpense(removed) {
      const { expense: expense2 } = removed;
      const [category, events, payables] = await Promise.all([
        removed.category && !await this.categoryRepository.get(removed.category.id) ? Promise.resolve(removed.category) : Promise.resolve(void 0),
        this.itineraryRepository.listForTrip(expense2.tripId),
        this.payableRepository.listForTrip(expense2.tripId)
      ]);
      const timestamp = Records.now();
      const relinkedEvents = events.filter((event) => removed.eventIds.includes(event.id)).map((event) => Records.patch(event, { expenseIds: [.../* @__PURE__ */ new Set([...event.expenseIds ?? [], expense2.id])], updatedAt: timestamp }));
      const relinkedPayables = payables.filter((payable) => removed.payableIds.includes(payable.id)).map((payable) => Records.patch(payable, { expenseId: expense2.id, updatedAt: timestamp }));
      await this.expenseRepository.restoreWithReferences(expense2, category, relinkedEvents, relinkedPayables);
    }
    async createPayable(tripId, input) {
      const { categoryName, title, ...details } = this.normalizePayable(input);
      const [categoryState, settingsState] = await Promise.all([
        categoryName ? this.prepareCategory(categoryName) : Promise.resolve(void 0),
        this.ensureCanonicalSettingsForWrite(tripId)
      ]);
      const timestamp = Records.now();
      const payable = Records.patch(
        { id: Records.createId("payable"), tripId, title, paid: false, createdAt: timestamp, updatedAt: timestamp },
        { categoryId: categoryState?.record.id, ...details }
      );
      await this.settingsRepository.savePayable(this.createdOnly(settingsState), this.createdOnly(categoryState), payable);
      return payable;
    }
    /** Changes a payment still to make (or already made): what, how much, when, its category and notes. */
    async updatePayable(id, input) {
      const existing = await Records.require(this.payableRepository.get(id), "Payment not found.");
      const { categoryName, title, ...details } = this.normalizePayable(input);
      const categoryState = categoryName ? await this.prepareCategory(categoryName) : void 0;
      const next = Records.patch(existing, {
        title,
        amount: details.amount,
        dueDate: details.dueDate,
        notes: details.notes,
        categoryId: categoryState?.record.id,
        updatedAt: Records.now()
      });
      await this.settingsRepository.savePayable(void 0, this.createdOnly(categoryState), next);
      if (existing.categoryId && existing.categoryId !== next.categoryId) await this.cleanupCategoryIfUnused(existing.categoryId);
      return next;
    }
    /** Removes money to pay, and says what went with it, so `restorePayable` can put it back exactly. */
    async deletePayable(id) {
      const payable = await this.payableRepository.get(id);
      if (!payable) return void 0;
      const category = payable.categoryId ? await this.categoryRepository.get(payable.categoryId) : void 0;
      await this.payableRepository.delete(id);
      if (payable.categoryId)
        await this.cleanupCategoryIfUnused(payable.categoryId);
      return { payable, ...category ? { category } : {} };
    }
    async restorePayable(removed) {
      const category = removed.category && !await this.categoryRepository.get(removed.category.id) ? removed.category : void 0;
      await this.payableRepository.restore(removed.payable, category);
    }
    async setPayablePaid(id, paid, createExpense = false) {
      const existing = await Records.require(this.payableRepository.get(id), "Payment not found.");
      if (!paid && existing.expenseId && await this.expenseRepository.get(existing.expenseId)) {
        throw new MoneyValidationError("This payment is linked to an expense. Remove that expense before marking it unpaid.");
      }
      const settingsState = await this.ensureCanonicalSettingsForWrite(existing.tripId);
      const timestamp = Records.now();
      const next = Records.patch(existing, { paid, updatedAt: timestamp });
      if (paid && createExpense && !next.expenseId) {
        if (next.amount === void 0)
          throw new MoneyValidationError("Add an amount before recording this payment as an expense.");
        const trip = await this.tripRepository.get(next.tripId);
        const expense2 = Records.patch({
          id: Records.createId("expense"),
          tripId: next.tripId,
          amount: next.amount,
          occurredOn: Temporal.dateInTimeZone(/* @__PURE__ */ new Date(), trip?.timeZone ?? Temporal.systemTimeZone()),
          note: `Paid: ${next.title}`,
          createdAt: timestamp,
          updatedAt: timestamp
        }, { categoryId: next.categoryId });
        const linked = Records.patch(next, { expenseId: expense2.id });
        if (settingsState.created)
          await this.settingsRepository.savePaidExpense(settingsState.record, linked, expense2);
        else
          await this.payableRepository.savePaidWithExpense(linked, expense2);
        return linked;
      }
      if (settingsState.created)
        await this.settingsRepository.savePayable(settingsState.record, void 0, next);
      else
        await this.payableRepository.save(next);
      return next;
    }
    async renameCategory(categoryId, name) {
      const existing = await Records.require(this.categoryRepository.get(categoryId), "Expense category not found.");
      const normalized = this.validateCategoryName(name);
      const targetKey = Text.key(normalized);
      const collision = (await this.categoryRepository.list()).find((category) => category.id !== categoryId && Text.key(category.name) === targetKey);
      if (collision)
        throw new MoneyValidationError(`A category named ${collision.name} already exists.`);
      if (existing.name === normalized)
        return existing;
      const next = Records.patch(existing, { name: normalized, updatedAt: Records.now() });
      await this.categoryRepository.save(next);
      return next;
    }
    async deleteCategory(categoryId) {
      await Records.require(this.categoryRepository.get(categoryId), "Expense category not found.");
      const referenceCount = await this.categoryReferenceCount(categoryId);
      if (referenceCount > 0)
        throw new MoneyValidationError(`This category is still used by ${referenceCount} Money record${referenceCount === 1 ? "" : "s"}. Remove or reassign those references first.`);
      await this.categoryRepository.delete(categoryId);
    }
    async ensureCanonicalSettingsForWrite(tripId) {
      const existing = await this.settingsRepository.get(tripId);
      if (existing) return { record: existing, created: false };
      const currency = this.validateCurrency(await this.appSettingsRepository.getDefaultCurrency());
      const timestamp = Records.now();
      return { record: { tripId, currency, createdAt: timestamp, updatedAt: timestamp }, created: true };
    }
    /** The record to write alongside the main one: only when it was created for this write. */
    createdOnly(state) {
      return state?.created ? state.record : void 0;
    }
    normalizePayable(input) {
      const categoryName = input.categoryName?.trim();
      return {
        title: Text.required(input.title, 180, "Add what needs to be paid.", "Keep the payment title under 180 characters.", (message) => new MoneyValidationError(message)),
        amount: input.amount === void 0 ? void 0 : this.validatePositiveAmount(input.amount, "Payment amount"),
        categoryName: categoryName ? this.validateCategoryName(categoryName) : void 0,
        dueDate: input.dueDate?.trim() ? this.validateDate(input.dueDate) : void 0,
        notes: this.optionalText(input.notes, 1200, "Keep payment notes under 1,200 characters.", false)
      };
    }
    normalizeExpense(input, defaultOccurredOn) {
      const categoryName = input.categoryName?.trim();
      return {
        amount: this.validatePositiveAmount(input.amount, "Expense amount"),
        occurredOn: this.validateDate(input.occurredOn ?? defaultOccurredOn),
        categoryName: categoryName ? this.validateCategoryName(categoryName) : void 0,
        place: this.optionalText(input.place, 180, "Keep the place under 180 characters."),
        note: this.optionalText(input.note, 1200, "Keep the expense note under 1,200 characters.", false),
        paymentMethod: this.optionalText(input.paymentMethod, 100, "Keep the payment method under 100 characters.")
      };
    }
    async categoryReferenceCount(categoryId) {
      const [budgets, expenses, payables] = await Promise.all([
        this.categoryBudgetRepository.listForCategory(categoryId),
        this.expenseRepository.listForCategory(categoryId),
        this.payableRepository.listForCategory(categoryId)
      ]);
      return budgets.length + expenses.length + payables.length;
    }
    async cleanupCategoryIfUnused(categoryId) {
      if (!categoryId) return;
      if (await this.categoryReferenceCount(categoryId) === 0)
        await this.categoryRepository.delete(categoryId);
    }
    async prepareCategory(name) {
      const index = Reusable.indexByName(await this.categoryRepository.list(), (category) => category.name);
      const existing = index.get(Text.key(name));
      if (existing) return { record: existing, created: false };
      const timestamp = Records.now();
      return { record: { id: Records.createId("expense-category"), name, createdAt: timestamp, updatedAt: timestamp }, created: true };
    }
    validateCategoryName(value) {
      return Text.required(value, 80, "Add a category name.", "Keep the category under 80 characters.", (message) => new MoneyValidationError(message));
    }
    validateCurrency(value) {
      const normalized = normalizeTwoDecimalCurrencyCode(value);
      if (!normalized)
        throw new MoneyValidationError("Use a supported three-letter currency with two decimal places, such as INR, USD or EUR.");
      return normalized;
    }
    validatePositiveAmount(value, label2) {
      if (value === void 0 || !Number.isFinite(value) || value <= 0 || value > DATA_LIMITS.moneyAmount)
        throw new MoneyValidationError(`${label2} must be greater than zero.`);
      return Math.round(value * 100) / 100;
    }
    validateNonNegativeAmount(value, label2) {
      if (!Number.isFinite(value) || value < 0 || value > DATA_LIMITS.moneyAmount)
        throw new MoneyValidationError(`${label2} must be zero or greater.`);
      return Math.round(value * 100) / 100;
    }
    validateDate(value) {
      if (!Dates.isIsoDate(value))
        throw new MoneyValidationError("Choose a valid expense date.");
      return value;
    }
    optionalText(value, max, message, collapseWhitespace = true) {
      return Text.optional(value, max, message, (error) => new MoneyValidationError(error), collapseWhitespace);
    }
  };

  // src/application/services/resources.ts
  var PeopleService = class {
    constructor(people, encounters, itinerary) {
      this.people = people;
      this.encounters = encounters;
      this.itinerary = itinerary;
    }
    async catalog() {
      const [people, encounters, itinerary] = await Promise.all([this.people.list(), this.encounters.list(), this.itinerary.list()]);
      const usage = /* @__PURE__ */ new Map();
      const entryFor = (personId) => {
        const entry = usage.get(personId) ?? { trips: /* @__PURE__ */ new Set(), encounters: 0, itinerary: 0 };
        usage.set(personId, entry);
        return entry;
      };
      encounters.forEach((encounter) => {
        const entry = entryFor(encounter.personId);
        entry.trips.add(encounter.tripId);
        entry.encounters += 1;
      });
      itinerary.forEach((event) => event.personIds.forEach((personId) => {
        const entry = entryFor(personId);
        entry.trips.add(event.tripId);
        entry.itinerary += 1;
      }));
      return people.map((person2) => {
        const personUsage = usage.get(person2.id);
        return { person: person2, tripCount: personUsage?.trips.size ?? 0, encounterCount: personUsage?.encounters ?? 0, itineraryCount: personUsage?.itinerary ?? 0 };
      }).sort((a, b) => Text.compare(a.person.name, b.person.name));
    }
    async create(input) {
      const { name, details } = this.normalize(input);
      const timestamp = Records.now();
      const person2 = Records.patch({ id: Records.createId("person"), name, createdAt: timestamp, updatedAt: timestamp }, details);
      await this.people.save(person2);
      return person2;
    }
    /** The people with these names: someone already known is found again, anyone new is added. */
    async idsFor(names) {
      const known = await this.people.list();
      const ids = [];
      for (const raw of names) {
        const name = ResourceValidation.requiredName(raw, 120, "Add the person's name.");
        const match = known.find((person3) => Text.key(person3.name) === Text.key(name));
        const person2 = match ?? await this.create({ name });
        if (!match) known.push(person2);
        if (!ids.includes(person2.id)) ids.push(person2.id);
      }
      return ids;
    }
    /** Someone's phone number or email, kept with them: someone known is found again, anyone new is added. */
    async keepContact(name, contact, detail) {
      const [id] = await this.idsFor([name]);
      const { id: _, createdAt: __, updatedAt: ___, ...kept2 } = await Records.require(this.people.get(id), "Person not found.");
      return this.update(id, { ...kept2, ...contact, ...detail && !kept2.notes ? { notes: detail } : {} });
    }
    async update(id, input) {
      const existing = await Records.require(this.people.get(id), "Person not found.");
      const { name, details } = this.normalize(input);
      const person2 = Records.patch(existing, { name, ...details, updatedAt: Records.now() });
      await this.people.save(person2);
      return person2;
    }
    async delete(id) {
      const [encounters, itinerary] = await Promise.all([this.encounters.list(), this.itinerary.list()]);
      if (encounters.some((entry) => entry.personId === id) || itinerary.some((event) => event.personIds.includes(id)))
        throw new ResourceValidationError("This person is still referenced by a trip. Remove those trip relationships before deleting the permanent contact.");
      await this.people.delete(id);
    }
    normalize(input) {
      const name = ResourceValidation.requiredName(input.name, 120, "Add the person's name.");
      const email = ResourceValidation.optionalText(input.email, 180, "Keep the email under 180 characters.");
      if (email && !/^\S+@\S+\.\S+$/.test(email)) throw new ResourceValidationError("Enter a valid email address or leave it blank.");
      const socialLink = ResourceValidation.optionalText(input.socialLink, 500, "Keep the social link under 500 characters.", false);
      if (socialLink && !/^https?:\/\//i.test(socialLink)) throw new ResourceValidationError("Social links must start with http:// or https://.");
      return {
        name,
        details: {
          phone: ResourceValidation.optionalText(input.phone, 80, "Keep the phone number under 80 characters."),
          email,
          otherContact: ResourceValidation.optionalText(input.otherContact, 240, "Keep other contact details under 240 characters."),
          socialLink,
          notes: ResourceValidation.optionalText(input.notes, 1500, "Keep person notes under 1,500 characters.", false)
        }
      };
    }
  };
  var DOCUMENT_KINDS = ["passport", "ticket", "booking", "insurance", "permit", "other"];
  var DocumentService = class {
    constructor(documents, itinerary, trips) {
      this.documents = documents;
      this.itinerary = itinerary;
      this.trips = trips;
    }
    list() {
      return this.documents.list();
    }
    async catalog() {
      const [documents, itinerary, trips] = await Promise.all([this.documents.list(), this.itinerary.list(), this.trips.list()]);
      const usage = /* @__PURE__ */ new Map();
      itinerary.forEach((event) => event.documentIds.forEach((documentId) => {
        const entry = usage.get(documentId) ?? { trips: /* @__PURE__ */ new Set(), itinerary: 0 };
        entry.trips.add(event.tripId);
        entry.itinerary += 1;
        usage.set(documentId, entry);
      }));
      const tripById = new Map(trips.map((trip) => [trip.id, trip]));
      return documents.map((document2) => {
        const documentUsage = usage.get(document2.id);
        const ownerTrip = document2.reusable === false ? tripById.get(document2.tripId) : void 0;
        return {
          document: document2,
          scope: document2.reusable === false ? "trip" : "global",
          ...ownerTrip ? { ownerTrip } : {},
          tripCount: documentUsage?.trips.size ?? 0,
          itineraryCount: documentUsage?.itinerary ?? 0
        };
      }).sort((a, b) => Text.compare(a.document.title, b.document.title));
    }
    async create(input) {
      const [normalized, lifecycle, existing] = await Promise.all([
        Promise.resolve(this.normalize(input)),
        this.normalizeLifecycle(input),
        this.documents.list()
      ]);
      this.assertUnique(existing, lifecycle, normalized.title);
      const timestamp = Records.now();
      const id = Records.createId("document");
      const base = lifecycle.reusable ? { id, title: normalized.title, kind: normalized.kind, reusable: true, createdAt: timestamp, updatedAt: timestamp } : { id, title: normalized.title, kind: normalized.kind, reusable: false, tripId: lifecycle.tripId, createdAt: timestamp, updatedAt: timestamp };
      const document2 = Records.patch(base, normalized.details);
      await this.documents.save(document2);
      return document2;
    }
    createTripDocument(tripId, input) {
      return this.create({ ...input, reusable: false, tripId });
    }
    async update(id, input) {
      const existing = await Records.require(this.documents.get(id), "Document not found.");
      const normalized = this.normalize(input);
      const lifecycle = existing.reusable === false ? { reusable: false, tripId: existing.tripId } : { reusable: true };
      this.assertUnique(await this.documents.list(), lifecycle, normalized.title, id);
      const document2 = Records.patch(existing, { title: normalized.title, kind: normalized.kind, ...normalized.details, updatedAt: Records.now() });
      await this.documents.save(document2);
      return document2;
    }
    async resolveForItinerary(tripId, titles) {
      if (titles.length === 0)
        return [];
      if (!await this.trips.get(tripId))
        throw new ResourceValidationError("Trip not found for related documents.");
      const documents = await this.documents.list();
      const index = (records2) => Reusable.indexByName(records2, (document2) => document2.title);
      const tripDocuments = index(documents.filter((document2) => document2.reusable === false && document2.tripId === tripId));
      const reusableDocuments = index(documents.filter((document2) => document2.reusable !== false));
      const ids = [];
      for (const title of titles) {
        const key3 = Text.key(title);
        const existing = tripDocuments.get(key3) ?? reusableDocuments.get(key3);
        if (existing) {
          ids.push(existing.id);
          continue;
        }
        const created = await this.createTripDocument(tripId, { title, kind: "other" });
        tripDocuments.set(key3, created);
        ids.push(created.id);
      }
      return ids;
    }
    async delete(id) {
      if ((await this.itinerary.list()).some((event) => event.documentIds.includes(id)))
        throw new ResourceValidationError("This document is still linked to an itinerary event. Remove that relationship before deleting the document record.");
      await this.documents.delete(id);
    }
    normalize(input) {
      const kind = oneOf(input.kind ?? "other", DOCUMENT_KINDS, () => new ResourceValidationError("Choose a valid document type."));
      const title = ResourceValidation.requiredName(input.title, 180, "Add a document title.");
      const rawUrl = ResourceValidation.optionalText(input.externalUrl, 1e3, "Keep the link under 1,000 characters.", false);
      let externalUrl;
      if (rawUrl) {
        let url;
        try {
          url = new URL(rawUrl);
        } catch {
          throw new ResourceValidationError("Enter a valid http or https link.");
        }
        if (url.protocol !== "http:" && url.protocol !== "https:") throw new ResourceValidationError("Document links must use http or https.");
        externalUrl = url.toString();
      }
      return {
        title,
        kind,
        details: {
          referenceNumber: ResourceValidation.optionalText(input.referenceNumber, 180, "Keep the reference under 180 characters."),
          externalUrl,
          notes: ResourceValidation.optionalText(input.notes, 1500, "Keep document notes under 1,500 characters.", false)
        }
      };
    }
    async normalizeLifecycle(input) {
      if (input.reusable !== false)
        return { reusable: true };
      const tripId = String(input.tripId ?? "").trim();
      if (!tripId)
        throw new ResourceValidationError("Choose a trip for a trip-specific document.");
      if (!await this.trips.get(tripId))
        throw new ResourceValidationError("Choose a valid trip for this document.");
      return { reusable: false, tripId };
    }
    sameScope(document2, lifecycle) {
      if (lifecycle.reusable)
        return document2.reusable !== false;
      return document2.reusable === false && document2.tripId === lifecycle.tripId;
    }
    assertUnique(documents, lifecycle, title, exceptId) {
      ResourceValidation.unique(
        documents.filter((document2) => this.sameScope(document2, lifecycle)).map((document2) => ({ id: document2.id, name: document2.title })),
        title,
        exceptId
      );
    }
  };
  var SettingsService = class {
    constructor(settings) {
      this.settings = settings;
    }
    getDefaultCurrency() {
      return this.settings.getDefaultCurrency();
    }
    async setDefaultCurrency(value) {
      const currency = normalizeTwoDecimalCurrencyCode(value);
      if (!currency) throw new ResourceValidationError("Use a supported three-letter currency with two decimal places, such as INR, USD or EUR.");
      await this.settings.setDefaultCurrency(currency);
      return currency;
    }
  };

  // src/application/services/backup.ts
  var BackupService = class {
    constructor(backupRepository, settings, codec) {
      this.backupRepository = backupRepository;
      this.settings = settings;
      this.codec = codec;
    }
    summary() {
      return this.backupRepository.summary();
    }
    async exportBackup(themePreference) {
      const contract = this.backupRepository.backupContract();
      return {
        format: contract.format,
        formatVersion: contract.formatVersion,
        databaseSchemaVersion: this.backupRepository.databaseVersion(),
        exportedAt: Records.now(),
        settings: { themePreference, defaultCurrency: await this.settings.getDefaultCurrency() },
        data: await this.backupRepository.exportData()
      };
    }
    encodeBackup(backup) {
      return this.codec.encode(backup);
    }
    parse(text) {
      let value;
      try {
        value = this.codec.decode(text);
      } catch {
        throw new Error("Backup is not valid JSON.");
      }
      return this.backupRepository.validateBackup(value);
    }
    inspectBackup(text) {
      const backup = this.parse(text);
      const defaultCurrency = normalizeTwoDecimalCurrencyCode(backup.settings.defaultCurrency);
      if (!defaultCurrency) throw new Error("Backup default currency is not supported by the current two-decimal Money model.");
      const recordCount = Object.values(backup.data).reduce((total, records2) => total + records2.length, 0);
      return {
        backup,
        recordCount,
        tripCount: backup.data.trips.length,
        exportedAt: backup.exportedAt,
        defaultCurrency,
        themePreference: backup.settings.themePreference
      };
    }
    async restoreBackup(text) {
      const { backup, ...result } = this.inspectBackup(text);
      await this.backupRepository.restoreData(backup.data, result.defaultCurrency);
      return result;
    }
  };

  // src/application/services/safety-net.ts
  var CHECKPOINT_LIMIT = 12;
  var CHECKPOINT_MERGE_MS = 60 * 60 * 1e3;
  var EXPORT_NUDGE_DAYS = 14;
  var DAY_MS = 24 * 60 * 60 * 1e3;
  function fingerprint(text) {
    let hash = 2166136261;
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(16).padStart(8, "0");
  }
  var SafetyNetService = class {
    constructor(backups, checkpoints, settings, themePreference, changes) {
      this.backups = backups;
      this.checkpoints = checkpoints;
      this.settings = settings;
      this.themePreference = themePreference;
      this.changes = changes;
    }
    async capture(now2 = /* @__PURE__ */ new Date()) {
      const mark = this.changes?.();
      if (mark !== void 0 && mark === this.capturedAt)
        return "unchanged";
      const result = await this.captureNow(now2);
      this.capturedAt = mark;
      return result;
    }
    async captureNow(now2) {
      const envelope = await this.backups.exportBackup(this.themePreference());
      const recordCount = countRecords(envelope);
      if (recordCount === 0)
        return "empty";
      const print = fingerprint(JSON.stringify(envelope.data));
      const latest = await this.checkpoints.latest();
      if (latest?.payload.fingerprint === print)
        return "unchanged";
      if (latest && now2.getTime() - Date.parse(latest.createdAt) < CHECKPOINT_MERGE_MS)
        await this.checkpoints.delete(latest.id);
      await this.checkpoints.save({
        id: Records.createId("checkpoint"),
        createdAt: now2.toISOString(),
        payload: { fingerprint: print, recordCount, tripCount: envelope.data.trips.length, envelope }
      });
      await this.prune();
      return "saved";
    }
    async list() {
      return (await this.checkpoints.list()).map(summarize2);
    }
    /** Restores a snapshot. The current state is captured first, so a restore can itself be undone. */
    async restore(id, now2 = /* @__PURE__ */ new Date()) {
      const checkpoint = await Records.require(this.checkpoints.get(id), "That snapshot is no longer available.");
      await this.capture(now2);
      return this.backups.restoreBackup(this.backups.encodeBackup(checkpoint.payload.envelope));
    }
    async markExported(now2 = /* @__PURE__ */ new Date()) {
      await this.settings.setLastExportedAt(now2.toISOString());
    }
    async status(now2 = /* @__PURE__ */ new Date()) {
      const [latest, lastExportedAt, summary] = await Promise.all([
        this.checkpoints.latest(),
        this.settings.getLastExportedAt(),
        this.backups.summary()
      ]);
      const recordCount = summary.recordCount;
      const daysSinceExport = lastExportedAt === void 0 ? void 0 : Math.floor((now2.getTime() - Date.parse(lastExportedAt)) / DAY_MS);
      const changedSinceExport = lastExportedAt === void 0 || latest !== void 0 && latest.createdAt > lastExportedAt;
      return {
        recordCount,
        ...latest ? { lastCheckpointAt: latest.createdAt } : {},
        ...lastExportedAt !== void 0 ? { lastExportedAt } : {},
        ...daysSinceExport !== void 0 ? { daysSinceExport } : {},
        suggestExport: recordCount > 0 && changedSinceExport && (daysSinceExport === void 0 || daysSinceExport >= EXPORT_NUDGE_DAYS)
      };
    }
    async prune() {
      const all = await this.checkpoints.list();
      await Promise.all(all.slice(CHECKPOINT_LIMIT).map((checkpoint) => this.checkpoints.delete(checkpoint.id)));
    }
  };
  function countRecords(envelope) {
    return Object.values(envelope.data).reduce((total, records2) => total + records2.length, 0);
  }
  function summarize2(checkpoint) {
    return {
      id: checkpoint.id,
      createdAt: checkpoint.createdAt,
      recordCount: checkpoint.payload.recordCount,
      tripCount: checkpoint.payload.tripCount
    };
  }

  // src/application/services/journey.ts
  var UNSETTLED_STATES = /* @__PURE__ */ new Set(["packed", "with-me", "return-packed"]);
  var JourneyService = class {
    constructor(trips, loader, items, tripItems, inbox) {
      this.trips = trips;
      this.loader = loader;
      this.items = items;
      this.tripItems = tripItems;
      this.inbox = inbox;
    }
    async journey(tripId, now2 = /* @__PURE__ */ new Date(), mode) {
      const trip = await this.trips.get(tripId);
      if (!trip) return void 0;
      const [snapshot, allTripItems] = await Promise.all([this.loader.load(trip.id, "journey"), this.tripItems.list()]);
      return selectJourney(snapshot, trip, now2, { allTripItems, ...mode ? { mode } : {} });
    }
    async home(now2 = /* @__PURE__ */ new Date()) {
      const [catalog, allTripItems, items, inboxItems] = await Promise.all([
        this.trips.catalog("all"),
        this.tripItems.list(),
        this.items.list(),
        this.inbox.list()
      ]);
      const unsettled = new Set(allTripItems.filter((entry) => UNSETTLED_STATES.has(entry.state)).map((entry) => entry.tripId));
      const focusTrip = selectFocusTrip(catalog.items, now2, unsettled);
      const itemCounts = countBy(allTripItems, (entry) => entry.tripId);
      const focus = focusTrip ? await this.journeyFor(focusTrip, now2, allTripItems) : void 0;
      const others = catalog.items.filter((trip) => trip.id !== focusTrip?.id);
      const shelf = await Promise.all(others.map(async (trip) => {
        const status = this.trips.classify(trip, now2);
        const base = { trip, status, itemCount: itemCounts.get(trip.id) ?? 0 };
        if (status !== "active") return base;
        const journey = await this.journeyFor(trip, now2, allTripItems);
        return { ...base, now: { dayCount: journey.dayCount, ...journey.dayNumber ? { dayNumber: journey.dayNumber } : {}, ...journey.next ? { next: journey.next } : {} } };
      }));
      return {
        ...focus ? { focus } : {},
        shelf: [...shelf.filter((entry) => entry.status === "active"), ...shelf.filter((entry) => entry.status !== "active")],
        libraryCount: items.length,
        inboxCount: inboxItems.length
      };
    }
    /** Answers a question from the + bar about one journey. Nothing is changed. */
    async answer(ask, tripId, now2 = /* @__PURE__ */ new Date()) {
      const journey = await this.journey(tripId, now2);
      return journey ? answerFrom(journey, ask) : void 0;
    }
    /** Trips with belongings that can seed another trip, most recent first. */
    async copySources(tripId) {
      const [catalog, allTripItems] = await Promise.all([this.trips.catalog("all"), this.tripItems.list()]);
      const counts = countBy(allTripItems, (entry) => entry.tripId);
      return catalog.items.filter((trip) => trip.id !== tripId && (counts.get(trip.id) ?? 0) > 0).sort((a, b) => b.startDate.localeCompare(a.startDate)).slice(0, 4).map((trip) => ({ trip, status: this.trips.classify(trip), itemCount: counts.get(trip.id) ?? 0 }));
    }
    async journeyFor(trip, now2, allTripItems) {
      const snapshot = await this.loader.load(trip.id, "journey");
      return selectJourney(snapshot, trip, now2, { allTripItems });
    }
  };
  function answerFrom(journey, ask) {
    const { money: money2 } = journey;
    switch (ask.kind) {
      case "spent": {
        const words2 = ask.on?.toLocaleLowerCase();
        const byName2 = words2 ? money2.categories.find((category2) => category2.name.toLocaleLowerCase().startsWith(words2)) : void 0;
        const guessed = words2 && !byName2 ? spendingCategoryOf(words2) : void 0;
        const category = byName2 ?? (guessed ? money2.categories.find((entry) => entry.name === guessed) : void 0);
        const expenses = money2.expenses.filter(({ expense: expense2, category: filed }) => (!ask.day || expense2.occurredOn === ask.day) && (!words2 || (category ? filed?.id === category.id : (expense2.note ?? "").toLocaleLowerCase().includes(words2))));
        const sums = /* @__PURE__ */ new Map();
        for (const { expense: expense2, category: filed } of expenses) sums.set(filed?.name ?? "Other", (sums.get(filed?.name ?? "Other") ?? 0) + expense2.amount);
        return {
          kind: "spent",
          total: expenses.reduce((sum2, { expense: expense2 }) => sum2 + expense2.amount, 0),
          currency: money2.settings.currency,
          count: expenses.length,
          ...ask.on ? { on: category?.name ?? ask.on } : {},
          ...ask.day ? { day: ask.day } : {},
          categories: [...sums].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount)
        };
      }
      case "day":
        return {
          kind: "day",
          date: ask.date,
          past: ask.date < journey.today,
          entries: journey.timeline.find((group) => group.key === "day" && group.date === ask.date)?.entries ?? []
        };
      case "next":
        return { kind: "next", ...journey.next ? { entry: journey.next } : {} };
      case "left":
        return { kind: "left", mode: journey.things.mode, names: journey.things.pending.map((entry) => entry.item.name), total: journey.things.total };
      case "owed": {
        const open = money2.payables.filter(({ payable }) => !payable.paid);
        return {
          kind: "owed",
          currency: money2.settings.currency,
          total: open.reduce((sum2, { payable }) => sum2 + (payable.amount ?? 0), 0),
          entries: open.map(({ payable }) => ({ title: payable.title, ...payable.amount !== void 0 ? { amount: payable.amount } : {}, ...payable.dueDate ? { dueDate: payable.dueDate } : {} }))
        };
      }
      case "todo": {
        const seen = /* @__PURE__ */ new Set();
        const entries = journey.timeline.flatMap((group) => group.entries).filter((entry) => (entry.kind === "task" || entry.kind === "prep") && !entry.done && !seen.has(entry.id) && seen.add(entry.id));
        return { kind: "todo", entries };
      }
      case "meeting":
        return { kind: "meeting", people: journey.glance.company.expected };
    }
  }
  function countBy(values, key3) {
    const counts = /* @__PURE__ */ new Map();
    for (const value of values) counts.set(key3(value), (counts.get(key3(value)) ?? 0) + 1);
    return counts;
  }
  var CaptureService = class {
    constructor(trips, packing, library, money2, itinerary, tasks, preparation, remember, inbox, goalsHabits, people, documents, travel) {
      this.trips = trips;
      this.packing = packing;
      this.library = library;
      this.money = money2;
      this.itinerary = itinerary;
      this.tasks = tasks;
      this.preparation = preparation;
      this.remember = remember;
      this.inbox = inbox;
      this.goalsHabits = goalsHabits;
      this.people = people;
      this.documents = documents;
      this.travel = travel;
    }
    async understand(text, tripId, kind, now2 = /* @__PURE__ */ new Date()) {
      const trip = tripId ? await this.trips.get(tripId) : void 0;
      const habits = trip ? (await this.goalsHabits.catalog(trip.id)).habits.map((habit) => habit.title) : [];
      const context = { now: now2, timeZone: trip?.timeZone ?? Temporal.systemTimeZone(), ...trip ? { habits } : { noJourney: true } };
      if (!text.trim()) return void 0;
      return kind ? captureAs(text, kind, context) : readIntent(text, context);
    }
    async save(intent, tripId, original, now2 = /* @__PURE__ */ new Date()) {
      const trip = tripId ? await this.trips.get(tripId) : void 0;
      if (intent.kind === "journey") {
        const timeZone = Temporal.systemTimeZone();
        const startDate = intent.when?.slice(0, 10) ?? Temporal.dateInTimeZone(now2, timeZone);
        const endDate = intent.until ?? startDate;
        const created = await this.trips.create({
          name: intent.text,
          startDate,
          endDate,
          timeZone,
          kind: Temporal.dayDistance(startDate, endDate) > 30 ? "extended" : "short"
        });
        await this.packing.addEssentials(created.id);
        return { kind: "journey", label: `New journey · ${created.name}`, tripId: created.id };
      }
      if (intent.kind === "document") {
        const kind = intent.documentKind ?? "other";
        const reusable = !trip || kind === "passport" || kind === "insurance" || kind === "permit";
        await this.documents.create({
          title: intent.text,
          kind,
          ...reusable ? { reusable: true } : { reusable: false, tripId: trip.id },
          ...intent.reference ? { referenceNumber: intent.reference } : {},
          ...intent.expires ? { notes: `Expires ${intent.expires}` } : {}
        });
        return { kind: "document", label: `Document · ${intent.text}`, ...reusable ? {} : { tripId: trip.id } };
      }
      if (!trip) {
        if (intent.kind === "thing") {
          const drafts = intent.items ?? [{ name: intent.text, ...intent.category ? { category: intent.category } : {} }];
          let added = 0;
          for (const draft of drafts) {
            const category = intent.group ?? draft.category;
            await this.library.create({ name: draft.name, ...category ? { category } : {} }).then(() => {
              added += 1;
            }, () => void 0);
          }
          return { kind: "thing", label: drafts.length === 1 ? `${intent.text} added to your things` : `${added} added to your things` };
        }
        await this.inbox.capture(original.replace(/^\s*(?:note|task|todo|pack|thing|plan|event|spent|expense)\s*[:\-]\s*/i, "") || original);
        return { kind: "inbox", label: "Saved to your inbox" };
      }
      switch (intent.kind) {
        case "thing": {
          const drafts = intent.items ?? [{
            name: intent.text,
            ...intent.acquired ? { acquired: true } : {},
            ...intent.quantity ? { quantity: intent.quantity } : {},
            ...intent.maybe ? { maybe: true } : {},
            ...intent.toGet ? { toGet: true } : {},
            ...intent.note ? { note: intent.note } : {},
            ...intent.category ? { category: intent.category } : {}
          }];
          const result = await this.packing.addDrafts(trip.id, drafts, intent.group);
          const where = result.group ? ` · ${result.group}` : "";
          if (drafts.length === 1 && result.updated) return { kind: "thing", label: `${intent.text} updated${where}`, tripId: trip.id };
          if (drafts.length === 1) return { kind: "thing", label: `${intent.text}${intent.maybe ? " (maybe)" : ""} · ${intent.toGet ? "to get" : "to pack"}${where}`, tripId: trip.id };
          const parts2 = [result.added ? `${result.added} added` : "", result.updated ? `${result.updated} updated` : ""].filter(Boolean).join(", ");
          return { kind: "thing", label: `${parts2}${where}`, tripId: trip.id };
        }
        case "expense":
          if (intent.budget) {
            const { settings } = await this.money.catalog(trip.id, now2);
            await this.money.saveSettings(trip.id, { currency: settings.currency, budgetAmount: intent.amount ?? 0 });
            return { kind: "expense", label: "Budget set", tripId: trip.id };
          }
          if (intent.planned) {
            await this.money.createPayable(trip.id, {
              title: intent.text,
              ...intent.amount ? { amount: intent.amount } : {},
              ...intent.when ? { dueDate: intent.when.slice(0, 10) } : {}
            });
            return { kind: "expense", label: `To pay · ${intent.text}`, tripId: trip.id };
          }
          await this.money.createExpense(trip.id, {
            amount: intent.amount ?? 0,
            note: intent.text,
            occurredOn: intent.when?.slice(0, 10) ?? Temporal.dateInTimeZone(now2, trip.timeZone),
            ...intent.category ? { categoryName: intent.category } : {}
          });
          return { kind: "expense", label: `Spent · ${intent.text}`, tripId: trip.id };
        case "event":
          await this.itinerary.create(trip.id, {
            title: intent.text,
            startsAtLocal: intent.when ?? defaultWhen(trip, now2),
            allDay: !intent.hasTime,
            ...intent.until ? { endDate: intent.until } : {},
            ...intent.remind && intent.hasTime ? { reminderMinutesBefore: intent.remind } : {}
          });
          return { kind: "event", label: `Planned · ${intent.text}`, tripId: trip.id };
        case "task":
          if (intent.beforeTrip) {
            await this.preparation.create(trip.id, { title: intent.text });
            return { kind: "task", label: `Before you go · ${intent.text}`, tripId: trip.id };
          }
          await this.tasks.create(trip.id, { title: intent.text, ...intent.when ? { dueAtLocal: intent.when } : {} });
          return { kind: "task", label: `To do · ${intent.text}`, tripId: trip.id };
        case "note":
          await this.remember.createJournalEntry(trip.id, { type: "note", content: intent.text });
          return { kind: "note", label: "Note kept", tripId: trip.id };
        case "rhythm":
          if (intent.checkIn) {
            const { habits } = await this.goalsHabits.catalog(trip.id);
            const habit = habits.find((entry) => entry.title === intent.text) ?? await this.goalsHabits.createHabit(trip.id, { title: intent.text, cadence: "flexible" });
            await this.travel.setHabitSatisfied(habit.id, trip.id, intent.when?.slice(0, 10) ?? Temporal.dateInTimeZone(now2, trip.timeZone), true);
            return { kind: "rhythm", label: `Kept · ${habit.title}`, tripId: trip.id };
          }
          if (intent.cadence && intent.cadence !== "flexible") {
            await this.goalsHabits.createHabit(trip.id, { title: intent.text, cadence: intent.cadence });
            return { kind: "rhythm", label: `A ${intent.cadence} habit · ${intent.text}`, tripId: trip.id };
          }
          await this.goalsHabits.createGoal(trip.id, { title: intent.text });
          return { kind: "rhythm", label: `An intention · ${intent.text}`, tripId: trip.id };
        case "person": {
          if (intent.visited) {
            await this.remember.createPlaceVisit(trip.id, { name: intent.place ?? intent.text, ...intent.when ? { occurredAtLocal: intent.when } : {} });
            return { kind: "person", label: `Visited ${intent.place ?? intent.text}`, tripId: trip.id };
          }
          const names = intent.names?.length ? intent.names : [intent.text];
          const contact = { ...intent.phone ? { phone: intent.phone } : {}, ...intent.email ? { email: intent.email } : {} };
          if (intent.phone || intent.email) await this.people.keepContact(names[0] ?? intent.text, contact, intent.contactOnly ? intent.detail : void 0);
          if (intent.contactOnly) return { kind: "person", label: `${names[0] ?? intent.text}: ${[intent.phone, intent.email].filter(Boolean).join(", ")}`, tripId: trip.id };
          if (!intent.expected) {
            for (const name of names) {
              await this.remember.createEncounter(trip.id, {
                name,
                ...intent.place ? { place: intent.place } : {},
                ...intent.detail ? { context: intent.detail } : {},
                ...intent.when ? { occurredAtLocal: intent.when } : {}
              });
            }
            return { kind: "person", label: `Met ${names.join(" and ")}`, tripId: trip.id };
          }
          const personIds = await this.people.idsFor(names);
          await this.itinerary.create(trip.id, {
            title: intent.planTitle ?? `Meet ${names.join(" and ")}`,
            startsAtLocal: intent.when ?? `${defaultWhen(trip, now2).slice(0, 10)}T00:00`,
            allDay: !intent.hasTime,
            ...intent.until ? { endDate: intent.until } : {},
            personIds,
            ...intent.place ? { location: intent.place } : {},
            ...intent.detail ? { notes: intent.detail } : {},
            ...intent.remind && intent.hasTime ? { reminderMinutesBefore: intent.remind } : {}
          });
          return { kind: "person", label: `Expecting ${names.join(" and ")}`, tripId: trip.id };
        }
      }
    }
  };
  function defaultWhen(trip, now2) {
    const today = Temporal.dateInTimeZone(now2, trip.timeZone);
    const date = today < trip.startDate ? trip.startDate : today;
    return `${date}T12:00`;
  }
  async function toggleThing(packing, id, mode) {
    const tripItem = await packing.getTripItem(id);
    if (!tripItem) return void 0;
    const next = toggledState(tripItem.state, mode);
    return next ? packing.setState(id, next) : tripItem;
  }

  // src/application/services/act.ts
  var words = (text) => text.toLowerCase().replace(/[’]/g, "'").replace(/^(?:the|my|our|a|an)\s+/, "").replace(/[^\p{L}\p{N}' ]+/gu, " ").replace(/\s+/g, " ").trim();
  var same = (a, b) => a === b || a === `${b}s` || b === `${a}s` || a === `${b}es` || b === `${a}es`;
  function matchScore(target, name) {
    const t = words(target);
    const n = words(name);
    if (!t || !n) return 0;
    const tw = t.split(" ");
    const nw = n.split(" ");
    const all = tw.every((word) => nw.some((other) => same(word, other)));
    if (all && tw.length === nw.length) return 3;
    if (all) return 2;
    return n.includes(t) || t.length > 3 && t.includes(n) ? 1 : 0;
  }
  function bestByWords(target, options) {
    const scored = options.map((option) => ({ option, score: matchScore(target, option.name) })).filter((entry) => entry.score > 0);
    const top = Math.max(0, ...scored.map((entry) => entry.score));
    return scored.filter((entry) => entry.score === top).map((entry) => entry.option);
  }
  var ActService = class {
    constructor(journeys, packing, library, money2, itinerary, tasks, preparation) {
      this.journeys = journeys;
      this.packing = packing;
      this.library = library;
      this.money = money2;
      this.itinerary = itinerary;
      this.tasks = tasks;
      this.preparation = preparation;
    }
    /**
     * The records an act could mean, best matches only; none when nothing of yours fits. With
     * `targets` (record ids a reader has already chosen, likeliest first), exactly those, in that order.
     */
    async candidates(act, tripId, now2 = /* @__PURE__ */ new Date(), targets) {
      const journey = await this.journeys.journey(tripId, now2);
      const found = journey ? candidatesIn(journey, act, targets) : [];
      return targets ? found.sort((a, b) => targets.indexOf(a.id) - targets.indexOf(b.id)) : found;
    }
    /** The journey's records by name, for the reader's records index. */
    async kept(tripId, now2 = /* @__PURE__ */ new Date()) {
      const journey = await this.journeys.journey(tripId, now2);
      return journey ? keptIn(journey) : [];
    }
    async apply(candidate, tripId, now2 = /* @__PURE__ */ new Date()) {
      const { change, name } = candidate;
      const journey = await this.journeys.journey(tripId, now2);
      if (!journey) throw new Error("Journey not found.");
      switch (candidate.record) {
        case "thing": {
          const entry = journey.packing.entries.find((each) => each.tripItem.id === candidate.id);
          if (!entry) throw new Error(`${name} is no longer on this journey.`);
          const { tripItem, item } = entry;
          const fields = { quantity: tripItem.quantity, state: tripItem.state, acquiredDuringTrip: tripItem.acquiredDuringTrip, ...tripItem.bag ? { bag: tripItem.bag } : {}, ...tripItem.location ? { location: tripItem.location } : {}, ...tripItem.notes ? { notes: tripItem.notes } : {} };
          const id = tripItem.id;
          if (change.kind === "state") {
            await this.packing.setState(id, change.to);
            return { label: `${name} · ${STATE_WORDS[change.to]}`, undo: async () => {
              await this.packing.setState(id, change.from);
            } };
          }
          if (change.kind === "quantity") {
            await this.packing.updateTripItem(id, { ...fields, quantity: change.to });
            return { label: `${name} × ${change.to}`, undo: async () => {
              await this.packing.updateTripItem(id, fields);
            } };
          }
          if (change.kind === "rename" || change.kind === "group") {
            const before = { name: item.name, ...item.category ? { category: item.category } : {} };
            await this.library.update(item.id, change.kind === "rename" ? { ...before, name: change.to } : { name: item.name, category: change.to });
            return { label: change.kind === "rename" ? `${name} → ${change.to}` : `${name} → ${change.to}`, undo: async () => {
              await this.library.update(item.id, before);
            } };
          }
          await this.packing.removeFromTrip(id);
          return { label: `${name} removed`, undo: () => this.packing.restoreTripItem(tripItem) };
        }
        case "expense": {
          const entry = journey.money.expenses.find((each) => each.expense.id === candidate.id);
          if (!entry) throw new Error(`${name} is no longer here.`);
          const { expense: expense2, category } = entry;
          const fields = { amount: expense2.amount, occurredOn: expense2.occurredOn, ...category ? { categoryName: category.name } : {}, ...expense2.note ? { note: expense2.note } : {}, ...expense2.place ? { place: expense2.place } : {}, ...expense2.paymentMethod ? { paymentMethod: expense2.paymentMethod } : {} };
          if (change.kind === "amount") {
            await this.money.updateExpense(expense2.id, { ...fields, amount: change.to });
            return { label: `${name} corrected`, undo: async () => {
              await this.money.updateExpense(expense2.id, fields);
            } };
          }
          const removed = await this.money.deleteExpense(expense2.id);
          return { label: `${name} removed`, undo: async () => {
            if (removed) await this.money.restoreExpense(removed);
          } };
        }
        case "payable": {
          const entry = journey.money.payables.find((each) => each.payable.id === candidate.id);
          if (!entry) throw new Error(`${name} is no longer here.`);
          const { payable, category } = entry;
          const id = payable.id;
          const fields = { title: payable.title, ...payable.amount !== void 0 ? { amount: payable.amount } : {}, ...category ? { categoryName: category.name } : {}, ...payable.dueDate ? { dueDate: payable.dueDate } : {}, ...payable.notes ? { notes: payable.notes } : {} };
          if (change.kind === "amount") {
            await this.money.updatePayable(id, { ...fields, amount: change.to });
            return { label: `${name} corrected`, undo: async () => {
              await this.money.updatePayable(id, fields);
            } };
          }
          if (change.kind === "paid") {
            if (change.amount !== void 0 && change.amount !== payable.amount) await this.money.updatePayable(id, { ...fields, amount: change.amount });
            const amount = change.amount ?? payable.amount;
            const paid = await this.money.setPayablePaid(id, true, amount !== void 0);
            return {
              label: `${name} paid`,
              undo: async () => {
                if (paid.expenseId) await this.money.deleteExpense(paid.expenseId);
                await this.money.setPayablePaid(id, false);
                await this.money.updatePayable(id, fields);
              }
            };
          }
          const removed = await this.money.deletePayable(id);
          return { label: `${name} removed`, undo: async () => {
            if (removed) await this.money.restorePayable(removed);
          } };
        }
        case "plan":
        case "person": {
          const id = candidate.id;
          const event = await this.itinerary.get(id);
          if (!event) throw new Error(`${name} is no longer planned.`);
          if (change.kind === "done" || change.kind === "met") {
            await this.itinerary.setCompleted(id, true);
            return { label: change.kind === "met" ? `Met ${name}` : `${name} · done`, undo: async () => {
              await this.itinerary.setCompleted(id, false);
            } };
          }
          if (change.kind === "when") {
            await this.itinerary.reschedule(id, change.to, change.allDay);
            return { label: `${name} moved`, undo: async () => {
              await this.itinerary.reschedule(id, change.from, Boolean(event.allDay));
            } };
          }
          await this.itinerary.delete(id);
          return { label: `${name} removed`, undo: async () => {
            await this.itinerary.restore(event);
          } };
        }
        case "task": {
          const id = candidate.id;
          const task = await this.tasks.get(id);
          if (!task) throw new Error(`${name} is no longer on your list.`);
          const zone = journey.trip.timeZone ?? Temporal.systemTimeZone();
          const fields = { title: task.title, priority: task.priority ?? "normal", ...task.dueAt ? { dueAtLocal: Temporal.instantToTripLocal(task.dueAt, zone) } : {}, ...task.note ? { note: task.note } : {} };
          if (change.kind === "done") {
            await this.tasks.setCompleted(id, true);
            return { label: `${name} · done`, undo: async () => {
              await this.tasks.setCompleted(id, false);
            } };
          }
          if (change.kind === "when") {
            await this.tasks.update(id, { ...fields, dueAtLocal: change.to });
            return { label: `${name} moved`, undo: async () => {
              await this.tasks.update(id, fields);
            } };
          }
          await this.tasks.delete(id);
          return { label: `${name} removed`, undo: () => this.tasks.restore(task) };
        }
        case "prep": {
          const id = candidate.id;
          const prep = await this.preparation.get(id);
          if (!prep) throw new Error(`${name} is no longer on your list.`);
          if (change.kind === "done") {
            await this.preparation.setCompleted(id, true);
            return { label: `${name} · done`, undo: async () => {
              await this.preparation.setCompleted(id, false);
            } };
          }
          await this.preparation.delete(id);
          return { label: `${name} removed`, undo: () => this.preparation.restore(prep) };
        }
      }
    }
  };
  var STATE_WORDS = {
    need: "to pack",
    ready: "ready",
    packed: "packed",
    "with-me": "with you",
    "return-packed": "packed for home",
    home: "home"
  };
  function keptIn(journey) {
    const seen = /* @__PURE__ */ new Set();
    const timeline = journey.timeline.flatMap((group) => group.entries).filter((entry) => !seen.has(entry.id) && Boolean(seen.add(entry.id)));
    return [
      ...journey.packing.entries.map((entry) => ({ id: entry.tripItem.id, kind: "thing", name: entry.item.name })),
      ...journey.money.expenses.map((entry) => ({ id: entry.expense.id, kind: "expense", name: entry.expense.note || entry.category?.name || "" })),
      ...journey.money.payables.map((entry) => ({ id: entry.payable.id, kind: "payable", name: entry.payable.title })),
      ...timeline.flatMap((entry) => entry.kind === "event" ? [{ id: entry.id, kind: "plan", name: entry.title }] : entry.kind === "task" || entry.kind === "prep" ? [{ id: entry.id, kind: entry.kind, name: entry.title }] : []),
      ...journey.glance.company.expected.map((person2) => ({ id: person2.planId, kind: "person", name: person2.name }))
    ].filter((record) => record.name.trim());
  }
  function candidatesIn(journey, act, targets) {
    const best = (target, options, idOf) => {
      if (!targets) return bestByWords(target, options);
      return options.filter((option) => targets.includes(idOf(option))).sort((a, b) => targets.indexOf(idOf(a)) - targets.indexOf(idOf(b)));
    };
    const currency = journey.money.settings.currency;
    const zone = journey.trip.timeZone ?? Temporal.systemTimeZone();
    const things = journey.packing.entries.map((entry) => ({ name: entry.item.name, entry }));
    const expenses = journey.money.expenses.map((entry) => ({ name: entry.expense.note || entry.category?.name || "", entry }));
    const payables = journey.money.payables.map((entry) => ({ name: entry.payable.title, entry }));
    const seen = /* @__PURE__ */ new Set();
    const timeline = journey.timeline.flatMap((group) => group.entries).filter((entry) => !seen.has(entry.id) && Boolean(seen.add(entry.id)));
    const plans = timeline.filter((entry) => entry.kind === "event").map((entry) => ({ name: entry.title, entry }));
    const todos = timeline.filter((entry) => entry.kind === "task" || entry.kind === "prep").map((entry) => ({ name: entry.title, entry }));
    const make = (record, id, name, change) => ({ record, id, name, change, currency });
    const thing2 = (change) => best(act.target, things, (option) => option.entry.tripItem.id).flatMap(({ entry }) => {
      const next = change(entry);
      return next ? [make("thing", entry.tripItem.id, entry.item.name, next)] : [];
    });
    const removing = () => [
      ...thing2(() => ({ kind: "remove" })),
      ...best(act.target, expenses, (option) => option.entry.expense.id).map(({ entry, name }) => make("expense", entry.expense.id, name, { kind: "remove" })),
      ...best(act.target, payables, (option) => option.entry.payable.id).map(({ entry }) => make("payable", entry.payable.id, entry.payable.title, { kind: "remove" })),
      ...best(act.target, plans, (option) => option.entry.id).map(({ entry }) => make("plan", entry.id, entry.title, { kind: "remove" })),
      ...best(act.target, todos, (option) => option.entry.id).map(({ entry }) => make(entry.kind === "prep" ? "prep" : "task", entry.id, entry.title, { kind: "remove" }))
    ];
    switch (act.verb) {
      case "pack": {
        const to = journey.things.mode === "return" ? "return-packed" : "packed";
        return thing2(({ tripItem }) => tripItem.state === to ? void 0 : { kind: "state", from: tripItem.state, to });
      }
      case "unpack": {
        const to = journey.phase === "after" || journey.phase === "return" ? "home" : "need";
        return thing2(({ tripItem }) => tripItem.state === to || tripItem.state === "ready" ? void 0 : { kind: "state", from: tripItem.state, to });
      }
      case "rename":
        return act.to ? thing2(() => ({ kind: "rename", to: act.to ?? "" })) : [];
      case "quantity":
        return thing2(({ tripItem }) => tripItem.quantity === act.amount ? void 0 : { kind: "quantity", from: tripItem.quantity, to: act.amount ?? 1 });
      case "move": {
        if (act.to) return thing2(({ item }) => ({ kind: "group", from: item.category ?? "Other", to: act.to ?? "" }));
        const when2 = act.when;
        if (!when2) return [];
        const timed2 = [...best(act.target, plans, (option) => option.entry.id), ...best(act.target, todos.filter(({ entry }) => entry.kind === "task"), (option) => option.entry.id)];
        return timed2.flatMap(({ entry }) => {
          const tz = entry.timeZone ?? zone;
          const from = entry.at ? Temporal.instantToTripLocal(entry.at, tz) : "";
          const date = when2.date ?? (from.slice(0, 10) || journey.today);
          const allDay = when2.hour === void 0 && Boolean(entry.allDay || !entry.at);
          const time = when2.hour !== void 0 ? `${String(when2.hour).padStart(2, "0")}:${String(when2.minute ?? 0).padStart(2, "0")}` : from.slice(11, 16) || "00:00";
          return [make(entry.kind === "event" ? "plan" : "task", entry.id, entry.title, { kind: "when", from: from || `${date}T00:00`, to: `${date}T${time}`, allDay })];
        });
      }
      case "amount":
        return [
          ...best(act.target, expenses, (option) => option.entry.expense.id).map(({ entry, name }) => make("expense", entry.expense.id, name, { kind: "amount", from: entry.expense.amount, to: act.amount ?? 0 })),
          ...best(act.target, payables, (option) => option.entry.payable.id).map(({ entry }) => make("payable", entry.payable.id, entry.payable.title, { kind: "amount", ...entry.payable.amount !== void 0 ? { from: entry.payable.amount } : {}, to: act.amount ?? 0 }))
        ];
      case "done":
        return [
          ...best(act.target, todos.filter(({ entry }) => !entry.done), (option) => option.entry.id).map(({ entry }) => make(entry.kind === "prep" ? "prep" : "task", entry.id, entry.title, { kind: "done" })),
          ...best(act.target, plans.filter(({ entry }) => !entry.done), (option) => option.entry.id).map(({ entry }) => make("plan", entry.id, entry.title, { kind: "done" }))
        ];
      case "cancel":
        return [
          ...best(act.target, plans, (option) => option.entry.id).map(({ entry }) => make("plan", entry.id, entry.title, { kind: "remove" })),
          ...best(act.target, todos, (option) => option.entry.id).map(({ entry }) => make(entry.kind === "prep" ? "prep" : "task", entry.id, entry.title, { kind: "remove" }))
        ];
      case "met":
        return best(act.target, journey.glance.company.expected, (person2) => person2.planId).map((person2) => make("person", person2.planId, person2.name, { kind: "met", plan: person2.plan }));
      case "paid":
        return best(act.target, payables.filter(({ entry }) => !entry.payable.paid), (option) => option.entry.payable.id).map(({ entry }) => make("payable", entry.payable.id, entry.payable.title, { kind: "paid", ...(act.amount ?? entry.payable.amount) !== void 0 ? { amount: act.amount ?? entry.payable.amount } : {} }));
      case "remove":
        return removing();
    }
  }

  // src/application/services/corrections.ts
  var MOST_CORRECTIONS = 500;
  var CorrectionService = class {
    constructor(repository) {
      this.repository = repository;
    }
    /** Every correction, oldest first. */
    async list() {
      return (await this.repository.list()).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
    }
    /** Keeps a correction; a line kept as the kind guessed is none. */
    async record(input) {
      const text = input.text.trim().replace(/\s+/g, " ").slice(0, 1200);
      if (!text || input.kind === input.guessed || !isKind(input.kind) || !isKind(input.guessed)) return void 0;
      const correction = { id: Records.createId("correction"), text, kind: input.kind, guessed: input.guessed, createdAt: Records.now() };
      const older = await this.list();
      const over = older.slice(0, Math.max(0, older.length + 1 - MOST_CORRECTIONS));
      await this.repository.replace([correction], over.map((each) => each.id));
      return correction;
    }
    /** Lets one correction go, and gives it back for Undo. */
    async remove(id) {
      const correction = await this.repository.get(id);
      if (correction) await this.repository.delete(id);
      return correction;
    }
    /** Forgets every correction, and gives them back for Undo. */
    async forget() {
      const all = await this.list();
      await this.repository.replace([], all.map((each) => each.id));
      return all;
    }
    /** Keeps corrections given back by Undo. */
    restore(corrections) {
      return this.repository.replace(corrections, []);
    }
  };

  // src/application/router.ts
  var SIMPLE_ROUTES = Object.freeze({
    "#/": "home",
    "#/journeys": "journeys",
    "#/things": "things",
    "#/settings": "settings",
    "#/inbox": "inbox",
    "#/people": "people",
    "#/documents": "documents",
    "#/guide": "guide"
  });
  var TRIP_ROUTE = /^#\/trip\/([^/?#]+)$/;
  var TRIP_SECTION_ROUTE = /^#\/trip\/([^/?#]+)\/(things|journal|rhythm|people)$/;
  var Routes = Object.freeze({
    home: "#/",
    journeys: "#/journeys",
    things: "#/things",
    settings: "#/settings",
    inbox: "#/inbox",
    trip: (id) => `#/trip/${encodeURIComponent(id)}`,
    tripSection: (id, section) => `#/trip/${encodeURIComponent(id)}/${section}`,
    people: "#/people",
    documents: "#/documents",
    guide: "#/guide"
  });
  function resolveRoute(hash) {
    const normalized = hash === "" || hash === "#" ? "#/" : hash;
    if (normalized in SIMPLE_ROUTES) {
      const name = SIMPLE_ROUTES[normalized];
      return { name, hash: normalized };
    }
    const section = TRIP_SECTION_ROUTE.exec(normalized);
    if (section?.[1] && section[2]) {
      try {
        return { name: "trip-section", tripId: decodeURIComponent(section[1]), section: section[2], hash: normalized };
      } catch {
        return null;
      }
    }
    const trip = TRIP_ROUTE.exec(normalized);
    if (trip?.[1]) {
      try {
        return { name: "trip", tripId: decodeURIComponent(trip[1]), hash: normalized };
      } catch {
        return null;
      }
    }
    return null;
  }
  var HashRouter = class {
    constructor() {
      this.listener = null;
      this.onHashChange = () => this.emit();
    }
    start(listener) {
      this.listener = listener;
      window.addEventListener("hashchange", this.onHashChange);
      this.emit();
    }
    go(hash) {
      if (window.location.hash === hash) this.emit();
      else window.location.hash = hash;
    }
    emit() {
      const route = resolveRoute(window.location.hash);
      if (!route) {
        window.location.replace(Routes.home);
        return;
      }
      this.listener?.(route);
    }
  };

  // src/presentation/dom.ts
  var SafeHtml = class {
    constructor(value) {
      this.value = value;
    }
    toString() {
      return this.value;
    }
  };
  var ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  function escapeText(value) {
    return value.replace(/[&<>"']/g, (character) => ESCAPES[character] ?? character);
  }
  function renderValue(value) {
    if (value === null || value === void 0 || value === false || value === true) return "";
    if (value instanceof SafeHtml) return value.value;
    if (Array.isArray(value)) return value.map(renderValue).join("");
    return escapeText(String(value));
  }
  function html(strings, ...values) {
    let out = strings[0] ?? "";
    values.forEach((value, index) => {
      out += renderValue(value) + (strings[index + 1] ?? "");
    });
    return new SafeHtml(out);
  }
  function trusted(markup) {
    return new SafeHtml(markup);
  }
  function reducedMotion() {
    motionQuery ?? (motionQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)"));
    return motionQuery?.matches ?? false;
  }
  var motionQuery;
  var keyOf = (node) => node instanceof Element ? node.getAttribute("data-key") : null;
  var sameKind = (a, b) => a.nodeType === b.nodeType && (!(a instanceof Element) || b instanceof Element && a.tagName === b.tagName);
  function patchAttributes(current, next) {
    for (const { name } of [...current.attributes]) {
      if (!next.hasAttribute(name) && !(name === "open" && current.hasAttribute("data-keep-open"))) current.removeAttribute(name);
    }
    for (const { name, value } of [...next.attributes]) {
      if (name === "open" && current.hasAttribute("data-keep-open")) continue;
      if (current.getAttribute(name) !== value) current.setAttribute(name, value);
    }
    if (current instanceof HTMLInputElement && next instanceof HTMLInputElement) {
      if (document.activeElement !== current && current.value !== next.value) current.value = next.value;
      if (current.checked !== next.checked) current.checked = next.checked;
    }
    if (current instanceof HTMLTextAreaElement && next instanceof HTMLTextAreaElement && document.activeElement !== current) {
      current.value = next.value;
    }
  }
  function patchNode(current, next) {
    if (current.nodeType === Node.TEXT_NODE || current.nodeType === Node.COMMENT_NODE) {
      if (current.nodeValue !== next.nodeValue) current.nodeValue = next.nodeValue;
      return;
    }
    if (current instanceof Element && next instanceof Element) {
      patchAttributes(current, next);
      if (!current.hasAttribute("data-morph-skip")) patchChildren(current, next);
    }
  }
  function patchChildren(parent, next) {
    const keyed = /* @__PURE__ */ new Map();
    parent.childNodes.forEach((child) => {
      const key3 = keyOf(child);
      if (key3 && child instanceof Element) keyed.set(key3, child);
    });
    let cursor = parent.firstChild;
    for (const incoming of [...next.childNodes]) {
      const key3 = keyOf(incoming);
      let match = null;
      if (key3) {
        const candidate = keyed.get(key3);
        if (candidate && sameKind(candidate, incoming)) {
          match = candidate;
          keyed.delete(key3);
        }
      } else if (cursor && !keyOf(cursor) && sameKind(cursor, incoming)) {
        match = cursor;
      }
      if (match) {
        if (match === cursor) cursor = cursor.nextSibling;
        else parent.insertBefore(match, cursor);
        patchNode(match, incoming);
      } else {
        parent.insertBefore(incoming, cursor);
        if (incoming instanceof HTMLElement && key3) incoming.dataset.entering = "";
      }
    }
    while (cursor) {
      const following = cursor.nextSibling;
      parent.removeChild(cursor);
      cursor = following;
    }
  }
  function measure(root) {
    const rects = /* @__PURE__ */ new Map();
    root.querySelectorAll("[data-key]").forEach((element) => {
      const key3 = element.dataset.key;
      if (key3) rects.set(key3, element.getBoundingClientRect());
    });
    return rects;
  }
  function springEasing(overshoot, points = 32) {
    const log = Math.log(overshoot);
    const damping = -log / Math.sqrt(Math.PI ** 2 + log ** 2);
    const natural = 6.5 / damping;
    const damped = natural * Math.sqrt(1 - damping ** 2);
    const at = (t) => 1 - Math.exp(-damping * natural * t) * (Math.cos(damped * t) + damping * natural / damped * Math.sin(damped * t));
    const values = Array.from({ length: points + 1 }, (_, index) => index === points ? 1 : Number(at(index / points).toFixed(4)));
    return `linear(${values.join(", ")})`;
  }
  var SPRING = "cubic-bezier(.2,.9,.25,1)";
  var springs = typeof CSS !== "undefined" && typeof CSS.supports === "function" && CSS.supports("animation-timing-function", "linear(0, 1)");
  var MOTION = {
    spring: SPRING,
    settle: "cubic-bezier(.16,1,.3,1)",
    land: springs ? springEasing(0.02) : SPRING,
    quick: 180,
    enter: 320,
    move: 420,
    pop: { duration: 190, scale: 1.14 },
    cascade: { cards: 4, step: 30, duration: 260, rise: 12 }
  };
  var STILL = { x: 0, y: 0 };
  function play(root, before) {
    const elements = [...root.querySelectorAll("[data-key]")];
    if (!elements.length) return;
    const viewport = window.innerHeight;
    const offscreen = (rect) => rect.bottom < -80 || rect.top > viewport + 80;
    const after = elements.map((element) => element.getBoundingClientRect());
    const start = /* @__PURE__ */ new Map();
    elements.forEach((element, index) => {
      const key3 = element.dataset.key;
      const now2 = after[index];
      if (!key3 || !now2) return;
      const parent = element.parentElement?.closest("[data-key]");
      const carried = (parent && root.contains(parent) ? start.get(parent) : void 0) ?? STILL;
      const previous = before.get(key3);
      const entering = element.dataset.entering !== void 0;
      if (entering) delete element.dataset.entering;
      if (!previous) {
        start.set(element, carried);
        if (entering && !offscreen(now2)) element.animate([{ opacity: 0, transform: "translateY(6px) scale(.98)" }, { opacity: 1, transform: "none" }], { duration: MOTION.enter, easing: MOTION.spring });
        return;
      }
      const x = previous.left - now2.left;
      const y = previous.top - now2.top;
      const own = { x: x - carried.x, y: y - carried.y };
      if (Math.abs(own.x) < 1 && Math.abs(own.y) < 1 || offscreen(previous) && offscreen(now2)) {
        start.set(element, carried);
        return;
      }
      start.set(element, { x, y });
      element.animate([{ transform: `translate(${own.x}px, ${own.y}px)` }, { transform: "none" }], { duration: MOTION.move, easing: MOTION.land });
    });
  }
  function morph(root, content2) {
    const template = document.createElement("template");
    template.innerHTML = content2.value;
    const animate = !reducedMotion() && typeof root.animate === "function";
    const before = animate ? measure(root) : null;
    patchChildren(root, template.content);
    if (before) play(root, before);
    else root.querySelectorAll("[data-entering]").forEach((element) => {
      delete element.dataset.entering;
    });
  }
  function swallowNextClick() {
    const swallow = (event) => {
      event.preventDefault();
      event.stopPropagation();
    };
    document.addEventListener("click", swallow, { capture: true, once: true });
    window.setTimeout(() => document.removeEventListener("click", swallow, { capture: true }), 0);
  }
  function haptic(pattern = 8) {
    try {
      navigator.vibrate?.(pattern);
    } catch {
    }
  }
  function pop(element) {
    if (!element || reducedMotion() || typeof element.animate !== "function") return;
    element.animate([{ transform: "scale(.86)" }, { transform: `scale(${MOTION.pop.scale})`, offset: 0.45 }, { transform: "none" }], { duration: MOTION.pop.duration, easing: "ease-out" });
  }
  function cascade(cards) {
    if (reducedMotion()) return;
    const { cards: most, step, duration, rise } = MOTION.cascade;
    cards.filter((card) => card.getBoundingClientRect().top < window.innerHeight).slice(0, most).forEach((card, index) => card.animate?.([{ opacity: 0, transform: `translateY(${rise}px)` }, { opacity: 1, transform: "none" }], { duration, delay: index * step, easing: MOTION.settle, fill: "backwards" }));
  }
  function transition(update) {
    const start = document.startViewTransition;
    if (!start || reducedMotion()) return Promise.resolve(update());
    return start.call(document, update).finished.catch(() => void 0);
  }
  function closestAction(event, attribute = "data-act") {
    const target = event.target;
    return target instanceof Element ? target.closest(`[${attribute}]`) : null;
  }
  function formValue(form2, name) {
    const field = form2.elements.namedItem(name);
    return field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement || field instanceof HTMLSelectElement ? field.value : "";
  }
  function formChecked(form2, name) {
    const field = form2.elements.namedItem(name);
    return field instanceof HTMLInputElement ? field.checked : false;
  }
  function errorMessage(error) {
    return error instanceof Error && error.message ? error.message : "Something went wrong. Please try again.";
  }

  // src/presentation/hero/colour.ts
  var hex = (value) => [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16));
  var mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  var smooth = (a, b, x) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  var clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  var f1 = (n) => (Math.round(n * 10) / 10).toString();
  var WHITE = [255, 255, 255];
  var BLACK = [0, 0, 0];
  function lum(c) {
    const f = (v) => {
      const x = v / 255;
      return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
  }
  function contrast(a, b) {
    const x = lum(a) + 0.05, y = lum(b) + 0.05;
    return x > y ? x / y : y / x;
  }
  function hsl(h, s, l) {
    const sat = s / 100, light = l / 100;
    const k = (n) => (n + h / 30) % 12, a = sat * Math.min(light, 1 - light);
    return [0, 8, 4].map((n) => 255 * (light - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))));
  }
  var grade;
  function graded(with_, draw2) {
    const before = grade;
    grade = with_;
    try {
      return draw2();
    } finally {
      grade = before;
    }
  }
  function rgb(c, alpha = 1) {
    const g = grade ? grade(c) : c;
    const parts2 = g.map((v) => Math.round(Math.max(0, Math.min(255, v)))).join(" ");
    return `rgb(${parts2}${alpha < 1 ? ` / ${Math.max(0, alpha).toFixed(3)}` : ""})`;
  }
  function makeGrade(memory, sunAltitude) {
    const sat = memory ? 0.26 : 0.03 + 0.06 * smooth(20, 60, sunAltitude);
    const shadow = hex(memory ? "#5e4632" : sunAltitude < -6 ? "#2c2440" : "#6a4836");
    const light = hex(memory ? "#f1dcb8" : "#fbf2e4");
    const sepia = hex("#c4a079");
    return (c) => {
      const l = lum(c), g = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
      let o = [c[0] + (g - c[0]) * sat, c[1] + (g - c[1]) * sat, c[2] + (g - c[2]) * sat];
      o = mix(o, shadow, 0.08 * (1 - l) ** 2);
      o = mix(o, light, 0.05 * l * l);
      if (memory) {
        o = mix(o, sepia, 0.06);
        o = [10 + o[0] * 0.95, 10 + o[1] * 0.95, 10 + o[2] * 0.95];
      }
      return o;
    };
  }
  var SKY = [
    [-90, "#050918", "#0a1330", "#141b40"],
    [-18, "#050918", "#0a1330", "#141b40"],
    [-12, "#08102b", "#131e47", "#252b59"],
    [-6, "#16204a", "#33366a", "#8a5878"],
    [-3, "#24356e", "#5a5c92", "#d98a72"],
    [0, "#355691", "#8c8bb0", "#f2a877"],
    [3, "#4f7fb5", "#adb5c8", "#f5c495"],
    [8, "#68a0cf", "#c2d6e1", "#f2d9b8"],
    [20, "#76b0da", "#c4e1ec", "#eee9dc"],
    [45, "#68a8d8", "#bcdff0", "#e9efe8"],
    [90, "#5fa2d6", "#b8ddf0", "#e6efe9"]
  ].map(([a, t, m, h]) => [a, hex(t), hex(m), hex(h)]);
  function skyColours(altitude) {
    let i = SKY.findIndex((s) => s[0] >= altitude);
    if (i <= 0) i = i === 0 ? 1 : SKY.length - 1;
    const a = SKY[i - 1], b = SKY[i], t = clamp((altitude - a[0]) / (b[0] - a[0]), 0, 1);
    return { top: mix(a[1], b[1], t), mid: mix(a[2], b[2], t), hor: mix(a[3], b[3], t) };
  }
  var MEMORY_SKY = { top: hex("#141322"), mid: hex("#2a2234"), hor: hex("#553c3c") };

  // src/presentation/hero/bodies.ts
  var vecPA = (p, q) => {
    const t = (p - q) * Math.PI / 180;
    return { x: -Math.sin(t), y: -Math.cos(t) };
  };
  var MARIA = [
    [-0.27, 0.43, 0.27, 0.22, -20],
    [0.16, 0.38, 0.16, 0.15, 0],
    [0.33, 0.13, 0.2, 0.15, 20],
    [0.68, 0.3, 0.1, 0.08, 0],
    [0.58, -0.17, 0.13, 0.15, 10],
    [0.39, -0.27, 0.08, 0.08, 0],
    [-0.56, 0.06, 0.24, 0.38, 10],
    [-0.15, -0.35, 0.16, 0.12, 0],
    [-0.46, -0.38, 0.09, 0.09, 0],
    [0, 0.73, 0.4, 0.06, 0],
    [-0.08, 0.05, 0.08, 0.06, 0]
  ];
  function moonDisc(id, R, lit, litDir, north, west, look = {}) {
    const k = clamp(lit, 0, 1);
    const rot = Math.atan2(litDir.y, litDir.x) * 180 / Math.PI;
    const rx = Math.abs(1 - 2 * k) * R, sweep = k < 0.5 ? 0 : 1;
    const litPath = k < 2e-3 ? "" : k > 0.998 ? `M0 ${-R} A${R} ${R} 0 1 1 0 ${R} A${R} ${R} 0 1 1 0 ${-R}Z` : `M0 ${-R} A${R} ${R} 0 0 1 0 ${R} A${f1(rx)} ${R} 0 0 ${sweep} 0 ${-R}Z`;
    const low = look.low ?? 0, day = !!look.day;
    const litCol = day ? WHITE : mix(hex("#f3f0e6"), hex("#f1c58d"), low * 0.65);
    const darkCol = look.darkColour ?? hex("#1c233b");
    const earth = !day && k < 0.45 ? (1 - k / 0.45) ** 2 * 0.55 : 0;
    const darkAlpha = look.darkAlpha ?? 1;
    const m = `matrix(${(R * west.x).toFixed(2)} ${(R * west.y).toFixed(2)} ${(R * north.x).toFixed(2)} ${(R * north.y).toFixed(2)} 0 0)`;
    return `<defs><radialGradient id="${id}l"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="${day ? 0.08 : 0.2}"/></radialGradient><radialGradient id="${id}e"><stop offset="0" stop-color="#5a6688" stop-opacity="${earth.toFixed(3)}"/><stop offset="1" stop-color="#5a6688" stop-opacity="${(earth * 0.6).toFixed(3)}"/></radialGradient><clipPath id="${id}c"><path d="${litPath}" transform="rotate(${f1(rot)})"/></clipPath></defs>` + (day || darkAlpha < 0.02 ? "" : `<g opacity="${darkAlpha.toFixed(2)}"><circle r="${R}" fill="${rgb(darkCol)}"/><circle r="${R}" fill="url(#${id}e)"/></g>`) + (litPath ? `<g clip-path="url(#${id}c)" opacity="${day ? 0.82 : 1}"><circle r="${R}" fill="${rgb(litCol)}"/><g transform="${m}" fill="#8b8d97" fill-opacity="${day ? 0.22 : 0.3}">${MARIA.map(([x, y, a, b, r]) => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" transform="rotate(${r} ${x} ${y})"/>`).join("")}<circle cx="-0.12" cy="-0.72" r="0.035" fill="#fff" fill-opacity=".5"/></g><circle r="${R}" fill="url(#${id}l)"/></g>` : "");
  }
  function drawBodies(scene) {
    const { sky, memory, id, colours } = scene, sunAlt = sky.sun.altitude;
    const out = [`<g clip-path="url(#${id("clip")})">`];
    const moon = scene.moon;
    if (scene.moonVisible && moon && scene.moonPos) {
      const day = !memory && sunAlt > -2;
      const halo = day ? "" : `<defs><radialGradient id="${id("mh")}"><stop offset=".3" stop-color="#e8ecff" stop-opacity="${(0.16 * moon.lit).toFixed(3)}"/><stop offset="1" stop-color="#e8ecff" stop-opacity="0"/></radialGradient></defs><circle r="${f1(scene.moonR * 3.2)}" fill="url(#${id("mh")})"/>`;
      const disc = moonDisc(id("m"), scene.moonR, moon.lit, vecPA(moon.brightLimb, moon.parallactic), vecPA(0, moon.parallactic), vecPA(270, moon.parallactic), {
        day,
        low: smooth(14, 0, moon.altitude),
        darkColour: mix(colours.top, hex("#2a3150"), 0.6),
        darkAlpha: memory ? 1 : smooth(-4, -11, sunAlt)
      });
      out.push(`<g class="sk-moon" transform="translate(${f1(scene.moonPos.x)} ${f1(scene.moonPos.y)})" opacity="${memory ? 0.9 : day ? 0.62 : 1}">${halo}${disc}</g>`);
    }
    out.push(`</g>`);
    return out.join("");
  }
  function drawSun(scene) {
    if (!scene.sunVisible) return "";
    const { s, sky, still, yH, sunR, sunPos } = scene, sunAlt = sky.sun.altitude;
    const low = smooth(12, 0, sunAlt), core = mix(hex("#fff6dc"), hex("#ffb066"), low), bloom = mix(hex("#fff4d0"), hex("#ffa060"), low);
    const R = 95 * s, id = scene.id("sc");
    const glow = `radial-gradient(closest-side, ${rgb(bloom, 0.85)} 0%, ${rgb(bloom, 0.55)} 12%, ${rgb(bloom, 0.18)} 40%, ${rgb(bloom, 0)} 100%)`;
    const disc = `<svg class="hero__sun-core" viewBox="${f1(-sunR * 1.9)} ${f1(-sunR * 1.9)} ${f1(sunR * 3.8)} ${f1(sunR * 3.8)}" style="left:${f1(sunPos.x - sunR * 1.9)}px;top:${f1(sunPos.y - sunR * 1.9)}px;width:${f1(sunR * 3.8)}px;height:${f1(sunR * 3.8)}px" aria-hidden="true"><defs><radialGradient id="${id}"><stop offset="0" stop-color="#fffef8"/><stop offset=".7" stop-color="${rgb(core)}"/><stop offset="1" stop-color="${rgb(core)}" stop-opacity=".85"/></radialGradient></defs><circle r="${f1(sunR * 1.9)}" fill="${rgb(bloom)}" fill-opacity=".35"/><ellipse rx="${f1(sunR)}" ry="${f1(sunR * (sunAlt < 2 ? 0.9 : 1))}" fill="url(#${id})"/></svg>`;
    return `<div class="hero__sun" style="height:${yH}px"><div class="hero__bloom${still ? "" : " sk-breathe"}" style="left:${f1(sunPos.x - R)}px;top:${f1(sunPos.y - R)}px;width:${f1(2 * R)}px;height:${f1(2 * R)}px;background:${glow}"></div>${disc}</div>`;
  }

  // src/presentation/hero/bow.ts
  function markerUnit(days) {
    return days <= 14 ? 1 : days <= 120 ? 7 : 30;
  }
  var shortDate = (date) => Temporal.formatter("en-US", { timeZone: "UTC", month: "short", day: "numeric" }).format(/* @__PURE__ */ new Date(`${date}T12:00:00Z`));
  function drawBow(scene) {
    const { W, yH, s, skyBright, skyInk, hueC, memory, journey, compact } = scene;
    const x0 = -W * 0.04, x1 = W * 1.04;
    const peak = (yH - 16 * s) * 0.26, cy = yH - 2 * peak, y0 = yH - 1;
    const atT = (t) => ({ x: (1 - t) ** 2 * x0 + 2 * (1 - t) * t * (W / 2) + t * t * x1, y: (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t * t * y0 });
    const t0 = 0.08, t1 = 0.92, jt = (p2) => t0 + (t1 - t0) * p2;
    const d = `M${f1(x0)} ${y0} Q${f1(W / 2)} ${f1(cy)} ${f1(x1)} ${y0}`;
    const p = scene.progress, tp = atT(jt(p));
    const line = rgb(skyBright ? hueC(42, 58) : hueC(72, 70)), ink = rgb(skyInk), q = 0.78;
    const dash = (to) => `0 ${f1(jt(0) * 1e3)} ${f1((jt(to) - jt(0)) * 1e3)} 3000`;
    const whole = `0 ${f1(t0 * 1e3)} ${f1((t1 - t0) * 1e3)} 3000`;
    const out = [`<g class="sk-bow" opacity="${memory ? 0.6 : 1}">`];
    out.push(`<path d="${d}" fill="none" stroke="${ink}" stroke-opacity=".06" stroke-width="${f1(4.5 * s)}" pathLength="1000" stroke-dasharray="${whole}" stroke-linecap="round"/>`);
    out.push(`<path d="${d}" fill="none" stroke="${ink}" stroke-opacity=".28" stroke-width="${f1(0.9 * s)}" pathLength="1000" stroke-dasharray="${whole}"/>`);
    if (p > 0) {
      out.push(`<path class="sk-bow-glow" d="${d}" fill="none" stroke="${line}" stroke-opacity="${(0.22 * q * q).toFixed(2)}" stroke-width="${f1(4.5 * s)}" stroke-linecap="round" pathLength="1000" stroke-dasharray="${dash(p)}"/>`);
      out.push(`<path class="sk-bow-done" d="${d}" fill="none" stroke="${line}" stroke-opacity="${(0.95 * q).toFixed(2)}" stroke-width="${f1(1.6 * s)}" stroke-linecap="round" pathLength="1000" stroke-dasharray="${dash(p)}"/>`);
    }
    if (!compact) {
      const days = journey.dayCount, unit = markerUnit(days), units = Math.ceil(days / unit);
      const nowUnit = journey.phase === "before" ? -1 : journey.phase === "after" ? units : Math.floor(((journey.dayNumber ?? days) - 1) / unit);
      const r = (units > 10 ? 1.5 : 1.9) * Math.max(0.7, s) * 0.85;
      for (let i = 0; i < units; i += 1) {
        if (i === nowUnit) continue;
        const mid = Math.min(days, (i + 0.5) * unit) / days, pt = atT(jt(Math.min(mid, 1)));
        const past = i < nowUnit;
        out.push(`<circle cx="${f1(pt.x)}" cy="${f1(pt.y)}" r="${f1(r)}" fill="${past ? line : ink}" fill-opacity="${past ? 0.85 * q : 0.3 * q}"/>`);
      }
      const a = atT(t0), b = atT(t1), y = f1(yH - 3.5 * s), fs = f1(11.5 * s);
      const font = `font-family="Fraunces, Iowan Old Style, Georgia, serif" font-style="italic" font-size="${fs}"`;
      const startGap = (p <= 1e-3 ? 15 : 9) * s, endGap = (p >= 0.999 ? 15 : 9) * s;
      out.push(`<text x="${f1(a.x + startGap)}" y="${y}" text-anchor="start" ${font} fill="${rgb(skyInk, 0.7)}">${shortDate(journey.trip.startDate)}</text>`);
      out.push(`<text x="${f1(b.x - endGap)}" y="${y}" text-anchor="end" ${font} fill="${rgb(skyInk, 0.7)}">${shortDate(journey.trip.endDate)}</text>`);
    }
    const tr = 3.6 * Math.max(0.7, s);
    out.push(`<g class="sk-traveller" transform="translate(${f1(tp.x)} ${f1(tp.y)})" opacity="${memory ? 0.7 : 1}"><circle r="${f1(tr * 2.4)}" fill="${line}" fill-opacity=".16"/><circle r="${f1(tr)}" fill="${line}" stroke="${skyBright ? "#ffffff" : "#0b1024"}" stroke-width="${f1(1.2 * s)}"/></g>`);
    out.push(`</g>`);
    return { svg: out.join(""), at: (progress) => atT(jt(progress)), lineColour: line };
  }

  // src/presentation/sky.ts
  function skyFor(hour) {
    if (hour < 5 || hour >= 21) return "night";
    if (hour < 7) return "dawn";
    if (hour < 10) return "morning";
    if (hour < 16) return "day";
    if (hour < 19) return "golden";
    return "dusk";
  }
  var HUES = [168, 18, 206, 284, 38, 142, 348, 228, 8, 190, 262, 96];
  function tripHue(seed) {
    let hash = 2166136261;
    for (let index = 0; index < seed.length; index += 1) {
      hash ^= seed.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return HUES[(hash >>> 0) % HUES.length] ?? 168;
  }
  function journeyProgress(dayNumber, dayCount, phase, hour) {
    if (phase === "before") return 0;
    if (phase === "after") return 1;
    const withinDay = Math.min(1, Math.max(0, hour / 24));
    const elapsed = ((dayNumber ?? 1) - 1 + withinDay) / Math.max(1, dayCount);
    return Math.min(0.97, Math.max(0.03, elapsed));
  }

  // src/presentation/hero/scene.ts
  var DESIGN_WIDTH = 354;
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = a + 1831565813 >>> 0;
      let t = a;
      t = Math.imul(t ^ t >>> 15, t | 1);
      t ^= t + Math.imul(t ^ t >>> 7, t | 61);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  var seeded = (scene, what) => rng(seedOf(`${scene.seed}·${what}`));
  function clockDelay(duration, offset = 0) {
    const t = Date.now() / 1e3 + offset;
    return (-((t % duration + duration) % duration)).toFixed(2);
  }
  function buildScene(journey, options) {
    const sky = journey.sky;
    const W = options.width, H = options.height;
    const s = Math.min(W / DESIGN_WIDTH, (options.skyHeight ? options.skyHeight / 0.6 : H) / 300);
    const memory = journey.phase === "after";
    const yH = options.skyHeight ?? Math.round(H * 0.6), top = 16 * s;
    const dir = sky.place.latitude >= 0 ? 1 : -1;
    const X = (hourAngle) => W / 2 + dir * (astronomy_exports.norm180(hourAngle) / 180) * (W / 2);
    const Y = (altitude) => yH - altitude / 90 * (yH - top);
    const lift = (apparent, r) => {
      const t = clamp((apparent + 0.27) / 6.27, 0, 1);
      return yH + r - 2 * r * (1 - (1 - t) ** 2) - Math.max(apparent, 0) / 90 * (yH - top - r);
    };
    const bodyY = (altitude, r) => lift(altitude + astronomy_exports.refraction(altitude), r);
    const visible = (altitude) => altitude + astronomy_exports.refraction(altitude) > -0.27;
    const sunAlt = sky.sun.altitude;
    const colours = memory ? MEMORY_SKY : skyColours(sunAlt);
    const skyBright = lum(colours.mid) > 0.33;
    const hue = tripHue(journey.trip.id);
    const sunR = Math.max(4, 10 * s), moonR = Math.max(6, 13 * s);
    const moon = memory ? sky.lastNight?.moon : sky.moon;
    const prefix = `h${(seedOf(`${journey.trip.id}${options.compact ? "c" : "f"}`) % 1679616).toString(36)}`;
    return {
      journey,
      sky,
      facts: sky.land,
      season: sky.season,
      month: Number(journey.today.slice(5, 7)),
      seed: journey.trip.id,
      W,
      H,
      yH,
      top,
      s,
      X,
      Y,
      bodyY,
      visible,
      sunR,
      moonR,
      sunPos: { x: X(sky.sun.hourAngle), y: bodyY(sunAlt, sunR) },
      sunVisible: !memory && visible(sunAlt),
      moon,
      moonPos: moon ? { x: X(moon.hourAngle), y: bodyY(moon.altitude, moonR) } : void 0,
      moonVisible: !!moon && visible(moon.altitude),
      moonUp: !memory && sky.moon.altitude > 0 && sunAlt < -4 ? 1 : 0,
      memory,
      colours,
      skyBright,
      skyInk: skyBright ? hex("#16293a") : hex("#eef1ff"),
      L: memory ? 0 : smooth(-9, 10, sunAlt),
      hue,
      hueC: (l, sat = 65) => hsl(hue, sat, l),
      progress: journeyProgress(journey.dayNumber, journey.dayCount, journey.phase, journey.localHour + journey.localMinute / 60),
      still: !!options.still,
      compact: !!options.compact,
      dark: !!options.dark,
      tempo: 1.7,
      id: (name) => `${prefix}${name}`
    };
  }
  function ridge(rand, kind, n) {
    const spec = { plains: [[0.8, 0.6], [2.1, 0.3], [5, 0.1]], hills: [[1.1, 0.55], [2.6, 0.3], [5.5, 0.15]], mountains: [[1.4, 0.5], [3.1, 0.3], [6.8, 0.2]], dunes: [[1.9, 0.6], [3.7, 0.28], [7.1, 0.12]] }[kind];
    const comps = spec.map(([f = 1, a = 0]) => ({ f: f * (0.8 + rand() * 0.5), a, ph: rand() * Math.PI * 2 }));
    const v = [];
    for (let i = 0; i <= n; i += 1) {
      const x = i / n;
      let sum2 = 0;
      for (const c of comps) {
        const t = 2 * Math.PI * c.f * x + c.ph;
        sum2 += kind === "mountains" ? c.a * Math.pow(1 - Math.abs(Math.sin(t / 2)), 1.7) : kind === "dunes" ? c.a * Math.pow((Math.sin(t) + 1) / 2, 2.2) * (1 + 0.3 * Math.sin(t + 0.8)) : c.a * Math.sin(t);
      }
      v.push(sum2);
    }
    const lo = Math.min(...v), hi = Math.max(...v);
    return v.map((x) => (x - lo) / (hi - lo || 1));
  }
  function smoothPath(pts) {
    const first = pts[0];
    if (!first) return "";
    let d = `M${f1(first[0])} ${f1(first[1])}`;
    for (let i = 0; i < pts.length - 1; i += 1) {
      const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
      d += ` C${f1(p1[0] + (p2[0] - p0[0]) / 6)} ${f1(p1[1] + (p2[1] - p0[1]) / 6)} ${f1(p2[0] - (p3[0] - p1[0]) / 6)} ${f1(p2[1] - (p3[1] - p1[1]) / 6)} ${f1(p2[0])} ${f1(p2[1])}`;
    }
    return d;
  }
  var linePath = (pts) => `M${pts.map((p) => `${f1(p[0])} ${f1(p[1])}`).join(" L")}`;
  function heightAt(pts, x) {
    for (let i = 0; i < pts.length - 1; i += 1) {
      const a = pts[i], b = pts[i + 1];
      if (b[0] >= x) {
        const t = (x - a[0]) / (b[0] - a[0] || 1);
        return a[1] + (b[1] - a[1]) * t;
      }
    }
    return pts[pts.length - 1]?.[1] ?? 0;
  }
  function footGlow(id, x, y, reach, colour, alpha, W) {
    return `<defs><radialGradient id="${id}" cx="${f1(x)}" cy="${f1(y)}" r="${f1(reach * 0.45)}" gradientUnits="userSpaceOnUse" gradientTransform="translate(${f1(x)} ${f1(y)}) scale(1 .55) translate(${f1(-x)} ${f1(-y)})"><stop offset="0" stop-color="${colour}" stop-opacity="${alpha.toFixed(3)}"/><stop offset="1" stop-color="${colour}" stop-opacity="0"/></radialGradient></defs><rect width="${f1(W)}" height="${f1(y)}" fill="url(#${id})"/>`;
  }
  var circleD = (cx, cy, r) => `M${f1(cx - r)} ${f1(cy)}a${f1(r)} ${f1(r)} 0 1 0 ${f1(2 * r)} 0a${f1(r)} ${f1(r)} 0 1 0 ${f1(-2 * r)} 0`;
  var rectD = (x, y, w, h) => `M${f1(x)} ${f1(y)}h${f1(w)}v${f1(h)}h${f1(-w)}Z`;

  // src/presentation/hero/land.ts
  var DRESS = {
    desert: ["#e6c38e", "#d6a466", "#b07a45"],
    dry: ["#ccb48c", "#b08b5c", "#80603b"],
    green: ["#8fa996", "#5f8466", "#3a5a40"],
    tropical: ["#7ea88b", "#3f7a52", "#24502f"],
    cold: ["#a3b4c1", "#6b8494", "#3d5260"]
  };
  var TINT = {
    wet: ["#3d8a4c", [0.18, 0.38, 0.38]],
    autumn: ["#b86a2e", [0.1, 0.3, 0.26]],
    spring: ["#8cbc5e", [0.1, 0.28, 0.26]],
    hot: ["#e6d2a8", [0.18, 0.2, 0.16]]
  };
  var AUTUMN = ["#c8702e", "#d99a35", "#a8432a", "#b88a2a", "#c25a2c"].map(hex);
  var BLOSSOM = ["#f2c3d2", "#f7e3ea", "#eab0c4"].map(hex);
  var CANOPY = { broad: "#3f6b45", conifer: "#2f5240", palm: "#3e6a3a", acacia: "#5f6b38" };
  var ROLE_INDEX = { far: 0, mid: 1, near: 2 };
  var pick = (list, r) => list[Math.floor(r() * list.length)] ?? list[0];
  function treeKind(f) {
    if (f.neutral) return null;
    if (f.dress === "desert") return f.sea ? "palm" : null;
    if (f.dress === "tropical") return f.sea ? "palm" : "broad";
    if (f.dress === "cold") return "conifer";
    if (f.dress === "dry") return f.high ? null : "acacia";
    if (f.form === "mountains") return "conifer";
    return "broad";
  }
  function drawLand(scene) {
    const { W, H, yH, s, still, L, colours: sky, hueC, sky: theSky, id, memory, season, facts: f } = scene;
    const sunAlt = theSky.sun.altitude;
    const snow = season === "snow";
    const dress = DRESS[f.dress] ?? DRESS.green;
    const dunes = f.dress === "desert" && f.form !== "mountains" && !f.built;
    const farKind = f.neutral ? "plains" : dunes ? "dunes" : f.form;
    const amp = { plains: 6, hills: 24, mountains: 44, dunes: 16 }[farKind] * s;
    const hueRgb = hueC(45, 35);
    const rand = seeded(scene, "journey");
    const warm = memory ? 0 : sunAlt > -2 ? Math.exp(-(((sunAlt - 3) / 7) ** 2)) * 0.3 : 0;
    const moonLift = scene.moonUp * 0.1 * theSky.moon.lit;
    const lightX = scene.sunVisible || !memory && sunAlt > -3 ? scene.sunPos.x : scene.moonVisible && !memory && scene.moonPos ? scene.moonPos.x : W / 2;
    const lightStrength = memory ? 0 : scene.sunVisible ? smooth(-2, 20, sunAlt) * 0.9 + 0.1 : scene.moonUp ? 0.25 * theSky.moon.lit : 0;
    let n_ = 0;
    const uid = (name) => id(`${name}${n_++}`);
    const lit = (base, ri) => {
      let col = mix(base, hueRgb, 0.06);
      const night2 = mix(hex("#0a0f22"), col, 0.16 + moonLift);
      col = mix(night2, col, L);
      if (warm > 0) col = mix(col, hex("#e8955a"), warm * [1, 0.8, 0.55][ri]);
      col = mix(col, sky.hor, [0.6, 0.3, 0.05][ri] * (0.5 + 0.5 * L));
      if (memory) col = mix(col, [70, 76, 100], 0.25);
      return col;
    };
    const tinted = (ri) => {
      let col = hex(dress[ri]);
      const tint = season ? TINT[season] : void 0;
      if (tint) col = mix(col, hex(tint[0]), tint[1][ri] * (season === "wet" ? f.dress === "desert" ? 0.5 : f.dress === "dry" ? 1.7 : 1 : 1));
      if (f.terraces) col = mix(col, hex("#4f9a3e"), 0.25);
      if (snow && ri === 2 && f.form !== "plains") col = mix(col, hex("#e9eef3"), 0.55);
      if (snow && f.form === "plains") col = mix(col, hex("#eef2f5"), 0.7);
      return col;
    };
    const colour = (role) => lit(tinted(ROLE_INDEX[role]), ROLE_INDEX[role]);
    const out = [`<g class="sk-land">`];
    const n = 80;
    const rim = (topPath, role) => {
      let rc, ra = 0;
      if (scene.sunVisible || sunAlt > -4 && !memory) {
        rc = hex("#ffc58a");
        ra = smooth(30, 2, sunAlt) * 0.85;
      } else if (scene.moonVisible && !memory) {
        rc = hex("#dfe6ff");
        ra = 0.35 * theSky.moon.lit;
      }
      if (!rc || ra < 0.03) return "";
      const gid = uid(`rim${role}`), c = rgb(rc);
      return `<defs><linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="${f1(lightX - W * 0.5)}" y1="0" x2="${f1(lightX + W * 0.5)}" y2="0"><stop offset="0" stop-color="${c}" stop-opacity="0"/><stop offset=".5" stop-color="${c}" stop-opacity="${ra.toFixed(3)}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient></defs><path d="${topPath}" fill="none" stroke="url(#${gid})" stroke-width="${f1(1.4 * s)}"/>`;
    };
    const facets = (pts, depth, strength) => {
      if (lightStrength < 0.05) return "";
      const runs = [];
      let run = null;
      for (let i = 0; i < pts.length - 1; i += 1) {
        const [xa, ya] = pts[i], [xb, yb] = pts[i + 1];
        const slope = (yb - ya) / (xb - xa || 1), lee = slope > 0 !== lightX > (xa + xb) / 2 && Math.abs(slope) > 0.04;
        if (lee) {
          if (!run) {
            run = { pts: [[xa, ya]], steep: 0 };
            runs.push(run);
          }
          run.pts.push([xb, yb]);
          run.steep = Math.max(run.steep, Math.abs(slope));
        } else run = null;
      }
      return runs.filter((r) => r.pts.length > 1).map((r) => {
        const lower = [...r.pts].reverse().map(([x, y]) => `${f1(x)} ${f1(y + depth)}`);
        const a = Math.min(0.2, 0.05 + r.steep * 0.12) * strength * lightStrength;
        return `<path d="${linePath(r.pts)} L${lower.join(" L")}Z" fill="#000" fill-opacity="${a.toFixed(3)}"/>`;
      }).join("");
    };
    const ridgeLayer = (role, kind2, base, A, from = -4, to = W + 4, envelope) => {
      const e = ridge(rand, kind2, n), pts = [];
      for (let i = 0; i <= n; i += 1) {
        const x = from + (to - from) * (i / n), env = envelope ? envelope(i / n) : 1;
        pts.push([x, Math.max(yH, base + (1 - (e[i] ?? 0) * env) * A)]);
      }
      const topPath = kind2 === "mountains" ? linePath(pts) : smoothPath(pts);
      const bottom = envelope ? base + A + 2 : H;
      const col = colour(role);
      let fill;
      const capped = kind2 === "mountains" && role !== "near" && (snow || f.high && role === "far");
      if (capped || snow && role !== "near") {
        const white = mix(hex("#f3f6f9"), col, 0.2 + 0.55 * (1 - L));
        if (capped) {
          const sid = uid(`snow${role}`);
          out.push(`<defs><linearGradient id="${sid}" gradientUnits="userSpaceOnUse" x1="0" y1="${f1(base)}" x2="0" y2="${f1(base + A)}"><stop offset="0" stop-color="${rgb(white)}"/><stop offset="${snow ? 0.42 : 0.28}" stop-color="${rgb(white)}"/><stop offset="${snow ? 0.52 : 0.38}" stop-color="${rgb(col)}"/><stop offset="1" stop-color="${rgb(mix(col, BLACK, 0.1))}"/></linearGradient></defs>`);
          fill = `url(#${sid})`;
        } else fill = rgb(mix(col, white, 0.68));
      } else {
        const gid = uid(`lg${role}`);
        out.push(`<defs><linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="0" y1="${f1(base)}" x2="0" y2="${f1(Math.min(H, base + A + 60 * s))}"><stop offset="0" stop-color="${rgb(mix(col, WHITE, 0.07))}"/><stop offset="1" stop-color="${rgb(mix(col, BLACK, 0.15))}"/></linearGradient></defs>`);
        fill = `url(#${gid})`;
      }
      const heat = role === "far" && season === "hot" && sunAlt > 35 && !memory;
      out.push(`<path d="${topPath} L${f1(to)} ${f1(bottom)} L${f1(from)} ${f1(bottom)}Z" fill="${fill}"${heat ? ` filter="url(#${id("heat")})"` : ""}/>`);
      if (kind2 !== "plains") out.push(facets(pts, A * (kind2 === "mountains" ? 1.1 : 0.9), kind2 === "dunes" ? 1.5 : kind2 === "mountains" ? 1.3 : 0.8));
      out.push(rim(topPath, role));
      return { pts, col, base, A, topPath, role };
    };
    const kind = treeKind(f);
    const tree = (k, x, y, h, role, r) => {
      const ri = role === "near" ? 2 : 1;
      let canopy = lit(mix(tinted(ri), hex(CANOPY[k]), 0.55), ri);
      const trunk = lit(mix(hex("#4a3a2a"), tinted(ri), 0.3), ri);
      let bare = false;
      if (k === "broad" && season === "autumn" && !memory) canopy = lit(pick(AUTUMN, r), ri);
      if (k === "broad" && season === "spring" && r() < 0.35 && !memory) canopy = lit(pick(BLOSSOM, r), ri);
      if (k === "broad" && snow) bare = true;
      if (k === "broad" && season === "wet") canopy = lit(mix(hex(CANOPY.broad), hex("#2f7a3c"), 0.5), ri);
      const sway = role === "near" && !still ? ` class="sk-sway" style="--d:${((4 + r() * 3) * scene.tempo).toFixed(1)}s;--dl:${(-r() * 6).toFixed(1)}s;--a:${((0.8 + r() * 0.9) * 0.7).toFixed(2)}deg"` : "";
      const shade = lightX > x ? -1 : 1;
      let g;
      if (k === "conifer") {
        const w = h * 0.34;
        const snowcap = snow || f.dress === "cold" && (scene.month <= 3 || scene.month >= 11);
        g = `<path d="M${f1(-w)} 0 L0 ${f1(-h * 0.62)} L${f1(w)} 0Z M${f1(-w * 0.75)} ${f1(-h * 0.36)} L0 ${f1(-h)} L${f1(w * 0.75)} ${f1(-h * 0.36)}Z" fill="${rgb(canopy)}"/><path d="M0 ${f1(-h)} L${f1(shade * w * 0.75)} ${f1(-h * 0.36)} L0 ${f1(-h * 0.36)}Z M0 ${f1(-h * 0.62)} L${f1(shade * w)} 0 L0 0Z" fill="#000" fill-opacity=".12"/>` + (snowcap ? `<path d="M${f1(-w * 0.35)} ${f1(-h * 0.7)} L0 ${f1(-h)} L${f1(w * 0.35)} ${f1(-h * 0.7)}Z" fill="${rgb(lit(hex("#f2f5f8"), ri))}"/>` : "");
      } else if (k === "palm") {
        const lean = (r() - 0.5) * h * 0.5, tx = lean, ty = -h;
        const fronds = [-150, -115, -70, -30, 10, 45].map((a) => {
          const rad = a * Math.PI / 180, len = h * (0.42 + r() * 0.12), ex = tx + Math.cos(rad) * len, ey = ty + Math.sin(rad) * len * 0.55 + len * 0.35;
          return `M${f1(tx)} ${f1(ty)} Q${f1(tx + Math.cos(rad) * len * 0.6)} ${f1(ty + Math.sin(rad) * len * 0.6 - len * 0.12)} ${f1(ex)} ${f1(ey)}`;
        }).join(" ");
        g = `<path d="M0 0 Q${f1(lean * 0.2)} ${f1(-h * 0.5)} ${f1(tx)} ${f1(ty)}" fill="none" stroke="${rgb(trunk)}" stroke-width="${f1(1.3 * s)}" stroke-linecap="round"/><path d="${fronds}" fill="none" stroke="${rgb(canopy)}" stroke-width="${f1(1.6 * s)}" stroke-linecap="round"/>`;
      } else if (k === "acacia") {
        g = `<path d="M0 0 L${f1(h * 0.05)} ${f1(-h * 0.7)} M${f1(h * 0.03)} ${f1(-h * 0.45)} L${f1(-h * 0.25)} ${f1(-h * 0.72)}" stroke="${rgb(trunk)}" stroke-width="${f1(0.9 * s)}" fill="none"/><ellipse cx="0" cy="${f1(-h * 0.76)}" rx="${f1(h * 0.55)}" ry="${f1(h * 0.14)}" fill="${rgb(canopy)}"/>`;
      } else if (bare) {
        g = `<path d="M0 0 L0 ${f1(-h * 0.55)} L${f1(-h * 0.25)} ${f1(-h * 0.95)} M0 ${f1(-h * 0.55)} L${f1(h * 0.22)} ${f1(-h * 0.9)} M0 ${f1(-h * 0.7)} L${f1(h * 0.05)} ${f1(-h)}" stroke="${rgb(trunk)}" stroke-width="${f1(0.9 * s)}" fill="none" stroke-linecap="round"/>`;
      } else {
        const R = h * 0.3, c = rgb(canopy);
        g = `<rect x="${f1(-h * 0.04)}" y="${f1(-h * 0.45)}" width="${f1(h * 0.08)}" height="${f1(h * 0.45)}" fill="${rgb(trunk)}"/><circle cx="0" cy="${f1(-h * 0.62)}" r="${f1(R)}" fill="${c}"/><circle cx="${f1(-R * 0.7)}" cy="${f1(-h * 0.5)}" r="${f1(R * 0.75)}" fill="${c}"/><circle cx="${f1(R * 0.7)}" cy="${f1(-h * 0.52)}" r="${f1(R * 0.8)}" fill="${c}"/><circle cx="${f1(shade * R * 0.45)}" cy="${f1(-h * 0.55)}" r="${f1(R * 0.8)}" fill="#000" fill-opacity=".12"/>`;
      }
      return sway ? `<g transform="translate(${f1(x)} ${f1(y)})"><g${sway}>${g}</g></g>` : `<g transform="translate(${f1(x)} ${f1(y)})">${g}</g>`;
    };
    const treesAlong = (layer, density, hMin, hMax, avoidWords = false) => {
      if (!kind || f.built === "large" || f.built === "mega") return;
      const r = seeded(scene, `trees${layer.role}`), parts2 = [];
      const step = (kind === "palm" ? 22 : kind === "acacia" ? 30 : 9) * s;
      for (let x = -4; x < W + 4; x += step * (0.6 + r() * 0.8)) {
        if (r() > density) continue;
        const shrink = avoidWords && x < W * 0.62 ? 0.55 : 1;
        parts2.push(tree(kind, x, heightAt(layer.pts, x) + 1.5 * s, (hMin + r() * (hMax - hMin)) * s * shrink, layer.role, r));
      }
      out.push(parts2.join(""));
    };
    const boulders = (layer, count) => {
      const r = seeded(scene, `boulders${layer.role}`), parts2 = [];
      const ri = layer.role === "near" ? 2 : 1;
      const rock = rgb(lit(mix(hex("#b58a5f"), tinted(ri), 0.35), ri)), hi = rgb(lit(mix(hex("#e0bf91"), tinted(ri), 0.2), ri));
      for (let c = 0; c < count; c += 1) {
        const x = r() * W, y = heightAt(layer.pts, x) + 2 * s, k = 2 + Math.floor(r() * 3), sc = (layer.role === "near" ? 1.5 : 1) * s;
        for (let i = 0; i < k; i += 1) {
          const bx = x + (r() - 0.5) * 14 * sc, rx = (3 + r() * 5) * sc, by = y - rx * 0.4 - (i > 1 ? rx * 0.9 : 0);
          const hx = (lightX > bx ? 1 : -1) * rx * 0.3;
          parts2.push(`<ellipse cx="${f1(bx)}" cy="${f1(by)}" rx="${f1(rx)}" ry="${f1(rx * 0.72)}" fill="${rock}"/><ellipse cx="${f1(bx + hx)}" cy="${f1(by - rx * 0.2)}" rx="${f1(rx * 0.6)}" ry="${f1(rx * 0.4)}" fill="${hi}" fill-opacity="${(0.25 + 0.4 * lightStrength).toFixed(2)}"/>`);
        }
      }
      out.push(parts2.join(""));
    };
    const fields = (layer) => {
      const r = seeded(scene, "fields"), parts2 = [];
      const crop = season === "hot" || season === "autumn" ? lit(hex("#c9a24a"), 2) : season === "spring" || season === "wet" ? lit(hex("#6faa4c"), 2) : snow ? lit(hex("#eef2f5"), 2) : lit(mix(hex("#8fae62"), tinted(2), 0.5), 2);
      const hedge = rgb(lit(mix(hex("#35543a"), tinted(2), 0.3), 2));
      let y = layer.base + 6 * s;
      for (let k = 0; k < 6 && y < H; k += 1) {
        const h = (5 + k * k * 2.2) * s, tilt = (r() - 0.5) * 6 * s;
        const fill = k % 2 ? mix(layer.col, crop, 0.45) : mix(layer.col, WHITE, 0.05);
        parts2.push(`<path d="M-4 ${f1(y)} Q${f1(W / 2)} ${f1(y + tilt)} ${f1(W + 4)} ${f1(y - tilt * 0.5)} L${f1(W + 4)} ${f1(y + h)} Q${f1(W / 2)} ${f1(y + h + tilt)} -4 ${f1(y + h)}Z" fill="${rgb(fill)}"/>`);
        if (k > 0 && kind) {
          parts2.push(`<path d="M-4 ${f1(y)} Q${f1(W / 2)} ${f1(y + tilt)} ${f1(W + 4)} ${f1(y - tilt * 0.5)}" stroke="${hedge}" stroke-width="${f1(1.1 * s + k * 0.3)}" fill="none" stroke-opacity=".7"/>`);
          let bushes = "";
          for (let x = r() * 20; x < W; x += (14 + r() * 26) * s) if (r() < 0.5) bushes += circleD(x, y - (1 + k * 0.6) * s, (1.5 + k * 0.7) * s);
          if (bushes) parts2.push(`<path d="${bushes}" fill="${hedge}"/>`);
        }
        y += h;
      }
      out.push(parts2.join(""));
    };
    const terraces = (layer) => {
      const stroke = rgb(mix(layer.col, BLACK, 0.25)), parts2 = [];
      for (let k = 1; k <= 9; k += 1) parts2.push(`<path d="${smoothPath(layer.pts.map(([x, y]) => [x, y + k * 3.4 * s]))}" fill="none" stroke="${stroke}" stroke-opacity=".3" stroke-width="${f1(0.9 * s)}"/>`);
      out.push(parts2.join(""));
    };
    const ripples = (layer) => {
      const r = seeded(scene, "ripples"), parts2 = [], stroke = rgb(mix(layer.col, WHITE, 0.25));
      for (let k = 0; k < 9; k += 1) {
        const x = r() * W, y = heightAt(layer.pts, x) + (6 + r() * 30) * s, w = (18 + r() * 30) * s;
        parts2.push(`<path d="M${f1(x)} ${f1(y)} q${f1(w / 4)} ${f1(-2 * s)} ${f1(w / 2)} 0 t${f1(w / 2)} 0" fill="none" stroke="${stroke}" stroke-opacity=".45" stroke-width="${f1(0.8 * s)}"/>`);
      }
      out.push(parts2.join(""));
    };
    const mist = (y0) => {
      if (memory) return;
      const r = seeded(scene, "mist"), c = rgb(mix(sky.hor, WHITE, 0.5));
      const parts2 = [`<defs><radialGradient id="${id("mist")}"><stop offset="0" stop-color="${c}" stop-opacity=".55"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient></defs>`];
      for (let k = 0; k < 3; k += 1) {
        const cx = W * (0.15 + k * 0.35 + (r() - 0.5) * 0.1), cy = y0 + r() * 10 * s, d = 35 + r() * 25, a = (r() < 0.5 ? -1 : 1) * 24 * s;
        parts2.push(`<ellipse cx="${f1(cx)}" cy="${f1(cy)}" rx="${f1(W * 0.32)}" ry="${f1(9 * s)}" fill="url(#${id("mist")})"${still ? "" : ` class="sk-mist" style="--d:${d.toFixed(0)}s;--dl:${clockDelay(60, k * 13)}s;--a:${f1(a)}px"`}/>`);
      }
      out.push(parts2.join(""));
    };
    const night = memory || sunAlt < -2;
    const windowsOn = memory ? 0.18 : 0.32 * smooth(3, -7, sunAlt);
    const URBAN = (f.dress === "desert" ? ["#ddc9a3", "#e6d6b8", "#cdb58c", "#d8d0c0"] : f.dress === "cold" ? ["#c9ccd0", "#b3b9c0", "#d6d2c8", "#a9b0b8"] : ["#d2c9bb", "#bdb6aa", "#dacfb9", "#aaa59c", "#cbb79c"]).map(hex);
    const ROOFS = (f.dress === "cold" ? ["#5d6670", "#6b4a3f", "#4f5860"] : f.dress === "tropical" ? ["#8c4a3a", "#9a5a42", "#6f6a62"] : ["#4b4f57", "#8c4a3a", "#5c5148"]).map(hex);
    const urban = (ri, r) => lit(mix(pick(URBAN, r), tinted(ri), 0.12), ri);
    const building = (x, topY, w, base, col, style, r, opts = {}) => {
      if (topY >= H || base <= topY) return "";
      const shadeRight = lightX <= x + w / 2;
      let svg = `<rect x="${f1(x)}" y="${f1(topY)}" width="${f1(w + 0.5)}" height="${f1(base - topY)}" fill="${rgb(col)}"/>`;
      svg += `<rect x="${f1(shadeRight ? x + w * 0.78 : x)}" y="${f1(topY)}" width="${f1(w * 0.22)}" height="${f1(base - topY)}" fill="#000" fill-opacity="${(0.04 + 0.1 * lightStrength).toFixed(3)}"/>`;
      const roofCol = opts.roof ? rgb(opts.roof) : rgb(mix(col, BLACK, 0.08));
      if (style === "gable") svg += `<path d="M${f1(x - 0.5)} ${f1(topY)} L${f1(x + w / 2)} ${f1(topY - w * 0.45)} L${f1(x + w + 1)} ${f1(topY)}Z" fill="${roofCol}"/>`;
      else svg += `<path d="M${f1(x + w * 0.3)} ${f1(topY)} L${f1(x + w / 2)} ${f1(topY - w * 1.4)} L${f1(x + w * 0.7)} ${f1(topY)}Z" fill="${rgb(col)}"/>`;
      if (windowsOn > 0.01 && s > 0.45) {
        const ws = opts.window ?? 1;
        let warmD = "", coolD = "";
        for (let wy = topY + 2.5 * s * ws; wy < Math.min(base - 2 * s, H - 2); wy += 3.8 * s * ws) {
          for (let wx = x + 1.6 * s * ws; wx < x + w - 1.6 * s * ws; wx += 3.1 * s * ws) {
            if (r() < windowsOn) {
              const d = rectD(wx, wy, 1.3 * s * ws, 1.8 * s * ws);
              if (r() < 0.12) coolD += d;
              else warmD += d;
            } else {
              r();
            }
          }
        }
        const alpha = memory ? 0.45 : 0.9;
        if (warmD) svg += `<path d="${warmD}" fill="#ffd58f" fill-opacity="${alpha}"/>`;
        if (coolD) svg += `<path d="${coolD}" fill="#cfe4ff" fill-opacity="${alpha}"/>`;
      }
      return svg;
    };
    const houses = (layer, count, spread4) => {
      const r = seeded(scene, "town"), x0 = W * (0.4 + r() * 0.25), parts2 = [];
      const items = [];
      for (let i = 0; i < count; i += 1) items.push({ x: x0 + (r() - 0.5) * W * spread4, dy: (1 + r() * 14) * s, w: (5 + r() * 5) * s, h: (3.5 + r() * 3.5) * s, tower: i === 3 });
      items.sort((a, b) => a.dy - b.dy);
      for (const it of items) {
        const y = heightAt(layer.pts, it.x) + it.dy, wall = urban(1, r), roof = lit(pick(ROOFS, r), 1);
        parts2.push(building(it.x, y - (it.tower ? it.h * 2.6 : it.h), it.tower ? it.w * 0.55 : it.w, y + 2 * s, wall, it.tower ? "spire" : "gable", r, { window: 0.6, roof }));
      }
      out.push(parts2.join(""));
    };
    const lightsAlong = (y, from, to, cars) => {
      if (!night || s < 0.45) return;
      const r = seeded(scene, "street"), parts2 = [];
      parts2.push(`<path d="M${f1(from)} ${f1(y)} L${f1(to)} ${f1(y)}" stroke="#ffcf85" stroke-opacity=".14" stroke-width="${f1(4 * s)}"/>`);
      let dots = "";
      for (let x = from; x < to; x += (5 + r() * 4) * s) dots += `M${f1(x)} ${f1(y + (r() - 0.5) * s)}h0`;
      parts2.push(`<path d="${dots}" stroke="#ffcf85" stroke-opacity="${memory ? 0.4 : 0.9}" stroke-width="${f1(1.8 * s)}" stroke-linecap="round"/>`);
      if (cars && !still && !memory) {
        for (let k = 0; k < 5; k += 1) {
          const right = k % 2 === 0, dur = 14 + r() * 12;
          parts2.push(`<circle cx="0" cy="${f1(y + (right ? 1 : -1) * 0.8 * s)}" r="${f1(0.9 * s)}" fill="${right ? "#fff6e6" : "#ff6b5a"}" class="sk-drift" style="--d:${dur.toFixed(1)}s;--dl:${clockDelay(dur, k * 5.3)}s;--from:${f1(right ? from - 10 : to + 10)}px;--to:${f1(right ? to + 10 : from - 10)}px"/>`);
        }
      }
      out.push(parts2.join(""));
    };
    if (season === "hot" && sunAlt > 35 && !memory) out.push(`<defs><filter id="${id("heat")}" x="-5%" y="-20%" width="110%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".012 .18" numOctaves="1" seed="3">${still ? "" : `<animate attributeName="baseFrequency" dur="4s" values=".012 .18;.014 .22;.012 .18" repeatCount="indefinite"/>`}</feTurbulence><feDisplacementMap in="SourceGraphic" scale="${f1(3 * s)}"/></filter></defs>`);
    const SIZE = { town: 0, city: 1, large: 2, mega: 3 }[f.built ?? "town"];
    const dense = f.density === "dense", spread3 = f.density === "spread";
    const tall = f.height === "tall", lowRise = f.height === "low";
    const MAT = ({
      tropical: ["#ece3d3", "#ddd2bf", "#d3c8b5", "#e6dac6", "#c9bfae"],
      desert: ["#eee2c8", "#e2d0ab", "#f2e8d4", "#d8c49e"],
      dry: ["#e6d6b8", "#d8c6a4", "#ece0c8", "#cfbd9c"],
      green: ["#dcd6cb", "#cdc5b8", "#bfb8ad", "#d4c4ab", "#c8bba8"],
      cold: ["#d3d6da", "#bec5cb", "#cdbfb0", "#aeb6bd", "#c9c3b8"]
    }[f.dress] ?? ["#d6d0c4", "#c4bdb0"]).map(hex);
    const pitchedLow = f.dress === "cold" || f.dress === "green";
    const tanks = f.dress === "tropical" || f.dress === "dry" || f.dress === "desert";
    const ROOF2 = (f.dress === "cold" ? ["#59636d", "#4e7366", "#6b4a3f"] : ["#4b4f57", "#8c4a3a", "#6e5a4a"]).map(hex);
    const heightScale = [0.3, 0.5, 0.82, 1][SIZE] * (lowRise ? 0.42 : tall ? 1 : f.height === "mid" ? 0.8 : 0.9);
    const floorsOn = memory ? 0.2 : 0.5 * smooth(3, -7, sunAlt);
    const STEP = 3.4 * s;
    let glassId = "";
    const glass = () => {
      if (glassId) return glassId;
      glassId = id("glass");
      let gTop = night ? hex("#1b2442") : mix(sky.mid, hex("#7f9bb6"), 0.45), gBot = night ? hex("#0c1122") : mix(sky.hor, hex("#3f5468"), 0.55);
      if (memory) {
        gTop = mix(gTop, [60, 66, 90], 0.4);
        gBot = mix(gBot, [30, 34, 50], 0.4);
      }
      out.push(`<defs><linearGradient id="${glassId}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${rgb(gTop)}"/><stop offset="1" stop-color="${rgb(gBot)}"/></linearGradient></defs>`);
      return glassId;
    };
    const crownFactor = (b) => b.supertall ? 1.62 : b.landmark ? 1.13 : b.kind === "tower" || b.kind === "glass" ? 1.07 : b.kind === "low" && pitchedLow ? 1 + b.w * 0.3 / Math.max(1, b.h) : 1;
    const drawTower = (b, ri, haze, r) => {
      const x = b.x, w = b.w, top = b.top, base = Math.min(b.base, H + 2), h = base - top;
      if (h <= 0 || top >= H) return "";
      const isGlass = b.kind === "glass", lightRight = lightX > x + w / 2;
      const col = mix(lit(b.mat, ri), sky.hor, haze), body = isGlass ? `url(#${glass()})` : rgb(col);
      let bodyD = rectD(x, top, w + 0.4, h);
      const p = [];
      if (b.supertall) {
        for (let k = 1; k <= 3; k += 1) {
          const inset = w * 0.13 * k, hh = h * 0.12;
          bodyD += rectD(x + inset, top - hh * k, w - 2 * inset, hh + 0.5);
        }
        p.push(`<path d="${bodyD}" fill="${body}"/>`);
        p.push(`<line x1="${f1(x + w / 2)}" y1="${f1(top - h * 0.36)}" x2="${f1(x + w / 2)}" y2="${f1(top - h * 0.6)}" stroke="${rgb(col)}" stroke-width="${f1(0.9 * s)}"/>`);
      } else if (b.kind === "tower" || isGlass) {
        bodyD += rectD(x + w * 0.18, top - h * 0.06, w * 0.64, h * 0.06 + 0.5);
        p.push(`<path d="${bodyD}" fill="${body}"/>`);
        if (b.landmark) p.push(`<line x1="${f1(x + w / 2)}" y1="${f1(top - h * 0.06)}" x2="${f1(x + w / 2)}" y2="${f1(top - h * 0.13)}" stroke="${rgb(col)}" stroke-width="${f1(0.8 * s)}"/>`);
      } else {
        p.push(`<path d="${bodyD}" fill="${body}"/>`);
      }
      const crowned = b.supertall || b.kind === "tower" || isGlass;
      if (crowned) {
      } else if (b.kind === "low" && pitchedLow) {
        p.push(`<path d="M${f1(x - 0.4)} ${f1(top)} L${f1(x + w / 2)} ${f1(top - w * 0.3)} L${f1(x + w + 0.8)} ${f1(top)}Z" fill="${rgb(mix(lit(b.roof, ri), sky.hor, haze))}"/>`);
      } else if (tanks && r() < 0.6) {
        p.push(`<rect x="${f1(x + w * (0.2 + r() * 0.4))}" y="${f1(top - 2.2 * s)}" width="${f1(Math.max(1.6, w * 0.2))}" height="${f1(2.2 * s)}" rx="${f1(0.5 * s)}" fill="${rgb(mix(col, BLACK, 0.18))}"/>`);
      }
      const inLight = night || Math.abs(x + w / 2 - lightX) < W * 0.38;
      p.push(`<rect x="${f1(lightRight ? x : x + w * 0.76)}" y="${f1(top)}" width="${f1(w * 0.24)}" height="${f1(h)}" fill="#000" fill-opacity="${((0.05 + 0.11 * lightStrength) * (1 - haze * 0.6) * 0.6).toFixed(3)}"/>`);
      if (isGlass && !night && inLight) p.push(`<rect x="${f1(lightRight ? x + w * 0.82 : x)}" y="${f1(top)}" width="${f1(w * 0.18)}" height="${f1(h)}" fill="#fff" fill-opacity="${(0.04 + 0.16 * lightStrength).toFixed(3)}"/>`);
      else if (!isGlass && inLight) p.push(`<rect x="${f1(x)}" y="${f1(top)}" width="${f1(w + 0.4)}" height="${f1(0.9 * s)}" fill="#fff" fill-opacity="${(0.06 + 0.16 * lightStrength).toFixed(3)}"/>`);
      if (s > 0.5 && h > 10 * s && floorsOn > 0.01) {
        const rows2 = [];
        for (let y = top + 2.6 * s; y < base - 1.5 * s && y < H; y += STEP) rows2.push(y);
        const litRows = rows2.filter(() => r() < floorsOn * (1 - haze * 0.5));
        if (litRows.length) p.push(`<path d="${litRows.map((y) => `M${f1(x + w * 0.12)} ${f1(y)} h${f1(w * 0.76)}`).join("")}" stroke="${isGlass && r() < 0.5 ? "#d6e6ff" : "#ffd58f"}" stroke-opacity="${memory ? 0.4 : 0.85}" stroke-width="${f1(1.5 * s)}" stroke-dasharray="${isGlass ? `${f1(2.6 * s)} ${f1(0.8 * s)}` : `${f1(1.3 * s)} ${f1(1.5 * s)}`}"/>`);
      }
      if ((b.landmark || b.supertall) && night) p.push(`<circle cx="${f1(x + w / 2)}" cy="${f1(top - h * (b.supertall ? 0.6 : 0.13))}" r="${f1(1.1 * s)}" fill="#ff5b4a"${still ? "" : ` class="sk-redlight" style="animation-delay:${(-r() * 1.6).toFixed(2)}s"`}/>`);
      return p.join("");
    };
    const centresFor = (from, to, r) => {
      const span = to - from, n2 = SIZE >= 3 ? 2 : SIZE === 2 ? r() < 0.5 ? 2 : 1 : 1;
      const width = (SIZE >= 2 ? 0.16 + r() * 0.07 : 0.28) * (dense ? 1.5 : spread3 ? 0.85 : 1);
      return Array.from({ length: n2 }, (_, i) => ({ x: from + span * (n2 === 1 ? 0.55 + r() * 0.25 : 0.42 + i * 0.36 + (r() - 0.5) * 0.06), w: span * width, h: i === 0 ? 1 : 0.72 + r() * 0.2 }));
    };
    const skylineRow = (o) => {
      const r = seeded(scene, `sky${o.tag}`);
      const env = (x2) => Math.max(0.04, ...o.centres.map((c) => c.h * Math.exp(-(((x2 - c.x) / c.w) ** 2))));
      const list = [];
      let x = o.from, usedTall = false;
      while (x < o.to) {
        const big = SIZE >= 2, w = (big ? 6 + r() * 9 : 7 + r() * 10) * s * (o.depth === "front" ? 1 : 0.85);
        const cx = x + w / 2, e = env(cx), base = o.baseAt(cx), maxH = o.maxAt(cx), limit = base - yH - 2 * s;
        let h = maxH * (0.08 + 0.92 * Math.pow(e, 1.3)) * (0.6 + 0.4 * r()) * (o.depth === "front" ? 0.5 : o.depth === "rear" ? 0.85 : 1);
        if (dense && o.depth !== "front") h = Math.max(h, maxH * 0.32 * (0.7 + 0.3 * r()) * Math.min(1, e * 3));
        const b = { x, w, base, top: 0, h: 0, mat: pick(MAT, r), roof: pick(ROOF2, r), kind: "low" };
        if (o.depth === "back" && big && !lowRise && e > 0.75 && !usedTall && (tall || r() < 0.4)) {
          h = maxH;
          b.landmark = true;
          b.supertall = tall;
          usedTall = true;
        }
        const rel = h / Math.max(1, maxH);
        b.kind = b.landmark || rel > 0.5 && !lowRise ? big && (f.dress === "desert" || r() < 0.45) ? "glass" : "tower" : rel > 0.2 ? "mid" : "low";
        b.h = h;
        h = clamp(h, 3 * s, limit / crownFactor(b));
        b.top = base - h;
        list.push(b);
        const gap = dense ? 0.45 + r() * 0.25 : spread3 ? 0.9 + r() * 0.9 : 0.6 + r() * 0.42;
        x += w * gap;
      }
      const soft = !night, ri = o.depth === "front" ? 1 : 0;
      const haze = o.depth === "rear" ? soft ? 0.6 : 0.42 : o.depth === "back" ? soft ? 0.48 : 0.3 : soft ? 0.2 : 0.06;
      const rr = seeded(scene, `lights${o.tag}`);
      out.push(list.map((b) => drawTower(b, ri, haze, rr)).join(""));
      if (spread3 && kind && o.depth === "front") {
        const tr = seeded(scene, "citytrees"), trees = [];
        for (let tx = o.from; tx < o.to; tx += (10 + tr() * 16) * s) if (tr() < 0.5) trees.push(tree(kind, tx, o.baseAt(tx) + 1 * s, (6 + tr() * 5) * s, "mid", tr));
        out.push(trees.join(""));
      }
      return list;
    };
    const skyline = (from, to, baseAt, maxAt) => {
      const centres = centresFor(from, to, seeded(scene, "cityplan"));
      if (dense) skylineRow({ from, to, baseAt: (x) => baseAt(x) - 4 * s, maxAt, centres, depth: "rear", tag: "rear" });
      skylineRow({ from, to, baseAt: (x) => baseAt(x) - 2 * s, maxAt, centres, depth: "back", tag: "back" });
      skylineRow({ from, to, baseAt, maxAt, centres, depth: "front", tag: "front" });
    };
    const baseHaze = (pts) => {
      const hz = night ? mix(sky.hor, hex("#f2a35e"), 0.12) : mix(sky.hor, WHITE, 0.25), gid = uid("bh");
      out.push(`<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${rgb(hz)}" stop-opacity="0"/><stop offset="1" stop-color="${rgb(hz)}" stop-opacity="${night ? 0.35 : 0.55}"/></linearGradient></defs>`);
      out.push(`<path d="${linePath(pts.map(([x, y]) => [x, y - 12 * s]))} L${[...pts].reverse().map(([x, y]) => `${f1(x)} ${f1(y + 1)}`).join(" L")}Z" fill="url(#${gid})"/>`);
    };
    const coastCity = () => {
      const from = W * (dense ? 0.22 : 0.3), to = W + 4;
      const near01 = (x) => clamp((x - from) / (to - from), 0, 1);
      const shoreY = (x) => yH + (36 + 18 * near01(x)) * s;
      const maxAt = (x) => (shoreY(x) - yH - 3 * s) * heightScale;
      const shore = [];
      for (let i = 0; i <= 24; i += 1) {
        const x = from + (to - from) * (i / 24);
        shore.push([x, shoreY(x)]);
      }
      skyline(from, to, shoreY, maxAt);
      baseHaze(shore);
      out.push(`<path d="${linePath(shore)} L${[...shore].reverse().map(([x, y]) => `${f1(x)} ${f1(y + 3 * s)}`).join(" L")}Z" fill="${rgb(lit(mix(MAT[0], hex("#54524b"), 0.65), 1))}"/>`);
      if (!night) out.push(`<path d="${linePath(shore.map(([x, y]) => [x, y + 3 * s]))} L${[...shore].reverse().map(([x, y]) => `${f1(x)} ${f1(y + 11 * s)}`).join(" L")}Z" fill="${rgb(mix(lit(MAT[1], 1), sky.hor, 0.3))}" fill-opacity=".2"/>`);
      else {
        const rr = seeded(scene, "reflect");
        out.push(`<defs><linearGradient id="${id("rf")}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd58f" stop-opacity="${memory ? 0.3 : 0.6}"/><stop offset="1" stop-color="#ffd58f" stop-opacity="0"/></linearGradient></defs>`);
        for (let i = 0; i < 16; i += 1) {
          const x = from + rr() * (to - from), d = 1.4 + rr() * 2, dl = -rr() * 3;
          out.push(`<rect x="${f1(x)}" y="${f1(shoreY(x) + 3 * s)}" width="${f1(1.3 * s)}" height="${f1((6 + rr() * 14) * s)}" fill="url(#${id("rf")})"${still ? "" : ` class="sk-glint" style="--d:${d.toFixed(1)}s;--dl:${dl.toFixed(1)}s"`}/>`);
        }
        out.push(`<path d="${linePath(shore.map(([x, y]) => [x, y + 1.5 * s]))}" fill="none" stroke="#ffd08a" stroke-opacity="${memory ? 0.35 : 0.85}" stroke-width="${f1(1.3 * s)}" stroke-dasharray="${f1(0.8 * s)} ${f1(2.4 * s)}" stroke-linecap="round"/>`);
      }
      const wallY = (x) => yH + (44 + 24 * smooth(0.22, 0.95, x / W)) * s;
      const wall = [];
      for (let i = 0; i <= 24; i += 1) {
        const x = -4 + (W + 8) * (i / 24);
        wall.push([x, wallY(x)]);
      }
      const stone = lit(mix(MAT[0], hex("#8b8478"), 0.45), 2), gid = id("wall");
      out.push(`<defs><linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="0" y1="${f1(yH + 55 * s)}" x2="0" y2="${H}"><stop offset="0" stop-color="${rgb(mix(stone, WHITE, 0.08))}"/><stop offset=".08" stop-color="${rgb(stone)}"/><stop offset="1" stop-color="${rgb(mix(stone, BLACK, 0.3))}"/></linearGradient></defs>`);
      out.push(`<path d="${smoothPath(wall)} L${W + 4} ${H} L-4 ${H}Z" fill="url(#${gid})"/>`);
      const rail2 = rgb(mix(stone, BLACK, 0.4));
      out.push(`<path d="${smoothPath(wall.map(([x, y]) => [x, y - 4 * s]))}" fill="none" stroke="${rail2}" stroke-opacity=".7" stroke-width="${f1(0.8 * s)}"/>`);
      let posts = "", lamps = "", glows = "", bulbs = "";
      for (let x = 2; x < W; x += 7 * s) posts += `M${f1(x)} ${f1(wallY(x) - 4 * s)} V${f1(wallY(x))}`;
      out.push(`<path d="${posts}" stroke="${rail2}" stroke-opacity=".55" stroke-width="${f1(0.6 * s)}"/>`);
      for (let x = W * 0.12; x < W; x += 46 * s) {
        const y = wallY(x);
        lamps += `M${f1(x)} ${f1(y)}V${f1(y - 15 * s)}M${f1(x)} ${f1(y - 15 * s)}q${f1(2.5 * s)} 0 ${f1(3 * s)} ${f1(2 * s)}`;
        glows += circleD(x + 3 * s, y - 12.6 * s, 4.5 * s);
        bulbs += circleD(x + 3 * s, y - 12.6 * s, 1 * s);
      }
      out.push(`<path d="${lamps}" fill="none" stroke="${rail2}" stroke-width="${f1(0.9 * s)}"/>`);
      if (night) out.push(`<path d="${glows}" fill="#ffd08a" fill-opacity="${memory ? 0.06 : 0.14}"/><path d="${bulbs}" fill="#fff1cf" fill-opacity="${memory ? 0.5 : 0.95}"/>`);
      return stone;
    };
    const inlandCity = () => {
      if (f.form !== "plains") {
        const hills = ridgeLayer("far", farKind, yH, amp * 0.8);
        treesAlong(hills, 0.5, 2, 4);
      }
      const base = yH + 58 * s, maxH = (base - yH - 3 * s) * heightScale;
      skyline(-4, W + 4, () => base, () => maxH);
      baseHaze([[-4, base], [W + 4, base]]);
      out.push(`<rect x="-4" y="${f1(base)}" width="${W + 8}" height="${f1(16 * s)}" fill="${rgb(lit(mix(MAT[1], hex("#4a4842"), 0.6), 1))}"/>`);
      lightsAlong(base + 3 * s, -2, W + 2, true);
      const nr = seeded(scene, "nearroofs"), roofCol = lit(mix(MAT[1], hex("#3e3c38"), 0.55), 2);
      let x = -4, d = `M-4 ${H}`, edge = "";
      const tankMarks = [];
      while (x < W + 4) {
        const w = (16 + nr() * 26) * s, y = yH + (38 + 34 * smooth(0.3, 0.72, (x + w / 2) / W) + nr() * 7) * s;
        const seg = pitchedLow && nr() < 0.5 ? ` L${f1(x)} ${f1(y)} L${f1(x + w / 2)} ${f1(y - w * 0.22)} L${f1(x + w)} ${f1(y)}` : ` L${f1(x)} ${f1(y)} L${f1(x + w)} ${f1(y)}`;
        d += seg;
        edge += (edge ? "" : `M${f1(x)} ${f1(y)}`) + seg;
        if (tanks && nr() < 0.4) tankMarks.push(`<rect x="${f1(x + w * 0.5)}" y="${f1(y - 3 * s)}" width="${f1(3 * s)}" height="${f1(3 * s)}" rx="${f1(0.6 * s)}" fill="${rgb(mix(roofCol, BLACK, 0.15))}"/>`);
        x += w;
      }
      out.push(tankMarks.join(""));
      const tr = seeded(scene, "streettrees"), streetTree = f.dress === "cold" ? "conifer" : f.dress === "desert" ? "palm" : "broad";
      const trees = [];
      for (let tx2 = W * 0.4; tx2 < W + 4; tx2 += (9 + tr() * 14) * s) if (tr() < 0.55) trees.push(tree(streetTree, tx2, base + (15 + tr() * 2) * s, (8 + tr() * 6) * s, "mid", tr));
      out.push(trees.join(""));
      out.push(`<path d="${d} L${W + 4} ${H}Z" fill="${rgb(roofCol)}"/><path d="${edge}" fill="none" stroke="#fff" stroke-opacity="${(0.05 + 0.12 * lightStrength).toFixed(3)}" stroke-width="${f1(0.9 * s)}"/>`);
      const tx = seeded(scene, "roofmarks");
      let lines = "", seams = "";
      for (let k = 0; k < 26; k += 1) {
        const x0 = tx() * W, y0 = yH + (80 + tx() * 50) * s, w0 = (10 + tx() * 26) * s;
        lines += `M${f1(x0)} ${f1(y0)} h${f1(w0)}`;
        if (tx() < 0.6) seams += `M${f1(x0)} ${f1(y0)} v${f1((6 + tx() * 14) * s)}`;
      }
      out.push(`<defs><linearGradient id="${id("fade")}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset=".6" stop-color="#fff" stop-opacity="1"/></linearGradient><mask id="${id("fm")}"><rect width="${W}" height="${H}" fill="url(#${id("fade")})"/></mask></defs>`);
      out.push(`<g mask="url(#${id("fm")})"><path d="${lines}" stroke="#fff" stroke-opacity="${(0.05 + 0.08 * lightStrength).toFixed(3)}" stroke-width="${f1(0.8 * s)}"/><path d="${seams}" stroke="#000" stroke-opacity=".12" stroke-width="${f1(0.8 * s)}"/></g>`);
      if (night && s > 0.5) {
        const wr = seeded(scene, "nearwin");
        let wins = "";
        for (let k = 0; k < 10; k += 1) {
          const wx = W * (0.62 + wr() * 0.36), wy = yH + (86 + wr() * 30) * s;
          wins += `M${f1(wx)} ${f1(wy)} h${f1((6 + wr() * 10) * s)}`;
        }
        out.push(`<path d="${wins}" stroke="#ffd58f" stroke-opacity="${memory ? 0.35 : 0.75}" stroke-width="${f1(1.5 * s)}" stroke-dasharray="${f1(1.3 * s)} ${f1(1.6 * s)}"/>`);
      }
      return roofCol;
    };
    let near;
    const city = f.built && f.built !== "town";
    if (f.sea) {
      const seaBottom = yH + 46 * s;
      const water = mix(sky.hor, sky.mid, 0.35), deep = mix(mix(sky.mid, hex("#0d2e40"), 0.45), hex("#06091a"), 1 - L);
      out.push(`<defs><linearGradient id="${id("sea")}" x1="0" y1="${yH}" x2="0" y2="${f1(seaBottom)}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${rgb(memory ? mix(sky.hor, [40, 45, 70], 0.3) : water)}"/><stop offset="1" stop-color="${rgb(memory ? hex("#121833") : deep)}"/></linearGradient></defs><rect x="0" y="${yH}" width="${W}" height="${f1(H - yH)}" fill="url(#${id("sea")})"/>`);
      const sr = seeded(scene, "swell"), swell = rgb(mix(water, WHITE, 0.35));
      for (let k = 0; k < 9; k += 1) {
        const t = (k + 1) / 10, y = yH + 3 * s + t * t * (seaBottom - yH - 6 * s), w = (30 + t * 90) * s, x = sr() * (W - w);
        const d = (5 + sr() * 4) * scene.tempo, dl = -sr() * 6;
        out.push(`<path d="M${f1(x)} ${f1(y)} h${f1(w)}" stroke="${swell}" stroke-opacity="${(0.25 + 0.2 * L).toFixed(2)}" stroke-width="${f1((0.6 + t) * s)}" stroke-linecap="round"${still ? "" : ` class="sk-swell" style="--d:${d.toFixed(1)}s;--dl:${dl.toFixed(1)}s;--a:${f1((3 + t * 6) * s)}px"`}/>`);
      }
      const body = scene.sunVisible && sunAlt < 60 ? { x: scene.sunPos.x, col: sunAlt < 10 ? "#ffd2a0" : "#fff6e0", a: 0.9 } : scene.moonVisible && scene.moonPos && !memory && sunAlt < -4 ? { x: scene.moonPos.x, col: "#e6ecff", a: 0.55 * theSky.moon.lit + 0.15 } : null;
      if (body && body.x > -10 && body.x < W + 10) {
        const g = seeded(scene, `glint${Math.floor(body.x)}`);
        for (let i = 0; i < 16; i += 1) {
          const t = i / 16, y = yH + 2 * s + t * (seaBottom - yH - 6 * s), half = (2 + t * 13 + g() * 4) * s, dx = (g() - 0.5) * 6 * s * (1 + t);
          const op = body.a * (0.5 + 0.5 * g()), d = (1 + g() * 1.6) * 1.5, dl = -g() * 2;
          out.push(`<rect x="${f1(body.x + dx - half)}" y="${f1(y)}" width="${f1(half * 2)}" height="${f1(Math.max(0.8, 1.1 * s))}" rx="1" fill="${body.col}" fill-opacity="${op.toFixed(2)}"${still ? "" : ` class="sk-glint" style="--d:${d.toFixed(2)}s;--dl:${dl.toFixed(2)}s"`}/>`);
        }
      }
      if (!memory && sunAlt > 2 && s > 0.6) {
        const dur = 260, y = yH + 14 * s, sail = rgb(lit(hex("#f4efe4"), 1)), hull = rgb(lit(hex("#3a3a40"), 1));
        out.push(`<g${still ? ` transform="translate(${f1(W * 0.3)} 0)"` : ` class="sk-drift" style="--d:${dur}s;--dl:${clockDelay(dur)}s;--from:-20px;--to:${f1(W + 20)}px"`}><path d="M0 ${f1(y)} l${f1(3 * s)} ${f1(-8 * s)} l0 ${f1(8 * s)}Z" fill="${sail}"/><path d="M${f1(-1.5 * s)} ${f1(y + 0.5 * s)} h${f1(7 * s)} l${f1(-1.2 * s)} ${f1(1.5 * s)} h${f1(-4.6 * s)}Z" fill="${hull}"/></g>`);
      }
      const left = rand() < 0.5;
      if (f.form !== "plains") {
        const hills = ridgeLayer("far", farKind, yH + 1, 26 * s, left ? W * 0.45 : -4, left ? W + 4 : W * 0.55, (t) => left ? smooth(0, 0.5, t) : 1 - smooth(0.5, 1, t));
        if (kind === "conifer") treesAlong(hills, 0.7, 3, 6);
      }
      if (city) near = coastCity();
      else {
        const shore = ridgeLayer("near", dunes ? "dunes" : "plains", seaBottom, 14 * s);
        out.push(`<path d="${shore.topPath}" fill="none" stroke="#ffffff" stroke-opacity="${(0.25 + 0.3 * L).toFixed(2)}" stroke-width="${f1(1.2 * s)}" stroke-dasharray="${f1(10 * s)} ${f1(6 * s)}"${still ? "" : ` class="sk-lap"`}/>`);
        if (f.built === "town") houses(shore, 10, 0.3);
        else treesAlong(shore, kind === "palm" ? 0.75 : 0.5, kind === "palm" ? 16 : 10, kind === "palm" ? 26 : 18, true);
        near = shore.col;
      }
    } else if (city) {
      near = inlandCity();
    } else {
      const far = ridgeLayer("far", farKind, yH, amp);
      out.push(`<defs><linearGradient id="${id("hz")}" gradientUnits="userSpaceOnUse" x1="0" y1="${f1(yH - 6 * s)}" x2="0" y2="${f1(yH + 30 * s)}"><stop offset="0" stop-color="${rgb(sky.hor)}" stop-opacity="0"/><stop offset=".35" stop-color="${rgb(sky.hor)}" stop-opacity="${(0.32 + 0.1 * L).toFixed(2)}"/><stop offset="1" stop-color="${rgb(sky.hor)}" stop-opacity="0"/></linearGradient></defs><rect x="0" y="${f1(yH - 6 * s)}" width="${W}" height="${f1(36 * s)}" fill="url(#${id("hz")})"/>`);
      if (kind === "conifer" && f.form === "mountains") treesAlong(far, 0.45, 2, 4);
      if ((f.form === "hills" || f.form === "mountains") && (season === "wet" || sunAlt > -6 && sunAlt < 9 || f.terraces)) mist(yH + 18 * s);
      const mid = ridgeLayer("mid", farKind === "mountains" ? "hills" : farKind, yH + 22 * s, Math.max(10 * s, amp * 0.75));
      if (f.terraces) terraces(mid);
      if (f.boulders) boulders(mid, 7);
      if (f.built === "town") houses(mid, 18, 0.36);
      if (kind && kind !== "palm") treesAlong(mid, kind === "acacia" ? 0.25 : f.dress === "cold" || f.dress === "green" || f.dress === "tropical" ? 0.75 : 0.4, 4, 8);
      const ground = ridgeLayer("near", dunes ? "dunes" : f.form === "plains" || f.neutral ? "plains" : "hills", yH + 60 * s, 18 * s);
      if (f.form === "plains" && !dunes && !f.neutral) fields(ground);
      if (f.terraces) terraces(ground);
      if (dunes) ripples(ground);
      if (f.boulders) boulders(ground, 4);
      if (kind) treesAlong(ground, kind === "acacia" ? 0.25 : 0.5, 12, 20, true);
      near = ground.col;
    }
    out.push(`</g>`);
    return { svg: out.join(""), nearColour: near };
  }

  // src/presentation/hero/life.ts
  function drawLife(scene) {
    const { W, H, yH, s, sky, season, facts: f, memory, still } = scene;
    if (memory || still) return `<g class="sk-life"></g>`;
    const sunAlt = sky.sun.altitude, r = seeded(scene, "life"), html2 = [];
    const humid = f.dress === "tropical" || season === "wet" || f.dress === "green" && season !== "snow" && season !== "autumn";
    const wander = (amp, ampY, d) => `class="sk-wander" style="--d:${d.toFixed(1)}s;--dl:${(-r() * d).toFixed(1)}s;--x1:${f1((r() - 0.5) * amp)}px;--y1:${f1((r() - 0.5) * ampY)}px;--x2:${f1((r() - 0.5) * amp)}px;--y2:${f1((r() - 0.5) * ampY)}px;--x3:${f1((r() - 0.5) * amp)}px;--y3:${f1((r() - 0.5) * ampY)}px"`;
    if (sunAlt < -5 && humid && !f.built) {
      for (let i = 0; i < 9; i += 1) {
        const x = W * (0.35 + r() * 0.6), y = yH + (8 + r() * 60) * s, d = (8 + r() * 8) * scene.tempo;
        html2.push(`<g transform="translate(${f1(x)} ${f1(y)})"><g ${wander(30 * s, 16 * s, d)}><g class="sk-blink" style="--d:${(1.8 + r() * 2.4).toFixed(1)}s;--dl:${(-r() * 4).toFixed(1)}s"><circle r="${f1(3.2 * s)}" fill="#e8ff9a" fill-opacity=".25"/><circle r="${f1(1 * s)}" fill="#f4ffc4"/></g></g></g>`);
      }
    }
    if (sunAlt > 8 && (season === "spring" || season === "wet" || f.dress === "tropical" && season !== "snow") && !f.built) {
      for (let i = 0; i < 2; i += 1) {
        const x = W * (0.4 + r() * 0.5), y = yH + (14 + r() * 40) * s, d = 14 + r() * 8, col = ["#f2c14e", "#f5f1e6", "#e98b5f"][Math.floor(r() * 3)] ?? "#f2c14e";
        html2.push(`<g transform="translate(${f1(x)} ${f1(y)})"><g ${wander(70 * s, 24 * s, d)}><g class="sk-flap" style="--d:.18s"><path d="M0 0 C-3 -3 -4 -1 -3 1 C-2 2 -1 1 0 0Z M0 0 C3 -3 4 -1 3 1 C2 2 1 1 0 0Z" fill="${col}" transform="scale(${f1(1.3 * s)})"/></g></g></g>`);
      }
    }
    if (sunAlt > 5 && (season === "hot" || season === "spring" || f.dress === "dry" || f.dress === "desert")) {
      for (let i = 0; i < 9; i += 1) {
        const x = clamp(scene.sunPos.x + (r() - 0.5) * W * 0.6, 0, W), y = yH - r() * 60 * s, d = 7 + r() * 6;
        html2.push(`<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1((0.5 + r() * 0.7) * s)}" fill="#fff8e0" class="sk-rise" style="--d:${d.toFixed(1)}s;--dl:${(-r() * d).toFixed(1)}s;--o:${(0.35 + r() * 0.4).toFixed(2)};--x1:${f1((r() - 0.3) * 20 * s)}px;--y1:${f1(-(20 + r() * 40) * s)}px"/>`);
      }
    }
    if (season === "snow" && sunAlt > 3) {
      for (let i = 0; i < 16; i += 1) html2.push(`<circle cx="${f1(r() * W)}" cy="${f1(yH + (4 + r() * 70) * s)}" r="${f1(0.8 * s)}" fill="#fff" class="sk-tw" style="--d:${(1 + r() * 2).toFixed(1)}s;--dl:${(-r() * 3).toFixed(1)}s"/>`);
    }
    if (sky.falling === "rain") {
      const rr = seeded(scene, `rain${scene.journey.today}`), night = sunAlt < -4;
      let d = "";
      const drops = [];
      for (let i = 0; i < 34; i += 1) {
        const x = rr() * (W + 40 * s) - 20 * s, len = (7 + rr() * 7) * s, dur = 1.3 + rr() * 0.7;
        drops.push(`<path d="M${f1(x)} ${f1(-len)} l${f1(-len * 0.12)} ${f1(len)}" class="sk-fall" style="--d:${dur.toFixed(2)}s;--dl:${(-rr() * dur).toFixed(2)}s;--x1:${f1(-H * 0.12)}px;--y1:${f1(H + 2 * len)}px"/>`);
      }
      d = drops.join("");
      html2.push(`<g stroke="#e6eef6" stroke-opacity="${night ? 0.22 : 0.34}" stroke-width="${f1(0.7 * s)}" stroke-linecap="round" fill="none">${d}</g>`);
    } else if (sky.falling === "snow") {
      const rr = seeded(scene, `snow${scene.journey.today}`);
      const flakes = [];
      for (let i = 0; i < 40; i += 1) {
        const x = rr() * W, dur = 9 + rr() * 6, size = (0.7 + rr() * 0.9) * s;
        flakes.push(`<circle cx="${f1(x)}" cy="${f1(-4 * s)}" r="${f1(size)}" class="sk-fall" style="--d:${dur.toFixed(1)}s;--dl:${(-rr() * dur).toFixed(1)}s;--x1:${f1((rr() - 0.5) * 40 * s)}px;--y1:${f1(H + 8 * s)}px"/>`);
      }
      html2.push(`<g fill="#fff" fill-opacity=".8">${flakes.join("")}</g>`);
    }
    return `<g class="sk-life">${html2.join("")}</g>`;
  }
  function drifts(scene) {
    if (scene.memory || scene.still) return void 0;
    if (scene.season === "autumn" && treeKind(scene.facts) === "broad") return "autumn";
    if (scene.season === "spring") return "spring";
    return void 0;
  }
  function birdsFly(scene) {
    const alt = scene.sky.sun.altitude;
    return !scene.memory && !scene.still && alt > -4 && alt < 14;
  }

  // src/presentation/hero/sky-layer.ts
  function cityGlow(scene) {
    const built = scene.facts.built;
    return built ? { mega: 0.3, large: 0.26, city: 0.16, town: 0.08 }[built] : 0;
  }
  function drawSky(scene) {
    const { W, H, yH, top, s, sky, colours, memory, id, journey } = scene;
    const sunAlt = sky.sun.altitude;
    const out = [];
    out.push(`<defs><linearGradient id="${id("sky")}" x1="0" y1="0" x2="0" y2="${yH}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${rgb(colours.top)}"/><stop offset=".62" stop-color="${rgb(colours.mid)}"/><stop offset="1" stop-color="${rgb(colours.hor)}"/></linearGradient><clipPath id="${id("clip")}"><rect width="${W}" height="${yH}"/></clipPath></defs>`);
    out.push(`<rect width="${W}" height="${H}" fill="url(#${id("sky")})"/>`);
    if (!memory && sunAlt > -16 && sunAlt < 25) {
      const g = Math.exp(-(((sunAlt - 1.5) / (sunAlt < 1.5 ? 6.5 : 9)) ** 2)) * 0.8;
      const col = rgb(sunAlt < -3 ? hex("#e07a8c") : hex("#ffa36b"));
      const gx = clamp(scene.sunPos.x, -W * 0.15, W * 1.15);
      out.push(`<defs><radialGradient id="${id("tw")}" cx="${f1(gx)}" cy="${yH}" r="${f1(W * 0.75)}" gradientUnits="userSpaceOnUse" gradientTransform="translate(${f1(gx)} ${yH}) scale(1 .62) translate(${f1(-gx)} ${-yH})"><stop offset="0" stop-color="${col}" stop-opacity="${g.toFixed(3)}"/><stop offset=".45" stop-color="${col}" stop-opacity="${(g * 0.35).toFixed(3)}"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient></defs><rect width="${W}" height="${yH}" fill="url(#${id("tw")})"/>`);
    }
    const glow = cityGlow(scene);
    if (glow && sunAlt < -4) out.push(footGlow(id("cg"), W / 2, yH, W * 2.2, rgb(hex("#f2a35e")), glow * (memory ? 0.4 : 1) * smooth(-4, -10, sunAlt), W));
    if (journey.phase === "before") out.push(footGlow(id("b"), 0, yH, W, rgb(scene.hueC(62)), 0.55 * clamp(1 - (journey.daysUntil ?? 30) / 30, 0, 1), W));
    if (journey.phase === "return") out.push(footGlow(id("l"), W, yH, W, rgb(scene.hueC(62)), 0.35, W));
    const v = memory ? 1 : smooth(4, 14, -sunAlt);
    if (v > 0.01) {
      const r = seeded(scene, "stars");
      const pollution = 1 - glow * 1.8;
      const still = /* @__PURE__ */ new Map();
      out.push(`<g class="sk-stars" opacity="${v.toFixed(3)}">`);
      [[70, 0.45, 0.75, 0.55], [34, 0.8, 1.1, 0.75], [12, 1.2, 1.6, 0.95]].forEach(([n, r0, r1, op], layer) => {
        const dim = (layer === 0 ? 1 - 0.6 * sky.moon.lit * scene.moonUp : 1) * (layer < 2 ? pollution : 1);
        for (let i = 0; i < n; i += 1) {
          const x = r() * W, y = top * 0.4 + r() * (yH - top * 0.4 - 6 * s), size = (r0 + r() * (r1 - r0)) * Math.max(0.7, s);
          const tint = r(), col = tint < 0.2 ? "#dfe8ff" : tint > 0.88 ? "#fff0d8" : "#fff";
          const twinkles = r() < 0.35;
          const d = (3 + r() * 6) * scene.tempo, dl = -r() * 8;
          const alpha = (op * dim).toFixed(2);
          if (scene.still || !twinkles) {
            const k = `${col}|${alpha}`;
            still.set(k, (still.get(k) ?? "") + circleD(x, y, size));
          } else out.push(`<circle cx="${f1(x)}" cy="${f1(y)}" r="${size.toFixed(2)}" fill="${col}" fill-opacity="${alpha}" class="sk-tw" style="--d:${d.toFixed(1)}s;--dl:${dl.toFixed(1)}s"/>`);
        }
      });
      for (const [k, d] of still) {
        const [col, alpha] = k.split("|");
        out.push(`<path d="${d}" fill="${col}" fill-opacity="${alpha}"/>`);
      }
      out.push(`</g>`);
    }
    out.push(`<g class="sk-meteors" clip-path="url(#${id("clip")})"></g>`);
    if (scene.moonUp && scene.moonVisible && scene.moonPos) {
      out.push(`<defs><radialGradient id="${id("mg")}"><stop offset="0" stop-color="#c9d4ff" stop-opacity="${(0.22 * sky.moon.lit).toFixed(3)}"/><stop offset="1" stop-color="#c9d4ff" stop-opacity="0"/></radialGradient></defs><circle cx="${f1(scene.moonPos.x)}" cy="${f1(scene.moonPos.y)}" r="${f1(80 * s)}" fill="url(#${id("mg")})" clip-path="url(#${id("clip")})"/>`);
    }
    const cloudLayer = memory ? { defs: "", html: "" } : clouds(scene);
    out.push(cloudLayer.defs);
    return { svg: out.join(""), clouds: cloudLayer.html };
  }
  function clouds(scene) {
    const { W, yH, top, s, sky, id, still, facts, season } = scene, sunAlt = sky.sun.altitude;
    const r = seeded(scene, "clouds");
    let n = facts.dress === "desert" ? 1 : facts.dress === "dry" ? 2 : 3, a = facts.dress === "desert" ? 0.32 : 0.5, low = 0;
    if (season === "wet") {
      n = 5;
      a *= 1.35;
      low = 1;
    }
    if (season === "hot") a *= 0.7;
    let col, under, ua;
    if (sunAlt > 12) {
      col = "#ffffff";
      under = season === "wet" ? "#9aa6b4" : "#e8eef4";
      ua = season === "wet" ? 0.8 : 0.4;
    } else if (sunAlt > -2) {
      col = "#fff1e2";
      under = "#f29d7a";
      ua = 0.75;
    } else if (sunAlt > -10) {
      col = "#cf95a8";
      under = "#7d6a9a";
      ua = 0.5;
      a *= 0.7;
    } else {
      col = scene.moonUp ? "#8e9ac2" : "#5f6a92";
      under = col;
      ua = 0.3;
      a *= scene.moonUp ? 0.32 : 0.2;
    }
    const c = rgb(hex(col)), u = rgb(hex(under));
    const defs = `<defs><radialGradient id="${id("cp")}"><stop offset="0" stop-color="${c}" stop-opacity="${a.toFixed(3)}"/><stop offset=".55" stop-color="${c}" stop-opacity="${(a * 0.55).toFixed(3)}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient><radialGradient id="${id("cu")}"><stop offset="0" stop-color="${u}" stop-opacity="${(a * ua).toFixed(3)}"/><stop offset="1" stop-color="${u}" stop-opacity="0"/></radialGradient></defs>`;
    const layers = [];
    for (let i = 0; i < n; i += 1) {
      const w = (70 + r() * 70) * s * (1 + low * 0.4), cy = top + 14 * s + r() * (yH * (low ? 0.4 : 0.55) - top) + low * 20 * s;
      const dur = (120 + r() * 90) * 1.4, off = r() * dur, x0 = -w, span = W + 2 * w;
      const sx = r() * W;
      const puffs = [];
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (let k = 0; k < 5 + low; k += 1) {
        const px = -w / 2 + (k + 0.5) * (w / (5 + low)) + (r() - 0.5) * 6 * s, py = cy + (r() - 0.5) * 6 * s - Math.sin((k + 0.5) / 5 * Math.PI) * 7 * s;
        const rx = (16 + r() * 14) * s * (1 + low * 0.2), ry = rx * (0.55 + r() * 0.2);
        puffs.push(`<ellipse cx="${f1(px)}" cy="${f1(py + ry * 0.35)}" rx="${f1(rx * 1.1)}" ry="${f1(ry * 0.8)}" fill="url(#${id("cu")})"/><ellipse cx="${f1(px)}" cy="${f1(py)}" rx="${f1(rx)}" ry="${f1(ry)}" fill="url(#${id("cp")})"/>`);
        minX = Math.min(minX, px - rx * 1.1);
        maxX = Math.max(maxX, px + rx * 1.1);
        minY = Math.min(minY, py - ry);
        maxY = Math.max(maxY, py + ry * 1.15);
      }
      const bw = maxX - minX, bh = maxY - minY;
      const place = `left:${f1(minX)}px;top:${f1(minY)}px;width:${f1(bw)}px;height:${f1(bh)}px`;
      const move = still ? `transform:translateX(${f1(sx)}px)` : `--d:${dur.toFixed(0)}s;--dl:${clockDelay(dur, off)}s;--from:${f1(x0)}px;--to:${f1(x0 + span)}px`;
      layers.push(`<svg class="hero__cloud${still ? "" : " sk-drift"}" style="${place};${move}" viewBox="${f1(minX)} ${f1(minY)} ${f1(bw)} ${f1(bh)}" aria-hidden="true">${puffs.join("")}</svg>`);
    }
    return { defs, html: layers.join("") };
  }

  // src/presentation/hero/draw.ts
  var LIGHT_WORDS = "#fbf8f2";
  var DARK_WORDS = hex("#14202b");
  function drawHero(journey, options) {
    const scene = buildScene(journey, options);
    return graded(makeGrade(scene.memory, journey.sky.sun.altitude), () => {
      const sky = drawSky(scene);
      const bow = drawBow(scene);
      const land = drawLand(scene);
      const veil = scene.dark ? `<rect width="${scene.W}" height="${scene.H}" fill="#000" fill-opacity=".09"/>` : "";
      const box = `viewBox="0 0 ${scene.W} ${scene.H}" width="${scene.W}" height="${scene.H}" aria-hidden="true" focusable="false"`;
      const svg = `<svg class="hero__picture" ${box}>${sky.svg}</svg><div class="hero__clouds" style="height:${scene.yH}px">${sky.clouds}</div><svg class="hero__picture hero__front" ${box}>${bow.svg}${land.svg}${veil}${drawLife(scene)}${drawBodies(scene)}</svg>${drawSun(scene)}`;
      const ground = land.nearColour;
      const light = contrast(WHITE, ground) >= contrast(DARK_WORDS, ground);
      const best = Math.max(contrast(WHITE, ground), contrast(DARK_WORDS, ground));
      return {
        scene,
        svg,
        ink: light ? LIGHT_WORDS : "#14202b",
        ...best < 4.5 ? { shade: light ? "0 1px 12px rgb(0 0 0 / .5)" : "0 1px 12px rgb(255 255 255 / .55)" } : {}
      };
    });
  }

  // src/presentation/format.ts
  var noon = (date) => Temporal.isoDateAtNoon(date);
  var numberFormats = /* @__PURE__ */ new Map();
  function numberFormat(options) {
    const key3 = JSON.stringify(options);
    let cached = numberFormats.get(key3);
    if (!cached) {
      cached = new Intl.NumberFormat(void 0, options);
      numberFormats.set(key3, cached);
    }
    return cached;
  }
  function money(amount, currency) {
    const whole = Math.abs(amount % 1) < 5e-3;
    try {
      return numberFormat({ style: "currency", currency, minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 }).format(amount);
    } catch {
      return `${currency} ${amount.toFixed(whole ? 0 : 2)}`;
    }
  }
  function dateRange(start, end) {
    const format = Temporal.formatter(void 0, { day: "numeric", month: "short", year: "numeric" });
    try {
      const ranged = format;
      return start === end ? format.format(noon(start)) : ranged.formatRange(noon(start), noon(end));
    } catch {
      return `${format.format(noon(start))} – ${format.format(noon(end))}`;
    }
  }
  function dayName(date, today) {
    const distance = Temporal.dayDistance(today, date);
    if (distance === 0) return "Today";
    if (distance === 1) return "Tomorrow";
    if (distance === -1) return "Yesterday";
    const options = distance > 0 && distance < 7 ? { weekday: "long" } : { weekday: "short", day: "numeric", month: "short" };
    return Temporal.formatter(void 0, options).format(noon(date));
  }
  function clock(instant, timeZone) {
    return Temporal.formatter(void 0, { hour: "numeric", minute: "2-digit", timeZone }).format(new Date(instant));
  }
  function localClock(hour, minute) {
    const date = new Date(2e3, 0, 1, hour, minute);
    return Temporal.formatter(void 0, { hour: "numeric", minute: "2-digit" }).format(date);
  }
  function until(instant, now2 = /* @__PURE__ */ new Date()) {
    const minutes = Math.round((new Date(instant).getTime() - now2.getTime()) / 6e4);
    if (minutes < -1) return "now";
    if (minutes < 1) return "now";
    if (minutes < 60) return `in ${minutes} min`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) {
      const rest = minutes % 60;
      return rest && hours < 4 ? `in ${hours} h ${rest} min` : `in ${hours} h`;
    }
    return "";
  }
  function ago(instant, now2 = /* @__PURE__ */ new Date()) {
    const minutes = Math.round((now2.getTime() - new Date(instant).getTime()) / 6e4);
    if (minutes < 1) return "just now";
    if (minutes < 60) return `${minutes} min ago`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `${hours} h ago`;
    const days = Math.round(hours / 24);
    if (days === 1) return "yesterday";
    if (days < 7) return `${days} days ago`;
    return Temporal.formatter(void 0, { day: "numeric", month: "short" }).format(new Date(instant));
  }
  function plural2(count, one, many = `${one}s`) {
    return `${count} ${count === 1 ? one : many}`;
  }

  // src/presentation/hero/words.ts
  function eyebrow(journey) {
    const place = journey.sky.place.name;
    const clock2 = localClock(journey.localHour, journey.localMinute);
    switch (journey.phase) {
      case "before": {
        const when2 = journey.daysUntil === 1 ? "Tomorrow" : `In ${journey.daysUntil ?? 0} days`;
        return place ? `${when2} · ${clock2} in ${place}` : when2;
      }
      case "away":
        return `Day ${journey.dayNumber ?? 1} of ${journey.dayCount} · ${clock2} there`;
      case "return":
        return journey.dayCount > 1 ? "Last day · heading home" : "Today";
      case "after":
        return journey.daysSince === 1 ? "Back since yesterday" : `Back ${journey.daysSince ?? 0} days`;
    }
  }

  // src/presentation/hero/live.ts
  var models = /* @__PURE__ */ new Map();
  var measured = {};
  var scenes = /* @__PURE__ */ new WeakMap();
  var timers = /* @__PURE__ */ new WeakMap();
  function baseHeight(size) {
    if (size === "card") return 260;
    const wide = window.matchMedia?.("(min-width: 1100px)").matches ? 420 : window.matchMedia?.("(min-width: 760px)").matches ? 380 : 340;
    return wide;
  }
  function heroSize(size) {
    const page = window.matchMedia?.("(min-width: 1100px)").matches ? 1120 : window.matchMedia?.("(min-width: 760px)").matches ? 1040 : 620;
    const gutter = window.matchMedia?.("(min-width: 760px)").matches ? 24 : 18;
    const estimate = Math.round(Math.min(window.innerWidth || 390, page + 2 * gutter) - 2 * gutter);
    return { width: measured[size] ?? estimate, height: baseHeight(size) };
  }
  var looks = /* @__PURE__ */ new Map();
  function signature(journey, size, width, height) {
    const minute = Math.floor(journey.sky.at / 6e4);
    const parts2 = [size, journey.trip.id, width, height, minute, journey.phase, journey.dayNumber ?? "", journey.dayCount, journey.trip.startDate, journey.trip.endDate, document.documentElement.dataset.theme ?? "", reducedMotion()];
    let hash = 2166136261;
    for (const ch of parts2.join("|")) {
      hash ^= ch.charCodeAt(0);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(36);
  }
  function freshest(journey, key3) {
    const known = models.get(key3);
    if (known && known.sky.at > journey.sky.at && known.phase === journey.phase && known.trip.startDate === journey.trip.startDate && known.trip.endDate === journey.trip.endDate) {
      return { ...journey, sky: known.sky, localHour: known.localHour, localMinute: known.localMinute };
    }
    return journey;
  }
  function draws(key3, journey, size, width, height) {
    const base = baseHeight(size);
    const picture = drawHero(journey, { width, height, ...height > base ? { skyHeight: Math.round(base * 0.6) } : {}, compact: size === "card", dark: document.documentElement.dataset.theme === "dark", still: reducedMotion() });
    const look = { sig: signature(journey, size, width, height), ink: picture.ink, ...picture.shade ? { shade: picture.shade } : {}, s: picture.scene.s, width, height };
    looks.set(key3, look);
    return { ...look, svg: picture.svg, scene: picture.scene };
  }
  var kept = /* @__PURE__ */ new Map();
  var KEEP = 8;
  function keep(key3, sig, scene, at = Date.now()) {
    kept.delete(key3);
    kept.set(key3, { sig, scene, at });
    while (kept.size > KEEP) kept.delete(kept.keys().next().value ?? "");
  }
  function heroLook(journey, size) {
    const key3 = `${size}:${journey.trip.id}`;
    const latest = freshest(journey, key3);
    models.set(key3, latest);
    const { width } = heroSize(size);
    const last = looks.get(key3);
    const height = last && last.width === width ? last.height : baseHeight(size);
    const sig = signature(latest, size, width, height);
    if (last?.sig === sig && kept.get(key3)?.sig === sig) return { ...last, journey: latest };
    const drawn = draws(key3, latest, size, width, height);
    return { sig: drawn.sig, ink: drawn.ink, ...drawn.shade ? { shade: drawn.shade } : {}, s: drawn.s, width, height, svg: drawn.svg, journey: latest };
  }
  function restore(root) {
    root.querySelectorAll(".hero__scene[data-kept]").forEach((place) => {
      place.removeAttribute("data-kept");
      const hero2 = place.closest(".hero[data-hero]");
      const entry = hero2 ? kept.get(hero2.dataset.hero ?? "") : void 0;
      if (!hero2 || !entry || entry.scene === place) return;
      if (entry.sig !== place.dataset.sig) {
        draw(hero2, false);
        return;
      }
      place.replaceWith(entry.scene);
      entry.scene.removeAttribute("data-morph-skip");
      const late = Date.now() - entry.at;
      if (late > 0) for (const animation of entry.scene.getAnimations({ subtree: true })) animation.currentTime = Number(animation.currentTime ?? 0) + late;
      keep(hero2.dataset.hero ?? "", entry.sig, entry.scene);
    });
  }
  function prepare(key3) {
    const journey = models.get(key3);
    if (!journey) return;
    const size = key3.startsWith("card") ? "card" : "full";
    const { width } = heroSize(size);
    const last = looks.get(key3);
    const height = last && last.width === width ? last.height : baseHeight(size);
    const sig = signature(journey, size, width, height);
    if (kept.get(key3)?.sig === sig) return;
    const drawn = draws(key3, journey, size, width, height);
    const scene = document.createElement("div");
    scene.className = "hero__scene";
    scene.setAttribute("aria-hidden", "true");
    scene.dataset.sig = drawn.sig;
    scene.innerHTML = drawn.svg;
    keep(key3, drawn.sig, scene);
  }
  var idle = (work) => {
    const w = window;
    if (w.requestIdleCallback) w.requestIdleCallback(work, { timeout: 3e3 });
    else window.setTimeout(work, 300);
  };
  function prepareCounterpart(key3) {
    const journey = models.get(key3);
    if (!journey) return;
    const other = key3.startsWith("card") ? `full:${journey.trip.id}` : `card:${journey.trip.id}`;
    if (!models.has(other)) models.set(other, journey);
    idle(() => prepare(other));
  }
  function now(journey) {
    const at = /* @__PURE__ */ new Date();
    const sky = selectSky(journey.trip, at, journey.phase);
    const clock2 = Temporal.zonedParts(at, sky.place.timeZone);
    return { ...journey, sky, localHour: clock2.hour, localMinute: clock2.minute };
  }
  function draw(el, fresh) {
    const key3 = el.dataset.hero ?? "";
    const size = key3.startsWith("card") ? "card" : "full";
    let journey = models.get(key3);
    if (!journey) return;
    if (fresh) {
      journey = now(journey);
      models.set(key3, journey);
    }
    const width = Math.round(el.clientWidth) || heroSize(size).width;
    measured[size] = width;
    const base = baseHeight(size);
    const words2 = el.querySelector(".hero__words");
    const height = Math.max(base, Math.ceil((words2?.offsetHeight ?? 0) + 18 + 8 + base * 0.6));
    const scene = el.querySelector(".hero__scene");
    const drawn = draws(key3, journey, size, width, height);
    if (scene) {
      scene.removeAttribute("data-morph-skip");
      scene.innerHTML = drawn.svg;
      scene.dataset.sig = drawn.sig;
      keep(key3, drawn.sig, scene);
    }
    el.style.height = `${height}px`;
    el.dataset.w = String(width);
    if (words2) {
      words2.style.color = drawn.ink;
      words2.style.textShadow = drawn.shade ?? "";
      words2.style.setProperty("--title", `${(42 * drawn.s).toFixed(1)}px`);
      const brow = words2.querySelector(".hero__eyebrow");
      if (brow) brow.textContent = eyebrow(journey);
    }
    scenes.set(el, drawn.scene);
    delete el.dataset.stale;
    schedule(el);
  }
  function schedule(el) {
    for (const t of timers.get(el) ?? []) clearTimeout(t);
    const list = [];
    timers.set(el, list);
    const scene = scenes.get(el);
    if (!scene || reducedMotion()) return;
    if (birdsFly(scene)) {
      const flock = () => {
        birds(el);
        list.push(window.setTimeout(flock, 22e3 + Math.random() * 16e3));
      };
      list.push(window.setTimeout(flock, 2500 + Math.random() * 4e3));
    }
    const season = drifts(scene);
    if (season) {
      const drop = () => {
        drifter(el, season);
        list.push(window.setTimeout(drop, 7e3 + Math.random() * 7e3));
      };
      list.push(window.setTimeout(drop, 1500));
    }
  }
  var quiet = (el) => !el.isConnected || el.classList.contains("is-still") || document.hidden || reducedMotion();
  function birds(el) {
    const scene = scenes.get(el), life = el.querySelector(".sk-life");
    if (!scene || !life || quiet(el)) return;
    const { W, yH, s, skyBright } = scene, r = rng(Math.random() * 2 ** 32 >>> 0);
    const n = 3 + Math.floor(r() * 4), y0 = yH * (0.3 + r() * 0.35), right = r() < 0.5;
    const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
    let inner = "";
    for (let i = 0; i < n; i += 1) inner += `<g transform="translate(${f1((i % 2 ? -1 : 1) * i * 7 * s)} ${f1(i * 4 * s * (r() * 0.6 + 0.7))})"><path class="sk-flap" style="--d:${(0.32 + r() * 0.12).toFixed(2)}s" d="M${f1(-4 * s)} 0 Q${f1(-2 * s)} ${f1(-2.4 * s)} 0 0 Q${f1(2 * s)} ${f1(-2.4 * s)} ${f1(4 * s)} 0" fill="none" stroke="${skyBright ? "#2b2f3a" : "#0d1020"}" stroke-opacity=".75" stroke-width="${f1(0.9 * s)}" stroke-linecap="round"/></g>`;
    g.innerHTML = inner;
    life.appendChild(g);
    const flight = g.animate([
      { transform: `translate(${right ? -30 : W + 30}px, ${y0}px)` },
      { transform: `translate(${W / 2}px, ${y0 - 14 * s}px)` },
      { transform: `translate(${right ? W + 40 : -40}px, ${y0 - 4 * s}px)` }
    ], { duration: 16e3 + r() * 6e3, easing: "linear" });
    flight.onfinish = () => g.remove();
  }
  function drifter(el, season) {
    const scene = scenes.get(el), life = el.querySelector(".sk-life");
    if (!scene || !life || quiet(el)) return;
    const { W, yH, s } = scene;
    const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
    const col = season === "autumn" ? ["#c4733a", "#d99a35", "#a8432a"][Math.floor(Math.random() * 3)] : "#f6c3d4";
    g.innerHTML = season === "autumn" ? `<path d="M0 -4 C3 -3 4 1 0 4 C-4 1 -3 -3 0 -4Z" fill="${col}" transform="scale(${f1(s)})"/>` : `<ellipse rx="${f1(2.2 * s)}" ry="${f1(1.5 * s)}" fill="${col}"/>`;
    life.appendChild(g);
    const y0 = yH * (0.25 + Math.random() * 0.4), fromRight = Math.random() < 0.4;
    const xs = fromRight ? [W + 12, W * 0.7, W * 0.38, -12] : [-12, W * 0.3, W * 0.62, W + 12];
    const fall = g.animate(xs.map((x, i) => ({ transform: `translate(${x}px, ${y0 + i * 18 * s + (i % 2 ? -8 : 6) * s}px) rotate(${i * 150}deg)` })), { duration: 9e3 + Math.random() * 3e3, easing: "ease-in-out" });
    fall.onfinish = () => g.remove();
  }
  function makeGrain() {
    try {
      const n = 180, canvas = document.createElement("canvas");
      canvas.width = canvas.height = n;
      const g = canvas.getContext("2d");
      if (!g) return;
      const img = g.createImageData(n, n), r = rng(11);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = r() < 0.5 ? 0 : 255;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
        img.data[i + 3] = Math.round(r() * r() * r() * 26);
      }
      g.putImageData(img, 0, 0);
      document.documentElement.style.setProperty("--grain", `url(${canvas.toDataURL()})`);
    } catch {
    }
  }
  function startHeroes(stage) {
    makeGrain();
    const seen = /* @__PURE__ */ new WeakSet();
    const visible = typeof IntersectionObserver === "function" ? new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const el = entry.target;
        if (entry.isIntersecting && el.dataset.stale) draw(el, true);
      }
    }) : void 0;
    let queued = false;
    const scan2 = () => {
      queued = false;
      stage.querySelectorAll(".hero[data-hero]").forEach((el) => {
        const width = Math.round(el.clientWidth);
        const wrong = Math.abs(width - Number(el.dataset.w)) > 1;
        const words2 = el.querySelector(".hero__words");
        const crowded = !!words2 && words2.offsetHeight + 26 > el.clientHeight * 0.4 + 1;
        const first = !seen.has(el);
        if (first) {
          seen.add(el);
          visible?.observe(el);
        }
        if (wrong || crowded) draw(el, false);
        else if (first) adopt(el);
        const scene = el.querySelector(".hero__scene");
        const key3 = el.dataset.hero ?? "";
        if (scene?.dataset.sig && kept.get(key3)?.scene !== scene) keep(key3, scene.dataset.sig, scene);
        if (first) prepareCounterpart(key3);
      });
    };
    const rescan = () => {
      if (!queued) {
        queued = true;
        requestAnimationFrame(scan2);
      }
    };
    new MutationObserver(() => {
      restore(stage);
      rescan();
    }).observe(stage, { childList: true, subtree: true });
    window.addEventListener("resize", rescan);
    new MutationObserver(() => stage.querySelectorAll(".hero[data-hero]").forEach((el) => draw(el, false))).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const tick = () => {
      stage.querySelectorAll(".hero[data-hero]").forEach((el) => {
        if (document.hidden || el.classList.contains("is-still")) el.dataset.stale = "1";
        else {
          draw(el, true);
          prepareCounterpart(el.dataset.hero ?? "");
        }
      });
      window.setTimeout(tick, 6e4 - Date.now() % 6e4 + 50);
    };
    window.setTimeout(tick, 6e4 - Date.now() % 6e4 + 50);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) stage.querySelectorAll(".hero[data-stale]").forEach((el) => {
        if (!el.classList.contains("is-still")) draw(el, true);
      });
    });
  }
  function adopt(el) {
    const key3 = el.dataset.hero ?? "", journey = models.get(key3);
    if (!journey) return;
    const size = key3.startsWith("card") ? "card" : "full";
    scenes.set(el, buildScene(journey, { width: Number(el.dataset.w), height: el.clientHeight || baseHeight(size), compact: size === "card", still: reducedMotion() }));
    schedule(el);
  }

  // src/presentation/icons.ts
  var PATHS = {
    home: '<path d="M4 11.5 12 5l8 6.5"/><path d="M6.5 10v9h11v-9"/><path d="M10 19v-5h4v5"/>',
    bag: '<path d="M5.5 8.5h13l-1 11h-11z"/><path d="M9 8.5V7a3 3 0 0 1 6 0v1.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    settings: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
    back: '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
    more: '<circle cx="6" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="18" cy="12" r="1.2"/>',
    check: '<path d="m5.5 12.5 4 4 9-9.5"/>',
    star: '<path d="m12 4.5 2.3 4.8 5.2.7-3.8 3.6.9 5.2L12 16.3l-4.6 2.5.9-5.2L4.5 10l5.2-.7z"/>',
    starFilled: '<path fill="currentColor" d="m12 4.5 2.3 4.8 5.2.7-3.8 3.6.9 5.2L12 16.3l-4.6 2.5.9-5.2L4.5 10l5.2-.7z"/>',
    arrow: '<path d="M5 12h13M13 6.5l5.5 5.5-5.5 5.5"/>',
    close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    trash: '<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/>',
    help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.4a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.1-2.4 3.7"/><path d="M12 16.9v.2"/>',
    calendar: '<rect x="4.5" y="6" width="15" height="13.5" rx="2.5"/><path d="M4.5 10.5h15M9 4v4M15 4v4"/>',
    wallet: '<path d="M5 7.5h12.5a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2H16"/><circle cx="16" cy="13.5" r="1"/>',
    note: '<path d="M6.5 4.5h8l3 3v12h-11z"/><path d="M9.5 11h5M9.5 14.5h5"/>',
    task: '<circle cx="12" cy="12" r="7.5"/><path d="m9 12 2 2 4-4"/>',
    sparkle: '<path d="M12 4.5c.6 3.7 2.8 5.9 6.5 6.5-3.7.6-5.9 2.8-6.5 6.5-.6-3.7-2.8-5.9-6.5-6.5 3.7-.6 5.9-2.8 6.5-6.5z"/>',
    undo: '<path d="M8 8.5H14a4.5 4.5 0 0 1 0 9h-4"/><path d="M10.5 5.5 7.5 8.5l3 3"/>',
    download: '<path d="M12 4.5v10M7.5 10.5 12 15l4.5-4.5M5 19.5h14"/>',
    upload: '<path d="M12 15.5v-10M7.5 9.5 12 5l4.5 4.5M5 19.5h14"/>',
    clock: '<circle cx="12" cy="12" r="7.5"/><path d="M12 8v4.5l3 2"/>',
    pin: '<path d="M12 20s6-5.4 6-10a6 6 0 0 0-12 0c0 4.6 6 10 6 10z"/><circle cx="12" cy="10" r="2"/>',
    inbox: '<path d="M4.5 13.5 7 6.5h10l2.5 7v5h-15z"/><path d="M4.5 13.5h4l1 2h5l1-2h4"/>',
    route: '<circle cx="6" cy="17.5" r="2"/><circle cx="18" cy="6.5" r="2"/><path d="M8 17.5h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7"/>',
    shield: '<path d="M12 4.5 18.5 7v4.5c0 4-2.8 7-6.5 8.5-3.7-1.5-6.5-4.5-6.5-8.5V7z"/>',
    minus: '<path d="M6 12h12"/>',
    edit: '<path d="M5 19l1-4L15.5 5.5l3 3L9 18z"/><path d="M13.5 7.5l3 3"/>',
    leave: '<path d="M14 5.5h4.5v13H14"/><path d="M10.5 8.5 7 12l3.5 3.5M7 12h9"/>',
    suitcase: '<rect x="4.5" y="7.5" width="15" height="11.5" rx="2"/><path d="M9.5 7.5V5.5h5v2M9 7.5v11.5M15 7.5v11.5"/>',
    sun: '<circle cx="12" cy="12" r="3.5"/><path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.4 1.4M16.6 16.6 18 18M6 18l1.4-1.4M16.6 7.4 18 6"/>',
    plug: '<path d="M9 4.5v4M15 4.5v4M7 8.5h10v3a5 5 0 0 1-10 0z"/><path d="M12 16.5v3"/>',
    shirt: '<path d="M9 4.5 4.5 7l1.8 3.6 2.2-1v9.9h7v-9.9l2.2 1L19.5 7 15 4.5a3 3 0 0 1-6 0z"/>',
    drop: '<path d="M12 4.5s5.5 5.8 5.5 9.6a5.5 5.5 0 0 1-11 0c0-3.8 5.5-9.6 5.5-9.6z"/>',
    pill: '<rect x="4" y="9" width="16" height="7" rx="3.5" transform="rotate(-35 12 12.5)"/><path d="m10.2 8.6 3.9 5.6"/>',
    passport: '<rect x="6" y="4" width="12" height="16" rx="2"/><circle cx="12" cy="11" r="2.8"/><path d="M9.5 16.5h5"/>',
    moon: '<path d="M18.5 14.5A7 7 0 0 1 9.5 5.5a7 7 0 1 0 9 9z"/>',
    bowl: '<path d="M4 11h16a8 8 0 0 1-16 0z"/><path d="M9 7.5c0-1 1-1.5 1-2.5M13 7.5c0-1 1-1.5 1-2.5"/>',
    bed: '<path d="M3.5 18.5V6.5M3.5 14h17v4.5M20.5 14v-2.5a2.5 2.5 0 0 0-2.5-2.5h-7.5V14"/><circle cx="7" cy="11" r="1.6"/>'
  };
  function icon(name, className = "icon") {
    return trusted(`<svg class="${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${PATHS[name]}</svg>`);
  }

  // src/presentation/meaning-loader.ts
  var loading;
  function loadMeaning() {
    loading ?? (loading = new Promise((resolve) => {
      const ready = () => {
        const table = globalThis.AYANA_MEANING;
        try {
          resolve(table ? meaningFrom(table) : void 0);
        } catch {
          resolve(void 0);
        }
      };
      if (globalThis.AYANA_MEANING) {
        ready();
        return;
      }
      const script = document.createElement("script");
      script.src = "meaning.js";
      script.async = true;
      script.addEventListener("load", ready);
      script.addEventListener("error", () => resolve(void 0));
      document.head.append(script);
    }));
    return loading;
  }

  // src/presentation/learning-choice.ts
  var KEY = "ayana.learning";
  function learningChoice() {
    try {
      return localStorage.getItem(KEY) === "on";
    } catch {
      return false;
    }
  }
  function writeLearningChoice(on) {
    try {
      localStorage.setItem(KEY, on ? "on" : "off");
    } catch {
    }
  }

  // src/presentation/reader-choice.ts
  var READER_CHOICES = [
    { name: "lattice", label: "Lattice", hint: "Reads the whole line at once, and asks when it isn't sure" },
    { name: "rules", label: "First reader", hint: "Ordered rules, the first that fits wins: kept to compare" }
  ];
  var KEY2 = "ayana.reader";
  function readerChoice() {
    try {
      return localStorage.getItem(KEY2) === "rules" ? "rules" : "lattice";
    } catch {
      return "lattice";
    }
  }
  function writeReaderChoice(name) {
    try {
      localStorage.setItem(KEY2, name);
    } catch {
    }
  }

  // src/presentation/views/answers.ts
  var PART_NAMES = {
    days: "Days",
    company: "People & places",
    money: "Money",
    things: "Things",
    rhythm: "Rhythm",
    journal: "Journal"
  };
  var PART_ICONS = {
    days: "calendar",
    company: "pin",
    money: "wallet",
    things: "bag",
    rhythm: "sparkle",
    journal: "note"
  };
  var PLACES = {
    home: { name: "Home", hash: Routes.home, icon: "home" },
    journeys: { name: "All journeys", hash: Routes.journeys, icon: "suitcase" },
    library: { name: "Your things", hash: Routes.things, icon: "bag" },
    settings: { name: "Settings", hash: Routes.settings, icon: "settings" },
    inbox: { name: "Inbox", hash: Routes.inbox, icon: "inbox" },
    people: { name: "People", hash: Routes.people, icon: "pin" },
    documents: { name: "Documents", hash: Routes.documents, icon: "passport" },
    guide: { name: "How Ayana works", hash: Routes.guide, icon: "help" }
  };
  var LEFT_LABELS = {
    pack: "Still to pack",
    away: "Not yet with you",
    return: "Still to pack for home",
    home: "Still to unpack"
  };
  function whereTo(ask, tripId) {
    if (ask.kind === "go") {
      if (ask.place) return { hash: PLACES[ask.place].hash };
      const id = ask.tripId ?? tripId;
      return id ? { hash: Routes.trip(id), ...ask.part ? { chapter: ask.part } : {} } : void 0;
    }
    if (!tripId) return void 0;
    const chapter = ask.kind === "spent" || ask.kind === "owed" ? "money" : ask.kind === "left" ? "things" : ask.kind === "meeting" ? "company" : "days";
    return { hash: Routes.trip(tripId), chapter };
  }
  function goView(ask, journeyName2) {
    if (ask.place) return { icon: PLACES[ask.place].icon, label: "Go to", body: html`<strong>${PLACES[ask.place].name}</strong>` };
    const part = ask.part ? PART_NAMES[ask.part] : void 0;
    return {
      icon: ask.part ? PART_ICONS[ask.part] : "suitcase",
      label: "Go to",
      body: journeyName2 ? html`<strong>${journeyName2}</strong>${part ? html`<small>${part}</small>` : ""}` : html`<strong>${part ?? "Journey"}</strong><small>open a journey first</small>`
    };
  }
  var ASK_WITHOUT_JOURNEY = { icon: "help", label: "Ask", body: html`<strong>Open a journey to ask about it</strong>` };
  var ASK_LOADING = { icon: "help", label: "Ask", body: html`<strong>…</strong>` };
  var few = (titles, count = 3) => titles.slice(0, count).join(", ") + (titles.length > count ? `, +${titles.length - count}` : "");
  function when(entry) {
    return entry.at && !entry.allDay ? `${clock(entry.at, entry.timeZone ?? Temporal.systemTimeZone())} ${entry.title}` : entry.title;
  }
  function answerView(answer, today) {
    switch (answer.kind) {
      case "spent": {
        const label2 = ["Spent", answer.on ? `on ${answer.on.toLocaleLowerCase()}` : "", answer.day ? `· ${dayName(answer.day, today).toLocaleLowerCase()}` : ""].filter(Boolean).join(" ");
        if (!answer.count) return { icon: "wallet", label: label2, body: html`<strong>Nothing yet</strong>` };
        const shape = !answer.on && answer.categories.length > 1 ? few(answer.categories.map((entry) => `${entry.name} ${money(entry.amount, answer.currency)}`), 2) : plural2(answer.count, "payment");
        return { icon: "wallet", label: label2, body: html`<strong>${money(answer.total, answer.currency)}</strong><small>${shape}</small>` };
      }
      case "day": {
        const label2 = dayName(answer.date, today);
        if (answer.past) return { icon: "calendar", label: label2, body: html`<strong>That day has passed</strong>` };
        if (!answer.entries.length) return { icon: "calendar", label: label2, body: html`<strong>Nothing planned</strong>` };
        return { icon: "calendar", label: label2, body: html`<strong>${plural2(answer.entries.length, "thing")}</strong><small>${few(answer.entries.map(when))}</small>` };
      }
      case "next": {
        const entry = answer.entry;
        if (!entry) return { icon: "clock", label: "Next", body: html`<strong>Nothing coming up</strong>` };
        const day = entry.at ? dayName(Temporal.dateInTimeZone(new Date(entry.at), entry.timeZone ?? Temporal.systemTimeZone()), today) : "";
        return { icon: "clock", label: "Next", body: html`<strong>${entry.title}</strong><small>${[day, entry.at && !entry.allDay ? clock(entry.at, entry.timeZone ?? Temporal.systemTimeZone()) : ""].filter(Boolean).join(" · ")}</small>` };
      }
      case "left": {
        const label2 = LEFT_LABELS[answer.mode];
        if (!answer.names.length) return { icon: "bag", label: label2, body: html`<strong>Nothing left</strong>` };
        return { icon: "bag", label: label2, body: html`<strong>${answer.names.length} of ${answer.total}</strong><small>${few(answer.names, 4)}</small>` };
      }
      case "owed":
        if (!answer.entries.length) return { icon: "wallet", label: "Still to pay", body: html`<strong>Nothing to pay</strong>` };
        return { icon: "wallet", label: "Still to pay", body: html`<strong>${money(answer.total, answer.currency)}</strong><small>${few(answer.entries.map((entry) => entry.title))}</small>` };
      case "todo":
        if (!answer.entries.length) return { icon: "task", label: "To do", body: html`<strong>Nothing to do</strong>` };
        return { icon: "task", label: "To do", body: html`<strong>${plural2(answer.entries.length, "to-do")}</strong><small>${few(answer.entries.map((entry) => entry.title))}</small>` };
      case "meeting": {
        const [first] = answer.people;
        if (!first) return { icon: "pin", label: "Expecting", body: html`<strong>No one expected</strong>` };
        const soonest = `${dayName(Temporal.dateInTimeZone(new Date(first.at), first.timeZone), today)} · ${first.plan}`;
        return { icon: "pin", label: "Expecting", body: html`<strong>${few(answer.people.map((person2) => person2.name))}</strong><small>${soonest}</small>` };
      }
    }
  }

  // src/presentation/views/chapters.ts
  var CHAPTERS = ["days", "company", "money", "things", "rhythm", "journal"];
  function chapterOrder(journey) {
    const lead = journey.phase === "before" || journey.phase === "return" ? "things" : journey.phase === "after" ? "journal" : void 0;
    return lead ? [lead, ...CHAPTERS.filter((chapter) => chapter !== lead)] : [...CHAPTERS];
  }
  var CHAPTER_META = {
    things: { label: "Things", icon: "bag" },
    days: { label: "Days", icon: "calendar" },
    money: { label: "Money", icon: "wallet" },
    journal: { label: "Journal", icon: "note" },
    rhythm: { label: "Rhythm", icon: "sparkle" },
    company: { label: "People", icon: "pin" }
  };
  function chapterIndex(journey, order2) {
    const g = journey.glance;
    const currency = journey.money.settings.currency;
    const habitsKept = g.rhythm.habits.filter((habit) => habit.status.satisfied).length;
    const things = journey.things;
    const thingsWord = { pack: "packed", away: "with you", return: "for home", home: "home" };
    const planned = g.days.filter((day) => !day.isPast).reduce((sum2, day) => sum2 + day.count, 0);
    const next = journey.next;
    const detail = {
      things: things.total ? `${things.done.length}/${things.total} ${thingsWord[things.mode]}` : "",
      days: next?.at && !next.allDay && next.timeZone ? `next ${clock(next.at, next.timeZone)}` : planned ? `${planned} planned` : "",
      money: g.money.spent ? `${money(g.money.spent, currency)} spent` : g.money.toPay ? `${money(g.money.toPay, currency)} to pay` : "",
      journal: journey.more.journal ? plural2(journey.more.journal, "entry", "entries") : "",
      rhythm: g.rhythm.habits.length ? `${habitsKept}/${g.rhythm.habits.length} today` : g.rhythm.goals.length ? `${g.rhythm.goals.filter((goal) => goal.done).length}/${g.rhythm.goals.length} goals` : "",
      company: g.company.expected.some((person2) => person2.isToday) ? "someone today" : journey.phase === "before" && g.company.expected.length ? `${g.company.expected.length} to meet` : g.company.people.length ? `${g.company.people.length} met` : g.company.expected.length ? `${g.company.expected.length} to meet` : g.company.places.length ? plural2(g.company.places.length, "place") : ""
    };
    return html`<nav class="chapters" aria-label="Parts of this journey">
        ${order2.map((chapter) => html`<button class="chapters__item" type="button" data-act="chapter" data-chapter="${chapter}" data-key="chapter-${chapter}">
            ${icon(CHAPTER_META[chapter].icon, "icon icon--sm")}<span>${CHAPTER_META[chapter].label}</span>${detail[chapter] ? html`<small>${detail[chapter]}</small>` : ""}
        </button>`)}
    </nav>`;
  }
  function chapterHead(chapter, title, sub, action) {
    return html`<header class="chapter__head">
        <span class="chapter__medal" aria-hidden="true">${icon(CHAPTER_META[chapter].icon, "icon icon--sm")}</span>
        <div class="chapter__titles">
            <h2 class="card__title" id="chapter-${chapter}-title">${title}</h2>
            <p class="card__sub">${sub}</p>
        </div>
        ${action ?? ""}
    </header>`;
  }
  var WEEKDAY2 = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var weekday = (date) => WEEKDAY2[(/* @__PURE__ */ new Date(`${date}T12:00:00Z`)).getUTCDay()] ?? "";
  function defaultDay(journey) {
    const days = ribbonDays(journey);
    return days.find((day) => day.isToday)?.date ?? days.find((day) => day.count > 0)?.date ?? days[0]?.date ?? journey.today;
  }
  function ribbonDays(journey) {
    const ahead = journey.glance.days.filter((day) => !day.isPast);
    const known = new Set(ahead.map((day) => day.date));
    const extra = journey.timeline.filter((group) => group.key === "day" && group.date && !known.has(group.date)).map((group) => ({ date: group.date ?? journey.today, count: group.entries.length, spent: 0, isToday: group.date === journey.today, isPast: false }));
    const days = [...ahead, ...extra].sort((a, b) => a.date.localeCompare(b.date));
    return days.length ? days : journey.glance.days.slice(-1);
  }
  function daysCard(journey, selected) {
    const days = ribbonDays(journey);
    const currency = journey.money.settings.currency;
    const dayGroup = journey.timeline.find((group) => group.key === "day" && group.date === selected);
    const loose = (key3) => journey.timeline.find((group) => group.key === key3);
    const next = journey.next;
    const left = days.filter((day) => !day.isToday).length;
    const sub = next ? html`Next · ${next.title}${next.at && !next.allDay ? html` <span class="card__sub-soft">${until(next.at) || ""}</span>` : ""}` : journey.phase === "after" ? "The journey is done" : journey.timeline.length ? "All caught up" : "Nothing planned yet";
    return html`<section class="card chapter chapter--days" id="chapter-days" aria-labelledby="chapter-days-title">
        ${chapterHead("days", "Days", sub, journey.phase === "away" && left ? html`<span class="chapter__aside">${plural2(left, "day")} left</span>` : void 0)}
        ${days.length > 1 ? html`<div class="ribbon" role="tablist" aria-label="Days">
            ${days.map((day) => html`<button class="ribbon__day ${day.date === selected ? "is-on" : ""} ${day.isToday ? "is-today" : ""}" type="button" role="tab"
                aria-selected="${day.date === selected ? "true" : "false"}" data-act="day" data-date="${day.date}" data-key="day-${day.date}"
                aria-label="${dayName(day.date, journey.today)}${day.count ? `, ${plural2(day.count, "thing")}` : ""}">
                <small>${day.isToday ? "Today" : weekday(day.date)}</small>
                <strong>${Number(day.date.slice(8))}</strong>
                <span class="ribbon__dots" aria-hidden="true">${Array.from({ length: Math.min(day.count, 3) }, () => html`<i></i>`)}</span>
            </button>`)}
        </div>` : ""}
        ${loose("overdue") ? looseEnds("Overdue", loose("overdue"), currency, true) : ""}
        ${rail(journey, selected, dayGroup?.entries ?? [], currency)}
        ${loose("before") ? looseEnds("Before you go", loose("before"), currency) : ""}
        ${loose("anytime") ? looseEnds("Anytime", loose("anytime"), currency) : ""}
    </section>`;
  }
  function looseEnds(label2, group, currency, urgent = false) {
    if (!group) return html``;
    return html`<div class="loose" data-key="loose-${group.key}">
        <p class="loose__label ${urgent ? "is-urgent" : ""}">${label2}</p>
        <ul class="loose__list" role="list">${group.entries.map((entry) => momentRow(entry, currency))}</ul>
    </div>`;
  }
  function rail(journey, date, entries, currency) {
    const isToday = date === journey.today;
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const nowIndex = isToday ? entries.findIndex((entry) => !entry.allDay && entry.at !== void 0 && entry.at > nowIso) : -1;
    const rows2 = entries.map((entry) => momentRow(entry, currency, true));
    if (isToday && entries.length) rows2.splice(nowIndex === -1 ? rows2.length : nowIndex, 0, html`<li class="rail__now" data-key="now" aria-label="Now"><span>now</span></li>`);
    return html`<div class="rail-wrap" data-key="rail-${date}">
        ${entries.length ? html`<ol class="rail" role="list">${rows2}</ol>` : html`<p class="rail__empty">${isToday ? "Nothing planned today." : `A free ${weekday(date)}.`} Type a plan into <strong>+</strong>, like <em>dinner 8pm</em>.</p>`}
    </div>`;
  }
  function momentRow(entry, currency, onRail = false) {
    const time = entry.kind === "payment" ? entry.amount !== void 0 ? money(entry.amount, currency) : "" : entry.span && entry.allDay ? `${entry.span.day} of ${entry.span.of}` : entry.at && entry.timeZone && !entry.allDay ? clock(entry.at, entry.timeZone) : "";
    const glyph = entry.kind === "payment" ? icon("wallet", "icon icon--xs") : entry.important ? icon("sparkle", "icon icon--xs") : "";
    return html`<li class="moment moment--${entry.kind} ${entry.done ? "is-done" : ""} ${onRail ? "moment--rail" : ""}" data-key="${entry.kind}-${entry.id}">
        ${onRail ? html`<span class="moment__clock">${time || (entry.allDay ? "all day" : "")}</span>` : ""}
        <button class="moment__tick" type="button" data-act="complete" data-kind="${entry.kind}" data-id="${entry.id}" data-done="${entry.done ? "1" : "0"}" aria-pressed="${entry.done ? "true" : "false"}" aria-label="${entry.done ? "Mark not done" : entry.kind === "payment" ? "Mark paid" : "Mark done"}: ${entry.title}">
            <span class="tick" aria-hidden="true">${icon("check", "icon icon--tick")}</span>
        </button>
        <button class="moment__body" type="button" data-act="open-moment" data-kind="${entry.kind}" data-id="${entry.id}">
            ${onRail ? glyph ? html`<span class="moment__time">${glyph}</span>` : "" : html`<span class="moment__time">${time || glyph}</span>`}
            <span class="moment__title">${entry.title}</span>
            ${entry.people?.length ? html`<span class="moment__faces" aria-label="${entry.people.map((person2) => `${person2.name}${person2.met ? "" : ", not met yet"}`).join("; ")}">${entry.people.slice(0, 4).map((person2) => faceMark(person2.name, !person2.met))}</span>` : ""}
            ${entry.location ? html`<span class="moment__where">${icon("pin", "icon icon--xs")}${entry.location}</span>` : ""}
        </button>
    </li>`;
  }
  function moneyCard(journey) {
    const g = journey.glance.money;
    const currency = journey.money.settings.currency;
    const remaining = g.budget !== void 0 ? g.budget - g.spent : void 0;
    const sub = remaining !== void 0 ? remaining < 0 ? html`<span class="is-over">${money(-remaining, currency)} over budget</span>` : `${money(remaining, currency)} left of ${money(g.budget ?? 0, currency)}` : g.spent ? `Spent over ${plural2(journey.glance.days.filter((day) => day.spent > 0).length, "day")}` : "Log spending, or set a budget";
    const spentCategories = g.categories.filter((category) => category.amount > 0);
    const scale = Math.max(g.spent, g.budget ?? 0) || 1;
    const days = journey.glance.days.length <= 21 ? journey.glance.days : journey.glance.days.filter((day) => day.spent > 0 || day.isToday);
    const peak = Math.max(...days.map((day) => day.spent), 1);
    return html`<section class="card chapter chapter--money ${remaining !== void 0 && remaining < 0 ? "is-over" : ""}" id="chapter-money" aria-labelledby="chapter-money-title">
        ${chapterHead("money", "Money", sub, html`<button class="icon-btn icon-btn--sm" type="button" data-act="money" aria-label="Open money">${icon("arrow", "icon icon--sm")}</button>`)}
        <button class="purse" type="button" data-act="money" aria-label="Open money: ${money(g.spent, currency)} spent">
            <span class="purse__figure">${money(g.spent, currency)}<small>spent</small></span>
            ${spentCategories.length || g.budget !== void 0 ? html`<span class="spendbar" aria-hidden="true">
                ${spentCategories.map((category, index) => html`<i style="flex-grow:${category.amount / scale};--shift:${index * 47}"></i>`)}
                ${remaining !== void 0 && remaining > 0 ? html`<i class="spendbar__rest" style="flex-grow:${remaining / scale}"></i>` : ""}
            </span>` : ""}
            ${spentCategories.length ? html`<span class="purse__legend">${spentCategories.slice(0, 3).map((category, index) => html`<span style="--shift:${index * 47}"><i></i>${category.name} <b>${money(category.amount, currency)}</b></span>`)}</span>` : ""}
            ${g.spent > 0 && days.length > 1 ? html`<span class="spenddays" aria-hidden="true">
                ${days.map((day) => html`<span class="spenddays__day ${day.isToday ? "is-today" : ""} ${day.isPast || day.isToday ? "" : "is-ahead"}"><i style="--h:${(day.spent / peak).toFixed(3)}"></i><small>${weekday(day.date).charAt(0)}</small></span>`)}
            </span>` : ""}
            ${g.toPay ? html`<span class="purse__due">${icon("wallet", "icon icon--xs")} ${money(g.toPay, currency)} still to pay</span>` : ""}
        </button>
    </section>`;
  }
  function journalCard(journey) {
    const entries = [...journey.pinned, ...journey.notes.filter((note) => !journey.pinned.some((pinned) => pinned.id === note.id))].slice(0, 2);
    const count = journey.more.journal;
    const when2 = (instant) => dayName(Temporal.instantToTripLocal(instant, journey.trip.timeZone).slice(0, 10), journey.today);
    const sub = count ? plural2(count, "entry", "entries") : journey.phase === "after" ? "How was it?" : "A line a day is plenty";
    return html`<section class="card chapter chapter--journal" id="chapter-journal" aria-labelledby="chapter-journal-title">
        ${chapterHead("journal", "Journal", sub, html`<a class="icon-btn icon-btn--sm" href="${Routes.tripSection(journey.trip.id, "journal")}" aria-label="Open journal">${icon("arrow", "icon icon--sm")}</a>`)}
        ${entries.length ? html`<div class="leaf">
            ${entries.map((entry, index) => html`<a class="leaf__entry ${index === 0 ? "is-first" : ""}" href="${Routes.tripSection(journey.trip.id, "journal")}" data-key="leaf-${entry.id}">
                <p>${entry.content}</p><small>${entry.pinnedToToday ? html`${icon("sparkle", "icon icon--xs")} ` : ""}${when2(entry.occurredAt)}</small>
            </a>`)}
        </div>` : ""}
        <form class="quick-line" data-form="journal" autocomplete="off">
            <input name="line" maxlength="2000" placeholder="${journey.phase === "after" ? "What will you remember?" : "What stayed with you today?"}" aria-label="Write in the journal" enterkeyhint="send">
            <button class="icon-btn icon-btn--sm" type="submit" aria-label="Keep it">${icon("arrow", "icon icon--sm")}</button>
        </form>
    </section>`;
  }
  function rhythmCard(journey) {
    const { habits, goals } = journey.glance.rhythm;
    const active = journey.temporal === "active";
    const kept2 = habits.filter((habit) => habit.status.satisfied).length;
    const sub = habits.length || goals.length ? [habits.length ? `${kept2} of ${plural2(habits.length, "habit")} ${active ? "today" : ""}`.trim() : "", goals.length ? `${goals.filter((goal) => goal.done).length}/${goals.length} goals` : ""].filter(Boolean).join(" · ") : "A goal to reach, a habit to keep";
    return html`<section class="card chapter chapter--rhythm" id="chapter-rhythm" aria-labelledby="chapter-rhythm-title">
        ${chapterHead("rhythm", "Rhythm", sub, html`<a class="icon-btn icon-btn--sm" href="${Routes.tripSection(journey.trip.id, "rhythm")}" aria-label="Open rhythm">${icon("arrow", "icon icon--sm")}</a>`)}
        ${habits.length ? html`<ul class="beats" role="list">${habits.map(({ status, days }) => html`<li class="beat ${status.satisfied ? "is-kept" : ""}" data-key="beat-${status.habit.id}">
            <button class="moment__tick" type="button" data-act="habit" data-id="${status.habit.id}" data-done="${status.satisfied ? "1" : "0"}" aria-pressed="${status.satisfied ? "true" : "false"}" ${active ? "" : "disabled"} aria-label="${status.periodLabel}: ${status.habit.title}"><span class="tick" aria-hidden="true">${icon("check", "icon icon--tick")}</span></button>
            <span class="beat__title">${status.habit.title}<small>${status.habit.cadence === "daily" ? "daily" : status.habit.cadence === "weekly" ? "weekly" : "when it fits"}</small></span>
            ${days.length ? html`<span class="beat__dots" aria-label="${days.filter(Boolean).length} of ${days.length} days kept">${days.slice(-10).map((keptDay) => html`<i class="${keptDay ? "is-on" : ""}"></i>`)}</span>` : ""}
        </li>`)}</ul>` : ""}
        ${goals.length ? html`<ul class="loose__list" role="list">${goals.slice(0, 4).map((goal) => html`<li class="moment ${goal.done ? "is-done" : ""}" data-key="goal-${goal.id}">
            <button class="moment__tick" type="button" data-act="complete" data-kind="goal" data-id="${goal.id}" data-done="${goal.done ? "1" : "0"}" aria-pressed="${goal.done ? "true" : "false"}" aria-label="${goal.done ? "Reopen" : "Done"}: ${goal.title}"><span class="tick" aria-hidden="true">${icon("check", "icon icon--tick")}</span></button>
            <a class="moment__body" href="${Routes.tripSection(journey.trip.id, "rhythm")}"><span class="moment__title">${goal.title}</span></a>
        </li>`)}</ul>` : ""}
        <form class="quick-line" data-form="rhythm" autocomplete="off">
            <input name="line" maxlength="180" placeholder="${habits.length || goals.length ? "Another… (end with daily for a habit)" : "See the sunrise · stretch daily"}" aria-label="Add a goal, or a habit ending in daily or weekly" enterkeyhint="done">
            <button class="icon-btn icon-btn--sm" type="submit" aria-label="Add">${icon("plus", "icon icon--sm")}</button>
        </form>
    </section>`;
  }
  var FOCUS_CHAPTER_KEY = "ayana.focus-chapter";
  var FOCUS_GROUP_KEY = "ayana.focus-group";
  function homeTiles(journey) {
    const g = journey.glance;
    const currency = journey.money.settings.currency;
    const things = journey.things;
    const tile = (chapter, value, detail, visual = "", action = "") => html`
        <article class="tile tile--${chapter}" data-key="tile-${chapter}">
            <a class="tile__link" href="${Routes.trip(journey.trip.id)}" data-chapter="${chapter}">
                <span class="tile__label">${icon(CHAPTER_META[chapter].icon, "icon icon--xs")} ${CHAPTER_META[chapter].label}</span>
                <span class="tile__value">${value}</span>
                <span class="tile__detail">${detail}</span>
                ${visual}
            </a>
            ${action}
        </article>`;
    const sweepFor = { pack: "Pack one by one", away: "Leaving? Check", return: "Pack for home", home: "Unpack" };
    const sweepLabel = sweepFor[things.mode];
    const showSweep = journey.packing.entries.length > 0 && (things.mode === "away" || things.pending.length > 0);
    const kept2 = g.rhythm.habits.filter((habit) => habit.status.satisfied).length;
    const latest = journey.pinned[0] ?? journey.notes[0];
    const next = journey.next;
    const tiles = {
      things: tile(
        "things",
        journey.packing.entries.length ? `${things.done.length}/${things.total}` : "Empty",
        journey.packing.entries.length ? things.mode === "pack" ? "packed" : things.mode === "away" ? "with you" : things.mode === "return" ? "packed for home" : "home" : "Start the list",
        journey.packing.entries.length ? html`<span class="tile__suitcase">${things.groups.filter((group) => group.total).map((group) => html`<i style="flex-grow:${group.total};--fill:${(group.done / group.total).toFixed(3)}"></i>`)}</span>` : "",
        showSweep && sweepLabel ? html`<button class="tile__act" type="button" data-act="sweep" data-mode="${things.mode}">${sweepLabel}</button>` : ""
      ),
      days: tile(
        "days",
        next ? html`<span class="tile__title">${next.title}</span>` : g.days.some((day) => day.count) ? "Caught up" : "Open",
        next?.at ? `${next.allDay ? dayName(Temporal.instantToTripLocal(next.at, journey.trip.timeZone).slice(0, 10), journey.today) : `${clock(next.at, next.timeZone ?? journey.trip.timeZone)} · ${until(next.at) || "now"}`}` : journey.phase === "away" ? `${plural2(g.days.filter((day) => !day.isPast && !day.isToday).length, "day")} left` : "Nothing planned",
        html`<span class="tile__days">${g.days.slice(0, 14).map((day) => html`<i class="${day.isToday ? "is-today" : day.isPast ? "is-past" : ""} ${day.count ? "has" : ""}"></i>`)}</span>`
      ),
      money: tile(
        "money",
        money(g.money.spent, currency),
        g.money.budget !== void 0 ? `${money(Math.max(0, g.money.budget - g.money.spent), currency)} left` : g.money.toPay ? `${money(g.money.toPay, currency)} to pay` : "spent",
        g.money.spent ? html`<span class="tile__bars">${g.days.slice(-10).map((day) => html`<i class="${day.isToday ? "is-today" : day.isPast ? "" : "is-ahead"}" style="--h:${(day.spent / Math.max(...g.days.map((each) => each.spent), 1)).toFixed(3)}"></i>`)}</span>` : ""
      ),
      journal: tile(
        "journal",
        latest ? html`<span class="tile__quote">${latest.content}</span>` : "A line",
        latest ? plural2(journey.more.journal, "entry", "entries") : journey.phase === "after" ? "How was it?" : "What stayed with you?"
      ),
      rhythm: tile(
        "rhythm",
        g.rhythm.habits.length ? `${kept2}/${g.rhythm.habits.length}` : g.rhythm.goals.length ? `${g.rhythm.goals.filter((goal) => goal.done).length}/${g.rhythm.goals.length}` : "Rhythm",
        g.rhythm.habits.length ? "habits today" : g.rhythm.goals.length ? "goals" : "Goals & habits",
        g.rhythm.habits.length ? html`<span class="tile__dots">${g.rhythm.habits.map((habit) => html`<i class="${habit.status.satisfied ? "is-on" : ""}"></i>`)}</span>` : ""
      ),
      company: tile(
        "company",
        g.company.people.length || g.company.expected.length ? html`<span class="tile__faces">${[
          ...g.company.people.map((person2) => ({ name: person2.name, expected: false })),
          ...g.company.expected.map((person2) => ({ name: person2.name, expected: true }))
        ].slice(0, 4).map((person2) => html`<i class="${person2.expected ? "is-expected" : ""}" style="--face:${hueOf(person2.name)}">${person2.name.charAt(0).toLocaleUpperCase()}</i>`)}</span>` : g.company.places.length ? `${g.company.places.length}` : "Nobody yet",
        g.company.people.length || g.company.places.length || g.company.expected.length ? [g.company.people.length ? plural2(g.company.people.length, "person", "people") : "", g.company.expected.length ? `${g.company.expected.length} expected` : "", g.company.places.length ? plural2(g.company.places.length, "place") : ""].filter(Boolean).join(" · ") : "Who you meet"
      )
    };
    return html`<div class="tiles" aria-label="This journey">${CHAPTERS.map((chapter) => tiles[chapter])}</div>`;
  }
  var hueOf = (text) => [...text].reduce((sum2, char) => (sum2 * 31 + char.charCodeAt(0)) % 360, 17);
  function faceMark(name, expected = false) {
    return html`<i class="face-mark ${expected ? "is-expected" : ""}" style="--face:${hueOf(name)}" aria-hidden="true">${name.charAt(0).toLocaleUpperCase()}</i>`;
  }
  function companyCard(journey) {
    const { people, places, expected } = journey.glance.company;
    const sub = people.length || places.length || expected.length ? [people.length ? plural2(people.length, "person", "people") : "", expected.length ? `${expected.length} expected` : "", places.length ? plural2(places.length, "place") : ""].filter(Boolean).join(" · ") : "Who you meet, where you linger";
    const href = Routes.tripSection(journey.trip.id, "people");
    const metFaces = people.slice(0, 8).map((person2) => html`<a class="face" href="${href}" data-key="face-${person2.id}" title="${person2.context ?? person2.name}">
            <span class="face__avatar" style="--face:${hueOf(person2.name)}" aria-hidden="true">${person2.name.charAt(0).toLocaleUpperCase()}</span>
            <span class="face__name">${person2.name.split(/\s+/)[0] ?? person2.name}</span>
        </a>`);
    const expectedFaces = expected.slice(0, 8).map((person2) => html`<a class="face" href="${href}" data-key="face-${person2.id}" title="${person2.plan}">
            <span class="face__avatar is-expected" style="--face:${hueOf(person2.name)}" aria-hidden="true">${person2.name.charAt(0).toLocaleUpperCase()}</span>
            <span class="face__name">${person2.name.split(/\s+/)[0] ?? person2.name}</span>
            <span class="visually-hidden">, expected ${person2.isToday ? "today" : ""}</span>
        </a>`);
    const faces = journey.phase === "before" ? [...expectedFaces, ...metFaces] : [...metFaces, ...expectedFaces];
    return html`<section class="card chapter chapter--company" id="chapter-company" aria-labelledby="chapter-company-title">
        ${chapterHead("company", "People & places", sub, html`<a class="icon-btn icon-btn--sm" href="${Routes.tripSection(journey.trip.id, "people")}" aria-label="Open people and places">${icon("arrow", "icon icon--sm")}</a>`)}
        ${faces.length ? html`<div class="faces">${faces}</div>` : ""}
        ${places.length ? html`<div class="pins">${places.slice(0, 6).map((place) => html`<a class="pin-chip" href="${Routes.tripSection(journey.trip.id, "people")}" data-key="pin-${place.id}">${icon("pin", "icon icon--xs")}${place.name}</a>`)}</div>` : ""}
        <form class="quick-line" data-form="company" autocomplete="off">
            <input name="line" maxlength="300" placeholder="${journey.phase === "before" ? "Someone to meet: meet Ravi friday 5pm" : "Someone you met: Ana - guide at the fort"}" aria-label="Add someone you met, or someone to meet" enterkeyhint="done">
            <button class="icon-btn icon-btn--sm" type="submit" aria-label="Add">${icon("plus", "icon icon--sm")}</button>
        </form>
    </section>`;
  }

  // src/presentation/views/acts.ts
  var RECORD_ICONS = {
    thing: "bag",
    expense: "wallet",
    payable: "wallet",
    plan: "calendar",
    task: "task",
    prep: "task",
    person: "pin"
  };
  var RECORD_WORDS = {
    thing: "thing",
    expense: "spending",
    payable: "to pay",
    plan: "plan",
    task: "to-do",
    prep: "before you go",
    person: "plan"
  };
  function moment(local, allDay, today) {
    const day = dayName(local.slice(0, 10), today);
    if (allDay) return `${day} · all day`;
    const [hour = 0, minute = 0] = local.slice(11, 16).split(":").map(Number);
    return `${day} · ${localClock(hour, minute)}`;
  }
  function label(change) {
    switch (change.kind) {
      case "state":
        return STATE_WORDS[change.to].replace(/^./, (first) => first.toUpperCase());
      case "remove":
        return "Remove";
      case "rename":
        return "Rename";
      case "quantity":
        return "How many";
      case "group":
        return "Move";
      case "amount":
        return "Correct";
      case "done":
        return "Done";
      case "when":
        return "Move";
      case "met":
        return "Met";
      case "paid":
        return "Paid";
    }
  }
  function changeWords(change, currency, today) {
    switch (change.kind) {
      case "state":
        return `${STATE_WORDS[change.from]} → ${STATE_WORDS[change.to]}`;
      case "remove":
        return "taken off";
      case "rename":
        return `→ ${change.to}`;
      case "quantity":
        return `${change.from} → ${change.to}`;
      case "group":
        return `${change.from} → ${change.to}`;
      case "amount":
        return `${change.from !== void 0 ? `${money(change.from, currency)} → ` : ""}${money(change.to, currency)}`;
      case "done":
        return "ticked";
      case "when":
        return `${moment(change.from, false, today)} → ${moment(change.to, change.allDay, today)}`;
      case "met":
        return change.plan;
      case "paid":
        return change.amount !== void 0 ? `${money(change.amount, currency)}, recorded as spent` : "marked paid";
    }
  }
  function actView(candidate, today) {
    return {
      icon: RECORD_ICONS[candidate.record],
      label: label(candidate.change),
      body: html`<strong>${candidate.name}</strong><small>${changeWords(candidate.change, candidate.currency, today)}</small>`
    };
  }
  function pickList(candidates, most) {
    const shown = candidates.slice(0, most);
    return html`<div class="capture-hint__picks" role="group" aria-label="Which one?">
        ${shown.map((candidate, index) => html`<button class="capture-hint__or" type="button" data-act="pick" data-index="${String(index)}"><span class="capture-hint__or-word">${label(candidate.change).toLocaleLowerCase()}</span><strong>${candidate.name}</strong><small>${RECORD_WORDS[candidate.record]}</small></button>`)}
        ${candidates.length > most ? html`<p class="capture-hint__more">${String(candidates.length - most)} more match; add a word to say which</p>` : ""}
    </div>`;
  }
  var todayIn = (timeZone) => Temporal.dateInTimeZone(/* @__PURE__ */ new Date(), timeZone ?? Temporal.systemTimeZone());

  // src/presentation/kinds.ts
  var KIND_WORDS = {
    thing: { label: "Pack", icon: "bag" },
    task: { label: "To do", icon: "task" },
    event: { label: "Plan", icon: "calendar" },
    expense: { label: "Spend", icon: "wallet" },
    note: { label: "Note", icon: "note" },
    person: { label: "Person", icon: "pin" },
    rhythm: { label: "Rhythm", icon: "sparkle" },
    journey: { label: "Journey", icon: "suitcase" },
    document: { label: "Document", icon: "passport" }
  };

  // src/presentation/ui.ts
  var toastHost = null;
  function setToastHost(host) {
    toastHost = host;
  }
  function toast(message, action, tone = "plain") {
    if (!toastHost) return;
    const element = document.createElement("div");
    element.className = `toast toast--${tone}`;
    element.setAttribute("role", tone === "bad" ? "alert" : "status");
    const text = document.createElement("span");
    text.textContent = message;
    element.append(text);
    let timer = 0;
    const dismiss = () => {
      window.clearTimeout(timer);
      element.classList.add("is-leaving");
      window.setTimeout(() => element.remove(), reducedMotion() ? 0 : 220);
    };
    if (action) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "toast__action";
      button.textContent = action.label;
      button.addEventListener("click", () => {
        dismiss();
        void action.run();
      });
      element.append(button);
    }
    toastHost.querySelectorAll(".toast").forEach((old) => old.remove());
    toastHost.append(element);
    timer = window.setTimeout(dismiss, action ? 5200 : 2800);
  }
  function openSheet(options) {
    const dialog = document.createElement("dialog");
    dialog.className = `sheet ${options.className ?? ""}`;
    dialog.setAttribute("aria-label", options.title);
    const frame2 = (body) => html`
        <div class="sheet__grip" aria-hidden="true"></div>
        <header class="sheet__head">
            <h2 class="sheet__title">${options.title}</h2>
            <button class="icon-btn" type="button" data-act="sheet-close" aria-label="Close">${icon("close")}</button>
        </header>
        <div class="sheet__body">${body}</div>`;
    morph(dialog, frame2(options.body));
    document.body.append(dialog);
    let closed = false;
    const handle = {
      element: dialog,
      update(body) {
        morph(dialog, frame2(body));
      },
      close() {
        if (closed) return;
        closed = true;
        dialog.inert = true;
        dialog.classList.add("is-closing");
        window.setTimeout(() => {
          dialog.close();
          dialog.remove();
          options.onClose?.();
        }, reducedMotion() ? 0 : 200);
      }
    };
    dialog.addEventListener("click", async (event) => {
      if (event.target === dialog) {
        handle.close();
        return;
      }
      const action = closestAction(event);
      if (!action) return;
      if (action.dataset.act === "sheet-close") {
        handle.close();
        return;
      }
      if (options.onAction && await options.onAction(action, handle) === true) handle.close();
    });
    dialog.addEventListener("submit", async (event) => {
      event.preventDefault();
      const form2 = event.target;
      if (form2 instanceof HTMLFormElement && options.onSubmit && await options.onSubmit(form2, handle) === true) handle.close();
    });
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      handle.close();
    });
    dialog.showModal();
    const focusTarget = dialog.querySelector("[autofocus]");
    focusTarget?.focus();
    return handle;
  }
  function confirmSheet(title, message, confirmLabel, danger = false) {
    return new Promise((resolve) => {
      let answered = false;
      openSheet({
        title,
        className: "sheet--compact",
        body: html`
                <p class="sheet__lead">${message}</p>
                <div class="sheet__actions">
                    <button class="btn btn--quiet" type="button" data-act="no">Keep it</button>
                    <button class="btn ${danger ? "btn--danger" : "btn--primary"}" type="button" data-act="yes" autofocus>${confirmLabel}</button>
                </div>`,
        onAction(action) {
          answered = true;
          resolve(action.dataset.act === "yes");
          return true;
        },
        onClose() {
          if (!answered) resolve(false);
        }
      });
    });
  }
  var TIP_PREFIX = "ayana.tip.";
  function tipSeen(id) {
    try {
      return localStorage.getItem(TIP_PREFIX + id) === "seen";
    } catch {
      return false;
    }
  }
  function dismissTip(id) {
    try {
      localStorage.setItem(TIP_PREFIX + id, "seen");
    } catch {
    }
  }
  function tip(id, body) {
    if (tipSeen(id)) return html``;
    return html`<aside class="tip" data-key="tip-${id}" data-tip="${id}">
        ${icon("sparkle", "icon icon--sm")}<p>${body}</p>
        <button class="icon-btn icon-btn--sm" type="button" data-act="tip-close" data-tip="${id}" aria-label="Got it">${icon("close", "icon icon--sm")}</button>
    </aside>`;
  }
  function emptyNote(title, body) {
    return html`<div class="empty"><p class="empty__title">${title}</p><p class="empty__body">${body}</p></div>`;
  }

  // src/presentation/capture-bar.ts
  var GROUPING_PAUSE_MS = 120;
  var EXAMPLES = ["charger", "3 t-shirts", "₹450 taxi", "dinner 8pm tomorrow", "meet Ravi friday 5pm", "stretch daily"];
  var CaptureBar = class {
    constructor(deps, host, root) {
      this.deps = deps;
      this.host = host;
      this.habits = /* @__PURE__ */ new Map();
      /** The journey's records by name, read each time the bar opens, and their index for the reader. */
      this.kept = /* @__PURE__ */ new Map();
      /** Your things with their groups: the examples new things are grouped by. */
      this.examples = [];
      /** The groups lines worked out, for your things as they were, and the one last shown; and the pending one. */
      this.grouped = { examples: [], lines: /* @__PURE__ */ new Map(), shown: void 0 };
      this.grouping = 0;
      /** Their names, made once as they arrive, so the reader's knowledge of them is made once too. */
      this.exampleNames = [];
      this.trips = [];
      this.form = root.querySelector("[data-capture]");
      this.input = root.querySelector("[data-capture-input]");
      this.hint = root.querySelector("[data-capture-hint]");
      this.bind();
    }
    /** The journey now in view: what the bar keeps lines in, until another is chosen. */
    setTarget(target) {
      this.target = target;
      this.chosenTarget = void 0;
      this.paintHint();
    }
    focus() {
      this.input.focus();
    }
    /** Words put in the bar by a screen ("add to this plan"), and what to do once they are saved. */
    prefill(text, onSaved) {
      this.afterCapture = onSaved;
      this.input.value = text;
      this.input.focus();
      this.paintHint();
    }
    activeTarget() {
      return this.chosenTarget === null ? void 0 : this.chosenTarget ?? this.target;
    }
    captureContext() {
      const target = this.activeTarget();
      const records2 = target ? this.recordsIndex(target.id) : void 0;
      return {
        now: /* @__PURE__ */ new Date(),
        timeZone: target?.timeZone ?? Temporal.systemTimeZone(),
        ...target ? { habits: this.habits.get(target.id) ?? [] } : { noJourney: true },
        ...records2 ? { records: records2 } : {},
        ...this.meaning ? { meaning: this.meaning } : {},
        ...this.exampleNames.length ? { things: this.exampleNames } : {},
        ...this.remembered && learningChoice() ? { remembered: this.remembered } : {}
      };
    }
    /** The journey's records, indexed once for as long as they and the word meanings stay the same. */
    recordsIndex(tripId) {
      const kept2 = this.kept.get(tripId);
      if (!kept2) return void 0;
      if (this.indexed?.key !== tripId || this.indexed.kept !== kept2 || this.indexed.meaning !== this.meaning) {
        this.indexed = { key: tripId, kept: kept2, meaning: this.meaning, index: indexRecords(kept2, this.meaning) };
      }
      return this.indexed.index;
    }
    /** The journey's records and the word meanings, for the reader, indexed as they arrive. Read again each time the bar opens. */
    learnRecords() {
      const target = this.activeTarget();
      void loadMeaning().then((meaning) => {
        if (!meaning || this.meaning) return;
        this.meaning = meaning;
        this.deps.grouping.configure({ meaning });
        const current = this.activeTarget();
        if (current) this.recordsIndex(current.id);
        if (this.input.value.trim()) this.paintHint();
      });
      this.learnCorrections();
      void this.deps.library.examples().then((items) => {
        this.examples = items;
        this.exampleNames = items.map((item) => item.name);
        if (this.input.value.trim()) this.paintHint();
      }, () => void 0);
      if (!target) return;
      void this.deps.acts.kept(target.id).then((kept2) => {
        this.kept.set(target.id, kept2);
        this.recordsIndex(target.id);
        if (this.input.value.trim()) this.paintHint();
      }, () => void 0);
    }
    /** The habits of the journey in view, so "did yoga" can be that habit kept. Read again each time the bar opens. */
    learnHabits() {
      const target = this.activeTarget();
      if (!target) return;
      void this.deps.goalsHabits.catalog(target.id).then((catalog) => {
        const titles = catalog.habits.map((habit) => habit.title);
        const before = this.habits.get(target.id) ?? [];
        this.habits.set(target.id, titles);
        if (titles.join("\n") !== before.join("\n") && this.input.value.trim()) this.paintHint();
      }, () => void 0);
    }
    /** Your corrections, read again each time the bar opens, with *Learn from my corrections* on. */
    learnCorrections() {
      if (!learningChoice()) {
        this.remembered = void 0;
        return;
      }
      void this.deps.corrections.list().then((corrections) => {
        this.remembered = rememberCorrections(corrections);
        if (this.input.value.trim()) this.paintHint();
      }, () => void 0);
    }
    /** The line in the bar, read once by the engine chosen in Settings: the screen only shows what it says. */
    reading(text = this.input.value, chosenByYou = true) {
      const engine = READER_ENGINES[readerChoice()] ?? latticeEngine;
      const chosen = chosenByYou && this.chosenReading?.text === text ? this.chosenReading.intent : void 0;
      return engine.read(text, { ...this.captureContext(), journeys: this.trips, inJourney: Boolean(this.activeTarget()) }, {
        ...chosenByYou && this.forcedKind ? { kind: this.forcedKind } : {},
        ...chosen ? { chosen } : {}
      });
    }
    /** The reading, settled against the records it may name; finding them starts here if it hasn't. */
    settled(reading) {
      if (reading.as !== "act") return settle(reading);
      const key3 = this.actKey(reading.targets);
      if (this.acting?.key !== key3) {
        this.acting = { key: key3, act: reading.act };
        void this.candidatesFor(key3, reading.act, reading.targets).then(() => {
          if (this.acting?.key === key3) this.paintHint();
        });
      }
      return settle(reading, this.acting?.candidates, this.acting?.picked);
    }
    /** An act's records are found once per line, journey and the records the reader chose (which arrive with the journey's records). */
    actKey(targets) {
      return `${this.activeTarget()?.id ?? ""}|${this.input.value}|${targets?.join(",") ?? ""}`;
    }
    /** The journey a question is about: the one named in it ("in Goa"), else the one in view. */
    askedAbout(ask) {
      const named = ask.kind === "go" ? void 0 : ask.tripId;
      return named ? this.trips.find((trip) => trip.id === named) : this.activeTarget();
    }
    askView(ask) {
      if (ask.kind === "go") return goView(ask, this.trips.find((trip) => trip.id === (ask.tripId ?? this.activeTarget()?.id))?.name);
      const target = this.askedAbout(ask);
      if (!target) return ASK_WITHOUT_JOURNEY;
      const key3 = `${target.id}|${this.input.value}`;
      if (this.answered?.key !== key3) {
        void this.deps.journeys.answer(ask, target.id).then((answer) => {
          this.answered = { key: key3, answer };
          if (`${this.askedAbout(ask)?.id}|${this.input.value}` === key3) this.paintHint();
        }, () => void 0);
        return ASK_LOADING;
      }
      return this.answered.answer ? answerView(this.answered.answer, Temporal.dateInTimeZone(/* @__PURE__ */ new Date(), target.timeZone ?? Temporal.systemTimeZone())) : ASK_WITHOUT_JOURNEY;
    }
    /** The records an act could mean, found once per line and journey. */
    async candidatesFor(key3, act, targets) {
      if (this.acting?.key === key3 && this.acting.candidates) return this.acting.candidates;
      const target = this.activeTarget();
      const candidates = target ? await this.deps.acts.candidates(act, target.id, void 0, targets).catch(() => []) : [];
      if (this.acting?.key !== key3) this.acting = { key: key3, act };
      this.acting.candidates = candidates;
      return candidates;
    }
    async applyAct(candidate) {
      const target = this.activeTarget();
      if (!target) return;
      try {
        const outcome = await this.deps.acts.apply(candidate, target.id);
        haptic([6, 30, 10]);
        this.learnRecords();
        this.closeCapture();
        this.input.blur();
        toast(outcome.label, {
          label: "Undo",
          run: async () => {
            await outcome.undo();
            this.host.changed();
            await this.host.refresh();
          }
        }, "good");
        this.host.changed();
        await this.host.refresh();
      } catch (error) {
        toast(errorMessage(error), void 0, "bad");
      }
    }
    /** Enter on a question or jump goes where it lives; nothing is saved. */
    go(ask) {
      const where = whereTo(ask, this.askedAbout(ask)?.id);
      if (!where) {
        this.input.focus();
        return;
      }
      if (where.chapter) {
        try {
          sessionStorage.setItem(FOCUS_CHAPTER_KEY, where.chapter);
        } catch {
        }
      }
      haptic(4);
      this.closeCapture();
      this.input.blur();
      this.deps.router.go(where.hash);
    }
    /**
     * Where new things will go, as saving them will put them: each thing's group, a "?" on those it
     * isn't sure of; things already kept keep their own group. Nothing when grouping is off.
     */
    groupsLine(intent) {
      const drafts = intent.items ?? [{ name: intent.text, ...intent.category ? { category: intent.category } : {} }];
      const key3 = drafts.map((draft) => `${draft.name}\0${draft.category ?? ""}`).join("");
      if (this.grouped.examples !== this.examples) this.grouped = { examples: this.examples, lines: /* @__PURE__ */ new Map(), shown: void 0 };
      const { lines } = this.grouped;
      if (lines.has(key3)) return this.grouped.shown = lines.get(key3);
      window.clearTimeout(this.grouping);
      this.grouping = window.setTimeout(() => {
        if (lines.size > 500) lines.clear();
        lines.set(key3, this.groupsOf(drafts));
        if (this.input.value.trim()) this.paintHint();
      }, GROUPING_PAUSE_MS);
      return this.grouped.shown;
    }
    /** Where each of these things goes, as one line of groups. */
    groupsOf(drafts) {
      const names = drafts.map((draft) => draft.name);
      const automatic = this.deps.grouping.automatic;
      const kept2 = new Map(this.examples.map((item) => [item.name.toLocaleLowerCase(), item.category]));
      const guesses2 = this.deps.grouping.groupsFor(names, this.examples);
      const groups = [];
      names.forEach((name, index) => {
        const own = kept2.get(name.toLocaleLowerCase());
        const guess = guesses2[index];
        const fallback = automatic ? drafts[index]?.category : void 0;
        const group = own?.trim() || (guess ? `${guess.group}${guess.sure ? "" : "?"}` : fallback);
        if (group && !groups.includes(group)) groups.push(group);
      });
      return groups.length ? groups.join(", ") : void 0;
    }
    describe(intent) {
      const target = this.activeTarget();
      const zone = target?.timeZone ?? Temporal.systemTimeZone();
      switch (intent.kind) {
        case "thing": {
          const into = intent.group ? void 0 : this.groupsLine(intent);
          if (intent.items && intent.items.length > 1 || intent.group) {
            const names = (intent.items ?? []).map((item) => `${item.quantity ? `${item.quantity} ` : ""}${item.name.toLocaleLowerCase()}${item.maybe ? "?" : ""}`);
            return html`<strong>${intent.group ?? `${names.length} things`}</strong><small>${names.join(", ")}</small>${into ? html`<small class="capture-hint__groups">into ${into}</small>` : ""}`;
          }
          return html`<strong>${intent.text}</strong>${intent.maybe ? html`<small>maybe</small>` : ""}${intent.note ? html`<small>${intent.note}</small>` : ""}${intent.quantity ? ` × ${intent.quantity}` : ""}${into ? html`<small class="capture-hint__groups">${into}</small>` : ""}`;
        }
        case "expense":
          if (intent.budget) return html`<strong>${new Intl.NumberFormat(void 0, { maximumFractionDigits: 2 }).format(intent.amount ?? 0)}</strong><small>for the whole journey</small>`;
          if (intent.planned) {
            const today = Temporal.dateInTimeZone(/* @__PURE__ */ new Date(), zone);
            return html`<strong>${intent.text}</strong>${intent.amount !== void 0 ? html`<small>${new Intl.NumberFormat(void 0, { maximumFractionDigits: 2 }).format(intent.amount)}</small>` : ""}${intent.when ? html`<small>by ${dayName(intent.when.slice(0, 10), today)}</small>` : ""}`;
          }
          return html`<strong>${intent.amount !== void 0 ? new Intl.NumberFormat(void 0, { maximumFractionDigits: 2 }).format(intent.amount) : "?"}</strong> ${intent.text}${intent.category ? html`<small>${intent.category}</small>` : ""}${intent.when ? html`<small>${dayName(intent.when.slice(0, 10), Temporal.dateInTimeZone(/* @__PURE__ */ new Date(), zone))}</small>` : ""}`;
        case "event":
        case "task": {
          if (!intent.when) return html`<strong>${intent.text}</strong>${intent.kind === "event" ? html`<small>add a time, e.g. “8pm”</small>` : ""}`;
          const [date = "", time = "12:00"] = intent.when.split("T");
          const [hour = 12, minute = 0] = time.split(":").map(Number);
          const today = Temporal.dateInTimeZone(/* @__PURE__ */ new Date(), zone);
          return html`<strong>${intent.text}</strong><small>${dayName(date, today)}${intent.until ? ` – ${dayName(intent.until, today)}` : ""}${intent.hasTime ? ` · ${localClock(hour, minute)}` : intent.kind === "event" && !intent.until ? " · all day" : ""}</small>${intent.remind ? html`<small>reminder ${reminderWords(intent.remind)} before</small>` : ""}`;
        }
        case "note":
          return html`<strong>${intent.text.length > 48 ? `${intent.text.slice(0, 48)}…` : intent.text}</strong>`;
        case "rhythm":
          if (intent.checkIn) return html`<strong>${intent.text}</strong><small>${dayName(intent.when ?? Temporal.dateInTimeZone(/* @__PURE__ */ new Date(), zone), Temporal.dateInTimeZone(/* @__PURE__ */ new Date(), zone))}</small>`;
          return html`<strong>${intent.text}</strong>${intent.cadence && intent.cadence !== "flexible" ? html`<small>${intent.cadence}</small>` : html`<small>for this journey</small>`}`;
        case "journey":
          return html`<strong>${intent.text}</strong><small>${intent.when ? dateRange(intent.when, intent.until ?? intent.when) : "from today · add its days, e.g. “12-18 oct”"}</small>`;
        case "document":
          return html`<strong>${intent.text}</strong>${intent.reference ? html`<small>${intent.reference}</small>` : ""}${intent.expires ? html`<small>expires ${intent.expires}</small>` : ""}`;
        case "person": {
          if (intent.visited) return html`<strong>${intent.place ?? intent.text}</strong>${intent.when ? html`<small>${dayName(intent.when.slice(0, 10), Temporal.dateInTimeZone(/* @__PURE__ */ new Date(), zone))}</small>` : ""}`;
          const names = (intent.names ?? [intent.text]).join(" and ");
          if (intent.contactOnly) return html`<strong>${names}</strong><small>${[intent.phone, intent.email].filter(Boolean).join(" · ")}</small>${intent.detail ? html`<small>${intent.detail}</small>` : ""}`;
          if (!intent.expected) return html`<strong>${names}</strong>${intent.when ? html`<small>${dayName(intent.when.slice(0, 10), Temporal.dateInTimeZone(/* @__PURE__ */ new Date(), zone))}</small>` : ""}${intent.place ? html`<small>at ${intent.place}</small>` : ""}${intent.detail ? html`<small>${intent.detail}</small>` : ""}`;
          const today = Temporal.dateInTimeZone(/* @__PURE__ */ new Date(), zone);
          const [date = "", time = "00:00"] = (intent.when ?? "").split("T");
          const [hour = 0, minute = 0] = time.split(":").map(Number);
          return html`<strong>${names}</strong>${date ? html`<small>${dayName(date, today)}${intent.until ? ` – ${dayName(intent.until, today)}` : ""}${intent.hasTime ? ` · ${localClock(hour, minute)}` : ""}</small>` : ""}${intent.place ? html`<small>at ${intent.place}</small>` : ""}${intent.remind ? html`<small>reminder ${reminderWords(intent.remind)} before</small>` : ""}`;
        }
      }
    }
    destination(intent) {
      if (intent?.kind === "journey") return "Journeys";
      const target = this.activeTarget();
      if (intent?.kind === "document" && (!target || ["passport", "insurance", "permit"].includes(intent.documentKind ?? ""))) return "Documents";
      if (target) return target.name;
      return intent?.kind === "thing" ? "Your things" : "Inbox";
    }
    paintHint() {
      if (!this.hint) return;
      const focused = document.activeElement === this.input;
      this.paintPlus(focused || Boolean(this.input.value));
      const settled = this.settled(this.reading());
      if (settled.as === "ask") {
        const { ask } = settled;
        const view2 = this.askView(ask);
        morph(this.hint, html`
                <div class="capture-hint__guess" data-kind="ask" data-ask="${ask.kind}">
                    <span class="capture-hint__icon">${icon(view2.icon)}</span>
                    <span class="capture-hint__what"><span class="capture-hint__kind">${view2.label}</span>${view2.body}</span>
                    ${ask.kind !== "go" && (ask.tripId || this.trips.length > 1) ? html`<button class="capture-hint__to" type="button" data-act="target" aria-label="Ask about another journey">${icon("route", "icon icon--xs")} ${this.askedAbout(ask)?.name ?? this.destination(void 0)}</button>` : ""}
                </div>
                <div class="capture-hint__kinds" role="radiogroup" aria-label="Keep it instead as">
                    ${CAPTURE_KINDS.map((option) => html`<button class="chip chip--kind" type="button" role="radio" aria-checked="false" data-act="kind" data-kind="${option}">${KIND_WORDS[option].label}</button>`)}
                </div>`);
        this.hint.hidden = false;
        return;
      }
      if (settled.as === "act") {
        const { candidates, chosen, act } = settled;
        const target = this.activeTarget();
        const view2 = chosen ? actView(chosen, todayIn(target?.timeZone)) : void 0;
        morph(this.hint, html`
                <div class="capture-hint__guess" data-kind="act" data-act-verb="${act.verb}">
                    <span class="capture-hint__icon">${icon(view2?.icon ?? "edit")}</span>
                    <span class="capture-hint__what">${view2 ? html`<span class="capture-hint__kind">${view2.label}</span>${view2.body}` : html`<span class="capture-hint__kind">Which one?</span><strong>${String(candidates.length)} of yours match</strong>`}</span>
                    <button class="capture-hint__to" type="button" data-act="target" aria-label="Change which journey">${icon("route", "icon icon--xs")} ${this.destination(void 0)}</button>
                </div>
                ${chosen ? "" : pickList(candidates, MOST_CANDIDATES)}
                <div class="capture-hint__kinds" role="radiogroup" aria-label="Keep it instead as">
                    ${CAPTURE_KINDS.map((option) => html`<button class="chip chip--kind" type="button" role="radio" aria-checked="false" data-act="kind" data-kind="${option}">${KIND_WORDS[option].label}</button>`)}
                </div>`);
        this.hint.hidden = false;
        return;
      }
      const intent = settled.as === "keep" ? settled.intent : void 0;
      if (!focused && !intent) {
        this.hint.hidden = true;
        return;
      }
      this.hint.hidden = false;
      if (!intent) {
        morph(this.hint, html`<p class="capture-hint__examples">Try ${EXAMPLES.map((example, index) => html`${index ? " · " : ""}<button type="button" class="link" data-act="example" data-text="${example}">${example}</button>`)} · <a class="link" href="#/guide" data-guide="capture">more</a></p>
                ${this.target || this.trips.length ? html`<button class="capture-hint__to" type="button" data-act="target">${icon("route", "icon icon--xs")} ${this.destination(void 0)}</button>` : ""}`);
        return;
      }
      const base = KIND_WORDS[intent.kind];
      const named = intent.budget ? { ...base, label: "Budget" } : intent.checkIn ? { ...base, label: "Kept" } : intent.visited ? { ...base, label: "Visited" } : intent.planned ? { ...base, label: "To pay" } : intent.beforeTrip ? { ...base, label: "Before you go" } : intent.acquired ? { ...base, label: "Bought here" } : intent.toGet || intent.items?.some((item) => item.toGet) ? { ...base, label: "To get" } : intent.kind === "rhythm" ? { ...base, label: intent.cadence && intent.cadence !== "flexible" ? "Habit" : "Intention" } : intent.kind === "person" ? { ...base, label: intent.contactOnly ? "Contact" : intent.expected ? "To meet" : "Met" } : base;
      const kind = intent.unsure ? { ...named, label: `${named.label}?` } : named;
      const other = this.forcedKind ? void 0 : intent.alternative;
      morph(this.hint, html`
            <div class="capture-hint__guess" data-kind="${intent.kind}">
                <span class="capture-hint__icon">${icon(kind.icon)}</span>
                <span class="capture-hint__what"><span class="capture-hint__kind">${kind.label}</span>${this.describe(intent)}</span>
                <button class="capture-hint__to" type="button" data-act="target" aria-label="Change where this goes">${icon("route", "icon icon--xs")} ${this.destination(intent)}</button>
            </div>
            ${other ? html`<button class="capture-hint__or" type="button" data-act="reading" data-kind="${other.kind}"><span class="capture-hint__or-word">${other.kind === intent.kind ? "or" : `or ${KIND_WORDS[other.kind].label.toLocaleLowerCase()}`}</span>${this.describe(other)}</button>` : ""}
            <div class="capture-hint__kinds" role="radiogroup" aria-label="Save as">
                ${CAPTURE_KINDS.map((option) => html`<button class="chip chip--kind ${option === intent.kind ? "is-on" : ""}" type="button" role="radio" aria-checked="${option === intent.kind ? "true" : "false"}" data-act="kind" data-kind="${option}">${KIND_WORDS[option].label}</button>`)}
            </div>`);
      if (this.inView !== intent.kind) {
        this.inView = intent.kind;
        requestAnimationFrame(() => {
          const chosen = this.hint.querySelector(".chip--kind.is-on");
          const row = chosen?.parentElement;
          if (chosen && row && (chosen.offsetLeft < row.scrollLeft || chosen.offsetLeft + chosen.offsetWidth > row.scrollLeft + row.clientWidth)) {
            row.scrollTo({ left: chosen.offsetLeft - 12, behavior: reducedMotion() ? "auto" : "smooth" });
          }
        });
      }
    }
    /** The + opens the bar; while it's open the + turns into ×, to clear and close. */
    paintPlus(open) {
      const plus = this.form.querySelector('[data-act="plus"]');
      const form2 = this.form;
      if (!plus) return;
      form2.classList.toggle("is-open", open);
      plus.setAttribute("aria-label", open ? "Clear and close" : "Add something");
    }
    closeCapture() {
      this.acting = void 0;
      this.input.value = "";
      this.forcedKind = void 0;
      this.chosenReading = void 0;
      this.afterCapture = void 0;
      this.chosenTarget = void 0;
      this.input.blur();
      delete document.documentElement.dataset.capturing;
      this.paintHint();
    }
    async cycleTarget() {
      const catalog = await this.deps.trips.catalog("all");
      this.trips = catalog.items;
      const options = [...this.trips, null];
      const current = this.activeTarget();
      const index = options.findIndex((option) => (option?.id ?? null) === (current?.id ?? null));
      this.chosenTarget = options[(index + 1) % options.length] ?? null;
      haptic(4);
      this.paintHint();
    }
    bind() {
      const form2 = this.form;
      this.input.addEventListener("input", () => {
        if (!this.input.value.trim()) this.forcedKind = void 0;
        this.paintHint();
      });
      this.input.addEventListener("paste", (event) => {
        const pasted = event.clipboardData?.getData("text/plain") ?? "";
        if (!/[\r\n]/.test(pasted)) return;
        event.preventDefault();
        const lines = pasted.split(/\r?\n/).map((line) => line.replace(/^\s*[-*•]\s+/, "").trim()).filter(Boolean);
        const start = this.input.selectionStart ?? this.input.value.length;
        const end = this.input.selectionEnd ?? start;
        const text = lines.join(", ");
        this.input.value = `${this.input.value.slice(0, start)}${text}${this.input.value.slice(end)}`.slice(0, this.input.maxLength > 0 ? this.input.maxLength : void 0);
        this.input.setSelectionRange(start + text.length, start + text.length);
        this.input.dispatchEvent(new Event("input"));
      });
      this.input.addEventListener("focus", () => {
        document.documentElement.dataset.capturing = "";
        this.answered = void 0;
        this.acting = void 0;
        this.learnHabits();
        this.learnRecords();
        this.paintHint();
      });
      this.input.addEventListener("blur", () => {
        window.setTimeout(() => {
          if (this.hint.contains(document.activeElement) || document.activeElement === this.input) return;
          delete document.documentElement.dataset.capturing;
          this.paintHint();
        }, 120);
      });
      this.input.addEventListener("keydown", (event) => {
        if (event.key === "Escape") this.closeCapture();
      });
      this.hint.addEventListener("pointerdown", (event) => {
        if (closestAction(event)) event.preventDefault();
      });
      this.hint.addEventListener("click", (event) => {
        const action = closestAction(event);
        if (!action) return;
        if (action.dataset.act === "kind") {
          this.forcedKind = action.dataset.kind;
          this.chosenReading = void 0;
          haptic(4);
          this.paintHint();
        }
        if (action.dataset.act === "pick" && this.acting) {
          this.acting.picked = Number(action.dataset.index);
          haptic(4);
          this.paintHint();
        }
        if (action.dataset.act === "reading") {
          const settled = this.settled(this.reading());
          const other = settled.as === "keep" ? settled.intent.alternative : void 0;
          if (other) this.chosenReading = { text: this.input.value, intent: other };
          haptic(4);
          this.paintHint();
        }
        if (action.dataset.act === "example") {
          this.input.value = action.dataset.text ?? "";
          this.paintHint();
        }
        if (action.dataset.act === "target") void this.cycleTarget();
        this.input.focus();
      });
      form2.addEventListener("submit", (event) => {
        event.preventDefault();
        void this.save();
      });
      const plus = form2.querySelector('[data-act="plus"]');
      plus.addEventListener("pointerdown", (event) => {
        if (form2.classList.contains("is-open")) event.preventDefault();
      });
      plus.addEventListener("click", () => {
        haptic(4);
        if (form2.classList.contains("is-open")) this.closeCapture();
        else this.input.focus();
      });
      form2.addEventListener("click", (event) => {
        if (event.target === form2) this.input.focus();
      });
    }
    async save() {
      const reading = this.reading();
      const candidates = reading.as === "act" ? await this.candidatesFor(this.actKey(reading.targets), reading.act, reading.targets) : void 0;
      const settled = settle(reading, candidates, this.acting?.picked);
      if (settled.as === "ask") {
        this.go(settled.ask);
        return;
      }
      if (settled.as === "act") {
        if (settled.chosen) await this.applyAct(settled.chosen);
        else {
          this.paintHint();
          this.input.focus();
        }
        return;
      }
      const intent = settled.as === "keep" ? settled.intent : void 0;
      if (!intent) {
        this.input.focus();
        return;
      }
      const original = this.input.value;
      const target = this.activeTarget();
      const own = learningChoice() && (this.forcedKind || this.chosenReading) ? settle(this.reading(original, false)) : void 0;
      const guessed = own?.as === "keep" ? own.intent.kind : void 0;
      try {
        const outcome = await this.deps.capture.save(intent, target?.id, original);
        if (guessed && guessed !== intent.kind) void this.deps.corrections.record({ text: original, kind: intent.kind, guessed }).then(() => this.learnCorrections(), () => void 0);
        haptic([6, 30, 10]);
        this.learnRecords();
        if (this.input.value === original) {
          this.input.value = "";
          this.forcedKind = void 0;
          this.chosenReading = void 0;
        }
        this.paintHint();
        const after = this.afterCapture;
        this.afterCapture = void 0;
        await after?.();
        toast(outcome.label, outcome.tripId && !this.host.onJourneyPage() ? { label: "Open", run: () => this.deps.router.go(Routes.trip(outcome.tripId ?? "")) } : void 0, "good");
        this.host.changed();
        await this.host.refresh();
      } catch (error) {
        toast(errorMessage(error), void 0, "bad");
      }
    }
  };
  function reminderWords(minutes) {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return [hours ? `${hours} h` : "", rest ? `${rest} min` : ""].filter(Boolean).join(" ");
  }

  // src/presentation/shortcut.ts
  var SHORTCUTS = [
    { choice: "things", label: "Things", icon: "bag", hint: "Pack, tick, leave nothing behind" },
    { choice: "people", label: "People & places", icon: "pin", hint: "Who you'll meet and who you met" },
    { choice: "journal", label: "Journal & rhythm", icon: "note", hint: "Today's words and habits" }
  ];
  var KEY3 = "ayana.shortcut";
  var SHORTCUT_EVENT = "ayana:shortcutchange";
  function readShortcut() {
    try {
      const value = localStorage.getItem(KEY3);
      return value === "people" || value === "journal" ? value : "things";
    } catch {
      return "things";
    }
  }
  function writeShortcut(choice) {
    try {
      localStorage.setItem(KEY3, choice);
    } catch {
    }
    remembered3 = choice;
    window.dispatchEvent(new CustomEvent(SHORTCUT_EVENT, { detail: choice }));
  }
  var remembered3;
  function shortcut() {
    remembered3 ?? (remembered3 = readShortcut());
    return remembered3;
  }
  if (typeof window !== "undefined") {
    window.addEventListener("storage", (event) => {
      if (event.key !== KEY3) return;
      remembered3 = void 0;
      window.dispatchEvent(new CustomEvent(SHORTCUT_EVENT, { detail: shortcut() }));
    });
  }
  function marksFor(journey) {
    const habits = journey.glance.rhythm.habits;
    return {
      things: { done: journey.things.done.length, total: journey.things.total },
      ...journey.temporal === "active" && habits.length ? { habits: { done: habits.filter(({ status }) => status.satisfied).length, total: habits.length } } : {},
      expectedToday: journey.glance.company.expected.some((person2) => person2.isToday)
    };
  }

  // src/presentation/device.ts
  var query = (media) => typeof window !== "undefined" ? window.matchMedia?.(media) : void 0;
  var MOUSE = query("(hover: hover) and (pointer: fine)");
  var TABLET = query("(min-width: 760px)");
  var DESKTOP = query("(min-width: 1100px)");
  function mouseFirst() {
    return MOUSE?.matches ?? false;
  }
  function spreadColumns() {
    return DESKTOP?.matches ? 4 : TABLET?.matches ? 3 : 2;
  }
  function whenLayoutChanges(root, repaint) {
    const lists = [MOUSE, TABLET, DESKTOP].filter((list) => Boolean(list));
    const listener = () => {
      if (!root.isConnected) {
        lists.forEach((list) => list.removeEventListener("change", listener));
        return;
      }
      repaint();
    };
    lists.forEach((list) => list.addEventListener("change", listener));
  }

  // src/presentation/switcher.ts
  var HOLD_MS = 450;
  var SLOP = 10;
  var TIP = "ayana.tip.shortcut";
  function attachSwitcher(button, host) {
    const menu = document.createElement("div");
    menu.className = "switcher";
    menu.id = "shortcut-switcher";
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-label", "Shortcut in the bar");
    menu.hidden = true;
    host.append(menu);
    button.setAttribute("aria-haspopup", "menu");
    button.setAttribute("aria-controls", menu.id);
    button.setAttribute("aria-expanded", "false");
    let timer = 0;
    let pointer;
    let origin = { x: 0, y: 0 };
    let holding = false;
    let moved = false;
    let hovered;
    const items = () => [...menu.querySelectorAll("[data-switch]")];
    const paint = () => {
      const chosen = shortcut();
      morph(menu, html`${[...SHORTCUTS].reverse().map((option, index) => html`<button class="switcher__item ${option.choice === chosen ? "is-current" : ""}" type="button" role="menuitemradio" aria-checked="${option.choice === chosen ? "true" : "false"}" data-switch="${option.choice}" style="--i:${index}" tabindex="-1">
            <span class="switcher__glyph">${icon(option.icon)}</span><span class="switcher__label">${option.label}</span>
        </button>`)}`);
    };
    const hover = (item) => {
      if (item === hovered) return;
      hovered?.classList.remove("is-hovered");
      hovered = item;
      if (item) {
        item.classList.add("is-hovered");
        haptic(4);
      }
    };
    const open = (focus) => {
      if (!menu.hidden) return;
      dismissTip("shortcut");
      document.querySelector(".switcher-tip")?.remove();
      paint();
      menu.hidden = false;
      button.setAttribute("aria-expanded", "true");
      document.documentElement.dataset.switching = "";
      if (focus) (items().find((item) => item.classList.contains("is-current")) ?? items()[0])?.focus();
    };
    const close = (refocus = false) => {
      window.clearTimeout(timer);
      holding = false;
      hover(void 0);
      if (menu.hidden) return;
      menu.hidden = true;
      button.setAttribute("aria-expanded", "false");
      delete document.documentElement.dataset.switching;
      if (refocus) button.focus();
    };
    const choose = (choice) => {
      close();
      if (choice === shortcut()) return;
      haptic([6, 30, 10]);
      writeShortcut(choice);
      toast(`Shortcut · ${SHORTCUTS.find((option) => option.choice === choice)?.label ?? ""}`);
    };
    button.draggable = false;
    button.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      if (!holding && menu.hidden) {
        window.clearTimeout(timer);
        pointer = void 0;
        open(true);
      }
    });
    button.addEventListener("dragstart", (event) => event.preventDefault());
    button.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || !menu.hidden) return;
      pointer = event.pointerId;
      origin = { x: event.clientX, y: event.clientY };
      moved = false;
      timer = window.setTimeout(() => {
        holding = true;
        haptic(12);
        try {
          button.setPointerCapture(event.pointerId);
        } catch {
        }
        open(false);
      }, HOLD_MS);
    });
    button.addEventListener("pointermove", (event) => {
      if (event.pointerId !== pointer) return;
      const far = Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > SLOP;
      if (!holding) {
        if (far) window.clearTimeout(timer);
        return;
      }
      if (far) moved = true;
      const under = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-switch]") ?? void 0;
      hover(under && menu.contains(under) ? under : void 0);
    });
    const release = (event) => {
      if (event.pointerId !== pointer) return;
      pointer = void 0;
      window.clearTimeout(timer);
      if (!holding) return;
      holding = false;
      swallowNextClick();
      const choice = hovered?.dataset.switch;
      if (choice) choose(choice);
      else if (moved) close();
      else hover(void 0);
    };
    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", (event) => {
      release(event);
      close();
    });
    button.addEventListener("click", (event) => {
      if (!menu.hidden) {
        event.preventDefault();
        close();
      }
    });
    button.addEventListener("keydown", (event) => {
      if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        event.preventDefault();
        open(true);
      }
    });
    menu.addEventListener("click", (event) => {
      const item = event.target instanceof Element ? event.target.closest("[data-switch]") : null;
      if (item?.dataset.switch) choose(item.dataset.switch);
    });
    menu.addEventListener("keydown", (event) => {
      const list = items();
      const index = list.indexOf(document.activeElement);
      if (event.key === "Escape" || event.key === "Tab") {
        event.preventDefault();
        close(true);
      }
      if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        event.preventDefault();
        list[(index + (event.key === "ArrowDown" ? 1 : -1) + list.length) % list.length]?.focus();
      }
    });
    document.addEventListener("pointerdown", (event) => {
      if (!menu.hidden && !holding && event.target instanceof Node && !menu.contains(event.target) && !button.contains(event.target)) close();
    }, true);
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !menu.hidden) close(true);
    });
  }
  function offerSwitcherTip(host, button) {
    try {
      if (localStorage.getItem(TIP) === "seen") return;
    } catch {
      return;
    }
    window.setTimeout(() => {
      if (document.querySelector(".switcher-tip") || document.documentElement.dataset.capturing !== void 0) return;
      const tip2 = document.createElement("button");
      tip2.type = "button";
      tip2.className = "switcher-tip";
      tip2.textContent = `${mouseFirst() ? "Right-click" : "Hold"} to switch: things, people, journal`;
      const leave = () => {
        dismissTip("shortcut");
        if (reducedMotion()) {
          tip2.remove();
          return;
        }
        tip2.classList.add("is-leaving");
        window.setTimeout(() => tip2.remove(), 220);
      };
      tip2.addEventListener("click", leave);
      button.addEventListener("pointerdown", leave, { once: true });
      host.append(tip2);
      window.setTimeout(() => {
        if (tip2.isConnected) leave();
      }, 6500);
    }, 2500);
  }

  // src/presentation/screens/section.ts
  function sectionFrame(trip, title, lead, content2) {
    return html`<div class="page section-page" style="--hue:${tripHue(trip.id)}">
        <nav class="topbar"><a class="topbar__back" href="${Routes.trip(trip.id)}">${icon("back")}<span>${trip.name}</span></a></nav>
        <header class="page-head">
            <p class="page-head__eyebrow">${trip.name} · ${dateRange(trip.startDate, trip.endDate)}</p>
            <h1 class="page-head__title" tabindex="-1" data-focus-target>${title}</h1>
            <p class="page-head__lead">${lead}</p>
        </header>
        ${content2}
    </div>`;
  }
  function adder(name, placeholder, label2) {
    return html`<form class="add-thing add-thing--flush" data-form="${name}" autocomplete="off">
        <span class="add-thing__plus" aria-hidden="true">${icon("plus", "icon icon--sm")}</span>
        <input name="line" maxlength="600" placeholder="${placeholder}" aria-label="${label2}" enterkeyhint="done">
    </form>`;
  }

  // src/presentation/screens/directory.ts
  function frame(title, lead, content2) {
    return html`<div class="page">
        <nav class="topbar"><a class="topbar__back" href="#/settings">${icon("back")}<span>Settings</span></a></nav>
        <header class="page-head">
            <h1 class="page-head__title" tabindex="-1" data-focus-target>${title}</h1>
            <p class="page-head__lead">${lead}</p>
        </header>
        ${content2}
    </div>`;
  }
  var PeopleDirectoryScreen = class {
    constructor(context) {
      this.context = context;
      this.root = null;
      this.entries = [];
    }
    async mount(root) {
      this.root = root;
      this.context.setCaptureTarget(void 0);
      root.addEventListener("click", (event) => {
        const action = closestAction(event);
        if (!action || action.closest("dialog")) return;
        const entry = this.entries.find((candidate) => candidate.person.id === action.dataset.id);
        if (entry) this.open(entry);
      });
      root.addEventListener("submit", async (event) => {
        event.preventDefault();
        const form2 = event.target;
        if (!(form2 instanceof HTMLFormElement)) return;
        const { name, detail } = splitDetail(formValue(form2, "line"));
        if (!name) return;
        try {
          await this.context.deps.people.create({ name, ...detail ? { notes: detail } : {} });
          haptic(6);
          this.context.changed();
          await this.refresh();
        } catch (error) {
          toast(errorMessage(error), void 0, "bad");
        }
      });
      await this.refresh();
    }
    async refresh() {
      this.entries = await this.context.deps.people.catalog();
      if (!this.root) return;
      morph(this.root, frame("People", "Everyone from your journeys, in one place.", html`
            <section class="card">
                ${this.entries.length ? html`<ul class="cards-list" role="list">${this.entries.map((entry) => html`<li data-key="${entry.person.id}">
                    <button class="person-row" type="button" data-act="person" data-id="${entry.person.id}">
                        <span class="avatar" aria-hidden="true">${entry.person.name.charAt(0).toLocaleUpperCase()}</span>
                        <span class="person-row__text"><strong>${entry.person.name}</strong><small>${[entry.person.phone, entry.person.email, entry.tripCount ? `met on ${plural2(entry.tripCount, "journey")}` : ""].filter(Boolean).join(" · ")}</small></span>
                    </button>
                </li>`)}</ul>` : html`<p class="muted">People you add on a journey appear here.</p>`}
                ${adder("person", "Name - a note", "Add a person")}
            </section>`));
    }
    open(entry) {
      const person2 = entry.person;
      const body = (message = "") => html`<form class="form">
            <label class="field field--hero"><span class="field__label">Name</span><input name="name" maxlength="120" required value="${person2.name}"></label>
            <div class="field-row">
                <label class="field"><span class="field__label">Phone</span><input name="phone" type="tel" maxlength="80" value="${person2.phone ?? ""}"></label>
                <label class="field"><span class="field__label">Email</span><input name="email" type="email" maxlength="180" value="${person2.email ?? ""}"></label>
            </div>
            <label class="field"><span class="field__label">Other contact</span><input name="other" maxlength="240" placeholder="WhatsApp, address…" value="${person2.otherContact ?? ""}"></label>
            <label class="field"><span class="field__label">Link</span><input name="social" type="url" maxlength="500" placeholder="https://" value="${person2.socialLink ?? ""}"></label>
            <label class="field"><span class="field__label">Notes</span><textarea name="notes" rows="3" maxlength="1500">${person2.notes ?? ""}</textarea></label>
            <p class="form__error" role="alert">${message}</p>
            <div class="sheet__actions">
                <button class="btn btn--quiet btn--danger-text" type="button" data-act="delete">Delete</button>
                <button class="btn btn--primary" type="submit">Save</button>
            </div>
        </form>`;
      openSheet({
        title: person2.name,
        body: body(),
        onSubmit: async (form2, sheet) => {
          try {
            await this.context.deps.people.update(person2.id, {
              name: formValue(form2, "name"),
              phone: formValue(form2, "phone"),
              email: formValue(form2, "email"),
              otherContact: formValue(form2, "other"),
              socialLink: formValue(form2, "social"),
              notes: formValue(form2, "notes")
            });
            this.context.changed();
            await this.refresh();
            return true;
          } catch (error) {
            sheet.update(body(errorMessage(error)));
            return false;
          }
        },
        onAction: async (action, sheet) => {
          if (action.dataset.act !== "delete" || !await confirmSheet(`Delete ${person2.name}?`, "They'll be removed from your People.", "Delete", true)) return false;
          try {
            await this.context.deps.people.delete(person2.id);
            this.context.changed();
            await this.refresh();
            return true;
          } catch (error) {
            sheet.update(body(errorMessage(error)));
            return false;
          }
        }
      });
    }
  };
  var KINDS2 = [
    { kind: "passport", label: "Passport" },
    { kind: "ticket", label: "Ticket" },
    { kind: "booking", label: "Booking" },
    { kind: "insurance", label: "Insurance" },
    { kind: "permit", label: "Permit" },
    { kind: "other", label: "Other" }
  ];
  var DocumentsScreen = class {
    constructor(context) {
      this.context = context;
      this.root = null;
      this.entries = [];
    }
    async mount(root) {
      this.root = root;
      this.context.setCaptureTarget(void 0);
      root.addEventListener("click", (event) => {
        const action = closestAction(event);
        if (!action || action.closest("dialog")) return;
        const entry = this.entries.find((candidate) => candidate.document.id === action.dataset.id);
        if (entry) this.open(entry);
      });
      root.addEventListener("submit", async (event) => {
        event.preventDefault();
        const form2 = event.target;
        if (!(form2 instanceof HTMLFormElement)) return;
        const { name, detail } = splitDetail(formValue(form2, "line"));
        if (!name) return;
        const kind = guessDocumentKind(name);
        try {
          await this.context.deps.documents.create({ title: name, kind, reusable: true, ...detail ? { referenceNumber: detail } : {} });
          haptic(6);
          this.context.changed();
          await this.refresh();
        } catch (error) {
          toast(errorMessage(error), void 0, "bad");
        }
      });
      await this.refresh();
    }
    async refresh() {
      this.entries = await this.context.deps.documents.catalog();
      if (!this.root) return;
      morph(this.root, frame("Documents", "Numbers and references you might need on the road. Plans can link to them.", html`
            <section class="card">
                ${this.entries.length ? html`<ul class="cards-list" role="list">${this.entries.map((entry) => html`<li data-key="${entry.document.id}">
                    <button class="person-row" type="button" data-id="${entry.document.id}" data-act="document">
                        <span class="avatar avatar--place" aria-hidden="true">${icon(entry.document.kind === "passport" ? "passport" : "note", "icon icon--sm")}</span>
                        <span class="person-row__text"><strong>${entry.document.title}</strong><small>${[KINDS2.find((option) => option.kind === entry.document.kind)?.label, entry.document.referenceNumber, entry.ownerTrip ? entry.ownerTrip.name : ""].filter(Boolean).join(" · ")}</small></span>
                    </button>
                </li>`)}</ul>` : html`<p class="muted">For example <em>Passport - Z1234567</em>.</p>`}
                ${adder("document", "Passport - number", "Add a document")}
            </section>`));
    }
    open(entry) {
      const document2 = entry.document;
      let kind = document2.kind;
      const body = (message = "") => html`<form class="form">
            <label class="field field--hero"><span class="field__label">Title</span><input name="title" maxlength="180" required value="${document2.title}"></label>
            <fieldset class="choices"><legend class="field__label">Kind</legend>${KINDS2.map((option) => html`<button class="chip ${kind === option.kind ? "is-on" : ""}" type="button" data-act="kind" data-kind="${option.kind}">${option.label}</button>`)}</fieldset>
            <label class="field"><span class="field__label">Number or reference</span><input name="reference" maxlength="180" value="${document2.referenceNumber ?? ""}"></label>
            <label class="field"><span class="field__label">Link</span><input name="url" type="url" maxlength="1000" placeholder="https://" value="${document2.externalUrl ?? ""}"></label>
            <label class="field"><span class="field__label">Notes</span><textarea name="notes" rows="3" maxlength="1500">${document2.notes ?? ""}</textarea></label>
            ${entry.itineraryCount ? html`<p class="muted small">Linked to ${plural2(entry.itineraryCount, "plan")}.</p>` : ""}
            <p class="form__error" role="alert">${message}</p>
            <div class="sheet__actions">
                <button class="btn btn--quiet btn--danger-text" type="button" data-act="delete">Delete</button>
                <button class="btn btn--primary" type="submit">Save</button>
            </div>
        </form>`;
      openSheet({
        title: document2.title,
        body: body(),
        onSubmit: async (form2, sheet) => {
          try {
            await this.context.deps.documents.update(document2.id, {
              title: formValue(form2, "title"),
              kind,
              referenceNumber: formValue(form2, "reference"),
              externalUrl: formValue(form2, "url"),
              notes: formValue(form2, "notes")
            });
            this.context.changed();
            await this.refresh();
            return true;
          } catch (error) {
            sheet.update(body(errorMessage(error)));
            return false;
          }
        },
        onAction: async (action, sheet) => {
          if (action.dataset.act === "kind") {
            kind = action.dataset.kind;
            const values = Object.fromEntries(["title", "reference", "url", "notes"].map((name) => [name, formValue(sheet.element.querySelector("form"), name)]));
            sheet.update(body());
            const next = sheet.element.querySelector("form");
            if (next) for (const [name, value] of Object.entries(values)) {
              const field = next.elements.namedItem(name);
              if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) field.value = value;
            }
            return false;
          }
          if (action.dataset.act !== "delete" || !await confirmSheet(`Delete ${document2.title}?`, "It will be removed from your documents.", "Delete", true)) return false;
          try {
            await this.context.deps.documents.delete(document2.id);
            this.context.changed();
            await this.refresh();
            return true;
          } catch (error) {
            sheet.update(body(errorMessage(error)));
            return false;
          }
        }
      });
    }
  };

  // src/presentation/views/hero.ts
  function hero(journey, options) {
    const look = heroLook(journey, options.size);
    const title = options.size === "full" ? html`<h1 class="hero__title" tabindex="-1" data-focus-target>${journey.trip.name}</h1>` : html`<h2 class="hero__title">${journey.trip.name}</h2>`;
    const words2 = `color:${look.ink};--title:${(42 * look.s).toFixed(1)}px${look.shade ? `;text-shadow:${look.shade}` : ""}`;
    const scene = look.svg === void 0 ? html`<div class="hero__scene" aria-hidden="true" data-sig="${look.sig}" data-kept data-morph-skip></div>` : html`<div class="hero__scene" aria-hidden="true" data-sig="${look.sig}">${trusted(look.svg)}</div>`;
    const inner = html`
        ${scene}
        <div class="hero__grain" aria-hidden="true"></div>
        <div class="hero__words" style="${words2}">
            <p class="hero__eyebrow">${eyebrow(look.journey)}</p>
            ${title}
        </div>`;
    const style = `--hue:${tripHue(journey.trip.id)};height:${look.height}px`;
    const data = `${options.size}:${journey.trip.id}`;
    return options.href ? html`<a class="hero hero--${options.size}" data-hero="${data}" data-w="${look.width}" style="${style}" href="${options.href}">${inner}</a>` : html`<section class="hero hero--${options.size}" data-hero="${data}" data-w="${look.width}" style="${style}">${inner}</section>`;
  }

  // src/presentation/views/sweep.ts
  var COPY = {
    pack: { title: "Packing", yes: "Packed", no: "Later", done: (count) => `${plural2(count, "thing")} packed`, allDone: "Everything is packed.", target: "packed" },
    away: { title: "Before you leave", yes: "Got it", no: "Not here", done: (count) => `${plural2(count, "thing")} with you`, allDone: "You have everything.", target: "with-me" },
    return: { title: "Packing for home", yes: "Packed", no: "Missing", done: (count) => `${plural2(count, "thing")} packed for home`, allDone: "Everything is coming home.", target: "return-packed" },
    home: { title: "Unpacking", yes: "Home", no: "Not yet", done: (count) => `${plural2(count, "thing")} home`, allDone: "Everything made it home.", target: "home" }
  };
  var CATEGORY_ICONS = {
    Electronics: "plug",
    Clothing: "shirt",
    Toiletries: "drop",
    Medicines: "pill",
    "Documents & money": "passport",
    "Food & snacks": "bowl",
    "Bedding & linen": "bed"
  };
  function queueFor(journey, mode) {
    const states = mode === "away" ? ["with-me", "packed"] : THINGS_MODES[mode].pending;
    const chosen = journey.packing.entries.filter((entry) => !entry.tripItem.maybe && states.includes(entry.tripItem.state));
    const order2 = /* @__PURE__ */ new Map();
    journey.packing.entries.forEach((entry) => {
      if (!order2.has(groupOf(entry))) order2.set(groupOf(entry), order2.size);
    });
    return [...chosen].sort((a, b) => (order2.get(groupOf(a)) ?? 0) - (order2.get(groupOf(b)) ?? 0));
  }
  function openSweep(context, journey, mode, onClose) {
    const copy = COPY[mode];
    const queue = queueFor(journey, mode);
    if (queue.length === 0) {
      toast(copy.allDone, void 0, "good");
      return;
    }
    const decisions = [];
    const dialog = document.createElement("dialog");
    dialog.className = "sweep";
    dialog.style.setProperty("--hue", String(tripHue(journey.trip.id)));
    dialog.setAttribute("aria-label", copy.title);
    document.body.append(dialog);
    const current = () => queue[decisions.length];
    const render2 = () => {
      const entry = current();
      const done = decisions.length;
      const percent = Math.round(done / queue.length * 100);
      if (!entry) {
        const missing = decisions.filter((decision) => !decision.kept).map((decision) => decision.entry);
        const kept2 = decisions.length - missing.length;
        morph(dialog, html`
                <div class="sweep__top">
                    <button class="icon-btn" type="button" data-act="close" aria-label="Close">${icon("close")}</button>
                </div>
                <div class="sweep__end">
                    <div class="sweep__seal ${missing.length ? "is-partial" : ""}" aria-hidden="true">${icon(missing.length ? "sparkle" : "check", "icon icon--xl")}</div>
                    <h2 class="sweep__headline">${missing.length ? copy.done(kept2) : copy.allDone}</h2>
                    ${missing.length ? html`
                        <p class="sweep__lead">Not with you: ${missing.map((item) => item.item.name).join(", ")}.</p>
                        ${mode === "pack" ? "" : html`<button class="btn btn--quiet" type="button" data-act="remind">Remind me to find ${missing.length === 1 ? "it" : "them"}</button>`}` : ""}
                    <button class="btn btn--primary btn--wide" type="button" data-act="close" autofocus>Done</button>
                </div>`);
        dialog.querySelector("[autofocus]")?.focus();
        return;
      }
      morph(dialog, html`
            <div class="sweep__top">
                <button class="icon-btn" type="button" data-act="close" aria-label="Close">${icon("close")}</button>
                <div class="sweep__progress"><span style="width:${percent}%"></span></div>
                <span class="sweep__count">${done + 1} / ${queue.length}</span>
                <button class="icon-btn" type="button" data-act="undo" aria-label="Undo last" ${done === 0 ? "disabled" : ""}>${icon("undo")}</button>
            </div>
            <p class="sweep__title">${copy.title}</p>
            <div class="sweep__stage">
                <article class="sweep-card" data-key="${entry.tripItem.id}" data-card>
                    <span class="sweep-card__glyph" aria-hidden="true">${icon(CATEGORY_ICONS[groupOf(entry)] ?? "bag", "icon")}</span>
                    <p class="sweep-card__category">${groupOf(entry)}${(() => {
        const inGroup = queue.filter((candidate) => groupOf(candidate) === groupOf(entry));
        return inGroup.length > 1 ? ` · ${inGroup.indexOf(entry) + 1} of ${inGroup.length}` : "";
      })()}</p>
                    <h2 class="sweep-card__name">${entry.item.name}</h2>
                    ${entry.tripItem.quantity > 1 ? html`<p class="sweep-card__qty">× ${entry.tripItem.quantity}</p>` : ""}
                    ${entry.tripItem.location ? html`<p class="sweep-card__where">${icon("pin", "icon icon--sm")} at ${entry.tripItem.location}</p>` : ""}
                    ${entry.tripItem.bag ? html`<p class="sweep-card__where">${icon("bag", "icon icon--sm")} in ${entry.tripItem.bag}</p>` : ""}
                    ${entry.tripItem.toGet ? html`<p class="sweep-card__where sweep-card__where--get">Still to get</p>` : ""}
                    <span class="sweep-card__stamp sweep-card__stamp--yes" aria-hidden="true">${copy.yes}</span>
                    <span class="sweep-card__stamp sweep-card__stamp--no" aria-hidden="true">${copy.no}</span>
                </article>
            </div>
            <div class="sweep__actions">
                <button class="sweep-btn sweep-btn--no" type="button" data-act="no">${icon("close")}<span>${copy.no}</span></button>
                <button class="sweep-btn sweep-btn--yes" type="button" data-act="yes" autofocus>${icon("check")}<span>${copy.yes}</span></button>
            </div>
            <p class="sweep__hint">Swipe right if you have it, left if you don't.</p>`);
      dialog.querySelector("[data-act=yes]")?.focus({ preventScroll: true });
    };
    const decide2 = async (kept2) => {
      const entry = current();
      if (!entry) return;
      const card = dialog.querySelector("[data-card]");
      decisions.push({ entry, kept: kept2, previous: entry.tripItem.state });
      haptic(kept2 ? 10 : [6, 40, 6]);
      if (kept2 && entry.tripItem.state !== copy.target) {
        await context.deps.packing.setState(entry.tripItem.id, copy.target).catch(() => void 0);
      }
      if (card && !reducedMotion()) {
        await card.animate(
          [{ transform: card.style.transform || "none", opacity: 1 }, { transform: `translateX(${kept2 ? 120 : -120}%) rotate(${kept2 ? 12 : -12}deg)`, opacity: 0 }],
          { duration: 260, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" }
        ).finished.catch(() => void 0);
      }
      render2();
    };
    const undo = async () => {
      const last = decisions.pop();
      if (!last) return;
      if (last.kept && last.previous !== copy.target) await context.deps.packing.setState(last.entry.tripItem.id, last.previous).catch(() => void 0);
      render2();
    };
    const close = () => {
      dialog.classList.add("is-closing");
      window.setTimeout(() => {
        dialog.close();
        dialog.remove();
      }, reducedMotion() ? 0 : 200);
      if (decisions.length) context.changed();
      onClose();
    };
    dialog.addEventListener("click", async (event) => {
      const action = closestAction(event);
      switch (action?.dataset.act) {
        case "yes":
          await decide2(true);
          break;
        case "no":
          await decide2(false);
          break;
        case "undo":
          await undo();
          break;
        case "close":
          close();
          break;
        case "remind": {
          const missing = decisions.filter((decision) => !decision.kept).map((decision) => decision.entry.item.name);
          await context.deps.tasks.create(journey.trip.id, { title: `Find ${missing.join(", ")}`, priority: "important" });
          toast("Reminder added to your plan", void 0, "good");
          close();
          break;
        }
      }
    });
    dialog.addEventListener("keydown", (event) => {
      if (!current()) return;
      if (event.key === "ArrowRight") {
        event.preventDefault();
        void decide2(true);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        void decide2(false);
      } else if (event.key === "Backspace") {
        event.preventDefault();
        void undo();
      }
    });
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      close();
    });
    let startX = 0;
    let dragging = null;
    dialog.addEventListener("pointerdown", (event) => {
      const card = event.target instanceof Element ? event.target.closest("[data-card]") : null;
      if (!card) return;
      dragging = card;
      startX = event.clientX;
      card.setPointerCapture(event.pointerId);
      card.classList.add("is-dragging");
    });
    dialog.addEventListener("pointermove", (event) => {
      if (!dragging) return;
      const dx = event.clientX - startX;
      dragging.style.transform = `translateX(${dx}px) rotate(${dx / 18}deg)`;
      dragging.dataset.lean = dx > 40 ? "yes" : dx < -40 ? "no" : "";
    });
    const release = (event) => {
      if (!dragging) return;
      const dx = event.clientX - startX;
      const card = dragging;
      dragging = null;
      card.classList.remove("is-dragging");
      if (Math.abs(dx) > 90) {
        void decide2(dx > 0);
        return;
      }
      card.style.transform = "";
      card.dataset.lean = "";
    };
    dialog.addEventListener("pointerup", release);
    dialog.addEventListener("pointercancel", release);
    render2();
    dialog.showModal();
  }

  // src/presentation/views/trip-editor.ts
  var zones = null;
  function timeZones() {
    if (!zones) {
      const supported = Intl.supportedValuesOf;
      zones = supported ? supported("timeZone") : [Temporal.systemTimeZone()];
    }
    return zones;
  }
  function openTripEditor(context, existing, onSaved) {
    const today = Temporal.localIsoDate();
    const zone = existing?.timeZone ?? Temporal.systemTimeZone();
    const body = (message = "") => html`
        <form class="form" data-trip-form novalidate>
            <label class="field field--hero">
                <span class="field__label">Where to?</span>
                <input name="name" required maxlength="120" autocomplete="off" placeholder="Lisbon, a week in the hills…" value="${existing?.name ?? ""}" autofocus>
            </label>
            <div class="field-row">
                <label class="field"><span class="field__label">Leave</span><input type="date" name="startDate" required value="${existing?.startDate ?? today}"></label>
                <label class="field"><span class="field__label">Back</span><input type="date" name="endDate" required value="${existing?.endDate ?? Temporal.addDays(today, 4)}"></label>
            </div>
            <details class="disclosure">
                <summary>More options</summary>
                <label class="toggle"><input type="checkbox" name="extended" ${existing?.kind === "extended" ? "checked" : ""}><span>Extended stay (weeks or months)</span></label>
                <label class="field"><span class="field__label">Local time zone</span>
                    <select name="timeZone">${timeZones().map((name) => html`<option value="${name}" ${name === zone ? "selected" : ""}>${name.replace(/_/g, " ")}</option>`)}</select>
                </label>
            </details>
            <p class="form__error" role="alert">${message}</p>
            <div class="sheet__actions">
                ${existing ? html`<button class="btn btn--quiet btn--danger-text" type="button" data-act="delete">Delete journey</button>` : ""}
                <button class="btn btn--primary" type="submit">${existing ? "Save" : "Start this journey"}</button>
            </div>
        </form>`;
    openSheet({
      title: existing ? "Edit journey" : "A new journey",
      body: body(),
      async onSubmit(form2, sheet) {
        const input = {
          name: formValue(form2, "name"),
          kind: formChecked(form2, "extended") ? "extended" : "short",
          startDate: formValue(form2, "startDate"),
          endDate: formValue(form2, "endDate"),
          timeZone: formValue(form2, "timeZone") || zone
        };
        try {
          if (existing) {
            const saved = await context.deps.trips.update(existing.id, input);
            context.changed();
            onSaved?.(saved);
            return true;
          }
          const trip = await context.deps.trips.create(input);
          const added = await context.deps.packing.addEssentials(trip.id);
          context.changed();
          sheet.close();
          context.deps.router.go(Routes.trip(trip.id));
          if (added) toast(`${added} essentials are already on the list`);
          onSaved?.(trip);
          return false;
        } catch (error) {
          sheet.update(body(errorMessage(error)));
          return false;
        }
      },
      async onAction(action) {
        if (action.dataset.act !== "delete" || !existing) return false;
        const sure = await confirmSheet("Delete this journey?", `${existing.name} and everything planned in it will be removed. Your things stay in your library.`, "Delete", true);
        if (!sure) return false;
        await context.deps.trips.delete(existing.id);
        context.changed();
        context.deps.router.go(Routes.home);
        toast("Journey deleted");
        return true;
      }
    });
  }

  // src/presentation/screens/home.ts
  function greeting(hour) {
    if (hour < 5) return "Still up";
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
  }
  var HomeScreen = class {
    constructor(context) {
      this.context = context;
      this.root = null;
    }
    async mount(root) {
      this.root = root;
      root.addEventListener("click", (event) => {
        void this.onClick(event);
      });
      whenLayoutChanges(root, () => this.paint());
      await this.refresh();
    }
    async refresh() {
      this.model = await this.context.deps.journeys.home();
      const focus = this.model.focus;
      this.context.setCaptureTarget(focus?.trip, focus ? marksFor(focus) : void 0);
      this.paint();
    }
    paint() {
      if (!this.root || !this.model) return;
      const model = this.model;
      const now2 = /* @__PURE__ */ new Date();
      morph(this.root, html`
            <div class="page home">
                <header class="masthead">
                    <p class="masthead__brand">Ayana</p>
                    <span class="masthead__actions">
                        <a class="icon-btn" href="#/guide" aria-label="How Ayana works">${icon("help")}</a>
                        <a class="icon-btn" href="#/settings" aria-label="Settings">${icon("settings")}</a>
                    </span>
                </header>
                ${model.focus ? this.focus(model.focus) : this.welcome(now2)}
                ${model.focus ? "" : tip("welcome", html`New here? <a href="#/guide">See how Ayana works</a>: every part, with examples to try.`)}
                ${model.libraryCount === 0 ? this.libraryInvite() : ""}
                ${model.inboxCount ? html`<a class="card card--link inbox-note" href="#/inbox">${icon("inbox")}<span>${plural2(model.inboxCount, "thing")} waiting in your inbox</span>${icon("arrow", "icon icon--sm")}</a>` : ""}
                ${this.shelf(model.shelf, Boolean(model.focus))}
            </div>`);
    }
    welcome(now2) {
      const hour = now2.getHours();
      return html`<section class="hero hero--full hero--welcome" data-sky="${skyFor(hour)}" style="--hue:168">
            <div class="hero__sky" aria-hidden="true"></div>
            <div class="hero__text">
                <p class="hero__eyebrow">${greeting(hour)}</p>
                <h1 class="hero__title" tabindex="-1" data-focus-target>Where to next?</h1>
                <p class="hero__meta">Ayana keeps track of what you carry, what's planned and what you've spent, so nothing gets left behind.</p>
            </div>
            <button class="btn btn--on-sky" type="button" data-act="new-trip">${icon("plus")} Plan a journey</button>
        </section>`;
    }
    focus(journey) {
      return html`
            <h1 class="visually-hidden" tabindex="-1" data-focus-target>${journey.trip.name}</h1>
            ${hero(journey, { size: "card", href: Routes.trip(journey.trip.id) })}
            ${journey.reminders.map((entry) => html`<a class="reminder" href="${Routes.trip(journey.trip.id)}" data-key="reminder-${entry.id}">
                <span class="reminder__pulse" aria-hidden="true"></span>
                <span class="reminder__text"><small>${entry.at ? until(entry.at) || "now" : ""}${entry.location ? ` · ${entry.location}` : ""}</small><strong>${entry.title}</strong></span>
                <span class="reminder__time">${entry.at && entry.timeZone ? clock(entry.at, entry.timeZone) : ""}</span>
            </a>`)}
            ${journey.pinned.slice(0, 2).map((note) => html`<blockquote class="pinned" data-key="pinned-${note.id}">${icon("sparkle", "icon icon--xs")}<p>${note.content}</p></blockquote>`)}
            ${tip("home", html`Each tile opens the journey right at that part. New here? <a href="#/guide">See how Ayana works</a>.`)}
            ${homeTiles(journey)}`;
    }
    libraryInvite() {
      return html`<section class="card invite">
            <h2 class="card__title">What do you always carry?</h2>
            <p class="card__sub">Start with a common set (passport, charger, toothbrush…) and star what should join every journey.</p>
            <div class="card__actions">
                <button class="btn btn--soft" type="button" data-act="starter">${icon("sparkle")} Add common things</button>
                <a class="btn btn--quiet" href="#/things">Add my own</a>
            </div>
        </section>`;
    }
    shelf(trips, hasFocus) {
      if (!hasFocus && trips.length === 0) return html``;
      const label2 = (entry) => entry.status === "active" ? "Now" : entry.status === "upcoming" ? "Coming up" : "Remembered";
      return html`<section class="shelf" aria-labelledby="shelf-title">
            <div class="shelf__head">
                <h2 class="section-label" id="shelf-title">${hasFocus ? "Other journeys" : "Journeys"}</h2>
                ${trips.length > 3 ? html`<a class="link" href="#/journeys">See all</a>` : ""}
            </div>
            <div class="shelf__row">
                ${trips.slice(0, 8).map((entry) => html`<a class="postcard" data-key="${entry.trip.id}" href="${Routes.trip(entry.trip.id)}" style="--hue:${tripHue(entry.trip.id)}">
                    <span class="postcard__status">${label2(entry)}</span>
                    <strong class="postcard__name">${entry.trip.name}</strong>
                    ${entry.now ? html`<span class="postcard__dates">Day ${entry.now.dayNumber ?? 1} of ${entry.now.dayCount}</span>
                            ${entry.now.next ? html`<span class="postcard__next">${entry.now.next.at && entry.now.next.timeZone && !entry.now.next.allDay ? `${clock(entry.now.next.at, entry.now.next.timeZone)} · ` : ""}${entry.now.next.title}</span>` : ""}` : html`<span class="postcard__dates">${dateRange(entry.trip.startDate, entry.trip.endDate)}</span>`}
                </a>`)}
                <button class="postcard postcard--new" type="button" data-act="new-trip">${icon("plus")}<span>New journey</span></button>
            </div>
        </section>`;
    }
    async onClick(event) {
      const tile = event.target instanceof Element ? event.target.closest("[data-chapter]") : null;
      if (tile?.dataset.chapter) {
        try {
          sessionStorage.setItem(FOCUS_CHAPTER_KEY, tile.dataset.chapter);
        } catch {
        }
      }
      const action = closestAction(event);
      if (!action) return;
      try {
        switch (action.dataset.act) {
          case "new-trip":
            openTripEditor(this.context);
            return;
          case "starter": {
            const added = await this.context.deps.library.addStarterItems();
            this.context.changed();
            toast(`${plural2(added, "thing")} added to your things. Star the ones you always bring.`, { label: "Open", run: () => this.context.deps.router.go(Routes.things) }, "good");
            await this.refresh();
            return;
          }
          case "sweep": {
            const focus = this.model?.focus;
            if (focus) openSweep(this.context, focus, action.dataset.mode, () => {
              void this.refresh();
            });
            return;
          }
        }
      } catch (error) {
        toast(errorMessage(error), void 0, "bad");
      }
    }
  };

  // src/presentation/anticipate.ts
  function flip(element, className, on) {
    element.classList.toggle(className, on);
  }
  function press(button, on) {
    button.setAttribute("aria-pressed", on ? "true" : "false");
    if (button.dataset.done !== void 0) button.dataset.done = on ? "1" : "0";
  }
  function settlePouch(pouch2) {
    const tokens = [...pouch2.querySelectorAll('.token[data-act="toggle"]:not(.is-maybe)')];
    const done = tokens.filter((token2) => token2.classList.contains("is-done")).length;
    const complete = tokens.length > 0 && done === tokens.length;
    flip(pouch2, "is-complete", complete);
    const tick = pouch2.querySelector(".pouch__tick");
    if (tick) tick.setAttribute("aria-pressed", complete ? "true" : "false");
    const arc = pouch2.querySelector(".pouch__arc");
    const length = Number(arc?.getAttribute("stroke-dasharray"));
    if (arc && length) arc.setAttribute("stroke-dashoffset", (length * (1 - (tokens.length ? done / tokens.length : 0))).toFixed(2));
  }
  function anticipate(button) {
    if (button.classList.contains("token")) {
      const on = !button.classList.contains("is-done");
      flip(button, "is-done", on);
      if (on) {
        flip(button, "is-maybe", false);
        flip(button, "is-get", false);
        pop(button.querySelector(".token__mark"));
      }
      press(button, on);
      const pouch2 = button.closest(".pouch");
      if (pouch2) settlePouch(pouch2);
      return;
    }
    if (button.classList.contains("pouch__tick")) {
      const pouch2 = button.closest(".pouch");
      if (!pouch2) return;
      const on = button.getAttribute("aria-pressed") !== "true";
      pouch2.querySelectorAll('.token[data-act="toggle"]:not(.is-maybe)').forEach((token2) => {
        flip(token2, "is-done", on);
        if (on) flip(token2, "is-get", false);
        press(token2, on);
      });
      settlePouch(pouch2);
      if (on) pop(button);
      return;
    }
    if (button.classList.contains("moment__tick")) {
      const row = button.closest(".moment, .beat, .habit-row");
      if (!row) return;
      const on = button.dataset.done !== "1";
      flip(row, row.classList.contains("moment") ? "is-done" : "is-kept", on);
      press(button, on);
      if (on) pop(button.querySelector(".tick") ?? button);
    }
  }
  function inTurn() {
    let last = Promise.resolve();
    return (work) => {
      const next = last.then(work);
      last = next.catch(() => void 0);
      return next;
    };
  }

  // src/presentation/views/rhythm.ts
  var CADENCES = [
    { cadence: "daily", label: "Daily" },
    { cadence: "weekly", label: "Weekly" },
    { cadence: "flexible", label: "When it fits" }
  ];
  var LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
  var letter = (date) => LETTERS[(/* @__PURE__ */ new Date(`${date}T12:00:00Z`)).getUTCDay()] ?? "";
  function habitRow(status, marks2, days, active) {
    const keptDays = marks2.filter(Boolean).length;
    return html`<li class="habit-row ${status.satisfied ? "is-kept" : ""}" data-key="${status.habit.id}">
        <div class="habit-row__top">
            <button class="moment__tick" type="button" data-act="check" data-id="${status.habit.id}" data-done="${status.satisfied ? "1" : "0"}" ${active ? "" : "disabled"} aria-pressed="${status.satisfied ? "true" : "false"}" aria-label="${status.periodLabel}: ${status.habit.title}"><span class="tick" aria-hidden="true">${icon("check", "icon icon--tick")}</span></button>
            <button class="moment__body" type="button" data-act="habit" data-id="${status.habit.id}">
                <span class="beat__title">${status.habit.title}<small>${CADENCES.find((option) => option.cadence === status.habit.cadence)?.label}${marks2.length ? ` · kept ${keptDays} of ${marks2.length} days` : ""}</small></span>
            </button>
        </div>
        ${days.length > 1 ? html`<div class="habit-row__days" aria-hidden="true">${days.map((day, index) => {
      const state = day.isToday ? marks2[index] ? "is-kept is-today" : "is-today" : index < marks2.length ? marks2[index] ? "is-kept" : "is-missed" : "is-ahead";
      return html`<span class="habit-day ${state}"><i></i><small>${letter(day.date)}</small></span>`;
    })}</div>` : ""}
    </li>`;
  }

  // src/presentation/screens/journal.ts
  var TYPES = [
    { type: "journal", label: "Journal" },
    { type: "note", label: "Note" },
    { type: "decision", label: "Decision" },
    { type: "reflection", label: "Reflection" }
  ];
  var JournalScreen = class {
    constructor(context, tripId) {
      this.context = context;
      this.tripId = tripId;
      this.root = null;
      this.type = "journal";
      this.pin = false;
      /** Quick taps are saved one after another, each as it looked when tapped. */
      this.saveInTurn = inTurn();
    }
    async mount(root) {
      this.root = root;
      root.addEventListener("click", (event) => {
        void this.onClick(event);
      });
      root.addEventListener("submit", (event) => {
        event.preventDefault();
        if (event.target instanceof HTMLFormElement) void this.onSubmit(event.target);
      });
      await this.refresh();
    }
    async refresh() {
      this.trip = await this.context.deps.trips.get(this.tripId);
      if (!this.trip) {
        this.context.setCaptureTarget(void 0);
        if (this.root) morph(this.root, html`<div class="page">${emptyNote("This journey isn't here", "It may have been deleted.")}</div>`);
        return;
      }
      this.context.setCaptureTarget(this.trip);
      const [catalog, journey] = await Promise.all([
        this.context.deps.remember.catalog(this.tripId),
        this.context.deps.journeys.journey(this.tripId)
      ]);
      this.catalog = catalog;
      this.journey = journey;
      if (journey) this.context.setCaptureTarget(this.trip, marksFor(journey));
      this.paint();
    }
    /**
     * The journal of a journey, with its rhythm woven in, arranged for the moment:
     * before leaving, what you hope for; while away, today's habits and today's words;
     * once home, the look back first.
     */
    paint() {
      if (!this.root || !this.trip || !this.catalog) return;
      const trip = this.trip;
      const catalog = this.catalog;
      const today = Temporal.dateInTimeZone(/* @__PURE__ */ new Date(), trip.timeZone);
      const phase = this.journey?.phase ?? (trip.endDate < today ? "after" : trip.startDate > today ? "before" : "away");
      const composer = html`<form class="card composer" data-form="entry">
                <textarea name="content" rows="3" maxlength="6000" placeholder="${phase === "before" ? "What are you looking forward to?" : "What stayed with you today?"}" aria-label="Write an entry"></textarea>
                <div class="composer__row">
                    <div class="composer__types" role="radiogroup" aria-label="Kind">
                        ${TYPES.map(({ type, label: label2 }) => html`<button class="chip ${this.type === type ? "is-on" : ""}" type="button" role="radio" aria-checked="${this.type === type ? "true" : "false"}" data-act="type" data-type="${type}">${label2}</button>`)}
                    </div>
                </div>
                <div class="composer__row">
                    <button class="chip ${this.pin ? "is-on" : ""}" type="button" data-act="pin" aria-pressed="${this.pin ? "true" : "false"}">${icon("sparkle", "icon icon--xs")} Keep in view</button>
                    <button class="btn btn--primary btn--small" type="submit">Keep it</button>
                </div>
            </form>`;
      const entries = catalog.journalEntries.length ? this.days(catalog.journalEntries, today) : html`<p class="muted">Nothing written yet. A line a day is plenty.</p>`;
      const lead = "Your words, and the rhythm you keep.";
      const body = phase === "before" ? html`${this.intentions(false)}${this.habitsAhead()}${composer}${entries}${this.reflection(catalog.finalReflection)}` : phase === "after" ? html`${this.reflection(catalog.finalReflection)}${this.lookBack(today)}${composer}${entries}` : html`${this.todayRhythm()}${composer}${entries}${this.intentions(true)}${this.reflection(catalog.finalReflection)}`;
      morph(this.root, sectionFrame(trip, "Journal", lead, body));
    }
    rhythmLine(placeholder) {
      return adder("rhythm-line", placeholder, "Add an intention, or a habit ending in daily or weekly");
    }
    /** What you hope for from this journey: open before leaving, folded to a count while away. */
    intentions(folded) {
      const goals = this.journey?.glance.rhythm.goals ?? [];
      const reached = goals.filter((goal) => goal.done).length;
      const list = goals.length ? html`<ul class="loose__list" role="list">${goals.map((goal) => html`<li class="moment ${goal.done ? "is-done" : ""}" data-key="goal-${goal.id}">
            <button class="moment__tick" type="button" data-act="goal-done" data-id="${goal.id}" data-done="${goal.done ? "1" : "0"}" aria-pressed="${goal.done ? "true" : "false"}" aria-label="${goal.done ? "Reopen" : "Reached"}: ${goal.title}"><span class="tick" aria-hidden="true">${icon("check", "icon icon--tick")}</span></button>
            <a class="moment__body" href="${Routes.tripSection(this.tripId, "rhythm")}"><span class="moment__title">${goal.title}</span>${goal.done && goal.completedAt ? html`<span class="moment__where">${this.dayOfJourney(goal.completedAt)}</span>` : ""}</a>
        </li>`)}</ul>` : "";
      if (folded) {
        if (!goals.length) return html``;
        return html`<details class="card fold-card" id="intentions" data-keep-open>
                <summary><span class="chapter__medal" aria-hidden="true">${icon("sparkle", "icon icon--sm")}</span><span class="fold-card__title">Intentions</span><span class="fold__count">${reached} of ${goals.length}</span></summary>
                ${list}
                ${this.rhythmLine("Something to do or see")}
            </details>`;
      }
      return html`<section class="card chapter" id="intentions" aria-labelledby="intentions-title">
            <header class="chapter__head">
                <span class="chapter__medal" aria-hidden="true">${icon("sparkle", "icon icon--sm")}</span>
                <div class="chapter__titles"><h2 class="card__title" id="intentions-title">What do you hope for?</h2><p class="card__sub">${goals.length ? `${goals.length === 1 ? "1 intention" : `${goals.length} intentions`} for this journey` : "An intention or two for this journey, and any habit you mean to keep"}</p></div>
            </header>
            ${list}
            ${this.rhythmLine(goals.length ? "Another: swim in the river" : "See the sunrise at the ghat · stretch daily")}
        </section>`;
    }
    /** Before leaving: the habits you mean to keep, their days still ahead. */
    habitsAhead() {
      const habits = this.journey?.glance.rhythm.habits ?? [];
      if (!habits.length) return html``;
      const days = this.journey?.glance.days ?? [];
      return html`<section class="card chapter" aria-labelledby="ahead-title">
            <header class="chapter__head">
                <span class="chapter__medal" aria-hidden="true">${icon("check", "icon icon--sm")}</span>
                <div class="chapter__titles"><h2 class="card__title" id="ahead-title">Habits you'll keep</h2><p class="card__sub">Ticks open once the journey starts</p></div>
            </header>
            <ul class="habit-rows" role="list">${habits.map(({ status, days: marks2 }) => habitRow(status, marks2, days, false))}</ul>
        </section>`;
    }
    /** While away: today's habits, one tap each. */
    todayRhythm() {
      const habits = this.journey?.glance.rhythm.habits ?? [];
      if (!habits.length) return html``;
      const active = this.journey?.temporal === "active";
      const kept2 = habits.filter(({ status }) => status.satisfied).length;
      return html`<section class="card chapter" id="today-rhythm" aria-labelledby="today-rhythm-title">
            <header class="chapter__head">
                <span class="chapter__medal" aria-hidden="true">${icon("sparkle", "icon icon--sm")}</span>
                <div class="chapter__titles"><h2 class="card__title" id="today-rhythm-title">Today's rhythm</h2><p class="card__sub">${kept2} of ${habits.length} kept</p></div>
            </header>
            <ul class="beats" role="list">${habits.map(({ status, days }) => html`<li class="beat ${status.satisfied ? "is-kept" : ""}" data-key="beat-${status.habit.id}">
                <button class="moment__tick" type="button" data-act="check" data-id="${status.habit.id}" data-done="${status.satisfied ? "1" : "0"}" aria-pressed="${status.satisfied ? "true" : "false"}" ${active ? "" : "disabled"} aria-label="${status.periodLabel}: ${status.habit.title}"><span class="tick" aria-hidden="true">${icon("check", "icon icon--tick")}</span></button>
                <span class="beat__title">${status.habit.title}<small>${status.habit.cadence === "daily" ? "daily" : status.habit.cadence === "weekly" ? "weekly" : "when it fits"}</small></span>
                ${days.length ? html`<span class="beat__dots" aria-label="${days.filter(Boolean).length} of ${days.length} days kept">${days.slice(-10).map((keptDay) => html`<i class="${keptDay ? "is-on" : ""}"></i>`)}</span>` : ""}
            </li>`)}</ul>
        </section>`;
    }
    /** Once home: each habit across the whole journey, and what you hoped for, with the day it happened. */
    lookBack(today) {
      const rhythm = this.journey?.glance.rhythm;
      if (!rhythm || !rhythm.habits.length && !rhythm.goals.length) return html``;
      const days = this.journey?.glance.days ?? [];
      const reached = rhythm.goals.filter((goal) => goal.done);
      const open = rhythm.goals.filter((goal) => !goal.done);
      return html`<section class="card chapter look-back" id="look-back" aria-labelledby="look-back-title">
            <header class="chapter__head">
                <span class="chapter__medal" aria-hidden="true">${icon("sparkle", "icon icon--sm")}</span>
                <div class="chapter__titles"><h2 class="card__title" id="look-back-title">The journey in rhythm</h2><p class="card__sub">${[rhythm.goals.length ? `${reached.length} of ${rhythm.goals.length} intentions reached` : "", rhythm.habits.length ? `${rhythm.habits.length === 1 ? "1 habit" : `${rhythm.habits.length} habits`} kept up` : ""].filter(Boolean).join(" · ")}</p></div>
            </header>
            ${rhythm.habits.length ? html`<ul class="habit-rows" role="list">${rhythm.habits.map(({ status, days: marks2 }) => habitRow(status, marks2, days, false))}</ul>` : ""}
            ${reached.length ? html`<ul class="achieved" role="list">${reached.map((goal) => html`<li data-key="reached-${goal.id}">${icon("check", "icon icon--sm")}<span>${goal.title}</span><small>${goal.completedAt ? this.dayOfJourney(goal.completedAt, today) : ""}</small></li>`)}</ul>` : ""}
            ${open.length ? html`<p class="muted small">Not this time: ${open.map((goal) => goal.title).join(" · ")}</p>` : ""}
        </section>`;
    }
    /** "Day 3 · Tuesday": when something happened, in the journey's own days. */
    dayOfJourney(instant, today = Temporal.dateInTimeZone(/* @__PURE__ */ new Date(), this.trip?.timeZone)) {
      const trip = this.trip;
      if (!trip) return "";
      const date = Temporal.instantToTripLocal(instant, trip.timeZone).slice(0, 10);
      const number = Temporal.dayDistance(trip.startDate, date) + 1;
      const name = dayName(date, today);
      return number >= 1 && date <= trip.endDate ? `Day ${number} · ${name}` : name;
    }
    /** Entries by the day they happened, newest first; anything kept in view sits on top. */
    days(entries, today) {
      const trip = this.trip;
      if (!trip) return html``;
      const pinned = entries.filter((entry) => entry.pinnedToToday);
      const byDay = /* @__PURE__ */ new Map();
      for (const entry of [...entries].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))) {
        const date = Temporal.instantToTripLocal(entry.occurredAt, trip.timeZone).slice(0, 10);
        byDay.set(date, [...byDay.get(date) ?? [], entry]);
      }
      const dayOf = (date) => {
        const number = Temporal.dayDistance(trip.startDate, date) + 1;
        return number >= 1 && date <= trip.endDate ? `Day ${number}` : date < trip.startDate ? "Before" : "After";
      };
      return html`<div class="memories">
            ${pinned.length ? html`<section class="journal-day journal-day--pinned" data-key="day-pinned">
                <h2 class="journal-day__title"><small>${icon("sparkle", "icon icon--xs")} In view</small>Kept at the top</h2>
                ${pinned.map((entry) => this.memory(entry, today))}
            </section>` : ""}
            ${[...byDay.entries()].map(([date, dayEntries]) => html`<section class="journal-day" data-key="day-${date}">
                <h2 class="journal-day__title"><small>${dayOf(date)}</small>${dayName(date, today)}</h2>
                ${dayEntries.map((entry) => this.memory(entry, today, false))}
            </section>`)}
        </div>`;
    }
    memory(entry, today, withDay = true) {
      const local = Temporal.instantToTripLocal(entry.occurredAt, this.trip?.timeZone);
      const type = TYPES.find((candidate) => candidate.type === entry.type)?.label ?? "Entry";
      return html`<button class="memory ${entry.pinnedToToday ? "is-pinned" : ""}" type="button" data-act="edit" data-id="${entry.id}" data-key="${entry.id}">
            <span class="memory__meta">${type}${withDay ? ` · ${dayName(local.slice(0, 10), today)}` : ""}${entry.pinnedToToday ? html` · ${icon("sparkle", "icon icon--xs")} in view` : ""}</span>
            <span class="memory__text">${entry.content}</span>
        </button>`;
    }
    reflection(entry) {
      return html`<form class="card reflection" data-form="reflection">
            <h2 class="card__title">Looking back</h2>
            <p class="card__sub">What was this journey, in a few lines? Worth writing once you're home.</p>
            <textarea name="content" rows="4" maxlength="6000" placeholder="It was…" aria-label="Final reflection">${entry?.content ?? ""}</textarea>
            <div class="card__actions"><button class="btn btn--soft" type="submit">${entry ? "Update" : "Save"}</button></div>
        </form>`;
    }
    async onSubmit(form2) {
      if (form2.dataset.form === "rhythm-line") {
        await this.addRhythm(form2);
        return;
      }
      const content2 = formValue(form2, "content");
      try {
        if (form2.dataset.form === "reflection") {
          await this.context.deps.remember.saveFinalReflection(this.tripId, content2);
          toast("Kept", void 0, "good");
        } else {
          await this.context.deps.remember.createJournalEntry(this.tripId, { type: this.type, content: content2, pinnedToToday: this.pin });
          form2.reset();
          this.pin = false;
          haptic(6);
        }
        this.context.changed();
        await this.refresh();
      } catch (error) {
        toast(errorMessage(error), void 0, "bad");
      }
    }
    /** One line: "stretch daily" is a habit, anything else an intention for the journey. */
    async addRhythm(form2) {
      const text = formValue(form2, "line").trim();
      if (!text) return;
      try {
        const parsed = parseHabit(text);
        const habit = { ...parsed, title: parsed.title.charAt(0).toLocaleUpperCase() + parsed.title.slice(1) };
        if (habit.cadence === "flexible") await this.context.deps.goalsHabits.createGoal(this.tripId, { title: habit.title });
        else await this.context.deps.goalsHabits.createHabit(this.tripId, habit);
        haptic(6);
        form2.reset();
        toast(habit.cadence === "flexible" ? "An intention for this journey" : `A ${habit.cadence} habit`, void 0, "good");
        this.context.changed();
        await this.refresh();
        this.root?.querySelector('[data-form="rhythm-line"] input')?.focus({ preventScroll: true });
      } catch (error) {
        toast(errorMessage(error), void 0, "bad");
      }
    }
    openEntry(entry) {
      const zone = this.trip?.timeZone;
      let type = entry.type === "final-reflection" ? "journal" : entry.type;
      const body = (message = "") => html`<form class="form">
            <textarea class="composer__edit" name="content" rows="6" maxlength="6000" required>${entry.content}</textarea>
            <fieldset class="choices"><legend class="field__label">Kind</legend>
                ${TYPES.map((option) => html`<button class="chip ${type === option.type ? "is-on" : ""}" type="button" data-act="type" data-type="${option.type}">${option.label}</button>`)}
            </fieldset>
            <label class="field"><span class="field__label">When</span><input type="datetime-local" name="when" value="${Temporal.instantToTripLocal(entry.occurredAt, zone)}"></label>
            <label class="toggle"><input type="checkbox" name="pinned" ${entry.pinnedToToday ? "checked" : ""}><span>Keep in view on the journey and home</span></label>
            <label class="field"><span class="field__label">Until (optional)</span><input type="date" name="until" value="${entry.importantUntil ?? ""}"></label>
            <p class="form__error" role="alert">${message}</p>
            <div class="sheet__actions">
                <button class="btn btn--quiet btn--danger-text" type="button" data-act="delete">Delete</button>
                <button class="btn btn--primary" type="submit">Save</button>
            </div>
        </form>`;
      openSheet({
        title: "Entry",
        body: body(),
        onSubmit: async (form2, sheet) => {
          try {
            await this.context.deps.remember.updateJournalEntry(entry.id, {
              type,
              content: formValue(form2, "content"),
              occurredAtLocal: formValue(form2, "when"),
              pinnedToToday: formChecked(form2, "pinned"),
              importantUntil: formValue(form2, "until")
            });
            this.context.changed();
            await this.refresh();
            return true;
          } catch (error) {
            sheet.update(body(errorMessage(error)));
            return false;
          }
        },
        onAction: async (action, sheet) => {
          if (action.dataset.act === "type") {
            type = action.dataset.type;
            const text = sheet.element.querySelector("textarea")?.value;
            sheet.update(body());
            const area = sheet.element.querySelector("textarea");
            if (area && text !== void 0) area.value = text;
            return false;
          }
          if (action.dataset.act !== "delete") return false;
          if (!await confirmSheet("Delete this entry?", "It will be removed from the journal.", "Delete", true)) return false;
          await this.context.deps.remember.deleteJournalEntry(entry.id);
          this.context.changed();
          await this.refresh();
          return true;
        }
      });
    }
    async onClick(event) {
      const action = closestAction(event);
      if (!action || action.closest("dialog")) return;
      switch (action.dataset.act) {
        case "type":
          this.type = action.dataset.type;
          haptic(4);
          this.keepTyping(() => this.paint());
          return;
        case "pin":
          this.pin = !this.pin;
          haptic(4);
          this.keepTyping(() => this.paint());
          return;
        case "edit": {
          const entry = this.catalog?.journalEntries.find((candidate) => candidate.id === action.dataset.id);
          if (entry) this.openEntry(entry);
          return;
        }
        case "habit":
          this.context.deps.router.go(Routes.tripSection(this.tripId, "rhythm"));
          return;
        case "goal-done":
        case "check": {
          const done = action.dataset.done !== "1";
          const id = action.dataset.id ?? "";
          haptic();
          anticipate(action);
          try {
            await this.saveInTurn(async () => {
              if (action.dataset.act === "goal-done") await this.context.deps.goalsHabits.setGoalCompleted(id, done);
              else await this.context.deps.travel.setHabitSatisfied(id, this.tripId, this.journey?.today ?? Temporal.dateInTimeZone(/* @__PURE__ */ new Date(), this.trip?.timeZone), done);
            });
            this.context.changed();
            await this.refresh();
          } catch (error) {
            toast(errorMessage(error), void 0, "bad");
            await this.refresh().catch(() => void 0);
          }
          return;
        }
      }
    }
    /** Repaint without losing what is being written in the composer. */
    keepTyping(repaint) {
      const area = this.root?.querySelector('[data-form="entry"] textarea');
      const text = area?.value ?? "";
      repaint();
      const next = this.root?.querySelector('[data-form="entry"] textarea');
      if (next) next.value = text;
    }
  };

  // src/presentation/views/plan-sheets.ts
  var REMINDERS = [
    { value: "", label: "None" },
    { value: 0, label: "At the time" },
    { value: 15, label: "15 min" },
    { value: 30, label: "30 min" },
    { value: 60, label: "1 hour" },
    { value: 120, label: "2 hours" },
    { value: 1440, label: "A day" }
  ];
  function splitLocal(local) {
    const [date = "", time = ""] = local.split("T");
    return { date, time: time.slice(0, 5) };
  }
  async function removeWithUndo(label2, remove, context, done) {
    const sure = await confirmSheet(`Delete ${label2}?`, "This can't be undone, though a snapshot is kept for a while.", "Delete", true);
    if (!sure) return false;
    await remove();
    context.changed();
    await done();
    toast("Deleted");
    return true;
  }
  async function openTaskSheet(context, trip, id, done) {
    const task = await context.deps.tasks.get(id);
    if (!task) return;
    const due = task.dueAt ? splitLocal(Temporal.instantToTripLocal(task.dueAt, trip.timeZone)) : { date: "", time: "" };
    const allDay = due.time === "00:00";
    const body = (message = "") => html`<form class="form">
        <label class="field field--hero"><span class="field__label">To do</span><input name="title" maxlength="180" required value="${task.title}"></label>
        <div class="field-row">
            <label class="field"><span class="field__label">Due</span><input type="date" name="date" value="${due.date}"></label>
            <label class="field"><span class="field__label">Time (optional)</span><input type="time" name="time" value="${allDay ? "" : due.time}"></label>
        </div>
        <label class="toggle"><input type="checkbox" name="important" ${task.priority === "important" ? "checked" : ""}><span>Important</span></label>
        <label class="field"><span class="field__label">Note</span><textarea name="note" rows="3" maxlength="1200" placeholder="Anything to remember">${task.note ?? ""}</textarea></label>
        <p class="form__error" role="alert">${message}</p>
        <div class="sheet__actions">
            <button class="btn btn--quiet btn--danger-text" type="button" data-act="delete">Delete</button>
            <button class="btn btn--primary" type="submit">Save</button>
        </div>
    </form>`;
    openSheet({
      title: "To do",
      body: body(),
      async onSubmit(form2, sheet) {
        const date = formValue(form2, "date");
        const time = formValue(form2, "time");
        try {
          await context.deps.tasks.update(id, {
            title: formValue(form2, "title"),
            priority: formChecked(form2, "important") ? "important" : "normal",
            note: formValue(form2, "note"),
            ...date ? { dueAtLocal: `${date}T${time || "00:00"}` } : {}
          });
          context.changed();
          await done();
          return true;
        } catch (error) {
          sheet.update(body(errorMessage(error)));
          return false;
        }
      },
      onAction: (action) => action.dataset.act === "delete" ? removeWithUndo("this to-do", () => context.deps.tasks.delete(id), context, done) : false
    });
  }
  async function openPrepSheet(context, id, done) {
    const prep = await context.deps.preparation.get(id);
    if (!prep) return;
    const body = (message = "") => html`<form class="form">
        <label class="field field--hero"><span class="field__label">Before you go</span><input name="title" maxlength="180" required value="${prep.title}"></label>
        <p class="form__error" role="alert">${message}</p>
        <div class="sheet__actions">
            <button class="btn btn--quiet btn--danger-text" type="button" data-act="delete">Delete</button>
            <button class="btn btn--primary" type="submit">Save</button>
        </div>
    </form>`;
    openSheet({
      title: "Before you go",
      className: "sheet--compact",
      body: body(),
      async onSubmit(form2, sheet) {
        try {
          await context.deps.preparation.update(id, { title: formValue(form2, "title") });
          context.changed();
          await done();
          return true;
        } catch (error) {
          sheet.update(body(errorMessage(error)));
          return false;
        }
      },
      onAction: (action) => action.dataset.act === "delete" ? removeWithUndo("this", () => context.deps.preparation.delete(id), context, done) : false
    });
  }
  var zones2;
  function zoneOptions() {
    const intl = Intl;
    zones2 ?? (zones2 = intl.supportedValuesOf?.("timeZone") ?? []);
    return zones2;
  }
  async function openEventSheet(context, trip, id, done) {
    const [event, people, documents, moneyCatalog] = await Promise.all([
      context.deps.itinerary.get(id),
      context.deps.people.catalog(),
      context.deps.documents.list(),
      context.deps.money.catalog(trip.id)
    ]);
    if (!event) return;
    const zone = event.timeZone ?? trip.timeZone;
    const when2 = splitLocal(Temporal.instantToTripLocal(event.startsAt, zone));
    let reminder = event.reminderMinutesBefore ?? "";
    const chosenPeople = new Set(event.personIds);
    const chosenExpenses = new Set(event.expenseIds);
    const documentNames = documents.filter((document2) => event.documentIds.includes(document2.id)).map((document2) => document2.title).join(", ");
    const currency = moneyCatalog.settings.currency;
    const body = (message = "") => html`<form class="form plan-form">
        <label class="field field--hero"><span class="field__label">What</span><input name="title" maxlength="180" required value="${event.title}"></label>
        <div class="field-row">
            <label class="field"><span class="field__label">Day</span><input type="date" name="date" required value="${when2.date}"></label>
            <label class="field plan-form__time"><span class="field__label">Time</span><input type="time" name="time" value="${event.allDay ? "" : when2.time}"></label>
        </div>
        <div class="field-row plan-form__span">
            <label class="toggle"><input type="checkbox" name="allDay" ${event.allDay ? "checked" : ""}><span>All day</span></label>
            <label class="field"><span class="field__label">Last day, if longer</span><input type="date" name="until" value="${event.endDate ?? ""}" min="${when2.date}"></label>
        </div>
        <label class="field"><span class="field__label">Where</span><input name="location" maxlength="180" placeholder="Optional" value="${event.location ?? ""}"></label>
        <fieldset class="choices choices--scroll plan-form__remind">
            <legend class="field__label">Remind me</legend>
            ${REMINDERS.map((option) => html`<button class="chip ${option.value === reminder ? "is-on" : ""}" type="button" data-act="reminder" data-value="${option.value}">${option.label}</button>`)}
        </fieldset>
        <label class="field"><span class="field__label">Notes</span><textarea name="notes" rows="3" maxlength="1200" placeholder="Booking number, what to bring…">${event.notes ?? ""}</textarea></label>
        <fieldset class="choices"><legend class="field__label">With</legend>
            ${people.map(({ person: person2 }) => html`<button class="chip ${chosenPeople.has(person2.id) ? "is-on" : ""}" type="button" data-act="person" data-id="${person2.id}">${person2.name}</button>`)}
            <input class="choices__new" name="newPeople" maxlength="300" placeholder="${people.length ? "Someone new" : "Who you'll meet: Ravi, Meera"}" aria-label="Add someone to this plan" autocomplete="off">
        </fieldset>
        <details class="disclosure" data-keep-open ${chosenExpenses.size || documentNames || event.timeZone ? "open" : ""}>
            <summary>Documents, spending, time zone</summary>
            <label class="field"><span class="field__label">Documents</span><input name="documents" maxlength="700" placeholder="Train ticket, hotel booking" value="${documentNames}"></label>
            ${moneyCatalog.expenses.length ? html`<fieldset class="choices"><legend class="field__label">Spending for this</legend>
                ${moneyCatalog.expenses.slice(0, 20).map(({ expense: expense2 }) => html`<button class="chip ${chosenExpenses.has(expense2.id) ? "is-on" : ""}" type="button" data-act="expense" data-id="${expense2.id}">${expense2.note ?? "Expense"} · ${money(expense2.amount, currency)}</button>`)}
            </fieldset>` : ""}
            <label class="field"><span class="field__label">Time zone</span><input name="timeZone" list="time-zones" maxlength="64" autocomplete="off" spellcheck="false" value="${zone}"></label>
            <p class="muted small">The day and time above are read in this zone, so a flight can keep the clock of where it lands.</p>
            <datalist id="time-zones">${zoneOptions().map((name) => html`<option value="${name}"></option>`)}</datalist>
        </details>
        <p class="form__error" role="alert">${message}</p>
        <div class="sheet__actions">
            <button class="btn btn--quiet btn--danger-text" type="button" data-act="delete">Delete</button>
            <button class="btn btn--primary" type="submit">Save</button>
        </div>
    </form>`;
    openSheet({
      title: "Plan",
      body: body(),
      async onSubmit(form2, sheet) {
        try {
          const newNames = formValue(form2, "newPeople").split(/\s*(?:,|&|\band\b)\s*/i).map((name) => name.trim()).filter(Boolean);
          for (const personId of newNames.length ? await context.deps.people.idsFor(newNames) : []) chosenPeople.add(personId);
          await context.deps.itinerary.update(id, {
            title: formValue(form2, "title"),
            // No time given, or "All day": the plan belongs to the whole day.
            allDay: formChecked(form2, "allDay") || !formValue(form2, "time"),
            startsAtLocal: `${formValue(form2, "date")}T${formValue(form2, "time") || "00:00"}`,
            endDate: formValue(form2, "until"),
            timeZone: formValue(form2, "timeZone").trim() || trip.timeZone,
            location: formValue(form2, "location"),
            notes: formValue(form2, "notes"),
            reminderMinutesBefore: reminder === "" ? null : reminder,
            personIds: [...chosenPeople],
            documents: formValue(form2, "documents"),
            expenseIds: [...chosenExpenses]
          });
          context.changed();
          await done();
          return true;
        } catch (error) {
          sheet.update(body(errorMessage(error)));
          return false;
        }
      },
      onAction(action, sheet) {
        const toggle = (set, value) => {
          if (set.has(value)) set.delete(value);
          else set.add(value);
        };
        switch (action.dataset.act) {
          case "reminder":
            reminder = action.dataset.value === "" ? "" : Number(action.dataset.value);
            break;
          case "person":
            toggle(chosenPeople, action.dataset.id);
            break;
          case "expense":
            toggle(chosenExpenses, action.dataset.id);
            break;
          case "delete":
            return removeWithUndo("this plan", () => context.deps.itinerary.delete(id), context, done);
          default:
            return false;
        }
        haptic(4);
        const form2 = sheet.element.querySelector("form");
        const values = form2 ? Object.fromEntries(["title", "date", "time", "location", "notes", "documents", "timeZone"].map((name) => [name, formValue(form2, name)])) : {};
        sheet.update(body());
        const next = sheet.element.querySelector("form");
        if (next) for (const [name, value] of Object.entries(values)) {
          const field = next.elements.namedItem(name);
          if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) field.value = value;
        }
        return false;
      }
    });
  }
  async function openPayableSheet(context, trip, id, done) {
    const catalog = await context.deps.money.catalog(trip.id);
    const entry = catalog.payables.find((candidate) => candidate.payable.id === id);
    if (!entry) return;
    const { payable, category } = entry;
    const currency = catalog.settings.currency;
    const body = (message = "") => html`<form class="form">
        <div class="pay-now">
            ${payable.paid ? html`<p class="pay-now__done">${icon("check", "icon icon--sm")} Paid</p><button class="btn btn--quiet btn--small" type="button" data-act="unpaid">Mark unpaid</button>` : html`<button class="btn btn--primary btn--small" type="button" data-act="paid">Paid</button>
                    ${payable.amount !== void 0 ? html`<button class="btn btn--soft btn--small" type="button" data-act="paid-log">${icon("wallet", "icon icon--sm")} Paid, log ${money(payable.amount, currency)}</button>` : ""}`}
        </div>
        <label class="field field--hero"><span class="field__label">To pay</span><input name="title" maxlength="180" required value="${payable.title}"></label>
        <div class="field-row">
            <label class="field"><span class="field__label">Amount</span><input name="amount" inputmode="decimal" value="${payable.amount ?? ""}" placeholder="${currency}"></label>
            <label class="field"><span class="field__label">Due</span><input type="date" name="due" value="${payable.dueDate ?? ""}"></label>
        </div>
        <label class="field"><span class="field__label">Category</span><input name="category" maxlength="80" list="pay-categories" value="${category?.name ?? ""}" placeholder="Stay, Transport…"></label>
        <datalist id="pay-categories">${catalog.categories.map((option) => html`<option value="${option.name}"></option>`)}</datalist>
        <label class="field"><span class="field__label">Notes</span><textarea name="notes" rows="2" maxlength="1200" placeholder="Account, reference…">${payable.notes ?? ""}</textarea></label>
        <p class="form__error" role="alert">${message}</p>
        <div class="sheet__actions">
            <button class="btn btn--quiet btn--danger-text" type="button" data-act="delete">Delete</button>
            <button class="btn btn--quiet" type="submit">Save</button>
        </div>
    </form>`;
    openSheet({
      title: "Payment",
      body: body(),
      async onSubmit(form2, sheet) {
        const raw = formValue(form2, "amount").replace(/[^\d.]/g, "");
        try {
          await context.deps.money.updatePayable(id, {
            title: formValue(form2, "title"),
            ...raw ? { amount: Number(raw) } : {},
            dueDate: formValue(form2, "due"),
            categoryName: formValue(form2, "category"),
            notes: formValue(form2, "notes")
          });
          context.changed();
          await done();
          return true;
        } catch (error) {
          sheet.update(body(errorMessage(error)));
          return false;
        }
      },
      async onAction(action) {
        try {
          switch (action.dataset.act) {
            case "paid":
              await context.deps.money.setPayablePaid(id, true);
              break;
            case "paid-log":
              await context.deps.money.setPayablePaid(id, true, true);
              break;
            case "unpaid":
              await context.deps.money.setPayablePaid(id, false);
              break;
            case "delete":
              return removeWithUndo("this payment", async () => {
                await context.deps.money.deletePayable(id);
              }, context, done);
            default:
              return false;
          }
          haptic();
          context.changed();
          await done();
          return true;
        } catch (error) {
          toast(errorMessage(error), void 0, "bad");
          return false;
        }
      }
    });
  }

  // src/presentation/screens/people.ts
  var plainMeeting = (person2) => person2.plan.toLocaleLowerCase() === `meet ${person2.name.toLocaleLowerCase()}`;
  var PeopleScreen = class {
    constructor(context, tripId) {
      this.context = context;
      this.tripId = tripId;
      this.root = null;
      this.expected = [];
      this.phase = "before";
    }
    async mount(root) {
      this.root = root;
      root.addEventListener("click", (event) => {
        void this.onClick(event);
      });
      root.addEventListener("submit", (event) => {
        event.preventDefault();
        if (event.target instanceof HTMLFormElement) void this.onSubmit(event.target);
      });
      await this.refresh();
    }
    async refresh() {
      this.trip = await this.context.deps.trips.get(this.tripId);
      if (!this.trip) {
        this.context.setCaptureTarget(void 0);
        if (this.root) morph(this.root, html`<div class="page">${emptyNote("This journey isn't here", "It may have been deleted.")}</div>`);
        return;
      }
      this.context.setCaptureTarget(this.trip);
      const [catalog, journey] = await Promise.all([
        this.context.deps.remember.catalog(this.tripId),
        this.context.deps.journeys.journey(this.tripId)
      ]);
      this.catalog = catalog;
      this.expected = journey?.glance.company.expected ?? [];
      this.phase = journey?.phase ?? "before";
      if (journey) this.context.setCaptureTarget(this.trip, marksFor(journey));
      this.paint();
    }
    paint() {
      if (!this.root || !this.trip || !this.catalog) return;
      const today = Temporal.dateInTimeZone(/* @__PURE__ */ new Date(), this.trip.timeZone);
      const when2 = (instant) => instant ? dayName(Temporal.instantToTripLocal(instant, this.trip?.timeZone).slice(0, 10), today) : "";
      const head = (glyph, title, sub) => html`<header class="chapter__head">
            <span class="chapter__medal" aria-hidden="true">${icon(glyph, "icon icon--sm")}</span>
            <div class="chapter__titles"><h2 class="card__title">${title}</h2><p class="card__sub">${sub}</p></div>
        </header>`;
      const people = this.catalog.encounters;
      const places = this.catalog.places;
      const leadWithExpected = this.phase === "before" || this.expected.some((person2) => person2.isToday);
      const expectedCard = this.expected.length ? html`<section class="card chapter" id="expected" aria-labelledby="expected-title">
                <header class="chapter__head">
                    <span class="chapter__medal" aria-hidden="true">${icon("calendar", "icon icon--sm")}</span>
                    <div class="chapter__titles"><h2 class="card__title" id="expected-title">Expecting to meet</h2><p class="card__sub">From your plans. Each fills in once you've met.</p></div>
                </header>
                <div class="face-grid">${this.expected.map((person2) => this.expectedCard(person2, today))}</div>
            </section>` : "";
      morph(this.root, sectionFrame(this.trip, "People & places", html`Who you'll meet, who you met and where you went. <a class="btn btn--soft btn--small people-everyone" href="${Routes.people}">${icon("pin", "icon icon--sm")} Everyone you've met</a>`, html`
            ${leadWithExpected ? expectedCard : ""}
            <section class="card chapter">
                ${head("pin", "People", people.length ? `${people.length === 1 ? "1 person" : `${people.length} people`} met on this journey` : "A name and a detail is enough")}
                ${people.length ? html`<div class="face-grid">${people.map(({ encounter, person: person2 }) => html`<button class="face-card" type="button" data-act="encounter" data-id="${encounter.id}" data-key="${encounter.id}">
                    <span class="face__avatar face__avatar--large" style="--face:${hueOf(person2.name)}" aria-hidden="true">${person2.name.charAt(0).toLocaleUpperCase()}</span>
                    <strong>${person2.name}</strong>
                    <small>${[encounter.context, encounter.place, when2(encounter.occurredAt)].filter(Boolean).join(" · ")}</small>
                    ${encounter.followUpNote ? html`<em>${icon("arrow", "icon icon--xs")} ${encounter.followUpNote}</em>` : ""}
                </button>`)}</div>` : html`<p class="muted">For example <em>Ana - guide at the fort</em>. Meeting someone again finds the same person.</p>`}
                ${adder("person", "Name - how you met", "Add someone you met")}
            </section>
            <section class="card chapter">
                ${head("home", "Places", places.length ? `${places.length === 1 ? "1 place" : `${places.length} places`} that mattered` : "Cafés, viewpoints, the guesthouse you'd go back to")}
                ${places.length ? html`<ul class="place-list" role="list">${places.map(({ visit, place }) => html`<li data-key="${visit.id}">
                    <button class="place-row" type="button" data-act="visit" data-id="${visit.id}">
                        <span class="place-row__pin" aria-hidden="true">${icon("pin", "icon icon--sm")}</span>
                        <span class="place-row__text"><strong>${place.name}</strong><small>${[visit.context, when2(visit.occurredAt)].filter(Boolean).join(" · ")}</small></span>
                    </button>
                </li>`)}</ul>` : ""}
                ${adder("place", "Place - why it mattered", "Add a place")}
            </section>
            ${leadWithExpected ? "" : expectedCard}
        `));
    }
    /** Someone from your plans, not met yet: the plan's when and where, and one tap to say you've met. */
    expectedCard(person2, today) {
      const date = Temporal.instantToTripLocal(person2.at, person2.timeZone).slice(0, 10);
      const when2 = `${dayName(date, today)}${person2.until ? ` – ${dayName(person2.until, today)}` : ""}${person2.allDay ? "" : ` · ${clock(person2.at, person2.timeZone)}`}`;
      return html`<div class="face-card face-card--expected" data-key="expected-${person2.id}">
            <button class="face-card__open" type="button" data-act="plan" data-id="${person2.planId}">
                <span class="face__avatar face__avatar--large is-expected" style="--face:${hueOf(person2.name)}" aria-hidden="true">${person2.name.charAt(0).toLocaleUpperCase()}</span>
                <strong>${person2.name}</strong>
                <small>${[plainMeeting(person2) ? "" : person2.plan, when2, person2.location ? `at ${person2.location}` : ""].filter(Boolean).join(" · ")}</small>
            </button>
            <button class="chip chip--met" type="button" data-act="met" data-id="${person2.id}" aria-label="Met ${person2.name}">${icon("check", "icon icon--xs")} Met</button>
        </div>`;
    }
    async onSubmit(form2) {
      const text = formValue(form2, "line").trim();
      if (!text) return;
      const { name, detail } = splitDetail(text);
      try {
        const existingPerson = this.catalog?.peopleOptions.find((person2) => person2.name.toLocaleLowerCase() === name.toLocaleLowerCase());
        const existingPlace = this.catalog?.placeOptions.find((place) => place.name.toLocaleLowerCase() === name.toLocaleLowerCase());
        if (form2.dataset.form === "person") {
          await this.context.deps.remember.createEncounter(this.tripId, { ...existingPerson ? { personId: existingPerson.id } : { name }, ...detail ? { context: detail } : {} });
        } else {
          await this.context.deps.remember.createPlaceVisit(this.tripId, { ...existingPlace ? { placeId: existingPlace.id } : { name }, ...detail ? { context: detail } : {} });
        }
        haptic(6);
        this.context.changed();
        await this.refresh();
        this.root?.querySelector(`[data-form="${form2.dataset.form}"] input`)?.focus();
      } catch (error) {
        toast(errorMessage(error), void 0, "bad");
      }
    }
    openEncounter(encounter, person2) {
      const zone = this.trip?.timeZone;
      const body = (message = "") => html`<form class="form">
            <p class="sheet__lead">${person2.phone || person2.email ? [person2.phone, person2.email].filter(Boolean).join(" · ") : "Contact details live in People."}</p>
            <div class="field-row">
                <label class="field"><span class="field__label">When</span><input type="datetime-local" name="when" value="${Temporal.instantToTripLocal(encounter.occurredAt, zone)}"></label>
                <label class="field"><span class="field__label">Where</span><input name="place" maxlength="180" value="${encounter.place ?? ""}"></label>
            </div>
            <label class="field"><span class="field__label">How you met</span><input name="context" maxlength="500" value="${encounter.context ?? ""}"></label>
            <label class="field"><span class="field__label">Notes</span><textarea name="notes" rows="3" maxlength="1500">${encounter.notes ?? ""}</textarea></label>
            <label class="field"><span class="field__label">Follow up</span><input name="followUp" maxlength="500" placeholder="Send the photos" value="${encounter.followUpNote ?? ""}"></label>
            <p class="form__error" role="alert">${message}</p>
            <div class="sheet__actions">
                <button class="btn btn--quiet btn--danger-text" type="button" data-act="delete">Remove</button>
                <a class="btn btn--quiet" href="#/people">Contact details</a>
                <button class="btn btn--primary" type="submit">Save</button>
            </div>
        </form>`;
      openSheet({
        title: person2.name,
        body: body(),
        onSubmit: async (form2, sheet) => {
          try {
            await this.context.deps.remember.updateEncounter(encounter.id, {
              personId: person2.id,
              occurredAtLocal: formValue(form2, "when"),
              place: formValue(form2, "place"),
              context: formValue(form2, "context"),
              notes: formValue(form2, "notes"),
              followUpNote: formValue(form2, "followUp")
            });
            this.context.changed();
            await this.refresh();
            return true;
          } catch (error) {
            sheet.update(body(errorMessage(error)));
            return false;
          }
        },
        onAction: async (action) => {
          if (action.dataset.act !== "delete" || !await confirmSheet(`Remove ${person2.name} from this journey?`, "They stay in your People.", "Remove", true)) return false;
          await this.context.deps.remember.deleteEncounter(encounter.id);
          this.context.changed();
          await this.refresh();
          return true;
        }
      });
    }
    /** Met someone you were expecting: they join the people met here, with the plan's place. */
    async meet(personId) {
      const person2 = this.expected.find((candidate) => candidate.id === personId);
      if (!person2) return;
      try {
        haptic([6, 30, 10]);
        await this.context.deps.remember.createEncounter(this.tripId, {
          personId,
          context: person2.plan,
          ...person2.location ? { place: person2.location } : {}
        });
        this.context.changed();
        await this.refresh();
        toast(`Met ${person2.name}`, void 0, "good");
      } catch (error) {
        toast(errorMessage(error), void 0, "bad");
      }
    }
    openVisit(visit, place) {
      const zone = this.trip?.timeZone;
      const body = (message = "") => html`<form class="form">
            <label class="field"><span class="field__label">When</span><input type="datetime-local" name="when" value="${Temporal.instantToTripLocal(visit.occurredAt, zone)}"></label>
            <label class="field"><span class="field__label">Why it mattered</span><input name="context" maxlength="500" value="${visit.context ?? ""}"></label>
            <label class="field"><span class="field__label">Notes</span><textarea name="notes" rows="3" maxlength="1500">${visit.notes ?? ""}</textarea></label>
            <p class="form__error" role="alert">${message}</p>
            <div class="sheet__actions">
                <button class="btn btn--quiet btn--danger-text" type="button" data-act="delete">Remove</button>
                <button class="btn btn--primary" type="submit">Save</button>
            </div>
        </form>`;
      openSheet({
        title: place.name,
        body: body(),
        onSubmit: async (form2, sheet) => {
          try {
            await this.context.deps.remember.updatePlaceVisit(visit.id, {
              placeId: place.id,
              occurredAtLocal: formValue(form2, "when"),
              context: formValue(form2, "context"),
              notes: formValue(form2, "notes")
            });
            this.context.changed();
            await this.refresh();
            return true;
          } catch (error) {
            sheet.update(body(errorMessage(error)));
            return false;
          }
        },
        onAction: async (action) => {
          if (action.dataset.act !== "delete" || !await confirmSheet(`Remove ${place.name}?`, "It will be removed from this journey.", "Remove", true)) return false;
          await this.context.deps.remember.deletePlaceVisit(visit.id);
          this.context.changed();
          await this.refresh();
          return true;
        }
      });
    }
    onClick(event) {
      const action = closestAction(event);
      if (!action || action.closest("dialog") || !this.catalog) return;
      if (action.dataset.act === "plan" && this.trip) {
        void openEventSheet(this.context, this.trip, action.dataset.id, () => this.refresh());
        return;
      }
      if (action.dataset.act === "met") {
        void this.meet(action.dataset.id);
        return;
      }
      if (action.dataset.act === "encounter") {
        const entry = this.catalog.encounters.find((candidate) => candidate.encounter.id === action.dataset.id);
        if (entry) this.openEncounter(entry.encounter, entry.person);
      }
      if (action.dataset.act === "visit") {
        const entry = this.catalog.places.find((candidate) => candidate.visit.id === action.dataset.id);
        if (entry) this.openVisit(entry.visit, entry.place);
      }
    }
  };

  // src/presentation/screens/rhythm.ts
  var RhythmScreen = class {
    constructor(context, tripId) {
      this.context = context;
      this.tripId = tripId;
      this.root = null;
      this.statuses = [];
      this.today = "";
      /** Quick taps are saved one after another, each as it looked when tapped. */
      this.saveInTurn = inTurn();
    }
    async mount(root) {
      this.root = root;
      root.addEventListener("click", (event) => {
        void this.onClick(event);
      });
      root.addEventListener("submit", (event) => {
        event.preventDefault();
        if (event.target instanceof HTMLFormElement) void this.onSubmit(event.target);
      });
      await this.refresh();
    }
    async refresh() {
      this.trip = await this.context.deps.trips.get(this.tripId);
      if (!this.trip) {
        this.context.setCaptureTarget(void 0);
        if (this.root) morph(this.root, html`<div class="page">${emptyNote("This journey isn't here", "It may have been deleted.")}</div>`);
        return;
      }
      this.context.setCaptureTarget(this.trip);
      const [catalog, travel, journey] = await Promise.all([
        this.context.deps.goalsHabits.catalog(this.tripId),
        this.context.deps.travel.catalog(this.trip),
        this.context.deps.journeys.journey(this.tripId)
      ]);
      this.catalog = catalog;
      this.glance = journey?.glance;
      this.statuses = travel.habits;
      this.today = travel.context.today;
      if (journey) this.context.setCaptureTarget(this.trip, marksFor(journey));
      this.paint();
    }
    paint() {
      if (!this.root || !this.trip || !this.catalog) return;
      const trip = this.trip;
      const active = Temporal.classifyTrip(trip, this.today) === "active";
      const days = this.glance?.days ?? [];
      const head = (glyph, title, sub) => html`<header class="chapter__head">
            <span class="chapter__medal" aria-hidden="true">${icon(glyph, "icon icon--sm")}</span>
            <div class="chapter__titles"><h2 class="card__title">${title}</h2><p class="card__sub">${sub}</p></div>
        </header>`;
      const kept2 = this.statuses.filter((status) => status.satisfied).length;
      morph(this.root, sectionFrame(trip, "Rhythm", "A few habits to keep and goals to reach while you're away.", html`
            <section class="card chapter">
                ${head("sparkle", "Habits", this.statuses.length ? `${kept2} of ${this.statuses.length} kept ${active ? "today" : ""}`.trim() : "End a line with daily or weekly")}
                ${this.statuses.length ? html`<ul class="habit-rows" role="list">${this.statuses.map((status) => habitRow(status, this.glance?.rhythm.habits.find((habit) => habit.status.habit.id === status.habit.id)?.days ?? [], days, active))}</ul>
                    ${active ? "" : html`<p class="muted small">Check-ins open once the journey starts.</p>`}` : html`<p class="muted">For example <em>meditate daily</em>, <em>call home weekly</em>.</p>`}
                ${adder("habit", "Walk 5 km daily", "Add a habit")}
            </section>
            <section class="card chapter">
                ${head("check", "Goals", this.catalog.goals.length ? `${this.catalog.goals.filter((goal) => goal.completed).length} of ${this.catalog.goals.length} reached` : "Something to do or see before you're back")}
                ${this.catalog.goals.length ? html`<ul class="loose__list" role="list">${this.catalog.goals.map((goal) => html`<li class="moment ${goal.completed ? "is-done" : ""}" data-key="${goal.id}">
                    <button class="moment__tick" type="button" data-act="goal-done" data-id="${goal.id}" data-done="${goal.completed ? "1" : "0"}" aria-pressed="${goal.completed ? "true" : "false"}" aria-label="${goal.completed ? "Reopen" : "Done"}: ${goal.title}"><span class="tick" aria-hidden="true">${icon("check", "icon icon--tick")}</span></button>
                    <button class="moment__body" type="button" data-act="goal" data-id="${goal.id}"><span class="moment__title">${goal.title}</span></button>
                </li>`)}</ul>` : ""}
                ${adder("goal", "See the sunrise at the ghat", "Add a goal")}
            </section>
        `));
    }
    async onSubmit(form2) {
      const text = formValue(form2, "line").trim();
      if (!text) return;
      try {
        if (form2.dataset.form === "goal") await this.context.deps.goalsHabits.createGoal(this.tripId, { title: text });
        else await this.context.deps.goalsHabits.createHabit(this.tripId, parseHabit(text));
        haptic(6);
        this.context.changed();
        await this.refresh();
        this.root?.querySelector(`[data-form="${form2.dataset.form}"] input`)?.focus();
      } catch (error) {
        toast(errorMessage(error), void 0, "bad");
      }
    }
    openGoal(id) {
      const goal = this.catalog?.goals.find((candidate) => candidate.id === id);
      if (!goal) return;
      openSheet({
        title: "Goal",
        className: "sheet--compact",
        body: html`<form class="form"><label class="field field--hero"><span class="field__label">Goal</span><input name="title" maxlength="180" required value="${goal.title}"></label>
                <div class="sheet__actions"><button class="btn btn--quiet btn--danger-text" type="button" data-act="delete">Delete</button><button class="btn btn--primary" type="submit">Save</button></div></form>`,
        onSubmit: async (form2) => {
          await this.context.deps.goalsHabits.updateGoal(id, { title: formValue(form2, "title") });
          this.context.changed();
          await this.refresh();
          return true;
        },
        onAction: async (action) => {
          if (action.dataset.act !== "delete" || !await confirmSheet("Delete this goal?", goal.title, "Delete", true)) return false;
          await this.context.deps.goalsHabits.deleteGoal(id);
          this.context.changed();
          await this.refresh();
          return true;
        }
      });
    }
    openHabit(habit) {
      let cadence = habit.cadence;
      const body = () => html`<form class="form"><label class="field field--hero"><span class="field__label">Habit</span><input name="title" maxlength="180" required value="${habit.title}"></label>
            <fieldset class="choices"><legend class="field__label">How often</legend>
                ${CADENCES.map((option) => html`<button class="chip ${cadence === option.cadence ? "is-on" : ""}" type="button" data-act="cadence" data-cadence="${option.cadence}">${option.label}</button>`)}
            </fieldset>
            <div class="sheet__actions"><button class="btn btn--quiet btn--danger-text" type="button" data-act="delete">Delete</button><button class="btn btn--primary" type="submit">Save</button></div></form>`;
      openSheet({
        title: "Habit",
        body: body(),
        onSubmit: async (form2) => {
          await this.context.deps.goalsHabits.updateHabit(habit.id, { title: formValue(form2, "title"), cadence });
          this.context.changed();
          await this.refresh();
          return true;
        },
        onAction: async (action, sheet) => {
          if (action.dataset.act === "cadence") {
            const title = sheet.element.querySelector("input")?.value;
            cadence = action.dataset.cadence;
            sheet.update(body());
            const input = sheet.element.querySelector("input");
            if (input && title !== void 0) input.value = title;
            return false;
          }
          if (action.dataset.act !== "delete" || !await confirmSheet("Delete this habit?", "Its check-ins go with it.", "Delete", true)) return false;
          await this.context.deps.goalsHabits.deleteHabit(habit.id);
          this.context.changed();
          await this.refresh();
          return true;
        }
      });
    }
    async onClick(event) {
      const action = closestAction(event);
      if (!action || action.closest("dialog") || !this.trip) return;
      const id = action.dataset.id ?? "";
      try {
        switch (action.dataset.act) {
          case "goal-done": {
            haptic();
            const done = action.dataset.done !== "1";
            anticipate(action);
            await this.saveInTurn(() => this.context.deps.goalsHabits.setGoalCompleted(id, done));
            break;
          }
          case "check": {
            haptic();
            const done = action.dataset.done !== "1";
            anticipate(action);
            await this.saveInTurn(() => this.context.deps.travel.setHabitSatisfied(id, this.tripId, this.today, done));
            break;
          }
          case "goal":
            this.openGoal(id);
            return;
          case "habit": {
            const habit = this.catalog?.habits.find((candidate) => candidate.id === id);
            if (habit) this.openHabit(habit);
            return;
          }
          default:
            return;
        }
        this.context.changed();
        await this.refresh();
      } catch (error) {
        toast(errorMessage(error), void 0, "bad");
        await this.refresh().catch(() => void 0);
      }
    }
  };

  // src/presentation/screens/inbox.ts
  var DESTINATIONS = [
    { value: "packing", label: "Pack" },
    { value: "task", label: "To do" },
    { value: "preparation", label: "Before you go" },
    { value: "itinerary", label: "Plan" },
    { value: "expense", label: "Spend" },
    { value: "note", label: "Note" },
    { value: "goal", label: "Goal" },
    { value: "habit", label: "Habit" },
    { value: "person", label: "Person" },
    { value: "place", label: "Place" },
    { value: "document", label: "Document" }
  ];
  var InboxScreen = class {
    constructor(context) {
      this.context = context;
      this.root = null;
    }
    async mount(root) {
      this.root = root;
      this.context.setCaptureTarget(void 0);
      root.addEventListener("click", (event) => {
        void this.onClick(event);
      });
      await this.refresh();
    }
    async refresh() {
      this.catalog = await this.context.deps.inbox.catalog();
      this.paint();
    }
    paint() {
      if (!this.root || !this.catalog) return;
      const items = this.catalog.items;
      morph(this.root, html`<div class="page">
            <nav class="topbar"><a class="topbar__back" href="#/">${icon("back")}<span>Home</span></a></nav>
            <header class="page-head">
                <h1 class="page-head__title" tabindex="-1" data-focus-target>Inbox</h1>
                <p class="page-head__lead">Things you noted with no journey to put them in. Move each one where it belongs.</p>
            </header>
            ${items.length === 0 ? emptyNote("Inbox clear", "Nothing waiting.") : html`<ul class="inbox" role="list">${items.map((item) => html`
                <li class="inbox__row" data-key="${item.id}">
                    <p>${item.content}</p>
                    <small>${ago(item.createdAt)}</small>
                    <div class="inbox__actions">
                        <button class="btn btn--soft btn--small" type="button" data-act="sort" data-id="${item.id}">Move to…</button>
                        <button class="icon-btn icon-btn--sm" type="button" data-act="delete" data-id="${item.id}" aria-label="Delete">${icon("trash")}</button>
                    </div>
                </li>`)}</ul>`}
        </div>`);
    }
    /** Send an inbox note where it belongs, with a sensible first guess. The text can be tidied on the way. */
    organize(id, content2) {
      const trips = this.catalog?.trips ?? [];
      let tripId = trips[0]?.id;
      const guess = readIntent(content2, { now: /* @__PURE__ */ new Date(), timeZone: trips[0]?.timeZone ?? Temporal.systemTimeZone() });
      const fromKind = { thing: "packing", task: "task", event: "itinerary", expense: "expense", note: "note" };
      let destination2 = guess?.beforeTrip ? "preparation" : fromKind[guess?.kind ?? "note"] ?? "note";
      let cadence = "flexible";
      let documentTrip;
      const body = (message = "") => html`<form class="form">
            <label class="field"><span class="field__label">Note</span><textarea name="content" rows="2" maxlength="2000" required>${content2}</textarea></label>
            <fieldset class="choices"><legend class="field__label">What is it</legend>
                ${DESTINATIONS.map((option) => html`<button class="chip ${destination2 === option.value ? "is-on" : ""}" type="button" data-act="dest" data-value="${option.value}">${option.label}</button>`)}
            </fieldset>
            ${destination2 === "document" ? html`<fieldset class="choices choices--scroll"><legend class="field__label">Keep it for</legend>
                <button class="chip ${documentTrip ? "" : "is-on"}" type="button" data-act="doc-trip" data-value="">Every journey</button>
                ${trips.map((trip) => html`<button class="chip ${documentTrip === trip.id ? "is-on" : ""}" type="button" data-act="doc-trip" data-value="${trip.id}">${trip.name}</button>`)}
            </fieldset>
            <div class="field-row">
                <label class="field"><span class="field__label">Number</span><input name="reference" maxlength="180" autocomplete="off"></label>
                <label class="field"><span class="field__label">Link</span><input name="url" type="url" maxlength="1000" placeholder="https://"></label>
            </div>` : html`<fieldset class="choices choices--scroll"><legend class="field__label">Journey</legend>
                ${trips.map((trip) => html`<button class="chip ${tripId === trip.id ? "is-on" : ""}" type="button" data-act="trip" data-value="${trip.id}">${trip.name}</button>`)}
            </fieldset>`}
            ${destination2 === "itinerary" ? html`<label class="field"><span class="field__label">When</span><input type="datetime-local" name="when" required value="${guess?.when ?? ""}"></label>` : ""}
            ${destination2 === "expense" ? html`<div class="field-row"><label class="field"><span class="field__label">Amount</span><input name="amount" inputmode="decimal" required value="${guess?.amount ?? ""}"></label>
                <label class="field"><span class="field__label">Category</span><input name="category" maxlength="80" value="${guess?.category ?? ""}"></label></div>` : ""}
            ${destination2 === "habit" ? html`<fieldset class="choices"><legend class="field__label">How often</legend>${["daily", "weekly", "flexible"].map((value) => html`<button class="chip ${cadence === value ? "is-on" : ""}" type="button" data-act="cadence" data-value="${value}">${value === "flexible" ? "When it fits" : value === "daily" ? "Daily" : "Weekly"}</button>`)}</fieldset>` : ""}
            <p class="form__error" role="alert">${message}</p>
            <div class="sheet__actions"><button class="btn btn--primary" type="submit">Move it</button></div>
        </form>`;
      const repaint = (sheet, message = "") => {
        const typed = [...sheet.element.querySelectorAll("input[name], textarea[name]")].map((field) => [field.name, field.value]);
        sheet.update(body(message));
        for (const [name, value] of typed) {
          const field = sheet.element.querySelector(`[name="${name}"]`);
          if (field) field.value = value;
        }
      };
      openSheet({
        title: "Move to…",
        body: body(),
        onAction: (action, sheet) => {
          const value = action.dataset.value ?? "";
          if (action.dataset.act === "dest") destination2 = value;
          else if (action.dataset.act === "trip") tripId = value;
          else if (action.dataset.act === "doc-trip") documentTrip = value ? value : void 0;
          else if (action.dataset.act === "cadence") cadence = value;
          else return false;
          haptic(4);
          repaint(sheet);
          return false;
        },
        onSubmit: async (form2, sheet) => {
          const amount = Number(formValue(form2, "amount").replace(/[^\d.]/g, ""));
          const text = formValue(form2, "content").trim();
          try {
            if (text && text !== content2) await this.context.deps.inbox.update(id, text);
            await this.context.deps.inbox.organize(id, {
              destination: destination2,
              ...destination2 === "document" ? {
                documentKind: guessDocumentKind(text),
                documentScope: documentTrip ? "trip" : "global",
                ...documentTrip ? { tripId: documentTrip } : {},
                documentReference: formValue(form2, "reference"),
                documentUrl: formValue(form2, "url")
              } : tripId ? { tripId } : {},
              ...destination2 === "itinerary" ? { startsAtLocal: formValue(form2, "when") } : {},
              ...destination2 === "expense" && amount ? { amount, categoryName: formValue(form2, "category") } : {},
              ...destination2 === "habit" ? { cadence } : {}
            });
            this.context.changed();
            await this.refresh();
            toast(`Moved to ${this.context.deps.inbox.destinationLabel(destination2)}`, void 0, "good");
            return true;
          } catch (error) {
            repaint(sheet, errorMessage(error));
            return false;
          }
        }
      });
    }
    async onClick(event) {
      const action = closestAction(event);
      const item = this.catalog?.items.find((candidate) => candidate.id === action?.dataset.id);
      if (!action || !item) return;
      try {
        if (action.dataset.act === "delete") {
          await this.context.deps.inbox.delete(item.id);
          toast("Deleted", { label: "Undo", run: async () => {
            await this.context.deps.inbox.capture(item.content);
            await this.refresh();
          } });
          await this.refresh();
        }
        if (action.dataset.act === "sort") this.organize(item.id, item.content);
      } catch (error) {
        toast(errorMessage(error), void 0, "bad");
      }
    }
  };

  // src/presentation/screens/journeys.ts
  var JourneysScreen = class {
    constructor(context) {
      this.context = context;
      this.root = null;
    }
    async mount(root) {
      this.root = root;
      this.context.setCaptureTarget(void 0);
      root.addEventListener("click", (event) => {
        if (closestAction(event)?.dataset.act === "new-trip") openTripEditor(this.context);
      });
      await this.refresh();
    }
    async refresh() {
      this.model = await this.context.deps.journeys.home();
      this.paint();
    }
    paint() {
      if (!this.root || !this.model) return;
      const all = [...this.model.focus ? [{ trip: this.model.focus.trip, status: this.model.focus.temporal, itemCount: this.model.focus.packing.entries.length }] : [], ...this.model.shelf];
      const groups = [
        { label: "Now", entries: all.filter((entry) => entry.status === "active") },
        { label: "Coming up", entries: all.filter((entry) => entry.status === "upcoming").sort((a, b) => a.trip.startDate.localeCompare(b.trip.startDate)) },
        { label: "Remembered", entries: all.filter((entry) => entry.status === "past").sort((a, b) => b.trip.endDate.localeCompare(a.trip.endDate)) }
      ].filter((group) => group.entries.length);
      morph(this.root, html`<div class="page">
            <nav class="topbar"><a class="topbar__back" href="#/">${icon("back")}<span>Home</span></a></nav>
            <header class="page-head">
                <h1 class="page-head__title" tabindex="-1" data-focus-target>Journeys</h1>
            </header>
            ${groups.map((group) => html`<section class="journey-group">
                <h2 class="section-label">${group.label}</h2>
                <div class="journey-grid">${group.entries.map((entry) => html`<a class="postcard postcard--wide" data-key="${entry.trip.id}" href="${Routes.trip(entry.trip.id)}" style="--hue:${tripHue(entry.trip.id)}">
                    <strong class="postcard__name">${entry.trip.name}</strong>
                    <span class="postcard__dates">${dateRange(entry.trip.startDate, entry.trip.endDate)}</span>
                    <span class="postcard__status">${entry.itemCount ? plural2(entry.itemCount, "thing") : "No things yet"}</span>
                </a>`)}</div>
            </section>`)}
            <button class="btn btn--soft btn--wide" type="button" data-act="new-trip">${icon("plus")} New journey</button>
        </div>`);
    }
  };

  // src/presentation/grouping-choice.ts
  var KEY4 = "ayana.grouping";
  function groupingChoice() {
    try {
      return localStorage.getItem(KEY4) !== "off";
    } catch {
      return true;
    }
  }
  function writeGroupingChoice(grouping, automatic) {
    try {
      localStorage.setItem(KEY4, automatic ? "on" : "off");
    } catch {
    }
    grouping.configure({ automatic });
  }
  function applyGroupingChoice(grouping) {
    grouping.configure({ automatic: groupingChoice() });
  }

  // src/presentation/kernel.ts
  var DEFAULT_THEME_PREFERENCE = "system";
  var THEME_STORAGE_KEY = "ayana.theme";
  var PresentationKernel = class {
    constructor() {
      this.mediaQuery = null;
      this.preference = DEFAULT_THEME_PREFERENCE;
      this.handleSystemThemeChange = () => {
        if (this.preference === "system")
          this.applyThemePreference("system");
      };
    }
    start() {
      this.preference = this.readThemePreference();
      this.mediaQuery = window.matchMedia?.("(prefers-color-scheme: dark)") ?? null;
      this.mediaQuery?.addEventListener("change", this.handleSystemThemeChange);
      this.applyThemePreference(this.preference);
    }
    setThemePreference(preference, persist = true) {
      this.preference = this.normalizeThemePreference(preference);
      if (persist)
        this.write(THEME_STORAGE_KEY, this.preference);
      this.applyThemePreference(this.preference);
      this.dispatchChange("themechange", { preference: this.preference, themeId: this.activeThemeId() });
      return this.preference;
    }
    activeThemeId() {
      return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
    }
    themePreference() {
      return this.preference;
    }
    applyThemePreference(preference) {
      const dark = preference === "dark" || preference === "system" && this.systemPrefersDark();
      const theme = dark ? "dark" : "light";
      document.documentElement.dataset.theme = theme;
      document.documentElement.style.colorScheme = dark ? "dark" : "light";
      this.synchronizeMetadata();
    }
    synchronizeMetadata() {
      const color = getComputedStyle(document.documentElement).getPropertyValue("--meta-theme").trim();
      const themeColor = document.querySelector('meta[name="theme-color"]');
      if (themeColor && color)
        themeColor.content = color;
    }
    systemPrefersDark() {
      return this.mediaQuery?.matches ?? window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
    }
    normalizeThemePreference(value) {
      return value === "light" || value === "dark" || value === "system" ? value : DEFAULT_THEME_PREFERENCE;
    }
    readThemePreference() {
      return this.normalizeThemePreference(this.read(THEME_STORAGE_KEY, DEFAULT_THEME_PREFERENCE));
    }
    read(key3, fallback) {
      try {
        return localStorage.getItem(key3) ?? fallback;
      } catch {
        return fallback;
      }
    }
    write(key3, value) {
      try {
        localStorage.setItem(key3, value);
      } catch {
      }
    }
    dispatchChange(type, detail) {
      try {
        window.dispatchEvent(new CustomEvent(`ayana:${type}`, { detail }));
      } catch {
      }
    }
  };
  var kernel = new PresentationKernel();

  // src/presentation/screens/settings.ts
  var SettingsScreen = class {
    constructor(context) {
      this.context = context;
      this.root = null;
      this.snapshots = [];
      this.currency = "INR";
      this.corrections = [];
    }
    async mount(root) {
      this.root = root;
      this.context.setCaptureTarget(void 0);
      root.addEventListener("click", (event) => {
        void this.onClick(event);
      });
      root.addEventListener("change", (event) => {
        void this.onChange(event);
      });
      root.addEventListener("submit", (event) => {
        event.preventDefault();
        if (event.target instanceof HTMLFormElement) void this.saveCurrency(event.target);
      });
      await this.refresh();
    }
    async refresh() {
      const [status, snapshots, currency, storage, corrections] = await Promise.all([
        this.context.deps.safety.status(),
        this.context.deps.safety.list(),
        this.context.deps.settings.getDefaultCurrency(),
        this.context.deps.storage.check().catch(() => ({ databaseOk: false, persistenceStatus: "unsupported" })),
        this.context.deps.corrections.list()
      ]);
      this.corrections = corrections;
      this.storage = storage;
      this.status = status;
      this.snapshots = snapshots;
      this.currency = currency;
      this.paint();
    }
    paint() {
      if (!this.root || !this.status) return;
      const theme = kernel.themePreference();
      const chosen = shortcut();
      const status = this.status;
      morph(this.root, html`<div class="page settings">
            <nav class="topbar"><a class="topbar__back" href="#/">${icon("back")}<span>Home</span></a></nav>
            <header class="page-head"><h1 class="page-head__title" tabindex="-1" data-focus-target>Settings</h1></header>

            <a class="card card--link guide-link" href="#/guide">
                <span class="chapter__medal" aria-hidden="true">${icon("help", "icon icon--sm")}</span>
                <span><strong>How Ayana works</strong><small>Every part, every gesture, with examples to try</small></span>
                ${icon("arrow", "icon icon--sm")}
            </a>

            <section class="card">
                <h2 class="card__title">Look</h2>
                <div class="segmented segmented--full" role="radiogroup" aria-label="Theme">
                    ${["system", "light", "dark"].map((value) => html`<button class="segmented__item ${theme === value ? "is-on" : ""}" type="button" role="radio" aria-checked="${theme === value ? "true" : "false"}" data-act="theme" data-theme="${value}">${value === "system" ? "Automatic" : value === "light" ? "Light" : "Dark"}</button>`)}
                </div>
            </section>

            <section class="card" aria-labelledby="shortcut-title">
                <h2 class="card__title" id="shortcut-title">Shortcut in the bar</h2>
                <p class="card__sub">The part you tend most, one tap away. It opens the journey in focus at the moment that fits.</p>
                <div class="shortcut-options" role="radiogroup" aria-labelledby="shortcut-title">
                    ${SHORTCUTS.map((option) => html`<button class="option ${chosen === option.choice ? "is-on" : ""}" type="button" role="radio" aria-checked="${chosen === option.choice ? "true" : "false"}" data-act="shortcut" data-choice="${option.choice}">
                        ${icon(option.icon)}<span><strong>${option.label}</strong><small>${option.hint}</small></span>
                    </button>`)}
                </div>
            </section>

            <section class="card" aria-labelledby="reader-title">
                <h2 class="card__title" id="reader-title">Reading the + bar</h2>
                <p class="card__sub">Which engine understands what you write. The first, rule-based reader stays for a while, and will be retired.</p>
                <div class="shortcut-options" role="radiogroup" aria-labelledby="reader-title">
                    ${READER_CHOICES.map((option) => {
        const ready = Boolean(READER_ENGINES[option.name]);
        const on = readerChoice() === option.name && ready;
        return html`<button class="option ${on ? "is-on" : ""}" type="button" role="radio" aria-checked="${on ? "true" : "false"}" data-act="reader" data-engine="${option.name}" ${ready ? "" : "disabled"}>
                            ${icon(option.name === "rules" ? "edit" : "sparkle")}<span><strong>${option.label}</strong><small>${ready ? option.hint : "Being built"}</small></span>
                        </button>`;
      })}
                </div>
            </section>

            ${this.learningCard()}

            <section class="card" aria-labelledby="grouping-title">
                <h2 class="card__title" id="grouping-title">Grouping things</h2>
                <p class="card__sub">Where a new thing goes when you don't name a group. A heading you write ("Clothes: …") always wins, and you can move anything.</p>
                <div class="shortcut-options" role="radiogroup" aria-labelledby="grouping-title">
                    ${[{ on: true, label: "Group them for me", hint: "Into the group it fits, yours first; one it isn't sure of shows a ?", glyph: "sparkle" }, { on: false, label: "I'll group them myself", hint: "Into the group you name, or Miscellaneous", glyph: "edit" }].map((option) => {
        const chosen2 = groupingChoice() === option.on;
        return html`<button class="option ${chosen2 ? "is-on" : ""}" type="button" role="radio" aria-checked="${chosen2 ? "true" : "false"}" data-act="grouping" data-on="${option.on ? "yes" : "no"}">
                            ${icon(option.glyph)}<span><strong>${option.label}</strong><small>${option.hint}</small></span>
                        </button>`;
      })}
                </div>
            </section>

            <section class="card">
                <h2 class="card__title">Money</h2>
                <form class="form form--inline" data-currency-form>
                    <label class="field"><span class="field__label">Currency for new journeys</span><input name="currency" maxlength="3" value="${this.currency}" autocapitalize="characters"></label>
                    <button class="btn btn--quiet" type="submit">Save</button>
                </form>
            </section>

            <section class="card safety ${status.suggestExport ? "is-attention" : ""}">
                <h2 class="card__title">${icon("shield")} Keeping your data safe</h2>
                <p class="card__sub">Everything lives only in this browser. Ayana quietly keeps ${plural2(this.snapshots.length, "snapshot")} here${status.lastCheckpointAt ? `, the latest ${ago(status.lastCheckpointAt)}` : ""}.
                ${status.lastExportedAt ? ` Last file backup ${ago(status.lastExportedAt)}.` : " You haven't saved a backup file yet."}</p>
                ${this.storage ? html`<p class="storage-line ${this.storage.databaseOk ? "" : "is-bad"}">${this.storage.databaseOk ? this.storage.persistenceStatus === "granted" ? "This browser has promised to keep it, even when space runs low." : "This browser may clear it if space runs low, so a backup file matters." : "This browser couldn't read or write its storage just now. Save a backup file if you can."}</p>` : ""}
                ${status.suggestExport ? html`<p class="notice">Save a backup file somewhere safe (a cloud drive or email to yourself), so clearing this browser can't erase your journeys.</p>` : ""}
                <div class="card__actions">
                    <button class="btn btn--primary" type="button" data-act="export">${icon("download")} Save backup file</button>
                    <label class="btn btn--quiet">${icon("upload")} Restore from file<input class="visually-hidden" type="file" accept="application/json,.json" data-restore-file></label>
                </div>
                <p class="muted small">A backup file also moves Ayana to another browser or device: save it here, restore it there.</p>
                ${this.snapshots.length ? html`<details class="fold">
                    <summary>Snapshots <span class="fold__count">${this.snapshots.length}</span></summary>
                    <ul class="snapshots" role="list">${this.snapshots.map((snapshot) => html`<li data-key="${snapshot.id}">
                        <span><strong>${ago(snapshot.createdAt)}</strong><small>${plural2(snapshot.tripCount, "journey")} · ${plural2(snapshot.recordCount, "record")}</small></span>
                        <button class="btn btn--quiet btn--small" type="button" data-act="restore-snapshot" data-id="${snapshot.id}">Restore</button>
                    </li>`)}</ul>
                </details>` : ""}
            </section>

            <nav class="card card--list" aria-label="Libraries">
                <a class="list-link" href="#/things">${icon("bag")}<span>Your things</span>${icon("arrow", "icon icon--sm")}</a>
                <a class="list-link" href="#/people">${icon("pin")}<span>People</span>${icon("arrow", "icon icon--sm")}</a>
                <a class="list-link" href="#/documents">${icon("passport")}<span>Documents</span>${icon("arrow", "icon icon--sm")}</a>
                <a class="list-link" href="#/inbox">${icon("inbox")}<span>Inbox</span>${icon("arrow", "icon icon--sm")}</a>
                <a class="list-link" href="#/journeys">${icon("route")}<span>All journeys</span>${icon("arrow", "icon icon--sm")}</a>
            </nav>

            <p class="colophon">Ayana · local-first, on this device</p>
        </div>`);
    }
    async saveCurrency(form2) {
      try {
        this.currency = await this.context.deps.settings.setDefaultCurrency(formValue(form2, "currency"));
        toast(`New journeys will use ${this.currency}`, void 0, "good");
        this.paint();
      } catch (error) {
        toast(errorMessage(error), void 0, "bad");
      }
    }
    async onChange(event) {
      const input = event.target;
      if (!(input instanceof HTMLInputElement) || !input.hasAttribute("data-restore-file") || !input.files?.[0]) return;
      const file = input.files[0];
      input.value = "";
      try {
        const text = await file.text();
        const inspected = this.context.deps.backup.inspectBackup(text);
        const sure = await confirmSheet(
          "Replace everything here?",
          `This backup holds ${plural2(inspected.tripCount, "journey")} and ${plural2(inspected.recordCount, "record")}. It will replace what's in this browser. A snapshot of the current data is kept first, so you can go back.`,
          "Restore",
          true
        );
        if (!sure) return;
        await this.context.deps.safety.capture();
        await this.context.deps.backup.restoreBackup(text);
        kernel.setThemePreference(inspected.themePreference);
        toast("Restored", void 0, "good");
        await this.refresh();
      } catch (error) {
        toast(errorMessage(error), void 0, "bad");
      }
    }
    /**
     * Learning from your corrections: whether it is on; what it has learned, in the bar's own words
     * (the kinds you meant where it guessed another, and how often); the lines it remembers, each
     * to let go; and Forget, with Undo.
     */
    learningCard() {
      const on = learningChoice();
      const corrections = this.corrections;
      const word = (kind) => isKind(kind) ? KIND_WORDS[kind].label : kind;
      const pairs = /* @__PURE__ */ new Map();
      for (const { guessed, kind } of corrections) {
        const key3 = `${guessed}>${kind}`;
        pairs.set(key3, { guessed, kind, count: (pairs.get(key3)?.count ?? 0) + 1 });
      }
      const learned = [...pairs.values()].sort((a, b) => b.count - a.count).slice(0, 4);
      const recent2 = [...corrections].reverse().slice(0, 8);
      return html`<section class="card" aria-labelledby="learning-title">
            <h2 class="card__title" id="learning-title">Learning from your corrections</h2>
            <p class="card__sub">When you keep a line as another kind than the bar guessed, the next line like it reads as you kept it, and the bar's guess is offered beside it. Kept on this device and in your backups; never sent anywhere.</p>
            <div class="shortcut-options" role="radiogroup" aria-labelledby="learning-title">
                ${[{ value: true, label: "Learn from my corrections", hint: "A line you corrected reads as you kept it next time", glyph: "sparkle" }, { value: false, label: "Don't learn", hint: "Every line is read the same for everyone", glyph: "edit" }].map((option) => html`<button class="option ${on === option.value ? "is-on" : ""}" type="button" role="radio" aria-checked="${on === option.value ? "true" : "false"}" data-act="learning" data-on="${option.value ? "yes" : "no"}">
                    ${icon(option.glyph)}<span><strong>${option.label}</strong><small>${option.hint}</small></span>
                </button>`)}
            </div>
            ${corrections.length ? html`<div class="learned" data-learned>
                <p class="learned__sum">${on ? "" : "Kept, but not used while learning is off. "}From ${plural2(corrections.length, "correction")}: ${learned.map((pair, index) => html`${index ? ", " : ""}you meant <strong>${word(pair.kind)}</strong> where it guessed ${word(pair.guessed)} ${pair.count === 1 ? "once" : `${pair.count} times`}`)}.</p>
                <ul class="learned__list">${recent2.map((correction) => html`<li class="learned__line">
                    <span class="learned__text">${correction.text}</span><span class="learned__kind">${word(correction.kind)}</span>
                    <button class="icon-btn icon-btn--sm" type="button" data-act="unlearn" data-id="${correction.id}" aria-label="Forget this one">${icon("close", "icon icon--xs")}</button>
                </li>`)}</ul>
                <button class="btn btn--soft btn--small" type="button" data-act="forget">Forget what it learned</button>
            </div>` : on ? html`<p class="learned__sum">Nothing yet: choose another kind in the bar, or its other reading, and save.</p>` : ""}
        </section>`;
    }
    async onClick(event) {
      const action = closestAction(event);
      if (!action) return;
      const deps = this.context.deps;
      try {
        switch (action.dataset.act) {
          case "reader":
            haptic(4);
            writeReaderChoice(action.dataset.engine === "lattice" ? "lattice" : "rules");
            this.paint();
            return;
          case "learning":
            haptic(4);
            writeLearningChoice(action.dataset.on === "yes");
            this.paint();
            return;
          case "unlearn": {
            const removed = await deps.corrections.remove(action.dataset.id);
            await this.refresh();
            if (removed) toast(`Forgot “${removed.text}”`, { label: "Undo", run: () => void deps.corrections.restore([removed]).then(() => this.refresh()) });
            return;
          }
          case "forget": {
            const removed = await deps.corrections.forget();
            await this.refresh();
            if (removed.length) toast(`Forgot ${plural2(removed.length, "correction")}`, { label: "Undo", run: () => void deps.corrections.restore(removed).then(() => this.refresh()) });
            return;
          }
          case "grouping":
            haptic(4);
            writeGroupingChoice(this.context.deps.grouping, action.dataset.on === "yes");
            this.paint();
            return;
          case "shortcut":
            haptic(4);
            writeShortcut(action.dataset.choice);
            this.paint();
            return;
          case "theme":
            kernel.setThemePreference(action.dataset.theme);
            this.paint();
            return;
          case "export": {
            const backup = await deps.backup.exportBackup(kernel.themePreference());
            await deps.backupDestination.write({
              filename: `ayana-backup-${backup.exportedAt.slice(0, 10)}.json`,
              mediaType: "application/json",
              content: deps.backup.encodeBackup(backup)
            });
            await deps.safety.markExported();
            toast("Backup saved to your downloads", void 0, "good");
            await this.refresh();
            return;
          }
          case "restore-snapshot": {
            const snapshot = this.snapshots.find((candidate) => candidate.id === action.dataset.id);
            if (!snapshot) return;
            const sure = await confirmSheet("Go back to this snapshot?", `Your data will return to how it was ${ago(snapshot.createdAt)}. Today's state is kept as a snapshot too.`, "Go back", true);
            if (!sure) return;
            await deps.safety.restore(snapshot.id);
            toast("Restored", void 0, "good");
            await this.refresh();
            return;
          }
        }
      } catch (error) {
        toast(errorMessage(error), void 0, "bad");
      }
    }
  };

  // src/presentation/screens/guide.ts
  var FOCUS_GUIDE_KEY = "ayana.focus-guide";
  var PARTS = [
    {
      id: "home",
      icon: "home",
      title: "Home & journeys",
      lead: "Home shows the journey that matters now, under a sky that follows its clock.",
      points: [
        html`Each tile is one part of the journey; tap it to open the journey right there.`,
        html`On a journey, the row under the sky jumps to any part. The parts always keep the same order (days, people and places, money, things, rhythm, journal), and one card leads when it matters most: things before you go and on the last day, the journal once home.`,
        html`Other journeys wait on the shelf. Ones happening at the same time come first, with their day and what's next.`,
        html`The button at the right of the bar is your <strong>shortcut</strong>: Things, People & places, or Journal & rhythm. <strong>Hold it</strong> and the three rise above it: slide onto one and let go to switch, or let go and tap one. Settings has the same choice. It opens the journey in focus at the moment that fits; its thin ring shows how far things or today's habits have come, and a dot means someone is expected today.`
      ]
    },
    {
      id: "capture",
      icon: "plus",
      title: "The + bar",
      lead: "Type a few words, the way you'd say them. Ayana shows what it understood before saving.",
      points: [
        html`Tap the guess to call it something else (a to-do instead of a plan), or the journey's name to send it to another journey. With <strong>Learn from my corrections</strong> on in Settings, the next line like it reads as you kept it.`,
        html`The <strong>+</strong> opens the bar; while it's open it turns into <strong>×</strong>, which clears what you wrote and closes it.`,
        html`It knows people too: <em>met Ana at the café</em> is someone met; <em>meet Ravi friday 5pm</em> is someone to meet, a plan with them in it; <em>Ravi 98200 45123</em> keeps Ravi's number in People. <em>hope to…</em> is an intention for the journey; <em>… daily</em> is a habit.`,
        html`A whole line becomes a group: a heading, a colon or dash, then things with commas. Or just dump things in a line, commas or not: each goes where it fits, your own groups first. The hint shows where, with a <strong>?</strong> where it isn't sure; <strong>Check guesses</strong> and <strong>Sort unsorted</strong> on the list tidy up later. Switch it off in Settings to group everything yourself.`,
        html`Write times and days loosely: <em>dinner at 8</em>, <em>lunch at noon</em>, <em>in 2 days</em>, <em>the 12th</em>, <em>next week</em>, <em>spent 450 on taxi yesterday</em>. A small slip like <em>fridya</em> is fine. When a line could mean two things, like <em>dinner 8</em> (eight o'clock or eight spent) or <em>next friday</em> said early in the week (this Friday or the one after), the other reading waits under the guess, one tap away.`,
        html`Ask it, too: <em>how much did I spend on food</em>, <em>what's tomorrow</em>, <em>what's left to pack</em>, <em>what do I still owe</em>, <em>who am I meeting</em>. The answer shows in the bar and nothing is saved; Enter opens the part it came from. Add <em>in Goa</em> to ask about another journey. <em>open</em>, <em>go to</em> or <em>show</em> takes you somewhere: <em>open Goa</em>, <em>open money</em>, <em>go to settings</em>. Only a line that begins like a question or a jump is one; anything else is kept, and the kinds beneath turn any line, a question too, into a note, a plan or anything else.`,
        html`It makes more than lines on a journey: <em>new journey Goa 12-18 oct</em> starts a journey; <em>passport Z1234567 expires 2031</em> keeps a document; <em>did yoga</em> or <em>stretched</em> ticks a habit you keep; <em>visited the fort</em> remembers a place; <em>budget 20k</em> sets the budget; <em>…, remind me 30 min before</em> puts a reminder on a plan. Each needs its words; otherwise a line means what it always did, and the new kind is offered beneath it.`,
        html`It changes what's already there, too: <em>packed charger</em>, <em>taxi was 500</em>, <em>paid the homestay</em>, <em>met Ravi</em>, <em>done: call the bank</em>, <em>move dinner to 9pm</em>, <em>make socks 4</em>, <em>remove sunscreen</em>. It shows which one and what will change before anything happens; if several match, tap the one you mean; Undo follows every change. If nothing of yours matches, the line is read as it always was.`,
        html`With no journey open, things go to <strong>Your things</strong> and anything else waits in the <strong>Inbox</strong>, to be moved later.`
      ],
      tries: ["charger", "3 t-shirts", "Toiletries: toothbrush, paste, razor?", "buy sunscreen", "dinner 8pm tomorrow", "call the bank friday", "before I go: water the plants", "₹450 taxi", "spent 300 on lunch yesterday", "dinner tmrw at 8", "pay homestay 3200 by friday", "bought a scarf", "meet Ravi at the station friday 5pm", "met Ana at the café", "hope to see the sunrise from the hill", "stretch daily", "note: the sunset from the fort is worth the climb", "how much did I spend on food", "what's tomorrow", "what's left to pack", "new journey Goa 12-18 oct", "passport Z1234567 expires 2031", "visited the fort", "budget 20k", "dinner 8pm tomorrow, remind me 30 min before", "taxi was 500", "move dinner to 9pm"]
    },
    {
      id: "days",
      icon: "calendar",
      title: "Days",
      lead: "Plans, to-dos and payments, laid on the days they fall.",
      points: [
        html`The ribbon shows the days ahead, a dot for each thing on them. Tap a day to see it as a line in time; today marks <em>now</em>.`,
        html`Tick on the line to mark something done. Tap its name to add a reminder, where, who's with you, documents, what it cost, or its own time zone.`,
        html`A plan written without a time belongs to the whole day. One that lasts longer, <em>staying with Meera sat to mon</em>, <em>hostel friday for 3 nights</em>, sits on each of its days (<em>2 of 3</em>).`,
        html`<em>Overdue</em>, <em>Before you go</em> and <em>Anytime</em> gather what has no set time.`,
        html`On the last day, <em>Before you leave</em> lists what's still open: things to pack for home, money to pay, to-dos.`
      ],
      tries: ["coracle ride tomorrow 9am", "picnic by the river saturday", "hostel in Porto friday for 3 nights", "remember to book the ferry friday", "before we leave: lock the cycle"]
    },
    {
      id: "company",
      icon: "pin",
      title: "People & places",
      lead: "Who you'll meet, who you met and where you went, so they're easy to find again.",
      points: [
        html`Write a name and how you met: <em>Ana - guide at the fort</em>. Meeting someone again finds the same person.`,
        html`Someone you're going to meet belongs in a plan: <em>meet Ravi friday 5pm</em>, or add them in a plan's <em>With</em>. They show as a dashed face until you meet them, then fill in: tap <em>Met</em>, or tick the plan and everyone in it is met, at its place. Untick the plan and they're expected again, unless you've written about meeting them.`,
        html`<em>Everyone you've met</em>, across journeys, is one tap away on the People page.`,
        html`Contact details live in <strong>People</strong> (Settings), across journeys. <strong>Documents</strong> keeps passport and booking numbers, and plans can link to them.`
      ]
    },
    {
      id: "money",
      icon: "wallet",
      title: "Money",
      lead: "What's spent, where it went, and what's still to pay.",
      points: [
        html`The card shows the total, a bar by category, and a column for each day.`,
        html`Its arrow opens everything: a budget, the currency, a budget for a category (<em>Food 3000</em>), a line to add spending, and payments still to make.`,
        html`Tap any entry to change it. <em>Paid, log ₹…</em> marks a payment paid and records it as spending too.`
      ],
      tries: ["₹120 chai and pakoras", "dinner €32.50", "pay the guide 800"]
    },
    {
      id: "things",
      icon: "bag",
      title: "Things",
      lead: "Everything you carry, from packing to unpacking. One list follows the whole round trip.",
      points: [
        html`<strong>Four moments.</strong> Pack (is it in the bag?), Away (did it leave with me?), Return (is it packed for home?), Home (did it make it back?). The journey's dates choose the moment that fits today; the small dot marks it, and you can look at any other.`,
        html`<strong>The one-by-one check</strong> goes through every thing, yes or no, with undo. It changes with the moment: <em>Pack one by one</em>, <em>Leaving? Check all</em> (use it whenever you leave a place), <em>Pack for home</em>, <em>Unpack</em>.`,
        html`<strong>Set off</strong> moves everything packed to “with you” in one tap.`,
        html`<strong>Write</strong> shows the whole list as text, a line per group, like a note. Edit freely; before saving it tells you what will be added, changed or taken off.`,
        html`On the journey, the card shows each group as a compartment filling as you pack. Tap one to open that group.`,
        html`With Things as your shortcut, the <strong>bag</strong> at the bottom opens this journey's things at the moment that fits now; its thin ring shows how far along you are. <strong>Your things</strong> (in Settings, or “Pick from your things” while packing) is the list you keep across journeys. Star what always comes and every new journey starts with it; or start a journey as a copy of an earlier one.`
      ],
      gestures: [
        ["Tap a thing", "Tick it for this moment. Tap again to undo."],
        ["Tap a group's ring", "Tick the whole group."],
        ["Hold a thing", "Its details: how many, still to get, not sure yet, bought here, bag, where it is now, its status."],
        ["Hold, then drag", "Carry it into another group."],
        ["Hold a group's name", "Rename it (use another group's name to merge them)."]
      ],
      mouseGestures: [
        ["Click a thing", "Tick it for this moment. Click again to undo."],
        ["Click a group's ring", "Tick the whole group."],
        ["Right-click a thing", "Its details: how many, still to get, not sure yet, bought here, bag, where it is now, its status."],
        ["Drag a thing", "Carry it into another group."],
        ["Right-click or double-click a group's name", "Rename it (use another group's name to merge them)."]
      ],
      tries: ["Snacks: 4 granola bars, dates?", "adapter (to buy)", "trimmer charger?"]
    },
    {
      id: "rhythm",
      icon: "sparkle",
      title: "Rhythm",
      lead: "Intentions to reach and habits to keep while you're away.",
      points: [
        html`End a line with <em>daily</em> or <em>weekly</em> and it's a habit; anything else is an intention. An intention remembers the day you reached it.`,
        html`Tick today's habits; the dots show every day so far. Tick an intention when you reach it.`
      ]
    },
    {
      id: "journal",
      icon: "note",
      title: "Journal",
      lead: "What happened, what you decided, what stayed with you, with the rhythm you keep woven in.",
      points: [
        html`Write a line right on the journey's card. The full journal (its arrow) keeps entries by day.`,
        html`It follows the journey: before you leave it asks what you hope for; while away, today's habits come first, one tap each, with today's words; once home, your reflection and the journey in rhythm, each intention with the day you reached it.`,
        html`<em>Keep in view</em> pins an entry to the top of the journey and home, until a date you choose.`,
        html`Once the journey is over, a closing reflection asks what it was, in a few lines.`
      ]
    },
    {
      id: "keys",
      icon: "edit",
      title: "Mouse & keyboard",
      desktopOnly: true,
      lead: "On a computer, everything a finger does has a click, a right-click or a key.",
      points: [
        html`<kbd>/</kbd> jumps to the <strong>+</strong> bar from anywhere; <kbd>Esc</kbd> clears it, or closes a sheet.`,
        html`Right-click a thing for its details, or focus it and press <kbd>Shift</kbd> + <kbd>Enter</kbd>. Right-click a plan to open it.`,
        html`<kbd>←</kbd> <kbd>→</kbd> walk the days, the parts under the sky and Home's tiles. In the one-by-one check, <kbd>→</kbd> is yes and <kbd>←</kbd> is not yet.`,
        html`Right-click the shortcut at the right of the bar to switch it, or focus it and press <kbd>↑</kbd>.`,
        html`A mouse wheel scrolls the rows that scroll sideways.`
      ]
    },
    {
      id: "safety",
      icon: "shield",
      title: "Keeping it safe",
      lead: "Everything stays in this browser, on this device. Nothing is uploaded.",
      points: [
        html`Ayana keeps quiet snapshots as you go; you can go back to one in Settings.`,
        html`Save a backup file now and then (to a cloud drive, or email it to yourself). Settings reminds you when it's been a while.`,
        html`A backup file also moves Ayana to another browser or device: save it here, restore it there.`
      ]
    }
  ];
  var GuideScreen = class {
    constructor(context) {
      this.context = context;
      this.root = null;
    }
    async mount(root) {
      this.root = root;
      root.addEventListener("click", (event) => {
        const action = closestAction(event);
        if (!action) return;
        if (action.dataset.act === "try" && action.dataset.text) {
          haptic(4);
          this.context.prefillCapture(action.dataset.text);
        }
        if (action.dataset.act === "guide-part") {
          this.root?.querySelector(`#guide-${action.dataset.part ?? ""}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });
      try {
        this.openAt = sessionStorage.getItem(FOCUS_GUIDE_KEY) ?? void 0;
        sessionStorage.removeItem(FOCUS_GUIDE_KEY);
      } catch {
        this.openAt = void 0;
      }
      await this.refresh();
    }
    settled() {
      if (this.openAt) this.root?.querySelector(`#guide-${this.openAt}`)?.scrollIntoView({ block: "start" });
      this.openAt = void 0;
    }
    async refresh() {
      this.trip = (await this.context.deps.journeys.home()).focus?.trip;
      this.context.setCaptureTarget(this.trip);
      this.paint();
    }
    paint() {
      if (!this.root) return;
      const trip = this.trip;
      const parts2 = PARTS.filter((part) => !part.desktopOnly || mouseFirst());
      morph(this.root, html`<div class="page guide" ${trip ? html`style="--hue:${tripHue(trip.id)}"` : ""}>
            <nav class="topbar"><a class="topbar__back" href="#/">${icon("back")}<span>Home</span></a></nav>
            <header class="page-head">
                <p class="page-head__eyebrow">Guide</p>
                <h1 class="page-head__title" tabindex="-1" data-focus-target>How Ayana works</h1>
                <p class="page-head__lead">Everything a journey needs, in one calm place. ${trip ? html`Tap any example to put it in the <strong>+</strong> bar for <strong>${trip.name}</strong>, then press enter.` : "Plan a journey, then come back and tap any example to try it."}</p>
            </header>
            <section class="card guide__habits" aria-label="Three habits">
                <ol role="list">
                    <li><span>1</span><p><strong>Type into +.</strong> A few words are enough; it works out what you mean.</p></li>
                    <li><span>2</span><p>${mouseFirst() ? html`<strong>Click to tick. Right-click for more.</strong> Right-clicking a thing opens it; drag it to move it.` : html`<strong>Tap to tick. Hold for more.</strong> Holding a thing opens it; hold and drag to move it.`}</p></li>
                    <li><span>3</span><p><strong>Every part opens with its arrow.</strong> The card is the glance; the arrow is everything.</p></li>
                </ol>
            </section>
            <nav class="chapters" aria-label="Parts of the guide">
                ${parts2.map((part) => html`<button class="chapters__item" type="button" data-act="guide-part" data-part="${part.id}">${icon(part.icon, "icon icon--sm")}<span>${part.title}</span></button>`)}
            </nav>
            ${parts2.map((part) => this.part(part))}
        </div>`);
    }
    part(part) {
      const gestures = mouseFirst() ? part.mouseGestures ?? part.gestures : part.gestures;
      return html`<section class="card chapter guide__part" id="guide-${part.id}" aria-labelledby="guide-${part.id}-title">
            <header class="chapter__head">
                <span class="chapter__medal" aria-hidden="true">${icon(part.icon, "icon icon--sm")}</span>
                <div class="chapter__titles">
                    <h2 class="card__title" id="guide-${part.id}-title">${part.title}</h2>
                    <p class="card__sub">${part.lead}</p>
                </div>
            </header>
            <ul class="guide__points" role="list">${part.points.map((point) => html`<li>${point}</li>`)}</ul>
            ${gestures ? html`<dl class="guide__gestures">${gestures.map(([gesture, meaning]) => html`<div><dt>${gesture}</dt><dd>${meaning}</dd></div>`)}</dl>` : ""}
            ${part.tries?.length ? html`<div class="guide__tries"><p class="guide__try-label">Try</p>
                ${part.tries.map((text) => html`<button class="chip chip--try" type="button" data-act="try" data-text="${text}">${text}</button>`)}
            </div>` : ""}
        </section>`;
    }
  };

  // src/presentation/screens/things.ts
  var ThingsScreen = class {
    constructor(context) {
      this.context = context;
      this.root = null;
      this.entries = [];
      this.filter = "";
    }
    async mount(root) {
      this.root = root;
      this.context.setCaptureTarget(void 0);
      root.addEventListener("click", (event) => {
        void this.onClick(event);
      });
      root.addEventListener("input", (event) => {
        if (event.target instanceof HTMLInputElement && event.target.name === "filter") {
          this.filter = event.target.value;
          this.paint();
        }
      });
      root.addEventListener("submit", (event) => {
        event.preventDefault();
        if (event.target instanceof HTMLFormElement) void this.add(event.target);
      });
      await this.refresh();
    }
    async refresh() {
      this.entries = await this.context.deps.library.catalog();
      this.paint();
    }
    paint() {
      if (!this.root) return;
      const essentials = this.entries.filter((entry) => entry.item.essential).length;
      const key3 = this.filter.trim().toLocaleLowerCase();
      const visible = key3 ? this.entries.filter((entry) => entry.item.name.toLocaleLowerCase().includes(key3)) : this.entries;
      const categories = ItemCategories.list(visible.map((entry) => entry.item)).map((category) => ({ category, entries: visible.filter((entry) => ItemCategories.value(entry.item) === category) })).filter((group) => group.entries.length);
      morph(this.root, html`
            <div class="page things-page">
                <header class="page-head">
                    <p class="page-head__eyebrow">${this.entries.length ? `${plural2(this.entries.length, "thing")} · ${essentials} always come along` : "Your things"}</p>
                    <h1 class="page-head__title" tabindex="-1" data-focus-target>Your things</h1>
                    <p class="page-head__lead">Everything you own that travels. Star what should join every journey automatically.</p>
                </header>
                <form class="add-line" data-add-form autocomplete="off">
                    <input name="name" maxlength="140" placeholder="Add something you carry…" aria-label="Add something you carry" enterkeyhint="done">
                    <button class="icon-btn icon-btn--filled" type="submit" aria-label="Add">${icon("plus")}</button>
                </form>
                ${this.entries.length > 12 ? html`<input class="filter" name="filter" type="search" placeholder="Find…" aria-label="Find a thing" value="${this.filter}">` : ""}
                ${this.entries.length === 0 ? this.empty() : categories.map((group) => this.group(group.category, group.entries))}
            </div>`);
    }
    empty() {
      return html`<section class="card invite">
            <h2 class="card__title">Start with the usual</h2>
            <p class="card__sub">24 things most people carry: passport, charger, toothbrush, medicines… Remove what isn't yours.</p>
            <div class="card__actions"><button class="btn btn--primary" type="button" data-act="starter">${icon("sparkle")} Add common things</button></div>
        </section>`;
    }
    group(category, entries) {
      return html`<section class="shelf-group" data-key="cat-${category}">
            <h2 class="section-label"><button class="section-label__btn" type="button" data-act="rename-group" data-group="${category}" aria-label="Rename group ${category}">${category}${icon("edit", "icon icon--xs")}</button></h2>
            <ul class="library" role="list">${entries.map((entry) => html`
                <li class="library__row" data-key="${entry.item.id}">
                    <button class="star ${entry.item.essential ? "is-on" : ""}" type="button" data-act="star" data-id="${entry.item.id}" aria-pressed="${entry.item.essential ? "true" : "false"}" aria-label="Always bring ${entry.item.name}">
                        ${icon(entry.item.essential ? "starFilled" : "star")}
                    </button>
                    <button class="library__main" type="button" data-act="edit" data-id="${entry.item.id}">
                        <span class="library__name">${entry.item.name}${entry.item.defaultQuantity ? html` <small>× ${entry.item.defaultQuantity}</small>` : ""}</span>
                        <span class="library__meta">${entry.tripCount ? `on ${plural2(entry.tripCount, "journey")}` : "not packed yet"}</span>
                    </button>
                </li>`)}
            </ul>
        </section>`;
    }
    async add(form2) {
      const name = formValue(form2, "name").trim();
      if (!name) return;
      try {
        const item = await this.context.deps.library.create({ name });
        form2.reset();
        this.context.changed();
        await this.refresh();
        toast(`${item.name} · ${item.category}`, { label: "Always bring", run: async () => {
          await this.context.deps.library.setEssential(item.id, true);
          await this.refresh();
        } });
      } catch (error) {
        toast(errorMessage(error), void 0, "bad");
      }
    }
    openEditor(entry) {
      let quantity = entry.item.defaultQuantity ?? 1;
      const categories = ItemCategories.list(this.entries.map((candidate) => candidate.item));
      const body = (message = "") => html`
            <form class="form" data-edit-form>
                <label class="field"><span class="field__label">Name</span><input name="name" maxlength="140" required value="${entry.item.name}"></label>
                <fieldset class="choices">
                    <legend class="field__label">Category</legend>
                    ${categories.map((category) => html`<label class="chip chip--radio"><input type="radio" name="category" value="${category}" ${ItemCategories.value(entry.item) === category ? "checked" : ""}><span>${category}</span></label>`)}
                </fieldset>
                <div class="field">
                    <span class="field__label">Usually bring</span>
                    <div class="stepper" role="group" aria-label="Usual quantity">
                        <button class="icon-btn" type="button" data-act="less" aria-label="One less" ${quantity <= 1 ? "disabled" : ""}>${icon("minus")}</button>
                        <output class="stepper__value">${quantity}</output>
                        <button class="icon-btn" type="button" data-act="more" aria-label="One more">${icon("plus")}</button>
                    </div>
                </div>
                <p class="form__error" role="alert">${message}</p>
                <div class="sheet__actions">
                    <button class="btn btn--quiet btn--danger-text" type="button" data-act="delete">Delete</button>
                    <button class="btn btn--primary" type="submit">Save</button>
                </div>
            </form>`;
      openSheet({
        title: entry.item.name,
        body: body(),
        onAction: async (action, sheet) => {
          if (action.dataset.act === "less" || action.dataset.act === "more") {
            quantity = Math.max(1, quantity + (action.dataset.act === "more" ? 1 : -1));
            sheet.update(body());
            return false;
          }
          if (action.dataset.act !== "delete") return false;
          const sure = await confirmSheet(`Delete ${entry.item.name}?`, "It will be removed from your things. Journeys it was on keep their records.", "Delete", true);
          if (!sure) return false;
          try {
            await this.context.deps.library.delete(entry.item.id);
            this.context.changed();
            await this.refresh();
            return true;
          } catch (error) {
            sheet.update(body(errorMessage(error)));
            return false;
          }
        },
        onSubmit: async (form2, sheet) => {
          try {
            await this.context.deps.library.update(entry.item.id, {
              name: formValue(form2, "name"),
              category: formValue(form2, "category") || (guessItemCategory(formValue(form2, "name")) ?? ""),
              defaultQuantity: quantity
            });
            this.context.changed();
            await this.refresh();
            return true;
          } catch (error) {
            sheet.update(body(errorMessage(error)));
            return false;
          }
        }
      });
    }
    async onClick(event) {
      const action = closestAction(event);
      if (!action) return;
      const entry = this.entries.find((candidate) => candidate.item.id === action.dataset.id);
      try {
        switch (action.dataset.act) {
          case "star":
            if (!entry) return;
            haptic();
            await this.context.deps.library.setEssential(entry.item.id, !entry.item.essential);
            break;
          case "edit":
            if (entry) this.openEditor(entry);
            return;
          case "rename-group": {
            const from = action.dataset.group ?? "";
            openSheet({
              title: `Rename ${from}`,
              className: "sheet--compact",
              body: html`<form class="form"><label class="field"><span class="field__label">Group name</span><input name="name" maxlength="80" value="${from}" autofocus></label>
                            <p class="muted small">Use another group's name to merge them.</p>
                            <div class="sheet__actions"><button class="btn btn--primary" type="submit">Rename</button></div></form>`,
              onSubmit: async (form2) => {
                const to = formValue(form2, "name").trim();
                if (!to || to === from) return true;
                const result = await this.context.deps.library.renameGroup(from, to);
                this.context.changed();
                await this.refresh();
                toast(`Now called ${result.group}`, void 0, "good");
                return true;
              }
            });
            return;
          }
          case "starter": {
            const added = await this.context.deps.library.addStarterItems();
            toast(`${plural2(added, "thing")} added. Star or remove to make it yours.`, void 0, "good");
            break;
          }
          default:
            return;
        }
        this.context.changed();
        await this.refresh();
      } catch (error) {
        toast(errorMessage(error), void 0, "bad");
      }
    }
  };

  // src/presentation/views/item-sheet.ts
  var STATE_WORDS2 = {
    need: "To pack",
    ready: "To pack",
    packed: "Packed",
    "with-me": "With me",
    "return-packed": "Packed for home",
    home: "Home"
  };
  var STATE_CHOICES = ["need", "packed", "with-me", "return-packed", "home"];
  function openItemSheet(context, entry, groups, onChange) {
    let current = entry;
    const atHome = () => current.tripItem.state === "need" || current.tripItem.state === "ready";
    const body = (message = "") => html`
        <form class="form" data-item-form>
            <div class="item-sheet__top">
                <div class="stepper" role="group" aria-label="Quantity">
                    <button class="icon-btn" type="button" data-act="less" aria-label="One less" ${current.tripItem.quantity <= 1 ? "disabled" : ""}>${icon("minus")}</button>
                    <output class="stepper__value" aria-live="polite">${current.tripItem.quantity}</output>
                    <button class="icon-btn" type="button" data-act="more" aria-label="One more">${icon("plus")}</button>
                </div>
                <div class="item-sheet__flags">
                    <button class="chip ${current.item.essential ? "is-on" : ""}" type="button" data-act="essential" aria-pressed="${current.item.essential ? "true" : "false"}">${icon(current.item.essential ? "starFilled" : "star", "icon icon--xs")} Always</button>
                    <button class="chip ${current.tripItem.maybe ? "is-on" : ""}" type="button" data-act="maybe" aria-pressed="${current.tripItem.maybe ? "true" : "false"}">Not sure yet</button>
                    ${atHome() ? html`<button class="chip ${current.tripItem.toGet ? "is-on" : ""}" type="button" data-act="to-get" aria-pressed="${current.tripItem.toGet ? "true" : "false"}">To get</button>` : ""}
                    ${!atHome() || current.tripItem.acquiredDuringTrip ? html`<button class="chip ${current.tripItem.acquiredDuringTrip ? "is-on" : ""}" type="button" data-act="bought" aria-pressed="${current.tripItem.acquiredDuringTrip ? "true" : "false"}">Bought here</button>` : ""}
                </div>
            </div>
            <fieldset class="choices choices--scroll">
                <legend class="field__label">Group</legend>
                ${[.../* @__PURE__ */ new Set([current.item.category, ...groups])].map((group) => html`
                    <button class="chip ${group === current.item.category ? "is-on" : ""}" type="button" data-act="group" data-group="${group}">${group}</button>`)}
            </fieldset>
            <fieldset class="choices">
                <legend class="field__label">Status</legend>
                ${STATE_CHOICES.map((state) => html`
                    <button class="chip ${STATE_WORDS2[current.tripItem.state] === STATE_WORDS2[state] ? "is-on" : ""}" type="button" data-act="state" data-state="${state}">${STATE_WORDS2[state]}</button>`)}
            </fieldset>
            <div class="field-row">
                <label class="field"><span class="field__label">Bag or pocket</span><input name="bag" maxlength="100" autocomplete="off" placeholder="Cabin bag…" value="${current.tripItem.bag ?? ""}"></label>
                <label class="field"><span class="field__label">Where it is now</span><input name="location" maxlength="120" autocomplete="off" placeholder="Hotel desk…" value="${current.tripItem.location ?? ""}"></label>
            </div>
            <label class="field"><span class="field__label">Note</span><input name="notes" maxlength="600" autocomplete="off" placeholder="Anything to remember" value="${current.tripItem.notes ?? ""}"></label>
            <p class="form__error" role="alert">${message}</p>
            <div class="sheet__actions">
                <button class="btn btn--quiet btn--danger-text" type="button" data-act="remove">Remove from trip</button>
                <button class="btn btn--primary" type="submit">Done</button>
            </div>
        </form>`;
    const save = async (patch2) => {
      current = {
        item: current.item,
        tripItem: await context.deps.packing.updateTripItem(current.tripItem.id, {
          quantity: patch2.quantity ?? current.tripItem.quantity,
          state: patch2.state ?? current.tripItem.state,
          acquiredDuringTrip: patch2.acquiredDuringTrip ?? current.tripItem.acquiredDuringTrip,
          bag: patch2.bag ?? current.tripItem.bag ?? "",
          location: patch2.location ?? current.tripItem.location ?? "",
          notes: patch2.notes ?? current.tripItem.notes ?? ""
        })
      };
      context.changed();
      await onChange();
    };
    openSheet({
      title: entry.item.name,
      body: body(),
      async onAction(action, sheet) {
        const typed = [...sheet.element.querySelectorAll("input[name]")].map((input) => [input.name, input.value]);
        const repaint = (message = "") => {
          sheet.update(body(message));
          for (const [name, value] of typed) {
            const input = sheet.element.querySelector(`input[name="${name}"]`);
            if (input) input.value = value;
          }
        };
        try {
          switch (action.dataset.act) {
            case "less":
              await save({ quantity: Math.max(1, current.tripItem.quantity - 1) });
              break;
            case "more":
              await save({ quantity: current.tripItem.quantity + 1 });
              break;
            case "state":
              haptic();
              await save({ state: action.dataset.state });
              break;
            case "maybe":
              current = { ...current, tripItem: await context.deps.packing.setMaybe(current.tripItem.id, !current.tripItem.maybe) };
              context.changed();
              await onChange();
              break;
            case "bought":
              await save({ acquiredDuringTrip: !current.tripItem.acquiredDuringTrip });
              break;
            case "to-get":
              current = { ...current, tripItem: await context.deps.packing.setToGet(current.tripItem.id, !current.tripItem.toGet) };
              context.changed();
              await onChange();
              break;
            case "group": {
              const group = action.dataset.group ?? current.item.category;
              if (group === current.item.category) break;
              const item = await context.deps.library.update(current.item.id, { name: current.item.name, category: group });
              current = { ...current, item };
              haptic(4);
              context.changed();
              await onChange();
              break;
            }
            case "essential": {
              const item = await context.deps.library.setEssential(current.item.id, !current.item.essential);
              current = { ...current, item };
              context.changed();
              toast(item.essential ? `${item.name} will join every new journey` : `${item.name} is no longer automatic`);
              break;
            }
            case "remove":
              await context.deps.packing.removeFromTrip(current.tripItem.id);
              context.changed();
              await onChange();
              toast(`${current.item.name} removed`, {
                label: "Undo",
                run: async () => {
                  await context.deps.packing.restoreTripItem(current.tripItem);
                  await onChange();
                }
              });
              return true;
          }
          repaint();
        } catch (error) {
          repaint(errorMessage(error));
        }
        return false;
      },
      async onSubmit(form2, sheet) {
        try {
          await save({ bag: formValue(form2, "bag"), location: formValue(form2, "location"), notes: formValue(form2, "notes") });
          return true;
        } catch (error) {
          sheet.update(body(errorMessage(error)));
          return false;
        }
      }
    });
  }

  // src/presentation/views/library-sheet.ts
  async function openLibrarySheet(context, tripId, onTrip, onChange) {
    const entries = await context.deps.library.catalog();
    const added = new Set(onTrip);
    let filter = "";
    const body = () => {
      const key3 = filter.trim().toLocaleLowerCase();
      const visible = key3 ? entries.filter((entry) => entry.item.name.toLocaleLowerCase().includes(key3)) : entries;
      const groups = ItemCategories.list(visible.map((entry) => entry.item)).map((name) => ({ name, entries: visible.filter((entry) => ItemCategories.value(entry.item) === name) })).filter((group) => group.entries.length);
      const chip = (entry) => {
        const on = added.has(entry.item.id);
        return html`<button class="chip ${on ? "is-on" : ""}" type="button" data-act="add" data-id="${entry.item.id}" ${on ? "disabled" : ""} data-key="lib-${entry.item.id}">
                ${icon(on ? "check" : "plus", "icon icon--xs")}${entry.item.name}</button>`;
      };
      return html`<div class="library-sheet">
            ${entries.length > 12 ? html`<input class="filter" type="search" name="filter" placeholder="Find…" aria-label="Find a thing" value="${filter}">` : ""}
            ${entries.length === 0 ? html`<p class="muted">Your things are empty. Add some from the Your things page, or type into the + bar.</p>` : ""}
            ${groups.map((group) => html`<section class="library-sheet__group" data-key="libgroup-${group.name}">
                <h3 class="section-label">${group.name}</h3>
                <div class="suggest__chips">${group.entries.map(chip)}</div>
            </section>`)}
            <button class="link link--quiet library-sheet__all" type="button" data-act="all">Edit your things</button>
        </div>`;
    };
    const sheet = openSheet({
      title: "Your things",
      body: body(),
      async onAction(action) {
        if (action.dataset.act === "all") {
          context.deps.router.go(Routes.things);
          return true;
        }
        if (action.dataset.act !== "add" || !action.dataset.id) return false;
        const id = action.dataset.id;
        haptic(4);
        added.add(id);
        sheet.update(body());
        await context.deps.packing.addItems(tripId, [id]);
        context.changed();
        await onChange();
        return false;
      }
    });
    sheet.element.addEventListener("input", (event) => {
      if (event.target instanceof HTMLInputElement && event.target.name === "filter") {
        filter = event.target.value;
        sheet.update(body());
      }
    });
  }

  // src/presentation/views/money-sheet.ts
  var amountOf2 = (raw) => {
    const cleaned = raw.replace(/[^\d.]/g, "");
    return cleaned ? Number(cleaned) : void 0;
  };
  function openMoneySheet(context, trip, today, onChange) {
    const load = () => context.deps.money.catalog(trip.id);
    let latest;
    let sheet;
    const refresh = async (message = "") => {
      latest = await load();
      sheet?.update(body(latest, message));
      context.changed();
      await onChange();
    };
    const body = (catalog, message = "") => {
      const currency = catalog.settings.currency;
      const summary = catalog.summary;
      const byDay = /* @__PURE__ */ new Map();
      for (const entry of catalog.expenses) byDay.set(entry.expense.occurredOn, [...byDay.get(entry.expense.occurredOn) ?? [], entry]);
      const spentPercent = summary.planned ? Math.min(100, Math.round(summary.actual / summary.planned * 100)) : 0;
      const unpaid = catalog.payables.filter((entry) => !entry.payable.paid);
      const paid = catalog.payables.filter((entry) => entry.payable.paid);
      return html`
            <div class="money-sheet">
                <div class="money-sheet__figure">
                    <p class="figure">${money(Math.abs(summary.remaining ?? summary.actual), currency)}</p>
                    <p class="figure__label">${summary.remaining !== void 0 ? summary.remaining < 0 ? "over budget" : "left to spend" : "spent so far"}${summary.payableAmount ? ` · ${money(summary.payableAmount, currency)} still to pay` : ""}</p>
                </div>
                ${summary.planned !== void 0 ? html`<div class="meter ${summary.remaining !== void 0 && summary.remaining < 0 ? "is-over" : ""}"><span style="width:${spentPercent}%"></span></div>
                    <p class="muted">${money(summary.actual, currency)} of ${money(summary.planned, currency)} · ${money(summary.spentToday, currency)} today</p>` : ""}
                <form class="form form--inline" data-form="budget">
                    <label class="field"><span class="field__label">Budget</span><input name="budget" inputmode="decimal" placeholder="No budget" value="${summary.planned ?? ""}"></label>
                    <label class="field field--narrow"><span class="field__label">Currency</span><input name="currency" maxlength="3" value="${currency}" ${catalog.currencyLocked ? "readonly" : ""}></label>
                    <button class="btn btn--quiet" type="submit">Save</button>
                </form>
                ${catalog.currencyLocked ? html`<p class="muted small">Currency is fixed once money is recorded.</p>` : ""}
                <p class="form__error" role="alert">${message}</p>

                <section class="money-block">
                    <h3 class="section-label">To pay</h3>
                    ${unpaid.length ? html`<ul class="ledger">${unpaid.map(({ payable, category }) => html`<li class="ledger__row" data-key="${payable.id}">
                        <button class="moment__tick" type="button" data-act="pay" data-id="${payable.id}" aria-label="Mark ${payable.title} paid"><span class="tick" aria-hidden="true">${icon("check", "icon icon--tick")}</span></button>
                        <button class="ledger__what" type="button" data-act="payable" data-id="${payable.id}">${payable.title}<small>${[payable.dueDate ? `due ${dayName(payable.dueDate, today)}` : "", category?.name ?? ""].filter(Boolean).join(" · ")}</small></button>
                        <span class="ledger__amount">${payable.amount !== void 0 ? money(payable.amount, currency) : ""}</span>
                    </li>`)}</ul>` : ""}
                    <form class="add-thing add-thing--flush" data-form="payable" autocomplete="off">
                        <span class="add-thing__plus" aria-hidden="true">${icon("plus", "icon icon--sm")}</span>
                        <input name="line" maxlength="200" placeholder="Hotel balance 5000 by friday" aria-label="Add something to pay">
                    </form>
                    ${paid.length ? html`<p class="muted small">${paid.length} paid</p>` : ""}
                </section>

                <section class="money-block">
                    <h3 class="section-label">Spending</h3>
                    <form class="add-thing add-thing--flush" data-form="expense" autocomplete="off">
                        <span class="add-thing__plus" aria-hidden="true">${icon("plus", "icon icon--sm")}</span>
                        <input name="line" maxlength="200" inputmode="text" placeholder="450 taxi" aria-label="Add spending">
                    </form>
                    ${catalog.expenses.length === 0 ? "" : [...byDay.entries()].map(([day, entries]) => html`
                            <div class="ledger-day" data-key="day-${day}">
                                <p class="ledger-day__label">${dayName(day, today)}<span>${money(entries.reduce((sum2, entry) => sum2 + entry.expense.amount, 0), currency)}</span></p>
                                <ul class="ledger">${entries.map((entry) => html`<li class="ledger__row" data-key="${entry.expense.id}">
                                    <button class="ledger__what" type="button" data-act="expense" data-id="${entry.expense.id}">${entry.expense.note ?? entry.category?.name ?? "Expense"}<small>${[entry.category?.name, entry.expense.place, entry.expense.paymentMethod].filter(Boolean).join(" · ")}</small></button>
                                    <span class="ledger__amount">${money(entry.expense.amount, currency)}</span>
                                </li>`)}</ul>
                            </div>`)}
                </section>

                <details class="fold" data-keep-open>
                    <summary>Categories & budgets <span class="fold__count">${catalog.categoryManagement.length}</span></summary>
                    <ul class="ledger">${catalog.categoryManagement.map(({ category, referenceCount }) => {
        const summaryRow = catalog.categorySummaries.find((row) => row.category.id === category.id);
        return html`<li class="ledger__row" data-key="cat-${category.id}">
                            <button class="ledger__what" type="button" data-act="category" data-id="${category.id}">${category.name}<small>${summaryRow ? `${money(summaryRow.actual, currency)} spent${summaryRow.budget ? ` of ${money(summaryRow.budget.amount, currency)}` : ""}` : referenceCount ? "" : "unused"}</small></button>
                            ${summaryRow?.remaining !== void 0 ? html`<span class="ledger__amount ${summaryRow.remaining < 0 ? "is-over" : ""}">${money(summaryRow.remaining, currency)} left</span>` : ""}
                        </li>`;
      })}</ul>
                    <form class="add-thing add-thing--flush" data-form="category" autocomplete="off">
                        <span class="add-thing__plus" aria-hidden="true">${icon("plus", "icon icon--sm")}</span>
                        <input name="line" maxlength="120" placeholder="Budget a category: Food 3000" aria-label="Budget a category">
                    </form>
                </details>
            </div>`;
    };
    const openExpense = (id) => {
      const entry = latest?.expenses.find((candidate) => candidate.expense.id === id);
      if (!entry || !latest) return;
      const { expense: expense2 } = entry;
      const categories = latest.categories.map((category) => category.name);
      const form2 = (message = "") => html`<form class="form">
            <div class="field-row">
                <label class="field"><span class="field__label">Amount</span><input name="amount" inputmode="decimal" required value="${expense2.amount}"></label>
                <label class="field"><span class="field__label">Day</span><input type="date" name="date" required value="${expense2.occurredOn}"></label>
            </div>
            <label class="field"><span class="field__label">What for</span><input name="note" maxlength="1200" value="${expense2.note ?? ""}"></label>
            <label class="field"><span class="field__label">Category</span><input name="category" maxlength="80" list="money-categories" value="${entry.category?.name ?? ""}" placeholder="Food, Transport…"></label>
            <datalist id="money-categories">${categories.map((name) => html`<option value="${name}"></option>`)}</datalist>
            <div class="field-row">
                <label class="field"><span class="field__label">Where</span><input name="place" maxlength="180" value="${expense2.place ?? ""}"></label>
                <label class="field"><span class="field__label">Paid with</span><input name="method" maxlength="100" value="${expense2.paymentMethod ?? ""}" placeholder="Card, cash…"></label>
            </div>
            <p class="form__error" role="alert">${message}</p>
            <div class="sheet__actions">
                <button class="btn btn--quiet btn--danger-text" type="button" data-act="delete">Delete</button>
                <button class="btn btn--primary" type="submit">Save</button>
            </div>
        </form>`;
      openSheet({
        title: "Spending",
        body: form2(),
        async onSubmit(element, inner) {
          try {
            const amount = amountOf2(formValue(element, "amount"));
            await context.deps.money.updateExpense(id, {
              ...amount !== void 0 ? { amount } : {},
              occurredOn: formValue(element, "date"),
              note: formValue(element, "note"),
              categoryName: formValue(element, "category"),
              place: formValue(element, "place"),
              paymentMethod: formValue(element, "method")
            });
            await refresh();
            return true;
          } catch (error) {
            inner.update(form2(errorMessage(error)));
            return false;
          }
        },
        async onAction(action) {
          if (action.dataset.act !== "delete") return false;
          if (!await confirmSheet("Delete this expense?", "It will be removed from the trip's spending.", "Delete", true)) return false;
          await context.deps.money.deleteExpense(id);
          await refresh();
          toast("Expense deleted");
          return true;
        }
      });
    };
    const openCategory = (id) => {
      const row = latest?.categoryManagement.find((candidate) => candidate.category.id === id);
      if (!row || !latest) return;
      const budget = latest.categorySummaries.find((candidate) => candidate.category.id === id)?.budget;
      const form2 = (message = "") => html`<form class="form">
            <label class="field"><span class="field__label">Name</span><input name="name" maxlength="80" required value="${row.category.name}"></label>
            <label class="field"><span class="field__label">Budget on this trip</span><input name="budget" inputmode="decimal" placeholder="None" value="${budget?.amount ?? ""}"></label>
            <p class="form__error" role="alert">${message}</p>
            <div class="sheet__actions">
                ${row.referenceCount === 0 ? html`<button class="btn btn--quiet btn--danger-text" type="button" data-act="delete">Delete</button>` : ""}
                <button class="btn btn--primary" type="submit">Save</button>
            </div>
        </form>`;
      openSheet({
        title: row.category.name,
        className: "sheet--compact",
        body: form2(),
        async onSubmit(element, inner) {
          try {
            const name = formValue(element, "name").trim();
            if (name && name !== row.category.name) await context.deps.money.renameCategory(id, name);
            const amount = amountOf2(formValue(element, "budget"));
            if (amount) await context.deps.money.saveCategoryBudget(trip.id, { categoryName: name || row.category.name, amount });
            else if (budget) await context.deps.money.deleteCategoryBudget(budget.id);
            await refresh();
            return true;
          } catch (error) {
            inner.update(form2(errorMessage(error)));
            return false;
          }
        },
        async onAction(action) {
          if (action.dataset.act !== "delete") return false;
          await context.deps.money.deleteCategory(id);
          await refresh();
          return true;
        }
      });
    };
    void load().then((catalog) => {
      latest = catalog;
      sheet = openSheet({
        title: `Money · ${trip.name}`,
        body: body(catalog),
        async onSubmit(form2) {
          try {
            if (form2.dataset.form === "category") {
              const text = formValue(form2, "line").trim();
              const match = /^(.*?)[\s:–-]*([\d][\d,]*(?:\.\d{1,2})?)\s*$/.exec(text.replace(/[₹$€£¥]/g, ""));
              const name = match?.[1]?.trim();
              if (!name || !match?.[2]) throw new Error("A category and an amount, like “Food 3000”.");
              await context.deps.money.saveCategoryBudget(trip.id, { categoryName: name, amount: Number(match[2].replace(/,/g, "")) });
              haptic(6);
              await refresh();
              sheet?.element.querySelector('[data-form="category"] input')?.focus();
              return false;
            }
            if (form2.dataset.form === "expense") {
              const text = formValue(form2, "line").trim();
              if (!text) return false;
              const intent = await context.deps.capture.understand(text, trip.id, "expense");
              if (intent?.kind === "expense" && intent.amount) await context.deps.capture.save(intent, trip.id, text);
              else throw new Error("Add an amount, like “450 taxi”.");
              haptic(6);
              await refresh();
              sheet?.element.querySelector('[data-form="expense"] input')?.focus();
              return false;
            }
            if (form2.dataset.form === "payable") {
              const input = form2.querySelector("input");
              const text = input?.value.trim() ?? "";
              if (!text) return false;
              const intent = await context.deps.capture.understand(`pay ${text}`, trip.id);
              if (intent?.kind === "expense") {
                await context.deps.money.createPayable(trip.id, {
                  title: intent.text,
                  ...intent.amount ? { amount: intent.amount } : {},
                  ...intent.when ? { dueDate: intent.when.slice(0, 10) } : {}
                });
              }
              haptic(6);
              await refresh();
              sheet?.element.querySelector('[data-form="payable"] input')?.focus();
              return false;
            }
            const raw = amountOf2(formValue(form2, "budget"));
            await context.deps.money.saveSettings(trip.id, {
              currency: formValue(form2, "currency").toUpperCase(),
              ...raw !== void 0 ? { budgetAmount: raw } : {}
            });
            await refresh();
            toast("Budget saved", void 0, "good");
          } catch (error) {
            if (latest) sheet?.update(body(latest, errorMessage(error)));
          }
          return false;
        },
        async onAction(action) {
          const id = action.dataset.id ?? "";
          switch (action.dataset.act) {
            case "expense":
              openExpense(id);
              break;
            case "category":
              openCategory(id);
              break;
            case "payable":
              await openPayableSheet(context, trip, id, () => refresh());
              break;
            case "pay":
              haptic();
              await context.deps.money.setPayablePaid(id, true);
              await refresh();
              toast("Marked paid", {
                label: "Undo",
                run: async () => {
                  await context.deps.money.setPayablePaid(id, false);
                  await refresh();
                }
              });
              break;
          }
          return false;
        }
      });
    });
  }

  // src/presentation/views/spread.ts
  var slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  function spread2(things, state) {
    const groups = [...things.groups];
    if (state.draftGroup && !groups.some((group) => group.name.toLowerCase() === state.draftGroup?.toLowerCase())) {
      groups.push({ name: state.draftGroup, entries: [], done: 0, total: 0, complete: false });
    }
    const count = Math.max(1, state.columns ?? 2);
    const columns = Array.from({ length: count }, () => []);
    const heights = Array.from({ length: count }, () => 0);
    for (const group of groups) {
      const target = heights.indexOf(Math.min(...heights));
      columns[target]?.push(group);
      heights[target] = (heights[target] ?? 0) + group.entries.length + 2.5;
    }
    const done = THINGS_MODES[things.mode].done;
    return html`${state.showHint && groups.length ? html`<p class="spread__hint" id="hold-hint">${mouseFirst() ? "Click to tick · right-click for details · drag to another group" : "Tap to tick · hold for details, or hold and drag"}</p>` : ""}
    <div class="spread" style="--columns:${count}">
        ${columns.map((column, index) => html`<div class="spread__col" data-key="col-${index}">${column.map((group) => pouch(group, things.mode, done, state))}</div>`)}
    </div>`;
  }
  function pouch(group, mode, done, state) {
    const adding = state.adding === group.name;
    const percent = group.total ? group.done / group.total : 0;
    const circumference = 2 * Math.PI * 9;
    const long = group.name.length > 13 || group.name.split(/\s+/).some((word) => word.length > 11);
    return html`<section class="pouch ${group.complete ? "is-complete" : ""} ${long ? "pouch--long" : ""}" data-key="pouch-${slug(group.name)}" id="pouch-${slug(group.name)}" data-drop-group="${group.name}" aria-labelledby="pouch-name-${slug(group.name)}">
        <header class="pouch__head">
            <button class="pouch__tick" type="button" data-act="group-toggle" data-group="${group.name}" aria-pressed="${group.complete ? "true" : "false"}" aria-label="${group.complete ? `Untick all of ${group.name}` : `Tick all of ${group.name}, ${group.done} of ${group.total} done`}" ${group.total ? "" : "disabled"}>
                <svg class="pouch__ring" viewBox="0 0 22 22" aria-hidden="true">
                    <circle class="pouch__track" cx="11" cy="11" r="9"/>
                    <circle class="pouch__arc" cx="11" cy="11" r="9" stroke-dasharray="${circumference.toFixed(2)}" stroke-dashoffset="${(circumference * (1 - percent)).toFixed(2)}"/>
                </svg>
                ${icon("check", "icon icon--tick")}
            </button>
            <h3 class="pouch__name" id="pouch-name-${slug(group.name)}" data-group-name="${group.name}">${group.name}</h3>
        </header>
        <div class="pouch__things">
            ${group.entries.map((entry) => token(entry, done.includes(entry.tripItem.state)))}
            ${adding ? html`<form class="pouch__add" data-add-line data-group="${group.name}" autocomplete="off">
                    <input name="line" maxlength="600" placeholder="${group.entries.length ? "walnut, 2 gingers…" : "3 blankets, towel…"}" aria-label="Add to ${group.name}" enterkeyhint="done" autofocus>
                </form>` : mode === "pack" ? html`<button class="token token--add" type="button" data-act="group-add" data-group="${group.name}" aria-label="Add to ${group.name}">${icon("plus", "icon icon--xs")}</button>` : ""}
        </div>
    </section>`;
  }
  function token(entry, done, inert = false) {
    const { item, tripItem } = entry;
    const maybe = Boolean(tripItem.maybe);
    const toGet = Boolean(tripItem.toGet) && !done;
    const guess = Boolean(item.guessed) && item.category.trim() !== "" && item.category !== "Miscellaneous";
    const label2 = [
      item.name,
      guess ? "group guessed" : "",
      tripItem.quantity > 1 ? `${tripItem.quantity}` : "",
      maybe ? "not decided yet" : "",
      toGet ? "still to get" : "",
      tripItem.location ? `at ${tripItem.location}` : ""
    ].filter(Boolean).join(", ");
    return html`<button class="token ${done ? "is-done" : ""} ${maybe ? "is-maybe" : ""} ${toGet ? "is-get" : ""}" type="button"
        data-key="${tripItem.id}" data-thing="${tripItem.id}" data-act="toggle" data-id="${tripItem.id}"
        aria-pressed="${done ? "true" : "false"}" aria-label="${label2}" aria-describedby="hold-hint" ${inert ? "disabled" : ""}>
        <span class="token__mark" aria-hidden="true">${icon("check", "icon icon--token")}</span>
        <span class="token__name">${item.name}</span>
        ${tripItem.quantity > 1 ? html`<span class="token__qty" aria-hidden="true">×${tripItem.quantity}</span>` : ""}
        ${tripItem.location ? html`<span class="token__at" aria-hidden="true">${icon("pin", "icon icon--token")}</span>` : ""}
        ${guess ? html`<span class="token__guess" aria-hidden="true">?</span>` : ""}
    </button>`;
  }
  function guesses(journey) {
    const entries = journey.packing.entries.filter((entry) => entry.item.guessed);
    return {
      guessed: entries.filter((entry) => entry.item.category.trim() && entry.item.category !== "Miscellaneous"),
      unsorted: entries.filter((entry) => !entry.item.category.trim() || entry.item.category === "Miscellaneous")
    };
  }
  function openGuesses(context, journey, onDone) {
    const { guessed } = guesses(journey);
    const groups = ItemCategories.list(journey.packing.entries.map((entry) => entry.item)).filter((group) => group !== "Miscellaneous");
    openSheet({
      title: "Check the guesses",
      body: html`<form class="form guess-form">
            <p class="card__sub">Grouped for you, not surely. Change any that are wrong; the rest stay as they are.</p>
            <div class="guess-list">${guessed.map((entry) => html`<label class="guess-row"><span class="guess-row__name">${entry.item.name}</span>
                <select name="${entry.item.id}" aria-label="Group for ${entry.item.name}">${[.../* @__PURE__ */ new Set([entry.item.category, ...groups, "Miscellaneous"])].map((group) => html`<option value="${group}" ${group === entry.item.category ? "selected" : ""}>${group}</option>`)}</select>
            </label>`)}</div>
            <div class="sheet__actions"><button class="btn btn--primary" type="submit">Done</button></div>
        </form>`,
      async onSubmit(form2) {
        const moves = guessed.flatMap((entry) => {
          const group = formValue(form2, entry.item.id);
          return group && group !== entry.item.category ? [{ itemId: entry.item.id, group }] : [];
        });
        const moved = new Set(moves.map((move) => move.itemId));
        try {
          const before = await context.deps.library.applyGroups(moves);
          await context.deps.library.confirmGroups(guessed.filter((entry) => !moved.has(entry.item.id)).map((entry) => entry.item.id));
          context.changed();
          await onDone();
          haptic([6, 30, 10]);
          toast(moves.length ? `${plural2(moves.length, "thing")} moved, the rest kept` : "All kept as they are", moves.length ? {
            label: "Undo",
            run: async () => {
              await context.deps.library.restoreItems(before);
              context.changed();
              await onDone();
            }
          } : void 0, "good");
          return true;
        } catch (error) {
          toast(errorMessage(error), void 0, "bad");
          return false;
        }
      }
    });
  }
  async function openSort(context, journey, onDone) {
    const { unsorted } = guesses(journey);
    const proposals = await context.deps.library.sortProposals(unsorted.map((entry) => entry.item.id));
    if (!proposals.length) {
      toast("Nothing fits a group yet. Move one by hand and the rest learn from it.");
      return;
    }
    openSheet({
      title: "Sort unsorted things",
      body: html`<form class="form guess-form">
            <p class="card__sub">${plural2(proposals.length, "thing")} now fit${proposals.length === 1 ? "s" : ""} a group. Untick any you'd rather leave.</p>
            <div class="guess-list">${proposals.map((proposal) => html`<label class="guess-row guess-row--tick"><input type="checkbox" name="move" value="${proposal.itemId}" checked>
                <span class="guess-row__name">${proposal.name}</span><span class="guess-row__to">${icon("arrow", "icon icon--xs")} ${proposal.group}</span>
            </label>`)}</div>
            <div class="sheet__actions"><button class="btn btn--primary" type="submit">Sort</button></div>
        </form>`,
      async onSubmit(form2) {
        const chosen = new Set([...form2.querySelectorAll('input[name="move"]:checked')].map((input) => input.value));
        const moves = proposals.filter((proposal) => chosen.has(proposal.itemId)).map(({ itemId, group }) => ({ itemId, group }));
        if (!moves.length) return true;
        try {
          const before = await context.deps.library.applyGroups(moves);
          context.changed();
          await onDone();
          haptic([6, 30, 10]);
          toast(`${plural2(moves.length, "thing")} sorted`, { label: "Undo", run: async () => {
            await context.deps.library.restoreItems(before);
            context.changed();
            await onDone();
          } }, "good");
          return true;
        } catch (error) {
          toast(errorMessage(error), void 0, "bad");
          return false;
        }
      }
    });
  }
  function suitcase(things) {
    const parts2 = things.groups.filter((group) => group.total > 0);
    if (parts2.length === 0) return html``;
    return html`<div class="suitcase" role="group" aria-label="Groups at a glance">
        ${parts2.map((group) => html`<button class="suitcase__part ${group.complete ? "is-complete" : ""}" type="button" data-act="to-group" data-group="${group.name}"
            style="flex-grow:${group.total}" aria-label="${group.name}: ${group.done} of ${group.total}" data-key="part-${slug(group.name)}">
            <i style="--fill:${(group.done / group.total).toFixed(3)}"></i>
        </button>`)}
    </div>`;
  }
  function compartments(things, tripId) {
    const parts2 = things.groups.filter((group) => group.total > 0);
    return html`<div class="compartments" role="list" aria-label="Groups">
        ${parts2.map((group) => html`<a class="compartment ${group.complete ? "is-complete" : ""}" role="listitem" href="${Routes.tripSection(tripId, "things")}"
            data-act="to-things" data-focus-group="${group.name}" data-key="compartment-${slug(group.name)}" style="--fill:${(group.done / group.total).toFixed(3)}"
            aria-label="${group.name}: ${group.done} of ${group.total}">
            <span class="compartment__name">${group.name}</span><small>${group.done}/${group.total}</small>
        </a>`)}
    </div>`;
  }
  function scrollToGroup(root, name, smooth2) {
    const target = root.querySelector(`#pouch-${slug(name)}`);
    if (!target) return;
    target.scrollIntoView({ behavior: smooth2 ? "smooth" : "auto", block: "center" });
    target.classList.remove("is-found");
    void target.offsetWidth;
    target.classList.add("is-found");
  }
  function openPage(context, journey, onDone) {
    const tripId = journey.trip.id;
    const original = listText(journey.packing);
    let latest = { added: [], updated: [], removed: [] };
    let timer;
    const summary = (result) => {
      const parts2 = [
        result.added.length ? `${result.added.length} new` : "",
        result.updated.length ? `${result.updated.length} changed` : ""
      ].filter(Boolean);
      const removed = result.removed.length ? `Takes off ${result.removed.length > 4 ? `${result.removed.slice(0, 3).join(", ")} and ${result.removed.length - 3} more` : result.removed.join(", ")}` : "";
      return [parts2.join(" · "), removed].filter(Boolean).join(". ") || "Nothing changed yet";
    };
    const saveLabel = (result) => result.removed.length ? `Save · take off ${result.removed.length}` : "Save";
    const sheet = openSheet({
      title: journey.trip.name,
      className: "sheet--page",
      body: html`<form class="form page-form">
            <textarea class="page-form__text" name="list" rows="8" maxlength="20000" spellcheck="false" autocapitalize="sentences"
                aria-label="Your list, one group per line" placeholder="${"Clothing: 3 t-shirts, socks, jacket?\nToiletries: toothbrush, buy sunscreen\nDocuments: passport, tickets (printed)"}">${original}</textarea>
            <p class="page-form__legend">One group per line, then its things. <span>3 socks</span> <span>jacket?</span> maybe <span>(a note)</span> <span>buy …</span> to get</p>
            <div class="sheet__actions">
                <p class="page-form__changes" aria-live="polite">Nothing changed yet</p>
                <button class="btn btn--primary" type="submit">Save</button>
            </div>
        </form>`,
      async onSubmit(form2) {
        const lines = parseList(formValue(form2, "list"));
        try {
          const result = await context.deps.packing.writeList(tripId, lines);
          context.changed();
          await onDone();
          haptic([6, 30, 10]);
          const changed = result.added.length + result.updated.length + result.removed.length;
          toast(changed ? summary(result) : "List kept as it was", void 0, "good");
          return true;
        } catch (error) {
          const note2 = sheet.element.querySelector(".page-form__changes");
          if (note2) note2.textContent = errorMessage(error);
          return false;
        }
      }
    });
    const area = sheet.element.querySelector("textarea");
    const note = sheet.element.querySelector(".page-form__changes");
    const button = sheet.element.querySelector('button[type="submit"]');
    area?.addEventListener("input", () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(async () => {
        try {
          latest = await context.deps.packing.writeList(tripId, parseList(area.value), true);
          if (note) note.textContent = summary(latest);
          if (button) button.textContent = saveLabel(latest);
          sheet.element.classList.toggle("is-removing", latest.removed.length > 0);
        } catch (error) {
          if (note) note.textContent = errorMessage(error);
        }
      }, 260);
    });
    if (area) {
      area.focus({ preventScroll: true });
      area.setSelectionRange(area.value.length, area.value.length);
    }
  }

  // src/presentation/screens/trip.ts
  var MODES = [
    { mode: "pack", label: "Pack" },
    { mode: "away", label: "Away" },
    { mode: "return", label: "Return" },
    { mode: "home", label: "Home" }
  ];
  var MODE_COPY = {
    pack: { title: "To pack", doneLabel: "Packed", progress: (done, total) => `${done} of ${total} packed`, empty: "Everything is packed." },
    away: { title: "With you", doneLabel: "With you", progress: (done, total) => `${done} of ${total} with you`, empty: "Everything you packed is with you." },
    return: { title: "Pack for home", doneLabel: "Packed for home", progress: (done, total) => `${done} of ${total} packed for home`, empty: "Everything is packed for home." },
    home: { title: "Unpack", doneLabel: "Home", progress: (done, total) => `${done} of ${total} home`, empty: "Everything made it home." }
  };
  var TICKS = ["toggle", "group-toggle", "complete", "habit"];
  var HINT_KEY = "ayana.hint.hold";
  function readHint() {
    try {
      return localStorage.getItem(HINT_KEY) !== "seen";
    } catch {
      return true;
    }
  }
  function rememberHint() {
    try {
      localStorage.setItem(HINT_KEY, "seen");
    } catch {
    }
  }
  var TripScreen = class {
    /**
     * "journey" is the whole journey with Things as one compact card among equals;
     * "things" is the full spread, with its moments, the page and suggestions.
     */
    constructor(context, tripId, view2 = "journey") {
      this.context = context;
      this.tripId = tripId;
      this.view = view2;
      this.root = null;
      this.sources = [];
      this.missing = false;
      this.dayChosen = false;
      /** The quiet "hold for details" hint shows until a thing has been held once. */
      this.showHoldHint = readHint();
      this.saveInTurn = inTurn();
      /** Ticks tapped and not yet saved, including the one being saved. */
      this.ticksWaiting = 0;
      /** A save landed without reading the journey back, because another tap was waiting. */
      this.unread = false;
    }
    async mount(root) {
      this.root = root;
      root.addEventListener("click", (event) => {
        void this.onClick(event);
      });
      root.addEventListener("submit", (event) => {
        event.preventDefault();
        if (!(event.target instanceof HTMLFormElement)) return;
        if (event.target.hasAttribute("data-add-line")) void this.onAddLine(event.target);
        else void this.onQuickLine(event.target);
      });
      root.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && event.target instanceof HTMLInputElement && event.target.closest("[data-add-line]")) {
          this.adding = void 0;
          this.draftGroup = void 0;
          this.paint();
        }
      });
      this.listenForHolds(root);
      whenLayoutChanges(root, () => this.paint());
      const key3 = this.view === "things" ? FOCUS_GROUP_KEY : FOCUS_CHAPTER_KEY;
      try {
        this.openAt = sessionStorage.getItem(key3) ?? void 0;
        sessionStorage.removeItem(key3);
      } catch {
        this.openAt = void 0;
      }
      root.addEventListener("contextmenu", (event) => {
        if (this.held && Date.now() - this.held.at < 1200) {
          event.preventDefault();
          return;
        }
        const target = event.target instanceof Element ? event.target : null;
        const row = target?.closest("[data-thing]");
        const group = target?.closest("[data-group-name]");
        const moment2 = target?.closest(".moment")?.querySelector('[data-act="open-moment"]');
        if (row) {
          event.preventDefault();
          if (this.showHoldHint) {
            this.showHoldHint = false;
            rememberHint();
          }
          this.openThing(row.dataset.thing);
        } else if (group?.dataset.groupName) {
          event.preventDefault();
          this.renameGroup(group.dataset.groupName);
        } else if (moment2) {
          event.preventDefault();
          moment2.click();
        }
      });
      root.addEventListener("dblclick", (event) => {
        const group = event.target instanceof Element ? event.target.closest("[data-group-name]") : null;
        if (group?.dataset.groupName) {
          event.preventDefault();
          this.renameGroup(group.dataset.groupName);
        }
      });
      root.addEventListener("keydown", (event) => {
        const row = event.target instanceof Element ? event.target.closest("[data-thing]") : null;
        if (event.key === "Enter" && event.shiftKey && row?.dataset.thing) {
          event.preventDefault();
          this.openThing(row.dataset.thing);
        }
      });
      await this.refresh();
    }
    /**
     * Holding a thing lifts it: let go and its details open; move and it can be carried
     * into another group. Holding a group's name renames it.
     */
    listenForHolds(root) {
      let timer;
      let pressed;
      let lifted;
      let ghost;
      let target;
      let origin = { x: 0, y: 0 };
      let offset = { x: 0, y: 0 };
      let byMouse = false;
      let renamedByHold = false;
      const place = (x, y) => {
        ghost?.style.setProperty("--x", `${x - offset.x}px`);
        ghost?.style.setProperty("--y", `${y - offset.y}px`);
      };
      const reset = () => {
        window.clearTimeout(timer);
        pressed?.classList.remove("is-holding");
        lifted?.classList.remove("is-lifted");
        target?.classList.remove("is-target");
        ghost?.remove();
        document.body.classList.remove("is-dragging");
        pressed = lifted = ghost = target = void 0;
      };
      root.addEventListener("pointerdown", (event) => {
        const element = event.target instanceof Element ? event.target.closest("[data-thing]:not([disabled]), [data-group-name]") : null;
        if (!element || event.button !== 0) return;
        reset();
        pressed = element;
        origin = { x: event.clientX, y: event.clientY };
        byMouse = event.pointerType === "mouse";
        if (byMouse) {
          if (element.dataset.thing) lifted = element;
          else pressed = void 0;
          return;
        }
        element.classList.add("is-holding");
        timer = window.setTimeout(() => {
          element.classList.remove("is-holding");
          haptic(12);
          if (this.showHoldHint) {
            this.showHoldHint = false;
            rememberHint();
          }
          this.held = { key: element.dataset.thing ?? element.dataset.groupName ?? "", at: Date.now() };
          if (element.dataset.groupName) {
            reset();
            renamedByHold = true;
            this.renameGroup(element.dataset.groupName);
            return;
          }
          lifted = element;
        }, 460);
      });
      root.addEventListener("pointermove", (event) => {
        if (!pressed) return;
        const distance = Math.hypot(event.clientX - origin.x, event.clientY - origin.y);
        if (!lifted) {
          if (distance > 8) reset();
          return;
        }
        if (!ghost && distance > 6) {
          const box = lifted.getBoundingClientRect();
          offset = { x: origin.x - box.left, y: origin.y - box.top };
          ghost = lifted.cloneNode(true);
          ghost.classList.add("token-ghost");
          ghost.removeAttribute("id");
          ghost.setAttribute("aria-hidden", "true");
          document.body.append(ghost);
          lifted.classList.add("is-lifted");
          document.body.classList.add("is-dragging");
        }
        if (!ghost) return;
        place(event.clientX, event.clientY);
        const over = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-drop-group]") ?? void 0;
        if (over !== target) {
          target?.classList.remove("is-target");
          target = over;
          target?.classList.add("is-target");
          if (target) haptic(4);
        }
      });
      root.addEventListener("touchmove", (event) => {
        if (lifted) event.preventDefault();
      }, { passive: false });
      root.addEventListener("pointerup", () => {
        if (renamedByHold) {
          renamedByHold = false;
          swallowNextClick();
        }
        const thing2 = lifted?.dataset.thing;
        const group = target?.dataset.dropGroup;
        const carried = Boolean(ghost);
        reset();
        if (!thing2) return;
        if (carried) this.held = { key: thing2, at: Date.now() };
        if (carried || !byMouse) swallowNextClick();
        if (carried && group) void this.moveToGroup(thing2, group);
        else if (!carried && !byMouse) this.openThing(thing2);
      });
      root.addEventListener("pointercancel", reset);
    }
    /** Carries a thing into another group (its group everywhere, like renaming a heading). */
    async moveToGroup(id, group) {
      const entry = this.journey?.packing.entries.find((candidate) => candidate.tripItem.id === id);
      if (!entry || entry.item.category === group) return;
      try {
        await this.context.deps.library.update(entry.item.id, { name: entry.item.name, category: group });
        haptic([6, 30, 10]);
        this.context.changed();
        await this.refresh();
        toast(`${entry.item.name} → ${group}`, {
          label: "Undo",
          run: async () => {
            await this.context.deps.library.update(entry.item.id, { name: entry.item.name, category: entry.item.category });
            await this.refresh();
          }
        });
      } catch (error) {
        toast(errorMessage(error), void 0, "bad");
      }
    }
    settled() {
      if (!this.openAt || !this.root) return;
      if (this.view === "things") scrollToGroup(this.root, this.openAt, false);
      else this.root.querySelector(`#chapter-${this.openAt}`)?.scrollIntoView({ block: "start" });
      this.openAt = void 0;
    }
    async refresh() {
      await this.load();
      this.paint();
    }
    /** Reads the journey as it is stored now, without painting it. */
    async load() {
      const journey = await this.context.deps.journeys.journey(this.tripId, /* @__PURE__ */ new Date(), this.view === "things" ? this.mode : void 0);
      this.journey = journey;
      if (!journey) {
        this.missing = true;
        this.context.setCaptureTarget(void 0);
      } else {
        this.mode = journey.things.mode;
        this.context.setCaptureTarget(journey.trip, marksFor(journey));
        this.sources = journey.packing.entries.length === 0 ? await this.context.deps.journeys.copySources(journey.trip.id) : [];
      }
    }
    paint() {
      if (!this.root) return;
      if (this.missing || !this.journey) {
        morph(this.root, html`<div class="page">${this.topBar()}${emptyNote("This journey isn't here", "It may have been deleted, or this link came from another browser.")}</div>`);
        return;
      }
      const journey = this.journey;
      if (this.view === "things") {
        morph(this.root, sectionFrame(journey.trip, "Things", html`Everything for this journey, laid out by group. <a class="link" href="#/guide" data-guide="things">How it works</a>`, this.thingsCard(journey)));
        this.focusAddLine();
        return;
      }
      const order2 = chapterOrder(journey);
      if (!this.dayChosen || !ribbonDays(journey).some((day) => day.date === this.day)) {
        this.day = defaultDay(journey);
        this.dayChosen = false;
      }
      morph(this.root, html`
            <div class="page trip" style="--hue:${tripHue(journey.trip.id)}">
                ${this.topBar()}
                ${hero(journey, { size: "full" })}
                ${chapterIndex(journey, CHAPTERS)}
                ${tip("journey", html`Every part of the journey has a card: a glance, a line to add, and an arrow to everything. The row above jumps to any part. <a href="#/guide" data-guide="home">How Ayana works</a>`)}
                ${this.attention(journey)}
                ${this.leaving(journey)}
                <div class="chapter-flow">${order2.map((chapter) => this.chapter(chapter, journey))}</div>
            </div>`);
      this.focusAddLine();
    }
    focusAddLine() {
      if (this.adding !== void 0 && this.root) {
        const input = this.root.querySelector("[data-add-line] input");
        if (input && document.activeElement !== input) {
          input.focus({ preventScroll: true });
          input.scrollIntoView({ block: "nearest", behavior: "smooth" });
        }
      }
    }
    /** One line typed straight into a part of the journey: the journal, rhythm, or someone met. */
    async onQuickLine(form2) {
      const journey = this.journey;
      const text = formValue(form2, "line").trim();
      if (!journey || !text) return;
      const deps = this.context.deps;
      const tripId = journey.trip.id;
      try {
        switch (form2.dataset.form) {
          case "journal":
            await deps.remember.createJournalEntry(tripId, { type: "journal", content: text });
            toast("Kept in the journal", void 0, "good");
            break;
          case "rhythm": {
            const habit = parseHabit(text);
            if (habit.cadence === "flexible") await deps.goalsHabits.createGoal(tripId, { title: text });
            else await deps.goalsHabits.createHabit(tripId, habit);
            toast(habit.cadence === "flexible" ? "A goal for this journey" : `A ${habit.cadence} habit`, void 0, "good");
            break;
          }
          case "things": {
            const line = parseThingsLine(text);
            const result = await deps.packing.addDrafts(tripId, this.draftsFrom(text, journey), line?.group);
            toast(result.added + result.updated === 1 && !line ? `${text} · ${result.updated ? "updated" : "to pack"}` : [result.added ? `${result.added} added` : "", result.updated ? `${result.updated} updated` : ""].filter(Boolean).join(", ") + (result.group ? ` · ${result.group}` : ""), void 0, "good");
            break;
          }
          case "company": {
            const intent = readIntent(text, { now: /* @__PURE__ */ new Date(), timeZone: journey.trip.timeZone });
            if (intent?.kind === "person") {
              const outcome = await deps.capture.save(intent, tripId, text);
              toast(outcome.label, void 0, "good");
              break;
            }
            const { name, detail } = splitDetail(text);
            await deps.remember.createEncounter(tripId, { name, ...detail ? { context: detail } : {} });
            break;
          }
          default:
            return;
        }
        haptic(6);
        form2.reset();
        this.context.changed();
        await this.refresh();
      } catch (error) {
        toast(errorMessage(error), void 0, "bad");
      }
    }
    /** A typed line as things: a written list ("Toiletries: paste, razor?") or one thing ("3 towels"). */
    draftsFrom(text, journey) {
      const line = parseThingsLine(text);
      return line?.items ?? [captureAs(text, "thing", { now: /* @__PURE__ */ new Date(), timeZone: journey.trip.timeZone })].map((intent) => ({
        name: intent.text,
        ...intent.quantity ? { quantity: intent.quantity } : {},
        ...intent.maybe ? { maybe: true } : {},
        ...intent.toGet ? { toGet: true } : {},
        ...intent.note ? { note: intent.note } : {},
        ...intent.category ? { category: intent.category } : {}
      }));
    }
    /** A line typed into a group (or a new group): "3 blankets, 2 towels", "trimmer charger?". */
    async onAddLine(form2) {
      const journey = this.journey;
      const input = form2.querySelector("input");
      const text = input?.value.trim() ?? "";
      if (!journey || !input || !text) return;
      const group = form2.dataset.group ?? "";
      const line = parseThingsLine(text);
      try {
        if (group === "" && !line) {
          const name = text.charAt(0).toLocaleUpperCase() + text.slice(1);
          this.draftGroup = name;
          this.adding = name;
          input.value = "";
          this.paint();
          return;
        }
        const drafts = this.draftsFrom(text, journey);
        const target = group || line?.group || this.draftGroup;
        const result = await this.context.deps.packing.addDrafts(journey.trip.id, drafts, target);
        input.value = "";
        haptic(6);
        if (group === "") {
          this.adding = result.group;
          this.draftGroup = void 0;
        } else if (this.draftGroup && group === this.draftGroup) {
          this.draftGroup = void 0;
        }
        if (result.group && this.adding !== void 0 && this.adding !== result.group) this.adding = result.group;
        this.context.changed();
        await this.refresh();
      } catch (error) {
        toast(errorMessage(error), void 0, "bad");
      }
    }
    renameGroup(name) {
      openSheet({
        title: `Rename ${name}`,
        className: "sheet--compact",
        body: html`<form class="form"><label class="field"><span class="field__label">Group name</span><input name="name" maxlength="80" value="${name}" autofocus></label>
                <p class="muted small">Renaming changes it on every journey. Use another group's name to merge them.</p>
                <div class="sheet__actions"><button class="btn btn--primary" type="submit">Rename</button></div></form>`,
        onSubmit: async (form2) => {
          const next = formValue(form2, "name").trim();
          if (!next || next === name) return true;
          try {
            const result = await this.context.deps.library.renameGroup(name, next);
            this.context.changed();
            await this.refresh();
            toast(`Now called ${result.group}`, void 0, "good");
            return true;
          } catch (error) {
            toast(errorMessage(error), void 0, "bad");
            return false;
          }
        }
      });
    }
    topBar() {
      return html`<nav class="topbar">
            <a class="topbar__back" href="#/">${icon("back")}<span>Journeys</span></a>
            ${this.journey ? html`<button class="icon-btn" type="button" data-act="edit-trip" aria-label="Edit journey">${icon("more")}</button>` : ""}
        </nav>`;
    }
    // ------------------------------------------------------------ belongings
    thingsCard(journey) {
      const things = journey.things;
      const copy = MODE_COPY[things.mode];
      const recommended = journey.suggestedMode;
      const essentials = journey.suggestions.filter((suggestion) => suggestion.reason === "essential").length;
      const hasAny = journey.packing.entries.length > 0;
      return html`
            <section class="card things chapter" id="chapter-things" aria-labelledby="things-title">
                <div class="segmented" role="tablist" aria-label="Moment">
                    ${MODES.map(({ mode, label: label2 }) => html`<button class="segmented__item ${mode === things.mode ? "is-on" : ""}" type="button" role="tab" aria-selected="${mode === things.mode ? "true" : "false"}" data-act="mode" data-mode="${mode}">${label2}${mode === recommended ? html`<i class="segmented__now" aria-label="now"></i>` : ""}</button>`)}
                </div>
                <header class="card__head">
                    <div>
                        <h2 class="card__title" id="things-title">${copy.title}</h2>
                        <p class="card__sub">${hasAny ? copy.progress(things.done.length, things.total) : "Nothing on the list yet"}${things.toGet.length ? html` · <span class="card__sub-get">${things.toGet.length} to get</span>` : ""}</p>
                    </div>
                    ${hasAny ? html`<button class="btn btn--soft btn--small things__write" type="button" data-act="page">${icon("edit", "icon icon--sm")} Write</button>` : ""}
                </header>
                ${suitcase(things)}
                ${hasAny ? "" : this.quickStart(essentials, journey.suggestions.length > 0)}
                ${hasAny && things.pending.length === 0 && things.maybe.length === 0 && things.total > 0 ? html`<p class="things__all-done">${icon("check", "icon icon--sm")} ${copy.empty}</p>` : ""}
                ${spread2(things, { adding: this.adding, draftGroup: this.draftGroup, showHint: this.showHoldHint, columns: spreadColumns() })}
                ${things.mode === "pack" ? this.newGroupLine() : ""}
                ${things.mode === "pack" && hasAny ? this.suggestions(journey) : ""}
                ${things.aside.length ? html`
                    <details class="fold fold--quiet" data-keep-open>
                        <summary>${things.mode === "pack" ? "Already on the way" : "Stayed at home"} <span class="fold__count">${things.aside.length}</span></summary>
                        <div class="pouch__things pouch__things--aside">${things.aside.map((entry) => token(entry, true, true))}</div>
                    </details>` : ""}
                ${hasAny ? this.thingsActions(journey) : ""}
            </section>`;
    }
    addLine(group, placeholder) {
      return html`<form class="add-thing" data-add-line data-group="${group}" autocomplete="off">
            <span class="add-thing__plus" aria-hidden="true">${icon("plus", "icon icon--sm")}</span>
            <input name="line" maxlength="600" placeholder="${placeholder}" aria-label="${group ? `Add to ${group}` : "New group"}" enterkeyhint="done" autofocus>
        </form>`;
    }
    newGroupLine() {
      return this.adding === "" ? html`<div class="group group--new">${this.addLine("", "Group, then things: Bedding - 3 blankets, 2 towels")}</div>` : html`<button class="group-new" type="button" data-act="group-new">${icon("plus", "icon icon--sm")} New group</button>`;
    }
    quickStart(essentials, known) {
      return html`<div class="quickstart">
            <p class="quickstart__lead">Start from what you already know.</p>
            <div class="quickstart__options">
                <button class="option" type="button" data-act="page">${icon("edit")}<span><strong>Write your list</strong><small>A line per group, the way you'd jot it in notes</small></span></button>
                ${essentials ? html`<button class="option" type="button" data-act="essentials">${icon("starFilled")}<span><strong>Your essentials</strong><small>${plural2(essentials, "thing")} you always bring</small></span></button>` : ""}
                ${this.sources.map((source) => html`<button class="option" type="button" data-act="copy" data-id="${source.trip.id}" style="--hue:${tripHue(source.trip.id)}">${icon("route")}<span><strong>Same as ${source.trip.name}</strong><small>${plural2(source.itemCount, "thing")}</small></span></button>`)}
                ${!essentials && this.sources.length === 0 ? html`<button class="option" type="button" data-act="starter">${icon("sparkle")}<span><strong>Common travel things</strong><small>Passport, charger, toothbrush… edit freely</small></span></button>` : ""}
            </div>
            <p class="quickstart__hint">Or type anything into the <strong>+</strong> bar below: <em>charger</em>, <em>3 t-shirts</em>…</p>
            ${known ? html`<button class="link link--quiet" type="button" data-act="library">Pick from your things</button>` : ""}
        </div>`;
    }
    suggestions(journey) {
      return html`<div class="suggest">
            ${journey.suggestions.length ? html`<p class="suggest__label">Usually with you</p>
            <div class="suggest__chips">${journey.suggestions.slice(0, 8).map((suggestion) => html`
                <button class="chip chip--add" type="button" data-act="suggest" data-id="${suggestion.item.id}" data-key="suggest-${suggestion.item.id}">${icon("plus", "icon icon--xs")}${suggestion.item.name}</button>`)}</div>` : ""}
            <button class="link link--quiet" type="button" data-act="library">Browse all your things</button>
        </div>`;
    }
    /** The one check that fits the moment: pack, leave a place, pack for home, unpack. */
    checkPill(journey) {
      const things = journey.things;
      const label2 = { pack: "Pack one by one", away: "Leaving? Check all", return: "Pack for home", home: "Unpack one by one" };
      const glyph = { pack: "suitcase", away: "leave", return: "suitcase", home: "home" };
      const show = journey.packing.entries.length > 0 && (things.mode === "away" ? things.done.length + things.pending.length > 0 : things.pending.length > 0);
      return show ? html`<button class="btn btn--soft btn--small" type="button" data-act="sweep" data-mode="${things.mode}">${icon(glyph[things.mode], "icon icon--sm")} ${label2[things.mode]}</button>` : html``;
    }
    thingsActions(journey) {
      const packedCount = journey.packing.summary.counts.packed;
      const setOff = journey.things.mode === "pack" && packedCount > 0 && (journey.phase === "before" || journey.phase === "away");
      const { guessed, unsorted } = guesses(journey);
      return html`<div class="things__actions">
            ${this.checkPill(journey)}
            ${guessed.length ? html`<button class="btn btn--soft btn--small" type="button" data-act="check-guesses">Check ${plural2(guessed.length, "guess", "guesses")}</button>` : ""}
            ${unsorted.length ? html`<button class="btn btn--soft btn--small" type="button" data-act="sort-unsorted">Sort ${unsorted.length} unsorted</button>` : ""}
            ${setOff ? html`<button class="btn btn--primary btn--small" type="button" data-act="set-off">${icon("leave", "icon icon--sm")} Set off with ${plural2(packedCount, "thing")}</button>` : ""}
        </div>`;
    }
    /** Things as one card among equals: where it stands, its groups, a line to add, the check that fits now. */
    thingsCompact(journey) {
      const things = journey.things;
      const copy = MODE_COPY[things.mode];
      const hasAny = journey.packing.entries.length > 0;
      const essentials = journey.suggestions.filter((suggestion) => suggestion.reason === "essential").length;
      const allDone = hasAny && things.pending.length === 0 && things.maybe.length === 0 && things.total > 0;
      const sub = hasAny ? html`${allDone ? copy.empty : copy.progress(things.done.length, things.total)}${things.toGet.length ? html` · <span class="card__sub-get">${things.toGet.length} to get</span>` : ""}` : "Nothing on the list yet";
      return html`<section class="card chapter chapter--things" id="chapter-things" aria-labelledby="chapter-things-title">
            ${chapterHead("things", copy.title, sub, html`<a class="icon-btn icon-btn--sm" href="${Routes.tripSection(journey.trip.id, "things")}" aria-label="Open all things">${icon("arrow", "icon icon--sm")}</a>`)}
            ${hasAny ? compartments(things, journey.trip.id) : this.quickStart(essentials, journey.suggestions.length > 0)}
            ${hasAny ? html`<form class="quick-line" data-form="things" autocomplete="off">
                <input name="line" maxlength="600" placeholder="3 towels, charger… or Snacks: dates, nuts" aria-label="Add things" enterkeyhint="done">
                <button class="icon-btn icon-btn--sm" type="submit" aria-label="Add">${icon("plus", "icon icon--sm")}</button>
            </form>
            <div class="things__actions">
                ${this.checkPill(journey)}
                <button class="btn btn--quiet btn--small" type="button" data-act="page">${icon("edit", "icon icon--sm")} Write</button>
            </div>` : ""}
        </section>`;
    }
    // ------------------------------------------------------------ plan
    chapter(chapter, journey) {
      switch (chapter) {
        case "things":
          return this.thingsCompact(journey);
        case "days":
          return daysCard(journey, this.day ?? journey.today);
        case "money":
          return moneyCard(journey);
        case "journal":
          return journalCard(journey);
        case "rhythm":
          return rhythmCard(journey);
        case "company":
          return companyCard(journey);
      }
    }
    /** What needs noticing right now: reminders that are due, pinned notes, anything else the trip flags. */
    attention(journey) {
      const otherIssues = journey.status.issues.filter((issue) => !/item|habit|reminder/.test(issue) && !(journey.leaving && /payment|task|to-do|paid/i.test(issue)));
      if (!journey.reminders.length && !journey.pinned.length && !otherIssues.length) return html``;
      return html`<div class="attention">
            ${journey.reminders.map((entry) => html`<button class="reminder" type="button" data-act="open-moment" data-kind="event" data-id="${entry.id}" data-key="reminder-${entry.id}">
                <span class="reminder__pulse" aria-hidden="true"></span>
                <span class="reminder__text"><small>${entry.at ? until(entry.at) || "now" : ""}${entry.location ? ` · ${entry.location}` : ""}</small><strong>${entry.title}</strong></span>
                <span class="reminder__time">${entry.at && entry.timeZone ? clock(entry.at, entry.timeZone) : ""}</span>
            </button>`)}
            ${journey.pinned.map((note) => html`<blockquote class="pinned" data-key="pinned-${note.id}">${icon("sparkle", "icon icon--xs")}<p>${note.content}</p></blockquote>`)}
            ${otherIssues.length ? html`<p class="notice notice--quiet">${otherIssues.join(" · ")}</p>` : ""}
        </div>`;
    }
    /** The last day: one quiet list of what's still open, or a calm all-clear. */
    leaving(journey) {
      const check = journey.leaving;
      if (!check) return html``;
      if (check.clear) return html`<p class="leaving leaving--clear">${icon("check", "icon icon--sm")} All clear to leave. Safe travels home.</p>`;
      const currency = journey.money.settings.currency;
      const line = (act, text, mode) => html`<li><button class="leaving__line" type="button" data-act="${act}" ${mode ? html`data-mode="${mode}"` : ""}>${text}${icon("arrow", "icon icon--xs")}</button></li>`;
      return html`<section class="card leaving" aria-labelledby="leaving-title">
            <h2 class="leaving__title" id="leaving-title">Before you leave</h2>
            <ul role="list">
                ${check.toPack ? line("sweep", `${plural2(check.toPack, "thing")} to pack for home`, "return") : ""}
                ${check.unpaid ? line("money", check.unpaidAmount ? `${money(check.unpaidAmount, currency)} still to pay` : `${plural2(check.unpaid, "payment")} to make`) : ""}
                ${check.openTasks ? line("to-plan", `${plural2(check.openTasks, "to-do")} still open`) : ""}
            </ul>
        </section>`;
    }
    // ------------------------------------------------------------ actions
    openThing(id) {
      const entry = this.journey?.packing.entries.find((candidate) => candidate.tripItem.id === id);
      if (!entry || !this.journey) return;
      const groups = [.../* @__PURE__ */ new Set([...this.journey.things.groups.map((group) => group.name), ...this.journey.packing.categories])];
      openItemSheet(this.context, entry, groups, () => this.refresh());
    }
    /**
     * Saves a tick as it looked when tapped (`wasOn`), against what is stored by now: a thing,
     * a group's ring, a plan or a habit. Nothing changes if it already is what you asked for.
     */
    async saveTick(action, wasOn) {
      if (this.unread) {
        await this.load();
        this.unread = false;
      }
      const journey = this.journey;
      if (!journey) return;
      const deps = this.context.deps;
      const rule = THINGS_MODES[journey.things.mode];
      const id = action.dataset.id ?? "";
      try {
        switch (action.dataset.act) {
          case "toggle": {
            const entry = journey.packing.entries.find((candidate) => candidate.tripItem.id === id);
            if (!entry) return;
            if (entry.tripItem.maybe) {
              if (!wasOn) await deps.packing.settle(id, rule.target);
              break;
            }
            const state = entry.tripItem.state;
            if (wasOn ? state === rule.target : rule.pending.includes(state)) await toggleThing(deps.packing, id, journey.things.mode);
            break;
          }
          case "group-toggle": {
            const group = journey.things.groups.find((candidate) => candidate.name === action.dataset.group);
            if (!group) return;
            const decided = group.entries.filter((entry) => !entry.tripItem.maybe);
            if (wasOn) await deps.packing.setStates(journey.trip.id, decided.filter((entry) => entry.tripItem.state === rule.target).map((entry) => entry.tripItem.id), rule.undo);
            else await deps.packing.setStates(journey.trip.id, decided.filter((entry) => rule.pending.includes(entry.tripItem.state)).map((entry) => entry.tripItem.id), rule.target);
            break;
          }
          case "complete": {
            const done = !wasOn;
            if (action.dataset.kind === "event") await deps.itinerary.setCompleted(id, done);
            else if (action.dataset.kind === "payment") await deps.money.setPayablePaid(id, done);
            else if (action.dataset.kind === "prep") await deps.preparation.setCompleted(id, done);
            else if (action.dataset.kind === "goal") await deps.goalsHabits.setGoalCompleted(id, done);
            else await deps.tasks.setCompleted(id, done);
            break;
          }
          case "habit":
            await deps.travel.setHabitSatisfied(id, journey.trip.id, journey.today, !wasOn);
            break;
        }
        this.context.changed();
        if (this.ticksWaiting <= 1) await this.refresh();
        else this.unread = true;
      } catch (error) {
        toast(errorMessage(error), void 0, "bad");
        await this.refresh().catch(() => void 0);
      }
    }
    async onClick(event) {
      const action = closestAction(event);
      const journey = this.journey;
      if (!action || !journey) return;
      if (action.dataset.focusGroup) {
        try {
          sessionStorage.setItem(FOCUS_GROUP_KEY, action.dataset.focusGroup);
        } catch {
        }
        return;
      }
      const heldKey = action.dataset.id ?? action.dataset.groupName;
      if (this.held && heldKey === this.held.key && Date.now() - this.held.at < 1e3) {
        this.held = void 0;
        return;
      }
      if (TICKS.includes(action.dataset.act ?? "")) {
        const wasOn = action.getAttribute("aria-pressed") === "true";
        if (action.dataset.act === "group-toggle") haptic(wasOn ? 6 : [8, 40, 14]);
        else haptic();
        anticipate(action);
        this.ticksWaiting += 1;
        try {
          await this.saveInTurn(() => this.saveTick(action, wasOn));
        } finally {
          this.ticksWaiting -= 1;
        }
        return;
      }
      const deps = this.context.deps;
      const tripId = journey.trip.id;
      try {
        switch (action.dataset.act) {
          case "mode":
            this.mode = action.dataset.mode;
            haptic(4);
            await this.refresh();
            return;
          case "group-add":
            this.adding = action.dataset.group ?? "";
            this.paint();
            return;
          case "day":
            this.day = action.dataset.date;
            this.dayChosen = true;
            haptic(4);
            this.paint();
            return;
          case "chapter":
            haptic(4);
            this.root?.querySelector(`#chapter-${action.dataset.chapter ?? ""}`)?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
            return;
          case "page":
            openPage(this.context, journey, () => this.refresh());
            return;
          case "check-guesses":
            openGuesses(this.context, journey, () => this.refresh());
            return;
          case "sort-unsorted":
            await openSort(this.context, journey, () => this.refresh());
            return;
          case "to-group":
            haptic(4);
            scrollToGroup(this.root ?? document, action.dataset.group ?? "", !reducedMotion());
            return;
          case "group-new":
            this.adding = "";
            this.paint();
            return;
          case "thing":
            this.openThing(action.dataset.id);
            return;
          case "essentials": {
            const added = await deps.packing.addEssentials(tripId);
            toast(`${plural2(added, "essential")} added`, void 0, "good");
            break;
          }
          case "copy": {
            const added = await deps.packing.copyFromTrip(tripId, action.dataset.id);
            toast(`${plural2(added, "thing")} added`, void 0, "good");
            break;
          }
          case "starter": {
            await deps.library.addStarterItems();
            const added = await deps.packing.addEssentials(tripId);
            toast(`${plural2(added, "thing")} added. Tap ••• on anything to adjust.`, void 0, "good");
            break;
          }
          case "suggest":
            haptic(4);
            await deps.packing.addItems(tripId, [action.dataset.id]);
            break;
          case "set-off": {
            const packed = journey.packing.entries.filter((entry) => entry.tripItem.state === "packed").map((entry) => entry.tripItem.id);
            const moved = await deps.packing.setStates(tripId, packed, "with-me");
            this.mode = "away";
            haptic([8, 60, 12]);
            toast(`Bon voyage. ${plural2(moved, "thing")} with you.`, {
              label: "Undo",
              run: async () => {
                await deps.packing.setStates(tripId, packed, "packed");
                this.mode = "pack";
                await this.refresh();
              }
            }, "good");
            break;
          }
          case "sweep":
            openSweep(this.context, journey, action.dataset.mode, () => {
              void this.refresh();
            });
            return;
          case "open-moment": {
            const id = action.dataset.id ?? "";
            const refresh = () => this.refresh();
            if (action.dataset.kind === "event") await openEventSheet(this.context, journey.trip, id, refresh);
            else if (action.dataset.kind === "task") await openTaskSheet(this.context, journey.trip, id, refresh);
            else if (action.dataset.kind === "prep") await openPrepSheet(this.context, id, refresh);
            else if (action.dataset.kind === "payment") await openPayableSheet(this.context, journey.trip, id, refresh);
            return;
          }
          case "library":
            await openLibrarySheet(this.context, journey.trip.id, new Set(journey.packing.entries.map((entry) => entry.item.id)), () => this.refresh());
            return;
          case "to-plan":
            this.root?.querySelector("#chapter-days")?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
            return;
          case "money":
            openMoneySheet(this.context, journey.trip, journey.today, () => this.refresh());
            return;
          case "edit-trip":
            openTripEditor(this.context, journey.trip, () => {
              void this.refresh();
            });
            return;
          default:
            return;
        }
        this.context.changed();
        await this.refresh();
      } catch (error) {
        toast(errorMessage(error), void 0, "bad");
        await this.refresh().catch(() => void 0);
      }
    }
  };

  // src/presentation/shell.ts
  var SNAPSHOT_DELAY_MS = 4e3;
  var AppShell = class {
    constructor(deps) {
      this.deps = deps;
      this.screen = null;
      this.route = null;
      this.snapshotTimer = 0;
      this.mounting = false;
      /** Journeys opened from Home during this visit: their cards arrive one after another only the first time. */
      this.entered = /* @__PURE__ */ new Set();
      /** What each journey showed on the shortcut when last seen: its ring or its dot. */
      this.marks = /* @__PURE__ */ new Map();
      this.context = {
        deps: this.deps,
        setCaptureTarget: (target, marks2) => {
          this.target = target;
          if (target && marks2) this.marks.set(target.id, marks2);
          this.paintShortcut();
          if (!this.mounting) this.applyHue();
          this.capture.setTarget(target);
        },
        changed: () => this.scheduleSnapshot(),
        prefillCapture: (text, onSaved) => this.capture.prefill(text, onSaved)
      };
      applyGroupingChoice(deps.grouping);
    }
    mount() {
      const root = document.querySelector("#app");
      if (!root) throw new Error("Missing #app root.");
      morph(root, html`
            <a class="skip" href="#main">Skip to content</a>
            <main id="main" class="stage" data-stage tabindex="-1"></main>
            <div class="dock-wrap">
                <div class="capture-hint" data-capture-hint hidden></div>
                <nav class="dock" aria-label="Main">
                    <a class="dock__btn" href="#/" data-nav="home" aria-label="Home">${icon("home")}</a>
                    <form class="capture" data-capture autocomplete="off">
                        <button class="capture__plus" type="button" data-act="plus" aria-label="Add something">${icon("plus")}</button>
                        <input class="capture__input" name="capture" maxlength="1200" placeholder="Add anything…" aria-label="Add or ask anything: a thing to pack, a plan, a to-do, spending, someone met or to meet, an intention, a habit or a note; or a question, or where to go" enterkeyhint="done" data-capture-input>
                        <button class="capture__go" type="submit" aria-label="Add">${icon("arrow")}</button>
                    </form>
                    <a class="dock__btn dock__bag" href="#/things" data-nav="shortcut" data-bag aria-label="Your things">
                        <svg class="dock__ring" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22.5" pathLength="100"/></svg>
                        <span class="dock__glyph" data-shortcut-glyph>${icon("bag")}</span>
                        <i class="dock__dot" aria-hidden="true"></i>
                    </a>
                </nav>
            </div>
            <div class="toasts" data-toasts aria-live="polite"></div>
            <div class="visually-hidden" aria-live="polite" data-announcer></div>`);
      this.stage = root.querySelector("[data-stage]");
      this.dock = root.querySelector(".dock-wrap");
      this.bag = root.querySelector("[data-bag]");
      window.addEventListener(SHORTCUT_EVENT, () => this.paintShortcut());
      const dock = root.querySelector(".dock");
      attachSwitcher(this.bag, dock);
      offerSwitcherTip(dock, this.bag);
      setToastHost(root.querySelector("[data-toasts]"));
      this.capture = new CaptureBar(this.deps, {
        refresh: async () => {
          await this.screen?.refresh();
        },
        changed: () => this.scheduleSnapshot(),
        onJourneyPage: () => this.route?.name === "trip"
      }, root);
      document.addEventListener("click", (event) => {
        const button = event.target instanceof Element ? event.target.closest('[data-act="tip-close"]') : null;
        if (!button?.dataset.tip) return;
        event.stopPropagation();
        dismissTip(button.dataset.tip);
        const card = button.closest(".tip");
        if (!card) return;
        card.animate?.([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-4px)" }], { duration: reducedMotion() ? 0 : 180, easing: "ease-in" }).finished.then(() => card.remove(), () => card.remove());
        if (!card.animate) card.remove();
      }, true);
      document.addEventListener("click", (event) => {
        const link = event.target instanceof Element ? event.target.closest("[data-guide]") : null;
        if (!link?.dataset.guide) return;
        try {
          sessionStorage.setItem(FOCUS_GUIDE_KEY, link.dataset.guide);
        } catch {
        }
      }, true);
      document.addEventListener("touchstart", () => void 0, { passive: true });
      this.forKeyboardAndMouse();
      this.stillWhenHidden();
      startHeroes(this.stage);
      this.deps.router.start((route) => {
        void this.show(route);
      });
      void this.deps.storage.check();
      window.setTimeout(() => this.whenIdle(() => this.deps.safety.capture()), 1500);
      window.addEventListener("pagehide", () => {
        void this.deps.safety.capture().catch(() => void 0);
      });
    }
    async show(route) {
      const previous = this.route;
      this.route = route;
      this.recent = void 0;
      const screen = this.screenFor(route);
      const next = document.createElement("div");
      next.className = "screen";
      next.dataset.screen = route.name;
      const depth = (name) => name === "home" ? 0 : name === "trip" ? 1 : name === "trip-section" ? 2 : 1;
      const forward = depth(route.name) >= depth(previous?.name);
      document.documentElement.dataset.nav = forward ? "forward" : "back";
      this.mounting = true;
      let failure;
      try {
        await screen.mount(next);
      } catch (error) {
        failure = error;
      } finally {
        this.mounting = false;
      }
      if (this.route !== route) return;
      const arrive = () => {
        this.applyHue();
        this.stage.replaceChildren(next);
        this.screen = screen;
        if (failure) morph(next, html`<div class="page"><div class="empty"><p class="empty__title">Something went wrong</p><p class="empty__body">${errorMessage(failure)}</p><a class="btn btn--soft" href="#/">Go home</a></div></div>`);
        window.scrollTo({ top: 0 });
        screen.settled?.();
        if (previous?.name === "home" && route.name === "trip" && !failure && !this.entered.has(route.tripId)) {
          this.entered.add(route.tripId);
          cascade([...next.querySelectorAll(".chapter")]);
        }
      };
      if (previous) await transition(arrive);
      else {
        arrive();
        performance.mark?.("ayana:first-screen");
        if (!reducedMotion()) {
          next.classList.add("is-arriving");
          const done = (event) => {
            if (event.target !== next) return;
            next.classList.remove("is-arriving");
            next.removeEventListener("animationend", done);
          };
          next.addEventListener("animationend", done);
        }
      }
      this.markCurrent();
      if (previous) next.querySelector("[data-focus-target]")?.focus({ preventScroll: true });
      document.title = this.titleFor(route, next);
    }
    /**
     * Desktop and tablet manners: "/" jumps to the + bar; arrow keys walk a row of days or
     * parts; a mouse wheel scrolls the rows that scroll sideways; icon-only buttons name
     * themselves when hovered.
     */
    forKeyboardAndMouse() {
      const typing = (target) => target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
      document.addEventListener("keydown", (event) => {
        if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
        if (event.key === "/" && !typing(event.target) && !document.querySelector("dialog[open]:not(.is-closing)")) {
          event.preventDefault();
          if (document.querySelector("dialog.is-closing")) window.setTimeout(() => this.capture.focus(), 240);
          else this.capture.focus();
          return;
        }
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        const current = event.target instanceof HTMLElement ? event.target.closest(".ribbon__day, .chapters__item, .segmented__item, .tile__link") : null;
        if (!current?.parentElement) return;
        const kind = [...current.classList].find((name) => /^(ribbon__day|chapters__item|segmented__item|tile__link)$/.test(name)) ?? "";
        const scope = kind === "tile__link" ? current.closest(".tiles") : current.parentElement;
        const row = [...scope?.querySelectorAll(`.${kind}`) ?? []];
        const next = row[row.indexOf(current) + (event.key === "ArrowRight" ? 1 : -1)];
        if (next) {
          event.preventDefault();
          next.focus();
          next.scrollIntoView({ block: "nearest", inline: "nearest" });
        }
      });
      document.addEventListener("wheel", (event) => {
        if (event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
        const wheel = event.deltaMode !== 0 || Number.isInteger(event.deltaY) && Math.abs(event.deltaY) >= 40;
        if (!wheel) return;
        let element = event.target instanceof Element ? event.target : null;
        while (element && element !== document.body) {
          if (element instanceof HTMLElement && element.scrollWidth > element.clientWidth + 1 && /(auto|scroll)/.test(getComputedStyle(element).overflowX)) {
            const room = event.deltaY > 0 ? element.scrollWidth - element.clientWidth - element.scrollLeft : element.scrollLeft;
            if (room <= 0) return;
            event.preventDefault();
            element.scrollLeft += event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
            return;
          }
          element = element.parentElement;
        }
      }, { passive: false });
      document.addEventListener("mouseover", (event) => {
        const button = event.target instanceof Element ? event.target.closest(".icon-btn, .dock__btn, .capture__plus, .capture__go, .topbar__back") : null;
        const label2 = button?.getAttribute("aria-label");
        if (button && label2 && !button.hasAttribute("title")) button.title = label2;
      });
    }
    /** A sky out of view stops moving; nothing is drawn for it until it scrolls back. */
    stillWhenHidden() {
      if (typeof IntersectionObserver !== "function") return;
      const watcher = new IntersectionObserver((entries) => {
        entries.forEach((entry) => entry.target.classList.toggle("is-still", !entry.isIntersecting));
      });
      let queued = false;
      const scan2 = () => {
        queued = false;
        this.stage.querySelectorAll(".hero").forEach((hero2) => watcher.observe(hero2));
      };
      new MutationObserver(() => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(scan2);
      }).observe(this.stage, { childList: true, subtree: true });
    }
    /**
     * The shortcut follows what you're doing: with a journey in focus it opens that journey's
     * chosen part (things at the moment that fits, its people, or its journal and rhythm);
     * otherwise that part's view across journeys. A thin ring shows how far things or today's
     * habits have come; a dot, that someone is expected today.
     */
    paintShortcut() {
      if (!this.bag) return;
      const choice = shortcut();
      const meta = SHORTCUTS.find((option) => option.choice === choice) ?? SHORTCUTS[0];
      const target = this.target;
      if (this.bag.dataset.choice !== choice) {
        const first = this.bag.dataset.choice === void 0;
        this.bag.dataset.choice = choice;
        const glyph = this.bag.querySelector("[data-shortcut-glyph]");
        if (glyph) {
          glyph.innerHTML = icon(meta.icon).value;
          if (!first && !reducedMotion()) glyph.animate([{ transform: "rotate(-120deg) scale(.5)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 380, easing: MOTION.spring });
        }
      }
      const href = this.shortcutHref(choice, target);
      if (this.bag.getAttribute("href") !== href) this.bag.setAttribute("href", href);
      const across = { things: "Your things", people: "Everyone you've met", journal: "Journeys" };
      const opens = target ?? (choice === "journal" ? this.recent ?? void 0 : void 0);
      this.bag.setAttribute("aria-label", opens ? `${meta.label} for ${opens.name}` : across[choice]);
      const marks2 = target ? this.marks.get(target.id) : void 0;
      const progress = choice === "things" ? marks2?.things : choice === "journal" ? marks2?.habits : void 0;
      const share = progress && progress.total > 0 && progress.done > 0 ? progress.done / progress.total : void 0;
      this.bag.classList.toggle("has-ring", share !== void 0);
      if (share !== void 0) this.bag.style.setProperty("--done", String(Math.round(share * 100)));
      this.bag.classList.toggle("has-dot", choice === "people" && Boolean(marks2?.expectedToday));
      if (choice === "journal" && !target && this.recent === void 0) void this.findRecent();
      this.markCurrent();
    }
    shortcutHref(choice, target) {
      if (choice === "things") return target ? Routes.tripSection(target.id, "things") : Routes.things;
      if (choice === "people") return target ? Routes.tripSection(target.id, "people") : Routes.people;
      const trip = target ?? this.recent ?? void 0;
      return trip ? Routes.tripSection(trip.id, "journal") : Routes.journeys;
    }
    /** The journey most recently begun, for the journal shortcut when nothing is in focus. */
    async findRecent() {
      this.recent = null;
      try {
        const { items } = await this.deps.trips.catalog("all");
        const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
        const begun = items.filter((trip) => trip.startDate <= today);
        const pick2 = (begun.length ? begun : items).sort((a, b) => b.startDate.localeCompare(a.startDate))[0];
        this.recent = pick2 ? { id: pick2.id, name: pick2.name, timeZone: pick2.timeZone } : null;
      } catch {
        this.recent = null;
      }
      this.paintShortcut();
    }
    markCurrent() {
      const route = this.route;
      const href = this.bag?.getAttribute("href") ?? "";
      this.dock?.querySelectorAll("[data-nav]").forEach((link) => {
        const current = link.dataset.nav === "shortcut" ? location.hash === href : link.dataset.nav === route?.name;
        if (current) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
      });
    }
    applyHue() {
      const root = document.documentElement;
      if (this.target) root.style.setProperty("--hue", String(tripHue(this.target.id)));
      else root.style.removeProperty("--hue");
    }
    screenFor(route) {
      switch (route.name) {
        case "home":
          return new HomeScreen(this.context);
        case "journeys":
          return new JourneysScreen(this.context);
        case "things":
          return new ThingsScreen(this.context);
        case "settings":
          return new SettingsScreen(this.context);
        case "inbox":
          return new InboxScreen(this.context);
        case "trip":
          return new TripScreen(this.context, route.tripId);
        case "trip-section":
          return route.section === "things" ? new TripScreen(this.context, route.tripId, "things") : route.section === "journal" ? new JournalScreen(this.context, route.tripId) : route.section === "rhythm" ? new RhythmScreen(this.context, route.tripId) : new PeopleScreen(this.context, route.tripId);
        case "people":
          return new PeopleDirectoryScreen(this.context);
        case "documents":
          return new DocumentsScreen(this.context);
        case "guide":
          return new GuideScreen(this.context);
      }
    }
    titleFor(route, root) {
      const heading = root.querySelector("[data-focus-target]")?.textContent?.trim();
      return route.name === "home" || !heading ? "Ayana" : `${heading} · Ayana`;
    }
    scheduleSnapshot() {
      window.clearTimeout(this.snapshotTimer);
      this.snapshotTimer = window.setTimeout(() => this.whenIdle(() => this.deps.safety.capture()), SNAPSHOT_DELAY_MS);
    }
    /** Background work waits for a quiet moment, so it never lands in the middle of a gesture or an animation. */
    whenIdle(work) {
      const run = () => {
        void work().catch(() => void 0);
      };
      if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(run, { timeout: 3e3 });
      else window.setTimeout(run, 0);
    }
  };

  // src/presentation/backup-destination.ts
  var BrowserDownloadBackupDestination = class {
    async write(artifact) {
      const blob = new Blob([artifact.content], { type: artifact.mediaType });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = artifact.filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
      return { bytes: blob.size };
    }
  };

  // src/bootstrap.ts
  function composeServices(themePreference = () => kernel.themePreference()) {
    const database = new AppDatabase();
    const tripRepository = new TripRepository(database);
    const tripAggregateRepository = new TripAggregateRepository(database);
    const inboxRepository = new InboxRepository(database);
    const correctionRepository = new CorrectionRepository(database);
    const workItemRepository = new WorkItemRepository(database);
    const preparationRepository = new PreparationRepository(workItemRepository);
    const taskRepository = new TaskRepository(workItemRepository);
    const itemRepository = new ItemRepository(database);
    const tripItemRepository = new TripItemRepository(database);
    const itineraryRepository = new ItineraryRepository(database);
    const goalRepository = new GoalRepository(workItemRepository);
    const habitRepository = new HabitRepository(database);
    const habitCheckInRepository = new HabitCheckInRepository(database);
    const personRepository = new PersonRepository(database);
    const encounterRepository = new EncounterRepository(database);
    const placeRepository = new PlaceRepository(database);
    const placeVisitRepository = new PlaceVisitRepository(database);
    const journalRepository = new JournalRepository(database);
    const documentRepository = new DocumentRepository(database);
    const moneySettingsRepository = new TripMoneySettingsRepository(database);
    const appSettingsRepository = new AppSettingsRepository(database);
    const expenseCategoryRepository = new ExpenseCategoryRepository(database);
    const categoryBudgetRepository = new CategoryBudgetRepository(database);
    const expenseRepository = new ExpenseRepository(database);
    const payableRepository = new PayableRepository(database);
    const snapshotLoader = new TripSnapshotLoader({
      workItems: workItemRepository,
      items: itemRepository,
      tripItems: tripItemRepository,
      itinerary: itineraryRepository,
      habits: habitRepository,
      habitCheckIns: habitCheckInRepository,
      journal: journalRepository,
      encounters: encounterRepository,
      people: personRepository,
      placeVisits: placeVisitRepository,
      places: placeRepository,
      documents: documentRepository,
      moneySettings: moneySettingsRepository,
      expenseCategories: expenseCategoryRepository,
      categoryBudgets: categoryBudgetRepository,
      expenses: expenseRepository,
      payables: payableRepository,
      appSettings: appSettingsRepository
    });
    const preparationService = new PreparationService(preparationRepository);
    const taskService = new TaskService(taskRepository, tripRepository);
    const grouping = new ThingGrouping();
    const packingService = new PackingService(itemRepository, tripItemRepository, grouping);
    const goalsHabitsService = new GoalsHabitsService(
      goalRepository,
      habitRepository,
      habitCheckInRepository
    );
    const moneyService = new MoneyService(
      moneySettingsRepository,
      expenseCategoryRepository,
      categoryBudgetRepository,
      expenseRepository,
      payableRepository,
      appSettingsRepository,
      itineraryRepository,
      tripRepository
    );
    const documentService = new DocumentService(
      documentRepository,
      itineraryRepository,
      tripRepository
    );
    const rememberService = new RememberService(
      journalRepository,
      personRepository,
      encounterRepository,
      placeRepository,
      placeVisitRepository,
      tripRepository
    );
    const itineraryService = new ItineraryService(
      itineraryRepository,
      documentService,
      snapshotLoader,
      tripRepository,
      rememberService
    );
    const tripService = new TripService(tripRepository, tripAggregateRepository);
    const peopleService = new PeopleService(personRepository, encounterRepository, itineraryRepository);
    const travelService = new TravelService(
      goalsHabitsService,
      habitCheckInRepository,
      snapshotLoader
    );
    const itemLibraryService = new ItemLibraryService(itemRepository, tripItemRepository, grouping);
    const settingsService = new SettingsService(appSettingsRepository);
    const backupService = new BackupService(
      new BackupRepository(database),
      appSettingsRepository,
      new JsonBackupCodec()
    );
    const storageStatusService = new StorageStatusService(
      new StorageInfoRepository(database),
      new StoragePersistenceService()
    );
    const inboxDestinations = new InboxDestinationHandlers({
      preparation: preparationService,
      tasks: taskService,
      packing: packingService,
      itinerary: itineraryService,
      goalsHabits: goalsHabitsService,
      remember: rememberService,
      money: moneyService,
      documents: documentService
    });
    const inboxService = new InboxService(
      inboxRepository,
      tripService,
      inboxDestinations
    );
    const backupSafety = new SafetyNetService(
      backupService,
      new IndexedDbCheckpointRepository(),
      appSettingsRepository,
      themePreference,
      () => database.generation
    );
    const journeyService = new JourneyService(
      tripService,
      snapshotLoader,
      itemRepository,
      tripItemRepository,
      inboxRepository
    );
    const captureService = new CaptureService(
      tripService,
      packingService,
      itemLibraryService,
      moneyService,
      itineraryService,
      taskService,
      preparationService,
      rememberService,
      inboxService,
      goalsHabitsService,
      peopleService,
      documentService,
      travelService
    );
    const actService = new ActService(journeyService, packingService, itemLibraryService, moneyService, itineraryService, taskService, preparationService);
    return {
      database,
      journeys: journeyService,
      capture: captureService,
      acts: actService,
      trips: tripService,
      packing: packingService,
      library: itemLibraryService,
      grouping,
      corrections: new CorrectionService(correctionRepository),
      money: moneyService,
      itinerary: itineraryService,
      tasks: taskService,
      preparation: preparationService,
      remember: rememberService,
      inbox: inboxService,
      backup: backupService,
      safety: backupSafety,
      settings: settingsService,
      storage: storageStatusService,
      people: peopleService,
      documents: documentService,
      goalsHabits: goalsHabitsService,
      travel: travelService
    };
  }
  function composeAyana() {
    const { database: _database, ...services } = composeServices();
    return new AppShell({
      ...services,
      router: new HashRouter(),
      backupDestination: new BrowserDownloadBackupDestination()
    });
  }
  function renderFatalStartupError(error) {
    console.error("Application failed to start.", error);
    const root = document.querySelector("#app");
    if (!root) return;
    root.innerHTML = `
    <main class="fatal-error">
      <h1>Ayana could not start</h1>
      <p>The application shell could not be initialized in this browser.</p>
    </main>`;
  }
  function installAyana() {
    kernel.start();
    const mount = () => {
      try {
        composeAyana().mount();
      } catch (error) {
        renderFatalStartupError(error);
      }
    };
    if (document.readyState === "loading") {
      window.addEventListener("DOMContentLoaded", mount, { once: true });
    } else {
      mount();
    }
  }

  // src/main.ts
  installAyana();
})();

// @ts-nocheck
/* Ayana transitional legacy runtime. This file is isolated for staged TypeScript conversion. */
"use strict";
var TravelCompanion: Record<string, unknown>;
(function (TravelCompanion) {
    var Data;
    (function (Data) {
        Data.DATABASE_NAME = "travel-companion";
        Data.DATABASE_VERSION = 15;
        Data.DATA_LIMITS = Object.freeze({ moneyAmount: 1000000000000, tripItemQuantity: 9999 });
        Data.STORES = {
            trips: "trips",
            inboxItems: "inboxItems",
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
        };
        Data.TRIP_AGGREGATE_STORES = Object.freeze([
            Data.STORES.trips,
            Data.STORES.workItems,
            Data.STORES.habits,
            Data.STORES.habitCheckIns,
            Data.STORES.tripItems,
            Data.STORES.encounters,
            Data.STORES.itineraryEvents,
            Data.STORES.documents,
            Data.STORES.journalEntries,
            Data.STORES.placeVisits,
            Data.STORES.tripMoneySettings,
            Data.STORES.categoryBudgets,
            Data.STORES.expenses,
            Data.STORES.payables
        ]);
        Data.TRIP_SCOPED_INDEX_STORES = Object.freeze([
            Data.STORES.workItems,
            Data.STORES.habits,
            Data.STORES.habitCheckIns,
            Data.STORES.tripItems,
            Data.STORES.encounters,
            Data.STORES.itineraryEvents,
            Data.STORES.documents,
            Data.STORES.journalEntries,
            Data.STORES.placeVisits,
            Data.STORES.categoryBudgets,
            Data.STORES.expenses,
            Data.STORES.payables
        ]);
        async function abortTransactionAndDrain(transaction, completed) {
            try { transaction.abort(); } catch { /* IndexedDB may already have aborted. */ }
            try { await completed; } catch { /* Drain the aborted transaction before the caller handles the original error. */ }
        }
        class AppDatabase {
            constructor() {
                this.db = null;
            }
            async open() {
                if (this.db)
                    return this.db;
                this.db = await new Promise((resolve, reject) => {
                    const request = indexedDB.open(Data.DATABASE_NAME, Data.DATABASE_VERSION);
                    request.onupgradeneeded = (event) => {
                        this.upgradeSchema(request.result, request.transaction, event.oldVersion);
                    };
                    request.onsuccess = () => {
                        const database = request.result;
                        database.onversionchange = () => {
                            database.close();
                            if (this.db === database)
                                this.db = null;
                        };
                        resolve(database);
                    };
                    request.onerror = () => reject(request.error ?? new Error("IndexedDB failed to open."));
                    request.onblocked = () => reject(new Error("IndexedDB upgrade is blocked by another open tab."));
                });
                return this.db;
            }
            close() {
                this.db?.close();
                this.db = null;
            }
            async getAll(storeName) {
                const database = await this.open();
                return this.requestToPromise(database.transaction(storeName, "readonly").objectStore(storeName).getAll());
            }
            async getRecord(storeName, key) {
                const database = await this.open();
                return this.requestToPromise(database.transaction(storeName, "readonly").objectStore(storeName).get(key));
            }
            async getAllFromIndex(storeName, indexName, query) {
                const database = await this.open();
                return this.requestToPromise(database.transaction(storeName, "readonly").objectStore(storeName).index(indexName).getAll(query));
            }
            async putRecord(storeName, record) {
                const database = await this.open();
                return this.requestToPromise(database.transaction(storeName, "readwrite").objectStore(storeName).put(record));
            }
            async deleteRecord(storeName, key) {
                const database = await this.open();
                await this.requestToPromise(database.transaction(storeName, "readwrite").objectStore(storeName).delete(key));
            }
            async writeAtomically(operations) {
                if (operations.length === 0)
                    return;
                const database = await this.open();
                const storeNames = [...new Set(operations.map((operation) => operation.storeName))];
                const transaction = database.transaction(storeNames, "readwrite");
                const completed = new Promise((resolve, reject) => {
                    transaction.oncomplete = () => resolve();
                    transaction.onerror = () => reject(transaction.error ?? new Error("IndexedDB transaction failed."));
                    transaction.onabort = () => reject(transaction.error ?? new Error("IndexedDB transaction was aborted."));
                });
                try {
                    for (const operation of operations) {
                        const store = transaction.objectStore(operation.storeName);
                        if (operation.kind === "put")
                            store.put(operation.record);
                        else
                            store.delete(operation.key);
                    }
                }
                catch (error) {
                    await abortTransactionAndDrain(transaction, completed);
                    throw error;
                }
                await completed;
            }
            async replaceUserDataAtomically(dataByStore, metaRecords = []) {
                const userStores = Object.keys(dataByStore);
                const storeNames = [...new Set([...userStores, ...(metaRecords.length ? [Data.STORES.appMeta] : [])])];
                const database = await this.open();
                const transaction = database.transaction(storeNames, "readwrite");
                const completed = new Promise((resolve, reject) => {
                    transaction.oncomplete = () => resolve();
                    transaction.onerror = () => reject(transaction.error ?? new Error("Restore transaction failed."));
                    transaction.onabort = () => reject(transaction.error ?? new Error("Restore transaction was aborted."));
                });
                try {
                    for (const storeName of userStores) {
                        const store = transaction.objectStore(storeName);
                        store.clear();
                        for (const record of dataByStore[storeName])
                            store.put(record);
                    }
                    if (metaRecords.length) {
                        const meta = transaction.objectStore(Data.STORES.appMeta);
                        for (const record of metaRecords)
                            meta.put(record);
                    }
                }
                catch (error) {
                    await abortTransactionAndDrain(transaction, completed);
                    throw error;
                }
                await completed;
            }
            async deleteTripAggregate(tripId) {
                const database = await this.open();
                const transaction = database.transaction(Data.TRIP_AGGREGATE_STORES, "readwrite");
                const completed = new Promise((resolve, reject) => {
                    transaction.oncomplete = () => resolve();
                    transaction.onerror = () => reject(transaction.error ?? new Error("Trip aggregate deletion failed."));
                    transaction.onabort = () => reject(transaction.error ?? new Error("Trip aggregate deletion was aborted."));
                });
                const deleteIndexedRecords = (storeName) => new Promise((resolve, reject) => {
                    const request = transaction.objectStore(storeName).index("byTripId").openCursor(tripId);
                    request.onerror = () => reject(request.error ?? new Error(`Failed to delete trip-owned records from ${storeName}.`));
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
                const indexedDeletes = Data.TRIP_SCOPED_INDEX_STORES.map((storeName) => deleteIndexedRecords(storeName));
                try {
                    transaction.objectStore(Data.STORES.tripMoneySettings).delete(tripId);
                    transaction.objectStore(Data.STORES.trips).delete(tripId);
                    await Promise.all([completed, ...indexedDeletes]);
                }
                catch (error) {
                    await abortTransactionAndDrain(transaction, completed);
                    throw error;
                }
            }
            async savePlaceVisitLifecycle(visit, newPlace, oldPlaceId) {
                const database = await this.open();
                const transaction = database.transaction([Data.STORES.places, Data.STORES.placeVisits], "readwrite");
                const completed = new Promise((resolve, reject) => {
                    transaction.oncomplete = () => resolve();
                    transaction.onerror = () => reject(transaction.error ?? new Error("Place visit transaction failed."));
                    transaction.onabort = () => reject(transaction.error ?? new Error("Place visit transaction was aborted."));
                });
                const visitStore = transaction.objectStore(Data.STORES.placeVisits);
                const placeStore = transaction.objectStore(Data.STORES.places);
                try {
                    if (newPlace)
                        placeStore.put(newPlace);
                    visitStore.put(visit);
                    if (oldPlaceId && oldPlaceId !== visit.placeId) {
                        const count = visitStore.index("byPlaceId").count(oldPlaceId);
                        count.onsuccess = () => { if (count.result === 0) placeStore.delete(oldPlaceId); };
                        count.onerror = () => { try { transaction.abort(); } catch { /* IndexedDB may already have aborted. */ } };
                    }
                    await completed;
                }
                catch (error) {
                    await abortTransactionAndDrain(transaction, completed);
                    throw error;
                }
            }
            async deletePlaceVisitLifecycle(visit) {
                const database = await this.open();
                const transaction = database.transaction([Data.STORES.places, Data.STORES.placeVisits], "readwrite");
                const completed = new Promise((resolve, reject) => {
                    transaction.oncomplete = () => resolve();
                    transaction.onerror = () => reject(transaction.error ?? new Error("Place visit deletion failed."));
                    transaction.onabort = () => reject(transaction.error ?? new Error("Place visit deletion was aborted."));
                });
                const visitStore = transaction.objectStore(Data.STORES.placeVisits);
                const placeStore = transaction.objectStore(Data.STORES.places);
                try {
                    visitStore.delete(visit.id);
                    const count = visitStore.index("byPlaceId").count(visit.placeId);
                    count.onsuccess = () => { if (count.result === 0) placeStore.delete(visit.placeId); };
                    count.onerror = () => { try { transaction.abort(); } catch { /* IndexedDB may already have aborted. */ } };
                    await completed;
                }
                catch (error) {
                    await abortTransactionAndDrain(transaction, completed);
                    throw error;
                }
            }
            upgradeSchema(database, transaction, oldVersion = 0) {
                if (!transaction)
                    throw new Error("IndexedDB upgrade transaction is unavailable.");
                ensureCurrentSchema(database, transaction);
                if (oldVersion < 11 && database.objectStoreNames.contains(Data.STORES.trips)) {
                    const fallbackTimeZone = (() => {
                        try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; }
                        catch { return "UTC"; }
                    })();
                    const store = transaction.objectStore(Data.STORES.trips);
                    if (typeof store.openCursor === "function") {
                        const request = store.openCursor();
                        request.onsuccess = () => {
                            const cursor = request.result;
                            if (!cursor) return;
                            const trip = cursor.value;
                            if (!trip.timeZone)
                                cursor.update({ ...trip, timeZone: fallbackTimeZone });
                            cursor.continue();
                        };
                    }
                }
                if (oldVersion < 12 && database.objectStoreNames.contains(Data.STORES.documents)) {
                    const documentStore = transaction.objectStore(Data.STORES.documents);
                    const itineraryStore = database.objectStoreNames.contains(Data.STORES.itineraryEvents)
                        ? transaction.objectStore(Data.STORES.itineraryEvents)
                        : undefined;
                    const normalizeDocuments = (events = []) => {
                        if (typeof documentStore.openCursor !== "function") return;
                        const tripsByDocument = new Map();
                        for (const event of events) {
                            for (const documentId of event.documentIds ?? []) {
                                const trips = tripsByDocument.get(documentId) ?? new Set();
                                trips.add(event.tripId);
                                tripsByDocument.set(documentId, trips);
                            }
                        }
                        const request = documentStore.openCursor();
                        request.onsuccess = () => {
                            const cursor = request.result;
                            if (!cursor) return;
                            const existing = cursor.value;
                            const validKinds = new Set(["passport", "ticket", "booking", "insurance", "permit", "other"]);
                            const hadKind = validKinds.has(existing.kind);
                            const kind = hadKind ? existing.kind : "other";
                            let reusable = typeof existing.reusable === "boolean" ? existing.reusable : true;
                            let tripId = existing.tripId;
                            if (typeof existing.reusable !== "boolean" && (!hadKind || kind === "ticket" || kind === "booking")) {
                                const referencedTrips = tripsByDocument.get(existing.id);
                                if (referencedTrips?.size === 1) {
                                    reusable = false;
                                    tripId = [...referencedTrips][0];
                                }
                            }
                            if (reusable)
                                tripId = undefined;
                            else if (!tripId)
                                reusable = true;
                            const normalized = { ...existing, kind, reusable };
                            if (tripId) normalized.tripId = tripId; else delete normalized.tripId;
                            cursor.update(normalized);
                            cursor.continue();
                        };
                    };
                    if (itineraryStore && typeof itineraryStore.getAll === "function") {
                        const itineraryRequest = itineraryStore.getAll();
                        itineraryRequest.onsuccess = () => normalizeDocuments(itineraryRequest.result ?? []);
                    }
                    else {
                        normalizeDocuments();
                    }
                }
                if (oldVersion < 13 && database.objectStoreNames.contains(Data.STORES.workItems)) {
                    const target = transaction.objectStore(Data.STORES.workItems);
                    const legacy = [
                        ["preparationTasks", "preparation"],
                        ["tasks", "task"],
                        ["goals", "goal"]
                    ];
                    for (const [storeName, kind] of legacy) {
                        if (!database.objectStoreNames.contains(storeName))
                            continue;
                        const source = transaction.objectStore(storeName);
                        if (typeof source.openCursor !== "function") {
                            database.deleteObjectStore(storeName);
                            continue;
                        }
                        const request = source.openCursor();
                        request.onsuccess = () => {
                            const cursor = request.result;
                            if (!cursor) {
                                if (database.objectStoreNames.contains(storeName))
                                    database.deleteObjectStore(storeName);
                                return;
                            }
                            target.put({ ...cursor.value, kind });
                            cursor.continue();
                        };
                    }
                }
                if (oldVersion < 14) {
                    if (database.objectStoreNames.contains(Data.STORES.payables)) {
                        const store = transaction.objectStore(Data.STORES.payables);
                        if (typeof store.openCursor === "function") {
                            const request = store.openCursor();
                            request.onsuccess = () => {
                                const cursor = request.result;
                                if (!cursor) return;
                                const payable = { ...cursor.value };
                                if (Object.hasOwn(payable, "paidAt")) {
                                    delete payable.paidAt;
                                    cursor.update(payable);
                                }
                                cursor.continue();
                            };
                        }
                    }
                    if (database.objectStoreNames.contains(Data.STORES.encounters)) {
                        const store = transaction.objectStore(Data.STORES.encounters);
                        if (typeof store.openCursor === "function") {
                            const request = store.openCursor();
                            request.onsuccess = () => {
                                const cursor = request.result;
                                if (!cursor) return;
                                const encounter = { ...cursor.value };
                                if (encounter.followUpNote === undefined && encounter.followUp !== undefined)
                                    encounter.followUpNote = encounter.followUp;
                                if (Object.hasOwn(encounter, "followUp"))
                                    delete encounter.followUp;
                                cursor.update(encounter);
                                cursor.continue();
                            };
                        }
                    }
                }
                if (oldVersion < 15) {
                    const migrationTimestamp = new Date().toISOString();
                    const normalizeLegacyCurrency = (value) => {
                        const code = typeof value === "string" ? value.trim().toUpperCase() : "";
                        return /^[A-Z]{3}$/.test(code) ? code : null;
                    };
                    const isTwoDecimalCurrency = (value) => {
                        const code = normalizeLegacyCurrency(value);
                        if (!code) return false;
                        try {
                            const options = new Intl.NumberFormat("en", { style: "currency", currency: code }).resolvedOptions();
                            return options.minimumFractionDigits === 2 && options.maximumFractionDigits === 2;
                        }
                        catch { return false; }
                    };
                    const metaStore = transaction.objectStore(Data.STORES.appMeta);
                    if (typeof metaStore.openCursor === "function") {
                        const healthCursor = metaStore.openCursor();
                        healthCursor.onsuccess = () => {
                            const cursor = healthCursor.result;
                            if (!cursor) return;
                            const key = String(cursor.key ?? "");
                            if (key === "foundation-health" || key.startsWith("foundation-health:")) cursor.delete();
                            cursor.continue();
                        };
                    }
                    const defaultRequest = metaStore.get("settings.defaultCurrency");
                    defaultRequest.onsuccess = () => {
                        const legacyDefaultCurrency = normalizeLegacyCurrency(defaultRequest.result?.value) ?? "INR";
                        const supportedDefaultCurrency = isTwoDecimalCurrency(legacyDefaultCurrency) ? legacyDefaultCurrency : "INR";
                        if (defaultRequest.result?.value !== supportedDefaultCurrency) {
                            metaStore.put({ key: "settings.defaultCurrency", value: supportedDefaultCurrency, updatedAt: migrationTimestamp });
                        }
                        const settingsStore = transaction.objectStore(Data.STORES.tripMoneySettings);
                        const requests = [
                            ["settings", settingsStore.getAll()],
                            ["budgets", transaction.objectStore(Data.STORES.categoryBudgets).getAll()],
                            ["expenses", transaction.objectStore(Data.STORES.expenses).getAll()],
                            ["payables", transaction.objectStore(Data.STORES.payables).getAll()]
                        ];
                        const results = {};
                        let pending = requests.length;
                        const abortUpgrade = () => { try { transaction.abort(); } catch { /* Upgrade may already have aborted. */ } };
                        const finishMoneyBackfill = () => {
                            pending -= 1;
                            if (pending !== 0) return;
                            const moneyTripIds = new Set([
                                ...(results.budgets ?? []).map((record) => record.tripId),
                                ...(results.expenses ?? []).map((record) => record.tripId),
                                ...(results.payables ?? []).map((record) => record.tripId)
                            ].filter(Boolean));
                            const existingByTrip = new Map((results.settings ?? []).map((record) => [record.tripId, record]));
                            for (const [tripId, existing] of existingByTrip) {
                                const normalizedCurrency = normalizeLegacyCurrency(existing.currency) ?? (moneyTripIds.has(tripId) ? legacyDefaultCurrency : supportedDefaultCurrency);
                                if (existing.currency !== normalizedCurrency) settingsStore.put({ ...existing, currency: normalizedCurrency, updatedAt: migrationTimestamp });
                            }
                            for (const tripId of moneyTripIds) {
                                if (existingByTrip.has(tripId)) continue;
                                settingsStore.put({ tripId, currency: legacyDefaultCurrency, createdAt: migrationTimestamp, updatedAt: migrationTimestamp });
                            }
                        };
                        for (const [name, request] of requests) {
                            request.onsuccess = () => { results[name] = request.result ?? []; finishMoneyBackfill(); };
                            request.onerror = abortUpgrade;
                        }
                    };
                    defaultRequest.onerror = () => { try { transaction.abort(); } catch { /* Upgrade may already have aborted. */ } };
                    if (oldVersion >= 12 && database.objectStoreNames.contains(Data.STORES.documents) && database.objectStoreNames.contains(Data.STORES.itineraryEvents)) {
                        const documentStore = transaction.objectStore(Data.STORES.documents);
                        const itineraryRequest = transaction.objectStore(Data.STORES.itineraryEvents).getAll();
                        itineraryRequest.onsuccess = () => {
                            const tripsByDocument = new Map();
                            for (const event of itineraryRequest.result ?? []) {
                                for (const documentId of event.documentIds ?? []) {
                                    const trips = tripsByDocument.get(documentId) ?? new Set();
                                    trips.add(event.tripId);
                                    tripsByDocument.set(documentId, trips);
                                }
                            }
                            const documents = documentStore.openCursor();
                            documents.onsuccess = () => {
                                const cursor = documents.result;
                                if (!cursor) return;
                                const document = cursor.value;
                                const referencedTrips = tripsByDocument.get(document.id);
                                if (document.reusable === true && !document.tripId && (document.kind === "ticket" || document.kind === "booking") && referencedTrips?.size === 1) {
                                    cursor.update({ ...document, reusable: false, tripId: [...referencedTrips][0], updatedAt: migrationTimestamp });
                                }
                                cursor.continue();
                            };
                            documents.onerror = () => { try { transaction.abort(); } catch { /* Upgrade may already have aborted. */ } };
                        };
                        itineraryRequest.onerror = () => { try { transaction.abort(); } catch { /* Upgrade may already have aborted. */ } };
                    }
                }
            }
            async setMeta(key, value) {
                const record = {
                    key,
                    value,
                    updatedAt: new Date().toISOString()
                };
                await this.putRecord(Data.STORES.appMeta, record);
            }
            async getMeta(key) {
                const record = await this.getRecord(Data.STORES.appMeta, key);
                return record?.value;
            }
            async healthCheck() {
                const database = await this.open();
                const marker = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
                const key = `foundation-health:${marker}`;
                const transaction = database.transaction(Data.STORES.appMeta, "readwrite");
                const store = transaction.objectStore(Data.STORES.appMeta);
                return new Promise((resolve, reject) => {
                    let matched = false;
                    transaction.oncomplete = () => resolve(matched);
                    transaction.onerror = () => reject(transaction.error ?? new Error("IndexedDB health check failed."));
                    transaction.onabort = () => reject(transaction.error ?? new Error("IndexedDB health check was aborted."));
                    store.put({ key, value: marker, updatedAt: new Date().toISOString() });
                    const read = store.get(key);
                    read.onsuccess = () => {
                        matched = read.result?.value === marker;
                        store.delete(key);
                    };
                    read.onerror = () => {
                        try { transaction.abort(); } catch { /* IndexedDB may already have aborted. */ }
                    };
                });
            }
            requestToPromise(request) {
                return new Promise((resolve, reject) => {
                    request.onsuccess = () => resolve(request.result);
                    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed."));
                });
            }
        }
        function ensureStore(database, transaction, storeName, options, indexes = []) {
            let store;
            if (!database.objectStoreNames.contains(storeName)) {
                store = database.createObjectStore(storeName, options);
            }
            else {
                store = transaction.objectStore(storeName);
            }
            const desiredIndexes = new Set(indexes.map((index) => index.name));
            for (const existing of Array.from(store.indexNames)) {
                if (!desiredIndexes.has(existing))
                    store.deleteIndex(existing);
            }
            for (const index of indexes) {
                if (!store.indexNames.contains(index.name))
                    store.createIndex(index.name, index.keyPath, index.options);
            }
        }
        function ensureCurrentSchema(database, transaction) {
            ensureStore(database, transaction, Data.STORES.trips, { keyPath: "id" });
            ensureStore(database, transaction, Data.STORES.inboxItems, { keyPath: "id" });
            ensureStore(database, transaction, Data.STORES.workItems, { keyPath: "id" }, [
                { name: "byTripId", keyPath: "tripId" }
            ]);
            ensureStore(database, transaction, Data.STORES.habits, { keyPath: "id" }, [
                { name: "byTripId", keyPath: "tripId" }
            ]);
            ensureStore(database, transaction, Data.STORES.habitCheckIns, { keyPath: "id" }, [
                { name: "byTripId", keyPath: "tripId" },
                { name: "byHabitId", keyPath: "habitId" },
                { name: "byHabitAndDate", keyPath: ["habitId", "date"], options: { unique: true } }
            ]);
            ensureStore(database, transaction, Data.STORES.items, { keyPath: "id" });
            ensureStore(database, transaction, Data.STORES.tripItems, { keyPath: "id" }, [
                { name: "byTripId", keyPath: "tripId" },
                { name: "byTripAndItem", keyPath: ["tripId", "itemId"], options: { unique: true } }
            ]);
            ensureStore(database, transaction, Data.STORES.people, { keyPath: "id" });
            ensureStore(database, transaction, Data.STORES.encounters, { keyPath: "id" }, [
                { name: "byTripId", keyPath: "tripId" }
            ]);
            ensureStore(database, transaction, Data.STORES.itineraryEvents, { keyPath: "id" }, [
                { name: "byTripId", keyPath: "tripId" }
            ]);
            ensureStore(database, transaction, Data.STORES.documents, { keyPath: "id" }, [
                { name: "byTripId", keyPath: "tripId" }
            ]);
            ensureStore(database, transaction, Data.STORES.journalEntries, { keyPath: "id" }, [
                { name: "byTripId", keyPath: "tripId" }
            ]);
            ensureStore(database, transaction, Data.STORES.places, { keyPath: "id" });
            ensureStore(database, transaction, Data.STORES.placeVisits, { keyPath: "id" }, [
                { name: "byTripId", keyPath: "tripId" },
                { name: "byPlaceId", keyPath: "placeId" }
            ]);
            ensureStore(database, transaction, Data.STORES.tripMoneySettings, { keyPath: "tripId" });
            ensureStore(database, transaction, Data.STORES.expenseCategories, { keyPath: "id" });
            ensureStore(database, transaction, Data.STORES.categoryBudgets, { keyPath: "id" }, [
                { name: "byTripId", keyPath: "tripId" },
                { name: "byCategoryId", keyPath: "categoryId" },
                { name: "byTripAndCategory", keyPath: ["tripId", "categoryId"], options: { unique: true } }
            ]);
            ensureStore(database, transaction, Data.STORES.expenses, { keyPath: "id" }, [
                { name: "byTripId", keyPath: "tripId" },
                { name: "byCategoryId", keyPath: "categoryId" }
            ]);
            ensureStore(database, transaction, Data.STORES.payables, { keyPath: "id" }, [
                { name: "byTripId", keyPath: "tripId" },
                { name: "byCategoryId", keyPath: "categoryId" }
            ]);
            ensureStore(database, transaction, Data.STORES.appMeta, { keyPath: "key" });
        }
        Data.AppDatabase = AppDatabase;
        const REFERENCE_RELATIONSHIPS = Object.freeze([
            { name: "habits.tripId→trips.id", fromStore: Data.STORES.habits, fromField: "tripId", toStore: Data.STORES.trips, toField: "id" },
            { name: "habitCheckIns.tripId→trips.id", fromStore: Data.STORES.habitCheckIns, fromField: "tripId", toStore: Data.STORES.trips, toField: "id" },
            { name: "habitCheckIns.habitId→habits.id", fromStore: Data.STORES.habitCheckIns, fromField: "habitId", toStore: Data.STORES.habits, toField: "id" },
            { name: "tripItems.tripId→trips.id", fromStore: Data.STORES.tripItems, fromField: "tripId", toStore: Data.STORES.trips, toField: "id" },
            { name: "tripItems.itemId→items.id", fromStore: Data.STORES.tripItems, fromField: "itemId", toStore: Data.STORES.items, toField: "id" },
            { name: "encounters.tripId→trips.id", fromStore: Data.STORES.encounters, fromField: "tripId", toStore: Data.STORES.trips, toField: "id" },
            { name: "encounters.personId→people.id", fromStore: Data.STORES.encounters, fromField: "personId", toStore: Data.STORES.people, toField: "id" },
            { name: "itineraryEvents.tripId→trips.id", fromStore: Data.STORES.itineraryEvents, fromField: "tripId", toStore: Data.STORES.trips, toField: "id" },
            { name: "itineraryEvents.personIds[]→people.id", fromStore: Data.STORES.itineraryEvents, fromField: "personIds", toStore: Data.STORES.people, toField: "id", array: true },
            { name: "documents.tripId→trips.id", fromStore: Data.STORES.documents, fromField: "tripId", toStore: Data.STORES.trips, toField: "id", optional: true, requiredWhen: (record) => record?.reusable === false },
            { name: "itineraryEvents.documentIds[]→documents.id", fromStore: Data.STORES.itineraryEvents, fromField: "documentIds", toStore: Data.STORES.documents, toField: "id", array: true },
            { name: "itineraryEvents.expenseIds[]→expenses.id", fromStore: Data.STORES.itineraryEvents, fromField: "expenseIds", toStore: Data.STORES.expenses, toField: "id", array: true },
            { name: "journalEntries.tripId→trips.id", fromStore: Data.STORES.journalEntries, fromField: "tripId", toStore: Data.STORES.trips, toField: "id" },
            { name: "placeVisits.tripId→trips.id", fromStore: Data.STORES.placeVisits, fromField: "tripId", toStore: Data.STORES.trips, toField: "id" },
            { name: "placeVisits.placeId→places.id", fromStore: Data.STORES.placeVisits, fromField: "placeId", toStore: Data.STORES.places, toField: "id" },
            { name: "tripMoneySettings.tripId→trips.id", fromStore: Data.STORES.tripMoneySettings, fromField: "tripId", toStore: Data.STORES.trips, toField: "id" },
            { name: "categoryBudgets.tripId→trips.id", fromStore: Data.STORES.categoryBudgets, fromField: "tripId", toStore: Data.STORES.trips, toField: "id" },
            { name: "categoryBudgets.categoryId→expenseCategories.id", fromStore: Data.STORES.categoryBudgets, fromField: "categoryId", toStore: Data.STORES.expenseCategories, toField: "id" },
            { name: "expenses.tripId→trips.id", fromStore: Data.STORES.expenses, fromField: "tripId", toStore: Data.STORES.trips, toField: "id" },
            { name: "expenses.categoryId→expenseCategories.id", fromStore: Data.STORES.expenses, fromField: "categoryId", toStore: Data.STORES.expenseCategories, toField: "id", optional: true },
            { name: "payables.tripId→trips.id", fromStore: Data.STORES.payables, fromField: "tripId", toStore: Data.STORES.trips, toField: "id" },
            { name: "payables.categoryId→expenseCategories.id", fromStore: Data.STORES.payables, fromField: "categoryId", toStore: Data.STORES.expenseCategories, toField: "id", optional: true },
            { name: "payables.expenseId→expenses.id", fromStore: Data.STORES.payables, fromField: "expenseId", toStore: Data.STORES.expenses, toField: "id", optional: true },
            { name: "workItems.tripId→trips.id", fromStore: Data.STORES.workItems, fromField: "tripId", toStore: Data.STORES.trips, toField: "id" }
        ]);
        Data.REFERENCE_RELATIONSHIPS = REFERENCE_RELATIONSHIPS;
        const UNIQUE_INTEGRITY_CONSTRAINTS = Object.freeze([
            { name: "habitCheckIns.habitId+date", store: Data.STORES.habitCheckIns, fields: ["habitId", "date"] },
            { name: "tripItems.tripId+itemId", store: Data.STORES.tripItems, fields: ["tripId", "itemId"] },
            { name: "categoryBudgets.tripId+categoryId", store: Data.STORES.categoryBudgets, fields: ["tripId", "categoryId"] }
        ]);
        const integrityLabelKey = (value) => typeof value === "string" ? value.trim().replace(/\s+/g, " ").toLocaleLowerCase() : "";
        Data.Integrity = Object.freeze({
            analyze(data = {}) {
                const counts = {};
                const details = [];
                const add = (name, recordId, value, reason) => {
                    counts[name] = (counts[name] ?? 0) + 1;
                    details.push({ relationship: name, recordId: recordId ?? null, value, reason });
                };
                for (const relationship of REFERENCE_RELATIONSHIPS) {
                    const targets = new Set((data[relationship.toStore] ?? []).map((record) => record?.[relationship.toField]).filter((value) => value !== undefined && value !== null));
                    counts[relationship.name] = 0;
                    for (const record of data[relationship.fromStore] ?? []) {
                        const values = relationship.array ? (Array.isArray(record?.[relationship.fromField]) ? record[relationship.fromField] : []) : [record?.[relationship.fromField]];
                        for (const value of values) {
                            if (value === undefined || value === null || value === "") {
                                const required = !relationship.optional || relationship.requiredWhen?.(record) === true;
                                if (required && !relationship.array) add(relationship.name, record?.id ?? record?.tripId, value, "missing-required-reference");
                                continue;
                            }
                            if (!targets.has(value)) add(relationship.name, record?.id ?? record?.tripId, value, "dangling-reference");
                        }
                    }
                }
                for (const constraint of UNIQUE_INTEGRITY_CONSTRAINTS) {
                    const seen = new Set();
                    counts[constraint.name] = 0;
                    for (const record of data[constraint.store] ?? []) {
                        const key = constraint.fields.map((field) => String(record?.[field] ?? "")).join("\u0000");
                        if (seen.has(key)) add(constraint.name, record?.id, key, "duplicate-unique-key");
                        seen.add(key);
                    }
                }
                const checkCanonicalLabels = (name, records, keyFor) => {
                    const seen = new Set();
                    counts[name] = 0;
                    for (const record of records ?? []) {
                        const key = keyFor(record);
                        if (!key) continue;
                        if (seen.has(key)) add(name, record?.id, key, "duplicate-canonical-label");
                        seen.add(key);
                    }
                };
                checkCanonicalLabels("items.canonicalName", data[Data.STORES.items], (record) => integrityLabelKey(record?.name));
                checkCanonicalLabels("expenseCategories.canonicalName", data[Data.STORES.expenseCategories], (record) => integrityLabelKey(record?.name));
                checkCanonicalLabels("documents.scope+canonicalTitle", data[Data.STORES.documents], (record) => `${record?.reusable === false ? `trip:${record?.tripId ?? ""}` : "global"}\u0000${integrityLabelKey(record?.title)}`);
                const maps = Object.fromEntries(Object.values(Data.STORES).filter((store) => store !== Data.STORES.appMeta).map((store) => [store, new Map((data[store] ?? []).map((record) => [record.id ?? record.tripId, record]))]));
                counts["documents.ownership"] = 0;
                for (const document of data[Data.STORES.documents] ?? []) {
                    if (document.reusable === false && !document.tripId) add("documents.ownership", document.id, document.tripId, "trip-document-missing-tripId");
                    if (document.reusable === true && Object.hasOwn(document, "tripId")) add("documents.ownership", document.id, document.tripId, "reusable-document-has-tripId");
                }
                const moneySettingsTrips = new Set((data[Data.STORES.tripMoneySettings] ?? []).map((record) => record.tripId));
                counts["money.canonicalSettings"] = 0;
                for (const store of [Data.STORES.categoryBudgets, Data.STORES.expenses, Data.STORES.payables]) {
                    for (const record of data[store] ?? []) {
                        if (record.tripId && !moneySettingsTrips.has(record.tripId)) add("money.canonicalSettings", record.id, record.tripId, "missing-canonical-money-settings");
                    }
                }
                counts["habitCheckIns.tripConsistency"] = 0;
                for (const checkIn of data[Data.STORES.habitCheckIns] ?? []) {
                    const habit = maps[Data.STORES.habits].get(checkIn.habitId);
                    if (habit && habit.tripId !== checkIn.tripId) add("habitCheckIns.tripConsistency", checkIn.id, checkIn.habitId, "cross-trip-reference");
                }
                counts["itineraryEvents.documentTripConsistency"] = 0;
                counts["itineraryEvents.expenseTripConsistency"] = 0;
                for (const event of data[Data.STORES.itineraryEvents] ?? []) {
                    for (const documentId of event.documentIds ?? []) {
                        const document = maps[Data.STORES.documents].get(documentId);
                        if (document?.reusable === false && document.tripId !== event.tripId) add("itineraryEvents.documentTripConsistency", event.id, documentId, "cross-trip-reference");
                    }
                    for (const expenseId of event.expenseIds ?? []) {
                        const expense = maps[Data.STORES.expenses].get(expenseId);
                        if (expense && expense.tripId !== event.tripId) add("itineraryEvents.expenseTripConsistency", event.id, expenseId, "cross-trip-reference");
                    }
                }
                counts["payables.expenseTripConsistency"] = 0;
                for (const payable of data[Data.STORES.payables] ?? []) {
                    if (!payable.expenseId) continue;
                    const expense = maps[Data.STORES.expenses].get(payable.expenseId);
                    if (expense && expense.tripId !== payable.tripId) add("payables.expenseTripConsistency", payable.id, payable.expenseId, "cross-trip-reference");
                }
                const referencedPlaces = new Set((data[Data.STORES.placeVisits] ?? []).map((record) => record.placeId));
                counts["places.lifecycle"] = 0;
                for (const place of data[Data.STORES.places] ?? []) if (!referencedPlaces.has(place.id)) add("places.lifecycle", place.id, place.id, "orphan-convenience-entity");
                const referencedCategories = new Set([
                    ...(data[Data.STORES.categoryBudgets] ?? []).map((record) => record.categoryId),
                    ...(data[Data.STORES.expenses] ?? []).map((record) => record.categoryId),
                    ...(data[Data.STORES.payables] ?? []).map((record) => record.categoryId)
                ].filter(Boolean));
                counts["expenseCategories.lifecycle"] = 0;
                for (const category of data[Data.STORES.expenseCategories] ?? []) if (!referencedCategories.has(category.id)) add("expenseCategories.lifecycle", category.id, category.id, "orphan-convenience-entity");
                return { total: details.length, counts, details };
            }
        });
        Data.ReferentialIntegrity = Data.Integrity;
    })(Data = TravelCompanion.Data || (TravelCompanion.Data = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Data;
    (function (Data) {
        class EntityRepository {
            constructor(database, store) {
                this.database = database;
                this.store = store;
            }
            list() {
                return this.database.getAll(this.store);
            }
            get(id) {
                return this.database.getRecord(this.store, id);
            }
            async save(entity) {
                await this.database.putRecord(this.store, entity);
            }
            delete(id) {
                return this.database.deleteRecord(this.store, id);
            }
        }
        Data.EntityRepository = EntityRepository;
        class TripScopedRepository extends EntityRepository {
            listForTrip(tripId) {
                return this.database.getAllFromIndex(this.store, "byTripId", tripId);
            }
        }
        Data.TripScopedRepository = TripScopedRepository;
    })(Data = TravelCompanion.Data || (TravelCompanion.Data = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Data;
    (function (Data) {
        class TripRepository extends Data.EntityRepository {
            constructor(database) { super(database, Data.STORES.trips); }
        }
        Data.TripRepository = TripRepository;
        class TripAggregateRepository {
            constructor(database) {
                this.database = database;
            }
            delete(tripId) {
                return this.database.deleteTripAggregate(tripId);
            }
        }
        Data.TripAggregateRepository = TripAggregateRepository;
    })(Data = TravelCompanion.Data || (TravelCompanion.Data = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Data;
    (function (Data) {
        class InboxRepository extends Data.EntityRepository {
            constructor(database) { super(database, Data.STORES.inboxItems); }
        }
        Data.InboxRepository = InboxRepository;
    })(Data = TravelCompanion.Data || (TravelCompanion.Data = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Data;
    (function (Data) {
        const WORK_ITEM_KINDS = Object.freeze(["preparation", "task", "goal"]);
        class WorkItemRepository extends Data.TripScopedRepository {
            constructor(database) { super(database, Data.STORES.workItems); }
            async listForTripKind(tripId, kind) {
                return (await super.listForTrip(tripId)).filter((item) => item.kind === kind).map(stripKind);
            }
            async getKind(id, kind) {
                const item = await super.get(id);
                return item?.kind === kind ? stripKind(item) : undefined;
            }
            saveKind(kind, entity) {
                if (!WORK_ITEM_KINDS.includes(kind))
                    throw new Error(`Unknown work-item kind: ${kind}`);
                return super.save({ ...entity, kind });
            }
        }
        function stripKind(item) {
            const { kind: _kind, ...entity } = item;
            return entity;
        }
        class TypedWorkItemRepository {
            constructor(repository, kind) {
                this.repository = repository;
                this.kind = kind;
            }
            listForTrip(tripId) { return this.repository.listForTripKind(tripId, this.kind); }
            get(id) { return this.repository.getKind(id, this.kind); }
            save(entity) { return this.repository.saveKind(this.kind, entity); }
            async delete(id) {
                if (await this.repository.getKind(id, this.kind))
                    await this.repository.delete(id);
            }
        }
        class PreparationRepository extends TypedWorkItemRepository {
            constructor(repository) { super(repository, "preparation"); }
        }
        Data.PreparationRepository = PreparationRepository;
        class TaskRepository extends TypedWorkItemRepository {
            constructor(repository) { super(repository, "task"); }
        }
        Data.TaskRepository = TaskRepository;
        class GoalRepository extends TypedWorkItemRepository {
            constructor(repository) { super(repository, "goal"); }
        }
        Data.GoalRepository = GoalRepository;
        Data.WorkItemRepository = WorkItemRepository;
    })(Data = TravelCompanion.Data || (TravelCompanion.Data = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Data;
    (function (Data) {
        class HabitRepository extends Data.TripScopedRepository {
            constructor(database) { super(database, Data.STORES.habits); }
            deleteWithCheckIns(id, checkIns) {
                return this.database.writeAtomically([
                    ...checkIns.map((checkIn) => ({ kind: "delete", storeName: Data.STORES.habitCheckIns, key: checkIn.id })),
                    { kind: "delete", storeName: this.store, key: id }
                ]);
            }
        }
        Data.HabitRepository = HabitRepository;
    })(Data = TravelCompanion.Data || (TravelCompanion.Data = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Data;
    (function (Data) {
        class HabitCheckInRepository extends Data.TripScopedRepository {
            constructor(database) { super(database, Data.STORES.habitCheckIns); }
            listForHabit(habitId) {
                return this.database.getAllFromIndex(this.store, "byHabitId", habitId);
            }
        }
        Data.HabitCheckInRepository = HabitCheckInRepository;
    })(Data = TravelCompanion.Data || (TravelCompanion.Data = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Data;
    (function (Data) {
        class ItemRepository extends Data.EntityRepository {
            constructor(database) { super(database, Data.STORES.items); }
        }
        Data.ItemRepository = ItemRepository;
    })(Data = TravelCompanion.Data || (TravelCompanion.Data = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Data;
    (function (Data) {
        class TripItemRepository extends Data.TripScopedRepository {
            constructor(database) { super(database, Data.STORES.tripItems); }
        }
        Data.TripItemRepository = TripItemRepository;
    })(Data = TravelCompanion.Data || (TravelCompanion.Data = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Data;
    (function (Data) {
        class PersonRepository extends Data.EntityRepository {
            constructor(database) { super(database, Data.STORES.people); }
        }
        Data.PersonRepository = PersonRepository;
    })(Data = TravelCompanion.Data || (TravelCompanion.Data = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Data;
    (function (Data) {
        class EncounterRepository extends Data.TripScopedRepository {
            constructor(database) { super(database, Data.STORES.encounters); }
            saveWithNewPerson(person, encounter) {
                return this.database.writeAtomically([
                    { kind: "put", storeName: Data.STORES.people, record: person },
                    { kind: "put", storeName: Data.STORES.encounters, record: encounter }
                ]);
            }
        }
        Data.EncounterRepository = EncounterRepository;
    })(Data = TravelCompanion.Data || (TravelCompanion.Data = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Data;
    (function (Data) {
        class PlaceRepository extends Data.EntityRepository {
            constructor(database) { super(database, Data.STORES.places); }
        }
        Data.PlaceRepository = PlaceRepository;
    })(Data = TravelCompanion.Data || (TravelCompanion.Data = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Data;
    (function (Data) {
        class PlaceVisitRepository extends Data.TripScopedRepository {
            constructor(database) { super(database, Data.STORES.placeVisits); }
            async saveWithLifecycle(visit, newPlace, oldPlaceId) {
                if (typeof this.database.savePlaceVisitLifecycle === "function")
                    return this.database.savePlaceVisitLifecycle(visit, newPlace, oldPlaceId);
                const operations = [];
                if (newPlace) operations.push({ kind: "put", storeName: Data.STORES.places, record: newPlace });
                operations.push({ kind: "put", storeName: Data.STORES.placeVisits, record: visit });
                await this.database.writeAtomically(operations);
                if (oldPlaceId && oldPlaceId !== visit.placeId && (await this.database.getAllFromIndex(Data.STORES.placeVisits, "byPlaceId", oldPlaceId)).length === 0)
                    await this.database.deleteRecord(Data.STORES.places, oldPlaceId);
            }
            async deleteWithLifecycle(visit) {
                if (typeof this.database.deletePlaceVisitLifecycle === "function")
                    return this.database.deletePlaceVisitLifecycle(visit);
                await this.database.deleteRecord(Data.STORES.placeVisits, visit.id);
                if ((await this.database.getAllFromIndex(Data.STORES.placeVisits, "byPlaceId", visit.placeId)).length === 0)
                    await this.database.deleteRecord(Data.STORES.places, visit.placeId);
            }
        }
        Data.PlaceVisitRepository = PlaceVisitRepository;
    })(Data = TravelCompanion.Data || (TravelCompanion.Data = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Data;
    (function (Data) {
        class JournalRepository extends Data.TripScopedRepository {
            constructor(database) { super(database, Data.STORES.journalEntries); }
        }
        Data.JournalRepository = JournalRepository;
    })(Data = TravelCompanion.Data || (TravelCompanion.Data = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Data;
    (function (Data) {
        class DocumentRepository extends Data.EntityRepository {
            constructor(database) { super(database, Data.STORES.documents); }
        }
        Data.DocumentRepository = DocumentRepository;
    })(Data = TravelCompanion.Data || (TravelCompanion.Data = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Data;
    (function (Data) {
        class ItineraryRepository extends Data.TripScopedRepository {
            constructor(database) { super(database, Data.STORES.itineraryEvents); }
        }
        Data.ItineraryRepository = ItineraryRepository;
    })(Data = TravelCompanion.Data || (TravelCompanion.Data = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Data;
    (function (Data) {
        class TripMoneySettingsRepository {
            constructor(database) {
                this.database = database;
            }
            get(tripId) {
                return this.database.getRecord(Data.STORES.tripMoneySettings, tripId);
            }
            async save(settings) {
                await this.database.putRecord(Data.STORES.tripMoneySettings, settings);
            }
            commitMoneyRecord(storeName, record, settings, category) {
                return this.database.writeAtomically([
                    ...(settings ? [{ kind: "put", storeName: Data.STORES.tripMoneySettings, record: settings }] : []),
                    ...(category ? [{ kind: "put", storeName: Data.STORES.expenseCategories, record: category }] : []),
                    { kind: "put", storeName, record }
                ]);
            }
            saveExpense(settings, category, expense) {
                return this.commitMoneyRecord(Data.STORES.expenses, expense, settings, category);
            }
            saveCategoryBudget(settings, category, budget) {
                return this.commitMoneyRecord(Data.STORES.categoryBudgets, budget, settings, category);
            }
            savePayable(settings, category, payable) {
                return this.commitMoneyRecord(Data.STORES.payables, payable, settings, category);
            }
            savePaidExpense(settings, payable, expense) {
                return this.database.writeAtomically([
                    ...(settings ? [{ kind: "put", storeName: Data.STORES.tripMoneySettings, record: settings }] : []),
                    { kind: "put", storeName: Data.STORES.payables, record: payable },
                    { kind: "put", storeName: Data.STORES.expenses, record: expense }
                ]);
            }
        }
        Data.TripMoneySettingsRepository = TripMoneySettingsRepository;
        class ExpenseCategoryRepository extends Data.EntityRepository {
            constructor(database) { super(database, Data.STORES.expenseCategories); }
        }
        Data.ExpenseCategoryRepository = ExpenseCategoryRepository;
        class CategoryBudgetRepository extends Data.TripScopedRepository {
            constructor(database) { super(database, Data.STORES.categoryBudgets); }
            listForCategory(categoryId) { return this.database.getAllFromIndex(this.store, "byCategoryId", categoryId); }
        }
        Data.CategoryBudgetRepository = CategoryBudgetRepository;
        class ExpenseRepository extends Data.TripScopedRepository {
            constructor(database) { super(database, Data.STORES.expenses); }
            listForCategory(categoryId) { return this.database.getAllFromIndex(this.store, "byCategoryId", categoryId); }
            deleteWithReferenceUpdates(id, itineraryEvents, payables) {
                return this.database.writeAtomically([
                    { kind: "delete", storeName: Data.STORES.expenses, key: id },
                    ...itineraryEvents.map((event) => ({ kind: "put", storeName: Data.STORES.itineraryEvents, record: event })),
                    ...payables.map((payable) => ({ kind: "put", storeName: Data.STORES.payables, record: payable }))
                ]);
            }
        }
        Data.ExpenseRepository = ExpenseRepository;
    })(Data = TravelCompanion.Data || (TravelCompanion.Data = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Data;
    (function (Data) {
        class PayableRepository extends Data.TripScopedRepository {
            constructor(database) { super(database, Data.STORES.payables); }
            listForCategory(categoryId) { return this.database.getAllFromIndex(this.store, "byCategoryId", categoryId); }
            savePaidWithExpense(payable, expense) {
                return this.database.writeAtomically([
                    { kind: "put", storeName: Data.STORES.expenses, record: expense },
                    { kind: "put", storeName: Data.STORES.payables, record: payable }
                ]);
            }
        }
        Data.PayableRepository = PayableRepository;
    })(Data = TravelCompanion.Data || (TravelCompanion.Data = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Data;
    (function (Data) {
        const DEFAULT_CURRENCY_KEY = "settings.defaultCurrency";
        class AppSettingsRepository {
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
        }
        Data.AppSettingsRepository = AppSettingsRepository;
        const BACKUP_FORMAT = "travel-companion.backup";
        const BACKUP_FORMAT_VERSION = 1;
        const BACKUP_USER_STORES = Object.freeze(Object.values(Data.STORES).filter((store) => store !== Data.STORES.appMeta));
        const BACKUP_RECORD_SCHEMAS = Object.freeze({
            [Data.STORES.trips]: { key: "id", required: ["id", "name", "kind", "startDate", "endDate", "timeZone", "createdAt", "updatedAt"], optional: [] },
            [Data.STORES.inboxItems]: { key: "id", required: ["id", "content", "createdAt", "updatedAt"], optional: [] },
            [Data.STORES.workItems]: { key: "id", required: ["id", "tripId", "kind", "title", "completed", "createdAt", "updatedAt"], optional: ["priority", "dueAt", "note"] },
            [Data.STORES.habits]: { key: "id", required: ["id", "tripId", "title", "cadence", "createdAt", "updatedAt"], optional: [] },
            [Data.STORES.habitCheckIns]: { key: "id", required: ["id", "tripId", "habitId", "date", "createdAt"], optional: [] },
            [Data.STORES.items]: { key: "id", required: ["id", "name", "category", "createdAt", "updatedAt"], optional: [] },
            [Data.STORES.tripItems]: { key: "id", required: ["id", "tripId", "itemId", "state", "quantity", "acquiredDuringTrip", "createdAt", "updatedAt"], optional: ["bag", "location", "notes"] },
            [Data.STORES.people]: { key: "id", required: ["id", "name", "createdAt", "updatedAt"], optional: ["phone", "email", "otherContact", "socialLink", "notes"] },
            [Data.STORES.encounters]: { key: "id", required: ["id", "tripId", "personId", "createdAt", "updatedAt"], optional: ["occurredAt", "place", "context", "notes", "followUpNote"] },
            [Data.STORES.itineraryEvents]: { key: "id", required: ["id", "tripId", "title", "startsAt", "personIds", "documentIds", "expenseIds", "completed", "createdAt", "updatedAt"], optional: ["location", "reminderMinutesBefore", "notes", "timeZone"] },
            [Data.STORES.documents]: { key: "id", required: ["id", "title", "kind", "reusable", "createdAt", "updatedAt"], optional: ["tripId", "referenceNumber", "externalUrl", "notes"] },
            [Data.STORES.journalEntries]: { key: "id", required: ["id", "tripId", "type", "content", "occurredAt", "createdAt", "updatedAt"], optional: ["pinnedToToday", "importantUntil"] },
            [Data.STORES.places]: { key: "id", required: ["id", "name", "createdAt", "updatedAt"], optional: [] },
            [Data.STORES.placeVisits]: { key: "id", required: ["id", "tripId", "placeId", "createdAt", "updatedAt"], optional: ["occurredAt", "context", "notes"] },
            [Data.STORES.tripMoneySettings]: { key: "tripId", required: ["tripId", "currency", "createdAt", "updatedAt"], optional: ["budgetAmount"] },
            [Data.STORES.expenseCategories]: { key: "id", required: ["id", "name", "createdAt", "updatedAt"], optional: [] },
            [Data.STORES.categoryBudgets]: { key: "id", required: ["id", "tripId", "categoryId", "amount", "createdAt", "updatedAt"], optional: [] },
            [Data.STORES.expenses]: { key: "id", required: ["id", "tripId", "amount", "occurredOn", "createdAt", "updatedAt"], optional: ["categoryId", "place", "note", "paymentMethod"] },
            [Data.STORES.payables]: { key: "id", required: ["id", "tripId", "title", "paid", "createdAt", "updatedAt"], optional: ["amount", "categoryId", "dueDate", "notes", "expenseId"] }
        });
        class BackupValidationError extends Error {
            constructor(message, details = []) {
                super(message);
                this.name = "BackupValidationError";
                this.details = details;
            }
        }
        Data.BackupValidationError = BackupValidationError;
        const backupIsObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
        const backupIsText = (value) => typeof value === "string";
        const backupIsNonEmptyText = (value) => backupIsText(value) && value.trim().length > 0;
        const backupIsInstant = (value) => backupIsText(value) && Number.isFinite(Date.parse(value));
        const backupIsDate = (value) => {
            if (!backupIsText(value) || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
            const date = new Date(`${value}T00:00:00Z`);
            return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
        };
        const backupIsTimeZone = (value) => {
            if (!backupIsNonEmptyText(value) || value.length > 64) return false;
            try { new Intl.DateTimeFormat("en-US", { timeZone: value }).format(); return true; }
            catch { return false; }
        };
        const backupIsCurrencyCode = (value) => backupIsText(value) && /^[A-Z]{3}$/.test(value);
        const backupIsTwoDecimalCurrency = (value) => {
            if (!backupIsCurrencyCode(value)) return false;
            try {
                const options = new Intl.NumberFormat("en", { style: "currency", currency: value }).resolvedOptions();
                return options.minimumFractionDigits === 2 && options.maximumFractionDigits === 2;
            }
            catch { return false; }
        };
        const backupIsFiniteNumber = (value) => typeof value === "number" && Number.isFinite(value);
        const backupIsNonNegativeNumber = (value) => backupIsFiniteNumber(value) && value >= 0 && value <= Data.DATA_LIMITS.moneyAmount;
        const backupIsPositiveNumber = (value) => backupIsFiniteNumber(value) && value > 0 && value <= Data.DATA_LIMITS.moneyAmount;
        const backupIsIdArray = (value) => Array.isArray(value) && value.every(backupIsNonEmptyText) && new Set(value).size === value.length;
        const BACKUP_TEXT_LIMITS = Object.freeze({
            [Data.STORES.trips]: { name: 120 },
            [Data.STORES.inboxItems]: { content: 1200 },
            [Data.STORES.workItems]: { title: 180, note: 1200 },
            [Data.STORES.habits]: { title: 180 },
            [Data.STORES.items]: { name: 140, category: 80 },
            [Data.STORES.tripItems]: { bag: 100, location: 120, notes: 600 },
            [Data.STORES.people]: { name: 120, phone: 80, email: 180, otherContact: 240, socialLink: 500, notes: 1500 },
            [Data.STORES.encounters]: { place: 180, context: 500, notes: 1500, followUpNote: 500 },
            [Data.STORES.itineraryEvents]: { title: 180, location: 180, notes: 1200 },
            [Data.STORES.documents]: { title: 180, referenceNumber: 180, externalUrl: 1000, notes: 1500 },
            [Data.STORES.journalEntries]: { content: 6000 },
            [Data.STORES.places]: { name: 180 },
            [Data.STORES.placeVisits]: { context: 500, notes: 1500 },
            [Data.STORES.expenseCategories]: { name: 80 },
            [Data.STORES.expenses]: { place: 180, note: 1200, paymentMethod: 100 },
            [Data.STORES.payables]: { title: 180, notes: 1200 }
        });
        const backupIsCanonicalText = (store, field, value) => {
            const limit = BACKUP_TEXT_LIMITS[store]?.[field];
            return limit !== undefined && backupIsText(value) && value.trim().length > 0 && value.length <= limit;
        };
        function backupFieldIsValid(store, field, value) {
            if (["id", "tripId", "habitId", "itemId", "personId", "placeId", "categoryId", "expenseId"].includes(field)) return backupIsNonEmptyText(value);
            if (["createdAt", "updatedAt", "startsAt", "dueAt", "occurredAt"].includes(field)) return backupIsInstant(value);
            if (["startDate", "endDate", "date", "importantUntil", "occurredOn", "dueDate"].includes(field)) return backupIsDate(value);
            if (field === "timeZone") return backupIsTimeZone(value);
            if (["completed", "acquiredDuringTrip", "reusable", "paid", "pinnedToToday"].includes(field)) return typeof value === "boolean";
            if (field === "budgetAmount") return backupIsNonNegativeNumber(value);
            if (field === "amount") return backupIsPositiveNumber(value);
            if (field === "quantity") return Number.isInteger(value) && value > 0 && value <= Data.DATA_LIMITS.tripItemQuantity;
            if (field === "reminderMinutesBefore") return [0, 15, 30, 60, 120, 1440].includes(value);
            if (["personIds", "documentIds", "expenseIds"].includes(field)) return backupIsIdArray(value);
            if (field === "currency") return backupIsCurrencyCode(value);
            if (field === "kind") {
                if (store === Data.STORES.trips) return value === "short" || value === "extended";
                if (store === Data.STORES.workItems) return value === "preparation" || value === "task" || value === "goal";
                if (store === Data.STORES.documents) return ["passport", "ticket", "booking", "insurance", "permit", "other"].includes(value);
                return backupIsNonEmptyText(value);
            }
            if (field === "cadence") return ["daily", "weekly", "flexible"].includes(value);
            if (field === "state") return ["need", "ready", "packed", "with-me", "return-packed", "home"].includes(value);
            if (field === "priority") return ["normal", "important"].includes(value);
            if (field === "type") return ["journal", "note", "decision", "reflection", "final-reflection"].includes(value);
            if (field === "email") return backupIsCanonicalText(store, field, value) && /^\S+@\S+\.\S+$/.test(value);
            if (field === "socialLink" || field === "externalUrl") {
                if (!backupIsCanonicalText(store, field, value)) return false;
                try { const url = new URL(value); return url.protocol === "http:" || url.protocol === "https:"; }
                catch { return false; }
            }
            return backupIsCanonicalText(store, field, value);
        }
        function backupValidateRecord(store, record, schema, index, errors) {
            if (!backupIsObject(record)) { errors.push(`${store}[${index}] must be an object.`); return; }
            const allowed = new Set([...schema.required, ...schema.optional]);
            for (const field of schema.required) {
                if (!Object.hasOwn(record, field)) errors.push(`${store}[${index}] is missing ${field}.`);
                else if (!backupFieldIsValid(store, field, record[field])) errors.push(`${store}[${index}].${field} has an invalid value.`);
            }
            for (const field of schema.optional) {
                if (Object.hasOwn(record, field) && record[field] !== undefined && !backupFieldIsValid(store, field, record[field])) errors.push(`${store}[${index}].${field} has an invalid value.`);
            }
            for (const field of Object.keys(record)) {
                if (!allowed.has(field)) errors.push(`${store}[${index}] contains unsupported field ${field}.`);
            }
            if (store === Data.STORES.documents) {
                if (record.reusable === false && !backupIsNonEmptyText(record.tripId)) errors.push(`${store}[${index}] trip-owned document requires tripId.`);
                if (record.reusable === true && Object.hasOwn(record, "tripId")) errors.push(`${store}[${index}] reusable document must not contain tripId.`);
            }
            if (store === Data.STORES.workItems) {
                if (record.kind !== "task" && ["priority", "dueAt", "note"].some((field) => Object.hasOwn(record, field))) errors.push(`${store}[${index}] non-task work item contains task-only fields.`);
                if (record.kind === "task" && Object.hasOwn(record, "priority") && !["normal", "important"].includes(record.priority)) errors.push(`${store}[${index}] has invalid task priority.`);
            }
            if (store === Data.STORES.trips && record.endDate < record.startDate) errors.push(`${store}[${index}] endDate is before startDate.`);
        }
        Data.BackupContract = Object.freeze({ format: BACKUP_FORMAT, formatVersion: BACKUP_FORMAT_VERSION });
        Data.BackupValidation = Object.freeze({
            validate(value) {
                const errors = [];
                if (!backupIsObject(value)) throw new BackupValidationError("Backup must be a JSON object.");
                if (value.format !== BACKUP_FORMAT) errors.push("Backup format identifier is not recognized.");
                if (value.formatVersion !== BACKUP_FORMAT_VERSION) errors.push(`Backup format version must be ${BACKUP_FORMAT_VERSION}.`);
                if (value.databaseSchemaVersion !== Data.DATABASE_VERSION) errors.push(`Backup database schema v${value.databaseSchemaVersion ?? "?"} does not match Ayana v${Data.DATABASE_VERSION}.`);
                if (!backupIsInstant(value.exportedAt)) errors.push("Backup exportedAt must be a valid timestamp.");
                if (!backupIsObject(value.settings)) errors.push("Backup settings are missing.");
                else {
                    if (!["system", "light", "dark"].includes(value.settings.themePreference)) errors.push("Backup theme preference is invalid.");
                    if (!backupIsTwoDecimalCurrency(value.settings.defaultCurrency)) errors.push("Backup default currency is invalid for Ayana's two-decimal Money model.");
                    for (const field of Object.keys(value.settings)) if (!["themePreference", "defaultCurrency"].includes(field)) errors.push(`Backup settings contain unsupported field ${field}.`);
                }
                if (!backupIsObject(value.data)) errors.push("Backup data is missing.");
                else {
                    const expected = new Set(BACKUP_USER_STORES);
                    for (const store of BACKUP_USER_STORES) {
                        if (!Array.isArray(value.data[store])) { errors.push(`Backup data.${store} must be an array.`); continue; }
                        const schema = BACKUP_RECORD_SCHEMAS[store];
                        value.data[store].forEach((record, index) => backupValidateRecord(store, record, schema, index, errors));
                        const seen = new Set();
                        for (const record of value.data[store]) {
                            const key = record?.[schema.key];
                            if (key === undefined || key === null) continue;
                            if (seen.has(key)) errors.push(`${store} contains duplicate primary key ${String(key)}.`);
                            seen.add(key);
                        }
                    }
                    for (const store of Object.keys(value.data)) if (!expected.has(store)) errors.push(`Backup contains unknown store ${store}.`);
                    const integrity = Data.Integrity.analyze(value.data);
                    for (const detail of integrity.details) errors.push(`${detail.relationship}: ${detail.reason}.`);
                }
                if (errors.length) throw new BackupValidationError(`Backup validation failed: ${errors.slice(0, 3).join(" ")}`, errors);
                return value;
            }
        });
        class BackupRepository {
            constructor(database) {
                this.database = database;
            }
            userStores() {
                return [...BACKUP_USER_STORES];
            }
            async exportData() {
                const data = {};
                await Promise.all(this.userStores().map(async (store) => { data[store] = await this.database.getAll(store); }));
                return data;
            }
            async summary() {
                const stores = this.userStores();
                const records = await Promise.all(stores.map((store) => this.database.getAll(store)));
                const tripIndex = stores.indexOf(Data.STORES.trips);
                return {
                    recordCount: records.reduce((total, entries) => total + entries.length, 0),
                    tripCount: tripIndex >= 0 ? records[tripIndex].length : 0,
                    databaseVersion: Data.DATABASE_VERSION
                };
            }
            async restoreData(data, defaultCurrency) {
                const timestamp = new Date().toISOString();
                await this.database.replaceUserDataAtomically(data, [{ key: DEFAULT_CURRENCY_KEY, value: defaultCurrency, updatedAt: timestamp }]);
            }
            backupContract() {
                return Data.BackupContract;
            }
            validateBackup(value) {
                return Data.BackupValidation.validate(value);
            }
            databaseVersion() {
                return Data.DATABASE_VERSION;
            }
        }
        Data.BackupRepository = BackupRepository;
        class StorageInfoRepository {
            constructor(database) {
                this.database = database;
            }
            healthCheck() {
                return this.database.healthCheck();
            }
        }
        Data.StorageInfoRepository = StorageInfoRepository;
    })(Data = TravelCompanion.Data || (TravelCompanion.Data = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Application;
    (function (Application) {
        class StoragePersistenceService {
            async request() {
                const storage = navigator.storage;
                if (!storage || typeof storage.persist !== "function")
                    return "unsupported";
                try {
                    if (typeof storage.persisted === "function" && (await storage.persisted())) {
                        return "granted";
                    }
                    return (await storage.persist()) ? "granted" : "not-granted";
                }
                catch {
                    return "not-granted";
                }
            }
        }
        Application.StoragePersistenceService = StoragePersistenceService;
        class StorageStatusService {
            constructor(storageInfo, persistence) {
                this.storageInfo = storageInfo;
                this.persistence = persistence;
            }
            async check() {
                const databaseOk = await this.storageInfo.healthCheck();
                const persistenceStatus = await this.persistence.request();
                return { databaseOk, persistenceStatus };
            }
        }
        Application.StorageStatusService = StorageStatusService;
    })(Application = TravelCompanion.Application || (TravelCompanion.Application = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Application;
    (function (Application) {
        let Records;
        (function (Records) {
            function createId(prefix) {
                if (typeof crypto.randomUUID === "function")
                    return crypto.randomUUID();
                return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
            }
            Records.createId = createId;
            async function require(value, message) {
                const record = await value;
                if (!record)
                    throw new Error(message);
                return record;
            }
            Records.require = require;
        })(Records = Application.Records || (Application.Records = {}));
        let Text;
        (function (Text) {
            function required(value, maxLength, emptyMessage, longMessage, makeError, collapseWhitespace = true) {
                const trimmed = value.trim();
                const normalized = collapseWhitespace ? trimmed.replace(/\s+/g, " ") : trimmed.replace(/\r\n?/g, "\n");
                if (!normalized)
                    throw makeError(emptyMessage);
                if (normalized.length > maxLength)
                    throw makeError(longMessage);
                return normalized;
            }
            Text.required = required;
            function optional(value, maxLength, longMessage, makeError, collapseWhitespace = true) {
                const trimmed = value?.trim() ?? "";
                const normalized = collapseWhitespace ? trimmed.replace(/\s+/g, " ") : trimmed.replace(/\r\n?/g, "\n");
                if (normalized.length > maxLength)
                    throw makeError(longMessage);
                return normalized || undefined;
            }
            Text.optional = optional;
            function key(value) {
                return value.trim().replace(/\s+/g, " ").toLocaleLowerCase();
            }
            Text.key = key;
            function assignOptional(target, key, value) {
                if (value !== undefined)
                    target[key] = value;
            }
            Text.assignOptional = assignOptional;
            function setOptional(target, key, value) {
                if (value === undefined)
                    delete target[key];
                else
                    target[key] = value;
            }
            Text.setOptional = setOptional;
        })(Text = Application.Text || (Application.Text = {}));
        let Reusable;
        (function (Reusable) {
            function indexByName(records, nameOf) {
                return new Map(records.map((record) => [Text.key(nameOf(record)), record]));
            }
            Reusable.indexByName = indexByName;
            async function resolveByName(name, index, create, save) {
                const key = Text.key(name);
                const existing = index.get(key);
                if (existing)
                    return { record: existing, created: false };
                const record = create();
                await save(record);
                index.set(key, record);
                return { record, created: true };
            }
            Reusable.resolveByName = resolveByName;
        })(Reusable = Application.Reusable || (Application.Reusable = {}));
        let Completion;
        (function (Completion) {
            function summarize(items) {
                const total = items.length;
                const completed = items.filter((item) => item.completed).length;
                const outstanding = total - completed;
                return {
                    total,
                    completed,
                    outstanding,
                    percent: total === 0 ? 0 : Math.round((completed / total) * 100),
                    complete: total > 0 && outstanding === 0
                };
            }
            Completion.summarize = summarize;
        })(Completion = Application.Completion || (Application.Completion = {}));
        let Dates;
        (function (Dates) {
            function isIsoDate(value) {
                if (!/^\d{4}-\d{2}-\d{2}$/.test(value))
                    return false;
                const [yearText, monthText, dayText] = value.split("-");
                const year = Number(yearText);
                const month = Number(monthText);
                const day = Number(dayText);
                const date = new Date(year, month - 1, day);
                return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
            }
            Dates.isIsoDate = isIsoDate;
            function localDateTimeToIso(value, timeZone, emptyMessage, invalidMessage, makeError) {
                const normalized = value.trim();
                if (!normalized)
                    throw makeError(emptyMessage);
                try {
                    return Application.Temporal.localDateTimeToInstant(normalized, timeZone);
                }
                catch {
                    throw makeError(invalidMessage);
                }
            }
            Dates.localDateTimeToIso = localDateTimeToIso;
            function optionalLocalDateTimeToIso(value, timeZone, invalidMessage, makeError) {
                const normalized = value?.trim();
                if (!normalized)
                    return undefined;
                try {
                    return Application.Temporal.localDateTimeToInstant(normalized, timeZone);
                }
                catch {
                    throw makeError(invalidMessage);
                }
            }
            Dates.optionalLocalDateTimeToIso = optionalLocalDateTimeToIso;
        })(Dates = Application.Dates || (Application.Dates = {}));
    })(Application = TravelCompanion.Application || (TravelCompanion.Application = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Application;
    (function (Application) {
        function normalizeCurrencyCode(value) {
            const normalized = value.trim().toUpperCase();
            return /^[A-Z]{3}$/.test(normalized) ? normalized : null;
        }
        Application.normalizeCurrencyCode = normalizeCurrencyCode;
        function normalizeTwoDecimalCurrencyCode(value) {
            const currency = normalizeCurrencyCode(value);
            if (!currency)
                return null;
            try {
                const options = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions();
                return options.minimumFractionDigits === 2 && options.maximumFractionDigits === 2 ? currency : null;
            }
            catch {
                return null;
            }
        }
        Application.normalizeTwoDecimalCurrencyCode = normalizeTwoDecimalCurrencyCode;
    })(Application = TravelCompanion.Application || (TravelCompanion.Application = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Application;
    (function (Application) {
        let Temporal;
        (function (Temporal) {
            function localIsoDate(date = new Date()) {
                const year = date.getFullYear();
                const month = String(date.getMonth() + 1).padStart(2, "0");
                const day = String(date.getDate()).padStart(2, "0");
                return `${year}-${month}-${day}`;
            }
            Temporal.localIsoDate = localIsoDate;
            function classifyTrip(trip, today = localIsoDate()) {
                if (trip.endDate < today)
                    return "past";
                if (trip.startDate > today)
                    return "upcoming";
                return "active";
            }
            Temporal.classifyTrip = classifyTrip;
            function dayDistance(start, end) {
                const [sy, sm, sd] = start.split("-").map(Number);
                const [ey, em, ed] = end.split("-").map(Number);
                return Math.round((Date.UTC(ey ?? 0, (em ?? 1) - 1, ed ?? 1) - Date.UTC(sy ?? 0, (sm ?? 1) - 1, sd ?? 1)) / 86400000);
            }
            Temporal.dayDistance = dayDistance;
            function isoDateAtNoon(value) {
                const [year, month, day] = value.split("-").map(Number);
                return new Date(year ?? 0, (month ?? 1) - 1, day ?? 1, 12);
            }
            Temporal.isoDateAtNoon = isoDateAtNoon;
            function addDays(value, days) {
                const date = isoDateAtNoon(value);
                date.setDate(date.getDate() + days);
                return localIsoDate(date);
            }
            Temporal.addDays = addDays;
            function startOfIsoWeek(value) {
                const date = isoDateAtNoon(value);
                const day = date.getDay() || 7;
                date.setDate(date.getDate() - day + 1);
                return localIsoDate(date);
            }
            Temporal.startOfIsoWeek = startOfIsoWeek;
            function systemTimeZone() {
                try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; }
                catch { return "UTC"; }
            }
            Temporal.systemTimeZone = systemTimeZone;
            function isValidTimeZone(value) {
                if (!value || typeof value !== "string") return false;
                try { new Intl.DateTimeFormat("en-US", { timeZone: value }).format(0); return true; }
                catch { return false; }
            }
            Temporal.isValidTimeZone = isValidTimeZone;
            function normalizeTimeZone(value, fallback = systemTimeZone()) {
                const normalized = value?.trim();
                if (!normalized) return fallback;
                if (!isValidTimeZone(normalized)) throw new RangeError("Invalid IANA time zone.");
                return normalized;
            }
            Temporal.normalizeTimeZone = normalizeTimeZone;
            function zonedParts(date, timeZone) {
                const formatter = new Intl.DateTimeFormat("en-CA", {
                    timeZone: normalizeTimeZone(timeZone), year: "numeric", month: "2-digit", day: "2-digit",
                    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
                });
                const parts = Object.fromEntries(formatter.formatToParts(date).filter((part) => part.type !== "literal").map((part) => [part.type, part.value]));
                return { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day), hour: Number(parts.hour), minute: Number(parts.minute), second: Number(parts.second) };
            }
            Temporal.zonedParts = zonedParts;
            function dateInTimeZone(date = new Date(), timeZone = systemTimeZone()) {
                const parts = zonedParts(date, timeZone);
                const pad = (value) => String(value).padStart(2, "0");
                return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
            }
            Temporal.dateInTimeZone = dateInTimeZone;
            function instantToTripLocal(instant, timeZone = systemTimeZone()) {
                if (!instant) return "";
                const date = instant instanceof Date ? instant : new Date(instant);
                if (Number.isNaN(date.getTime())) return "";
                const parts = zonedParts(date, timeZone);
                const pad = (value) => String(value).padStart(2, "0");
                return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}T${pad(parts.hour)}:${pad(parts.minute)}`;
            }
            Temporal.instantToTripLocal = instantToTripLocal;
            function offsetMilliseconds(date, timeZone) {
                const parts = zonedParts(date, timeZone);
                return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second) - Math.floor(date.getTime() / 1000) * 1000;
            }
            function parseLocalDateTime(value) {
                const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
                if (!match) throw new RangeError("Invalid local date-time.");
                const [year, month, day, hour, minute] = match.slice(1, 6).map(Number);
                const second = Number(match[6] ?? "0");
                const check = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
                if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day || check.getUTCHours() !== hour || check.getUTCMinutes() !== minute || check.getUTCSeconds() !== second)
                    throw new RangeError("Invalid local date-time.");
                return { year, month, day, hour, minute, second };
            }
            function localDateTimeToInstant(value, timeZone = systemTimeZone()) {
                const zone = normalizeTimeZone(timeZone);
                const target = parseLocalDateTime(value);
                const localUtc = Date.UTC(target.year, target.month - 1, target.day, target.hour, target.minute, target.second);
                const probes = [-86400000, -43200000, 0, 43200000, 86400000].map((delta) => new Date(localUtc + delta));
                const offsets = [...new Set(probes.map((probe) => offsetMilliseconds(probe, zone)))];
                const matches = offsets.map((offset) => new Date(localUtc - offset)).filter((candidate) => {
                    const parts = zonedParts(candidate, zone);
                    return parts.year === target.year && parts.month === target.month && parts.day === target.day && parts.hour === target.hour && parts.minute === target.minute && parts.second === target.second;
                }).sort((a, b) => a.getTime() - b.getTime());
                if (!matches.length) throw new RangeError("This local time does not exist in the selected time zone.");
                return matches[0].toISOString();
            }
            Temporal.localDateTimeToInstant = localDateTimeToInstant;
            function resolveEventTimeZone(event, trip) {
                return normalizeTimeZone(event?.timeZone, normalizeTimeZone(trip?.timeZone));
            }
            Temporal.resolveEventTimeZone = resolveEventTimeZone;
            function formatTripDateTime(instant, timeZone, options) {
                return new Intl.DateTimeFormat(undefined, { ...options, timeZone: normalizeTimeZone(timeZone) }).format(new Date(instant));
            }
            Temporal.formatTripDateTime = formatTripDateTime;
        })(Temporal = Application.Temporal || (Application.Temporal = {}));
    })(Application = TravelCompanion.Application || (TravelCompanion.Application = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Application;
    (function (Application) {
        const TRIP_SNAPSHOT_PROFILES = Object.freeze({
            plan: ["preparationTasks", "tasks", "items", "tripItems", "itineraryEvents", "people", "documents", "goals", "habits", "habitCheckIns", "moneySettings", "expenseCategories", "categoryBudgets", "expenses", "payables", "defaultCurrency"],
            itinerary: ["itineraryEvents", "people", "documents", "moneySettings", "expenseCategories", "categoryBudgets", "expenses", "payables", "defaultCurrency"],
            travel: ["preparationTasks", "tasks", "items", "tripItems", "itineraryEvents", "people", "documents", "goals", "habits", "habitCheckIns", "journalEntries", "moneySettings", "expenseCategories", "categoryBudgets", "expenses", "payables", "defaultCurrency"],
            return: ["preparationTasks", "tasks", "items", "tripItems", "itineraryEvents", "people", "documents", "habits", "habitCheckIns", "moneySettings", "expenseCategories", "categoryBudgets", "expenses", "payables", "defaultCurrency"],
            remember: ["journalEntries", "encounters", "people", "placeVisits", "places", "preparationTasks", "tasks", "items", "tripItems", "itineraryEvents", "habits", "habitCheckIns", "moneySettings", "expenseCategories", "categoryBudgets", "expenses", "payables", "defaultCurrency"],
            "remember-content": ["journalEntries", "encounters", "people", "placeVisits", "places"],
            money: ["preparationTasks", "tasks", "items", "tripItems", "itineraryEvents", "habits", "habitCheckIns", "moneySettings", "expenseCategories", "categoryBudgets", "expenses", "payables", "defaultCurrency"],
            today: ["preparationTasks", "tasks", "items", "tripItems", "itineraryEvents", "people", "documents", "goals", "habits", "habitCheckIns", "journalEntries", "moneySettings", "expenseCategories", "categoryBudgets", "expenses", "payables", "defaultCurrency"],
        });
        const TRIP_SNAPSHOT_SHARED_FIELDS = new Set(["items", "people", "places", "documents", "expenseCategories", "defaultCurrency"]);
        class TripSnapshotLoader {
            constructor(repositories) {
                this.repositories = repositories;
            }
            async load(tripId, profile) {
                const fields = this.fields(profile);
                const shared = await this.loadShared(fields);
                return this.loadTrip(tripId, fields, shared);
            }
            async loadMany(tripIds, profile) {
                const uniqueTripIds = [...new Set(tripIds)];
                if (uniqueTripIds.length === 0)
                    return new Map();
                const fields = this.fields(profile);
                const shared = await this.loadShared(fields);
                const snapshots = await Promise.all(uniqueTripIds.map((tripId) => this.loadTrip(tripId, fields, shared)));
                return new Map(snapshots.map((snapshot) => [snapshot.tripId, snapshot]));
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
                    moneySettings: undefined,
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
                    if (!fields.has(field))
                        return;
                    jobs.push(Promise.resolve(job()).then((value) => { shared[field] = value; }));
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
                    if (!fields.has(field) || TRIP_SNAPSHOT_SHARED_FIELDS.has(field))
                        return;
                    jobs.push(Promise.resolve(job()).then((value) => { snapshot[field] = value; }));
                };
                const finiteWorkFields = ["preparationTasks", "tasks", "goals"].filter((field) => fields.has(field));
                if (finiteWorkFields.length) {
                    jobs.push(Promise.resolve(this.repositories.workItems.listForTrip(tripId)).then((workItems) => {
                        if (fields.has("preparationTasks")) snapshot.preparationTasks = workItems.filter((item) => item.kind === "preparation").map(({ kind: _kind, ...item }) => item);
                        if (fields.has("tasks")) snapshot.tasks = workItems.filter((item) => item.kind === "task").map(({ kind: _kind, ...item }) => item);
                        if (fields.has("goals")) snapshot.goals = workItems.filter((item) => item.kind === "goal").map(({ kind: _kind, ...item }) => item);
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
        }
        Application.TripSnapshotLoader = TripSnapshotLoader;
        let TripSelectors;
        (function (TripSelectors) {
            const PACKING_STATE_ORDER = ["need", "ready", "packed", "with-me", "return-packed", "home"];
            function selectPreparation(snapshot) {
                const items = [...snapshot.preparationTasks].sort((a, b) => {
                    if (a.completed !== b.completed)
                        return a.completed ? 1 : -1;
                    const byCreated = a.createdAt.localeCompare(b.createdAt);
                    if (byCreated !== 0)
                        return byCreated;
                    return a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
                });
                const base = Application.Completion.summarize(items);
                return {
                    items,
                    summary: {
                        total: base.total,
                        completed: base.completed,
                        outstanding: base.outstanding,
                        completionPercent: base.percent,
                        complete: base.complete
                    }
                };
            }
            TripSelectors.selectPreparation = selectPreparation;
            function selectTasks(snapshot) {
                const tasks = [...(snapshot.tasks ?? [])].sort((a, b) => {
                    if (a.completed !== b.completed) return a.completed ? 1 : -1;
                    if ((a.priority === "important") !== (b.priority === "important")) return a.priority === "important" ? -1 : 1;
                    const dueA = a.dueAt ?? "9999-12-31T23:59:59.999Z";
                    const dueB = b.dueAt ?? "9999-12-31T23:59:59.999Z";
                    const byDue = dueA.localeCompare(dueB);
                    if (byDue !== 0) return byDue;
                    const byCreated = a.createdAt.localeCompare(b.createdAt);
                    return byCreated || a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
                });
                const base = Application.Completion.summarize(tasks);
                return {
                    items: tasks,
                    summary: {
                        total: base.total,
                        completed: base.completed,
                        outstanding: base.outstanding,
                        completionPercent: base.percent,
                        importantOutstanding: tasks.filter((task) => !task.completed && task.priority === "important").length,
                        scheduledOutstanding: tasks.filter((task) => !task.completed && Boolean(task.dueAt)).length,
                        complete: base.complete
                    }
                };
            }
            TripSelectors.selectTasks = selectTasks;
            function selectPacking(snapshot) {
                const itemsById = new Map(snapshot.items.map((item) => [item.id, item]));
                const rank = new Map(PACKING_STATE_ORDER.map((state, index) => [state, index]));
                const entries = snapshot.tripItems
                    .map((tripItem) => {
                    const item = itemsById.get(tripItem.itemId);
                    return item ? { item, tripItem } : null;
                })
                    .filter((entry) => entry !== null)
                    .sort((a, b) => {
                    const stateDifference = (rank.get(a.tripItem.state) ?? 99) - (rank.get(b.tripItem.state) ?? 99);
                    return stateDifference || a.item.name.localeCompare(b.item.name, undefined, { sensitivity: "base" });
                });
                const onTripIds = new Set(entries.map((entry) => entry.item.id));
                const counts = { need: 0, ready: 0, packed: 0, "with-me": 0, "return-packed": 0, home: 0 };
                entries.forEach(({ tripItem }) => { counts[tripItem.state] += 1; });
                const total = entries.length;
                const notPacked = counts.need + counts.ready;
                const departureReady = total - notPacked;
                return {
                    entries,
                    library: [...snapshot.items]
                        .sort((a, b) => Application.ItemCategories.value(a).localeCompare(Application.ItemCategories.value(b), undefined, { sensitivity: "base" }) || a.name.localeCompare(b.name, undefined, { sensitivity: "base" }))
                        .map((item) => ({ item, onTrip: onTripIds.has(item.id) })),
                    categories: Application.ItemCategories.list(snapshot.items),
                    summary: { total, notPacked, departureReady, completionPercent: total === 0 ? 0 : Math.round((departureReady / total) * 100), counts }
                };
            }
            TripSelectors.selectPacking = selectPacking;
            function selectGoalsHabits(snapshot) {
                const goals = [...snapshot.goals].sort((a, b) => {
                    if (a.completed !== b.completed)
                        return a.completed ? 1 : -1;
                    const byCreated = a.createdAt.localeCompare(b.createdAt);
                    return byCreated || a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
                });
                const cadenceRank = { daily: 0, weekly: 1, flexible: 2 };
                const habits = [...snapshot.habits].sort((a, b) => {
                    const cadence = cadenceRank[a.cadence] - cadenceRank[b.cadence];
                    if (cadence !== 0)
                        return cadence;
                    const byCreated = a.createdAt.localeCompare(b.createdAt);
                    return byCreated || a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
                });
                const goalSummary = Application.Completion.summarize(goals);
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
            TripSelectors.selectGoalsHabits = selectGoalsHabits;
            function selectMoney(snapshot, now, timeZone = Application.Temporal.systemTimeZone()) {
                if (snapshot.moneyCatalog)
                    return snapshot.moneyCatalog;
                const settings = snapshot.moneySettings ?? {
                    tripId: snapshot.tripId,
                    currency: snapshot.defaultCurrency || "INR",
                    createdAt: now.toISOString(),
                    updatedAt: now.toISOString()
                };
                const categoryById = new Map(snapshot.expenseCategories.map((category) => [category.id, category]));
                const expenseEntries = snapshot.expenses
                    .map((expense) => {
                    const category = expense.categoryId ? categoryById.get(expense.categoryId) : undefined;
                    return category ? { expense, category } : { expense };
                })
                    .sort((a, b) => b.expense.occurredOn.localeCompare(a.expense.occurredOn) || b.expense.createdAt.localeCompare(a.expense.createdAt));
                const expenseById = new Map(snapshot.expenses.map((expense) => [expense.id, expense]));
                const payableEntries = snapshot.payables
                    .map((payable) => {
                    const category = payable.categoryId ? categoryById.get(payable.categoryId) : undefined;
                    const linkedExpense = payable.expenseId ? expenseById.get(payable.expenseId) : undefined;
                    return { payable, ...(category ? { category } : {}), ...(linkedExpense ? { linkedExpense } : {}) };
                })
                    .sort((a, b) => Number(a.payable.paid) - Number(b.payable.paid) || (a.payable.dueDate ?? "9999-12-31").localeCompare(b.payable.dueDate ?? "9999-12-31") || a.payable.title.localeCompare(b.payable.title));
                const actualByCategory = new Map();
                let uncategorizedActual = 0;
                snapshot.expenses.forEach((expense) => {
                    if (!expense.categoryId) {
                        uncategorizedActual += expense.amount;
                        return;
                    }
                    actualByCategory.set(expense.categoryId, (actualByCategory.get(expense.categoryId) ?? 0) + expense.amount);
                });
                const budgetByCategory = new Map(snapshot.categoryBudgets.map((budget) => [budget.categoryId, budget]));
                const relevantCategoryIds = new Set([
                    ...snapshot.categoryBudgets.map((budget) => budget.categoryId),
                    ...snapshot.expenses.flatMap((expense) => expense.categoryId ? [expense.categoryId] : [])
                ]);
                const categorySummaries = [...relevantCategoryIds]
                    .map((categoryId) => {
                    const category = categoryById.get(categoryId);
                    if (!category)
                        return null;
                    const budget = budgetByCategory.get(categoryId);
                    const actual = actualByCategory.get(categoryId) ?? 0;
                    return { category, ...(budget ? { budget } : {}), actual, ...(budget ? { remaining: budget.amount - actual } : {}) };
                })
                    .filter((entry) => entry !== null)
                    .sort((a, b) => a.category.name.localeCompare(b.category.name, undefined, { sensitivity: "base" }));
                const categoryManagement = snapshot.expenseCategories
                    .map((category) => {
                        const budgetCount = snapshot.categoryBudgets.filter((budget) => budget.categoryId === category.id).length;
                        const expenseCount = snapshot.expenses.filter((expense) => expense.categoryId === category.id).length;
                        const payableCount = snapshot.payables.filter((payable) => payable.categoryId === category.id).length;
                        return { category, budgetCount, expenseCount, payableCount, referenceCount: budgetCount + expenseCount + payableCount };
                    })
                    .sort((a, b) => a.category.name.localeCompare(b.category.name, undefined, { sensitivity: "base" }));
                const actual = snapshot.expenses.reduce((sum, expense) => sum + expense.amount, 0);
                const allocated = snapshot.categoryBudgets.reduce((sum, budget) => sum + budget.amount, 0);
                const spentToday = snapshot.expenses
                    .filter((expense) => expense.occurredOn === Application.Temporal.dateInTimeZone(now, timeZone))
                    .reduce((sum, expense) => sum + expense.amount, 0);
                const outstandingPayables = snapshot.payables.filter((payable) => !payable.paid);
                const currencyLocked = settings.budgetAmount !== undefined || snapshot.categoryBudgets.length > 0 || snapshot.expenses.length > 0 || snapshot.payables.length > 0;
                const summary = {
                    actual,
                    allocated,
                    spentToday,
                    payableCount: outstandingPayables.length,
                    payableAmount: outstandingPayables.reduce((sum, payable) => sum + (payable.amount ?? 0), 0)
                };
                if (settings.budgetAmount !== undefined) {
                    summary.planned = settings.budgetAmount;
                    summary.remaining = settings.budgetAmount - actual;
                }
                return {
                    tripId: snapshot.tripId,
                    settings,
                    expenses: expenseEntries,
                    payables: payableEntries,
                    categories: [...snapshot.expenseCategories].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" })),
                    categorySummaries,
                    categoryManagement,
                    uncategorizedActual,
                    currencyLocked,
                    summary
                };
            }
            TripSelectors.selectMoneySummary = selectMoney;
            function selectItinerary(snapshot, now, trip) {
                const timeZone = trip?.timeZone ?? Application.Temporal.systemTimeZone();
                const money = selectMoney(snapshot, now, timeZone);
                const peopleById = new Map(snapshot.people.map((person) => [person.id, person]));
                const documentsById = new Map(snapshot.documents.map((document) => [document.id, document]));
                const expensesById = new Map(money.expenses.map((entry) => [entry.expense.id, entry]));
                const events = [...snapshot.itineraryEvents];
                const entries = events
                    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
                    .map((event) => ({
                    event,
                    timeZone: Application.Temporal.resolveEventTimeZone(event, trip),
                    people: event.personIds.map((id) => peopleById.get(id)).filter((item) => Boolean(item)),
                    documents: event.documentIds.map((id) => documentsById.get(id)).filter((item) => Boolean(item)),
                    expenses: (event.expenseIds ?? []).map((id) => expensesById.get(id)).filter((item) => Boolean(item))
                }));
                const upcoming = events.filter((event) => !event.completed && event.startsAt >= now.toISOString());
                const summary = {
                    total: events.length,
                    completed: events.filter((event) => Boolean(event.completed)).length,
                    upcoming: upcoming.length,
                    past: events.filter((event) => event.startsAt < now.toISOString()).length
                };
                if (upcoming[0]) {
                    summary.nextStartsAt = upcoming[0].startsAt;
                    summary.nextTimeZone = Application.Temporal.resolveEventTimeZone(upcoming[0], trip);
                }
                const peopleOptions = [...snapshot.people].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) || a.id.localeCompare(b.id));
                return { entries, peopleOptions, expenseOptions: money.expenses, summary, timeZone };
            }
            TripSelectors.selectItinerary = selectItinerary;
            function selectRemember(snapshot, trip) {
                const peopleById = new Map(snapshot.people.map((person) => [person.id, person]));
                const placesById = new Map(snapshot.places.map((place) => [place.id, place]));
                const sortedJournal = [...snapshot.journalEntries].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
                const finalReflection = sortedJournal.find((entry) => entry.type === "final-reflection");
                const regularJournal = sortedJournal.filter((entry) => entry.type !== "final-reflection");
                const dateDesc = (aDate, aCreated, bDate, bCreated) => (bDate ?? bCreated).localeCompare(aDate ?? aCreated);
                const encounterEntries = snapshot.encounters
                    .map((encounter) => ({ encounter, person: peopleById.get(encounter.personId) }))
                    .filter((entry) => Boolean(entry.person))
                    .sort((a, b) => dateDesc(a.encounter.occurredAt, a.encounter.createdAt, b.encounter.occurredAt, b.encounter.createdAt));
                const placeEntries = snapshot.placeVisits
                    .map((visit) => ({ visit, place: placesById.get(visit.placeId) }))
                    .filter((entry) => Boolean(entry.place))
                    .sort((a, b) => dateDesc(a.visit.occurredAt, a.visit.createdAt, b.visit.occurredAt, b.visit.createdAt));
                const catalog = {
                    timeZone: trip?.timeZone ?? Application.Temporal.systemTimeZone(),
                    journalEntries: regularJournal,
                    encounters: encounterEntries,
                    places: placeEntries,
                    peopleOptions: [...snapshot.people].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) || a.id.localeCompare(b.id)),
                    placeOptions: [...snapshot.places].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) || a.id.localeCompare(b.id)),
                    summary: { journalEntries: regularJournal.length, peopleMet: encounterEntries.length, placesVisited: placeEntries.length, hasFinalReflection: Boolean(finalReflection) }
                };
                if (finalReflection)
                    catalog.finalReflection = finalReflection;
                return catalog;
            }
            TripSelectors.selectRemember = selectRemember;
            function selectImportantNotes(snapshot, today) {
                return snapshot.journalEntries
                    .filter((entry) => entry.type !== "final-reflection" && entry.pinnedToToday && (!entry.importantUntil || entry.importantUntil >= today))
                    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
            }
            function taskDueDate(task, timeZone) {
                return task.dueAt ? Application.Temporal.dateInTimeZone(new Date(task.dueAt), timeZone) : undefined;
            }
            function payableDueBy(payable, cutoff) {
                return !payable.paid && Boolean(payable.dueDate) && payable.dueDate <= cutoff;
            }
            function activeReminderCount(snapshot, now) {
                return (snapshot.itineraryEvents ?? []).filter((event) => {
                    if (event.completed || event.reminderMinutesBefore === undefined) return false;
                    const start = new Date(event.startsAt).getTime();
                    const trigger = start - (event.reminderMinutesBefore ?? 0) * 60000;
                    const visibleUntil = (event.reminderMinutesBefore ?? 0) === 0 ? start + 15 * 60000 : start;
                    return now.getTime() >= trigger && now.getTime() <= visibleUntil;
                }).length;
            }
            function selectTripStatus(snapshot, trip, reference = new Date()) {
                const now = reference instanceof Date ? reference : Application.Temporal.isoDateAtNoon(reference);
                const timeZone = trip.timeZone ?? Application.Temporal.systemTimeZone();
                const today = Application.Temporal.dateInTimeZone(now, timeZone);
                const temporal = Application.Temporal.classifyTrip(trip, today);
                const phase = temporal === "upcoming" ? "departure" : temporal === "past" ? "closure" : today === trip.endDate ? "return" : "active";
                const preparation = selectPreparation(snapshot);
                const tasks = selectTasks(snapshot);
                const packing = selectPacking(snapshot);
                const money = selectMoney(snapshot, now, timeZone);
                const preparationOutstanding = preparation.items.filter((task) => !task.completed).length;
                const packingDepartureOutstanding = packing.entries.filter(({ tripItem }) => tripItem.state === "need" || tripItem.state === "ready").length;
                const packingActiveAttention = packing.entries.filter(({ tripItem }) => tripItem.state === "need" || tripItem.state === "ready" || tripItem.state === "packed").length;
                const returnItemOutstanding = packing.entries.filter(({ tripItem }) => tripItem.state === "with-me" || tripItem.state === "packed").length;
                const closureItemOutstanding = packing.entries.filter(({ tripItem }) => tripItem.state === "packed" || tripItem.state === "with-me" || tripItem.state === "return-packed").length;
                const openTasks = tasks.items.filter((task) => !task.completed);
                const departureTaskOutstanding = openTasks.filter((task) => { const due = taskDueDate(task, timeZone); return Boolean(due) && due <= trip.startDate; }).length;
                const activeTaskOutstanding = openTasks.filter((task) => { const due = taskDueDate(task, timeZone); return Boolean(due) && due <= today; }).length;
                const returnTaskOutstanding = openTasks.filter((task) => { const due = taskDueDate(task, timeZone); return Boolean(due) && due <= trip.endDate; }).length;
                const closureTaskOutstanding = openTasks.length;
                const payables = money.payables.map((entry) => entry.payable);
                const payablesOutstanding = payables.filter((payable) => !payable.paid).length;
                const departurePayablesOutstanding = payables.filter((payable) => payableDueBy(payable, trip.startDate)).length;
                const activePayablesOutstanding = payables.filter((payable) => payableDueBy(payable, today)).length;
                const returnPayablesOutstanding = payables.filter((payable) => !payable.paid && (!payable.dueDate || payable.dueDate <= trip.endDate)).length;
                const dueHabits = phase === "active" ? habitStatuses(snapshot.habits ?? [], snapshot.habitCheckIns ?? [], today, true) : [];
                const habitsOutstanding = dueHabits.filter((habit) => habit.due && !habit.satisfied).length;
                const remindersOutstanding = phase === "active" ? activeReminderCount(snapshot, now) : 0;
                const overBudget = phase === "active" && money.summary.remaining !== undefined && money.summary.remaining < 0;
                const issues = [];
                let status = "in-progress";
                if (phase === "departure") {
                    if (preparationOutstanding) issues.push(`${preparationOutstanding} preparation ${preparationOutstanding === 1 ? "task" : "tasks"}`);
                    if (packingDepartureOutstanding) issues.push(`${packingDepartureOutstanding} ${packingDepartureOutstanding === 1 ? "item" : "items"} not departure-ready`);
                    if (departureTaskOutstanding) issues.push(`${departureTaskOutstanding} ${departureTaskOutstanding === 1 ? "task" : "tasks"} due by departure`);
                    if (departurePayablesOutstanding) issues.push(`${departurePayablesOutstanding} ${departurePayablesOutstanding === 1 ? "payment" : "payments"} due by departure`);
                    const relevantTotal = preparation.items.length + packing.entries.length
                        + tasks.items.filter((task) => { const due = taskDueDate(task, timeZone); return Boolean(due) && due <= trip.startDate; }).length
                        + payables.filter((payable) => Boolean(payable.dueDate) && payable.dueDate <= trip.startDate).length;
                    status = relevantTotal === 0 ? "not-started" : issues.length === 0 ? "ready" : "needs-attention";
                }
                else if (phase === "active") {
                    if (preparationOutstanding) issues.push(`${preparationOutstanding} unresolved preparation ${preparationOutstanding === 1 ? "item" : "items"}`);
                    if (activeTaskOutstanding) issues.push(`${activeTaskOutstanding} due ${activeTaskOutstanding === 1 ? "task" : "tasks"}`);
                    if (habitsOutstanding) issues.push(`${habitsOutstanding} due ${habitsOutstanding === 1 ? "habit" : "habits"}`);
                    if (packingActiveAttention) issues.push(`${packingActiveAttention} ${packingActiveAttention === 1 ? "item needs" : "items need"} attention`);
                    if (remindersOutstanding) issues.push(`${remindersOutstanding} active ${remindersOutstanding === 1 ? "reminder" : "reminders"}`);
                    if (activePayablesOutstanding) issues.push(`${activePayablesOutstanding} due ${activePayablesOutstanding === 1 ? "payment" : "payments"}`);
                    if (overBudget) issues.push("trip budget exceeded");
                    status = issues.length ? "needs-attention" : "in-progress";
                }
                else if (phase === "return") {
                    if (returnItemOutstanding) issues.push(`${returnItemOutstanding} ${returnItemOutstanding === 1 ? "item" : "items"} still need return action`);
                    if (returnTaskOutstanding) issues.push(`${returnTaskOutstanding} ${returnTaskOutstanding === 1 ? "task" : "tasks"} due by return`);
                    if (returnPayablesOutstanding) issues.push(`${returnPayablesOutstanding} ${returnPayablesOutstanding === 1 ? "payment" : "payments"} due by return`);
                    status = issues.length ? "needs-attention" : "ready";
                }
                else {
                    if (closureItemOutstanding) issues.push(`${closureItemOutstanding} carried ${closureItemOutstanding === 1 ? "item is" : "items are"} not confirmed home`);
                    if (closureTaskOutstanding) issues.push(`${closureTaskOutstanding} open ${closureTaskOutstanding === 1 ? "task" : "tasks"}`);
                    if (payablesOutstanding) issues.push(`${payablesOutstanding} outstanding ${payablesOutstanding === 1 ? "payment" : "payments"}`);
                    status = issues.length ? "needs-attention" : "complete";
                }
                return {
                    status, phase, issues,
                    preparationTotal: preparation.items.length, preparationOutstanding,
                    packingTotal: packing.entries.length,
                    packingOutstanding: phase === "departure" ? packingDepartureOutstanding : phase === "active" ? packingActiveAttention : phase === "return" ? returnItemOutstanding : closureItemOutstanding,
                    tasksTotal: tasks.items.length,
                    tasksOutstanding: phase === "departure" ? departureTaskOutstanding : phase === "active" ? activeTaskOutstanding : phase === "return" ? returnTaskOutstanding : closureTaskOutstanding,
                    habitsOutstanding, remindersOutstanding,
                    payablesTotal: payables.length,
                    payablesOutstanding: phase === "departure" ? departurePayablesOutstanding : phase === "active" ? activePayablesOutstanding : phase === "return" ? returnPayablesOutstanding : payablesOutstanding,
                    spentToday: money.summary.spentToday,
                    remainingBudget: money.summary.remaining
                };
            }
            function inHabitPeriod(checkInDate, referenceDate, cadence) {
                if (cadence === "daily" || cadence === "flexible")
                    return checkInDate === referenceDate;
                const start = Application.Temporal.startOfIsoWeek(referenceDate);
                const end = Application.Temporal.addDays(start, 6);
                return checkInDate >= start && checkInDate <= end;
            }
            function habitStatuses(habits, checkIns, today, active) {
                const rank = { daily: 0, weekly: 1, flexible: 2 };
                return [...habits]
                    .sort((a, b) => rank[a.cadence] - rank[b.cadence] || a.title.localeCompare(b.title, undefined, { sensitivity: "base" }))
                    .map((habit) => ({
                    habit,
                    satisfied: checkIns.some((checkIn) => checkIn.habitId === habit.id && inHabitPeriod(checkIn.date, today, habit.cadence)),
                    due: active && habit.cadence !== "flexible",
                    periodLabel: habit.cadence === "daily" ? "Today" : habit.cadence === "weekly" ? "This week" : "Optional today"
                }));
            }
            function selectTravel(snapshot, trip, now) {
                const timeZone = trip.timeZone ?? Application.Temporal.systemTimeZone();
                const today = Application.Temporal.dateInTimeZone(now, timeZone);
                const preparation = selectPreparation(snapshot);
                const tasks = selectTasks(snapshot);
                const packing = selectPacking(snapshot);
                const itinerary = selectItinerary(snapshot, now, trip);
                const goalsHabits = selectGoalsHabits(snapshot);
                const money = selectMoney(snapshot, now, timeZone);
                const tripStatus = selectTripStatus(snapshot, trip, now);
                const importantNotes = selectImportantNotes(snapshot, today);
                const status = Application.Temporal.classifyTrip(trip, today);
                const active = status === "active";
                const todayEvents = itinerary.entries.filter((entry) => Application.Temporal.dateInTimeZone(new Date(entry.event.startsAt), entry.timeZone) === today);
                const upcoming = itinerary.entries.filter((entry) => !entry.event.completed && new Date(entry.event.startsAt).getTime() >= now.getTime());
                const upcomingEvents = upcoming.filter((entry) => Application.Temporal.dateInTimeZone(new Date(entry.event.startsAt), entry.timeZone) !== today).slice(0, 4);
                const preparationOutstanding = preparation.items.filter((task) => !task.completed);
                const preparationCompleted = preparation.items.filter((task) => task.completed);
                const tasksOutstanding = tasks.items.filter((task) => !task.completed);
                const tasksCompleted = tasks.items.filter((task) => task.completed);
                const goalsOutstanding = goalsHabits.goals.filter((goal) => !goal.completed);
                const goalsCompleted = goalsHabits.goals.filter((goal) => goal.completed);
                const habits = habitStatuses(goalsHabits.habits, snapshot.habitCheckIns, today, active);
                const packingAttention = packing.entries.filter(({ tripItem }) => tripItem.state === "need" || tripItem.state === "ready" || tripItem.state === "packed");
                const withMe = packing.entries.filter(({ tripItem }) => tripItem.state === "with-me");
                const activeReminders = itinerary.entries
                    .filter((entry) => !entry.event.completed && entry.event.reminderMinutesBefore !== undefined)
                    .map((entry) => {
                    const start = new Date(entry.event.startsAt).getTime();
                    const reminderMinutes = entry.event.reminderMinutesBefore ?? 0;
                    const trigger = start - reminderMinutes * 60000;
                    const visibleUntil = reminderMinutes === 0 ? start + 15 * 60000 : start;
                    if (now.getTime() < trigger || now.getTime() > visibleUntil) return null;
                    return { entry, triggerAt: new Date(trigger).toISOString(), minutesUntilStart: Math.max(0, Math.ceil((start - now.getTime()) / 60000)) };
                })
                    .filter((item) => item !== null)
                    .sort((a, b) => a.entry.event.startsAt.localeCompare(b.entry.event.startsAt));
                const duePayables = money.payables.filter(({ payable }) => !payable.paid && Boolean(payable.dueDate) && payable.dueDate <= today);
                const dueHabits = habits.filter((habit) => habit.due);
                const summary = {
                    taskCount: tasksOutstanding.length,
                    goalCount: goalsOutstanding.length,
                    preparationAttentionCount: preparationOutstanding.length,
                    habitsDue: dueHabits.length,
                    habitsSatisfied: dueHabits.filter((habit) => habit.satisfied).length,
                    itemAttentionCount: packingAttention.length,
                    withMeCount: withMe.length,
                    reminderCount: activeReminders.length,
                    importantNoteCount: importantNotes.length,
                    spentToday: money.summary.spentToday,
                    payableDueCount: duePayables.length
                };
                if (money.summary.remaining !== undefined) summary.remainingBudget = money.summary.remaining;
                if (upcoming[0]) summary.nextEvent = upcoming[0];
                const context = { status, today, dayCount: Application.Temporal.dayDistance(trip.startDate, trip.endDate) + 1 };
                if (active) context.dayNumber = Application.Temporal.dayDistance(trip.startDate, today) + 1;
                return { trip, context, summary, todayEvents, upcomingEvents, preparationOutstanding, preparationCompleted, tasksOutstanding, tasksCompleted, goalsOutstanding, goalsCompleted, habits, packingAttention, withMe, activeReminders, importantNotes, duePayables, money, tripStatus };
            }
            TripSelectors.selectTravel = selectTravel;
            function selectReturn(snapshot, trip, now) {
                const timeZone = trip.timeZone ?? Application.Temporal.systemTimeZone();
                const tasks = selectTasks(snapshot);
                const packing = selectPacking(snapshot);
                const itinerary = selectItinerary(snapshot, now, trip);
                const money = selectMoney(snapshot, now, timeZone);
                const today = Application.Temporal.dateInTimeZone(now, timeZone);
                const needsReturnPacking = packing.entries.filter(({ tripItem }) => tripItem.state === "with-me");
                const returnPacked = packing.entries.filter(({ tripItem }) => tripItem.state === "return-packed");
                const home = packing.entries.filter(({ tripItem }) => tripItem.state === "home");
                const needsStatus = packing.entries.filter(({ tripItem }) => tripItem.state === "packed");
                const notCarried = packing.entries.filter(({ tripItem }) => tripItem.state === "need" || tripItem.state === "ready");
                const tasksOutstanding = tasks.items.filter((task) => !task.completed);
                const tasksCompleted = tasks.items.filter((task) => task.completed);
                const outstandingPayables = money.payables.filter(({ payable }) => !payable.paid && (!payable.dueDate || payable.dueDate <= trip.endDate));
                const duePayables = outstandingPayables.filter(({ payable }) => Boolean(payable.dueDate) && payable.dueDate <= trip.endDate);
                const departureEvents = itinerary.entries.filter((entry) => Application.Temporal.dateInTimeZone(new Date(entry.event.startsAt), entry.timeZone) === trip.endDate);
                const trackedItems = needsStatus.length + needsReturnPacking.length + returnPacked.length + home.length;
                const obligations = tasksOutstanding.length + outstandingPayables.length;
                const attention = needsStatus.length + needsReturnPacking.length + returnPacked.length + tasksOutstanding.length + outstandingPayables.length;
                return {
                    trip,
                    context: { status: Application.Temporal.classifyTrip(trip, today), today, dayOffset: Application.Temporal.dayDistance(today, trip.endDate) },
                    summary: { toPack: needsReturnPacking.length, returnPacked: returnPacked.length, home: home.length, trackedItems, needsStatus: needsStatus.length, obligations, paymentCount: outstandingPayables.length, reconciliationPercent: trackedItems === 0 ? 100 : Math.round((home.length / trackedItems) * 100), clear: attention === 0 },
                    needsReturnPacking, returnPacked, home, needsStatus, notCarried, tasksOutstanding, tasksCompleted, outstandingPayables, duePayables, departureEvents, money
                };
            }
            TripSelectors.selectReturn = selectReturn;
            function selectTripHeader(snapshot, trip, now) {
                return { tripStatus: selectTripStatus(snapshot, trip, now), money: selectMoney(snapshot, now, trip.timeZone ?? Application.Temporal.systemTimeZone()) };
            }
            TripSelectors.selectTripHeader = selectTripHeader;
            function selectToday(snapshot, trip, now) {
                return selectTravel(snapshot, trip, now);
            }
            TripSelectors.selectToday = selectToday;
        })(TripSelectors = Application.TripSelectors || (Application.TripSelectors = {}));
        class TripReadModelService {
            constructor(loader) {
                this.loader = loader;
            }
            async workspace(trip, lifecycle, now = new Date()) {
                const snapshot = await this.loader.load(trip.id, lifecycle);
                const header = Application.TripSelectors.selectTripHeader(snapshot, trip, now);
                return {
                    plan: lifecycle === "plan" ? this.plan(snapshot, trip, now) : null,
                    travel: lifecycle === "travel" ? Application.TripSelectors.selectTravel(snapshot, trip, now) : null,
                    returns: lifecycle === "return" ? Application.TripSelectors.selectReturn(snapshot, trip, now) : null,
                    remember: lifecycle === "remember" ? Application.TripSelectors.selectRemember(snapshot, trip) : null,
                    tripStatus: header.tripStatus,
                    money: header.money
                };
            }
            async lifecycle(trip, lifecycle, now = new Date()) {
                const profile = lifecycle === "remember" ? "remember-content" : lifecycle;
                const snapshot = await this.loader.load(trip.id, profile);
                if (lifecycle === "plan")
                    return this.plan(snapshot, trip, now);
                if (lifecycle === "travel")
                    return Application.TripSelectors.selectTravel(snapshot, trip, now);
                if (lifecycle === "return")
                    return Application.TripSelectors.selectReturn(snapshot, trip, now);
                if (lifecycle === "remember")
                    return Application.TripSelectors.selectRemember(snapshot, trip);
                return null;
            }
            async moneyWorkspace(trip, now = new Date()) {
                const snapshot = await this.loader.load(trip.id, "money");
                return Application.TripSelectors.selectTripHeader(snapshot, trip, now);
            }
            async todayTrips(trips, now = new Date()) {
                const snapshots = await this.loader.loadMany(trips.map((trip) => trip.id), "today");
                return new Map(trips.map((trip) => [trip.id, Application.TripSelectors.selectToday(snapshots.get(trip.id), trip, now)]));
            }
            plan(snapshot, trip, now) {
                const tasks = Application.TripSelectors.selectTasks(snapshot);
                tasks.timeZone = trip.timeZone ?? Application.Temporal.systemTimeZone();
                return {
                    preparation: Application.TripSelectors.selectPreparation(snapshot),
                    tasks,
                    packing: Application.TripSelectors.selectPacking(snapshot),
                    itinerary: Application.TripSelectors.selectItinerary(snapshot, now, trip),
                    goalsHabits: Application.TripSelectors.selectGoalsHabits(snapshot)
                };
            }
        }
        Application.TripReadModelService = TripReadModelService;
    })(Application = TravelCompanion.Application || (TravelCompanion.Application = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Application;
    (function (Application) {
        class PreparationValidationError extends Error {
            constructor(message) {
                super(message);
                this.name = "PreparationValidationError";
            }
        }
        Application.PreparationValidationError = PreparationValidationError;
        class PreparationService {
            constructor(repository) {
                this.repository = repository;
            }
            async catalog(tripId) {
                return Application.TripSelectors.selectPreparation({ preparationTasks: await this.repository.listForTrip(tripId) });
            }
            get(id) {
                return this.repository.get(id);
            }
            async create(tripId, input) {
                const title = this.validateTitle(input.title);
                const timestamp = new Date().toISOString();
                const task = {
                    id: Application.Records.createId("prep"),
                    tripId,
                    title,
                    completed: false,
                    createdAt: timestamp,
                    updatedAt: timestamp
                };
                await this.repository.save(task);
                return task;
            }
            async update(id, input) {
                const existing = await this.requireTask(id);
                const task = {
                    ...existing,
                    title: this.validateTitle(input.title),
                    updatedAt: new Date().toISOString()
                };
                await this.repository.save(task);
                return task;
            }
            async setCompleted(id, completed) {
                const existing = await this.requireTask(id);
                if (existing.completed === completed)
                    return existing;
                const task = {
                    ...existing,
                    completed,
                    updatedAt: new Date().toISOString()
                };
                await this.repository.save(task);
                return task;
            }
            delete(id) {
                return this.repository.delete(id);
            }
                                    validateTitle(value) {
                return Application.Text.required(value, 180, "Add something that needs to be done.", "Keep the preparation task under 180 characters.", (message) => new PreparationValidationError(message));
            }
            async requireTask(id) {
                return Application.Records.require(this.repository.get(id), "Preparation task not found.");
            }
        }
        Application.PreparationService = PreparationService;
    })(Application = TravelCompanion.Application || (TravelCompanion.Application = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Application;
    (function (Application) {
        const TASK_PRIORITIES = ["normal", "important"];
        class TaskValidationError extends Error {
            constructor(message) {
                super(message);
                this.name = "TaskValidationError";
            }
        }
        Application.TaskValidationError = TaskValidationError;
        class TaskService {
            constructor(repository, tripRepository) {
                this.repository = repository;
                this.tripRepository = tripRepository;
            }
            async catalog(tripId) {
                const [tasks, trip] = await Promise.all([this.repository.listForTrip(tripId), this.tripRepository.get(tripId)]);
                const catalog = Application.TripSelectors.selectTasks({ tasks });
                catalog.timeZone = trip?.timeZone ?? Application.Temporal.systemTimeZone();
                return catalog;
            }
            get(id) {
                return this.repository.get(id);
            }
            async create(tripId, input) {
                const timestamp = new Date().toISOString();
                const task = {
                    id: Application.Records.createId("task"),
                    tripId,
                    title: this.validateTitle(input.title),
                    completed: false,
                    priority: this.validatePriority(input.priority ?? "normal"),
                    createdAt: timestamp,
                    updatedAt: timestamp
                };
                const dueAt = await this.normalizeDueAt(tripId, input.dueAtLocal);
                if (dueAt) task.dueAt = dueAt;
                Application.Text.setOptional(task, "note", this.validateNote(input.note));
                await this.repository.save(task);
                return task;
            }
            async update(id, input) {
                const existing = await this.requireTask(id);
                const task = {
                    ...existing,
                    title: this.validateTitle(input.title),
                    priority: this.validatePriority(input.priority ?? "normal"),
                    updatedAt: new Date().toISOString()
                };
                const dueAt = await this.normalizeDueAt(existing.tripId, input.dueAtLocal);
                if (dueAt) task.dueAt = dueAt; else delete task.dueAt;
                Application.Text.setOptional(task, "note", this.validateNote(input.note));
                await this.repository.save(task);
                return task;
            }
            async setCompleted(id, completed) {
                const existing = await this.requireTask(id);
                if (existing.completed === completed) return existing;
                const task = { ...existing, completed, updatedAt: new Date().toISOString() };
                await this.repository.save(task);
                return task;
            }
            delete(id) {
                return this.repository.delete(id);
            }
            validateTitle(value) {
                return Application.Text.required(value, 180, "Add a task to do.", "Keep the task under 180 characters.", (message) => new TaskValidationError(message));
            }
            validatePriority(value) {
                if (!TASK_PRIORITIES.includes(value)) throw new TaskValidationError("Choose a valid task priority.");
                return value;
            }
            validateNote(value) {
                const normalized = value?.replace(/\r\n?/g, "\n").trim();
                if (normalized && normalized.length > 1200) throw new TaskValidationError("Keep the task note under 1,200 characters.");
                return normalized;
            }
            async normalizeDueAt(tripId, value) {
                if (!value?.trim()) return undefined;
                const trip = await Application.Records.require(this.tripRepository.get(tripId), "Trip not found.");
                return Application.Dates.optionalLocalDateTimeToIso(value, trip.timeZone ?? Application.Temporal.systemTimeZone(), "Choose a valid task date and time.", (message) => new TaskValidationError(message));
            }
            async requireTask(id) {
                return Application.Records.require(this.repository.get(id), "Task not found.");
            }
        }
        Application.TaskService = TaskService;
    })(Application = TravelCompanion.Application || (TravelCompanion.Application = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Application;
    (function (Application) {
        const HABIT_CADENCES = ["daily", "weekly", "flexible"];
        class GoalsHabitsValidationError extends Error {
            constructor(message) {
                super(message);
                this.name = "GoalsHabitsValidationError";
            }
        }
        Application.GoalsHabitsValidationError = GoalsHabitsValidationError;
        class GoalsHabitsService {
            constructor(goals, habits, habitCheckIns) {
                this.goals = goals;
                this.habits = habits;
                this.habitCheckIns = habitCheckIns;
            }
            async catalog(tripId) {
                const [goals, habits] = await Promise.all([this.goals.listForTrip(tripId), this.habits.listForTrip(tripId)]);
                return Application.TripSelectors.selectGoalsHabits({ goals, habits });
            }
            goal(id) {
                return this.goals.get(id);
            }
            habit(id) {
                return this.habits.get(id);
            }
            async createGoal(tripId, input) {
                const timestamp = new Date().toISOString();
                const goal = {
                    id: Application.Records.createId("goal"),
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
                const goal = {
                    ...existing,
                    title: this.validateTitle(input.title, "goal"),
                    updatedAt: new Date().toISOString()
                };
                await this.goals.save(goal);
                return goal;
            }
            async setGoalCompleted(id, completed) {
                const existing = await this.requireGoal(id);
                if (existing.completed === completed)
                    return existing;
                const goal = { ...existing, completed, updatedAt: new Date().toISOString() };
                await this.goals.save(goal);
                return goal;
            }
            deleteGoal(id) {
                return this.goals.delete(id);
            }
            async createHabit(tripId, input) {
                const timestamp = new Date().toISOString();
                const habit = {
                    id: Application.Records.createId("habit"),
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
                const habit = {
                    ...existing,
                    title: this.validateTitle(input.title, "habit"),
                    cadence: this.validateCadence(input.cadence),
                    updatedAt: new Date().toISOString()
                };
                await this.habits.save(habit);
                return habit;
            }
            async deleteHabit(id) {
                const checkIns = await this.habitCheckIns.listForHabit(id);
                await this.habits.deleteWithCheckIns(id, checkIns);
            }
                                                validateTitle(value, kind) {
                return Application.Text.required(value, 180, kind === "goal" ? "Add a goal to accomplish." : "Add a habit to maintain.", `Keep the ${kind} under 180 characters.`, (message) => new GoalsHabitsValidationError(message));
            }
            validateCadence(value) {
                if (!HABIT_CADENCES.includes(value))
                    throw new GoalsHabitsValidationError("Choose a valid habit cadence.");
                return value;
            }
            async requireGoal(id) {
                return Application.Records.require(this.goals.get(id), "Goal not found.");
            }
            async requireHabit(id) {
                return Application.Records.require(this.habits.get(id), "Habit not found.");
            }
        }
        Application.GoalsHabitsService = GoalsHabitsService;
    })(Application = TravelCompanion.Application || (TravelCompanion.Application = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Application;
    (function (Application) {
        const DEFAULT_ITEM_CATEGORIES = Object.freeze([
            "Personal care",
            "Clothing",
            "Electronics",
            "Medicines",
            "Books & documents",
            "Miscellaneous"
        ]);
        Application.ItemCategories = Object.freeze({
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
                const seen = new Set();
                const result = [];
                for (const value of [...DEFAULT_ITEM_CATEGORIES, ...items.map((item) => Application.ItemCategories.value(item))]) {
                    const key = value.toLocaleLowerCase();
                    if (seen.has(key))
                        continue;
                    seen.add(key);
                    result.push(value);
                }
                return result;
            }
        });
    })(Application = TravelCompanion.Application || (TravelCompanion.Application = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Application;
    (function (Application) {
        const PACKING_STATES = [
            "need",
            "ready",
            "packed",
            "with-me",
            "return-packed",
            "home"
        ];
        class PackingValidationError extends Error {
            constructor(message) {
                super(message);
                this.name = "PackingValidationError";
            }
        }
        Application.PackingValidationError = PackingValidationError;
        class PackingService {
            constructor(itemRepository, tripItemRepository) {
                this.itemRepository = itemRepository;
                this.tripItemRepository = tripItemRepository;
            }
            async catalog(tripId) {
                const [items, tripItems] = await Promise.all([this.itemRepository.list(), this.tripItemRepository.listForTrip(tripId)]);
                return Application.TripSelectors.selectPacking({ items, tripItems });
            }
            getTripItem(id) {
                return this.tripItemRepository.get(id);
            }
            getItem(id) {
                return this.itemRepository.get(id);
            }
            async add(tripId, input) {
                const name = this.validateName(input.name);
                const quantity = this.validateQuantity(input.quantity);
                const category = Application.ItemCategories.normalize(input.category, (message) => new PackingValidationError(message));
                const existingItems = await this.itemRepository.list();
                const itemIndex = Application.Reusable.indexByName(existingItems, (candidate) => candidate.name);
                const resolvedItem = await Application.Reusable.resolveByName(name, itemIndex, () => {
                    const timestamp = new Date().toISOString();
                    return { id: Application.Records.createId("item"), name, category, createdAt: timestamp, updatedAt: timestamp };
                }, (item) => this.itemRepository.save(item));
                const item = resolvedItem.record;
                const createdItem = resolvedItem.created;
                const tripItems = await this.tripItemRepository.listForTrip(tripId);
                if (tripItems.some((candidate) => candidate.itemId === item.id)) {
                    if (createdItem)
                        await this.itemRepository.delete(item.id);
                    throw new PackingValidationError("That item is already on this trip.");
                }
                const tripItem = this.createTripItem(tripId, item.id, quantity, input.acquiredDuringTrip);
                try {
                    await this.tripItemRepository.save(tripItem);
                }
                catch (error) {
                    if (createdItem)
                        await this.itemRepository.delete(item.id);
                    throw error;
                }
                return { item, tripItem };
            }
            async addLibraryItem(tripId, itemId) {
                const item = await Application.Records.require(this.itemRepository.get(itemId), "Item not found.");
                const tripItems = await this.tripItemRepository.listForTrip(tripId);
                if (tripItems.some((candidate) => candidate.itemId === item.id)) {
                    throw new PackingValidationError("That item is already on this trip.");
                }
                const tripItem = this.createTripItem(tripId, item.id, 1, false);
                await this.tripItemRepository.save(tripItem);
                return { item, tripItem };
            }
            async updateTripItem(id, input) {
                const existing = await this.requireTripItem(id);
                const next = {
                    ...existing,
                    quantity: this.validateQuantity(input.quantity),
                    state: this.validateState(input.state),
                    acquiredDuringTrip: input.acquiredDuringTrip,
                    updatedAt: new Date().toISOString()
                };
                this.applyOptional(next, "bag", input.bag, 100, "Keep the bag name under 100 characters.");
                this.applyOptional(next, "location", input.location, 120, "Keep the location under 120 characters.");
                this.applyOptional(next, "notes", input.notes, 600, "Keep notes under 600 characters.");
                await this.tripItemRepository.save(next);
                return next;
            }
            async advance(id) {
                const existing = await this.requireTripItem(id);
                const currentIndex = PACKING_STATES.indexOf(existing.state);
                if (currentIndex < 0 || currentIndex === PACKING_STATES.length - 1)
                    return existing;
                const state = PACKING_STATES[currentIndex + 1];
                if (!state)
                    return existing;
                const next = {
                    ...existing,
                    state,
                    updatedAt: new Date().toISOString()
                };
                await this.tripItemRepository.save(next);
                return next;
            }
            removeFromTrip(id) {
                return this.tripItemRepository.delete(id);
            }
            createTripItem(tripId, itemId, quantity, acquiredDuringTrip) {
                const timestamp = new Date().toISOString();
                return {
                    id: Application.Records.createId("trip-item"),
                    tripId,
                    itemId,
                    state: acquiredDuringTrip ? "with-me" : "need",
                    quantity,
                    acquiredDuringTrip,
                    createdAt: timestamp,
                    updatedAt: timestamp
                };
            }
            async requireTripItem(id) {
                return Application.Records.require(this.tripItemRepository.get(id), "Trip item not found.");
            }
                        validateName(value) {
                return Application.Text.required(value, 120, "Add an item name.", "Keep the item name under 120 characters.", (message) => new PackingValidationError(message));
            }
            validateQuantity(value) {
                if (!Number.isInteger(value) || value < 1 || value > TravelCompanion.Data.DATA_LIMITS.tripItemQuantity) {
                    throw new PackingValidationError("Quantity must be a whole number from 1 to 9,999.");
                }
                return value;
            }
            validateState(value) {
                if (!PACKING_STATES.includes(value))
                    throw new PackingValidationError("Choose a valid item state.");
                return value;
            }
            applyOptional(target, key, value, maxLength, message) {
                Application.Text.setOptional(target, key, Application.Text.optional(value, maxLength, message, (error) => new PackingValidationError(error)));
            }
        }
        Application.PackingService = PackingService;
    })(Application = TravelCompanion.Application || (TravelCompanion.Application = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Application;
    (function (Application) {
        const REMINDER_VALUES = [0, 15, 30, 60, 120, 1440];
        class ItineraryValidationError extends Error {
            constructor(message) {
                super(message);
                this.name = "ItineraryValidationError";
            }
        }
        Application.ItineraryValidationError = ItineraryValidationError;
        class ItineraryService {
            constructor(itineraryRepository, documents, snapshotLoader, tripRepository) {
                this.itineraryRepository = itineraryRepository;
                this.documents = documents;
                this.snapshotLoader = snapshotLoader;
                this.tripRepository = tripRepository;
            }
            async catalog(tripId) {
                const now = new Date();
                const [snapshot, trip] = await Promise.all([
                    this.snapshotLoader.load(tripId, "itinerary"),
                    this.tripRepository.get(tripId)
                ]);
                return Application.TripSelectors.selectItinerary(snapshot, now, trip ?? { timeZone: Application.Temporal.systemTimeZone() });
            }
            get(id) {
                return this.itineraryRepository.get(id);
            }
            async entry(id) {
                const event = await this.itineraryRepository.get(id);
                if (!event)
                    return undefined;
                const [snapshot, trip] = await Promise.all([
                    this.snapshotLoader.load(event.tripId, "itinerary"),
                    this.tripRepository.get(event.tripId)
                ]);
                const catalog = Application.TripSelectors.selectItinerary(snapshot, new Date(), trip ?? { timeZone: Application.Temporal.systemTimeZone() });
                return catalog.entries.find((entry) => entry.event.id === id);
            }
            async create(tripId, input) {
                const normalized = await this.normalize(input, tripId);
                const timestamp = new Date().toISOString();
                const event = {
                    id: Application.Records.createId("event"),
                    tripId,
                    title: normalized.title,
                    startsAt: normalized.startsAt,
                    personIds: normalized.personIds,
                    documentIds: normalized.documentIds,
                    expenseIds: normalized.expenseIds,
                    completed: false,
                    createdAt: timestamp,
                    updatedAt: timestamp
                };
                Application.Text.setOptional(event, "location", normalized.location);
                Application.Text.setOptional(event, "timeZone", normalized.timeZone);
                if (normalized.reminderMinutesBefore !== undefined)
                    event.reminderMinutesBefore = normalized.reminderMinutesBefore;
                Application.Text.setOptional(event, "notes", normalized.notes);
                await this.itineraryRepository.save(event);
                return event;
            }
            async update(id, input) {
                const existing = await Application.Records.require(this.itineraryRepository.get(id), "Itinerary event not found.");
                const normalized = await this.normalize(input, existing.tripId);
                const next = {
                    ...existing,
                    title: normalized.title,
                    startsAt: normalized.startsAt,
                    personIds: normalized.personIds,
                    documentIds: normalized.documentIds,
                    expenseIds: normalized.expenseIds,
                    updatedAt: new Date().toISOString()
                };
                Application.Text.setOptional(next, "location", normalized.location);
                Application.Text.setOptional(next, "timeZone", normalized.timeZone);
                if (normalized.reminderMinutesBefore === undefined)
                    delete next.reminderMinutesBefore;
                else
                    next.reminderMinutesBefore = normalized.reminderMinutesBefore;
                Application.Text.setOptional(next, "notes", normalized.notes);
                await this.itineraryRepository.save(next);
                return next;
            }
            delete(id) {
                return this.itineraryRepository.delete(id);
            }
            async setCompleted(id, completed) {
                const existing = await Application.Records.require(this.itineraryRepository.get(id), "Itinerary event not found.");
                if (Boolean(existing.completed) === completed)
                    return existing;
                const next = { ...existing, completed, updatedAt: new Date().toISOString() };
                await this.itineraryRepository.save(next);
                return next;
            }
                        async normalize(input, tripId) {
                const title = Application.Text.required(input.title, 180, "Add what is happening.", "Keep this under 180 characters.", (message) => new ItineraryValidationError(message));
                const trip = await Application.Records.require(this.tripRepository.get(tripId), "Trip not found.");
                const tripTimeZone = trip.timeZone ?? Application.Temporal.systemTimeZone();
                const override = input.timeZone?.trim();
                if (override && !Application.Temporal.isValidTimeZone(override))
                    throw new ItineraryValidationError("Choose a valid IANA time zone or leave the event on the trip time zone.");
                const effectiveTimeZone = override || tripTimeZone;
                const startsAt = Application.Dates.localDateTimeToIso(input.startsAtLocal, effectiveTimeZone, "Add when it happens.", "Choose a valid date and time for the selected time zone.", (message) => new ItineraryValidationError(message));
                const timeZone = override && override !== tripTimeZone ? override : undefined;
                const location = Application.Text.optional(input.location, 180, "Keep the location under 180 characters.", (message) => new ItineraryValidationError(message));
                const notes = Application.Text.optional(input.notes, 1200, "Keep notes under 1,200 characters.", (message) => new ItineraryValidationError(message));
                const reminderMinutesBefore = this.normalizeReminder(input.reminderMinutesBefore);
                const personIds = [...new Set(input.personIds ?? [])];
                const documentTitles = this.parseRelationshipNames(input.documents ?? "", 180, "document");
                const [snapshot, documentIds] = await Promise.all([
                    this.snapshotLoader.load(tripId, "itinerary"),
                    this.documents.resolveForItinerary(tripId, documentTitles)
                ]);
                const validPersonIds = new Set(snapshot.people.map((person) => person.id));
                if (personIds.some((id) => !validPersonIds.has(id)))
                    throw new ItineraryValidationError("Choose saved people for this event.");
                const validExpenseIds = new Set(snapshot.expenses.map((expense) => expense.id));
                const expenseIds = [...new Set(input.expenseIds ?? [])];
                if (expenseIds.some((id) => !validExpenseIds.has(id)))
                    throw new ItineraryValidationError("Choose expenses from this trip.");
                return { title, startsAt, timeZone, location, reminderMinutesBefore, personIds, documentIds, expenseIds, notes };
            }
            normalizeReminder(value) {
                if (value === null || value === undefined || Number.isNaN(value))
                    return undefined;
                if (!REMINDER_VALUES.includes(value)) {
                    throw new ItineraryValidationError("Choose a valid reminder time.");
                }
                return value;
            }
            parseRelationshipNames(raw, maxLength, label) {
                const seen = new Set();
                const values = [];
                for (const part of raw.split(",")) {
                    const value = part.trim().replace(/\s+/g, " ");
                    if (!value)
                        continue;
                    if (value.length > maxLength)
                        throw new ItineraryValidationError(`Keep each ${label} name under ${maxLength} characters.`);
                    const key = Application.Text.key(value);
                    if (!seen.has(key)) {
                        seen.add(key);
                        values.push(value);
                    }
                }
                return values;
            }
        }
        Application.ItineraryService = ItineraryService;
    })(Application = TravelCompanion.Application || (TravelCompanion.Application = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Application;
    (function (Application) {
        class TravelService {
            constructor(preparation, tasks, packing, goalsHabits, habitCheckIns, snapshotLoader) {
                this.preparation = preparation;
                this.tasks = tasks;
                this.packing = packing;
                this.goalsHabits = goalsHabits;
                this.habitCheckIns = habitCheckIns;
                this.snapshotLoader = snapshotLoader;
            }
            async catalog(trip, now = new Date()) {
                const snapshot = await this.snapshotLoader.load(trip.id, "travel");
                return Application.TripSelectors.selectTravel(snapshot, trip, now);
            }
            setPreparationCompleted(id, completed) {
                return this.preparation.setCompleted(id, completed);
            }
            setTaskCompleted(id, completed) {
                return this.tasks.setCompleted(id, completed);
            }
            setGoalCompleted(id, completed) {
                return this.goalsHabits.setGoalCompleted(id, completed);
            }
            advanceItem(id) {
                return this.packing.advance(id);
            }
            async setHabitSatisfied(habitId, tripId, date, satisfied) {
                const habit = await this.goalsHabits.habit(habitId);
                if (!habit || habit.tripId !== tripId)
                    throw new Error("Habit not found for this trip.");
                const existing = await this.habitCheckIns.listForHabit(habitId);
                const matching = existing.filter((checkIn) => this.inHabitPeriod(checkIn.date, date, habit.cadence));
                if (!satisfied) {
                    await Promise.all(matching.map((checkIn) => this.habitCheckIns.delete(checkIn.id)));
                    return;
                }
                if (matching.length > 0)
                    return;
                const timestamp = new Date().toISOString();
                await this.habitCheckIns.save({
                    id: Application.Records.createId("habit-checkin"),
                    tripId,
                    habitId,
                    date,
                    createdAt: timestamp
                });
            }
                        inHabitPeriod(checkInDate, referenceDate, cadence) {
                if (cadence === "daily" || cadence === "flexible")
                    return checkInDate === referenceDate;
                const start = Application.Temporal.startOfIsoWeek(referenceDate);
                const end = Application.Temporal.addDays(start, 6);
                return checkInDate >= start && checkInDate <= end;
            }
        }
        Application.TravelService = TravelService;
    })(Application = TravelCompanion.Application || (TravelCompanion.Application = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Application;
    (function (Application) {
        class GlobalTodayService {
            constructor(trips, readModels, travel) {
                this.trips = trips;
                this.readModels = readModels;
                this.travel = travel;
            }
            async catalog(now = new Date()) {
                const today = Application.Temporal.localIsoDate(now);
                const tripCatalog = await this.trips.catalog("all");
                const activeTrips = tripCatalog.items.filter((trip) => this.trips.classify(trip, now) === "active");
                const nextUpcoming = tripCatalog.items
                    .filter((trip) => this.trips.classify(trip, now) === "upcoming")
                    .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.name.localeCompare(b.name, undefined, { sensitivity: "base" }))[0];
                const focusSources = [...activeTrips.map((trip) => ({ trip, scope: "active" }))];
                if (nextUpcoming) focusSources.push({ trip: nextUpcoming, scope: "next" });
                const catalogs = await this.readModels.todayTrips(focusSources.map((focus) => focus.trip), now);
                const focusTrips = focusSources.map(({ trip, scope }) => ({ trip, scope, catalog: catalogs.get(trip.id) }));
                const activeFocus = focusTrips.filter((focus) => focus.scope === "active");
                const nextFocus = focusTrips.find((focus) => focus.scope === "next");
                const todayEvents = activeFocus
                    .flatMap((focus) => focus.catalog.todayEvents.map((entry) => ({ trip: focus.trip, entry, timing: "today" })))
                    .sort((a, b) => a.entry.event.startsAt.localeCompare(b.entry.event.startsAt));
                const upcomingEvents = focusTrips
                    .flatMap((focus) => focus.catalog.upcomingEvents.map((entry) => ({ trip: focus.trip, entry, timing: "upcoming" })))
                    .sort((a, b) => a.entry.event.startsAt.localeCompare(b.entry.event.startsAt)).slice(0, 8);
                const tasks = focusTrips.flatMap((focus) => focus.catalog.tasksOutstanding.map((task) => ({ trip: focus.trip, task, completed: false })));
                const completedTasks = focusTrips.flatMap((focus) => focus.catalog.tasksCompleted.map((task) => ({ trip: focus.trip, task, completed: true })));
                const goals = focusTrips.flatMap((focus) => focus.catalog.goalsOutstanding.map((goal) => ({ trip: focus.trip, goal, completed: false })));
                const completedGoals = focusTrips.flatMap((focus) => focus.catalog.goalsCompleted.map((goal) => ({ trip: focus.trip, goal, completed: true })));
                const preparationAttention = focusTrips.flatMap((focus) => focus.catalog.preparationOutstanding.map((task) => ({ trip: focus.trip, task })));
                const habits = activeFocus.flatMap((focus) => focus.catalog.habits.map((status) => ({ trip: focus.trip, status, date: focus.catalog.context.today })));
                const packingAttention = focusTrips.flatMap((focus) => focus.catalog.packingAttention.map((entry) => ({ trip: focus.trip, entry })));
                const withMe = activeFocus.flatMap((focus) => focus.catalog.withMe.map((entry) => ({ trip: focus.trip, entry })));
                const reminders = focusTrips.flatMap((focus) => focus.catalog.activeReminders.map((reminder) => ({ trip: focus.trip, reminder })));
                const importantNotes = focusTrips.flatMap((focus) => focus.catalog.importantNotes.map((entry) => ({ trip: focus.trip, entry })));
                const moneySignals = focusTrips
                    .map((focus) => ({ trip: focus.trip, money: focus.catalog.money, duePayables: focus.catalog.duePayables }))
                    .filter(({ money, duePayables }) => money.summary.actual > 0 || money.summary.planned !== undefined || money.summary.payableCount > 0 || duePayables.length > 0);
                const dueHabits = habits.filter(({ status }) => status.due);
                const nextEvent = this.nextEvent(focusTrips, now);
                const summary = {
                    taskCount: tasks.length,
                    goalCount: goals.length,
                    preparationAttentionCount: preparationAttention.length,
                    habitsDue: dueHabits.length,
                    habitsSatisfied: dueHabits.filter(({ status }) => status.satisfied).length,
                    itemAttentionCount: packingAttention.length,
                    withMeCount: withMe.length,
                    reminderCount: reminders.length,
                    importantNoteCount: importantNotes.length,
                    paymentDueCount: moneySignals.reduce((sum, signal) => sum + signal.duePayables.length, 0)
                };
                if (nextEvent) summary.nextEvent = nextEvent;
                return { today, activeTrips: activeFocus, ...(nextFocus ? { nextTrip: nextFocus } : {}), focusTrips, summary, todayEvents, upcomingEvents, tasks, completedTasks, goals, completedGoals, preparationAttention, habits, packingAttention, withMe, reminders, importantNotes, moneySignals };
            }
            setPreparationCompleted(id, completed) { return this.travel.setPreparationCompleted(id, completed); }
            setTaskCompleted(id, completed) { return this.travel.setTaskCompleted(id, completed); }
            setGoalCompleted(id, completed) { return this.travel.setGoalCompleted(id, completed); }
            setHabitSatisfied(habitId, tripId, date, satisfied) { return this.travel.setHabitSatisfied(habitId, tripId, date, satisfied); }
            advanceItem(id) { return this.travel.advanceItem(id); }
            nextEvent(focusTrips, now) {
                const candidates = focusTrips
                    .flatMap((focus) => focus.catalog.summary.nextEvent ? [{ trip: focus.trip, entry: focus.catalog.summary.nextEvent }] : [])
                    .sort((a, b) => a.entry.event.startsAt.localeCompare(b.entry.event.startsAt));
                const candidate = candidates[0];
                if (!candidate) return undefined;
                const timeZone = candidate.entry.timeZone ?? Application.Temporal.resolveEventTimeZone(candidate.entry.event, candidate.trip);
                const eventDate = Application.Temporal.dateInTimeZone(new Date(candidate.entry.event.startsAt), timeZone);
                const today = Application.Temporal.dateInTimeZone(now, candidate.trip.timeZone ?? Application.Temporal.systemTimeZone());
                return { ...candidate, timing: eventDate === today ? "today" : "upcoming" };
            }
        }
        Application.GlobalTodayService = GlobalTodayService;
    })(Application = TravelCompanion.Application || (TravelCompanion.Application = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Application;
    (function (Application) {
        class ReturnService {
            constructor(tasks, packing, snapshotLoader) {
                this.tasks = tasks;
                this.packing = packing;
                this.snapshotLoader = snapshotLoader;
            }
            async catalog(trip, now = new Date()) {
                const snapshot = await this.snapshotLoader.load(trip.id, "return");
                return Application.TripSelectors.selectReturn(snapshot, trip, now);
            }
            setTaskCompleted(id, completed) {
                return this.tasks.setCompleted(id, completed);
            }
            advanceItem(id) {
                return this.packing.advance(id);
            }
        }
        Application.ReturnService = ReturnService;
    })(Application = TravelCompanion.Application || (TravelCompanion.Application = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Application;
    (function (Application) {
        const JOURNAL_TYPES = ["journal", "note", "decision", "reflection"];
        class RememberValidationError extends Error {
            constructor(message) {
                super(message);
                this.name = "RememberValidationError";
            }
        }
        Application.RememberValidationError = RememberValidationError;
        class RememberService {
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
                return Application.TripSelectors.selectRemember({ journalEntries, encounters, people, placeVisits, places }, trip ?? { timeZone: Application.Temporal.systemTimeZone() });
            }
            journalEntry(id) {
                return this.journal.get(id);
            }
            async createJournalEntry(tripId, input) {
                const normalized = this.normalizeJournal(input, await this.timeZoneForTrip(tripId));
                const timestamp = new Date().toISOString();
                const entry = {
                    id: Application.Records.createId("journal"), tripId, type: normalized.type, content: normalized.content,
                    occurredAt: normalized.occurredAt, createdAt: timestamp, updatedAt: timestamp
                };
                if (normalized.pinnedToToday)
                    entry.pinnedToToday = true;
                Application.Text.setOptional(entry, "importantUntil", normalized.importantUntil);
                await this.journal.save(entry);
                return entry;
            }
            async updateJournalEntry(id, input) {
                const existing = await Application.Records.require(this.journal.get(id), "Journal entry not found.");
                if (existing.type === "final-reflection")
                    throw new RememberValidationError("Edit the final reflection in its dedicated field.");
                const normalized = this.normalizeJournal(input, await this.timeZoneForTrip(existing.tripId));
                const entry = {
                    ...existing, type: normalized.type, content: normalized.content, occurredAt: normalized.occurredAt,
                    updatedAt: new Date().toISOString()
                };
                if (normalized.pinnedToToday)
                    entry.pinnedToToday = true;
                else
                    delete entry.pinnedToToday;
                Application.Text.setOptional(entry, "importantUntil", normalized.importantUntil);
                await this.journal.save(entry);
                return entry;
            }
            deleteJournalEntry(id) { return this.journal.delete(id); }
            async saveFinalReflection(tripId, contentValue) {
                const content = this.normalizeRequiredText(contentValue, 6000, "Write a final reflection before saving it.", "Keep the final reflection under 6,000 characters.", false);
                const entries = await this.journal.listForTrip(tripId);
                const existing = entries.find((entry) => entry.type === "final-reflection");
                const timestamp = new Date().toISOString();
                const entry = existing
                    ? { ...existing, content, updatedAt: timestamp }
                    : { id: Application.Records.createId("reflection"), tripId, type: "final-reflection", content, occurredAt: timestamp, createdAt: timestamp, updatedAt: timestamp };
                await this.journal.save(entry);
                return entry;
            }
            encounterEntry(id) { return this.encounters.get(id); }
            async createEncounter(tripId, input) {
                const normalized = this.normalizeEncounter(input, await this.timeZoneForTrip(tripId));
                const personState = await this.resolvePerson(normalized);
                const person = personState.record;
                const timestamp = new Date().toISOString();
                const encounter = { id: Application.Records.createId("encounter"), tripId, personId: person.id, createdAt: timestamp, updatedAt: timestamp };
                Application.Text.setOptional(encounter, "occurredAt", normalized.occurredAt);
                Application.Text.setOptional(encounter, "place", normalized.place);
                Application.Text.setOptional(encounter, "context", normalized.context);
                Application.Text.setOptional(encounter, "notes", normalized.notes);
                Application.Text.setOptional(encounter, "followUpNote", normalized.followUpNote);
                if (personState.created)
                    await this.encounters.saveWithNewPerson(person, encounter);
                else
                    await this.encounters.save(encounter);
                return encounter;
            }
            async updateEncounter(id, input) {
                const existing = await Application.Records.require(this.encounters.get(id), "Encounter not found.");
                const normalized = this.normalizeEncounter(input, await this.timeZoneForTrip(existing.tripId));
                const personState = await this.resolvePerson(normalized);
                const person = personState.record;
                const encounter = { ...existing, personId: person.id, updatedAt: new Date().toISOString() };
                Application.Text.setOptional(encounter, "occurredAt", normalized.occurredAt);
                Application.Text.setOptional(encounter, "place", normalized.place);
                Application.Text.setOptional(encounter, "context", normalized.context);
                Application.Text.setOptional(encounter, "notes", normalized.notes);
                Application.Text.setOptional(encounter, "followUpNote", normalized.followUpNote);
                if (personState.created)
                    await this.encounters.saveWithNewPerson(person, encounter);
                else
                    await this.encounters.save(encounter);
                return encounter;
            }
            deleteEncounter(id) { return this.encounters.delete(id); }
            async personForEncounter(id) {
                const encounter = await this.encounters.get(id);
                return encounter ? this.people.get(encounter.personId) : undefined;
            }
            placeVisit(id) { return this.placeVisits.get(id); }
            async createPlaceVisit(tripId, input) {
                const normalized = this.normalizePlaceVisit(input, await this.timeZoneForTrip(tripId));
                const placeState = await this.resolvePlace(normalized);
                const place = placeState.record;
                const timestamp = new Date().toISOString();
                const visit = { id: Application.Records.createId("visit"), tripId, placeId: place.id, createdAt: timestamp, updatedAt: timestamp };
                Application.Text.setOptional(visit, "occurredAt", normalized.occurredAt);
                Application.Text.setOptional(visit, "context", normalized.context);
                Application.Text.setOptional(visit, "notes", normalized.notes);
                await this.placeVisits.saveWithLifecycle(visit, placeState.created ? place : undefined);
                return visit;
            }
            async updatePlaceVisit(id, input) {
                const existing = await Application.Records.require(this.placeVisits.get(id), "Place visit not found.");
                const normalized = this.normalizePlaceVisit(input, await this.timeZoneForTrip(existing.tripId));
                const placeState = await this.resolvePlace(normalized);
                const place = placeState.record;
                const visit = { ...existing, placeId: place.id, updatedAt: new Date().toISOString() };
                Application.Text.setOptional(visit, "occurredAt", normalized.occurredAt);
                Application.Text.setOptional(visit, "context", normalized.context);
                Application.Text.setOptional(visit, "notes", normalized.notes);
                await this.placeVisits.saveWithLifecycle(visit, placeState.created ? place : undefined, existing.placeId);
                return visit;
            }
            async deletePlaceVisit(id) {
                const visit = await this.placeVisits.get(id);
                if (visit)
                    await this.placeVisits.deleteWithLifecycle(visit);
            }
            async placeForVisit(id) {
                const visit = await this.placeVisits.get(id);
                return visit ? this.places.get(visit.placeId) : undefined;
            }
            journalTypeLabel(type) {
                if (type === "journal")
                    return "Journal";
                if (type === "note")
                    return "Note";
                if (type === "decision")
                    return "Decision";
                if (type === "reflection")
                    return "Reflection";
                return "Final reflection";
            }
            normalizeJournal(input, timeZone) {
                if (!JOURNAL_TYPES.includes(input.type))
                    throw new RememberValidationError("Choose a valid journal entry type.");
                const content = this.normalizeRequiredText(input.content, 6000, "Write something worth keeping.", "Keep the entry under 6,000 characters.", false);
                const occurredAt = this.normalizeOptionalDateTimeShared(input.occurredAtLocal, timeZone) ?? new Date().toISOString();
                const importantUntil = input.importantUntil?.trim();
                if (importantUntil && !Application.Dates.isIsoDate(importantUntil))
                    throw new RememberValidationError("Choose a valid important-until date.");
                return { type: input.type, content, occurredAt, pinnedToToday: Boolean(input.pinnedToToday), ...(importantUntil ? { importantUntil } : {}) };
            }
            normalizeEncounter(input, timeZone) {
                const result = {};
                const personId = input.personId?.trim();
                if (personId)
                    result.personId = personId;
                else
                    result.name = this.normalizeRequiredText(input.name, 120, "Add the person's name or choose a saved person.", "Keep the name under 120 characters.", true);
                Application.Text.assignOptional(result, "phone", this.normalizeOptionalTextShared(input.phone, 80, "Keep the phone number under 80 characters."));
                const email = this.normalizeOptionalTextShared(input.email, 180, "Keep the email under 180 characters.");
                if (email && !/^\S+@\S+\.\S+$/.test(email))
                    throw new RememberValidationError("Enter a valid email address or leave it blank.");
                Application.Text.assignOptional(result, "email", email);
                Application.Text.assignOptional(result, "otherContact", this.normalizeOptionalTextShared(input.otherContact, 240, "Keep other contact details under 240 characters."));
                const socialLink = this.normalizeOptionalTextShared(input.socialLink, 500, "Keep the social link under 500 characters.", false);
                if (socialLink && !/^https?:\/\//i.test(socialLink))
                    throw new RememberValidationError("Social links must start with http:// or https://.");
                Application.Text.assignOptional(result, "socialLink", socialLink);
                Application.Text.assignOptional(result, "personNotes", this.normalizeOptionalTextShared(input.personNotes, 1500, "Keep person notes under 1,500 characters.", false));
                Application.Text.assignOptional(result, "occurredAt", this.normalizeOptionalDateTimeShared(input.occurredAtLocal, timeZone));
                Application.Text.assignOptional(result, "place", this.normalizeOptionalTextShared(input.place, 180, "Keep where you met under 180 characters."));
                Application.Text.assignOptional(result, "context", this.normalizeOptionalTextShared(input.context, 500, "Keep the context under 500 characters."));
                Application.Text.assignOptional(result, "notes", this.normalizeOptionalTextShared(input.notes, 1500, "Keep encounter notes under 1,500 characters.", false));
                Application.Text.assignOptional(result, "followUpNote", this.normalizeOptionalTextShared(input.followUpNote, 500, "Keep the follow-up note under 500 characters.", false));
                return result;
            }
            normalizePlaceVisit(input, timeZone) {
                const result = {};
                const placeId = input.placeId?.trim();
                if (placeId)
                    result.placeId = placeId;
                else
                    result.name = this.normalizeRequiredText(input.name, 180, "Add the place name or choose a saved place.", "Keep the place name under 180 characters.", true);
                Application.Text.assignOptional(result, "occurredAt", this.normalizeOptionalDateTimeShared(input.occurredAtLocal, timeZone));
                Application.Text.assignOptional(result, "context", this.normalizeOptionalTextShared(input.context, 500, "Keep the context under 500 characters."));
                Application.Text.assignOptional(result, "notes", this.normalizeOptionalTextShared(input.notes, 1500, "Keep place notes under 1,500 characters.", false));
                return result;
            }
            async resolvePerson(input) {
                if (input.personId) {
                    const person = await this.people.get(input.personId);
                    if (!person)
                        throw new RememberValidationError("Choose a valid saved person or create a new one.");
                    return { record: person, created: false };
                }
                const timestamp = new Date().toISOString();
                const person = { id: Application.Records.createId("person"), name: input.name, createdAt: timestamp, updatedAt: timestamp };
                for (const [field, source] of [["phone", "phone"], ["email", "email"], ["otherContact", "otherContact"], ["socialLink", "socialLink"], ["notes", "personNotes"]])
                    Application.Text.setOptional(person, field, input[source]);
                return { record: person, created: true };
            }
            async resolvePlace(input) {
                if (input.placeId) {
                    const place = await this.places.get(input.placeId);
                    if (!place)
                        throw new RememberValidationError("Choose a valid saved place or create a new one.");
                    return { record: place, created: false };
                }
                const timestamp = new Date().toISOString();
                return { record: { id: Application.Records.createId("place"), name: input.name, createdAt: timestamp, updatedAt: timestamp }, created: true };
            }
            normalizeOptionalDateTimeShared(value, timeZone) {
                return Application.Dates.optionalLocalDateTimeToIso(value, timeZone, "Choose a valid date and time for this trip's time zone.", (message) => new RememberValidationError(message));
            }
            async timeZoneForTrip(tripId) {
                const trip = await Application.Records.require(this.tripRepository.get(tripId), "Trip not found.");
                return trip.timeZone ?? Application.Temporal.systemTimeZone();
            }
            normalizeRequiredText(value, max, emptyMessage, longMessage, collapseWhitespace) {
                return Application.Text.required(value, max, emptyMessage, longMessage, (message) => new RememberValidationError(message), collapseWhitespace);
            }
            normalizeOptionalTextShared(value, max, longMessage, collapseWhitespace = true) {
                return Application.Text.optional(value, max, longMessage, (message) => new RememberValidationError(message), collapseWhitespace);
            }
                    }
        Application.RememberService = RememberService;
    })(Application = TravelCompanion.Application || (TravelCompanion.Application = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Application;
    (function (Application) {
        class TripValidationError extends Error {
            constructor(message) {
                super(message);
                this.name = "TripValidationError";
            }
        }
        Application.TripValidationError = TripValidationError;
        class TripService {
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
                const normalized = this.validateAndNormalize(input);
                const timestamp = new Date().toISOString();
                const trip = {
                    id: Application.Records.createId("trip"),
                    ...normalized,
                    createdAt: timestamp,
                    updatedAt: timestamp
                };
                await this.repository.save(trip);
                return trip;
            }
            async update(id, input) {
                const existing = await Application.Records.require(this.repository.get(id), "Trip not found.");
                const normalized = this.validateAndNormalize(input);
                const trip = {
                    ...existing,
                    ...normalized,
                    updatedAt: new Date().toISOString()
                };
                await this.repository.save(trip);
                return trip;
            }
            delete(id) {
                return this.aggregateRepository.delete(id);
            }
            classify(trip, reference = new Date()) {
                const today = typeof reference === "string" ? reference : Application.Temporal.dateInTimeZone(reference, trip.timeZone ?? Application.Temporal.systemTimeZone());
                return Application.Temporal.classifyTrip(trip, today);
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
                const statusRank = {
                    active: 0,
                    upcoming: 1,
                    past: 2
                };
                return [...trips].sort((a, b) => {
                    const aStatus = this.classify(a);
                    const bStatus = this.classify(b);
                    const rankDifference = statusRank[aStatus] - statusRank[bStatus];
                    if (rankDifference !== 0)
                        return rankDifference;
                    if (aStatus === "past" && bStatus === "past") {
                        const byEnd = b.endDate.localeCompare(a.endDate);
                        if (byEnd !== 0)
                            return byEnd;
                    }
                    else {
                        const byStart = a.startDate.localeCompare(b.startDate);
                        if (byStart !== 0)
                            return byStart;
                    }
                    return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
                });
            }
            validateAndNormalize(input) {
                const name = Application.Text.required(input.name, 120, "Give this trip a name.", "Keep the trip name under 120 characters.", (message) => new TripValidationError(message));
                if (input.kind !== "short" && input.kind !== "extended")
                    throw new TripValidationError("Choose a valid trip type.");
                if (!Application.Dates.isIsoDate(input.startDate) || !Application.Dates.isIsoDate(input.endDate))
                    throw new TripValidationError("Choose valid start and end dates.");
                if (input.endDate < input.startDate)
                    throw new TripValidationError("End date cannot be before the start date.");
                const timeZone = input.timeZone?.trim() || Application.Temporal.systemTimeZone();
                if (!Application.Temporal.isValidTimeZone(timeZone))
                    throw new TripValidationError("Choose a valid IANA time zone, such as Asia/Kolkata or Europe/London.");
                return { name, kind: input.kind, startDate: input.startDate, endDate: input.endDate, timeZone };
            }
        }
        Application.TripService = TripService;
    })(Application = TravelCompanion.Application || (TravelCompanion.Application = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Application;
    (function (Application) {
        class InboxValidationError extends Error {
            constructor(message) {
                super(message);
                this.name = "InboxValidationError";
            }
        }
        Application.InboxValidationError = InboxValidationError;
        class InboxDestinationHandlers {
            constructor(services) {
                this.handlers = new Map([
                    ["preparation", { label: "Preparation", tripRequired: true, move: (item, input, trip) => services.preparation.create(trip.id, { title: item.content }) }],
                    ["task", { label: "Task", tripRequired: true, move: (item, input, trip) => services.tasks.create(trip.id, { title: item.content }) }],
                    ["packing", { label: "Packing", tripRequired: true, move: (item, input, trip) => services.packing.add(trip.id, { name: item.content, quantity: 1, acquiredDuringTrip: false }) }],
                    ["itinerary", {
                            label: "Itinerary", tripRequired: true, move: (item, input, trip) => {
                                if (!input.startsAtLocal?.trim())
                                    throw new InboxValidationError("Add when this event happens.");
                                return services.itinerary.create(trip.id, { title: item.content, startsAtLocal: input.startsAtLocal });
                            }
                        }],
                    ["goal", { label: "Goal", tripRequired: true, move: (item, input, trip) => services.goalsHabits.createGoal(trip.id, { title: item.content }) }],
                    ["habit", { label: "Habit", tripRequired: true, move: (item, input, trip) => services.goalsHabits.createHabit(trip.id, { title: item.content, cadence: input.cadence ?? "flexible" }) }],
                    ["note", { label: "Remember · Note", tripRequired: true, move: (item, input, trip) => services.remember.createJournalEntry(trip.id, { type: "note", content: item.content }) }],
                    ["person", { label: "Remember · Person", tripRequired: true, move: (item, input, trip) => services.remember.createEncounter(trip.id, { name: item.content }) }],
                    ["place", { label: "Remember · Place", tripRequired: true, move: (item, input, trip) => services.remember.createPlaceVisit(trip.id, { name: item.content }) }],
                    ["expense", {
                            label: "Money · Expense", tripRequired: true, move: (item, input, trip) => {
                                if (input.amount === undefined)
                                    throw new InboxValidationError("Add the expense amount.");
                                return services.money.createExpense(trip.id, {
                                    amount: input.amount,
                                    ...(input.categoryName?.trim() ? { categoryName: input.categoryName } : {}),
                                    note: item.content
                                });
                            }
                        }],
                    ["document", {
                            label: "Document", tripRequired: false, move: (item, input) => services.documents.create({
                                title: item.content,
                                kind: input.documentKind ?? "other",
                                reusable: input.documentScope !== "trip",
                                ...(input.documentScope === "trip" ? { tripId: input.tripId } : {}),
                                ...(input.documentReference?.trim() ? { referenceNumber: input.documentReference } : {}),
                                ...(input.documentUrl?.trim() ? { externalUrl: input.documentUrl } : {}),
                                ...(input.documentNotes?.trim() ? { notes: input.documentNotes } : {})
                            })
                        }]
                ]);
            }
            has(destination) {
                return this.handlers.has(destination);
            }
            requiresTrip(destination) {
                return this.require(destination).tripRequired;
            }
            move(destination, item, input, trip) {
                return this.require(destination).move(item, input, trip);
            }
            label(destination) {
                return this.require(destination).label;
            }
            require(destination) {
                const handler = this.handlers.get(destination);
                if (!handler)
                    throw new InboxValidationError("Choose where this Inbox item belongs.");
                return handler;
            }
        }
        Application.InboxDestinationHandlers = InboxDestinationHandlers;
        class InboxService {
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
            get(id) {
                return this.repository.get(id);
            }
            async capture(contentValue) {
                const timestamp = new Date().toISOString();
                const item = {
                    id: Application.Records.createId("inbox"),
                    content: this.validateContent(contentValue),
                    createdAt: timestamp,
                    updatedAt: timestamp
                };
                await this.repository.save(item);
                return item;
            }
            async update(id, contentValue) {
                const existing = await this.requireItem(id);
                const item = {
                    ...existing,
                    content: this.validateContent(contentValue),
                    updatedAt: new Date().toISOString()
                };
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
            destinationLabel(destination) {
                return this.destinations.label(destination);
            }
            validateContent(value) {
                const content = value.replace(/\r\n?/g, "\n").trim();
                if (!content)
                    throw new InboxValidationError("Capture something before adding it.");
                if (content.length > 1200)
                    throw new InboxValidationError("Keep an Inbox item under 1,200 characters.");
                return content;
            }
            async requireItem(id) {
                return Application.Records.require(this.repository.get(id), "Inbox item not found.");
            }
        }
        Application.InboxService = InboxService;
    })(Application = TravelCompanion.Application || (TravelCompanion.Application = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Application;
    (function (Application) {
        class MoneyValidationError extends Error {
            constructor(message) {
                super(message);
                this.name = "MoneyValidationError";
            }
        }
        Application.MoneyValidationError = MoneyValidationError;
        class MoneyService {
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
            async catalog(tripId, now = new Date()) {
                const [moneySettings, expenseCategories, categoryBudgets, expenses, payables, defaultCurrency, trip] = await Promise.all([
                    this.settingsRepository.get(tripId),
                    this.categoryRepository.list(),
                    this.categoryBudgetRepository.listForTrip(tripId),
                    this.expenseRepository.listForTrip(tripId),
                    this.payableRepository.listForTrip(tripId),
                    this.appSettingsRepository.getDefaultCurrency(),
                    this.tripRepository.get(tripId)
                ]);
                return Application.TripSelectors.selectMoneySummary({
                    tripId, moneySettings, expenseCategories, categoryBudgets, expenses, payables, defaultCurrency
                }, now, trip?.timeZone ?? Application.Temporal.systemTimeZone());
            }
            async ensureCanonicalSettingsForWrite(tripId) {
                const existing = await this.settingsRepository.get(tripId);
                if (existing) {
                    if (!Application.normalizeTwoDecimalCurrencyCode(existing.currency))
                        throw new MoneyValidationError(`This trip uses legacy currency ${existing.currency}. Historical Money is preserved read-only; clear its Money records, then choose a supported two-decimal currency before adding or editing Money.`);
                    return { settings: existing, created: false };
                }
                const currency = this.validateCurrency(await this.appSettingsRepository.getDefaultCurrency());
                const timestamp = new Date().toISOString();
                return {
                    settings: { tripId, currency, createdAt: timestamp, updatedAt: timestamp },
                    created: true
                };
            }
            hasMoneyData(settings, categoryBudgets, expenses, payables) {
                return settings?.budgetAmount !== undefined || categoryBudgets.length > 0 || expenses.length > 0 || payables.length > 0;
            }
            async saveSettings(tripId, input) {
                const [existing, categoryBudgets, expenses, payables] = await Promise.all([
                    this.settingsRepository.get(tripId),
                    this.categoryBudgetRepository.listForTrip(tripId),
                    this.expenseRepository.listForTrip(tripId),
                    this.payableRepository.listForTrip(tripId)
                ]);
                const hasMoneyData = this.hasMoneyData(existing, categoryBudgets, expenses, payables);
                const existingCurrency = existing ? Application.normalizeCurrencyCode(existing.currency) : null;
                const legacyCurrency = existingCurrency && !Application.normalizeTwoDecimalCurrencyCode(existingCurrency) ? existingCurrency : null;
                let currency;
                if (legacyCurrency && hasMoneyData) {
                    const requestedCurrency = Application.normalizeCurrencyCode(input.currency);
                    if (requestedCurrency !== legacyCurrency)
                        throw new MoneyValidationError(`Trip currency is locked to legacy ${legacyCurrency} while Money records exist. Clear those records first, then choose a supported two-decimal currency.`);
                    if (input.budgetAmount !== undefined && input.budgetAmount !== existing?.budgetAmount)
                        throw new MoneyValidationError(`Historical ${legacyCurrency} Money is read-only. Clear the existing trip budget before changing monetary values.`);
                    currency = legacyCurrency;
                }
                else {
                    currency = this.validateCurrency(input.currency);
                    if (hasMoneyData) {
                        const canonicalCurrency = existing?.currency ?? this.validateCurrency(await this.appSettingsRepository.getDefaultCurrency());
                        if (currency !== canonicalCurrency)
                            throw new MoneyValidationError(`Trip currency is locked to ${canonicalCurrency} while Money records exist. Clear the trip budget, category budgets, expenses and planned payments before changing it.`);
                    }
                }
                const timestamp = new Date().toISOString();
                const next = {
                    tripId,
                    currency,
                    createdAt: existing?.createdAt ?? timestamp,
                    updatedAt: timestamp
                };
                if (input.budgetAmount !== undefined)
                    next.budgetAmount = this.validateNonNegativeAmount(input.budgetAmount, "Trip budget");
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
                const existing = budgets.find((budget) => budget.categoryId === category.id);
                const timestamp = new Date().toISOString();
                const budget = existing
                    ? { ...existing, amount, updatedAt: timestamp }
                    : { id: Application.Records.createId("category-budget"), tripId, categoryId: category.id, amount, createdAt: timestamp, updatedAt: timestamp };
                await this.settingsRepository.saveCategoryBudget(settingsState.created ? settingsState.settings : undefined, categoryState.created ? category : undefined, budget);
                return budget;
            }
            async deleteCategoryBudget(id) {
                const budget = await this.categoryBudgetRepository.get(id);
                if (!budget) return;
                await this.categoryBudgetRepository.delete(id);
                await this.cleanupCategoryIfUnused(budget.categoryId);
            }
            async createExpense(tripId, input) {
                const trip = await Application.Records.require(this.tripRepository.get(tripId), "Trip not found.");
                const defaultOccurredOn = Application.Temporal.dateInTimeZone(new Date(), trip.timeZone ?? Application.Temporal.systemTimeZone());
                const normalized = this.normalizeExpense(input, defaultOccurredOn);
                const [categoryState, settingsState] = await Promise.all([
                    normalized.categoryName ? this.prepareCategory(normalized.categoryName) : Promise.resolve(undefined),
                    this.ensureCanonicalSettingsForWrite(tripId)
                ]);
                const category = categoryState?.record;
                const timestamp = new Date().toISOString();
                const expense = {
                    id: Application.Records.createId("expense"),
                    tripId,
                    amount: normalized.amount,
                    occurredOn: normalized.occurredOn,
                    createdAt: timestamp,
                    updatedAt: timestamp
                };
                if (category)
                    expense.categoryId = category.id;
                Application.Text.setOptional(expense, "place", normalized.place);
                Application.Text.setOptional(expense, "note", normalized.note);
                Application.Text.setOptional(expense, "paymentMethod", normalized.paymentMethod);
                await this.settingsRepository.saveExpense(settingsState.created ? settingsState.settings : undefined, categoryState?.created ? category : undefined, expense);
                return expense;
            }
            async updateExpense(id, input) {
                const existing = await Application.Records.require(this.expenseRepository.get(id), "Expense not found.");
                const normalized = this.normalizeExpense(input, existing.occurredOn);
                const [categoryState, settingsState] = await Promise.all([
                    normalized.categoryName ? this.prepareCategory(normalized.categoryName) : Promise.resolve(undefined),
                    this.ensureCanonicalSettingsForWrite(existing.tripId)
                ]);
                const category = categoryState?.record;
                const expense = {
                    ...existing,
                    amount: normalized.amount,
                    occurredOn: normalized.occurredOn,
                    updatedAt: new Date().toISOString()
                };
                if (category)
                    expense.categoryId = category.id;
                else
                    delete expense.categoryId;
                Application.Text.setOptional(expense, "place", normalized.place);
                Application.Text.setOptional(expense, "note", normalized.note);
                Application.Text.setOptional(expense, "paymentMethod", normalized.paymentMethod);
                await this.settingsRepository.saveExpense(settingsState.created ? settingsState.settings : undefined, categoryState?.created ? category : undefined, expense);
                if (existing.categoryId && existing.categoryId !== expense.categoryId)
                    await this.cleanupCategoryIfUnused(existing.categoryId);
                return expense;
            }
            expense(id) {
                return this.expenseRepository.get(id);
            }
            async deleteExpense(id) {
                const expense = await this.expenseRepository.get(id);
                if (!expense)
                    return;
                const timestamp = new Date().toISOString();
                const [events, payables] = await Promise.all([
                    this.itineraryRepository.listForTrip(expense.tripId),
                    this.payableRepository.listForTrip(expense.tripId)
                ]);
                const changedEvents = events
                    .filter((event) => (event.expenseIds ?? []).includes(id))
                    .map((event) => ({ ...event, expenseIds: (event.expenseIds ?? []).filter((expenseId) => expenseId !== id), updatedAt: timestamp }));
                const changedPayables = payables
                    .filter((payable) => payable.expenseId === id)
                    .map((payable) => {
                    const next = { ...payable, updatedAt: timestamp };
                    delete next.expenseId;
                    return next;
                });
                await this.expenseRepository.deleteWithReferenceUpdates(id, changedEvents, changedPayables);
                if (expense.categoryId)
                    await this.cleanupCategoryIfUnused(expense.categoryId);
            }
            async categoryForExpense(id) {
                const expense = await this.expenseRepository.get(id);
                return expense?.categoryId ? this.categoryRepository.get(expense.categoryId) : undefined;
            }
            async createPayable(tripId, input) {
                const normalized = this.normalizePayable(input);
                const [categoryState, settingsState] = await Promise.all([
                    normalized.categoryName ? this.prepareCategory(normalized.categoryName) : Promise.resolve(undefined),
                    this.ensureCanonicalSettingsForWrite(tripId)
                ]);
                const category = categoryState?.record;
                const timestamp = new Date().toISOString();
                const payable = {
                    id: Application.Records.createId("payable"), tripId, title: normalized.title, paid: false, createdAt: timestamp, updatedAt: timestamp
                };
                if (normalized.amount !== undefined)
                    payable.amount = normalized.amount;
                if (category)
                    payable.categoryId = category.id;
                Application.Text.setOptional(payable, "dueDate", normalized.dueDate);
                Application.Text.setOptional(payable, "notes", normalized.notes);
                await this.settingsRepository.savePayable(settingsState.created ? settingsState.settings : undefined, categoryState?.created ? category : undefined, payable);
                return payable;
            }
            async deletePayable(id) {
                const payable = await this.payableRepository.get(id);
                if (!payable) return;
                await this.payableRepository.delete(id);
                if (payable.categoryId)
                    await this.cleanupCategoryIfUnused(payable.categoryId);
            }
            async setPayablePaid(id, paid, createExpense = false) {
                const existing = await Application.Records.require(this.payableRepository.get(id), "Payment not found.");
                if (!paid && existing.expenseId && await this.expenseRepository.get(existing.expenseId)) {
                    throw new MoneyValidationError("This payment is linked to an expense. Remove that expense before marking it unpaid.");
                }
                const settingsState = await this.ensureCanonicalSettingsForWrite(existing.tripId);
                const timestamp = new Date().toISOString();
                const next = { ...existing, paid, updatedAt: timestamp };
                if (paid && createExpense && !next.expenseId) {
                    if (next.amount === undefined)
                        throw new MoneyValidationError("Add an amount before recording this payment as an expense.");
                    const trip = await this.tripRepository.get(next.tripId);
                    const expense = {
                        id: Application.Records.createId("expense"), tripId: next.tripId, amount: next.amount, occurredOn: Application.Temporal.dateInTimeZone(new Date(), trip?.timeZone ?? Application.Temporal.systemTimeZone()),
                        note: `Paid: ${next.title}`, createdAt: timestamp, updatedAt: timestamp
                    };
                    if (next.categoryId)
                        expense.categoryId = next.categoryId;
                    next.expenseId = expense.id;
                    if (settingsState.created)
                        await this.settingsRepository.savePaidExpense(settingsState.settings, next, expense);
                    else
                        await this.payableRepository.savePaidWithExpense(next, expense);
                    return next;
                }
                if (settingsState.created)
                    await this.settingsRepository.savePayable(settingsState.settings, undefined, next);
                else
                    await this.payableRepository.save(next);
                return next;
            }
            normalizePayable(input) {
                const result = {
                    title: Application.Text.required(input.title, 180, "Add what needs to be paid.", "Keep the payment title under 180 characters.", (message) => new MoneyValidationError(message))
                };
                if (input.amount !== undefined)
                    result.amount = this.validatePositiveAmount(input.amount, "Payment amount");
                const categoryName = input.categoryName?.trim();
                if (categoryName)
                    result.categoryName = this.validateCategoryName(categoryName);
                if (input.dueDate?.trim())
                    result.dueDate = this.validateDate(input.dueDate);
                Application.Text.assignOptional(result, "notes", this.normalizeOptionalText(input.notes, 1200, "Keep payment notes under 1,200 characters.", false));
                return result;
            }
            normalizeExpense(input, defaultOccurredOn) {
                const result = {
                    amount: this.validatePositiveAmount(input.amount, "Expense amount"),
                    occurredOn: this.validateDate(input.occurredOn ?? defaultOccurredOn)
                };
                const categoryName = input.categoryName?.trim();
                if (categoryName)
                    result.categoryName = this.validateCategoryName(categoryName);
                Application.Text.assignOptional(result, "place", this.normalizeOptionalText(input.place, 180, "Keep the place under 180 characters."));
                Application.Text.assignOptional(result, "note", this.normalizeOptionalText(input.note, 1200, "Keep the expense note under 1,200 characters.", false));
                Application.Text.assignOptional(result, "paymentMethod", this.normalizeOptionalText(input.paymentMethod, 100, "Keep the payment method under 100 characters."));
                return result;
            }
            async categoryUsage(categoryId) {
                const category = await Application.Records.require(this.categoryRepository.get(categoryId), "Expense category not found.");
                const [budgets, expenses, payables] = await Promise.all([
                    this.categoryBudgetRepository.listForCategory(categoryId),
                    this.expenseRepository.listForCategory(categoryId),
                    this.payableRepository.listForCategory(categoryId)
                ]);
                return { category, budgetCount: budgets.length, expenseCount: expenses.length, payableCount: payables.length, referenceCount: budgets.length + expenses.length + payables.length };
            }
            async renameCategory(categoryId, name) {
                const existing = await Application.Records.require(this.categoryRepository.get(categoryId), "Expense category not found.");
                const normalized = this.validateCategoryName(name);
                const targetKey = Application.Text.key(normalized);
                const collision = (await this.categoryRepository.list()).find((category) => category.id !== categoryId && Application.Text.key(category.name) === targetKey);
                if (collision)
                    throw new MoneyValidationError(`A category named ${collision.name} already exists.`);
                if (existing.name === normalized)
                    return existing;
                const next = { ...existing, name: normalized, updatedAt: new Date().toISOString() };
                await this.categoryRepository.save(next);
                return next;
            }
            async deleteCategory(categoryId) {
                const usage = await this.categoryUsage(categoryId);
                if (usage.referenceCount > 0)
                    throw new MoneyValidationError(`This category is still used by ${usage.referenceCount} Money record${usage.referenceCount === 1 ? "" : "s"}. Remove or reassign those references first.`);
                await this.categoryRepository.delete(categoryId);
            }
            async cleanupCategoryIfUnused(categoryId) {
                if (!categoryId) return;
                const [budgets, expenses, payables] = await Promise.all([
                    this.categoryBudgetRepository.listForCategory(categoryId),
                    this.expenseRepository.listForCategory(categoryId),
                    this.payableRepository.listForCategory(categoryId)
                ]);
                if (budgets.length === 0 && expenses.length === 0 && payables.length === 0)
                    await this.categoryRepository.delete(categoryId);
            }
            async prepareCategory(name) {
                const index = Application.Reusable.indexByName(await this.categoryRepository.list(), (category) => category.name);
                const existing = index.get(Application.Text.key(name));
                if (existing) return { record: existing, created: false };
                const timestamp = new Date().toISOString();
                return { record: { id: Application.Records.createId("expense-category"), name, createdAt: timestamp, updatedAt: timestamp }, created: true };
            }
            validateCategoryName(value) {
                return Application.Text.required(value, 80, "Add a category name.", "Keep the category under 80 characters.", (message) => new MoneyValidationError(message));
            }
            validateCurrency(value) {
                const normalized = Application.normalizeTwoDecimalCurrencyCode(value);
                if (!normalized)
                    throw new MoneyValidationError("Use a supported three-letter currency with two decimal places, such as INR, USD or EUR.");
                return normalized;
            }
            validatePositiveAmount(value, label) {
                if (!Number.isFinite(value) || value <= 0 || value > TravelCompanion.Data.DATA_LIMITS.moneyAmount) {
                    throw new MoneyValidationError(`${label} must be greater than zero.`);
                }
                return Math.round(value * 100) / 100;
            }
            validateNonNegativeAmount(value, label) {
                if (!Number.isFinite(value) || value < 0 || value > TravelCompanion.Data.DATA_LIMITS.moneyAmount) {
                    throw new MoneyValidationError(`${label} must be zero or greater.`);
                }
                return Math.round(value * 100) / 100;
            }
            validateDate(value) {
                if (!Application.Dates.isIsoDate(value))
                    throw new MoneyValidationError("Choose a valid expense date.");
                return value;
            }
            normalizeOptionalText(value, max, message, collapseWhitespace = true) {
                return Application.Text.optional(value, max, message, (error) => new MoneyValidationError(error), collapseWhitespace);
            }
        }
        Application.MoneyService = MoneyService;
    })(Application = TravelCompanion.Application || (TravelCompanion.Application = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Application;
    (function (Application) {
        class ResourceValidationError extends Error {
            constructor(message) {
                super(message);
                this.name = "ResourceValidationError";
            }
        }
        Application.ResourceValidationError = ResourceValidationError;
        const ResourceValidation = {
            unique(entries, name, exceptId) {
                const key = Application.Text.key(name);
                if (entries.some((entry) => entry.id !== exceptId && Application.Text.key(entry.name) === key))
                    throw new ResourceValidationError("A permanent record with this name already exists.");
            },
            requiredName(value, max, emptyMessage) {
                return Application.Text.required(value, max, emptyMessage, `Keep this under ${max} characters.`, (message) => new ResourceValidationError(message));
            },
            optionalText(value, max, longMessage, collapseWhitespace = true) {
                return Application.Text.optional(value, max, longMessage, (message) => new ResourceValidationError(message), collapseWhitespace);
            }
        };
        class ItemLibraryService {
            constructor(items, tripItems) { this.items = items; this.tripItems = tripItems; }
            async catalog() {
                const [items, tripItems] = await Promise.all([this.items.list(), this.tripItems.list()]);
                const usage = new Map();
                tripItems.forEach((entry) => {
                    const current = usage.get(entry.itemId) ?? { trips: new Set(), references: 0 };
                    current.trips.add(entry.tripId); current.references += 1; usage.set(entry.itemId, current);
                });
                return items.map((item) => {
                    const itemUsage = usage.get(item.id);
                    return { item, tripCount: itemUsage?.trips.size ?? 0, referenceCount: itemUsage?.references ?? 0 };
                }).sort((a, b) => a.item.name.localeCompare(b.item.name, undefined, { sensitivity: "base" }));
            }
            async create(name, category) {
                const normalized = ResourceValidation.requiredName(name, 140, "Add an item name.");
                const normalizedCategory = Application.ItemCategories.normalize(category, (message) => new ResourceValidationError(message));
                ResourceValidation.unique((await this.items.list()).map((item) => ({ id: item.id, name: item.name })), normalized);
                const timestamp = new Date().toISOString();
                const item = { id: Application.Records.createId("item"), name: normalized, category: normalizedCategory, createdAt: timestamp, updatedAt: timestamp };
                await this.items.save(item); return item;
            }
            async update(id, name, category) {
                const existing = await Application.Records.require(this.items.get(id), "Item not found.");
                const normalized = ResourceValidation.requiredName(name, 140, "Add an item name.");
                const normalizedCategory = Application.ItemCategories.normalize(category, (message) => new ResourceValidationError(message));
                ResourceValidation.unique((await this.items.list()).map((item) => ({ id: item.id, name: item.name })), normalized, id);
                const item = { ...existing, name: normalized, category: normalizedCategory, updatedAt: new Date().toISOString() };
                await this.items.save(item); return item;
            }
            async delete(id) {
                if ((await this.tripItems.list()).some((entry) => entry.itemId === id))
                    throw new ResourceValidationError("Remove this item from its trips before deleting it from the Item Library.");
                await this.items.delete(id);
            }
        }
        Application.ItemLibraryService = ItemLibraryService;
        class PeopleService {
            constructor(people, encounters, itinerary) { this.people = people; this.encounters = encounters; this.itinerary = itinerary; }
            async catalog() {
                const [people, encounters, itinerary] = await Promise.all([this.people.list(), this.encounters.list(), this.itinerary.list()]);
                const usage = new Map();
                const entryFor = (personId) => { const entry = usage.get(personId) ?? { trips: new Set(), encounters: 0, itinerary: 0 }; usage.set(personId, entry); return entry; };
                encounters.forEach((encounter) => { const entry = entryFor(encounter.personId); entry.trips.add(encounter.tripId); entry.encounters += 1; });
                itinerary.forEach((event) => event.personIds.forEach((personId) => { const entry = entryFor(personId); entry.trips.add(event.tripId); entry.itinerary += 1; }));
                return people.map((person) => {
                    const personUsage = usage.get(person.id);
                    return { person, tripCount: personUsage?.trips.size ?? 0, encounterCount: personUsage?.encounters ?? 0, itineraryCount: personUsage?.itinerary ?? 0 };
                }).sort((a, b) => a.person.name.localeCompare(b.person.name, undefined, { sensitivity: "base" }));
            }
            normalize(input) {
                const result = { name: ResourceValidation.requiredName(input.name, 120, "Add the person's name.") };
                Application.Text.assignOptional(result, "phone", ResourceValidation.optionalText(input.phone, 80, "Keep the phone number under 80 characters."));
                const email = ResourceValidation.optionalText(input.email, 180, "Keep the email under 180 characters.");
                if (email && !/^\S+@\S+\.\S+$/.test(email)) throw new ResourceValidationError("Enter a valid email address or leave it blank.");
                Application.Text.assignOptional(result, "email", email);
                Application.Text.assignOptional(result, "otherContact", ResourceValidation.optionalText(input.otherContact, 240, "Keep other contact details under 240 characters."));
                const socialLink = ResourceValidation.optionalText(input.socialLink, 500, "Keep the social link under 500 characters.", false);
                if (socialLink && !/^https?:\/\//i.test(socialLink)) throw new ResourceValidationError("Social links must start with http:// or https://.");
                Application.Text.assignOptional(result, "socialLink", socialLink);
                Application.Text.assignOptional(result, "notes", ResourceValidation.optionalText(input.notes, 1500, "Keep person notes under 1,500 characters.", false));
                return result;
            }
            async create(input) {
                const normalized = this.normalize(input);
                const timestamp = new Date().toISOString();
                const person = { id: Application.Records.createId("person"), name: normalized.name, createdAt: timestamp, updatedAt: timestamp };
                for (const key of ["phone", "email", "otherContact", "socialLink", "notes"]) Application.Text.setOptional(person, key, normalized[key]);
                await this.people.save(person); return person;
            }
            async update(id, input) {
                const existing = await Application.Records.require(this.people.get(id), "Person not found.");
                const normalized = this.normalize(input);
                const person = { ...existing, name: normalized.name, updatedAt: new Date().toISOString() };
                for (const key of ["phone", "email", "otherContact", "socialLink", "notes"]) Application.Text.setOptional(person, key, normalized[key]);
                await this.people.save(person); return person;
            }
            async delete(id) {
                const [encounters, itinerary] = await Promise.all([this.encounters.list(), this.itinerary.list()]);
                if (encounters.some((entry) => entry.personId === id) || itinerary.some((event) => event.personIds.includes(id)))
                    throw new ResourceValidationError("This person is still referenced by a trip. Remove those trip relationships before deleting the permanent contact.");
                await this.people.delete(id);
            }
        }
        Application.PeopleService = PeopleService;
        class DocumentService {
            constructor(documents, itinerary, trips) {
                this.documents = documents;
                this.itinerary = itinerary;
                this.trips = trips;
            }
            list() {
                return this.documents.list();
            }
            get(id) {
                return this.documents.get(id);
            }
            async catalog() {
                const [documents, itinerary, trips] = await Promise.all([this.documents.list(), this.itinerary.list(), this.trips.list()]);
                const usage = new Map();
                itinerary.forEach((event) => event.documentIds.forEach((documentId) => {
                    const entry = usage.get(documentId) ?? { trips: new Set(), itinerary: 0 };
                    entry.trips.add(event.tripId);
                    entry.itinerary += 1;
                    usage.set(documentId, entry);
                }));
                const tripById = new Map(trips.map((trip) => [trip.id, trip]));
                return documents.map((document) => {
                    const documentUsage = usage.get(document.id);
                    const reusable = document.reusable !== false;
                    return {
                        document,
                        scope: reusable ? "global" : "trip",
                        ownerTrip: !reusable && document.tripId ? tripById.get(document.tripId) : undefined,
                        tripCount: documentUsage?.trips.size ?? 0,
                        itineraryCount: documentUsage?.itinerary ?? 0
                    };
                }).sort((a, b) => a.document.title.localeCompare(b.document.title, undefined, { sensitivity: "base" }));
            }
            normalize(input) {
                const kinds = ["passport", "ticket", "booking", "insurance", "permit", "other"];
                const kind = input.kind ?? "other";
                if (!kinds.includes(kind)) throw new ResourceValidationError("Choose a valid document type.");
                const result = { title: ResourceValidation.requiredName(input.title, 180, "Add a document title."), kind };
                Application.Text.assignOptional(result, "referenceNumber", ResourceValidation.optionalText(input.referenceNumber, 180, "Keep the reference under 180 characters."));
                const externalUrl = ResourceValidation.optionalText(input.externalUrl, 1000, "Keep the link under 1,000 characters.", false);
                if (externalUrl) {
                    let url;
                    try { url = new URL(externalUrl); }
                    catch { throw new ResourceValidationError("Enter a valid http or https link."); }
                    if (url.protocol !== "http:" && url.protocol !== "https:") throw new ResourceValidationError("Document links must use http or https.");
                    result.externalUrl = url.toString();
                }
                Application.Text.assignOptional(result, "notes", ResourceValidation.optionalText(input.notes, 1500, "Keep document notes under 1,500 characters.", false));
                return result;
            }
            async normalizeLifecycle(input) {
                const reusable = input.reusable !== false;
                if (reusable)
                    return { reusable: true };
                const tripId = String(input.tripId ?? "").trim();
                if (!tripId)
                    throw new ResourceValidationError("Choose a trip for a trip-specific document.");
                if (!(await this.trips.get(tripId)))
                    throw new ResourceValidationError("Choose a valid trip for this document.");
                return { reusable: false, tripId };
            }
            sameScope(document, lifecycle) {
                if (lifecycle.reusable)
                    return document.reusable !== false;
                return document.reusable === false && document.tripId === lifecycle.tripId;
            }
            async create(input) {
                const [normalized, lifecycle, existing] = await Promise.all([
                    Promise.resolve(this.normalize(input)),
                    this.normalizeLifecycle(input),
                    this.documents.list()
                ]);
                ResourceValidation.unique(existing.filter((document) => this.sameScope(document, lifecycle)).map((document) => ({ id: document.id, name: document.title })), normalized.title);
                const timestamp = new Date().toISOString();
                const document = {
                    id: Application.Records.createId("document"),
                    title: normalized.title,
                    kind: normalized.kind,
                    reusable: lifecycle.reusable,
                    createdAt: timestamp,
                    updatedAt: timestamp
                };
                if (!lifecycle.reusable)
                    document.tripId = lifecycle.tripId;
                Application.Text.setOptional(document, "referenceNumber", normalized.referenceNumber);
                Application.Text.setOptional(document, "externalUrl", normalized.externalUrl);
                Application.Text.setOptional(document, "notes", normalized.notes);
                await this.documents.save(document);
                return document;
            }
            createTripDocument(tripId, input) {
                return this.create({ ...input, reusable: false, tripId });
            }
            async update(id, input) {
                const existing = await Application.Records.require(this.documents.get(id), "Document not found.");
                const normalized = this.normalize(input);
                const lifecycle = { reusable: existing.reusable !== false, ...(existing.reusable === false ? { tripId: existing.tripId } : {}) };
                ResourceValidation.unique((await this.documents.list()).filter((document) => this.sameScope(document, lifecycle)).map((document) => ({ id: document.id, name: document.title })), normalized.title, id);
                const document = { ...existing, title: normalized.title, kind: normalized.kind, reusable: lifecycle.reusable, updatedAt: new Date().toISOString() };
                if (lifecycle.reusable)
                    delete document.tripId;
                else
                    document.tripId = lifecycle.tripId;
                Application.Text.setOptional(document, "referenceNumber", normalized.referenceNumber);
                Application.Text.setOptional(document, "externalUrl", normalized.externalUrl);
                Application.Text.setOptional(document, "notes", normalized.notes);
                await this.documents.save(document);
                return document;
            }
            async resolveForItinerary(tripId, titles) {
                if (titles.length === 0)
                    return [];
                if (!(await this.trips.get(tripId)))
                    throw new ResourceValidationError("Trip not found for related documents.");
                const documents = await this.documents.list();
                const index = (records) => Application.Reusable.indexByName(records, (document) => document.title);
                const tripDocuments = index(documents.filter((document) => document.reusable === false && document.tripId === tripId));
                const reusableDocuments = index(documents.filter((document) => document.reusable !== false));
                const ids = [];
                for (const title of titles) {
                    const key = Application.Text.key(title);
                    const existing = tripDocuments.get(key) ?? reusableDocuments.get(key);
                    if (existing) {
                        ids.push(existing.id);
                        continue;
                    }
                    const created = await this.createTripDocument(tripId, { title, kind: "other" });
                    tripDocuments.set(key, created);
                    ids.push(created.id);
                }
                return ids;
            }
            async delete(id) {
                if ((await this.itinerary.list()).some((event) => event.documentIds.includes(id)))
                    throw new ResourceValidationError("This document is still linked to an itinerary event. Remove that relationship before deleting the document record.");
                await this.documents.delete(id);
            }
            kindLabel(kind) {
                if (kind === "passport") return "Passport";
                if (kind === "ticket") return "Ticket";
                if (kind === "booking") return "Booking";
                if (kind === "insurance") return "Insurance";
                if (kind === "permit") return "Permit";
                return "Reference";
            }
        }
        Application.DocumentService = DocumentService;
        class SettingsService {
            constructor(settings) { this.settings = settings; }
            getDefaultCurrency() { return this.settings.getDefaultCurrency(); }
            async setDefaultCurrency(value) {
                const currency = Application.normalizeTwoDecimalCurrencyCode(value);
                if (!currency) throw new ResourceValidationError("Use a supported three-letter currency with two decimal places, such as INR, USD or EUR.");
                await this.settings.setDefaultCurrency(currency); return currency;
            }
        }
        Application.SettingsService = SettingsService;
        Application.BackupPrivacyContract = Object.freeze({
            manualExport: "plaintext-user-initiated",
            automaticCloudBackup: "encrypted-or-explicit-plaintext-opt-in",
            localDatabaseEncryptionRequired: false,
            silentCloudUploadAllowed: false
        });
        class BackupService {
            constructor(backupRepository, settings) { this.backupRepository = backupRepository; this.settings = settings; }
            summary() {
                return this.backupRepository.summary();
            }
            async exportBackup(themePreference) {
                return {
                    format: this.backupRepository.backupContract().format,
                    formatVersion: this.backupRepository.backupContract().formatVersion,
                    databaseSchemaVersion: this.backupRepository.databaseVersion(),
                    exportedAt: new Date().toISOString(),
                    settings: { themePreference, defaultCurrency: await this.settings.getDefaultCurrency() },
                    data: await this.backupRepository.exportData()
                };
            }
            parse(text) {
                let value;
                try { value = JSON.parse(text); }
                catch { throw new Error("Backup is not valid JSON."); }
                return this.backupRepository.validateBackup(value);
            }
            inspectBackup(text) {
                const backup = this.parse(text);
                const defaultCurrency = Application.normalizeTwoDecimalCurrencyCode(backup.settings.defaultCurrency);
                if (!defaultCurrency) throw new Error("Backup default currency is not supported by the current two-decimal Money model.");
                const recordCount = Object.values(backup.data).reduce((total, records) => total + records.length, 0);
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
                const inspected = this.inspectBackup(text);
                await this.backupRepository.restoreData(inspected.backup.data, inspected.defaultCurrency);
                return {
                    recordCount: inspected.recordCount,
                    tripCount: inspected.tripCount,
                    exportedAt: inspected.exportedAt,
                    defaultCurrency: inspected.defaultCurrency,
                    themePreference: inspected.themePreference
                };
            }
        }
        Application.BackupService = BackupService;
    })(Application = TravelCompanion.Application || (TravelCompanion.Application = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Application;
    (function (Application) {
        const freezeRouteList = (values) => Object.freeze([...values]);
        const LIFECYCLE_ROUTES = freezeRouteList(["plan", "travel", "return", "remember"]);
        const MONEY_ROUTE = "money";
        const ROUTE_VOCABULARY = Object.freeze({
            topLevel: freezeRouteList(["trips", "today", "inbox", "more"]),
            lifecycle: LIFECYCLE_ROUTES,
            money: MONEY_ROUTE,
            more: freezeRouteList(["items", "people", "documents", "export", "settings"])
        });
        Application.RouteVocabulary = ROUTE_VOCABULARY;
        const ROUTES = Object.freeze(Object.fromEntries(ROUTE_VOCABULARY.topLevel.map((name) => [name, Object.freeze({ kind: "top-level", name, hash: `#/${name}` })])));
        const DEFAULT_MORE_SECTION = ROUTE_VOCABULARY.more[0];
        const MORE_ROUTE_PATTERN = new RegExp(`^#/more/(${ROUTE_VOCABULARY.more.join("|")})$`);
        const WORKSPACE_ROUTE_PATTERN = new RegExp(`^#/trip/([^/?#]+)/(${ROUTE_VOCABULARY.lifecycle.join("|")})$`);
        const MONEY_ROUTE_PATTERN = new RegExp(`^#/trip/([^/?#]+)/${MONEY_ROUTE}$`);
        class HashRouter {
            constructor() {
                this.listener = null;
                this.onHashChange = () => this.emit();
            }
            start(listener) {
                this.listener = listener;
                window.addEventListener("hashchange", this.onHashChange);
                if (!this.resolve(window.location.hash)) {
                    window.location.replace(ROUTES.trips.hash);
                    return;
                }
                this.emit();
            }
            resolve(hash) {
                if (hash === ROUTES.more.hash)
                    return { kind: "more", name: "more", section: DEFAULT_MORE_SECTION, hash };
                const moreMatch = MORE_ROUTE_PATTERN.exec(hash);
                if (moreMatch?.[1]) {
                    return { kind: "more", name: "more", section: moreMatch[1], hash };
                }
                const topLevel = Object.values(ROUTES).find((route) => route.hash === hash);
                if (topLevel)
                    return topLevel;
                const workspaceMatch = WORKSPACE_ROUTE_PATTERN.exec(hash);
                if (workspaceMatch?.[1] && workspaceMatch[2]) {
                    try {
                        const tripId = decodeURIComponent(workspaceMatch[1]);
                        const lifecycle = workspaceMatch[2];
                        return { kind: "trip", name: "trip", tripId, lifecycle, hash };
                    }
                    catch {
                        return null;
                    }
                }
                const moneyMatch = MONEY_ROUTE_PATTERN.exec(hash);
                if (moneyMatch?.[1]) {
                    try {
                        const tripId = decodeURIComponent(moneyMatch[1]);
                        return { kind: "trip-money", name: MONEY_ROUTE, tripId, hash };
                    }
                    catch {
                        return null;
                    }
                }
                return null;
            }
            routeFor(name) {
                return ROUTES[name];
            }
            tripWorkspaceHash(id, lifecycle) {
                return `#/trip/${encodeURIComponent(id)}/${lifecycle}`;
            }
            tripMoneyHash(id) {
                return `#/trip/${encodeURIComponent(id)}/${MONEY_ROUTE}`;
            }
            moreHash(section) {
                return `#/more/${section}`;
            }
            emit() {
                const route = this.resolve(window.location.hash);
                if (!route) {
                    window.location.replace(ROUTES.trips.hash);
                    return;
                }
                this.listener?.(route);
            }
        }
        Application.HashRouter = HashRouter;
    })(Application = TravelCompanion.Application || (TravelCompanion.Application = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var Presentation;
    (function (Presentation) {
        const DEFAULT_THEME_PREFERENCE = "system";
        const THEME_STORAGE_KEY = "travelCompanion.themePreference.v1";
        class PresentationKernel {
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
                return document.documentElement.dataset.theme === "travel-dark" ? "travel-dark" : "travel-light";
            }
            themePreference() { return this.preference; }
            applyThemePreference(preference) {
                const dark = preference === "dark" || (preference === "system" && this.systemPrefersDark());
                const theme = dark ? "travel-dark" : "travel-light";
                document.documentElement.dataset.theme = theme;
                document.documentElement.style.colorScheme = dark ? "dark" : "light";
                this.synchronizeMetadata();
            }
            synchronizeMetadata() {
                const color = getComputedStyle(document.documentElement).getPropertyValue("--tc-meta-theme-color").trim();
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
            read(key, fallback) {
                try { return localStorage.getItem(key) ?? fallback; }
                catch { return fallback; }
            }
            write(key, value) {
                try { localStorage.setItem(key, value); }
                catch { }
            }
            dispatchChange(type, detail) {
                try { window.dispatchEvent(new CustomEvent(`travelcompanion:${type}`, { detail })); }
                catch { }
            }
        }
        Presentation.kernel = new PresentationKernel();
        Presentation.kernel.start();
    })(Presentation = TravelCompanion.Presentation || (TravelCompanion.Presentation = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var UI;
    (function (UI) {
        const PATHS = {
            trips: '<path d="M4 7.5h16v11H4z"/><path d="M8 7.5V5.75A1.75 1.75 0 0 1 9.75 4h4.5A1.75 1.75 0 0 1 16 5.75V7.5"/><path d="M4 12h16"/>',
            today: '<rect x="4" y="5.5" width="16" height="14" rx="2"/><path d="M8 3.5v4M16 3.5v4M4 9.5h16"/><path d="M8 13h3v3H8z"/>',
            inbox: '<path d="M4 5h16v14H4z"/><path d="m4 13 4-4h8l4 4"/><path d="M8 13h8"/>',
            more: '<circle cx="6" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="18" cy="12" r="1.5"/>'
        };
        function icon(name) {
            return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${PATHS[name]}</svg>`;
        }
        UI.icon = icon;
        UI.RoutePresentation = Object.freeze({
            topLevel: Object.freeze({
                trips: Object.freeze({ label: "Trips", icon: "trips" }),
                today: Object.freeze({ label: "Today", icon: "today" }),
                inbox: Object.freeze({ label: "Inbox", icon: "inbox" }),
                more: Object.freeze({ label: "More", icon: "more" })
            }),
            trip: Object.freeze({
                plan: Object.freeze({ label: "Plan", eyebrow: "Before the trip", title: "Prepare the journey", description: "Preparation, operational tasks, packing, itinerary, goals and habits form one coherent planning workspace without changing navigation or trip context.", modules: Object.freeze(["Preparation", "Tasks", "Packing", "Itinerary", "Goals & habits"]) }),
                travel: Object.freeze({ label: "Travel", eyebrow: "During the trip", title: "Operate from what matters now", description: "The active-trip workspace derives Today, upcoming plans, current tasks, habit check-ins and item state directly from their source records.", modules: Object.freeze(["Today", "Upcoming", "Current tasks", "Habits & items"]) }),
                return: Object.freeze({ label: "Return", eyebrow: "Before coming home", title: "Close the journey deliberately", description: "Return packing, item reconciliation, unfinished obligations and departure-day events converge here without duplicating their underlying records.", modules: Object.freeze(["Return packing", "Outstanding items", "Departure", "Close-out"]) }),
                remember: Object.freeze({ label: "Remember", eyebrow: "After and throughout", title: "Preserve what mattered", description: "Journal entries, notes, people, places and final reflection form the durable memory layer of this trip while remaining optional and lightweight.", modules: Object.freeze(["Journal", "Notes", "People & places", "Reflection"]) }),
                money: Object.freeze({ label: "Money" })
            }),
            more: Object.freeze({
                items: Object.freeze({ label: "Item Library", description: "Reusable belongings across trips" }),
                people: Object.freeze({ label: "People", description: "Permanent contacts and trip relationships" }),
                documents: Object.freeze({ label: "Documents", description: "Travel references and external links" }),
                export: Object.freeze({ label: "Export", description: "Portable structured backup" }),
                settings: Object.freeze({ label: "Settings", description: "Small global preferences" })
            })
        });
    })(UI = TravelCompanion.UI || (TravelCompanion.UI = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var UI;
    (function (UI) {
        function escapeHtml(value) {
            return value
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;")
                .replace(/\"/g, "&quot;")
                .replace(/'/g, "&#039;");
        }
        UI.escapeHtml = escapeHtml;
        UI.Feedback = {
            reveal(root, feedback) {
                if (!root || !feedback?.selector)
                    return;
                const element = root.matches?.(feedback.selector) ? root : root.querySelector?.(feedback.selector);
                if (!element)
                    return;
                const className = feedback.kind === "state" ? "is-state-changing" : "is-entering";
                element.classList.remove("is-entering", "is-state-changing");
                void element.getBoundingClientRect?.();
                element.classList.add(className);
                window.setTimeout(() => element.classList.remove(className), feedback.kind === "state" ? 220 : 260);
            },
            async leave(element) {
                if (!element || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
                    return;
                element.classList.add("is-leaving");
                await new Promise((resolve) => window.setTimeout(resolve, 150));
            }
        };
        const dialogTriggers = new WeakMap();
        UI.Accessibility = {
            announce(message, mode = "polite") {
                if (!message)
                    return;
                const region = document.querySelector(mode === "assertive" ? "[data-app-alert]" : "[data-app-announcer]");
                if (!(region instanceof HTMLElement))
                    return;
                region.textContent = "";
                window.setTimeout(() => {
                    if (region.isConnected)
                        region.textContent = message;
                }, 20);
            },
            openDialog(dialog, initialSelector) {
                if (!(dialog instanceof HTMLDialogElement) || dialog.open)
                    return;
                const active = document.activeElement;
                const main = document.querySelector("#main-content");
                dialogTriggers.set(dialog, active instanceof HTMLElement ? active : null);
                const focusFallback = () => {
                    if (main instanceof HTMLElement && main.isConnected)
                        main.focus({ preventScroll: true });
                };
                const restore = () => {
                    const trigger = dialogTriggers.get(dialog);
                    dialogTriggers.delete(dialog);
                    window.setTimeout(() => {
                        if (trigger?.isConnected) {
                            trigger.focus({ preventScroll: true });
                            // Destructive actions can remove the trigger shortly after the dialog closes.
                            // If focus consequently falls back to the document, move it to the stable main region.
                            window.setTimeout(() => {
                                const activeElement = document.activeElement;
                                if (!trigger.isConnected && (!activeElement || activeElement === document.body || !activeElement.isConnected))
                                    focusFallback();
                            }, 240);
                        }
                        else {
                            focusFallback();
                        }
                    }, 0);
                };
                dialog.addEventListener("close", restore, { once: true });
                dialog.showModal();
                window.requestAnimationFrame(() => {
                    const selectors = initialSelector
                        ? [initialSelector]
                        : ['[autofocus]', '[data-dialog-initial-focus]', 'input:not([type="hidden"]):not([disabled])', 'select:not([disabled])', 'textarea:not([disabled])', 'button:not([disabled])'];
                    const target = selectors.map((selector) => dialog.querySelector(selector)).find((candidate) => candidate instanceof HTMLElement);
                    if (target instanceof HTMLElement) {
                        target.focus({ preventScroll: true });
                    }
                    else {
                        if (!dialog.hasAttribute("tabindex"))
                            dialog.setAttribute("tabindex", "-1");
                        dialog.focus({ preventScroll: true });
                    }
                });
            },
            focusMain(main) {
                if (!(main instanceof HTMLElement))
                    return;
                main.focus({ preventScroll: true });
            },
            setBusy(element, busy) {
                if (!(element instanceof HTMLElement))
                    return;
                if (busy)
                    element.setAttribute("aria-busy", "true");
                else
                    element.removeAttribute("aria-busy");
            }
        };
    })(UI = TravelCompanion.UI || (TravelCompanion.UI = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var UI;
    (function (UI) {
        let Format;
        (function (Format) {
            function isoDate(iso) {
                return TravelCompanion.Application.Temporal.isoDateAtNoon(iso);
            }
            function time(iso, twoDigitHour = false, timeZone) {
                return TravelCompanion.Application.Temporal.formatTripDateTime(iso, timeZone ?? TravelCompanion.Application.Temporal.systemTimeZone(), { hour: twoDigitHour ? "2-digit" : "numeric", minute: "2-digit" });
            }
            Format.time = time;
            function compactDateTime(iso, twoDigitHour = false, timeZone) {
                return TravelCompanion.Application.Temporal.formatTripDateTime(iso, timeZone ?? TravelCompanion.Application.Temporal.systemTimeZone(), {
                    day: "numeric", month: "short", hour: twoDigitHour ? "2-digit" : "numeric", minute: "2-digit"
                });
            }
            Format.compactDateTime = compactDateTime;
            function date(iso, includeYear = true) {
                return new Intl.DateTimeFormat(undefined, {
                    day: "numeric",
                    month: "short",
                    ...(includeYear ? { year: "numeric" } : {})
                }).format(isoDate(iso));
            }
            Format.date = date;
            function weekdayDate(iso, includeYear = false) {
                return new Intl.DateTimeFormat(undefined, {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    ...(includeYear ? { year: "numeric" } : {})
                }).format(isoDate(iso));
            }
            Format.weekdayDate = weekdayDate;
            function timelineDate(iso) {
                return new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(isoDate(iso));
            }
            Format.timelineDate = timelineDate;
            function dateTime(iso, timeZone) {
                return TravelCompanion.Application.Temporal.formatTripDateTime(iso, timeZone ?? TravelCompanion.Application.Temporal.systemTimeZone(), {
                    day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit"
                });
            }
            Format.dateTime = dateTime;
            function currency(amount, currencyCode) {
                try {
                    return new Intl.NumberFormat(undefined, { style: "currency", currency: currencyCode, maximumFractionDigits: 2 }).format(amount);
                }
                catch {
                    return `${currencyCode} ${amount.toFixed(2)}`;
                }
            }
            Format.currency = currency;
            function dateRange(startIso, endIso) {
                const start = isoDate(startIso);
                const end = isoDate(endIso);
                const formatter = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" });
                if (startIso === endIso)
                    return formatter.format(start);
                const rangeFormatter = formatter;
                return typeof rangeFormatter.formatRange === "function"
                    ? rangeFormatter.formatRange(start, end)
                    : `${formatter.format(start)} – ${formatter.format(end)}`;
            }
            Format.dateRange = dateRange;
            function localDateTimeInput(iso, timeZone) {
                return TravelCompanion.Application.Temporal.instantToTripLocal(iso, timeZone ?? TravelCompanion.Application.Temporal.systemTimeZone());
            }
            Format.localDateTimeInput = localDateTimeInput;
            function personLabel(person) {
                const detail = person.email || person.phone || person.otherContact || person.socialLink || `ID ${String(person.id).slice(-6)}`;
                return `${person.name} · ${detail}`;
            }
            Format.personLabel = personLabel;
            function timeZoneOptions() {
                const current = TravelCompanion.Application.Temporal.systemTimeZone();
                let zones = [current, "UTC"];
                try {
                    if (typeof Intl.supportedValuesOf === "function") zones = [current, ...Intl.supportedValuesOf("timeZone"), "UTC"];
                }
                catch { /* Keep the compact fallback list. */ }
                return [...new Set(zones)].map((zone) => `<option value="${UI.escapeHtml(zone)}"></option>`).join("");
            }
            Format.timeZoneOptions = timeZoneOptions;
            function tripStatus(status) {
                return status === "active" ? "Active" : status === "upcoming" ? "Upcoming" : "Past";
            }
            Format.tripStatus = tripStatus;
            function derivedTripStatus(status) {
                return status === "not-started" ? "Not started" : status === "needs-attention" ? "Needs attention" : status === "ready" ? "Ready" : status === "complete" ? "Complete" : "In progress";
            }
            Format.derivedTripStatus = derivedTripStatus;
            function tripStatusPhase(phase) {
                return phase === "departure" ? "Departure readiness" : phase === "return" ? "Return readiness" : phase === "closure" ? "Closure status" : "Trip attention";
            }
            Format.tripStatusPhase = tripStatusPhase;
            function tripKind(kind) {
                return kind === "extended" ? "Extended stay" : "Short trip";
            }
            Format.tripKind = tripKind;
            function habitCadence(cadence) {
                return cadence === "daily" ? "Daily" : cadence === "weekly" ? "Weekly" : "Flexible";
            }
            Format.habitCadence = habitCadence;
        })(Format = UI.Format || (UI.Format = {}));
    })(UI = TravelCompanion.UI || (TravelCompanion.UI = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var UI;
    (function (UI) {
        const SHORT_TRIP_EMPHASIS = {
            kind: "short",
            plan: {
                eyebrow: "Before the trip",
                title: "Prepare the trip",
                description: "For a shorter journey, timing, packing and unresolved preparation stay close to the top. Goals and habits remain available without dominating the plan.",
                moduleOrder: ["itinerary", "packing", "preparation", "tasks", "goals-habits"]
            },
            travel: {
                eyebrow: "Trip-level Today",
                title: "What matters now",
                description: "Today’s schedule and the belongings actually moving with you come first, followed by unresolved tasks and routines.",
                metricOrder: ["next", "items", "tasks", "habits"],
                panelOrder: ["events", "items", "tasks", "habits"],
            }
        };
        const EXTENDED_STAY_EMPHASIS = {
            kind: "extended",
            plan: {
                eyebrow: "Set up the stay",
                title: "Establish the rhythm",
                description: "For a longer stay, goals and routines lead, followed by appointments and practical setup. Packing stays available without making the whole stay feel like one long departure checklist.",
                moduleOrder: ["tasks", "goals-habits", "itinerary", "preparation", "packing"]
            },
            travel: {
                eyebrow: "Ongoing stay",
                title: "What matters now",
                description: "Ongoing obligations and routines lead. Appointments and current belongings remain visible without forcing every day into a rigid itinerary.",
                metricOrder: ["tasks", "habits", "next", "items"],
                panelOrder: ["tasks", "habits", "events", "items"],
            }
        };
        function tripPresentationEmphasis(kind) {
            return kind === "extended" ? EXTENDED_STAY_EMPHASIS : SHORT_TRIP_EMPHASIS;
        }
        UI.tripPresentationEmphasis = tripPresentationEmphasis;
    })(UI = TravelCompanion.UI || (TravelCompanion.UI = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var UI;
    (function (UI) {
        class GlobalTodayScreen {
            constructor(service, router) {
                this.service = service;
                this.router = router;
                this.today = TravelCompanion.Application.Temporal.localIsoDate();
            }
            async mount(container) {
                const expectedHash = this.router.routeFor("today").hash;
                container.innerHTML = `<div class="screen" data-screen="today-loading"><div class="loading-state" role="status" aria-live="polite">Reading what matters today…</div></div>`;
                try {
                    const catalog = await this.service.catalog();
                    if (window.location.hash !== expectedHash)
                        return;
                    this.today = catalog.today;
                    container.innerHTML = this.render(catalog);
                    this.bind(container);
                }
                catch (error) {
                    console.error("Global Today failed to load.", error);
                    if (window.location.hash === expectedHash) {
                        container.innerHTML = `<div class="screen" data-screen="today-error"><section class="empty-state tc-card tc-empty-state"><p class="empty-state__label">Today is unavailable</p><p>Ayana could not derive the current operational view from local data.</p></section></div>`;
                    }
                }
            }
            bind(container) {
                container.onchange = (event) => {
                    const input = event.target;
                    if (!(input instanceof HTMLInputElement))
                        return;
                    if (input.matches("[data-today-prep-toggle]")) {
                        const id = input.dataset.prepId;
                        if (id)
                            void this.setPreparation(container, id, input.checked, input);
                        return;
                    }
                    if (input.matches("[data-today-task-toggle]")) {
                        const id = input.dataset.taskId;
                        if (id) void this.setTask(container, id, input.checked, input);
                        return;
                    }
                    if (input.matches("[data-today-goal-toggle]")) {
                        const id = input.dataset.goalId;
                        if (id)
                            void this.setGoal(container, id, input.checked, input);
                        return;
                    }
                    if (input.matches("[data-today-habit-toggle]")) {
                        const id = input.dataset.habitId;
                        const tripId = input.dataset.tripId;
                        const date = input.dataset.habitDate;
                        if (id && tripId && date)
                            void this.setHabit(container, id, tripId, date, input.checked, input);
                    }
                };
                container.onclick = (event) => {
                    const target = event.target;
                    if (!(target instanceof Element))
                        return;
                    const button = target.closest("[data-today-item-action]");
                    const id = button?.dataset.tripItemId;
                    if (button && id)
                        void this.advanceItem(container, id, button);
                };
            }
            render(catalog) {
                if (catalog.focusTrips.length === 0)
                    return this.renderEmpty(catalog.today);
                const activeCount = catalog.activeTrips.length;
                const focusLine = activeCount > 0
                    ? `${activeCount} active ${activeCount === 1 ? "trip" : "trips"}${catalog.nextTrip ? " · next trip in view" : ""}`
                    : "No active trip · looking ahead to your next trip";
                const next = catalog.summary.nextEvent;
                const habitsValue = catalog.summary.habitsDue > 0 ? `${catalog.summary.habitsSatisfied}/${catalog.summary.habitsDue}` : "—";
                const habitsLabel = catalog.summary.habitsDue > 0 ? "due habits complete" : "no habits due";
                return `
        <div class="screen today-screen" data-screen="today" data-today-region>
          <header class="screen-header today-header">
            <div><p class="eyebrow">Cross-trip operational view</p><h1>Today</h1><p>What matters across active and upcoming travel.</p></div>
            <div class="today-header__meta"><strong>${UI.escapeHtml(UI.Format.weekdayDate(catalog.today))}</strong><span>${UI.escapeHtml(focusLine)}</span></div>
          </header>

          <section class="travel-pulse tc-card today-pulse" aria-label="Cross-trip operational summary">
            <div class="travel-metric tc-metric travel-metric--next"><span>Next</span><strong>${UI.escapeHtml(next ? UI.Format.time(next.entry.event.startsAt, false, next.entry.timeZone) : "—")}</strong><small>${UI.escapeHtml(next ? `${next.entry.event.title} · ${next.trip.name}` : "No upcoming event")}</small></div>
            <div class="travel-metric tc-metric"><span>Tasks</span><strong>${catalog.summary.taskCount}</strong><small>outstanding across focus trips</small></div>
            <div class="travel-metric tc-metric"><span>Habits</span><strong>${UI.escapeHtml(habitsValue)}</strong><small>${UI.escapeHtml(habitsLabel)}</small></div>
            <div class="travel-metric tc-metric"><span>Items</span><strong>${catalog.summary.itemAttentionCount}</strong><small>${catalog.summary.withMeCount} currently with you</small></div>
          </section>

          ${this.renderAttention(catalog)}
          ${this.renderFocusTrips(catalog)}

          <div class="today-grid">
            ${this.renderSchedule(catalog)}
            ${this.renderHabits(catalog)}
            ${this.renderTasks(catalog)}
            ${this.renderMoney(catalog)}
            ${this.renderItems(catalog)}
          </div>
        </div>`;
            }
            renderEmpty(today) {
                return `
        <div class="screen today-screen" data-screen="today" data-today-region>
          <header class="screen-header today-header"><div><p class="eyebrow">Cross-trip operational view</p><h1>Today</h1><p>What matters now will be derived from your active and upcoming travel.</p></div><div class="today-header__meta"><strong>${UI.escapeHtml(UI.Format.weekdayDate(today))}</strong><span>No current travel context</span></div></header>
          <section class="today-empty tc-card tc-empty-state"><p class="empty-state__label">Nothing needs your attention here yet</p><p>Create a trip and Today will automatically synthesize its itinerary, preparation, tasks, goals, habits, packing and relevant money signals.</p><a class="tc-button tc-button--primary" href="${this.router.routeFor("trips").hash}">Open Trips</a></section>
        </div>`;
            }
            renderAttention(catalog) {
                if (catalog.preparationAttention.length === 0 && catalog.reminders.length === 0 && catalog.importantNotes.length === 0) return "";
                const counts = [];
                if (catalog.preparationAttention.length) counts.push(`${catalog.preparationAttention.length} preparation`);
                if (catalog.reminders.length) counts.push(`${catalog.reminders.length} ${catalog.reminders.length === 1 ? "reminder" : "reminders"}`);
                if (catalog.importantNotes.length) counts.push(`${catalog.importantNotes.length} important ${catalog.importantNotes.length === 1 ? "note" : "notes"}`);
                return `<section class="travel-panel today-attention tc-card" aria-labelledby="today-attention-title"><header class="travel-panel__header"><div><p class="kicker">Attention</p><h3 id="today-attention-title">What needs noticing now</h3><p>${UI.escapeHtml(counts.join(" · "))}</p></div></header>${catalog.preparationAttention.length ? `<div class="travel-item-group"><p class="travel-subhead">Preparation still unresolved</p><div class="travel-check-list">${catalog.preparationAttention.map((item) => `<label class="travel-check-row"><input type="checkbox" data-today-prep-toggle data-prep-id="${UI.escapeHtml(item.task.id)}" aria-label="Complete preparation ${UI.escapeHtml(item.task.title)}"/><span class="travel-check-row__box" aria-hidden="true"></span><span class="travel-check-row__body"><strong>${UI.escapeHtml(item.task.title)}</strong><small>Preparation · ${UI.escapeHtml(item.trip.name)}</small></span></label>`).join("")}</div></div>` : ""}${catalog.reminders.length ? `<div class="travel-item-group"><p class="travel-subhead">Reminders</p>${catalog.reminders.map((item) => { const reminder = item.reminder; const meta = [item.trip.name, reminder.entry.event.location].filter(Boolean).join(" · "); return `<div class="travel-item-row travel-item-row--static"><div><strong>${UI.escapeHtml(reminder.entry.event.title)}</strong><small>${UI.escapeHtml(meta)}</small></div><span class="tc-chip tc-chip--accent">${reminder.minutesUntilStart <= 0 ? "Now" : `In ${reminder.minutesUntilStart} min`}</span></div>`; }).join("")}</div>` : ""}${catalog.importantNotes.length ? `<div class="travel-item-group"><p class="travel-subhead">Important notes</p>${catalog.importantNotes.map((item) => `<div class="travel-item-row travel-item-row--static"><div><strong>${UI.escapeHtml(item.entry.content)}</strong><small>${UI.escapeHtml(item.trip.name)} · ${item.entry.importantUntil ? `Until ${UI.escapeHtml(UI.Format.date(item.entry.importantUntil, false))}` : "Until cleared"}</small></div><a class="tc-button tc-button--quiet" href="${this.router.tripWorkspaceHash(item.trip.id, "remember")}">Open</a></div>`).join("")}</div>` : ""}</section>`;
            }
            renderFocusTrips(catalog) {
                return `
        <section class="today-focus" aria-labelledby="today-focus-title">
          <header class="today-section-heading"><div><p class="kicker">Travel context</p><h2 id="today-focus-title">Trips in focus</h2></div><span>${catalog.activeTrips.length ? "Active travel first; nearest upcoming trip also stays visible." : "Your nearest upcoming trip is the current planning horizon."}</span></header>
          <div class="today-focus__grid">${catalog.focusTrips.map((focus) => this.renderFocusTrip(focus)).join("")}</div>
        </section>`;
            }
            renderFocusTrip(focus) {
                const { trip, catalog } = focus;
                const active = focus.scope === "active";
                const context = active && catalog.context.dayNumber
                    ? `Day ${catalog.context.dayNumber} of ${catalog.context.dayCount}`
                    : `Starts ${UI.Format.date(trip.startDate)}`;
                return `
        <article class="today-trip tc-card${active ? " is-active" : ""}">
          <div class="today-trip__top"><span class="tc-chip${active ? " tc-chip--accent" : ""}">${active ? "Active" : "Next trip"}</span><span>${trip.kind === "extended" ? "Extended stay" : "Short trip"}</span></div>
          <h3>${UI.escapeHtml(trip.name)}</h3>
          <p>${UI.escapeHtml(context)}</p>
          <div class="today-trip__signals"><span><strong>${catalog.summary.taskCount}</strong> tasks</span><span><strong>${catalog.summary.itemAttentionCount}</strong> items</span>${active ? `<span><strong>${catalog.summary.habitsSatisfied}/${catalog.summary.habitsDue}</strong> habits</span>` : ""}</div>
          <a class="today-trip__link" href="${this.router.tripWorkspaceHash(trip.id, "travel")}">Open Travel</a>
        </article>`;
            }
            renderSchedule(catalog) {
                return `
        <section class="travel-panel today-schedule tc-card" aria-labelledby="today-schedule-title">
          <header class="travel-panel__header"><div><p class="kicker">Current events</p><h3 id="today-schedule-title">Schedule</h3><p>${catalog.todayEvents.length ? `${catalog.todayEvents.length} ${catalog.todayEvents.length === 1 ? "event" : "events"} today` : "No active-trip events today"}</p></div></header>
          ${catalog.todayEvents.length ? `<div class="today-event-list">${catalog.todayEvents.map((item) => this.renderEvent(item, true)).join("")}</div>` : `<div class="travel-empty"><p>No events on today's active-trip timelines.</p><span>Future itinerary entries remain visible below.</span></div>`}
          ${catalog.upcomingEvents.length ? `<div class="travel-upcoming"><p class="travel-subhead">Coming up</p>${catalog.upcomingEvents.map((item) => this.renderUpcomingEvent(item)).join("")}</div>` : ""}
        </section>`;
            }
            renderEvent(item, showState) {
                const past = new Date(item.entry.event.startsAt).getTime() < Date.now();
                const meta = [item.trip.name, item.entry.event.location].filter(Boolean);
                return `<article class="travel-event${item.entry.event.completed ? " is-complete" : ""}${past ? " is-past" : ""}"><time datetime="${UI.escapeHtml(item.entry.event.startsAt)}">${UI.escapeHtml(UI.Format.time(item.entry.event.startsAt, false, item.entry.timeZone))}</time><div><strong>${UI.escapeHtml(item.entry.event.title)}</strong><small>${meta.map(UI.escapeHtml).join(" · ")}</small></div>${showState ? `<a class="tc-chip" href="${this.router.tripWorkspaceHash(item.trip.id, "travel")}">${item.entry.event.completed ? "Complete" : past ? "Past" : "Open"}</a>` : ""}</article>`;
            }
            renderUpcomingEvent(item) {
                return `<div class="travel-upcoming__row"><time datetime="${UI.escapeHtml(item.entry.event.startsAt)}">${UI.escapeHtml(UI.Format.compactDateTime(item.entry.event.startsAt, false, item.entry.timeZone))}</time><span><strong>${UI.escapeHtml(item.entry.event.title)}</strong> · ${UI.escapeHtml(item.trip.name)}${item.entry.event.location ? ` · ${UI.escapeHtml(item.entry.event.location)}` : ""}</span></div>`;
            }
            renderTasks(catalog) {
                const outstanding = catalog.tasks.length + catalog.goals.length;
                const completed = catalog.completedTasks.length + catalog.completedGoals.length;
                const summary = outstanding ? `${catalog.tasks.length} ${catalog.tasks.length === 1 ? "task" : "tasks"} · ${catalog.goals.length} ${catalog.goals.length === 1 ? "goal" : "goals"}` : "Nothing outstanding";
                return `<section class="travel-panel today-tasks tc-card" aria-labelledby="today-tasks-title"><header class="travel-panel__header"><div><p class="kicker">Current work</p><h3 id="today-tasks-title">Tasks &amp; goals</h3><p>${UI.escapeHtml(summary)}</p></div></header>${outstanding ? `<div class="travel-check-list">${catalog.tasks.map((item) => this.renderTask(item)).join("")}${catalog.goals.map((item) => this.renderGoal(item)).join("")}</div>` : `<div class="travel-empty"><p>Nothing needs action here.</p></div>`}${completed ? `<details class="completed-records"><summary>Completed · ${completed}</summary><div class="travel-check-list completed-records__list">${catalog.completedTasks.map((item) => this.renderTask(item)).join("")}${catalog.completedGoals.map((item) => this.renderGoal(item)).join("")}</div></details>` : ""}</section>`;
            }
            renderTask(item) {
                const task = item.task;
                const meta = ["Task", item.trip.name, task.priority === "important" ? "Important" : "", task.dueAt ? `Due ${UI.Format.compactDateTime(task.dueAt, false, item.trip.timeZone)}` : "", item.completed ? "Completed" : ""].filter(Boolean).join(" · ");
                return `<label class="travel-check-row${item.completed ? " is-complete" : ""}"><input type="checkbox" data-today-task-toggle data-task-id="${UI.escapeHtml(task.id)}"${item.completed ? " checked" : ""} aria-label="${item.completed ? "Undo" : "Complete"} ${UI.escapeHtml(task.title)}"/><span class="travel-check-row__box" aria-hidden="true"></span><span class="travel-check-row__body"><strong>${UI.escapeHtml(task.title)}</strong><small>${UI.escapeHtml(meta)}</small></span></label>`;
            }
            renderGoal(item) {
                return `<label class="travel-check-row${item.completed ? " is-complete" : ""}"><input type="checkbox" data-today-goal-toggle data-goal-id="${UI.escapeHtml(item.goal.id)}"${item.completed ? " checked" : ""} aria-label="${item.completed ? "Undo" : "Complete"} ${UI.escapeHtml(item.goal.title)}"/><span class="travel-check-row__box" aria-hidden="true"></span><span class="travel-check-row__body"><strong>${UI.escapeHtml(item.goal.title)}</strong><small>Goal · ${UI.escapeHtml(item.trip.name)}${item.completed ? " · Completed" : ""}</small></span></label>`;
            }
            renderMoney(catalog) {
                if (!catalog.moneySignals.length) return `<section class="travel-panel today-money tc-card" aria-labelledby="today-money-title"><header class="travel-panel__header"><div><p class="kicker">Money</p><h3 id="today-money-title">Current spending</h3><p>No spending or payment signal in the current travel context.</p></div></header></section>`;
                return `<section class="travel-panel today-money tc-card" aria-labelledby="today-money-title"><header class="travel-panel__header"><div><p class="kicker">Money</p><h3 id="today-money-title">Current spending</h3><p>Amounts remain per trip and currency rather than being combined incorrectly.</p></div></header><div class="travel-item-group">${catalog.moneySignals.map((signal) => { const summary = signal.money.summary, currency = signal.money.settings.currency; const meta = [`${UI.Format.currency(summary.spentToday, currency)} today`]; if (summary.remaining !== undefined) meta.push(`${UI.Format.currency(summary.remaining, currency)} remaining`); if (signal.duePayables.length) meta.push(`${signal.duePayables.length} due ${signal.duePayables.length === 1 ? "payment" : "payments"}`); else if (summary.payableCount) meta.push(`${summary.payableCount} outstanding ${summary.payableCount === 1 ? "payment" : "payments"}`); return `<div class="travel-item-row travel-item-row--static"><div><strong>${UI.escapeHtml(signal.trip.name)}</strong><small>${UI.escapeHtml(meta.join(" · "))}</small></div><a class="tc-button tc-button--quiet" href="${this.router.tripMoneyHash(signal.trip.id)}">Money</a></div>`; }).join("")}</div></section>`;
            }
            renderHabits(catalog) {
                return `
        <section class="travel-panel today-habits tc-card" aria-labelledby="today-habits-title">
          <header class="travel-panel__header"><div><p class="kicker">Habits</p><h3 id="today-habits-title">Across active trips</h3><p>${catalog.activeTrips.length ? "Only active-trip habits are executable here." : "No active trip, so no habits are due."}</p></div></header>
          ${catalog.habits.length ? `<div class="travel-habit-list">${catalog.habits.map((habit) => this.renderHabit(habit)).join("")}</div>` : `<div class="travel-empty"><p>No active-trip habits.</p><span>Habits become operational when their trip is active.</span></div>`}
        </section>`;
            }
            renderHabit(item) {
                const { habit } = item.status;
                const cadence = habit.cadence === "daily" ? "Daily" : habit.cadence === "weekly" ? "Weekly" : "Flexible";
                const state = item.status.satisfied ? "Complete" : item.status.due ? "Due" : "Optional";
                return `<label class="travel-habit-row${item.status.satisfied ? " is-complete" : ""}"><input type="checkbox" data-today-habit-toggle data-habit-id="${UI.escapeHtml(habit.id)}" data-trip-id="${UI.escapeHtml(item.trip.id)}" data-habit-date="${UI.escapeHtml(item.date)}"${item.status.satisfied ? " checked" : ""} aria-label="${item.status.satisfied ? "Undo" : "Complete"} ${UI.escapeHtml(habit.title)}"/><span class="travel-check-row__box" aria-hidden="true"></span><span class="travel-habit-row__body"><strong>${UI.escapeHtml(habit.title)}</strong><small>${UI.escapeHtml(cadence)} · ${UI.escapeHtml(item.trip.name)}</small></span><span class="tc-chip${item.status.due && !item.status.satisfied ? " tc-chip--accent" : ""}">${state}</span></label>`;
            }
            renderItems(catalog) {
                return `
        <section class="travel-panel today-items tc-card" aria-labelledby="today-items-title">
          <header class="travel-panel__header"><div><p class="kicker">Items</p><h3 id="today-items-title">Belongings needing context</h3><p>${catalog.packingAttention.length} need attention · ${catalog.withMe.length} with you</p></div></header>
          ${catalog.packingAttention.length ? `<div class="travel-item-group"><p class="travel-subhead">Needs attention</p>${catalog.packingAttention.map((item) => this.renderAttentionItem(item)).join("")}</div>` : ""}
          ${catalog.withMe.length ? `<div class="travel-item-group"><p class="travel-subhead">With you</p>${catalog.withMe.map((item) => this.renderWithMeItem(item)).join("")}</div>` : ""}
          ${catalog.packingAttention.length === 0 && catalog.withMe.length === 0 ? `<div class="travel-empty"><p>No current items to show.</p><span>Packing remains the source of truth.</span></div>` : ""}
        </section>`;
            }
            renderAttentionItem(item) {
                const { tripItem } = item.entry;
                const action = tripItem.state === "need" ? "Mark ready" : tripItem.state === "ready" ? "Pack" : "With me";
                const state = tripItem.state === "need" ? "Need" : tripItem.state === "ready" ? "Ready" : "Packed";
                return `<div class="travel-item-row"><div><strong>${UI.escapeHtml(item.entry.item.name)}</strong><small>${UI.escapeHtml(state)} · ${UI.escapeHtml(item.trip.name)}</small></div><button class="tc-button tc-button--quiet" type="button" data-today-item-action="advance" data-trip-item-id="${UI.escapeHtml(tripItem.id)}">${action}</button></div>`;
            }
            renderWithMeItem(item) {
                return `<div class="travel-item-row travel-item-row--static"><div><strong>${UI.escapeHtml(item.entry.item.name)}</strong><small>With me · ${UI.escapeHtml(item.trip.name)}</small></div><span class="tc-chip">With me</span></div>`;
            }
            async setPreparation(container, id, completed, input) {
                input.disabled = true;
                try {
                    await this.service.setPreparationCompleted(id, completed);
                    await this.refresh(container);
                }
                catch (error) {
                    console.error("Today preparation update failed.", error);
                    input.checked = !completed;
                    input.disabled = false;
                }
            }
            async setTask(container, id, completed, input) {
                input.disabled = true;
                try { await this.service.setTaskCompleted(id, completed); await this.refresh(container); }
                catch (error) { console.error("Travel task update failed.", error); input.checked = !completed; input.disabled = false; }
            }
            async setTask(container, id, completed, input) {
                input.disabled = true;
                try { await this.service.setTaskCompleted(id, completed); await this.refresh(container); }
                catch (error) { console.error("Today task update failed.", error); input.checked = !completed; input.disabled = false; }
            }
            async setGoal(container, id, completed, input) {
                input.disabled = true;
                try {
                    await this.service.setGoalCompleted(id, completed);
                    await this.refresh(container);
                }
                catch (error) {
                    console.error("Today goal update failed.", error);
                    input.checked = !completed;
                    input.disabled = false;
                }
            }
            async setHabit(container, id, tripId, date, completed, input) {
                input.disabled = true;
                try {
                    await this.service.setHabitSatisfied(id, tripId, date, completed);
                    await this.refresh(container);
                    UI.Accessibility.announce(completed ? "Habit completed." : "Habit reopened.");
                }
                catch (error) {
                    console.error("Today habit check-in failed.", error);
                    input.checked = !completed;
                    input.disabled = false;
                }
            }
            async advanceItem(container, id, button) {
                if (button.disabled)
                    return;
                button.disabled = true;
                try {
                    await this.service.advanceItem(id);
                    await this.refresh(container);
                }
                catch (error) {
                    console.error("Today item update failed.", error);
                    button.disabled = false;
                }
            }
            async refresh(container) {
                const catalog = await this.service.catalog();
                this.today = catalog.today;
                const region = container.querySelector("[data-today-region]");
                if (region)
                    region.outerHTML = this.render(catalog);
            }
        }
        UI.GlobalTodayScreen = GlobalTodayScreen;
    })(UI = TravelCompanion.UI || (TravelCompanion.UI = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var UI;
    (function (UI) {
        class InboxScreen {
            constructor(service, router) {
                this.service = service;
                this.router = router;
                this.container = null;
                this.catalog = null;
            }
            async mount(container) {
                const expectedHash = this.router.routeFor("inbox").hash;
                this.container = container;
                container.innerHTML = `<div class="screen" data-screen="inbox-loading"><div class="loading-state" role="status" aria-live="polite">Opening Inbox…</div></div>`;
                try {
                    const catalog = await this.service.catalog();
                    if (window.location.hash !== expectedHash)
                        return;
                    this.catalog = catalog;
                    container.innerHTML = this.render(catalog);
                    this.bind(container);
                }
                catch (error) {
                    console.error("Inbox failed to load.", error);
                    if (window.location.hash === expectedHash) {
                        container.innerHTML = `<div class="screen" data-screen="inbox-error"><section class="empty-state tc-card tc-empty-state"><p class="empty-state__label">Inbox is unavailable</p><p>Ayana could not read your captured information from local storage.</p></section></div>`;
                    }
                }
            }
            bind(container) {
                const captureForm = container.querySelector("[data-inbox-capture-form]");
                captureForm?.addEventListener("submit", (event) => {
                    event.preventDefault();
                    void this.capture(captureForm);
                });
                container.onclick = (event) => {
                    const target = event.target;
                    if (!(target instanceof Element))
                        return;
                    const organize = target.closest("[data-inbox-organize]");
                    if (organize?.dataset.inboxOrganize) {
                        this.openOrganizeDialog(organize.dataset.inboxOrganize);
                        return;
                    }
                    const remove = target.closest("[data-inbox-delete]");
                    if (remove?.dataset.inboxDelete)
                        void this.remove(remove.dataset.inboxDelete);
                };
                const dialog = container.querySelector("[data-inbox-dialog]");
                const organizeForm = dialog?.querySelector("[data-inbox-organize-form]");
                organizeForm?.addEventListener("submit", (event) => {
                    event.preventDefault();
                    void this.organize(organizeForm);
                });
                organizeForm?.querySelector("[name='destination']")?.addEventListener("change", () => {
                    this.syncOrganizeFields(organizeForm);
                });
                organizeForm?.querySelector("[name='documentScope']")?.addEventListener("change", () => {
                    this.syncOrganizeFields(organizeForm);
                });
                dialog?.querySelector("[data-inbox-dialog-close]")?.addEventListener("click", () => dialog.close());
            }
            render(catalog) {
                const count = catalog.items.length;
                return `
        <div class="screen inbox-screen" data-screen="inbox" data-inbox-region>
          <header class="screen-header inbox-header">
            <p class="eyebrow">Capture first · organise later</p>
            <h1>Inbox</h1>
            <p>Put travel information here without deciding what it is yet. Move it into its natural home when convenient.</p>
          </header>

          <section class="inbox-capture tc-card" aria-labelledby="inbox-capture-title">
            <div class="inbox-capture__heading"><div><p class="kicker">Quick capture</p><h2 id="inbox-capture-title">Add anything</h2></div><span class="tc-chip">${count} unresolved</span></div>
            <form class="inbox-capture__form" data-inbox-capture-form>
              <label class="form-field inbox-capture__field"><span class="sr-only">Inbox item</span><textarea class="tc-field" name="content" rows="2" maxlength="1200" placeholder="Restaurant recommendation, booking reference, address, buy umbrella…" required></textarea></label>
              <button class="tc-button tc-button--primary" type="submit">Capture</button>
            </form>
            <p class="form-message" data-inbox-message role="status" aria-live="polite"></p>
          </section>

          <section class="inbox-list-section" aria-labelledby="inbox-list-title">
            <header class="today-section-heading"><div><p class="kicker">Unresolved</p><h2 id="inbox-list-title">Captured information</h2></div><span>${count ? "Newest first · organise only when useful." : "Nothing waiting to be organised."}</span></header>
            ${count ? `<div class="inbox-list tc-card">${catalog.items.map((item) => this.renderItem(item)).join("")}</div>` : this.renderEmpty()}
          </section>

          ${this.renderOrganizeDialog(catalog)}
        </div>`;
            }
            renderItem(item) {
                return `<article class="inbox-row" data-inbox-item-id="${UI.escapeHtml(item.id)}">
        <div class="inbox-row__content"><p>${UI.escapeHtml(item.content)}</p><small>Captured ${UI.escapeHtml(this.formatCapturedAt(item.createdAt))}</small></div>
        <div class="inbox-row__actions"><button class="tc-button tc-button--quiet" type="button" data-inbox-organize="${UI.escapeHtml(item.id)}">Organise</button><button class="tc-button tc-button--quiet" type="button" data-inbox-delete="${UI.escapeHtml(item.id)}">Delete</button></div>
      </article>`;
            }
            renderEmpty() {
                return `<div class="inbox-empty tc-card tc-empty-state"><p class="empty-state__label">Inbox clear</p><p>Capture something whenever organising it immediately would slow you down.</p></div>`;
            }
            renderOrganizeDialog(catalog) {
                const tripOptions = catalog.trips.map((trip) => `<option value="${UI.escapeHtml(trip.id)}">${UI.escapeHtml(trip.name)}</option>`).join("");
                const noTrips = catalog.trips.length === 0;
                const destinationOptions = noTrips
                    ? `<optgroup label="Global"><option value="document">Document record</option></optgroup>`
                    : `<optgroup label="Plan"><option value="preparation">Preparation</option><option value="task">Task</option><option value="itinerary">Itinerary event</option><option value="goal">Goal</option><option value="habit">Habit</option></optgroup><optgroup label="Packing"><option value="packing">Packing item</option></optgroup><optgroup label="Money"><option value="expense">Expense</option></optgroup><optgroup label="Remember"><option value="note">Note</option><option value="person">Person encountered</option><option value="place">Place visited</option></optgroup><optgroup label="Global"><option value="document">Document record</option></optgroup>`;
                return `<dialog class="inbox-dialog tc-dialog" data-inbox-dialog aria-labelledby="inbox-organize-title">
        <form class="inbox-dialog__body" data-inbox-organize-form>
          <input type="hidden" name="itemId" />
          <header class="trip-dialog__header inbox-dialog__header"><div><p class="kicker">Organise later</p><h2 id="inbox-organize-title">Move to its natural home</h2></div><button class="dialog-close" type="button" data-inbox-dialog-close aria-label="Close">×</button></header>
          <div class="inbox-dialog__fields">
            <label class="form-field"><span>Captured information</span><textarea class="tc-field" name="content" rows="3" maxlength="1200" required></textarea></label>
            <div class="inbox-dialog__grid">
              ${noTrips ? "" : `<label class="form-field" data-inbox-trip-field><span>Trip</span><select class="tc-field" name="tripId" required>${tripOptions}</select></label>`}
              <label class="form-field"><span>Move to</span><select class="tc-field" name="destination" required>${destinationOptions}</select></label>
            </div>
            ${noTrips ? `<div class="inbox-dialog__no-trips" data-inbox-trip-guidance><strong>No trip available for trip documents</strong><p>You can still save this capture as a reusable Document. Create a trip first for trip-specific tickets, bookings and references.</p></div>` : ""}
            <label class="form-field inbox-organize-extra" data-inbox-itinerary-field hidden><span>When?</span><input class="tc-field" type="datetime-local" name="startsAtLocal" /></label>
            <label class="form-field inbox-organize-extra" data-inbox-habit-field hidden><span>Cadence</span><select class="tc-field" name="cadence"><option value="flexible">Flexible</option><option value="daily">Daily</option><option value="weekly">Weekly</option></select></label>
            <div class="inbox-organize-extra inbox-money-fields" data-inbox-money-field hidden><label class="form-field"><span>Amount</span><input class="tc-field" type="number" name="amount" min="0.01" step="0.01" inputmode="decimal" /></label><label class="form-field"><span>Category</span><input class="tc-field" type="text" name="categoryName" maxlength="80" placeholder="Optional" /></label></div>
            <div class="inbox-organize-extra inbox-document-fields" data-inbox-document-field hidden><label class="form-field"><span>Document scope</span><select class="tc-field" name="documentScope">${noTrips ? `<option value="reusable">Reusable document</option>` : `<option value="trip">This trip</option><option value="reusable">Reusable across trips</option>`}</select></label><label class="form-field"><span>Document type</span><select class="tc-field" name="documentKind"><option value="other">Other</option><option value="passport">Passport</option><option value="ticket">Ticket</option><option value="booking">Booking</option><option value="insurance">Insurance</option><option value="permit">Permit</option></select></label><label class="form-field"><span>Reference</span><input class="tc-field" type="text" name="documentReference" maxlength="180" /></label><label class="form-field"><span>External link</span><input class="tc-field" type="url" name="documentUrl" maxlength="1000" placeholder="https://…" /></label><label class="form-field"><span>Notes</span><textarea class="tc-field" name="documentNotes" rows="2" maxlength="1500"></textarea></label></div>
            <p class="form-message" data-inbox-dialog-message role="status" aria-live="polite"></p>
          </div>
          <footer class="inbox-dialog__footer"><span class="inbox-dialog__hint">The Inbox copy is removed only after the destination record is saved.</span><button class="tc-button tc-button--primary" type="submit">Move item</button></footer>
        </form>
      </dialog>`;
            }
            async capture(form) {
                const field = form.elements.namedItem("content");
                const button = form.querySelector("button[type='submit']");
                if (!(field instanceof HTMLTextAreaElement) || !button)
                    return;
                button.disabled = true;
                this.setMessage("", false);
                try {
                    await this.service.capture(field.value);
                    field.value = "";
                    await this.refresh();
                    this.setMessage("Captured.", false);
                    this.container?.querySelector("[data-inbox-capture-form] textarea")?.focus();
                }
                catch (error) {
                    this.setMessage(this.errorMessage(error), true);
                    button.disabled = false;
                }
            }
            openOrganizeDialog(id) {
                if (!this.container || !this.catalog)
                    return;
                const item = this.catalog.items.find((candidate) => candidate.id === id);
                const dialog = this.container.querySelector("[data-inbox-dialog]");
                const form = dialog?.querySelector("[data-inbox-organize-form]");
                if (!item || !dialog || !form)
                    return;
                const idField = form.elements.namedItem("itemId");
                const content = form.elements.namedItem("content");
                if (idField instanceof HTMLInputElement)
                    idField.value = item.id;
                if (content instanceof HTMLTextAreaElement)
                    content.value = item.content;
                const message = form.querySelector("[data-inbox-dialog-message]");
                if (message) {
                    message.textContent = "";
                    message.classList.remove("is-error");
                }
                this.syncOrganizeFields(form);
                UI.Accessibility.openDialog(dialog);
                window.setTimeout(() => content instanceof HTMLTextAreaElement && content.focus(), 0);
            }
            syncOrganizeFields(form) {
                const destination = form.elements.namedItem("destination");
                const value = destination instanceof HTMLSelectElement ? destination.value : "";
                const itinerary = form.querySelector("[data-inbox-itinerary-field]");
                const habit = form.querySelector("[data-inbox-habit-field]");
                const money = form.querySelector("[data-inbox-money-field]");
                const documentFields = form.querySelector("[data-inbox-document-field]");
                const tripField = form.querySelector("[data-inbox-trip-field]");
                const trip = form.elements.namedItem("tripId");
                const documentScope = form.elements.namedItem("documentScope");
                const isDocument = value === "document";
                const isTripDocument = isDocument && documentScope instanceof HTMLSelectElement && documentScope.value === "trip";
                if (itinerary)
                    itinerary.hidden = value !== "itinerary";
                if (habit)
                    habit.hidden = value !== "habit";
                if (money)
                    money.hidden = value !== "expense";
                if (documentFields)
                    documentFields.hidden = !isDocument;
                if (tripField)
                    tripField.hidden = isDocument && !isTripDocument;
                if (trip instanceof HTMLSelectElement)
                    trip.required = !isDocument || isTripDocument;
                const when = form.elements.namedItem("startsAtLocal");
                if (when instanceof HTMLInputElement)
                    when.required = value === "itinerary";
                const amount = form.elements.namedItem("amount");
                if (amount instanceof HTMLInputElement)
                    amount.required = value === "expense";
            }
            async organize(form) {
                const itemId = form.elements.namedItem("itemId");
                const content = form.elements.namedItem("content");
                const tripId = form.elements.namedItem("tripId");
                const destination = form.elements.namedItem("destination");
                const when = form.elements.namedItem("startsAtLocal");
                const cadence = form.elements.namedItem("cadence");
                const amount = form.elements.namedItem("amount");
                const categoryName = form.elements.namedItem("categoryName");
                const documentScope = form.elements.namedItem("documentScope");
                const documentKind = form.elements.namedItem("documentKind");
                const documentReference = form.elements.namedItem("documentReference");
                const documentUrl = form.elements.namedItem("documentUrl");
                const documentNotes = form.elements.namedItem("documentNotes");
                const submit = form.querySelector("button[type='submit']");
                const message = form.querySelector("[data-inbox-dialog-message]");
                if (!(itemId instanceof HTMLInputElement) || !(content instanceof HTMLTextAreaElement) || !(destination instanceof HTMLSelectElement) || !submit)
                    return;
                submit.disabled = true;
                if (message) {
                    message.textContent = "";
                    message.classList.remove("is-error");
                }
                try {
                    const current = await this.service.get(itemId.value);
                    if (!current)
                        throw new Error("Inbox item not found.");
                    if (content.value !== current.content)
                        await this.service.update(current.id, content.value);
                    const input = {
                        destination: destination.value
                    };
                    if (tripId instanceof HTMLSelectElement && tripId.value)
                        input.tripId = tripId.value;
                    if (when instanceof HTMLInputElement && when.value)
                        input.startsAtLocal = when.value;
                    if (cadence instanceof HTMLSelectElement)
                        input.cadence = cadence.value;
                    if (amount instanceof HTMLInputElement && amount.value)
                        input.amount = Number(amount.value);
                    if (categoryName instanceof HTMLInputElement && categoryName.value.trim())
                        input.categoryName = categoryName.value;
                    if (documentScope instanceof HTMLSelectElement)
                        input.documentScope = documentScope.value;
                    if (documentKind instanceof HTMLSelectElement)
                        input.documentKind = documentKind.value;
                    if (documentReference instanceof HTMLInputElement && documentReference.value.trim())
                        input.documentReference = documentReference.value;
                    if (documentUrl instanceof HTMLInputElement && documentUrl.value.trim())
                        input.documentUrl = documentUrl.value;
                    if (documentNotes instanceof HTMLTextAreaElement && documentNotes.value.trim())
                        input.documentNotes = documentNotes.value;
                    await this.service.organize(itemId.value, input);
                    form.closest("dialog")?.close();
                    await this.refresh();
                    this.setMessage(`Moved to ${this.service.destinationLabel(input.destination)}.`, false);
                }
                catch (error) {
                    if (message) {
                        message.textContent = this.errorMessage(error);
                        message.classList.add("is-error");
                    }
                    submit.disabled = false;
                }
            }
            async remove(id) {
                if (!window.confirm("Delete this Inbox item?"))
                    return;
                try {
                    await this.service.delete(id);
                    await this.refresh();
                    UI.Accessibility.announce("Inbox item deleted.");
                }
                catch (error) {
                    this.setMessage(this.errorMessage(error), true);
                }
            }
            async refresh() {
                if (!this.container)
                    return;
                this.catalog = await this.service.catalog();
                this.container.innerHTML = this.render(this.catalog);
                this.bind(this.container);
            }
            setMessage(text, error) {
                const message = this.container?.querySelector("[data-inbox-message]");
                if (!message)
                    return;
                message.textContent = text;
                message.classList.toggle("is-error", error);
            }
            errorMessage(error) {
                return error instanceof Error ? error.message : "That Inbox action could not be completed.";
            }
            formatCapturedAt(iso) {
                const date = new Date(iso);
                const now = new Date();
                const sameDay = date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate();
                return sameDay ? UI.Format.time(iso) : UI.Format.compactDateTime(iso);
            }
        }
        UI.InboxScreen = InboxScreen;
    })(UI = TravelCompanion.UI || (TravelCompanion.UI = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var UI;
    (function (UI) {
        class TripScopedController {
            constructor() {
                this.tripId = null;
                this.tripDataChanged = null;
            }
            useTrip(tripId) {
                this.tripId = tripId;
            }
            setTripDataChangedHandler(handler) {
                this.tripDataChanged = handler;
            }
            async notifyTripDataChanged(container, tripId = this.tripId) {
                if (!tripId || !this.tripDataChanged)
                    return;
                try {
                    await this.tripDataChanged(container, tripId);
                }
                catch (error) {
                    console.error("Trip derived summary refresh failed.", error);
                }
            }
        }
        UI.TripScopedController = TripScopedController;
        class MoneyController extends TripScopedController {
            constructor(money) {
                super();
                this.money = money;
                this.tripTimeZone = null;
            }
            useTrip(tripId, tripTimeZone = null) {
                super.useTrip(tripId);
                this.tripTimeZone = tripId ? tripTimeZone : null;
            }
            render(catalog, tripTimeZone = TravelCompanion.Application.Temporal.systemTimeZone()) {
                const currency = catalog.settings.currency;
                const budget = catalog.summary.planned;
                const remaining = catalog.summary.remaining;
                const actual = catalog.summary.actual;
                const categoryOptions = catalog.categories.map((category) => `<option value="${UI.escapeHtml(category.name)}"></option>`).join("");
                const pendingLabel = catalog.summary.payableCount
                    ? `${catalog.summary.payableCount} pending${catalog.summary.payableAmount ? ` · ${UI.Format.currency(catalog.summary.payableAmount, currency)}` : ""}`
                    : "No pending payments";
                const anchorValue = remaining === undefined ? UI.Format.currency(actual, currency) : this.formatSignedMoney(remaining, currency);
                const anchorLabel = remaining === undefined ? "spent so far" : remaining < 0 ? "over budget" : "remaining";
                const budgetProgress = budget && budget > 0 ? Math.min(100, Math.max(0, (actual / budget) * 100)) : 0;
                return `<div class="money-workspace money-workspace--instrument" data-money-workspace>
        <section class="money-position" aria-labelledby="money-position-title">
          <div class="money-position__main">
            <p class="kicker">Financial position · ${UI.escapeHtml(currency)}</p>
            <h2 id="money-position-title">${UI.escapeHtml(anchorValue)}</h2>
            <p class="money-position__label">${UI.escapeHtml(anchorLabel)}</p>
            ${budget !== undefined ? `<div class="money-position__track" aria-label="${Math.round(budgetProgress)}% of budget spent"><i style="width:${budgetProgress}%"></i></div>` : `<p class="money-position__hint">Set a trip budget when you want remaining money to become the primary signal.</p>`}
          </div>
          <div class="money-position__facts">
            <div><span>Spent</span><strong>${UI.escapeHtml(UI.Format.currency(actual, currency))}</strong><small>${catalog.expenses.length} ${catalog.expenses.length === 1 ? "expense" : "expenses"}</small></div>
            <div><span>Budget</span><strong>${budget === undefined ? "—" : UI.escapeHtml(UI.Format.currency(budget, currency))}</strong><small>${budget === undefined ? "Not set" : "Planned for trip"}</small></div>
            <div><span>Today</span><strong>${UI.escapeHtml(UI.Format.currency(catalog.summary.spentToday, currency))}</strong><small>${UI.escapeHtml(pendingLabel)}</small></div>
          </div>
        </section>

        <section class="money-ledger" aria-labelledby="money-ledger-title">
          <div class="money-ledger__head">
            <div><p class="kicker">Ledger</p><h3 id="money-ledger-title">Spending</h3></div>
            <span>${catalog.expenses.length ? "Newest first" : "No entries yet"}</span>
          </div>
          <div class="money-ledger__body">
            <aside class="money-capture" aria-label="Record an expense">
              <p class="money-capture__number">01</p>
              <div><span class="money-capture__eyebrow">Quick entry</span><h4>Record spend</h4><p>Amount first. Everything else can wait.</p></div>
              <form class="money-expense-capture" data-money-expense-form novalidate>
                <label class="form-field money-expense-amount"><span>Amount</span><input class="tc-field" type="number" name="amount" min="0.01" step="0.01" inputmode="decimal" required placeholder="0.00" /></label>
                <label class="form-field"><span>Category</span><input class="tc-field" type="text" name="categoryName" maxlength="80" list="money-category-list" placeholder="Optional" /></label>
                <button class="tc-button tc-button--primary" type="submit">Add expense</button>
                <details class="money-expense-more"><summary>More details</summary><div class="money-expense-more__grid">
                  <label class="form-field"><span>Date</span><input class="tc-field" type="date" name="occurredOn" value="${UI.escapeHtml(TravelCompanion.Application.Temporal.dateInTimeZone(new Date(), tripTimeZone))}" /></label>
                  <label class="form-field"><span>Place</span><input class="tc-field" type="text" name="place" maxlength="180" /></label>
                  <label class="form-field"><span>Payment method</span><input class="tc-field" type="text" name="paymentMethod" maxlength="100" placeholder="Optional" /></label>
                  <label class="form-field money-expense-note"><span>Note</span><textarea class="tc-field" name="note" rows="2" maxlength="1200"></textarea></label>
                </div></details>
                <p class="form-message money-form-message" data-money-expense-message role="status" aria-live="polite"></p>
              </form>
              <datalist id="money-category-list">${categoryOptions}</datalist>
            </aside>
            <div class="money-ledger__entries">
              ${catalog.expenses.length ? `<div class="money-expense-list">${catalog.expenses.map((entry) => this.renderExpense(entry, currency)).join("")}</div>` : `<div class="money-empty tc-empty-state"><p class="empty-state__label">The ledger is clear</p><p>Add an expense when you spend.</p></div>`}
            </div>
          </div>
        </section>

        <section class="money-controls" aria-label="Financial planning and controls">
          <div class="money-controls__heading"><p class="kicker">Planning layer</p><h3>Budget, obligations & allocation</h3><p>Budget and obligations stay here, away from everyday expense capture.</p></div>

          <details class="money-drawer" ${budget === undefined ? "open" : ""}>
            <summary><span><b>Budget</b><small>${budget === undefined ? "Not set" : UI.escapeHtml(UI.Format.currency(budget, currency))}</small></span><span>Trip ceiling</span></summary>
            <div class="money-drawer__content">
              <form class="money-budget-form" data-money-settings-form novalidate>
                <label class="form-field"><span>Budget</span><input class="tc-field" type="number" name="budgetAmount" min="0" step="0.01" inputmode="decimal" value="${budget === undefined ? "" : UI.escapeHtml(String(budget))}" placeholder="Optional" /></label>
                <label class="form-field money-currency-field"><span>Currency</span><input class="tc-field" type="text" name="currency" minlength="3" maxlength="3" value="${UI.escapeHtml(currency)}" autocomplete="off" required ${catalog.currencyLocked ? 'readonly aria-readonly="true"' : ''} /><small>${catalog.currencyLocked ? "Locked while this trip has budget, expenses, category budgets or planned payments. Clear those Money records first to change currency." : "Three-letter currency using two decimal places, such as INR, USD or EUR."}</small></label>
                <button class="tc-button" type="submit">Save budget</button>
                <p class="form-message" data-money-settings-message role="status" aria-live="polite"></p>
              </form>
            </div>
          </details>

          <details class="money-drawer">
            <summary><span><b>Planned payments</b><small>${UI.escapeHtml(pendingLabel)}</small></span><span>Future obligations</span></summary>
            <div class="money-drawer__content money-payables">
              <form class="money-payable-form" data-money-payable-form novalidate>
                <label class="form-field"><span>What?</span><input class="tc-field" type="text" name="title" maxlength="180" required placeholder="e.g. Hotel balance" /></label>
                <label class="form-field"><span>Amount</span><input class="tc-field" type="number" name="amount" min="0.01" step="0.01" inputmode="decimal" placeholder="Optional" /></label>
                <label class="form-field"><span>Category</span><input class="tc-field" type="text" name="categoryName" maxlength="80" list="money-category-list" placeholder="Optional" /></label>
                <button class="tc-button" type="submit">Add</button>
                <details class="money-expense-more"><summary>More details</summary><div class="money-expense-more__grid"><label class="form-field"><span>Due date</span><input class="tc-field" type="date" name="dueDate" /></label><label class="form-field money-expense-note"><span>Notes</span><textarea class="tc-field" name="notes" rows="2" maxlength="1200"></textarea></label></div></details>
                <p class="form-message" data-money-payable-message role="status" aria-live="polite"></p>
              </form>
              ${catalog.payables.length ? `<div class="money-expense-list">${catalog.payables.map((entry) => this.renderPayable(entry, currency)).join("")}</div>` : `<div class="money-empty tc-empty-state"><p class="empty-state__label">No pending payments</p><p>Add only obligations that still need to be settled.</p></div>`}
            </div>
          </details>

          <details class="money-drawer">
            <summary><span><b>Category budgets</b><small>${catalog.categorySummaries.length ? `${catalog.categorySummaries.length} active` : "No allocations"}</small></span><span>Allocation</span></summary>
            <div class="money-drawer__content money-categories">
              <form class="money-category-form" data-money-category-form novalidate>
                <label class="form-field"><span>Category</span><input class="tc-field" type="text" name="categoryName" maxlength="80" list="money-category-list" required placeholder="e.g. Food" /></label>
                <label class="form-field"><span>Planned</span><input class="tc-field" type="number" name="amount" min="0.01" step="0.01" inputmode="decimal" required placeholder="0.00" /></label>
                <button class="tc-button" type="submit">Set</button>
                <p class="form-message" data-money-category-message role="status" aria-live="polite"></p>
              </form>
              ${this.renderCategoryComparison(catalog, currency)}
            </div>
          </details>

          <details class="money-drawer">
            <summary><span><b>Categories</b><small>${catalog.categoryManagement.length ? `${catalog.categoryManagement.length} saved` : "None yet"}</small></span><span>Names & lifecycle</span></summary>
            <div class="money-drawer__content money-categories">
              <p class="itinerary-more__hint">Categories are shared across trips. Renaming changes the label everywhere; deletion is available only when nothing references the category.</p>
              ${catalog.categoryManagement.length ? `<div class="more-entity-list">${catalog.categoryManagement.map((entry) => this.renderCategoryManager(entry)).join("")}</div>` : `<div class="money-empty tc-empty-state"><p class="empty-state__label">No categories yet</p><p>Categories are created when first used and removed automatically when their final reference disappears.</p></div>`}
              <p class="form-message" data-money-category-manager-message role="status" aria-live="polite"></p>
            </div>
          </details>
        </section>
        ${this.renderExpenseDialog(catalog)}
      </div>`;
            }
            handleClick(container, target) {
                const edit = target.closest("[data-money-expense-edit]");
                if (edit?.dataset.moneyExpenseEdit) {
                    void this.openExpenseEditor(container, edit.dataset.moneyExpenseEdit);
                    return true;
                }
                const remove = target.closest("[data-money-expense-delete]");
                if (remove?.dataset.moneyExpenseDelete) {
                    void this.deleteExpense(container, remove.dataset.moneyExpenseDelete);
                    return true;
                }
                const deleteBudget = target.closest("[data-money-category-budget-delete]");
                if (deleteBudget?.dataset.moneyCategoryBudgetDelete) {
                    void this.deleteCategoryBudget(container, deleteBudget.dataset.moneyCategoryBudgetDelete);
                    return true;
                }
                const payablePaid = target.closest("[data-money-payable-paid]");
                if (payablePaid?.dataset.moneyPayablePaid) {
                    void this.markPayablePaid(container, payablePaid.dataset.moneyPayablePaid, false, payablePaid);
                    return true;
                }
                const payablePaidExpense = target.closest("[data-money-payable-paid-expense]");
                if (payablePaidExpense?.dataset.moneyPayablePaidExpense) {
                    void this.markPayablePaid(container, payablePaidExpense.dataset.moneyPayablePaidExpense, true, payablePaidExpense);
                    return true;
                }
                const payableDelete = target.closest("[data-money-payable-delete]");
                if (payableDelete?.dataset.moneyPayableDelete) {
                    void this.deletePayable(container, payableDelete.dataset.moneyPayableDelete);
                    return true;
                }
                const categoryDelete = target.closest("[data-money-category-delete]");
                if (categoryDelete?.dataset.moneyCategoryDelete) {
                    void this.deleteCategory(container, categoryDelete.dataset.moneyCategoryDelete);
                    return true;
                }
                const close = target.closest("[data-money-expense-dialog-close]");
                if (close) {
                    container.querySelector("[data-money-expense-dialog]")?.close();
                    return true;
                }
                return false;
            }
            handleSubmit(container, form) {
                if (form.matches("[data-money-expense-form]")) {
                    void this.createExpense(container, form);
                    return true;
                }
                if (form.matches("[data-money-settings-form]")) {
                    void this.saveSettings(container, form);
                    return true;
                }
                if (form.matches("[data-money-category-form]")) {
                    void this.saveCategoryBudget(container, form);
                    return true;
                }
                if (form.matches("[data-money-category-rename-form]")) {
                    void this.renameCategory(container, form);
                    return true;
                }
                if (form.matches("[data-money-payable-form]")) {
                    void this.createPayable(container, form);
                    return true;
                }
                if (form.matches("[data-money-expense-edit-form]")) {
                    void this.updateExpense(container, form);
                    return true;
                }
                return false;
            }
            renderCategoryManager(entry) {
                const usage = [entry.expenseCount ? `${entry.expenseCount} expense${entry.expenseCount === 1 ? "" : "s"}` : "", entry.budgetCount ? `${entry.budgetCount} budget${entry.budgetCount === 1 ? "" : "s"}` : "", entry.payableCount ? `${entry.payableCount} payment${entry.payableCount === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · ") || "Unused";
                return `<form class="more-entity-row" data-money-category-rename-form novalidate><input type="hidden" name="categoryId" value="${UI.escapeHtml(entry.category.id)}" /><label class="form-field"><span>Category name</span><input class="tc-field" name="categoryName" maxlength="80" value="${UI.escapeHtml(entry.category.name)}" required /></label><span>${UI.escapeHtml(usage)}</span><div class="more-entity-actions"><button class="tc-button tc-button--quiet" type="submit">Rename</button><button class="tc-button tc-button--quiet" type="button" data-money-category-delete="${UI.escapeHtml(entry.category.id)}" ${entry.referenceCount ? `disabled aria-disabled="true" title="Remove or reassign ${entry.referenceCount} reference${entry.referenceCount === 1 ? "" : "s"} first"` : ""}>Delete</button></div></form>`;
            }
            async renameCategory(container, form) {
                const id = form.elements.namedItem("categoryId");
                const name = form.elements.namedItem("categoryName");
                if (!(id instanceof HTMLInputElement) || !(name instanceof HTMLInputElement)) return;
                try {
                    await this.money.renameCategory(id.value, name.value);
                    await this.refresh(container);
                    UI.Accessibility.announce("Expense category renamed.");
                }
                catch (error) {
                    const message = container.querySelector("[data-money-category-manager-message]");
                    if (message) { message.textContent = this.errorMessage(error); message.classList.add("is-error"); }
                }
            }
            async deleteCategory(container, id) {
                try {
                    await this.money.deleteCategory(id);
                    await this.refresh(container);
                    UI.Accessibility.announce("Expense category deleted.");
                }
                catch (error) {
                    const message = container.querySelector("[data-money-category-manager-message]");
                    if (message) { message.textContent = this.errorMessage(error); message.classList.add("is-error"); }
                }
            }
            renderExpense(entry, currency) {
                const expense = entry.expense;
                const meta = [entry.category?.name ?? "Uncategorised", UI.Format.date(expense.occurredOn, false), expense.place, expense.paymentMethod].filter(Boolean).join(" · ");
                return `<article class="money-expense-row tc-list-row" data-object-kind="expense" data-expense-id="${UI.escapeHtml(expense.id)}"><div class="money-expense-row__main"><strong>${UI.escapeHtml(UI.Format.currency(expense.amount, currency))}</strong><span>${UI.escapeHtml(meta)}</span>${expense.note ? `<p>${UI.escapeHtml(expense.note)}</p>` : ""}</div><div class="money-expense-row__actions"><button class="tc-button tc-button--quiet" type="button" data-money-expense-edit="${UI.escapeHtml(expense.id)}">Edit</button><button class="tc-button tc-button--quiet" type="button" data-money-expense-delete="${UI.escapeHtml(expense.id)}">Delete</button></div></article>`;
            }
            renderPayable(entry, currency) {
                const payable = entry.payable;
                const meta = [entry.category?.name, payable.amount !== undefined ? UI.Format.currency(payable.amount, currency) : undefined, payable.dueDate ? `Due ${UI.Format.date(payable.dueDate, false)}` : undefined, payable.expenseId ? "Expense linked" : undefined].filter(Boolean).join(" · ");
                return `<article class="money-expense-row${payable.paid ? " is-paid" : ""}" data-object-kind="payable" data-payable-state="${payable.paid ? "paid" : "pending"}" data-payable-id="${UI.escapeHtml(payable.id)}"><div class="money-expense-row__main"><strong>${UI.escapeHtml(payable.title)}</strong>${meta ? `<span>${UI.escapeHtml(meta)}</span>` : ""}${payable.notes ? `<p>${UI.escapeHtml(payable.notes)}</p>` : ""}</div><div class="money-expense-row__actions">${payable.paid ? `<span class="tc-chip tc-chip--accent">Paid</span>` : `<button class="tc-button tc-button--quiet" type="button" data-money-payable-paid="${UI.escapeHtml(payable.id)}">Mark paid</button>${payable.amount !== undefined ? `<button class="tc-button tc-button--quiet" type="button" data-money-payable-paid-expense="${UI.escapeHtml(payable.id)}">Paid + expense</button>` : ""}`}<button class="tc-button tc-button--quiet" type="button" data-money-payable-delete="${UI.escapeHtml(payable.id)}">Delete</button></div></article>`;
            }
            renderCategoryComparison(catalog, currency) {
                if (!catalog.categorySummaries.length && catalog.uncategorizedActual === 0)
                    return `<div class="money-category-empty"><p>No category activity yet.</p></div>`;
                const rows = catalog.categorySummaries.map((entry) => `<div class="money-category-row"><div><strong>${UI.escapeHtml(entry.category.name)}</strong><small>${entry.budget ? "Category budget" : "Actual only"}</small></div><span>${entry.budget ? UI.escapeHtml(UI.Format.currency(entry.budget.amount, currency)) : "—"}</span><span>${UI.escapeHtml(UI.Format.currency(entry.actual, currency))}</span><span class="${entry.remaining !== undefined && entry.remaining < 0 ? "is-negative" : ""}">${entry.remaining === undefined ? "—" : UI.escapeHtml(this.formatSignedMoney(entry.remaining, currency))}</span>${entry.budget ? `<button class="money-category-remove" type="button" data-money-category-budget-delete="${UI.escapeHtml(entry.budget.id)}" aria-label="Remove ${UI.escapeHtml(entry.category.name)} budget">×</button>` : `<span></span>`}</div>`).join("");
                const uncategorized = catalog.uncategorizedActual > 0 ? `<div class="money-category-row"><div><strong>Uncategorised</strong><small>Actual only</small></div><span>—</span><span>${UI.escapeHtml(UI.Format.currency(catalog.uncategorizedActual, currency))}</span><span>—</span><span></span></div>` : "";
                return `<div class="money-category-table"><div class="money-category-head"><span>Category</span><span>Planned</span><span>Actual</span><span>Remaining</span><span></span></div>${rows}${uncategorized}</div>`;
            }
            renderExpenseDialog(catalog) {
                const categoryOptions = catalog.categories.map((category) => `<option value="${UI.escapeHtml(category.name)}"></option>`).join("");
                return `<dialog class="money-dialog tc-dialog" data-money-expense-dialog aria-labelledby="money-expense-edit-title"><form class="money-dialog__body" data-money-expense-edit-form novalidate><input type="hidden" name="expenseId" /><header class="trip-dialog__header"><div><p class="kicker">Expense</p><h2 id="money-expense-edit-title">Edit expense</h2></div><button class="dialog-close" type="button" data-money-expense-dialog-close aria-label="Close">×</button></header><div class="money-dialog__fields"><div class="money-dialog__grid"><label class="form-field"><span>Amount</span><input class="tc-field" type="number" name="amount" min="0.01" step="0.01" required /></label><label class="form-field"><span>Category</span><input class="tc-field" type="text" name="categoryName" maxlength="80" list="money-edit-category-list" /></label><label class="form-field"><span>Date</span><input class="tc-field" type="date" name="occurredOn" required /></label><label class="form-field"><span>Place</span><input class="tc-field" type="text" name="place" maxlength="180" /></label><label class="form-field"><span>Payment method</span><input class="tc-field" type="text" name="paymentMethod" maxlength="100" /></label></div><label class="form-field"><span>Note</span><textarea class="tc-field" name="note" rows="3" maxlength="1200"></textarea></label><p class="form-message" data-money-edit-message role="status" aria-live="polite"></p></div><datalist id="money-edit-category-list">${categoryOptions}</datalist><footer class="trip-dialog__footer"><button class="tc-button" type="button" data-money-expense-dialog-close>Cancel</button><button class="tc-button tc-button--primary" type="submit">Save changes</button></footer></form></dialog>`;
            }
            async createExpense(container, form) {
                if (!this.tripId)
                    return;
                const button = form.querySelector("button[type='submit']");
                if (button)
                    button.disabled = true;
                this.setFormMessage(form, "", false);
                try {
                    const created = await this.money.createExpense(this.tripId, this.expenseInput(form));
                    await this.refresh(container, { selector: `[data-expense-id="${created.id}"]`, kind: "enter" });
                    UI.Accessibility.announce("Expense added.");
                    const next = container.querySelector("[data-money-expense-form]");
                    if (next)
                        this.setFormMessage(next, "Expense added.", false);
                    next?.querySelector("input[name='amount']")?.focus();
                }
                catch (error) {
                    this.setFormMessage(form, this.errorMessage(error), true);
                    if (button)
                        button.disabled = false;
                }
            }
            async createPayable(container, form) {
                if (!this.tripId)
                    return;
                const title = form.elements.namedItem("title");
                const amount = form.elements.namedItem("amount");
                const category = form.elements.namedItem("categoryName");
                const due = form.elements.namedItem("dueDate");
                const notes = form.elements.namedItem("notes");
                if (!(title instanceof HTMLInputElement))
                    return;
                try {
                    await this.money.createPayable(this.tripId, {
                        title: title.value,
                        ...(amount instanceof HTMLInputElement && amount.value ? { amount: Number(amount.value) } : {}),
                        ...(category instanceof HTMLInputElement && category.value.trim() ? { categoryName: category.value } : {}),
                        ...(due instanceof HTMLInputElement && due.value ? { dueDate: due.value } : {}),
                        ...(notes instanceof HTMLTextAreaElement && notes.value.trim() ? { notes: notes.value } : {})
                    });
                    await this.refresh(container);
                }
                catch (error) {
                    this.setFormMessage(form, this.errorMessage(error), true);
                }
            }
            async markPayablePaid(container, id, createExpense, button) {
                if (button.disabled)
                    return;
                button.disabled = true;
                try {
                    await this.money.setPayablePaid(id, true, createExpense);
                    await this.refresh(container, { selector: `[data-payable-id="${id}"]`, kind: "state" });
                    UI.Accessibility.announce(createExpense ? "Payment marked paid and expense recorded." : "Payment marked paid.");
                }
                catch (error) {
                    console.error("Payment update failed.", error);
                    button.disabled = false;
                }
            }
            async deletePayable(container, id) {
                if (!window.confirm("Delete this planned payment? Any linked expense will remain."))
                    return;
                try {
                    await this.money.deletePayable(id);
                    await this.refresh(container);
                    UI.Accessibility.announce("Planned payment deleted.");
                }
                catch (error) {
                    console.error("Payment deletion failed.", error);
                }
            }
            async saveSettings(container, form) {
                if (!this.tripId)
                    return;
                const budget = form.elements.namedItem("budgetAmount");
                const currency = form.elements.namedItem("currency");
                if (!(budget instanceof HTMLInputElement) || !(currency instanceof HTMLInputElement))
                    return;
                try {
                    await this.money.saveSettings(this.tripId, { ...(budget.value.trim() ? { budgetAmount: Number(budget.value) } : {}), currency: currency.value });
                    await this.refresh(container);
                    const next = container.querySelector("[data-money-settings-form]");
                    if (next)
                        this.setFormMessage(next, "Budget saved.", false);
                }
                catch (error) {
                    this.setFormMessage(form, this.errorMessage(error), true);
                }
            }
            async saveCategoryBudget(container, form) {
                if (!this.tripId)
                    return;
                const category = form.elements.namedItem("categoryName");
                const amount = form.elements.namedItem("amount");
                if (!(category instanceof HTMLInputElement) || !(amount instanceof HTMLInputElement))
                    return;
                try {
                    await this.money.saveCategoryBudget(this.tripId, { categoryName: category.value, amount: Number(amount.value) });
                    await this.refresh(container);
                    const next = container.querySelector("[data-money-category-form]");
                    if (next)
                        this.setFormMessage(next, "Category budget saved.", false);
                }
                catch (error) {
                    this.setFormMessage(form, this.errorMessage(error), true);
                }
            }
            async openExpenseEditor(container, id) {
                const [expense, category] = await Promise.all([this.money.expense(id), this.money.categoryForExpense(id)]);
                const dialog = container.querySelector("[data-money-expense-dialog]");
                const form = dialog?.querySelector("[data-money-expense-edit-form]");
                if (!expense || !dialog || !form)
                    return;
                this.setInput(form, "expenseId", expense.id);
                this.setInput(form, "amount", String(expense.amount));
                this.setInput(form, "categoryName", category?.name ?? "");
                this.setInput(form, "occurredOn", expense.occurredOn);
                this.setInput(form, "place", expense.place ?? "");
                this.setInput(form, "paymentMethod", expense.paymentMethod ?? "");
                const note = form.elements.namedItem("note");
                if (note instanceof HTMLTextAreaElement)
                    note.value = expense.note ?? "";
                this.setFormMessage(form, "", false);
                UI.Accessibility.openDialog(dialog);
            }
            async updateExpense(container, form) {
                const id = form.elements.namedItem("expenseId");
                if (!(id instanceof HTMLInputElement))
                    return;
                try {
                    await this.money.updateExpense(id.value, this.expenseInput(form));
                    form.closest("dialog")?.close();
                    await this.refresh(container, { selector: `[data-expense-id="${id.value}"]`, kind: "state" });
                    UI.Accessibility.announce("Expense updated.");
                }
                catch (error) {
                    this.setFormMessage(form, this.errorMessage(error), true);
                }
            }
            async deleteExpense(container, id) {
                if (!window.confirm("Delete this expense?"))
                    return;
                const row = container.querySelector(`[data-expense-id="${id}"]`);
                await UI.Feedback.leave(row);
                try {
                    await this.money.deleteExpense(id);
                    await this.refresh(container);
                    UI.Accessibility.announce("Expense deleted.");
                }
                catch (error) {
                    row?.classList.remove("is-leaving");
                    throw error;
                }
            }
            async deleteCategoryBudget(container, id) {
                if (!window.confirm("Remove this category budget? Expenses in the category will remain."))
                    return;
                await this.money.deleteCategoryBudget(id);
                await this.refresh(container);
                UI.Accessibility.announce("Category budget removed.");
            }
            expenseInput(form) {
                const amount = form.elements.namedItem("amount");
                const category = form.elements.namedItem("categoryName");
                const date = form.elements.namedItem("occurredOn");
                const place = form.elements.namedItem("place");
                const note = form.elements.namedItem("note");
                const payment = form.elements.namedItem("paymentMethod");
                return {
                    amount: amount instanceof HTMLInputElement ? Number(amount.value) : Number.NaN,
                    ...(category instanceof HTMLInputElement && category.value.trim() ? { categoryName: category.value } : {}),
                    ...(date instanceof HTMLInputElement && date.value ? { occurredOn: date.value } : {}),
                    ...(place instanceof HTMLInputElement && place.value.trim() ? { place: place.value } : {}),
                    ...(note instanceof HTMLTextAreaElement && note.value.trim() ? { note: note.value } : {}),
                    ...(payment instanceof HTMLInputElement && payment.value.trim() ? { paymentMethod: payment.value } : {})
                };
            }
            async refresh(container, feedback) {
                if (!this.tripId)
                    return;
                const host = container.querySelector("[data-money-workspace]");
                if (!host)
                    return;
                const catalog = await this.money.catalog(this.tripId);
                const wrapper = document.createElement("div");
                wrapper.innerHTML = this.render(catalog, this.tripTimeZone ?? TravelCompanion.Application.Temporal.systemTimeZone());
                const next = wrapper.firstElementChild;
                if (next) {
                    host.replaceWith(next);
                    UI.Feedback.reveal(next, feedback);
                }
                await this.notifyTripDataChanged(container);
            }
            setInput(form, name, value) {
                const input = form.elements.namedItem(name);
                if (input instanceof HTMLInputElement)
                    input.value = value;
            }
            setFormMessage(form, text, error) {
                const message = form.querySelector(".form-message");
                if (!message)
                    return;
                message.textContent = text;
                message.classList.toggle("is-error", error);
            }
            errorMessage(error) { return error instanceof Error ? error.message : "That money action could not be completed."; }
            formatSignedMoney(amount, currency) {
                return amount < 0 ? `−${UI.Format.currency(Math.abs(amount), currency)}` : UI.Format.currency(amount, currency);
            }
        }
        UI.MoneyController = MoneyController;
    })(UI = TravelCompanion.UI || (TravelCompanion.UI = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var UI;
    (function (UI) {
        class MoreSectionController {
            constructor(refresh) {
                this.refreshSection = refresh;
                this.container = null;
            }
            useContainer(container) { this.container = container; }
            async refresh() { await this.refreshSection(); }
            setInput(form, name, value) { const input = form.elements.namedItem(name); if (input instanceof HTMLInputElement)
                input.value = value; }
            setTextarea(form, name, value) { const input = form.elements.namedItem(name); if (input instanceof HTMLTextAreaElement)
                input.value = value; }
            setMessage(form, text, error) { const message = form.querySelector("[data-more-message]"); if (message) {
                message.textContent = text;
                message.classList.toggle("is-error", error);
            } }
            setDialogMessage(form, text) { const message = form.querySelector("[data-more-dialog-message]"); if (message) {
                message.textContent = text;
                message.classList.toggle("is-error", Boolean(text));
            } }
            usageLabel(count, singular) { return count ? `Used on ${count} ${count === 1 ? singular : `${singular}s`}` : `Not used on a ${singular}`; }
            empty(title, description) { return `<div class="more-empty tc-empty-state"><p class="empty-state__label">${UI.escapeHtml(title)}</p><p>${UI.escapeHtml(description)}</p></div>`; }
            errorMessage(error) { return error instanceof Error ? error.message : "Something went wrong."; }
            async deletePermanentRecord(kind, id, service) {
                if (!window.confirm(`Delete this permanent ${kind} record?`)) return;
                try {
                    await service.delete(id);
                    await this.refresh();
                    UI.Accessibility.announce(`${kind.charAt(0).toUpperCase() + kind.slice(1)} deleted.`);
                }
                catch (error) { window.alert(this.errorMessage(error)); }
            }
        }
        class MoreItemsController extends MoreSectionController {
            constructor(items, refresh) {
                super(refresh);
                this.items = items;
                this.itemEntries = [];
            }
            async render() { return this.renderItems(await this.items.catalog()); }
            renderItems(entries) {
                this.itemEntries = entries;
                const categories = TravelCompanion.Application.ItemCategories.list(entries.map((entry) => entry.item));
                const groups = this.groupItemsByCategory(entries);
                return `<section class="more-section tc-card" aria-labelledby="more-items-title">
        <header class="more-section__header"><div><p class="kicker">Permanent belongings</p><h2 id="more-items-title">Item Library</h2><p>Save an item once, categorise it, and reuse it across trips.</p></div><span class="tc-chip">${entries.length} ${entries.length === 1 ? "item" : "items"}</span></header>
        <form class="more-inline-form more-item-create" data-more-item-create novalidate>
          <label class="form-field"><span>Item</span><input class="tc-field" name="name" maxlength="140" required placeholder="e.g. Sunscreen" /></label>
          <label class="form-field"><span>Category</span><input class="tc-field" name="category" maxlength="80" list="more-item-categories" value="Miscellaneous" required /></label>
          <button class="tc-button tc-button--primary" type="submit">Add item</button>
          <datalist id="more-item-categories">${categories.map((category) => `<option value="${UI.escapeHtml(category)}"></option>`).join("")}</datalist>
          <p class="form-message" data-more-message role="status" aria-live="polite"></p>
        </form>
        ${entries.length ? `<div class="more-item-groups">${groups.map(({ category, items }) => `<section class="more-item-group"><header><strong>${UI.escapeHtml(category)}</strong><span>${items.length}</span></header><div class="more-entity-list">${items.map((entry) => `<article class="more-entity-row" data-more-item-id="${UI.escapeHtml(entry.item.id)}"><div><strong>${UI.escapeHtml(entry.item.name)}</strong><span>${UI.escapeHtml(this.usageLabel(entry.tripCount, "trip"))}${entry.referenceCount > entry.tripCount ? ` · ${entry.referenceCount} trip records` : ""}</span></div><div class="more-entity-actions"><button class="tc-button tc-button--quiet" type="button" data-more-item-edit="${UI.escapeHtml(entry.item.id)}">Edit</button><button class="tc-button tc-button--quiet" type="button" data-more-item-delete="${UI.escapeHtml(entry.item.id)}">Delete</button></div></article>`).join("")}</div></section>`).join("")}</div>` : this.empty("No permanent items yet", "Add something you commonly travel with. Categories can be standard or your own.")}
      </section>${this.renderItemDialog(categories)}`;
            }
            groupItemsByCategory(entries) {
                const groups = new Map();
                entries.forEach((entry) => {
                    const category = TravelCompanion.Application.ItemCategories.value(entry.item);
                    const group = groups.get(category) ?? [];
                    group.push(entry);
                    groups.set(category, group);
                });
                const preferred = TravelCompanion.Application.ItemCategories.defaults;
                return Array.from(groups, ([category, items]) => ({ category, items }))
                    .sort((a, b) => {
                    const ai = preferred.indexOf(a.category), bi = preferred.indexOf(b.category);
                    if (ai >= 0 || bi >= 0)
                        return (ai < 0 ? Number.MAX_SAFE_INTEGER : ai) - (bi < 0 ? Number.MAX_SAFE_INTEGER : bi);
                    return a.category.localeCompare(b.category, undefined, { sensitivity: "base" });
                });
            }
            renderItemDialog(categories = TravelCompanion.Application.ItemCategories.defaults) {
                return `<dialog class="tc-dialog more-dialog" data-more-item-dialog aria-labelledby="more-item-edit-title"><form method="dialog"><button class="dialog-close" aria-label="Close" value="cancel">×</button></form><form data-more-item-edit-form novalidate><input type="hidden" name="id" /><div class="dialog-header"><p class="kicker">Item Library</p><h2 id="more-item-edit-title">Edit item</h2></div><div class="dialog-body more-dialog-grid"><label class="form-field more-span-all"><span>Item</span><input class="tc-field" name="name" maxlength="140" required /></label><label class="form-field more-span-all"><span>Category</span><input class="tc-field" name="category" maxlength="80" list="more-item-edit-categories" required /></label><datalist id="more-item-edit-categories">${categories.map((category) => `<option value="${UI.escapeHtml(category)}"></option>`).join("")}</datalist><p class="form-message more-span-all" data-more-dialog-message role="status" aria-live="polite"></p></div><div class="dialog-footer"><button class="tc-button" type="button" data-more-dialog-close>Cancel</button><button class="tc-button tc-button--primary" type="submit">Save</button></div></form></dialog>`;
            }
            async createItem(form) {
                const name = form.elements.namedItem("name"), category = form.elements.namedItem("category");
                if (!(name instanceof HTMLInputElement) || !(category instanceof HTMLInputElement))
                    return;
                try {
                    await this.items.create(name.value, category.value);
                    await this.refresh();
                }
                catch (error) {
                    this.setMessage(form, this.errorMessage(error), true);
                }
            }
            async updateItem(form) {
                const id = form.elements.namedItem("id"), name = form.elements.namedItem("name"), category = form.elements.namedItem("category");
                if (!(id instanceof HTMLInputElement) || !(name instanceof HTMLInputElement) || !(category instanceof HTMLInputElement))
                    return;
                try {
                    await this.items.update(id.value, name.value, category.value);
                    form.closest("dialog")?.close();
                    await this.refresh();
                }
                catch (error) {
                    this.setDialogMessage(form, this.errorMessage(error));
                }
            }
            openItemDialog(id) {
                if (!this.container)
                    return;
                const entry = this.itemEntries.find((candidate) => candidate.item.id === id);
                const dialog = this.container.querySelector("[data-more-item-dialog]");
                const form = dialog?.querySelector("[data-more-item-edit-form]");
                if (!entry || !dialog || !form)
                    return;
                this.setInput(form, "id", entry.item.id);
                this.setInput(form, "name", entry.item.name);
                this.setInput(form, "category", TravelCompanion.Application.ItemCategories.value(entry.item));
                this.setDialogMessage(form, "");
                UI.Accessibility.openDialog(dialog);
            }
            handleClick(event) {
                const target = event.target;
                if (!(target instanceof Element) || !this.container) return;
                const edit = target.closest("[data-more-item-edit]");
                if (edit?.dataset.moreItemEdit) { this.openItemDialog(edit.dataset.moreItemEdit); return; }
                const remove = target.closest("[data-more-item-delete]");
                if (remove?.dataset.moreItemDelete) { void this.deleteItem(remove.dataset.moreItemDelete); return; }
                if (target.closest("[data-more-dialog-close]")) target.closest("dialog")?.close();
            }
            handleSubmit(event) {
                const form = event.target;
                if (!(form instanceof HTMLFormElement)) return;
                if (form.matches("[data-more-item-create]")) { event.preventDefault(); void this.createItem(form); }
                else if (form.matches("[data-more-item-edit-form]")) { event.preventDefault(); void this.updateItem(form); }
            }
            async deleteItem(id) { await this.deletePermanentRecord("item", id, this.items); }
        }
        class MorePeopleController extends MoreSectionController {
            constructor(people, refresh) {
                super(refresh);
                this.people = people;
                this.personEntries = [];
            }
            async render() { return this.renderPeople(await this.people.catalog()); }
            renderPeople(entries) {
                this.personEntries = entries;
                return `<section class="more-section tc-card" aria-labelledby="more-people-title">
        <header class="more-section__header"><div><p class="kicker">Permanent contacts</p><h2 id="more-people-title">People</h2><p>A person remains reusable; encounters and itinerary relationships continue to belong to individual trips.</p></div><span class="tc-chip">${entries.length} ${entries.length === 1 ? "person" : "people"}</span></header>
        <form class="more-create-grid" data-more-person-create novalidate>
          <label class="form-field"><span>Name</span><input class="tc-field" name="name" maxlength="120" required placeholder="e.g. Amit Sharma" /></label>
          <label class="form-field"><span>Phone</span><input class="tc-field" name="phone" maxlength="80" inputmode="tel" placeholder="Optional" /></label>
          <label class="form-field"><span>Email</span><input class="tc-field" type="email" name="email" maxlength="180" placeholder="Optional" /></label>
          <details class="more-details more-span-all"><summary>+ More</summary><div class="more-document-more"><label class="form-field"><span>Other contact</span><input class="tc-field" name="otherContact" maxlength="240" /></label><label class="form-field"><span>Social link</span><input class="tc-field" type="url" name="socialLink" maxlength="500" placeholder="https://…" /></label><label class="form-field more-span-all"><span>Notes</span><textarea class="tc-field" name="notes" maxlength="1500" rows="3"></textarea></label></div></details>
          <button class="tc-button tc-button--primary" type="submit">Add person</button>
          <p class="form-message more-span-all" data-more-message role="status" aria-live="polite"></p>
        </form>
        ${entries.length ? `<div class="more-entity-list">${entries.map((entry) => this.renderPersonRow(entry)).join("")}</div>` : this.empty("No people saved yet", "Add permanent contacts here or create them explicitly from Remember; itinerary links reuse saved people.")}
      </section>${this.renderPersonDialog()}`;
            }
            renderPersonRow(entry) {
                const contact = [entry.person.phone, entry.person.email, entry.person.otherContact].filter(Boolean).join(" · ");
                const identityHint = contact || `ID ${String(entry.person.id).slice(-6)}`;
                const relationship = `${this.usageLabel(entry.tripCount, "trip")} · ${entry.encounterCount} ${entry.encounterCount === 1 ? "encounter" : "encounters"} · ${entry.itineraryCount} itinerary`;
                return `<article class="more-entity-row tc-list-row more-entity-row--rich" data-more-person-id="${UI.escapeHtml(entry.person.id)}"><div><strong>${UI.escapeHtml(entry.person.name)}</strong><small>${UI.escapeHtml(identityHint)}</small>${entry.person.socialLink ? `<a class="more-external-link" href="${UI.escapeHtml(entry.person.socialLink)}" target="_blank" rel="noopener noreferrer">Open social/contact link</a>` : ""}${entry.person.notes ? `<p>${UI.escapeHtml(entry.person.notes)}</p>` : ""}<span>${UI.escapeHtml(relationship)}</span></div><div class="more-entity-actions"><button class="tc-button tc-button--quiet" type="button" data-more-person-edit="${UI.escapeHtml(entry.person.id)}">Edit</button><button class="tc-button tc-button--quiet" type="button" data-more-person-delete="${UI.escapeHtml(entry.person.id)}">Delete</button></div></article>`;
            }
            renderPersonDialog() {
                return `<dialog class="tc-dialog more-dialog" data-more-person-dialog aria-labelledby="more-person-edit-title"><form method="dialog"><button class="dialog-close" aria-label="Close" value="cancel">×</button></form><form data-more-person-edit-form novalidate><input type="hidden" name="id" /><div class="dialog-header"><p class="kicker">People</p><h2 id="more-person-edit-title">Edit person</h2></div><div class="dialog-body more-dialog-grid"><label class="form-field more-span-all"><span>Name</span><input class="tc-field" name="name" maxlength="120" required /></label><label class="form-field"><span>Phone</span><input class="tc-field" name="phone" maxlength="80" inputmode="tel" /></label><label class="form-field"><span>Email</span><input class="tc-field" type="email" name="email" maxlength="180" /></label><label class="form-field"><span>Other contact</span><input class="tc-field" name="otherContact" maxlength="240" /></label><label class="form-field"><span>Social link</span><input class="tc-field" type="url" name="socialLink" maxlength="500" /></label><label class="form-field more-span-all"><span>Notes</span><textarea class="tc-field" name="notes" maxlength="1500" rows="4"></textarea></label><p class="form-message more-span-all" data-more-dialog-message role="status" aria-live="polite"></p></div><div class="dialog-footer"><button class="tc-button" type="button" data-more-dialog-close>Cancel</button><button class="tc-button tc-button--primary" type="submit">Save</button></div></form></dialog>`;
            }
            async createPerson(form) {
                const name = form.elements.namedItem("name"), phone = form.elements.namedItem("phone"), email = form.elements.namedItem("email"), otherContact = form.elements.namedItem("otherContact"), socialLink = form.elements.namedItem("socialLink"), notes = form.elements.namedItem("notes");
                if (!(name instanceof HTMLInputElement) || !(phone instanceof HTMLInputElement) || !(email instanceof HTMLInputElement))
                    return;
                try {
                    await this.people.create({ name: name.value, phone: phone.value, email: email.value, ...(otherContact instanceof HTMLInputElement ? { otherContact: otherContact.value } : {}), ...(socialLink instanceof HTMLInputElement ? { socialLink: socialLink.value } : {}), ...(notes instanceof HTMLTextAreaElement ? { notes: notes.value } : {}) });
                    await this.refresh();
                }
                catch (error) {
                    this.setMessage(form, this.errorMessage(error), true);
                }
            }
            async updatePerson(form) {
                const id = form.elements.namedItem("id"), name = form.elements.namedItem("name"), phone = form.elements.namedItem("phone"), email = form.elements.namedItem("email"), otherContact = form.elements.namedItem("otherContact"), socialLink = form.elements.namedItem("socialLink"), notes = form.elements.namedItem("notes");
                if (!(id instanceof HTMLInputElement) || !(name instanceof HTMLInputElement) || !(phone instanceof HTMLInputElement) || !(email instanceof HTMLInputElement))
                    return;
                try {
                    await this.people.update(id.value, { name: name.value, phone: phone.value, email: email.value, ...(otherContact instanceof HTMLInputElement ? { otherContact: otherContact.value } : {}), ...(socialLink instanceof HTMLInputElement ? { socialLink: socialLink.value } : {}), ...(notes instanceof HTMLTextAreaElement ? { notes: notes.value } : {}) });
                    form.closest("dialog")?.close();
                    await this.refresh();
                }
                catch (error) {
                    this.setDialogMessage(form, this.errorMessage(error));
                }
            }
            openPersonDialog(id) {
                if (!this.container)
                    return;
                const entry = this.personEntries.find((candidate) => candidate.person.id === id);
                const dialog = this.container.querySelector("[data-more-person-dialog]");
                const form = dialog?.querySelector("[data-more-person-edit-form]");
                if (!entry || !dialog || !form)
                    return;
                this.setInput(form, "id", entry.person.id);
                this.setInput(form, "name", entry.person.name);
                this.setInput(form, "phone", entry.person.phone ?? "");
                this.setInput(form, "email", entry.person.email ?? "");
                this.setInput(form, "otherContact", entry.person.otherContact ?? "");
                this.setInput(form, "socialLink", entry.person.socialLink ?? "");
                this.setTextarea(form, "notes", entry.person.notes ?? "");
                this.setDialogMessage(form, "");
                UI.Accessibility.openDialog(dialog);
            }
            handleClick(event) {
                const target = event.target;
                if (!(target instanceof Element) || !this.container) return;
                const edit = target.closest("[data-more-person-edit]");
                if (edit?.dataset.morePersonEdit) { this.openPersonDialog(edit.dataset.morePersonEdit); return; }
                const remove = target.closest("[data-more-person-delete]");
                if (remove?.dataset.morePersonDelete) { void this.deletePerson(remove.dataset.morePersonDelete); return; }
                if (target.closest("[data-more-dialog-close]")) target.closest("dialog")?.close();
            }
            handleSubmit(event) {
                const form = event.target;
                if (!(form instanceof HTMLFormElement)) return;
                if (form.matches("[data-more-person-create]")) { event.preventDefault(); void this.createPerson(form); }
                else if (form.matches("[data-more-person-edit-form]")) { event.preventDefault(); void this.updatePerson(form); }
            }
            async deletePerson(id) { await this.deletePermanentRecord("person", id, this.people); }
        }
        class MoreDocumentsController extends MoreSectionController {
            constructor(documents, refresh) {
                super(refresh);
                this.documents = documents;
                this.documentEntries = [];
            }
            async render() { return this.renderDocuments(await this.documents.catalog()); }
            renderDocuments(entries) {
                this.documentEntries = entries;
                return `<section class="more-section tc-card" aria-labelledby="more-documents-title">
        <header class="more-section__header"><div><p class="kicker">References, not file storage</p><h2 id="more-documents-title">Documents</h2><p>Reusable records such as passports live across trips; tickets and bookings created from a trip remain owned by that trip. PDFs, scans and large files stay outside the app.</p></div><span class="tc-chip">${entries.length} ${entries.length === 1 ? "document" : "documents"}</span></header>
        <form class="more-document-create" data-more-document-create novalidate>
          <div class="more-document-create__primary">
            <label class="form-field"><span>Reusable document</span><input class="tc-field" name="title" maxlength="180" required placeholder="e.g. Passport" /></label>
            <label class="form-field"><span>Type</span><select class="tc-field" name="kind">${this.documentKindOptions("other")}</select></label>
            <button class="tc-button tc-button--primary" type="submit">Add document</button>
          </div>
          <details class="more-details"><summary>+ More</summary><div class="more-document-more">
            <label class="form-field"><span>Reference number</span><input class="tc-field" name="referenceNumber" maxlength="180" /></label>
            <label class="form-field"><span>External file/link</span><input class="tc-field" type="url" name="externalUrl" maxlength="1000" placeholder="https://…" /></label>
            <label class="form-field more-span-all"><span>Notes</span><textarea class="tc-field" name="notes" maxlength="1500" rows="3"></textarea></label>
          </div></details>
          <p class="form-message" data-more-message role="status" aria-live="polite"></p>
        </form>
        ${entries.length ? `<div class="more-entity-list">${entries.map((entry) => this.renderDocumentRow(entry)).join("")}</div>` : this.empty("No document records yet", "Add reusable records here. Documents created from Itinerary or Inbox can remain owned by their trip.")}
      </section>${this.renderDocumentDialog()}`;
            }
            renderDocumentRow(entry) {
                const document = entry.document;
                const scope = document.reusable === false ? `Trip · ${entry.ownerTrip?.name ?? "Trip-owned"}` : "Reusable across trips";
                const details = [this.documents.kindLabel(document.kind), scope, document.referenceNumber].filter(Boolean).join(" · ");
                const usage = document.reusable === false
                    ? `${entry.itineraryCount} itinerary ${entry.itineraryCount === 1 ? "link" : "links"}`
                    : `${this.usageLabel(entry.tripCount, "trip")} · ${entry.itineraryCount} itinerary ${entry.itineraryCount === 1 ? "link" : "links"}`;
                return `<article class="more-entity-row tc-list-row more-entity-row--rich" data-more-document-id="${UI.escapeHtml(document.id)}"><div><strong>${UI.escapeHtml(document.title)}</strong><small>${UI.escapeHtml(details)}</small><span>${UI.escapeHtml(usage)}</span>${document.externalUrl ? `<a class="more-external-link" href="${UI.escapeHtml(document.externalUrl)}" target="_blank" rel="noopener noreferrer">Open external link</a>` : ""}</div><div class="more-entity-actions"><button class="tc-button tc-button--quiet" type="button" data-more-document-edit="${UI.escapeHtml(document.id)}">Edit</button><button class="tc-button tc-button--quiet" type="button" data-more-document-delete="${UI.escapeHtml(document.id)}">Delete</button></div></article>`;
            }
            renderDocumentDialog() {
                return `<dialog class="tc-dialog more-dialog" data-more-document-dialog aria-labelledby="more-document-edit-title"><form method="dialog"><button class="dialog-close" aria-label="Close" value="cancel">×</button></form><form data-more-document-edit-form novalidate><input type="hidden" name="id" /><div class="dialog-header"><p class="kicker">Documents</p><h2 id="more-document-edit-title">Edit document</h2></div><div class="dialog-body more-dialog-grid"><label class="form-field"><span>Title</span><input class="tc-field" name="title" maxlength="180" required /></label><label class="form-field"><span>Type</span><select class="tc-field" name="kind">${this.documentKindOptions("other")}</select></label><label class="form-field"><span>Reference number</span><input class="tc-field" name="referenceNumber" maxlength="180" /></label><label class="form-field"><span>External file/link</span><input class="tc-field" type="url" name="externalUrl" maxlength="1000" /></label><label class="form-field more-span-all"><span>Notes</span><textarea class="tc-field" name="notes" maxlength="1500" rows="4"></textarea></label><p class="form-message more-span-all" data-more-dialog-message role="status" aria-live="polite"></p></div><div class="dialog-footer"><button class="tc-button" type="button" data-more-dialog-close>Cancel</button><button class="tc-button tc-button--primary" type="submit">Save</button></div></form></dialog>`;
            }
            documentKindOptions(selected) {
                const options = [["other", "Reference"], ["passport", "Passport"], ["ticket", "Ticket"], ["booking", "Booking"], ["insurance", "Insurance"], ["permit", "Permit"]];
                return options.map(([value, label]) => `<option value="${value}" ${value === selected ? "selected" : ""}>${label}</option>`).join("");
            }
            async createDocument(form) {
                try {
                    await this.documents.create(this.documentInput(form));
                    await this.refresh();
                }
                catch (error) {
                    this.setMessage(form, this.errorMessage(error), true);
                }
            }
            async updateDocument(form) {
                const id = form.elements.namedItem("id");
                if (!(id instanceof HTMLInputElement))
                    return;
                try {
                    await this.documents.update(id.value, this.documentInput(form));
                    form.closest("dialog")?.close();
                    await this.refresh();
                }
                catch (error) {
                    this.setDialogMessage(form, this.errorMessage(error));
                }
            }
            openDocumentDialog(id) {
                if (!this.container)
                    return;
                const entry = this.documentEntries.find((candidate) => candidate.document.id === id);
                const dialog = this.container.querySelector("[data-more-document-dialog]");
                const form = dialog?.querySelector("[data-more-document-edit-form]");
                if (!entry || !dialog || !form)
                    return;
                const document = entry.document;
                this.setInput(form, "id", document.id);
                this.setInput(form, "title", document.title);
                this.setInput(form, "referenceNumber", document.referenceNumber ?? "");
                this.setInput(form, "externalUrl", document.externalUrl ?? "");
                this.setTextarea(form, "notes", document.notes ?? "");
                const kind = form.elements.namedItem("kind");
                if (kind instanceof HTMLSelectElement)
                    kind.value = document.kind ?? "other";
                this.setDialogMessage(form, "");
                UI.Accessibility.openDialog(dialog);
            }
            documentInput(form) {
                const title = form.elements.namedItem("title"), kind = form.elements.namedItem("kind"), reference = form.elements.namedItem("referenceNumber"), external = form.elements.namedItem("externalUrl"), notes = form.elements.namedItem("notes");
                if (!(title instanceof HTMLInputElement) || !(kind instanceof HTMLSelectElement) || !(reference instanceof HTMLInputElement) || !(external instanceof HTMLInputElement) || !(notes instanceof HTMLTextAreaElement))
                    throw new Error("Document form is incomplete.");
                return { title: title.value, kind: kind.value, referenceNumber: reference.value, externalUrl: external.value, notes: notes.value };
            }
            handleClick(event) {
                const target = event.target;
                if (!(target instanceof Element) || !this.container) return;
                const edit = target.closest("[data-more-document-edit]");
                if (edit?.dataset.moreDocumentEdit) { this.openDocumentDialog(edit.dataset.moreDocumentEdit); return; }
                const remove = target.closest("[data-more-document-delete]");
                if (remove?.dataset.moreDocumentDelete) { void this.deleteDocument(remove.dataset.moreDocumentDelete); return; }
                if (target.closest("[data-more-dialog-close]")) target.closest("dialog")?.close();
            }
            handleSubmit(event) {
                const form = event.target;
                if (!(form instanceof HTMLFormElement)) return;
                if (form.matches("[data-more-document-create]")) { event.preventDefault(); void this.createDocument(form); }
                else if (form.matches("[data-more-document-edit-form]")) { event.preventDefault(); void this.updateDocument(form); }
            }
            async deleteDocument(id) { await this.deletePermanentRecord("document", id, this.documents); }
        }
        class MoreExportController extends MoreSectionController {
            constructor(backup, refresh) { super(refresh); this.backup = backup; }
            async render() { return this.renderExport(await this.backup.summary()); }
            renderExport(summary) {
                const { recordCount, tripCount, databaseVersion } = summary;
                return `<section class="more-export tc-card" aria-labelledby="more-export-title">
        <div class="more-export__copy"><p class="kicker">Data portability</p><h2 id="more-export-title">Backup & restore</h2><p>Create a complete structured JSON backup, or restore one by replacing the current Ayana dataset after validation.</p></div>
        <div class="more-export__stats"><div><strong>${tripCount}</strong><span>${tripCount === 1 ? "trip" : "trips"}</span></div><div><strong>${recordCount}</strong><span>user records</span></div><div><strong>v${databaseVersion}</strong><span>schema</span></div></div>
        <div class="more-export__action"><button class="tc-button tc-button--primary" type="button" data-more-export-json>Export JSON</button><button class="tc-button" type="button" data-more-restore-json>Restore JSON</button><input type="file" accept="application/json,.json" data-more-restore-file hidden/><p class="form-message" data-more-export-message role="status" aria-live="polite"></p></div>
        <div class="more-export__note tc-panel"><strong>Restore is replace-all and transactional.</strong><p>Ayana validates the backup identity, schema, record shapes, unique keys and references before writing. Restore then replaces all current user-data stores in one transaction, so a failed restore leaves the existing database intact.</p></div>
        <div class="more-export__note tc-panel"><strong>Plaintext privacy boundary.</strong><p>Manual JSON backups are plaintext and may contain journals, contacts, financial history and document references. Ayana does not upload them. Any future automatic cloud backup must either encrypt backup contents or require an explicit plaintext opt-in; silent raw-data upload is not permitted.</p></div>
      </section>`;
            }
            messageElement() { return this.container?.querySelector("[data-more-export-message]") ?? null; }
            setStatus(text, error = false) {
                const message = this.messageElement();
                if (!message) return;
                message.textContent = text;
                message.classList.toggle("is-error", error);
            }
            async downloadBackup() {
                if (!this.container) return;
                try {
                    const backup = await this.backup.exportBackup(TravelCompanion.Presentation.kernel.themePreference());
                    const text = JSON.stringify(backup, null, 2);
                    const blob = new Blob([text], { type: "application/json" });
                    const url = URL.createObjectURL(blob);
                    const anchor = document.createElement("a");
                    anchor.href = url;
                    anchor.download = `ayana-backup-${TravelCompanion.Application.Temporal.localIsoDate()}.json`;
                    document.body.appendChild(anchor);
                    anchor.click();
                    anchor.remove();
                    setTimeout(() => URL.revokeObjectURL(url), 0);
                    this.setStatus(`${backup.data.trips?.length ?? 0} trips exported · ${this.formatBytes(blob.size)}`);
                }
                catch (error) {
                    this.setStatus(this.errorMessage(error), true);
                }
            }
            async restoreFile(file) {
                try {
                    const text = await file.text();
                    const inspected = this.backup.inspectBackup(text);
                    const current = await this.backup.summary();
                    const exported = UI.Format.dateTime(inspected.exportedAt);
                    const confirmed = window.confirm(`Restore backup from ${exported}?\n\nThis will replace ${current.recordCount} current user records with ${inspected.recordCount} backup records (${inspected.tripCount} trips). This cannot be merged or partially applied.`);
                    if (!confirmed) { this.setStatus("Restore cancelled."); return; }
                    this.setStatus("Validating and restoring…");
                    const restored = await this.backup.restoreBackup(text);
                    TravelCompanion.Presentation.kernel.setThemePreference(restored.themePreference);
                    this.setStatus(`${restored.tripCount} trips restored · ${restored.recordCount} records. Reloading…`);
                    setTimeout(() => window.location.reload(), 50);
                }
                catch (error) {
                    this.setStatus(this.errorMessage(error), true);
                }
            }
            formatBytes(value) { return value < 1024 ? `${value} B` : `${Math.max(1, Math.round(value / 1024))} KB`; }
            handleClick(event) {
                const target = event.target;
                if (!(target instanceof Element)) return;
                if (target.closest("[data-more-export-json]")) { void this.downloadBackup(); return; }
                if (target.closest("[data-more-restore-json]")) this.container?.querySelector("[data-more-restore-file]")?.click();
            }
            handleChange(event) {
                const target = event.target;
                if (!(target instanceof HTMLInputElement) || !target.matches("[data-more-restore-file]")) return;
                const file = target.files?.[0];
                target.value = "";
                if (file) void this.restoreFile(file);
            }
        }
        class MoreSettingsController extends MoreSectionController {
            constructor(settings, refresh) { super(refresh); this.settings = settings; }
            async render() { return this.renderSettings(await this.settings.getDefaultCurrency()); }
            renderSettings(defaultCurrency) {
                const themePreference = TravelCompanion.Presentation.kernel.themePreference();
                const active = TravelCompanion.Presentation.kernel.activeThemeId() === "travel-dark" ? "Dark" : "Light";
                return `<section class="more-settings tc-card" aria-labelledby="more-settings-title">
        <header class="more-section__header"><div><p class="kicker">Global preferences</p><h2 id="more-settings-title">Settings</h2></div><span class="tc-chip" data-more-active-theme>${UI.escapeHtml(active)} now</span></header>
        <form class="more-settings-form" data-more-settings-form novalidate>
          <label class="form-field"><span>Theme</span><select class="tc-field" name="themePreference"><option value="system" ${themePreference === "system" ? "selected" : ""}>System</option><option value="light" ${themePreference === "light" ? "selected" : ""}>Light</option><option value="dark" ${themePreference === "dark" ? "selected" : ""}>Dark</option></select><small>Colour mode. Applies immediately.</small></label>
          <label class="form-field"><span>Default currency</span><input class="tc-field" name="defaultCurrency" minlength="3" maxlength="3" value="${UI.escapeHtml(defaultCurrency)}" autocomplete="off" required /><small>Used only when a trip creates its first Money record. Supports three-letter currencies with two decimal places.</small></label>
          <p class="form-message" data-more-settings-message role="status" aria-live="polite"></p>
        </form>
      </section>`;
            }
            async saveSetting(form, name) {
                const theme = form.elements.namedItem("themePreference"), currency = form.elements.namedItem("defaultCurrency");
                if (!(theme instanceof HTMLSelectElement) || !(currency instanceof HTMLInputElement))
                    return;
                const message = form.querySelector("[data-more-settings-message]");
                try {
                    if (name === "themePreference") {
                        if (theme.value !== "system" && theme.value !== "light" && theme.value !== "dark")
                            throw new Error("Choose a valid theme.");
                        TravelCompanion.Presentation.kernel.setThemePreference(theme.value);
                        const chip = this.container?.querySelector("[data-more-active-theme]");
                        if (chip)
                            chip.textContent = `${TravelCompanion.Presentation.kernel.activeThemeId() === "travel-dark" ? "Dark" : "Light"} now`;
                    }
                    if (name === "defaultCurrency") {
                        const savedCurrency = await this.settings.setDefaultCurrency(currency.value);
                        currency.value = savedCurrency;
                    }
                    if (message) {
                        message.textContent = "Saved";
                        message.classList.remove("is-error");
                    }
                }
                catch (error) {
                    if (message) {
                        message.textContent = this.errorMessage(error);
                        message.classList.add("is-error");
                    }
                }
            }
            async saveSettings(form) {
                await this.saveSetting(form, "themePreference");
                await this.saveSetting(form, "defaultCurrency");
            }
            handleChange(event) {
                const target = event.target;
                if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement)) return;
                const form = target.closest("[data-more-settings-form]");
                if (!(form instanceof HTMLFormElement)) return;
                if (target.name === "themePreference" || target.name === "defaultCurrency") void this.saveSetting(form, target.name);
            }
            handleSubmit(event) {
                const form = event.target;
                if (form instanceof HTMLFormElement && form.matches("[data-more-settings-form]")) { event.preventDefault(); void this.saveSettings(form); }
            }
        }
        const moreSections = () => TravelCompanion.Application.RouteVocabulary.more.map((id) => ({ id, ...UI.RoutePresentation.more[id] }));
        class MoreScreen {
            constructor(services, router) {
                this.router = router;
                this.section = TravelCompanion.Application.RouteVocabulary.more[0];
                this.container = null;
                const refresh = () => this.refresh();
                this.controllers = Object.freeze({
                    items: new MoreItemsController(services.items, refresh),
                    people: new MorePeopleController(services.people, refresh),
                    documents: new MoreDocumentsController(services.documents, refresh),
                    export: new MoreExportController(services.backup, refresh),
                    settings: new MoreSettingsController(services.settings, refresh)
                });
                this.activeController = null;
            }
            async mount(container, route) {
                const expectedHash = route.hash;
                this.container = container;
                this.section = route.section;
                const controller = this.controllers[route.section];
                if (!controller) throw new Error(`Unknown More section: ${route.section}`);
                this.activeController = controller;
                controller.useContainer(container);
                const body = await controller.render();
                if (window.location.hash !== expectedHash) return;
                container.innerHTML = `<div class="screen more-screen" data-screen="more" data-more-section="${UI.escapeHtml(route.section)}">
        <header class="screen-header more-header">
          <p class="eyebrow">Cross-trip resources</p>
          <h1>More</h1>
          <p>Manage permanent travel knowledge, keep a portable backup, and adjust the few preferences that apply across trips.</p>
        </header>
        ${this.renderSectionNavigation(route.section)}
        <div class="more-body" data-more-body>${body}</div>
      </div>`;
                container.onclick = (event) => this.activeController?.handleClick?.(event);
                container.onchange = (event) => this.activeController?.handleChange?.(event);
                container.onsubmit = (event) => this.activeController?.handleSubmit?.(event);
            }
            renderSectionNavigation(active) {
                return `<nav class="more-nav tc-card tc-tabs" aria-label="More sections">${moreSections().map((section) => `<a class="more-nav__item tc-tab ${section.id === active ? "is-active" : ""}" href="${this.router.moreHash(section.id)}" ${section.id === active ? 'aria-current="page"' : ""}><strong>${UI.escapeHtml(section.label)}</strong><small>${UI.escapeHtml(section.description)}</small></a>`).join("")}</nav>`;
            }
            async refresh() {
                if (!this.container) return;
                const hash = this.router.moreHash(this.section);
                await this.mount(this.container, { kind: "more", name: "more", section: this.section, hash });
            }
        }
        UI.MoreItemsController = MoreItemsController;
        UI.MorePeopleController = MorePeopleController;
        UI.MoreDocumentsController = MoreDocumentsController;
        UI.MoreExportController = MoreExportController;
        UI.MoreSettingsController = MoreSettingsController;
        UI.MoreScreen = MoreScreen;
    })(UI = TravelCompanion.UI || (TravelCompanion.UI = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var UI;
    (function (UI) {
        class PreparationController extends UI.TripScopedController {
            constructor(preparation) {
                super();
                this.preparation = preparation;
            }
            render(catalog) {
                return `${this.renderPanel(catalog)}${this.renderEditorDialog()}`;
            }
            handleClick(container, target) {
                const button = target.closest("[data-preparation-action]");
                if (!button)
                    return false;
                const action = button.dataset.preparationAction;
                const taskId = button.dataset.preparationId;
                if (action === "edit" && taskId)
                    void this.openEditor(container, taskId);
                if (action === "cancel-edit")
                    this.editorDialog(container)?.close();
                if (action === "delete" && taskId)
                    void this.deleteTask(container, taskId, button);
                return true;
            }
            handleChange(container, target) {
                if (!target.matches("[data-preparation-toggle]"))
                    return false;
                const taskId = target.dataset.preparationId;
                if (taskId)
                    void this.toggleTask(container, taskId, target.checked, target);
                return true;
            }
            handleSubmit(container, form) {
                if (form.matches("[data-preparation-add-form]")) {
                    void this.addTask(container, form);
                    return true;
                }
                if (form.matches("[data-preparation-edit-form]")) {
                    void this.saveEdit(container, form);
                    return true;
                }
                return false;
            }
            renderPanel(catalog) {
                const { items, summary } = catalog;
                const statusLabel = summary.total === 0
                    ? "No tasks yet"
                    : summary.complete
                        ? "Preparation complete"
                        : `${summary.outstanding} ${summary.outstanding === 1 ? "task" : "tasks"} outstanding`;
                return `
        <section class="preparation tc-card" aria-labelledby="preparation-title" data-preparation-panel>
          <header class="preparation__header">
            <div>
              <p class="kicker">Preparation</p>
              <h3 id="preparation-title">Before you go</h3>
              <p>Keep concrete pre-departure obligations here. Complete them once; other surfaces can derive their status later.</p>
            </div>
            <div class="preparation__summary" aria-live="polite">
              <strong>${UI.escapeHtml(statusLabel)}</strong>
              <span>${summary.completed} of ${summary.total} complete</span>
            </div>
          </header>

          <div class="preparation-progress tc-progress" role="progressbar" aria-label="Preparation completion" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${summary.completionPercent}">
            <span style="width:${summary.completionPercent}%"></span>
          </div>

          <form class="preparation-add" data-preparation-add-form novalidate>
            <label class="visually-hidden" for="preparation-new-task">Add preparation task</label>
            <input id="preparation-new-task" class="tc-field" type="text" name="title" maxlength="180" autocomplete="off" placeholder="Add a preparation task…" />
            <button class="tc-button tc-button--primary" type="submit" data-preparation-add-save>Add</button>
            <p class="form-error preparation-add__error" data-preparation-add-error role="alert" aria-live="assertive"></p>
          </form>

          ${items.length > 0 ? `
            <div class="preparation-list" role="list" aria-label="Preparation tasks">
              ${items.map((task) => this.renderTask(task)).join("")}
            </div>` : `
            <div class="preparation-empty">
              <p>No preparation tasks yet.</p>
              <span>Examples: confirm accommodation, download a ticket, arrange medicines.</span>
            </div>`}
        </section>`;
            }
            renderTask(task) {
                const id = UI.escapeHtml(task.id);
                const title = UI.escapeHtml(task.title);
                return `
        <div class="preparation-task${task.completed ? " is-complete" : ""}" role="listitem" data-preparation-task="${id}">
          <label class="preparation-task__check">
            <input type="checkbox" data-preparation-toggle data-preparation-id="${id}"${task.completed ? " checked" : ""} aria-label="Mark ${title} ${task.completed ? "not complete" : "complete"}" />
            <span aria-hidden="true"></span>
          </label>
          <div class="preparation-task__body">
            <span class="preparation-task__title">${title}</span>
            ${task.completed ? '<small>Completed</small>' : '<small>Needs attention</small>'}
          </div>
          <button class="preparation-task__edit" type="button" data-preparation-action="edit" data-preparation-id="${id}" aria-label="Edit ${title}">Edit</button>
        </div>`;
            }
            renderEditorDialog() {
                return `
        <dialog class="preparation-dialog tc-dialog" data-preparation-editor aria-labelledby="preparation-editor-title">
          <form data-preparation-edit-form novalidate>
            <header class="trip-dialog__header">
              <div>
                <p class="kicker">Preparation</p>
                <h2 id="preparation-editor-title">Edit task</h2>
              </div>
              <button class="dialog-close" type="button" data-preparation-action="cancel-edit" aria-label="Close">×</button>
            </header>
            <div class="preparation-dialog__body">
              <label class="form-field">
                <span>Task</span>
                <input class="tc-field" type="text" name="title" maxlength="180" autocomplete="off" required />
              </label>
              <p class="form-error" data-preparation-edit-error role="alert" aria-live="assertive"></p>
            </div>
            <footer class="preparation-dialog__footer">
              <button class="tc-button tc-button--danger-quiet preparation-dialog__delete" type="button" data-preparation-action="delete">Delete task</button>
              <span class="preparation-dialog__spacer"></span>
              <button class="tc-button" type="button" data-preparation-action="cancel-edit">Cancel</button>
              <button class="tc-button tc-button--primary" type="submit" data-preparation-edit-save>Save</button>
            </footer>
          </form>
        </dialog>`;
            }
            async addTask(container, form) {
                const tripId = this.tripId;
                const save = form.querySelector("[data-preparation-add-save]");
                if (!tripId || save?.disabled)
                    return;
                if (save)
                    save.disabled = true;
                this.setAddError(form, "");
                try {
                    const data = new FormData(form);
                    await this.preparation.create(tripId, { title: String(data.get("title") ?? "") });
                    await this.refresh(container, tripId);
                    container.querySelector('[data-preparation-add-form] input[name="title"]')?.focus();
                }
                catch (error) {
                    const message = error instanceof TravelCompanion.Application.PreparationValidationError
                        ? error.message
                        : "The preparation task could not be added. Please try again.";
                    if (!(error instanceof TravelCompanion.Application.PreparationValidationError)) {
                        console.error("Preparation task creation failed.", error);
                    }
                    this.setAddError(form, message);
                }
                finally {
                    if (save)
                        save.disabled = false;
                }
            }
            async toggleTask(container, taskId, completed, checkbox) {
                const tripId = this.tripId;
                if (!tripId || checkbox.disabled)
                    return;
                checkbox.disabled = true;
                try {
                    const task = await this.preparation.get(taskId);
                    if (!task || task.tripId !== tripId)
                        return;
                    await this.preparation.setCompleted(taskId, completed);
                    await this.refresh(container, tripId);
                    UI.Accessibility.announce(completed ? "Preparation task completed." : "Preparation task reopened.");
                }
                catch (error) {
                    console.error("Preparation task update failed.", error);
                    checkbox.checked = !completed;
                    checkbox.disabled = false;
                }
            }
            async openEditor(container, taskId) {
                const tripId = this.tripId;
                try {
                    const task = await this.preparation.get(taskId);
                    const dialog = this.editorDialog(container);
                    const form = dialog?.querySelector("[data-preparation-edit-form]");
                    if (!tripId || !task || task.tripId !== tripId || !dialog || !form)
                        return;
                    form.dataset.preparationId = task.id;
                    this.setEditError(form, "");
                    const title = form.elements.namedItem("title");
                    const remove = form.querySelector('[data-preparation-action="delete"]');
                    if (title)
                        title.value = task.title;
                    if (remove)
                        remove.dataset.preparationId = task.id;
                    UI.Accessibility.openDialog(dialog);
                    window.setTimeout(() => title?.focus(), 0);
                }
                catch (error) {
                    console.error("Preparation task could not be opened.", error);
                }
            }
            async saveEdit(container, form) {
                const tripId = this.tripId;
                const taskId = form.dataset.preparationId;
                const save = form.querySelector("[data-preparation-edit-save]");
                if (!tripId || !taskId || save?.disabled)
                    return;
                if (save)
                    save.disabled = true;
                this.setEditError(form, "");
                try {
                    const task = await this.preparation.get(taskId);
                    if (!task || task.tripId !== tripId)
                        throw new Error("Preparation task not found.");
                    const data = new FormData(form);
                    await this.preparation.update(taskId, { title: String(data.get("title") ?? "") });
                    this.editorDialog(container)?.close();
                    await this.refresh(container, tripId);
                }
                catch (error) {
                    const message = error instanceof TravelCompanion.Application.PreparationValidationError
                        ? error.message
                        : "The preparation task could not be saved. Please try again.";
                    if (!(error instanceof TravelCompanion.Application.PreparationValidationError)) {
                        console.error("Preparation task edit failed.", error);
                    }
                    this.setEditError(form, message);
                }
                finally {
                    if (save)
                        save.disabled = false;
                }
            }
            async deleteTask(container, taskId, button) {
                const tripId = this.tripId;
                if (!tripId || button.disabled)
                    return;
                button.disabled = true;
                try {
                    const task = await this.preparation.get(taskId);
                    if (!task || task.tripId !== tripId)
                        return;
                    await this.preparation.delete(taskId);
                    this.editorDialog(container)?.close();
                    await this.refresh(container, tripId);
                    UI.Accessibility.announce("Preparation task deleted.");
                }
                catch (error) {
                    console.error("Preparation task deletion failed.", error);
                    button.disabled = false;
                }
            }
            async refresh(container, tripId) {
                if (this.tripId !== tripId)
                    return;
                const region = container.querySelector("[data-preparation-region]");
                if (!region)
                    return;
                const catalog = await this.preparation.catalog(tripId);
                if (this.tripId !== tripId)
                    return;
                region.innerHTML = this.render(catalog);
                await this.notifyTripDataChanged(container, tripId);
            }
            setAddError(form, message) {
                const error = form.querySelector("[data-preparation-add-error]");
                if (error)
                    error.textContent = message;
            }
            setEditError(form, message) {
                const error = form.querySelector("[data-preparation-edit-error]");
                if (error)
                    error.textContent = message;
            }
            editorDialog(container) {
                return container.querySelector("[data-preparation-editor]");
            }
        }
        UI.PreparationController = PreparationController;
    })(UI = TravelCompanion.UI || (TravelCompanion.UI = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var UI;
    (function (UI) {
        class TaskController extends UI.TripScopedController {
            constructor(tasks) {
                super();
                this.tasks = tasks;
            }
            render(catalog) { this.timeZone = catalog.timeZone ?? TravelCompanion.Application.Temporal.systemTimeZone(); return `${this.renderPanel(catalog)}${this.renderEditorDialog()}`; }
            handleClick(container, target) {
                const button = target.closest("[data-task-action]");
                if (!button) return false;
                const action = button.dataset.taskAction;
                const id = button.dataset.taskId;
                if (action === "edit" && id) void this.openEditor(container, id);
                if (action === "cancel-edit") this.editorDialog(container)?.close();
                if (action === "delete" && id) void this.deleteTask(container, id, button);
                return true;
            }
            handleChange(container, target) {
                if (!target.matches("[data-task-toggle]")) return false;
                const id = target.dataset.taskId;
                if (id) void this.toggleTask(container, id, target.checked, target);
                return true;
            }
            handleSubmit(container, form) {
                if (form.matches("[data-task-add-form]")) { void this.addTask(container, form); return true; }
                if (form.matches("[data-task-edit-form]")) { void this.saveEdit(container, form); return true; }
                return false;
            }
            renderPanel(catalog) {
                const { items, summary } = catalog;
                const statusLabel = summary.total === 0 ? "No tasks yet" : summary.complete ? "Tasks complete" : `${summary.outstanding} ${summary.outstanding === 1 ? "task" : "tasks"} outstanding`;
                return `
        <section class="preparation tc-card tasks-panel" aria-labelledby="tasks-title" data-task-panel>
          <header class="preparation__header">
            <div><p class="kicker">Tasks</p><h3 id="tasks-title">Operational actions</h3><p>Use Tasks for things to do during the trip or stay. Preparation remains only for getting ready; Goals remain outcomes to achieve.</p></div>
            <div class="preparation__summary" aria-live="polite"><strong>${UI.escapeHtml(statusLabel)}</strong><span>${summary.importantOutstanding ? `${summary.importantOutstanding} important · ` : ""}${summary.completed} of ${summary.total} complete</span></div>
          </header>
          <div class="preparation-progress tc-progress" role="progressbar" aria-label="Task completion" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${summary.completionPercent}"><span style="width:${summary.completionPercent}%"></span></div>
          <form class="preparation-add" data-task-add-form novalidate>
            <label class="visually-hidden" for="task-new-title">Add task</label>
            <input id="task-new-title" class="tc-field" type="text" name="title" maxlength="180" autocomplete="off" placeholder="Add a task…" />
            <button class="tc-button tc-button--primary" type="submit" data-task-add-save>Add</button>
            <p class="form-error preparation-add__error" data-task-add-error role="alert" aria-live="assertive"></p>
          </form>
          ${items.length ? `<div class="preparation-list" role="list" aria-label="Trip tasks">${items.map((task) => this.renderTask(task)).join("")}</div>` : `<div class="preparation-empty"><p>No operational tasks yet.</p><span>Examples: call the landlord, submit a document, buy groceries, follow up with someone.</span></div>`}
        </section>`;
            }
            renderTask(task) {
                const id = UI.escapeHtml(task.id);
                const title = UI.escapeHtml(task.title);
                const meta = [task.priority === "important" ? "Important" : "", task.dueAt ? `Due ${UI.Format.compactDateTime(task.dueAt, false, this.timeZone)}` : "", task.completed ? "Completed" : ""].filter(Boolean).join(" · ") || "Open task";
                return `<div class="preparation-task${task.completed ? " is-complete" : ""}" role="listitem" data-task-row="${id}"><label class="preparation-task__check"><input type="checkbox" data-task-toggle data-task-id="${id}"${task.completed ? " checked" : ""} aria-label="Mark ${title} ${task.completed ? "not complete" : "complete"}"/><span aria-hidden="true"></span></label><div class="preparation-task__body"><span class="preparation-task__title">${title}</span><small>${UI.escapeHtml(meta)}</small></div><button class="preparation-task__edit" type="button" data-task-action="edit" data-task-id="${id}" aria-label="Edit ${title}">Edit</button></div>`;
            }
            renderEditorDialog() {
                return `<dialog class="preparation-dialog tc-dialog" data-task-editor aria-labelledby="task-editor-title"><form data-task-edit-form novalidate><header class="trip-dialog__header"><div><p class="kicker">Task</p><h2 id="task-editor-title">Edit task</h2></div><button class="dialog-close" type="button" data-task-action="cancel-edit" aria-label="Close">×</button></header><div class="preparation-dialog__body"><label class="form-field"><span>Task</span><input class="tc-field" type="text" name="title" maxlength="180" autocomplete="off" required/></label><label class="form-field"><span>Due</span><input class="tc-field" type="datetime-local" name="dueAtLocal"/></label><label class="form-field"><span>Priority</span><select class="tc-field" name="priority"><option value="normal">Normal</option><option value="important">Important</option></select></label><label class="form-field"><span>Note</span><textarea class="tc-field" name="note" rows="3" maxlength="1200"></textarea></label><p class="form-error" data-task-edit-error role="alert" aria-live="assertive"></p></div><footer class="preparation-dialog__footer"><button class="tc-button tc-button--danger-quiet preparation-dialog__delete" type="button" data-task-action="delete">Delete task</button><span class="preparation-dialog__spacer"></span><button class="tc-button" type="button" data-task-action="cancel-edit">Cancel</button><button class="tc-button tc-button--primary" type="submit" data-task-edit-save>Save</button></footer></form></dialog>`;
            }
            async addTask(container, form) {
                const tripId = this.tripId;
                const save = form.querySelector("[data-task-add-save]");
                if (!tripId || save?.disabled) return;
                if (save) save.disabled = true;
                this.setError(form, "[data-task-add-error]", "");
                try {
                    const data = new FormData(form);
                    const created = await this.tasks.create(tripId, { title: String(data.get("title") ?? "") });
                    await this.refresh(container, tripId);
                    container.querySelector('[data-task-add-form] input[name="title"]')?.focus();
                    UI.Accessibility.announce("Task added.");
                    return created;
                } catch (error) {
                    this.setError(form, "[data-task-add-error]", error instanceof TravelCompanion.Application.TaskValidationError ? error.message : "The task could not be added. Please try again.");
                    if (!(error instanceof TravelCompanion.Application.TaskValidationError)) console.error("Task creation failed.", error);
                } finally { if (save) save.disabled = false; }
            }
            async toggleTask(container, id, completed, checkbox) {
                const tripId = this.tripId;
                if (!tripId || checkbox.disabled) return;
                checkbox.disabled = true;
                try {
                    const task = await this.tasks.get(id);
                    if (!task || task.tripId !== tripId) return;
                    await this.tasks.setCompleted(id, completed);
                    await this.refresh(container, tripId);
                    UI.Accessibility.announce(completed ? "Task completed." : "Task reopened.");
                } catch (error) { console.error("Task update failed.", error); checkbox.checked = !completed; checkbox.disabled = false; }
            }
            async openEditor(container, id) {
                const tripId = this.tripId;
                const task = await this.tasks.get(id);
                const dialog = this.editorDialog(container);
                const form = dialog?.querySelector("[data-task-edit-form]");
                if (!tripId || !task || task.tripId !== tripId || !dialog || !form) return;
                form.dataset.taskId = task.id;
                const title = form.elements.namedItem("title"), due = form.elements.namedItem("dueAtLocal"), priority = form.elements.namedItem("priority"), note = form.elements.namedItem("note");
                if (title instanceof HTMLInputElement) title.value = task.title;
                if (due instanceof HTMLInputElement) due.value = UI.Format.localDateTimeInput(task.dueAt, this.timeZone);
                if (priority instanceof HTMLSelectElement) priority.value = task.priority ?? "normal";
                if (note instanceof HTMLTextAreaElement) note.value = task.note ?? "";
                const remove = form.querySelector('[data-task-action="delete"]');
                if (remove) remove.dataset.taskId = task.id;
                this.setError(form, "[data-task-edit-error]", "");
                UI.Accessibility.openDialog(dialog);
                window.setTimeout(() => title?.focus(), 0);
            }
            async saveEdit(container, form) {
                const tripId = this.tripId, id = form.dataset.taskId, save = form.querySelector("[data-task-edit-save]");
                if (!tripId || !id || save?.disabled) return;
                if (save) save.disabled = true;
                this.setError(form, "[data-task-edit-error]", "");
                try {
                    const task = await this.tasks.get(id);
                    if (!task || task.tripId !== tripId) throw new Error("Task not found.");
                    const data = new FormData(form);
                    await this.tasks.update(id, { title: String(data.get("title") ?? ""), dueAtLocal: String(data.get("dueAtLocal") ?? ""), priority: String(data.get("priority") ?? "normal"), note: String(data.get("note") ?? "") });
                    this.editorDialog(container)?.close();
                    await this.refresh(container, tripId);
                } catch (error) {
                    this.setError(form, "[data-task-edit-error]", error instanceof TravelCompanion.Application.TaskValidationError ? error.message : "The task could not be saved. Please try again.");
                    if (!(error instanceof TravelCompanion.Application.TaskValidationError)) console.error("Task edit failed.", error);
                } finally { if (save) save.disabled = false; }
            }
            async deleteTask(container, id, button) {
                const tripId = this.tripId;
                if (!tripId || button.disabled) return;
                button.disabled = true;
                try {
                    const task = await this.tasks.get(id);
                    if (!task || task.tripId !== tripId) return;
                    await this.tasks.delete(id);
                    this.editorDialog(container)?.close();
                    await this.refresh(container, tripId);
                    UI.Accessibility.announce("Task deleted.");
                } catch (error) { console.error("Task deletion failed.", error); button.disabled = false; }
            }
            async refresh(container, tripId) {
                if (this.tripId !== tripId) return;
                const region = container.querySelector("[data-task-region]");
                if (!region) return;
                const catalog = await this.tasks.catalog(tripId);
                if (this.tripId !== tripId) return;
                region.innerHTML = this.render(catalog);
                await this.notifyTripDataChanged(container, tripId);
            }
            setError(form, selector, message) { const error = form.querySelector(selector); if (error) error.textContent = message; }
            editorDialog(container) { return container.querySelector("[data-task-editor]"); }
        }
        UI.TaskController = TaskController;
    })(UI = TravelCompanion.UI || (TravelCompanion.UI = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var UI;
    (function (UI) {
        const PACKING_STATE_UI = {
            need: { label: "Need", shortLabel: "Need", advanceLabel: "Mark ready" },
            ready: { label: "Ready", shortLabel: "Ready", advanceLabel: "Pack" },
            packed: { label: "Packed", shortLabel: "Packed", advanceLabel: "With me" },
            "with-me": { label: "With me", shortLabel: "With me", advanceLabel: "Return pack" },
            "return-packed": { label: "Return packed", shortLabel: "Return", advanceLabel: "Home" },
            home: { label: "Home", shortLabel: "Home", advanceLabel: null }
        };
        const PACKING_STATE_ORDER = [
            "need", "ready", "packed", "with-me", "return-packed", "home"
        ];
        class PackingController extends UI.TripScopedController {
            constructor(packing) {
                super();
                this.packing = packing;
            }
            render(catalog) {
                return `${this.renderPanel(catalog)}${this.renderEditorDialog()}${this.renderLibraryDialog(catalog)}`;
            }
            handleClick(container, target) {
                const button = target.closest("[data-packing-action]");
                if (!button)
                    return false;
                const action = button.dataset.packingAction;
                const tripItemId = button.dataset.packingId;
                const itemId = button.dataset.itemId;
                if (action === "library")
                    (() => { const dialog = this.libraryDialog(container); if (dialog) UI.Accessibility.openDialog(dialog); })();
                if (action === "close-library")
                    this.libraryDialog(container)?.close();
                if (action === "add-library" && itemId)
                    void this.addLibraryItem(container, itemId, button);
                if (action === "advance" && tripItemId)
                    void this.advance(container, tripItemId, button);
                if (action === "edit" && tripItemId)
                    void this.openEditor(container, tripItemId);
                if (action === "cancel-edit")
                    this.editorDialog(container)?.close();
                if (action === "remove" && tripItemId)
                    void this.removeFromTrip(container, tripItemId, button);
                return true;
            }
            handleChange(_container, _target) {
                return false;
            }
            handleSubmit(container, form) {
                if (form.matches("[data-packing-add-form]")) {
                    void this.addItem(container, form);
                    return true;
                }
                if (form.matches("[data-packing-edit-form]")) {
                    void this.saveEdit(container, form);
                    return true;
                }
                return false;
            }
            renderPanel(catalog) {
                const { entries, library, summary } = catalog;
                const status = summary.total === 0
                    ? "No items yet"
                    : summary.notPacked === 0
                        ? "Packing ready"
                        : `${summary.notPacked} ${summary.notPacked === 1 ? "item" : "items"} not packed`;
                const availableLibraryCount = library.filter((entry) => !entry.onTrip).length;
                return `
        <section class="packing tc-card" aria-labelledby="packing-title" data-packing-panel>
          <header class="packing__header">
            <div>
              <p class="kicker">Packing</p>
              <h3 id="packing-title">What travels with you</h3>
              <p>Reuse permanent items across trips while this journey keeps its own quantity, lifecycle and optional location details.</p>
            </div>
            <div class="packing__summary" aria-live="polite">
              <strong>${UI.escapeHtml(status)}</strong>
              <span>${summary.departureReady} of ${summary.total} packed or beyond</span>
            </div>
          </header>

          <div class="packing-progress" role="progressbar" aria-label="Packing completion" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${summary.completionPercent}">
            <span style="width:${summary.completionPercent}%"></span>
          </div>

          <div class="packing-states" aria-label="Item lifecycle summary">
            ${PACKING_STATE_ORDER.map((state) => `
              <div class="packing-state-summary" data-packing-state-summary="${state}" data-count="${summary.counts[state]}">
                <strong>${summary.counts[state]}</strong>
                <span>${PACKING_STATE_UI[state].shortLabel}</span>
              </div>`).join("")}
          </div>

          <form class="packing-add" data-packing-add-form novalidate>
            <div class="packing-add__primary">
              <label class="form-field packing-add__name"><span>Item</span><input id="packing-new-item" class="tc-field" type="text" name="name" maxlength="120" autocomplete="off" list="packing-library-suggestions" placeholder="e.g. Sunscreen" /></label>
              <label class="form-field packing-add__category"><span>Category</span><input class="tc-field" type="text" name="category" maxlength="80" list="packing-category-suggestions" value="Miscellaneous" /></label>
              <label class="form-field packing-add__quantity"><span>Qty</span><input class="tc-field" type="number" name="quantity" min="1" max="9999" step="1" inputmode="numeric" value="1" aria-label="Quantity" /></label>
              <button class="tc-button tc-button--primary" type="submit" data-packing-add-save>Add</button>
            </div>
            <datalist id="packing-library-suggestions">${library.filter((entry) => !entry.onTrip).map((entry) => `<option value="${UI.escapeHtml(entry.item.name)}"></option>`).join("")}</datalist>
            <datalist id="packing-category-suggestions">${catalog.categories.map((category) => `<option value="${UI.escapeHtml(category)}"></option>`).join("")}</datalist>
            <div class="packing-add__secondary">
              <details class="packing-add__more">
                <summary>More</summary>
                <label><input type="checkbox" name="acquiredDuringTrip" /> Acquired during this trip</label>
              </details>
              <button class="packing-library-link" type="button" data-packing-action="library">Item library · ${library.length}${availableLibraryCount !== library.length ? ` · ${availableLibraryCount} available` : ""}</button>
            </div>
            <p class="form-error packing-add__error" data-packing-add-error role="alert" aria-live="assertive"></p>
          </form>

          ${entries.length > 0 ? `
            <div class="packing-category-list" aria-label="Packing items by category">
              ${this.groupEntriesByCategory(entries).map(({ category, entries }) => `<section class="packing-category"><header class="packing-category__header"><strong>${UI.escapeHtml(category)}</strong><span>${entries.length}</span></header><div class="packing-list" role="list">${entries.map((entry) => this.renderEntry(entry)).join("")}</div></section>`).join("")}
            </div>` : `
            <div class="packing-empty">
              <p>No trip items yet.</p>
              <span>Add something new or reuse an item from your permanent library.</span>
            </div>`}
        </section>`;
            }
            renderEntry(entry) {
                const { item, tripItem } = entry;
                const id = UI.escapeHtml(tripItem.id);
                const name = UI.escapeHtml(item.name);
                const state = PACKING_STATE_UI[tripItem.state];
                const meta = [
                    tripItem.quantity > 1 ? `Qty ${tripItem.quantity}` : null,
                    tripItem.acquiredDuringTrip ? "Acquired here" : null,
                    tripItem.bag ? `Bag · ${tripItem.bag}` : null,
                    tripItem.location ? `At · ${tripItem.location}` : null
                ].filter((value) => Boolean(value));
                return `
        <article class="packing-item" role="listitem" data-packing-item="${id}" data-packing-state="${tripItem.state}">
          <div class="packing-item__body">
            <span class="packing-item__name">${name}</span>
            <small>${meta.length > 0 ? meta.map(UI.escapeHtml).join(" · ") : "Quantity 1"}</small>
          </div>
          <div class="packing-item__controls">
            <span class="packing-item__state tc-chip" data-packing-state-label>${UI.escapeHtml(state.label)}</span>
            ${state.advanceLabel ? `<button class="packing-item__advance" type="button" data-packing-action="advance" data-packing-id="${id}">${UI.escapeHtml(state.advanceLabel)}</button>` : ""}
            <button class="packing-item__edit" type="button" data-packing-action="edit" data-packing-id="${id}" aria-label="Edit ${name}">Edit</button>
          </div>
        </article>`;
            }
            renderEditorDialog() {
                return `
        <dialog class="packing-dialog tc-dialog" data-packing-editor aria-labelledby="packing-editor-title">
          <form data-packing-edit-form novalidate>
            <header class="trip-dialog__header">
              <div>
                <p class="kicker">Trip item</p>
                <h2 id="packing-editor-title" data-packing-editor-name>Edit item</h2>
              </div>
              <button class="dialog-close" type="button" data-packing-action="cancel-edit" aria-label="Close">×</button>
            </header>
            <div class="packing-dialog__body">
              <div class="packing-editor__primary">
                <label class="form-field">
                  <span>Quantity</span>
                  <input class="tc-field" type="number" name="quantity" min="1" max="9999" step="1" inputmode="numeric" required />
                </label>
                <label class="form-field">
                  <span>State</span>
                  <select class="tc-field" name="state" required>
                    ${PACKING_STATE_ORDER.map((state) => `<option value="${state}">${UI.escapeHtml(PACKING_STATE_UI[state].label)}</option>`).join("")}
                  </select>
                </label>
              </div>

              <label class="packing-editor__acquired">
                <input type="checkbox" name="acquiredDuringTrip" />
                <span><strong>Acquired during this trip</strong><small>The permanent item remains reusable after this journey.</small></span>
              </label>

              <details class="packing-editor__more">
                <summary>Bag, location &amp; notes</summary>
                <div class="packing-editor__optional">
                  <label class="form-field">
                    <span>Bag</span>
                    <input class="tc-field" type="text" name="bag" maxlength="100" autocomplete="off" placeholder="e.g. Cabin backpack" />
                  </label>
                  <label class="form-field">
                    <span>Temporary location</span>
                    <input class="tc-field" type="text" name="location" maxlength="120" autocomplete="off" placeholder="e.g. Hotel desk" />
                  </label>
                  <label class="form-field">
                    <span>Notes</span>
                    <textarea class="tc-field packing-editor__notes" name="notes" maxlength="600" rows="3" placeholder="Optional"></textarea>
                  </label>
                </div>
              </details>
              <p class="form-error" data-packing-edit-error role="alert" aria-live="assertive"></p>
            </div>
            <footer class="packing-dialog__footer">
              <button class="tc-button tc-button--danger-quiet packing-dialog__remove" type="button" data-packing-action="remove">Remove from trip</button>
              <span class="packing-dialog__spacer"></span>
              <button class="tc-button" type="button" data-packing-action="cancel-edit">Cancel</button>
              <button class="tc-button tc-button--primary" type="submit" data-packing-edit-save>Save</button>
            </footer>
          </form>
        </dialog>`;
            }
            renderLibraryDialog(catalog) {
                return `
        <dialog class="packing-library-dialog tc-dialog" data-packing-library-dialog aria-labelledby="packing-library-title">
          <header class="trip-dialog__header">
            <div>
              <p class="kicker">Permanent items</p>
              <h2 id="packing-library-title">Item library</h2>
            </div>
            <button class="dialog-close" type="button" data-packing-action="close-library" aria-label="Close">×</button>
          </header>
          <div class="packing-library-dialog__body">
            <p class="packing-library-dialog__intro">Items are stored once and can be reused across trips. Removing an item from this trip does not remove it from the library.</p>
            ${catalog.library.length > 0 ? `
              <div class="packing-library-list" role="list">
                ${catalog.library.map(({ item, onTrip }) => `
                  <div class="packing-library-row" role="listitem" data-library-item="${UI.escapeHtml(item.id)}">
                    <span><strong>${UI.escapeHtml(item.name)}</strong><small>${UI.escapeHtml(TravelCompanion.Application.ItemCategories.value(item))}</small></span>
                    <button class="tc-button" type="button" data-packing-action="add-library" data-item-id="${UI.escapeHtml(item.id)}"${onTrip ? " disabled" : ""}>${onTrip ? "Added" : "Add"}</button>
                  </div>`).join("")}
              </div>` : `
              <div class="packing-library-empty">
                <p>Your library is empty.</p>
                <span>It grows automatically as you add items to trips.</span>
              </div>`}
          </div>
        </dialog>`;
            }
            async addItem(container, form) {
                const tripId = this.tripId;
                const save = form.querySelector("[data-packing-add-save]");
                if (!tripId || save?.disabled)
                    return;
                if (save)
                    save.disabled = true;
                this.setAddError(form, "");
                try {
                    const data = new FormData(form);
                    const created = await this.packing.add(tripId, {
                        name: String(data.get("name") ?? ""),
                        category: String(data.get("category") ?? ""),
                        quantity: Number(data.get("quantity") ?? 1),
                        acquiredDuringTrip: data.get("acquiredDuringTrip") === "on"
                    });
                    await this.refresh(container, tripId, { selector: `[data-packing-item="${created.tripItem.id}"]`, kind: "enter" });
                    container.querySelector('[data-packing-add-form] input[name="name"]')?.focus();
                }
                catch (error) {
                    const message = error instanceof TravelCompanion.Application.PackingValidationError
                        ? error.message
                        : "The item could not be added. Please try again.";
                    if (!(error instanceof TravelCompanion.Application.PackingValidationError))
                        console.error("Packing item creation failed.", error);
                    this.setAddError(form, message);
                }
                finally {
                    if (save)
                        save.disabled = false;
                }
            }
            async addLibraryItem(container, itemId, button) {
                const tripId = this.tripId;
                if (!tripId || button.disabled)
                    return;
                button.disabled = true;
                try {
                    const created = await this.packing.addLibraryItem(tripId, itemId);
                    this.libraryDialog(container)?.close();
                    await this.refresh(container, tripId, { selector: `[data-packing-item="${created.tripItem.id}"]`, kind: "enter" });
                }
                catch (error) {
                    if (error instanceof TravelCompanion.Application.PackingValidationError) {
                        console.warn(error.message);
                    }
                    else {
                        console.error("Library item could not be added to trip.", error);
                    }
                    button.disabled = false;
                }
            }
            async advance(container, tripItemId, button) {
                const tripId = this.tripId;
                if (!tripId || button.disabled)
                    return;
                button.disabled = true;
                try {
                    const tripItem = await this.packing.getTripItem(tripItemId);
                    if (!tripItem || tripItem.tripId !== tripId)
                        return;
                    await this.packing.advance(tripItemId);
                    await this.refresh(container, tripId, { selector: `[data-packing-item="${tripItemId}"]`, kind: "state" });
                    UI.Accessibility.announce("Packing item updated.");
                }
                catch (error) {
                    console.error("Packing lifecycle update failed.", error);
                    button.disabled = false;
                }
            }
            async openEditor(container, tripItemId) {
                const tripId = this.tripId;
                try {
                    const tripItem = await this.packing.getTripItem(tripItemId);
                    if (!tripId || !tripItem || tripItem.tripId !== tripId)
                        return;
                    const item = await this.packing.getItem(tripItem.itemId);
                    const dialog = this.editorDialog(container);
                    const form = dialog?.querySelector("[data-packing-edit-form]");
                    if (!item || !dialog || !form)
                        return;
                    form.dataset.packingId = tripItem.id;
                    const heading = dialog.querySelector("[data-packing-editor-name]");
                    if (heading)
                        heading.textContent = item.name;
                    form.elements.namedItem("quantity")?.setAttribute("value", String(tripItem.quantity));
                    const quantity = form.elements.namedItem("quantity");
                    const state = form.elements.namedItem("state");
                    const acquired = form.elements.namedItem("acquiredDuringTrip");
                    const bag = form.elements.namedItem("bag");
                    const location = form.elements.namedItem("location");
                    const notes = form.elements.namedItem("notes");
                    const remove = form.querySelector('[data-packing-action="remove"]');
                    if (quantity)
                        quantity.value = String(tripItem.quantity);
                    if (state)
                        state.value = tripItem.state;
                    if (acquired)
                        acquired.checked = tripItem.acquiredDuringTrip;
                    if (bag)
                        bag.value = tripItem.bag ?? "";
                    if (location)
                        location.value = tripItem.location ?? "";
                    if (notes)
                        notes.value = tripItem.notes ?? "";
                    if (remove)
                        remove.dataset.packingId = tripItem.id;
                    this.setEditError(form, "");
                    UI.Accessibility.openDialog(dialog);
                    window.setTimeout(() => quantity?.focus(), 0);
                }
                catch (error) {
                    console.error("Packing item could not be opened.", error);
                }
            }
            async saveEdit(container, form) {
                const tripId = this.tripId;
                const tripItemId = form.dataset.packingId;
                const save = form.querySelector("[data-packing-edit-save]");
                if (!tripId || !tripItemId || save?.disabled)
                    return;
                if (save)
                    save.disabled = true;
                this.setEditError(form, "");
                try {
                    const existing = await this.packing.getTripItem(tripItemId);
                    if (!existing || existing.tripId !== tripId)
                        throw new Error("Trip item not found.");
                    const data = new FormData(form);
                    await this.packing.updateTripItem(tripItemId, {
                        quantity: Number(data.get("quantity") ?? 1),
                        state: String(data.get("state") ?? "need"),
                        acquiredDuringTrip: data.get("acquiredDuringTrip") === "on",
                        bag: String(data.get("bag") ?? ""),
                        location: String(data.get("location") ?? ""),
                        notes: String(data.get("notes") ?? "")
                    });
                    this.editorDialog(container)?.close();
                    await this.refresh(container, tripId, { selector: `[data-packing-item="${tripItemId}"]`, kind: "state" });
                }
                catch (error) {
                    const message = error instanceof TravelCompanion.Application.PackingValidationError
                        ? error.message
                        : "The item could not be saved. Please try again.";
                    if (!(error instanceof TravelCompanion.Application.PackingValidationError))
                        console.error("Packing item edit failed.", error);
                    this.setEditError(form, message);
                }
                finally {
                    if (save)
                        save.disabled = false;
                }
            }
            async removeFromTrip(container, tripItemId, button) {
                const tripId = this.tripId;
                if (!tripId || button.disabled)
                    return;
                button.disabled = true;
                const row = container.querySelector(`[data-packing-item="${tripItemId}"]`);
                try {
                    const existing = await this.packing.getTripItem(tripItemId);
                    if (!existing || existing.tripId !== tripId) {
                        button.disabled = false;
                        return;
                    }
                    this.editorDialog(container)?.close();
                    await UI.Feedback.leave(row);
                    await this.packing.removeFromTrip(tripItemId);
                    await this.refresh(container, tripId);
                    UI.Accessibility.announce("Packing item removed from trip.");
                }
                catch (error) {
                    row?.classList.remove("is-leaving");
                    console.error("Packing item could not be removed from trip.", error);
                    button.disabled = false;
                }
            }
            groupEntriesByCategory(entries) {
                const groups = new Map();
                entries.forEach((entry) => {
                    const category = TravelCompanion.Application.ItemCategories.value(entry.item);
                    const group = groups.get(category) ?? [];
                    group.push(entry);
                    groups.set(category, group);
                });
                const preferred = TravelCompanion.Application.ItemCategories.defaults;
                return Array.from(groups, ([category, groupEntries]) => ({ category, entries: groupEntries }))
                    .sort((a, b) => {
                    const ai = preferred.indexOf(a.category), bi = preferred.indexOf(b.category);
                    if (ai >= 0 || bi >= 0)
                        return (ai < 0 ? Number.MAX_SAFE_INTEGER : ai) - (bi < 0 ? Number.MAX_SAFE_INTEGER : bi);
                    return a.category.localeCompare(b.category, undefined, { sensitivity: "base" });
                });
            }
            async refresh(container, tripId, feedback) {
                if (this.tripId !== tripId)
                    return;
                const region = container.querySelector("[data-packing-region]");
                if (!region)
                    return;
                const catalog = await this.packing.catalog(tripId);
                if (this.tripId !== tripId)
                    return;
                region.innerHTML = this.render(catalog);
                UI.Feedback.reveal(region, feedback);
                await this.notifyTripDataChanged(container, tripId);
            }
            setAddError(form, message) {
                const error = form.querySelector("[data-packing-add-error]");
                if (error)
                    error.textContent = message;
            }
            setEditError(form, message) {
                const error = form.querySelector("[data-packing-edit-error]");
                if (error)
                    error.textContent = message;
            }
            editorDialog(container) {
                return container.querySelector("[data-packing-editor]");
            }
            libraryDialog(container) {
                return container.querySelector("[data-packing-library-dialog]");
            }
        }
        UI.PackingController = PackingController;
    })(UI = TravelCompanion.UI || (TravelCompanion.UI = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var UI;
    (function (UI) {
        const REMINDER_OPTIONS = [
            { value: "", label: "No reminder" },
            { value: "0", label: "At event time" },
            { value: "15", label: "15 minutes before" },
            { value: "30", label: "30 minutes before" },
            { value: "60", label: "1 hour before" },
            { value: "120", label: "2 hours before" },
            { value: "1440", label: "1 day before" }
        ];
        class ItineraryController extends UI.TripScopedController {
            constructor(itinerary) {
                super();
                this.itinerary = itinerary;
                this.currentCatalog = null;
            }
            render(catalog) {
                this.currentCatalog = catalog;
                return `${this.renderPanel(catalog)}${this.renderEditorDialog()}`;
            }
            handleClick(container, target) {
                const button = target.closest("[data-itinerary-action]");
                if (!button)
                    return false;
                const action = button.dataset.itineraryAction;
                const eventId = button.dataset.itineraryId;
                if (action === "edit" && eventId)
                    void this.openEditor(container, eventId);
                if (action === "cancel-edit")
                    this.editorDialog(container)?.close();
                if (action === "delete" && eventId)
                    void this.deleteEvent(container, eventId, button);
                return true;
            }
            handleChange(container, target) {
                if (!(target instanceof HTMLInputElement) || !target.matches("[data-itinerary-toggle]"))
                    return false;
                const eventId = target.dataset.itineraryId;
                if (eventId)
                    void this.toggleCompleted(container, eventId, target.checked, target);
                return true;
            }
            handleSubmit(container, form) {
                if (form.matches("[data-itinerary-add-form]")) {
                    void this.addEvent(container, form);
                    return true;
                }
                if (form.matches("[data-itinerary-edit-form]")) {
                    void this.saveEdit(container, form);
                    return true;
                }
                return false;
            }
            renderPanel(catalog) {
                const { entries, summary } = catalog;
                const status = summary.total === 0
                    ? "No events yet"
                    : summary.nextStartsAt
                        ? `Next · ${UI.Format.compactDateTime(summary.nextStartsAt, true, summary.nextTimeZone ?? catalog.timeZone)}`
                        : `${summary.total} ${summary.total === 1 ? "event" : "events"} recorded`;
                const groups = this.groupEntries(entries);
                return `
        <section class="itinerary tc-card" aria-labelledby="itinerary-title" data-itinerary-panel>
          <header class="itinerary__header">
            <div>
              <p class="kicker">Itinerary</p>
              <h3 id="itinerary-title">Timeline</h3>
              <p>Anchor the journey with what happens and when. Add context only when it is useful.</p>
            </div>
            <div class="itinerary__summary" aria-live="polite">
              <strong>${UI.escapeHtml(status)}</strong>
              <span>${summary.upcoming} upcoming · ${summary.completed} completed · ${summary.past} past</span>
            </div>
          </header>

          <form class="itinerary-add" data-itinerary-add-form novalidate>
            <div class="itinerary-add__primary">
              <label class="form-field">
                <span>What?</span>
                <input class="tc-field" type="text" name="title" maxlength="180" autocomplete="off" placeholder="e.g. Train to Jaipur" required />
              </label>
              <label class="form-field">
                <span>When?</span>
                <input class="tc-field" type="datetime-local" name="startsAtLocal" required />
              </label>
              <button class="tc-button tc-button--primary itinerary-add__button" type="submit" data-itinerary-add-save>Add</button>
            </div>
            <details class="itinerary-more">
              <summary>Location, reminder, people, documents &amp; notes</summary>
              ${this.renderOptionalFields(undefined, catalog.expenseOptions)}
            </details>
            <p class="form-error itinerary-add__error" data-itinerary-add-error role="alert" aria-live="assertive"></p>
          </form>

          ${entries.length > 0 ? `
            <div class="itinerary-timeline" aria-label="Trip itinerary">
              ${groups.map((group) => this.renderDay(group.dateKey, group.entries)).join("")}
            </div>` : `
            <div class="itinerary-empty">
              <p>No itinerary events yet.</p>
              <span>Add the first fixed point in the journey. A transport booking, check-in, meeting or activity is enough.</span>
            </div>`}
        </section>`;
            }
            renderOptionalFields(entry, expenseOptions = []) {
                const event = entry?.event;
                const documents = entry?.documents.map((document) => document.title).join(", ") ?? "";
                const selectedPersonIds = new Set(entry?.event.personIds ?? []);
                const selectedExpenseIds = new Set(entry?.event.expenseIds ?? []);
                const peopleOptions = this.currentCatalog?.peopleOptions ?? [];
                return `
        <div class="itinerary-more__fields">
          <label class="form-field itinerary-field--wide">
            <span>Where?</span>
            <input class="tc-field" type="text" name="location" maxlength="180" autocomplete="off" placeholder="Optional location" value="${UI.escapeHtml(event?.location ?? "")}" />
          </label>
          <label class="form-field">
            <span>Reminder</span>
            <select class="tc-field" name="reminderMinutesBefore">
              ${REMINDER_OPTIONS.map((option) => `<option value="${option.value}"${String(event?.reminderMinutesBefore ?? "") === option.value ? " selected" : ""}>${option.label}</option>`).join("")}
            </select>
          </label>
          <label class="form-field">
            <span>Time zone override</span>
            <input class="tc-field" type="text" name="timeZone" maxlength="64" autocomplete="off" placeholder="Trip default · ${UI.escapeHtml(this.currentCatalog?.timeZone ?? TravelCompanion.Application.Temporal.systemTimeZone())}" value="${UI.escapeHtml(event?.timeZone ?? "")}" />
          </label>
          ${peopleOptions.length ? `<fieldset class="form-field form-field--fieldset itinerary-field--wide"><legend>People</legend><div class="itinerary-expense-options">${peopleOptions.map((person) => `<label><input type="checkbox" name="personIds" value="${UI.escapeHtml(person.id)}"${selectedPersonIds.has(person.id) ? " checked" : ""} /><span>${UI.escapeHtml(UI.Format.personLabel(person))}</span></label>`).join("")}</div><small>People are linked by saved identity. Add a new permanent contact in Remember or More first.</small></fieldset>` : `<p class="itinerary-more__hint itinerary-field--wide">No saved people yet. Add a permanent contact in Remember or More before linking someone to the itinerary.</p>`}
          <label class="form-field itinerary-field--wide">
            <span>Related documents</span>
            <input class="tc-field" type="text" name="documents" maxlength="700" autocomplete="off" placeholder="e.g. Train ticket, hotel booking" value="${UI.escapeHtml(documents)}" />
          </label>
          ${expenseOptions.length ? `<fieldset class="form-field form-field--fieldset itinerary-field--wide"><legend>Related expenses</legend><div class="itinerary-expense-options">${expenseOptions.map(({ expense, category }) => `<label><input type="checkbox" name="expenseIds" value="${UI.escapeHtml(expense.id)}"${selectedExpenseIds.has(expense.id) ? " checked" : ""} /><span>${UI.escapeHtml(category?.name ?? "Expense")} · ${UI.escapeHtml(String(expense.amount))}${expense.note ? ` · ${UI.escapeHtml(this.preview(expense.note, 60))}` : ""}</span></label>`).join("")}</div></fieldset>` : ""}
          <label class="form-field itinerary-field--wide">
            <span>Notes</span>
            <textarea class="tc-field itinerary-notes" name="notes" maxlength="1200" rows="3" placeholder="Optional">${UI.escapeHtml(event?.notes ?? "")}</textarea>
          </label>
          <p class="itinerary-more__hint itinerary-field--wide">People are reusable records. Related documents reuse a saved global or same-trip record when possible; a new name creates a trip-owned document. Linked expenses remain canonical in Money.</p>
        </div>`;
            }
            renderDay(dateKey, entries) {
                return `
        <section class="itinerary-day" data-itinerary-day="${UI.escapeHtml(dateKey)}">
          <header class="itinerary-day__header">
            <span>${UI.escapeHtml(UI.Format.timelineDate(dateKey))}</span>
            <small>${entries.length} ${entries.length === 1 ? "event" : "events"}</small>
          </header>
          <div class="itinerary-day__events" role="list">
            ${entries.map((entry) => this.renderEvent(entry)).join("")}
          </div>
        </section>`;
            }
            renderEvent(entry) {
                const { event, people, documents, expenses } = entry;
                const id = UI.escapeHtml(event.id);
                const metadata = [];
                if (event.location)
                    metadata.push(event.location);
                if (event.reminderMinutesBefore !== undefined)
                    metadata.push(this.reminderLabel(event.reminderMinutesBefore));
                if (event.timeZone) metadata.push(event.timeZone);
                if (people.length > 0)
                    metadata.push(people.map((person) => person.name).join(", "));
                if (documents.length > 0)
                    metadata.push(documents.map((document) => document.title).join(", "));
                if (expenses.length > 0)
                    metadata.push(`${expenses.length} linked ${expenses.length === 1 ? "expense" : "expenses"}`);
                if (event.notes)
                    metadata.push(this.preview(event.notes, 140));
                return `
        <article class="itinerary-event${event.completed ? " is-complete" : ""}" role="listitem" data-object-kind="itinerary" data-event-state="${event.completed ? "complete" : "open"}" data-itinerary-event="${id}">
          <label class="itinerary-event__check"><input type="checkbox" data-itinerary-toggle data-itinerary-id="${id}"${event.completed ? " checked" : ""} aria-label="${event.completed ? "Undo" : "Complete"} ${UI.escapeHtml(event.title)}"/><span aria-hidden="true"></span></label>
          <time class="itinerary-event__time" datetime="${UI.escapeHtml(event.startsAt)}">${UI.escapeHtml(UI.Format.time(event.startsAt, true, entry.timeZone))}</time>
          <div class="itinerary-event__body">
            <strong class="itinerary-event__title">${UI.escapeHtml(event.title)}</strong>
            ${metadata.length > 0 ? `<div class="itinerary-event__meta">${metadata.map((value) => `<span>${UI.escapeHtml(value)}</span>`).join("")}</div>` : ""}
          </div>
          <button class="itinerary-event__edit" type="button" data-itinerary-action="edit" data-itinerary-id="${id}" aria-label="Edit ${UI.escapeHtml(event.title)}">Edit</button>
        </article>`;
            }
            renderEditorDialog() {
                return `
        <dialog class="itinerary-dialog tc-dialog" data-itinerary-editor aria-labelledby="itinerary-editor-title">
          <form data-itinerary-edit-form novalidate>
            <header class="trip-dialog__header">
              <div>
                <p class="kicker">Itinerary</p>
                <h2 id="itinerary-editor-title">Edit event</h2>
              </div>
              <button class="dialog-close" type="button" data-itinerary-action="cancel-edit" aria-label="Close">×</button>
            </header>
            <div class="itinerary-dialog__body">
              <div class="itinerary-editor__primary">
                <label class="form-field itinerary-field--wide">
                  <span>What?</span>
                  <input class="tc-field" type="text" name="title" maxlength="180" autocomplete="off" required />
                </label>
                <label class="form-field itinerary-field--wide">
                  <span>When?</span>
                  <input class="tc-field" type="datetime-local" name="startsAtLocal" required />
                </label>
              </div>
              <details class="itinerary-more" open>
                <summary>Additional details</summary>
                <div data-itinerary-edit-optional></div>
              </details>
              <p class="form-error" data-itinerary-edit-error role="alert" aria-live="assertive"></p>
            </div>
            <footer class="itinerary-dialog__footer">
              <button class="tc-button tc-button--danger-quiet" type="button" data-itinerary-action="delete">Delete event</button>
              <span class="itinerary-dialog__spacer"></span>
              <button class="tc-button" type="button" data-itinerary-action="cancel-edit">Cancel</button>
              <button class="tc-button tc-button--primary" type="submit" data-itinerary-edit-save>Save</button>
            </footer>
          </form>
        </dialog>`;
            }
            async addEvent(container, form) {
                const tripId = this.tripId;
                const save = form.querySelector("[data-itinerary-add-save]");
                if (!tripId || save?.disabled)
                    return;
                if (save)
                    save.disabled = true;
                this.setError(form, "[data-itinerary-add-error]", "");
                try {
                    const created = await this.itinerary.create(tripId, this.formInput(form));
                    await this.refresh(container, tripId, { selector: `[data-itinerary-event="${created.id}"]`, kind: "enter" });
                    container.querySelector('[data-itinerary-add-form] input[name="title"]')?.focus();
                }
                catch (error) {
                    const message = error instanceof TravelCompanion.Application.ItineraryValidationError
                        ? error.message
                        : "The itinerary event could not be added. Please try again.";
                    if (!(error instanceof TravelCompanion.Application.ItineraryValidationError))
                        console.error("Itinerary event creation failed.", error);
                    this.setError(form, "[data-itinerary-add-error]", message);
                }
                finally {
                    if (save)
                        save.disabled = false;
                }
            }
            async toggleCompleted(container, eventId, completed, checkbox) {
                const tripId = this.tripId;
                if (!tripId || checkbox.disabled)
                    return;
                checkbox.disabled = true;
                try {
                    const event = await this.itinerary.get(eventId);
                    if (!event || event.tripId !== tripId)
                        return;
                    await this.itinerary.setCompleted(eventId, completed);
                    await this.refresh(container, tripId, { selector: `[data-itinerary-event="${eventId}"]`, kind: "state" });
                    UI.Accessibility.announce(completed ? "Itinerary item completed." : "Itinerary item reopened.");
                }
                catch (error) {
                    console.error("Itinerary completion update failed.", error);
                    checkbox.checked = !completed;
                    checkbox.disabled = false;
                }
            }
            async openEditor(container, eventId) {
                const tripId = this.tripId;
                try {
                    const entry = await this.itinerary.entry(eventId);
                    const dialog = this.editorDialog(container);
                    const form = dialog?.querySelector("[data-itinerary-edit-form]");
                    if (!tripId || !entry || entry.event.tripId !== tripId || !dialog || !form)
                        return;
                    form.dataset.itineraryId = eventId;
                    const title = form.elements.namedItem("title");
                    const startsAt = form.elements.namedItem("startsAtLocal");
                    if (title)
                        title.value = entry.event.title;
                    if (startsAt)
                        startsAt.value = UI.Format.localDateTimeInput(entry.event.startsAt, entry.timeZone);
                    const optional = form.querySelector("[data-itinerary-edit-optional]");
                    if (optional)
                        optional.innerHTML = this.renderOptionalFields(entry, this.currentCatalog?.expenseOptions ?? []);
                    const remove = form.querySelector('[data-itinerary-action="delete"]');
                    if (remove)
                        remove.dataset.itineraryId = eventId;
                    this.setError(form, "[data-itinerary-edit-error]", "");
                    UI.Accessibility.openDialog(dialog);
                    window.setTimeout(() => title?.focus(), 0);
                }
                catch (error) {
                    console.error("Itinerary event could not be opened.", error);
                }
            }
            async saveEdit(container, form) {
                const tripId = this.tripId;
                const eventId = form.dataset.itineraryId;
                const save = form.querySelector("[data-itinerary-edit-save]");
                if (!tripId || !eventId || save?.disabled)
                    return;
                if (save)
                    save.disabled = true;
                this.setError(form, "[data-itinerary-edit-error]", "");
                try {
                    const existing = await this.itinerary.get(eventId);
                    if (!existing || existing.tripId !== tripId)
                        throw new Error("Itinerary event not found.");
                    await this.itinerary.update(eventId, this.formInput(form));
                    this.editorDialog(container)?.close();
                    await this.refresh(container, tripId, { selector: `[data-itinerary-event="${eventId}"]`, kind: "state" });
                }
                catch (error) {
                    const message = error instanceof TravelCompanion.Application.ItineraryValidationError
                        ? error.message
                        : "The itinerary event could not be saved. Please try again.";
                    if (!(error instanceof TravelCompanion.Application.ItineraryValidationError))
                        console.error("Itinerary event update failed.", error);
                    this.setError(form, "[data-itinerary-edit-error]", message);
                }
                finally {
                    if (save)
                        save.disabled = false;
                }
            }
            async deleteEvent(container, eventId, button) {
                const tripId = this.tripId;
                if (!tripId || button.disabled)
                    return;
                button.disabled = true;
                const row = container.querySelector(`[data-itinerary-event="${eventId}"]`);
                try {
                    const existing = await this.itinerary.get(eventId);
                    if (!existing || existing.tripId !== tripId) {
                        button.disabled = false;
                        return;
                    }
                    this.editorDialog(container)?.close();
                    await UI.Feedback.leave(row);
                    await this.itinerary.delete(eventId);
                    await this.refresh(container, tripId);
                    UI.Accessibility.announce("Itinerary event deleted.");
                }
                catch (error) {
                    row?.classList.remove("is-leaving");
                    console.error("Itinerary event deletion failed.", error);
                    button.disabled = false;
                }
            }
            formInput(form) {
                const data = new FormData(form);
                const reminderRaw = String(data.get("reminderMinutesBefore") ?? "");
                return {
                    title: String(data.get("title") ?? ""),
                    startsAtLocal: String(data.get("startsAtLocal") ?? ""),
                    timeZone: String(data.get("timeZone") ?? ""),
                    location: String(data.get("location") ?? ""),
                    reminderMinutesBefore: reminderRaw === "" ? null : Number(reminderRaw),
                    personIds: data.getAll("personIds").map(String),
                    documents: String(data.get("documents") ?? ""),
                    expenseIds: data.getAll("expenseIds").map(String),
                    notes: String(data.get("notes") ?? "")
                };
            }
            async refresh(container, tripId, feedback) {
                if (this.tripId !== tripId)
                    return;
                const region = container.querySelector("[data-itinerary-region]");
                if (!region)
                    return;
                const catalog = await this.itinerary.catalog(tripId);
                if (this.tripId !== tripId || !region.isConnected)
                    return;
                region.innerHTML = this.render(catalog);
                UI.Feedback.reveal(region, feedback);
                await this.notifyTripDataChanged(container, tripId);
            }
            groupEntries(entries) {
                const groups = new Map();
                entries.forEach((entry) => {
                    const key = TravelCompanion.Application.Temporal.dateInTimeZone(new Date(entry.event.startsAt), entry.timeZone);
                    const group = groups.get(key) ?? [];
                    group.push(entry);
                    groups.set(key, group);
                });
                return Array.from(groups, ([dateKey, groupEntries]) => ({ dateKey, entries: groupEntries }));
            }
            preview(value, maxLength) {
                return value.length <= maxLength ? value : `${value.slice(0, maxLength - 1).trimEnd()}…`;
            }
            reminderLabel(minutes) {
                if (minutes === 0)
                    return "Reminder at event time";
                if (minutes === 60)
                    return "Reminder 1 hour before";
                if (minutes === 120)
                    return "Reminder 2 hours before";
                if (minutes === 1440)
                    return "Reminder 1 day before";
                return `Reminder ${minutes} minutes before`;
            }
            editorDialog(container) {
                return container.querySelector("[data-itinerary-editor]");
            }
            setError(form, selector, message) {
                const error = form.querySelector(selector);
                if (error)
                    error.textContent = message;
            }
        }
        UI.ItineraryController = ItineraryController;
    })(UI = TravelCompanion.UI || (TravelCompanion.UI = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var UI;
    (function (UI) {
        class GoalsHabitsController extends UI.TripScopedController {
            constructor(service) {
                super();
                this.service = service;
            }
            render(catalog) {
                return `${this.renderPanel(catalog)}${this.renderGoalDialog()}${this.renderHabitDialog()}`;
            }
            handleClick(container, target) {
                const goalButton = target.closest("[data-goal-action]");
                if (goalButton) {
                    const action = goalButton.dataset.goalAction;
                    const id = goalButton.dataset.goalId;
                    if (action === "edit" && id)
                        void this.openGoalEditor(container, id);
                    if (action === "cancel-edit")
                        this.goalDialog(container)?.close();
                    if (action === "delete" && id)
                        void this.deleteGoal(container, id, goalButton);
                    return true;
                }
                const habitButton = target.closest("[data-habit-action]");
                if (!habitButton)
                    return false;
                const action = habitButton.dataset.habitAction;
                const id = habitButton.dataset.habitId;
                if (action === "edit" && id)
                    void this.openHabitEditor(container, id);
                if (action === "cancel-edit")
                    this.habitDialog(container)?.close();
                if (action === "delete" && id)
                    void this.deleteHabit(container, id, habitButton);
                return true;
            }
            handleChange(container, target) {
                if (!(target instanceof HTMLInputElement) || !target.matches("[data-goal-toggle]"))
                    return false;
                const id = target.dataset.goalId;
                if (id)
                    void this.toggleGoal(container, id, target.checked, target);
                return true;
            }
            handleSubmit(container, form) {
                if (form.matches("[data-goal-add-form]")) {
                    void this.addGoal(container, form);
                    return true;
                }
                if (form.matches("[data-goal-edit-form]")) {
                    void this.saveGoal(container, form);
                    return true;
                }
                if (form.matches("[data-habit-add-form]")) {
                    void this.addHabit(container, form);
                    return true;
                }
                if (form.matches("[data-habit-edit-form]")) {
                    void this.saveHabit(container, form);
                    return true;
                }
                return false;
            }
            renderPanel(catalog) {
                const { goals, habits, summary } = catalog;
                const habitMarkers = habits.slice(0, 12).map((habit) => `<span data-cadence="${UI.escapeHtml(habit.cadence)}"></span>`).join("");
                const goalStatus = summary.goalsTotal === 0
                    ? "No goals yet"
                    : summary.goalsOutstanding === 0
                        ? "Goals complete"
                        : `${summary.goalsOutstanding} ${summary.goalsOutstanding === 1 ? "goal" : "goals"} outstanding`;
                const habitStatus = summary.habitsTotal === 0
                    ? "No habits yet"
                    : `${summary.habitsTotal} ${summary.habitsTotal === 1 ? "habit" : "habits"} to maintain`;
                return `
        <section class="goals-habits tc-card" aria-labelledby="goals-habits-title" data-goals-habits-panel>
          <header class="goals-habits__header">
            <div>
              <p class="kicker">Goals &amp; habits</p>
              <h3 id="goals-habits-title">Purpose and continuity</h3>
              <p>Goals are finite outcomes. Habits are recurring routines. Keep both light enough that the trip remains a trip, not another bureaucracy.</p>
            </div>
            <div class="goals-habits__summary" aria-live="polite">
              <strong>${UI.escapeHtml(goalStatus)}</strong>
              <span>${UI.escapeHtml(habitStatus)}</span>
            </div>
          </header>

          <div class="goals-habits__grid">
            <section class="goals-pane" aria-labelledby="goals-title">
              <header class="goals-pane__header">
                <div><h4 id="goals-title">Goals</h4><p>Finite things to accomplish on this trip.</p></div>
                <span class="tc-chip">${summary.goalsCompleted}/${summary.goalsTotal} complete</span>
              </header>
              <div class="goals-progress pane-state-line" role="progressbar" aria-label="Goal completion" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${summary.goalCompletionPercent}"><span style="width:${summary.goalCompletionPercent}%"></span></div>
              <form class="goal-add" data-goal-add-form novalidate>
                <label class="visually-hidden" for="goal-new-title">Add goal</label>
                <input id="goal-new-title" class="tc-field" type="text" name="title" maxlength="180" autocomplete="off" placeholder="Add a goal…" />
                <button class="tc-button tc-button--primary" type="submit" data-goal-add-save>Add</button>
                <p class="form-error goals-habits__form-error" data-goal-add-error role="alert" aria-live="assertive"></p>
              </form>
              ${goals.length ? `<div class="goal-list" role="list" aria-label="Trip goals">${goals.map((goal) => this.renderGoal(goal)).join("")}</div>` : `<div class="goals-habits__empty"><p>No goals yet.</p><span>Examples: attend the conference, finish an administrative task, visit family.</span></div>`}
            </section>

            <section class="habits-pane" aria-labelledby="habits-title">
              <header class="habits-pane__header">
                <div><h4 id="habits-title">Habits</h4><p>Recurring routines worth maintaining while away. Check-ins happen in Travel.</p></div>
                <span class="tc-chip">${summary.habitsTotal} total</span>
              </header>
              <div class="habits-rhythm pane-state-line" aria-label="${summary.habitsTotal} routines defined">${habitMarkers}</div>
              <form class="habit-add" data-habit-add-form novalidate>
                <label class="visually-hidden" for="habit-new-title">Add habit</label>
                <input id="habit-new-title" class="tc-field" type="text" name="title" maxlength="180" autocomplete="off" placeholder="Add a habit…" />
                <label class="visually-hidden" for="habit-new-cadence">Habit cadence</label>
                <select id="habit-new-cadence" class="tc-field" name="cadence" aria-label="Habit cadence">
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="flexible">Flexible</option>
                </select>
                <button class="tc-button tc-button--primary" type="submit" data-habit-add-save>Add</button>
                <p class="form-error goals-habits__form-error" data-habit-add-error role="alert" aria-live="assertive"></p>
              </form>
              ${habits.length ? `<div class="habit-list" role="list" aria-label="Trip habits">${habits.map((habit) => this.renderHabit(habit)).join("")}</div>` : `<div class="goals-habits__empty"><p>No habits yet.</p><span>Examples: meditation, exercise, study, medication, journaling, reading.</span></div>`}
            </section>
          </div>
        </section>`;
            }
            renderGoal(goal) {
                const id = UI.escapeHtml(goal.id);
                const title = UI.escapeHtml(goal.title);
                return `
        <div class="goal-row${goal.completed ? " is-complete" : ""}" role="listitem" data-object-kind="goal" data-goal-state="${goal.completed ? "complete" : "open"}" data-goal-row="${id}">
          <label class="goal-row__check">
            <input type="checkbox" data-goal-toggle data-goal-id="${id}"${goal.completed ? " checked" : ""} aria-label="Mark ${title} ${goal.completed ? "not complete" : "complete"}" />
            <span aria-hidden="true"></span>
          </label>
          <div class="goal-row__body"><span class="goal-row__title">${title}</span><small>${goal.completed ? "Completed" : "To accomplish"}</small></div>
          <button class="goal-row__edit" type="button" data-goal-action="edit" data-goal-id="${id}" aria-label="Edit ${title}">Edit</button>
        </div>`;
            }
            renderHabit(habit) {
                const id = UI.escapeHtml(habit.id);
                const title = UI.escapeHtml(habit.title);
                return `
        <div class="habit-row" role="listitem" data-object-kind="habit" data-habit-row="${id}" data-habit-cadence="${habit.cadence}">
          <div class="habit-row__body"><span class="habit-row__title">${title}</span><small>Recurring routine</small></div>
          <span class="tc-chip habit-row__cadence">${UI.escapeHtml(UI.Format.habitCadence(habit.cadence))}</span>
          <button class="habit-row__edit" type="button" data-habit-action="edit" data-habit-id="${id}" aria-label="Edit ${title}">Edit</button>
        </div>`;
            }
            renderGoalDialog() {
                return `
        <dialog class="goal-dialog tc-dialog" data-goal-editor aria-labelledby="goal-editor-title">
          <form data-goal-edit-form novalidate>
            <header class="trip-dialog__header"><div><p class="kicker">Goal</p><h2 id="goal-editor-title">Edit goal</h2></div><button class="dialog-close" type="button" data-goal-action="cancel-edit" aria-label="Close">×</button></header>
            <div class="goals-habits-dialog__body"><label class="form-field"><span>Goal</span><input class="tc-field" type="text" name="title" maxlength="180" autocomplete="off" required /></label><p class="form-error" data-goal-edit-error role="alert" aria-live="assertive"></p></div>
            <footer class="goals-habits-dialog__footer"><button class="tc-button tc-button--danger-quiet goals-habits-dialog__delete" type="button" data-goal-action="delete">Delete goal</button><span class="goals-habits-dialog__spacer"></span><button class="tc-button" type="button" data-goal-action="cancel-edit">Cancel</button><button class="tc-button tc-button--primary" type="submit" data-goal-edit-save>Save</button></footer>
          </form>
        </dialog>`;
            }
            renderHabitDialog() {
                return `
        <dialog class="habit-dialog tc-dialog" data-habit-editor aria-labelledby="habit-editor-title">
          <form data-habit-edit-form novalidate>
            <header class="trip-dialog__header"><div><p class="kicker">Habit</p><h2 id="habit-editor-title">Edit habit</h2></div><button class="dialog-close" type="button" data-habit-action="cancel-edit" aria-label="Close">×</button></header>
            <div class="goals-habits-dialog__body">
              <label class="form-field"><span>Habit</span><input class="tc-field" type="text" name="title" maxlength="180" autocomplete="off" required /></label>
              <label class="form-field"><span>Cadence</span><select class="tc-field" name="cadence"><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="flexible">Flexible</option></select></label>
              <p class="form-error" data-habit-edit-error role="alert" aria-live="assertive"></p>
            </div>
            <footer class="goals-habits-dialog__footer"><button class="tc-button tc-button--danger-quiet goals-habits-dialog__delete" type="button" data-habit-action="delete">Delete habit</button><span class="goals-habits-dialog__spacer"></span><button class="tc-button" type="button" data-habit-action="cancel-edit">Cancel</button><button class="tc-button tc-button--primary" type="submit" data-habit-edit-save>Save</button></footer>
          </form>
        </dialog>`;
            }
            async addGoal(container, form) {
                const tripId = this.tripId;
                const save = form.querySelector("[data-goal-add-save]");
                if (!tripId || save?.disabled)
                    return;
                if (save)
                    save.disabled = true;
                this.setError(form, "[data-goal-add-error]", "");
                try {
                    const data = new FormData(form);
                    const created = await this.service.createGoal(tripId, { title: String(data.get("title") ?? "") });
                    await this.refresh(container, tripId, { selector: `[data-goal-row="${created.id}"]`, kind: "enter" }, false);
                    container.querySelector('[data-goal-add-form] input[name="title"]')?.focus();
                }
                catch (error) {
                    const message = error instanceof TravelCompanion.Application.GoalsHabitsValidationError ? error.message : "The goal could not be added. Please try again.";
                    if (!(error instanceof TravelCompanion.Application.GoalsHabitsValidationError))
                        console.error("Goal creation failed.", error);
                    this.setError(form, "[data-goal-add-error]", message);
                }
                finally {
                    if (save)
                        save.disabled = false;
                }
            }
            async addHabit(container, form) {
                const tripId = this.tripId;
                const save = form.querySelector("[data-habit-add-save]");
                if (!tripId || save?.disabled)
                    return;
                if (save)
                    save.disabled = true;
                this.setError(form, "[data-habit-add-error]", "");
                try {
                    const created = await this.service.createHabit(tripId, this.habitInput(form));
                    await this.refresh(container, tripId, { selector: `[data-habit-row="${created.id}"]`, kind: "enter" });
                    container.querySelector('[data-habit-add-form] input[name="title"]')?.focus();
                }
                catch (error) {
                    const message = error instanceof TravelCompanion.Application.GoalsHabitsValidationError ? error.message : "The habit could not be added. Please try again.";
                    if (!(error instanceof TravelCompanion.Application.GoalsHabitsValidationError))
                        console.error("Habit creation failed.", error);
                    this.setError(form, "[data-habit-add-error]", message);
                }
                finally {
                    if (save)
                        save.disabled = false;
                }
            }
            async toggleGoal(container, id, completed, checkbox) {
                const tripId = this.tripId;
                if (!tripId || checkbox.disabled)
                    return;
                checkbox.disabled = true;
                try {
                    const goal = await this.service.goal(id);
                    if (!goal || goal.tripId !== tripId)
                        return;
                    await this.service.setGoalCompleted(id, completed);
                    await this.refresh(container, tripId, { selector: `[data-goal-row="${id}"]`, kind: "state" }, false);
                    UI.Accessibility.announce(completed ? "Goal completed." : "Goal reopened.");
                }
                catch (error) {
                    console.error("Goal update failed.", error);
                    checkbox.checked = !completed;
                    checkbox.disabled = false;
                }
            }
            async openGoalEditor(container, id) {
                const tripId = this.tripId;
                try {
                    const goal = await this.service.goal(id);
                    const dialog = this.goalDialog(container);
                    const form = dialog?.querySelector("[data-goal-edit-form]");
                    if (!tripId || !goal || goal.tripId !== tripId || !dialog || !form)
                        return;
                    form.dataset.goalId = id;
                    const title = form.elements.namedItem("title");
                    const remove = form.querySelector('[data-goal-action="delete"]');
                    if (title)
                        title.value = goal.title;
                    if (remove)
                        remove.dataset.goalId = id;
                    this.setError(form, "[data-goal-edit-error]", "");
                    UI.Accessibility.openDialog(dialog);
                    window.setTimeout(() => title?.focus(), 0);
                }
                catch (error) {
                    console.error("Goal could not be opened.", error);
                }
            }
            async openHabitEditor(container, id) {
                const tripId = this.tripId;
                try {
                    const habit = await this.service.habit(id);
                    const dialog = this.habitDialog(container);
                    const form = dialog?.querySelector("[data-habit-edit-form]");
                    if (!tripId || !habit || habit.tripId !== tripId || !dialog || !form)
                        return;
                    form.dataset.habitId = id;
                    const title = form.elements.namedItem("title");
                    const cadence = form.elements.namedItem("cadence");
                    const remove = form.querySelector('[data-habit-action="delete"]');
                    if (title)
                        title.value = habit.title;
                    if (cadence)
                        cadence.value = habit.cadence;
                    if (remove)
                        remove.dataset.habitId = id;
                    this.setError(form, "[data-habit-edit-error]", "");
                    UI.Accessibility.openDialog(dialog);
                    window.setTimeout(() => title?.focus(), 0);
                }
                catch (error) {
                    console.error("Habit could not be opened.", error);
                }
            }
            async saveGoal(container, form) {
                const tripId = this.tripId;
                const id = form.dataset.goalId;
                const save = form.querySelector("[data-goal-edit-save]");
                if (!tripId || !id || save?.disabled)
                    return;
                if (save)
                    save.disabled = true;
                this.setError(form, "[data-goal-edit-error]", "");
                try {
                    const goal = await this.service.goal(id);
                    if (!goal || goal.tripId !== tripId)
                        throw new Error("Goal not found.");
                    const data = new FormData(form);
                    await this.service.updateGoal(id, { title: String(data.get("title") ?? "") });
                    this.goalDialog(container)?.close();
                    await this.refresh(container, tripId, { selector: `[data-goal-row="${id}"]`, kind: "state" }, false);
                    UI.Accessibility.announce("Goal updated.");
                }
                catch (error) {
                    const message = error instanceof TravelCompanion.Application.GoalsHabitsValidationError ? error.message : "The goal could not be saved. Please try again.";
                    if (!(error instanceof TravelCompanion.Application.GoalsHabitsValidationError))
                        console.error("Goal update failed.", error);
                    this.setError(form, "[data-goal-edit-error]", message);
                }
                finally {
                    if (save)
                        save.disabled = false;
                }
            }
            async saveHabit(container, form) {
                const tripId = this.tripId;
                const id = form.dataset.habitId;
                const save = form.querySelector("[data-habit-edit-save]");
                if (!tripId || !id || save?.disabled)
                    return;
                if (save)
                    save.disabled = true;
                this.setError(form, "[data-habit-edit-error]", "");
                try {
                    const habit = await this.service.habit(id);
                    if (!habit || habit.tripId !== tripId)
                        throw new Error("Habit not found.");
                    await this.service.updateHabit(id, this.habitInput(form));
                    this.habitDialog(container)?.close();
                    await this.refresh(container, tripId, { selector: `[data-habit-row="${id}"]`, kind: "state" });
                    UI.Accessibility.announce("Habit updated.");
                }
                catch (error) {
                    const message = error instanceof TravelCompanion.Application.GoalsHabitsValidationError ? error.message : "The habit could not be saved. Please try again.";
                    if (!(error instanceof TravelCompanion.Application.GoalsHabitsValidationError))
                        console.error("Habit update failed.", error);
                    this.setError(form, "[data-habit-edit-error]", message);
                }
                finally {
                    if (save)
                        save.disabled = false;
                }
            }
            async deleteGoal(container, id, button) {
                const tripId = this.tripId;
                if (!tripId || button.disabled)
                    return;
                button.disabled = true;
                const row = container.querySelector(`[data-goal-row="${id}"]`);
                try {
                    const goal = await this.service.goal(id);
                    if (!goal || goal.tripId !== tripId) {
                        button.disabled = false;
                        return;
                    }
                    this.goalDialog(container)?.close();
                    await UI.Feedback.leave(row);
                    await this.service.deleteGoal(id);
                    await this.refresh(container, tripId, undefined, false);
                    UI.Accessibility.announce("Goal deleted.");
                }
                catch (error) {
                    row?.classList.remove("is-leaving");
                    console.error("Goal deletion failed.", error);
                    button.disabled = false;
                }
            }
            async deleteHabit(container, id, button) {
                const tripId = this.tripId;
                if (!tripId || button.disabled)
                    return;
                button.disabled = true;
                const row = container.querySelector(`[data-habit-row="${id}"]`);
                try {
                    const habit = await this.service.habit(id);
                    if (!habit || habit.tripId !== tripId) {
                        button.disabled = false;
                        return;
                    }
                    this.habitDialog(container)?.close();
                    await UI.Feedback.leave(row);
                    await this.service.deleteHabit(id);
                    await this.refresh(container, tripId);
                    UI.Accessibility.announce("Habit deleted.");
                }
                catch (error) {
                    row?.classList.remove("is-leaving");
                    console.error("Habit deletion failed.", error);
                    button.disabled = false;
                }
            }
            habitInput(form) {
                const data = new FormData(form);
                return {
                    title: String(data.get("title") ?? ""),
                    cadence: String(data.get("cadence") ?? "daily")
                };
            }
            async refresh(container, tripId, feedback, invalidateDerived = true) {
                if (this.tripId !== tripId)
                    return;
                const region = container.querySelector("[data-goals-habits-region]");
                if (!region)
                    return;
                const catalog = await this.service.catalog(tripId);
                if (this.tripId !== tripId || !region.isConnected)
                    return;
                region.innerHTML = this.render(catalog);
                UI.Feedback.reveal(region, feedback);
                if (invalidateDerived)
                    await this.notifyTripDataChanged(container, tripId);
            }
            goalDialog(container) { return container.querySelector("[data-goal-editor]"); }
            habitDialog(container) { return container.querySelector("[data-habit-editor]"); }
            setError(form, selector, message) {
                const element = form.querySelector(selector);
                if (element)
                    element.textContent = message;
            }
        }
        UI.GoalsHabitsController = GoalsHabitsController;
    })(UI = TravelCompanion.UI || (TravelCompanion.UI = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var UI;
    (function (UI) {
        class PlanController {
            constructor(preparation, tasks, packing, itinerary, goalsHabits) {
                this.preparationUI = void 0;
                this.tasksUI = void 0;
                this.packingUI = void 0;
                this.itineraryUI = void 0;
                this.goalsHabitsUI = void 0;
                this.preparationUI = new UI.PreparationController(preparation);
                this.tasksUI = new UI.TaskController(tasks);
                this.packingUI = new UI.PackingController(packing);
                this.itineraryUI = new UI.ItineraryController(itinerary);
                this.goalsHabitsUI = new UI.GoalsHabitsController(goalsHabits);
            }
            useTrip(tripId) {
                this.preparationUI.useTrip(tripId);
                this.tasksUI.useTrip(tripId);
                this.packingUI.useTrip(tripId);
                this.itineraryUI.useTrip(tripId);
                this.goalsHabitsUI.useTrip(tripId);
            }
            setTripDataChangedHandler(handler) {
                this.preparationUI.setTripDataChangedHandler(handler);
                this.tasksUI.setTripDataChangedHandler(handler);
                this.packingUI.setTripDataChangedHandler(handler);
                this.itineraryUI.setTripDataChangedHandler(handler);
                this.goalsHabitsUI.setTripDataChangedHandler(handler);
            }
            render(catalog, kind) {
                const emphasis = UI.tripPresentationEmphasis(kind);
                const modules = {
                    preparation: `<div data-plan-module="preparation" data-preparation-region>${this.preparationUI.render(catalog.preparation)}</div>`,
                    tasks: `<div data-plan-module="tasks" data-task-region>${this.tasksUI.render(catalog.tasks)}</div>`,
                    packing: `<div data-plan-module="packing" data-packing-region>${this.packingUI.render(catalog.packing)}</div>`,
                    itinerary: `<div data-plan-module="itinerary" data-itinerary-region>${this.itineraryUI.render(catalog.itinerary)}</div>`,
                    "goals-habits": `<div data-plan-module="goals-habits" data-goals-habits-region>${this.goalsHabitsUI.render(catalog.goalsHabits)}</div>`
                };
                return `
        <div class="plan-workspace plan-workspace--${kind}" data-workspace-stage="plan" data-trip-emphasis="${kind}">
          <section class="plan-intro" aria-labelledby="workspace-stage-title">
            <p class="kicker">${UI.escapeHtml(emphasis.plan.eyebrow)}</p>
            <h2 id="workspace-stage-title">${UI.escapeHtml(emphasis.plan.title)}</h2>
            <p>${UI.escapeHtml(emphasis.plan.description)}</p>
          </section>

          ${emphasis.plan.moduleOrder.map((module) => modules[module]).join("")}
        </div>`;
            }
            handleClick(container, target) {
                return this.preparationUI.handleClick(container, target)
                    || this.tasksUI.handleClick(container, target)
                    || this.packingUI.handleClick(container, target)
                    || this.itineraryUI.handleClick(container, target)
                    || this.goalsHabitsUI.handleClick(container, target);
            }
            handleChange(container, target) {
                if (target instanceof HTMLInputElement && this.preparationUI.handleChange(container, target)) return true;
                if (target instanceof HTMLInputElement && this.tasksUI.handleChange(container, target)) return true;
                if (this.packingUI.handleChange(container, target))
                    return true;
                if (target instanceof HTMLInputElement && this.itineraryUI.handleChange(container, target))
                    return true;
                return this.goalsHabitsUI.handleChange(container, target);
            }
            handleSubmit(container, form) {
                return this.preparationUI.handleSubmit(container, form)
                    || this.tasksUI.handleSubmit(container, form)
                    || this.packingUI.handleSubmit(container, form)
                    || this.itineraryUI.handleSubmit(container, form)
                    || this.goalsHabitsUI.handleSubmit(container, form);
            }
        }
        UI.PlanController = PlanController;
    })(UI = TravelCompanion.UI || (TravelCompanion.UI = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var UI;
    (function (UI) {
        class TravelController {
            constructor(service, router) {
                this.service = service;
                this.router = router;
                this.trip = null;
                this.today = null;
                this.tripDataChanged = null;
            }
            useTrip(trip) {
                this.trip = trip;
                if (!trip) this.today = null;
            }
            setTripDataChangedHandler(handler) {
                this.tripDataChanged = handler;
            }
            async notifyTripDataChanged(container, tripId) {
                if (!tripId || !this.tripDataChanged)
                    return;
                try { await this.tripDataChanged(container, tripId); }
                catch (error) { console.error("Trip derived summary refresh failed.", error); }
            }
            render(catalog) {
                const { context, summary } = catalog;
                this.today = context.today;
                const emphasis = UI.tripPresentationEmphasis(catalog.trip.kind);
                const active = context.status === "active";
                const contextLine = context.status === "active" && context.dayNumber
                    ? `Day ${context.dayNumber} of ${context.dayCount}`
                    : context.status === "upcoming"
                        ? `Starts ${UI.Format.date(catalog.trip.startDate)}`
                        : `Ended ${UI.Format.date(catalog.trip.endDate)}`;
                const next = summary.nextEvent;
                const nextValue = next ? UI.Format.time(next.event.startsAt, false, next.timeZone) : "—";
                const nextLabel = next ? next.event.title : "No upcoming event";
                const habitsValue = active ? `${summary.habitsSatisfied}/${summary.habitsDue}` : "—";
                const habitsLabel = active ? "due habits complete" : "habit check-ins paused";
                const metrics = {
                    next: `<div class="travel-metric tc-metric travel-metric--next" data-travel-metric="next"><span>Next</span><strong>${UI.escapeHtml(nextValue)}</strong><small>${UI.escapeHtml(nextLabel)}</small></div>`,
                    tasks: `<div class="travel-metric tc-metric" data-travel-metric="tasks"><span>Tasks</span><strong>${summary.taskCount}</strong><small>still outstanding</small></div>`,
                    habits: `<div class="travel-metric tc-metric" data-travel-metric="habits"><span>Habits</span><strong>${UI.escapeHtml(habitsValue)}</strong><small>${UI.escapeHtml(habitsLabel)}</small></div>`,
                    items: `<div class="travel-metric tc-metric" data-travel-metric="items"><span>Items</span><strong>${summary.itemAttentionCount}</strong><small>${summary.withMeCount} currently with you</small></div>`
                };
                const panels = {
                    events: this.renderEvents(catalog),
                    tasks: this.renderTasks(catalog),
                    habits: this.renderHabits(catalog),
                    items: this.renderItems(catalog)
                };
                return `
        <div class="travel-workspace travel-workspace--${catalog.trip.kind}" data-workspace-stage="travel" data-trip-emphasis="${catalog.trip.kind}" data-travel-region>
          <section class="travel-intro" aria-labelledby="workspace-stage-title">
            <div>
              <p class="kicker">${UI.escapeHtml(emphasis.travel.eyebrow)}</p>
              <h2 id="workspace-stage-title">${UI.escapeHtml(emphasis.travel.title)}</h2>
              <p>${UI.escapeHtml(emphasis.travel.description)}</p>
            </div>
            <span class="tc-chip${active ? " tc-chip--accent" : ""}">${UI.escapeHtml(contextLine)}</span>
          </section>

          ${context.status === "active" ? "" : this.renderTemporalNotice(catalog)}

          <section class="travel-pulse tc-card" aria-label="Today's operational summary">
            ${emphasis.travel.metricOrder.map((metric) => metrics[metric]).join("")}
          </section>

          ${this.renderTripStatus(catalog)}
          ${this.renderMoneySignal(catalog)}
          ${this.renderAttention(catalog)}

          <div class="travel-grid travel-grid--${catalog.trip.kind}">
            ${emphasis.travel.panelOrder.map((panel) => panels[panel]).join("")}
          </div>
        </div>`;
            }
            handleClick(container, target) {
                const button = target.closest("[data-travel-item-action]");
                if (!button)
                    return false;
                const id = button.dataset.tripItemId;
                if (button.dataset.travelItemAction === "advance" && id)
                    void this.advanceItem(container, id, button);
                return true;
            }
            handleChange(container, target) {
                if (target.matches("[data-travel-prep-toggle]")) {
                    const id = target.dataset.prepId;
                    if (id)
                        void this.setPreparation(container, id, target.checked, target);
                    return true;
                }
                if (target.matches("[data-travel-task-toggle]")) {
                    const id = target.dataset.taskId;
                    if (id) void this.setTask(container, id, target.checked, target);
                    return true;
                }
                if (target.matches("[data-travel-goal-toggle]")) {
                    const id = target.dataset.goalId;
                    if (id)
                        void this.setGoal(container, id, target.checked, target);
                    return true;
                }
                if (target.matches("[data-travel-habit-toggle]")) {
                    const id = target.dataset.habitId;
                    if (id)
                        void this.setHabit(container, id, target.checked, target);
                    return true;
                }
                return false;
            }
            renderTripStatus(catalog) {
                const tripStatus = catalog.tripStatus;
                const detail = tripStatus.issues.length ? tripStatus.issues.join(" · ") : this.phaseClearMessage(tripStatus.phase);
                return `<section class="travel-status-signal tc-card" aria-label="Trip status"><div><p class="kicker">${UI.escapeHtml(UI.Format.tripStatusPhase(tripStatus.phase))}</p><h3>${UI.escapeHtml(UI.Format.derivedTripStatus(tripStatus.status))}</h3><p>${UI.escapeHtml(detail)}</p></div><a class="tc-button" href="${this.router.tripWorkspaceHash(catalog.trip.id, tripStatus.phase === "return" || tripStatus.phase === "closure" ? "return" : "plan")}">Open ${tripStatus.phase === "return" || tripStatus.phase === "closure" ? "Return" : "Plan"}</a></section>`;
            }
            renderMoneySignal(catalog) {
                const { money, duePayables } = catalog;
                const summary = money.summary;
                if (summary.actual === 0 && summary.planned === undefined && summary.payableCount === 0) return "";
                const currency = money.settings.currency;
                const details = [`${UI.Format.currency(summary.spentToday, currency)} today`];
                if (summary.remaining !== undefined) details.push(`${UI.Format.currency(summary.remaining, currency)} remaining`);
                if (duePayables.length) details.push(`${duePayables.length} ${duePayables.length === 1 ? "payment" : "payments"} due`);
                else if (summary.payableCount) details.push(`${summary.payableCount} outstanding ${summary.payableCount === 1 ? "payment" : "payments"}`);
                return `<section class="travel-status-signal tc-card" aria-label="Trip money snapshot"><div><p class="kicker">Money</p><h3>${UI.escapeHtml(UI.Format.currency(summary.actual, currency))} spent</h3><p>${UI.escapeHtml(details.join(" · "))}</p></div><a class="tc-button" href="${this.router.tripMoneyHash(catalog.trip.id)}">Open Money</a></section>`;
            }
            renderAttention(catalog) {
                if (!catalog.preparationOutstanding.length && !catalog.activeReminders.length && !catalog.importantNotes.length) return "";
                const counts = [];
                if (catalog.preparationOutstanding.length) counts.push(`${catalog.preparationOutstanding.length} preparation`);
                if (catalog.activeReminders.length) counts.push(`${catalog.activeReminders.length} ${catalog.activeReminders.length === 1 ? "reminder" : "reminders"}`);
                if (catalog.importantNotes.length) counts.push(`${catalog.importantNotes.length} important ${catalog.importantNotes.length === 1 ? "note" : "notes"}`);
                return `<section class="travel-panel tc-card" aria-labelledby="travel-attention-title"><header class="travel-panel__header"><div><p class="kicker">Attention</p><h3 id="travel-attention-title">What matters right now</h3><p>${UI.escapeHtml(counts.join(" · "))}</p></div></header>${catalog.preparationOutstanding.length ? `<div class="travel-item-group"><p class="travel-subhead">Preparation still unresolved</p><div class="travel-check-list">${catalog.preparationOutstanding.map((task) => this.renderPreparationCheck(task)).join("")}</div></div>` : ""}${catalog.activeReminders.length ? `<div class="travel-upcoming"><p class="travel-subhead">Reminders</p>${catalog.activeReminders.map((item) => `<div class="travel-upcoming__row"><time datetime="${UI.escapeHtml(item.entry.event.startsAt)}">${item.minutesUntilStart === 0 ? "Now" : `In ${item.minutesUntilStart} min`}</time><span><strong>${UI.escapeHtml(item.entry.event.title)}</strong>${item.entry.event.location ? ` · ${UI.escapeHtml(item.entry.event.location)}` : ""}</span></div>`).join("")}</div>` : ""}${catalog.importantNotes.length ? `<div class="travel-upcoming"><p class="travel-subhead">Important notes</p>${catalog.importantNotes.map((entry) => `<div class="travel-upcoming__row"><span>${entry.importantUntil ? `Until ${UI.escapeHtml(UI.Format.date(entry.importantUntil, false))}` : "Until cleared"}</span><span>${UI.escapeHtml(entry.content)}</span></div>`).join("")}</div>` : ""}</section>`;
            }
            renderPreparationCheck(task) {
                return `<label class="travel-check-row"><input type="checkbox" data-travel-prep-toggle data-prep-id="${UI.escapeHtml(task.id)}" aria-label="Complete preparation ${UI.escapeHtml(task.title)}"/><span class="travel-check-row__box" aria-hidden="true"></span><span class="travel-check-row__body"><strong>${UI.escapeHtml(task.title)}</strong><small>Preparation</small></span></label>`;
            }
            phaseClearMessage(phase) { return phase === "departure" ? "No departure blocker is currently unresolved." : phase === "return" ? "No return blocker is currently unresolved." : phase === "closure" ? "Trip records are reconciled." : "Nothing currently requires special attention."; }
            renderTemporalNotice(catalog) {
                const upcoming = catalog.context.status === "upcoming";
                return `
        <aside class="travel-notice" role="note">
          <strong>${upcoming ? "This trip has not started yet." : "This trip is in the past."}</strong>
          <span>${upcoming ? "The operational view is previewing your source data. Habit check-ins begin once the trip is active." : "The operational snapshot remains readable, but habit check-ins are no longer due."}</span>
        </aside>`;
            }
            renderEvents(catalog) {
                const extended = catalog.trip.kind === "extended";
                const nextTodayId = catalog.todayEvents.find((entry) => new Date(entry.event.startsAt).getTime() >= Date.now())?.event.id;
                return `
        <section class="travel-panel travel-events tc-card" aria-labelledby="travel-events-title" data-travel-panel="events">
          <header class="travel-panel__header">
            <div><p class="kicker">${extended ? "Appointments" : "Current events"}</p><h3 id="travel-events-title">${extended ? "Today & coming up" : "Today"}</h3><p>${UI.escapeHtml(UI.Format.weekdayDate(catalog.context.today))}</p></div>
            <a class="travel-panel__link" href="${this.router.tripWorkspaceHash(catalog.trip.id, "plan")}">Edit itinerary</a>
          </header>
          ${catalog.todayEvents.length ? `
            <div class="travel-event-list" role="list">
              ${catalog.todayEvents.map((entry) => this.renderTodayEvent(entry, entry.event.id === nextTodayId)).join("")}
            </div>` : `<div class="travel-empty"><p>No events today.</p><span>${extended ? "A quiet day does not make an extended stay incomplete; upcoming appointments remain below." : "Your day is open unless another source record needs attention."}</span></div>`}
          ${catalog.upcomingEvents.length ? `
            <div class="travel-upcoming">
              <p class="travel-subhead">Coming up</p>
              ${catalog.upcomingEvents.map((entry) => this.renderUpcomingEvent(entry)).join("")}
            </div>` : ""}
        </section>`;
            }
            renderTodayEvent(entry, next) {
                const past = new Date(entry.event.startsAt).getTime() < Date.now();
                const state = entry.event.completed ? "Complete" : next ? "Next" : past ? "Past" : "Later";
                const meta = [entry.event.location, entry.people.map((person) => person.name).join(", ")].filter(Boolean);
                return `
        <article class="travel-event${entry.event.completed ? " is-complete" : ""}${past ? " is-past" : ""}${next ? " is-next" : ""}" role="listitem">
          <time datetime="${UI.escapeHtml(entry.event.startsAt)}">${UI.escapeHtml(UI.Format.time(entry.event.startsAt, false, entry.timeZone))}</time>
          <div><strong>${UI.escapeHtml(entry.event.title)}</strong>${meta.length ? `<small>${meta.map(UI.escapeHtml).join(" · ")}</small>` : ""}</div>
          <span class="tc-chip${next ? " tc-chip--accent" : ""}">${state}</span>
        </article>`;
            }
            renderUpcomingEvent(entry) {
                const meta = entry.event.location ? ` · ${entry.event.location}` : "";
                return `<div class="travel-upcoming__row"><time datetime="${UI.escapeHtml(entry.event.startsAt)}">${UI.escapeHtml(UI.Format.compactDateTime(entry.event.startsAt, false, entry.timeZone))}</time><span>${UI.escapeHtml(entry.event.title)}${UI.escapeHtml(meta)}</span></div>`;
            }
            renderTasks(catalog) {
                const extended = catalog.trip.kind === "extended";
                const total = catalog.tasksOutstanding.length + catalog.goalsOutstanding.length;
                const completedTotal = catalog.tasksCompleted.length + catalog.goalsCompleted.length;
                const summary = total ? `${catalog.tasksOutstanding.length} ${catalog.tasksOutstanding.length === 1 ? "task" : "tasks"} · ${catalog.goalsOutstanding.length} ${catalog.goalsOutstanding.length === 1 ? "goal" : "goals"}` : "Nothing outstanding";
                return `<section class="travel-panel travel-tasks tc-card" aria-labelledby="travel-tasks-title" data-travel-panel="tasks"><header class="travel-panel__header"><div><p class="kicker">${extended ? "Ongoing obligations" : "Current work"}</p><h3 id="travel-tasks-title">Tasks &amp; goals</h3><p>${UI.escapeHtml(summary)}</p></div><a class="travel-panel__link" href="${this.router.tripWorkspaceHash(catalog.trip.id, "plan")}">Open Plan</a></header>${total ? `<div class="travel-check-list">${catalog.tasksOutstanding.map((task) => this.renderTaskCheck(task.id, task.title, "Task", "task", false)).join("")}${catalog.goalsOutstanding.map((goal) => this.renderTaskCheck(goal.id, goal.title, "Goal", "goal", false)).join("")}</div>` : `<div class="travel-empty"><p>Nothing needs action here.</p></div>`}${completedTotal ? `<details class="completed-records"><summary>Completed · ${completedTotal}</summary><div class="travel-check-list completed-records__list">${catalog.tasksCompleted.map((task) => this.renderTaskCheck(task.id, task.title, "Task", "task", true)).join("")}${catalog.goalsCompleted.map((goal) => this.renderTaskCheck(goal.id, goal.title, "Goal", "goal", true)).join("")}</div></details>` : ""}</section>`;
            }
            renderTaskCheck(id, title, label, kind, completed = false) {
                const attribute = kind === "task" ? `data-travel-task-toggle data-task-id="${UI.escapeHtml(id)}"` : `data-travel-goal-toggle data-goal-id="${UI.escapeHtml(id)}"`;
                return `<label class="travel-check-row${completed ? " is-complete" : ""}"><input type="checkbox" ${attribute}${completed ? " checked" : ""} aria-label="${completed ? "Undo" : "Complete"} ${UI.escapeHtml(title)}"/><span class="travel-check-row__box" aria-hidden="true"></span><span class="travel-check-row__body"><strong>${UI.escapeHtml(title)}</strong><small>${label}${completed ? " · Completed" : ""}</small></span></label>`;
            }
            renderHabits(catalog) {
                const active = catalog.context.status === "active";
                const extended = catalog.trip.kind === "extended";
                return `
        <section class="travel-panel travel-habits tc-card" aria-labelledby="travel-habits-title" data-travel-panel="habits">
          <header class="travel-panel__header">
            <div><p class="kicker">${extended ? "Routines" : "Habits"}</p><h3 id="travel-habits-title">${extended ? "Maintain the rhythm" : "Maintain gently"}</h3><p>${active ? "Check in from here; the habit definition stays in Plan." : "Check-ins are active only during the trip."}</p></div>
            <a class="travel-panel__link" href="${this.router.tripWorkspaceHash(catalog.trip.id, "plan")}">Edit habits</a>
          </header>
          ${catalog.habits.length ? `<div class="travel-habit-list">${catalog.habits.map((item) => this.renderHabit(item, active)).join("")}</div>` : `<div class="travel-empty"><p>No habits configured.</p><span>Add only routines that are genuinely useful while away.</span></div>`}
        </section>`;
            }
            renderHabit(item, active) {
                const { habit } = item;
                const label = habit.cadence === "daily" ? "Daily" : habit.cadence === "weekly" ? "Weekly" : "Flexible";
                const state = item.satisfied ? "Complete" : item.due ? "Due" : habit.cadence === "flexible" ? "Optional" : "Paused";
                return `
        <label class="travel-habit-row${item.satisfied ? " is-complete" : ""}">
          <input type="checkbox" data-travel-habit-toggle data-habit-id="${UI.escapeHtml(habit.id)}"${item.satisfied ? " checked" : ""}${active ? "" : " disabled"} aria-label="${item.satisfied ? "Undo" : "Complete"} ${UI.escapeHtml(habit.title)} ${UI.escapeHtml(item.periodLabel.toLowerCase())}" />
          <span class="travel-check-row__box" aria-hidden="true"></span>
          <span class="travel-habit-row__body"><strong>${UI.escapeHtml(habit.title)}</strong><small>${UI.escapeHtml(label)} · ${UI.escapeHtml(item.periodLabel)}</small></span>
          <span class="tc-chip${item.due && !item.satisfied ? " tc-chip--accent" : ""}">${state}</span>
        </label>`;
            }
            renderItems(catalog) {
                const extended = catalog.trip.kind === "extended";
                return `
        <section class="travel-panel travel-items tc-card" aria-labelledby="travel-items-title" data-travel-panel="items">
          <header class="travel-panel__header">
            <div><p class="kicker">Items</p><h3 id="travel-items-title">${extended ? "Current belongings" : "What is with you"}</h3><p>${catalog.withMe.length} with you · ${catalog.packingAttention.length} need attention</p></div>
            <a class="travel-panel__link" href="${this.router.tripWorkspaceHash(catalog.trip.id, "plan")}">Open Packing</a>
          </header>
          ${catalog.packingAttention.length ? `<div class="travel-item-group"><p class="travel-subhead">Needs attention</p>${catalog.packingAttention.map((entry) => this.renderAttentionItem(entry)).join("")}</div>` : ""}
          ${catalog.withMe.length ? `<div class="travel-item-group"><p class="travel-subhead">With you</p>${catalog.withMe.map((entry) => this.renderWithMeItem(entry)).join("")}</div>` : ""}
          ${catalog.packingAttention.length === 0 && catalog.withMe.length === 0 ? `<div class="travel-empty"><p>No current items to show.</p><span>Packing remains the source of truth for item state.</span></div>` : ""}
        </section>`;
            }
            renderAttentionItem(entry) {
                const { item, tripItem } = entry;
                const action = tripItem.state === "need" ? "Mark ready" : tripItem.state === "ready" ? "Pack" : "With me";
                const state = tripItem.state === "need" ? "Need" : tripItem.state === "ready" ? "Ready" : "Packed";
                return `
        <div class="travel-item-row">
          <div><strong>${UI.escapeHtml(item.name)}</strong><small>${tripItem.quantity > 1 ? `Qty ${tripItem.quantity} · ` : ""}${state}</small></div>
          <button class="tc-button tc-button--quiet" type="button" data-travel-item-action="advance" data-trip-item-id="${UI.escapeHtml(tripItem.id)}">${action}</button>
        </div>`;
            }
            renderWithMeItem(entry) {
                const details = [entry.tripItem.quantity > 1 ? `Qty ${entry.tripItem.quantity}` : "", entry.tripItem.bag ?? "", entry.tripItem.location ?? "", entry.tripItem.acquiredDuringTrip ? "Acquired here" : ""].filter(Boolean);
                return `<div class="travel-item-row travel-item-row--static"><div><strong>${UI.escapeHtml(entry.item.name)}</strong><small>${details.length ? details.map(UI.escapeHtml).join(" · ") : "With me"}</small></div><span class="tc-chip">With me</span></div>`;
            }
            async setPreparation(container, id, completed, input) {
                input.disabled = true;
                try {
                    await this.service.setPreparationCompleted(id, completed);
                    await this.refresh(container);
                }
                catch (error) {
                    console.error("Travel preparation update failed.", error);
                    input.checked = !completed;
                    input.disabled = false;
                }
            }
            async setGoal(container, id, completed, input) {
                input.disabled = true;
                try {
                    await this.service.setGoalCompleted(id, completed);
                    await this.refresh(container, false);
                }
                catch (error) {
                    console.error("Travel goal update failed.", error);
                    input.checked = !completed;
                    input.disabled = false;
                }
            }
            async setHabit(container, id, completed, input) {
                const trip = this.trip;
                if (!trip)
                    return;
                input.disabled = true;
                try {
                    const tripDate = this.today ?? TravelCompanion.Application.Temporal.dateInTimeZone(new Date(), trip.timeZone ?? TravelCompanion.Application.Temporal.systemTimeZone());
                    await this.service.setHabitSatisfied(id, trip.id, tripDate, completed);
                    await this.refresh(container);
                    UI.Accessibility.announce(completed ? "Habit completed." : "Habit reopened.");
                }
                catch (error) {
                    console.error("Habit check-in failed.", error);
                    input.checked = !completed;
                    input.disabled = false;
                }
            }
            async advanceItem(container, id, button) {
                if (button.disabled)
                    return;
                button.disabled = true;
                try {
                    await this.service.advanceItem(id);
                    await this.refresh(container);
                }
                catch (error) {
                    console.error("Travel item update failed.", error);
                    button.disabled = false;
                }
            }
            async refresh(container, invalidateDerived = true) {
                const trip = this.trip;
                const region = container.querySelector("[data-travel-region]");
                if (!trip || !region)
                    return;
                const catalog = await this.service.catalog(trip);
                region.outerHTML = this.render(catalog);
                if (invalidateDerived)
                    await this.notifyTripDataChanged(container, trip.id);
            }
        }
        UI.TravelController = TravelController;
    })(UI = TravelCompanion.UI || (TravelCompanion.UI = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var UI;
    (function (UI) {
        class ReturnController {
            constructor(service, router) {
                this.service = service;
                this.router = router;
                this.trip = null;
                this.tripDataChanged = null;
            }
            useTrip(trip) {
                this.trip = trip;
            }
            setTripDataChangedHandler(handler) {
                this.tripDataChanged = handler;
            }
            async notifyTripDataChanged(container, tripId) {
                if (!tripId || !this.tripDataChanged)
                    return;
                try { await this.tripDataChanged(container, tripId); }
                catch (error) { console.error("Trip derived summary refresh failed.", error); }
            }
            render(catalog) {
                const { summary } = catalog;
                const contextLabel = this.contextLabel(catalog);
                const homeValue = summary.trackedItems ? `${summary.home}/${summary.trackedItems}` : "—";
                const homeLabel = summary.trackedItems ? `${summary.reconciliationPercent}% reconciled` : "nothing carried yet";
                return `
        <div class="return-workspace" data-workspace-stage="return" data-return-region>
          <section class="return-intro" aria-labelledby="workspace-stage-title">
            <div>
              <p class="kicker">Before coming home</p>
              <h2 id="workspace-stage-title">Close the journey deliberately</h2>
              <p>Re-pack what came with you, finish unresolved obligations, follow the departure-day plan, and confirm belongings home. Everything here operates on the original Plan records.</p>
            </div>
            <span class="tc-chip${summary.clear ? " tc-chip--accent" : ""}">${UI.escapeHtml(contextLabel)}</span>
          </section>

          ${this.renderNotice(catalog)}

          <section class="return-pulse tc-card" aria-label="Return summary">
            <div class="return-metric tc-metric return-metric--attention"><span>To pack</span><strong>${summary.toPack}</strong><small>currently with you</small></div>
            <div class="return-metric tc-metric"><span>Return packed</span><strong>${summary.returnPacked}</strong><small>ready for the journey home</small></div>
            <div class="return-metric tc-metric"><span>Home</span><strong>${UI.escapeHtml(homeValue)}</strong><small>${UI.escapeHtml(homeLabel)}</small></div>
            <div class="return-metric tc-metric"><span>Obligations</span><strong>${summary.obligations}</strong><small>${summary.needsStatus ? `${summary.needsStatus} item ${summary.needsStatus === 1 ? "state" : "states"} also need attention` : "tasks & payments"}</small></div>
          </section>

          <div class="return-grid">
            ${this.renderReturnPacking(catalog)}
            ${this.renderDeparture(catalog)}
            ${this.renderObligations(catalog)}
            ${this.renderReconciliation(catalog)}
          </div>
        </div>`;
            }
            handleClick(container, target) {
                const itemButton = target.closest("[data-return-item-action]");
                if (itemButton) {
                    const id = itemButton.dataset.tripItemId;
                    if (itemButton.dataset.returnItemAction === "advance" && id)
                        void this.advanceItem(container, id, itemButton);
                    return true;
                }
                return false;
            }
            handleChange(container, target) {
                if (target.matches("[data-return-task-toggle]")) {
                    const id = target.dataset.taskId;
                    if (id) void this.setTask(container, id, target.checked, target);
                    return true;
                }
                return false;
            }
            renderNotice(catalog) {
                const { context, summary } = catalog;
                if (summary.clear) {
                    return `<aside class="return-notice return-notice--clear" role="status"><strong>Return is clear.</strong><span>No carried item or unfinished obligation currently needs action.</span></aside>`;
                }
                if (context.status === "upcoming") {
                    return `<aside class="return-notice" role="note"><strong>This trip has not started yet.</strong><span>Return is previewing the eventual close-out state from the records already in Plan.</span></aside>`;
                }
                if (context.dayOffset > 0) {
                    return `<aside class="return-notice" role="note"><strong>${context.dayOffset} ${context.dayOffset === 1 ? "day" : "days"} until planned return.</strong><span>You can reconcile items gradually; nothing here is stored twice.</span></aside>`;
                }
                if (context.dayOffset === 0) {
                    return `<aside class="return-notice" role="note"><strong>Planned return day.</strong><span>Prioritise return packing, departure events and anything still unresolved.</span></aside>`;
                }
                const elapsed = Math.abs(context.dayOffset);
                return `<aside class="return-notice" role="note"><strong>Trip ended ${elapsed} ${elapsed === 1 ? "day" : "days"} ago.</strong><span>The workspace remains available until your belongings and obligations are reconciled.</span></aside>`;
            }
            renderReturnPacking(catalog) {
                const total = catalog.needsReturnPacking.length + catalog.returnPacked.length;
                return `
        <section class="return-panel return-packing tc-card" aria-labelledby="return-packing-title">
          <header class="return-panel__header">
            <div><p class="kicker">Return packing</p><h3 id="return-packing-title">Bring it home</h3><p>${total ? `${total} ${total === 1 ? "item" : "items"} in the return flow` : "Nothing waiting for return packing"}</p></div>
            <a class="return-panel__link" href="${this.router.tripWorkspaceHash(catalog.trip.id, "plan")}">Open Packing</a>
          </header>
          ${catalog.needsReturnPacking.length ? this.renderItemGroup("Needs return packing", catalog.needsReturnPacking, "Return pack") : ""}
          ${catalog.returnPacked.length ? this.renderItemGroup("Packed for return", catalog.returnPacked, "Mark home") : ""}
          ${total === 0 ? `<div class="return-empty"><p>Return packing is clear.</p><span>Items move here automatically when Packing says they are With me or Return packed.</span></div>` : ""}
        </section>`;
            }
            renderItemGroup(label, entries, action) {
                return `
        <div class="return-item-group">
          <p class="return-subhead">${UI.escapeHtml(label)}</p>
          ${entries.map((entry) => this.renderItemAction(entry, action)).join("")}
        </div>`;
            }
            renderItemAction(entry, action) {
                const meta = [entry.tripItem.quantity > 1 ? `Qty ${entry.tripItem.quantity}` : "", entry.tripItem.bag ?? "", entry.tripItem.location ?? ""].filter(Boolean).join(" · ");
                return `
        <div class="return-item-row">
          <div><strong>${UI.escapeHtml(entry.item.name)}</strong>${meta ? `<small>${UI.escapeHtml(meta)}</small>` : ""}</div>
          <button class="tc-button" type="button" data-return-item-action="advance" data-trip-item-id="${UI.escapeHtml(entry.tripItem.id)}">${UI.escapeHtml(action)}</button>
        </div>`;
            }
            renderDeparture(catalog) {
                return `
        <section class="return-panel return-departure tc-card" aria-labelledby="return-departure-title">
          <header class="return-panel__header">
            <div><p class="kicker">Departure workflow</p><h3 id="return-departure-title">Departure day</h3><p>${UI.escapeHtml(UI.Format.weekdayDate(catalog.trip.endDate))}</p></div>
            <a class="return-panel__link" href="${this.router.tripWorkspaceHash(catalog.trip.id, "plan")}">Edit itinerary</a>
          </header>
          ${catalog.departureEvents.length ? `
            <div class="return-event-list" role="list">
              ${catalog.departureEvents.map((entry) => this.renderDepartureEvent(entry)).join("")}
            </div>` : `<div class="return-empty"><p>No departure-day events.</p><span>Add transport, checkout or another timed event in Itinerary if it matters to the return.</span></div>`}
        </section>`;
            }
            renderDepartureEvent(entry) {
                const meta = [entry.event.location, entry.people.map((person) => person.name).join(", ")].filter(Boolean);
                return `
        <article class="return-event${entry.event.completed ? " is-complete" : ""}" role="listitem">
          <time datetime="${UI.escapeHtml(entry.event.startsAt)}">${UI.escapeHtml(UI.Format.time(entry.event.startsAt, false, entry.timeZone))}</time>
          <div><strong>${UI.escapeHtml(entry.event.title)}</strong>${meta.length ? `<small>${meta.map(UI.escapeHtml).join(" · ")}</small>` : ""}</div>
        </article>`;
            }
            renderObligations(catalog) {
                const total = catalog.tasksOutstanding.length + catalog.outstandingPayables.length;
                const completedTotal = catalog.tasksCompleted.length;
                const currency = catalog.money.settings.currency;
                return `<section class="return-panel return-obligations tc-card" aria-labelledby="return-obligations-title"><header class="return-panel__header"><div><p class="kicker">Unfinished obligations</p><h3 id="return-obligations-title">Finish what remains</h3><p>${total ? `${catalog.tasksOutstanding.length} ${catalog.tasksOutstanding.length === 1 ? "task" : "tasks"} · ${catalog.outstandingPayables.length} ${catalog.outstandingPayables.length === 1 ? "payment" : "payments"}` : "Nothing outstanding"}</p></div><a class="return-panel__link" href="${catalog.outstandingPayables.length ? this.router.tripMoneyHash(catalog.trip.id) : this.router.tripWorkspaceHash(catalog.trip.id, "plan")}">${catalog.outstandingPayables.length ? "Open Money" : "Open Plan"}</a></header>${total ? `<div class="return-check-list">${catalog.tasksOutstanding.map((task) => this.renderTaskCheck(task.id, task.title, false)).join("")}${catalog.outstandingPayables.map((entry) => this.renderPayable(entry, currency)).join("")}</div>` : `<div class="return-empty"><p>Nothing unfinished.</p></div>`}${completedTotal ? `<details class="completed-records"><summary>Completed tasks · ${completedTotal}</summary><div class="return-check-list completed-records__list">${catalog.tasksCompleted.map((task) => this.renderTaskCheck(task.id, task.title, true)).join("")}</div></details>` : ""}</section>`;
            }
            renderTaskCheck(id, title, completed = false) {
                return `<label class="return-check-row${completed ? " is-complete" : ""}"><input type="checkbox" data-return-task-toggle data-task-id="${UI.escapeHtml(id)}"${completed ? " checked" : ""} aria-label="${completed ? "Undo" : "Complete"} ${UI.escapeHtml(title)}"/><span class="return-check-row__box" aria-hidden="true"></span><span class="return-check-row__body"><strong>${UI.escapeHtml(title)}</strong><small>Task${completed ? " · Completed" : ""}</small></span></label>`;
            }
            renderPayable(entry, currency) {
                const payable = entry.payable;
                const meta = [payable.amount !== undefined ? UI.Format.currency(payable.amount, currency) : "", payable.dueDate ? `Due ${UI.Format.date(payable.dueDate, false)}` : "No due date"].filter(Boolean).join(" · ");
                return `<div class="return-check-row"><span class="return-check-row__box" aria-hidden="true"></span><span class="return-check-row__body"><strong>${UI.escapeHtml(payable.title)}</strong><small>Payment · ${UI.escapeHtml(meta)}</small></span></div>`;
            }
            renderReconciliation(catalog) {
                const tracked = catalog.summary.trackedItems;
                return `
        <section class="return-panel return-reconciliation tc-card" aria-labelledby="return-reconciliation-title">
          <header class="return-panel__header">
            <div><p class="kicker">Item reconciliation</p><h3 id="return-reconciliation-title">Account for belongings</h3><p>${tracked ? `${catalog.summary.home} of ${tracked} tracked items home` : "No carried items to reconcile yet"}</p></div>
            <span class="tc-chip${tracked > 0 && catalog.summary.reconciliationPercent === 100 ? " tc-chip--accent" : ""}">${tracked ? `${catalog.summary.reconciliationPercent}%` : "Clear"}</span>
          </header>
          ${catalog.needsStatus.length ? this.renderItemGroup("Needs status update", catalog.needsStatus, "Confirm with me") : ""}
          ${catalog.home.length ? `
            <div class="return-item-group">
              <p class="return-subhead">Home</p>
              ${catalog.home.map((entry) => `<div class="return-item-row return-item-row--static"><div><strong>${UI.escapeHtml(entry.item.name)}</strong><small>${entry.tripItem.acquiredDuringTrip ? "Acquired on trip · home" : "Reconciled home"}</small></div><span class="tc-chip tc-chip--accent">Home</span></div>`).join("")}
            </div>` : ""}
          ${catalog.notCarried.length ? `
            <div class="return-item-group return-item-group--muted">
              <p class="return-subhead">Not currently carried</p>
              ${catalog.notCarried.map((entry) => `<div class="return-item-row return-item-row--static"><div><strong>${UI.escapeHtml(entry.item.name)}</strong><small>${entry.tripItem.state === "need" ? "Not packed" : "Ready, but not recorded as packed"}</small></div><span class="tc-chip">${entry.tripItem.state === "need" ? "Need" : "Ready"}</span></div>`).join("")}
            </div>` : ""}
          ${tracked === 0 && catalog.notCarried.length === 0 ? `<div class="return-empty"><p>No packing records yet.</p><span>Add items in Plan → Packing; Return will reconcile the same TripItem records.</span></div>` : ""}
        </section>`;
            }
            async setTask(container, id, completed, input) {
                input.disabled = true;
                try { await this.service.setTaskCompleted(id, completed); await this.refresh(container); }
                catch (error) { console.error("Return task update failed.", error); input.checked = !completed; input.disabled = false; }
            }
            async advanceItem(container, id, button) {
                if (button.disabled)
                    return;
                button.disabled = true;
                try {
                    await this.service.advanceItem(id);
                    await this.refresh(container);
                }
                catch (error) {
                    console.error("Return item update failed.", error);
                    button.disabled = false;
                }
            }
            async refresh(container) {
                const trip = this.trip;
                const region = container.querySelector("[data-return-region]");
                if (!trip || !region)
                    return;
                const catalog = await this.service.catalog(trip);
                region.outerHTML = this.render(catalog);
                await this.notifyTripDataChanged(container, trip.id);
            }
            contextLabel(catalog) {
                if (catalog.summary.clear)
                    return "Return clear";
                if (catalog.context.status === "upcoming")
                    return `Ends ${UI.Format.date(catalog.trip.endDate, false)}`;
                if (catalog.context.dayOffset > 0)
                    return `${catalog.context.dayOffset}d to return`;
                if (catalog.context.dayOffset === 0)
                    return "Return day";
                return `Ended ${UI.Format.date(catalog.trip.endDate, false)}`;
            }
        }
        UI.ReturnController = ReturnController;
    })(UI = TravelCompanion.UI || (TravelCompanion.UI = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var UI;
    (function (UI) {
        class RememberController extends UI.TripScopedController {
            constructor(service) {
                super();
                this.service = service;
            }
            render(catalog) {
                this.timeZone = catalog.timeZone ?? TravelCompanion.Application.Temporal.systemTimeZone();
                this.peopleOptions = catalog.peopleOptions ?? [];
                this.placeOptions = catalog.placeOptions ?? [];
                return `
        <div class="remember-workspace" data-workspace-stage="remember" data-remember-region>
          <section class="remember-intro" aria-labelledby="workspace-stage-title">
            <div>
              <p class="kicker">Record · Memory</p>
              <h2 id="workspace-stage-title">Preserve what mattered</h2>
              <p>Keep only what is worth remembering: experiences, decisions, people and places.</p>
            </div>
            <span class="tc-chip${catalog.summary.hasFinalReflection ? " tc-chip--accent" : ""}">${catalog.summary.hasFinalReflection ? "Reflected" : "Open record"}</span>
          </section>

          <section class="remember-pulse tc-card" aria-label="Memory summary">
            ${this.metric("Entries", String(catalog.summary.journalEntries), "journal, notes & decisions")}
            ${this.metric("People", String(catalog.summary.peopleMet), "encounters on this trip")}
            ${this.metric("Places", String(catalog.summary.placesVisited), "places remembered")}
            ${this.metric("Reflection", catalog.summary.hasFinalReflection ? "Saved" : "Open", catalog.summary.hasFinalReflection ? "final trip reflection" : "finish when ready")}
          </section>

          <section class="remember-journal tc-card" aria-labelledby="remember-journal-title">
            <header class="remember-panel__header">
              <div><p class="kicker">Journal & notes</p><h3 id="remember-journal-title">Record the journey</h3><p>Notes, decisions and reflections share one chronological record.</p></div>
              <span class="tc-chip">${catalog.summary.journalEntries}</span>
            </header>
            ${this.renderJournalCapture()}
            ${catalog.journalEntries.length ? `<div class="remember-journal-list" role="list">${catalog.journalEntries.map((entry) => this.renderJournalEntry(entry)).join("")}</div>` : this.empty("Nothing recorded yet.", "There is no missing-day penalty. Write only when something matters.")}
          </section>

          <div class="remember-grid">
            <section class="remember-panel tc-card" aria-labelledby="remember-people-title">
              <header class="remember-panel__header"><div><p class="kicker">People</p><h3 id="remember-people-title">People met</h3><p>Permanent contact · trip encounter.</p></div><span class="tc-chip">${catalog.summary.peopleMet}</span></header>
              ${this.renderPersonCapture()}
              ${catalog.encounters.length ? `<div class="remember-compact-list">${catalog.encounters.map((entry) => this.renderEncounter(entry)).join("")}</div>` : this.empty("No encounters yet.", "Add someone when the meeting is worth preserving.")}
            </section>

            <section class="remember-panel tc-card" aria-labelledby="remember-places-title">
              <header class="remember-panel__header"><div><p class="kicker">Places</p><h3 id="remember-places-title">Places remembered</h3><p>Permanent place · trip visit.</p></div><span class="tc-chip">${catalog.summary.placesVisited}</span></header>
              ${this.renderPlaceCapture()}
              ${catalog.places.length ? `<div class="remember-compact-list">${catalog.places.map((entry) => this.renderPlace(entry)).join("")}</div>` : this.empty("No places recorded yet.", "Keep only the places you want in the long-term story of this trip.")}
            </section>
          </div>

          <section class="remember-reflection tc-card" aria-labelledby="remember-reflection-title">
            <header class="remember-panel__header"><div><p class="kicker">Final reflection</p><h3 id="remember-reflection-title">Close the story</h3><p>An optional closing reflection for the trip.</p></div>${catalog.finalReflection ? `<span class="tc-chip tc-chip--accent">Saved</span>` : `<span class="tc-chip">Optional</span>`}</header>
            <form class="remember-reflection-form" data-remember-final-form novalidate>
              <textarea class="tc-field remember-textarea remember-textarea--reflection" name="content" maxlength="6000" placeholder="What do you want to carry forward from this trip?">${UI.escapeHtml(catalog.finalReflection?.content ?? "")}</textarea>
              <div class="remember-form-footer"><p class="form-error" data-remember-error role="alert" aria-live="assertive"></p><button class="tc-button tc-button--primary" type="submit">${catalog.finalReflection ? "Save reflection" : "Add final reflection"}</button></div>
            </form>
          </section>
          ${this.renderJournalDialog()}
          ${this.renderEncounterDialog()}
          ${this.renderPlaceDialog()}
        </div>`;
            }
            handleClick(container, target) {
                const button = target.closest("[data-remember-action]");
                if (!button)
                    return false;
                const action = button.dataset.rememberAction;
                const id = button.dataset.id;
                if (action === "edit-journal" && id)
                    void this.openJournalEditor(container, id);
                if (action === "close-journal")
                    this.dialog(container, "journal")?.close();
                if (action === "delete-journal" && id)
                    void this.deleteJournal(container, id, button);
                if (action === "edit-encounter" && id)
                    void this.openEncounterEditor(container, id);
                if (action === "close-encounter")
                    this.dialog(container, "encounter")?.close();
                if (action === "delete-encounter" && id)
                    void this.deleteEncounter(container, id, button);
                if (action === "edit-place" && id)
                    void this.openPlaceEditor(container, id);
                if (action === "close-place")
                    this.dialog(container, "place")?.close();
                if (action === "delete-place" && id)
                    void this.deletePlace(container, id, button);
                return true;
            }
            handleInput(container, target) {
                if (!(target instanceof HTMLInputElement)) return false;
                const selector = target.matches("[data-remember-person-search]") ? "[data-remember-person-select]" : target.matches("[data-remember-place-search]") ? "[data-remember-place-select]" : null;
                if (!selector) return false;
                const select = target.closest("form")?.querySelector(selector);
                if (!(select instanceof HTMLSelectElement)) return false;
                const query = target.value.trim().toLocaleLowerCase();
                [...select.options].forEach((option, index) => { if (index > 0) option.hidden = Boolean(query) && !option.textContent.toLocaleLowerCase().includes(query); });
                return true;
            }
            handleSubmit(container, form) {
                if (form.matches("[data-remember-journal-add]")) {
                    void this.saveJournalAdd(container, form);
                    return true;
                }
                if (form.matches("[data-remember-journal-edit]")) {
                    void this.saveJournalEdit(container, form);
                    return true;
                }
                if (form.matches("[data-remember-final-form]")) {
                    void this.saveFinalReflection(container, form);
                    return true;
                }
                if (form.matches("[data-remember-person-add]")) {
                    void this.saveEncounterAdd(container, form);
                    return true;
                }
                if (form.matches("[data-remember-encounter-edit]")) {
                    void this.saveEncounterEdit(container, form);
                    return true;
                }
                if (form.matches("[data-remember-place-add]")) {
                    void this.savePlaceAdd(container, form);
                    return true;
                }
                if (form.matches("[data-remember-place-edit]")) {
                    void this.savePlaceEdit(container, form);
                    return true;
                }
                return false;
            }
            metric(label, value, detail) {
                return `<div class="remember-metric tc-metric"><span>${UI.escapeHtml(label)}</span><strong>${UI.escapeHtml(value)}</strong><small>${UI.escapeHtml(detail)}</small></div>`;
            }
            renderJournalCapture() {
                return `
        <form class="remember-capture remember-capture--journal" data-remember-journal-add novalidate>
          <div class="remember-capture__main">
            <select class="tc-field" name="type" aria-label="Entry type">
              <option value="journal">Journal</option><option value="note">Note</option><option value="decision">Decision</option><option value="reflection">Reflection</option>
            </select>
            <textarea class="tc-field remember-textarea" name="content" maxlength="6000" required placeholder="Write something worth keeping…"></textarea>
            <button class="tc-button tc-button--primary" type="submit">Add</button>
          </div>
          <details class="remember-more"><summary>More</summary><div class="remember-more-grid"><label class="form-field"><span>When</span><input class="tc-field" type="datetime-local" name="occurredAtLocal" /></label><label class="form-field"><span>Important until</span><input class="tc-field" type="date" name="importantUntil" /></label><label class="form-field remember-span-2"><span><input type="checkbox" name="pinnedToToday" /> Show in Today</span><small>Leave the date blank to keep it visible until you clear this.</small></label></div></details>
          <p class="form-error" data-remember-error role="alert" aria-live="assertive"></p>
        </form>`;
            }
            renderJournalEntry(entry) {
                return `
        <article class="remember-journal-entry" role="listitem" data-object-kind="journal" data-remember-kind="journal" data-journal-type="${UI.escapeHtml(entry.type)}" data-remember-id="${UI.escapeHtml(entry.id)}">
          <div class="remember-journal-entry__meta"><span class="tc-chip">${UI.escapeHtml(this.service.journalTypeLabel(entry.type))}</span>${entry.pinnedToToday ? `<span class="tc-chip tc-chip--accent">Today${entry.importantUntil ? ` · until ${UI.escapeHtml(UI.Format.date(entry.importantUntil, false))}` : ""}</span>` : ""}<time datetime="${UI.escapeHtml(entry.occurredAt)}">${UI.escapeHtml(UI.Format.dateTime(entry.occurredAt, this.timeZone))}</time></div>
          <p>${UI.escapeHtml(entry.content).replace(/\n/g, "<br>")}</p>
          <button class="tc-button tc-button--quiet" type="button" data-remember-action="edit-journal" data-id="${UI.escapeHtml(entry.id)}">Edit</button>
        </article>`;
            }
            renderPersonCapture() {
                return `
        <form class="remember-capture" data-remember-person-add novalidate>
          <div class="remember-inline-add"><input class="tc-field" name="name" maxlength="120" placeholder="New person's name" /><button class="tc-button" type="submit">Add</button></div>
          <details class="remember-more"><summary>More</summary><div class="remember-more-grid">
            ${this.renderPersonPicker()}
            <p class="itinerary-more__hint remember-span-2">Choose a saved person to reuse that identity, or leave it on “Create new person”. Name and contact fields below are used only for a new person.</p>
            <label class="form-field"><span>Phone</span><input class="tc-field" name="phone" maxlength="80" /></label>
            <label class="form-field"><span>Email</span><input class="tc-field" type="email" name="email" maxlength="180" /></label>
            <label class="form-field"><span>Other contact</span><input class="tc-field" name="otherContact" maxlength="240" placeholder="Signal, WhatsApp, address…" /></label>
            <label class="form-field"><span>Social link</span><input class="tc-field" type="url" name="socialLink" maxlength="500" placeholder="https://…" /></label>
            <label class="form-field remember-span-2"><span>Person notes</span><textarea class="tc-field remember-textarea" name="personNotes" maxlength="1500"></textarea></label>
            <label class="form-field"><span>When met</span><input class="tc-field" type="datetime-local" name="occurredAtLocal" /></label>
            <label class="form-field"><span>Where met</span><input class="tc-field" name="place" maxlength="180" /></label>
            <label class="form-field remember-span-2"><span>Context</span><input class="tc-field" name="context" maxlength="500" placeholder="How you met / what you discussed" /></label>
            <label class="form-field remember-span-2"><span>Encounter notes</span><textarea class="tc-field remember-textarea" name="notes" maxlength="1500"></textarea></label>
            <label class="form-field remember-span-2"><span>Follow-up note</span><input class="tc-field" name="followUpNote" maxlength="500" placeholder="Context only; create a Task for an action" /><small>Keep actionable follow-ups in Tasks so there is one source of truth.</small></label>
          </div></details>
          <p class="form-error" data-remember-error role="alert" aria-live="assertive"></p>
        </form>`;
            }
            renderPersonPicker(selectedId = "") {
                const options = this.peopleOptions ?? [];
                return `<label class="form-field remember-span-2"><span>Saved person</span><input class="tc-field" type="search" data-remember-person-search autocomplete="off" placeholder="Search saved people" /><select class="tc-field" name="personId" data-remember-person-select><option value="">Create new person</option>${options.map((person) => `<option value="${UI.escapeHtml(person.id)}"${person.id === selectedId ? " selected" : ""}>${UI.escapeHtml(UI.Format.personLabel(person))}</option>`).join("")}</select></label>`;
            }
            renderEncounter(entry) {
                const meta = [entry.encounter.occurredAt ? UI.Format.dateTime(entry.encounter.occurredAt, this.timeZone) : "", entry.encounter.place, entry.encounter.context].filter(Boolean);
                const contact = [entry.person.phone, entry.person.email, entry.person.otherContact].filter(Boolean).join(" · ");
                return `<article class="remember-compact-row" data-object-kind="person" data-remember-kind="person" data-remember-id="${UI.escapeHtml(entry.encounter.id)}"><div><strong>${UI.escapeHtml(entry.person.name)}</strong>${contact ? `<small>${UI.escapeHtml(contact)}</small>` : ""}${meta.length ? `<span>${meta.map((item) => UI.escapeHtml(String(item))).join(" · ")}</span>` : ""}${entry.encounter.notes ? `<p>${UI.escapeHtml(entry.encounter.notes)}</p>` : ""}${entry.encounter.followUpNote ? `<p><strong>Follow-up note:</strong> ${UI.escapeHtml(entry.encounter.followUpNote)}</p>` : ""}</div><button class="tc-button tc-button--quiet" type="button" data-remember-action="edit-encounter" data-id="${UI.escapeHtml(entry.encounter.id)}">Edit</button></article>`;
            }
            renderPlaceCapture() {
                return `
        <form class="remember-capture" data-remember-place-add novalidate>
          <div class="remember-inline-add"><input class="tc-field" name="name" maxlength="180" placeholder="New place name" /><button class="tc-button" type="submit">Add</button></div>
          <details class="remember-more"><summary>More</summary><div class="remember-more-grid">
            ${this.renderPlacePicker()}
            <p class="itinerary-more__hint remember-span-2">Choose a saved place to reuse that identity, or leave it on “Create new place”. Duplicate place names are allowed.</p>
            <label class="form-field"><span>When</span><input class="tc-field" type="datetime-local" name="occurredAtLocal" /></label>
            <label class="form-field"><span>Context</span><input class="tc-field" name="context" maxlength="500" placeholder="Visit, meal, meeting…" /></label>
            <label class="form-field remember-span-2"><span>Notes</span><textarea class="tc-field remember-textarea" name="notes" maxlength="1500"></textarea></label>
          </div></details>
          <p class="form-error" data-remember-error role="alert" aria-live="assertive"></p>
        </form>`;
            }
            renderPlacePicker(selectedId = "") {
                const options = this.placeOptions ?? [];
                return `<label class="form-field remember-span-2"><span>Saved place</span><input class="tc-field" type="search" data-remember-place-search autocomplete="off" placeholder="Search saved places" /><select class="tc-field" name="placeId" data-remember-place-select><option value="">Create new place</option>${options.map((place) => `<option value="${UI.escapeHtml(place.id)}"${place.id === selectedId ? " selected" : ""}>${UI.escapeHtml(`${place.name} · ID ${String(place.id).slice(-6)}`)}</option>`).join("")}</select></label>`;
            }
            renderPlace(entry) {
                const meta = [entry.visit.occurredAt ? UI.Format.dateTime(entry.visit.occurredAt, this.timeZone) : "", entry.visit.context].filter(Boolean);
                return `<article class="remember-compact-row" data-object-kind="place" data-remember-kind="place" data-remember-id="${UI.escapeHtml(entry.visit.id)}"><div><strong>${UI.escapeHtml(entry.place.name)}</strong>${meta.length ? `<span>${meta.map((item) => UI.escapeHtml(String(item))).join(" · ")}</span>` : ""}${entry.visit.notes ? `<p>${UI.escapeHtml(entry.visit.notes)}</p>` : ""}</div><button class="tc-button tc-button--quiet" type="button" data-remember-action="edit-place" data-id="${UI.escapeHtml(entry.visit.id)}">Edit</button></article>`;
            }
            empty(title, detail) { return `<div class="remember-empty"><p>${UI.escapeHtml(title)}</p><span>${UI.escapeHtml(detail)}</span></div>`; }
            renderJournalDialog() {
                return `<dialog class="remember-dialog tc-dialog" data-remember-dialog="journal" aria-labelledby="remember-journal-edit-title"><form data-remember-journal-edit novalidate><header class="remember-dialog__header"><div><p class="kicker">Journal</p><h3 id="remember-journal-edit-title">Edit entry</h3></div><button class="dialog-close" type="button" data-remember-action="close-journal" aria-label="Close">×</button></header><div class="remember-dialog__body"><label class="form-field"><span>Type</span><select class="tc-field" name="type"><option value="journal">Journal</option><option value="note">Note</option><option value="decision">Decision</option><option value="reflection">Reflection</option></select></label><label class="form-field"><span>When</span><input class="tc-field" type="datetime-local" name="occurredAtLocal" /></label><label class="form-field"><span>Important until</span><input class="tc-field" type="date" name="importantUntil" /></label><label class="form-field"><span><input type="checkbox" name="pinnedToToday" /> Show in Today</span></label><label class="form-field"><span>Entry</span><textarea class="tc-field remember-textarea remember-textarea--dialog" name="content" maxlength="6000"></textarea></label><p class="form-error" data-remember-error role="alert"></p></div><footer class="remember-dialog__footer"><button class="tc-button tc-button--danger-quiet" type="button" data-remember-action="delete-journal">Delete</button><span></span><button class="tc-button" type="button" data-remember-action="close-journal">Cancel</button><button class="tc-button tc-button--primary" type="submit">Save</button></footer></form></dialog>`;
            }
            renderEncounterDialog() {
                return `<dialog class="remember-dialog tc-dialog" data-remember-dialog="encounter" aria-labelledby="remember-encounter-edit-title"><form data-remember-encounter-edit novalidate><header class="remember-dialog__header"><div><p class="kicker">Person + encounter</p><h3 id="remember-encounter-edit-title">Edit person met</h3></div><button class="dialog-close" type="button" data-remember-action="close-encounter" aria-label="Close">×</button></header><div class="remember-dialog__body remember-more-grid">${this.renderPersonPicker()}<p class="itinerary-more__hint remember-span-2">Use the saved identity, or choose “Create new person” to make a separate person even with the same name.</p><label class="form-field"><span>Name for new person</span><input class="tc-field" name="name" maxlength="120" /></label><label class="form-field"><span>Phone</span><input class="tc-field" name="phone" maxlength="80" /></label><label class="form-field"><span>Email</span><input class="tc-field" type="email" name="email" maxlength="180" /></label><label class="form-field"><span>Other contact</span><input class="tc-field" name="otherContact" maxlength="240" /></label><label class="form-field"><span>Social link</span><input class="tc-field" type="url" name="socialLink" maxlength="500" /></label><label class="form-field remember-span-2"><span>Person notes</span><textarea class="tc-field remember-textarea" name="personNotes" maxlength="1500"></textarea></label><label class="form-field"><span>When met</span><input class="tc-field" type="datetime-local" name="occurredAtLocal" /></label><label class="form-field remember-span-2"><span>Where met</span><input class="tc-field" name="place" maxlength="180" /></label><label class="form-field remember-span-2"><span>Context</span><input class="tc-field" name="context" maxlength="500" /></label><label class="form-field remember-span-2"><span>Encounter notes</span><textarea class="tc-field remember-textarea" name="notes" maxlength="1500"></textarea></label><label class="form-field remember-span-2"><span>Follow-up note</span><input class="tc-field" name="followUpNote" maxlength="500" /><small>Context only. Create a Task for an action that must be completed.</small></label><p class="form-error remember-span-2" data-remember-error role="alert"></p></div><footer class="remember-dialog__footer"><button class="tc-button tc-button--danger-quiet" type="button" data-remember-action="delete-encounter">Delete encounter</button><span></span><button class="tc-button" type="button" data-remember-action="close-encounter">Cancel</button><button class="tc-button tc-button--primary" type="submit">Save</button></footer></form></dialog>`;
            }
            renderPlaceDialog() {
                return `<dialog class="remember-dialog tc-dialog" data-remember-dialog="place" aria-labelledby="remember-place-edit-title"><form data-remember-place-edit novalidate><header class="remember-dialog__header"><div><p class="kicker">Place + visit</p><h3 id="remember-place-edit-title">Edit place remembered</h3></div><button class="dialog-close" type="button" data-remember-action="close-place" aria-label="Close">×</button></header><div class="remember-dialog__body remember-more-grid">${this.renderPlacePicker()}<p class="itinerary-more__hint remember-span-2">Use the saved identity, or choose “Create new place” to make a separate place even with the same name.</p><label class="form-field remember-span-2"><span>Name for new place</span><input class="tc-field" name="name" maxlength="180" /></label><label class="form-field"><span>When</span><input class="tc-field" type="datetime-local" name="occurredAtLocal" /></label><label class="form-field"><span>Context</span><input class="tc-field" name="context" maxlength="500" /></label><label class="form-field remember-span-2"><span>Notes</span><textarea class="tc-field remember-textarea" name="notes" maxlength="1500"></textarea></label><p class="form-error remember-span-2" data-remember-error role="alert"></p></div><footer class="remember-dialog__footer"><button class="tc-button tc-button--danger-quiet" type="button" data-remember-action="delete-place">Delete visit</button><span></span><button class="tc-button" type="button" data-remember-action="close-place">Cancel</button><button class="tc-button tc-button--primary" type="submit">Save</button></footer></form></dialog>`;
            }
            async saveJournalAdd(container, form) {
                const tripId = this.tripId;
                if (!tripId)
                    return;
                await this.runForm(container, form, async (data) => this.service.createJournalEntry(tripId, this.journalInput(data)), (entry) => ({ selector: `[data-remember-id="${entry.id}"]`, kind: "enter" }));
            }
            async saveJournalEdit(container, form) {
                const id = form.dataset.id;
                if (!id)
                    return;
                await this.runForm(container, form, async (data) => { await this.service.updateJournalEntry(id, this.journalInput(data)); this.dialog(container, "journal")?.close(); }, () => ({ selector: `[data-remember-id="${id}"]`, kind: "state" }));
            }
            async saveFinalReflection(container, form) {
                const tripId = this.tripId;
                if (!tripId)
                    return;
                await this.runForm(container, form, async (data) => { await this.service.saveFinalReflection(tripId, String(data.get("content") ?? "")); });
            }
            async saveEncounterAdd(container, form) {
                const tripId = this.tripId;
                if (!tripId)
                    return;
                await this.runForm(container, form, async (data) => this.service.createEncounter(tripId, this.encounterInput(data)), (entry) => ({ selector: `[data-remember-id="${entry.id}"]`, kind: "enter" }));
            }
            async saveEncounterEdit(container, form) {
                const id = form.dataset.id;
                if (!id)
                    return;
                await this.runForm(container, form, async (data) => { await this.service.updateEncounter(id, this.encounterInput(data)); this.dialog(container, "encounter")?.close(); }, () => ({ selector: `[data-remember-id="${id}"]`, kind: "state" }));
            }
            async savePlaceAdd(container, form) {
                const tripId = this.tripId;
                if (!tripId)
                    return;
                await this.runForm(container, form, async (data) => this.service.createPlaceVisit(tripId, this.placeInput(data)), (entry) => ({ selector: `[data-remember-id="${entry.id}"]`, kind: "enter" }));
            }
            async savePlaceEdit(container, form) {
                const id = form.dataset.id;
                if (!id)
                    return;
                await this.runForm(container, form, async (data) => { await this.service.updatePlaceVisit(id, this.placeInput(data)); this.dialog(container, "place")?.close(); }, () => ({ selector: `[data-remember-id="${id}"]`, kind: "state" }));
            }
            async runForm(container, form, operation, feedbackFactory) {
                const button = form.querySelector('button[type="submit"]');
                if (button?.disabled)
                    return;
                if (button)
                    button.disabled = true;
                this.setError(form, "");
                try {
                    const result = await operation(new FormData(form));
                    await this.refresh(container, feedbackFactory?.(result));
                }
                catch (error) {
                    const message = error instanceof TravelCompanion.Application.RememberValidationError ? error.message : "This memory could not be saved.";
                    if (!(error instanceof TravelCompanion.Application.RememberValidationError))
                        console.error("Remember save failed.", error);
                    this.setError(form, message);
                }
                finally {
                    if (button)
                        button.disabled = false;
                }
            }
            journalInput(data) {
                return { type: String(data.get("type") ?? "journal"), content: String(data.get("content") ?? ""), occurredAtLocal: String(data.get("occurredAtLocal") ?? ""), pinnedToToday: data.has("pinnedToToday"), importantUntil: String(data.get("importantUntil") ?? "") };
            }
            encounterInput(data) {
                return { personId: String(data.get("personId") ?? ""), name: String(data.get("name") ?? ""), phone: String(data.get("phone") ?? ""), email: String(data.get("email") ?? ""), otherContact: String(data.get("otherContact") ?? ""), socialLink: String(data.get("socialLink") ?? ""), personNotes: String(data.get("personNotes") ?? ""), occurredAtLocal: String(data.get("occurredAtLocal") ?? ""), place: String(data.get("place") ?? ""), context: String(data.get("context") ?? ""), notes: String(data.get("notes") ?? ""), followUpNote: String(data.get("followUpNote") ?? "") };
            }
            placeInput(data) {
                return { placeId: String(data.get("placeId") ?? ""), name: String(data.get("name") ?? ""), occurredAtLocal: String(data.get("occurredAtLocal") ?? ""), context: String(data.get("context") ?? ""), notes: String(data.get("notes") ?? "") };
            }
            async openJournalEditor(container, id) {
                const entry = await this.service.journalEntry(id);
                const dialog = this.dialog(container, "journal");
                const form = dialog?.querySelector("[data-remember-journal-edit]");
                if (!entry || !dialog || !form)
                    return;
                form.dataset.id = id;
                this.value(form, "type", entry.type);
                this.value(form, "content", entry.content);
                this.value(form, "occurredAtLocal", UI.Format.localDateTimeInput(entry.occurredAt, this.timeZone));
                this.value(form, "importantUntil", entry.importantUntil ?? "");
                const pinned = form.elements.namedItem("pinnedToToday");
                if (pinned instanceof HTMLInputElement)
                    pinned.checked = Boolean(entry.pinnedToToday);
                const del = form.querySelector('[data-remember-action="delete-journal"]');
                if (del)
                    del.dataset.id = id;
                this.setError(form, "");
                UI.Accessibility.openDialog(dialog);
            }
            async openEncounterEditor(container, id) {
                const [encounter, person] = await Promise.all([this.service.encounterEntry(id), this.service.personForEncounter(id)]);
                const dialog = this.dialog(container, "encounter");
                const form = dialog?.querySelector("[data-remember-encounter-edit]");
                if (!encounter || !person || !dialog || !form)
                    return;
                form.dataset.id = id;
                this.value(form, "personId", person.id);
                this.value(form, "name", person.name);
                this.value(form, "phone", person.phone ?? "");
                this.value(form, "email", person.email ?? "");
                this.value(form, "otherContact", person.otherContact ?? "");
                this.value(form, "socialLink", person.socialLink ?? "");
                this.value(form, "personNotes", person.notes ?? "");
                this.value(form, "occurredAtLocal", UI.Format.localDateTimeInput(encounter.occurredAt, this.timeZone));
                this.value(form, "place", encounter.place ?? "");
                this.value(form, "context", encounter.context ?? "");
                this.value(form, "notes", encounter.notes ?? "");
                this.value(form, "followUpNote", encounter.followUpNote ?? "");
                const del = form.querySelector('[data-remember-action="delete-encounter"]');
                if (del)
                    del.dataset.id = id;
                this.setError(form, "");
                UI.Accessibility.openDialog(dialog);
            }
            async openPlaceEditor(container, id) {
                const [visit, place] = await Promise.all([this.service.placeVisit(id), this.service.placeForVisit(id)]);
                const dialog = this.dialog(container, "place");
                const form = dialog?.querySelector("[data-remember-place-edit]");
                if (!visit || !place || !dialog || !form)
                    return;
                form.dataset.id = id;
                this.value(form, "placeId", place.id);
                this.value(form, "name", place.name);
                this.value(form, "occurredAtLocal", UI.Format.localDateTimeInput(visit.occurredAt, this.timeZone));
                this.value(form, "context", visit.context ?? "");
                this.value(form, "notes", visit.notes ?? "");
                const del = form.querySelector('[data-remember-action="delete-place"]');
                if (del)
                    del.dataset.id = id;
                this.setError(form, "");
                UI.Accessibility.openDialog(dialog);
            }
            async deleteJournal(container, id, button) { await this.runDelete(container, button, () => this.service.deleteJournalEntry(id), "Journal deletion failed.", `[data-remember-id="${id}"]`, "Journal entry deleted."); }
            async deleteEncounter(container, id, button) { await this.runDelete(container, button, () => this.service.deleteEncounter(id), "Encounter deletion failed.", `[data-remember-id="${id}"]`, "Encounter deleted."); }
            async deletePlace(container, id, button) { await this.runDelete(container, button, () => this.service.deletePlaceVisit(id), "Place visit deletion failed.", `[data-remember-id="${id}"]`, "Place visit deleted."); }
            async runDelete(container, button, operation, label, selector, announcement = "Record deleted.") {
                if (button.disabled)
                    return;
                button.disabled = true;
                const row = selector ? container.querySelector(selector) : null;
                try {
                    await UI.Feedback.leave(row);
                    await operation();
                    await this.refresh(container);
                    UI.Accessibility.announce(announcement);
                }
                catch (error) {
                    row?.classList.remove("is-leaving");
                    console.error(label, error);
                    button.disabled = false;
                }
            }
            async refresh(container, feedback) {
                const tripId = this.tripId;
                const region = container.querySelector("[data-remember-region]");
                if (!tripId || !region)
                    return;
                region.outerHTML = this.render(await this.service.catalog(tripId));
                UI.Feedback.reveal(container.querySelector("[data-remember-region]"), feedback);
            }
            dialog(container, kind) { return container.querySelector(`[data-remember-dialog="${kind}"]`); }
            setError(form, message) { const el = form.querySelector("[data-remember-error]"); if (el)
                el.textContent = message; }
            value(form, name, value) { const field = form.elements.namedItem(name); if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement || field instanceof HTMLSelectElement)
                field.value = value; }
        }
        UI.RememberController = RememberController;
    })(UI = TravelCompanion.UI || (TravelCompanion.UI = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var UI;
    (function (UI) {
        const FILTERS = [
            { id: "all", label: "All" },
            { id: "active", label: "Active" },
            { id: "upcoming", label: "Upcoming" },
            { id: "extended", label: "Extended stays" },
            { id: "past", label: "Past" }
        ];
        class TripManagementController {
            constructor(trips) { this.trips = trips; }
            renderDialogs() { return `${this.renderEditorDialog()}${this.renderDeleteDialog()}`; }
            handleClick(container, target, callbacks = {}) {
                const actionButton = target.closest("[data-trip-action]");
                if (!actionButton) return false;
                const action = actionButton.dataset.tripAction;
                const tripId = actionButton.dataset.tripId;
                if (action === "new") this.openEditor(container);
                else if (action === "edit" && tripId) void this.openEditorForId(container, tripId);
                else if (action === "delete" && tripId) void this.openDeleteForId(container, tripId);
                else if (action === "delete-from-editor" && tripId) { this.editorDialog(container)?.close(); void this.openDeleteForId(container, tripId); }
                else if (action === "cancel-editor") this.editorDialog(container)?.close();
                else if (action === "cancel-delete") this.deleteDialog(container)?.close();
                else if (action === "confirm-delete" && tripId) void this.confirmDelete(container, tripId, actionButton, callbacks.onDeleted);
                else return false;
                return true;
            }
            handleChange(container, target) {
                if (!(target instanceof HTMLInputElement) || target.name !== "startDate") return false;
                const end = container.querySelector('input[name="endDate"]');
                if (end) end.min = target.value;
                return true;
            }
            handleSubmit(container, form, onSaved) {
                if (!form.matches("[data-trip-form]")) return false;
                void this.saveTrip(container, form, onSaved);
                return true;
            }
            renderEditorDialog() {
                return `
        <dialog class="trip-dialog tc-dialog" data-trip-editor aria-labelledby="trip-editor-title">
          <form class="trip-form" data-trip-form novalidate>
            <header class="trip-dialog__header">
              <div>
                <p class="kicker" data-trip-editor-kicker>New trip</p>
                <h2 id="trip-editor-title" data-trip-editor-title>Create a trip</h2>
              </div>
              <button class="dialog-close" type="button" data-trip-action="cancel-editor" aria-label="Close">×</button>
            </header>

            <div class="trip-form__body">
              <label class="form-field">
                <span>Trip name</span>
                <input class="tc-field" type="text" name="name" maxlength="120" autocomplete="off" required placeholder="e.g. Jaipur" />
              </label>

              <fieldset class="form-field form-field--fieldset">
                <legend>Trip type</legend>
                <div class="kind-segment" role="radiogroup" aria-label="Trip type">
                  <label><input type="radio" name="kind" value="short" checked /><span>Short trip<small>Days to a few weeks</small></span></label>
                  <label><input type="radio" name="kind" value="extended" /><span>Extended stay<small>Weeks to months</small></span></label>
                </div>
              </fieldset>

              <div class="date-fields">
                <label class="form-field">
                  <span>Start</span>
                  <input class="tc-field" type="date" name="startDate" required />
                </label>
                <label class="form-field">
                  <span>End</span>
                  <input class="tc-field" type="date" name="endDate" required />
                </label>
              </div>
              <label class="form-field">
                <span>Time zone</span>
                <input class="tc-field" type="text" name="timeZone" maxlength="64" autocomplete="off" list="trip-time-zone-options" required />
                <small>Used for itinerary times, task deadlines and trip memories.</small>
              </label>
              <datalist id="trip-time-zone-options">${UI.Format.timeZoneOptions()}</datalist>

              <p class="form-error" data-trip-form-error role="alert" aria-live="assertive"></p>
            </div>

            <footer class="trip-dialog__footer">
              <button class="tc-button tc-button--danger-quiet trip-form__delete" type="button" data-trip-action="delete-from-editor" data-trip-delete-from-editor hidden>Delete trip</button>
              <span class="trip-dialog__footer-spacer" aria-hidden="true"></span>
              <button class="tc-button" type="button" data-trip-action="cancel-editor">Cancel</button>
              <button class="tc-button tc-button--primary" type="submit" data-trip-save>Save trip</button>
            </footer>
          </form>
        </dialog>`;
            }
            renderDeleteDialog() {
                return `
        <dialog class="delete-dialog tc-dialog" data-trip-delete-dialog aria-labelledby="delete-trip-title">
          <div class="delete-dialog__body">
            <p class="kicker">Delete trip</p>
            <h2 id="delete-trip-title">Remove this trip?</h2>
            <p><strong data-delete-trip-name></strong> will be permanently removed from this browser. Past trips normally remain in the Past view as your archive, so deletion is only for records you no longer want.</p>
          </div>
          <div class="delete-dialog__footer">
            <button class="tc-button" type="button" data-trip-action="cancel-delete">Cancel</button>
            <button class="tc-button tc-button--danger" type="button" data-trip-action="confirm-delete">Delete trip</button>
          </div>
        </dialog>`;
            }
            async openEditorForId(container, tripId) {
                const trip = await this.trips.get(tripId);
                if (trip)
                    this.openEditor(container, trip);
            }
            openEditor(container, trip) {
                const dialog = this.editorDialog(container);
                const form = dialog?.querySelector("[data-trip-form]");
                if (!dialog || !form)
                    return;
                form.reset();
                form.dataset.tripId = trip?.id ?? "";
                this.setFormError(form, "");
                const title = form.querySelector("[data-trip-editor-title]");
                const kicker = form.querySelector("[data-trip-editor-kicker]");
                const save = form.querySelector("[data-trip-save]");
                const deleteAction = form.querySelector("[data-trip-delete-from-editor]");
                if (title)
                    title.textContent = trip ? "Edit trip" : "Create a trip";
                if (kicker)
                    kicker.textContent = trip ? "Trip details" : "New trip";
                if (save)
                    save.textContent = trip ? "Save changes" : "Save trip";
                if (deleteAction) {
                    deleteAction.hidden = !trip;
                    deleteAction.dataset.tripId = trip?.id ?? "";
                }
                const name = form.elements.namedItem("name");
                const start = form.elements.namedItem("startDate");
                const end = form.elements.namedItem("endDate");
                const kind = form.elements.namedItem("kind");
                const timeZone = form.elements.namedItem("timeZone");
                const defaultTimeZone = TravelCompanion.Application.Temporal.systemTimeZone();
                const today = TravelCompanion.Application.Temporal.dateInTimeZone(new Date(), trip?.timeZone ?? defaultTimeZone);
                if (name)
                    name.value = trip?.name ?? "";
                if (start)
                    start.value = trip?.startDate ?? today;
                if (end) {
                    end.value = trip?.endDate ?? today;
                    end.min = start?.value ?? today;
                }
                if (kind)
                    kind.value = trip?.kind ?? "short";
                if (timeZone)
                    timeZone.value = trip?.timeZone ?? defaultTimeZone;
                UI.Accessibility.openDialog(dialog);
                window.setTimeout(() => name?.focus(), 0);
            }
            async saveTrip(container, form, onSaved) {
                const save = form.querySelector("[data-trip-save]");
                if (save?.disabled) return;
                if (save) save.disabled = true;
                this.setFormError(form, "");
                try {
                    const data = new FormData(form);
                    const input = {
                        name: String(data.get("name") ?? ""),
                        kind: String(data.get("kind") ?? "short"),
                        startDate: String(data.get("startDate") ?? ""),
                        endDate: String(data.get("endDate") ?? ""),
                        timeZone: String(data.get("timeZone") ?? "")
                    };
                    const tripId = form.dataset.tripId;
                    const saved = tripId ? await this.trips.update(tripId, input) : await this.trips.create(input);
                    this.editorDialog(container)?.close();
                    await onSaved?.(saved);
                }
                catch (error) {
                    const message = error instanceof TravelCompanion.Application.TripValidationError ? error.message : "The trip could not be saved. Please try again.";
                    if (!(error instanceof TravelCompanion.Application.TripValidationError)) console.error("Trip save failed.", error);
                    this.setFormError(form, message);
                }
                finally { if (save) save.disabled = false; }
            }
            async openDeleteForId(container, tripId) {
                const trip = await this.trips.get(tripId);
                const dialog = this.deleteDialog(container);
                if (!trip || !dialog)
                    return;
                const name = dialog.querySelector("[data-delete-trip-name]");
                const confirm = dialog.querySelector('[data-trip-action="confirm-delete"]');
                if (name)
                    name.textContent = trip.name;
                if (confirm)
                    confirm.dataset.tripId = trip.id;
                UI.Accessibility.openDialog(dialog);
            }
            async confirmDelete(container, tripId, button, onDeleted) {
                if (button.disabled) return;
                button.disabled = true;
                try {
                    await this.trips.delete(tripId);
                    this.deleteDialog(container)?.close();
                    await onDeleted?.(tripId);
                    UI.Accessibility.announce("Trip deleted.");
                }
                catch (error) {
                    console.error("Trip deletion failed.", error);
                    button.disabled = false;
                }
            }
            setFormError(form, message) {
                const error = form.querySelector("[data-trip-form-error]");
                if (error)
                    error.textContent = message;
            }
            editorDialog(container) {
                return container.querySelector("[data-trip-editor]");
            }
            deleteDialog(container) {
                return container.querySelector("[data-trip-delete-dialog]");
            }
        }
        class TripsListScreen {
            constructor(trips, router, management) {
                this.trips = trips;
                this.router = router;
                this.management = management;
                this.activeFilter = "all";
            }
            async mount(container) {
                const expectedHash = this.router.routeFor("trips").hash;
                container.innerHTML = this.renderLoading("Trips");
                try {
                    const { items, counts } = await this.trips.catalog(this.activeFilter);
                    if (window.location.hash !== expectedHash) return;
                    container.innerHTML = this.renderTripLibrary(items, counts);
                    this.bind(container);
                }
                catch (error) {
                    console.error("Trips could not be loaded.", error);
                    if (window.location.hash === expectedHash) container.innerHTML = this.renderLoadError();
                }
            }
            bind(container) {
                container.onclick = (event) => {
                    const target = event.target;
                    if (!(target instanceof Element)) return;
                    const filterButton = target.closest("[data-trip-filter]");
                    if (filterButton) {
                        const filter = filterButton.dataset.tripFilter;
                        if (filter && FILTERS.some((item) => item.id === filter)) { this.activeFilter = filter; void this.mount(container); }
                        return;
                    }
                    const actionButton = target.closest("[data-trip-action]");
                    if (actionButton?.dataset.tripAction === "clear-filter") { this.activeFilter = "all"; void this.mount(container); return; }
                    this.management.handleClick(container, target, { onSaved: async () => this.mount(container), onDeleted: async () => this.mount(container) });
                };
                container.onchange = (event) => { this.management.handleChange(container, event.target); };
                container.onsubmit = (event) => {
                    const form = event.target;
                    if (!(form instanceof HTMLFormElement)) return;
                    if (this.management.handleSubmit(container, form, async () => this.mount(container))) event.preventDefault();
                };
            }
            renderTripLibrary(items, counts) {
                const filter = FILTERS.find((item) => item.id === this.activeFilter) ?? FILTERS[0];
                const count = counts[this.activeFilter];
                const countLabel = `${count} ${count === 1 ? "trip" : "trips"}`;
                return `
        <div class="screen trips-screen" data-screen="trips">
          <header class="screen-header screen-header--action">
            <div class="screen-header__copy">
              <p class="eyebrow">Travel library</p>
              <h1>Trips</h1>
              <p>Current, upcoming, extended and past travel.</p>
            </div>
            <button class="tc-button tc-button--primary screen-header__action" type="button" data-trip-action="new">+ New trip</button>
          </header>

          <section class="trip-library" aria-labelledby="trip-library-title">
            <div class="trip-library__topline">
              <div>
                <h2 id="trip-library-title" class="visually-hidden">Trip library</h2>
                <p class="trip-library__count" aria-live="polite">${UI.escapeHtml(filter?.label ?? "All")} · ${countLabel}</p>
              </div>
              <span class="status-chip tc-chip" data-db-status="ready" role="status" aria-live="polite">Local data</span>
            </div>
            <div class="trip-filters" role="group" aria-label="Filter trips">
              ${FILTERS.map((item) => this.renderFilter(item.id, item.label, counts[item.id])).join("")}
            </div>
            ${items.length > 0 ? this.renderTripList(items) : this.renderEmptyFilter(this.activeFilter)}
          </section>
          ${this.management.renderDialogs()}
        </div>`;
            }
            renderFilter(id, label, count) {
                const selected = id === this.activeFilter;
                return `<button class="trip-filter${selected ? " is-active" : ""}" type="button" data-trip-filter="${id}" aria-pressed="${selected}"><span>${label}</span><span class="trip-filter__count">${count}</span></button>`;
            }
            renderTripList(items) {
                return `<div class="trip-list trip-gallery" role="list">${items.map((trip) => this.renderTripRow(trip)).join("")}</div>`;
            }
            renderTripRow(trip) {
                const status = this.trips.classify(trip);
                const name = UI.escapeHtml(trip.name);
                const statusLabel = UI.Format.tripStatus(status);
                const kindLabel = UI.Format.tripKind(trip.kind);
                return `
        <article class="trip-row" role="listitem" data-trip-id="${UI.escapeHtml(trip.id)}">
          <a class="trip-row__link" href="${this.router.tripWorkspaceHash(trip.id, "plan")}" aria-label="Open ${name}">
            <div class="trip-row__content">
              <div class="trip-row__meta">
                <span class="trip-status trip-status--${status}">${statusLabel}</span>
                <span aria-hidden="true">·</span>
                <span>${kindLabel}</span>
              </div>
              <h3>${name}</h3>
              <p>${UI.Format.dateRange(trip.startDate, trip.endDate)}</p>
            </div>
            <span class="trip-row__arrow" aria-hidden="true">→</span>
          </a>
          <button class="trip-row__edit" type="button" data-trip-action="edit" data-trip-id="${UI.escapeHtml(trip.id)}" aria-label="Edit ${name}">Edit</button>
        </article>`;
            }
            renderEmptyFilter(filter) {
                if (filter === "all") {
                    return `
          <section class="trip-empty tc-card tc-empty-state">
            <p class="empty-state__label">No trips yet</p>
            <p>Create your first trip or extended stay. Dates will automatically place it in Active, Upcoming or Past.</p>
            <button class="tc-button tc-button--primary" type="button" data-trip-action="new">+ New trip</button>
          </section>`;
                }
                const copy = {
                    active: "No active trips right now.",
                    upcoming: "No upcoming trips yet.",
                    extended: "No extended stays yet.",
                    past: "No past trips yet. Completed trips will remain here as your travel archive."
                };
                return `
        <section class="trip-empty tc-card tc-empty-state">
          <p class="empty-state__label">Nothing here</p>
          <p>${copy[filter]}</p>
          <button class="tc-button" type="button" data-trip-action="clear-filter">Show all trips</button>
        </section>`;
            }
            renderLoading(label) { return `<div class="screen" data-screen="loading"><div class="loading-state" role="status" aria-live="polite">Loading ${UI.escapeHtml(label.toLowerCase())}…</div></div>`; }
            renderLoadError() { return `<div class="screen" data-screen="error"><section class="empty-state tc-card tc-empty-state"><p class="empty-state__label">Local data is unavailable</p><p>Ayana could not read its trip records in this browser.</p></section></div>`; }
        }
        const lifecycleSections = () => TravelCompanion.Application.RouteVocabulary.lifecycle.map((id) => ({ id, ...UI.RoutePresentation.trip[id] }));
        class TripWorkspaceScreen {
            constructor(trips, preparation, tasks, packing, itinerary, goalsHabits, travel, returns, remember, money, readModels, router, management) {
                this.trips = trips;
                this.readModels = readModels;
                this.router = router;
                this.management = management;
                this.currentTripId = null;
                this.currentWorkspaceRoute = null;
                this.currentMoneyRoute = null;
                this.workspaceTransitionSequence = 0;
                this.derivedRefreshSequence = 0;
                this.planUI = new UI.PlanController(preparation, tasks, packing, itinerary, goalsHabits);
                this.travelUI = new UI.TravelController(travel, router);
                this.returnUI = new UI.ReturnController(returns, router);
                this.rememberUI = new UI.RememberController(remember);
                this.moneyUI = new UI.MoneyController(money);
                const refreshDerived = async (container, tripId) => this.refreshDerivedWorkspace(container, tripId);
                this.planUI.setTripDataChangedHandler(refreshDerived);
                this.travelUI.setTripDataChangedHandler(refreshDerived);
                this.returnUI.setTripDataChangedHandler(refreshDerived);
                this.rememberUI.setTripDataChangedHandler(refreshDerived);
                this.moneyUI.setTripDataChangedHandler(refreshDerived);
            }
            async mountWorkspace(container, route) {
                const existing = container.querySelector('[data-screen="trip"][data-trip-detail]');
                const existingTripId = existing instanceof HTMLElement ? existing.dataset.tripDetail : null;
                if (existingTripId === route.tripId && this.currentWorkspaceRoute?.tripId === route.tripId && this.currentWorkspaceRoute.lifecycle !== route.lifecycle) {
                    await this.transitionWorkspaceLifecycle(container, route);
                    return;
                }
                this.currentTripId = route.tripId;
                this.currentWorkspaceRoute = route;
                this.currentMoneyRoute = null;
                this.moneyUI.useTrip(null);
                this.planUI.useTrip(route.lifecycle === "plan" ? route.tripId : null);
                const expectedHash = route.hash;
                container.innerHTML = this.renderLoading("Trip workspace");
                try {
                    const trip = await this.trips.get(route.tripId);
                    if (window.location.hash !== expectedHash)
                        return;
                    if (!trip) {
                        container.innerHTML = this.renderMissingTrip();
                        return;
                    }
                    this.travelUI.useTrip(route.lifecycle === "travel" ? trip : null);
                    this.returnUI.useTrip(route.lifecycle === "return" ? trip : null);
                    this.rememberUI.useTrip(route.lifecycle === "remember" ? trip.id : null);
                    const { plan, travel, returns, remember, tripStatus, money } = await this.readModels.workspace(trip, route.lifecycle);
                    if (window.location.hash !== expectedHash)
                        return;
                    container.innerHTML = this.renderTripWorkspace(trip, route.lifecycle, plan, travel, returns, remember, tripStatus, money);
                    this.bind(container);
                    document.title = `${trip.name} · ${this.lifecycleLabel(route.lifecycle)} · Ayana`;
                }
                catch (error) {
                    console.error("Trip workspace could not be loaded.", error);
                    if (window.location.hash === expectedHash)
                        container.innerHTML = this.renderLoadError();
                }
            }
            async transitionWorkspaceLifecycle(container, route) {
                const transition = ++this.workspaceTransitionSequence;
                const expectedHash = route.hash;
                const screen = container.querySelector('[data-screen="trip"][data-trip-detail]');
                const stage = screen?.querySelector("[data-trip-stage]");
                if (!(screen instanceof HTMLElement) || !(stage instanceof HTMLElement) || screen.dataset.tripDetail !== route.tripId) {
                    this.currentWorkspaceRoute = null;
                    await this.mountWorkspace(container, route);
                    return;
                }
                this.currentWorkspaceRoute = route;
                const scrollX = window.scrollX;
                const scrollY = window.scrollY;
                UI.Accessibility.setBusy(stage, true);
                try {
                    const trip = await this.trips.get(route.tripId);
                    if (!trip || window.location.hash !== expectedHash || transition !== this.workspaceTransitionSequence)
                        return;
                    this.currentTripId = route.tripId;
                    this.currentMoneyRoute = null;
                    this.moneyUI.useTrip(null);
                    this.planUI.useTrip(route.lifecycle === "plan" ? route.tripId : null);
                    this.travelUI.useTrip(route.lifecycle === "travel" ? trip : null);
                    this.returnUI.useTrip(route.lifecycle === "return" ? trip : null);
                    this.rememberUI.useTrip(route.lifecycle === "remember" ? trip.id : null);
                    const workspace = await this.readModels.workspace(trip, route.lifecycle);
                    const content = route.lifecycle === "plan" && workspace.plan
                        ? this.planUI.render(workspace.plan, trip.kind)
                        : route.lifecycle === "travel" && workspace.travel
                            ? this.travelUI.render(workspace.travel)
                            : route.lifecycle === "return" && workspace.returns
                                ? this.returnUI.render(workspace.returns)
                                : route.lifecycle === "remember" && workspace.remember
                                    ? this.rememberUI.render(workspace.remember)
                                    : this.renderLifecycleSection(lifecycleSections().find((item) => item.id === route.lifecycle) ?? lifecycleSections()[0]);
                    if (window.location.hash !== expectedHash || transition !== this.workspaceTransitionSequence)
                        return;
                    const section = lifecycleSections().find((item) => item.id === route.lifecycle) ?? lifecycleSections()[0];
                    screen.dataset.tripLifecycle = route.lifecycle;
                    const journeyContext = screen.querySelector(".journey-frame__label small");
                    if (journeyContext)
                        journeyContext.textContent = section.eyebrow;
                    screen.querySelectorAll("[data-lifecycle-link]").forEach((link) => {
                        const active = link.dataset.lifecycleLink === route.lifecycle;
                        link.classList.toggle("is-active", active);
                        if (active)
                            link.setAttribute("aria-current", "page");
                        else
                            link.removeAttribute("aria-current");
                    });
                    stage.innerHTML = content;
                    this.replaceDerivedWorkspace(screen, trip, workspace.tripStatus, workspace.money);
                    UI.Accessibility.setBusy(stage, false);
                    stage.classList.remove("is-journey-entering");
                    this.currentWorkspaceRoute = route;
                    document.title = `${trip.name} · ${this.lifecycleLabel(route.lifecycle)} · Ayana`;
                    requestAnimationFrame(() => {
                        if (window.location.hash !== expectedHash || transition !== this.workspaceTransitionSequence)
                            return;
                        stage.classList.add("is-journey-entering");
                        window.scrollTo({ left: scrollX, top: scrollY, behavior: "instant" });
                        window.setTimeout(() => stage.classList.remove("is-journey-entering"), 220);
                    });
                }
                catch (error) {
                    UI.Accessibility.setBusy(stage, false);
                    console.error("Trip lifecycle transition failed.", error);
                    if (window.location.hash === expectedHash && transition === this.workspaceTransitionSequence) {
                        this.currentWorkspaceRoute = null;
                        await this.mountWorkspace(container, route);
                        requestAnimationFrame(() => window.scrollTo({ left: scrollX, top: scrollY, behavior: "instant" }));
                    }
                }
            }
            async refreshDerivedWorkspace(container, tripId) {
                if (this.currentTripId !== tripId)
                    return;
                const screen = container.querySelector("[data-trip-detail]");
                if (!(screen instanceof HTMLElement) || screen.dataset.tripDetail !== tripId)
                    return;
                const sequence = ++this.derivedRefreshSequence;
                const trip = await this.trips.get(tripId);
                if (!trip || sequence !== this.derivedRefreshSequence || this.currentTripId !== tripId || !screen.isConnected)
                    return;
                const { tripStatus, money } = await this.readModels.moneyWorkspace(trip);
                if (sequence !== this.derivedRefreshSequence || this.currentTripId !== tripId || !screen.isConnected)
                    return;
                this.replaceDerivedWorkspace(screen, trip, tripStatus, money);
            }
            replaceDerivedWorkspace(screen, trip, tripStatus, money) {
                const currentHeader = screen.querySelector("[data-trip-summary-header]");
                const currentInstruments = screen.querySelector("[data-trip-instruments]");
                if (currentHeader) {
                    const wrapper = document.createElement("div");
                    wrapper.innerHTML = this.renderTripHeader(trip, tripStatus);
                    const next = wrapper.firstElementChild;
                    if (next) currentHeader.replaceWith(next);
                }
                if (currentInstruments) {
                    const wrapper = document.createElement("div");
                    wrapper.innerHTML = this.renderTripInstruments(trip, tripStatus, money, Boolean(this.currentMoneyRoute));
                    const next = wrapper.firstElementChild;
                    if (next) currentInstruments.replaceWith(next);
                }
            }
            async mountMoney(container, route) {
                this.currentTripId = route.tripId;
                this.currentWorkspaceRoute = null;
                this.currentMoneyRoute = route;
                this.planUI.useTrip(null);
                this.travelUI.useTrip(null);
                this.returnUI.useTrip(null);
                this.rememberUI.useTrip(null);
                this.moneyUI.useTrip(route.tripId);
                const expectedHash = route.hash;
                container.innerHTML = this.renderLoading("Money");
                try {
                    const trip = await this.trips.get(route.tripId);
                    if (!trip) {
                        if (window.location.hash === expectedHash)
                            container.innerHTML = this.renderMissingTrip();
                        return;
                    }
                    this.moneyUI.useTrip(trip.id, trip.timeZone ?? TravelCompanion.Application.Temporal.systemTimeZone());
                    const { money, tripStatus } = await this.readModels.moneyWorkspace(trip);
                    if (window.location.hash !== expectedHash)
                        return;
                    container.innerHTML = this.renderMoneyWorkspace(trip, money, tripStatus);
                    this.bind(container);
                    document.title = `${trip.name} · ${UI.RoutePresentation.trip.money.label} · Ayana`;
                }
                catch (error) {
                    console.error("Money workspace could not be loaded.", error);
                    if (window.location.hash === expectedHash)
                        container.innerHTML = this.renderLoadError();
                }
            }
            bind(container) {
                container.onclick = (event) => {
                    const target = event.target;
                    if (!(target instanceof Element)) return;
                    if (this.planUI.handleClick(container, target)) return;
                    if (this.travelUI.handleClick(container, target)) return;
                    if (this.returnUI.handleClick(container, target)) return;
                    if (this.rememberUI.handleClick(container, target)) return;
                    if (this.moneyUI.handleClick(container, target)) return;
                    this.management.handleClick(container, target, { onSaved: async (saved) => this.remountAfterSave(container, saved), onDeleted: async () => { window.location.hash = this.router.routeFor("trips").hash; } });
                };
                container.oninput = (event) => {
                    const target = event.target;
                    if (!(target instanceof Element)) return;
                    this.rememberUI.handleInput?.(container, target);
                };
                container.onchange = (event) => {
                    const target = event.target;
                    if (!(target instanceof HTMLInputElement)) return;
                    if (this.planUI.handleChange(container, target)) return;
                    if (this.travelUI.handleChange(container, target)) return;
                    if (this.returnUI.handleChange(container, target)) return;
                    this.management.handleChange(container, target);
                };
                container.onsubmit = (event) => {
                    const form = event.target;
                    if (!(form instanceof HTMLFormElement)) return;
                    if (this.planUI.handleSubmit(container, form)) { event.preventDefault(); return; }
                    if (this.rememberUI.handleSubmit(container, form)) { event.preventDefault(); return; }
                    if (this.moneyUI.handleSubmit(container, form)) { event.preventDefault(); return; }
                    if (this.management.handleSubmit(container, form, async (saved) => this.remountAfterSave(container, saved))) event.preventDefault();
                };
            }
            async remountAfterSave(container, saved) {
                if (this.currentWorkspaceRoute) {
                    const route = { ...this.currentWorkspaceRoute, tripId: saved.id, hash: window.location.hash };
                    await this.mountWorkspace(container, route);
                }
                else if (this.currentMoneyRoute) {
                    const route = { ...this.currentMoneyRoute, tripId: saved.id, hash: this.router.tripMoneyHash(saved.id) };
                    await this.mountMoney(container, route);
                }
            }
            renderTripWorkspace(trip, lifecycle, plan, travel, returns, remember, tripStatus, money) {
                const id = UI.escapeHtml(trip.id);
                const section = lifecycleSections().find((item) => item.id === lifecycle) ?? lifecycleSections()[0];
                return `
        <div class="screen trip-detail trip-workspace" data-screen="trip" data-trip-detail="${id}" data-trip-lifecycle="${lifecycle}" data-trip-kind="${trip.kind}">
          <a class="back-link" href="${this.router.routeFor("trips").hash}">← Trips</a>
${this.renderTripHeader(trip, tripStatus)}
${this.renderTripInstruments(trip, tripStatus, money, false)}

          <div class="journey-frame">
            <div class="journey-frame__label"><span>Journey</span><small>${UI.escapeHtml(section.eyebrow)}</small></div>
            <nav class="workspace-nav tc-tabs" aria-label="Trip lifecycle navigation">
              ${lifecycleSections().map((item) => this.renderLifecycleLink(trip.id, item.id, item.label, lifecycle)).join("")}
            </nav>
          </div>

          <main class="trip-stage" data-trip-stage>
          ${section.id === "plan" && plan
                    ? this.planUI.render(plan, trip.kind)
                    : section.id === "travel" && travel
                        ? this.travelUI.render(travel)
                        : section.id === "return" && returns
                            ? this.returnUI.render(returns)
                            : section.id === "remember" && remember
                                ? this.rememberUI.render(remember)
                                : this.renderLifecycleSection(section)}
          </main>
          ${this.management.renderDialogs()}
        </div>`;
            }
            renderMoneyWorkspace(trip, money, tripStatus) {
                const id = UI.escapeHtml(trip.id);
                return `<div class="screen trip-detail trip-workspace trip-money-screen" data-screen="trip-money" data-trip-detail="${id}" data-trip-kind="${trip.kind}">
        <a class="back-link" href="${this.router.tripWorkspaceHash(trip.id, "travel")}">← Trip</a>
${this.renderTripHeader(trip, tripStatus)}
${this.renderTripInstruments(trip, tripStatus, money, true)}
        <div class="journey-frame journey-frame--quiet">
          <div class="journey-frame__label"><span>Journey</span><small>Move through the trip</small></div>
          <nav class="workspace-nav tc-tabs" aria-label="Trip lifecycle navigation">${lifecycleSections().map((item) => this.renderLifecycleLink(trip.id, item.id, item.label, null)).join("")}</nav>
        </div>
        <main class="trip-stage trip-stage--money">${this.moneyUI.render(money, trip.timeZone)}</main>
        ${this.management.renderDialogs()}
      </div>`;
            }
            renderTripHeader(trip, tripStatus) {
                const id = UI.escapeHtml(trip.id);
                return `
        <header class="trip-detail__header trip-workspace__header" data-trip-summary-header>
          <div class="trip-detail__title-group">
            <div class="trip-detail__meta">
              <span>${UI.Format.tripStatus(this.trips.classify(trip))}</span>
              <span>${UI.Format.tripKind(trip.kind)}</span>
              ${tripStatus ? `<span>${UI.escapeHtml(UI.Format.derivedTripStatus(tripStatus.status))} · ${UI.escapeHtml(UI.Format.tripStatusPhase(tripStatus.phase))}</span>` : ""}
            </div>
            <h1 data-trip-title>${UI.escapeHtml(trip.name)}</h1>
            <p>${UI.Format.dateRange(trip.startDate, trip.endDate)}</p>
          </div>
          <details class="trip-manage">
            <summary class="trip-manage__trigger" aria-label="Trip options">•••</summary>
            <div class="trip-manage__menu tc-panel">
              <p>Trip settings</p>
              <button class="trip-manage__action" type="button" data-trip-action="edit" data-trip-id="${id}">Edit trip</button>
              <button class="trip-manage__action trip-manage__action--danger" type="button" data-trip-action="delete" data-trip-id="${id}">Delete trip</button>
            </div>
          </details>
        </header>`;
            }
            renderTripInstruments(trip, tripStatus, money, moneySelected = false) {
                const currency = money.settings.currency;
                const remaining = money.summary.remaining;
                const moneyValue = remaining === undefined
                    ? UI.Format.currency(money.summary.actual, currency)
                    : this.formatSignedTripMoney(remaining, currency);
                const moneyCaption = remaining === undefined
                    ? `${money.expenses.length} ${money.expenses.length === 1 ? "expense" : "expenses"} recorded`
                    : remaining < 0 ? "over budget" : "remaining";
                return `<section class="trip-instruments" aria-label="Trip instruments" data-trip-instruments>
          ${this.renderStatusInstrument(tripStatus)}
          <a class="trip-instrument trip-instrument--money${moneySelected ? " is-active" : ""}" href="${this.router.tripMoneyHash(trip.id)}"${moneySelected ? ' aria-current="page"' : ""}>
            <span class="trip-instrument__eyebrow">Money</span>
            <strong>${UI.escapeHtml(moneyValue)}</strong>
            <small>${UI.escapeHtml(moneyCaption)} · ${UI.escapeHtml(UI.Format.currency(money.summary.spentToday, currency))} today</small>
            <span class="trip-instrument__open">${moneySelected ? "Financial workspace" : "Open financial workspace"} →</span>
          </a>
        </section>`;
            }
            renderStatusInstrument(tripStatus) {
                const statusLabel = tripStatus ? UI.Format.derivedTripStatus(tripStatus.status) : "—";
                const phaseLabel = tripStatus ? UI.Format.tripStatusPhase(tripStatus.phase) : "Trip status";
                const detail = tripStatus ? (tripStatus.issues.length ? `${tripStatus.issues.length} ${tripStatus.issues.length === 1 ? "signal" : "signals"}` : "No current blockers") : "Derived from trip records";
                return `<div class="trip-instrument trip-instrument--status"><span class="trip-instrument__eyebrow">Trip status</span><strong>${UI.escapeHtml(statusLabel)}</strong><small>${UI.escapeHtml(phaseLabel)} · ${UI.escapeHtml(detail)}</small></div>`;
            }
            formatSignedTripMoney(amount, currency) {
                const value = UI.Format.currency(Math.abs(amount), currency);
                return amount < 0 ? `−${value}` : value;
            }
            renderLifecycleLink(tripId, target, label, active) {
                const selected = target === active;
                return `<a class="workspace-nav__item tc-tab${selected ? " is-active" : ""}" href="${this.router.tripWorkspaceHash(tripId, target)}" data-lifecycle-link="${target}"${selected ? ' aria-current="page"' : ""}>${label}</a>`;
            }
            renderLifecycleSection(section) {
                return `
        <section class="workspace-stage tc-card" aria-labelledby="workspace-stage-title" data-workspace-stage="${section.id}">
          <div class="workspace-stage__copy">
            <p class="kicker">${UI.escapeHtml(section.eyebrow)}</p>
            <h2 id="workspace-stage-title">${UI.escapeHtml(section.title)}</h2>
            <p>${UI.escapeHtml(section.description)}</p>
          </div>
          <div class="workspace-stage__modules" aria-label="Planned ${UI.escapeHtml(section.label)} areas">
            ${section.modules.map((module) => `<span class="workspace-module">${UI.escapeHtml(module)}</span>`).join("")}
          </div>
        </section>`;
            }
            renderLoading(label) {
                return `<div class="screen" data-screen="loading"><div class="loading-state" role="status" aria-live="polite">Loading ${UI.escapeHtml(label.toLowerCase())}…</div></div>`;
            }
            renderLoadError() {
                return `<div class="screen" data-screen="error"><section class="empty-state tc-card tc-empty-state"><p class="empty-state__label">Local data is unavailable</p><p>Ayana could not read its trip records in this browser.</p></section></div>`;
            }
            renderMissingTrip() {
                return `<div class="screen" data-screen="trip-missing"><a class="back-link" href="${this.router.routeFor("trips").hash}">← Trips</a><section class="empty-state tc-card tc-empty-state"><p class="empty-state__label">Trip not found</p><p>This trip may have been removed from local storage.</p></section></div>`;
            }
            lifecycleLabel(lifecycle) {
                return lifecycleSections().find((item) => item.id === lifecycle)?.label ?? "Trip";
            }
        }
        UI.TripManagementController = TripManagementController;
        UI.TripsListScreen = TripsListScreen;
        UI.TripWorkspaceScreen = TripWorkspaceScreen;
    })(UI = TravelCompanion.UI || (TravelCompanion.UI = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    var UI;
    (function (UI) {
        const topLevelNavigation = () => TravelCompanion.Application.RouteVocabulary.topLevel.map((route) => ({ route, ...UI.RoutePresentation.topLevel[route] }));
        class AppShell {
            constructor(dependencies) {
                this.dependencies = dependencies;
                this.root = void 0;
                this.tripsListScreen = void 0;
                this.tripWorkspaceScreen = void 0;
                this.todayScreen = void 0;
                this.inboxScreen = void 0;
                this.moreScreen = void 0;
                this.renderSequence = 0;
                this.currentRoute = null;
                const root = document.querySelector("#app");
                if (!root)
                    throw new Error("App root element was not found.");
                this.root = root;
                const tripManagement = new UI.TripManagementController(dependencies.trips);
                this.tripsListScreen = new UI.TripsListScreen(dependencies.trips, dependencies.router, tripManagement);
                this.tripWorkspaceScreen = new UI.TripWorkspaceScreen(dependencies.trips, dependencies.preparation, dependencies.tasks, dependencies.packing, dependencies.itinerary, dependencies.goalsHabits, dependencies.travel, dependencies.returns, dependencies.remember, dependencies.money, dependencies.readModels, dependencies.router, tripManagement);
                this.todayScreen = new UI.GlobalTodayScreen(dependencies.today, dependencies.router);
                this.inboxScreen = new UI.InboxScreen(dependencies.inbox, dependencies.router);
                this.moreScreen = new UI.MoreScreen(dependencies.more, dependencies.router);
            }
            mount() {
                this.root.innerHTML = `
        <a class="skip-link" href="#main-content" data-skip-link>Skip to content</a>
        <div class="visually-hidden" role="status" aria-live="polite" aria-atomic="true" data-app-announcer></div>
        <div class="visually-hidden" role="alert" aria-live="assertive" aria-atomic="true" data-app-alert></div>
        <div class="app-layout">
          <aside class="sidebar" aria-label="Primary navigation">
            <a class="brand" href="${this.dependencies.router.routeFor("trips").hash}" aria-label="Ayana home">
              <span class="brand__mark">A</span>
              <span class="brand__text"><strong>Ayana</strong><small>Personal travel folio</small></span>
            </a>
            <nav class="nav-list">${this.renderNavigation()}</nav>
            <div class="sidebar__footer"><span>Local-first</span><span aria-hidden="true">·</span><span>On-device</span></div>
          </aside>
          <main class="main" id="main-content" tabindex="-1" aria-label="Main content"></main>
          <nav class="bottom-nav" aria-label="Primary navigation">${this.renderNavigation()}</nav>
        </div>`;
                const skip = this.root.querySelector("[data-skip-link]");
                const main = this.root.querySelector("#main-content");
                skip?.addEventListener("click", (event) => {
                    event.preventDefault();
                    if (main instanceof HTMLElement) {
                        main.focus({ preventScroll: true });
                        main.scrollIntoView({ block: "start" });
                    }
                });
                this.dependencies.router.start((route) => { void this.renderRoute(route).catch((error) => this.renderRouteError(route, error)); });
            }
            renderNavigation() {
                return topLevelNavigation().map(({ route, label, icon: iconName }) => {
                    const href = this.dependencies.router.routeFor(route).hash;
                    return `<a class="nav-item" href="${href}" data-nav="${route}">${UI.icon(iconName)}<span>${label}</span></a>`;
                }).join("");
            }
            async renderRoute(route) {
                const sequence = ++this.renderSequence;
                const previousRoute = this.currentRoute;
                const main = this.root.querySelector("#main-content");
                if (!main)
                    throw new Error("Main content container was not found.");
                UI.Accessibility.setBusy(main, true);
                this.setActiveNavigation(route.kind === "trip" || route.kind === "trip-money" ? "trips" : route.name);
                try {
                    if (route.kind === "trip") {
                        document.title = "Trip · Ayana";
                        await this.tripWorkspaceScreen.mountWorkspace(main, route);
                    }
                    else if (route.kind === "trip-money") {
                        document.title = `${UI.RoutePresentation.trip.money.label} · Ayana`;
                        await this.tripWorkspaceScreen.mountMoney(main, route);
                    }
                    else if (route.name === "trips") {
                        document.title = "Trips · Ayana";
                        await this.tripsListScreen.mount(main);
                        if (sequence === this.renderSequence)
                            void this.refreshStorageStatus();
                    }
                    else if (route.name === "today") {
                        document.title = "Today · Ayana";
                        await this.todayScreen.mount(main);
                    }
                    else if (route.name === "inbox") {
                        document.title = "Inbox · Ayana";
                        await this.inboxScreen.mount(main);
                    }
                    else if (route.kind === "more") {
                        const label = UI.RoutePresentation.more[route.section]?.label ?? "More";
                        document.title = `${label} · Ayana`;
                        await this.moreScreen.mount(main, route);
                    }
                }
                finally {
                    if (sequence === this.renderSequence) {
                        UI.Accessibility.setBusy(main, false);
                        const sameTripLifecycle = previousRoute?.kind === "trip" && route.kind === "trip" && previousRoute.tripId === route.tripId;
                        if (previousRoute && !sameTripLifecycle)
                            UI.Accessibility.focusMain(main);
                        UI.Accessibility.announce(document.title.replace(/ · Ayana$/, ""));
                        this.currentRoute = route;
                    }
                }
            }
            renderRouteError(route, error) {
                console.error("Route could not be rendered.", error);
                if (window.location.hash !== route.hash)
                    return;
                const main = this.root.querySelector("#main-content");
                if (!main)
                    return;
                main.innerHTML = `<div class="screen" data-screen="route-error"><section class="empty-state tc-card tc-empty-state"><p class="empty-state__label">This view is unavailable</p><p>Ayana could not read the local data needed for this view.</p></section></div>`;
            }
            setActiveNavigation(route) {
                this.root.querySelectorAll("[data-nav]").forEach((element) => {
                    const active = element.dataset.nav === route;
                    element.classList.toggle("is-active", active);
                    if (active)
                        element.setAttribute("aria-current", "page");
                    else
                        element.removeAttribute("aria-current");
                });
            }
            async refreshStorageStatus() {
                const chips = this.root.querySelectorAll("[data-db-status]");
                if (chips.length === 0)
                    return;
                try {
                    const { databaseOk, persistenceStatus } = await this.dependencies.storageStatus.check();
                    const label = databaseOk
                        ? persistenceStatus === "granted" ? "Local data · persistent" : "Local data ready"
                        : "Storage check failed";
                    chips.forEach((chip) => {
                        chip.textContent = label;
                        chip.dataset.dbStatus = databaseOk ? "ready" : "error";
                    });
                }
                catch (error) {
                    console.error("Local storage check failed.", error);
                    chips.forEach((chip) => {
                        chip.textContent = "Storage unavailable";
                        chip.dataset.dbStatus = "error";
                    });
                }
            }
        }
        UI.AppShell = AppShell;
    })(UI = TravelCompanion.UI || (TravelCompanion.UI = {}));
})(TravelCompanion || (TravelCompanion = {}));
var TravelCompanion;
(function (TravelCompanion) {
    function bootstrap() {
        const database = new TravelCompanion.Data.AppDatabase();
        const tripRepository = new TravelCompanion.Data.TripRepository(database);
        const tripAggregateRepository = new TravelCompanion.Data.TripAggregateRepository(database);
        const inboxRepository = new TravelCompanion.Data.InboxRepository(database);
        const workItemRepository = new TravelCompanion.Data.WorkItemRepository(database);
        const preparationRepository = new TravelCompanion.Data.PreparationRepository(workItemRepository);
        const taskRepository = new TravelCompanion.Data.TaskRepository(workItemRepository);
        const itemRepository = new TravelCompanion.Data.ItemRepository(database);
        const tripItemRepository = new TravelCompanion.Data.TripItemRepository(database);
        const itineraryRepository = new TravelCompanion.Data.ItineraryRepository(database);
        const goalRepository = new TravelCompanion.Data.GoalRepository(workItemRepository);
        const habitRepository = new TravelCompanion.Data.HabitRepository(database);
        const habitCheckInRepository = new TravelCompanion.Data.HabitCheckInRepository(database);
        const personRepository = new TravelCompanion.Data.PersonRepository(database);
        const encounterRepository = new TravelCompanion.Data.EncounterRepository(database);
        const placeRepository = new TravelCompanion.Data.PlaceRepository(database);
        const placeVisitRepository = new TravelCompanion.Data.PlaceVisitRepository(database);
        const journalRepository = new TravelCompanion.Data.JournalRepository(database);
        const documentRepository = new TravelCompanion.Data.DocumentRepository(database);
        const moneySettingsRepository = new TravelCompanion.Data.TripMoneySettingsRepository(database);
        const appSettingsRepository = new TravelCompanion.Data.AppSettingsRepository(database);
        const expenseCategoryRepository = new TravelCompanion.Data.ExpenseCategoryRepository(database);
        const categoryBudgetRepository = new TravelCompanion.Data.CategoryBudgetRepository(database);
        const expenseRepository = new TravelCompanion.Data.ExpenseRepository(database);
        const payableRepository = new TravelCompanion.Data.PayableRepository(database);
        const snapshotLoader = new TravelCompanion.Application.TripSnapshotLoader({
            workItems: workItemRepository,
            preparation: preparationRepository,
            tasks: taskRepository,
            items: itemRepository,
            tripItems: tripItemRepository,
            itinerary: itineraryRepository,
            goals: goalRepository,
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
        const readModels = new TravelCompanion.Application.TripReadModelService(snapshotLoader);
        const preparationService = new TravelCompanion.Application.PreparationService(preparationRepository);
        const taskService = new TravelCompanion.Application.TaskService(taskRepository, tripRepository);
        const packingService = new TravelCompanion.Application.PackingService(itemRepository, tripItemRepository);
        const goalsHabitsService = new TravelCompanion.Application.GoalsHabitsService(goalRepository, habitRepository, habitCheckInRepository);
        const moneyService = new TravelCompanion.Application.MoneyService(moneySettingsRepository, expenseCategoryRepository, categoryBudgetRepository, expenseRepository, payableRepository, appSettingsRepository, itineraryRepository, tripRepository);
        const documentService = new TravelCompanion.Application.DocumentService(documentRepository, itineraryRepository, tripRepository);
        const itineraryService = new TravelCompanion.Application.ItineraryService(itineraryRepository, documentService, snapshotLoader, tripRepository);
        const rememberService = new TravelCompanion.Application.RememberService(journalRepository, personRepository, encounterRepository, placeRepository, placeVisitRepository, tripRepository);
        const travelService = new TravelCompanion.Application.TravelService(preparationService, taskService, packingService, goalsHabitsService, habitCheckInRepository, snapshotLoader);
        const returnService = new TravelCompanion.Application.ReturnService(taskService, packingService, snapshotLoader);
        const tripService = new TravelCompanion.Application.TripService(tripRepository, tripAggregateRepository);
        const globalTodayService = new TravelCompanion.Application.GlobalTodayService(tripService, readModels, travelService);
        const itemLibraryService = new TravelCompanion.Application.ItemLibraryService(itemRepository, tripItemRepository);
        const peopleService = new TravelCompanion.Application.PeopleService(personRepository, encounterRepository, itineraryRepository);
        const settingsService = new TravelCompanion.Application.SettingsService(appSettingsRepository);
        const backupService = new TravelCompanion.Application.BackupService(new TravelCompanion.Data.BackupRepository(database), appSettingsRepository);
        const storageStatusService = new TravelCompanion.Application.StorageStatusService(new TravelCompanion.Data.StorageInfoRepository(database), new TravelCompanion.Application.StoragePersistenceService());
        const inboxDestinations = new TravelCompanion.Application.InboxDestinationHandlers({
            preparation: preparationService, tasks: taskService, packing: packingService, itinerary: itineraryService,
            goalsHabits: goalsHabitsService, remember: rememberService, money: moneyService, documents: documentService
        });
        const inboxService = new TravelCompanion.Application.InboxService(inboxRepository, tripService, inboxDestinations);
        const shell = new TravelCompanion.UI.AppShell({
            router: new TravelCompanion.Application.HashRouter(),
            storageStatus: storageStatusService,
            trips: tripService,
            preparation: preparationService,
            tasks: taskService,
            packing: packingService,
            itinerary: itineraryService,
            goalsHabits: goalsHabitsService,
            travel: travelService,
            today: globalTodayService,
            returns: returnService,
            remember: rememberService,
            money: moneyService,
            readModels,
            inbox: inboxService,
            more: { items: itemLibraryService, people: peopleService, documents: documentService, backup: backupService, settings: settingsService }
        });
        shell.mount();
    }
    window.addEventListener("DOMContentLoaded", () => {
        try {
            bootstrap();
        }
        catch (error) {
            console.error("Application failed to start.", error);
            const root = document.querySelector("#app");
            if (root) {
                root.innerHTML = `
          <main class="fatal-error">
            <h1>Ayana could not start</h1>
            <p>The application shell could not be initialized in this browser.</p>
          </main>`;
            }
        }
    });
})(TravelCompanion || (TravelCompanion = {}));

export { TravelCompanion };

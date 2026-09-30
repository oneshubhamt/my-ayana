import assert from "node:assert/strict";

const { Data } = await import(new URL("../.build/qa-runtime.mjs", import.meta.url));

let checks = 0;
const check = (condition, message) => {
  assert.ok(condition, message);
  checks += 1;
};

// Current-schema creation and reconciliation/migration behavior.
class FakeNameList {
  constructor(values = []) { this.values = [...values]; }
  contains(value) { return this.values.includes(value); }
  add(value) { if (!this.contains(value)) this.values.push(value); }
  remove(value) { this.values = this.values.filter((candidate) => candidate !== value); }
  [Symbol.iterator]() { return this.values[Symbol.iterator](); }
}

class FakeStore {
  constructor(name, options = {}, indexes = []) {
    this.name = name;
    this.options = options;
    this.indexNames = new FakeNameList(indexes.map((index) => index.name));
    this.indexes = new Map(indexes.map((index) => [index.name, index]));
    this.records = [{ sentinel: name }];
  }
  createIndex(name, keyPath, options) {
    this.indexNames.add(name);
    this.indexes.set(name, { name, keyPath, options });
  }
  deleteIndex(name) {
    this.indexNames.remove(name);
    this.indexes.delete(name);
  }
}

class FakeSchemaDatabase {
  constructor(stores = []) {
    this.stores = new Map(stores.map((store) => [store.name, store]));
    this.objectStoreNames = new FakeNameList([...this.stores.keys()]);
  }
  createObjectStore(name, options) {
    const store = new FakeStore(name, options);
    this.stores.set(name, store);
    this.objectStoreNames.add(name);
    return store;
  }
}

class FakeUpgradeTransaction {
  constructor(database) { this.database = database; }
  objectStore(name) {
    const store = this.database.stores.get(name);
    if (!store) throw new Error(`Missing fake store ${name}`);
    return store;
  }
}

const allStoreNames = Object.values(Data.STORES);
const freshDb = new FakeSchemaDatabase();
Data.ensureCurrentSchema(freshDb, new FakeUpgradeTransaction(freshDb));
check(allStoreNames.every((store) => freshDb.objectStoreNames.contains(store)), "Fresh schema creates every current store.");
check(freshDb.stores.get(Data.STORES.habitCheckIns).indexes.get("byHabitAndDate")?.options?.unique === true, "Habit/date uniqueness index is created.");
check(freshDb.stores.get(Data.STORES.tripItems).indexes.get("byTripAndItem")?.options?.unique === true, "Trip/item uniqueness index is created.");
check(freshDb.stores.get(Data.STORES.categoryBudgets).indexes.get("byTripAndCategory")?.options?.unique === true, "Trip/category uniqueness index is created.");

const legacyHabits = new FakeStore(
  Data.STORES.habits,
  { keyPath: "id" },
  [{ name: "obsoleteHabitIndex", keyPath: "title" }],
);
const partialDb = new FakeSchemaDatabase([legacyHabits]);
const sentinelBefore = JSON.stringify(legacyHabits.records);
Data.ensureCurrentSchema(partialDb, new FakeUpgradeTransaction(partialDb));
check(partialDb.objectStoreNames.contains(Data.STORES.habits), "Existing stores are retained during schema reconciliation.");
check(partialDb.stores.get(Data.STORES.habits).indexNames.contains("byTripId"), "Missing current index is added during schema reconciliation.");
check(!partialDb.stores.get(Data.STORES.habits).indexNames.contains("obsoleteHabitIndex"), "Obsolete index is removed during schema reconciliation.");
check(JSON.stringify(partialDb.stores.get(Data.STORES.habits).records) === sentinelBefore, "Schema reconciliation does not clear existing store data.");
check(allStoreNames.every((store) => partialDb.objectStoreNames.contains(store)), "Partial schema is reconciled to every current store.");

const emptyUserData = Object.fromEntries(Data.USER_STORES.map((store) => [store, []]));
const validBackup = {
  format: Data.BACKUP_FORMAT,
  formatVersion: Data.BACKUP_FORMAT_VERSION,
  databaseSchemaVersion: Data.DATABASE_VERSION,
  exportedAt: new Date("2026-09-29T00:00:00.000Z").toISOString(),
  settings: { themePreference: "system", defaultCurrency: "INR" },
  data: emptyUserData,
};
check(Data.validateBackup(structuredClone(validBackup)).format === Data.BACKUP_FORMAT, "Current empty backup validates.");

assert.throws(
  () => Data.validateBackup({ ...structuredClone(validBackup), databaseSchemaVersion: Data.DATABASE_VERSION - 1 }),
  Data.BackupValidationError,
);
checks += 1;
assert.throws(
  () => Data.validateBackup({
    ...structuredClone(validBackup),
    data: { ...structuredClone(emptyUserData), unexpectedStore: [] },
  }),
  Data.BackupValidationError,
);
checks += 1;

const itemBackup = structuredClone(validBackup);
itemBackup.data.items.push({ id: "item-1", name: "Socks", category: "Clothing", essential: true, defaultQuantity: 3, createdAt: "2026-09-29T00:00:00.000Z", updatedAt: "2026-09-29T00:00:00.000Z" });
check(Data.validateBackup(itemBackup).data.items[0].essential === true, "Items with essential/defaultQuantity validate.");
const badItemBackup = structuredClone(itemBackup);
badItemBackup.data.items[0].defaultQuantity = 0;
assert.throws(() => Data.validateBackup(badItemBackup), Data.BackupValidationError);
checks += 1;

const tripItemBackup = structuredClone(itemBackup);
const stamp = "2026-09-29T00:00:00.000Z";
tripItemBackup.data.trips.push({ id: "trip-1", name: "Hampi", kind: "short", startDate: "2026-10-01", endDate: "2026-10-05", timeZone: "Asia/Kolkata", createdAt: stamp, updatedAt: stamp });
tripItemBackup.data.tripItems.push({ id: "ti-1", tripId: "trip-1", itemId: "item-1", state: "need", quantity: 1, acquiredDuringTrip: false, maybe: true, toGet: true, location: "Hotel desk", createdAt: stamp, updatedAt: stamp });
check(Data.validateBackup(tripItemBackup).data.tripItems[0].toGet === true, "Trip items with maybe, toGet and location validate.");
const badTripItemBackup = structuredClone(tripItemBackup);
badTripItemBackup.data.tripItems[0].toGet = "yes";
assert.throws(() => Data.validateBackup(badTripItemBackup), Data.BackupValidationError);
checks += 1;

const goalBackup = structuredClone(tripItemBackup);
goalBackup.data.workItems.push({ id: "goal-1", tripId: "trip-1", kind: "goal", title: "See the sunrise", completed: true, completedAt: stamp, createdAt: stamp, updatedAt: stamp });
check(Data.validateBackup(goalBackup).data.workItems[0].completedAt === stamp, "An intention's reached date validates.");
const badGoalBackup = structuredClone(goalBackup);
badGoalBackup.data.workItems[0].completedAt = "yesterday";
assert.throws(() => Data.validateBackup(badGoalBackup), Data.BackupValidationError);
checks += 1;

const planBackup = structuredClone(goalBackup);
planBackup.data.people.push({ id: "person-1", name: "Meera", createdAt: stamp, updatedAt: stamp });
planBackup.data.itineraryEvents.push({ id: "plan-1", tripId: "trip-1", title: "Staying with Meera", startsAt: stamp, personIds: ["person-1"], documentIds: [], expenseIds: [], completed: true, allDay: true, endDate: "2026-10-03", createdAt: stamp, updatedAt: stamp });
planBackup.data.encounters.push({ id: "encounter-1", tripId: "trip-1", personId: "person-1", fromPlanId: "plan-1", createdAt: stamp, updatedAt: stamp });
const plans = Data.validateBackup(planBackup).data;
check(plans.itineraryEvents[0].allDay === true && plans.itineraryEvents[0].endDate === "2026-10-03" && plans.encounters[0].fromPlanId === "plan-1", "All-day and multi-day plans, and meetings from a plan, validate.");
const badPlanBackup = structuredClone(planBackup);
badPlanBackup.data.itineraryEvents[0].endDate = "next week";
assert.throws(() => Data.validateBackup(badPlanBackup), Data.BackupValidationError);
checks += 1;

const danglingBackup = structuredClone(validBackup);
danglingBackup.data.habits.push({
  id: "habit-1",
  tripId: "missing-trip",
  title: "Meditate",
  cadence: "daily",
  createdAt: "2026-09-29T00:00:00.000Z",
  updatedAt: "2026-09-29T00:00:00.000Z",
});
assert.throws(() => Data.validateBackup(danglingBackup), Data.BackupValidationError);
checks += 1;

console.log(`PASS: ${checks} schema and backup-validation checks`);

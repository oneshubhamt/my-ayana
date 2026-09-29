import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const rootPath = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const read = (relativePath) => fs.readFileSync(path.join(rootPath, relativePath), "utf8");
const walk = (directory, predicate) =>
  fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) return walk(absolute, predicate);
    return entry.isFile() && predicate(absolute) ? [absolute] : [];
  });

const { Data } = await import(new URL("../.build/qa-runtime.mjs", import.meta.url));

let checks = 0;
const check = (condition, message) => {
  assert.ok(condition, message);
  checks += 1;
};

const packageJson = JSON.parse(read("package.json"));
const tsconfig = JSON.parse(read("tsconfig.json"));
const indexHtml = read("index.html");
const buildScript = read("scripts/build.mjs");
const sourceFiles = walk(path.join(rootPath, "src"), (absolute) => absolute.endsWith(".ts"));
const source = sourceFiles.map((absolute) => fs.readFileSync(absolute, "utf8")).join("\n");
const applicationPresentation = sourceFiles
  .filter((absolute) => /[\\/]src[\\/](application|presentation)[\\/]/.test(absolute))
  .map((absolute) => fs.readFileSync(absolute, "utf8"))
  .join("\n");

// Dependency/runtime architecture audit.
check(!packageJson.dependencies || Object.keys(packageJson.dependencies).length === 0, "No runtime npm dependencies are introduced.");
check(
  JSON.stringify(Object.keys(packageJson.devDependencies ?? {}).sort()) === JSON.stringify(["esbuild", "typescript"]),
  "Development dependencies remain limited to esbuild and TypeScript.",
);
for (const [name, version] of Object.entries(packageJson.devDependencies ?? {})) {
  check(/^\d+\.\d+\.\d+$/.test(String(version)), `${name} is exactly pinned.`);
}
check(buildScript.includes('platform: "browser"') && buildScript.includes('format: "iife"'), "Browser build remains a direct-file classic bundle.");
check(indexHtml.includes('<script src="app.js" defer></script>'), "index.html loads only the generated local app bundle.");
check(!/<link[^>]+rel=["']manifest["']/i.test(indexHtml), "No PWA manifest is introduced.");
check(!source.includes("serviceWorker") && !source.includes("navigator.serviceWorker"), "No service-worker/PWA runtime is introduced.");

// Dead-code/type architecture enforcement.
check(tsconfig.compilerOptions.noUnusedLocals === true, "noUnusedLocals is enforced.");
check(tsconfig.compilerOptions.noUnusedParameters === true, "noUnusedParameters is enforced.");
check(!applicationPresentation.includes("[key: string]: any"), "Application and Presentation contain no permissive class index signatures.");
for (const stale of ["TripLike", "WorkItemLike", "InboxItemLike", "ReferentialIntegrity", "BackupValidation"]) {
  check(!new RegExp(`\\b${stale}\\b`).test(source), `Stale compatibility symbol ${stale} is removed.`);
}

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

console.log(`PASS: ${checks} Phase 17.18 architecture/dependency/persistence checks across ${sourceFiles.length} TypeScript modules`);

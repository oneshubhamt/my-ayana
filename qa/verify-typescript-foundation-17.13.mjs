import assert from "node:assert/strict";
import fs from "node:fs";

const root = new URL("../", import.meta.url);
const read = (path) => fs.readFileSync(new URL(path, root), "utf8");

let checks = 0;
const check = (condition, message) => {
  assert.ok(condition, message);
  checks += 1;
};

const packageJson = JSON.parse(read("package.json"));
const tsconfig = JSON.parse(read("tsconfig.json"));
const main = read("src/main.ts");
const legacy = read("src/legacy/app.ts");
const primitives = read("src/domain/primitives.ts");
const ids = read("src/domain/ids.ts");
const records = read("src/domain/records.ts");
const stores = read("src/domain/stores.ts");
const bundle = read("app.js");
const index = read("index.html");

check(packageJson.devDependencies.typescript === "7.0.2", "TypeScript 7.0.2 remains pinned.");
check(packageJson.devDependencies.esbuild === "0.28.2", "esbuild 0.28.2 is pinned.");
check(packageJson.scripts.build.includes("typecheck") && packageJson.scripts.build.includes("bundle"), "Build performs typecheck then bundle.");
check(tsconfig.compilerOptions.strict === true, "Strict TypeScript is enabled for canonical modules.");
check(tsconfig.compilerOptions.noUncheckedIndexedAccess === true, "Unchecked indexed access is guarded.");
check(tsconfig.compilerOptions.exactOptionalPropertyTypes === true, "Exact optional property types are enabled.");
check(tsconfig.compilerOptions.moduleResolution === "Bundler", "Bundler module resolution is enabled.");
check(tsconfig.compilerOptions.noEmit === true, "tsc is typecheck-only.");
check(Array.isArray(tsconfig.include) && tsconfig.include.includes("src/**/*.ts"), "All source modules participate in typechecking.");

check(main.includes('from "./legacy/app"'), "main.ts owns the legacy runtime composition boundary.");
check(main.includes("globalThis as AyanaGlobal"), "main.ts explicitly preserves the historical global runtime contract.");
check(legacy.startsWith("// @ts-nocheck"), "The transitional legacy runtime retains the suppression boundary.");
check(legacy.includes("export { TravelCompanion };"), "Legacy runtime exports its compatibility namespace to the composition root.");

for (const [name, source] of [
  ["main.ts", main],
  ["domain/primitives.ts", primitives],
  ["domain/ids.ts", ids],
  ["domain/records.ts", records],
  ["domain/stores.ts", stores],
]) {
  check(!source.includes("@ts-nocheck"), `${name} is not suppressed from TypeScript checking.`);
}

for (const entity of [
  "Trip", "InboxItem", "WorkItem", "Habit", "HabitCheckIn", "Item", "TripItem",
  "Person", "Encounter", "ItineraryEvent", "Document", "JournalEntry", "Place",
  "PlaceVisit", "TripMoneySettings", "ExpenseCategory", "CategoryBudget", "Expense", "Payable"
]) {
  check(new RegExp(`(?:interface|type) ${entity}\\b`).test(records), `${entity} has a canonical domain type.`);
}

for (const unionName of [
  "TripKind", "WorkItemKind", "TaskPriority", "HabitCadence", "TripItemState",
  "DocumentKind", "JournalEntryType", "ReminderMinutesBefore"
]) {
  check(new RegExp(`type ${unionName}\\b`).test(primitives), `${unionName} is explicitly constrained.`);
}

for (const store of [
  "trips", "inboxItems", "workItems", "habits", "habitCheckIns", "items", "tripItems",
  "people", "encounters", "itineraryEvents", "documents", "journalEntries", "places",
  "placeVisits", "tripMoneySettings", "expenseCategories", "categoryBudgets", "expenses", "payables"
]) {
  check(new RegExp(`readonly ${store}:`).test(stores), `${store} is represented in the persisted user record map.`);
}

check(!fs.existsSync(new URL("src/app.ts", root)), "The former transitional src/app.ts monolith no longer exists.");
check(index.includes('src="app.js"'), "Direct-open index.html still consumes the generated app.js artifact.");
check(bundle.includes("TravelCompanion"), "Generated browser bundle still contains the Ayana runtime namespace.");

console.log(`PASS: ${checks} TypeScript foundation checks`);

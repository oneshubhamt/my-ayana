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
const bootstrap = read("src/bootstrap.ts");
const primitives = read("src/domain/primitives.ts");
const ids = read("src/domain/ids.ts");
const records = read("src/domain/records.ts");
const stores = read("src/domain/stores.ts");
const bundle = read("app.js");
const index = read("index.html");

check(packageJson.devDependencies.typescript === "7.0.2", "TypeScript 7.0.2 remains pinned.");
check(packageJson.devDependencies.esbuild === "0.28.2", "esbuild 0.28.2 is pinned.");
check(packageJson.scripts.build.includes("typecheck") && packageJson.scripts.build.includes("bundle"), "Build performs typecheck then bundle.");
check(tsconfig.compilerOptions.strict === true, "Strict TypeScript is enabled.");
check(tsconfig.compilerOptions.noUncheckedIndexedAccess === true, "Unchecked indexed access is guarded.");
check(tsconfig.compilerOptions.exactOptionalPropertyTypes === true, "Exact optional property types are enabled.");
check(tsconfig.compilerOptions.moduleResolution === "Bundler", "Bundler module resolution is enabled.");
check(tsconfig.compilerOptions.noEmit === true, "tsc is typecheck-only.");
check(Array.isArray(tsconfig.include) && tsconfig.include.includes("src/**/*.ts"), "All source modules participate in typechecking.");

check(main.includes('from "./bootstrap"'), "main.ts delegates startup to the typed Bootstrap module.");
check(main.includes("installAyana();"), "main.ts installs Ayana without a legacy global.");
check(bootstrap.includes("export function composeAyana"), "Bootstrap has an explicit composition root.");
check(bootstrap.includes("export function installAyana"), "Bootstrap owns startup installation.");
check(!fs.existsSync(new URL("src/legacy/app.ts", root)), "The transitional legacy runtime has been removed.");

for (const [name, source] of [
  ["main.ts", main],
  ["bootstrap.ts", bootstrap],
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

check(!fs.existsSync(new URL("src/app.ts", root)), "The former transitional src/app.ts monolith remains absent.");
check(index.includes('src="app.js"'), "Direct-open index.html still consumes generated app.js.");
check(!bundle.includes("TravelCompanion"), "Generated browser runtime no longer exposes the historical namespace.");
check(bundle.includes("travel-companion"), "Generated browser runtime retains the database identity.");

console.log(`PASS: ${checks} TypeScript foundation checks`);

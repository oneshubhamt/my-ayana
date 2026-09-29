import assert from "node:assert/strict";
import fs from "node:fs";

const root = new URL("../", import.meta.url);
const read = (path) => fs.readFileSync(new URL(path, root), "utf8");

let checks = 0;
const check = (condition, message) => {
  assert.ok(condition, message);
  checks += 1;
};

const schema = read("src/data/schema.ts");
const database = read("src/data/database.ts");
const integrity = read("src/data/integrity.ts");
const repositories = read("src/data/repositories.ts");
const backup = read("src/data/backup.ts");
const index = read("src/data/index.ts");
const legacy = read("src/legacy/app.ts");
const packageJson = JSON.parse(read("package.json"));
const bundle = read("app.js");

for (const [name, source] of [
  ["schema.ts", schema],
  ["database.ts", database],
  ["integrity.ts", integrity],
  ["repositories.ts", repositories],
  ["backup.ts", backup],
  ["index.ts", index],
]) {
  check(!source.includes("@ts-nocheck"), `${name} is strict TypeScript.`);
}

check(schema.includes('DATABASE_VERSION = 15'), "Current IndexedDB version remains 15.");
check(schema.includes('DATABASE_NAME = "travel-companion"'), "Database identity is unchanged.");
check(schema.includes("ensureCurrentSchema"), "Current schema creation is centralized.");
check(!database.includes("oldVersion <"), "Historical upgrade transforms are not carried forward.");
check(!database.includes("upgradeSchema("), "Database runtime has no legacy migration registry.");
check(database.includes("abortTransactionAndDrain"), "Transaction failure hygiene remains centralized.");
check(database.includes("replaceUserDataAtomically"), "Atomic replace restore remains available.");
check(database.includes("deleteTripAggregate"), "Trip aggregate deletion remains atomic.");
check(database.includes("savePlaceVisitLifecycle"), "Place lifecycle write remains atomic.");
check(database.includes("deletePlaceVisitLifecycle"), "Place lifecycle delete remains atomic.");

check(integrity.includes("REFERENCE_RELATIONSHIPS"), "Reference integrity graph is extracted.");
check(integrity.includes("analyzeIntegrity"), "Canonical integrity analyzer is extracted.");
check(integrity.includes("money.canonicalSettings"), "Money canonical-settings integrity remains covered.");
check(integrity.includes("documents.ownership"), "Document ownership integrity remains covered.");

for (const repositoryName of [
  "TripRepository",
  "TripAggregateRepository",
  "InboxRepository",
  "WorkItemRepository",
  "PreparationRepository",
  "TaskRepository",
  "GoalRepository",
  "HabitRepository",
  "HabitCheckInRepository",
  "ItemRepository",
  "TripItemRepository",
  "PersonRepository",
  "EncounterRepository",
  "PlaceRepository",
  "PlaceVisitRepository",
  "JournalRepository",
  "DocumentRepository",
  "ItineraryRepository",
  "TripMoneySettingsRepository",
  "ExpenseCategoryRepository",
  "CategoryBudgetRepository",
  "ExpenseRepository",
  "PayableRepository",
  "AppSettingsRepository",
  "StorageInfoRepository",
]) {
  check(
    repositories.includes(`class ${repositoryName}`),
    `${repositoryName} is extracted into strict Data code.`,
  );
}

check(backup.includes("class BackupRepository"), "Backup persistence is extracted.");
check(backup.includes("validateBackup"), "Backup validation is extracted.");
check(backup.includes("analyzeIntegrity"), "Backup validation consumes canonical integrity analysis.");

check(
  legacy.startsWith("// @ts-nocheck") &&
    legacy.includes('import { legacyDataNamespace } from "../data";'),
  "Legacy Application/UI consumes the strict Data namespace adapter.",
);
check(!legacy.includes("class AppDatabase"), "AppDatabase no longer exists in the legacy monolith.");
check(!legacy.includes("class EntityRepository"), "Repository base implementation is removed from the legacy monolith.");
check(!legacy.includes("class BackupRepository"), "BackupRepository is removed from the legacy monolith.");
check(
  legacy.includes('import { legacyApplicationNamespace } from "../application";'),
  "Legacy Presentation/Bootstrap consumes the extracted Application namespace adapter.",
);
check(!legacy.includes("class TripSnapshotLoader"), "Application snapshot logic is absent from the legacy runtime.");
check(!legacy.includes("class TripService"), "Application services are absent from the legacy runtime.");

const dataPhaseMinor = Number(packageJson.version.split(".")[1]);
check(
  packageJson.version.startsWith("17.") && dataPhaseMinor >= 14,
  "Package version is Phase 17.14 or later.",
);
check(
  packageJson.scripts.qa.includes("verify-data-conversion-17.14.mjs"),
  "Phase 17.14 QA is part of the canonical QA command.",
);
check(bundle.includes("TravelCompanion"), "Generated browser bundle retains the runtime global.");
check(bundle.includes("travel-companion"), "Generated browser bundle retains the database identity.");

console.log(`PASS: ${checks} Phase 17.14 Data conversion checks`);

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
const contracts = read("src/application/contracts.ts");
const foundation = read("src/application/foundation.ts");
const snapshots = read("src/application/snapshots.ts");
const services = read("src/application/services.ts");
const router = read("src/application/router.ts");
const index = read("src/application/index.ts");
const bundle = read("app.js");

for (const [name, source] of [
  ["contracts.ts", contracts],
  ["foundation.ts", foundation],
  ["snapshots.ts", snapshots],
  ["services.ts", services],
  ["router.ts", router],
  ["index.ts", index],
]) {
  check(!source.includes("@ts-nocheck"), `${name} participates in strict TypeScript checking.`);
  check(!source.includes("TravelCompanion."), `${name} has no historical global namespace dependency.`);
  check(!source.includes("Application."), `${name} has no mutable Application namespace registration.`);
}

check(!fs.existsSync(new URL("src/application/namespace.ts", root)), "Application compatibility namespace module is removed.");
check(contracts.includes("interface TripSnapshot"), "TripSnapshot has an explicit application contract.");
check(contracts.includes("interface TripSnapshotRepositories"), "Snapshot repository dependencies have an explicit port contract.");
check(contracts.includes("type TripSnapshotProfile"), "Snapshot profiles are explicitly constrained.");
check(contracts.includes("type ResolvedRoute"), "Router output has a discriminated route contract.");

check(snapshots.includes("export class TripSnapshotLoader"), "TripSnapshotLoader is a real module export.");
check(snapshots.includes("TripSnapshotRepositories"), "TripSnapshotLoader consumes typed Data repository ports.");
check(snapshots.includes("Promise<TripSnapshot>"), "Snapshot loading has an explicit typed result.");
check(snapshots.includes("export class TripReadModelService"), "TripReadModelService is a real module export.");
check(snapshots.includes('itinerary: ["itineraryEvents", "people", "documents", "moneySettings"'), "Focused itinerary profile remains present.");
check(foundation.includes("export const ItemCategories"), "ItemCategories lives in the acyclic Application foundation layer.");

for (const service of [
  "PreparationService", "TaskService", "GoalsHabitsService", "PackingService",
  "ItineraryService", "TravelService", "GlobalTodayService", "ReturnService",
  "RememberService", "TripService", "InboxDestinationHandlers", "InboxService",
  "MoneyService", "ItemLibraryService", "PeopleService", "DocumentService",
  "SettingsService", "BackupService",
]) {
  check(services.includes(`export class ${service}`), `${service} is exported from Application.`);
}

for (const utility of [
  "StoragePersistenceService", "StorageStatusService", "Records", "Text",
  "Reusable", "Completion", "Dates", "Temporal", "ItemCategories",
]) {
  check(foundation.includes(utility), `${utility} remains in Application foundation.`);
}

check(router.includes("export class HashRouter"), "HashRouter is a strict module export.");
check(router.includes("export const ROUTE_VOCABULARY"), "Canonical route vocabulary is a direct module export.");
check(index.includes('export * from "./contracts";'), "Application barrel exports contracts.");
check(index.includes('export * from "./services";'), "Application barrel exports services.");
check(!index.includes("namespace"), "Application barrel contains no compatibility namespace exports.");

const applicationPhaseMinor = Number(packageJson.version.split(".")[1]);
check(packageJson.version.startsWith("17.") && applicationPhaseMinor >= 15, "Package version is Phase 17.15 or later.");
check(packageJson.scripts.qa.includes("verify-application-conversion-17.15.mjs"), "Phase 17.15 QA remains canonical.");
check(bundle.includes("TripSnapshotLoader"), "Generated runtime contains the snapshot loader.");
check(bundle.includes("TripReadModelService"), "Generated runtime contains the read model.");
check(bundle.includes("HashRouter"), "Generated runtime contains the router.");

console.log(`PASS: ${checks} Phase 17.15 Application conversion checks`);

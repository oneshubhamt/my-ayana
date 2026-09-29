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
const namespace = read("src/application/namespace.ts");
const foundation = read("src/application/foundation.ts");
const snapshots = read("src/application/snapshots.ts");
const services = read("src/application/services.ts");
const router = read("src/application/router.ts");
const index = read("src/application/index.ts");
const legacy = read("src/legacy/app.ts");
const bundle = read("app.js");

for (const [name, source] of [
  ["contracts.ts", contracts],
  ["namespace.ts", namespace],
  ["foundation.ts", foundation],
  ["snapshots.ts", snapshots],
  ["services.ts", services],
  ["router.ts", router],
  ["index.ts", index],
]) {
  check(!source.includes("@ts-nocheck"), `${name} participates in strict TypeScript checking.`);
}

check(contracts.includes("interface TripSnapshot"), "TripSnapshot has an explicit application contract.");
check(contracts.includes("interface TripSnapshotRepositories"), "Snapshot repository dependencies have an explicit port contract.");
check(contracts.includes("type TripSnapshotProfile"), "Snapshot profiles are explicitly constrained.");
check(contracts.includes("type ResolvedRoute"), "Router output has a discriminated route contract.");

check(snapshots.includes("export class TripSnapshotLoader"), "TripSnapshotLoader is a real module export.");
check(snapshots.includes("TripSnapshotRepositories"), "TripSnapshotLoader consumes typed Data repository ports.");
check(snapshots.includes("Promise<TripSnapshot>"), "Snapshot loading has an explicit typed result.");
check(snapshots.includes("export class TripReadModelService"), "TripReadModelService is a real module export.");
check(snapshots.includes('itinerary: ["itineraryEvents", "people", "documents", "moneySettings"'), "Focused itinerary profile remains present.");

for (const service of [
  "PreparationService",
  "TaskService",
  "GoalsHabitsService",
  "PackingService",
  "ItineraryService",
  "TravelService",
  "GlobalTodayService",
  "ReturnService",
  "RememberService",
  "TripService",
  "InboxDestinationHandlers",
  "InboxService",
  "MoneyService",
  "ItemLibraryService",
  "PeopleService",
  "DocumentService",
  "SettingsService",
  "BackupService",
]) {
  check(
    services.includes(`export class ${service}`),
    `${service} is exported from the strict Application service module.`,
  );
}

for (const utility of [
  "StoragePersistenceService",
  "StorageStatusService",
  "Records",
  "Text",
  "Reusable",
  "Completion",
  "Dates",
  "Temporal",
]) {
  check(foundation.includes(utility), `${utility} is extracted from the legacy runtime.`);
}

check(router.includes("export class HashRouter"), "HashRouter is a strict module export.");
check(router.includes("ROUTE_VOCABULARY"), "Canonical route vocabulary remains extracted.");
check(index.includes('export * from "./contracts";'), "Application barrel exports typed contracts.");
check(index.includes('export * from "./services";'), "Application barrel exports services.");

check(
  legacy.startsWith("// @ts-nocheck") &&
    legacy.includes('import { legacyApplicationNamespace } from "../application";'),
  "The remaining suppression boundary still consumes the Application adapter.",
);
for (const removed of [
  "class TripSnapshotLoader",
  "class TripReadModelService",
  "class PreparationService",
  "class TripService",
  "class MoneyService",
  "class BackupService",
  "class HashRouter",
]) {
  check(!legacy.includes(removed), `${removed} is absent from src/legacy/app.ts.`);
}
check(
  legacy.includes('import {') && legacy.includes('legacyUiNamespace') && legacy.includes('from "../presentation";'),
  "Bootstrap consumes the extracted Presentation namespace adapter.",
);
check(!legacy.includes("class AppShell"), "AppShell has left the legacy runtime.");
check(!legacy.includes("class TripsListScreen"), "Presentation screens have left the legacy runtime.");
check(legacy.includes("function bootstrap()"), "Bootstrap remains deferred to Phase 17.17.");

const applicationPhaseMinor = Number(packageJson.version.split(".")[1]);
check(
  packageJson.version.startsWith("17.") && applicationPhaseMinor >= 15,
  "Package version is Phase 17.15 or later.",
);
check(
  packageJson.scripts.qa.includes("verify-application-conversion-17.15.mjs"),
  "Phase 17.15 QA is part of the canonical QA command.",
);
check(bundle.includes("TripSnapshotLoader"), "Generated runtime contains the extracted snapshot loader.");
check(bundle.includes("TripReadModelService"), "Generated runtime contains the extracted read model.");
check(bundle.includes("HashRouter"), "Generated runtime contains the extracted router.");

console.log(`PASS: ${checks} Phase 17.15 Application conversion checks`);

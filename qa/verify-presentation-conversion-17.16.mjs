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
const contracts = read("src/presentation/contracts.ts");
const namespace = read("src/presentation/namespace.ts");
const kernel = read("src/presentation/kernel.ts");
const navigation = read("src/presentation/navigation.ts");
const primitives = read("src/presentation/primitives.ts");
const format = read("src/presentation/format.ts");
const today = read("src/presentation/today.ts");
const inbox = read("src/presentation/inbox.ts");
const money = read("src/presentation/money.ts");
const more = read("src/presentation/more.ts");
const preparation = read("src/presentation/preparation.ts");
const tasks = read("src/presentation/tasks.ts");
const packing = read("src/presentation/packing.ts");
const itinerary = read("src/presentation/itinerary.ts");
const goalsHabits = read("src/presentation/goals-habits.ts");
const plan = read("src/presentation/plan.ts");
const travel = read("src/presentation/travel.ts");
const returns = read("src/presentation/return.ts");
const remember = read("src/presentation/remember.ts");
const trips = read("src/presentation/trips.ts");
const shell = read("src/presentation/shell.ts");
const index = read("src/presentation/index.ts");
const legacy = read("src/legacy/app.ts");
const bundle = read("app.js");

const modules = {
  "contracts.ts": contracts,
  "namespace.ts": namespace,
  "kernel.ts": kernel,
  "navigation.ts": navigation,
  "primitives.ts": primitives,
  "format.ts": format,
  "today.ts": today,
  "inbox.ts": inbox,
  "money.ts": money,
  "more.ts": more,
  "preparation.ts": preparation,
  "tasks.ts": tasks,
  "packing.ts": packing,
  "itinerary.ts": itinerary,
  "goals-habits.ts": goalsHabits,
  "plan.ts": plan,
  "travel.ts": travel,
  "return.ts": returns,
  "remember.ts": remember,
  "trips.ts": trips,
  "shell.ts": shell,
  "index.ts": index,
};

for (const [name, source] of Object.entries(modules)) {
  check(!source.includes("@ts-nocheck"), `${name} participates in strict TypeScript checking.`);
}

check(contracts.includes("interface PresentationKernelContract"), "Theme kernel has an explicit Presentation contract.");
check(contracts.includes("interface AppShellDependencies"), "AppShell dependencies have an explicit composition-facing contract.");
check(contracts.includes("type PresentationRoute"), "Presentation route input is tied to the Application route contract.");
check(kernel.includes("implements PresentationKernelContract"), "PresentationKernel implements its stable contract.");
check(shell.includes("constructor(dependencies: AppShellDependencies)"), "AppShell consumes typed dependencies.");
check(shell.includes("renderRoute(route: PresentationRoute)"), "AppShell routing consumes the typed route contract.");

for (const [source, exported] of [
  [today, "GlobalTodayScreen"],
  [inbox, "InboxScreen"],
  [money, "TripScopedController"],
  [money, "MoneyController"],
  [more, "MoreScreen"],
  [preparation, "PreparationController"],
  [tasks, "TaskController"],
  [packing, "PackingController"],
  [itinerary, "ItineraryController"],
  [goalsHabits, "GoalsHabitsController"],
  [plan, "PlanController"],
  [travel, "TravelController"],
  [returns, "ReturnController"],
  [remember, "RememberController"],
  [trips, "TripManagementController"],
  [trips, "TripsListScreen"],
  [trips, "TripWorkspaceScreen"],
  [shell, "AppShell"],
]) {
  check(source.includes(`export class ${exported}`), `${exported} is exported from modular Presentation.`);
}

check(navigation.includes("UI.RoutePresentation"), "Route presentation metadata remains extracted.");
check(primitives.includes("UI.Accessibility"), "Accessibility/dialog primitives remain extracted.");
check(format.includes("UI.Format"), "Formatting helpers remain extracted.");
check(index.includes('export * from "./shell";'), "Presentation barrel exports AppShell.");
check(index.includes("legacyUiNamespace"), "Temporary UI namespace bridge remains available to Bootstrap.");

check(
  legacy.startsWith("// @ts-nocheck") &&
    legacy.includes('from "../presentation";'),
  "The only remaining legacy file is Bootstrap consuming Presentation.",
);
for (const removed of [
  "class GlobalTodayScreen",
  "class InboxScreen",
  "class MoneyController",
  "class PreparationController",
  "class ItineraryController",
  "class RememberController",
  "class TripsListScreen",
  "class TripWorkspaceScreen",
  "class AppShell",
]) {
  check(!legacy.includes(removed), `${removed} is absent from src/legacy/app.ts.`);
}
check(!legacy.includes("var UI;"), "Legacy Bootstrap no longer owns the UI namespace.");
check(!legacy.includes("var Presentation;"), "Legacy Bootstrap no longer owns the Presentation namespace.");
check(legacy.includes("function bootstrap()"), "Bootstrap composition remains isolated for Phase 17.17.");
check(legacy.includes('window.addEventListener("DOMContentLoaded"'), "Bootstrap startup listener remains isolated for Phase 17.17.");

const presentationPhaseMinor = Number(packageJson.version.split(".")[1]);
check(
  packageJson.version.startsWith("17.") && presentationPhaseMinor >= 16,
  "Package version is Phase 17.16 or later.",
);
check(
  packageJson.scripts.qa.includes("verify-presentation-conversion-17.16.mjs"),
  "Phase 17.16 QA is part of the canonical QA command.",
);
check(bundle.includes("GlobalTodayScreen"), "Generated runtime contains the extracted Today screen.");
check(bundle.includes("TripWorkspaceScreen"), "Generated runtime contains the extracted trip workspace screen.");
check(bundle.includes("AppShell"), "Generated runtime contains the extracted AppShell.");

console.log(`PASS: ${checks} Phase 17.16 Presentation conversion checks`);

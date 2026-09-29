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
const bootstrap = read("src/bootstrap.ts");
const bundle = read("app.js");

const modules = {
  "contracts.ts": contracts, "kernel.ts": kernel, "navigation.ts": navigation,
  "primitives.ts": primitives, "format.ts": format, "today.ts": today,
  "inbox.ts": inbox, "money.ts": money, "more.ts": more,
  "preparation.ts": preparation, "tasks.ts": tasks, "packing.ts": packing,
  "itinerary.ts": itinerary, "goals-habits.ts": goalsHabits, "plan.ts": plan,
  "travel.ts": travel, "return.ts": returns, "remember.ts": remember,
  "trips.ts": trips, "shell.ts": shell, "index.ts": index,
};

for (const [name, source] of Object.entries(modules)) {
  check(!source.includes("@ts-nocheck"), `${name} participates in strict TypeScript checking.`);
  check(!source.includes("TravelCompanion."), `${name} has no historical global namespace dependency.`);
  check(!/\\bUI\\./.test(source), `${name} has no mutable UI namespace registration.`);
  check(!/\\bPresentation\\./.test(source), `${name} has no mutable Presentation namespace registration.`);
}

check(!fs.existsSync(new URL("src/presentation/namespace.ts", root)), "Presentation compatibility namespace module is removed.");
check(contracts.includes("interface PresentationKernelContract"), "Theme kernel has an explicit Presentation contract.");
check(contracts.includes("interface AppShellDependencies"), "AppShell dependencies have an explicit composition-facing contract.");
check(contracts.includes("type PresentationRoute"), "Presentation route input is tied to the Application route contract.");
check(kernel.includes("implements PresentationKernelContract"), "PresentationKernel implements its stable contract.");
check(kernel.includes("export const kernel"), "Presentation kernel is an ordinary module singleton.");
check(shell.includes("constructor(dependencies: AppShellDependencies)"), "AppShell consumes typed dependencies.");
check(shell.includes("renderRoute(route: PresentationRoute)"), "AppShell routing consumes the typed route contract.");

for (const [source, exported] of [
  [today, "GlobalTodayScreen"], [inbox, "InboxScreen"], [money, "TripScopedController"],
  [money, "MoneyController"], [more, "MoreScreen"], [preparation, "PreparationController"],
  [tasks, "TaskController"], [packing, "PackingController"], [itinerary, "ItineraryController"],
  [goalsHabits, "GoalsHabitsController"], [plan, "PlanController"], [travel, "TravelController"],
  [returns, "ReturnController"], [remember, "RememberController"], [trips, "TripManagementController"],
  [trips, "TripsListScreen"], [trips, "TripWorkspaceScreen"], [shell, "AppShell"],
]) {
  check(source.includes(`export class ${exported}`), `${exported} is exported from modular Presentation.`);
}

check(navigation.includes("export const RoutePresentation"), "Route presentation metadata is a direct export.");
check(primitives.includes("export const Accessibility"), "Accessibility/dialog primitives are direct exports.");
check(format.includes("export const Format"), "Formatting helpers are a direct export.");
check(index.includes('export * from "./shell";'), "Presentation barrel exports AppShell.");
check(!index.includes("namespace"), "Presentation barrel contains no compatibility namespace exports.");
check(
  bootstrap.includes('from "./presentation";')
    && bootstrap.includes("AppShell")
    && bootstrap.includes("kernel"),
  "Bootstrap consumes Presentation directly.",
);

const presentationPhaseMinor = Number(packageJson.version.split(".")[1]);
check(packageJson.version.startsWith("17.") && presentationPhaseMinor >= 16, "Package version is Phase 17.16 or later.");
check(packageJson.scripts.qa.includes("verify-presentation-conversion-17.16.mjs"), "Phase 17.16 QA remains canonical.");
check(bundle.includes("GlobalTodayScreen"), "Generated runtime contains the Today screen.");
check(bundle.includes("TripWorkspaceScreen"), "Generated runtime contains the trip workspace screen.");
check(bundle.includes("AppShell"), "Generated runtime contains AppShell.");

console.log(`PASS: ${checks} Phase 17.16 Presentation conversion checks`);

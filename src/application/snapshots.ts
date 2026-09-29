import type { Trip } from "../domain";
import type {
  TripLifecycle,
  TripSnapshot,
  TripSnapshotField,
  TripSnapshotProfile,
  TripSnapshotRepositories,
} from "./contracts";
import { Temporal } from "./foundation";
import { TripSelectors, type TripHeaderReadModel } from "./selectors";
import type {
    GoalsHabitsCatalog,
    ItineraryCatalog,
    MoneyCatalog,
    PackingCatalog,
    PreparationCatalog,
    RememberCatalog,
    ReturnCatalog,
    TaskCatalog,
    TravelCatalog,
    TripStatusModel,
} from "./services/models";

export interface PlanReadModel {
    readonly preparation: PreparationCatalog;
    readonly tasks: TaskCatalog;
    readonly packing: PackingCatalog;
    readonly itinerary: ItineraryCatalog;
    readonly goalsHabits: GoalsHabitsCatalog;
}

export interface TripWorkspaceReadModel {
    readonly plan: PlanReadModel | null;
    readonly travel: TravelCatalog | null;
    readonly returns: ReturnCatalog | null;
    readonly remember: RememberCatalog | null;
    readonly tripStatus: TripStatusModel;
    readonly money: MoneyCatalog;
}

export type TripLifecycleReadModel =
    | PlanReadModel
    | TravelCatalog
    | ReturnCatalog
    | RememberCatalog
    | null;

const TRIP_SNAPSHOT_PROFILES: Readonly<Record<TripSnapshotProfile, readonly TripSnapshotField[]>> = Object.freeze({
    plan: ["preparationTasks", "tasks", "items", "tripItems", "itineraryEvents", "people", "documents", "goals", "habits", "habitCheckIns", "moneySettings", "expenseCategories", "categoryBudgets", "expenses", "payables", "defaultCurrency"],
    itinerary: ["itineraryEvents", "people", "documents", "moneySettings", "expenseCategories", "categoryBudgets", "expenses", "payables", "defaultCurrency"],
    travel: ["preparationTasks", "tasks", "items", "tripItems", "itineraryEvents", "people", "documents", "goals", "habits", "habitCheckIns", "journalEntries", "moneySettings", "expenseCategories", "categoryBudgets", "expenses", "payables", "defaultCurrency"],
    return: ["preparationTasks", "tasks", "items", "tripItems", "itineraryEvents", "people", "documents", "habits", "habitCheckIns", "moneySettings", "expenseCategories", "categoryBudgets", "expenses", "payables", "defaultCurrency"],
    remember: ["journalEntries", "encounters", "people", "placeVisits", "places", "preparationTasks", "tasks", "items", "tripItems", "itineraryEvents", "habits", "habitCheckIns", "moneySettings", "expenseCategories", "categoryBudgets", "expenses", "payables", "defaultCurrency"],
    "remember-content": ["journalEntries", "encounters", "people", "placeVisits", "places"],
    money: ["preparationTasks", "tasks", "items", "tripItems", "itineraryEvents", "habits", "habitCheckIns", "moneySettings", "expenseCategories", "categoryBudgets", "expenses", "payables", "defaultCurrency"],
    journey: ["preparationTasks", "tasks", "items", "tripItems", "itineraryEvents", "people", "documents", "goals", "habits", "habitCheckIns", "journalEntries", "encounters", "placeVisits", "places", "moneySettings", "expenseCategories", "categoryBudgets", "expenses", "payables", "defaultCurrency"],
    today: ["preparationTasks", "tasks", "items", "tripItems", "itineraryEvents", "people", "documents", "goals", "habits", "habitCheckIns", "journalEntries", "moneySettings", "expenseCategories", "categoryBudgets", "expenses", "payables", "defaultCurrency"],
});
const TRIP_SNAPSHOT_SHARED_FIELDS = new Set<TripSnapshotField>(["items", "people", "places", "documents", "expenseCategories", "defaultCurrency"]);
export class TripSnapshotLoader {
    declare private readonly repositories: TripSnapshotRepositories;

    constructor(repositories: TripSnapshotRepositories) {
        this.repositories = repositories;
    }
    async load(tripId: Trip["id"], profile: TripSnapshotProfile): Promise<TripSnapshot> {
        const fields = this.fields(profile);
        const shared = await this.loadShared(fields);
        return this.loadTrip(tripId, fields, shared);
    }
    async loadMany(tripIds: readonly Trip["id"][], profile: TripSnapshotProfile): Promise<Map<Trip["id"], TripSnapshot>> {
        const uniqueTripIds = [...new Set(tripIds)];
        if (uniqueTripIds.length === 0)
            return new Map();
        const fields = this.fields(profile);
        const shared = await this.loadShared(fields);
        const snapshots = await Promise.all(uniqueTripIds.map((tripId) => this.loadTrip(tripId, fields, shared)));
        return new Map(snapshots.map((snapshot) => [snapshot.tripId, snapshot]));
    }
    fields(profile: TripSnapshotProfile): Set<TripSnapshotField> {
        const configured = TRIP_SNAPSHOT_PROFILES[profile];
        if (!configured)
            throw new Error(`Unknown trip snapshot profile: ${profile}`);
        return new Set(configured);
    }
    empty(tripId: Trip["id"]): TripSnapshot {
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
    async loadShared(fields: ReadonlySet<TripSnapshotField>): Promise<Partial<TripSnapshot>> {
        const shared: Partial<TripSnapshot> = {};
        const jobs: Promise<void>[] = [];
        const load = <F extends TripSnapshotField>(field: F, job: () => Promise<TripSnapshot[F]>) => {
            if (fields.has(field))
                jobs.push(job().then((value) => { shared[field] = value; }));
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
    async loadTrip(tripId: Trip["id"], fields: ReadonlySet<TripSnapshotField>, shared: Partial<TripSnapshot>): Promise<TripSnapshot> {
        const snapshot: TripSnapshot = { ...this.empty(tripId), ...shared };
        const jobs: Promise<void>[] = [];
        const load = <F extends TripSnapshotField>(field: F, job: () => Promise<TripSnapshot[F]>) => {
            if (fields.has(field) && !TRIP_SNAPSHOT_SHARED_FIELDS.has(field))
                jobs.push(job().then((value) => { snapshot[field] = value; }));
        };
        if (fields.has("preparationTasks") || fields.has("tasks") || fields.has("goals")) {
            jobs.push(this.repositories.workItems.listForTrip(tripId).then((workItems) => {
                for (const workItem of workItems) {
                    const { kind, ...item } = workItem;
                    if (kind === "preparation" && fields.has("preparationTasks")) snapshot.preparationTasks.push(item);
                    else if (kind === "task" && fields.has("tasks")) snapshot.tasks.push(item);
                    else if (kind === "goal" && fields.has("goals")) snapshot.goals.push(item);
                }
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

export class TripReadModelService {
    declare private readonly loader: TripSnapshotLoader;

    constructor(loader: TripSnapshotLoader) {
        this.loader = loader;
    }
    async workspace(trip: Trip, lifecycle: TripLifecycle, now: Date = new Date()): Promise<TripWorkspaceReadModel> {
        const snapshot = await this.loader.load(trip.id, lifecycle);
        const header = TripSelectors.selectTripHeader(snapshot, trip, now);
        return {
            plan: lifecycle === "plan" ? this.plan(snapshot, trip, now) : null,
            travel: lifecycle === "travel" ? TripSelectors.selectTravel(snapshot, trip, now) : null,
            returns: lifecycle === "return" ? TripSelectors.selectReturn(snapshot, trip, now) : null,
            remember: lifecycle === "remember" ? TripSelectors.selectRemember(snapshot, trip) : null,
            tripStatus: header.tripStatus,
            money: header.money
        };
    }
    async lifecycle(trip: Trip, lifecycle: TripLifecycle, now: Date = new Date()): Promise<TripLifecycleReadModel> {
        const profile = lifecycle === "remember" ? "remember-content" : lifecycle;
        const snapshot = await this.loader.load(trip.id, profile);
        if (lifecycle === "plan")
            return this.plan(snapshot, trip, now);
        if (lifecycle === "travel")
            return TripSelectors.selectTravel(snapshot, trip, now);
        if (lifecycle === "return")
            return TripSelectors.selectReturn(snapshot, trip, now);
        if (lifecycle === "remember")
            return TripSelectors.selectRemember(snapshot, trip);
        return null;
    }
    async moneyWorkspace(trip: Trip, now: Date = new Date()): Promise<TripHeaderReadModel> {
        const snapshot = await this.loader.load(trip.id, "money");
        return TripSelectors.selectTripHeader(snapshot, trip, now);
    }
    async todayTrips(trips: readonly Trip[], now: Date = new Date()): Promise<Map<Trip["id"], TravelCatalog>> {
        const snapshots = await this.loader.loadMany(trips.map((trip) => trip.id), "today");
        return new Map(trips.map((trip) => [trip.id, TripSelectors.selectToday(snapshots.get(trip.id)!, trip, now)]));
    }
    plan(snapshot: TripSnapshot, trip: Trip, now: Date): PlanReadModel {
        const tasks: TaskCatalog = {
            ...TripSelectors.selectTasks(snapshot),
            timeZone: trip.timeZone ?? Temporal.systemTimeZone(),
        };
        return {
            preparation: TripSelectors.selectPreparation(snapshot),
            tasks,
            packing: TripSelectors.selectPacking(snapshot),
            itinerary: TripSelectors.selectItinerary(snapshot, now, trip),
            goalsHabits: TripSelectors.selectGoalsHabits(snapshot)
        };
    }
}

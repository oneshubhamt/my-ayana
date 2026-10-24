import type { Trip } from "../domain";
import type {
  TripSnapshot,
  TripSnapshotField,
  TripSnapshotProfile,
} from "./contracts";

const TRIP_SNAPSHOT_PROFILES: Readonly<Record<TripSnapshotProfile, readonly TripSnapshotField[]>> = Object.freeze({
    itinerary: ["itineraryEvents", "people", "documents", "moneySettings", "expenseCategories", "categoryBudgets", "expenses", "payables", "defaultCurrency"],
    travel: ["preparationTasks", "tasks", "items", "tripItems", "itineraryEvents", "people", "documents", "goals", "habits", "habitCheckIns", "journalEntries", "moneySettings", "whereabouts", "expenseCategories", "categoryBudgets", "expenses", "payables", "defaultCurrency"],
    journey: ["preparationTasks", "tasks", "items", "tripItems", "itineraryEvents", "people", "documents", "goals", "habits", "habitCheckIns", "journalEntries", "encounters", "placeVisits", "places", "moneySettings", "whereabouts", "expenseCategories", "categoryBudgets", "expenses", "payables", "defaultCurrency"],
});
export class TripSnapshotLoader {
    constructor(private readonly read: (id: Trip["id"]) => Promise<{ readonly views: import("../data/library-model").LibraryViews; readonly defaultCurrency: string }>) {}
    async load(tripId: Trip["id"], profile: TripSnapshotProfile): Promise<TripSnapshot> {
        const fields = this.fields(profile), { views, defaultCurrency } = await this.read(tripId);
        const snapshot = this.empty(tripId);
        for (const field of fields) {
            if (field === "defaultCurrency") snapshot.defaultCurrency = defaultCurrency;
            else if (field === "preparationTasks" || field === "tasks" || field === "goals") {
                const kind = field === "preparationTasks" ? "preparation" : field === "tasks" ? "task" : "goal";
                Object.assign(snapshot, { [field]: views.workItems.filter((row) => row.tripId === tripId && row.kind === kind).map(({ kind: _kind, ...row }) => row) });
            } else if (field === "moneySettings") snapshot.moneySettings = views.tripMoneySettings.find((row) => row.tripId === tripId);
            else if (field === "whereabouts") snapshot.whereabouts = views.tripWhereabouts.find((row) => row.tripId === tripId);
            else Object.assign(snapshot, { [field]: views[field].filter((row) => ["items", "people", "places", "documents", "expenseCategories"].includes(field) || ("tripId" in row && row.tripId === tripId)) });
        }
        return snapshot;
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
            whereabouts: undefined,
            expenseCategories: [],
            categoryBudgets: [],
            expenses: [],
            payables: [],
            defaultCurrency: "INR"
        };
    }
}

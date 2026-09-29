import type { Trip } from "../domain";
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
} from "./services";
import type {
  TripLifecycle,
  TripSnapshot,
  TripSnapshotField,
  TripSnapshotProfile,
  TripSnapshotRepositories,
} from "./contracts";
import { Completion, ItemCategories, Temporal } from "./foundation";

export type TaskSelectorCatalog = Omit<TaskCatalog, "timeZone">;

export interface TripHeaderReadModel {
    readonly tripStatus: TripStatusModel;
    readonly money: MoneyCatalog;
}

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

export type PreparationSelectorSnapshot = Pick<TripSnapshot, "preparationTasks">;
export type TaskSelectorSnapshot = Pick<TripSnapshot, "tasks">;
export type PackingSelectorSnapshot = Pick<TripSnapshot, "items" | "tripItems">;
export type GoalsHabitsSelectorSnapshot = Pick<TripSnapshot, "goals" | "habits">;
export type MoneySelectorSnapshot = Pick<
    TripSnapshot,
    "tripId" | "moneySettings" | "expenseCategories" | "categoryBudgets" | "expenses" | "payables" | "defaultCurrency"
> & { readonly moneyCatalog?: MoneyCatalog };
export type ItinerarySelectorSnapshot = MoneySelectorSnapshot & Pick<TripSnapshot, "itineraryEvents" | "people" | "documents">;
export type RememberSelectorSnapshot = Pick<TripSnapshot, "journalEntries" | "encounters" | "people" | "placeVisits" | "places">;

export interface TripSelectorsApi {
    selectPreparation(snapshot: PreparationSelectorSnapshot): PreparationCatalog;
    selectTasks(snapshot: TaskSelectorSnapshot): TaskSelectorCatalog;
    selectPacking(snapshot: PackingSelectorSnapshot): PackingCatalog;
    selectGoalsHabits(snapshot: GoalsHabitsSelectorSnapshot): GoalsHabitsCatalog;
    selectMoneySummary(snapshot: MoneySelectorSnapshot, now: Date, timeZone?: string): MoneyCatalog;
    selectItinerary(snapshot: ItinerarySelectorSnapshot, now: Date, trip: Pick<Trip, "timeZone">): ItineraryCatalog;
    selectRemember(snapshot: RememberSelectorSnapshot, trip: Pick<Trip, "timeZone">): RememberCatalog;
    selectTravel(snapshot: TripSnapshot, trip: Trip, now: Date): TravelCatalog;
    selectReturn(snapshot: TripSnapshot, trip: Trip, now: Date): ReturnCatalog;
    selectTripHeader(snapshot: TripSnapshot, trip: Trip, now: Date): TripHeaderReadModel;
    selectToday(snapshot: TripSnapshot, trip: Trip, now: Date): TravelCatalog;
}

const TRIP_SNAPSHOT_PROFILES: Readonly<Record<TripSnapshotProfile, readonly TripSnapshotField[]>> = Object.freeze({
    plan: ["preparationTasks", "tasks", "items", "tripItems", "itineraryEvents", "people", "documents", "goals", "habits", "habitCheckIns", "moneySettings", "expenseCategories", "categoryBudgets", "expenses", "payables", "defaultCurrency"],
    itinerary: ["itineraryEvents", "people", "documents", "moneySettings", "expenseCategories", "categoryBudgets", "expenses", "payables", "defaultCurrency"],
    travel: ["preparationTasks", "tasks", "items", "tripItems", "itineraryEvents", "people", "documents", "goals", "habits", "habitCheckIns", "journalEntries", "moneySettings", "expenseCategories", "categoryBudgets", "expenses", "payables", "defaultCurrency"],
    return: ["preparationTasks", "tasks", "items", "tripItems", "itineraryEvents", "people", "documents", "habits", "habitCheckIns", "moneySettings", "expenseCategories", "categoryBudgets", "expenses", "payables", "defaultCurrency"],
    remember: ["journalEntries", "encounters", "people", "placeVisits", "places", "preparationTasks", "tasks", "items", "tripItems", "itineraryEvents", "habits", "habitCheckIns", "moneySettings", "expenseCategories", "categoryBudgets", "expenses", "payables", "defaultCurrency"],
    "remember-content": ["journalEntries", "encounters", "people", "placeVisits", "places"],
    money: ["preparationTasks", "tasks", "items", "tripItems", "itineraryEvents", "habits", "habitCheckIns", "moneySettings", "expenseCategories", "categoryBudgets", "expenses", "payables", "defaultCurrency"],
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
        const snapshots = await Promise.all(uniqueTripIds.map((tripId: any) => this.loadTrip(tripId, fields, shared)));
        return new Map(snapshots.map((snapshot: any) => [snapshot.tripId, snapshot]));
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
        const shared: any = {};
        const jobs: any[] = [];
        const load = (field: any, job: any) => {
            if (!fields.has(field))
                return;
            jobs.push(Promise.resolve(job()).then((value: any) => { shared[field] = value; }));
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
        const jobs: any[] = [];
        const load = (field: TripSnapshotField, job: () => unknown | Promise<unknown>) => {
            if (!fields.has(field) || TRIP_SNAPSHOT_SHARED_FIELDS.has(field))
                return;
            jobs.push(Promise.resolve(job()).then((value: unknown) => {
                (snapshot as unknown as Record<TripSnapshotField, unknown>)[field] = value;
            }));
        };
        const finiteWorkFields = ["preparationTasks", "tasks", "goals"].filter((field: any) => fields.has(field));
        if (finiteWorkFields.length) {
            jobs.push(Promise.resolve(this.repositories.workItems.listForTrip(tripId)).then((workItems: any) => {
                if (fields.has("preparationTasks")) snapshot.preparationTasks = workItems.filter((item: any) => item.kind === "preparation").map(({ kind: _kind, ...item }: any) => item);
                if (fields.has("tasks")) snapshot.tasks = workItems.filter((item: any) => item.kind === "task").map(({ kind: _kind, ...item }: any) => item);
                if (fields.has("goals")) snapshot.goals = workItems.filter((item: any) => item.kind === "goal").map(({ kind: _kind, ...item }: any) => item);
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

export const TripSelectors = {} as TripSelectorsApi;
{
    const PACKING_STATE_ORDER = ["need", "ready", "packed", "with-me", "return-packed", "home"];
    function selectPreparation(snapshot: any) {
        const items = [...snapshot.preparationTasks].sort((a: any, b: any) => {
            if (a.completed !== b.completed)
                return a.completed ? 1 : -1;
            const byCreated = a.createdAt.localeCompare(b.createdAt);
            if (byCreated !== 0)
                return byCreated;
            return a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
        });
        const base = Completion.summarize(items);
        return {
            items,
            summary: {
                total: base.total,
                completed: base.completed,
                outstanding: base.outstanding,
                completionPercent: base.percent,
                complete: base.complete
            }
        };
    }
    TripSelectors.selectPreparation = selectPreparation as TripSelectorsApi["selectPreparation"];
    function selectTasks(snapshot: any) {
        const tasks = [...(snapshot.tasks ?? [])].sort((a: any, b: any) => {
            if (a.completed !== b.completed) return a.completed ? 1 : -1;
            if ((a.priority === "important") !== (b.priority === "important")) return a.priority === "important" ? -1 : 1;
            const dueA = a.dueAt ?? "9999-12-31T23:59:59.999Z";
            const dueB = b.dueAt ?? "9999-12-31T23:59:59.999Z";
            const byDue = dueA.localeCompare(dueB);
            if (byDue !== 0) return byDue;
            const byCreated = a.createdAt.localeCompare(b.createdAt);
            return byCreated || a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
        });
        const base = Completion.summarize(tasks);
        return {
            items: tasks,
            summary: {
                total: base.total,
                completed: base.completed,
                outstanding: base.outstanding,
                completionPercent: base.percent,
                importantOutstanding: tasks.filter((task: any) => !task.completed && task.priority === "important").length,
                scheduledOutstanding: tasks.filter((task: any) => !task.completed && Boolean(task.dueAt)).length,
                complete: base.complete
            }
        };
    }
    TripSelectors.selectTasks = selectTasks as TripSelectorsApi["selectTasks"];
    function selectPacking(snapshot: any) {
        const itemsById = new Map(snapshot.items.map((item: any) => [item.id, item]));
        const rank = new Map(PACKING_STATE_ORDER.map((state: any, index: any) => [state, index]));
        const entries = snapshot.tripItems
            .map((tripItem: any) => {
            const item = itemsById.get(tripItem.itemId);
            return item ? { item, tripItem } : null;
        })
            .filter((entry: any) => entry !== null)
            .sort((a: any, b: any) => {
            const stateDifference = (rank.get(a.tripItem.state) ?? 99) - (rank.get(b.tripItem.state) ?? 99);
            return stateDifference || a.item.name.localeCompare(b.item.name, undefined, { sensitivity: "base" });
        });
        const onTripIds = new Set(entries.map((entry: any) => entry.item.id));
        const counts: any = { need: 0, ready: 0, packed: 0, "with-me": 0, "return-packed": 0, home: 0 };
        entries.forEach(({ tripItem }: any) => { counts[tripItem.state] += 1; });
        const total = entries.length;
        const notPacked = counts.need + counts.ready;
        const departureReady = total - notPacked;
        return {
            entries,
            library: [...snapshot.items]
                .sort((a: any, b: any) => ItemCategories.value(a).localeCompare(ItemCategories.value(b), undefined, { sensitivity: "base" }) || a.name.localeCompare(b.name, undefined, { sensitivity: "base" }))
                .map((item: any) => ({ item, onTrip: onTripIds.has(item.id) })),
            categories: ItemCategories.list(snapshot.items),
            summary: { total, notPacked, departureReady, completionPercent: total === 0 ? 0 : Math.round((departureReady / total) * 100), counts }
        };
    }
    TripSelectors.selectPacking = selectPacking as TripSelectorsApi["selectPacking"];
    function selectGoalsHabits(snapshot: any) {
        const goals = [...snapshot.goals].sort((a: any, b: any) => {
            if (a.completed !== b.completed)
                return a.completed ? 1 : -1;
            const byCreated = a.createdAt.localeCompare(b.createdAt);
            return byCreated || a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
        });
        const cadenceRank: any = { daily: 0, weekly: 1, flexible: 2 };
        const habits = [...snapshot.habits].sort((a: any, b: any) => {
            const cadence = cadenceRank[a.cadence] - cadenceRank[b.cadence];
            if (cadence !== 0)
                return cadence;
            const byCreated = a.createdAt.localeCompare(b.createdAt);
            return byCreated || a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
        });
        const goalSummary = Completion.summarize(goals);
        return {
            goals,
            habits,
            summary: {
                goalsTotal: goalSummary.total,
                goalsCompleted: goalSummary.completed,
                goalsOutstanding: goalSummary.outstanding,
                goalCompletionPercent: goalSummary.percent,
                habitsTotal: habits.length,
                dailyHabits: habits.filter((habit: any) => habit.cadence === "daily").length,
                weeklyHabits: habits.filter((habit: any) => habit.cadence === "weekly").length,
                flexibleHabits: habits.filter((habit: any) => habit.cadence === "flexible").length
            }
        };
    }
    TripSelectors.selectGoalsHabits = selectGoalsHabits as TripSelectorsApi["selectGoalsHabits"];
    function selectMoney(snapshot: any, now: any, timeZone: any = Temporal.systemTimeZone()) {
        if (snapshot.moneyCatalog)
            return snapshot.moneyCatalog;
        const settings = snapshot.moneySettings ?? {
            tripId: snapshot.tripId,
            currency: snapshot.defaultCurrency || "INR",
            createdAt: now.toISOString(),
            updatedAt: now.toISOString()
        };
        const categoryById = new Map(snapshot.expenseCategories.map((category: any) => [category.id, category]));
        const expenseEntries = snapshot.expenses
            .map((expense: any) => {
            const category = expense.categoryId ? categoryById.get(expense.categoryId) : undefined;
            return category ? { expense, category } : { expense };
        })
            .sort((a: any, b: any) => b.expense.occurredOn.localeCompare(a.expense.occurredOn) || b.expense.createdAt.localeCompare(a.expense.createdAt));
        const expenseById = new Map(snapshot.expenses.map((expense: any) => [expense.id, expense]));
        const payableEntries = snapshot.payables
            .map((payable: any) => {
            const category = payable.categoryId ? categoryById.get(payable.categoryId) : undefined;
            const linkedExpense = payable.expenseId ? expenseById.get(payable.expenseId) : undefined;
            return { payable, ...(category ? { category } : {}), ...(linkedExpense ? { linkedExpense } : {}) };
        })
            .sort((a: any, b: any) => Number(a.payable.paid) - Number(b.payable.paid) || (a.payable.dueDate ?? "9999-12-31").localeCompare(b.payable.dueDate ?? "9999-12-31") || a.payable.title.localeCompare(b.payable.title));
        const actualByCategory = new Map();
        let uncategorizedActual = 0;
        snapshot.expenses.forEach((expense: any) => {
            if (!expense.categoryId) {
                uncategorizedActual += expense.amount;
                return;
            }
            actualByCategory.set(expense.categoryId, (actualByCategory.get(expense.categoryId) ?? 0) + expense.amount);
        });
        const budgetByCategory = new Map(snapshot.categoryBudgets.map((budget: any) => [budget.categoryId, budget]));
        const relevantCategoryIds = new Set([
            ...snapshot.categoryBudgets.map((budget: any) => budget.categoryId),
            ...snapshot.expenses.flatMap((expense: any) => expense.categoryId ? [expense.categoryId] : [])
        ]);
        const categorySummaries = [...relevantCategoryIds]
            .map((categoryId: any) => {
            const category = categoryById.get(categoryId);
            if (!category)
                return null;
            const budget: any = budgetByCategory.get(categoryId);
            const actual = actualByCategory.get(categoryId) ?? 0;
            return { category, ...(budget ? { budget } : {}), actual, ...(budget ? { remaining: budget.amount - actual } : {}) };
        })
            .filter((entry: any) => entry !== null)
            .sort((a: any, b: any) => a.category.name.localeCompare(b.category.name, undefined, { sensitivity: "base" }));
        const categoryManagement = snapshot.expenseCategories
            .map((category: any) => {
                const budgetCount = snapshot.categoryBudgets.filter((budget: any) => budget.categoryId === category.id).length;
                const expenseCount = snapshot.expenses.filter((expense: any) => expense.categoryId === category.id).length;
                const payableCount = snapshot.payables.filter((payable: any) => payable.categoryId === category.id).length;
                return { category, budgetCount, expenseCount, payableCount, referenceCount: budgetCount + expenseCount + payableCount };
            })
            .sort((a: any, b: any) => a.category.name.localeCompare(b.category.name, undefined, { sensitivity: "base" }));
        const actual = snapshot.expenses.reduce((sum: any, expense: any) => sum + expense.amount, 0);
        const allocated = snapshot.categoryBudgets.reduce((sum: any, budget: any) => sum + budget.amount, 0);
        const spentToday = snapshot.expenses
            .filter((expense: any) => expense.occurredOn === Temporal.dateInTimeZone(now, timeZone))
            .reduce((sum: any, expense: any) => sum + expense.amount, 0);
        const outstandingPayables = snapshot.payables.filter((payable: any) => !payable.paid);
        const currencyLocked = settings.budgetAmount !== undefined || snapshot.categoryBudgets.length > 0 || snapshot.expenses.length > 0 || snapshot.payables.length > 0;
        const summary: any = {
            actual,
            allocated,
            spentToday,
            payableCount: outstandingPayables.length,
            payableAmount: outstandingPayables.reduce((sum: any, payable: any) => sum + (payable.amount ?? 0), 0)
        };
        if (settings.budgetAmount !== undefined) {
            summary.planned = settings.budgetAmount;
            summary.remaining = settings.budgetAmount - actual;
        }
        return {
            tripId: snapshot.tripId,
            settings,
            expenses: expenseEntries,
            payables: payableEntries,
            categories: [...snapshot.expenseCategories].sort((a: any, b: any) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" })),
            categorySummaries,
            categoryManagement,
            uncategorizedActual,
            currencyLocked,
            summary
        };
    }
    TripSelectors.selectMoneySummary = selectMoney as TripSelectorsApi["selectMoneySummary"];
    function selectItinerary(snapshot: any, now: any, trip: any) {
        const timeZone = trip?.timeZone ?? Temporal.systemTimeZone();
        const money = selectMoney(snapshot, now, timeZone);
        const peopleById = new Map(snapshot.people.map((person: any) => [person.id, person]));
        const documentsById = new Map(snapshot.documents.map((document: any) => [document.id, document]));
        const expensesById = new Map(money.expenses.map((entry: any) => [entry.expense.id, entry]));
        const events = [...snapshot.itineraryEvents];
        const entries = events
            .sort((a: any, b: any) => a.startsAt.localeCompare(b.startsAt))
            .map((event: any) => ({
            event,
            timeZone: Temporal.resolveEventTimeZone(event, trip),
            people: event.personIds.map((id: any) => peopleById.get(id)).filter((item: any) => Boolean(item)),
            documents: event.documentIds.map((id: any) => documentsById.get(id)).filter((item: any) => Boolean(item)),
            expenses: (event.expenseIds ?? []).map((id: any) => expensesById.get(id)).filter((item: any) => Boolean(item))
        }));
        const upcoming = events.filter((event: any) => !event.completed && event.startsAt >= now.toISOString());
        const summary: any = {
            total: events.length,
            completed: events.filter((event: any) => Boolean(event.completed)).length,
            upcoming: upcoming.length,
            past: events.filter((event: any) => event.startsAt < now.toISOString()).length
        };
        if (upcoming[0]) {
            summary.nextStartsAt = upcoming[0].startsAt;
            summary.nextTimeZone = Temporal.resolveEventTimeZone(upcoming[0], trip);
        }
        const peopleOptions = [...snapshot.people].sort((a: any, b: any) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) || a.id.localeCompare(b.id));
        return { entries, peopleOptions, expenseOptions: money.expenses, summary, timeZone };
    }
    TripSelectors.selectItinerary = selectItinerary as TripSelectorsApi["selectItinerary"];
    function selectRemember(snapshot: any, trip: any) {
        const peopleById = new Map(snapshot.people.map((person: any) => [person.id, person]));
        const placesById = new Map(snapshot.places.map((place: any) => [place.id, place]));
        const sortedJournal = [...snapshot.journalEntries].sort((a: any, b: any) => b.occurredAt.localeCompare(a.occurredAt));
        const finalReflection = sortedJournal.find((entry: any) => entry.type === "final-reflection");
        const regularJournal = sortedJournal.filter((entry: any) => entry.type !== "final-reflection");
        const dateDesc = (aDate: any, aCreated: any, bDate: any, bCreated: any) => (bDate ?? bCreated).localeCompare(aDate ?? aCreated);
        const encounterEntries = snapshot.encounters
            .map((encounter: any) => ({ encounter, person: peopleById.get(encounter.personId) }))
            .filter((entry: any) => Boolean(entry.person))
            .sort((a: any, b: any) => dateDesc(a.encounter.occurredAt, a.encounter.createdAt, b.encounter.occurredAt, b.encounter.createdAt));
        const placeEntries = snapshot.placeVisits
            .map((visit: any) => ({ visit, place: placesById.get(visit.placeId) }))
            .filter((entry: any) => Boolean(entry.place))
            .sort((a: any, b: any) => dateDesc(a.visit.occurredAt, a.visit.createdAt, b.visit.occurredAt, b.visit.createdAt));
        const catalog: any = {
            timeZone: trip?.timeZone ?? Temporal.systemTimeZone(),
            journalEntries: regularJournal,
            encounters: encounterEntries,
            places: placeEntries,
            peopleOptions: [...snapshot.people].sort((a: any, b: any) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) || a.id.localeCompare(b.id)),
            placeOptions: [...snapshot.places].sort((a: any, b: any) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) || a.id.localeCompare(b.id)),
            summary: { journalEntries: regularJournal.length, peopleMet: encounterEntries.length, placesVisited: placeEntries.length, hasFinalReflection: Boolean(finalReflection) }
        };
        if (finalReflection)
            catalog.finalReflection = finalReflection;
        return catalog;
    }
    TripSelectors.selectRemember = selectRemember as TripSelectorsApi["selectRemember"];
    function selectImportantNotes(snapshot: any, today: any) {
        return snapshot.journalEntries
            .filter((entry: any) => entry.type !== "final-reflection" && entry.pinnedToToday && (!entry.importantUntil || entry.importantUntil >= today))
            .sort((a: any, b: any) => b.updatedAt.localeCompare(a.updatedAt));
    }
    function taskDueDate(task: any, timeZone: any) {
        return task.dueAt ? Temporal.dateInTimeZone(new Date(task.dueAt), timeZone) : undefined;
    }
    function payableDueBy(payable: any, cutoff: any) {
        return !payable.paid && Boolean(payable.dueDate) && payable.dueDate <= cutoff;
    }
    function activeReminderCount(snapshot: any, now: any) {
        return (snapshot.itineraryEvents ?? []).filter((event: any) => {
            if (event.completed || event.reminderMinutesBefore === undefined) return false;
            const start = new Date(event.startsAt).getTime();
            const trigger = start - (event.reminderMinutesBefore ?? 0) * 60000;
            const visibleUntil = (event.reminderMinutesBefore ?? 0) === 0 ? start + 15 * 60000 : start;
            return now.getTime() >= trigger && now.getTime() <= visibleUntil;
        }).length;
    }
    function selectTripStatus(snapshot: any, trip: any, reference: any = new Date()) {
        const now = reference instanceof Date ? reference : Temporal.isoDateAtNoon(reference);
        const timeZone = trip.timeZone ?? Temporal.systemTimeZone();
        const today = Temporal.dateInTimeZone(now, timeZone);
        const temporal = Temporal.classifyTrip(trip, today);
        const phase = temporal === "upcoming" ? "departure" : temporal === "past" ? "closure" : today === trip.endDate ? "return" : "active";
        const preparation = selectPreparation(snapshot);
        const tasks = selectTasks(snapshot);
        const packing = selectPacking(snapshot);
        const money = selectMoney(snapshot, now, timeZone);
        const preparationOutstanding = preparation.items.filter((task: any) => !task.completed).length;
        const packingDepartureOutstanding = packing.entries.filter(({ tripItem }: any) => tripItem.state === "need" || tripItem.state === "ready").length;
        const packingActiveAttention = packing.entries.filter(({ tripItem }: any) => tripItem.state === "need" || tripItem.state === "ready" || tripItem.state === "packed").length;
        const returnItemOutstanding = packing.entries.filter(({ tripItem }: any) => tripItem.state === "with-me" || tripItem.state === "packed").length;
        const closureItemOutstanding = packing.entries.filter(({ tripItem }: any) => tripItem.state === "packed" || tripItem.state === "with-me" || tripItem.state === "return-packed").length;
        const openTasks = tasks.items.filter((task: any) => !task.completed);
        const departureTaskOutstanding = openTasks.filter((task: any) => { const due = taskDueDate(task, timeZone); return due !== undefined && due <= trip.startDate; }).length;
        const activeTaskOutstanding = openTasks.filter((task: any) => { const due = taskDueDate(task, timeZone); return due !== undefined && due <= today; }).length;
        const returnTaskOutstanding = openTasks.filter((task: any) => { const due = taskDueDate(task, timeZone); return due !== undefined && due <= trip.endDate; }).length;
        const closureTaskOutstanding = openTasks.length;
        const payables = money.payables.map((entry: any) => entry.payable);
        const payablesOutstanding = payables.filter((payable: any) => !payable.paid).length;
        const departurePayablesOutstanding = payables.filter((payable: any) => payableDueBy(payable, trip.startDate)).length;
        const activePayablesOutstanding = payables.filter((payable: any) => payableDueBy(payable, today)).length;
        const returnPayablesOutstanding = payables.filter((payable: any) => !payable.paid && (!payable.dueDate || payable.dueDate <= trip.endDate)).length;
        const dueHabits = phase === "active" ? habitStatuses(snapshot.habits ?? [], snapshot.habitCheckIns ?? [], today, true) : [];
        const habitsOutstanding = dueHabits.filter((habit: any) => habit.due && !habit.satisfied).length;
        const remindersOutstanding = phase === "active" ? activeReminderCount(snapshot, now) : 0;
        const overBudget = phase === "active" && money.summary.remaining !== undefined && money.summary.remaining < 0;
        const issues: any[] = [];
        let status = "in-progress";
        if (phase === "departure") {
            if (preparationOutstanding) issues.push(`${preparationOutstanding} preparation ${preparationOutstanding === 1 ? "task" : "tasks"}`);
            if (packingDepartureOutstanding) issues.push(`${packingDepartureOutstanding} ${packingDepartureOutstanding === 1 ? "item" : "items"} not departure-ready`);
            if (departureTaskOutstanding) issues.push(`${departureTaskOutstanding} ${departureTaskOutstanding === 1 ? "task" : "tasks"} due by departure`);
            if (departurePayablesOutstanding) issues.push(`${departurePayablesOutstanding} ${departurePayablesOutstanding === 1 ? "payment" : "payments"} due by departure`);
            const relevantTotal = preparation.items.length + packing.entries.length
                + tasks.items.filter((task: any) => { const due = taskDueDate(task, timeZone); return due !== undefined && due <= trip.startDate; }).length
                + payables.filter((payable: any) => Boolean(payable.dueDate) && payable.dueDate <= trip.startDate).length;
            status = relevantTotal === 0 ? "not-started" : issues.length === 0 ? "ready" : "needs-attention";
        }
        else if (phase === "active") {
            if (preparationOutstanding) issues.push(`${preparationOutstanding} unresolved preparation ${preparationOutstanding === 1 ? "item" : "items"}`);
            if (activeTaskOutstanding) issues.push(`${activeTaskOutstanding} due ${activeTaskOutstanding === 1 ? "task" : "tasks"}`);
            if (habitsOutstanding) issues.push(`${habitsOutstanding} due ${habitsOutstanding === 1 ? "habit" : "habits"}`);
            if (packingActiveAttention) issues.push(`${packingActiveAttention} ${packingActiveAttention === 1 ? "item needs" : "items need"} attention`);
            if (remindersOutstanding) issues.push(`${remindersOutstanding} active ${remindersOutstanding === 1 ? "reminder" : "reminders"}`);
            if (activePayablesOutstanding) issues.push(`${activePayablesOutstanding} due ${activePayablesOutstanding === 1 ? "payment" : "payments"}`);
            if (overBudget) issues.push("trip budget exceeded");
            status = issues.length ? "needs-attention" : "in-progress";
        }
        else if (phase === "return") {
            if (returnItemOutstanding) issues.push(`${returnItemOutstanding} ${returnItemOutstanding === 1 ? "item" : "items"} still need return action`);
            if (returnTaskOutstanding) issues.push(`${returnTaskOutstanding} ${returnTaskOutstanding === 1 ? "task" : "tasks"} due by return`);
            if (returnPayablesOutstanding) issues.push(`${returnPayablesOutstanding} ${returnPayablesOutstanding === 1 ? "payment" : "payments"} due by return`);
            status = issues.length ? "needs-attention" : "ready";
        }
        else {
            if (closureItemOutstanding) issues.push(`${closureItemOutstanding} carried ${closureItemOutstanding === 1 ? "item is" : "items are"} not confirmed home`);
            if (closureTaskOutstanding) issues.push(`${closureTaskOutstanding} open ${closureTaskOutstanding === 1 ? "task" : "tasks"}`);
            if (payablesOutstanding) issues.push(`${payablesOutstanding} outstanding ${payablesOutstanding === 1 ? "payment" : "payments"}`);
            status = issues.length ? "needs-attention" : "complete";
        }
        return {
            status, phase, issues,
            preparationTotal: preparation.items.length, preparationOutstanding,
            packingTotal: packing.entries.length,
            packingOutstanding: phase === "departure" ? packingDepartureOutstanding : phase === "active" ? packingActiveAttention : phase === "return" ? returnItemOutstanding : closureItemOutstanding,
            tasksTotal: tasks.items.length,
            tasksOutstanding: phase === "departure" ? departureTaskOutstanding : phase === "active" ? activeTaskOutstanding : phase === "return" ? returnTaskOutstanding : closureTaskOutstanding,
            habitsOutstanding, remindersOutstanding,
            payablesTotal: payables.length,
            payablesOutstanding: phase === "departure" ? departurePayablesOutstanding : phase === "active" ? activePayablesOutstanding : phase === "return" ? returnPayablesOutstanding : payablesOutstanding,
            spentToday: money.summary.spentToday,
            remainingBudget: money.summary.remaining
        };
    }
    function inHabitPeriod(checkInDate: any, referenceDate: any, cadence: any) {
        if (cadence === "daily" || cadence === "flexible")
            return checkInDate === referenceDate;
        const start = Temporal.startOfIsoWeek(referenceDate);
        const end = Temporal.addDays(start, 6);
        return checkInDate >= start && checkInDate <= end;
    }
    function habitStatuses(habits: any, checkIns: any, today: any, active: any) {
        const rank: any = { daily: 0, weekly: 1, flexible: 2 };
        return [...habits]
            .sort((a: any, b: any) => rank[a.cadence] - rank[b.cadence] || a.title.localeCompare(b.title, undefined, { sensitivity: "base" }))
            .map((habit: any) => ({
            habit,
            satisfied: checkIns.some((checkIn: any) => checkIn.habitId === habit.id && inHabitPeriod(checkIn.date, today, habit.cadence)),
            due: active && habit.cadence !== "flexible",
            periodLabel: habit.cadence === "daily" ? "Today" : habit.cadence === "weekly" ? "This week" : "Optional today"
        }));
    }
    function selectTravel(snapshot: any, trip: any, now: any) {
        const timeZone = trip.timeZone ?? Temporal.systemTimeZone();
        const today = Temporal.dateInTimeZone(now, timeZone);
        const preparation = selectPreparation(snapshot);
        const tasks = selectTasks(snapshot);
        const packing = selectPacking(snapshot);
        const itinerary = selectItinerary(snapshot, now, trip);
        const goalsHabits = selectGoalsHabits(snapshot);
        const money = selectMoney(snapshot, now, timeZone);
        const tripStatus = selectTripStatus(snapshot, trip, now);
        const importantNotes = selectImportantNotes(snapshot, today);
        const status = Temporal.classifyTrip(trip, today);
        const active = status === "active";
        const todayEvents = itinerary.entries.filter((entry: any) => Temporal.dateInTimeZone(new Date(entry.event.startsAt), entry.timeZone) === today);
        const upcoming = itinerary.entries.filter((entry: any) => !entry.event.completed && new Date(entry.event.startsAt).getTime() >= now.getTime());
        const upcomingEvents = upcoming.filter((entry: any) => Temporal.dateInTimeZone(new Date(entry.event.startsAt), entry.timeZone) !== today).slice(0, 4);
        const preparationOutstanding = preparation.items.filter((task: any) => !task.completed);
        const preparationCompleted = preparation.items.filter((task: any) => task.completed);
        const tasksOutstanding = tasks.items.filter((task: any) => !task.completed);
        const tasksCompleted = tasks.items.filter((task: any) => task.completed);
        const goalsOutstanding = goalsHabits.goals.filter((goal: any) => !goal.completed);
        const goalsCompleted = goalsHabits.goals.filter((goal: any) => goal.completed);
        const habits = habitStatuses(goalsHabits.habits, snapshot.habitCheckIns, today, active);
        const packingAttention = packing.entries.filter(({ tripItem }: any) => tripItem.state === "need" || tripItem.state === "ready" || tripItem.state === "packed");
        const withMe = packing.entries.filter(({ tripItem }: any) => tripItem.state === "with-me");
        const activeReminders = itinerary.entries
            .filter((entry: any) => !entry.event.completed && entry.event.reminderMinutesBefore !== undefined)
            .map((entry: any) => {
            const start = new Date(entry.event.startsAt).getTime();
            const reminderMinutes = entry.event.reminderMinutesBefore ?? 0;
            const trigger = start - reminderMinutes * 60000;
            const visibleUntil = reminderMinutes === 0 ? start + 15 * 60000 : start;
            if (now.getTime() < trigger || now.getTime() > visibleUntil) return null;
            return { entry, triggerAt: new Date(trigger).toISOString(), minutesUntilStart: Math.max(0, Math.ceil((start - now.getTime()) / 60000)) };
        })
            .filter((item: any) => item !== null)
            .sort((a: any, b: any) => a.entry.event.startsAt.localeCompare(b.entry.event.startsAt));
        const duePayables = money.payables.filter(({ payable }: any) => !payable.paid && Boolean(payable.dueDate) && payable.dueDate <= today);
        const dueHabits = habits.filter((habit: any) => habit.due);
        const summary: any = {
            taskCount: tasksOutstanding.length,
            goalCount: goalsOutstanding.length,
            preparationAttentionCount: preparationOutstanding.length,
            habitsDue: dueHabits.length,
            habitsSatisfied: dueHabits.filter((habit: any) => habit.satisfied).length,
            itemAttentionCount: packingAttention.length,
            withMeCount: withMe.length,
            reminderCount: activeReminders.length,
            importantNoteCount: importantNotes.length,
            spentToday: money.summary.spentToday,
            payableDueCount: duePayables.length
        };
        if (money.summary.remaining !== undefined) summary.remainingBudget = money.summary.remaining;
        if (upcoming[0]) summary.nextEvent = upcoming[0];
        const context: any = { status, today, dayCount: Temporal.dayDistance(trip.startDate, trip.endDate) + 1 };
        if (active) context.dayNumber = Temporal.dayDistance(trip.startDate, today) + 1;
        return { trip, context, summary, todayEvents, upcomingEvents, preparationOutstanding, preparationCompleted, tasksOutstanding, tasksCompleted, goalsOutstanding, goalsCompleted, habits, packingAttention, withMe, activeReminders, importantNotes, duePayables, money, tripStatus };
    }
    TripSelectors.selectTravel = selectTravel as unknown as TripSelectorsApi["selectTravel"];
    function selectReturn(snapshot: any, trip: any, now: any) {
        const timeZone = trip.timeZone ?? Temporal.systemTimeZone();
        const tasks = selectTasks(snapshot);
        const packing = selectPacking(snapshot);
        const itinerary = selectItinerary(snapshot, now, trip);
        const money = selectMoney(snapshot, now, timeZone);
        const today = Temporal.dateInTimeZone(now, timeZone);
        const needsReturnPacking = packing.entries.filter(({ tripItem }: any) => tripItem.state === "with-me");
        const returnPacked = packing.entries.filter(({ tripItem }: any) => tripItem.state === "return-packed");
        const home = packing.entries.filter(({ tripItem }: any) => tripItem.state === "home");
        const needsStatus = packing.entries.filter(({ tripItem }: any) => tripItem.state === "packed");
        const notCarried = packing.entries.filter(({ tripItem }: any) => tripItem.state === "need" || tripItem.state === "ready");
        const tasksOutstanding = tasks.items.filter((task: any) => !task.completed);
        const tasksCompleted = tasks.items.filter((task: any) => task.completed);
        const outstandingPayables = money.payables.filter(({ payable }: any) => !payable.paid && (!payable.dueDate || payable.dueDate <= trip.endDate));
        const duePayables = outstandingPayables.filter(({ payable }: any) => Boolean(payable.dueDate) && payable.dueDate <= trip.endDate);
        const departureEvents = itinerary.entries.filter((entry: any) => Temporal.dateInTimeZone(new Date(entry.event.startsAt), entry.timeZone) === trip.endDate);
        const trackedItems = needsStatus.length + needsReturnPacking.length + returnPacked.length + home.length;
        const obligations = tasksOutstanding.length + outstandingPayables.length;
        const attention = needsStatus.length + needsReturnPacking.length + returnPacked.length + tasksOutstanding.length + outstandingPayables.length;
        return {
            trip,
            context: { status: Temporal.classifyTrip(trip, today), today, dayOffset: Temporal.dayDistance(today, trip.endDate) },
            summary: { toPack: needsReturnPacking.length, returnPacked: returnPacked.length, home: home.length, trackedItems, needsStatus: needsStatus.length, obligations, paymentCount: outstandingPayables.length, reconciliationPercent: trackedItems === 0 ? 100 : Math.round((home.length / trackedItems) * 100), clear: attention === 0 },
            needsReturnPacking, returnPacked, home, needsStatus, notCarried, tasksOutstanding, tasksCompleted, outstandingPayables, duePayables, departureEvents, money
        };
    }
    TripSelectors.selectReturn = selectReturn as TripSelectorsApi["selectReturn"];
    function selectTripHeader(snapshot: any, trip: any, now: any) {
        return { tripStatus: selectTripStatus(snapshot, trip, now), money: selectMoney(snapshot, now, trip.timeZone ?? Temporal.systemTimeZone()) };
    }
    TripSelectors.selectTripHeader = selectTripHeader as unknown as TripSelectorsApi["selectTripHeader"];
    function selectToday(snapshot: any, trip: any, now: any) {
        return selectTravel(snapshot, trip, now);
    }
    TripSelectors.selectToday = selectToday as unknown as TripSelectorsApi["selectToday"];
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
        const snapshots = await this.loader.loadMany(trips.map((trip: any) => trip.id), "today");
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

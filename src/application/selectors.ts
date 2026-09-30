import type {
  ExpenseCategory,
  ExpenseCategoryId,
  Expense,
  ExpenseId,
  Habit,
  HabitCheckIn,
  ISODate,
  ISOInstant,
  JournalEntry,
  Person,
  PersonId,
  Place,
  PlaceId,
  Document,
  DocumentId,
  Trip,
  TripItemState,
  TripMoneySettings,
  CategoryBudget,
  CurrencyCode,
  ItemId,
  Item,
} from "../domain";
import type { TripSnapshot } from "./contracts";
import { Completion, ItemCategories, Temporal } from "./foundation";
import type {
  GoalRecord,
  GoalsHabitsCatalog,
  HabitStatus,
  ItineraryCatalog,
  ItineraryEntry,
  MoneyCatalog,
  MoneyCategorySummary,
  MoneyExpenseEntry,
  MoneyPayableEntry,
  PackingCatalog,
  PackingEntry,
  PreparationCatalog,
  PreparationRecord,
  RememberCatalog,
  ReturnCatalog,
  TaskCatalog,
  TaskRecord,
  TravelCatalog,
  TravelReminder,
  TripStatusModel,
} from "./services/models";

export type TaskSelectorCatalog = Omit<TaskCatalog, "timeZone">;

export interface TripHeaderReadModel {
    readonly tripStatus: TripStatusModel;
    readonly money: MoneyCatalog;
}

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
type StatusSelectorSnapshot = PreparationSelectorSnapshot & TaskSelectorSnapshot & PackingSelectorSnapshot & MoneySelectorSnapshot
    & Pick<TripSnapshot, "habits" | "habitCheckIns" | "itineraryEvents">;

export interface TripSelectorsApi {
    selectPreparation(snapshot: PreparationSelectorSnapshot): PreparationCatalog;
    selectTasks(snapshot: TaskSelectorSnapshot): TaskSelectorCatalog;
    selectPacking(snapshot: PackingSelectorSnapshot): PackingCatalog;
    selectGoalsHabits(snapshot: GoalsHabitsSelectorSnapshot): GoalsHabitsCatalog;
    selectMoneySummary(snapshot: MoneySelectorSnapshot, now: Date, timeZone?: string): MoneyCatalog;
    selectItinerary(snapshot: ItinerarySelectorSnapshot, now: Date, trip: Pick<Trip, "timeZone">): ItineraryCatalog;
    selectRemember(snapshot: RememberSelectorSnapshot, trip: Pick<Trip, "timeZone">): RememberCatalog;
    selectTripStatus(snapshot: StatusSelectorSnapshot, trip: Trip, reference?: Date | string): TripStatusModel;
    selectTravel(snapshot: TripSnapshot, trip: Trip, now: Date): TravelCatalog;
    selectReturn(snapshot: TripSnapshot, trip: Trip, now: Date): ReturnCatalog;
    selectTripHeader(snapshot: TripSnapshot, trip: Trip, now: Date): TripHeaderReadModel;
    selectToday(snapshot: TripSnapshot, trip: Trip, now: Date): TravelCatalog;
}

export const PACKING_STATE_ORDER: readonly TripItemState[] = ["need", "ready", "packed", "with-me", "return-packed", "home"];
const FAR_FUTURE_INSTANT = "9999-12-31T23:59:59.999Z";
const FAR_FUTURE_DATE = "9999-12-31";

const byText = (a: string, b: string): number => a.localeCompare(b, undefined, { sensitivity: "base" });
const openFirst = (a: { readonly completed: boolean }, b: { readonly completed: boolean }): number =>
    a.completed === b.completed ? 0 : a.completed ? 1 : -1;
const byName = <T extends { readonly name: string; readonly id: string }>(a: T, b: T): number => byText(a.name, b.name) || a.id.localeCompare(b.id);
const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;
/** Decided items in the given states. "Maybe" items are undecided and never count. */
const inStates = (...states: TripItemState[]) => (entry: PackingEntry): boolean => !entry.tripItem.maybe && states.includes(entry.tripItem.state);
const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);

function indexById<K extends string, T extends { readonly id: K }>(records: readonly T[]): Map<K, T> {
    return new Map(records.map((record) => [record.id, record]));
}

function present<T>(value: T | undefined | null): value is T {
    return value !== undefined && value !== null;
}

export function selectPreparation(snapshot: PreparationSelectorSnapshot): PreparationCatalog {
    const items: PreparationRecord[] = [...snapshot.preparationTasks].sort((a, b) =>
        openFirst(a, b) || a.createdAt.localeCompare(b.createdAt) || byText(a.title, b.title));
    const base = Completion.summarize(items);
    return {
        items,
        summary: { total: base.total, completed: base.completed, outstanding: base.outstanding, completionPercent: base.percent, complete: base.complete },
    };
}

export function selectTasks(snapshot: TaskSelectorSnapshot): TaskSelectorCatalog {
    const important = (task: TaskRecord) => task.priority === "important";
    const items: TaskRecord[] = [...snapshot.tasks].sort((a, b) =>
        openFirst(a, b)
        || (important(a) === important(b) ? 0 : important(a) ? -1 : 1)
        || (a.dueAt ?? FAR_FUTURE_INSTANT).localeCompare(b.dueAt ?? FAR_FUTURE_INSTANT)
        || a.createdAt.localeCompare(b.createdAt)
        || byText(a.title, b.title));
    const base = Completion.summarize(items);
    return {
        items,
        summary: {
            total: base.total,
            completed: base.completed,
            outstanding: base.outstanding,
            completionPercent: base.percent,
            importantOutstanding: items.filter((task) => !task.completed && important(task)).length,
            scheduledOutstanding: items.filter((task) => !task.completed && Boolean(task.dueAt)).length,
            complete: base.complete,
        },
    };
}

export function emptyPackingCounts(): Record<TripItemState, number> {
    return { need: 0, ready: 0, packed: 0, "with-me": 0, "return-packed": 0, home: 0 };
}

/**
 * The order of a list on paper: a written-out list keeps its positions, and anything
 * added afterwards follows in the order it was added.
 */
function writtenOrder(a: PackingEntry, b: PackingEntry): number {
    const pa = a.tripItem.position;
    const pb = b.tripItem.position;
    if (pa !== undefined && pb !== undefined && pa !== pb) return pa - pb;
    if (pa !== undefined && pb === undefined) return -1;
    if (pa === undefined && pb !== undefined) return 1;
    return a.tripItem.createdAt.localeCompare(b.tripItem.createdAt) || byText(a.item.name, b.item.name);
}

export function selectPacking(snapshot: PackingSelectorSnapshot): PackingCatalog {
    const itemsById = indexById<ItemId, Item>(snapshot.items);
    const entries: PackingEntry[] = snapshot.tripItems
        .map((tripItem) => {
            const item = itemsById.get(tripItem.itemId);
            return item ? { item, tripItem } : undefined;
        })
        .filter(present)
        // Kept in the order they were written, the way a list on paper reads.
        .sort(writtenOrder);
    const onTripIds = new Set(entries.map((entry) => entry.item.id));
    const counts = emptyPackingCounts();
    const decided = entries.filter((entry) => !entry.tripItem.maybe);
    decided.forEach(({ tripItem }) => { counts[tripItem.state] += 1; });
    const total = decided.length;
    const notPacked = counts.need + counts.ready;
    const departureReady = total - notPacked;
    return {
        entries,
        library: [...snapshot.items]
            .sort((a, b) => byText(ItemCategories.value(a), ItemCategories.value(b)) || byText(a.name, b.name))
            .map((item) => ({ item, onTrip: onTripIds.has(item.id) })),
        categories: ItemCategories.list(snapshot.items),
        summary: { total, notPacked, departureReady, completionPercent: total === 0 ? 0 : Math.round((departureReady / total) * 100), counts },
    };
}

const CADENCE_RANK: Readonly<Record<Habit["cadence"], number>> = { daily: 0, weekly: 1, flexible: 2 };

export function selectGoalsHabits(snapshot: GoalsHabitsSelectorSnapshot): GoalsHabitsCatalog {
    const goals: GoalRecord[] = [...snapshot.goals].sort((a, b) => openFirst(a, b) || a.createdAt.localeCompare(b.createdAt) || byText(a.title, b.title));
    const habits = [...snapshot.habits].sort((a, b) =>
        (CADENCE_RANK[a.cadence] - CADENCE_RANK[b.cadence]) || a.createdAt.localeCompare(b.createdAt) || byText(a.title, b.title));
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
            dailyHabits: habits.filter((habit) => habit.cadence === "daily").length,
            weeklyHabits: habits.filter((habit) => habit.cadence === "weekly").length,
            flexibleHabits: habits.filter((habit) => habit.cadence === "flexible").length,
        },
    };
}

export function selectMoneySummary(snapshot: MoneySelectorSnapshot, now: Date, timeZone: string = Temporal.systemTimeZone()): MoneyCatalog {
    if (snapshot.moneyCatalog)
        return snapshot.moneyCatalog;
    const settings: TripMoneySettings = snapshot.moneySettings ?? {
        tripId: snapshot.tripId,
        currency: (snapshot.defaultCurrency || "INR") as CurrencyCode,
        createdAt: now.toISOString() as ISOInstant,
        updatedAt: now.toISOString() as ISOInstant,
    };
    const categoryById = indexById<ExpenseCategoryId, ExpenseCategory>(snapshot.expenseCategories);
    const expenseById = indexById<ExpenseId, Expense>(snapshot.expenses);
    const expenses: MoneyExpenseEntry[] = snapshot.expenses
        .map((expense): MoneyExpenseEntry => {
            const category = expense.categoryId ? categoryById.get(expense.categoryId) : undefined;
            return category ? { expense, category } : { expense };
        })
        .sort((a, b) => b.expense.occurredOn.localeCompare(a.expense.occurredOn) || b.expense.createdAt.localeCompare(a.expense.createdAt));
    const payables: MoneyPayableEntry[] = snapshot.payables
        .map((payable): MoneyPayableEntry => {
            const category = payable.categoryId ? categoryById.get(payable.categoryId) : undefined;
            const linkedExpense = payable.expenseId ? expenseById.get(payable.expenseId) : undefined;
            return { payable, ...(category ? { category } : {}), ...(linkedExpense ? { linkedExpense } : {}) };
        })
        .sort((a, b) =>
            (Number(a.payable.paid) - Number(b.payable.paid))
            || (a.payable.dueDate ?? FAR_FUTURE_DATE).localeCompare(b.payable.dueDate ?? FAR_FUTURE_DATE)
            || a.payable.title.localeCompare(b.payable.title));
    const actualByCategory = new Map<ExpenseCategoryId, number>();
    let uncategorizedActual = 0;
    snapshot.expenses.forEach((expense) => {
        if (!expense.categoryId)
            uncategorizedActual += expense.amount;
        else
            actualByCategory.set(expense.categoryId, (actualByCategory.get(expense.categoryId) ?? 0) + expense.amount);
    });
    const budgetByCategory = new Map<ExpenseCategoryId, CategoryBudget>(snapshot.categoryBudgets.map((budget) => [budget.categoryId, budget]));
    const relevantCategoryIds = new Set<ExpenseCategoryId>([
        ...snapshot.categoryBudgets.map((budget) => budget.categoryId),
        ...snapshot.expenses.flatMap((expense) => expense.categoryId ? [expense.categoryId] : []),
    ]);
    const categorySummaries: MoneyCategorySummary[] = [...relevantCategoryIds]
        .map((categoryId): MoneyCategorySummary | undefined => {
            const category = categoryById.get(categoryId);
            if (!category)
                return undefined;
            const budget = budgetByCategory.get(categoryId);
            const actual = actualByCategory.get(categoryId) ?? 0;
            return { category, actual, ...(budget ? { budget, remaining: budget.amount - actual } : {}) };
        })
        .filter(present)
        .sort((a, b) => byText(a.category.name, b.category.name));
    const categoryManagement = snapshot.expenseCategories
        .map((category) => {
            const budgetCount = snapshot.categoryBudgets.filter((budget) => budget.categoryId === category.id).length;
            const expenseCount = snapshot.expenses.filter((expense) => expense.categoryId === category.id).length;
            const payableCount = snapshot.payables.filter((payable) => payable.categoryId === category.id).length;
            return { category, budgetCount, expenseCount, payableCount, referenceCount: budgetCount + expenseCount + payableCount };
        })
        .sort((a, b) => byText(a.category.name, b.category.name));
    const actual = sum(snapshot.expenses.map((expense) => expense.amount));
    const today = Temporal.dateInTimeZone(now, timeZone);
    const outstandingPayables = snapshot.payables.filter((payable) => !payable.paid);
    return {
        tripId: snapshot.tripId,
        settings,
        expenses,
        payables,
        categories: [...snapshot.expenseCategories].sort((a, b) => byText(a.name, b.name)),
        categorySummaries,
        categoryManagement,
        uncategorizedActual,
        currencyLocked: settings.budgetAmount !== undefined || snapshot.categoryBudgets.length > 0 || snapshot.expenses.length > 0 || snapshot.payables.length > 0,
        summary: {
            actual,
            allocated: sum(snapshot.categoryBudgets.map((budget) => budget.amount)),
            spentToday: sum(snapshot.expenses.filter((expense) => expense.occurredOn === today).map((expense) => expense.amount)),
            payableCount: outstandingPayables.length,
            payableAmount: sum(outstandingPayables.map((payable) => payable.amount ?? 0)),
            ...(settings.budgetAmount !== undefined ? { planned: settings.budgetAmount, remaining: settings.budgetAmount - actual } : {}),
        },
    };
}

export function selectItinerary(snapshot: ItinerarySelectorSnapshot, now: Date, trip: Pick<Trip, "timeZone">): ItineraryCatalog {
    const timeZone = trip.timeZone ?? Temporal.systemTimeZone();
    const money = selectMoneySummary(snapshot, now, timeZone);
    const peopleById = indexById<PersonId, Person>(snapshot.people);
    const documentsById = indexById<DocumentId, Document>(snapshot.documents);
    const expensesById = new Map(money.expenses.map((entry) => [entry.expense.id, entry]));
    const events = [...snapshot.itineraryEvents].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    const entries: ItineraryEntry[] = events.map((event) => ({
        event,
        timeZone: Temporal.resolveEventTimeZone(event, trip),
        people: event.personIds.map((id) => peopleById.get(id)).filter(present),
        documents: event.documentIds.map((id) => documentsById.get(id)).filter(present),
        expenses: (event.expenseIds ?? []).map((id) => expensesById.get(id)).filter(present),
    }));
    const nowIso = now.toISOString();
    const upcoming = events.filter((event) => !event.completed && event.startsAt >= nowIso);
    const next = upcoming[0];
    return {
        entries,
        peopleOptions: [...snapshot.people].sort(byName),
        expenseOptions: money.expenses,
        summary: {
            total: events.length,
            completed: events.filter((event) => Boolean(event.completed)).length,
            upcoming: upcoming.length,
            past: events.filter((event) => event.startsAt < nowIso).length,
            ...(next ? { nextStartsAt: next.startsAt, nextTimeZone: Temporal.resolveEventTimeZone(next, trip) } : {}),
        },
        timeZone,
    };
}

export function selectRemember(snapshot: RememberSelectorSnapshot, trip: Pick<Trip, "timeZone">): RememberCatalog {
    const peopleById = indexById<PersonId, Person>(snapshot.people);
    const placesById = indexById<PlaceId, Place>(snapshot.places);
    const journal = [...snapshot.journalEntries].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
    const finalReflection = journal.find((entry) => entry.type === "final-reflection");
    const journalEntries = journal.filter((entry) => entry.type !== "final-reflection");
    const newestFirst = (a: { occurredAt?: string; createdAt: string }, b: { occurredAt?: string; createdAt: string }) =>
        (b.occurredAt ?? b.createdAt).localeCompare(a.occurredAt ?? a.createdAt);
    const encounters = snapshot.encounters
        .map((encounter) => {
            const person = peopleById.get(encounter.personId);
            return person ? { encounter, person } : undefined;
        })
        .filter(present)
        .sort((a, b) => newestFirst(a.encounter, b.encounter));
    const places = snapshot.placeVisits
        .map((visit) => {
            const place = placesById.get(visit.placeId);
            return place ? { visit, place } : undefined;
        })
        .filter(present)
        .sort((a, b) => newestFirst(a.visit, b.visit));
    return {
        timeZone: trip.timeZone ?? Temporal.systemTimeZone(),
        journalEntries,
        encounters,
        places,
        peopleOptions: [...snapshot.people].sort(byName),
        placeOptions: [...snapshot.places].sort(byName),
        summary: { journalEntries: journalEntries.length, peopleMet: encounters.length, placesVisited: places.length, hasFinalReflection: Boolean(finalReflection) },
        ...(finalReflection ? { finalReflection } : {}),
    };
}

function selectImportantNotes(journalEntries: readonly JournalEntry[], today: ISODate): JournalEntry[] {
    return journalEntries
        .filter((entry) => entry.type !== "final-reflection" && entry.pinnedToToday && (!entry.importantUntil || entry.importantUntil >= today))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function taskDueDate(task: TaskRecord, timeZone: string): ISODate | undefined {
    return task.dueAt ? Temporal.dateInTimeZone(new Date(task.dueAt), timeZone) : undefined;
}

const dueBy = (task: TaskRecord, timeZone: string, cutoff: string): boolean => {
    const due = taskDueDate(task, timeZone);
    return due !== undefined && due <= cutoff;
};

interface ReminderWindow {
    readonly startMs: number;
    readonly triggerMs: number;
    readonly visibleUntilMs: number;
}

/** When a reminder shows: from its trigger until the event starts (or 15 minutes after, for "at event time"). */
export function reminderWindow(event: { readonly startsAt: string; readonly reminderMinutesBefore?: number }): ReminderWindow {
    const startMs = new Date(event.startsAt).getTime();
    const minutes = event.reminderMinutesBefore ?? 0;
    return { startMs, triggerMs: startMs - minutes * 60000, visibleUntilMs: minutes === 0 ? startMs + 15 * 60000 : startMs };
}

function reminderIsActive(event: { readonly completed: boolean; readonly startsAt: string; readonly reminderMinutesBefore?: number }, now: Date): boolean {
    if (event.completed || event.reminderMinutesBefore === undefined) return false;
    const window = reminderWindow(event);
    return now.getTime() >= window.triggerMs && now.getTime() <= window.visibleUntilMs;
}

export function inHabitPeriod(checkInDate: string, referenceDate: string, cadence: Habit["cadence"]): boolean {
    if (cadence === "daily" || cadence === "flexible")
        return checkInDate === referenceDate;
    const start = Temporal.startOfIsoWeek(referenceDate);
    const end = Temporal.addDays(start, 6);
    return checkInDate >= start && checkInDate <= end;
}

export function habitStatuses(habits: readonly Habit[], checkIns: readonly HabitCheckIn[], today: ISODate, active: boolean): HabitStatus[] {
    return [...habits]
        .sort((a, b) => (CADENCE_RANK[a.cadence] - CADENCE_RANK[b.cadence]) || byText(a.title, b.title))
        .map((habit) => ({
            habit,
            satisfied: checkIns.some((checkIn) => checkIn.habitId === habit.id && inHabitPeriod(checkIn.date, today, habit.cadence)),
            due: active && habit.cadence !== "flexible",
            periodLabel: habit.cadence === "daily" ? "Today" : habit.cadence === "weekly" ? "This week" : "Optional today",
        }));
}

export function selectTripStatus(snapshot: StatusSelectorSnapshot, trip: Trip, reference: Date | string = new Date()): TripStatusModel {
    const now = reference instanceof Date ? reference : Temporal.isoDateAtNoon(reference);
    const timeZone = trip.timeZone ?? Temporal.systemTimeZone();
    const today = Temporal.dateInTimeZone(now, timeZone);
    const temporal = Temporal.classifyTrip(trip, today);
    const phase: TripStatusModel["phase"] = temporal === "upcoming" ? "departure" : temporal === "past" ? "closure" : today === trip.endDate ? "return" : "active";
    const preparation = selectPreparation(snapshot);
    const tasks = selectTasks(snapshot);
    const packing = selectPacking(snapshot);
    const money = selectMoneySummary(snapshot, now, timeZone);
    const preparationOutstanding = preparation.items.filter((task) => !task.completed).length;
    const packingOutstandingByPhase = {
        departure: packing.entries.filter(inStates("need", "ready")).length,
        active: packing.entries.filter(inStates("need", "ready", "packed")).length,
        return: packing.entries.filter(inStates("with-me", "packed")).length,
        closure: packing.entries.filter(inStates("packed", "with-me", "return-packed")).length,
    };
    const openTasks = tasks.items.filter((task) => !task.completed);
    const tasksOutstandingByPhase = {
        departure: openTasks.filter((task) => dueBy(task, timeZone, trip.startDate)).length,
        active: openTasks.filter((task) => dueBy(task, timeZone, today)).length,
        return: openTasks.filter((task) => dueBy(task, timeZone, trip.endDate)).length,
        closure: openTasks.length,
    };
    const payables = money.payables.map((entry) => entry.payable);
    const unpaidDueBy = (cutoff: string) => payables.filter((payable) => !payable.paid && Boolean(payable.dueDate) && (payable.dueDate ?? "") <= cutoff).length;
    const payablesOutstandingByPhase = {
        departure: unpaidDueBy(trip.startDate),
        active: unpaidDueBy(today),
        return: payables.filter((payable) => !payable.paid && (!payable.dueDate || payable.dueDate <= trip.endDate)).length,
        closure: payables.filter((payable) => !payable.paid).length,
    };
    const habitsOutstanding = phase === "active"
        ? habitStatuses(snapshot.habits, snapshot.habitCheckIns, today, true).filter((habit) => habit.due && !habit.satisfied).length
        : 0;
    const remindersOutstanding = phase === "active" ? snapshot.itineraryEvents.filter((event) => reminderIsActive(event, now)).length : 0;
    const overBudget = phase === "active" && money.summary.remaining !== undefined && money.summary.remaining < 0;
    const packingOutstanding = packingOutstandingByPhase[phase];
    const tasksOutstanding = tasksOutstandingByPhase[phase];
    const payablesOutstanding = payablesOutstandingByPhase[phase];
    const issues: string[] = [];
    let status: TripStatusModel["status"];
    if (phase === "departure") {
        if (preparationOutstanding) issues.push(`${plural(preparationOutstanding, "preparation task", "preparation tasks")}`);
        if (packingOutstanding) issues.push(`${plural(packingOutstanding, "item", "items")} not departure-ready`);
        if (tasksOutstanding) issues.push(`${plural(tasksOutstanding, "task", "tasks")} due by departure`);
        if (payablesOutstanding) issues.push(`${plural(payablesOutstanding, "payment", "payments")} due by departure`);
        const relevantTotal = preparation.items.length + packing.summary.total
            + tasks.items.filter((task) => dueBy(task, timeZone, trip.startDate)).length
            + payables.filter((payable) => Boolean(payable.dueDate) && (payable.dueDate ?? "") <= trip.startDate).length;
        status = relevantTotal === 0 ? "not-started" : issues.length === 0 ? "ready" : "needs-attention";
    }
    else if (phase === "active") {
        if (preparationOutstanding) issues.push(`${preparationOutstanding} unresolved preparation ${preparationOutstanding === 1 ? "item" : "items"}`);
        if (tasksOutstanding) issues.push(`${tasksOutstanding} due ${tasksOutstanding === 1 ? "task" : "tasks"}`);
        if (habitsOutstanding) issues.push(`${habitsOutstanding} due ${habitsOutstanding === 1 ? "habit" : "habits"}`);
        if (packingOutstanding) issues.push(`${packingOutstanding} ${packingOutstanding === 1 ? "item needs" : "items need"} attention`);
        if (remindersOutstanding) issues.push(`${remindersOutstanding} active ${remindersOutstanding === 1 ? "reminder" : "reminders"}`);
        if (payablesOutstanding) issues.push(`${payablesOutstanding} due ${payablesOutstanding === 1 ? "payment" : "payments"}`);
        if (overBudget) issues.push("trip budget exceeded");
        status = issues.length ? "needs-attention" : "in-progress";
    }
    else if (phase === "return") {
        if (packingOutstanding) issues.push(`${plural(packingOutstanding, "item", "items")} still need return action`);
        if (tasksOutstanding) issues.push(`${plural(tasksOutstanding, "task", "tasks")} due by return`);
        if (payablesOutstanding) issues.push(`${plural(payablesOutstanding, "payment", "payments")} due by return`);
        status = issues.length ? "needs-attention" : "ready";
    }
    else {
        if (packingOutstanding) issues.push(`${packingOutstanding} carried ${packingOutstanding === 1 ? "item is" : "items are"} not confirmed home`);
        if (tasksOutstanding) issues.push(`${tasksOutstanding} open ${tasksOutstanding === 1 ? "task" : "tasks"}`);
        if (payablesOutstanding) issues.push(`${payablesOutstanding} outstanding ${payablesOutstanding === 1 ? "payment" : "payments"}`);
        status = issues.length ? "needs-attention" : "complete";
    }
    return {
        status, phase, issues,
        preparationTotal: preparation.items.length,
        preparationOutstanding,
        packingTotal: packing.summary.total,
        packingOutstanding,
        tasksTotal: tasks.items.length,
        tasksOutstanding,
        habitsOutstanding,
        remindersOutstanding,
        payablesTotal: payables.length,
        payablesOutstanding,
        spentToday: money.summary.spentToday,
        ...(money.summary.remaining !== undefined ? { remainingBudget: money.summary.remaining } : {}),
    };
}

export function selectTravel(snapshot: TripSnapshot, trip: Trip, now: Date): TravelCatalog {
    const timeZone = trip.timeZone ?? Temporal.systemTimeZone();
    const today = Temporal.dateInTimeZone(now, timeZone);
    const preparation = selectPreparation(snapshot);
    const tasks = selectTasks(snapshot);
    const packing = selectPacking(snapshot);
    const itinerary = selectItinerary(snapshot, now, trip);
    const goalsHabits = selectGoalsHabits(snapshot);
    const money = selectMoneySummary(snapshot, now, timeZone);
    const tripStatus = selectTripStatus(snapshot, trip, now);
    const importantNotes = selectImportantNotes(snapshot.journalEntries, today);
    const status = Temporal.classifyTrip(trip, today);
    const active = status === "active";
    const eventDate = (entry: ItineraryEntry) => Temporal.dateInTimeZone(new Date(entry.event.startsAt), entry.timeZone);
    const todayEvents = itinerary.entries.filter((entry) => eventDate(entry) === today);
    const upcoming = itinerary.entries.filter((entry) => !entry.event.completed && new Date(entry.event.startsAt).getTime() >= now.getTime());
    const upcomingEvents = upcoming.filter((entry) => eventDate(entry) !== today).slice(0, 4);
    const habits = habitStatuses(goalsHabits.habits, snapshot.habitCheckIns, today, active);
    const packingAttention = packing.entries.filter(inStates("need", "ready", "packed"));
    const withMe = packing.entries.filter(inStates("with-me"));
    const activeReminders: TravelReminder[] = itinerary.entries
        .filter((entry) => reminderIsActive(entry.event, now))
        .map((entry) => {
            const window = reminderWindow(entry.event);
            return {
                entry,
                triggerAt: new Date(window.triggerMs).toISOString() as ISOInstant,
                minutesUntilStart: Math.max(0, Math.ceil((window.startMs - now.getTime()) / 60000)),
            };
        })
        .sort((a, b) => a.entry.event.startsAt.localeCompare(b.entry.event.startsAt));
    const duePayables = money.payables.filter(({ payable }) => !payable.paid && Boolean(payable.dueDate) && (payable.dueDate ?? "") <= today);
    const dueHabits = habits.filter((habit) => habit.due);
    const preparationOutstanding = preparation.items.filter((task) => !task.completed);
    const tasksOutstanding = tasks.items.filter((task) => !task.completed);
    const goalsOutstanding = goalsHabits.goals.filter((goal) => !goal.completed);
    const nextEvent = upcoming[0];
    return {
        trip,
        context: {
            status,
            today,
            dayCount: Temporal.dayDistance(trip.startDate, trip.endDate) + 1,
            ...(active ? { dayNumber: Temporal.dayDistance(trip.startDate, today) + 1 } : {}),
        },
        summary: {
            taskCount: tasksOutstanding.length,
            goalCount: goalsOutstanding.length,
            preparationAttentionCount: preparationOutstanding.length,
            habitsDue: dueHabits.length,
            habitsSatisfied: dueHabits.filter((habit) => habit.satisfied).length,
            itemAttentionCount: packingAttention.length,
            withMeCount: withMe.length,
            reminderCount: activeReminders.length,
            importantNoteCount: importantNotes.length,
            spentToday: money.summary.spentToday,
            payableDueCount: duePayables.length,
            ...(money.summary.remaining !== undefined ? { remainingBudget: money.summary.remaining } : {}),
            ...(nextEvent ? { nextEvent } : {}),
        },
        todayEvents,
        upcomingEvents,
        preparationOutstanding,
        preparationCompleted: preparation.items.filter((task) => task.completed),
        tasksOutstanding,
        tasksCompleted: tasks.items.filter((task) => task.completed),
        goalsOutstanding,
        goalsCompleted: goalsHabits.goals.filter((goal) => goal.completed),
        habits,
        packingAttention,
        withMe,
        activeReminders,
        importantNotes,
        duePayables,
        money,
        tripStatus,
    };
}

export function selectReturn(snapshot: TripSnapshot, trip: Trip, now: Date): ReturnCatalog {
    const timeZone = trip.timeZone ?? Temporal.systemTimeZone();
    const tasks = selectTasks(snapshot);
    const packing = selectPacking(snapshot);
    const itinerary = selectItinerary(snapshot, now, trip);
    const money = selectMoneySummary(snapshot, now, timeZone);
    const today = Temporal.dateInTimeZone(now, timeZone);
    const needsReturnPacking = packing.entries.filter(inStates("with-me"));
    const returnPacked = packing.entries.filter(inStates("return-packed"));
    const home = packing.entries.filter(inStates("home"));
    const needsStatus = packing.entries.filter(inStates("packed"));
    const notCarried = packing.entries.filter(inStates("need", "ready"));
    const tasksOutstanding = tasks.items.filter((task) => !task.completed);
    const outstandingPayables = money.payables.filter(({ payable }) => !payable.paid && (!payable.dueDate || payable.dueDate <= trip.endDate));
    const duePayables = outstandingPayables.filter(({ payable }) => Boolean(payable.dueDate) && (payable.dueDate ?? "") <= trip.endDate);
    const departureEvents = itinerary.entries.filter((entry) => Temporal.dateInTimeZone(new Date(entry.event.startsAt), entry.timeZone) === trip.endDate);
    const trackedItems = needsStatus.length + needsReturnPacking.length + returnPacked.length + home.length;
    const obligations = tasksOutstanding.length + outstandingPayables.length;
    const attention = needsStatus.length + needsReturnPacking.length + returnPacked.length + obligations;
    return {
        trip,
        context: { status: Temporal.classifyTrip(trip, today), today, dayOffset: Temporal.dayDistance(today, trip.endDate) },
        summary: {
            toPack: needsReturnPacking.length,
            returnPacked: returnPacked.length,
            home: home.length,
            trackedItems,
            needsStatus: needsStatus.length,
            obligations,
            paymentCount: outstandingPayables.length,
            reconciliationPercent: trackedItems === 0 ? 100 : Math.round((home.length / trackedItems) * 100),
            clear: attention === 0,
        },
        needsReturnPacking, returnPacked, home, needsStatus, notCarried,
        tasksOutstanding,
        tasksCompleted: tasks.items.filter((task) => task.completed),
        outstandingPayables, duePayables, departureEvents, money,
    };
}

export function selectTripHeader(snapshot: TripSnapshot, trip: Trip, now: Date): TripHeaderReadModel {
    return { tripStatus: selectTripStatus(snapshot, trip, now), money: selectMoneySummary(snapshot, now, trip.timeZone ?? Temporal.systemTimeZone()) };
}

export const TripSelectors: TripSelectorsApi = Object.freeze({
    selectPreparation,
    selectTasks,
    selectPacking,
    selectGoalsHabits,
    selectMoneySummary,
    selectItinerary,
    selectRemember,
    selectTripStatus,
    selectTravel,
    selectReturn,
    selectTripHeader,
    selectToday: selectTravel,
});

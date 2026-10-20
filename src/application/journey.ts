import { writingDays } from "./memories";
import { resolveClock } from "../domain/graph/time";
import { totalMoney, homeDecimal } from "./money";
import type { SumTotal } from "../domain/graph/money";
import { expandPlans, rhythmProgress, intentReminders, type IntentReminder } from "./intents";
import type { ISODate, ISOInstant, Item, JournalEntry, Trip, TripId, TripItem, TripItemState, TripWhereabouts } from "../domain";
import type { TripSnapshot } from "./contracts";
import { writeThing } from "./things/lines";
import { selectRecordingTrip } from "./journeys";
import { Temporal } from "./foundation";
import { habitStatuses, selectMoneySummary, selectPacking, selectTripStatus } from "./selectors";
import { selectSky, whereFrom, type JourneySky } from "./sky";
import type { HabitStatus, MoneyCatalog, PackingCatalog, PackingEntry, TripStatusModel, TripTemporalStatus } from "./services/models";

/** Where the traveller is in the journey. */
export type JourneyPhase = "before" | "away" | "return" | "after";

/**
 * How the belongings list behaves. Each mode has one meaningful tap:
 * pack (to pack → packed), away (packed → with me), return (with me → packed for home),
 * home (packed for home → home). Tapping a finished item undoes it.
 */
export type ThingsMode = "pack" | "away" | "return" | "home";

interface ModeRule {
    readonly pending: readonly TripItemState[];
    readonly done: readonly TripItemState[];
    readonly target: TripItemState;
    readonly undo: TripItemState;
}

export const THINGS_MODES: Readonly<Record<ThingsMode, ModeRule>> = Object.freeze({
    pack: { pending: ["need", "ready"], done: ["packed", "with-me", "return-packed", "home"], target: "packed", undo: "need" },
    away: { pending: ["packed"], done: ["with-me", "return-packed", "home"], target: "with-me", undo: "packed" },
    return: { pending: ["with-me", "packed"], done: ["return-packed", "home"], target: "return-packed", undo: "with-me" },
    home: { pending: ["return-packed", "with-me", "packed"], done: ["home"], target: "home", undo: "return-packed" },
});

const DEFAULT_MODE: Readonly<Record<JourneyPhase, ThingsMode>> = Object.freeze({
    before: "pack", away: "away", return: "return", after: "home",
});

/**
 * The mode that fits right now. Mostly the calendar decides, but if nothing has
 * left home yet (a trip added on the day), packing is still the job at hand.
 */
function suggestedMode(phase: JourneyPhase, counts: Readonly<Record<TripItemState, number>>): ThingsMode {
    const leftHome = counts["with-me"] + counts["return-packed"] + counts.home;
    if ((phase === "away" || phase === "return") && leftHome === 0 && counts.need + counts.ready > 0) return "pack";
    return DEFAULT_MODE[phase];
}

/** A group of things packed together: a pouch, a bag, a heading on a paper list. */
export interface ThingsGroup {
    readonly name: string;
    /** Everything in the group for this moment, in the order it was written. */
    readonly entries: PackingEntry[];
    readonly done: number;
    /** Decided things only; "maybe" things don't count until they're packed. */
    readonly total: number;
    readonly complete: boolean;
}

export interface ThingsView {
    readonly mode: ThingsMode;
    readonly groups: ThingsGroup[];
    /** Undecided things ("?") that could still go in. */
    readonly maybe: PackingEntry[];
    /** Items waiting for this mode's tap. */
    readonly pending: PackingEntry[];
    /** Pending things still to buy, borrow or find (only while packing). */
    readonly toGet: PackingEntry[];
    /** Items this mode considers finished. */
    readonly done: PackingEntry[];
    /** Items outside this mode, e.g. things that never left home when returning. */
    readonly aside: PackingEntry[];
    readonly lost: PackingEntry[];
    readonly total: number;
    readonly percent: number;
}

export interface TimelineEntry {
    readonly kind: "event" | "task" | "prep" | "payment";
    readonly nominal?: import("../domain/graph/recurrence").Nominal;
    readonly occurrenceDate?: ISODate;
    readonly cancelled?: boolean;
    readonly id: string;
    readonly title: string;
    readonly done: boolean;
    readonly at?: ISOInstant;
    readonly timeZone?: string;
    readonly important?: boolean;
    readonly location?: string;
    /** Due on a day rather than at a time (stored at local midnight). */
    readonly allDay?: boolean;
    /** Planned payments carry their amount. */
    readonly amount?: number;
    readonly currency?: string;
    readonly sum?: import("../domain/graph/values").Amount;
    /** The people in a plan. */
    readonly people?: readonly { readonly id: string; readonly name: string; readonly met: boolean }[];
    /** A plan over several days: which of its days this is. */
    readonly span?: { readonly day: number; readonly of: number };
}

/** The local days a plan covers: its start day, through its last day if it spans several. */
function planDays(event: { readonly startsAt: string; readonly endDate?: ISODate | undefined }, timeZone: string): ISODate[] {
    const start = Temporal.dateInTimeZone(new Date(event.startsAt), timeZone);
    if (!event.endDate || event.endDate <= start) return [start];
    const days: ISODate[] = [];
    for (let date = start; date <= event.endDate && days.length < 60; date = Temporal.addDays(date, 1)) days.push(date);
    return days;
}

export interface TimelineGroup {
    readonly key: "overdue" | "before" | "day" | "anytime";
    readonly date?: ISODate;
    readonly entries: TimelineEntry[];
}

export interface ItemSuggestion {
    readonly item: Item;
    readonly reason: "essential" | "frequent";
    readonly trips: number;
}

export interface JourneyModel {
    readonly trip: Trip;
    readonly sideTrips?: readonly JourneyModel[];
    readonly temporal: TripTemporalStatus;
    readonly phase: JourneyPhase;
    readonly today: ISODate;
    readonly dayCount: number;
    readonly dayNumber?: number;
    readonly daysUntil?: number;
    readonly daysSince?: number;
    /** Wall-clock time at the destination, for the sky. */
    readonly localHour: number;
    readonly localMinute: number;
    /** The real sky over the journey now (HERO.md §6): computed, never stored. */
    readonly sky: JourneySky;
    /** Where the journey last was and its chosen landscape, which the sky is drawn from (HERO.md §5). */
    readonly whereabouts?: TripWhereabouts;
    /** Once the journey is over: every journal entry, placed along it, for the sky of memories (HERO.md §11). */
    readonly memories?: JourneyMemory[];
    readonly packing: PackingCatalog;
    /** The mode that fits the moment; `things` may show another if the traveller chose it. */
    readonly suggestedMode: ThingsMode;
    readonly things: ThingsView;
    readonly timeline: TimelineGroup[];
    readonly next?: TimelineEntry;
    readonly money: MoneyCatalog;
    readonly notes: JournalEntry[];
    /** Notes pinned to stay in view, until their "important until" date. */
    readonly pinned: JournalEntry[];
    /** Plans whose reminder is showing right now. */
    readonly reminders: IntentReminder[];
    readonly status: TripStatusModel;
    readonly suggestions: ItemSuggestion[];
    /** Habits and whether each is done for today (or this week). */
    readonly habits: HabitStatus[];
    /** On the last day: what is still open before leaving. */
    readonly leaving?: LeavingCheck;
    /** Each part of the journey at a glance: days, money, rhythm, company, journal. */
    readonly glance: JourneyGlance;
    /** Sizes of the quieter layers, for their doorways. */
    readonly more: { readonly journal: number; readonly goals: number; readonly habits: number; readonly people: number; readonly places: number; readonly reflection: boolean };
}

/** A journal entry in the sky of memories: what was written, and how far into the journey. */
export interface JourneyMemory {
    readonly id: string;
    readonly content: string;
    readonly at: ISOInstant;
    /** Observer zone of this writing day; older view fixtures fall back to the journey. */
    readonly zone?: string;
    readonly final: boolean;
    /** Days into the journey when it was written, the hour there as a fraction (0 is the first morning's midnight). */
    readonly into: number;
}

/** The journal along a finished journey, in the order it was written. */
export function selectMemories(entries: readonly JournalEntry[], trip: Pick<Trip, "startDate" | "endDate">, timeZone: string): JourneyMemory[] {
    if (!trip.startDate || !trip.endDate) return [];
    const first = trip.startDate, days = Temporal.dayDistance(first, trip.endDate) + 1;
    return entries
        .filter((entry) => entry.content.trim())
        .flatMap((entry): JourneyMemory[] => {
            const dates = writingDays(entry, timeZone);
            return (entry.type === "final-reflection" ? dates.slice(-1) : dates).map((written) => {
            const when = new Date(written.at), parts = Temporal.zonedParts(when, written.zone);
            const day = Temporal.dayDistance(first, written.day);
            // written before the journey began, it sits at its start; after it ended (a reflection at home), at its end
            const into = Math.min(days, Math.max(0, day + (parts.hour + parts.minute / 60) / 24));
            return { id: entry.id, content: entry.content, at: written.at, zone: written.zone, final: entry.type === "final-reflection", into };
            });
        })
        .sort((a, b) => a.into - b.into || a.at.localeCompare(b.at));
}

/** One day of the journey on the day ribbon. */
export interface DayMark {
    readonly date: ISODate;
    /** Plans, to-dos and payments that fall on this day. */
    readonly count: number;
    readonly spent: number | undefined;
    readonly isToday: boolean;
    readonly isPast: boolean;
}

export interface JourneyGlance {
    readonly days: DayMark[];
    readonly money: {
        readonly spent: number | undefined;
        readonly budget?: number;
        readonly toPay: number | undefined;
        readonly total: SumTotal;
        readonly pending: SumTotal;
        /** Spending by category, largest first. */
        readonly categories: { readonly name: string; readonly amount: number | undefined; readonly total: SumTotal; readonly budget?: number }[];
    };
    readonly rhythm: {
        readonly goals: { readonly id: string; readonly title: string; readonly done: boolean; readonly cancelled?: boolean; readonly completedAt?: ISOInstant }[];
        /** Each habit with a mark for every journey day so far (true when kept). */
        readonly habits: { readonly status: HabitStatus; readonly days: (boolean | null)[] }[];
    };
    readonly company: {
        readonly people: { readonly id: string; readonly name: string; readonly context?: string }[];
        readonly places: { readonly id: string; readonly name: string }[];
        /** People you're going to meet: in this journey's open plans, not met here yet. Soonest first. */
        readonly expected: ExpectedPerson[];
    };
}

export interface ExpectedPerson {
    readonly id: string;
    readonly name: string;
    /** The plan they're part of. */
    readonly planId: string;
    readonly plan: string;
    readonly at: ISOInstant;
    readonly timeZone: string;
    readonly allDay: boolean;
    readonly location?: string;
    /** The last day, for a plan over several days. */
    readonly until?: ISODate;
    readonly isToday: boolean;
}

/** People in this journey's open plans whom you haven't met here yet, each once, at their soonest plan. */
export function selectExpected(snapshot: Pick<TripSnapshot, "itineraryEvents" | "people" | "encounters">, trip: Pick<Trip, "timeZone">, today: ISODate): ExpectedPerson[] {
    const peopleById = new Map(snapshot.people.map((person) => [person.id, person]));
    const met = new Set(snapshot.encounters.map((encounter) => encounter.personId));
    const soonest = new Map<string, ExpectedPerson>();
    const plans = snapshot.itineraryEvents.filter((event) => !event.completed && !event.cancelled && event.personIds.length).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    for (const event of plans) {
        const zone = Temporal.resolveEventTimeZone(event, trip);
        for (const personId of event.personIds) {
            const person = peopleById.get(personId);
            if (!person || met.has(personId) || soonest.has(personId)) continue;
            soonest.set(personId, {
                id: person.id, name: person.name, planId: event.id, plan: event.title, at: event.startsAt, timeZone: zone,
                allDay: Boolean(event.allDay),
                ...(event.location ? { location: event.location } : {}),
                ...(event.endDate ? { until: event.endDate } : {}),
                // A stay counts on every one of its days.
                isToday: planDays(event, zone).includes(today),
            });
        }
    }
    return [...soonest.values()];
}

/** The glance for each part of a journey, from one snapshot. */
export function selectGlance(snapshot: TripSnapshot, trip: Trip, today: ISODate, habits: readonly HabitStatus[]): JourneyGlance {
    const zone = trip.timeZone ?? Temporal.systemTimeZone();
    const dayCount = trip.startDate && trip.endDate ? Math.max(1, Temporal.dayDistance(trip.startDate, trip.endDate) + 1) : 0;
    const dates = Array.from({ length: Math.min(dayCount, 120) }, (_, index) => Temporal.addDays(trip.startDate!, index));
    const counts = new Map<string, number>();
    const bump = (date: string | undefined) => { if (date) counts.set(date, (counts.get(date) ?? 0) + 1); };
    for (const event of snapshot.itineraryEvents) planDays(event, Temporal.resolveEventTimeZone(event, trip)).forEach(bump);
    for (const task of snapshot.tasks) if (task.dueAt) bump(Temporal.dateInTimeZone(new Date(task.dueAt), zone));
    for (const payable of snapshot.payables ?? []) if (!payable.paid) bump(payable.dueAt?.day ?? payable.dueDate);
    const settings = snapshot.moneySettings ?? { currency: (snapshot.defaultCurrency ?? "INR") as import("../domain").CurrencyCode };
    const total = totalMoney(snapshot.expenses, settings), pending = totalMoney((snapshot.payables ?? []).filter((row) => !row.paid), settings);
    const money = { summary: { actual: homeDecimal(total), total, pending, payableAmount: homeDecimal(pending) } };
    const names = new Map(snapshot.expenseCategories.map((category) => [category.id, category.name]));
    const categoryNames = new Set(snapshot.expenses.map((row) => row.categoryId ? names.get(row.categoryId) ?? "Other" : "Other"));
    const budgets = new Map(snapshot.categoryBudgets.filter((row) => !row.span && (!row.limit || row.limit.currency === settings.currency)).map((row) => [names.get(row.categoryId) ?? "", row.amount]));
    for (const name of budgets.keys()) if (name) categoryNames.add(name);

    const lastDay = !trip.startDate || !trip.endDate || today < trip.startDate ? undefined : today > trip.endDate ? trip.endDate : today;
    const soFar = lastDay ? dates.filter((date) => date <= lastDay) : [];
    const kept = (habitId: string, date: string) => snapshot.habitCheckIns.some((checkIn) => checkIn.habitId === habitId && checkIn.date === date);

    const peopleById = new Map(snapshot.people.map((person) => [person.id, person]));
    const placesById = new Map(snapshot.places.map((place) => [place.id, place]));
    const seenPeople = new Set<string>();
    const seenPlaces = new Set<string>();
    return {
        days: dates.map((date) => ({ date, count: counts.get(date) ?? 0, spent: homeDecimal(totalMoney(snapshot.expenses.filter((row) => row.occurredOn === date), settings)), isToday: date === today, isPast: date < today })),
        money: {
            spent: money.summary.actual, total: money.summary.total, pending: money.summary.pending,
            ...(snapshot.moneySettings?.budgetAmount !== undefined ? { budget: snapshot.moneySettings.budgetAmount } : {}),
            toPay: money.summary.payableAmount,
            categories: [...categoryNames].map((name) => {
                const total = totalMoney(snapshot.expenses.filter((row) => (row.categoryId ? names.get(row.categoryId) ?? "Other" : "Other") === name), settings);
                return { name, total, amount: homeDecimal(total), ...(budgets.has(name) ? { budget: budgets.get(name)! } : {}) };
            }).sort((a, b) => (b.amount ?? 0) - (a.amount ?? 0) || a.name.localeCompare(b.name)),
        },
        rhythm: {
            goals: snapshot.goals.map((goal) => ({ id: goal.id, title: goal.title, done: goal.completed, ...(goal.cancelled ? { cancelled: true } : {}), ...(goal.completedAt ? { completedAt: goal.completedAt } : {}) })),
            habits: habits.map((status) => ({ status, days: soFar.map((date) => {
                const rule = status.habit.intent?.repeat;
                if (status.habit.cancelled) return null;
                if (rule?.type === "quota") return kept(status.habit.id, date) ? true : null;
                const progress = rhythmProgress(status.habit, snapshot.habitCheckIns, date, undefined, false);
                return progress ? progress.due ? progress.satisfied : null : kept(status.habit.id, date);
            }) })),
        },
        company: {
            people: [...snapshot.encounters]
                .sort((a, b) => (b.occurredAt ?? b.createdAt).localeCompare(a.occurredAt ?? a.createdAt))
                .flatMap((encounter) => {
                    const person = peopleById.get(encounter.personId);
                    if (!person || seenPeople.has(person.id)) return [];
                    seenPeople.add(person.id);
                    return [{ id: person.id, name: person.name, ...(encounter.context ? { context: encounter.context } : {}) }];
                }),
            places: [...snapshot.placeVisits]
                .sort((a, b) => (b.occurredAt ?? b.createdAt).localeCompare(a.occurredAt ?? a.createdAt))
                .flatMap((visit) => {
                    const place = placesById.get(visit.placeId);
                    if (!place || seenPlaces.has(place.id)) return [];
                    seenPlaces.add(place.id);
                    return [{ id: place.id, name: place.name }];
                }),
            expected: selectExpected(snapshot, trip, today),
        },
    };
}

export interface LeavingCheck {
    /** Things with you that are not packed for home yet. */
    readonly toPack: number;
    readonly unpaid: number;
    readonly unpaidAmount: number | undefined;
    readonly pending: SumTotal;
    readonly openTasks: number;
    readonly clear: boolean;
}

/** The departure-day wrap-up: belongings, money and to-dos, in one glance. */
export function selectLeaving(snapshot: Pick<TripSnapshot, "tasks" | "payables"> & Partial<Pick<TripSnapshot, "moneySettings" | "defaultCurrency">>, packing: PackingCatalog): LeavingCheck {
    const things = selectThings(packing, "return"), toPack = things.pending.length + things.lost.length;
    const unpaid = (snapshot.payables ?? []).filter((payable) => !payable.paid);
    const pending = totalMoney(unpaid, snapshot.moneySettings ?? { currency: (snapshot.defaultCurrency ?? "INR") as import("../domain").CurrencyCode });
    const openTasks = snapshot.tasks.filter((task) => !task.completed && !task.cancelled).length;
    return {
        toPack,
        unpaid: unpaid.length,
        unpaidAmount: homeDecimal(pending), pending,
        openTasks,
        clear: toPack === 0 && unpaid.length === 0 && openTasks === 0,
    };
}

export function journeyPhase(trip: Pick<Trip, "startDate" | "endDate">, today: ISODate): JourneyPhase {
    const temporal = Temporal.classifyTrip(trip, today);
    if (temporal === "upcoming" || temporal === "unscheduled") return "before";
    if (temporal === "past") return "after";
    return today === trip.endDate ? "return" : "away";
}

export function selectThings(packing: PackingCatalog, mode: ThingsMode): ThingsView {
    const rule = THINGS_MODES[mode];
    const isPending = (entry: PackingEntry) => rule.pending.includes(entry.tripItem.state);
    const isDone = (entry: PackingEntry) => rule.done.includes(entry.tripItem.state);
    const decided = packing.entries.filter((entry) => !entry.tripItem.maybe);
    const maybe = packing.entries.filter((entry) => entry.tripItem.maybe && isPending(entry));
    const pending = decided.filter(isPending);
    const done = decided.filter(isDone);
    const lost = packing.entries.filter((entry) => entry.tripItem.state === "lost");
    const aside = packing.entries.filter((entry) => entry.tripItem.state !== "lost" && !isPending(entry) && !isDone(entry));
    const inView = packing.entries.filter((entry) => isPending(entry) || isDone(entry));
    const groups = new Map<string, PackingEntry[]>();
    for (const entry of inView) {
        const name = groupOf(entry);
        groups.set(name, [...(groups.get(name) ?? []), entry]);
    }
    const total = pending.length + done.length;
    return {
        mode,
        // Groups appear in the order their first thing was written; things inside keep their order too.
        groups: [...groups.entries()].map(([name, entries]): ThingsGroup => {
            const counted = entries.filter((entry) => !entry.tripItem.maybe);
            const finished = counted.filter(isDone).length;
            return { name, entries, done: finished, total: counted.length, complete: counted.length > 0 && finished === counted.length };
        }),
        maybe,
        pending,
        toGet: mode === "pack" ? [...pending, ...maybe].filter((entry) => entry.tripItem.toGet) : [],
        done,
        aside, lost,
        total,
        percent: total === 0 ? 0 : Math.round((done.length / total) * 100),
    };
}

export function groupOf(entry: PackingEntry): string {
    return entry.item.category.trim() || "Miscellaneous";
}

/** The state a tap moves an item to in the given mode: forward if pending, back if done. */
export function toggledState(state: TripItemState, mode: ThingsMode): TripItemState | undefined {
    const rule = THINGS_MODES[mode];
    if (rule.pending.includes(state)) return rule.target;
    if (state === rule.target) return rule.undo;
    return undefined;
}

function selectTimeline(snapshot: Pick<TripSnapshot, "itineraryEvents" | "tasks" | "preparationTasks" | "payables"> & Partial<Pick<TripSnapshot, "people" | "encounters">>, trip: Trip, now: Date, phase: JourneyPhase): TimelineGroup[] {
    const timeZone = trip.timeZone ?? Temporal.systemTimeZone();
    const today = Temporal.dateInTimeZone(now, timeZone);
    const byDate = new Map<ISODate, TimelineEntry[]>();
    const overdue: TimelineEntry[] = [];
    const anytime: TimelineEntry[] = [];
    const push = (date: ISODate, entry: TimelineEntry) => {
        const list = byDate.get(date) ?? [];
        list.push(entry);
        byDate.set(date, list);
    };
    const peopleById = new Map((snapshot.people ?? []).map((person) => [person.id, person]));
    const met = new Set((snapshot.encounters ?? []).map((encounter) => encounter.personId));
    for (const event of snapshot.itineraryEvents) {
        const zone = Temporal.resolveEventTimeZone(event, trip);
        const days = planDays(event, zone);
        if ((days[days.length - 1] ?? "") < today) continue;
        const people = event.personIds.flatMap((id) => {
            const person = peopleById.get(id);
            return person ? [{ id: person.id, name: person.name, met: met.has(person.id) }] : [];
        });
        // A plan over several days sits on each of them; on later days it belongs to the whole day.
        days.forEach((date, index) => {
            if (date < today) return;
            push(date, {
                kind: "event", id: event.id, title: event.title, done: event.completed, at: event.startsAt, timeZone: zone,
                ...(event.cancelled ? { cancelled: true } : {}), ...(event.nominal ? { nominal: event.nominal } : {}), ...(event.occurrenceDate ? { occurrenceDate: event.occurrenceDate } : {}),
                ...(event.location ? { location: event.location } : {}),
                ...(event.allDay || index > 0 ? { allDay: true } : {}),
                ...(people.length ? { people } : {}),
                ...(days.length > 1 ? { span: { day: index + 1, of: days.length } } : {}),
            });
        });
    }
    const recentlyDone = (updatedAt: string) => Temporal.dateInTimeZone(new Date(updatedAt), timeZone) === today;
    for (const task of snapshot.tasks) {
        if (task.completed && !recentlyDone(task.updatedAt)) continue;
        const entry: TimelineEntry = {
            kind: "task", id: task.id, title: task.title, done: task.completed, ...(task.cancelled ? { cancelled: true } : {}),
            ...(task.intent?.when?.type === "arrival" ? { location: task.arrivalPlace ? `${task.dueAt ? "Arrived at" : "On arriving at"} ${task.arrivalPlace}` : "Arrival place needed" } : {}),
            ...(task.dueAt ? { at: task.dueAt, timeZone, ...(task.dueOnDay || (!task.intent && isMidnight(task.dueAt, timeZone)) ? { allDay: true } : {}) } : {}),
            ...(task.priority === "important" ? { important: true } : {}),
        };
        if (!task.dueAt) { anytime.push(entry); continue; }
        const date = Temporal.dateInTimeZone(new Date(task.dueAt), timeZone);
        if (date < today && !task.completed && !task.cancelled) overdue.push(entry);
        else if (date >= today) push(date, entry);
    }
    for (const payable of snapshot.payables ?? []) {
        if (payable.paid) continue;
        const entry: TimelineEntry = {
            kind: "payment", id: payable.id, title: payable.title, done: payable.paid,
            ...(payable.sum ? { sum: payable.sum } : {}), ...(payable.amount !== undefined ? { amount: payable.amount } : {}), ...(payable.currency ? { currency: payable.currency } : {}),
            ...(payable.dueAt ? { at: new Date(resolveClock(payable.dueAt).milliseconds).toISOString() as ISOInstant, timeZone: payable.dueAt.zone } : {}),
        };
        const due = payable.dueAt?.day ?? payable.dueDate;
        if (!due) anytime.push(entry);
        else if (due < today) overdue.push(entry);
        else push(due as ISODate, entry);
    }
    const before = phase === "before" || phase === "away"
        ? snapshot.preparationTasks
            .filter((prep) => !prep.completed || recentlyDone(prep.updatedAt))
            .map((prep): TimelineEntry => ({ kind: "prep", id: prep.id, title: prep.title, done: prep.completed, ...(prep.cancelled ? { cancelled: true } : {}) }))
        : [];
    const byTime = (a: TimelineEntry, b: TimelineEntry) => (a.at ?? "").localeCompare(b.at ?? "") || a.title.localeCompare(b.title);
    const openFirst = (a: TimelineEntry, b: TimelineEntry) => Number(a.done) - Number(b.done);
    const groups: TimelineGroup[] = [];
    if (overdue.length) groups.push({ key: "overdue", entries: overdue.sort(byTime) });
    if (before.length) groups.push({ key: "before", entries: before.sort(openFirst) });
    for (const date of [...byDate.keys()].sort()) groups.push({ key: "day", date, entries: (byDate.get(date) ?? []).sort(byTime) });
    if (anytime.length) groups.push({ key: "anytime", entries: anytime.sort((a, b) => openFirst(a, b) || Number(Boolean(b.important)) - Number(Boolean(a.important))) });
    return groups;
}

function isMidnight(instant: string, timeZone: string): boolean {
    const parts = Temporal.zonedParts(new Date(instant), timeZone);
    return parts.hour === 0 && parts.minute === 0;
}

/** Library items worth offering for this trip: essentials first, then what you usually bring. */
export function selectSuggestions(items: readonly Item[], allTripItems: readonly Pick<TripItem, "itemId" | "tripId">[], tripId: TripId, limit = 12): ItemSuggestion[] {
    const onTrip = new Set(allTripItems.filter((entry) => entry.tripId === tripId).map((entry) => entry.itemId));
    const tripsPerItem = new Map<string, Set<string>>();
    for (const entry of allTripItems) {
        if (entry.tripId === tripId) continue;
        const trips = tripsPerItem.get(entry.itemId) ?? new Set<string>();
        trips.add(entry.tripId);
        tripsPerItem.set(entry.itemId, trips);
    }
    return items
        .filter((item) => !onTrip.has(item.id))
        .map((item): ItemSuggestion => ({ item, reason: item.essential ? "essential" : "frequent", trips: tripsPerItem.get(item.id)?.size ?? 0 }))
        .filter((suggestion) => suggestion.reason === "essential" || suggestion.trips > 0)
        .sort((a, b) => Number(b.reason === "essential") - Number(a.reason === "essential") || b.trips - a.trips || a.item.name.localeCompare(b.item.name))
        .slice(0, limit);
}

export function selectJourney(
    snapshot: TripSnapshot,
    trip: Trip,
    now: Date,
    context: { readonly allTripItems: readonly Pick<TripItem, "itemId" | "tripId">[]; readonly mode?: ThingsMode },
): JourneyModel {
    const timeZone = trip.timeZone ?? Temporal.systemTimeZone();
    const today = Temporal.dateInTimeZone(now, timeZone);
    const temporal = Temporal.classifyTrip(trip, today);
    const phase = journeyPhase(trip, today);
    snapshot = { ...snapshot, itineraryEvents: expandPlans(snapshot.itineraryEvents, snapshot.habitCheckIns, trip, now) };
    const packing = selectPacking(snapshot);
    const timeline = selectTimeline(snapshot, trip, now, phase);
    const nowIso = now.toISOString();
    // What's next: the first open thing with a time, on its day; a plan for the whole day
    // still counts while its day lasts, though a timed plan that day comes first.
    const open = (entry: TimelineEntry) => !entry.done && !entry.cancelled && entry.at !== undefined && (entry.kind !== "event" || entry.allDay || (entry.at ?? "") >= nowIso);
    const nextGroup = timeline.find((group) => group.entries.some(open));
    const nextEntries = nextGroup?.entries.filter(open) ?? [];
    const next = nextEntries.find((entry) => !entry.allDay) ?? nextEntries[0];
    const clock = Temporal.zonedParts(now, timeZone);
    const habits = habitStatuses(snapshot.habits, snapshot.habitCheckIns, today, temporal === "active", now);
    return {
        trip,
        temporal,
        phase,
        today,
        dayCount: trip.startDate && trip.endDate ? Temporal.dayDistance(trip.startDate, trip.endDate) + 1 : 0,
        ...(temporal === "active" && trip.startDate ? { dayNumber: Temporal.dayDistance(trip.startDate, today) + 1 } : {}),
        ...(temporal === "upcoming" && trip.startDate ? { daysUntil: Temporal.dayDistance(today, trip.startDate) } : {}),
        ...(temporal === "past" && trip.endDate ? { daysSince: Temporal.dayDistance(trip.endDate, today) } : {}),
        localHour: clock.hour,
        localMinute: clock.minute,
        sky: selectSky(trip, now, phase, whereFrom(snapshot.whereabouts, now)),
        ...(snapshot.whereabouts ? { whereabouts: snapshot.whereabouts } : {}),
        ...(phase === "after" ? { memories: selectMemories(snapshot.journalEntries, trip, timeZone) } : {}),
        packing,
        suggestedMode: suggestedMode(phase, packing.summary.counts),
        things: selectThings(packing, context.mode ?? suggestedMode(phase, packing.summary.counts)),
        timeline,
        ...(next ? { next } : {}),
        ...(phase === "return" ? { leaving: selectLeaving(snapshot, packing) } : {}),
        money: selectMoneySummary(snapshot, now, timeZone),
        notes: [...snapshot.journalEntries]
            .filter((entry) => entry.type !== "final-reflection")
            .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
            .slice(0, 5),
        pinned: snapshot.journalEntries
            .filter((entry) => entry.type !== "final-reflection" && entry.pinnedToToday && (!entry.importantUntil || entry.importantUntil >= today))
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
        reminders: intentReminders(snapshot, trip, now),
        status: selectTripStatus(snapshot, trip, now),
        suggestions: selectSuggestions(snapshot.items, context.allTripItems, trip.id),
        habits,
        glance: selectGlance(snapshot, trip, today, habits),
        more: {
            journal: snapshot.journalEntries.filter((entry) => entry.type !== "final-reflection").length,
            goals: snapshot.goals.length,
            habits: snapshot.habits.length,
            people: snapshot.encounters.length,
            places: snapshot.placeVisits.length,
            reflection: snapshot.journalEntries.some((entry) => entry.type === "final-reflection"),
        },
    };
}

/** Which trip deserves the home screen: the one you're on, else the next, else one still coming home. */
export function selectFocusTrip(trips: readonly Trip[], now: Date, unsettled: ReadonlySet<TripId>): Trip | undefined {
    const today = (trip: Trip) => Temporal.dateInTimeZone(now, trip.timeZone ?? Temporal.systemTimeZone());
    const status = (trip: Trip) => Temporal.classifyTrip(trip, today(trip));
    const recording = selectRecordingTrip(trips, now);
    const active = recording ? [recording] : [];
    if (active[0]) return active[0];
    const recentPast = trips
        .filter((trip) => status(trip) === "past" && unsettled.has(trip.id) && Temporal.dayDistance(trip.endDate!, today(trip)) <= 14)
        .sort((a, b) => (b.endDate ?? "").localeCompare(a.endDate ?? ""));
    if (recentPast[0]) return recentPast[0];
    return trips.filter((trip) => status(trip) === "upcoming").sort((a, b) => (a.startDate ?? "").localeCompare(b.startDate ?? ""))[0];
}

/** The whole list as text, one group per line, in written order: what the Page shows. */
export function listText(packing: PackingCatalog): string {
    const groups = new Map<string, PackingEntry[]>();
    for (const entry of packing.entries) groups.set(groupOf(entry), [...(groups.get(groupOf(entry)) ?? []), entry]);
    return [...groups.entries()].map(([group, entries]) => `${group}: ${entries.map(({ item, tripItem }) => writeThing({
        name: item.name,
        quantity: tripItem.quantity,
        ...(tripItem.maybe ? { maybe: true } : {}),
        ...(tripItem.notes ? { note: tripItem.notes } : {}),
        ...(tripItem.toGet && (tripItem.state === "need" || tripItem.state === "ready") ? { toGet: true } : {}),
    })).join(", ")}`).join("\n");
}

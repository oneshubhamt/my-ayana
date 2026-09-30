import type { ISODate, ISOInstant, Item, JournalEntry, Trip, TripId, TripItem, TripItemState } from "../domain";
import type { TripSnapshot } from "./contracts";
import { writeThing } from "./capture";
import { Temporal } from "./foundation";
import { habitStatuses, reminderWindow, selectMoneySummary, selectPacking, selectTripStatus } from "./selectors";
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

export const DEFAULT_MODE: Readonly<Record<JourneyPhase, ThingsMode>> = Object.freeze({
    before: "pack", away: "away", return: "return", after: "home",
});

/**
 * The mode that fits right now. Mostly the calendar decides, but if nothing has
 * left home yet (a trip added on the day), packing is still the job at hand.
 */
export function suggestedMode(phase: JourneyPhase, counts: Readonly<Record<TripItemState, number>>): ThingsMode {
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
    readonly total: number;
    readonly percent: number;
}

export interface TimelineEntry {
    readonly kind: "event" | "task" | "prep" | "payment";
    readonly id: string;
    readonly title: string;
    readonly done: boolean;
    readonly at?: ISOInstant;
    readonly timeZone?: string;
    readonly important?: boolean;
    readonly location?: string;
    /** A task due on a day rather than at a time (stored at local midnight). */
    readonly allDay?: boolean;
    /** Planned payments carry their amount. */
    readonly amount?: number;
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
    readonly reminders: TimelineEntry[];
    readonly status: TripStatusModel;
    readonly suggestions: ItemSuggestion[];
    /** Habits and whether each is done for today (or this week). */
    readonly habits: HabitStatus[];
    /** On the last day: what is still open before leaving. */
    readonly leaving?: LeavingCheck;
    /** Sizes of the quieter layers, for their doorways. */
    readonly more: { readonly journal: number; readonly goals: number; readonly habits: number; readonly people: number; readonly places: number; readonly reflection: boolean };
}

export interface LeavingCheck {
    /** Things with you that are not packed for home yet. */
    readonly toPack: number;
    readonly unpaid: number;
    readonly unpaidAmount: number;
    readonly openTasks: number;
    readonly clear: boolean;
}

/** The departure-day wrap-up: belongings, money and to-dos, in one glance. */
export function selectLeaving(snapshot: Pick<TripSnapshot, "tasks" | "payables">, packing: PackingCatalog): LeavingCheck {
    const toPack = selectThings(packing, "return").pending.length;
    const unpaid = (snapshot.payables ?? []).filter((payable) => !payable.paid);
    const openTasks = snapshot.tasks.filter((task) => !task.completed).length;
    return {
        toPack,
        unpaid: unpaid.length,
        unpaidAmount: unpaid.reduce((sum, payable) => sum + (payable.amount ?? 0), 0),
        openTasks,
        clear: toPack === 0 && unpaid.length === 0 && openTasks === 0,
    };
}

export function journeyPhase(trip: Pick<Trip, "startDate" | "endDate">, today: ISODate): JourneyPhase {
    const temporal = Temporal.classifyTrip(trip, today);
    if (temporal === "upcoming") return "before";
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
    const aside = packing.entries.filter((entry) => !isPending(entry) && !isDone(entry));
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
        aside,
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

export function selectTimeline(snapshot: Pick<TripSnapshot, "itineraryEvents" | "tasks" | "preparationTasks" | "payables">, trip: Trip, now: Date, phase: JourneyPhase): TimelineGroup[] {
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
    for (const event of snapshot.itineraryEvents) {
        const zone = Temporal.resolveEventTimeZone(event, trip);
        const date = Temporal.dateInTimeZone(new Date(event.startsAt), zone);
        if (date < today) continue;
        push(date, {
            kind: "event", id: event.id, title: event.title, done: event.completed, at: event.startsAt, timeZone: zone,
            ...(event.location ? { location: event.location } : {}),
        });
    }
    const recentlyDone = (updatedAt: string) => Temporal.dateInTimeZone(new Date(updatedAt), timeZone) === today;
    for (const task of snapshot.tasks) {
        if (task.completed && !recentlyDone(task.updatedAt)) continue;
        const entry: TimelineEntry = {
            kind: "task", id: task.id, title: task.title, done: task.completed,
            ...(task.dueAt ? { at: task.dueAt, timeZone, ...(isMidnight(task.dueAt, timeZone) ? { allDay: true } : {}) } : {}),
            ...(task.priority === "important" ? { important: true } : {}),
        };
        if (!task.dueAt) { anytime.push(entry); continue; }
        const date = Temporal.dateInTimeZone(new Date(task.dueAt), timeZone);
        if (date < today && !task.completed) overdue.push(entry);
        else if (date >= today) push(date, entry);
    }
    for (const payable of snapshot.payables ?? []) {
        if (payable.paid && !recentlyDone(payable.updatedAt)) continue;
        const entry: TimelineEntry = {
            kind: "payment", id: payable.id, title: payable.title, done: payable.paid,
            ...(payable.amount !== undefined ? { amount: payable.amount } : {}),
        };
        if (!payable.dueDate) anytime.push(entry);
        else if (payable.dueDate < today) { if (!payable.paid) overdue.push(entry); }
        else push(payable.dueDate, entry);
    }
    const before = phase === "before" || phase === "away"
        ? snapshot.preparationTasks
            .filter((prep) => !prep.completed || recentlyDone(prep.updatedAt))
            .map((prep): TimelineEntry => ({ kind: "prep", id: prep.id, title: prep.title, done: prep.completed }))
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
    const packing = selectPacking(snapshot);
    const timeline = selectTimeline(snapshot, trip, now, phase);
    const nowIso = now.toISOString();
    const next = timeline
        .flatMap((group) => group.entries)
        .filter((entry) => !entry.done && (entry.kind !== "event" || (entry.at ?? "") >= nowIso))
        .find((entry) => entry.at !== undefined);
    const clock = Temporal.zonedParts(now, timeZone);
    return {
        trip,
        temporal,
        phase,
        today,
        dayCount: Temporal.dayDistance(trip.startDate, trip.endDate) + 1,
        ...(temporal === "active" ? { dayNumber: Temporal.dayDistance(trip.startDate, today) + 1 } : {}),
        ...(temporal === "upcoming" ? { daysUntil: Temporal.dayDistance(today, trip.startDate) } : {}),
        ...(temporal === "past" ? { daysSince: Temporal.dayDistance(trip.endDate, today) } : {}),
        localHour: clock.hour,
        localMinute: clock.minute,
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
        reminders: snapshot.itineraryEvents
            .filter((event) => {
                if (event.completed || event.reminderMinutesBefore === undefined) return false;
                const window = reminderWindow(event);
                return now.getTime() >= window.triggerMs && now.getTime() <= window.visibleUntilMs;
            })
            .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
            .map((event): TimelineEntry => ({ kind: "event", id: event.id, title: event.title, done: false, at: event.startsAt, timeZone: Temporal.resolveEventTimeZone(event, trip), ...(event.location ? { location: event.location } : {}) })),
        status: selectTripStatus(snapshot, trip, now),
        suggestions: selectSuggestions(snapshot.items, context.allTripItems, trip.id),
        habits: habitStatuses(snapshot.habits, snapshot.habitCheckIns, today, temporal === "active"),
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
    const active = trips.filter((trip) => status(trip) === "active").sort((a, b) => a.endDate.localeCompare(b.endDate));
    if (active[0]) return active[0];
    const recentPast = trips
        .filter((trip) => status(trip) === "past" && unsettled.has(trip.id) && Temporal.dayDistance(trip.endDate, today(trip)) <= 14)
        .sort((a, b) => b.endDate.localeCompare(a.endDate));
    if (recentPast[0]) return recentPast[0];
    return trips.filter((trip) => status(trip) === "upcoming").sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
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

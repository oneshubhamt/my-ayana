import type { ReadingExecution } from "./execution";
import { totalMoney, homeDecimal, capturedMoney } from "../money";
import type { SumTotal } from "../../domain/graph/money";
import type { InboxRepository, ItemRepository, TripItemRepository } from "../../data";
import type { ISODate, Item, Trip, TripId, TripItem, TripItemId } from "../../domain";
import type { Ask } from "../reading/ask";
import { spendingCategoryOf } from "../language/money";
import type { CaptureIntent, CaptureKind } from "../reading/intent";
import { captureAs } from "../reading/kinds";
import { readIntent } from "../reading/engine";
import { selectRecordingTrip, journeyDescendants } from "../journeys";
import { Time } from "../foundation";
import { selectFocusTrip, selectJourney, toggledState, type ExpectedPerson, type JourneyModel, type ThingsMode, type TimelineEntry } from "../journey";
import type { TripSnapshotLoader } from "../snapshots";
import type { ItineraryService } from "./itinerary";
import type { InboxService } from "./inbox";
import type { MoneyService } from "./money";
import type { PackingService } from "./packing";
import type { RememberService } from "./remember";
import type { TripService } from "./trips";
import type { GoalsHabitsService, PreparationService, TaskService } from "./work-items";
import type { DocumentService, PeopleService } from "./resources";
import type { TravelService } from "./travel";

export interface ShelfTrip {
    readonly trip: Trip;
    readonly status: "active" | "upcoming" | "past" | "unscheduled";
    readonly itemCount: number;
    /** For another journey under way at the same time: where it stands today. */
    readonly now?: { readonly dayNumber?: number; readonly dayCount: number; readonly next?: TimelineEntry };
}

export interface HomeModel {
    readonly focus?: JourneyModel;
    readonly shelf: ShelfTrip[];
    readonly libraryCount: number;
    readonly inboxCount: number;
}

/** What a question in the + bar is answered with, from the journey's own read model. */
export type Answer =
    | { readonly kind: "spent"; readonly sum: SumTotal; readonly total: number | undefined; readonly currency: string; readonly count: number; readonly on?: string; readonly day?: string; readonly categories: readonly { readonly name: string; readonly amount: number | undefined; readonly sum: SumTotal }[] }
    | { readonly kind: "day"; readonly date: string; readonly past: boolean; readonly entries: readonly TimelineEntry[] }
    | { readonly kind: "next"; readonly entry?: TimelineEntry }
    | { readonly kind: "left"; readonly mode: ThingsMode; readonly names: readonly string[]; readonly total: number }
    | { readonly kind: "owed"; readonly sum: SumTotal; readonly currency: string; readonly total: number | undefined; readonly entries: readonly { readonly title: string; readonly amount?: number; readonly dueDate?: string }[] }
    | { readonly kind: "todo"; readonly entries: readonly TimelineEntry[] }
    | { readonly kind: "meeting"; readonly people: readonly ExpectedPerson[] };

const UNSETTLED_STATES = new Set(["packed", "with-me", "return-packed", "lost"]);

/** Read models for the redesigned screens: the home journey and a single trip. */
export class JourneyService {
    constructor(
        private readonly trips: TripService,
        private readonly loader: TripSnapshotLoader,
        private readonly items: ItemRepository,
        private readonly tripItems: TripItemRepository,
        private readonly inbox: InboxRepository,
    ) {}

    async journey(tripId: TripId, now: Temporal.Instant = Time.now(), mode?: ThingsMode): Promise<JourneyModel | undefined> {
        const trip = await this.trips.get(tripId);
        if (!trip) return undefined;
        const [allTripItems, catalog] = await Promise.all([this.tripItems.list(), this.trips.catalog()]);
        return this.journeyFor(trip, now, allTripItems, catalog.items, mode);
    }

    async home(now: Temporal.Instant = Time.now()): Promise<HomeModel> {
        const [catalog, allTripItems, items, inboxItems] = await Promise.all([
            this.trips.catalog("all"),
            this.tripItems.list(),
            this.items.list(),
            this.inbox.list(),
        ]);
        const unsettled = new Set(allTripItems.filter((entry) => UNSETTLED_STATES.has(entry.state)).map((entry) => entry.tripId));
        let focusTrip = selectFocusTrip(catalog.items, now, unsettled);
        // Home opens the whole journey family. Its sky follows the active side trip;
        // the small pictures are doors into each child's independent plans and money.
        const byId = new Map(catalog.items.map((trip) => [trip.id, trip]));
        while (focusTrip?.parentId) {
            const parent = byId.get(focusTrip.parentId);
            if (!parent) break;
            focusTrip = parent;
        }
        const itemCounts = countBy(allTripItems, (entry) => entry.tripId);
        const focus = focusTrip ? await this.journeyFor(focusTrip, now, allTripItems, catalog.items) : undefined;
        const others = catalog.items.filter((trip) => trip.id !== focusTrip?.id);
        // Journeys overlapping the focus one come first, each with its day and next moment.
        const shelf = await Promise.all(others.map(async (trip): Promise<ShelfTrip> => {
            const status = this.trips.classify(trip, now);
            const base = { trip, status, itemCount: itemCounts.get(trip.id) ?? 0 };
            if (status !== "active") return base;
            const journey = await this.journeyFor(trip, now, allTripItems, catalog.items);
            return { ...base, now: { dayCount: journey.dayCount, ...(journey.dayNumber ? { dayNumber: journey.dayNumber } : {}), ...(journey.next ? { next: journey.next } : {}) } };
        }));
        return {
            ...(focus ? { focus } : {}),
            shelf: [...shelf.filter((entry) => entry.status === "active"), ...shelf.filter((entry) => entry.status !== "active")],
            libraryCount: items.length,
            inboxCount: inboxItems.length,
        };
    }

    /** Answers a question from the + bar about one journey. Nothing is changed. */
    async answer(ask: Exclude<Ask, { kind: "go" }>, tripId: TripId, now: Temporal.Instant = Time.now()): Promise<Answer | undefined> {
        const journey = await this.journey(tripId, now);
        return journey ? answerFrom(journey, ask) : undefined;
    }

    /** Trips with belongings that can seed another trip, most recent first. */
    async copySources(tripId: TripId): Promise<ShelfTrip[]> {
        const [catalog, allTripItems] = await Promise.all([this.trips.catalog("all"), this.tripItems.list()]);
        const counts = countBy(allTripItems, (entry) => entry.tripId);
        return catalog.items
            .filter((trip) => trip.id !== tripId && (counts.get(trip.id) ?? 0) > 0)
            .sort((a, b) => (b.startDate ?? "").localeCompare(a.startDate ?? ""))
            .slice(0, 4)
            .map((trip) => ({ trip, status: this.trips.classify(trip), itemCount: counts.get(trip.id) ?? 0 }));
    }

    private async journeyFor(trip: Trip, now: Temporal.Instant, allTripItems: readonly TripItem[], trips: readonly Trip[], mode?: ThingsMode): Promise<JourneyModel> {
        const snapshot = await this.loader.load(trip.id, "journey");
        const model = selectJourney(snapshot, trip, now, { allTripItems, ...(mode ? { mode } : {}) });
        const sideTrips = await Promise.all(trips.filter((child) => child.parentId === trip.id).map((child) => this.journeyFor(child, now, allTripItems, trips)));
        const recording = selectRecordingTrip([trip, ...journeyDescendants(trips, trip.id)], now, trip.id);
        const skyFrom = sideTrips.find((child) => child.trip.id === recording?.id || journeyDescendants(trips, child.trip.id).some((descendant) => descendant.id === recording?.id));
        return { ...model, ...(sideTrips.length ? { sideTrips } : {}), ...(skyFrom ? { sky: skyFrom.sky, ...(skyFrom.whereabouts ? { whereabouts: skyFrom.whereabouts } : {}) } : {}) };
    }
}

function answerFrom(journey: JourneyModel, ask: Exclude<Ask, { kind: "go" }>): Answer {
    const { money } = journey;
    switch (ask.kind) {
        case "spent": {
            // "on food" is a category by name, else the kind of spending ("taxis"), else words in the notes ("chai").
            const words = ask.on?.toLocaleLowerCase();
            const byName = words ? money.categories.find((category) => category.name.toLocaleLowerCase().startsWith(words)) : undefined;
            const guessed = words && !byName ? spendingCategoryOf(words) : undefined;
            const category = byName ?? (guessed ? money.categories.find((entry) => entry.name === guessed) : undefined);
            const expenses = money.expenses.filter(({ expense, category: filed }) =>
                (!ask.day || expense.occurredOn === ask.day)
                && (!words || (category ? filed?.id === category.id : (expense.note ?? "").toLocaleLowerCase().includes(words))));
            const names = new Set(expenses.map(({ category }) => category?.name ?? "Other"));
            const sum = totalMoney(expenses.map(({ expense }) => expense), money.settings);
            return {
                kind: "spent",
                sum, total: homeDecimal(sum),
                currency: money.settings.currency,
                count: expenses.length,
                ...(ask.on ? { on: category?.name ?? ask.on } : {}),
                ...(ask.day ? { day: ask.day } : {}),
                categories: [...names].map((name) => { const sum = totalMoney(expenses.filter(({ category }) => (category?.name ?? "Other") === name).map(({ expense }) => expense), money.settings); return { name, sum, amount: homeDecimal(sum) }; }).sort((a, b) => (b.amount ?? 0) - (a.amount ?? 0)),
            };
        }
        case "day":
            return {
                kind: "day", date: ask.date, past: ask.date < journey.today,
                entries: journey.timeline.find((group) => group.key === "day" && group.date === ask.date)?.entries ?? [],
            };
        case "next":
            return { kind: "next", ...(journey.next ? { entry: journey.next } : {}) };
        case "left":
            return { kind: "left", mode: journey.things.mode, names: journey.things.pending.map((entry) => entry.item.name), total: journey.things.total };
        case "owed": {
            const open = money.payables.filter(({ payable }) => !payable.paid);
            return {
                kind: "owed", currency: money.settings.currency,
                sum: totalMoney(open.map(({ payable }) => payable), money.settings), total: homeDecimal(totalMoney(open.map(({ payable }) => payable), money.settings)),
                entries: open.map(({ payable }) => ({ title: payable.title, ...(payable.amount !== undefined ? { amount: payable.amount } : {}), ...(payable.dueDate ? { dueDate: payable.dueDate } : {}) })),
            };
        }
        case "todo": {
            const seen = new Set<string>();
            const entries = journey.timeline.flatMap((group) => group.entries)
                .filter((entry) => (entry.kind === "task" || entry.kind === "prep") && !entry.done && !seen.has(entry.id) && seen.add(entry.id));
            return { kind: "todo", entries };
        }
        case "meeting":
            return { kind: "meeting", people: journey.glance.company.expected };
    }
}

function countBy<T, K>(values: readonly T[], key: (value: T) => K): Map<K, number> {
    const counts = new Map<K, number>();
    for (const value of values) counts.set(key(value), (counts.get(key(value)) ?? 0) + 1);
    return counts;
}

export interface CaptureOutcome {
    readonly undo?: () => Promise<void>;
    readonly kind: CaptureKind | "inbox";
    readonly label: string;
    readonly tripId?: TripId;
}

/** Saves what the "+" bar understood, into the right place. */
export class CaptureService {
    private execute?: (intent: CaptureIntent, trip: TripId | undefined, original: string, now: Temporal.Instant, execution: ReadingExecution) => Promise<CaptureOutcome>;
    executeWith(execute: NonNullable<CaptureService["execute"]>): void { this.execute = execute; }
    constructor(
        private readonly trips: TripService,
        private readonly packing: PackingService,
        private readonly library: { create(input: { name: string; category?: string }): Promise<Item> },
        private readonly money: MoneyService,
        private readonly itinerary: ItineraryService,
        private readonly tasks: TaskService,
        private readonly preparation: PreparationService,
        private readonly remember: RememberService,
        private readonly inbox: InboxService,
        private readonly goalsHabits: Pick<GoalsHabitsService, "createGoal" | "createHabit" | "catalog">,
        private readonly people: Pick<PeopleService, "idsFor" | "keepContact">,
        private readonly documents: Pick<DocumentService, "create">,
        private readonly travel: Pick<TravelService, "setHabitSatisfied">,
    ) {}

    async understand(text: string, tripId: TripId | undefined, kind?: CaptureKind, now: Temporal.Instant = Time.now()): Promise<CaptureIntent | undefined> {
        const trip = tripId ? await this.trips.get(tripId) : undefined;
        const habits = trip ? (await this.goalsHabits.catalog(trip.id)).habits.map((habit) => habit.title) : [];
        const context = { now, timeZone: trip?.timeZone ?? Time.systemTimeZone(), ...(trip ? { habits } : { noJourney: true }) };
        if (!text.trim()) return undefined;
        return kind ? captureAs(text, kind, context) : readIntent(text, context);
    }

    async save(intent: CaptureIntent, tripId: TripId | undefined, original: string, now: Temporal.Instant = Time.now(), execution: ReadingExecution = {}): Promise<CaptureOutcome> {
        if (this.execute) return this.execute(intent, tripId, original, now, execution);
        const trip = tripId ? await this.trips.get(tripId) : undefined;
        if (intent.kind === "journey") {
            const timeZone = Time.systemTimeZone();
            const startDate = intent.when?.slice(0, 10) ?? Time.dateInTimeZone(now, timeZone);
            const endDate = intent.until ?? startDate;
            const created = await this.trips.create({
                name: intent.text, startDate, endDate, timeZone,
                kind: Time.dayDistance(startDate, endDate) > 30 ? "extended" : "short",
            });
            await this.packing.addEssentials(created.id);
            return { kind: "journey", label: `New journey · ${created.name}`, tripId: created.id };
        }
        if (intent.kind === "document") {
            // A passport or an insurance outlives any journey; a ticket or a booking belongs to the one in view.
            const kind = intent.documentKind ?? "other";
            const reusable = !trip || kind === "passport" || kind === "insurance" || kind === "permit";
            await this.documents.create({
                title: intent.text, kind,
                ...(reusable ? { reusable: true } : { reusable: false, tripId: trip.id }),
                ...(intent.reference ? { referenceNumber: intent.reference } : {}),
                ...(intent.expires ? { notes: `Expires ${intent.expires}` } : {}),
            });
            return { kind: "document", label: `Document · ${intent.text}`, ...(reusable ? {} : { tripId: trip.id }) };
        }
        if (!trip) {
            if (intent.kind === "thing") {
                const drafts = intent.items ?? [{ name: intent.text, ...(intent.category ? { category: intent.category } : {}) }];
                let added = 0;
                for (const draft of drafts) {
                    const category = intent.group ?? draft.category;
                    await this.library.create({ name: draft.name, ...(category ? { category } : {}) }); added += 1;
                }
                return { kind: "thing", label: drafts.length === 1 ? `${intent.text} added to your things` : `${added} added to your things` };
            }
            // "note: …" was only a hint to the + bar; the inbox keeps the words themselves.
            await this.inbox.capture(original.replace(/^\s*(?:note|task|todo|pack|thing|plan|event|spent|expense)\s*[:\-]\s*/i, "") || original, this.remember.writingObservation());
            return { kind: "inbox", label: "Saved to your inbox" };
        }
        switch (intent.kind) {
            case "thing": {
                const drafts = intent.items ?? [{
                    name: intent.text,
                    ...(intent.acquired ? { acquired: true } : {}),
                    ...(intent.quantity ? { quantity: intent.quantity } : {}),
                    ...(intent.maybe ? { maybe: true } : {}),
                    ...(intent.toGet ? { toGet: true } : {}),
                    ...(intent.note ? { note: intent.note } : {}),
                    ...(intent.category ? { category: intent.category } : {}),
                }];
                const result = await this.packing.addDrafts(trip.id, drafts, intent.group);
                const where = result.group ? ` · ${result.group}` : "";
                if (drafts.length === 1 && result.updated) return { kind: "thing", label: `${intent.text} updated${where}`, tripId: trip.id };
                if (drafts.length === 1) return { kind: "thing", label: `${intent.text}${intent.maybe ? " (maybe)" : ""} · ${intent.toGet ? "to get" : "to pack"}${where}`, tripId: trip.id };
                const parts = [result.added ? `${result.added} added` : "", result.updated ? `${result.updated} updated` : ""].filter(Boolean).join(", ");
                return { kind: "thing", label: `${parts}${where}`, tripId: trip.id };
            }
            case "expense":
                if (intent.budget) {
                    const { settings } = await this.money.catalog(trip.id, now);
                    const captured = capturedMoney(original, intent.amount);
                    if (captured.currency && captured.currency !== settings.currency) throw new Error("The whole-journey budget uses its home currency. Use the money editor for a budget in another currency.");
                    await this.money.saveSettings(trip.id, { currency: settings.currency, budgetAmount: captured.amount ?? 0 });
                    return { kind: "expense", label: "Budget set", tripId: trip.id };
                }
                if (intent.planned) {
                    await this.money.createPayable(trip.id, {
                        title: intent.text,
                        ...capturedMoney(original, intent.amount),
                        ...(intent.when ? intent.hasTime ? { dueAtLocal: intent.when, timeZone: trip.timeZone, ...(intent.remind === undefined ? {} : { reminderMinutesBefore: intent.remind }) } : { dueDate: intent.when.slice(0, 10) } : {}),
                    });
                    return { kind: "expense", label: `To pay · ${intent.text}`, tripId: trip.id };
                }
                await this.money.createExpense(trip.id, {
                    ...capturedMoney(original, intent.amount), note: intent.text, occurredOn: intent.when?.slice(0, 10) ?? Time.dateInTimeZone(now, trip.timeZone),
                    ...(intent.category ? { categoryName: intent.category } : {}),
                });
                return { kind: "expense", label: `Spent · ${intent.text}`, tripId: trip.id };
            case "event":
                // Written without a time, a plan belongs to the whole day.
                await this.itinerary.create(trip.id, {
                    title: intent.text,
                    startsAtLocal: intent.when ?? defaultWhen(trip, now),
                    allDay: !intent.hasTime,
                    ...(intent.until ? { endDate: intent.until } : {}),
                    ...(intent.remind && intent.hasTime ? { reminderMinutesBefore: intent.remind } : {}),
                });
                return { kind: "event", label: `Planned · ${intent.text}`, tripId: trip.id };
            case "task":
                if (intent.beforeTrip) {
                    await this.preparation.create(trip.id, { title: intent.text });
                    return { kind: "task", label: `Before you go · ${intent.text}`, tripId: trip.id };
                }
                await this.tasks.create(trip.id, { title: intent.text, ...(intent.when ? { dueAtLocal: intent.when, dueOnDay: !intent.hasTime } : {}) });
                return { kind: "task", label: `To do · ${intent.text}`, tripId: trip.id };
            case "note":
                await this.remember.createJournalEntry(trip.id, { type: "note", content: intent.text });
                return { kind: "note", label: "Note kept", tripId: trip.id };
            case "rhythm":
                if (intent.checkIn) {
                    const { habits } = await this.goalsHabits.catalog(trip.id);
                    const habit = habits.find((entry) => entry.title === intent.text) ?? await this.goalsHabits.createHabit(trip.id, { title: intent.text, cadence: "flexible" });
                    await this.travel.setHabitSatisfied(habit.id, trip.id, (intent.when?.slice(0, 10) ?? Time.dateInTimeZone(now, trip.timeZone)) as ISODate, true);
                    return { kind: "rhythm", label: `Kept · ${habit.title}`, tripId: trip.id };
                }
                if (intent.cadence && intent.cadence !== "flexible") {
                    await this.goalsHabits.createHabit(trip.id, { title: intent.text, cadence: intent.cadence });
                    return { kind: "rhythm", label: `A ${intent.cadence} habit · ${intent.text}`, tripId: trip.id };
                }
                await this.goalsHabits.createGoal(trip.id, { title: intent.text });
                return { kind: "rhythm", label: `An intention · ${intent.text}`, tripId: trip.id };
            case "person": {
                if (intent.visited) {
                    await this.remember.createPlaceVisit(trip.id, { name: intent.place ?? intent.text, ...(intent.when ? { occurredAtLocal: intent.when } : {}) });
                    return { kind: "person", label: `Visited ${intent.place ?? intent.text}`, tripId: trip.id };
                }
                const names = intent.names?.length ? intent.names : [intent.text];
                const contact = { ...(intent.phone ? { phone: intent.phone } : {}), ...(intent.email ? { email: intent.email } : {}) };
                if (intent.phone || intent.email) await this.people.keepContact(names[0] ?? intent.text, contact, intent.contactOnly ? intent.detail : undefined);
                if (intent.contactOnly) return { kind: "person", label: `${names[0] ?? intent.text}: ${[intent.phone, intent.email].filter(Boolean).join(", ")}`, tripId: trip.id };
                if (!intent.expected) {
                    for (const name of names) {
                        await this.remember.createEncounter(trip.id, {
                            name,
                            ...(intent.place ? { place: intent.place } : {}),
                            ...(intent.detail ? { context: intent.detail } : {}),
                            ...(intent.when ? { occurredAtLocal: intent.when } : {}),
                        });
                    }
                    return { kind: "person", label: `Met ${names.join(" and ")}`, tripId: trip.id };
                }
                // Someone to meet: a plan with them in it. Without a time it belongs to the whole day.
                const personIds = await this.people.idsFor(names);
                await this.itinerary.create(trip.id, {
                    title: intent.planTitle ?? `Meet ${names.join(" and ")}`,
                    startsAtLocal: intent.when ?? `${defaultWhen(trip, now).slice(0, 10)}T00:00`,
                    allDay: !intent.hasTime,
                    ...(intent.until ? { endDate: intent.until } : {}),
                    personIds,
                    ...(intent.place ? { location: intent.place } : {}),
                    ...(intent.detail ? { notes: intent.detail } : {}),
                    ...(intent.remind && intent.hasTime ? { reminderMinutesBefore: intent.remind } : {}),
                });
                return { kind: "person", label: `Expecting ${names.join(" and ")}`, tripId: trip.id };
            }
        }
    }
}

function defaultWhen(trip: Trip, now: Temporal.Instant): string {
    const today = Time.dateInTimeZone(now, trip.timeZone);
    const date = trip.startDate && today < trip.startDate ? trip.startDate : today;
    return `${date}T12:00`;
}

/** Moves one belonging the way the current mode means, or back if it was already done. */
export async function toggleThing(packing: PackingService, id: TripItemId, mode: ThingsMode): Promise<TripItem | undefined> {
    const tripItem = await packing.getTripItem(id);
    if (!tripItem) return undefined;
    const next = toggledState(tripItem.state, mode);
    return next ? packing.setState(id, next) : tripItem;
}

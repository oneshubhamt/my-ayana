import type { ReadingExecution } from "./execution";
import { amountToDecimal } from "../../domain/graph/values";
import type { ExpenseId, ItemId, ItineraryEventId, PayableId, TripId, TripItemId, TripItemState, WorkItemId } from "../../domain";
import type { Act, ActCandidate, ActChange, ActRecord } from "../reading/act";
import type { Kept } from "../records/records";
import { Time } from "../foundation";
import type { JourneyModel } from "../journey";
import type { ItineraryService } from "./itinerary";
import type { JourneyService } from "./journey";
import type { MoneyService } from "./money";
import type { ItemLibraryService, PackingService } from "./packing";
import type { PreparationService, TaskService } from "./work-items";

export interface ActOutcome {
    readonly label: string;
    /** Puts back what the act changed. */
    readonly undo: () => Promise<void>;
}


const words = (text: string) => text.toLowerCase().replace(/[’]/g, "'").replace(/^(?:the|my|our|a|an)\s+/, "").replace(/[^\p{L}\p{N}' ]+/gu, " ").replace(/\s+/g, " ").trim();
const same = (a: string, b: string) => a === b || a === `${b}s` || b === `${a}s` || a === `${b}es` || b === `${a}es`;

/** How well a target names a record: 3 the same words, 2 all its words in the name, 1 one inside the other. */
export function matchScore(target: string, name: string): number {
    const t = words(target);
    const n = words(name);
    if (!t || !n) return 0;
    const tw = t.split(" ");
    const nw = n.split(" ");
    const all = tw.every((word) => nw.some((other) => same(word, other)));
    if (all && tw.length === nw.length) return 3;
    if (all) return 2;
    return n.includes(t) || (t.length > 3 && t.includes(n)) ? 1 : 0;
}

/** The best matches only: the same words beat a word in common, which beats a part of one. */
function bestByWords<T extends { readonly name: string }>(target: string, options: readonly T[]): T[] {
    const scored = options.map((option) => ({ option, score: matchScore(target, option.name) })).filter((entry) => entry.score > 0);
    const top = Math.max(0, ...scored.map((entry) => entry.score));
    return scored.filter((entry) => entry.score === top).map((entry) => entry.option);
}

/**
 * Finds what an act from the + bar means among a journey's own records, and applies it. Every
 * change comes with its undo, so a slip costs one tap.
 */
export class ActService {
    private review?: (act: Act, tripId: TripId, now: Temporal.Instant, targets?: readonly string[]) => Promise<ActCandidate[]>;
    reviewWith(review: NonNullable<ActService["review"]>): void { this.review = review; }
    private names?: () => Promise<readonly Kept[]>;
    namesFrom(read: () => Promise<readonly Kept[]>): void { this.names = read; }
    private execute?: (candidate: ActCandidate, trip: TripId, now: Temporal.Instant, execution: ReadingExecution) => Promise<ActOutcome>;
    executeWith(execute: NonNullable<ActService["execute"]>): void { this.execute = execute; }
    constructor(
        private readonly journeys: Pick<JourneyService, "journey">,
        private readonly packing: Pick<PackingService, "setState" | "removeFromTrip" | "restoreTripItem" | "updateTripItem">,
        private readonly library: Pick<ItemLibraryService, "update">,
        private readonly money: Pick<MoneyService, "updateExpense" | "deleteExpense" | "restoreExpense" | "updatePayable" | "deletePayable" | "restorePayable" | "setPayablePaid" | "undo">,
        private readonly itinerary: Pick<ItineraryService, "get" | "delete" | "restore" | "reschedule" | "setCompleted">,
        private readonly tasks: Pick<TaskService, "get" | "update" | "setCompleted" | "delete" | "restore">,
        private readonly preparation: Pick<PreparationService, "get" | "setCompleted" | "delete" | "restore">,
    ) {}

    /**
     * The records an act could mean, best matches only; none when nothing of yours fits. With
     * `targets` (record ids a reader has already chosen, likeliest first), exactly those, in that order.
     */
    async candidates(act: Act, tripId: TripId, now: Temporal.Instant = Time.now(), targets?: readonly string[]): Promise<ActCandidate[]> {
        if (this.review) return this.review(act, tripId, now, targets);
        const journey = await this.journeys.journey(tripId, now);
        const resolved = targets?.flatMap((id) => [id, ...(journey?.glance.company.expected.filter((person) => person.id === id).map((person) => person.planId) ?? [])]);
        const found = journey ? candidatesIn(journey, act, resolved) : [];
        return resolved ? found.sort((a, b) => resolved.indexOf(a.id) - resolved.indexOf(b.id)) : found;
    }

    /** The journey's records by name, for the reader's records index. */
    async kept(tripId: TripId, now: Temporal.Instant = Time.now()): Promise<Kept[]> {
        const journey = await this.journeys.journey(tripId, now);
        const kept = journey ? keptIn(journey) : [];
        return this.names ? [...new Map([...kept, ...await this.names()].map((row) => [`${row.kind}:${row.id}`, row])).values()] : kept;
    }

    async apply(candidate: ActCandidate, tripId: TripId, now: Temporal.Instant = Time.now(), execution: ReadingExecution = {}): Promise<ActOutcome> {
        if (this.execute) return this.execute(candidate, tripId, now, execution);
        const { change, name } = candidate;
        const journey = await this.journeys.journey(tripId, now);
        if (!journey) throw new Error("Journey not found.");
        switch (candidate.record) {
            case "thing": {
                const entry = journey.packing.entries.find((each) => each.tripItem.id === candidate.id);
                if (!entry) throw new Error(`${name} is no longer on this journey.`);
                const { tripItem, item } = entry;
                const fields = { quantity: tripItem.quantity, state: tripItem.state, acquiredDuringTrip: tripItem.acquiredDuringTrip, ...(tripItem.bag ? { bag: tripItem.bag } : {}), ...(tripItem.location ? { location: tripItem.location } : {}), ...(tripItem.notes ? { notes: tripItem.notes } : {}) };
                const id = tripItem.id as TripItemId;
                if (change.kind === "state") {
                    await this.packing.setState(id, change.to);
                    return { label: `${name} · ${STATE_WORDS[change.to]}`, undo: async () => { await this.packing.setState(id, change.from); } };
                }
                if (change.kind === "quantity") {
                    await this.packing.updateTripItem(id, { ...fields, quantity: change.to });
                    return { label: `${name} × ${change.to}`, undo: async () => { await this.packing.updateTripItem(id, fields); } };
                }
                if (change.kind === "rename" || change.kind === "group") {
                    const before = { name: item.name, ...(item.category ? { category: item.category } : {}) };
                    await this.library.update(item.id as ItemId, change.kind === "rename" ? { ...before, name: change.to } : { name: item.name, category: change.to });
                    return { label: change.kind === "rename" ? `${name} → ${change.to}` : `${name} → ${change.to}`, undo: async () => { await this.library.update(item.id as ItemId, before); } };
                }
                const removal = await this.packing.removeFromTrip(id);
                return { label: `${name} removed`, undo: () => this.packing.restoreTripItem(removal) };
            }
            case "expense": {
                const entry = journey.money.expenses.find((each) => each.expense.id === candidate.id);
                if (!entry) throw new Error(`${name} is no longer here.`);
                const { expense, category } = entry;
                const fields = { amount: amountToDecimal(expense.sum), occurredOn: expense.occurredOn, ...(category ? { categoryName: category.name } : {}), ...(expense.note ? { note: expense.note } : {}), ...(expense.place ? { place: expense.place } : {}), ...(expense.paymentMethod ? { paymentMethod: expense.paymentMethod } : {}) };
                if (change.kind === "amount") {
                    const edited = await this.money.updateExpense(expense.id as ExpenseId, { ...fields, amount: change.to, ...(expense.revision ? { revision: expense.revision } : {}) });
                    return { label: `${name} corrected`, undo: async () => { if (edited.eventId) await this.money.undo(edited.eventId); } };
                }
                const removed = await this.money.deleteExpense(expense.id as ExpenseId);
                return { label: `${name} removed`, undo: async () => { if (removed) await this.money.restoreExpense(removed); } };
            }
            case "payable": {
                const entry = journey.money.payables.find((each) => each.payable.id === candidate.id);
                if (!entry) throw new Error(`${name} is no longer here.`);
                const { payable, category } = entry;
                const id = payable.id as PayableId;
                const fields = { title: payable.title, ...(payable.sum ? { amount: amountToDecimal(payable.sum) } : {}), ...(category ? { categoryName: category.name } : {}), ...(payable.dueDate ? { dueDate: payable.dueDate } : {}), ...(payable.notes ? { notes: payable.notes } : {}), ...(payable.place ? { place: payable.place } : {}), ...(payable.paymentMethod ? { paymentMethod: payable.paymentMethod } : {}) };
                if (change.kind === "amount") {
                    const edited = await this.money.updatePayable(id, { ...fields, amount: change.to, ...(payable.revision ? { revision: payable.revision } : {}) });
                    return { label: `${name} corrected`, undo: async () => { if (edited.eventId) await this.money.undo(edited.eventId); } };
                }
                if (change.kind === "paid") {
                    const paid = await this.money.setPayablePaid(id, true, { ...(change.amount === undefined || change.amount === payable.amount ? {} : { amount: change.amount }), ...(payable.revision ? { revision: payable.revision } : {}) });
                    return {
                        label: `${name} paid`,
                        undo: async () => {
                            if (paid.eventId) await this.money.undo(paid.eventId);
                        },
                    };
                }
                const removed = await this.money.deletePayable(id);
                return { label: `${name} removed`, undo: async () => { if (removed) await this.money.restorePayable(removed); } };
            }
            case "plan":
            case "person": {
                const id = candidate.id as ItineraryEventId;
                const event = await this.itinerary.get(id);
                if (!event) throw new Error(`${name} is no longer planned.`);
                if (change.kind === "done" || change.kind === "met") {
                    await this.itinerary.setCompleted(id, true);
                    return { label: change.kind === "met" ? `Met ${name}` : `${name} · done`, undo: async () => { await this.itinerary.setCompleted(id, false); } };
                }
                if (change.kind === "when") {
                    await this.itinerary.reschedule(id, change.to, change.allDay);
                    return { label: `${name} moved`, undo: async () => { await this.itinerary.reschedule(id, change.from, Boolean(event.allDay)); } };
                }
                await this.itinerary.delete(id);
                return { label: `${name} removed`, undo: async () => { await this.itinerary.restore(event); } };
            }
            case "task": {
                const id = candidate.id as WorkItemId;
                const task = await this.tasks.get(id);
                if (!task) throw new Error(`${name} is no longer on your list.`);
                const zone = journey.trip.timeZone ?? Time.systemTimeZone();
                const fields = { title: task.title, priority: task.priority ?? "normal", ...(task.dueAt ? { dueAtLocal: Time.instantToTripLocal(task.dueAt, zone) } : {}), ...(task.note ? { note: task.note } : {}) };
                if (change.kind === "done") {
                    await this.tasks.setCompleted(id, true);
                    return { label: `${name} · done`, undo: async () => { await this.tasks.setCompleted(id, false); } };
                }
                if (change.kind === "when") {
                    await this.tasks.update(id, { ...fields, dueAtLocal: change.to });
                    return { label: `${name} moved`, undo: async () => { await this.tasks.update(id, fields); } };
                }
                await this.tasks.delete(id);
                return { label: `${name} removed`, undo: () => this.tasks.restore(task) };
            }
            case "prep": {
                const id = candidate.id as WorkItemId;
                const prep = await this.preparation.get(id);
                if (!prep) throw new Error(`${name} is no longer on your list.`);
                if (change.kind === "done") {
                    await this.preparation.setCompleted(id, true);
                    return { label: `${name} · done`, undo: async () => { await this.preparation.setCompleted(id, false); } };
                }
                await this.preparation.delete(id);
                return { label: `${name} removed`, undo: () => this.preparation.restore(prep) };
            }
        }
    }
}

const STATE_WORDS: Readonly<Record<TripItemState, string>> = {
    need: "to pack", ready: "ready", packed: "packed", "with-me": "with you", "return-packed": "packed for home", home: "home", lost: "lost",
};
export { STATE_WORDS as THING_STATE_WORDS };

/** Every record of the journey a line could name, by name: what the reader's records index is built from. */
function keptIn(journey: JourneyModel): Kept[] {
    const seen = new Set<string>();
    const timeline = journey.timeline.flatMap((group) => group.entries).filter((entry) => !seen.has(entry.id) && Boolean(seen.add(entry.id)));
    return [
        ...journey.packing.entries.map((entry): Kept => ({ id: entry.tripItem.id, kind: "thing", name: entry.item.name, ...(entry.item.aliases ? { aliases: entry.item.aliases } : {}) })),
        ...journey.money.expenses.map((entry): Kept => ({ id: entry.expense.id, kind: "expense", name: entry.expense.note || entry.category?.name || "" })),
        ...journey.money.payables.map((entry): Kept => ({ id: entry.payable.id, kind: "payable", name: entry.payable.title })),
        ...timeline.flatMap((entry): Kept[] => entry.kind === "event" ? [{ id: entry.id, kind: "plan", name: entry.title }] : entry.kind === "task" || entry.kind === "prep" ? [{ id: entry.id, kind: entry.kind, name: entry.title }] : []),
        ...journey.glance.company.expected.map((person): Kept => ({ id: person.id, kind: "person", name: person.name })),
    ].filter((record) => record.name.trim());
}

/** Every record of the journey an act could mean, as name and what it would change. */
function candidatesIn(journey: JourneyModel, act: Act, targets?: readonly string[]): ActCandidate[] {
    // A reader that has chosen the records gives their ids; otherwise the best matches by words.
    const best = <T extends { readonly name: string }>(target: string, options: readonly T[], idOf: (option: T) => string): T[] => {
        if (!targets) return bestByWords(target, options);
        return options.filter((option) => targets.includes(idOf(option))).sort((a, b) => targets.indexOf(idOf(a)) - targets.indexOf(idOf(b)));
    };
    const currency = journey.money.settings.currency;
    const zone = journey.trip.timeZone ?? Time.systemTimeZone();
    const things = journey.packing.entries.map((entry) => ({ name: entry.item.name, entry }));
    const expenses = journey.money.expenses.map((entry) => ({ name: entry.expense.note || entry.category?.name || "", entry }));
    const payables = journey.money.payables.map((entry) => ({ name: entry.payable.title, entry }));
    const seen = new Set<string>();
    const timeline = journey.timeline.flatMap((group) => group.entries).filter((entry) => !seen.has(entry.id) && Boolean(seen.add(entry.id)));
    const plans = timeline.filter((entry) => entry.kind === "event").map((entry) => ({ name: entry.title, entry }));
    const todos = timeline.filter((entry) => entry.kind === "task" || entry.kind === "prep").map((entry) => ({ name: entry.title, entry }));
    const currencies = new Map([...journey.money.expenses.map(({ expense }) => [String(expense.id), expense.currency] as const), ...journey.money.payables.map(({ payable }) => [String(payable.id), payable.currency] as const)]);
    const make = (record: ActRecord, id: string, name: string, change: ActChange): ActCandidate => ({ record, id, name, change, currency: currencies.get(id) ?? currency });
    const thing = (change: (entry: (typeof things)[number]["entry"]) => ActChange | undefined) =>
        best(act.target, things, (option) => option.entry.tripItem.id).flatMap(({ entry }) => {
            const next = change(entry);
            return next ? [make("thing", entry.tripItem.id, entry.item.name, next)] : [];
        });
    const removing = () => [
        ...thing(() => ({ kind: "remove" })),
        ...best(act.target, expenses, (option) => option.entry.expense.id).map(({ entry, name }) => make("expense", entry.expense.id, name, { kind: "remove" })),
        ...best(act.target, payables, (option) => option.entry.payable.id).map(({ entry }) => make("payable", entry.payable.id, entry.payable.title, { kind: "remove" })),
        ...best(act.target, plans, (option) => option.entry.id).map(({ entry }) => make("plan", entry.id, entry.title, { kind: "remove" })),
        ...best(act.target, todos, (option) => option.entry.id).map(({ entry }) => make(entry.kind === "prep" ? "prep" : "task", entry.id, entry.title, { kind: "remove" })),
    ];
    switch (act.verb) {
        case "pack": {
            const to: TripItemState = journey.things.mode === "return" ? "return-packed" : "packed";
            return thing(({ tripItem }) => tripItem.state === to ? undefined : { kind: "state", from: tripItem.state, to });
        }
        case "unpack": {
            const to: TripItemState = journey.phase === "after" || journey.phase === "return" ? "home" : "need";
            return thing(({ tripItem }) => tripItem.state === to || tripItem.state === "ready" ? undefined : { kind: "state", from: tripItem.state, to });
        }
        case "rename":
            return act.to ? thing(() => ({ kind: "rename", to: act.to ?? "" })) : [];
        case "quantity":
            return thing(({ tripItem }) => tripItem.quantity === act.amount ? undefined : { kind: "quantity", from: tripItem.quantity, to: act.amount ?? 1 });
        case "move": {
            if (act.to) return thing(({ item }) => ({ kind: "group", from: item.category ?? "Other", to: act.to ?? "" }));
            const when = act.when;
            if (!when) return [];
            const timed = [...best(act.target, plans, (option) => option.entry.id), ...best(act.target, todos.filter(({ entry }) => entry.kind === "task"), (option) => option.entry.id)];
            return timed.flatMap(({ entry }) => {
                const tz = entry.timeZone ?? zone;
                const from = entry.at ? Time.instantToTripLocal(entry.at, tz) : "";
                const date = when.date ?? (from.slice(0, 10) || journey.today);
                const allDay = when.hour === undefined && Boolean(entry.allDay || !entry.at);
                const time = when.hour !== undefined ? `${String(when.hour).padStart(2, "0")}:${String(when.minute ?? 0).padStart(2, "0")}` : (from.slice(11, 16) || "00:00");
                return [make(entry.kind === "event" ? "plan" : "task", entry.id, entry.title, { kind: "when", from: from || `${date}T00:00`, to: `${date}T${time}`, allDay })];
            });
        }
        case "amount":
            return [
                ...best(act.target, expenses, (option) => option.entry.expense.id).map(({ entry, name }) => make("expense", entry.expense.id, name, { kind: "amount", from: entry.expense.amount, to: act.amount ?? 0 })),
                ...best(act.target, payables, (option) => option.entry.payable.id).map(({ entry }) => make("payable", entry.payable.id, entry.payable.title, { kind: "amount", ...(entry.payable.amount !== undefined ? { from: entry.payable.amount } : {}), to: act.amount ?? 0 })),
            ];
        case "done":
            return [
                ...best(act.target, todos.filter(({ entry }) => !entry.done), (option) => option.entry.id).map(({ entry }) => make(entry.kind === "prep" ? "prep" : "task", entry.id, entry.title, { kind: "done" })),
                ...best(act.target, plans.filter(({ entry }) => !entry.done), (option) => option.entry.id).map(({ entry }) => make("plan", entry.id, entry.title, { kind: "done" })),
            ];
        case "cancel":
            return [
                ...best(act.target, plans, (option) => option.entry.id).map(({ entry }) => make("plan", entry.id, entry.title, { kind: "remove" })),
                ...best(act.target, todos, (option) => option.entry.id).map(({ entry }) => make(entry.kind === "prep" ? "prep" : "task", entry.id, entry.title, { kind: "remove" })),
            ];
        case "met":
            return best(act.target, journey.glance.company.expected, (person) => person.planId).map((person) => make("person", person.planId, person.name, { kind: "met", plan: person.plan }));
        case "paid":
            return best(act.target, payables.filter(({ entry }) => !entry.payable.paid), (option) => option.entry.payable.id).map(({ entry }) => make("payable", entry.payable.id, entry.payable.title, { kind: "paid", ...(act.amount ?? entry.payable.amount) !== undefined ? { amount: act.amount ?? entry.payable.amount } : {} }));
        case "remove":
            return removing();
    }
}

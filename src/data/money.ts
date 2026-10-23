import { amountToDecimal, type Amount } from "../domain/graph/values";
import type { Expense, Payable, TripId, TripMoneySettings } from "../domain";
import { ContractError } from "../domain/graph/codec";
import { recordId, uuid7, type UUID } from "../domain/graph/identity";
import type { Revision } from "../domain/graph/clocks";
import type { RecordData } from "../domain/graph/payloads";
import { isLive } from "../domain/graph/persistence";
import type { Role } from "../domain/graph/schema";
import { AppDatabase } from "./database";
import { projectLibrary, libraryName, libraryAction } from "./library-model";

export interface MoneyLinks {
    readonly categoryName?: string;
    readonly placeName?: string;
    readonly forId?: string | null;
    readonly people?: readonly string[];
    readonly about?: readonly string[];
}
/** Money edits, related library names and history share a single checked graph action. */
export class MoneyRepository {
    constructor(private readonly database: AppDatabase) {}
    defaultCurrency() { return this.database.graph.getSetting("defaultCurrency"); }
    async catalog(tripId: TripId) {
        const graph = await this.database.graph.moneyDirectory(), views = projectLibrary(graph);
        const moneySettings = views.tripMoneySettings.find((row) => row.tripId === tripId), trip = views.trips.find((row) => row.id === tripId);
        if (!moneySettings || !trip) throw new ContractError("The journey no longer exists.");
        return { tripId, moneySettings, trip, defaultCurrency: moneySettings.currency, expenseCategories: [...views.expenseCategories],
            categoryBudgets: views.categoryBudgets.filter((row) => row.tripId === tripId), expenses: views.expenses.filter((row) => row.tripId === tripId), payables: views.payables.filter((row) => row.tripId === tripId),
            budgets: graph.records.filter((row) => row.kind === "budget" && row.owner === String(tripId)) };
    }
    expense(id: string): Promise<Expense | undefined> { return this.database.getRecord("expenses", id); }
    payable(id: string): Promise<Payable | undefined> { return this.database.getRecord("payables", id); }
    async get(id: string) { const result = await this.database.graph.related(recordId(id)); return result.record; }
    async save<K extends "money" | "budget">(kind: K, data: RecordData<K>, options: { readonly id?: string; readonly revision?: Revision; readonly owner?: string; readonly links?: MoneyLinks }) {
        const id = options.id ? recordId(options.id) : uuid7();
        const result = await this.database.graph.editFeatures((snapshot) => {
            const previous = snapshot.records.find((row) => row.id === id), records = snapshot.records.filter(isLive);
            if (previous && (!isLive(previous) || previous.kind !== kind)) throw new ContractError("This money record changed or was removed.");
            const expect: { id: UUID; revision: Revision | null }[] = [{ id, revision: options.revision ?? null }];
            const put: { id: UUID; kind: string; inbox: boolean; owner?: UUID; data: object }[] = [{ id, kind, inbox: previous && isLive(previous) ? previous.inbox : false, ...(options.owner ? { owner: recordId(options.owner) } : {}), data }];
            const putLinks: { from: UUID; role: Role; to: UUID }[] = [], removeLinks: { from: string; role: Role; to: string }[] = [];
            const replace = (role: Role, targets: readonly string[]) => {
                for (const link of snapshot.links) if (!link.deleted && link.from === id && link.role === role && !targets.includes(link.to)) removeLinks.push({ from: id, role, to: link.to });
                for (const to of targets) putLinks.push({ from: id, role, to: recordId(to) });
            };
            const named = (kind: "category" | "place", name: string | undefined) => {
                if (!name?.trim()) return [];
                const found = records.find((row) => row.kind === kind && libraryName(row.data.name) === libraryName(name));
                if (found) return [found.id];
                const newId = uuid7(); expect.push({ id: newId, revision: null }); put.push({ id: newId, kind, inbox: false, data: { name: name.trim(), ...(kind === "place" ? { aliases: [] } : {}) } }); return [newId];
            };
            const links = options.links;
            if (links && "categoryName" in links) replace("in", named("category", links.categoryName));
            if (links && "placeName" in links) replace("at", named("place", links.placeName));
            if (links && "forId" in links) replace("for", links.forId ? [links.forId] : []);
            if (links?.people) replace("with", links.people);
            if (links?.about) replace("about", links.about);
            const changed = kind === "money" && previous && isLive(previous) && previous.kind === "money" && "value" in data && previous.data.value.state !== data.value.state;
            return { writes: [], action: { put, expect, putLinks, removeLinks, transitions: changed ? [id] : [] } };
        });
        return { id, eventId: result.event?.id };
    }
    async remove(id: string, revision: Revision) { return (await this.database.graph.commit({ expect: [{ id, revision }], remove: [id] })).event?.id; }
    undo(id: UUID) { return this.database.graph.undo(id); }
    async saveSettings(tripId: TripId, currency: string, limit: Amount | undefined, expected?: Pick<TripMoneySettings, "revision" | "budgetId" | "budgetRevision">) {
        return this.database.graph.editFeatures((snapshot) => {
            const settings = projectLibrary(snapshot).tripMoneySettings.find((row) => row.tripId === tripId);
            if (!settings) throw new ContractError("The journey no longer exists.");
            if (expected && (JSON.stringify(expected.revision) !== JSON.stringify(settings.revision) || expected.budgetId !== settings.budgetId || JSON.stringify(expected.budgetRevision) !== JSON.stringify(settings.budgetRevision))) throw new ContractError("The money settings changed. Open them again before saving.");
            const { budgetAmount: _amount, budgetLimit: _limit, ...rest } = settings;
            const record = { ...rest, currency: currency as typeof settings.currency, ...(limit ? { budgetAmount: Number(amountToDecimal(limit)), budgetLimit: limit } : {}) };
            return { writes: [], action: libraryAction(snapshot, [{ kind: "put", storeName: "tripMoneySettings", record }]) };
        });
    }
    async categories() { return this.database.getAll("expenseCategories"); }
    async renameCategory(id: string, name: string) {
        const record = await this.get(id);
        if (record?.kind !== "category") throw new ContractError("The category no longer exists.");
        await this.database.graph.commit({ expect: [{ id, revision: record.revision }], put: [{ id, kind: "category", inbox: record.inbox, data: { name } }] });
        return (await this.categories()).find((row) => String(row.id) === id)!;
    }
}

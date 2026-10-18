import { settingValue } from "../domain/graph/settings";
import { ContractError } from "../domain/graph/codec";
import { isLive, type GraphSnapshot } from "../domain/graph/persistence";
import { analyzeIntegrity } from "./integrity";
import { isLibraryCollection, libraryName, projectLibrary, type LibraryWrite } from "./library-model";
import type { AtomicWrite } from "./database";
import { STORES, USER_STORES, type UserData } from "./schema";

export function featureResult(rows: Readonly<Record<string, readonly unknown[]>>, writes: readonly AtomicWrite[]): UserData {
    const data = Object.fromEntries(USER_STORES.map((name) => [name, [...(rows[name] ?? [])]])) as Record<string, unknown[]>;
    for (const write of writes) {
        if (isLibraryCollection(write.storeName) || !data[write.storeName]) throw new ContractError("A feature write must name a remaining physical store.");
        const key = write.kind === "put" ? ("id" in write.record ? write.record.id : "tripId" in write.record ? write.record.tripId : undefined) : write.key;
        if (key === undefined) throw new ContractError("A feature write needs a primary key.");
        data[write.storeName] = data[write.storeName]!.filter((raw) => !(typeof raw === "object" && raw !== null && ("id" in raw ? raw.id : "tripId" in raw ? raw.tripId : undefined) === key));
        if (write.kind === "put") data[write.storeName]!.push(write.record);
    }
    return data as unknown as UserData;
}

export function validateLibraryReferences(data: Readonly<Record<string, readonly unknown[]>>, graph: GraphSnapshot, before?: GraphSnapshot): void {
    const views = projectLibrary(graph), integrity = analyzeIntegrity({ ...data, ...views });
    if (integrity.total) throw new ContractError(`The edit would break a relationship: ${integrity.details[0]!.relationship}.`);
    for (const journey of graph.records.filter(isLive)) if (journey.kind === "journey") {
        settingValue("defaultCurrency", journey.data.currency);
        const budgets = graph.records.filter((record) => isLive(record) && record.kind === "budget" && record.owner === journey.id && record.data.span === undefined
            && !graph.links.some((link) => !link.deleted && link.from === record.id && link.role === "in"));
        if (budgets.length > 1) throw new ContractError("A journey has at most one overall budget.");
        for (const budget of budgets) if (isLive(budget) && budget.kind === "budget" && budget.data.limit.currency !== journey.data.currency) throw new ContractError("The overall budget must use the journey currency.");
        const previous = before?.records.find((record) => isLive(record) && record.id === journey.id);
        if (previous && isLive(previous) && previous.kind === "journey" && previous.data.currency !== journey.data.currency
            && [STORES.expenses, STORES.payables, STORES.categoryBudgets].some((name) => (data[name] ?? []).some((raw) => typeof raw === "object" && raw !== null && "tripId" in raw && raw.tripId === String(journey.id)))) throw new ContractError("The journey currency cannot change while money records exist.");
    }
    for (const value of data[STORES.expenses] ?? []) {
        const expense = value as { intentId?: string; tripId?: string };
        if (!expense.intentId) continue;
        const intent = graph.records.find((row) => row.id === expense.intentId);
        if (!intent || !isLive(intent) || intent.kind !== "intent" || intent.owner !== expense.tripId) throw new ContractError("Spending must refer to an intent in its own journey.");
    }
    const names = new Set<string>();
    for (const record of graph.records.filter(isLive)) if (record.kind === "group") {
        const key = libraryName(record.data.name);
        if (names.has(key)) throw new ContractError("A group with that name already exists.");
        names.add(key);
    }
}

/** Only categories losing a feature reference are candidates; standalone library categories stay. */
export const MONEY_FEATURES: readonly string[] = [STORES.expenses, STORES.payables, STORES.categoryBudgets];
export function unusedCategories(snapshot: GraphSnapshot, rows: Readonly<Record<string, readonly unknown[]>>, writes: readonly AtomicWrite[]): LibraryWrite[] {
    const candidates = new Set<string>();
    for (const write of writes) {
        if (!MONEY_FEATURES.includes(write.storeName)) continue;
        const id = write.kind === "delete" ? write.key : "id" in write.record ? write.record.id : undefined;
        const previous = rows[write.storeName]?.find((raw) => typeof raw === "object" && raw !== null && "id" in raw && raw.id === id);
        if (previous && typeof previous === "object" && "categoryId" in previous && typeof previous.categoryId === "string") candidates.add(previous.categoryId);
    }
    if (!candidates.size) return [];
    const final = featureResult(rows, writes);
    return [...candidates].filter((id) => snapshot.records.some((record) => isLive(record) && record.kind === "category" && record.id === id)
        && !snapshot.links.some((link) => !link.deleted && (link.from === id || link.to === id))
        && !MONEY_FEATURES.some((name) => (final[name as keyof UserData] as readonly { categoryId?: string }[]).some((row) => row.categoryId === id)))
        .map((key) => ({ kind: "delete", storeName: STORES.expenseCategories, key }));
}

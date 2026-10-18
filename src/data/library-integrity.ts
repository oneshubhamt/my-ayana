import { settingValue } from "../domain/graph/settings";
import { ContractError } from "../domain/graph/codec";
import { isLive, type GraphSnapshot } from "../domain/graph/persistence";
import { analyzeIntegrity } from "./integrity";
import { isLibraryCollection, libraryName, projectLibrary } from "./library-model";
import type { AtomicWrite } from "./database";
import { USER_STORES, type UserData } from "./schema";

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
        const previous = before?.records.find((row) => isLive(row) && row.id === journey.id);
        if (previous && isLive(previous) && previous.kind === "journey" && previous.data.currency !== journey.data.currency && previous.data.rates.length) throw new ContractError("Clear the exchange rates before changing the home currency.");
        const budgets = graph.records.filter((record) => isLive(record) && record.kind === "budget" && record.owner === journey.id && record.data.span === undefined
            && !graph.links.some((link) => !link.deleted && link.from === record.id && link.role === "in"));
        if (budgets.length > 1) throw new ContractError("A journey has at most one overall budget.");
        for (const budget of budgets) if (isLive(budget) && budget.kind === "budget" && budget.data.limit.currency !== journey.data.currency) throw new ContractError("The overall budget must use the journey currency.");
    }
    const names = new Set<string>();
    for (const record of graph.records.filter(isLive)) if (record.kind === "group") {
        const key = libraryName(record.data.name);
        if (names.has(key)) throw new ContractError("A group with that name already exists.");
        names.add(key);
    }
}

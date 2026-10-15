import { ContractError } from "../domain/graph/codec";
import { STORAGE } from "../domain/storage";
import type { AtomicWrite } from "./database";
import { STORES } from "./schema";

/** Remaining features share the record store's transaction scope, so deletion cannot race a new reference. */
export const FEATURE_REFERENCE_STORES = [STORAGE.graph.records, STORES.habits, STORES.expenses] as const;
export function guardFeatureWrites(transaction: IDBTransaction, writes: readonly AtomicWrite[], fail: (error: Error) => void): void {
    for (const write of writes) {
        if (write.kind !== "put") continue;
        const value = write.record as unknown as Record<string, unknown>;
        const check = (id: unknown, kind: string, physical = STORAGE.graph.records as string, sameTrip = false) => {
            if (id === undefined) return;
            if (typeof id !== "string") throw new ContractError("A relationship needs a record identity.");
            const request = transaction.objectStore(physical).get(id);
            request.onsuccess = () => {
                const target = request.result as Record<string, unknown> | undefined;
                if (!target || target["deleted"] === true || (physical === STORAGE.graph.records && target["kind"] !== kind)
                    || (sameTrip && target["tripId"] !== value["tripId"])
                    || (kind === "document" && target["owner"] !== undefined && target["owner"] !== value["tripId"])) {
                    fail(new ContractError("A referenced record no longer exists or belongs to another journey."));
                }
            };
        };
        check(value["tripId"], "journey"); check(value["itemId"], "thing"); check(value["personId"], "person"); check(value["placeId"], "place"); check(value["categoryId"], "category");
        for (const id of Array.isArray(value["personIds"]) ? value["personIds"] : []) check(id, "person");
        for (const id of Array.isArray(value["documentIds"]) ? value["documentIds"] : []) check(id, "document");
        for (const id of Array.isArray(value["expenseIds"]) ? value["expenseIds"] : []) check(id, "expense", STORES.expenses, true);
        check(value["habitId"], "habit", STORES.habits, true); check(value["expenseId"], "expense", STORES.expenses, true);
    }
}

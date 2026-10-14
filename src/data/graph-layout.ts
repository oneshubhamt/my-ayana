import { STORAGE } from "../domain/storage";

export const GRAPH_STORES = STORAGE.graph;
export const GRAPH_STORE_NAMES = Object.freeze(Object.values(GRAPH_STORES));
export function ensureGraphSchema(database: IDBDatabase, transaction: IDBTransaction): void {
    for (const name of GRAPH_STORE_NAMES) {
        const keyPath = name === GRAPH_STORES.settings || name === GRAPH_STORES.links ? "key" : "id";
        const store = database.objectStoreNames.contains(name) ? transaction.objectStore(name) : database.createObjectStore(name, { keyPath });
        const paths = name === GRAPH_STORES.records ? ["kind", "owner"] : name === GRAPH_STORES.links ? ["from", "to"] : name === GRAPH_STORES.events ? ["stamp.wall"] : [];
        for (const path of paths) if (!store.indexNames.contains(path)) store.createIndex(path, path);
    }
}

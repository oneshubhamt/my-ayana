import { ContractError, object } from "../domain/graph/codec";
import { recordState, isLive, type RecordState } from "../domain/graph/persistence";
import { STORAGE } from "../domain/storage";

export const GRAPH_STORES = STORAGE.graph;
export const GRAPH_STORE_NAMES = Object.freeze(Object.values(GRAPH_STORES));
export function ensureGraphSchema(database: IDBDatabase, transaction: IDBTransaction): void {
    for (const name of GRAPH_STORE_NAMES) {
        const keyPath = name === GRAPH_STORES.settings || name === GRAPH_STORES.links ? "key" : "id";
        const store = database.objectStoreNames.contains(name) ? transaction.objectStore(name) : database.createObjectStore(name, { keyPath });
        const paths = name === GRAPH_STORES.records ? ["kind", "owner", "_waiting"] : name === GRAPH_STORES.links ? ["from", "to", "role"] : name === GRAPH_STORES.events ? ["stamp.wall", "type", "evidence.observation"] : [];
        const pairs = name === GRAPH_STORES.records ? [["ownerKind", ["owner", "kind"]]] as const : name === GRAPH_STORES.links ? [["fromRole", ["from", "role"]], ["toRole", ["to", "role"]]] as const : [];
        for (const [index, path] of pairs) if (!store.indexNames.contains(index)) store.createIndex(index, [...path]);
        for (const path of paths) if (!store.indexNames.contains(path)) store.createIndex(path, path);
    }
}

/** IDB cannot index booleans. This disposable storage key is checked and omitted from exports. */
export function storedRecord(row: RecordState) { return { ...row, _waiting: isLive(row) && row.inbox ? 1 : 0 }; }
export function readStoredRecord(raw: unknown): RecordState {
    if (!raw || typeof raw !== "object") return recordState(raw);
    const fields = object(raw, [...Object.keys(raw), "_waiting"]);
    const { _waiting, ...value } = fields;
    const row = recordState(value);
    if (_waiting !== undefined && _waiting !== (isLive(row) && row.inbox ? 1 : 0)) throw new ContractError("Invalid inbox index key.");
    return row;
}

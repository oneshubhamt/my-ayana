import { graphSetting } from "../domain/graph/persistence";
import { DEFAULT_SETTINGS } from "../domain/graph/settings";
import { ContractError, member } from "../domain/graph/codec";
import { dependency } from "../domain/graph/changes";
import { recordId, type UUID } from "../domain/graph/identity";
import { isLive, linkKey, storedLink, type StoredLink } from "../domain/graph/persistence";
import { recordGraph, type GraphRecord } from "../domain/graph/records";
import { KINDS, ROLE_NAMES, type Kind, type Role } from "../domain/graph/schema";
import { GRAPH_STORES, readStoredRecord } from "./graph-layout";

export const GRAPH_READ_LIMITS = Object.freeze({ records: 10_000, links: 50_000, requests: 100_000 });
export interface GraphRead<T> { readonly value: T; readonly dependencies: ReadonlySet<string> }
export interface JourneyGraph {
    readonly journey: Extract<GraphRecord, { kind: "journey" }> | undefined;
    readonly owned: readonly UUID[];
    readonly records: readonly GraphRecord[];
    readonly links: readonly StoredLink[];
}
type Enqueue = <T>(request: IDBRequest<T>, receive: (value: T) => void) => void;
const sorted = <T>(items: Iterable<T>, key: (value: T) => string): readonly T[] => Object.freeze([...items].sort((a, b) => key(a).localeCompare(key(b), "en")));

/** Dependent requests are queued inside success events, keeping one real IDB snapshot alive. */
function read<T>(database: IDBDatabase, start: (transaction: IDBTransaction, enqueue: Enqueue) => void, finish: () => GraphRead<T>, settings = false): Promise<GraphRead<T>> {
    return new Promise((resolve, reject) => {
        const transaction = database.transaction([GRAPH_STORES.records, GRAPH_STORES.links, ...(settings ? [GRAPH_STORES.settings] : [])], "readonly");
        let pending = 0, requests = 0, result: GraphRead<T>, failure: unknown;
        const abort = (error: unknown) => { failure = error; try { transaction.abort(); } catch { reject(error); } };
        transaction.oncomplete = () => resolve(result);
        transaction.onabort = () => reject(failure ?? transaction.error ?? new Error("The graph read was aborted."));
        const enqueue: Enqueue = (request, receive) => {
            if (++requests > GRAPH_READ_LIMITS.requests) throw new ContractError("The graph read exceeds its request limit.");
            pending++;
            request.onsuccess = () => {
                try { receive(request.result); if (--pending === 0) result = finish(); }
                catch (error) { abort(error); }
            };
        };
        try { start(transaction, enqueue); } catch (error) { abort(error); }
    });
}
function rows(value: readonly unknown[], maximum: number): void {
    if (value.length > maximum) throw new ContractError("The graph read exceeds its size limit.");
}

/** Library directories use kind indexes; grouping and overall budgets also read the 'in' range. */
export function readLibrary(database: IDBDatabase, kinds: readonly Kind[], roles: readonly Role[]): Promise<GraphRead<Pick<JourneyGraph, "records" | "links">>> {
    const dependencies = new Set(kinds.map(dependency.kind)), records: GraphRecord[] = [];
    let links: readonly StoredLink[] = [];
    return read(database, (transaction, enqueue) => {
        for (const kind of kinds) enqueue(transaction.objectStore(GRAPH_STORES.records).index("kind").getAll(kind, GRAPH_READ_LIMITS.records + 1), (raw) => {
            rows(raw, GRAPH_READ_LIMITS.records);
            records.push(...raw.map(readStoredRecord).filter(isLive));
            rows(records, GRAPH_READ_LIMITS.records);
        });
        for (const role of roles) enqueue(transaction.objectStore(GRAPH_STORES.links).index("role").getAll(role, GRAPH_READ_LIMITS.links + 1), (raw) => {
            rows(raw, GRAPH_READ_LIMITS.links); links = [...links, ...raw.map(storedLink).filter((link) => !link.deleted)];
        });
    }, () => {
        const byId = new Map(records.map((record) => [record.id, record]));
        const selected = links.filter((link) => byId.has(recordId(link.from)));
        for (const link of selected) {
            const source = byId.get(recordId(link.from))!;
            if (link.key !== linkKey(link, source)) throw new ContractError("A library relationship has an invalid slot.");
            if (source.kind === "thing" && kinds.includes("group") && byId.get(recordId(link.to))?.kind !== "group") throw new ContractError("A thing's group no longer exists.");
        }
        if (roles.length) for (const id of byId.keys()) dependencies.add(dependency.from(id));
        return { value: Object.freeze({ records: sorted(records, (record) => record.id), links: sorted(selected, (link) => link.key) }), dependencies };
    });
}

export function readRecords(database: IDBDatabase, query: { readonly kind?: Kind; readonly owner?: UUID }): Promise<GraphRead<readonly GraphRecord[]>> {
    if (query.kind !== undefined) member(query.kind, KINDS, "record kind");
    if (query.owner !== undefined) recordId(query.owner);
    if (query.kind === undefined && query.owner === undefined) throw new ContractError("A record query needs a kind or owner.");
    const dependencies = new Set([query.owner ? dependency.owner(query.owner) : dependency.kind(query.kind!)]);
    let result: readonly GraphRecord[] = [];
    return read(database, (transaction, enqueue) => {
        const store = transaction.objectStore(GRAPH_STORES.records);
        const index = query.owner ? (query.kind ? "ownerKind" : "owner") : "kind";
        const key = query.owner && query.kind ? [query.owner, query.kind] : query.owner ?? query.kind!;
        enqueue(store.index(index).getAll(key, GRAPH_READ_LIMITS.records + 1), (raw) => {
            rows(raw, GRAPH_READ_LIMITS.records);
            result = sorted(raw.map(readStoredRecord).filter(isLive), (item) => item.id);
        });
    }, () => ({ value: result, dependencies }));
}

export function readRelated(database: IDBDatabase, id: UUID, role?: Role) {
    recordId(id); if (role !== undefined) member(role, ROLE_NAMES, "link role");
    const dependencies = new Set([dependency.record(id), dependency.owner(id), dependency.from(id), dependency.to(id)]);
    let record: GraphRecord | undefined, owned: readonly GraphRecord[] = [], incoming: readonly StoredLink[] = [], outgoing: readonly StoredLink[] = [];
    return read(database, (transaction, enqueue) => {
        const records = transaction.objectStore(GRAPH_STORES.records), links = transaction.objectStore(GRAPH_STORES.links);
        enqueue(records.get(id), (raw: unknown) => { if (raw !== undefined) { const state = readStoredRecord(raw); if (isLive(state)) record = state; } });
        enqueue(records.index("owner").getAll(id, GRAPH_READ_LIMITS.records + 1), (raw) => { rows(raw, GRAPH_READ_LIMITS.records); owned = sorted(raw.map(readStoredRecord).filter(isLive), (item) => item.id); });
        for (const direction of ["from", "to"] as const) enqueue(links.index(role ? `${direction}Role` : direction).getAll(role ? [id, role] : id, GRAPH_READ_LIMITS.links + 1), (raw) => {
            rows(raw, GRAPH_READ_LIMITS.links);
            const result = sorted(raw.map(storedLink).filter((item) => !item.deleted), (item) => item.key);
            if (direction === "from") outgoing = result; else incoming = result;
        });
    }, () => ({ value: Object.freeze({ record, owned, incoming, outgoing }), dependencies }));
}

/** Ownership closure, boundary links and reference closure, all from one readonly transaction. */
export function readJourney(database: IDBDatabase, id: UUID, directories: readonly Kind[] = []): Promise<GraphRead<JourneyGraph & { readonly defaultCurrency?: string }>> {
    let defaultCurrency: string | undefined;
    recordId(id);
    const dependencies = new Set<string>(), records = new Map<UUID, GraphRecord>(), links = new Map<string, StoredLink>();
    const requested = new Set<UUID>(), scope = new Set<UUID>();
    return read(database, (transaction, enqueue) => {
        const recordStore = transaction.objectStore(GRAPH_STORES.records), linkStore = transaction.objectStore(GRAPH_STORES.links);
        const includeLinks = (raw: readonly unknown[]) => {
            rows(raw, GRAPH_READ_LIMITS.links);
            for (const value of raw) {
                const link = storedLink(value);
                if (link.deleted) continue;
                links.set(link.key, link);
                if (links.size > GRAPH_READ_LIMITS.links) throw new ContractError("The journey has too many relationships to open together.");
                load(recordId(link.from)); load(recordId(link.to));
            }
        };
        const include = (record: GraphRecord) => {
            if (records.has(record.id)) return;
            records.set(record.id, record);
            if (records.size > GRAPH_READ_LIMITS.records) throw new ContractError("The journey has too many referenced records to open together.");
            dependencies.add(dependency.record(record.id)); dependencies.add(dependency.from(record.id));
            if (record.owner) load(record.owner);
            if (record.kind === "carried") load(record.data.thing);
            enqueue(linkStore.index("from").getAll(record.id, GRAPH_READ_LIMITS.links + 1), includeLinks);
        };
        const descend = (record: GraphRecord) => {
            if (scope.has(record.id)) return;
            scope.add(record.id);
            dependencies.add(dependency.owner(record.id)); dependencies.add(dependency.to(record.id));
            enqueue(recordStore.index("owner").getAll(record.id, GRAPH_READ_LIMITS.records + 1), (raw) => {
                rows(raw, GRAPH_READ_LIMITS.records);
                for (const value of raw) { const state = readStoredRecord(value); if (isLive(state)) { requested.add(state.id); include(state); descend(state); } }
            });
            enqueue(linkStore.index("to").getAll(record.id, GRAPH_READ_LIMITS.links + 1), includeLinks);
        };
        const load = (key: UUID) => {
            if (requested.has(key)) return;
            requested.add(key); dependencies.add(dependency.record(key));
            if (requested.size > GRAPH_READ_LIMITS.records) throw new ContractError("The journey reference closure is too large.");
            enqueue(recordStore.get(key), (raw: unknown) => {
                if (raw === undefined) return;
                const record = readStoredRecord(raw); if (!isLive(record)) return;
                if (key === id && record.kind !== "journey") throw new ContractError("This record is not a journey.");
                include(record); if (key === id) descend(record);
            });
        };
        load(id);
        for (const kind of directories) {
            dependencies.add(dependency.kind(kind));
            enqueue(recordStore.index("kind").getAll(kind, GRAPH_READ_LIMITS.records + 1), (raw) => { rows(raw, GRAPH_READ_LIMITS.records); for (const value of raw) { const record = readStoredRecord(value); if (isLive(record)) { requested.add(record.id); include(record); } } });
        }
        if (directories.length) {
            dependencies.add(dependency.setting("defaultCurrency"));
            enqueue(transaction.objectStore(GRAPH_STORES.settings).get("defaultCurrency"), (raw: unknown) => { defaultCurrency = raw === undefined ? DEFAULT_SETTINGS.defaultCurrency : graphSetting(raw).value; });
        }
    }, () => {
        // A partial view closes over references/owners, so the same graph contracts apply.
        for (const link of links.values()) {
            const source = records.get(link.from as UUID);
            if (!source || link.key !== linkKey(link, source)) throw new ContractError("A live link has an invalid slot.");
        }
        recordGraph({ records: [...records.values()], links: [...links.values()].map(({ from, role, to }) => ({ from, role, to })) });
        return { value: Object.freeze({ journey: records.get(id) as Extract<GraphRecord, { kind: "journey" }> | undefined,
            ...(defaultCurrency ? { defaultCurrency } : {}), owned: Object.freeze([...scope].filter((key) => key !== id).sort()), records: sorted(records.values(), (item) => item.id), links: sorted(links.values(), (item) => item.key) }), dependencies };
    }, directories.length > 0);
}

export function readInbox(database: IDBDatabase): Promise<GraphRead<Pick<JourneyGraph, "records" | "links">>> {
    let records: readonly GraphRecord[] = [];
    return read(database, (transaction, enqueue) => {
        enqueue(transaction.objectStore(GRAPH_STORES.records).index("_waiting").getAll(1, GRAPH_READ_LIMITS.records + 1), (raw) => {
            rows(raw, GRAPH_READ_LIMITS.records); records = sorted(raw.map(readStoredRecord).filter(isLive), (row) => row.id);
        });
    }, () => ({ value: { records, links: [] }, dependencies: new Set(KINDS.map(dependency.kind)) }));
}

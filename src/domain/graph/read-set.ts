import { StaleGraphAction } from "./actions";
import { graphSnapshot, type GraphSnapshot } from "./persistence";

type Collection = keyof GraphSnapshot;
const identity = (row: object): string => "id" in row ? String(row.id) : "key" in row ? String(row.key) : "";
const observed = (value: unknown, mode: "value" | "keys" | "shape") => mode === "keys" ? value && typeof value === "object" ? Object.keys(value) : [] : mode === "shape" ? value === null ? "null" : Array.isArray(value) ? "array" : typeof value : value;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const at = (value: unknown, path: readonly string[]): unknown => path.reduce<unknown>((current, key) => current && typeof current === "object" ? Object.getOwnPropertyDescriptor(current, key)?.value : undefined, value);

/** Read-only planning traces base facts, including absence and collection membership.
 * A scan is intentionally conservative about insertions/removals. Reading an id or
 * kind does not claim to have read an unrelated record's payload. Derived draft values
 * still guard the corresponding base fact, never an intermediate private revision.
 */
export class GraphReadSet {
    private readonly base: GraphSnapshot;
    private readonly indexes = new Map<Collection, Map<string, object>>();
    private readonly memberships = new Map<string, { collection: Collection; select: (row: object) => boolean; keys: readonly string[] }>();
    private readonly reads = new Map<string, { collection: Collection; id: string; path: readonly string[]; mode: "value" | "keys" | "shape"; value: unknown }>();
    constructor(base: GraphSnapshot, private readonly enabled = true) { this.base = graphSnapshot(base); if (enabled) for (const key of ["records", "links", "settings", "events"] as const) this.indexes.set(key, new Map(this.base[key].map((row) => [identity(row), row]))); }
    collection<K extends Collection>(collection: K, rows: GraphSnapshot[K], scope = "all", select: (row: object) => boolean = () => true): GraphSnapshot[K] {
        if (!this.enabled) return rows;
        const key = `${collection}:${scope}`;
        if (!this.memberships.has(key)) this.memberships.set(key, { collection, select, keys: this.base[collection].filter(select).map(identity) });
        return rows.map((row) => this.wrap(collection, identity(row), row, [])) as unknown as GraphSnapshot[K];
    }
    snapshot(snapshot: GraphSnapshot): GraphSnapshot {
        if (!this.enabled) return snapshot;
        return new Proxy({ ...snapshot }, { get: (target, key) => {
            if (key === "records" || key === "links" || key === "settings" || key === "events") return this.collection(key, target[key]);
            return Reflect.get(target, key);
        }, getOwnPropertyDescriptor: (target, key) => {
            const descriptor = Reflect.getOwnPropertyDescriptor(target, key);
            if (descriptor && (key === "records" || key === "links" || key === "settings" || key === "events")) return { ...descriptor, value: this.collection(key, target[key]) };
            return descriptor;
        } });
    }
    private note(collection: Collection, id: string, path: readonly string[], mode: "value" | "keys" | "shape" = "value") {
        const key = JSON.stringify([collection, id, path, mode]); if (this.reads.has(key)) return;
        const row = this.indexes.get(collection)?.get(id), value = at(row, path);
        this.reads.set(key, { collection, id, path, mode, value: observed(value, mode) });
    }
    private wrap(collection: Collection, id: string, source: unknown, path: readonly string[]): unknown {
        if (!source || typeof source !== "object") { this.note(collection, id, path); return source; }
        this.note(collection, id, path, "shape");
        const target: object = Array.isArray(source) ? [...source] : { ...source };
        const get = (key: string | symbol) => {
            const value = Reflect.get(target, key);
            if (typeof key === "symbol" || typeof value === "function") return value;
            return this.wrap(collection, id, value, [...path, key]);
        };
        return new Proxy(target, {
            get: (_target, key) => get(key),
            has: (_target, key) => { if (typeof key === "string") this.note(collection, id, [...path, key]); return Reflect.has(target, key); },
            ownKeys: () => { this.note(collection, id, path, "keys"); return Reflect.ownKeys(target); },
            getOwnPropertyDescriptor: (_target, key) => {
                const descriptor = Reflect.getOwnPropertyDescriptor(target, key);
                // Array length is non-configurable; return its actual primitive descriptor.
                return descriptor && "value" in descriptor ? { ...descriptor, value: get(key) } : descriptor;
            },
        });
    }
    assert(current: GraphSnapshot): void {
        if (!this.enabled && !same([this.base.records, this.base.links, this.base.settings], [current.records, current.links, current.settings])) throw new StaleGraphAction();
        for (const { collection, select, keys } of this.memberships.values()) if (!same(current[collection].filter(select).map(identity), keys)) throw new StaleGraphAction();
        const indexes = new Map<Collection, Map<string, object>>();
        for (const { collection, id, path, mode, value } of this.reads.values()) {
            let index = indexes.get(collection); if (!index) { index = new Map(current[collection].map((row) => [identity(row), row])); indexes.set(collection, index); }
            const actual = at(index.get(id), path);
            if (!same(observed(actual, mode), value)) throw new StaleGraphAction();
        }
    }
}

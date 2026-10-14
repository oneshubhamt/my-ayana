import { STORAGE } from "../domain/storage";
import { ContractError, integer, member, object } from "../domain/graph/codec";
import { changeStamp, compareStamps, tickClock, type ChangeStamp } from "../domain/graph/clocks";
import { deviceId, uuid7, type UUID } from "../domain/graph/identity";
import { graphSetting, graphSnapshot, isLive, SETTING_KEYS, type GraphSnapshot, type SettingKey } from "../domain/graph/persistence";
import { detachGraphAction, planGraphAction, planGraphUndo, type ActionContext, type ActionResult } from "../domain/graph/actions";
import { recordedInstant } from "../domain/graph/record-values";
import { recordGraph } from "../domain/graph/records";
import type { AppDatabase } from "./database";
import { GRAPH_STORES, GRAPH_STORE_NAMES } from "./graph-layout";

export interface Installation { readonly key: typeof STORAGE.installation; readonly device: UUID; readonly generation: number; readonly clock?: ChangeStamp }
export function installation(value: unknown): Installation {
    const fields = object(value, ["key", "device", "generation", "clock"]);
    if (fields["key"] !== STORAGE.installation) throw new ContractError("Invalid installation metadata.");
    const device = deviceId(fields["device"]), generation = integer(fields["generation"], "database generation");
    const clock = fields["clock"] === undefined ? undefined : changeStamp(fields["clock"]);
    if (clock && clock.device !== device) throw new ContractError("Installation clock belongs to another device.");
    return Object.freeze({ key: STORAGE.installation, device, generation, ...(clock ? { clock } : {}) });
}

/** The callback is synchronous and runs inside the last IDB request event. No timer/hash/network await can expire the transaction. */
export function snapshotTransaction<T>(database: IDBDatabase, names: readonly string[], mode: IDBTransactionMode, decide: (rows: Readonly<Record<string, readonly unknown[]>>, transaction: IDBTransaction) => T): Promise<T> {
    return new Promise((resolve, reject) => {
        const transaction = database.transaction([...names], mode), rows: Record<string, readonly unknown[]> = {};
        let remaining = names.length, result: T, failure: unknown;
        transaction.oncomplete = () => resolve(result);
        transaction.onabort = () => reject(failure ?? transaction.error ?? new Error("The database transaction was aborted."));
        const abort = (error: unknown) => { failure = error; try { transaction.abort(); } catch { reject(error); } };
        try {
            for (const name of names) {
                const request = transaction.objectStore(name).getAll();
                request.onsuccess = () => {
                    rows[name] = request.result as readonly unknown[];
                    if (--remaining === 0) try { result = decide(rows, transaction); } catch (error) { abort(error); }
                };
            }
        } catch (error) { abort(error); }
    });
}
export function snapshotFromRows(rows: Readonly<Record<string, readonly unknown[]>>): GraphSnapshot {
    return graphSnapshot({ records: rows[GRAPH_STORES.records], links: rows[GRAPH_STORES.links], events: rows[GRAPH_STORES.events],
        settings: rows[GRAPH_STORES.settings]?.filter((row) => !(typeof row === "object" && row !== null && "key" in row && row.key === STORAGE.installation)) });
}
export function installationFromRows(rows: Readonly<Record<string, readonly unknown[]>>): Installation | undefined {
    const value = rows[GRAPH_STORES.settings]?.find((row) => typeof row === "object" && row !== null && "key" in row && row.key === STORAGE.installation);
    return value === undefined ? undefined : installation(value);
}
export async function withGraphLock<T>(work: () => Promise<T>): Promise<T> {
    if (typeof navigator !== "undefined" && navigator.locks) return navigator.locks.request(STORAGE.writeLock, work);
    // The complete read/decide/write also lives in one overlapping readwrite transaction,
    // which serializes actions in hosts without Web Locks (including the Node test host).
    return work();
}
export function latestStamp(snapshot: GraphSnapshot): ChangeStamp | undefined {
    let latest: ChangeStamp | undefined;
    for (const item of [...snapshot.records, ...snapshot.links, ...snapshot.settings, ...snapshot.events]) {
        if (!latest || compareStamps(item.stamp, latest) > 0) latest = item.stamp;
    }
    return latest;
}

export class GraphRepository {
    private readonly settingReads = new Map<SettingKey, Promise<string>>();
    constructor(private readonly database: AppDatabase) {
        database.onChange((stores) => { if (stores === "all" || stores.includes(GRAPH_STORES.settings)) this.settingReads.clear(); });
    }
    async snapshot(): Promise<GraphSnapshot> {
        return snapshotTransaction(await this.database.open(), GRAPH_STORE_NAMES, "readonly", snapshotFromRows);
    }
    async view() {
        const saved = await this.snapshot();
        return recordGraph({ records: saved.records.filter(isLive), links: saved.links.filter((item) => !item.deleted).map(({ from, role, to }) => ({ from, role, to })) });
    }
    /** One coherent graph view. The full reference snapshot is bounded; feature indexes can narrow it later. */
    async related(id: UUID) {
        const view = await this.view();
        return Object.freeze({ record: view.records.find((item) => item.id === id),
            owned: Object.freeze(view.records.filter((item) => item.owner === id)),
            incoming: Object.freeze(view.links.filter((item) => item.to === id)), outgoing: Object.freeze(view.links.filter((item) => item.from === id)) });
    }
    async getSetting(key: SettingKey): Promise<string> {
        member(key, SETTING_KEYS, "setting");
        let pending = this.settingReads.get(key);
        if (!pending) {
            pending = this.database.open().then((database) => snapshotTransaction(database, [GRAPH_STORES.settings], "readonly", (rows) => {
                const raw = rows[GRAPH_STORES.settings]?.find((row) => typeof row === "object" && row !== null && "key" in row && row.key === key);
                return raw === undefined ? (key === "theme" ? "system" : "INR") : graphSetting(raw).value;
            }));
            this.settingReads.set(key, pending);
            const current = pending;
            pending.catch(() => { if (this.settingReads.get(key) === current) this.settingReads.delete(key); });
        }
        return pending;
    }
    async setSetting(key: SettingKey, value: string): Promise<void> {
        await this.write((snapshot, context) => planGraphAction(snapshot, { settings: [{ key, value, expected: snapshot.settings.find((item) => item.key === key)?.revision ?? null }] }, context));
    }
    async commit(action: unknown): Promise<ActionResult> {
        // Detach before the lock wait so callers cannot mutate an in-flight command.
        const detached = detachGraphAction(action);
        return this.write((snapshot, context) => planGraphAction(snapshot, detached, context));
    }
    undo(eventId: UUID): Promise<ActionResult> { return this.write((snapshot, context) => planGraphUndo(snapshot, eventId, context)); }
    private async write(plan: (snapshot: GraphSnapshot, context: ActionContext) => ActionResult): Promise<ActionResult> {
        const id = uuid7(), freshDevice = uuid7();
        return withGraphLock(async () => {
            const database = await this.database.open();
            const result = await snapshotTransaction(database, GRAPH_STORE_NAMES, "readwrite", (rows, transaction) => {
                const before = snapshotFromRows(rows), local = installationFromRows(rows) ?? installation({ key: STORAGE.installation, device: freshDevice, generation: 0 });
                const now = Date.now(), stamp = tickClock(local.device, now, local.clock, latestStamp(before));
                const context: ActionContext = { id, stamp, at: recordedInstant({ milliseconds: now, zone: Intl.DateTimeFormat().resolvedOptions().timeZone }), actor: { source: "user", device: local.device } };
                const next = plan(before, context);
                if (!next.event) return next;
                for (const delta of next.event.records) transaction.objectStore(GRAPH_STORES.records).put(delta.after);
                for (const delta of next.event.links) transaction.objectStore(GRAPH_STORES.links).put(delta.after);
                for (const delta of next.event.settings) transaction.objectStore(GRAPH_STORES.settings).put(delta.after);
                transaction.objectStore(GRAPH_STORES.events).add(next.event);
                transaction.objectStore(GRAPH_STORES.settings).put(installation({ ...local, clock: stamp, generation: local.generation + 1 }));
                return next;
            });
            if (result.event) this.database.graphCommitted();
            return result;
        });
    }
}

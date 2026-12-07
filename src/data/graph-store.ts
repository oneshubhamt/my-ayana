import { deepFreeze } from "./immutable";
import { compactHistory as planHistory } from "../domain/graph/history";
import { withRecoveryLock } from "./recovery-lock";
import { checkedState, planIncrementalAction, type IncrementalResult } from "../domain/graph/incremental";
import { observationEvent, readingEvidence, type ReadingEvidence } from "../domain/graph/observations";
import { retainedFiles, fileContent } from "../domain/graph/files";
import { verifiedPublication, type VerifiedFile } from "./files";
import { retainObservations } from "./observations-model";
import { projectCorrections, ObservationRepository } from "./observations";
import { checkMomentIdentity } from "../domain/graph/moments";
import { checkTrailIdentity, unpackTrail } from "../domain/graph/trail";
import { USER_STORES } from "./schema";
import { featureResult, validateLibraryReferences } from "./library-integrity";
import { projectLibrary, type LibraryCollection, type LibraryViews } from "./library-model";
import { STORAGE } from "../domain/storage";
import { ContractError, integer, member, object } from "../domain/graph/codec";
import { advanceRevision, changeStamp, compareStamps, tickClock, type ChangeStamp } from "../domain/graph/clocks";
import { deviceId, recordId, uuid7, type UUID } from "../domain/graph/identity";
import { changeEvent, graphSetting, graphSnapshot, isLive, isObservation, SETTING_KEYS, type CheckedGraphSnapshot, type GraphSnapshot, type SettingKey } from "../domain/graph/persistence";
import { detachGraphAction, planGraphDraft, planGraphBatch, planGraphUndo, type ActionContext, type ActionResult } from "../domain/graph/actions";
import { DEFAULT_SETTINGS, type PortableSettings } from "../domain/graph/settings";
import { dependency } from "../domain/graph/changes";
import type { Kind, Role } from "../domain/graph/schema";
import { readJourney, readLibrary, readRecords, readRelated, readInbox, type GraphRead } from "./graph-reads";
import { nowMilliseconds, recordedInstant } from "../domain/graph/record-values";
import { graphRecord, recordGraph } from "../domain/graph/records";
import type { AppDatabase, AtomicWrite } from "./database";
import { GRAPH_STORES, GRAPH_STORE_NAMES, storedRecord, readStoredRecord } from "./graph-layout";

export interface Installation { readonly key: typeof STORAGE.installation; readonly device: UUID; readonly generation: number; readonly erasure?: number; readonly clock?: ChangeStamp }
export function installation(value: unknown): Installation {
    const fields = object(value, ["key", "device", "generation", "clock", "erasure"]);
    if (fields["key"] !== STORAGE.installation) throw new ContractError("Invalid installation metadata.");
    const device = deviceId(fields["device"]), generation = integer(fields["generation"], "database generation");
    const clock = fields["clock"] === undefined ? undefined : changeStamp(fields["clock"]);
    if (clock && clock.device !== device) throw new ContractError("Installation clock belongs to another device.");
    return Object.freeze({ key: STORAGE.installation, device, generation, ...(fields["erasure"] === undefined ? {} : { erasure: integer(fields["erasure"], "learning erasure") }), ...(clock ? { clock } : {}) });
}

/** The callback is synchronous and runs inside the last IDB request event. No timer/hash/network await can expire the transaction. */
export function snapshotTransaction<T>(database: IDBDatabase, names: readonly string[], mode: IDBTransactionMode, decide: (rows: Readonly<Record<string, readonly unknown[]>>, transaction: IDBTransaction) => T, ranges: Readonly<Record<string, { readonly index: string; readonly key: IDBValidKey }>> = {}): Promise<T> {
    return new Promise((resolve, reject) => {
        const transaction = database.transaction([...names], mode), rows: Record<string, readonly unknown[]> = {};
        let remaining = names.length, result: T, failure: unknown;
        transaction.oncomplete = () => resolve(result);
        transaction.onabort = () => reject(failure ?? transaction.error ?? new Error("The database transaction was aborted."));
        const abort = (error: unknown) => { failure = error; try { transaction.abort(); } catch { reject(error); } };
        try {
            for (const name of names) {
                const range = ranges[name];
                const request = range ? transaction.objectStore(name).index(range.index).getAll(range.key) : transaction.objectStore(name).getAll();
                request.onsuccess = () => {
                    rows[name] = request.result as readonly unknown[];
                    if (--remaining === 0) try { result = decide(rows, transaction); } catch (error) { abort(error); }
                };
            }
        } catch (error) { abort(error); }
    });
}
export function snapshotFromRows(rows: Readonly<Record<string, readonly unknown[]>>): CheckedGraphSnapshot {
    return graphSnapshot({ records: rows[GRAPH_STORES.records]?.map(readStoredRecord), links: rows[GRAPH_STORES.links], events: rows[GRAPH_STORES.events],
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
    /** The decoded graph as of an installation generation; generation -1 and no device: before this device's first write. */
    private stateCache: { generation: number; device: UUID | undefined; snapshot: GraphSnapshot } | undefined;
    private readonly reads = new Map<string, { promise: Promise<unknown>; dependencies?: ReadonlySet<string> }>();
    constructor(private readonly database: AppDatabase) {
        database.onChange((stores, changed) => {
            if (stores === "all") this.stateCache = undefined;
            if (stores !== "all" && !stores.some((store) => GRAPH_STORE_NAMES.includes(store as typeof GRAPH_STORE_NAMES[number]))) return;
            for (const [key, entry] of this.reads) {
                // A pending read has not discovered its full dependency closure yet.
                if (stores === "all" || !changed || !entry.dependencies || changed.some((name) => entry.dependencies!.has(name))) this.reads.delete(key);
            }
        });
    }
    private remembered<T>(key: string, read: (database: IDBDatabase) => Promise<GraphRead<T>>): Promise<T> {
        const old = this.reads.get(key);
        if (old) { this.reads.delete(key); this.reads.set(key, old); return old.promise as Promise<T>; }
        const entry: { promise: Promise<T>; dependencies?: ReadonlySet<string> } = { promise: this.database.open().then(read).then((result) => {
            entry.dependencies = result.dependencies; return result.value;
        }) };
        this.reads.set(key, entry);
        if (this.reads.size > 64) this.reads.delete(this.reads.keys().next().value!);
        entry.promise.catch(() => { if (this.reads.get(key) === entry) this.reads.delete(key); });
        return entry.promise;
    }
    /** Meeting and visit views share the same moments and one coherent indexed read. */
    private momentViews() {
        return this.remembered("collection:momentViews", async (database) => {
            const result = await readLibrary(database, ["moment", "intent", "journey", "place", "person"], ["at", "with", "from", "for"]);
            const views = projectLibrary(result.value);
            return { value: Object.freeze({ encounters: Object.freeze(views.encounters.map((row) => Object.freeze(row))), placeVisits: Object.freeze(views.placeVisits.map((row) => Object.freeze(row))) }), dependencies: result.dependencies };
        });
    }
    collection<K extends LibraryCollection>(name: K): Promise<LibraryViews[K]> {
        if (name === "encounters" || name === "placeVisits") return this.momentViews().then((views) => (name === "encounters" ? views.encounters : views.placeVisits) as unknown as LibraryViews[K]);
        if (name === "corrections") return this.remembered("collection:corrections", async () => ({ value: Object.freeze(projectCorrections(await new ObservationRepository(this.database).list()).map((row) => Object.freeze(row))) as unknown as LibraryViews[K], dependencies: new Set(["observations"]) }));
        const kinds: Record<LibraryCollection, readonly Kind[]> = { corrections: [], journalEntries: ["note"], placeVisits: ["moment", "place"], inboxItems: ["journey", "place", "person", "thing", "group", "carried", "intent", "moment", "money", "budget", "category", "document", "note", "trail"], expenses: ["money", "journey", "place"], payables: ["money", "journey", "place"], categoryBudgets: ["budget"], items: ["thing", "group"], tripMoneySettings: ["journey", "budget"], tripItems: ["carried", "thing"], tripWhereabouts: ["journey", "trail"], trips: ["journey"], people: ["person"], places: ["place"], documents: ["document"], expenseCategories: ["category"], workItems: ["intent", "journey", "place", "trail"], habits: ["intent", "journey"], habitCheckIns: ["intent", "journey", "moment"], itineraryEvents: ["intent", "journey", "place", "document", "money"], encounters: ["moment", "intent", "journey", "place", "person"] };
        return this.remembered(`collection:${name}`, async (database) => {
            const result = name === "inboxItems" ? await readInbox(database) : await readLibrary(database, kinds[name], ["workItems", "habits", "habitCheckIns", "itineraryEvents", "encounters", "placeVisits"].includes(name) ? ["at", "with", "from", "for"] : ["expenses", "payables", "categoryBudgets"].includes(name) ? ["in", "at", "for"] : name === "journalEntries" ? ["mentions"] : name === "tripItems" ? ["in", "at", "with", "for"] : name === "items" || name === "tripMoneySettings" || name === "trips" ? ["in"] : []);
            const value = Object.freeze(projectLibrary(result.value)[name].map((record) => Object.freeze(record))) as unknown as LibraryViews[K];
            return { value, dependencies: result.dependencies };
        });
    }
    /** Money, budgets, categories and journey rates from one indexed snapshot. */
    moneyDirectory() { return this.remembered("money:directory", (database) => readLibrary(database, ["money", "budget", "journey", "category", "place"], ["in", "at", "for"])); }
    /** Everyday reads intents, sums and their kept moments from one indexed snapshot. */
    everydayDirectory() { return this.remembered("everyday:directory", (database) => readLibrary(database, ["intent", "money", "moment", "category", "place"], ["from", "in", "at", "for"])); }
    /** Synchronous planning under the same lock and transaction as the graph and remaining features. */
    editFeatures(decide: (snapshot: GraphSnapshot, rows: Readonly<Record<string, readonly unknown[]>>) => { readonly action?: unknown; readonly observation?: ReadingEvidence; readonly observationLease?: import("./observations").ObservationLease; readonly undo?: UUID; readonly undos?: readonly UUID[]; readonly writes: readonly AtomicWrite[] }): Promise<ActionResult> {
        let writes: readonly AtomicWrite[] = [], observation: ReadingEvidence | undefined;
        return this.write((snapshot, context, rows) => {
            const decision = decide(snapshot, rows); writes = decision.writes; observation = decision.observation;
            if (decision.observationLease) {
                const local = installationFromRows(rows), lease = decision.observationLease;
                if (local?.device !== lease.device || (local.erasure ?? 0) !== lease.erasure || JSON.stringify(snapshot.settings.find((row) => row.key === "learning")?.revision) !== JSON.stringify(lease.consent)) observation = undefined;
            }
            // An empty list of undos is none: only a real undo needs the batch planner.
            return decision.undos?.length ? planGraphBatch(snapshot, decision.undos, decision.action, context) : decision.undo ? planGraphUndo(snapshot, decision.undo, context) : planIncrementalAction(snapshot, decision.action ?? {}, context);
        }, () => writes, () => observation);
    }
    async commitDraft(base: GraphSnapshot, draft: GraphSnapshot, reader: { engine: string; version: string }, prepared?: { evidence: ReadingEvidence; lease: import("./observations").ObservationLease }, reads?: import("../domain/graph/read-set").GraphReadSet): Promise<ActionResult> {
        let evidence: ReadingEvidence | undefined;
        return this.write((snapshot, context, rows) => {
            const local = installationFromRows(rows), consent = snapshot.settings.find((row) => row.key === "learning");
            if (prepared && local?.device === prepared.lease.device && (local.erasure ?? 0) === prepared.lease.erasure && consent?.value === "on" && JSON.stringify(consent.revision) === JSON.stringify(prepared.lease.consent)) evidence = prepared.evidence;
            return planGraphDraft(snapshot, base, draft, { ...context, actor: { source: "reader", device: context.actor.device, ...reader } }, reads);
        }, () => [], () => evidence);
    }
    /** Graph-only coherent snapshots; the feature cutover consumes these in later phases. */
    journey(id: UUID) { return this.remembered(`journey:${id}`, (database) => readJourney(database, id)); }
    journeyDirectory(id: UUID) {
        return this.remembered(`journey-directory:${id}`, async (database) => {
            const result = await readJourney(database, id, ["thing", "group", "person", "place", "document", "category"]);
            return { value: deepFreeze({ views: projectLibrary(result.value), defaultCurrency: result.value.defaultCurrency! }), dependencies: result.dependencies };
        });
    }
    byKind(kind: Kind) { return this.remembered(`kind:${kind}`, (database) => readRecords(database, { kind })); }
    owned(owner: UUID, kind?: Kind) { return this.remembered(`owned:${owner}:${kind ?? "*"}`, (database) => readRecords(database, { owner, ...(kind ? { kind } : {}) })); }
    related(id: UUID, role?: Role) { return this.remembered(`related:${id}:${role ?? "*"}`, (database) => readRelated(database, id, role)); }
    async snapshot(): Promise<GraphSnapshot> {
        return snapshotTransaction(await this.database.open(), GRAPH_STORE_NAMES, "readonly", snapshotFromRows);
    }
    /**
     * Decodes the stored graph once, in idle time after opening, so the first change does not pay
     * for it. Safe against a change in between: every write moves the installation's generation on,
     * and a write uses this copy only while the generation still matches.
     */
    async warm(): Promise<void> {
        if (this.stateCache) return;
        const names = [...GRAPH_STORE_NAMES, ...USER_STORES];
        const read = await snapshotTransaction(await this.database.open(), names, "readonly", (rows) => ({ local: installationFromRows(rows), snapshot: snapshotFromRows(rows) }));
        if (!this.stateCache) this.stateCache = { generation: read.local?.generation ?? -1, device: read.local?.device, snapshot: checkedState(read.snapshot) };
    }
    async view() {
        const saved = await this.snapshot();
        return recordGraph({ records: saved.records.filter(isLive), links: saved.links.filter((item) => !item.deleted).map(({ from, role, to }) => ({ from, role, to })) });
    }
    getSetting<K extends SettingKey>(key: K): Promise<PortableSettings[K]> {
        member(key, SETTING_KEYS, "setting");
        return this.remembered(`setting:${key}`, (database) => new Promise((resolve, reject) => {
            const transaction = database.transaction(GRAPH_STORES.settings, "readonly"), request = transaction.objectStore(GRAPH_STORES.settings).get(key);
            let value: PortableSettings[K], failure: unknown;
            request.onsuccess = () => {
                try { value = (request.result === undefined ? DEFAULT_SETTINGS[key] : graphSetting(request.result).value) as PortableSettings[K]; }
                catch (error) { failure = error; transaction.abort(); }
            };
            transaction.oncomplete = () => resolve({ value, dependencies: new Set([dependency.setting(key)]) });
            transaction.onabort = () => reject(failure ?? transaction.error ?? new Error("Reading the setting failed."));
        }));
    }
    preferences(): Promise<PortableSettings> {
        return this.remembered("preferences", async (database) => ({
            value: await snapshotTransaction(database, [GRAPH_STORES.settings], "readonly", (rows) => {
                const settings = rows[GRAPH_STORES.settings]!.filter((row) => !(typeof row === "object" && row !== null && "key" in row && row.key === STORAGE.installation)).map(graphSetting);
                return Object.freeze({ ...DEFAULT_SETTINGS, ...Object.fromEntries(settings.map(({ key, value }) => [key, value])) }) as PortableSettings;
            }), dependencies: new Set(SETTING_KEYS.map(dependency.setting)),
        }));
    }
    /** Privacy erasure is one transaction even for more days than a normal command's batch limit. */
    async forgetTrails(owner?: UUID): Promise<number> {
        let count = 0;
        await this.write((snapshot, context) => {
            const trails = snapshot.records.filter((row) => isLive(row) && row.kind === "trail" && (!owner || row.owner === owner) && row.data.points !== "");
            if (!trails.length) return { snapshot };
            const owners = new Set<string>();
            const records = trails.map((row) => {
                if (!isLive(row) || row.kind !== "trail") throw new ContractError("Expected a trail.");
                owners.add(row.owner!);
                const forgottenThrough = Math.max(nowMilliseconds(), row.data.forgottenThrough ?? 0, ...unpackTrail(row.data.day, row.data.points).map((point) => point.milliseconds));
                return { before: row, after: graphRecord({ ...row, stamp: context.stamp, revision: advanceRevision(row.revision, context.actor.device), data: { ...row.data, points: "", forgottenThrough } }) };
            });
            count = owners.size;
            const changed = new Map(records.map((delta) => [delta.after.id, delta.after]));
            const event = changeEvent({ id: context.id, schema: 1, stamp: context.stamp, actor: context.actor, records, links: [], settings: [] });
            return { snapshot: graphSnapshot({ ...snapshot, records: snapshot.records.map((row) => changed.get(row.id) ?? row) }), event };
        });
        return count;
    }
    async setSetting(key: SettingKey, value: string): Promise<void> {
        await this.write((snapshot, context) => planIncrementalAction(snapshot, { settings: [{ key, value, expected: snapshot.settings.find((item) => item.key === key)?.revision ?? null }] }, context));
    }
    async commit(action: unknown, file?: VerifiedFile): Promise<ActionResult> {
        // Detach before the lock wait so callers cannot mutate an in-flight command.
        const detached = detachGraphAction(action);
        const fields = object(detached, ["expect", "put", "remove", "putLinks", "removeLinks", "transitions", "retypes", "settings", "redirects"]);
        if (Array.isArray(fields["put"])) for (const raw of fields["put"] as unknown[]) {
            const draft = object(raw, ["id", "kind", "owner", "inbox", "data"]);
            if (draft["kind"] === "moment") await checkMomentIdentity({ id: draft["id"], data: draft["data"] });
            if (draft["kind"] === "trail") await checkTrailIdentity({ id: recordId(draft["id"]), owner: recordId(draft["owner"]), data: draft["data"] });
        }
        return this.write((snapshot, context) => planIncrementalAction(snapshot, detached, context), undefined, undefined, file);
    }
    undo(eventId: UUID): Promise<ActionResult> {
        let observation: ReadingEvidence | undefined;
        return this.write((snapshot, context) => {
            const original = snapshot.events.find((event) => isObservation(event) && event.evidence.context && typeof event.evidence.context === "object" && "changeEvent" in event.evidence.context && event.evidence.context.changeEvent === eventId);
            if (original && isObservation(original)) observation = { ...original.evidence, action: "undo", sampling: "explicit-feedback-v1", observation: original.id, observedAt: context.at };
            return planGraphUndo(snapshot, eventId, context);
        }, () => [], () => observation);
    }
    /** Recovery lifetime precedes the write lock, as for file publication and sweeping. */
    compactHistory(now = nowMilliseconds()): Promise<{ removed: number }> {
        return withRecoveryLock(() => withGraphLock(async () => {
            const result = await snapshotTransaction(await this.database.open(), GRAPH_STORE_NAMES, "readwrite", (rows, transaction) => {
                const before = snapshotFromRows(rows), local = installationFromRows(rows);
                if (!local) return { removed: 0 };
                const stamp = tickClock(local.device, now, local.clock, latestStamp(before));
                const compacted = planHistory(before, now, uuid7(), stamp);
                if (!compacted.summary) return { removed: 0 };
                for (const id of compacted.removed) transaction.objectStore(GRAPH_STORES.events).delete(id);
                transaction.objectStore(GRAPH_STORES.events).add(compacted.summary);
                transaction.objectStore(GRAPH_STORES.settings).put(installation({ ...local, clock: stamp, generation: local.generation + 1 }));
                return { removed: compacted.removed.length };
            });
            if (result.removed) this.database.graphCommitted();
            return result;
        }));
    }
    private writeState(database: IDBDatabase, decide: (rows: Readonly<Record<string, readonly unknown[]>>, transaction: IDBTransaction, before: CheckedGraphSnapshot) => IncrementalResult): Promise<IncrementalResult> {
        return new Promise((resolve, reject) => {
            const transaction = database.transaction([...GRAPH_STORE_NAMES, ...USER_STORES], "readwrite"), rows: Record<string, readonly unknown[]> = {};
            let result: IncrementalResult, failure: unknown, nextCache: typeof this.stateCache;
            const abort = (error: unknown) => { failure = error; try { transaction.abort(); } catch { reject(error); } };
            transaction.onabort = () => reject(failure ?? transaction.error ?? new Error("The graph write was aborted."));
            transaction.oncomplete = () => { this.stateCache = nextCache; resolve(result); };
            const run = (before: GraphSnapshot) => {
                try {
                    result = decide(rows, transaction, checkedState(before));
                    // Read our installation write in the same transaction, after all writes.
                    const request = transaction.objectStore(GRAPH_STORES.settings).get(STORAGE.installation);
                    request.onsuccess = () => { try { if (request.result) { const local = installation(request.result); nextCache = { generation: local.generation, device: local.device, snapshot: result.snapshot }; } } catch (error) { abort(error); } };
                } catch (error) { abort(error); }
            };
            const settings = transaction.objectStore(GRAPH_STORES.settings).getAll();
            settings.onsuccess = () => {
                try {
                    rows[GRAPH_STORES.settings] = settings.result;
                    const local = installationFromRows(rows), cache = this.stateCache;
                    if (cache && (local ? local.generation === cache.generation && local.device === cache.device : cache.generation === -1)) { run(cache.snapshot); return; }
                    const names = [...GRAPH_STORE_NAMES.filter((name) => name !== GRAPH_STORES.settings), ...USER_STORES]; let remaining = names.length;
                    for (const name of names) { const request = transaction.objectStore(name).getAll(); request.onsuccess = () => { rows[name] = request.result; if (--remaining === 0) { try { run(snapshotFromRows(rows)); } catch (error) { abort(error); } } }; }
                } catch (error) { abort(error); }
            };
        });
    }
    private async write(plan: (snapshot: CheckedGraphSnapshot, context: ActionContext, rows: Readonly<Record<string, readonly unknown[]>>) => IncrementalResult, features: () => readonly AtomicWrite[] = () => [], observed: () => ReadingEvidence | undefined = () => undefined, file?: VerifiedFile): Promise<ActionResult> {
        const id = uuid7(), freshDevice = uuid7();
        let observationChanged = false;
        return withGraphLock(async () => {
            const database = await this.database.open();
            const result = await this.writeState(database, (rows, transaction, before) => {
                const local = installationFromRows(rows) ?? installation({ key: STORAGE.installation, device: freshDevice, generation: 0 });
                const now = nowMilliseconds(), stamp = tickClock(local.device, now, local.clock, latestStamp(before));
                const context: ActionContext = { id, stamp, at: recordedInstant({ milliseconds: now, zone: Temporal.Now.timeZoneId() }), actor: { source: "user", device: local.device } };
                let next = plan(before, context, rows);
                const introduced = next.event?.records.filter((delta) => isLive(delta.after) && delta.after.kind === "file" && (!delta.before || !isLive(delta.before))) ?? [];
                if (introduced.length) {
                    const retained = new Map(retainedFiles(before).map((row) => [row.id, row]));
                    for (const delta of introduced) if (isLive(delta.after) && delta.after.kind === "file") {
                        const previous = retained.get(delta.after.id);
                        if (!(previous && fileContent(previous) === fileContent(delta.after)) && !verifiedPublication(file, delta.after)) throw new ContractError("File bytes must be written and verified before their record is published.");
                    }
                }
                const writes = features();
                validateLibraryReferences(featureResult(rows, writes), next.validation ?? next.snapshot, before);
                for (const write of writes) {
                    const store = transaction.objectStore(write.storeName);
                    if (write.kind === "put") store.put(write.record); else store.delete(write.key);
                }
                if (!next.event) return next;
                const change = next.event;
                const evidence = observed();
                if (evidence && next.snapshot.settings.find((row) => row.key === "learning")?.value === "on") {
                    const checked = readingEvidence(evidence);
                    const event = observationEvent({ id: uuid7(), type: "observation", schema: 1, stamp, evidence: { ...checked, context: { ...(checked.context && typeof checked.context === "object" && !Array.isArray(checked.context) ? checked.context : { reading: checked.context }), changeEvent: change.id } } });
                    const retained = retainObservations([...next.snapshot.events, event]);
                    const store = transaction.objectStore(GRAPH_STORES.events);
                    if (!retained.removed.has(event.id)) store.add(event);
                    for (const key of retained.removed) store.delete(key);
                    next = { ...next, snapshot: Object.freeze({ ...next.snapshot, events: retained.events }) };
                    observationChanged = true;
                }
                for (const delta of change.records) transaction.objectStore(GRAPH_STORES.records).put(storedRecord(delta.after));
                for (const delta of change.links) transaction.objectStore(GRAPH_STORES.links).put(delta.after);
                for (const delta of change.settings) transaction.objectStore(GRAPH_STORES.settings).put(delta.after);
                const records = change.records.filter((delta) => !(isLive(delta.after) && delta.after.kind === "trail") && !(delta.before && isLive(delta.before) && delta.before.kind === "trail"));
                const trails = new Set<string>(before.records.filter((row) => isLive(row) && row.kind === "trail").map((row) => row.id));
                change.records.forEach((delta) => { if (isLive(delta.after) && delta.after.kind === "trail") trails.add(delta.after.id); });
                const links = change.links.filter((delta) => !trails.has(delta.after.from) && !trails.has(delta.after.to) && !(delta.before && (trails.has(delta.before.from) || trails.has(delta.before.to))));
                const persisted = records.length || links.length || change.settings.length ? changeEvent({ ...change, records, links }) : undefined;
                if (persisted) transaction.objectStore(GRAPH_STORES.events).add(persisted);
                // The cached proof must describe exactly the committed journal, including trail erasure.
                if (records.length !== change.records.length || links.length !== change.links.length) next = { ...next, snapshot: graphSnapshot({ ...next.snapshot, events: next.snapshot.events.filter((event) => event.id !== change.id).concat(persisted ? [persisted] : []) }) };
                transaction.objectStore(GRAPH_STORES.settings).put(installation({ ...local, clock: stamp, generation: local.generation + 1 }));
                return next;
            });
            if (observationChanged) this.database.observationsCommitted();
            if (result.event || features().length) this.database.graphCommitted(result.event, features().map((write) => write.storeName));
            return result;
        });
    }
}

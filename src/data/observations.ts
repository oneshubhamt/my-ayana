import type { Revision } from "../domain/graph/clocks";
import { retainObservations } from "./observations-model";
import { STORAGE } from "../domain/storage";
import { readingEvidence, observationEvent, type ReadingEvidence, type ObservationEvent } from "../domain/graph/observations";
import { graphEvent, isObservation, graphSetting } from "../domain/graph/persistence";
import { ContractError } from "../domain/graph/codec";
import { uuid7, type UUID } from "../domain/graph/identity";
import { tickClock } from "../domain/graph/clocks";
import { GRAPH_STORES } from "./graph-layout";
import { installation, installationFromRows, snapshotTransaction, withGraphLock } from "./graph-store";
import type { AppDatabase } from "./database";
import { nowMilliseconds } from "../domain/graph/record-values";

export { MAX_OBSERVATIONS } from "../domain/graph/observations";
export interface ObservationLease { readonly device: UUID; readonly erasure: number; readonly consent: Revision }
export class ObservationRepository {
    constructor(private readonly database: AppDatabase) {}
    async list(): Promise<readonly ObservationEvent[]> {
        return snapshotTransaction(await this.database.open(), [GRAPH_STORES.events], "readonly", (rows) => rows[GRAPH_STORES.events]!.map(graphEvent).filter((event): event is ObservationEvent => isObservation(event)), { [GRAPH_STORES.events]: { index: "type", key: "observation" } });
    }
    async lease(): Promise<ObservationLease | undefined> {
        return snapshotTransaction(await this.database.open(), [GRAPH_STORES.settings], "readonly", (rows) => {
            const local = installationFromRows(rows), setting = rows[GRAPH_STORES.settings]!.find((row) => row && typeof row === "object" && "key" in row && row.key === "learning");
            const consent = setting === undefined ? undefined : graphSetting(setting);
            return local && consent?.value === "on" ? Object.freeze({ device: local.device, erasure: local.erasure ?? 0, consent: consent.revision }) : undefined;
        });
    }
    async append(input: ReadingEvidence, lease: ObservationLease): Promise<ObservationEvent | undefined> {
        const evidence = readingEvidence(input), id = uuid7(), freshDevice = uuid7();
        let changed = false;
        return withGraphLock(async () => {
            const result = await snapshotTransaction(await this.database.open(), [GRAPH_STORES.events, GRAPH_STORES.settings], "readwrite", (rows, tx) => {
                const settings = rows[GRAPH_STORES.settings]!.filter((row) => !(row && typeof row === "object" && "key" in row && row.key === STORAGE.installation)).map(graphSetting);
                const consent = settings.find((row) => row.key === "learning"), current = installationFromRows(rows);
                if (consent?.value !== "on" || current?.device !== lease.device || (current.erasure ?? 0) !== lease.erasure || JSON.stringify(consent.revision) !== JSON.stringify(lease.consent)) return undefined;
                const events = rows[GRAPH_STORES.events]!.map(graphEvent), observations = events.filter((event): event is ObservationEvent => isObservation(event)).sort((a, b) => a.id.localeCompare(b.id));
                if (evidence.observation && !observations.some((row) => row.id === evidence.observation)) throw new ContractError("The reading evidence has already been forgotten.");
                const local = installationFromRows(rows) ?? installation({ key: STORAGE.installation, device: freshDevice, generation: 0 });
                const stamp = tickClock(local.device, nowMilliseconds(), local.clock), event = observationEvent({ id, type: "observation", schema: 1, stamp, evidence });
                const store = tx.objectStore(GRAPH_STORES.events); store.add(event); changed = true;
                const { removed } = retainObservations([...events, event]);
                for (const key of removed) store.delete(key);
                tx.objectStore(GRAPH_STORES.settings).put(installation({ ...local, clock: stamp, generation: local.generation + 1 }));
                return removed.has(event.id) ? undefined : event;
            }, { [GRAPH_STORES.events]: { index: "type", key: "observation" } });
            if (changed) this.database.observationsCommitted(); return result;
        });
    }
    async forget(ids?: readonly UUID[]): Promise<void> {
        await withGraphLock(async () => {
            await snapshotTransaction(await this.database.open(), [GRAPH_STORES.events, GRAPH_STORES.settings], "readwrite", (rows, tx) => {
                const observations = rows[GRAPH_STORES.events]!.map(graphEvent).filter((event): event is ObservationEvent => isObservation(event));
                const removed = new Set(ids ?? observations.map((event) => event.id));
                let grew = true;
                while (grew) { grew = false; for (const row of observations) if (row.evidence.observation && removed.has(row.evidence.observation) && !removed.has(row.id)) { removed.add(row.id); grew = true; } }
                for (const event of observations) if (removed.has(event.id)) tx.objectStore(GRAPH_STORES.events).delete(event.id);
                const local = installationFromRows(rows); if (local) tx.objectStore(GRAPH_STORES.settings).put(installation({ ...local, generation: local.generation + 1, erasure: (local.erasure ?? 0) + 1 }));
            }, { [GRAPH_STORES.events]: { index: "type", key: "observation" } });
            this.database.observationsCommitted();
        });
    }
}

export { projectCorrections } from "./observations-model";

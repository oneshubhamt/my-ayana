import { GraphReadSet } from "../domain/graph/read-set";
import { AppDatabase } from "./database";
import { GraphRepository } from "./graph-store";
import { projectLibrary, type LibraryCollection, type LibraryViews } from "./library-model";
import { planGraphAction, planGraphBatch, planGraphUndo, type ActionContext } from "../domain/graph/actions";
import { uuid7, type UUID } from "../domain/graph/identity";
import { isLive, type GraphSnapshot } from "../domain/graph/persistence";
import { DEFAULT_SETTINGS, type PortableSettings, type SettingKey } from "../domain/graph/settings";
import type { Kind, Role } from "../domain/graph/schema";
import { ContractError } from "../domain/graph/codec";
import { nowMilliseconds } from "../domain/graph/record-values";

/** A private command workspace. It cannot open IndexedDB or publish notices; failure discards it.
 * The ordinary services and graph validators run here before the real commit takes its write lock.
 */
export class CommandDraft extends AppDatabase {
    private readonly planned: DraftGraph;
    readonly readSet: GraphReadSet;
    constructor(snapshot: GraphSnapshot, tracing = true) { super(); this.readSet = new GraphReadSet(snapshot, tracing); this.planned = new DraftGraph(this, snapshot, this.readSet); }
    finish() { return this.planned.result(); }
    override get graph(): GraphRepository { return this.planned; }
    override async open(): Promise<IDBDatabase> { throw new ContractError("A command draft cannot access browser storage."); }
    override onChange(): () => void { return () => undefined; }
    override get generation(): number { return this.planned.steps; }
}
class DraftGraph extends GraphRepository {
    steps = 0;
    private readonly device = uuid7();
    constructor(database: AppDatabase, private state: GraphSnapshot, private readonly trace: GraphReadSet) { super(database); }
    result() { return this.state; }
    private context(): ActionContext {
        const wall = Math.max(nowMilliseconds(), ...this.state.records.map((row) => row.stamp.wall));
        return { id: uuid7(), stamp: { wall, counter: this.steps++, device: this.device }, at: { milliseconds: wall, zone: "UTC" as ActionContext["at"]["zone"] }, actor: { source: "user", device: this.device } };
    }
    override async snapshot() { return this.trace.snapshot(this.state); }
    override async collection<K extends LibraryCollection>(name: K): Promise<LibraryViews[K]> { return projectLibrary(this.trace.snapshot(this.state))[name]; }
    override async journeyDirectory(_id: UUID) { return { views: projectLibrary(this.trace.snapshot(this.state)), defaultCurrency: await this.getSetting("defaultCurrency") }; }
    override async everydayDirectory() { return { records: this.trace.collection("records", this.state.records).filter(isLive), links: this.trace.collection("links", this.state.links).filter((row) => !row.deleted) }; }
    override async moneyDirectory() { return { records: this.trace.collection("records", this.state.records).filter(isLive), links: this.trace.collection("links", this.state.links).filter((row) => !row.deleted) }; }
    override async byKind(kind: Kind) { return this.trace.collection("records", this.state.records).filter(isLive).filter((row) => row.kind === kind); }
    override async owned(owner: UUID, kind?: Kind) { return this.trace.collection("records", this.state.records).filter(isLive).filter((row) => row.owner === owner && (!kind || row.kind === kind)); }
    override async related(id: UUID, role?: Role) {
        const links = this.trace.collection("links", this.state.links).filter((row) => !row.deleted && (!role || row.role === role));
        return { record: this.trace.collection("records", this.state.records).filter(isLive).find((row) => row.id === id), owned: await this.owned(id), incoming: links.filter((row) => row.to === id), outgoing: links.filter((row) => row.from === id) };
    }
    override async getSetting<K extends SettingKey>(key: K): Promise<PortableSettings[K]> { return (this.trace.collection("settings", this.state.settings).find((row) => row.key === key)?.value ?? DEFAULT_SETTINGS[key]) as PortableSettings[K]; }
    override async preferences(): Promise<PortableSettings> { return { ...DEFAULT_SETTINGS, ...Object.fromEntries(this.trace.collection("settings", this.state.settings).map((row) => [row.key, row.value])) }; }
    override async editFeatures(decide: Parameters<GraphRepository["editFeatures"]>[0]) {
        const decision = decide(this.trace.snapshot(this.state), {});
        if (decision.writes.length || decision.observation) throw new ContractError("A command draft accepts graph changes only.");
        const context = this.context();
        const result = decision.undos?.length ? planGraphBatch(this.state, decision.undos, decision.action, context) : decision.undo ? planGraphUndo(this.state, decision.undo, context) : planGraphAction(this.state, decision.action ?? {}, context);
        this.state = result.snapshot; return result;
    }
    override async commit(action: unknown) { return this.editFeatures(() => ({ action, writes: [] })); }
    override async undo(undo: UUID) { return this.editFeatures(() => ({ undo, writes: [] })); }
}

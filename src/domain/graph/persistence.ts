import { historyEvent, type HistoryEvent } from "./history";
import { retainedFiles } from "./files";
import { MAX_OBSERVATIONS, observationEvent, type ObservationEvent } from "./observations";
import { boolean, ContractError, list, member, object } from "./codec";
import { changeStamp, revision, type ChangeStamp, type Revision } from "./clocks";
import { recordId, type UUID } from "./identity";
import { graphRecord, recordGraph, provenance, type GraphRecord, type Provenance } from "./records";
import { ROLE_NAMES, roleCardinality } from "./schema";
import type { Link } from "./topology";
import { SETTING_KEYS, settingValue, type SettingKey } from "./settings";
export { SETTING_KEYS, settingValue, type SettingKey } from "./settings";

export interface Tombstone { readonly id: UUID; readonly deleted: true; readonly mergedInto?: UUID; readonly stamp: ChangeStamp; readonly revision: Revision }
export type RecordState = GraphRecord | Tombstone;
export const isLive = (value: RecordState): value is GraphRecord => !("deleted" in value);
export function recordState(value: unknown): RecordState {
    if (!(typeof value === "object" && value !== null && Object.prototype.hasOwnProperty.call(value, "deleted"))) return graphRecord(value);
    const fields = object(value, ["id", "deleted", "stamp", "revision", "mergedInto"]);
    if (fields["deleted"] !== true) throw new ContractError("Invalid tombstone.");
    return Object.freeze({ id: recordId(fields["id"]), deleted: true, ...(fields["mergedInto"] === undefined ? {} : { mergedInto: recordId(fields["mergedInto"]) }), ...causal(fields) });
}
function causal(fields: Record<string, unknown>) {
    const stamp = changeStamp(fields["stamp"]), frontier = revision(fields["revision"]);
    if (!frontier.some((entry) => entry.device === stamp.device)) throw new ContractError("The writer is missing from the revision.");
    return { stamp, revision: frontier };
}

export interface StoredLink extends Link {
    readonly key: string; readonly deleted: boolean; readonly stamp: ChangeStamp; readonly revision: Revision; readonly provenance: Provenance;
    readonly suggested?: boolean;
}
export function edge(value: unknown): Link {
    const fields = object(value, ["from", "role", "to"]);
    return Object.freeze({ from: recordId(fields["from"]), role: member(fields["role"], ROLE_NAMES, "link role"), to: recordId(fields["to"]) });
}
export function linkKey(link: Link, source: GraphRecord): string {
    const cardinality = roleCardinality(link.role, source.kind);
    if (!cardinality || source.id !== link.from) throw new ContractError("Invalid link source.");
    return JSON.stringify(cardinality === "one" ? [link.from, link.role] : [link.from, link.role, link.to]);
}
export function storedLink(value: unknown): StoredLink {
    const fields = object(value, ["key", "from", "role", "to", "deleted", "stamp", "revision", "provenance", "suggested"]);
    const checked = edge({ from: fields["from"], role: fields["role"], to: fields["to"] });
    if (fields["key"] !== JSON.stringify([checked.from, checked.role]) && fields["key"] !== JSON.stringify([checked.from, checked.role, checked.to])) throw new ContractError("Invalid link slot.");
    return Object.freeze({ ...checked, key: fields["key"] as string, deleted: boolean(fields["deleted"]), ...causal(fields), provenance: provenance(fields["provenance"]),
        ...(fields["suggested"] === undefined ? {} : { suggested: boolean(fields["suggested"]) }) });
}

export interface GraphSetting { readonly key: SettingKey; readonly value: string; readonly stamp: ChangeStamp; readonly revision: Revision }
export function graphSetting(value: unknown): GraphSetting {
    const fields = object(value, ["key", "value", "stamp", "revision"]), key = member(fields["key"], SETTING_KEYS, "setting");
    return Object.freeze({ key, value: settingValue(key, fields["value"]), ...causal(fields) });
}
export interface Delta<T> { readonly before: T | null; readonly after: T }
export interface ChangeEvent {
    readonly id: UUID; readonly schema: 1; readonly stamp: ChangeStamp; readonly actor: Provenance;
    readonly records: readonly Delta<RecordState>[]; readonly links: readonly Delta<StoredLink>[]; readonly settings: readonly Delta<GraphSetting>[];
}
function deltas<T>(value: unknown, decode: (raw: unknown) => T, key: (item: T) => string): readonly Delta<T>[] {
    const entries = list(value, (raw) => {
        const fields = object(raw, ["before", "after"]), before = fields["before"] === null ? null : decode(fields["before"]), after = decode(fields["after"]);
        if (before && key(before) !== key(after)) throw new ContractError("A change cannot replace an identity.");
        return Object.freeze({ before, after });
    }, 100_000);
    distinct(entries.map((entry) => key(entry.after)));
    return entries;
}
export function changeEvent(value: unknown): ChangeEvent {
    const fields = object(value, ["id", "schema", "stamp", "actor", "records", "links", "settings"]);
    if (fields["schema"] !== 1) throw new ContractError("Unsupported change event version.");
    const stamp = changeStamp(fields["stamp"]), actor = provenance(fields["actor"]);
    if (actor.device !== stamp.device) throw new ContractError("Event actor and writer differ.");
    const records = deltas(fields["records"], recordState, (item) => item.id), links = deltas(fields["links"], storedLink, (item) => item.key), settings = deltas(fields["settings"], graphSetting, (item) => item.key);
    if (!records.length && !links.length && !settings.length) throw new ContractError("An event must change something.");
    for (const entry of [...records, ...links, ...settings]) if (JSON.stringify(entry.after.stamp) !== JSON.stringify(stamp)) throw new ContractError("An event's writes must share its stamp.");
    return Object.freeze({ id: recordId(fields["id"]), schema: 1, stamp, actor, records, links, settings });
}
function distinct(keys: readonly string[]): void {
    if (new Set(keys).size !== keys.length) throw new ContractError("Duplicate persisted identity.");
}
export interface GraphSnapshot {
    readonly records: readonly RecordState[]; readonly links: readonly StoredLink[]; readonly settings: readonly GraphSetting[]; readonly events: readonly GraphEvent[];
}
declare const checkedSnapshot: unique symbol;
/** The full decoder or conservative component validator supplies this proof; storage verifies its generation before reuse. */
export type CheckedGraphSnapshot = GraphSnapshot & { readonly [checkedSnapshot]: true };
const decodedSnapshots = new WeakSet<object>();
export function graphSnapshot(value: unknown): CheckedGraphSnapshot {
    if (value && typeof value === "object" && decodedSnapshots.has(value)) return value as CheckedGraphSnapshot;
    const fields = object(value, ["records", "links", "settings", "events"]);
    const records = list(fields["records"], recordState, 100_000), links = list(fields["links"], storedLink, 500_000), settings = list(fields["settings"], graphSetting, SETTING_KEYS.length), events = list(fields["events"], graphEvent, 20_000);
    if (events.filter((event) => isObservation(event)).length > MAX_OBSERVATIONS) throw new ContractError("Too many reading observations.");
    distinct(records.map((item) => item.id)); distinct(links.map((item) => item.key)); distinct(settings.map((item) => item.key)); distinct(events.map((item) => item.id));
    for (const row of records) if (!isLive(row) && row.mergedInto) resolveIdentity(records, row.id);
    const observations = new Map(events.filter((event): event is ObservationEvent => isObservation(event)).map((event) => [event.id, event]));
    const checked = new Set<UUID>();
    for (const event of observations.values()) {
        const path = new Set<UUID>();
        let id: UUID | undefined = event.id;
        while (id !== undefined && !checked.has(id)) {
            if (path.has(id)) throw new ContractError("Reading feedback cannot form a cycle.");
            const source = observations.get(id);
            if (!source) throw new ContractError("Reading feedback needs its retained source observation.");
            path.add(id); id = source.evidence.observation;
        }
        for (const key of path) checked.add(key);
    }
    const live = records.filter(isLive), byId = new Map(live.map((item) => [item.id, item]));
    for (const link of links.filter((item) => !item.deleted)) {
        const source = byId.get(link.from as UUID);
        if (!source || link.key !== linkKey(link, source)) throw new ContractError("A live link has an invalid slot.");
    }
    recordGraph({ records: live, links: links.filter((item) => !item.deleted).map(({ from, role, to }) => ({ from, role, to })) });
    retainedFiles({ records, links, settings, events });
    const ordered = <T>(items: readonly T[], key: (item: T) => string) => Object.freeze([...items].sort((a, b) => key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
    const snapshot = Object.freeze({ records: ordered(records, (item) => item.id), links: ordered(links, (item) => item.key), settings: ordered(settings, (item) => item.key), events: ordered(events, (item) => item.id) }) as CheckedGraphSnapshot;
    decodedSnapshots.add(snapshot); return snapshot;
}

export type GraphEvent = ChangeEvent | ObservationEvent | HistoryEvent;
export const isObservation = (event: GraphEvent): event is ObservationEvent => "type" in event && event.type === "observation";
export const isChange = (event: GraphEvent): event is ChangeEvent => !("type" in event);
export function graphEvent(value: unknown): GraphEvent {
    const type = value && typeof value === "object" ? Object.getOwnPropertyDescriptor(value, "type")?.value : undefined;
    return type === "observation" ? observationEvent(value) : type === "history" ? historyEvent(value) : changeEvent(value);
}

/** Durable merge redirects also resolve chains after a second merge. Ordinary deletion remains deleted. */
export function resolveIdentity(records: readonly RecordState[], id: UUID): UUID {
    const byId = new Map(records.map((row) => [row.id, row])), seen = new Set<UUID>();
    let current = id;
    while (true) {
        if (seen.has(current)) throw new ContractError("Merge redirects cannot form a cycle.");
        seen.add(current);
        const row = byId.get(current);
        if (!row) throw new ContractError("A merge redirect needs its retained target identity.");
        if (isLive(row) || !row.mergedInto) return current;
        current = row.mergedInto;
    }
}

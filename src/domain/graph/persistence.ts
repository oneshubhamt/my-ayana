import { boolean, ContractError, list, member, object } from "./codec";
import { changeStamp, revision, type ChangeStamp, type Revision } from "./clocks";
import { recordId, type UUID } from "./identity";
import { graphRecord, recordGraph, provenance, type GraphRecord, type Provenance } from "./records";
import { ROLE_NAMES, roleCardinality } from "./schema";
import type { Link } from "./topology";
import { currency, minorDigits } from "./values";

export interface Tombstone { readonly id: UUID; readonly deleted: true; readonly stamp: ChangeStamp; readonly revision: Revision }
export type RecordState = GraphRecord | Tombstone;
export const isLive = (value: RecordState): value is GraphRecord => !("deleted" in value);
export function recordState(value: unknown): RecordState {
    if (!(typeof value === "object" && value !== null && Object.prototype.hasOwnProperty.call(value, "deleted"))) return graphRecord(value);
    const fields = object(value, ["id", "deleted", "stamp", "revision"]);
    if (fields["deleted"] !== true) throw new ContractError("Invalid tombstone.");
    return Object.freeze({ id: recordId(fields["id"]), deleted: true, ...causal(fields) });
}
function causal(fields: Record<string, unknown>) {
    const stamp = changeStamp(fields["stamp"]), frontier = revision(fields["revision"]);
    if (!frontier.some((entry) => entry.device === stamp.device)) throw new ContractError("The writer is missing from the revision.");
    return { stamp, revision: frontier };
}

export interface StoredLink extends Link {
    readonly key: string; readonly deleted: boolean; readonly stamp: ChangeStamp; readonly revision: Revision; readonly provenance: Provenance;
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
    const fields = object(value, ["key", "from", "role", "to", "deleted", "stamp", "revision", "provenance"]);
    const checked = edge({ from: fields["from"], role: fields["role"], to: fields["to"] });
    if (fields["key"] !== JSON.stringify([checked.from, checked.role]) && fields["key"] !== JSON.stringify([checked.from, checked.role, checked.to])) throw new ContractError("Invalid link slot.");
    return Object.freeze({ ...checked, key: fields["key"] as string, deleted: boolean(fields["deleted"]), ...causal(fields), provenance: provenance(fields["provenance"]) });
}

export const SETTING_KEYS = ["theme", "defaultCurrency"] as const;
export type SettingKey = typeof SETTING_KEYS[number];
export function settingValue(key: SettingKey, value: unknown): string {
    if (key === "theme") return member(value, ["system", "light", "dark"], "theme");
    const code = currency(value);
    // The current money screens still consume this preference. Widen it when they move
    // to exact graph money; records themselves already support every pinned currency.
    if (minorDigits(code) !== 2) throw new ContractError("The current app's default currency needs two decimal places.");
    const display = new Intl.NumberFormat("en", { style: "currency", currency: code }).resolvedOptions();
    if (display.minimumFractionDigits !== 2 || display.maximumFractionDigits !== 2) throw new ContractError("The current money screens do not support this default currency.");
    return code;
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
    readonly records: readonly RecordState[]; readonly links: readonly StoredLink[]; readonly settings: readonly GraphSetting[]; readonly events: readonly ChangeEvent[];
}
export function graphSnapshot(value: unknown): GraphSnapshot {
    const fields = object(value, ["records", "links", "settings", "events"]);
    const records = list(fields["records"], recordState, 100_000), links = list(fields["links"], storedLink, 500_000), settings = list(fields["settings"], graphSetting, SETTING_KEYS.length), events = list(fields["events"], changeEvent, 20_000);
    distinct(records.map((item) => item.id)); distinct(links.map((item) => item.key)); distinct(settings.map((item) => item.key)); distinct(events.map((item) => item.id));
    const live = records.filter(isLive), byId = new Map(live.map((item) => [item.id, item]));
    for (const link of links.filter((item) => !item.deleted)) {
        const source = byId.get(link.from as UUID);
        if (!source || link.key !== linkKey(link, source)) throw new ContractError("A live link has an invalid slot.");
    }
    recordGraph({ records: live, links: links.filter((item) => !item.deleted).map(({ from, role, to }) => ({ from, role, to })) });
    const ordered = <T>(items: readonly T[], key: (item: T) => string) => Object.freeze([...items].sort((a, b) => key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
    return Object.freeze({ records: ordered(records, (item) => item.id), links: ordered(links, (item) => item.key), settings: ordered(settings, (item) => item.key), events: ordered(events, (item) => item.id) });
}

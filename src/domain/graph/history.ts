import { ContractError, list, object } from "./codec";
import { changeStamp, compareStamps, type ChangeStamp } from "./clocks";
import { recordId, type UUID } from "./identity";
import { graphSetting, graphSnapshot, isChange, isLive, recordState, storedLink, type GraphSetting, type GraphSnapshot, type RecordState, type StoredLink } from "./persistence";

export interface HistoryRange<T> { readonly first: T | null; readonly latest: T }
/** A retention summary is never an undoable action or a reading observation. */
export interface HistoryEvent {
    readonly id: UUID; readonly type: "history"; readonly schema: 1; readonly stamp: ChangeStamp;
    readonly records: readonly HistoryRange<RecordState>[];
    readonly links: readonly HistoryRange<StoredLink>[];
    readonly settings: readonly HistoryRange<GraphSetting>[];
}
export function historyEvent(value: unknown): HistoryEvent {
    const fields = object(value, ["id", "type", "schema", "stamp", "records", "links", "settings"]);
    if (fields["type"] !== "history" || fields["schema"] !== 1) throw new ContractError("Unsupported history summary.");
    const stamp = changeStamp(fields["stamp"]);
    const ranges = <T extends { readonly stamp: ChangeStamp }>(raw: unknown, decode: (value: unknown) => T, key: (value: T) => string, limit: number): readonly HistoryRange<T>[] => {
        const seen = new Set<string>();
        return list(raw, (value) => {
            const entry = object(value, ["first", "latest"]), first = entry["first"] === null ? null : decode(entry["first"]), latest = decode(entry["latest"]), id = key(latest);
            if (seen.has(id) || (first && (key(first) !== id || compareStamps(first.stamp, latest.stamp) > 0)) || compareStamps(latest.stamp, stamp) > 0) throw new ContractError("Invalid compacted history range.");
            seen.add(id); return Object.freeze({ first, latest });
        }, limit);
    };
    const records = ranges(fields["records"], recordState, (row) => row.id, 100_000);
    for (const row of records) {
        if (!isLive(row.latest) && row.first) throw new ContractError("Deleted history retains only its tombstone.");
        if ([row.first, row.latest].some((record) => record && isLive(record) && record.kind === "trail")) throw new ContractError("Trail observations cannot enter retained history.");
    }
    const links = ranges(fields["links"], storedLink, (row) => row.key, 500_000), settings = ranges(fields["settings"], graphSetting, (row) => row.key, 8);
    if (links.some((row) => row.latest.deleted && row.first)) throw new ContractError("Deleted link history retains only its tombstone.");
    if (!records.length && !links.length && !settings.length) throw new ContractError("An empty history summary is unnecessary.");
    return Object.freeze({ id: recordId(fields["id"]), type: "history", schema: 1, stamp, records, links, settings });
}

/** UTC calendar anniversary, clamped on leap day; retain the whole boundary day. */
export function historyCutoff(now: number): number {
    if (!Number.isFinite(now)) throw new ContractError("Invalid history retention time.");
    let today: Temporal.PlainDate;
    try { today = Temporal.Instant.fromEpochMilliseconds(Math.trunc(now)).toZonedDateTimeISO("UTC").toPlainDate(); }
    catch { throw new ContractError("Invalid history retention time."); }
    // A year back; a leap day falls back to 28 February.
    return today.subtract({ years: 1 }, { overflow: "constrain" }).toZonedDateTime("UTC").epochMilliseconds;
}
export function compactHistory(input: GraphSnapshot, now: number, id: UUID, stamp: ChangeStamp) {
    const before = graphSnapshot(input), cutoff = historyCutoff(now);
    const expired = before.events.filter((event) => isChange(event) && event.stamp.wall < cutoff);
    if (!expired.length) return { snapshot: before, removed: Object.freeze([] as UUID[]), summary: undefined };
    const removed = new Set(expired.map((event) => event.id));
    const records = new Map<string, HistoryRange<RecordState>>(), links = new Map<string, HistoryRange<StoredLink>>(), settings = new Map<string, HistoryRange<GraphSetting>>();
    const add = <T extends { readonly stamp: ChangeStamp }>(map: Map<string, HistoryRange<T>>, key: string, first: T | null, latest: T) => {
        const old = map.get(key), earliest = first ?? latest;
        map.set(key, { first: old?.first && compareStamps(old.first.stamp, earliest.stamp) <= 0 ? old.first : earliest,
            latest: old && compareStamps(old.latest.stamp, latest.stamp) >= 0 ? old.latest : latest });
    };
    for (const event of before.events) {
        if ("type" in event && event.type === "history") {
            removed.add(event.id);
            event.records.forEach((row) => add(records, row.latest.id, row.first, row.latest));
            event.links.forEach((row) => add(links, row.latest.key, row.first, row.latest));
            event.settings.forEach((row) => add(settings, row.latest.key, row.first, row.latest));
        } else if (isChange(event) && removed.has(event.id)) {
            event.records.forEach((row) => add(records, row.after.id, row.before, row.after));
            event.links.forEach((row) => add(links, row.after.key, row.before, row.after));
            event.settings.forEach((row) => add(settings, row.after.key, row.before, row.after));
        }
    }
    // No causal tombstone or redirect is discarded. A deleted payload cannot linger in this summary.
    for (const row of before.records) if (!isLive(row) && records.has(row.id)) records.set(row.id, { first: null, latest: row });
    for (const row of before.links) if (row.deleted && links.has(row.key)) links.set(row.key, { first: null, latest: row });
    const ordered = <T>(map: ReadonlyMap<string, T>) => [...map].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([, value]) => value);
    const summary = historyEvent({ id, type: "history", schema: 1, stamp, records: ordered(records), links: ordered(links), settings: ordered(settings) });
    const snapshot = graphSnapshot({ ...before, events: [...before.events.filter((event) => !removed.has(event.id)), summary] });
    return { snapshot, removed: Object.freeze([...removed]), summary };
}

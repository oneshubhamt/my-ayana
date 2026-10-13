import { ContractError, integer, list, object } from "./codec";
import { clockWall, deviceId, type UUID } from "./identity";

export interface ChangeStamp { readonly wall: number; readonly counter: number; readonly device: UUID }
export const MAX_CLOCK_COUNTER = 4_294_967_295;

export function changeStamp(value: unknown): ChangeStamp {
    const fields = object(value, ["wall", "counter", "device"]);
    const counter = integer(fields["counter"], "clock counter");
    if (counter > MAX_CLOCK_COUNTER) throw new ContractError("Clock counter is out of range.");
    return Object.freeze({ wall: clockWall(fields["wall"]), counter, device: deviceId(fields["device"]) });
}

/** A total order only. Use revisionRelation, never this order, to detect concurrency. */
export function compareStamps(left: ChangeStamp, right: ChangeStamp): -1 | 0 | 1 {
    const a = changeStamp(left), b = changeStamp(right);
    return a.wall !== b.wall ? (a.wall < b.wall ? -1 : 1)
        : a.counter !== b.counter ? (a.counter < b.counter ? -1 : 1)
        : a.device < b.device ? -1 : a.device > b.device ? 1 : 0;
}

/** Pure HLC send/receive step; the caller persists the result under the write lock. */
export function tickClock(device: UUID, now: number, previous?: ChangeStamp, received?: ChangeStamp): ChangeStamp {
    const actor = deviceId(device), physical = clockWall(now);
    const local = previous === undefined ? undefined : changeStamp(previous);
    const remote = received === undefined ? undefined : changeStamp(received);
    if (local && local.device !== actor) throw new ContractError("The local clock belongs to a different device.");
    let wall = Math.max(physical, local?.wall ?? 0, remote?.wall ?? 0);
    const counters = [local, remote].filter((stamp) => stamp?.wall === wall).map((stamp) => stamp!.counter);
    let counter = counters.length ? Math.max(...counters) + 1 : 0;
    if (counter > MAX_CLOCK_COUNTER) { wall += 1; counter = 0; }
    return changeStamp({ wall, counter, device: actor });
}

export interface RevisionEntry { readonly device: UUID; readonly sequence: number }
/** Per-record causal frontier, not a database-wide delivery watermark. Never truncate it. */
export type Revision = readonly RevisionEntry[];
export const MAX_REVISION_DEVICES = 256;

export function revision(value: unknown): Revision {
    const entries = list(value, (raw) => {
        const fields = object(raw, ["device", "sequence"]);
        return Object.freeze({ device: deviceId(fields["device"]), sequence: integer(fields["sequence"], "revision sequence", 1) });
    }, MAX_REVISION_DEVICES);
    if (new Set(entries.map((entry) => entry.device)).size !== entries.length) throw new ContractError("Duplicate revision device.");
    return Object.freeze([...entries].sort((a, b) => a.device < b.device ? -1 : a.device > b.device ? 1 : 0));
}

/** Joins causal knowledge only: it neither chooses nor discards record payloads. */
export function joinRevisions(left: Revision, right: Revision): Revision {
    const entries = new Map(revision(left).map((entry) => [entry.device, entry.sequence]));
    for (const entry of revision(right)) entries.set(entry.device, Math.max(entries.get(entry.device) ?? 0, entry.sequence));
    return revision([...entries].map(([device, sequence]) => ({ device, sequence })));
}

/** One actor serializes its edits to this record; a restored/forked installation needs a new actor. */
export function advanceRevision(context: Revision, device: UUID): Revision {
    const actor = deviceId(device), checked = revision(context);
    const sequence = (checked.find((entry) => entry.device === actor)?.sequence ?? 0) + 1;
    return joinRevisions(checked, revision([{ device: actor, sequence }]));
}

export function revisionRelation(left: Revision, right: Revision): "equal" | "before" | "after" | "concurrent" {
    const a = new Map(revision(left).map((entry) => [entry.device, entry.sequence]));
    const b = new Map(revision(right).map((entry) => [entry.device, entry.sequence]));
    let less = false, more = false;
    for (const device of new Set([...a.keys(), ...b.keys()])) {
        less ||= (a.get(device) ?? 0) < (b.get(device) ?? 0);
        more ||= (a.get(device) ?? 0) > (b.get(device) ?? 0);
    }
    return less && more ? "concurrent" : less ? "before" : more ? "after" : "equal";
}

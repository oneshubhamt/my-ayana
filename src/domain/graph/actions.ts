import type { GraphReadSet } from "./read-set";
import { isChange } from "./persistence";
import { fileContent } from "./files";
import { unpackTrail } from "./trail";
import { DEFAULT_SETTINGS } from "./settings";
import { boolean, ContractError, list, object, optional } from "./codec";
import { advanceRevision, revision, revisionRelation, type ChangeStamp, type Revision } from "./clocks";
import { recordId, type UUID } from "./identity";
import { RECORD_CODECS, type RecordKind } from "./payloads";
import { recordedInstant, type RecordedInstant } from "./record-values";
import { graphRecord, recordGraph, provenance, type GraphRecord, type Provenance } from "./records";
import { changeEvent, edge, graphSetting, graphSnapshot, isLive, resolveIdentity, linkKey, recordState, storedLink, type CheckedGraphSnapshot, type ChangeEvent, type GraphSetting, type GraphSnapshot, type RecordState, type StoredLink } from "./persistence";
import { editTopology, type GraphNode } from "./topology";

export class StaleGraphAction extends ContractError {
    constructor() { super("This record changed since it was read. Read it again before saving."); this.name = "StaleGraphAction"; }
}
export interface ActionContext { readonly id: UUID; readonly stamp: ChangeStamp; readonly at: RecordedInstant; readonly actor: Provenance }
export interface ActionResult { readonly snapshot: GraphSnapshot; readonly event?: ChangeEvent }
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const node = (record: GraphRecord): GraphNode => record.kind === "carried"
    ? { id: record.id, kind: record.kind, owner: record.owner!, thing: record.data.thing }
    : { id: record.id, kind: record.kind, ...optional("owner", record.owner, recordId) };
const arrays = <T>(value: unknown, decode: (raw: unknown) => T) => value === undefined ? [] : list(value, decode, 1000);

/** Commands cross an asynchronous lock wait: detach only plain data, without invoking accessors. */
export function detachGraphAction(value: unknown, depth = 0): unknown {
    if (depth > 32) throw new ContractError("The action is nested too deeply.");
    if (value === null || typeof value === "string" || typeof value === "boolean" || typeof value === "number" || value === undefined) return value;
    if (typeof value !== "object") throw new ContractError("An action contains unsupported data.");
    if (Array.isArray(value)) {
        if (Object.getPrototypeOf(value) !== Array.prototype || Reflect.ownKeys(value).length !== value.length + 1) throw new ContractError("An action array must be dense plain data.");
        return Object.freeze(Array.from({ length: value.length }, (_, index) => {
            const field = Object.getOwnPropertyDescriptor(value, String(index));
            if (!field || !("value" in field) || !field.enumerable) throw new ContractError("An action array must contain values.");
            return detachGraphAction(field.value, depth + 1);
        }));
    }
    const fields = object(value, Object.keys(value));
    return Object.freeze(Object.fromEntries(Object.entries(fields).map(([key, raw]) => [key, detachGraphAction(raw, depth + 1)])));
}

/** Field edits cannot quietly complete, pay, lose or retype a record. */
function stateMove(before: GraphRecord, after: GraphRecord, transition: boolean, retype: boolean): void {
    if (before.kind !== after.kind) {
        if (before.kind === "file" || after.kind === "file") throw new ContractError("Files cannot be retyped.");
        if (before.kind === "trail" || after.kind === "trail") throw new ContractError("Trail observations cannot be retyped.");
        if (!retype) throw new ContractError("Changing kind requires an explicit retype action.");
        return;
    }
    if (retype) throw new ContractError("A retype action must change kind.");
    if (before.kind === "file" && after.kind === "file" && fileContent(before) !== fileContent(after)) throw new ContractError("A file keeps its original bytes. Add a new file instead.");
    if (before.kind === "journey" && after.kind === "journey" && before.data.currency !== after.data.currency && before.data.rates.length) {
        throw new ContractError("Clear this journey's exchange rates before changing its home currency.");
    }
    if (before.kind === "carried" && after.kind === "carried" && !same(before.data.condition, after.data.condition)) {
        if (!transition) throw new ContractError("Packing state changes require an explicit transition.");
        const from = before.data.condition, to = after.data.condition;
        if (from.state === "lost" ? to.state !== from.previous : to.state === "lost" && to.previous !== from.state) throw new ContractError("Losing retains the previous state; finding restores it.");
    }
    if (before.kind === "trail" && after.kind === "trail") {
        const old = before.data, next = after.data;
        if (before.owner !== after.owner || old.day !== next.day || old.part !== next.part) throw new ContractError("A trail keeps its journey and day identity.");
        const previous = unpackTrail(old.day, old.points), points = unpackTrail(next.day, next.points);
        if (transition) {
            if (next.points !== "" || next.forgottenThrough === undefined || next.forgottenThrough < Math.max(old.forgottenThrough ?? -Infinity, ...previous.map((point) => point.milliseconds))) throw new ContractError("Forgetting must erase the entire chunk and retain its boundary.");
        } else if (next.forgottenThrough !== old.forgottenThrough || !same(points.slice(0, previous.length), previous)) throw new ContractError("Trail points can only be appended.");
    }
    if (before.kind === "moment" && after.kind === "moment" && !same([before.data.nominal, before.data.nominalIntent], [after.data.nominal, after.data.nominalIntent])) throw new ContractError("A kept moment retains its nominal identity.");
    if (before.kind === "intent" && after.kind === "intent" && !same(before.data.status, after.data.status)) {
        if (!transition) throw new ContractError("Intent state changes require an explicit transition.");
        if (before.data.status.state !== "open" && after.data.status.state !== "open") throw new ContractError("Reopen an intent before completing or cancelling it again.");
    }
    if (before.kind === "money" && after.kind === "money" && before.data.value.state !== after.data.value.state && !transition) throw new ContractError("Payment state changes require an explicit transition.");
}

/** A bounded action reads and validates the complete resulting graph before any writes. */
export function planGraphAction(input: GraphSnapshot, value: unknown, context: ActionContext): ActionResult {
    return planCheckedGraphAction(graphSnapshot(input), value, context);
}

/** The transaction has already decoded these immutable facts; the resulting graph is still checked in full. */
export function planCheckedGraphAction(before: CheckedGraphSnapshot, value: unknown, context: ActionContext): ActionResult {
    const fields = object(value, ["expect", "put", "remove", "putLinks", "removeLinks", "transitions", "retypes", "settings", "redirects"]);
    const actor = provenance(context.actor), at = recordedInstant(context.at);
    if (actor.device !== context.stamp.device) throw new ContractError("The action actor differs from its clock.");
    if (before.events.some((entry) => entry.id === context.id)) throw new ContractError("An action id cannot be reused.");
    const all = new Map(before.records.map((item) => [item.id, item])), live = before.records.filter(isLive);
    const expectations = new Map<UUID, Revision | null>();
    for (const raw of arrays(fields["expect"], (raw) => object(raw, ["id", "revision"]))) {
        const id = recordId(raw["id"]), expected = raw["revision"] === null ? null : revision(raw["revision"]);
        if (expectations.has(id)) throw new ContractError("Duplicate action precondition.");
        const current = all.get(id);
        if (expected === null ? current !== undefined : !current || revisionRelation(current.revision, expected) !== "equal") throw new StaleGraphAction();
        expectations.set(id, expected);
    }
    const requireExpected = (id: string) => { if (!expectations.has(recordId(id))) throw new ContractError("Every explicitly changed record needs a read precondition."); };
    const transitions = new Set(arrays(fields["transitions"], recordId)), retypes = new Set(arrays(fields["retypes"], recordId));
    const puts = arrays(fields["put"], (raw) => {
        const draft = object(raw, ["id", "kind", "owner", "inbox", "data"]), id = recordId(draft["id"]), previous = all.get(id);
        requireExpected(id);
        if (previous && !isLive(previous)) throw new ContractError("A deleted identity cannot be reused.");
        if (typeof draft["kind"] !== "string" || !Object.prototype.hasOwnProperty.call(RECORD_CODECS, draft["kind"])) throw new ContractError("Unsupported record kind.");
        const kind = draft["kind"] as RecordKind;
        const next = graphRecord({ ...draft, schema: 1, version: RECORD_CODECS[kind].version,
            createdAt: previous?.createdAt ?? at, provenance: previous?.provenance ?? actor,
            stamp: context.stamp, revision: advanceRevision(previous?.revision ?? [], actor.device), inbox: boolean(draft["inbox"]) });
        if (previous) stateMove(previous, next, transitions.has(id), retypes.has(id));
        else if (transitions.has(id) || retypes.has(id)) throw new ContractError("A new record has no state to transition or retype.");
        return next;
    });
    const putIds = new Set(puts.map((item) => item.id));
    for (const id of [...transitions, ...retypes]) if (!putIds.has(id)) throw new ContractError("A transition or retype must supply its resulting record.");
    const removes = arrays(fields["remove"], recordId);
    if (new Set(removes).size !== removes.length) throw new ContractError("Duplicate deletion.");
    for (const id of removes) { requireExpected(id); if (!all.has(id) || !isLive(all.get(id)!)) throw new ContractError("Only a live record can be deleted."); }
    const redirects = new Map<UUID, UUID>();
    for (const raw of arrays(fields["redirects"], (raw) => object(raw, ["from", "to"]))) {
        const from = recordId(raw["from"]), to = recordId(raw["to"]), source = all.get(from), target = all.get(to);
        requireExpected(to);
        if (redirects.has(from) || from === to || !removes.includes(from) || removes.includes(to) || !source || !target || !isLive(source) || !isLive(target) || source.kind !== target.kind) throw new ContractError("A merge must delete one identity into a surviving record of the same kind.");
        redirects.set(from, to);
    }
    const putLinks = arrays(fields["putLinks"], (value) => {
        const fields = object(value, ["from", "role", "to", "suggested"]);
        return { ...edge({ from: fields["from"], role: fields["role"], to: (() => { const id = recordId(fields["to"]), target = all.get(id); return target && !isLive(target) && target.mergedInto ? resolveIdentity(before.records, id) : id; })() }),
            ...(fields["suggested"] === undefined ? {} : { suggested: boolean(fields["suggested"]) }) };
    }), removeLinks = arrays(fields["removeLinks"], edge);
    for (const link of [...putLinks, ...removeLinks]) requireExpected(link.from);
    const existingLinks = before.links.filter((item) => !item.deleted).map(({ from, role, to }) => ({ from, role, to }));
    const topology = editTopology({ nodes: live.map(node), links: existingLinks }, { putNodes: puts.map(node), removeNodes: removes, putLinks: putLinks.map(({ from, role, to }) => ({ from, role, to })), removeLinks });
    const finalIds = new Set(topology.nodes.map((item) => item.id));
    const values = new Map(live.map((item) => [item.id, item]));
    for (const item of puts) values.set(item.id, item);
    for (const id of values.keys()) if (!finalIds.has(id)) values.delete(id);
    const checked = recordGraph({ records: [...values.values()], links: topology.links });
    for (const row of checked.records) if (row.kind === "note" && !row.data.text && !all.has(row.id) && !checked.records.some((child) => child.kind === "file" && child.owner === row.id)) throw new ContractError("A new note needs words or a file.");
    const sourcesChanged = new Set<string>(), links = new Map(before.links.map((item) => [item.key, item]));
    const finalLinks = new Map(checked.links.map((item) => [linkKey(item, values.get(recordId(item.from))!), item]));
    const proposedLinks = new Map(putLinks.map((item) => [linkKey(item, values.get(recordId(item.from))!), item]));
    for (const [key, previous] of links) {
        if (!previous.deleted && !finalLinks.has(key)) {
            links.set(key, storedLink({ ...previous, deleted: true, stamp: context.stamp, revision: advanceRevision(previous.revision, actor.device) }));
            sourcesChanged.add(previous.from);
        }
    }
    for (const [key, item] of finalLinks) {
        const previous = links.get(key);
        const proposed = proposedLinks.get(key);
        const suggested = proposed ? proposed.suggested === true : previous?.suggested === true;
        if (previous && !previous.deleted && previous.to === item.to && (previous.suggested === true) === suggested) continue;
        links.set(key, storedLink({ ...item, key, deleted: false, stamp: context.stamp, revision: advanceRevision(previous?.revision ?? [], actor.device), provenance: actor, ...(suggested ? { suggested: true } : {}) }));
        sourcesChanged.add(item.from);
    }
    const records = new Map(all);
    for (const previous of live) {
        if (!finalIds.has(previous.id)) records.set(previous.id, recordState({ id: previous.id, deleted: true, ...(redirects.has(previous.id) ? { mergedInto: redirects.get(previous.id) } : {}), stamp: context.stamp, revision: advanceRevision(previous.revision, actor.device) }));
    }
    for (const item of checked.records) {
        const previous = all.get(item.id);
        const changed = !previous || !isLive(previous) || !same([previous.kind, previous.owner, previous.inbox, previous.data], [item.kind, item.owner, item.inbox, item.data]);
        if (changed || sourcesChanged.has(item.id)) records.set(item.id, graphRecord({ ...item, stamp: context.stamp, revision: advanceRevision(previous?.revision ?? [], actor.device) }));
    }
    const settings = new Map(before.settings.map((item) => [item.key, item])), settingKeys = new Set<string>();
    for (const raw of arrays(fields["settings"], (raw) => object(raw, ["key", "value", "expected"]))) {
        const candidate = graphSetting({ key: raw["key"], value: raw["value"], stamp: context.stamp, revision: advanceRevision([], actor.device) });
        if (settingKeys.has(candidate.key)) throw new ContractError("Duplicate setting change.");
        settingKeys.add(candidate.key);
        const previous = settings.get(candidate.key), expected = raw["expected"] === null ? null : revision(raw["expected"]);
        if (expected === null ? previous !== undefined : !previous || revisionRelation(previous.revision, expected) !== "equal") throw new StaleGraphAction();
        if (previous?.value !== candidate.value) settings.set(candidate.key, graphSetting({ ...candidate, revision: advanceRevision(previous?.revision ?? [], actor.device) }));
    }
    return finish(before, [...records.values()], [...links.values()], [...settings.values()], context);
}

function finish(before: GraphSnapshot, records: readonly RecordState[], links: readonly StoredLink[], settings: readonly GraphSetting[], context: ActionContext): ActionResult {
    const diff = <T>(old: readonly T[], next: readonly T[], key: (item: T) => string) => {
        const byKey = new Map(old.map((item) => [key(item), item]));
        return next.filter((item) => !same(item, byKey.get(key(item)))).map((after) => ({ before: byKey.get(key(after)) ?? null, after }));
    };
    const changes = { records: diff(before.records, records, (item) => item.id), links: diff(before.links, links, (item) => item.key), settings: diff(before.settings, settings, (item) => item.key) };
    if (!changes.records.length && !changes.links.length && !changes.settings.length) return Object.freeze({ snapshot: before });
    const event = changeEvent({ id: context.id, schema: 1, stamp: context.stamp, actor: context.actor, ...changes });
    return Object.freeze({ snapshot: graphSnapshot({ records, links, settings, events: [...before.events, event] }), event });
}

/** Undo is a new causal action. It refuses to overwrite any later change to its subjects. */
export function planGraphUndo(input: GraphSnapshot, eventId: UUID, context: ActionContext): ActionResult {
    const before = graphSnapshot(input), original = before.events.find((event) => event.id === recordId(eventId));
    if (!original || !isChange(original)) throw new ContractError("This change is no longer available to undo.");
    if (before.events.some((event) => event.id === context.id)) throw new ContractError("An action id cannot be reused.");
    const records = new Map(before.records.map((item) => [item.id, item])), links = new Map(before.links.map((item) => [item.key, item])), settings = new Map(before.settings.map((item) => [item.key, item]));
    for (const delta of original.records) {
        const current = records.get(delta.after.id);
        if (!same(current, delta.after)) throw new StaleGraphAction();
        const target = delta.before ?? { id: delta.after.id, deleted: true };
        records.set(delta.after.id, recordState({ ...target, stamp: context.stamp, revision: advanceRevision(current!.revision, context.actor.device) }));
    }
    for (const delta of original.links) {
        const current = links.get(delta.after.key);
        if (!same(current, delta.after)) throw new StaleGraphAction();
        links.set(delta.after.key, storedLink({ ...(delta.before ?? { ...delta.after, deleted: true }), stamp: context.stamp, revision: advanceRevision(current!.revision, context.actor.device) }));
    }
    for (const delta of original.settings) {
        const current = settings.get(delta.after.key);
        if (!same(current, delta.after)) throw new StaleGraphAction();
        // An absent setting has a defined value. Keeping its new revision prevents ABA.
        settings.set(delta.after.key, graphSetting({ ...(delta.before ?? { ...delta.after, value: DEFAULT_SETTINGS[delta.after.key] }), stamp: context.stamp, revision: advanceRevision(current!.revision, context.actor.device) }));
    }
    return finish(before, [...records.values()], [...links.values()], [...settings.values()], context);
}

/** Compose checked undo and new edits into one event and one storage transaction. */
export function planGraphBatch(input: GraphSnapshot, undos: readonly UUID[], action: unknown, context: ActionContext): ActionResult {
    if (undos.length > 1000 || new Set(undos).size !== undos.length) throw new ContractError("Invalid undo batch.");
    let current = input;
    for (const id of undos) {
        const next = planGraphUndo(current, id, context);
        current = { ...next.snapshot, events: input.events };
    }
    const next = planGraphAction(current, action ?? {}, context);
    return finish(input, next.snapshot.records, next.snapshot.links, next.snapshot.settings, context);
}

/** Commit a privately planned command only against the exact facts it read, including query ranges.
 * Intermediate service events never become history. One stamp, revision advance and undo cover the line.
 */
export function planGraphDraft(before: GraphSnapshot, base: GraphSnapshot, draft: GraphSnapshot, context: ActionContext, reads?: GraphReadSet): ActionResult {
    if (reads) reads.assert(before);
    else for (const key of ["records", "links", "settings"] as const) if (!same(before[key], base[key])) throw new StaleGraphAction();
    const oldRecords = new Map(base.records.map((row) => [row.id, row]));
    const records = new Map(before.records.map((row) => [row.id, row]));
    for (const row of draft.records) {
        const old = oldRecords.get(row.id);
        if (same(old, row)) continue;
        if (!same(before.records.find((current) => current.id === row.id), old)) throw new StaleGraphAction();
        records.set(row.id, recordState({ ...row, ...(!old && isLive(row) ? { provenance: context.actor } : {}), stamp: context.stamp, revision: advanceRevision(old?.revision ?? [], context.actor.device) }));
    }
    const oldLinks = new Map(base.links.map((row) => [row.key, row]));
    const links = new Map(before.links.map((row) => [row.key, row]));
    for (const row of draft.links) {
        const old = oldLinks.get(row.key); if (same(old, row)) continue;
        if (!same(before.links.find((current) => current.key === row.key), old)) throw new StaleGraphAction();
        links.set(row.key, storedLink({ ...row, provenance: context.actor, stamp: context.stamp, revision: advanceRevision(old?.revision ?? [], context.actor.device) }));
    }
    const oldSettings = new Map(base.settings.map((row) => [row.key, row]));
    const settings = new Map(before.settings.map((row) => [row.key, row]));
    for (const row of draft.settings) {
        const old = oldSettings.get(row.key); if (same(old, row)) continue;
        if (!same(before.settings.find((current) => current.key === row.key), old)) throw new StaleGraphAction();
        settings.set(row.key, graphSetting({ ...row, stamp: context.stamp, revision: advanceRevision(old?.revision ?? [], context.actor.device) }));
    }
    return finish(before, [...records.values()], [...links.values()], [...settings.values()], context);
}

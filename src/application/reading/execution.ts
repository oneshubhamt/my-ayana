import type { AppDatabase } from "../../data/database";
import { isLive, type GraphSnapshot } from "../../domain/graph/persistence";
import { recordId } from "../../domain/graph/identity";
import { ContractError } from "../../domain/graph/codec";
import { roleRule, type Role } from "../../domain/graph/schema";
import type { GraphRecord } from "../../domain/graph/records";
import { readingEvidence, type ReadingEvidence, type EvidenceValue } from "../../domain/graph/observations";
import type { CaptureIntent } from "./intent";
const key = (name: string) => name.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase();

export class CaptureLinkChoice extends ContractError {
    constructor(readonly index: number, readonly choices: NonNullable<NonNullable<CaptureIntent["links"]>[number]["choices"]>) { super("Choose which record these words mean."); }
}

/** An exact alias denotes an identity. Collisions need a person's choice, never array order. */
export function resolveCaptureNames(snapshot: GraphSnapshot, intent: CaptureIntent): CaptureIntent {
    for (const [index, link] of (intent.links ?? []).entries()) if (link.choices?.length) {
        if (!link.picked) throw new CaptureLinkChoice(index, link.choices);
        if (!link.choices.some((choice) => choice.id === link.id && choice.kind === link.kind)) throw new ContractError("Choose one of the offered records.");
    }
    const named = (kind: "person" | "place" | "thing", name: string) => {
        const found = snapshot.records.filter(isLive).filter((row) => row.kind === kind && [row.data.name, ...row.data.aliases].some((value) => key(value) === key(name)));
        if (found.length > 1) throw new ContractError(`More than one ${kind} is called ${name}. Give them distinct names or merge them before saving.`);
        const canonical = found[0] && "name" in found[0].data ? found[0].data.name! : name;
        // Service adapters still accept a name: do not turn a unique alias into an ambiguous canonical name.
        if (snapshot.records.filter(isLive).filter((row) => row.kind === kind && key(row.data.name) === key(canonical)).length > 1) throw new ContractError(`More than one ${kind} is called ${canonical}. Give them distinct names or merge them before saving.`);
        return canonical;
    };
    // The title remains the traveller's words; a named location becomes an identity as well.
    const place = intent.place ?? (intent.visited ? intent.text : intent.kind === "event" ? /\bat\s+(.+)$/i.exec(intent.text)?.[1]?.trim() : undefined);
    return { ...intent, ...(place ? { place: named("place", place) } : {}),
        ...(intent.names ? { names: [...new Map(intent.names.map((name) => { const resolved = named("person", name); return [key(resolved), resolved]; })).values()] } : {}),
        ...(intent.kind === "person" && !intent.names?.length && !intent.visited ? { text: named("person", intent.text) } : {}),
        ...(intent.kind === "thing" ? { text: named("thing", intent.text), ...(intent.items ? { items: intent.items.map((item) => ({ ...item, name: named("thing", item.name) })) } : {}) } : {}) };
}

/** Preserve one occurrence identity for a meeting, and materialize every supported reader reference. */
export async function finishCapture(database: AppDatabase, base: GraphSnapshot, intent: CaptureIntent): Promise<void> {
    const snapshot = await database.graph.snapshot(), old = new Set(base.records.map((row) => row.id));
    const records = snapshot.records.filter(isLive), fresh = records.filter((row) => !old.has(row.id));
    const meetings = intent.kind === "person" && !intent.expected && !intent.visited ? fresh.filter((row) => row.kind === "moment") : [];
    if (meetings.length > 1) {
        const survivor = meetings[0]!;
        await database.graph.commit({ expect: meetings.map((row) => ({ id: row.id, revision: row.revision })), remove: meetings.slice(1).map((row) => row.id),
            putLinks: snapshot.links.filter((link) => !link.deleted && meetings.some((row) => row.id === link.from) && link.role === "with").map((link) => ({ from: survivor.id, role: "with", to: link.to })) });
    }
    const current = await database.graph.snapshot(), live = current.records.filter(isLive);
    const subjects = live.filter((row) => !old.has(row.id) && ["intent", "money", "moment", "note", "document"].includes(row.kind));
    const targets: GraphRecord[] = [];
    for (const reference of intent.links ?? []) {
        const row = live.find((row) => row.id === reference.id);
        if (!row) throw new ContractError(`The named record ${reference.name} is no longer available.`);
        // The reader's Thing index addresses the carried occurrence. The graph's about role addresses its library identity.
        if (row.kind === "carried") targets.push(live.find((item) => item.id === row.data.thing)!);
        else if (reference.kind === "person" && row.kind === "intent") {
            targets.push(...current.links.filter((link) => !link.deleted && link.from === row.id && link.role === "with").map((link) => live.find((item) => item.id === link.to)!));
        } else targets.push(row);
    }
    if (intent.place && subjects.some((row) => roleRule("at", row.kind, "place"))) {
        let place = live.find((row) => row.kind === "place" && key(row.data.name) === key(intent.place!));
        if (!place) {
            const { uuid7 } = await import("../../domain/graph/identity");
            const id = uuid7();
            const result = await database.graph.commit({ expect: [{ id, revision: null }], put: [{ id, kind: "place", inbox: false, data: { name: intent.place, aliases: [] } }] });
            place = result.snapshot.records.filter(isLive).find((row) => row.id === id)!;
        }
        targets.push(place);
    }
    if (!subjects.length || !targets.length) return;
    const links: { from: string; role: Role; to: string }[] = [];
    for (const from of subjects) for (const to of targets) {
        if (from.id === to.id) continue;
        const role: Role | undefined = from.kind === "note" ? "mentions" : to.kind === "person" ? "with" : to.kind === "place" ? "at" : to.kind === "thing" || to.kind === "document" ? "about" : to.kind === "intent" ? "for" : undefined;
        if (role && roleRule(role, from.kind, to.kind)) links.push({ from: from.id, role, to: to.id });
        else throw new ContractError(`This reading cannot link ${from.kind} to ${to.kind}. Choose another reading.`);
    }
    await database.graph.commit({ expect: subjects.map((row) => ({ id: row.id, revision: row.revision })), putLinks: [...new Map(links.map((link) => [JSON.stringify(link), link])).values()] });
}
const json = (value: unknown): EvidenceValue => JSON.parse(JSON.stringify(value)) as EvidenceValue;
/** Execution proof records every written value/link and the exact input range when recoverable.
 * Derived/context values are labelled honestly; token diagnostics are not semantic provenance.
 */
export function executionEvidence(evidence: ReadingEvidence, before: GraphSnapshot, after: GraphSnapshot): ReadingEvidence {
    const old = new Map(before.records.map((row) => [row.id, row]));
    const source = (value: unknown) => {
        if (typeof value !== "string" || !value) return { origin: "derived" };
        const start = evidence.utterance.indexOf(value);
        return start >= 0 && evidence.utterance.indexOf(value, start + 1) < 0 ? { origin: "utterance", start, end: start + value.length } : { origin: "derived" };
    };
    const leaves = (value: unknown, path: string, previous?: unknown): object[] => {
        if (value && typeof value === "object") {
            const old = previous && typeof previous === "object" ? previous as Record<string, unknown> : {};
            return Object.entries(value).flatMap(([field, child]) => leaves(child, `${path}.${field}`, old[field]));
        }
        return [{ path, value: value ?? null, ...(previous !== undefined && value === previous ? { origin: "retained" } : source(value)) }];
    };
    const records = after.records.filter((row) => JSON.stringify(row) !== JSON.stringify(old.get(row.id))).map((row) => ({ id: row.id, operation: !isLive(row) ? "remove" : old.has(row.id) ? "update" : "create", ...(isLive(row) ? { kind: row.kind, values: leaves({ owner: row.owner ?? null, inbox: row.inbox, data: row.data }, "record", old.get(row.id)) } : {}) }));
    const oldLinks = new Map(before.links.map((row) => [row.key, row]));
    const selected = evidence.selected && typeof evidence.selected === "object" && "links" in evidence.selected && Array.isArray(evidence.selected.links) ? evidence.selected.links : [];
    const links = after.links.filter((row) => JSON.stringify(row) !== JSON.stringify(oldLinks.get(row.key))).map((row) => ({ from: recordId(row.from), role: row.role, to: recordId(row.to), operation: row.deleted ? "remove" : "put", origin: "resolved-record", inputs: selected.filter((input) => input && typeof input === "object" && "id" in input && (input.id === row.to || after.records.some((target) => isLive(target) && target.kind === "carried" && target.id === input.id && target.data.thing === row.to))) }));
    return readingEvidence({ ...evidence, semanticsVersion: "capture-v2/graph-v1", context: { reading: evidence.context, execution: json({ records, links }) } });
}

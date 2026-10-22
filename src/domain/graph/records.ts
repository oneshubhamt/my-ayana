import { sumMoney, budgetBalance, allocatedBudget } from "./money";
import { occurrenceKey } from "./recurrence";
import { boolean, ContractError, list, member, object, optional, text } from "./codec";
import { changeStamp, revision, type ChangeStamp, type Revision } from "./clocks";
import { deviceId, recordId, type UUID } from "./identity";
import { RECORD_CODECS, type RecordData, type RecordKind } from "./payloads";
import { recordedInstant, type RecordedInstant } from "./record-values";
import { GRAPH_SCHEMA_VERSION, KINDS, OWNERSHIP } from "./schema";
import { topology, type GraphNode, type Link } from "./topology";
import { validateIntentContext } from "./temporal-payloads";

export type Provenance =
    | { readonly source: "user" | "import"; readonly device: UUID }
    | { readonly source: "reader"; readonly device: UUID; readonly engine: string; readonly version: string };

export function provenance(value: unknown): Provenance {
    const fields = object(value, ["source", "device", "engine", "version"]);
    const source = member(fields["source"], ["user", "reader", "import"], "source");
    const device = deviceId(fields["device"]);
    if (source === "reader") return Object.freeze({ source, device, engine: text(fields["engine"], "reader engine", 100), version: text(fields["version"], "reader version", 100) });
    if (fields["engine"] !== undefined || fields["version"] !== undefined) throw new ContractError("Only reader provenance names an engine.");
    return Object.freeze({ source, device });
}

interface Envelope {
    readonly schema: typeof GRAPH_SCHEMA_VERSION;
    readonly version: number;
    readonly id: UUID;
    readonly owner?: UUID;
    readonly createdAt: RecordedInstant;
    readonly stamp: ChangeStamp;
    readonly revision: Revision;
    /** Creation provenance; transfer between devices does not change it. */
    readonly provenance: Provenance;
    readonly inbox: boolean;
}

export type RecordOf<K extends RecordKind> = Envelope & { readonly kind: K; readonly data: RecordData<K> };
export type GraphRecord = { [K in RecordKind]: RecordOf<K> }[RecordKind];

// Only our detached, deeply frozen outputs carry this proof. Raw objects, including
// caller-frozen objects, are always decoded; topology is still checked on every graph.
const decodedRecords = new WeakSet<object>();

/** Decode one persisted record. Relationships require recordGraph's whole-snapshot check. */
export function graphRecord(value: unknown): GraphRecord {
    if (value !== null && typeof value === "object" && decodedRecords.has(value)) return value as GraphRecord;
    const fields = object(value, ["schema", "version", "id", "kind", "owner", "createdAt", "stamp", "revision", "provenance", "inbox", "data"]);
    const kind = member(fields["kind"], KINDS, "record kind");
    if (!Object.prototype.hasOwnProperty.call(RECORD_CODECS, kind)) throw new ContractError(`The ${kind} record codec is not implemented yet.`);
    // Checked own membership above; no unimplemented kind can acquire an empty payload.
    const supported = kind as RecordKind, codec = RECORD_CODECS[supported];
    if (fields["schema"] !== GRAPH_SCHEMA_VERSION || fields["version"] !== codec.version) throw new ContractError("Unsupported record schema or kind version.");
    const id = recordId(fields["id"]), owner = optional("owner", fields["owner"], recordId);
    if (owner.owner === id) throw new ContractError("A record cannot own itself.");
    const ownership = OWNERSHIP[kind];
    if ((ownership.required && !owner.owner) || (!ownership.owners.length && owner.owner)) throw new ContractError(`Invalid owner presence for ${kind}.`);
    const createdAt = recordedInstant(fields["createdAt"]), stamp = changeStamp(fields["stamp"]), causal = revision(fields["revision"]);
    if (stamp.wall < createdAt.milliseconds) throw new ContractError("A change stamp precedes record creation.");
    if (!causal.some((entry) => entry.device === stamp.device)) throw new ContractError("The writer is missing from the causal revision.");
    const data = codec.decode(fields["data"]);
    if (supported === "trail" && id[14] !== "5") throw new ContractError("A trail needs a semantic UUIDv5 identity.");
    if (supported === "budget" && !owner.owner && !("span" in data)) throw new ContractError("A budget outside a journey needs a span.");
    // The selected codec and discriminant share the same registry key. This assertion keeps
    // their correlation, which TS otherwise widens to the product of every key and payload.
    const record = Object.freeze({ schema: GRAPH_SCHEMA_VERSION, version: codec.version, id, kind: supported, ...owner,
        createdAt, stamp, revision: causal, provenance: provenance(fields["provenance"]), inbox: boolean(fields["inbox"]), data }) as GraphRecord;
    decodedRecords.add(record);
    return record;
}

function graphNode(record: GraphRecord): GraphNode {
    const base = { id: record.id, ...optional("owner", record.owner, recordId) };
    return record.kind === "carried" ? { ...base, kind: record.kind, thing: record.data.thing } : { ...base, kind: record.kind };
}

export interface RecordGraph { readonly records: readonly GraphRecord[]; readonly links: readonly Link[] }

/** Reference snapshot boundary for import/storage: field codecs and topology must both pass. */
export function recordGraph(value: unknown): RecordGraph {
    const fields = object(value, ["records", "links"]);
    const records = list(fields["records"], graphRecord, 100_000);
    const links = list(fields["links"], (raw) => {
        const edge = object(raw, ["from", "role", "to"]);
        return { from: recordId(edge["from"]), role: edge["role"], to: recordId(edge["to"]) };
    }, 500_000);
    const checked = topology({ nodes: records.map(graphNode), links });
    const byId = new Map(records.map((record) => [record.id, record]));
    const budgetScopes = new Set<string>(), trailDays = new Set<string>(), nominalMoments = new Set<string>();
    for (const record of records) {
        if (record.kind === "budget") {
            const category = checked.links.find((link) => link.from === record.id && link.role === "in")?.to;
            const scope = JSON.stringify([record.owner ?? null, category ?? null, record.data.span ?? null, record.data.limit.currency]);
            if (budgetScopes.has(scope)) throw new ContractError("A budget already covers this scope and currency.");
            budgetScopes.add(scope);
        }
        if (record.kind === "trail") {
            const key = JSON.stringify([record.owner, record.data.day, record.data.part]);
            if (trailDays.has(key)) throw new ContractError("Duplicate trail day chunk.");
            trailDays.add(key);
        }
        if (record.kind === "moment") {
            const sourceId = checked.links.find((link) => link.from === record.id && link.role === "from")?.to;
            if (record.data.nominal && record.data.nominalIntent) {
                const key = `${record.data.nominalIntent}:${occurrenceKey(record.data.nominal)}`;
                if (nominalMoments.has(key)) throw new ContractError("A scheduled occurrence is kept at most once.");
                nominalMoments.add(key);
                if (sourceId && sourceId !== record.data.nominalIntent) throw new ContractError("A kept occurrence cannot change its nominal intent.");
            }
        }
        if (record.kind === "intent") {
            const owner = record.owner ? byId.get(record.owner) : undefined;
            validateIntentContext(record.data, owner?.kind === "journey" ? owner.data : undefined);
        }
        if (record.kind !== "money" || !record.owner || !record.data.homeAmount) continue;
        const journey = byId.get(record.owner);
        if (journey?.kind === "journey" && record.data.homeAmount.currency !== journey.data.currency) throw new ContractError("A home amount must use its journey's home currency.");
    }
    // Bound outgoing and incoming separately so no category/day subset can overflow, even after refunds.
    const sums = records.filter((row): row is RecordOf<"money"> => row.kind === "money");
    const scopes = new Map<string, RecordOf<"money">[]>();
    for (const sum of sums) {
        const key = JSON.stringify([sum.owner ?? null, sum.data.value.state, sum.data.value.direction]);
        const group = scopes.get(key) ?? []; group.push(sum); scopes.set(key, group);
    }
    for (const group of scopes.values()) {
        const owner = group[0]!.owner, journey = owner ? byId.get(owner) : undefined;
        sumMoney(group.map((row) => journey?.kind === "journey" ? row.data : { value: row.data.value }), journey?.kind === "journey" ? journey.data.currency : "INR", journey?.kind === "journey" ? journey.data.rates : []);
    }
    const categories = new Map(checked.links.filter((link) => link.role === "in").map((link) => [link.from, link.to]));
    const allocations = new Map<string, RecordOf<"budget">[]>();
    for (const budget of records) if (budget.kind === "budget") {
        const category = categories.get(budget.id), span = budget.data.span, journey = budget.owner ? byId.get(budget.owner) : undefined, target = budget.data.limit.currency;
        const selected = sums.filter((row) => row.owner === budget.owner && row.data.value.state === "done" && (!category || categories.get(row.id) === category) && (!span || ("on" in row.data && row.data.on >= span.first && row.data.on <= span.last)));
        const total = sumMoney(selected.map((row) => ({ value: row.data.value, ...(row.data.homeAmount?.currency === target ? { homeAmount: row.data.homeAmount } : {}) })), target, journey?.kind === "journey" && journey.data.currency === target ? journey.data.rates : []);
        budgetBalance(budget.data.limit, total);
        if (journey?.kind === "journey" && category && !span && target === journey.data.currency) {
            const group = allocations.get(journey.id) ?? []; group.push(budget); allocations.set(journey.id, group);
        }
    }
    for (const group of allocations.values()) allocatedBudget(group.map((row) => row.data.limit), group[0]!.data.limit.currency);
    return Object.freeze({ records: Object.freeze([...records].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0)), links: checked.links });
}

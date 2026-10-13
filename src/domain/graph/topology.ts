import { ContractError, member, object, text } from "./codec";
import { KINDS, OWNERSHIP, ROLE_NAMES, roleCardinality, roleRule, type Kind, type Role } from "./schema";

interface NodeIdentity { readonly id: string; readonly owner?: string }
/** Only the graph-facing identity of a record. Kind-specific values have their own codecs. */
export type GraphNode = NodeIdentity & (
    | { readonly kind: "carried"; readonly thing: string }
    | { readonly kind: Exclude<Kind, "carried">; readonly thing?: never }
);
export interface Link { readonly from: string; readonly role: Role; readonly to: string }
export interface Topology { readonly nodes: readonly GraphNode[]; readonly links: readonly Link[] }

function id(value: unknown): string {
    const result = text(value, "record id", 200);
    if (result !== value) throw new ContractError("A record id cannot have surrounding spaces.");
    return result;
}

function node(value: unknown): GraphNode {
    const fields = object(value, ["id", "kind", "owner", "thing"]);
    const identity = { id: id(fields["id"]), ...(fields["owner"] === undefined ? {} : { owner: id(fields["owner"]) }) };
    const kind = member(fields["kind"], KINDS, "record kind");
    if (kind === "carried") return Object.freeze({ ...identity, kind, thing: id(fields["thing"]) });
    if (fields["thing"] !== undefined) throw new ContractError("Only a carried thing has an intrinsic thing reference.");
    return Object.freeze({ ...identity, kind });
}

function link(value: unknown): Link {
    const fields = object(value, ["from", "role", "to"]);
    return Object.freeze({ from: id(fields["from"]), role: member(fields["role"], ROLE_NAMES, "link role"), to: id(fields["to"]) });
}

function endpoints(edge: Link, nodes: ReadonlyMap<string, GraphNode>) {
    const from = nodes.get(edge.from), to = nodes.get(edge.to);
    if (!from || !to) throw new ContractError("A link endpoint is missing.");
    const rule = roleRule(edge.role, from.kind, to.kind);
    if (!rule) throw new ContractError(`${from.kind} cannot link ${edge.role} ${to.kind}.`);
    if (rule.sameOwner && from.owner !== to.owner) throw new ContractError("A bag and its contents must be on the same journey.");
    if (rule.libraryTarget && to.owner !== undefined) throw new ContractError("A journey can use only a library document.");
    return { rule, from, to };
}

/** Slot cardinality is per source and role, including roles with several possible target kinds. */
function slot(edge: Link, nodes: ReadonlyMap<string, GraphNode>): string {
    const from = nodes.get(edge.from);
    const cardinality = from && roleCardinality(edge.role, from.kind);
    if (!cardinality) throw new ContractError("Invalid relationship source.");
    return JSON.stringify(cardinality === "one" ? [edge.from, edge.role] : [edge.from, edge.role, edge.to]);
}

function acyclic(parents: ReadonlyMap<string, string>, label: string): void {
    const complete = new Set<string>();
    for (const start of parents.keys()) {
        const path = new Set<string>();
        let at: string | undefined = start;
        while (at !== undefined && !complete.has(at)) {
            if (path.has(at)) throw new ContractError(`${label} cannot contain a cycle.`);
            path.add(at);
            at = parents.get(at);
        }
        for (const visited of path) complete.add(visited);
    }
}

function compare(a: string, b: string): number { return a < b ? -1 : a > b ? 1 : 0; }

/** Validate the whole topology, returning a detached, frozen, canonically ordered snapshot. */
export function topology(value: unknown): Topology {
    const fields = object(value, ["nodes", "links"]);
    if (!Array.isArray(fields["nodes"]) || !Array.isArray(fields["links"])) throw new ContractError("A topology needs nodes and links.");
    const nodes = new Map<string, GraphNode>();
    for (const raw of fields["nodes"]) {
        const record = node(raw);
        if (nodes.has(record.id)) throw new ContractError("Duplicate record id.");
        nodes.set(record.id, record);
    }
    const owners = new Map<string, string>();
    const carried = new Set<string>();
    for (const record of nodes.values()) {
        const ownership = OWNERSHIP[record.kind];
        if (record.owner === undefined) {
            if (ownership.required) throw new ContractError(`${record.kind} needs an owner.`);
        } else {
            const owner = nodes.get(record.owner);
            if (!owner || !ownership.owners.includes(owner.kind)) throw new ContractError(`Invalid owner for ${record.kind}.`);
            owners.set(record.id, record.owner);
        }
        if (record.kind === "carried") {
            if (nodes.get(record.thing)?.kind !== "thing") throw new ContractError("A carried thing needs its library thing.");
            const identity = JSON.stringify([record.owner, record.thing]);
            if (carried.has(identity)) throw new ContractError("A thing is carried only once on a journey.");
            carried.add(identity);
        }
    }
    acyclic(owners, "Ownership");
    const links = new Map<string, Link>();
    const containers = new Map<string, string>();
    for (const raw of fields["links"]) {
        const edge = link(raw), key = slot(edge, nodes);
        endpoints(edge, nodes);
        if (links.has(key)) throw new ContractError("Duplicate relationship slot.");
        links.set(key, edge);
        if (edge.role === "in") containers.set(edge.from, edge.to);
    }
    acyclic(containers, "Containment");
    return Object.freeze({
        nodes: Object.freeze([...nodes.values()].sort((a, b) => compare(a.id, b.id))),
        links: Object.freeze([...links.entries()].sort(([a], [b]) => compare(a, b)).map(([, edge]) => edge)),
    });
}

/** Explicit edits, not inferred repairs. Removing a specific edge never removes its replacement. */
export interface TopologyEdit {
    readonly putNodes?: readonly GraphNode[];
    readonly putLinks?: readonly Link[];
    readonly removeNodes?: readonly string[];
    readonly removeLinks?: readonly Link[];
}

/**
 * A pure transaction planner. It publishes a new topology only after all edits validate.
 * Persistence must apply the associated record values, links and events in one IDB transaction.
 * Retyping or moving records requires explicit removal/replacement of incompatible links.
 */
export function editTopology(before: Topology, edit: TopologyEdit): Topology {
    const original = topology(before);
    const changes = object(edit, ["putNodes", "putLinks", "removeNodes", "removeLinks"]);
    for (const value of Object.values(changes)) {
        if (value !== undefined && !Array.isArray(value)) throw new ContractError("An edit must contain lists.");
    }
    const nodes = new Map(original.nodes.map((record) => [record.id, record]));
    const putting = new Set<string>();
    for (const raw of edit.putNodes ?? []) {
        const record = node(raw);
        if (putting.has(record.id)) throw new ContractError("One edit supplies a record twice.");
        putting.add(record.id);
        nodes.set(record.id, record);
    }
    const deleted = new Set((edit.removeNodes ?? []).map(id));
    // Delete the resulting ownership subtree. An explicitly rehomed child survives.
    let grew = true;
    while (grew) {
        grew = false;
        for (const record of nodes.values()) {
            if (!deleted.has(record.id) && ((record.owner !== undefined && deleted.has(record.owner))
                || (record.kind === "carried" && deleted.has(record.thing)))) {
                deleted.add(record.id);
                grew = true;
            }
        }
    }
    for (const key of deleted) {
        if (putting.has(key)) throw new ContractError("One edit cannot both keep and delete a record.");
        nodes.delete(key);
    }
    const removing = new Set((edit.removeLinks ?? []).map((raw) => JSON.stringify(link(raw))));
    const links = new Map<string, Link>();
    for (const edge of original.links) {
        if (deleted.has(edge.from) || deleted.has(edge.to) || removing.has(JSON.stringify(edge))) continue;
        const key = slot(edge, nodes);
        if (links.has(key)) throw new ContractError("Retyping would collapse relationship slots.");
        links.set(key, edge);
    }
    const writtenSlots = new Set<string>();
    for (const raw of edit.putLinks ?? []) {
        const edge = link(raw), key = slot(edge, nodes);
        if (writtenSlots.has(key)) throw new ContractError("One edit supplies a relationship slot twice.");
        writtenSlots.add(key);
        links.set(key, edge);
    }
    return topology({ nodes: [...nodes.values()], links: [...links.values()] });
}

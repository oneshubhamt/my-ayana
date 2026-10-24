import { ContractError } from "./codec";
import { planCheckedGraphAction, type ActionContext, type ActionResult } from "./actions";
import { graphSnapshot, isLive, type CheckedGraphSnapshot, type GraphSnapshot } from "./persistence";
import { fileContent, retainedFiles } from "./files";

const proofs = new WeakSet<object>();
/** A private runtime proof, never a caller's TypeScript cast or Object.freeze. */
export function checkedState(value: GraphSnapshot): CheckedGraphSnapshot {
    if (proofs.has(value)) return value as CheckedGraphSnapshot;
    const checked = graphSnapshot(value); proofs.add(checked); return checked;
}
export interface IncrementalResult extends ActionResult { readonly validation?: GraphSnapshot }

/** Close over both directions of every relationship, ownership and intrinsic reference.
 * The unchanged complement is already valid. Global uniqueness and arithmetic cohorts
 * join the closure as well; this deliberately favours a larger proof over a missed edge.
 * Imports and recovery keep the independent whole-graph reference validator.
 */
export function planIncrementalAction(input: GraphSnapshot, value: unknown, context: ActionContext): IncrementalResult {
    const before = checkedState(input);
    if (before.events.some((event) => event.id === context.id)) throw new ContractError("An action id cannot be reused.");
    // Decode the command using the reference planner, never infer its meaning here.
    // These roots only choose a superset of the facts that decoder can inspect.
    const roots = new Set<string>(), adjacency = new Map<string, Set<string>>();
    const join = (a: string, b: string) => { for (const [from, to] of [[a, b], [b, a]] as const) { const neighbours = adjacency.get(from) ?? new Set<string>(); neighbours.add(to); adjacency.set(from, neighbours); } };
    const collect = (raw: unknown, depth = 0): void => {
        if (depth > 32) throw new ContractError("The action is nested too deeply.");
        if (typeof raw === "string") roots.add(raw);
        else if (raw && typeof raw === "object") for (const key of Object.keys(raw)) {
            const field = Object.getOwnPropertyDescriptor(raw, key);
            if (!field || !("value" in field)) throw new ContractError("An action must contain plain values.");
            collect(field.value, depth + 1);
        }
    };
    collect(value);
    const cohorts = new Map<string, string>();
    const cohort = (key: string, id: string) => { const first = cohorts.get(key); if (first) join(first, id); else cohorts.set(key, id); };
    for (const row of before.records) {
        if (!isLive(row)) { if (row.mergedInto) join(row.id, row.mergedInto); continue; }
        if (row.owner) join(row.id, row.owner);
        if (row.kind === "carried") join(row.id, row.data.thing);
        if (row.kind === "moment" && row.data.nominalIntent) { join(row.id, row.data.nominalIntent); cohort(`nominal:${row.data.nominalIntent}`, row.id); }
        if (row.kind === "group") cohort("groups", row.id);
        if (!row.owner && (row.kind === "money" || row.kind === "budget")) cohort("everyday-money", row.id);
    }
    for (const link of before.links) if (!link.deleted) join(link.from, link.to);
    // New rows can introduce a previously empty scope; the kind words are command roots.
    if (roots.has("group") && cohorts.has("groups")) roots.add(cohorts.get("groups")!);
    if ((roots.has("money") || roots.has("budget")) && cohorts.has("everyday-money")) roots.add(cohorts.get("everyday-money")!);
    const selected = new Set<string>(), queue = [...roots];
    for (let index = 0; index < queue.length; index++) {
        const id = queue[index]!; if (selected.has(id)) continue;
        selected.add(id); for (const neighbour of adjacency.get(id) ?? []) if (!selected.has(neighbour)) queue.push(neighbour);
    }
    const component = graphSnapshot({ records: before.records.filter((row) => selected.has(row.id)), links: before.links.filter((row) => selected.has(row.from) || selected.has(row.to)), settings: before.settings, events: [] });
    const planned = planCheckedGraphAction(component, value, context);
    if (!planned.event) return { snapshot: before, validation: component };
    const event = planned.event;
    const records = new Map(before.records.map((row) => [row.id, row])), links = new Map(before.links.map((row) => [row.key, row]));
    event.records.forEach(({ after }) => records.set(after.id, after)); event.links.forEach(({ after }) => links.set(after.key, after));
    if (records.size > 100_000 || links.size > 500_000 || before.events.length >= 20_000) throw new ContractError("The graph exceeds its retained-state limit.");
    const files = new Map(retainedFiles(before).map((row) => [row.id, fileContent(row)]));
    for (const { after } of event.records) if (isLive(after) && after.kind === "file" && files.has(after.id) && files.get(after.id) !== fileContent(after)) throw new ContractError("A file identity cannot name different content.");
    const ordered = <T>(rows: Iterable<T>, key: (row: T) => string) => Object.freeze([...rows].sort((a, b) => key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
    const snapshot = Object.freeze({ records: ordered(records.values(), (row) => row.id), links: ordered(links.values(), (row) => row.key), settings: planned.snapshot.settings, events: ordered([...before.events, event], (row) => row.id) });
    proofs.add(snapshot);
    return Object.freeze({ snapshot, event, validation: planned.snapshot });
}

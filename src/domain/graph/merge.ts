import { fileContent } from "./files";
import { ContractError } from "./codec";
import { isLive, type GraphSnapshot } from "./persistence";
import { roleCardinality } from "./schema";
import type { GraphRecord } from "./records";
import { recordId, type UUID } from "./identity";

export const nameKey = (value: string) => value.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase();
export function joinedNames(name: string, aliases: readonly string[]): string[] {
    const seen = new Set([nameKey(name)]);
    return aliases.filter((alias) => { const key = nameKey(alias); if (!key || seen.has(key)) return false; seen.add(key); return true; });
}
const draft = (row: GraphRecord, fields: object = {}) => ({ id: row.id, kind: row.kind, inbox: row.inbox, ...(row.owner ? { owner: row.owner } : {}), data: row.data, ...fields });

/** Scalar values belong to the survivor. Names, contacts, ownership and relationships are conserved.
 * When both Things travel on one journey, their carried occurrences merge with the same policy.
 * The resulting graph still has to pass every invariant; conflicts never silently delete children.
 */
export function mergeAction(snapshot: GraphSnapshot, duplicateId: UUID, survivorId: UUID) {
    const live = snapshot.records.filter(isLive), byId = new Map(live.map((row) => [row.id, row]));
    const duplicate = byId.get(duplicateId), survivor = byId.get(survivorId);
    if (!duplicate || !survivor || duplicate.id === survivor.id || duplicate.kind !== survivor.kind) throw new ContractError("Choose two different records of the same kind.");
    if (duplicate.kind === "trail" || (duplicate.kind === "moment" && (duplicate.data.nominal || survivor.kind === "moment" && survivor.data.nominal))) throw new ContractError("An observed occurrence keeps its identity and cannot be merged.");
    if (duplicate.kind === "file" && survivor.kind === "file" && fileContent(duplicate) !== fileContent(survivor)) throw new ContractError("Files with different bytes cannot be merged.");
    const redirects = new Map<UUID, UUID>([[duplicateId, survivorId]]);
    if (duplicate.kind === "thing") for (const row of live) if (row.kind === "carried" && row.data.thing === duplicateId) {
        const kept = live.find((other) => other.kind === "carried" && other.data.thing === survivorId && other.owner === row.owner);
        if (kept) redirects.set(row.id, kept.id);
    }
    const target = (id: string) => redirects.get(recordId(id)) ?? recordId(id);
    const put = new Map<UUID, ReturnType<typeof draft>>(), expect = new Map<UUID, GraphRecord>();
    for (const [from, to] of redirects) {
        const gone = byId.get(from)!, kept = byId.get(to)!;
        const data = "aliases" in kept.data && "aliases" in gone.data ? { ...kept.data, aliases: joinedNames(kept.data.name, [...kept.data.aliases, gone.data.name, ...gone.data.aliases]),
            ...(kept.kind === "person" && gone.kind === "person" ? { contacts: [...new Map([...kept.data.contacts, ...gone.data.contacts].map((contact) => [JSON.stringify(contact), contact])).values()] } : {}) } : kept.data;
        put.set(to, draft(kept, { data, inbox: kept.inbox || gone.inbox })); expect.set(from, gone); expect.set(to, kept);
    }
    for (const row of live) {
        if (redirects.has(row.id)) continue;
        if (row.owner && redirects.has(row.owner) || row.kind === "carried" && redirects.has(row.data.thing)) {
            if (row.kind === "trail") throw new ContractError("This journey has an observed trail whose chunk identities cannot move.");
            put.set(row.id, draft(row, { ...(row.owner ? { owner: target(row.owner) } : {}), ...(row.kind === "carried" ? { data: { ...row.data, thing: target(row.data.thing) } } : {}) }));
            expect.set(row.id, row);
        }
    }
    const links = snapshot.links.filter((row) => !row.deleted);
    const putLinks = new Map<string, { from: string; role: typeof links[number]["role"]; to: string; suggested?: boolean }>();
    const conflicts: { role: string; kept: string; removed: string }[] = [];
    // Survivor sources come first, so their singular links win even if their target also moves.
    const ordered = [...links].sort((a, b) => Number(redirects.has(recordId(a.from))) - Number(redirects.has(recordId(b.from))));
    const slots = new Map<string, string>();
    for (const link of ordered) {
        const from = target(link.from), to = target(link.to), source = byId.get(from)!;
        const changed = from !== link.from || to !== link.to;
        const one = roleCardinality(link.role, source.kind) === "one", key = JSON.stringify(one ? [from, link.role] : [from, link.role, to]);
        if (changed) expect.set(from, source);
        if (from === to && changed) { conflicts.push({ role: link.role, kept: "same identity", removed: link.to }); continue; }
        const existing = slots.get(key);
        if (existing) { if (existing !== to) conflicts.push({ role: link.role, kept: existing, removed: to }); continue; }
        slots.set(key, to);
        if (changed) putLinks.set(key, { from, role: link.role, to, ...(link.suggested ? { suggested: true } : {}) });
    }
    return { conflicts, survivor, duplicate, action: { expect: [...expect.values()].map((row) => ({ id: row.id, revision: row.revision })), put: [...put.values()], remove: [...redirects.keys()], putLinks: [...putLinks.values()], redirects: [...redirects].map(([from, to]) => ({ from, to })) } };
}

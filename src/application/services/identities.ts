import type { AppDatabase } from "../../data/database";
import { ObservationRepository } from "../../data/observations";
import { CommandDraft } from "../../data/command-draft";
import { mergeAction, joinedNames } from "../../domain/graph/merge";
import { isLive, resolveIdentity, type GraphSnapshot } from "../../domain/graph/persistence";
import { recordId } from "../../domain/graph/identity";
import type { Revision } from "../../domain/graph/clocks";
import { ContractError } from "../../domain/graph/codec";
import { readingEvidence } from "../../domain/graph/observations";
import type { Kind } from "../../domain/graph/schema";
import { Time } from "../foundation";
const fingerprint = (snapshot: GraphSnapshot) => JSON.stringify([snapshot.records, snapshot.links]);
export interface MergeReview {
    readonly duplicate: string; readonly survivor: string; readonly token: string;
    readonly keptName: string; readonly removedName: string; readonly conflicts: readonly { role: string; kept: string; removed: string }[];
    readonly linked: number; readonly owned: number; readonly valuesDiffer: boolean;
    readonly details: readonly { readonly field: string; readonly kept: string; readonly removed: string }[];
}
/** Naming and identity commands share the same checked graph history as all other edits. */
export class IdentityService {
    constructor(private readonly database: AppDatabase) {}
    list(kind: Kind) { return this.database.graph.byKind(kind); }
    async get(id: string) { const snapshot = await this.database.graph.snapshot(); const resolved = resolveIdentity(snapshot.records, recordId(id)); return snapshot.records.filter(isLive).find((row) => row.id === resolved); }
    async aliases(id: string, aliases: readonly string[], revision: Revision) {
        const row = await this.get(id);
        if (!row || !("aliases" in row.data)) throw new ContractError("This record does not have other names.");
        return this.database.graph.commit({ expect: [{ id: row.id, revision }], put: [{ id: row.id, kind: row.kind, inbox: row.inbox, data: { ...row.data, aliases: joinedNames(row.data.name, aliases.map((value) => value.trim())) } }] });
    }
    async preview(duplicate: string, survivor: string): Promise<MergeReview> {
        const snapshot = await this.database.graph.snapshot(), plan = mergeAction(snapshot, recordId(duplicate), recordId(survivor));
        await new CommandDraft(snapshot).graph.commit(plan.action);
        const name = (row: typeof plan.survivor) => "name" in row.data ? row.data.name ?? row.kind : row.kind;
        const kept = plan.survivor.data as unknown as Record<string, unknown>, removed = plan.duplicate.data as unknown as Record<string, unknown>;
        const show = (value: unknown) => value === undefined ? "Empty" : typeof value === "string" ? value : JSON.stringify(value);
        const details = [...new Set([...Object.keys(kept), ...Object.keys(removed)])].filter((field) => !["name", "aliases", "contacts"].includes(field) && JSON.stringify(kept[field]) !== JSON.stringify(removed[field])).map((field) => ({ field, kept: show(kept[field]), removed: show(removed[field]) }));
        const label = (id: string) => { const row = snapshot.records.filter(isLive).find((row) => row.id === id); return row ? name(row) : id; };
        return Object.freeze({ duplicate, survivor, details, token: fingerprint(snapshot), keptName: name(plan.survivor), removedName: name(plan.duplicate), conflicts: plan.conflicts.map((conflict) => ({ ...conflict, kept: label(conflict.kept), removed: label(conflict.removed) })),
            linked: snapshot.links.filter((row) => !row.deleted && (row.from === duplicate || row.to === duplicate)).length,
            owned: snapshot.records.filter((row) => isLive(row) && (row.owner === duplicate || row.kind === "carried" && row.data.thing === duplicate)).length,
            valuesDiffer: JSON.stringify(plan.duplicate.data) !== JSON.stringify(plan.survivor.data) });
    }
    async merge(review: MergeReview) {
        const lease = await new ObservationRepository(this.database).lease();
        const result = await this.database.graph.editFeatures((snapshot) => {
            if (fingerprint(snapshot) !== review.token) throw new ContractError("These records changed. Review the merge again.");
            const plan = mergeAction(snapshot, recordId(review.duplicate), recordId(review.survivor));
            const observation = lease ? readingEvidence({ utterance: `${review.removedName} → ${review.keptName}`, engine: "identity-editor", engineVersion: "1", modelVersion: "explicit-editor-v1", semanticsVersion: "capture-v2/graph-v1",
                observedAt: { milliseconds: Time.now().epochMilliseconds, zone: Time.systemTimeZone() }, context: { names: [review.removedName, review.keptName] }, selected: { duplicate: review.duplicate, survivor: review.survivor }, candidates: [], spans: [], offered: [review.duplicate, review.survivor], picked: [review.survivor], uncertainty: { scope: "unavailable" }, sampling: "explicit-feedback-v1", action: "merge" }) : undefined;
            return { action: plan.action, writes: [], ...(observation && lease ? { observation, observationLease: lease } : {}) };
        });
        return result.event?.id;
    }
    async undo(id: string) { await this.database.graph.undo(recordId(id)); }
}

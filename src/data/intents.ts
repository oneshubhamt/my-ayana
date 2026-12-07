import { isChange } from "../domain/graph/persistence";
import { ContractError } from "../domain/graph/codec";
import { detachGraphAction } from "../domain/graph/actions";
import { recordId, uuid7, type UUID } from "../domain/graph/identity";
import { isLive, type GraphSnapshot } from "../domain/graph/persistence";
import type { RecordOf } from "../domain/graph/records";
import type { Revision } from "../domain/graph/clocks";
import { intentAnchor, intentData, type IntentData, type IntentStatus } from "../domain/graph/temporal-payloads";
import { occurrenceId, occurrenceKey, occurrences, quotaSpan, type Nominal } from "../domain/graph/recurrence";
import { day } from "../domain/graph/values";
import { clockAt } from "../domain/graph/time";
import { recordedInstant, timeZone } from "../domain/graph/record-values";
import { intentZone, untouchedCompletion } from "./intent-model";
import type { AppDatabase } from "./database";

export interface IntentEdit { readonly id?: string; readonly owner?: string; readonly revision?: Revision; readonly data: IntentData; readonly place?: string; readonly people?: readonly string[] }
const draft = (row: RecordOf<"intent">, data: IntentData) => ({ id: row.id, kind: "intent", inbox: row.inbox, ...(row.owner ? { owner: row.owner } : {}), data });
function requireIntent(snapshot: GraphSnapshot, id: string): RecordOf<"intent"> {
    const row = snapshot.records.find((row) => row.id === id);
    if (!row || !isLive(row) || row.kind !== "intent") throw new ContractError("This intent no longer exists.");
    return row;
}
function context(snapshot: GraphSnapshot, row: RecordOf<"intent">) {
    const owner = snapshot.records.find((candidate) => candidate.id === row.owner);
    const journey = owner && isLive(owner) && owner.kind === "journey" ? owner : undefined;
    return { anchor: intentAnchor(row.data, journey?.data.zone), dates: journey?.data.dates };
}
function moments(snapshot: GraphSnapshot, id: string) {
    return snapshot.records.filter((row): row is RecordOf<"moment"> => isLive(row) && row.kind === "moment" && snapshot.links.some((link) => !link.deleted && link.from === row.id && link.role === "from" && link.to === id));
}
/** Commands read live state inside the graph transaction, including keeping and all side effects. */
export class IntentRepository {
    constructor(private readonly database: AppDatabase) {}
    async list(owner?: string) { return (await (owner ? this.database.graph.owned(recordId(owner), "intent") : this.database.graph.byKind("intent"))).filter((row): row is RecordOf<"intent"> => row.kind === "intent"); }
    async get(id: string) { const row = (await this.database.graph.related(recordId(id))).record; return row?.kind === "intent" ? row : undefined; }
    async save(value: IntentEdit) {
        const input = detachGraphAction(value) as IntentEdit, id = input.id ? recordId(input.id) : uuid7(), data = intentData(input.data);
        await this.database.graph.editFeatures((snapshot) => {
            const previous = snapshot.records.find((row) => row.id === id);
            if (previous && (!isLive(previous) || previous.kind !== "intent")) throw new ContractError("This identity is not an editable intent.");
            if (previous && isLive(previous) && JSON.stringify(previous.data.status) !== JSON.stringify(data.status)) throw new ContractError("Use the intent state action to complete, reopen or cancel it.");
            if (!previous && data.status.state !== "open") throw new ContractError("Create an open intent, then use its state action.");
            const arrivalPlace = input.place ?? snapshot.links.find((link) => !link.deleted && link.from === id && link.role === "at")?.to;
            if (data.when?.type === "arrival" && (!previous || previous.data.when?.type !== "arrival") && !arrivalPlace) throw new ContractError("Choose the place to arrive at.");
            const expect = [{ id, revision: input.revision ?? null }];
            const putLinks = [...(input.place ? [{ from: id, role: "at", to: recordId(input.place) }] : []), ...(input.people ?? []).map((to) => ({ from: id, role: "with", to: recordId(to) }))];
            const removeLinks = snapshot.links.filter((link) => !link.deleted && link.from === id && ((input.people !== undefined && link.role === "with") || (input.place !== undefined && link.role === "at"))).map(({ from, role, to }) => ({ from, role, to }));
            return { writes: [], action: { expect, put: [{ id, kind: "intent", inbox: previous && isLive(previous) ? previous.inbox : false, ...(input.owner ? { owner: recordId(input.owner) } : {}), data }], putLinks, removeLinks } };
        });
        return (await this.get(id))!;
    }
    async state(id: string, state: IntentStatus["state"], now: Temporal.Instant = Temporal.Now.instant(), expected?: Revision) {
        await this.database.graph.editFeatures((snapshot) => {
            const row = requireIntent(snapshot, id);
            if (expected && JSON.stringify(expected) !== JSON.stringify(row.revision)) throw new ContractError("This intent changed. Open it again before editing.");
            if (row.data.status.state === state) return { writes: [] };
            const at = recordedInstant({ milliseconds: now.epochMilliseconds, zone: timeZone(intentZone(row, snapshot.records.filter(isLive))) });
            const data = intentData({ ...row.data, status: state === "open" ? { state } : { state, at } });
            const old = moments(snapshot, id), remove = state === "open" && row.data.status.state !== "cancelled" ? old.filter((moment) => untouchedCompletion(snapshot, moment, row)) : [];
            const momentId = uuid7(), completed = state === "done" || state === "reached";
            return { writes: [], action: { expect: [{ id: row.id, revision: row.revision }, ...remove.map((row) => ({ id: row.id, revision: row.revision })), ...(completed ? [{ id: momentId, revision: null }] : [])],
                put: [draft(row, data), ...(completed ? [{ id: momentId, kind: "moment", inbox: false, ...(row.owner ? { owner: row.owner } : {}), data: { name: row.data.name, occurred: { type: "instant", at } } }] : [])],
                transitions: [row.id], remove: remove.map((row) => row.id), putLinks: completed ? [{ from: momentId, role: "from", to: row.id }, ...snapshot.links.filter((link) => !link.deleted && link.from === row.id && (link.role === "at" || link.role === "with")).map(({ role, to }) => ({ from: momentId, role, to }))] : [] } };
        });
        return (await this.get(id))!;
    }
    async remove(id: string, keepMoments = true) {
        const result = await this.database.graph.editFeatures((snapshot) => {
            const row = requireIntent(snapshot, id), remove = [row, ...(keepMoments ? [] : moments(snapshot, id))];
            return { writes: [], action: { expect: remove.map((row) => ({ id: row.id, revision: row.revision })), remove: remove.map((row) => row.id) } };
        });
        return result.event?.id;
    }
    undo(id: UUID) { return this.database.graph.undo(id); }
    async kept(id: string) { return moments(await this.database.graph.snapshot(), id); }
    async keep(id: string, on: string, quantity = 1, nominal?: Nominal) {
        const date = day(on), identity = nominal ? await occurrenceId(recordId(id), nominal) : uuid7();
        await this.database.graph.editFeatures((snapshot) => {
            const row = requireIntent(snapshot, id), rule = row.data.repeat;
            if (!rule || row.data.status.state !== "open") throw new ContractError("Only an open repeating intent can be kept.");
            const { anchor, dates } = context(snapshot, row);
            if (rule.type === "schedule") {
                if (!nominal || quantity !== 1) throw new ContractError("Choose one scheduled occurrence to keep.");
                const due = occurrences(rule, anchor, { first: date, last: date }, dates).find((item) => occurrenceKey(item.nominal) === occurrenceKey(nominal));
                if (!due) throw new ContractError("This occurrence is not scheduled on that day.");
            } else if (nominal || !quotaSpan(rule, anchor, date, dates)) throw new ContractError("This date is outside the rhythm's active period.");
            const previous = snapshot.records.find((record) => record.id === identity);
            if (previous && isLive(previous)) return { writes: [] };
            if (previous) {
                const deletion = [...snapshot.events].reverse().find((event) => isChange(event) && event.records.length === 1 && event.records.some((delta) => delta.after.id === identity && JSON.stringify(delta.after) === JSON.stringify(previous)));
                if (!deletion) throw new ContractError("The removed occurrence cannot be restored safely.");
                return { writes: [], undo: deletion.id };
            }
            return { writes: [], action: { expect: [{ id: row.id, revision: row.revision }, { id: identity, revision: null }], put: [{ id: identity, kind: "moment", inbox: false, ...(row.owner ? { owner: row.owner } : {}), data: { name: row.data.name, occurred: { type: "day", day: date }, quantity, ...(nominal ? { nominal, nominalIntent: row.id } : {}) } }], putLinks: [{ from: identity, role: "from", to: row.id }, ...snapshot.links.filter((link) => !link.deleted && link.from === row.id && (link.role === "at" || link.role === "with")).map(({ role, to }) => ({ from: identity, role, to }))] } };
        });
        return identity;
    }
    async unkeep(momentId: string) {
        await this.database.graph.editFeatures((snapshot) => {
            const row = snapshot.records.find((row) => row.id === momentId);
            if (!row || !isLive(row)) return { writes: [] };
            if (row.kind !== "moment") throw new ContractError("Choose a kept moment.");
            return { writes: [], action: { expect: [{ id: row.id, revision: row.revision }], remove: [row.id] } };
        });
    }
    async satisfy(id: string, on: string, satisfied: boolean) {
        const date = day(on), loaded = await this.database.graph.snapshot(), initial = requireIntent(loaded, id);
        const rule = initial.data.repeat;
        if (!rule) throw new ContractError("This intent does not repeat.");
        const initialContext = context(loaded, initial);
        const due = rule.type === "schedule" ? occurrences(rule, initialContext.anchor, { first: date, last: date }, initialContext.dates) : [];
        const identities = await Promise.all(due.map(async (occurrence) => ({ occurrence, id: await occurrenceId(recordId(id), occurrence.nominal) })));
        await this.database.graph.editFeatures((snapshot) => {
            const row = requireIntent(snapshot, id), liveRule = row.data.repeat;
            if (JSON.stringify(row.data) !== JSON.stringify(initial.data) || !liveRule || row.data.status.state !== "open") throw new ContractError("The rhythm changed; open it again before keeping it.");
            const { anchor, dates } = context(snapshot, row);
            const span = liveRule.type === "quota" ? quotaSpan(liveRule, anchor, date, dates) : { first: date, last: date };
            if (!span) throw new ContractError("This day is outside the rhythm's active period.");
            if (liveRule.type === "schedule" && JSON.stringify(occurrences(liveRule, anchor, { first: date, last: date }, dates)) !== JSON.stringify(due)) throw new ContractError("The journey's schedule changed; try again.");
            const saved = moments(snapshot, id), inPeriod = saved.filter((moment) => {
                if (liveRule.type === "schedule") return identities.some((item) => item.id === moment.id);
                const at = moment.data.occurred, value = at?.type === "day" ? at.day : at ? clockAt({ ...at.at, zone: anchor.zone }).day : undefined;
                return value && value >= span.first && value <= span.last;
            });
            if (!satisfied) return { writes: [], action: { expect: inPeriod.map((row) => ({ id: row.id, revision: row.revision })), remove: inPeriod.map((row) => row.id) } };
            const missing = liveRule.type === "quota" ? (liveRule.target ?? 1) - inPeriod.reduce((sum, moment) => sum + (moment.data.quantity ?? 1), 0) : 0;
            const candidates = liveRule.type === "schedule" ? identities.filter((item) => !saved.some((moment) => moment.id === item.id)).map((item) => ({ id: item.id, quantity: 1, nominal: item.occurrence.nominal })) : missing > 0 ? [{ id: uuid7(), quantity: missing }] : [];
            const restoreIds = new Set(candidates.filter((item) => snapshot.records.some((row) => row.id === item.id && !isLive(row))).map((item) => item.id));
            const undos = new Set<UUID>();
            for (const restore of restoreIds) {
                const previous = snapshot.records.find((row) => row.id === restore);
                const event = [...snapshot.events].reverse().find((event) => isChange(event) && event.records.some((delta) => delta.after.id === restore && JSON.stringify(delta.after) === JSON.stringify(previous)));
                if (!event || !isChange(event) || event.records.some((delta) => !restoreIds.has(delta.after.id))) throw new ContractError("These kept times changed; restore them from their original change.");
                undos.add(event.id);
            }
            const fresh = candidates.filter((item) => !restoreIds.has(item.id));
            return { writes: [], undos: [...undos], action: { expect: [{ id: row.id, revision: row.revision }, ...fresh.map((item) => ({ id: item.id, revision: null }))],
                put: fresh.map((item) => ({ id: item.id, kind: "moment", inbox: false, ...(row.owner ? { owner: row.owner } : {}), data: { name: row.data.name, occurred: { type: "day", day: date }, quantity: item.quantity, ...("nominal" in item ? { nominal: item.nominal, nominalIntent: row.id } : {}) } })),
                putLinks: fresh.flatMap((item) => [{ from: item.id, role: "from", to: row.id }, ...snapshot.links.filter((link) => !link.deleted && link.from === row.id && (link.role === "at" || link.role === "with")).map(({ role, to }) => ({ from: item.id, role, to }))]) } };
        });
    }
}

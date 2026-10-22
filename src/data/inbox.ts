import { readingEvidence } from "../domain/graph/observations";
import type { AppDatabase } from "./database";
import { ContractError, member, text } from "../domain/graph/codec";
import { recordId, uuid7, type UUID } from "../domain/graph/identity";
import type { Revision } from "../domain/graph/clocks";
import { isLive, type GraphSnapshot } from "../domain/graph/persistence";
import { OWNERSHIP, roleRule, roleCardinality } from "../domain/graph/schema";
import { clockAt, clockTime, resolveClock } from "../domain/graph/time";
import { recordedInstant } from "../domain/graph/record-values";
import { amountFromDecimal } from "../domain/graph/values";
import { writingSessions } from "../domain/graph/temporal-payloads";
import { detachGraphAction } from "../domain/graph/actions";
import { libraryName, type LibraryDraft } from "./library-model";

export const INBOX_DESTINATIONS = ["keep", "preparation", "task", "packing", "itinerary", "goal", "habit", "note", "person", "place", "expense", "document"] as const;
export interface InboxSort {
    readonly destination: typeof INBOX_DESTINATIONS[number]; readonly tripId?: string; readonly revision?: Revision; readonly content?: string;
    readonly startsAtLocal?: string; readonly cadence?: string; readonly amount?: string | number; readonly currency?: string; readonly categoryName?: string;
    readonly documentKind?: string; readonly documentScope?: "global" | "trip"; readonly documentReference?: string; readonly documentUrl?: string; readonly documentNotes?: string;
    readonly acceptedRemovals?: readonly string[];
}
export interface InboxPreview { readonly kind: string; readonly removals: readonly { readonly key: string; readonly label: string }[]; readonly blocked: readonly string[] }
function sortPlan(snapshot: GraphSnapshot, identity: string, input: InboxSort) {
    const id = recordId(identity), live = snapshot.records.filter(isLive), old = live.find((row) => row.id === id);
    if (!old?.inbox) throw new ContractError("This record is no longer waiting in the inbox.");
    const destination = member(input.destination, INBOX_DESTINATIONS, "inbox destination");
    if (old.kind === "file" && destination !== "keep") throw new ContractError("Move a file as it is; its bytes cannot become another kind.");
    const owner = input.tripId ? recordId(input.tripId) : undefined, journey = owner ? live.find((row) => row.id === owner) : undefined;
    if (owner && journey?.kind !== "journey") throw new ContractError("Choose a valid journey.");
    if (["packing", "preparation"].includes(destination) && !owner) throw new ContractError("Choose a journey for this destination.");
    const zone = journey?.kind === "journey" ? journey.data.zone : Intl.DateTimeFormat().resolvedOptions().timeZone;
    const now = recordedInstant({ milliseconds: Date.now(), zone }), today = clockAt(now).day;
    const words = input.content ?? (old.kind === "note" ? old.data.text : "name" in old.data && old.data.name ? old.data.name : old.kind);
    const name = destination === "note" || destination === "keep" ? words : text(words, "name", 500);
    const drafts: LibraryDraft[] = [], expect = new Map<UUID, Revision | null>([[id, input.revision ?? old.revision]]);
    const links: { from: string; role: "with" | "at" | "in"; to: string }[] = [];
    const named = (kind: "person" | "place" | "thing" | "category", name: string) => {
        const matches = live.filter((row) => row.kind === kind && "name" in row.data && libraryName(row.data.name) === libraryName(name));
        if (matches.length > 1) throw new ContractError("Several records have this name. Choose a record in its editor before sorting.");
        const known = matches[0]; if (known) { expect.set(known.id, known.revision); return known.id; }
        const key = uuid7(); expect.set(key, null);
        drafts.push({ id: key, kind, inbox: false, data: { name, ...(kind === "category" ? {} : { aliases: [] }), ...(kind === "person" ? { contacts: [] } : kind === "thing" ? { essential: false, quantity: 1 } : {}) } }); return key;
    };
    let kind = old.kind, data: object = old.data, nextOwner = owner;
    if (destination === "keep") nextOwner = OWNERSHIP[kind].owners.length ? owner : undefined;
    else if (destination === "note") {
        kind = "note";
        const previous = old.kind === "note" ? old.data : undefined;
        data = { ...(previous ?? { type: "note", pinned: false }), text: words,
            sessions: writingSessions([...(previous?.sessions ?? []), ...(!previous || previous.text !== words.trim() ? [{ first: now, last: now }] : [])]) };
    } else if (["task", "preparation", "itinerary", "goal", "habit"].includes(destination)) {
        kind = "intent";
        data = { name, end: destination === "goal" ? "state" : "action", status: { state: "open" }, important: false };
        if (destination === "preparation") data = { ...data, when: { type: "before-leaving" } };
        if (destination === "itinerary") {
            const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}(?::\d{2})?)$/.exec(input.startsAtLocal ?? "");
            if (!match) throw new ContractError("Add when this event happens.");
            const start = clockTime({ day: match[1], time: match[2], zone, disambiguation: "compatible" }); resolveClock(start);
            data = { ...data, when: { type: "clock", start } };
        }
        if (destination === "habit") {
            const cadence = member(input.cadence ?? "flexible", ["daily", "weekly", "flexible"], "cadence");
            data = { ...data, rhythmStart: { day: today, zone }, repeat: cadence === "daily" ? { type: "schedule", scope: "independent", frequency: "day", interval: 1, except: [], also: [], moves: [] } : { type: "quota", scope: "independent", unit: cadence === "weekly" ? "week" : "day", ...(cadence === "weekly" ? { target: 1 } : {}) } };
        }
    } else if (destination === "packing") {
        kind = "carried"; data = { thing: named("thing", name), condition: { state: "need" }, quantity: 1, maybe: false, toGet: false, acquired: false };
    } else if (destination === "person" || destination === "place") {
        kind = "moment"; data = {};
        links.push({ from: id, role: destination === "person" ? "with" : "at", to: named(destination, name) });
    } else if (destination === "expense") {
        kind = "money";
        if (input.amount === undefined) throw new ContractError("Add the expense amount.");
        data = { name, on: today, value: { state: "done", direction: "out", amount: amountFromDecimal(String(input.amount), input.currency ?? (journey?.kind === "journey" ? journey.data.currency : snapshot.settings.find((row) => row.key === "defaultCurrency")?.value ?? "INR")) } };
        if (input.categoryName?.trim()) links.push({ from: id, role: "in", to: named("category", input.categoryName.trim()) });
    } else {
        kind = "document"; nextOwner = input.documentScope === "trip" ? owner : undefined;
        if (input.documentScope === "trip" && !owner) throw new ContractError("Choose a journey for this document.");
        data = { name, type: input.documentKind ?? "other", ...(input.documentReference?.trim() ? { number: input.documentReference.trim() } : {}), ...(input.documentUrl?.trim() ? { url: input.documentUrl.trim() } : {}), ...(input.documentNotes?.trim() ? { notes: input.documentNotes.trim() } : {}) };
    }
    const draft: LibraryDraft = { id, kind, data, inbox: false, ...(nextOwner ? { owner: nextOwner } : {}) };
    const byId = new Map([...live, ...drafts, draft].map((row) => [row.id, row]));
    const affected = snapshot.links.filter((link) => !link.deleted && (link.from === id || link.to === id));
    const removeLinks = affected.filter((link) => {
        const from = byId.get(recordId(link.from))!, to = byId.get(recordId(link.to))!, rule = roleRule(link.role, from.kind, to.kind);
        return !rule || (rule.sameOwner && from.owner !== to.owner) || (rule.libraryTarget && to.owner !== undefined)
            || (link.from === id && roleCardinality(link.role, old.kind) !== roleCardinality(link.role, kind))
            || links.some((next) => next.from === link.from && next.role === link.role && next.to !== link.to && roleCardinality(next.role, kind) === "one");
    });
    const removals = removeLinks.map((link) => ({ key: JSON.stringify([link.key, link.to, link.revision, live.find((row) => row.id === link.from)?.revision]), label: `${link.role}: ${[link.from, link.to].map((key) => { const row = live.find((row) => row.id === key); return row && "name" in row.data && row.data.name ? row.data.name : row?.kind ?? key; }).join(" → ")}` }));
    const blocked = live.filter((row) => (row.owner === id && !OWNERSHIP[row.kind].owners.includes(kind)) || (row.kind === "carried" && row.data.thing === id && kind !== "thing")).map((row) => `Move or remove the dependent ${row.kind} first.`);
    if (old.kind === "trail") blocked.push("Trail observations cannot be sorted into another kind.");
    for (const link of removeLinks) { const source = live.find((row) => row.id === link.from)!; expect.set(source.id, source.id === id ? input.revision ?? old.revision : source.revision); }
    return { preview: { kind, removals, blocked } satisfies InboxPreview, action: { expect: [...expect].map(([id, revision]) => ({ id, revision })), put: [...drafts, draft], putLinks: links, removeLinks: removeLinks.map(({ from, role, to }) => ({ from, role, to })), ...(kind !== old.kind ? { retypes: [id] } : {}) } };
}
export class InboxGraphRepository {
    constructor(private readonly database: AppDatabase) {}
    async preview(id: string, input: InboxSort) { const checked = detachGraphAction(input) as InboxSort; return sortPlan(await this.database.graph.snapshot(), id, checked).preview; }
    async sort(id: string, input: InboxSort) {
        const checked = detachGraphAction(input) as InboxSort;
        return this.database.graph.editFeatures((snapshot) => {
            const { action, preview } = sortPlan(snapshot, id, checked);
            if (preview.blocked.length) throw new ContractError(preview.blocked.join(" "));
            if (JSON.stringify([...preview.removals.map((row) => row.key)].sort()) !== JSON.stringify([...(checked.acceptedRemovals ?? [])].sort())) throw new ContractError("Review the relationships that will be removed before saving.");
            const source = snapshot.records.find((row) => row.id === id && isLive(row))!;
            const target = action.put.find((row) => row.id === id)!;
            const utterance = checked.content ?? (isLive(source) && source.kind === "note" ? source.data.text : isLive(source) && "name" in source.data && source.data.name ? source.data.name : target.kind);
            const selected = JSON.parse(JSON.stringify({ kind: target.kind, data: { ...target.data, sessions: undefined }, links: action.putLinks }));
            // Oversized notes remain valid records; their source is never truncated into false evidence.
            if (utterance.length > 10_000 || JSON.stringify(selected).length > 40_000) return { action, writes: [] };
            const observation = readingEvidence({ utterance,
                engine: "inbox-editor", engineVersion: "1", modelVersion: "explicit-editor-v1", semanticsVersion: "graph-v1", observedAt: recordedInstant({ milliseconds: Date.now(), zone: Intl.DateTimeFormat().resolvedOptions().timeZone }),
                context: { screen: "inbox", destination: checked.destination }, selected, previous: isLive(source) ? { kind: source.kind } : {},
                candidates: [], spans: [], offered: [], picked: [id], uncertainty: { scope: "unavailable" }, sampling: "explicit-feedback-v1", action: "changed-reading" });
            return { action, observation, writes: [] };
        });
    }
    async mark(id: string, inbox: boolean, revision: Revision) {
        return this.database.graph.editFeatures((snapshot) => {
            const row = snapshot.records.find((row) => row.id === id && isLive(row));
            if (!row || !isLive(row)) throw new ContractError("This record no longer exists.");
            return { action: { expect: [{ id, revision }], put: [{ id, kind: row.kind, data: row.data, inbox, ...(row.owner ? { owner: row.owner } : {}) }] }, writes: [] };
        });
    }
    undo(id: UUID) { return this.database.graph.undo(id); }
}

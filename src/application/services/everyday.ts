import type { AppDatabase } from "../../data/database";
import type { GraphRecord, RecordOf } from "../../domain/graph/records";
import type { StoredLink } from "../../domain/graph/persistence";
import { intentAnchor } from "../../domain/graph/temporal-payloads";
import { occurrences, occurrenceKey, quotaSpan } from "../../domain/graph/recurrence";
import { clockAt, resolveClock } from "../../domain/graph/time";
import { recordedInstant, timeZone } from "../../domain/graph/record-values";
import { sumMoney } from "../../domain/graph/money";
import { Time } from "../foundation";

/** A read of existing graph identities, never a synthetic journey or an inbox bucket. */
export class EverydayService {
    constructor(private readonly database: AppDatabase) {}
    async catalog(now: Temporal.Instant = Time.now(), zone = Time.systemTimeZone()) {
        const [graph, currency] = await Promise.all([this.database.graph.everydayDirectory(), this.database.graph.getSetting("defaultCurrency")]);
        return selectEveryday(graph, currency, now, zone);
    }
}
export type EverydayModel = ReturnType<typeof selectEveryday>;
export type EverydayIntent = EverydayModel["intents"][number];

export function selectEveryday(graph: { readonly records: readonly GraphRecord[]; readonly links: readonly StoredLink[] }, currency: string, now: Temporal.Instant, localZone: string) {
    const records = graph.records, byId = new Map<string, GraphRecord>(records.map((row) => [row.id, row]));
    const links = graph.links.filter((link) => !link.deleted);
    const target = (id: string, role: StoredLink["role"]) => byId.get(links.find((link) => link.from === id && link.role === role)?.to ?? "");
    const named = (id: string, role: StoredLink["role"]) => { const row = target(id, role); return row && "name" in row.data ? row.data.name : undefined; };
    const moments = new Map<string, RecordOf<"moment">[]>();
    for (const row of records) if (row.kind === "moment" && !row.inbox && !row.owner) {
        const from = target(row.id, "from");
        if (from?.kind === "intent") { const group = moments.get(from.id) ?? []; group.push(row); moments.set(from.id, group); }
    }
    const intents = records.filter((row): row is RecordOf<"intent"> => row.kind === "intent" && !row.owner && !row.inbox).map((record) => {
        const data = record.data, when = data.when;
        const zone = when?.type === "clock" ? when.start.zone : when?.type === "by-clock" ? when.at.zone : data.rhythmStart?.zone ?? data.zone ?? localZone;
        const today = clockAt(recordedInstant({ milliseconds: now.epochMilliseconds, zone })).day;
        const date = when?.type === "day" || when?.type === "by-day" ? when.day : when?.type === "days" ? when.span.first : undefined;
        const at = when?.type === "clock" ? when.start : when?.type === "by-clock" ? when.at : undefined;
        let due = data.status.state === "open" && (date ? date <= today : at ? resolveClock(at).milliseconds <= now.epochMilliseconds : false);
        const place = named(record.id, "at");
        let detail = when?.type === "arrival" ? place ? `On arriving at ${place}` : "Arrival place needed" : at ? `${at.day} · ${at.time.slice(0, 5)} · ${at.zone}` : date ? `${when?.type === "by-day" ? "By " : ""}${date}${when?.type === "days" ? ` – ${when.span.last}` : ""}` : "Anytime";
        const kept = moments.get(record.id) ?? [];
        const rule = data.repeat, anchor = rule ? intentAnchor(data, timeZone(zone)) : undefined;
        const scheduled = rule?.type === "schedule" && anchor ? occurrences(rule, anchor, { first: today, last: today }) : [];
        const keys = new Set(kept.flatMap((row) => row.data.nominal ? [occurrenceKey(row.data.nominal)] : []));
        const remaining = scheduled.filter((item) => !keys.has(item.key));
        const span = rule?.type === "quota" && anchor ? quotaSpan(rule, anchor, today) : undefined;
        const count = span ? kept.reduce((total, row) => { const occurred = row.data.occurred; const on = occurred?.type === "day" ? occurred.day : occurred ? clockAt({ ...occurred.at, zone: timeZone(zone) }).day : undefined; return total + (on && on >= span.first && on <= span.last ? row.data.quantity ?? 1 : 0); }, 0) : 0;
        if (rule) {
            detail = rule.type === "schedule" ? `${scheduled.length - remaining.length} of ${scheduled.length} today` : span ? rule.target === undefined ? `When it fits · ${count} kept` : `${count} of ${rule.target} this ${rule.unit}` : "Outside its rhythm dates";
            due = data.status.state === "open" && (rule.type === "schedule" ? remaining.some((item) => !item.at || item.at.milliseconds <= now.epochMilliseconds) : Boolean(span && rule.target !== undefined && count < rule.target));
        }
        const canKeep = data.status.state === "open" && (rule?.type === "schedule" ? remaining.length > 0 : Boolean(span));
        return { record, today, due, detail, canKeep, next: remaining[0] };
    }).sort((a, b) => Number(b.due) - Number(a.due) || Number(b.record.data.important) - Number(a.record.data.important) || a.record.data.name.localeCompare(b.record.data.name));
    const money = records.filter((row): row is RecordOf<"money"> => row.kind === "money" && !row.owner && !row.inbox).map((record) => {
        const data = record.data, today = Time.dateInTimeZone(now, data.dueAt?.zone ?? localZone);
        return { record, category: named(record.id, "in"), place: named(record.id, "at"), forId: target(record.id, "for")?.id,
            due: data.value.state === "planned" && (data.dueAt ? resolveClock(data.dueAt).milliseconds <= now.epochMilliseconds : Boolean("due" in data && data.due && String(data.due) <= String(today))) };
    }).sort((a, b) => Number(b.due) - Number(a.due) || b.record.createdAt.milliseconds - a.record.createdAt.milliseconds);
    // Native balances remain exact and separate. A changed home preference cannot reinterpret an old actual cost.
    const total = (state: "planned" | "done") => sumMoney(money.filter(({ record }) => record.data.value.state === state).map(({ record }) => ({ value: record.data.value })), currency);
    return { intents, money, currency, categories: records.filter((row): row is RecordOf<"category"> => row.kind === "category" && !row.inbox), places: records.filter((row): row is RecordOf<"place"> => row.kind === "place" && !row.inbox),
        recorded: total("done"), planned: total("planned"), dueCount: intents.filter((row) => row.due).length + money.filter((row) => row.due).length,
        openCount: intents.filter((row) => row.record.data.status.state === "open").length + money.filter((row) => row.record.data.value.state === "planned").length };
}

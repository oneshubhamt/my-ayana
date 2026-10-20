import { ContractError, integer, list, member, object, optional, text } from "./codec";
import { changeStamp, type ChangeStamp } from "./clocks";
import { recordId, type UUID } from "./identity";
import { recordedInstant, type RecordedInstant } from "./record-values";

export const MAX_OBSERVATIONS = 500;

export type EvidenceValue = null | boolean | number | string | readonly EvidenceValue[] | { readonly [key: string]: EvidenceValue };
function evidence(value: unknown, depth = 0): EvidenceValue {
    if (depth > 12) throw new ContractError("Reading evidence is nested too deeply.");
    if (value === null || typeof value === "boolean") return value;
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && value.length <= 10_000) return value;
    if (Array.isArray(value)) return list(value, (item) => evidence(item, depth + 1), 100);
    if (value && typeof value === "object") {
        const fields = object(value, Object.keys(value));
        if (Object.keys(fields).length > 100) throw new ContractError("Too many evidence fields.");
        return Object.freeze(Object.fromEntries(Object.entries(fields).map(([key, item]) => [text(key, "evidence field", 100), evidence(item, depth + 1)])));
    }
    throw new ContractError("Evidence must be bounded plain JSON.");
}
const number = (raw: unknown) => { if (typeof raw !== "number" || !Number.isFinite(raw)) throw new ContractError("Invalid candidate score."); return raw; };
export interface ReadingEvidence {
    readonly utterance: string; readonly engine: string; readonly engineVersion: string; readonly modelVersion: string; readonly semanticsVersion: string;
    readonly observedAt: RecordedInstant; readonly context: EvidenceValue; readonly selected: EvidenceValue;
    readonly candidates: readonly { readonly reading: EvidenceValue; readonly score?: number; readonly probability?: number }[];
    readonly spans: readonly { readonly start: number; readonly end: number; readonly field: string }[];
    readonly offered: readonly UUID[]; readonly picked: readonly UUID[];
    readonly uncertainty: { readonly scope: "unavailable" | "kind-only"; readonly entropy?: number; readonly margin?: number };
    readonly sampling: "all-committed-v1" | "explicit-feedback-v1";
    readonly action: "kept" | "changed-kind" | "changed-reading" | "changed-record" | "undo" | "merge";
    readonly previous?: EvidenceValue;
    /** Feedback refers to immutable evidence, never the record's latest interpretation. */
    readonly observation?: UUID;
}
export function readingEvidence(value: unknown): ReadingEvidence {
    const f = object(value, ["utterance", "engine", "engineVersion", "modelVersion", "semanticsVersion", "observedAt", "context", "selected", "candidates", "spans", "offered", "picked", "uncertainty", "sampling", "action", "previous", "observation"]);
    if (typeof f["utterance"] !== "string" || !f["utterance"].trim() || f["utterance"].length > 10_000) throw new ContractError("Invalid observed utterance.");
    const utterance = f["utterance"];
    const u = object(f["uncertainty"], ["scope", "entropy", "margin"]), scope = member(u["scope"], ["unavailable", "kind-only"], "uncertainty scope");
    if (scope === "unavailable" && (u["entropy"] !== undefined || u["margin"] !== undefined)) throw new ContractError("Unavailable uncertainty cannot carry scores.");
    const candidates = list(f["candidates"], (raw) => {
        const c = object(raw, ["reading", "score", "probability"]), p = c["probability"] === undefined ? undefined : number(c["probability"]);
        if (p !== undefined && (p < 0 || p > 1 || scope === "unavailable")) throw new ContractError("Invalid candidate probability.");
        return Object.freeze({ reading: evidence(c["reading"]), ...optional("score", c["score"], number), ...optional("probability", p, number) });
    }, 20);
    const spans = list(f["spans"], (raw) => {
        const s = object(raw, ["start", "end", "field"]), start = integer(s["start"], "span start"), end = integer(s["end"], "span end");
        if (end <= start || end > utterance.length) throw new ContractError("A span must refer to the original utterance.");
        return Object.freeze({ start, end, field: text(s["field"], "span field", 100) });
    }, 200);
    const result: ReadingEvidence = Object.freeze({ utterance, engine: text(f["engine"], "engine", 100), engineVersion: text(f["engineVersion"], "engine version", 100), modelVersion: text(f["modelVersion"], "model version", 200), semanticsVersion: text(f["semanticsVersion"], "semantics version", 100),
        observedAt: recordedInstant(f["observedAt"]), context: evidence(f["context"]), selected: evidence(f["selected"]), candidates, spans,
        offered: list(f["offered"], recordId, 100), picked: list(f["picked"], recordId, 100), uncertainty: Object.freeze({ scope, ...optional("entropy", u["entropy"], number), ...optional("margin", u["margin"], number) }),
        sampling: member(f["sampling"], ["all-committed-v1", "explicit-feedback-v1"], "sampling policy"), action: member(f["action"], ["kept", "changed-kind", "changed-reading", "changed-record", "undo", "merge"], "feedback action"),
        ...optional("previous", f["previous"], evidence), ...optional("observation", f["observation"], recordId) });
    if ((result.uncertainty.entropy ?? 0) < 0 || (result.uncertainty.margin ?? 0) < 0 || JSON.stringify(result).length > 64_000) throw new ContractError("Invalid evidence size or uncertainty.");
    return result;
}
export interface ObservationEvent { readonly id: UUID; readonly type: "observation"; readonly schema: 1; readonly stamp: ChangeStamp; readonly evidence: ReadingEvidence }
export function observationEvent(raw: unknown): ObservationEvent {
    const f = object(raw, ["id", "type", "schema", "stamp", "evidence"]);
    if (f["type"] !== "observation" || f["schema"] !== 1) throw new ContractError("Unsupported observation event.");
    return Object.freeze({ id: recordId(f["id"]), type: "observation", schema: 1, stamp: changeStamp(f["stamp"]), evidence: readingEvidence(f["evidence"]) });
}

import { detailsOf } from "./details";
import { CAPTURE_KINDS, type CaptureKind } from "./intent";
import { view } from "./engine";
import type { ReaderContext, ReaderEngineName } from "./reading";
import { readingEvidence, type EvidenceValue, type ReadingEvidence } from "../../domain/graph/observations";
import { recordId } from "../../domain/graph/identity";
import { recordedInstant } from "../../domain/graph/record-values";

/** Bump when the shipped reader or interpretation vocabulary changes. Scores describe kinds only. */
export const READER_EVIDENCE_VERSION = "2026-10-phase9.1";
const json = (value: unknown): EvidenceValue => JSON.parse(JSON.stringify(value)) as EvidenceValue;
export function captureEvidence(text: string, engine: ReaderEngineName, context: ReaderContext, selected: unknown, options: {
    readonly displayed?: unknown; readonly correctionsVersion?: string; readonly journey?: string; readonly screen: string; readonly previous?: unknown; readonly action: ReadingEvidence["action"];
    readonly offered?: readonly string[]; readonly picked?: readonly string[];
}): ReadingEvidence {
    const ranked = engine === "lattice" ? view(text, context) : undefined;
    const chosenKind = selected && typeof selected === "object" && "kind" in selected ? selected.kind : undefined;
    const path = ranked?.kinds.find((chance) => chance.kind === chosenKind)?.best;
    const probabilities = ranked?.kinds.map((chance) => chance.probability).sort((a, b) => b - a) ?? [];
    // Offsets come from the lattice's original tokens, including corrected spellings.
    const spans = path?.pieces.flatMap((piece) => {
        const first = path.lattice.tokens[piece.from], last = path.lattice.tokens[piece.to - 1];
        return first && last && first.start < last.end ? [{ start: first.start, end: last.end, field: `candidate.${piece.value.kind}` }] : [];
    }) ?? [];
    return readingEvidence({ utterance: text, engine, engineVersion: READER_EVIDENCE_VERSION, modelVersion: `${context.weights || context.temperature !== undefined ? "experimental-unversioned" : READER_EVIDENCE_VERSION}/${options.correctionsVersion ?? (context.remembered ? "unversioned-memory" : "none")}`, semanticsVersion: "capture-v1/graph-v1",
        observedAt: recordedInstant({ milliseconds: context.now.epochMilliseconds, zone: context.timeZone }),
        context: { ...(options.displayed ? { displayed: json(options.displayed) } : {}), clock: { milliseconds: context.now.epochMilliseconds, zone: context.timeZone }, ...(options.journey ? { journey: options.journey } : {}), screen: options.screen, display: "preview", ranking: ranked ? "diagnostic-lattice-kind-scores" : "unavailable", remembered: !!context.remembered, meaningsLoaded: !!context.meaning },
        selected: json(selected), ...(options.previous ? { previous: json(options.previous) } : {}),
        candidates: ranked ? ranked.kinds.slice(0, 20).map((chance) => ({ reading: CAPTURE_KINDS.includes(chance.kind as CaptureKind) ? json(detailsOf(text, chance.kind as CaptureKind, chance.best, chance.best.lattice, context)) : { kind: chance.kind, frame: chance.best.frame.name }, score: chance.best.cost, probability: chance.probability })) : [{ reading: json(selected) }],
        spans, offered: (options.offered ?? []).map(recordId), picked: (options.picked ?? []).map(recordId),
        uncertainty: ranked ? { scope: "kind-only", entropy: probabilities.reduce((bits, p) => p > 0 ? bits - p * Math.log2(p) : bits, 0), margin: (probabilities[0] ?? 0) - (probabilities[1] ?? 0) } : { scope: "unavailable" },
        action: options.action, sampling: "all-committed-v1" });
}

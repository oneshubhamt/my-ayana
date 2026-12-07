import type { ObservationLease } from "../../data/observations";
import { readingEvidence } from "../../domain/graph/observations";
import type { CorrectionRepository } from "../../data";
import type { Correction, CorrectionId } from "../../domain";
import { recordId } from "../../domain/graph/identity";
import type { ObservationEvent, ReadingEvidence } from "../../domain/graph/observations";
import type { SafetyNetService } from "./safety-net";
import { isKind } from "../reading/corrections";
import type { CaptureKind } from "../reading/intent";
import { Time } from "../foundation";
export { MAX_OBSERVATIONS as MOST_CORRECTIONS } from "../../data/observations";

export interface PreparedObservation { readonly evidence: ReadingEvidence; readonly lease: ObservationLease }
/** What was forgotten, held in memory by the screen only while its Undo shows. None of it is written anywhere. */
export interface ForgottenReadings { readonly corrections: readonly Correction[]; readonly events: readonly ObservationEvent[] }

/** The readings `ids` names, and every later reading that answers one of them. */
function withAnswers(events: readonly ObservationEvent[], ids: readonly string[]): ObservationEvent[] {
    const removed = new Set(ids);
    let grew = true;
    while (grew) { grew = false; for (const event of events) if (event.evidence.observation && removed.has(event.evidence.observation) && !removed.has(event.id)) { removed.add(event.id); grew = true; } }
    return events.filter((event) => removed.has(event.id));
}

/** Explicit corrections are a view of immutable, opt-in reading observations. Accepted guesses are not labels. */
export class CorrectionService {
    constructor(private readonly repository: CorrectionRepository, private readonly safety: SafetyNetService) {}
    async list(): Promise<Correction[]> { return (await this.repository.list()).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)); }
    onChange(listener: () => void): () => void { return this.repository.onChange(listener); }
    observations() { return this.repository.observations.list(); }
    async prepare(evidence: ReadingEvidence): Promise<PreparedObservation | undefined> {
        const checked = readingEvidence(evidence), lease = await this.repository.observations.lease();
        return lease ? Object.freeze({ evidence: checked, lease }) : undefined;
    }
    async commit(prepared: PreparedObservation) { return (await this.repository.observations.append(prepared.evidence, prepared.lease))?.id; }
    async observe(evidence: ReadingEvidence) { const prepared = await this.prepare(evidence); return prepared ? this.commit(prepared) : undefined; }
    async feedback(id: string, action: "undo" | "merge", picked: readonly string[] = []) {
        const previous = (await this.observations()).find((row) => row.id === id);
        if (!previous) return undefined;
        return this.observe({ ...previous.evidence, observation: previous.id, action, picked: picked.map(recordId), sampling: "explicit-feedback-v1", observedAt: { milliseconds: Time.now().epochMilliseconds, zone: Time.systemTimeZone() as string as ReadingEvidence["observedAt"]["zone"] } });
    }
    /** Direct explicit feedback. UI capture supplies the fuller evidence through observe(). */
    async record(input: { readonly text: string; readonly kind: CaptureKind; readonly guessed: CaptureKind }): Promise<Correction | undefined> {
        if (!input.text.trim() || input.kind === input.guessed || !isKind(input.kind) || !isKind(input.guessed)) return undefined;
        const event = await this.observe({ utterance: input.text, engine: "explicit-feedback", engineVersion: "1", modelVersion: "explicit-editor-v1", semanticsVersion: "capture-v1/graph-v1", observedAt: { milliseconds: Time.now().epochMilliseconds, zone: Time.systemTimeZone() as string as ReadingEvidence["observedAt"]["zone"] }, context: {}, selected: { kind: input.kind }, previous: { kind: input.guessed }, candidates: [], spans: [], offered: [], picked: [], uncertainty: { scope: "unavailable" }, sampling: "explicit-feedback-v1", action: "changed-kind" });
        return event ? this.repository.get(event) : undefined;
    }
    async remove(id: CorrectionId): Promise<ForgottenReadings | undefined> {
        const correction = await this.repository.get(id);
        if (!correction) return undefined;
        const events = withAnswers(await this.observations(), [id]);
        await this.safety.forgetObservations(() => this.repository.delete(id));
        return Object.freeze({ corrections: [correction], events });
    }
    /** Privacy erasure writes no before-image of the forgotten evidence: only the caller holds it, to undo. */
    async forget(): Promise<ForgottenReadings> {
        const corrections = await this.list(), events = await this.observations();
        await this.safety.forgetObservations(() => this.repository.observations.forget());
        return Object.freeze({ corrections, events });
    }
    /** Undo of a forget, while the screen still holds what it forgot: each reading is kept again, in order, with its own words and time. */
    async restore(forgotten: ForgottenReadings): Promise<number> {
        const ids = new Map<string, string>();
        const ordered = [...forgotten.events].sort((a, b) => a.evidence.observedAt.milliseconds - b.evidence.observedAt.milliseconds || a.id.localeCompare(b.id));
        for (const event of ordered) {
            const { observation, ...evidence } = event.evidence;
            const parent = observation === undefined ? undefined : ids.get(observation);
            if (observation !== undefined && parent === undefined) continue; // the reading it answered did not come back
            const id = await this.observe(parent === undefined ? evidence : { ...evidence, observation: recordId(parent) });
            if (id) ids.set(event.id, id);
        }
        return ids.size;
    }
}

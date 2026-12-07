import type { Correction, CorrectionId, ISOInstant } from "../domain";
import { MAX_OBSERVATIONS, type ObservationEvent } from "../domain/graph/observations";
import { isObservation, type GraphEvent } from "../domain/graph/persistence";
import { instantText } from "../domain/graph/record-values";
const captureKinds = ["thing", "expense", "event", "task", "note", "rhythm", "person", "journey", "document"] as const;
const kindOf = (value: unknown) => value && typeof value === "object" && "kind" in value && captureKinds.includes(value.kind as typeof captureKinds[number]) ? value.kind as typeof captureKinds[number] : undefined;
export function projectCorrections(events: readonly GraphEvent[]): Correction[] {
    return events.filter((event): event is ObservationEvent => isObservation(event)).flatMap((event) => {
        const kind = kindOf(event.evidence.selected), guessed = kindOf(event.evidence.previous);
        if (event.evidence.action !== "changed-kind" || !kind || !guessed || kind === guessed) return [];
        return [{ id: event.id as unknown as CorrectionId, text: event.evidence.utterance, kind, guessed, createdAt: instantText(event.evidence.observedAt.milliseconds) as ISOInstant }];
    });
}

/** Retention is chronological and forgets feedback with its source; it is not a calibration sample. */
export function retainObservations(events: readonly GraphEvent[]) {
    const observations = events.filter((event): event is ObservationEvent => isObservation(event)).sort((a, b) => a.stamp.wall - b.stamp.wall || a.stamp.counter - b.stamp.counter || a.id.localeCompare(b.id));
    const removed = new Set(observations.slice(0, Math.max(0, observations.length - MAX_OBSERVATIONS)).map((row) => row.id));
    let grew = true;
    while (grew) { grew = false; for (const row of observations) if (row.evidence.observation && removed.has(row.evidence.observation) && !removed.has(row.id)) { removed.add(row.id); grew = true; } }
    return { events: Object.freeze(events.filter((event) => !removed.has(event.id))), removed };
}

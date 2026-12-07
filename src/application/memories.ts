import type { ISOInstant, JournalEntry } from "../domain";
import { clockAt } from "../domain/graph/time";
import { instantMilliseconds, recordedInstant } from "../domain/graph/record-values";
import { Time } from "./foundation";

/** One appearance per observed writing day, retaining the note's identity and observer's zone. */
export function writingDays(entry: JournalEntry, fallbackZone: string) {
    const sessions = entry.sessions?.length ? entry.sessions : [{ first: recordedInstant({ milliseconds: instantMilliseconds(entry.occurredAt), zone: fallbackZone }) }];
    const days = new Map<string, { readonly day: string; readonly at: ISOInstant; readonly zone: string }>();
    for (const session of sessions) {
        const day = clockAt(session.first).day, at = Time.iso(session.first.milliseconds);
        const previous = days.get(day);
        if (!previous || at < previous.at) days.set(day, { day, at, zone: session.first.zone });
    }
    return [...days.values()].sort((a, b) => a.day.localeCompare(b.day));
}

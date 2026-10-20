import type { ISOInstant, JournalEntry } from "../domain";
import { clockAt } from "../domain/graph/time";
import { recordedInstant } from "../domain/graph/record-values";

/** One appearance per observed writing day, retaining the note's identity and observer's zone. */
export function writingDays(entry: JournalEntry, fallbackZone: string) {
    const sessions = entry.sessions?.length ? entry.sessions : [{ first: recordedInstant({ milliseconds: Date.parse(entry.occurredAt), zone: fallbackZone }) }];
    const days = new Map<string, { readonly day: string; readonly at: ISOInstant; readonly zone: string }>();
    for (const session of sessions) {
        const day = clockAt(session.first).day, at = new Date(session.first.milliseconds).toISOString() as ISOInstant;
        const previous = days.get(day);
        if (!previous || at < previous.at) days.set(day, { day, at, zone: session.first.zone });
    }
    return [...days.values()].sort((a, b) => a.day.localeCompare(b.day));
}

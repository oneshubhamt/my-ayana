import type { Trip, TripId } from "../domain";
import { Time } from "./foundation";

/** A journey's inclusion tree is a view over 'in' links, never copied ownership. */
export function journeyDescendants(trips: readonly Trip[], id: TripId): readonly Trip[] {
    const included = new Set<TripId>([id]), result: Trip[] = [];
    for (let size = 0; size !== included.size;) {
        size = included.size;
        for (const trip of trips) if (trip.parentId && included.has(trip.parentId) && !included.has(trip.id)) { included.add(trip.id); result.push(trip); }
    }
    return result;
}

/** The deepest underway journey wins inside a focused family; unrelated overlaps keep focus. */
export function selectRecordingTrip(trips: readonly Trip[], now: Temporal.Instant, focus?: TripId): Trip | undefined {
    const active = trips.filter((trip) => Time.classifyTrip(trip, Time.dateInTimeZone(now, trip.timeZone)) === "active");
    const byId = new Map(trips.map((trip) => [trip.id, trip]));
    const depth = (trip: Trip) => { let n = 0, parent = trip.parentId; const seen = new Set<TripId>(); while (parent && !seen.has(parent)) { seen.add(parent); n++; parent = byId.get(parent)?.parentId; } return n; };
    const order = (a: Trip, b: Trip) => depth(b) - depth(a) || (b.startDate ?? "").localeCompare(a.startDate ?? "") || a.id.localeCompare(b.id);
    if (focus) {
        const family = new Set([focus, ...journeyDescendants(trips, focus).map((trip) => trip.id)]);
        const selected = active.filter((trip) => family.has(trip.id)).sort(order)[0];
        if (selected) return selected;
    }
    return [...active].sort(order)[0];
}

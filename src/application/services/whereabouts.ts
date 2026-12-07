import { LANDSCAPES, type TripWhereaboutsRepository } from "../../data";
import type { IanaTimeZone, Landscape, TripId, TripWhereabouts } from "../../domain";
import { Time } from "../foundation";
import { canonicalZone, distanceKm, FRESH_MS } from "../sky";
import { instantMilliseconds } from "../../domain/graph/record-values";

/** A position as the phone gives it. */
export interface PhoneReading {
    readonly latitude: number;
    readonly longitude: number;
    /** How far off it might be, in metres. */
    readonly accuracy: number;
    readonly at: Temporal.Instant;
    /** The phone's own time zone. */
    readonly timeZone: string;
    readonly opening?: boolean;
}

/** A reading is kept when the journey has moved this far since the last one kept, or this long has passed. */
const MOVED_KM = 0.25, KEEP_EVERY_MS = 10 * 60000;
/** The sky is drawn again when a reading moves it this far: sunrise moves by about a minute per 15–20 km. */
const REDRAW_KM = 1;

const positionOf = (whereabouts: TripWhereabouts | undefined) =>
    whereabouts?.latitude !== undefined && whereabouts.longitude !== undefined && whereabouts.seenAt !== undefined
        ? { latitude: whereabouts.latitude, longitude: whereabouts.longitude, seen: instantMilliseconds(whereabouts.seenAt), timeZone: whereabouts.timeZone }
        : undefined;

/**
 * Each journey's whereabouts (HERO.md §5): its latest position, read from the phone while it is under way,
 * and its landscape if its traveller chose one. Kept only on this device, in backups, and forgotten on asking.
 */
export class WhereaboutsService {
    constructor(private readonly repository: TripWhereaboutsRepository, private readonly forgetSafely: (work: () => Promise<number>, tripId?: TripId) => Promise<number> = (work) => work()) {}

    trail(tripId: TripId) { return this.repository.points(tripId); }

    get(tripId: TripId): Promise<TripWhereabouts | undefined> {
        return this.repository.get(tripId);
    }

    /** The position kept most recently, for any journey (Settings → Location: *updated 4 min ago*). */
    async latest(): Promise<TripWhereabouts | undefined> {
        return (await this.repository.list())
            .filter((whereabouts) => positionOf(whereabouts))
            .sort((a, b) => (b.seenAt ?? "").localeCompare(a.seenAt ?? ""))[0];
    }

    /**
     * A reading from the phone, for the journey under way (the caller chooses which). Kept when the journey
     * has moved or time has passed; `redraw` says whether its sky has changed enough to draw it again.
     */
    async note(tripId: TripId, reading: PhoneReading): Promise<{ readonly kept: boolean; readonly redraw: boolean }> {
        const { latitude, longitude, accuracy, at } = reading;
        if (![latitude, longitude, accuracy, at.epochMilliseconds].every(Number.isFinite) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || accuracy < 0 || accuracy > 1000) {
            return { kept: false, redraw: false };
        }
        const existing = await this.repository.get(tripId);
        const last = positionOf(existing);
        const timeZone = canonicalZone(Time.normalizeTimeZone(reading.timeZone)) as IanaTimeZone;
        const km = last ? distanceKm(last.latitude, last.longitude, latitude, longitude) : Infinity;
        const since = last ? at.epochMilliseconds - last.seen : Infinity;
        if (last && at.epochMilliseconds <= last.seen) return { kept: false, redraw: false };
        if (!reading.opening && km < MOVED_KM && since < KEEP_EVERY_MS && last?.timeZone === timeZone) return { kept: false, redraw: false };
        const kept = await this.repository.append({ milliseconds: at.epochMilliseconds, latitude, longitude, accuracy }, tripId, timeZone);
        // the sky changes when the place does, when an old position becomes the phone's own again, or the zone changes
        const wasFresh = last !== undefined && at.epochMilliseconds - last.seen <= FRESH_MS;
        return { kept, redraw: kept && (km >= REDRAW_KM || !wasFresh || last?.timeZone !== timeZone) };
    }

    /** The landscape its traveller chose for a journey, or none: back to Automatic. */
    async chooseLandscape(tripId: TripId, landscape: Landscape | undefined): Promise<void> {
        if (landscape !== undefined && !(LANDSCAPES as readonly string[]).includes(landscape)) throw new Error(`Unknown landscape ${String(landscape)}.`);
        await this.repository.landscape(tripId, landscape);
    }

    /** Forget a journey or every journey, including local recovery snapshots. */
    forgetPositions(tripId?: TripId): Promise<number> {
        return this.forgetSafely(() => this.repository.forget(tripId), tripId);
    }
}

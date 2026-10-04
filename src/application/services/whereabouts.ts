import { LANDSCAPES, type TripWhereaboutsRepository } from "../../data";
import type { IanaTimeZone, ISOInstant, Landscape, TripId, TripWhereabouts } from "../../domain";
import { Records, Temporal } from "../foundation";
import { canonicalZone, distanceKm, FRESH_MS } from "../sky";

/** A position as the phone gives it. */
export interface PhoneReading {
    readonly latitude: number;
    readonly longitude: number;
    /** How far off it might be, in metres. */
    readonly accuracy: number;
    readonly at: Date;
    /** The phone's own time zone. */
    readonly timeZone: string;
}

/** A reading is kept when the journey has moved this far since the last one kept, or this long has passed. */
const MOVED_KM = 0.25, KEEP_EVERY_MS = 10 * 60000;
/** The sky is drawn again when a reading moves it this far: sunrise moves by about a minute per 15–20 km. */
const REDRAW_KM = 1;

const positionOf = (whereabouts: TripWhereabouts | undefined) =>
    whereabouts?.latitude !== undefined && whereabouts.longitude !== undefined && whereabouts.seenAt !== undefined
        ? { latitude: whereabouts.latitude, longitude: whereabouts.longitude, seen: Date.parse(whereabouts.seenAt), timeZone: whereabouts.timeZone }
        : undefined;

/**
 * Each journey's whereabouts (HERO.md §5): its latest position, read from the phone while it is under way,
 * and its landscape if its traveller chose one. Kept only on this device, in backups, and forgotten on asking.
 */
export class WhereaboutsService {
    constructor(private readonly repository: TripWhereaboutsRepository) {}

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
        if (![latitude, longitude, accuracy, at.getTime()].every(Number.isFinite) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || accuracy < 0) {
            return { kept: false, redraw: false };
        }
        const existing = await this.repository.get(tripId);
        const last = positionOf(existing);
        const timeZone = canonicalZone(Temporal.normalizeTimeZone(reading.timeZone)) as IanaTimeZone;
        const km = last ? distanceKm(last.latitude, last.longitude, latitude, longitude) : Infinity;
        const since = last ? at.getTime() - last.seen : Infinity;
        if (km < MOVED_KM && since < KEEP_EVERY_MS && last?.timeZone === timeZone) return { kept: false, redraw: false };
        const timestamp = Records.now();
        const next = Records.patch<TripWhereabouts>(
            existing ?? { tripId, createdAt: timestamp, updatedAt: timestamp },
            { latitude: round(latitude, 5), longitude: round(longitude, 5), accuracy: Math.min(1_000_000, Math.round(accuracy)), seenAt: at.toISOString() as ISOInstant, timeZone, updatedAt: timestamp },
        );
        const kept = await this.repository.keep(next);
        // the sky changes when the place does, when an old position becomes the phone's own again, or the zone changes
        const wasFresh = last !== undefined && at.getTime() - last.seen <= FRESH_MS;
        return { kept, redraw: kept && (km >= REDRAW_KM || !wasFresh || last?.timeZone !== timeZone) };
    }

    /** The landscape its traveller chose for a journey, or none: back to Automatic. */
    async chooseLandscape(tripId: TripId, landscape: Landscape | undefined): Promise<void> {
        if (landscape !== undefined && !(LANDSCAPES as readonly string[]).includes(landscape)) throw new Error(`Unknown landscape ${String(landscape)}.`);
        const existing = await this.repository.get(tripId);
        if (!landscape && !positionOf(existing)) {
            if (existing) await this.repository.delete(tripId);
            return;
        }
        const timestamp = Records.now();
        await this.repository.keep(Records.patch<TripWhereabouts>(existing ?? { tripId, createdAt: timestamp, updatedAt: timestamp }, { landscape, updatedAt: timestamp }));
    }

    /** Forgets where every journey has been: each position goes; a chosen landscape stays. How many were forgotten. */
    async forgetPositions(): Promise<number> {
        const all = (await this.repository.list()).filter((whereabouts) => positionOf(whereabouts));
        const timestamp = Records.now();
        const keep = all.filter((whereabouts) => whereabouts.landscape).map((whereabouts) => Records.patch<TripWhereabouts>(whereabouts, { latitude: undefined, longitude: undefined, accuracy: undefined, seenAt: undefined, timeZone: undefined, updatedAt: timestamp }));
        const remove = all.filter((whereabouts) => !whereabouts.landscape).map((whereabouts) => whereabouts.tripId);
        await this.repository.replace(keep, remove);
        return all.length;
    }
}

/** A position kept to about a metre: no more is ever true of a phone's reading. */
const round = (value: number, places: number) => Math.round(value * 10 ** places) / 10 ** places;

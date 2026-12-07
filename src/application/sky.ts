/**
 * The sky over a journey: where it is taken from, the sun and the moon now, today's times, the tithi,
 * a meteor shower, and for a finished journey the moon of its last night. Computed, never stored.
 */
import type { ISODate, Trip, TripWhereabouts } from "../domain";
import {
    moonAt, moonEvents, showerAt, skyStage, solarNoon, sunAt, sunEvents, tithiAt,
    type ActiveShower, type MoonPosition, type SkyPosition, type SkyStage, type Tithi,
} from "./astronomy";
import { Time } from "./foundation";
import { chosenLand, fallsOn, imaginedLand, seasonAt, type LandFacts, type Season } from "./land";
import type { JourneyPhase } from "./journey";
import { ZONE_ALIASES, ZONE_TABLE } from "./zone-cities";
import { instantMilliseconds } from "../domain/graph/record-values";

export interface SkyPlace {
    readonly latitude: number;
    readonly longitude: number;
    /** Where the position came from (HERO.md §5). Until location exists, the time zone's city. */
    readonly source: "zone" | "phone" | "last" | "name";
    /** Times from a zone's city are close, not exact, and are shown with ≈. */
    readonly approximate: boolean;
    /** The city's name, for "6:12 AM in Kyoto", or the known place a position is near. */
    readonly name?: string;
    readonly timeZone: string;
    /** For a position from the phone: when it was seen. */
    readonly seenAt?: number;
}

export interface JourneySky {
    readonly place: SkyPlace;
    /** The instant this sky is for. */
    readonly at: number;
    readonly sun: SkyPosition;
    readonly moon: MoonPosition;
    readonly stage: SkyStage;
    /** Today there, local midnight to midnight. */
    readonly day: { readonly start: number; readonly end: number };
    readonly sunrise?: number;
    readonly sunset?: number;
    readonly solarNoon?: number;
    readonly noonAltitude?: number;
    /** When the sun neither rises nor sets today. */
    readonly polar?: "day" | "night";
    readonly moonrise?: number;
    readonly moonset?: number;
    readonly tithi: Tithi;
    readonly shower?: ActiveShower;
    /** The land beneath: from Ayana's world once it exists; until then, imagined (HERO.md §10). */
    readonly land: LandFacts;
    /** The season there now, if the place has one (HERO.md §8). */
    readonly season?: Season;
    /** Whether the season's rain or snow falls today. */
    readonly falling?: "rain" | "snow";
    /** For a finished journey: the moon at its highest on the last night there, if it was up. */
    readonly lastNight?: { readonly at: number; readonly moon: MoonPosition };
}

let zoneIndex: Map<string, readonly [number, number]> | undefined;
let aliasIndex: Map<string, string> | undefined;

function zones(): { readonly zoneIndex: Map<string, readonly [number, number]>; readonly aliasIndex: Map<string, string> } {
    zoneIndex ??= new Map(ZONE_TABLE.split(";").map((row) => {
        const [zone = "", lat = "0", lon = "0"] = row.split("|");
        return [zone, [Number(lat), Number(lon)] as const];
    }));
    aliasIndex ??= new Map(ZONE_ALIASES.split(";").map((row) => {
        const [alias = "", zone = ""] = row.split("|");
        return [alias, zone];
    }));
    return { zoneIndex, aliasIndex };
}

/** A time zone by its canonical name: browsers still report some by an old one (Asia/Calcutta for Asia/Kolkata). */
export function canonicalZone(timeZone: string): string {
    const { zoneIndex, aliasIndex } = zones();
    return zoneIndex.has(timeZone) ? timeZone : aliasIndex.get(timeZone) ?? timeZone;
}

const cityName = (zone: string) => (zone.split("/").pop() ?? zone).replace(/_/g, " ");

/** A time zone's principal city, from the time zone database (HERO.md §5, step 4). */
export function zoneCity(timeZone: string): { readonly latitude: number; readonly longitude: number; readonly name: string } | undefined {
    const { zoneIndex, aliasIndex } = zones();
    const zone = zoneIndex.has(timeZone) ? timeZone : aliasIndex.get(timeZone);
    const place = zone ? zoneIndex.get(zone) : undefined;
    if (!zone || !place) return undefined;
    return { latitude: place[0], longitude: place[1], name: cityName(zone) };
}

/** The distance between two positions, in kilometres (haversine, on a sphere of the Earth's mean radius). */
export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const rad = Math.PI / 180, dLat = (lat2 - lat1) * rad, dLon = (lon2 - lon1) * rad;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
    return 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(a)));
}

/**
 * The known place a position is near, for *near Hosapete* (HERO.md §5): within 30 km, or none. Until
 * Ayana's world brings its list of places, the places known are the time zones' cities.
 */
export function nearPlace(latitude: number, longitude: number, withinKm = 30): string | undefined {
    let best: { readonly name: string; readonly km: number } | undefined;
    for (const [zone, [lat, lon]] of zones().zoneIndex) {
        const km = distanceKm(latitude, longitude, lat, lon);
        if (km <= withinKm && (!best || km < best.km)) best = { name: cityName(zone), km };
    }
    return best?.name;
}

/** A position seen this recently is the phone's own, now; an older one is where the journey last was. */
export const FRESH_MS = 30 * 60000;

/**
 * Where a journey's sky is from, and its land (HERO.md §5, §10), best first: the phone's position, seen
 * in the last half hour; where the journey last was; (its name, with Ayana's world;) else its time zone's
 * city, which `selectSky` falls back to. A landscape its traveller chose is its land. Pure: the same
 * whereabouts at the same instant give the same answer.
 */
export function whereFrom(
    whereabouts: Pick<TripWhereabouts, "latitude" | "longitude" | "seenAt" | "timeZone" | "landscape"> | undefined,
    now: Temporal.Instant,
): { readonly place?: SkyPlace; readonly land?: LandFacts } {
    const { latitude, longitude, seenAt, timeZone, landscape } = whereabouts ?? {};
    const seen = seenAt === undefined ? NaN : instantMilliseconds(seenAt);
    const place: SkyPlace | undefined = latitude !== undefined && longitude !== undefined && Number.isFinite(seen)
        ? (() => {
            const near = nearPlace(latitude, longitude);
            return { latitude, longitude, source: now.epochMilliseconds - seen <= FRESH_MS ? "phone" as const : "last" as const, approximate: false, ...(near ? { name: near } : {}), timeZone: Time.normalizeTimeZone(timeZone), seenAt: seen };
        })()
        : undefined;
    return { ...(place ? { place } : {}), ...(landscape ? { land: chosenLand(landscape) } : {}) };
}

/** Where a journey's sky is taken from. */
export function skyPlace(trip: Pick<Trip, "timeZone">): SkyPlace {
    const timeZone = Time.normalizeTimeZone(trip.timeZone);
    const city = zoneCity(timeZone);
    if (city) return { latitude: city.latitude, longitude: city.longitude, source: "zone", approximate: true, name: city.name, timeZone };
    // A zone with no city (UTC, Etc/GMT−5): the sun's own longitude for that offset, on the equator. Close in time, never claimed as a place.
    return { latitude: 0, longitude: zoneOffsetLongitude(timeZone) ?? 0, source: "zone", approximate: true, timeZone };
}

function zoneOffsetLongitude(timeZone: string): number | undefined {
    try {
        // The zone's offset from UTC at noon on 1 January, as the sun's longitude: an hour is 15°.
        return Temporal.PlainDateTime.from("2026-01-01T12:00").toZonedDateTime(Time.normalizeTimeZone(timeZone)).offsetNanoseconds / 3_600_000_000_000 * 15;
    } catch {
        return undefined;
    }
}

/** The instant a local date begins in a zone (later where midnight is skipped), as Temporal starts a day. */
export function startOfLocalDay(date: ISODate, timeZone: string): number {
    return Temporal.PlainDate.from(date).toZonedDateTime(Time.normalizeTimeZone(timeZone)).epochMilliseconds;
}

/** The moon at its highest on a journey's last night, between 5 pm and 7 am there, with the sun at least 6° down. */
export function lastNightMoon(place: Pick<SkyPlace, "latitude" | "longitude" | "timeZone">, endDate: ISODate): { readonly at: number; readonly moon: MoonPosition } | undefined {
    const evening = startOfLocalDay(endDate, place.timeZone) + 17 * 3600000;
    const morning = startOfLocalDay(Time.addDays(endDate, 1), place.timeZone) + 7 * 3600000;
    let best: { at: number; moon: MoonPosition } | undefined;
    for (let t = evening; t <= morning; t += 10 * 60000) {
        if (sunAt(t, place.latitude, place.longitude).altitude > -6) continue;
        const moon = moonAt(t, place.latitude, place.longitude);
        if (!best || moon.altitude > best.moon.altitude) best = { at: t, moon };
    }
    return best && best.moon.altitude > 2 ? best : undefined;
}

/** The sky over a journey at an instant. */
export function selectSky(
    trip: Pick<Trip, "id" | "timeZone" | "endDate">,
    now: Temporal.Instant,
    phase: JourneyPhase,
    /** A known position and its land, once there is one (the phone, the journey's name, Ayana's world). */
    known: { readonly place?: SkyPlace; readonly land?: LandFacts } = {},
): JourneySky {
    // The same journey's sky within the same minute, from the same place and land, is the same sky:
    // computed once (the screens ask often).
    const { place, land } = known;
    const where = place ? `${place.latitude},${place.longitude},${place.source},${place.timeZone},${place.seenAt ?? ""}` : "";
    const memo = `${trip.id}|${trip.timeZone ?? ""}|${trip.endDate}|${phase}|${Math.floor(now.epochMilliseconds / 60000)}|${where}|${land ? JSON.stringify(land) : ""}`;
    const remembered = memo ? skies.get(memo) : undefined;
    if (remembered) return remembered;
    const sky = computeSky(trip, now, phase, known);
    if (memo) {
        skies.set(memo, sky);
        if (skies.size > 24) skies.delete(skies.keys().next().value ?? "");
    }
    return sky;
}

const skies = new Map<string, JourneySky>();

function computeSky(trip: Pick<Trip, "id" | "timeZone" | "endDate">, now: Temporal.Instant, phase: JourneyPhase, known: { readonly place?: SkyPlace; readonly land?: LandFacts }): JourneySky {
    const place = known.place ?? skyPlace(trip);
    const { latitude: lat, longitude: lon } = place;
    const at = now.epochMilliseconds;
    const today = Time.dateInTimeZone(now, place.timeZone);
    const start = startOfLocalDay(today, place.timeZone), end = startOfLocalDay(Time.addDays(today, 1), place.timeZone);
    const sun = sunAt(at, lat, lon), moon = moonAt(at, lat, lon);
    const sunToday = sunEvents(start, end, lat, lon), moonToday = moonEvents(start, end, lat, lon);
    const sunrise = sunToday.find((c) => c.rising)?.at, sunset = sunToday.find((c) => !c.rising)?.at;
    const noon = solarNoon(start, end, lat, lon);
    const noonAltitude = noon === undefined ? undefined : sunAt(noon, lat, lon).altitude;
    const moonrise = moonToday.find((c) => c.rising)?.at, moonset = moonToday.find((c) => !c.rising)?.at;
    const polar = sunrise === undefined && sunset === undefined ? ((noonAltitude ?? sun.altitude) > 0 ? "day" : "night") : undefined;
    const shower = showerAt(at);
    const lastNight = phase === "after" && trip.endDate ? lastNightMoon(place, trip.endDate) : undefined;
    const land = known.land ?? imaginedLand(trip.id);
    const season = seasonAt(land, lat, Number(today.slice(5, 7)));
    const falling = fallsOn(land, lat, lon, today);
    return {
        place, at, sun, moon,
        stage: skyStage(sun.altitude),
        day: { start, end },
        ...(sunrise !== undefined ? { sunrise } : {}),
        ...(sunset !== undefined ? { sunset } : {}),
        ...(noon !== undefined ? { solarNoon: noon } : {}),
        ...(noonAltitude !== undefined ? { noonAltitude } : {}),
        ...(polar ? { polar } : {}),
        ...(moonrise !== undefined ? { moonrise } : {}),
        ...(moonset !== undefined ? { moonset } : {}),
        tithi: tithiAt(at),
        ...(shower ? { shower } : {}),
        land,
        ...(season ? { season } : {}),
        ...(falling ? { falling } : {}),
        ...(lastNight ? { lastNight } : {}),
    };
}


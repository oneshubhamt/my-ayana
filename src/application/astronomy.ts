/**
 * The sun and the moon, as an almanac computes them: Jean Meeus, Astronomical Algorithms (2nd ed.),
 * and NOAA's solar formulas. Pure functions of an instant (milliseconds since the epoch) and a place
 * (degrees, east and north positive). No network, nothing that expires.
 */

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;
const sin = (d: number) => Math.sin(d * D2R);
const cos = (d: number) => Math.cos(d * D2R);
const tan = (d: number) => Math.tan(d * D2R);
const asin = (x: number) => Math.asin(Math.max(-1, Math.min(1, x))) * R2D;
const acos = (x: number) => Math.acos(Math.max(-1, Math.min(1, x))) * R2D;
const atan2 = (y: number, x: number) => Math.atan2(y, x) * R2D;
/** An angle in [0, 360). */
export const norm360 = (a: number): number => ((a % 360) + 360) % 360;
/** An angle in (−180, 180]. */
export const norm180 = (a: number): number => {
    const b = norm360(a);
    return b > 180 ? b - 360 : b;
};
const julian = (ms: number) => ms / 86400000 + 2440587.5;
/** TT − UT in seconds, for the 2020s. */
const DELTA_T = 69;
const HOUR = 3600000;
const DAY = 86400000;

export interface SkyPosition {
    /** The hour angle, −180 to 180: 0 on the meridian, negative while rising. */
    readonly hourAngle: number;
    /** Height above the true horizon, without refraction. */
    readonly altitude: number;
    /** From north through east. */
    readonly azimuth: number;
    readonly rightAscension: number;
    readonly declination: number;
}

export interface MoonPosition extends SkyPosition {
    /** The altitude as seen from the Earth's centre; `altitude` is from its surface. */
    readonly geocentricAltitude: number;
    /** Horizontal parallax, degrees. */
    readonly parallax: number;
    /** The lit fraction of the disc, 0 to 1. */
    readonly lit: number;
    readonly waxing: boolean;
    /** The moon's angle east of the sun along the ecliptic, 0 to 360: the tithi is this over 12. */
    readonly elongation: number;
    /** The position angle of the bright limb (Meeus 48.5), from north through east. */
    readonly brightLimb: number;
    /** The parallactic angle (Meeus 14.1): how the sky's north is turned from the zenith there. */
    readonly parallactic: number;
}

interface Ecliptic { readonly longitude: number; readonly distance: number; readonly obliquity: number }

function sunEcliptic(jdTT: number): Ecliptic {
    const T = (jdTT - 2451545) / 36525;
    const L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T;
    const M = 357.52911 + 35999.05029 * T - 0.0001537 * T * T;
    const e = 0.016708634 - 0.000042037 * T;
    const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * sin(M) + (0.019993 - 0.000101 * T) * sin(2 * M) + 0.000289 * sin(3 * M);
    const nu = M + C;
    const R = 1.000001018 * (1 - e * e) / (1 + e * cos(nu));
    const omega = 125.04 - 1934.136 * T;
    const lambda = L0 + C - 0.00569 - 0.00478 * sin(omega);
    const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - 0.001813 * T))) / 60) / 60;
    return { longitude: norm360(lambda), distance: R, obliquity: eps0 + 0.00256 * cos(omega) };
}

// Meeus table 47.A: D, M, M′, F, Σl (1e-6°), Σr (1e-3 km)
const LR: readonly (readonly [number, number, number, number, number, number])[] = [
    [0, 0, 1, 0, 6288774, -20905355], [2, 0, -1, 0, 1274027, -3699111], [2, 0, 0, 0, 658314, -2955968], [0, 0, 2, 0, 213618, -569925],
    [0, 1, 0, 0, -185116, 48888], [0, 0, 0, 2, -114332, -3149], [2, 0, -2, 0, 58793, 246158], [2, -1, -1, 0, 57066, -152138],
    [2, 0, 1, 0, 53322, -170733], [2, -1, 0, 0, 45758, -204586], [0, 1, -1, 0, -40923, -129620], [1, 0, 0, 0, -34720, 108743],
    [0, 1, 1, 0, -30383, 104755], [2, 0, 0, -2, 15327, 10321], [0, 0, 1, 2, -12528, 0], [0, 0, 1, -2, 10980, 79661],
    [4, 0, -1, 0, 10675, -34782], [0, 0, 3, 0, 10034, -23210], [4, 0, -2, 0, 8548, -21636], [2, 1, -1, 0, -7888, 24208],
    [2, 1, 0, 0, -6766, 30824], [1, 0, -1, 0, -5163, -8379], [1, 1, 0, 0, 4987, -16675], [2, -1, 1, 0, 4036, -12831],
    [2, 0, 2, 0, 3994, -10445], [4, 0, 0, 0, 3861, -11650], [2, 0, -3, 0, 3665, 14403], [0, 1, -2, 0, -2689, -7003],
    [2, 0, -1, 2, -2602, 0], [2, -1, -2, 0, 2390, 10056], [1, 0, 1, 0, -2348, 6322], [2, -2, 0, 0, 2236, -9884],
    [0, 1, 2, 0, -2120, 5751], [0, 2, 0, 0, -2069, 0], [2, -2, -1, 0, 2048, -4950], [2, 0, 1, -2, -1773, 4130],
    [2, 0, 0, 2, -1595, 0], [4, -1, -1, 0, 1215, -3958], [0, 0, 2, 2, -1110, 0], [3, 0, -1, 0, -892, 3258],
    [2, 1, 1, 0, -810, 2616], [4, -1, -2, 0, 759, -1897], [0, 2, -1, 0, -713, -2117], [2, 2, -1, 0, -700, 2354],
];
// Meeus table 47.B: D, M, M′, F, Σb (1e-6°)
const LB: readonly (readonly [number, number, number, number, number])[] = [
    [0, 0, 0, 1, 5128122], [0, 0, 1, 1, 280602], [0, 0, 1, -1, 277693], [2, 0, 0, -1, 173237], [2, 0, -1, 1, 55413], [2, 0, -1, -1, 46271],
    [2, 0, 0, 1, 32573], [0, 0, 2, 1, 17198], [2, 0, 1, -1, 9266], [0, 0, 2, -1, 8822], [2, -1, 0, -1, 8216], [2, 0, -2, -1, 4324],
    [2, 0, 1, 1, 4200], [2, 1, 0, -1, -3359], [2, -1, -1, 1, 2463], [2, -1, 0, 1, 2211], [2, -1, -1, -1, 2065], [0, 1, -1, -1, -1870],
    [4, 0, -1, -1, 1828], [0, 1, 0, 1, -1794], [0, 0, 0, 3, -1749], [0, 1, -1, 1, -1565], [1, 0, 0, 1, -1491], [0, 1, 1, 1, -1475],
    [0, 1, 1, -1, -1410], [0, 1, 0, -1, -1344], [1, 0, 0, -1, -1335], [0, 0, 3, 1, 1107], [4, 0, 0, -1, 1021], [4, 0, -1, 1, 833],
];

function moonEcliptic(jdTT: number): { readonly longitude: number; readonly latitude: number; readonly distance: number } {
    const T = (jdTT - 2451545) / 36525, T2 = T * T, T3 = T2 * T, T4 = T3 * T;
    const Lp = 218.3164477 + 481267.88123421 * T - 0.0015786 * T2 + T3 / 538841 - T4 / 65194000;
    const D = 297.8501921 + 445267.1114034 * T - 0.0018819 * T2 + T3 / 545868 - T4 / 113065000;
    const M = 357.5291092 + 35999.0502909 * T - 0.0001536 * T2 + T3 / 24490000;
    const Mp = 134.9633964 + 477198.8675055 * T + 0.0087414 * T2 + T3 / 69699 - T4 / 14712000;
    const F = 93.272095 + 483202.0175233 * T - 0.0036539 * T2 - T3 / 3526000 + T4 / 863310000;
    const A1 = 119.75 + 131.849 * T, A2 = 53.09 + 479264.29 * T, A3 = 313.45 + 481266.484 * T;
    const E = 1 - 0.002516 * T - 0.0000074 * T2;
    const eccentricity = (m: number) => (Math.abs(m) === 1 ? E : Math.abs(m) === 2 ? E * E : 1);
    let sl = 0, sr = 0, sb = 0;
    for (const [d, m, mp, f, l, r] of LR) {
        const a = d * D + m * M + mp * Mp + f * F;
        sl += l * eccentricity(m) * sin(a);
        sr += r * eccentricity(m) * cos(a);
    }
    for (const [d, m, mp, f, b] of LB) sb += b * eccentricity(m) * sin(d * D + m * M + mp * Mp + f * F);
    sl += 3958 * sin(A1) + 1962 * sin(Lp - F) + 318 * sin(A2);
    sb += -2235 * sin(Lp) + 382 * sin(A3) + 175 * sin(A1 - F) + 175 * sin(A1 + F) + 127 * sin(Lp - Mp) - 115 * sin(Lp + Mp);
    const omega = 125.04452 - 1934.136261 * T, Ls = 280.4665 + 36000.7698 * T;
    const nutation = (-17.2 * sin(omega) - 1.32 * sin(2 * Ls) - 0.23 * sin(2 * Lp) + 0.21 * sin(2 * omega)) / 3600;
    return { longitude: norm360(Lp + sl / 1e6 + nutation), latitude: sb / 1e6, distance: 385000.56 + sr / 1000 };
}

function equatorial(longitude: number, latitude: number, obliquity: number): { readonly ra: number; readonly dec: number } {
    return {
        ra: norm360(atan2(sin(longitude) * cos(obliquity) - tan(latitude) * sin(obliquity), cos(longitude))),
        dec: asin(sin(latitude) * cos(obliquity) + cos(latitude) * sin(obliquity) * sin(longitude)),
    };
}
function siderealTime(jdUT: number): number {
    const T = (jdUT - 2451545) / 36525;
    return norm360(280.46061837 + 360.98564736629 * (jdUT - 2451545) + 0.000387933 * T * T - (T * T * T) / 38710000);
}
function horizontal(ra: number, dec: number, lat: number, lon: number, jdUT: number): { readonly hourAngle: number; readonly altitude: number; readonly azimuth: number } {
    const H = norm180(siderealTime(jdUT) + lon - ra);
    return {
        hourAngle: H,
        altitude: asin(sin(lat) * sin(dec) + cos(lat) * cos(dec) * cos(H)),
        azimuth: norm360(atan2(sin(H), cos(H) * sin(lat) - tan(dec) * cos(lat)) + 180),
    };
}

/** Atmospheric refraction (Sæmundsson), in degrees, for a true altitude in degrees. */
export function refraction(altitude: number): number {
    return altitude < -1.5 ? 0 : 1.02 / Math.tan((altitude + 10.3 / (altitude + 5.11)) * D2R) / 60;
}

export function sunAt(ms: number, lat: number, lon: number): SkyPosition {
    const jdUT = julian(ms);
    const s = sunEcliptic(jdUT + DELTA_T / 86400);
    const eq = equatorial(s.longitude, 0, s.obliquity);
    return { ...horizontal(eq.ra, eq.dec, lat, lon, jdUT), rightAscension: eq.ra, declination: eq.dec };
}

export function moonAt(ms: number, lat: number, lon: number): MoonPosition {
    const jdUT = julian(ms), jdTT = jdUT + DELTA_T / 86400;
    const s = sunEcliptic(jdTT), m = moonEcliptic(jdTT);
    const sunEq = equatorial(s.longitude, 0, s.obliquity), eq = equatorial(m.longitude, m.latitude, s.obliquity);
    const h = horizontal(eq.ra, eq.dec, lat, lon, jdUT);
    const parallax = asin(6378.14 / m.distance);
    const elongation = norm360(m.longitude - s.longitude);
    const psi = acos(cos(m.latitude) * cos(m.longitude - s.longitude));
    const sunKm = s.distance * 149597870.7;
    const phaseAngle = atan2(sunKm * sin(psi), m.distance - sunKm * cos(psi));
    const brightLimb = norm360(atan2(cos(sunEq.dec) * sin(sunEq.ra - eq.ra), sin(sunEq.dec) * cos(eq.dec) - cos(sunEq.dec) * sin(eq.dec) * cos(sunEq.ra - eq.ra)));
    const parallactic = atan2(sin(h.hourAngle), tan(lat) * cos(eq.dec) - sin(eq.dec) * cos(h.hourAngle));
    return {
        hourAngle: h.hourAngle,
        azimuth: h.azimuth,
        geocentricAltitude: h.altitude,
        altitude: h.altitude - parallax * cos(h.altitude),
        rightAscension: eq.ra,
        declination: eq.dec,
        parallax,
        lit: (1 + cos(phaseAngle)) / 2,
        waxing: elongation < 180,
        elongation,
        brightLimb,
        parallactic,
    };
}

export interface Crossing { readonly at: number; readonly rising: boolean }

/** Times in [t0, t1] where f crosses zero, found by stepping and halving to well under a second. */
function crossings(f: (t: number) => number, t0: number, t1: number, step = 600000): Crossing[] {
    const out: Crossing[] = [];
    let a = t0, fa = f(a);
    for (let b = t0 + step; b < t1 + step; b += step) {
        const end = Math.min(b, t1), fb = f(end);
        if ((fa <= 0) !== (fb <= 0)) {
            let lo = a, hi = end, flo = fa;
            for (let n = 0; n < 22; n += 1) {
                const mid = (lo + hi) / 2, fm = f(mid);
                if ((flo <= 0) === (fm <= 0)) { lo = mid; flo = fm; } else hi = mid;
            }
            out.push({ at: (lo + hi) / 2, rising: fa <= 0 });
        }
        a = end;
        fa = fb;
        if (end >= t1) break;
    }
    return out;
}

/** The sun's centre at sunrise and sunset: its radius and standard refraction below the horizon. */
export const SUN_HORIZON = -0.8333;
/** The moon's centre at rising and setting depends on its distance: 0.7275 × parallax − 0.5667°. */
const moonHorizon = (parallax: number) => 0.7275 * parallax - 0.5667;

/** Sunrises and sunsets between two instants. */
export function sunEvents(t0: number, t1: number, lat: number, lon: number): Crossing[] {
    return crossings((t) => sunAt(t, lat, lon).altitude - SUN_HORIZON, t0, t1);
}
/** Moonrises and moonsets between two instants. */
export function moonEvents(t0: number, t1: number, lat: number, lon: number): Crossing[] {
    return crossings((t) => {
        const m = moonAt(t, lat, lon);
        return m.geocentricAltitude - moonHorizon(m.parallax);
    }, t0, t1);
}
/** Whether the moon is above the horizon by the almanac's rule. */
export function moonUp(moon: MoonPosition): boolean {
    return moon.geocentricAltitude > moonHorizon(moon.parallax);
}
/** Solar noon: the sun's hour angle crosses zero. */
export function solarNoon(t0: number, t1: number, lat: number, lon: number): number | undefined {
    return crossings((t) => sunAt(t, lat, lon).hourAngle, t0, t1).find((c) => c.rising)?.at;
}

const TITHIS = ["Pratipada", "Dwitiya", "Tritiya", "Chaturthi", "Panchami", "Shashthi", "Saptami", "Ashtami", "Navami", "Dashami", "Ekadashi", "Dwadashi", "Trayodashi", "Chaturdashi"];

/** The name of the tithi with this index, 0 (Shukla Pratipada) to 29 (Amavasya). */
export function tithiName(index: number): string {
    if (index === 14) return "Purnima";
    if (index === 29) return "Amavasya";
    return `${index < 15 ? "Shukla" : "Krishna"} ${TITHIS[index % 15] ?? ""}`;
}

/** The moon's elongation does not depend on where you stand. */
const elongationAt = (ms: number) => moonAt(ms, 0, 0).elongation;

export interface Tithi {
    readonly index: number;
    readonly name: string;
    /** When it ends, if within the next 30 hours (it always is). */
    readonly ends?: number;
}

/** The tithi in effect at an instant, and when it ends. */
export function tithiAt(ms: number): Tithi {
    const index = Math.floor(elongationAt(ms) / 12), target = (index + 1) * 12;
    const end = crossings((t) => norm180(elongationAt(t) - target), ms, ms + 30 * HOUR, HOUR).find((c) => c.rising);
    return { index, name: tithiName(index), ...(end ? { ends: end.at } : {}) };
}

/** The instant, at or after `from`, when the moon stands `degrees` east of the sun (0 new, 180 full). */
export function whenElongation(degrees: number, from: number): number | undefined {
    return crossings((t) => norm180(elongationAt(t) - degrees), from, from + 31 * DAY, 6 * HOUR).find((c) => c.rising)?.at;
}

/** The moon's phase in English: the four named phases within 6° of exact, else waxing or waning crescent or gibbous. */
export function englishPhase(moon: Pick<MoonPosition, "lit" | "waxing" | "elongation">): { readonly name: string; readonly percent: number } {
    const e = moon.elongation;
    const name = e < 6 || e > 354 ? "New moon"
        : Math.abs(e - 180) < 6 ? "Full moon"
        : Math.abs(e - 90) < 6 ? "First quarter"
        : Math.abs(e - 270) < 6 ? "Last quarter"
        : `${moon.waxing ? "Waxing" : "Waning"} ${moon.lit < 0.5 ? "crescent" : "gibbous"}`;
    return { name, percent: Math.round(moon.lit * 100) };
}

export interface Shower {
    readonly name: string;
    /** The peak, as month and day. */
    readonly peak: readonly [number, number];
    /** How many days either side of the peak it is active. */
    readonly width: number;
    /** The radiant: right ascension and declination, degrees. */
    readonly ra: number;
    readonly dec: number;
    /** The zenithal hourly rate at its peak. */
    readonly zhr: number;
}

export interface ActiveShower extends Shower {
    /** 1 at the peak, falling to 0 at the edges of its activity. */
    readonly strength: number;
    readonly atPeak: boolean;
}

/** The annual meteor showers (IMO's working list, rounded). */
export const SHOWERS: readonly Shower[] = [
    { name: "Quadrantids", peak: [1, 3], width: 2, ra: 230, dec: 49, zhr: 110 },
    { name: "Lyrids", peak: [4, 22], width: 3, ra: 271, dec: 34, zhr: 18 },
    { name: "Eta Aquariids", peak: [5, 6], width: 6, ra: 338, dec: -1, zhr: 50 },
    { name: "Delta Aquariids", peak: [7, 30], width: 8, ra: 340, dec: -16, zhr: 25 },
    { name: "Perseids", peak: [8, 12], width: 8, ra: 48, dec: 58, zhr: 100 },
    { name: "Orionids", peak: [10, 21], width: 6, ra: 95, dec: 16, zhr: 20 },
    { name: "Leonids", peak: [11, 17], width: 3, ra: 152, dec: 22, zhr: 15 },
    { name: "Geminids", peak: [12, 14], width: 4, ra: 112, dec: 33, zhr: 150 },
];

/** The strongest shower active at an instant, with how close it is to its peak. */
export function showerAt(ms: number): ActiveShower | undefined {
    const year = Temporal.Instant.fromEpochMilliseconds(Math.trunc(ms)).toZonedDateTimeISO("UTC").year;
    let best: ActiveShower | undefined;
    for (const shower of SHOWERS) {
        for (const y of [year - 1, year, year + 1]) {
            const days = (ms - Temporal.PlainDate.from({ year: y, month: shower.peak[0], day: shower.peak[1] }).toZonedDateTime("UTC").epochMilliseconds) / DAY;
            if (Math.abs(days) > shower.width) continue;
            const strength = 1 - Math.abs(days) / shower.width;
            if (!best || strength * shower.zhr > best.strength * best.zhr) best = { ...shower, strength, atPeak: Math.abs(days) < 1 };
        }
    }
    return best;
}

/** Where a shower's radiant stands in the sky at an instant. */
export function radiantAt(shower: Pick<Shower, "ra" | "dec">, ms: number, lat: number, lon: number): { readonly hourAngle: number; readonly altitude: number } {
    return horizontal(shower.ra, shower.dec, lat, lon, julian(ms));
}

export type SkyStage = "day" | "golden" | "civil" | "nautical" | "astronomical" | "night";

/** The stage of the sky, from the sun's true altitude. */
export function skyStage(sunAltitude: number): SkyStage {
    if (sunAltitude >= 6) return "day";
    if (sunAltitude >= -0.83) return "golden";
    if (sunAltitude >= -6) return "civil";
    if (sunAltitude >= -12) return "nautical";
    if (sunAltitude >= -18) return "astronomical";
    return "night";
}

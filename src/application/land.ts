/**
 * The land under a journey's sky (HERO.md §10) and its season (§8). The facts come from Ayana's world
 * once it exists (PLACES.md); until then, and wherever no place is known, the land is imagined:
 * one of six beautiful lands chosen by the journey, each with a climate so its seasons are true to it.
 */

import type { Landscape } from "../domain";

export type LandForm = "plains" | "hills" | "mountains";
export type LandDress = "desert" | "dry" | "green" | "tropical" | "cold";
export type Built = "town" | "city" | "large" | "mega";
export type Season = "wet" | "snow" | "hot" | "autumn" | "spring";
export type ImaginedLand = "green hills" | "meadow" | "alpine" | "palm coast" | "tea terraces" | "boulder hills";

/** The facts the hero reads at a position (HERO.md §10, fixed in round 17). */
export interface LandFacts {
    readonly form: LandForm;
    /** The high ground nearby reaches where snow lies long. */
    readonly high: boolean;
    /** The Köppen–Geiger climate type, such as "Cwb" or "BWh". */
    readonly climate: string;
    readonly dress: LandDress;
    readonly sea: boolean;
    readonly built?: Built;
    readonly density?: "spread" | "typical" | "dense";
    readonly height?: "low" | "mid" | "tall";
    /** Derived: dry hills that are not high are rocky. */
    readonly boulders: boolean;
    /** Only in an imagined land: no fact can show terraces yet. */
    readonly terraces: boolean;
    /** The data was unsure: gentle low ground that reads as land anywhere. */
    readonly neutral: boolean;
    /** Which imagined land, when no place is known. */
    readonly imagined?: ImaginedLand;
    /** The landscape its traveller chose, when the automatic one was wrong. */
    readonly chosen?: Landscape;
}

/** The dress of the land, from its climate type (HERO.md §10). */
export function dressOf(climate: string, high = false): LandDress {
    const group = climate[0] ?? "C";
    if (climate.startsWith("BW")) return "desert";
    if (group === "B") return "dry";
    if (group === "A") return "tropical";
    if (group === "D" || group === "E") return "cold";
    return high && climate.endsWith("c") ? "cold" : "green";
}

/** Real facts, completed with what follows from them. */
export function landFacts(facts: Omit<LandFacts, "dress" | "boulders" | "terraces" | "neutral"> & { readonly dress?: LandDress; readonly neutral?: boolean }): LandFacts {
    const dress = facts.dress ?? dressOf(facts.climate, facts.high);
    return { ...facts, dress, boulders: dress === "dry" && facts.form === "hills" && !facts.high, terraces: false, neutral: facts.neutral ?? false };
}

const IMAGINED: readonly (Omit<LandFacts, "imagined" | "neutral"> & { readonly name: ImaginedLand })[] = [
    { name: "green hills", form: "hills", high: false, climate: "Cfb", dress: "green", sea: false, boulders: false, terraces: false },
    { name: "meadow", form: "plains", high: false, climate: "Cfb", dress: "green", sea: false, boulders: false, terraces: false },
    { name: "alpine", form: "mountains", high: true, climate: "Dfc", dress: "cold", sea: false, boulders: false, terraces: false },
    { name: "palm coast", form: "plains", high: false, climate: "Am", dress: "tropical", sea: true, boulders: false, terraces: false },
    { name: "tea terraces", form: "hills", high: false, climate: "Cwb", dress: "tropical", sea: false, boulders: false, terraces: true },
    { name: "boulder hills", form: "hills", high: false, climate: "BSh", dress: "dry", sea: false, boulders: true, terraces: false },
];

/** The landscapes beyond the imagined ones a traveller can choose: a desert's dunes, and a city. */
const CHOOSABLE: Readonly<Record<Exclude<Landscape, ImaginedLand>, Omit<LandFacts, "neutral">>> = {
    desert: { form: "plains", high: false, climate: "BWh", dress: "desert", sea: false, boulders: false, terraces: false },
    city: { form: "plains", high: false, climate: "Cfa", dress: "green", sea: false, built: "city", density: "typical", height: "mid", boulders: false, terraces: false },
};

/**
 * The land as its traveller chose it (HERO.md §10): one of the imagined lands, a desert or a city, with
 * its climate for the seasons, as an imagined land has. Shapes still come from the journey.
 */
export function chosenLand(landscape: Landscape): LandFacts {
    const imagined = IMAGINED.find((land) => land.name === landscape);
    if (imagined) {
        const { name: _name, ...facts } = imagined;
        return { ...facts, neutral: false, chosen: landscape };
    }
    return { ...CHOOSABLE[landscape as Exclude<Landscape, ImaginedLand>], neutral: false, chosen: landscape };
}

/** A 32-bit FNV-1a hash: the seed every free choice of a journey grows from. */
export function seedOf(text: string): number {
    let hash = 2166136261;
    for (let index = 0; index < text.length; index += 1) {
        hash ^= text.charCodeAt(index);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}

/** The imagined land a journey is given when no place is known: always the same one for the same journey. */
export function imaginedLand(journeySeed: string): LandFacts {
    const { name, ...facts } = IMAGINED[seedOf(`${journeySeed}·imagined`) % IMAGINED.length]!;
    return { ...facts, neutral: false, imagined: name };
}

const range = (from: number, to: number): number[] => {
    const months: number[] = [];
    for (let m = from; ; m = (m % 12) + 1) { months.push(m); if (m === to) break; }
    return months;
};

/** The months of each season a climate has, in the northern hemisphere. Order matters: snow, wet, hot, autumn, spring. */
export function seasonsOf(climate: string, high: boolean, latitude: number): Partial<Record<Season, number[]>> {
    const far = Math.abs(latitude) >= 50;
    const spring = far ? range(4, 5) : range(3, 5), autumn = far ? range(9, 10) : range(9, 11);
    const group = climate[0] ?? "C", second = climate[1] ?? "", hot = climate.endsWith("h");
    if (climate === "Af") return {};
    if (group === "A") return { wet: range(6, 9), hot: range(3, 5) };
    if (group === "B") return hot ? { hot: range(5, 8) } : high ? { snow: range(11, 3) } : { hot: range(6, 7) };
    if (group === "C" && second === "s") return { ...(high ? { snow: range(12, 2) } : {}), hot: range(6, 8), autumn, spring };
    if (group === "C" && second === "w") return { ...(high ? { snow: range(12, 2) } : {}), wet: range(7, 9), autumn: range(10, 11), spring: range(3, 4) };
    if (group === "C") return { ...(high ? { snow: range(12, 2) } : {}), autumn, spring };
    if (group === "D") return { snow: range(12, 3), ...(second === "w" ? { wet: range(7, 8) } : {}), autumn: range(9, 10), spring: range(4, 5) };
    return { snow: range(10, 5) };
}

/** The season at a place in a month (1–12), or none (HERO.md §8). */
export function seasonAt(facts: Pick<LandFacts, "climate" | "high">, latitude: number, month: number): Season | undefined {
    const local = latitude < 0 ? ((month + 5) % 12) + 1 : month;
    const seasons = seasonsOf(facts.climate, facts.high, latitude);
    return (["snow", "wet", "hot", "autumn", "spring"] as const).find((season) => seasons[season]?.includes(local));
}

/**
 * Whether the season's rain or snow falls on a date (HERO.md §8): chosen from the date and the place,
 * the same for everyone that day, on most days at the season's height and fewer at its edges.
 */
export function fallsOn(facts: Pick<LandFacts, "climate" | "high">, latitude: number, longitude: number, date: string): "rain" | "snow" | undefined {
    const month = Number(date.slice(5, 7));
    const season = seasonAt(facts, latitude, month);
    if (season !== "wet" && season !== "snow") return undefined;
    const local = latitude < 0 ? ((month + 5) % 12) + 1 : month;
    const months = seasonsOf(facts.climate, facts.high, latitude)[season] ?? [];
    const edge = months[0] === local || months[months.length - 1] === local;
    const chance = edge ? 0.55 : 0.85;
    const roll = seedOf(`${date}·${Math.round(latitude)}·${Math.round(longitude)}`) / 4294967296;
    return roll < chance ? (season === "wet" ? "rain" : "snow") : undefined;
}

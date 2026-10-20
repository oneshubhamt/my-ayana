import { Astronomy, Temporal as Time, type JourneyModel, type JourneySky } from "../../application";
import type { MoonNames } from "./preferences";
import { memoryStars } from "./memories";
import { ago, localClock } from "../format";

/** The eyebrow over the title (HERO.md §13): where the journey is in time, and the time there. */
export function eyebrow(journey: JourneyModel): string {
    const place = journey.sky.place.name;
    const clock = localClock(journey.localHour, journey.localMinute);
    switch (journey.phase) {
        case "before": {
            const when = journey.daysUntil === 1 ? "Tomorrow" : `In ${journey.daysUntil ?? 0} days`;
            return place ? `${when} · ${clock} in ${place}` : when;
        }
        case "away":
            return `Day ${journey.dayNumber ?? 1} of ${journey.dayCount} · ${clock} there`;
        case "return":
            return journey.dayCount > 1 ? "Last day · heading home" : "Today";
        case "after":
            return journey.daysSince === 1 ? "Back since yesterday" : `Back ${journey.daysSince ?? 0} days`;
    }
}


const STAGES: Record<string, string> = { day: "Daylight", golden: "Golden hour", civil: "Civil twilight", nautical: "Nautical twilight", astronomical: "Astronomical twilight", night: "Night" };
const SEASONS: Record<string, string> = { wet: "The wet season", snow: "The snowy season", hot: "The hot season", autumn: "Autumn", spring: "Spring" };

/** A time there, marked ≈ when the sky comes from a time zone's city. */
export function skyTime(sky: JourneySky, ms: number | undefined): string {
    if (ms === undefined) return "—";
    return `${sky.place.approximate ? "≈ " : ""}${Time.formatTripDateTime(new Date(ms), sky.place.timeZone, { hour: "numeric", minute: "2-digit" })}`;
}
const dayOf = (sky: JourneySky, ms: number) => Time.formatTripDateTime(new Date(ms), sky.place.timeZone, { month: "short", day: "numeric" });

/** The moon by the chosen name: the tithi in effect, or its English phase. */
export function moonName(sky: JourneySky, names: MoonNames, at = sky.at, moon = sky.moon): string {
    if (names === "tithi") return at === sky.at ? sky.tithi.name : Astronomy.tithiAt(at).name;
    const phase = Astronomy.englishPhase(moon);
    return `${phase.name} · ${phase.percent} % lit`;
}

export function sunTimes(sky: JourneySky): string {
    if (sky.polar) return sky.polar === "day" ? "The sun doesn't set today" : "The sun doesn't rise today";
    return `Sunrise ${skyTime(sky, sky.sunrise)} · Sunset ${skyTime(sky, sky.sunset)}`;
}

/** Where the sky comes from, when it is not your real position (HERO.md §5): one quiet line. */
function source(sky: JourneySky): string[] {
    const lines: string[] = [];
    if (sky.place.source === "zone") lines.push(sky.place.name ? `From the time zone's city, ${sky.place.name}` : "From the time zone");
    if (sky.place.source === "last" && sky.place.seenAt !== undefined) lines.push(`From where the journey last was, ${ago(new Date(sky.place.seenAt).toISOString(), new Date(sky.at))}`);
    if (sky.land.imagined) lines.push("The land is imagined");
    if (sky.land.chosen) lines.push("The land as you chose it");
    return lines.length ? [lines.join(" · ")] : [];
}

/**
 * A card's words. `why`, on a journey under way whose sky is not from the phone: why not, in a few words,
 * leading to Settings → Location (the only reminder there is, HERO.md §5).
 */
export interface CardText { readonly title: string; readonly lines: readonly string[]; readonly note: readonly string[]; readonly why?: string }

/** The sun's card: today's times, noon, the stage of the sky, the season, and where the sky comes from. */
export function sunCard(sky: JourneySky, why?: string): CardText {
    const lines: string[] = [];
    if (sky.solarNoon !== undefined && sky.noonAltitude !== undefined) lines.push(`Solar noon ${skyTime(sky, sky.solarNoon)} · ${Math.round(sky.noonAltitude)}° high`);
    lines.push(STAGES[sky.stage] ?? "");
    if (sky.season) lines.push(`${SEASONS[sky.season]}${sky.falling ? `, ${sky.falling === "rain" ? "rain" : "snow"} today` : ""}: the season, not a forecast`);
    return { title: sunTimes(sky), lines, note: source(sky), ...(why ? { why } : {}) };
}

/** The moon's card: its name and when the tithi ends, its rising and setting, a shower; in memories, the last night. */
export function moonCard(sky: JourneySky, names: MoonNames, memory: boolean, why?: string): CardText {
    if (memory && sky.lastNight) {
        return { title: moonName(sky, names, sky.lastNight.at, sky.lastNight.moon), lines: [`The moon on your last night there, ${skyTime(sky, sky.lastNight.at)}, ${dayOf(sky, sky.lastNight.at)}`], note: [] };
    }
    const until = names === "tithi" && sky.tithi.ends !== undefined ? ` · until ${skyTime(sky, sky.tithi.ends)}` : "";
    const lines = [`Rises ${skyTime(sky, sky.moonrise)} · Sets ${skyTime(sky, sky.moonset)}`];
    if (sky.shower && sky.stage !== "day") lines.push(`${sky.shower.name} ${sky.shower.atPeak ? "at their peak tonight" : "tonight"}`);
    return { title: `${moonName(sky, names)}${until}`, lines, note: source(sky), ...(why ? { why } : {}) };
}

/** What each button says, for a screen reader. */
export function hitLabel(kind: "sun" | "moon" | "marker", sky: JourneySky, names: MoonNames, memory: boolean, marker?: { readonly date: string; readonly unit?: number }): string {
    if (kind === "sun") return `The sun. ${sunTimes(sky)}`;
    if (kind === "moon") return `The moon. ${memory && sky.lastNight ? moonName(sky, names, sky.lastNight.at, sky.lastNight.moon) : moonName(sky, names)}`;
    const date = Time.formatTripDateTime(new Date(`${marker?.date ?? ""}T12:00:00Z`), "UTC", { weekday: "long", month: "short", day: "numeric" });
    return marker?.unit === 7 ? `Open the week from ${date} in Days` : marker?.unit === 30 ? `Open the month from ${date} in Days` : `Open ${date} in Days`;
}

/** The hero in one sentence, for a screen reader; the drawing itself is hidden (HERO.md §19, Access). */
export function heroDescription(journey: JourneyModel, names: MoonNames): string {
    const sky = journey.sky;
    if (journey.phase === "after") return `The sky of memories over ${journey.trip.name}${sky.lastNight ? `, with the moon of your last night there, ${moonName(sky, names, sky.lastNight.at, sky.lastNight.moon)}` : ""}.`;
    const where = sky.place.name ? `over ${sky.place.name}` : sky.place.source === "phone" ? "where you are" : "there";
    const sun = sky.polar === "day" ? "the sun up all day" : sky.polar === "night" ? "the sun down all day" : sky.sun.altitude > 0 ? `the sun ${Math.round(sky.sun.altitude)}° high` : "the sun below the horizon";
    const moon = sky.moon.altitude > 0 ? `, the moon up: ${moonName(sky, names)}` : "";
    const season = sky.season ? `. ${SEASONS[sky.season]}` : "";
    return `The sky ${where} now: ${(STAGES[sky.stage] ?? "").toLowerCase()}, ${sun}${moon}${season}.`;
}

/** A memory star's words, for a screen reader: an entry's day, or a week's or month's count. */
export function starLabel(journey: JourneyModel, index: number): string {
    const memories = journey.memories ?? [];
    const star = memoryStars(memories, journey.dayCount).stars[index];
    if (!star) return "A memory";
    if (star.group && journey.trip.startDate) {
        const from = Time.formatTripDateTime(new Date(`${Time.addDays(journey.trip.startDate, star.group.index * star.group.days)}T12:00:00Z`), "UTC", { month: "short", day: "numeric" });
        return `${star.group.days === 7 ? "The week" : "The month"} from ${from}: ${star.entries.length} ${star.entries.length === 1 ? "entry" : "entries"}. Read them`;
    }
    const memory = memories[star.entries[0] ?? 0];
    if (!memory) return "A memory";
    const day = Time.formatTripDateTime(new Date(memory.at), memory.zone ?? journey.trip.timeZone ?? journey.sky.place.timeZone, { weekday: "long", month: "short", day: "numeric" });
    return `${memory.final ? "Your final reflection" : `A memory from ${day}`}. Read it`;
}

import type { JourneyModel } from "../../application";
import { localClock } from "../format";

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

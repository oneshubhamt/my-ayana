import type { TripKind } from "../domain";

export interface TripPresentationEmphasis {
    readonly kind: TripKind;
    readonly plan: {
        readonly eyebrow: string;
        readonly title: string;
        readonly description: string;
        readonly moduleOrder: readonly string[];
    };
    readonly travel: {
        readonly eyebrow: string;
        readonly title: string;
        readonly description: string;
        readonly metricOrder: readonly string[];
        readonly panelOrder: readonly string[];
    };
}

const SHORT_TRIP_EMPHASIS: TripPresentationEmphasis = {
    kind: "short",
    plan: {
        eyebrow: "Before the trip",
        title: "Prepare the trip",
        description: "For a shorter journey, timing, packing and unresolved preparation stay close to the top. Goals and habits remain available without dominating the plan.",
        moduleOrder: ["itinerary", "packing", "preparation", "tasks", "goals-habits"]
    },
    travel: {
        eyebrow: "Trip-level Today",
        title: "What matters now",
        description: "Today’s schedule and the belongings actually moving with you come first, followed by unresolved tasks and routines.",
        metricOrder: ["next", "items", "tasks", "habits"],
        panelOrder: ["events", "items", "tasks", "habits"],
    }
};
const EXTENDED_STAY_EMPHASIS: TripPresentationEmphasis = {
    kind: "extended",
    plan: {
        eyebrow: "Set up the stay",
        title: "Establish the rhythm",
        description: "For a longer stay, goals and routines lead, followed by appointments and practical setup. Packing stays available without making the whole stay feel like one long departure checklist.",
        moduleOrder: ["tasks", "goals-habits", "itinerary", "preparation", "packing"]
    },
    travel: {
        eyebrow: "Ongoing stay",
        title: "What matters now",
        description: "Ongoing obligations and routines lead. Appointments and current belongings remain visible without forcing every day into a rigid itinerary.",
        metricOrder: ["tasks", "habits", "next", "items"],
        panelOrder: ["tasks", "habits", "events", "items"],
    }
};
export function tripPresentationEmphasis(kind: TripKind): TripPresentationEmphasis {
    return kind === "extended" ? EXTENDED_STAY_EMPHASIS : SHORT_TRIP_EMPHASIS;
}

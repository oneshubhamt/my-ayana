import type { MoreSection, TopLevelRouteName, TripLifecycle } from "../application";

const PATHS: Readonly<Record<TopLevelRouteName, string>> = {
    trips: '<path d="M4 7.5h16v11H4z"/><path d="M8 7.5V5.75A1.75 1.75 0 0 1 9.75 4h4.5A1.75 1.75 0 0 1 16 5.75V7.5"/><path d="M4 12h16"/>',
    today: '<rect x="4" y="5.5" width="16" height="14" rx="2"/><path d="M8 3.5v4M16 3.5v4M4 9.5h16"/><path d="M8 13h3v3H8z"/>',
    inbox: '<path d="M4 5h16v14H4z"/><path d="m4 13 4-4h8l4 4"/><path d="M8 13h8"/>',
    more: '<circle cx="6" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="18" cy="12" r="1.5"/>'
};
export function icon(name: TopLevelRouteName): string {
    return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${PATHS[name]}</svg>`;
}
export interface TripLifecyclePresentation {
    readonly label: string;
    readonly eyebrow: string;
    readonly title: string;
    readonly description: string;
    readonly modules: readonly string[];
}

export interface RoutePresentationContract {
    readonly topLevel: Readonly<Record<TopLevelRouteName, { readonly label: string; readonly icon: TopLevelRouteName }>>;
    readonly trip: Readonly<
        Record<TripLifecycle, TripLifecyclePresentation>
        & { readonly money: { readonly label: string } }
    >;
    readonly more: Readonly<Record<MoreSection, { readonly label: string; readonly description: string }>>;
}

export const RoutePresentation: RoutePresentationContract = Object.freeze({
    topLevel: Object.freeze({
        trips: Object.freeze({ label: "Trips", icon: "trips" }),
        today: Object.freeze({ label: "Today", icon: "today" }),
        inbox: Object.freeze({ label: "Inbox", icon: "inbox" }),
        more: Object.freeze({ label: "More", icon: "more" })
    }),
    trip: Object.freeze({
        plan: Object.freeze({ label: "Plan", eyebrow: "Before the trip", title: "Prepare the journey", description: "Preparation, operational tasks, packing, itinerary, goals and habits form one coherent planning workspace without changing navigation or trip context.", modules: Object.freeze(["Preparation", "Tasks", "Packing", "Itinerary", "Goals & habits"]) }),
        travel: Object.freeze({ label: "Travel", eyebrow: "During the trip", title: "Operate from what matters now", description: "The active-trip workspace derives Today, upcoming plans, current tasks, habit check-ins and item state directly from their source records.", modules: Object.freeze(["Today", "Upcoming", "Current tasks", "Habits & items"]) }),
        return: Object.freeze({ label: "Return", eyebrow: "Before coming home", title: "Close the journey deliberately", description: "Return packing, item reconciliation, unfinished obligations and departure-day events converge here without duplicating their underlying records.", modules: Object.freeze(["Return packing", "Outstanding items", "Departure", "Close-out"]) }),
        remember: Object.freeze({ label: "Remember", eyebrow: "After and throughout", title: "Preserve what mattered", description: "Journal entries, notes, people, places and final reflection form the durable memory layer of this trip while remaining optional and lightweight.", modules: Object.freeze(["Journal", "Notes", "People & places", "Reflection"]) }),
        money: Object.freeze({ label: "Money" })
    }),
    more: Object.freeze({
        items: Object.freeze({ label: "Item Library", description: "Reusable belongings across trips" }),
        people: Object.freeze({ label: "People", description: "Permanent contacts and trip relationships" }),
        documents: Object.freeze({ label: "Documents", description: "Travel references and external links" }),
        export: Object.freeze({ label: "Export", description: "Portable structured backup" }),
        settings: Object.freeze({ label: "Settings", description: "Small global preferences" })
    })
});

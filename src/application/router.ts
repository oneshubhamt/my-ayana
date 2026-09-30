import type { TripId } from "../domain";
import type { ResolvedRoute, TripSection } from "./contracts";

const SIMPLE_ROUTES = Object.freeze({
    "#/": "home",
    "#/journeys": "journeys",
    "#/things": "things",
    "#/settings": "settings",
    "#/inbox": "inbox",
    "#/people": "people",
    "#/documents": "documents",
    "#/guide": "guide",
} as const);
const TRIP_ROUTE = /^#\/trip\/([^/?#]+)$/;
const TRIP_SECTION_ROUTE = /^#\/trip\/([^/?#]+)\/(things|journal|rhythm|people)$/;

export const Routes = Object.freeze({
    home: "#/",
    journeys: "#/journeys",
    things: "#/things",
    settings: "#/settings",
    inbox: "#/inbox",
    trip: (id: TripId | string) => `#/trip/${encodeURIComponent(id)}`,
    tripSection: (id: TripId | string, section: TripSection) => `#/trip/${encodeURIComponent(id)}/${section}`,
    people: "#/people",
    documents: "#/documents",
    guide: "#/guide",
});

export function resolveRoute(hash: string): ResolvedRoute | null {
    const normalized = hash === "" || hash === "#" ? "#/" : hash;
    if (normalized in SIMPLE_ROUTES) {
        const name = SIMPLE_ROUTES[normalized as keyof typeof SIMPLE_ROUTES];
        return { name, hash: normalized };
    }
    const section = TRIP_SECTION_ROUTE.exec(normalized);
    if (section?.[1] && section[2]) {
        try {
            return { name: "trip-section", tripId: decodeURIComponent(section[1]) as TripId, section: section[2] as TripSection, hash: normalized };
        }
        catch {
            return null;
        }
    }
    const trip = TRIP_ROUTE.exec(normalized);
    if (trip?.[1]) {
        try {
            return { name: "trip", tripId: decodeURIComponent(trip[1]) as TripId, hash: normalized };
        }
        catch {
            return null;
        }
    }
    return null;
}

export class HashRouter {
    private listener: ((route: ResolvedRoute) => void) | null = null;
    private readonly onHashChange = () => this.emit();

    start(listener: (route: ResolvedRoute) => void): void {
        this.listener = listener;
        window.addEventListener("hashchange", this.onHashChange);
        this.emit();
    }
    go(hash: string): void {
        if (window.location.hash === hash) this.emit();
        else window.location.hash = hash;
    }
    current(): ResolvedRoute {
        return resolveRoute(window.location.hash) ?? { name: "home", hash: Routes.home };
    }
    private emit(): void {
        const route = resolveRoute(window.location.hash);
        if (!route) {
            window.location.replace(Routes.home);
            return;
        }
        this.listener?.(route);
    }
}

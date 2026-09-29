import type { TripId } from "../domain";
import type { ResolvedRoute } from "./contracts";

const SIMPLE_ROUTES = Object.freeze({
    "#/": "home",
    "#/journeys": "journeys",
    "#/things": "things",
    "#/settings": "settings",
    "#/inbox": "inbox",
} as const);
const TRIP_ROUTE = /^#\/trip\/([^/?#]+)$/;

export const Routes = Object.freeze({
    home: "#/",
    journeys: "#/journeys",
    things: "#/things",
    settings: "#/settings",
    inbox: "#/inbox",
    trip: (id: TripId | string) => `#/trip/${encodeURIComponent(id)}`,
});

export function resolveRoute(hash: string): ResolvedRoute | null {
    const normalized = hash === "" || hash === "#" ? "#/" : hash;
    if (normalized in SIMPLE_ROUTES) {
        const name = SIMPLE_ROUTES[normalized as keyof typeof SIMPLE_ROUTES];
        return { name, hash: normalized };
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

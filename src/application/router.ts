import type { TripId } from "../domain";
import type {
  MoreSection,
  ResolvedRoute,
  TopLevelRouteName,
  TripLifecycle,
} from "./contracts";

const freezeRouteList = <const T extends readonly string[]>(values: T): readonly T[number][] =>
    Object.freeze([...values]) as readonly T[number][];
const LIFECYCLE_ROUTES = freezeRouteList(["plan", "travel", "return", "remember"]);
const MONEY_ROUTE = "money";
export const ROUTE_VOCABULARY = Object.freeze({
    topLevel: freezeRouteList(["trips", "today", "inbox", "more"]),
    lifecycle: LIFECYCLE_ROUTES,
    money: MONEY_ROUTE,
    more: freezeRouteList(["items", "people", "documents", "export", "settings"])
});
export const RouteVocabulary = ROUTE_VOCABULARY;
type TopLevelRoute = Extract<ResolvedRoute, { kind: "top-level" }>;
const ROUTES = Object.freeze(
    Object.fromEntries(
        ROUTE_VOCABULARY.topLevel.map((name) => [
            name,
            Object.freeze({ kind: "top-level", name, hash: `#/${name}` }),
        ]),
    ),
) as Readonly<Record<TopLevelRouteName, TopLevelRoute>>;
const DEFAULT_MORE_SECTION = ROUTE_VOCABULARY.more[0] as MoreSection;
const MORE_ROUTE_PATTERN = new RegExp(`^#/more/(${ROUTE_VOCABULARY.more.join("|")})$`);
const WORKSPACE_ROUTE_PATTERN = new RegExp(`^#/trip/([^/?#]+)/(${ROUTE_VOCABULARY.lifecycle.join("|")})$`);
const MONEY_ROUTE_PATTERN = new RegExp(`^#/trip/([^/?#]+)/${MONEY_ROUTE}$`);
export class HashRouter {
    declare private listener: ((route: ResolvedRoute) => void) | null;
    declare private readonly onHashChange: () => void;

    constructor() {
        this.listener = null;
        this.onHashChange = () => this.emit();
    }
    start(listener: (route: ResolvedRoute) => void): void {
        this.listener = listener;
        window.addEventListener("hashchange", this.onHashChange);
        if (!this.resolve(window.location.hash)) {
            window.location.replace(ROUTES.trips.hash);
            return;
        }
        this.emit();
    }
    resolve(hash: string): ResolvedRoute | null {
        if (hash === ROUTES.more.hash)
            return { kind: "more", name: "more", section: DEFAULT_MORE_SECTION, hash };
        const moreMatch = MORE_ROUTE_PATTERN.exec(hash);
        if (moreMatch?.[1]) {
            return { kind: "more", name: "more", section: moreMatch[1] as MoreSection, hash };
        }
        const topLevel = Object.values(ROUTES).find((route: any) => route.hash === hash);
        if (topLevel)
            return topLevel;
        const workspaceMatch = WORKSPACE_ROUTE_PATTERN.exec(hash);
        if (workspaceMatch?.[1] && workspaceMatch[2]) {
            try {
                const tripId = decodeURIComponent(workspaceMatch[1]) as TripId;
                const lifecycle = workspaceMatch[2] as TripLifecycle;
                return { kind: "trip", name: "trip", tripId, lifecycle, hash };
            }
            catch {
                return null;
            }
        }
        const moneyMatch = MONEY_ROUTE_PATTERN.exec(hash);
        if (moneyMatch?.[1]) {
            try {
                const tripId = decodeURIComponent(moneyMatch[1]) as TripId;
                return { kind: "trip-money", name: MONEY_ROUTE, tripId, hash };
            }
            catch {
                return null;
            }
        }
        return null;
    }
    routeFor(name: TopLevelRouteName) {
        return ROUTES[name];
    }
    tripWorkspaceHash(id: TripId | string, lifecycle: TripLifecycle) {
        return `#/trip/${encodeURIComponent(id)}/${lifecycle}`;
    }
    tripMoneyHash(id: TripId | string) {
        return `#/trip/${encodeURIComponent(id)}/${MONEY_ROUTE}`;
    }
    moreHash(section: MoreSection) {
        return `#/more/${section}`;
    }
    private emit(): void {
        const route = this.resolve(window.location.hash);
        if (!route) {
            window.location.replace(ROUTES.trips.hash);
            return;
        }
        this.listener?.(route);
    }
}


import { Application, TravelCompanion } from "./namespace";

const freezeRouteList = (values: any) => Object.freeze([...values]);
const LIFECYCLE_ROUTES = freezeRouteList(["plan", "travel", "return", "remember"]);
const MONEY_ROUTE = "money";
export const ROUTE_VOCABULARY: any = Object.freeze({
    topLevel: freezeRouteList(["trips", "today", "inbox", "more"]),
    lifecycle: LIFECYCLE_ROUTES,
    money: MONEY_ROUTE,
    more: freezeRouteList(["items", "people", "documents", "export", "settings"])
});
Application.RouteVocabulary = ROUTE_VOCABULARY;
const ROUTES = Object.freeze(Object.fromEntries(ROUTE_VOCABULARY.topLevel.map((name: any) => [name, Object.freeze({ kind: "top-level", name, hash: `#/${name}` })])));
const DEFAULT_MORE_SECTION = ROUTE_VOCABULARY.more[0];
const MORE_ROUTE_PATTERN = new RegExp(`^#/more/(${ROUTE_VOCABULARY.more.join("|")})$`);
const WORKSPACE_ROUTE_PATTERN = new RegExp(`^#/trip/([^/?#]+)/(${ROUTE_VOCABULARY.lifecycle.join("|")})$`);
const MONEY_ROUTE_PATTERN = new RegExp(`^#/trip/([^/?#]+)/${MONEY_ROUTE}$`);
export class HashRouter {
    [key: string]: any;
    constructor() {
        this.listener = null;
        this.onHashChange = () => this.emit();
    }
    start(listener: any) {
        this.listener = listener;
        window.addEventListener("hashchange", this.onHashChange);
        if (!this.resolve(window.location.hash)) {
            window.location.replace(ROUTES.trips.hash);
            return;
        }
        this.emit();
    }
    resolve(hash: any) {
        if (hash === ROUTES.more.hash)
            return { kind: "more", name: "more", section: DEFAULT_MORE_SECTION, hash };
        const moreMatch = MORE_ROUTE_PATTERN.exec(hash);
        if (moreMatch?.[1]) {
            return { kind: "more", name: "more", section: moreMatch[1], hash };
        }
        const topLevel = Object.values(ROUTES).find((route: any) => route.hash === hash);
        if (topLevel)
            return topLevel;
        const workspaceMatch = WORKSPACE_ROUTE_PATTERN.exec(hash);
        if (workspaceMatch?.[1] && workspaceMatch[2]) {
            try {
                const tripId = decodeURIComponent(workspaceMatch[1]);
                const lifecycle = workspaceMatch[2];
                return { kind: "trip", name: "trip", tripId, lifecycle, hash };
            }
            catch {
                return null;
            }
        }
        const moneyMatch = MONEY_ROUTE_PATTERN.exec(hash);
        if (moneyMatch?.[1]) {
            try {
                const tripId = decodeURIComponent(moneyMatch[1]);
                return { kind: "trip-money", name: MONEY_ROUTE, tripId, hash };
            }
            catch {
                return null;
            }
        }
        return null;
    }
    routeFor(name: any) {
        return ROUTES[name];
    }
    tripWorkspaceHash(id: any, lifecycle: any) {
        return `#/trip/${encodeURIComponent(id)}/${lifecycle}`;
    }
    tripMoneyHash(id: any) {
        return `#/trip/${encodeURIComponent(id)}/${MONEY_ROUTE}`;
    }
    moreHash(section: any) {
        return `#/more/${section}`;
    }
    emit() {
        const route = this.resolve(window.location.hash);
        if (!route) {
            window.location.replace(ROUTES.trips.hash);
            return;
        }
        this.listener?.(route);
    }
}
Application.HashRouter = HashRouter;

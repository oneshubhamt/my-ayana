import * as Application from "../application";
import type { AppShellDependencies, PresentationRoute } from "./contracts";
import { GlobalTodayScreen } from "./today";
import { InboxScreen } from "./inbox";
import { MoreScreen } from "./more";
import { RoutePresentation, icon } from "./navigation";
import { Accessibility } from "./primitives";
import {
  TripManagementController,
  TripsListScreen,
  TripWorkspaceScreen,
} from "./trips";

const topLevelNavigation = () => Application.RouteVocabulary.topLevel.map((route: any) => ({ route, ...RoutePresentation.topLevel[route] }));
export class AppShell {
    declare private readonly dependencies: AppShellDependencies;
    declare private root: HTMLElement;
    declare private readonly tripsListScreen: TripsListScreen;
    declare private readonly tripWorkspaceScreen: TripWorkspaceScreen;
    declare private readonly todayScreen: GlobalTodayScreen;
    declare private readonly inboxScreen: InboxScreen;
    declare private readonly moreScreen: MoreScreen;
    declare private renderSequence: number;
    declare private currentRoute: PresentationRoute | null;

    constructor(dependencies: AppShellDependencies) {
        this.dependencies = dependencies;
        this.root = void 0;
        this.tripsListScreen = void 0;
        this.tripWorkspaceScreen = void 0;
        this.todayScreen = void 0;
        this.inboxScreen = void 0;
        this.moreScreen = void 0;
        this.renderSequence = 0;
        this.currentRoute = null;
        const root = document.querySelector("#app");
        if (!root)
            throw new Error("App root element was not found.");
        this.root = root;
        const tripManagement = new TripManagementController(dependencies.trips);
        this.tripsListScreen = new TripsListScreen(dependencies.trips, dependencies.router, tripManagement);
        this.tripWorkspaceScreen = new TripWorkspaceScreen(dependencies.trips, dependencies.preparation, dependencies.tasks, dependencies.packing, dependencies.itinerary, dependencies.goalsHabits, dependencies.travel, dependencies.returns, dependencies.remember, dependencies.money, dependencies.readModels, dependencies.router, tripManagement);
        this.todayScreen = new GlobalTodayScreen(dependencies.today, dependencies.router);
        this.inboxScreen = new InboxScreen(dependencies.inbox, dependencies.router);
        this.moreScreen = new MoreScreen(dependencies.more, dependencies.router);
    }
    mount(): void {
        this.root.innerHTML = `
<a class="skip-link" href="#main-content" data-skip-link>Skip to content</a>
<div class="visually-hidden" role="status" aria-live="polite" aria-atomic="true" data-app-announcer></div>
<div class="visually-hidden" role="alert" aria-live="assertive" aria-atomic="true" data-app-alert></div>
<div class="app-layout">
  <aside class="sidebar" aria-label="Primary navigation">
    <a class="brand" href="${this.dependencies.router.routeFor("trips").hash}" aria-label="Ayana home">
      <span class="brand__mark">A</span>
      <span class="brand__text"><strong>Ayana</strong><small>Personal travel folio</small></span>
    </a>
    <nav class="nav-list">${this.renderNavigation()}</nav>
    <div class="sidebar__footer"><span>Local-first</span><span aria-hidden="true">·</span><span>On-device</span></div>
  </aside>
  <main class="main" id="main-content" tabindex="-1" aria-label="Main content"></main>
  <nav class="bottom-nav" aria-label="Primary navigation">${this.renderNavigation()}</nav>
</div>`;
        const skip = this.root.querySelector("[data-skip-link]");
        const main = this.root.querySelector("#main-content");
        skip?.addEventListener("click", (event: any) => {
            event.preventDefault();
            if (main instanceof HTMLElement) {
                main.focus({ preventScroll: true });
                main.scrollIntoView({ block: "start" });
            }
        });
        this.dependencies.router.start((route: any) => { void this.renderRoute(route).catch((error: any) => this.renderRouteError(route, error)); });
    }
    renderNavigation() {
        return topLevelNavigation().map(({ route, label, icon: iconName }: any) => {
            const href = this.dependencies.router.routeFor(route).hash;
            return `<a class="nav-item" href="${href}" data-nav="${route}">${icon(iconName)}<span>${label}</span></a>`;
        }).join("");
    }
    async renderRoute(route: PresentationRoute) {
        const sequence = ++this.renderSequence;
        const previousRoute = this.currentRoute;
        const main = this.root.querySelector("#main-content");
        if (!main)
            throw new Error("Main content container was not found.");
        Accessibility.setBusy(main, true);
        this.setActiveNavigation(route.kind === "trip" || route.kind === "trip-money" ? "trips" : route.name);
        try {
            if (route.kind === "trip") {
                document.title = "Trip · Ayana";
                await this.tripWorkspaceScreen.mountWorkspace(main, route);
            }
            else if (route.kind === "trip-money") {
                document.title = `${RoutePresentation.trip.money.label} · Ayana`;
                await this.tripWorkspaceScreen.mountMoney(main, route);
            }
            else if (route.name === "trips") {
                document.title = "Trips · Ayana";
                await this.tripsListScreen.mount(main);
                if (sequence === this.renderSequence)
                    void this.refreshStorageStatus();
            }
            else if (route.name === "today") {
                document.title = "Today · Ayana";
                await this.todayScreen.mount(main);
            }
            else if (route.name === "inbox") {
                document.title = "Inbox · Ayana";
                await this.inboxScreen.mount(main);
            }
            else if (route.kind === "more") {
                const label = RoutePresentation.more[route.section]?.label ?? "More";
                document.title = `${label} · Ayana`;
                await this.moreScreen.mount(main, route);
            }
        }
        finally {
            if (sequence === this.renderSequence) {
                Accessibility.setBusy(main, false);
                const sameTripLifecycle = previousRoute?.kind === "trip" && route.kind === "trip" && previousRoute.tripId === route.tripId;
                if (previousRoute && !sameTripLifecycle)
                    Accessibility.focusMain(main);
                Accessibility.announce(document.title.replace(/ · Ayana$/, ""));
                this.currentRoute = route;
            }
        }
    }
    renderRouteError(route: PresentationRoute, error: unknown) {
        console.error("Route could not be rendered.", error);
        if (window.location.hash !== route.hash)
            return;
        const main = this.root.querySelector("#main-content");
        if (!main)
            return;
        main.innerHTML = `<div class="screen" data-screen="route-error"><section class="empty-state tc-card tc-empty-state"><p class="empty-state__label">This view is unavailable</p><p>Ayana could not read the local data needed for this view.</p></section></div>`;
    }
    setActiveNavigation(route: any) {
        this.root.querySelectorAll("[data-nav]").forEach((element: any) => {
            const active = element.dataset.nav === route;
            element.classList.toggle("is-active", active);
            if (active)
                element.setAttribute("aria-current", "page");
            else
                element.removeAttribute("aria-current");
        });
    }
    async refreshStorageStatus() {
        const chips = this.root.querySelectorAll("[data-db-status]");
        if (chips.length === 0)
            return;
        try {
            const { databaseOk, persistenceStatus } = await this.dependencies.storageStatus.check();
            const label = databaseOk
                ? persistenceStatus === "granted" ? "Local data · persistent" : "Local data ready"
                : "Storage check failed";
            chips.forEach((chip: any) => {
                chip.textContent = label;
                chip.dataset.dbStatus = databaseOk ? "ready" : "error";
            });
        }
        catch (error) {
            console.error("Local storage check failed.", error);
            chips.forEach((chip: any) => {
                chip.textContent = "Storage unavailable";
                chip.dataset.dbStatus = "error";
            });
        }
    }
}

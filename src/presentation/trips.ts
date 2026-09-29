import type { Trip, TripId } from "../domain";
import type { PresentationContainer } from "./contracts";
import * as Application from "../application";
import { Format } from "./format";
import { MoneyController } from "./money";
import { RoutePresentation } from "./navigation";
import { PlanController } from "./plan";
import { Accessibility, escapeHtml } from "./primitives";
import { RememberController } from "./remember";
import { ReturnController } from "./return";
import { TravelController } from "./travel";

type TripFilter = "all" | "active" | "upcoming" | "extended" | "past";

interface TripManagementCallbacks {
    readonly onSaved?: (trip: Trip) => void | Promise<void>;
    readonly onDeleted?: (tripId: TripId) => void | Promise<void>;
}
const FILTERS = [
    { id: "all", label: "All" },
    { id: "active", label: "Active" },
    { id: "upcoming", label: "Upcoming" },
    { id: "extended", label: "Extended stays" },
    { id: "past", label: "Past" }
];
export class TripManagementController {
    declare private readonly trips: Application.TripService;
    constructor(trips: Application.TripService) { this.trips = trips; }
    renderDialogs(): string { return `${this.renderEditorDialog()}${this.renderDeleteDialog()}`; }
    handleClick(container: PresentationContainer, target: Element, callbacks: TripManagementCallbacks = {}): boolean {
        const actionButton = target.closest<HTMLElement>("[data-trip-action]");
        if (!actionButton) return false;
        const action = actionButton.dataset.tripAction;
        const tripId = actionButton.dataset.tripId;
        if (action === "new") this.openEditor(container);
        else if (action === "edit" && tripId) void this.openEditorForId(container, tripId);
        else if (action === "delete" && tripId) void this.openDeleteForId(container, tripId);
        else if (action === "delete-from-editor" && tripId) { this.editorDialog(container)?.close(); void this.openDeleteForId(container, tripId); }
        else if (action === "cancel-editor") this.editorDialog(container)?.close();
        else if (action === "cancel-delete") this.deleteDialog(container)?.close();
        else if (action === "confirm-delete" && tripId) void this.confirmDelete(container, tripId, actionButton, callbacks.onDeleted);
        else return false;
        return true;
    }
    handleChange(container: PresentationContainer, target: EventTarget | null): boolean {
        if (!(target instanceof HTMLInputElement) || target.name !== "startDate") return false;
        const end = container.querySelector<HTMLInputElement>('input[name="endDate"]');
        if (end) end.min = target.value;
        return true;
    }
    handleSubmit(container: PresentationContainer, form: HTMLFormElement, onSaved?: (trip: Trip) => void | Promise<void>): boolean {
        if (!form.matches("[data-trip-form]")) return false;
        void this.saveTrip(container, form, onSaved);
        return true;
    }
    private renderEditorDialog() {
        return `
<dialog class="trip-dialog tc-dialog" data-trip-editor aria-labelledby="trip-editor-title">
  <form class="trip-form" data-trip-form novalidate>
    <header class="trip-dialog__header">
      <div>
        <p class="kicker" data-trip-editor-kicker>New trip</p>
        <h2 id="trip-editor-title" data-trip-editor-title>Create a trip</h2>
      </div>
      <button class="dialog-close" type="button" data-trip-action="cancel-editor" aria-label="Close">×</button>
    </header>

    <div class="trip-form__body">
      <label class="form-field">
        <span>Trip name</span>
        <input class="tc-field" type="text" name="name" maxlength="120" autocomplete="off" required placeholder="e.g. Jaipur" />
      </label>

      <fieldset class="form-field form-field--fieldset">
        <legend>Trip type</legend>
        <div class="kind-segment" role="radiogroup" aria-label="Trip type">
          <label><input type="radio" name="kind" value="short" checked /><span>Short trip<small>Days to a few weeks</small></span></label>
          <label><input type="radio" name="kind" value="extended" /><span>Extended stay<small>Weeks to months</small></span></label>
        </div>
      </fieldset>

      <div class="date-fields">
        <label class="form-field">
          <span>Start</span>
          <input class="tc-field" type="date" name="startDate" required />
        </label>
        <label class="form-field">
          <span>End</span>
          <input class="tc-field" type="date" name="endDate" required />
        </label>
      </div>
      <label class="form-field">
        <span>Time zone</span>
        <input class="tc-field" type="text" name="timeZone" maxlength="64" autocomplete="off" list="trip-time-zone-options" required />
        <small>Used for itinerary times, task deadlines and trip memories.</small>
      </label>
      <datalist id="trip-time-zone-options">${Format.timeZoneOptions()}</datalist>

      <p class="form-error" data-trip-form-error role="alert" aria-live="assertive"></p>
    </div>

    <footer class="trip-dialog__footer">
      <button class="tc-button tc-button--danger-quiet trip-form__delete" type="button" data-trip-action="delete-from-editor" data-trip-delete-from-editor hidden>Delete trip</button>
      <span class="trip-dialog__footer-spacer" aria-hidden="true"></span>
      <button class="tc-button" type="button" data-trip-action="cancel-editor">Cancel</button>
      <button class="tc-button tc-button--primary" type="submit" data-trip-save>Save trip</button>
    </footer>
  </form>
</dialog>`;
    }
    private renderDeleteDialog() {
        return `
<dialog class="delete-dialog tc-dialog" data-trip-delete-dialog aria-labelledby="delete-trip-title">
  <div class="delete-dialog__body">
    <p class="kicker">Delete trip</p>
    <h2 id="delete-trip-title">Remove this trip?</h2>
    <p><strong data-delete-trip-name></strong> will be permanently removed from this browser. Past trips normally remain in the Past view as your archive, so deletion is only for records you no longer want.</p>
  </div>
  <div class="delete-dialog__footer">
    <button class="tc-button" type="button" data-trip-action="cancel-delete">Cancel</button>
    <button class="tc-button tc-button--danger" type="button" data-trip-action="confirm-delete">Delete trip</button>
  </div>
</dialog>`;
    }
    private async openEditorForId(container: any, tripId: any) {
        const trip = await this.trips.get(tripId);
        if (trip)
            this.openEditor(container, trip);
    }
    private openEditor(container: any, trip: any = undefined) {
        const dialog = this.editorDialog(container);
        const form = dialog?.querySelector("[data-trip-form]");
        if (!dialog || !form)
            return;
        form.reset();
        form.dataset.tripId = trip?.id ?? "";
        this.setFormError(form, "");
        const title = form.querySelector("[data-trip-editor-title]");
        const kicker = form.querySelector("[data-trip-editor-kicker]");
        const save = form.querySelector("[data-trip-save]");
        const deleteAction = form.querySelector("[data-trip-delete-from-editor]");
        if (title)
            title.textContent = trip ? "Edit trip" : "Create a trip";
        if (kicker)
            kicker.textContent = trip ? "Trip details" : "New trip";
        if (save)
            save.textContent = trip ? "Save changes" : "Save trip";
        if (deleteAction) {
            deleteAction.hidden = !trip;
            deleteAction.dataset.tripId = trip?.id ?? "";
        }
        const name = form.elements.namedItem("name");
        const start = form.elements.namedItem("startDate");
        const end = form.elements.namedItem("endDate");
        const kind = form.elements.namedItem("kind");
        const timeZone = form.elements.namedItem("timeZone");
        const defaultTimeZone = Application.Temporal.systemTimeZone();
        const today = Application.Temporal.dateInTimeZone(new Date(), trip?.timeZone ?? defaultTimeZone);
        if (name)
            name.value = trip?.name ?? "";
        if (start)
            start.value = trip?.startDate ?? today;
        if (end) {
            end.value = trip?.endDate ?? today;
            end.min = start?.value ?? today;
        }
        if (kind)
            kind.value = trip?.kind ?? "short";
        if (timeZone)
            timeZone.value = trip?.timeZone ?? defaultTimeZone;
        Accessibility.openDialog(dialog);
        window.setTimeout(() => name?.focus(), 0);
    }
    private async saveTrip(container: any, form: any, onSaved: any) {
        const save = form.querySelector("[data-trip-save]");
        if (save?.disabled) return;
        if (save) save.disabled = true;
        this.setFormError(form, "");
        try {
            const data = new FormData(form);
            const input: any = {
                name: String(data.get("name") ?? ""),
                kind: String(data.get("kind") ?? "short"),
                startDate: String(data.get("startDate") ?? ""),
                endDate: String(data.get("endDate") ?? ""),
                timeZone: String(data.get("timeZone") ?? "")
            };
            const tripId = form.dataset.tripId;
            const saved = tripId ? await this.trips.update(tripId, input) : await this.trips.create(input);
            this.editorDialog(container)?.close();
            await onSaved?.(saved);
        }
        catch (error: any) {
            const message = error instanceof Application.TripValidationError ? error.message : "The trip could not be saved. Please try again.";
            if (!(error instanceof Application.TripValidationError)) console.error("Trip save failed.", error);
            this.setFormError(form, message);
        }
        finally { if (save) save.disabled = false; }
    }
    private async openDeleteForId(container: any, tripId: any) {
        const trip = await this.trips.get(tripId);
        const dialog = this.deleteDialog(container);
        if (!trip || !dialog)
            return;
        const name = dialog.querySelector("[data-delete-trip-name]");
        const confirm = dialog.querySelector('[data-trip-action="confirm-delete"]');
        if (name)
            name.textContent = trip.name;
        if (confirm)
            confirm.dataset.tripId = trip.id;
        Accessibility.openDialog(dialog);
    }
    private async confirmDelete(container: any, tripId: any, button: any, onDeleted: any) {
        if (button.disabled) return;
        button.disabled = true;
        try {
            await this.trips.delete(tripId);
            this.deleteDialog(container)?.close();
            await onDeleted?.(tripId);
            Accessibility.announce("Trip deleted.");
        }
        catch (error: any) {
            console.error("Trip deletion failed.", error);
            button.disabled = false;
        }
    }
    private setFormError(form: any, message: any) {
        const error = form.querySelector("[data-trip-form-error]");
        if (error)
            error.textContent = message;
    }
    private editorDialog(container: any) {
        return container.querySelector("[data-trip-editor]");
    }
    private deleteDialog(container: any) {
        return container.querySelector("[data-trip-delete-dialog]");
    }
}
export class TripsListScreen {
    declare private readonly trips: Application.TripService;
    declare private readonly router: Application.HashRouter;
    declare private readonly management: TripManagementController;
    declare private activeFilter: TripFilter;
    constructor(trips: Application.TripService, router: Application.HashRouter, management: TripManagementController) {
        this.trips = trips;
        this.router = router;
        this.management = management;
        this.activeFilter = "all";
    }
    async mount(container: PresentationContainer): Promise<void> {
        const expectedHash = this.router.routeFor("trips").hash;
        container.innerHTML = this.renderLoading("Trips");
        try {
            const { items, counts } = await this.trips.catalog(this.activeFilter);
            if (window.location.hash !== expectedHash) return;
            container.innerHTML = this.renderTripLibrary(items, counts);
            this.bind(container);
        }
        catch (error: any) {
            console.error("Trips could not be loaded.", error);
            if (window.location.hash === expectedHash) container.innerHTML = this.renderLoadError();
        }
    }
    private bind(container: any) {
        container.onclick = (event: any) => {
            const target = event.target;
            if (!(target instanceof Element)) return;
            const filterButton: any = target.closest("[data-trip-filter]");
            if (filterButton) {
                const filter = filterButton.dataset.tripFilter;
                if (filter && FILTERS.some((item: any) => item.id === filter)) { this.activeFilter = filter; void this.mount(container); }
                return;
            }
            const actionButton: any = target.closest("[data-trip-action]");
            if (actionButton?.dataset.tripAction === "clear-filter") { this.activeFilter = "all"; void this.mount(container); return; }
            this.management.handleClick(container, target, { onSaved: async () => this.mount(container), onDeleted: async () => this.mount(container) });
        };
        container.onchange = (event: any) => { this.management.handleChange(container, event.target); };
        container.onsubmit = (event: any) => {
            const form = event.target;
            if (!(form instanceof HTMLFormElement)) return;
            if (this.management.handleSubmit(container, form, async () => this.mount(container))) event.preventDefault();
        };
    }
    private renderTripLibrary(items: any, counts: any) {
        const filter = FILTERS.find((item: any) => item.id === this.activeFilter) ?? FILTERS[0];
        const count = counts[this.activeFilter];
        const countLabel = `${count} ${count === 1 ? "trip" : "trips"}`;
        return `
<div class="screen trips-screen" data-screen="trips">
  <header class="screen-header screen-header--action">
    <div class="screen-header__copy">
      <p class="eyebrow">Travel library</p>
      <h1>Trips</h1>
      <p>Current, upcoming, extended and past travel.</p>
    </div>
    <button class="tc-button tc-button--primary screen-header__action" type="button" data-trip-action="new">+ New trip</button>
  </header>

  <section class="trip-library" aria-labelledby="trip-library-title">
    <div class="trip-library__topline">
      <div>
        <h2 id="trip-library-title" class="visually-hidden">Trip library</h2>
        <p class="trip-library__count" aria-live="polite">${escapeHtml(filter?.label ?? "All")} · ${countLabel}</p>
      </div>
      <span class="status-chip tc-chip" data-db-status="ready" role="status" aria-live="polite">Local data</span>
    </div>
    <div class="trip-filters" role="group" aria-label="Filter trips">
      ${FILTERS.map((item: any) => this.renderFilter(item.id, item.label, counts[item.id])).join("")}
    </div>
    ${items.length > 0 ? this.renderTripList(items) : this.renderEmptyFilter(this.activeFilter)}
  </section>
  ${this.management.renderDialogs()}
</div>`;
    }
    private renderFilter(id: any, label: any, count: any) {
        const selected = id === this.activeFilter;
        return `<button class="trip-filter${selected ? " is-active" : ""}" type="button" data-trip-filter="${id}" aria-pressed="${selected}"><span>${label}</span><span class="trip-filter__count">${count}</span></button>`;
    }
    private renderTripList(items: any) {
        return `<div class="trip-list trip-gallery" role="list">${items.map((trip: any) => this.renderTripRow(trip)).join("")}</div>`;
    }
    private renderTripRow(trip: any) {
        const status = this.trips.classify(trip);
        const name = escapeHtml(trip.name);
        const statusLabel = Format.tripStatus(status);
        const kindLabel = Format.tripKind(trip.kind);
        return `
<article class="trip-row" role="listitem" data-trip-id="${escapeHtml(trip.id)}">
  <a class="trip-row__link" href="${this.router.tripWorkspaceHash(trip.id, "plan")}" aria-label="Open ${name}">
    <div class="trip-row__content">
      <div class="trip-row__meta">
        <span class="trip-status trip-status--${status}">${statusLabel}</span>
        <span aria-hidden="true">·</span>
        <span>${kindLabel}</span>
      </div>
      <h3>${name}</h3>
      <p>${Format.dateRange(trip.startDate, trip.endDate)}</p>
    </div>
    <span class="trip-row__arrow" aria-hidden="true">→</span>
  </a>
  <button class="trip-row__edit" type="button" data-trip-action="edit" data-trip-id="${escapeHtml(trip.id)}" aria-label="Edit ${name}">Edit</button>
</article>`;
    }
    private renderEmptyFilter(filter: any) {
        if (filter === "all") {
            return `
  <section class="trip-empty tc-card tc-empty-state">
    <p class="empty-state__label">No trips yet</p>
    <p>Create your first trip or extended stay. Dates will automatically place it in Active, Upcoming or Past.</p>
    <button class="tc-button tc-button--primary" type="button" data-trip-action="new">+ New trip</button>
  </section>`;
        }
        const copy: any = {
            active: "No active trips right now.",
            upcoming: "No upcoming trips yet.",
            extended: "No extended stays yet.",
            past: "No past trips yet. Completed trips will remain here as your travel archive."
        };
        return `
<section class="trip-empty tc-card tc-empty-state">
  <p class="empty-state__label">Nothing here</p>
  <p>${copy[filter]}</p>
  <button class="tc-button" type="button" data-trip-action="clear-filter">Show all trips</button>
</section>`;
    }
    private renderLoading(label: any) { return `<div class="screen" data-screen="loading"><div class="loading-state" role="status" aria-live="polite">Loading ${escapeHtml(label.toLowerCase())}…</div></div>`; }
    private renderLoadError() { return `<div class="screen" data-screen="error"><section class="empty-state tc-card tc-empty-state"><p class="empty-state__label">Local data is unavailable</p><p>Ayana could not read its trip records in this browser.</p></section></div>`; }
}
const lifecycleSections = () => Application.ROUTE_VOCABULARY.lifecycle.map((id) => ({ id, ...RoutePresentation.trip[id] }));
export class TripWorkspaceScreen {
    declare private readonly trips: Application.TripService;
    declare private readonly readModels: Application.TripReadModelService;
    declare private readonly router: Application.HashRouter;
    declare private readonly management: TripManagementController;
    declare private currentTripId: TripId | null;
    declare private currentWorkspaceRoute: Extract<Application.ResolvedRoute, { kind: "trip" }> | null;
    declare private currentMoneyRoute: Extract<Application.ResolvedRoute, { kind: "trip-money" }> | null;
    declare private workspaceTransitionSequence: number;
    declare private derivedRefreshSequence: number;
    declare private readonly planUI: PlanController;
    declare private readonly travelUI: TravelController;
    declare private readonly returnUI: ReturnController;
    declare private readonly rememberUI: RememberController;
    declare private readonly moneyUI: MoneyController;

    constructor(
        trips: Application.TripService,
        preparation: Application.PreparationService,
        tasks: Application.TaskService,
        packing: Application.PackingService,
        itinerary: Application.ItineraryService,
        goalsHabits: Application.GoalsHabitsService,
        travel: Application.TravelService,
        returns: Application.ReturnService,
        remember: Application.RememberService,
        money: Application.MoneyService,
        readModels: Application.TripReadModelService,
        router: Application.HashRouter,
        management: TripManagementController,
    ) {
        this.trips = trips;
        this.readModels = readModels;
        this.router = router;
        this.management = management;
        this.currentTripId = null;
        this.currentWorkspaceRoute = null;
        this.currentMoneyRoute = null;
        this.workspaceTransitionSequence = 0;
        this.derivedRefreshSequence = 0;
        this.planUI = new PlanController(preparation, tasks, packing, itinerary, goalsHabits);
        this.travelUI = new TravelController(travel, router);
        this.returnUI = new ReturnController(returns, router);
        this.rememberUI = new RememberController(remember);
        this.moneyUI = new MoneyController(money);
        const refreshDerived = async (container: PresentationContainer, tripId: TripId) => this.refreshDerivedWorkspace(container, tripId);
        this.planUI.setTripDataChangedHandler(refreshDerived);
        this.travelUI.setTripDataChangedHandler(refreshDerived);
        this.returnUI.setTripDataChangedHandler(refreshDerived);
        this.rememberUI.setTripDataChangedHandler(refreshDerived);
        this.moneyUI.setTripDataChangedHandler(refreshDerived);
    }
    async mountWorkspace(container: PresentationContainer, route: Extract<Application.ResolvedRoute, { kind: "trip" }>): Promise<void> {
        const existing = container.querySelector('[data-screen="trip"][data-trip-detail]');
        const existingTripId = existing instanceof HTMLElement ? existing.dataset.tripDetail : null;
        if (existingTripId === route.tripId && this.currentWorkspaceRoute?.tripId === route.tripId && this.currentWorkspaceRoute?.lifecycle !== route.lifecycle) {
            await this.transitionWorkspaceLifecycle(container, route);
            return;
        }
        this.currentTripId = route.tripId;
        this.currentWorkspaceRoute = route;
        this.currentMoneyRoute = null;
        this.moneyUI.useTrip(null);
        this.planUI.useTrip(route.lifecycle === "plan" ? route.tripId : null);
        const expectedHash = route.hash;
        container.innerHTML = this.renderLoading("Trip workspace");
        try {
            const trip = await this.trips.get(route.tripId);
            if (window.location.hash !== expectedHash)
                return;
            if (!trip) {
                container.innerHTML = this.renderMissingTrip();
                return;
            }
            this.travelUI.useTrip(route.lifecycle === "travel" ? trip : null);
            this.returnUI.useTrip(route.lifecycle === "return" ? trip : null);
            this.rememberUI.useTrip(route.lifecycle === "remember" ? trip.id : null);
            const { plan, travel, returns, remember, tripStatus, money } = await this.readModels.workspace(trip, route.lifecycle);
            if (window.location.hash !== expectedHash)
                return;
            container.innerHTML = this.renderTripWorkspace(trip, route.lifecycle, plan, travel, returns, remember, tripStatus, money);
            this.bind(container);
            document.title = `${trip.name} · ${this.lifecycleLabel(route.lifecycle)} · Ayana`;
        }
        catch (error: any) {
            console.error("Trip workspace could not be loaded.", error);
            if (window.location.hash === expectedHash)
                container.innerHTML = this.renderLoadError();
        }
    }
    private async transitionWorkspaceLifecycle(container: any, route: any) {
        const transition = ++this.workspaceTransitionSequence;
        const expectedHash = route.hash;
        const screen = container.querySelector('[data-screen="trip"][data-trip-detail]');
        const stage = screen?.querySelector("[data-trip-stage]");
        if (!(screen instanceof HTMLElement) || !(stage instanceof HTMLElement) || screen.dataset.tripDetail !== route.tripId) {
            this.currentWorkspaceRoute = null;
            await this.mountWorkspace(container, route);
            return;
        }
        this.currentWorkspaceRoute = route;
        const scrollX = window.scrollX;
        const scrollY = window.scrollY;
        Accessibility.setBusy(stage, true);
        try {
            const trip = await this.trips.get(route.tripId);
            if (!trip || window.location.hash !== expectedHash || transition !== this.workspaceTransitionSequence)
                return;
            this.currentTripId = route.tripId;
            this.currentMoneyRoute = null;
            this.moneyUI.useTrip(null);
            this.planUI.useTrip(route.lifecycle === "plan" ? route.tripId : null);
            this.travelUI.useTrip(route.lifecycle === "travel" ? trip : null);
            this.returnUI.useTrip(route.lifecycle === "return" ? trip : null);
            this.rememberUI.useTrip(route.lifecycle === "remember" ? trip.id : null);
            const workspace = await this.readModels.workspace(trip, route.lifecycle);
            const content = route.lifecycle === "plan" && workspace.plan
                ? this.planUI.render(workspace.plan, trip.kind)
                : route.lifecycle === "travel" && workspace.travel
                    ? this.travelUI.render(workspace.travel)
                    : route.lifecycle === "return" && workspace.returns
                        ? this.returnUI.render(workspace.returns)
                        : route.lifecycle === "remember" && workspace.remember
                            ? this.rememberUI.render(workspace.remember)
                            : this.renderLifecycleSection(lifecycleSections().find((item) => item.id === route.lifecycle) ?? lifecycleSections()[0]!);
            if (window.location.hash !== expectedHash || transition !== this.workspaceTransitionSequence)
                return;
            const section = lifecycleSections().find((item) => item.id === route.lifecycle) ?? lifecycleSections()[0]!;
            screen.dataset.tripLifecycle = route.lifecycle;
            const journeyContext = screen.querySelector(".journey-frame__label small");
            if (journeyContext)
                journeyContext.textContent = section.eyebrow;
            screen.querySelectorAll("[data-lifecycle-link]").forEach((link: any) => {
                const active = link.dataset.lifecycleLink === route.lifecycle;
                link.classList.toggle("is-active", active);
                if (active)
                    link.setAttribute("aria-current", "page");
                else
                    link.removeAttribute("aria-current");
            });
            stage.innerHTML = content;
            this.replaceDerivedWorkspace(screen, trip, workspace.tripStatus, workspace.money);
            Accessibility.setBusy(stage, false);
            stage.classList.remove("is-journey-entering");
            this.currentWorkspaceRoute = route;
            document.title = `${trip.name} · ${this.lifecycleLabel(route.lifecycle)} · Ayana`;
            requestAnimationFrame(() => {
                if (window.location.hash !== expectedHash || transition !== this.workspaceTransitionSequence)
                    return;
                stage.classList.add("is-journey-entering");
                window.scrollTo({ left: scrollX, top: scrollY, behavior: "instant" });
                window.setTimeout(() => stage.classList.remove("is-journey-entering"), 220);
            });
        }
        catch (error: any) {
            Accessibility.setBusy(stage, false);
            console.error("Trip lifecycle transition failed.", error);
            if (window.location.hash === expectedHash && transition === this.workspaceTransitionSequence) {
                this.currentWorkspaceRoute = null;
                await this.mountWorkspace(container, route);
                requestAnimationFrame(() => window.scrollTo({ left: scrollX, top: scrollY, behavior: "instant" }));
            }
        }
    }
    private async refreshDerivedWorkspace(container: any, tripId: any) {
        if (this.currentTripId !== tripId)
            return;
        const screen = container.querySelector("[data-trip-detail]");
        if (!(screen instanceof HTMLElement) || screen.dataset.tripDetail !== tripId)
            return;
        const sequence = ++this.derivedRefreshSequence;
        const trip = await this.trips.get(tripId);
        if (!trip || sequence !== this.derivedRefreshSequence || this.currentTripId !== tripId || !screen.isConnected)
            return;
        const { tripStatus, money } = await this.readModels.moneyWorkspace(trip);
        if (sequence !== this.derivedRefreshSequence || this.currentTripId !== tripId || !screen.isConnected)
            return;
        this.replaceDerivedWorkspace(screen, trip, tripStatus, money);
    }
    private replaceDerivedWorkspace(screen: any, trip: any, tripStatus: any, money: any) {
        const currentHeader = screen.querySelector("[data-trip-summary-header]");
        const currentInstruments = screen.querySelector("[data-trip-instruments]");
        if (currentHeader) {
            const wrapper = document.createElement("div");
            wrapper.innerHTML = this.renderTripHeader(trip, tripStatus);
            const next = wrapper.firstElementChild;
            if (next) currentHeader.replaceWith(next);
        }
        if (currentInstruments) {
            const wrapper = document.createElement("div");
            wrapper.innerHTML = this.renderTripInstruments(trip, tripStatus, money, Boolean(this.currentMoneyRoute));
            const next = wrapper.firstElementChild;
            if (next) currentInstruments.replaceWith(next);
        }
    }
    async mountMoney(container: PresentationContainer, route: Extract<Application.ResolvedRoute, { kind: "trip-money" }>): Promise<void> {
        this.currentTripId = route.tripId;
        this.currentWorkspaceRoute = null;
        this.currentMoneyRoute = route;
        this.planUI.useTrip(null);
        this.travelUI.useTrip(null);
        this.returnUI.useTrip(null);
        this.rememberUI.useTrip(null);
        this.moneyUI.useTrip(route.tripId);
        const expectedHash = route.hash;
        container.innerHTML = this.renderLoading("Money");
        try {
            const trip = await this.trips.get(route.tripId);
            if (!trip) {
                if (window.location.hash === expectedHash)
                    container.innerHTML = this.renderMissingTrip();
                return;
            }
            this.moneyUI.useTrip(trip.id, trip.timeZone ?? Application.Temporal.systemTimeZone());
            const { money, tripStatus } = await this.readModels.moneyWorkspace(trip);
            if (window.location.hash !== expectedHash)
                return;
            container.innerHTML = this.renderMoneyWorkspace(trip, money, tripStatus);
            this.bind(container);
            document.title = `${trip.name} · ${RoutePresentation.trip.money.label} · Ayana`;
        }
        catch (error: any) {
            console.error("Money workspace could not be loaded.", error);
            if (window.location.hash === expectedHash)
                container.innerHTML = this.renderLoadError();
        }
    }
    private bind(container: any) {
        container.onclick = (event: any) => {
            const target = event.target;
            if (!(target instanceof Element)) return;
            if (this.planUI.handleClick(container, target)) return;
            if (this.travelUI.handleClick(container, target)) return;
            if (this.returnUI.handleClick(container, target)) return;
            if (this.rememberUI.handleClick(container, target)) return;
            if (this.moneyUI.handleClick(container, target)) return;
            this.management.handleClick(container, target, { onSaved: async (saved: any) => this.remountAfterSave(container, saved), onDeleted: async () => { window.location.hash = this.router.routeFor("trips").hash; } });
        };
        container.oninput = (event: any) => {
            const target = event.target;
            if (!(target instanceof Element)) return;
            this.rememberUI.handleInput?.(container, target);
        };
        container.onchange = (event: any) => {
            const target = event.target;
            if (!(target instanceof HTMLInputElement)) return;
            if (this.planUI.handleChange(container, target)) return;
            if (this.travelUI.handleChange(container, target)) return;
            if (this.returnUI.handleChange(container, target)) return;
            this.management.handleChange(container, target);
        };
        container.onsubmit = (event: any) => {
            const form = event.target;
            if (!(form instanceof HTMLFormElement)) return;
            if (this.planUI.handleSubmit(container, form)) { event.preventDefault(); return; }
            if (this.rememberUI.handleSubmit(container, form)) { event.preventDefault(); return; }
            if (this.moneyUI.handleSubmit(container, form)) { event.preventDefault(); return; }
            if (this.management.handleSubmit(container, form, async (saved: any) => this.remountAfterSave(container, saved))) event.preventDefault();
        };
    }
    private async remountAfterSave(container: any, saved: any) {
        if (this.currentWorkspaceRoute) {
            const route: any = { ...this.currentWorkspaceRoute, tripId: saved.id, hash: window.location.hash };
            await this.mountWorkspace(container, route);
        }
        else if (this.currentMoneyRoute) {
            const route: any = { ...this.currentMoneyRoute, tripId: saved.id, hash: this.router.tripMoneyHash(saved.id) };
            await this.mountMoney(container, route);
        }
    }
    private renderTripWorkspace(trip: any, lifecycle: any, plan: any, travel: any, returns: any, remember: any, tripStatus: any, money: any) {
        const id = escapeHtml(trip.id);
        const section = lifecycleSections().find((item) => item.id === lifecycle) ?? lifecycleSections()[0]!;
        return `
<div class="screen trip-detail trip-workspace" data-screen="trip" data-trip-detail="${id}" data-trip-lifecycle="${lifecycle}" data-trip-kind="${trip.kind}">
  <a class="back-link" href="${this.router.routeFor("trips").hash}">← Trips</a>
${this.renderTripHeader(trip, tripStatus)}
${this.renderTripInstruments(trip, tripStatus, money, false)}

  <div class="journey-frame">
    <div class="journey-frame__label"><span>Journey</span><small>${escapeHtml(section.eyebrow)}</small></div>
    <nav class="workspace-nav tc-tabs" aria-label="Trip lifecycle navigation">
      ${lifecycleSections().map((item) => this.renderLifecycleLink(trip.id, item.id, item.label, lifecycle)).join("")}
    </nav>
  </div>

  <main class="trip-stage" data-trip-stage>
  ${section.id === "plan" && plan
            ? this.planUI.render(plan, trip.kind)
            : section.id === "travel" && travel
                ? this.travelUI.render(travel)
                : section.id === "return" && returns
                    ? this.returnUI.render(returns)
                    : section.id === "remember" && remember
                        ? this.rememberUI.render(remember)
                        : this.renderLifecycleSection(section)}
  </main>
  ${this.management.renderDialogs()}
</div>`;
    }
    private renderMoneyWorkspace(trip: any, money: any, tripStatus: any) {
        const id = escapeHtml(trip.id);
        return `<div class="screen trip-detail trip-workspace trip-money-screen" data-screen="trip-money" data-trip-detail="${id}" data-trip-kind="${trip.kind}">
<a class="back-link" href="${this.router.tripWorkspaceHash(trip.id, "travel")}">← Trip</a>
${this.renderTripHeader(trip, tripStatus)}
${this.renderTripInstruments(trip, tripStatus, money, true)}
<div class="journey-frame journey-frame--quiet">
  <div class="journey-frame__label"><span>Journey</span><small>Move through the trip</small></div>
  <nav class="workspace-nav tc-tabs" aria-label="Trip lifecycle navigation">${lifecycleSections().map((item: any) => this.renderLifecycleLink(trip.id, item.id, item.label, null)).join("")}</nav>
</div>
<main class="trip-stage trip-stage--money">${this.moneyUI.render(money, trip.timeZone)}</main>
${this.management.renderDialogs()}
      </div>`;
    }
    private renderTripHeader(trip: any, tripStatus: any) {
        const id = escapeHtml(trip.id);
        return `
<header class="trip-detail__header trip-workspace__header" data-trip-summary-header>
  <div class="trip-detail__title-group">
    <div class="trip-detail__meta">
      <span>${Format.tripStatus(this.trips.classify(trip))}</span>
      <span>${Format.tripKind(trip.kind)}</span>
      ${tripStatus ? `<span>${escapeHtml(Format.derivedTripStatus(tripStatus.status))} · ${escapeHtml(Format.tripStatusPhase(tripStatus.phase))}</span>` : ""}
    </div>
    <h1 data-trip-title>${escapeHtml(trip.name)}</h1>
    <p>${Format.dateRange(trip.startDate, trip.endDate)}</p>
  </div>
  <details class="trip-manage">
    <summary class="trip-manage__trigger" aria-label="Trip options">•••</summary>
    <div class="trip-manage__menu tc-panel">
      <p>Trip settings</p>
      <button class="trip-manage__action" type="button" data-trip-action="edit" data-trip-id="${id}">Edit trip</button>
      <button class="trip-manage__action trip-manage__action--danger" type="button" data-trip-action="delete" data-trip-id="${id}">Delete trip</button>
    </div>
  </details>
</header>`;
    }
    private renderTripInstruments(trip: any, tripStatus: any, money: any, moneySelected: any = false) {
        const currency = money.settings.currency;
        const remaining = money.summary.remaining;
        const moneyValue = remaining === undefined
            ? Format.currency(money.summary.actual, currency)
            : this.formatSignedTripMoney(remaining, currency);
        const moneyCaption = remaining === undefined
            ? `${money.expenses.length} ${money.expenses.length === 1 ? "expense" : "expenses"} recorded`
            : remaining < 0 ? "over budget" : "remaining";
        return `<section class="trip-instruments" aria-label="Trip instruments" data-trip-instruments>
  ${this.renderStatusInstrument(tripStatus)}
  <a class="trip-instrument trip-instrument--money${moneySelected ? " is-active" : ""}" href="${this.router.tripMoneyHash(trip.id)}"${moneySelected ? ' aria-current="page"' : ""}>
    <span class="trip-instrument__eyebrow">Money</span>
    <strong>${escapeHtml(moneyValue)}</strong>
    <small>${escapeHtml(moneyCaption)} · ${escapeHtml(Format.currency(money.summary.spentToday, currency))} today</small>
    <span class="trip-instrument__open">${moneySelected ? "Financial workspace" : "Open financial workspace"} →</span>
  </a>
</section>`;
    }
    private renderStatusInstrument(tripStatus: any) {
        const statusLabel = tripStatus ? Format.derivedTripStatus(tripStatus.status) : "—";
        const phaseLabel = tripStatus ? Format.tripStatusPhase(tripStatus.phase) : "Trip status";
        const detail = tripStatus ? (tripStatus.issues.length ? `${tripStatus.issues.length} ${tripStatus.issues.length === 1 ? "signal" : "signals"}` : "No current blockers") : "Derived from trip records";
        return `<div class="trip-instrument trip-instrument--status"><span class="trip-instrument__eyebrow">Trip status</span><strong>${escapeHtml(statusLabel)}</strong><small>${escapeHtml(phaseLabel)} · ${escapeHtml(detail)}</small></div>`;
    }
    private formatSignedTripMoney(amount: any, currency: any) {
        const value = Format.currency(Math.abs(amount), currency);
        return amount < 0 ? `−${value}` : value;
    }
    private renderLifecycleLink(tripId: any, target: any, label: any, active: any) {
        const selected = target === active;
        return `<a class="workspace-nav__item tc-tab${selected ? " is-active" : ""}" href="${this.router.tripWorkspaceHash(tripId, target)}" data-lifecycle-link="${target}"${selected ? ' aria-current="page"' : ""}>${label}</a>`;
    }
    private renderLifecycleSection(section: any) {
        return `
<section class="workspace-stage tc-card" aria-labelledby="workspace-stage-title" data-workspace-stage="${section.id}">
  <div class="workspace-stage__copy">
    <p class="kicker">${escapeHtml(section.eyebrow)}</p>
    <h2 id="workspace-stage-title">${escapeHtml(section.title)}</h2>
    <p>${escapeHtml(section.description)}</p>
  </div>
  <div class="workspace-stage__modules" aria-label="Planned ${escapeHtml(section.label)} areas">
    ${section.modules.map((module: any) => `<span class="workspace-module">${escapeHtml(module)}</span>`).join("")}
  </div>
</section>`;
    }
    private renderLoading(label: any) {
        return `<div class="screen" data-screen="loading"><div class="loading-state" role="status" aria-live="polite">Loading ${escapeHtml(label.toLowerCase())}…</div></div>`;
    }
    private renderLoadError() {
        return `<div class="screen" data-screen="error"><section class="empty-state tc-card tc-empty-state"><p class="empty-state__label">Local data is unavailable</p><p>Ayana could not read its trip records in this browser.</p></section></div>`;
    }
    private renderMissingTrip() {
        return `<div class="screen" data-screen="trip-missing"><a class="back-link" href="${this.router.routeFor("trips").hash}">← Trips</a><section class="empty-state tc-card tc-empty-state"><p class="empty-state__label">Trip not found</p><p>This trip may have been removed from local storage.</p></section></div>`;
    }
    private lifecycleLabel(lifecycle: any) {
        return lifecycleSections().find((item: any) => item.id === lifecycle)?.label ?? "Trip";
    }
}



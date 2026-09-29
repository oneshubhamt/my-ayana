import type { Trip, TripId } from "../domain";
import type { PresentationContainer } from "./contracts";
import * as Application from "../application";
import type { Trip, TripId } from "../domain";
import type { PresentationContainer, TripDataChangedHandler } from "./contracts";
import { Format } from "./format";
import { escapeHtml } from "./primitives";

export class ReturnController {
    declare private readonly service: Application.ReturnService;
    declare private readonly router: Application.HashRouter;
    declare private trip: Trip | null;
    declare private tripDataChanged: ((container: PresentationContainer, tripId: TripId) => void | Promise<void>) | null;
    constructor(service: Application.ReturnService, router: Application.HashRouter) {
        this.service = service;
        this.router = router;
        this.trip = null;
        this.tripDataChanged = null;
    }
    useTrip(trip: Trip | null): void {
        this.trip = trip;
    }
    setTripDataChangedHandler(handler: TripDataChangedHandler | null): void {
        this.tripDataChanged = handler;
    }
    async notifyTripDataChanged(container: any, tripId: any) {
        if (!tripId || !this.tripDataChanged)
            return;
        try { await this.tripDataChanged(container, tripId); }
        catch (error) { console.error("Trip derived summary refresh failed.", error); }
    }
    render(catalog: Application.ReturnCatalog): string {
        const { summary } = catalog;
        const contextLabel = this.contextLabel(catalog);
        const homeValue = summary.trackedItems ? `${summary.home}/${summary.trackedItems}` : "—";
        const homeLabel = summary.trackedItems ? `${summary.reconciliationPercent}% reconciled` : "nothing carried yet";
        return `
<div class="return-workspace" data-workspace-stage="return" data-return-region>
  <section class="return-intro" aria-labelledby="workspace-stage-title">
    <div>
      <p class="kicker">Before coming home</p>
      <h2 id="workspace-stage-title">Close the journey deliberately</h2>
      <p>Re-pack what came with you, finish unresolved obligations, follow the departure-day plan, and confirm belongings home. Everything here operates on the original Plan records.</p>
    </div>
    <span class="tc-chip${summary.clear ? " tc-chip--accent" : ""}">${escapeHtml(contextLabel)}</span>
  </section>

  ${this.renderNotice(catalog)}

  <section class="return-pulse tc-card" aria-label="Return summary">
    <div class="return-metric tc-metric return-metric--attention"><span>To pack</span><strong>${summary.toPack}</strong><small>currently with you</small></div>
    <div class="return-metric tc-metric"><span>Return packed</span><strong>${summary.returnPacked}</strong><small>ready for the journey home</small></div>
    <div class="return-metric tc-metric"><span>Home</span><strong>${escapeHtml(homeValue)}</strong><small>${escapeHtml(homeLabel)}</small></div>
    <div class="return-metric tc-metric"><span>Obligations</span><strong>${summary.obligations}</strong><small>${summary.needsStatus ? `${summary.needsStatus} item ${summary.needsStatus === 1 ? "state" : "states"} also need attention` : "tasks & payments"}</small></div>
  </section>

  <div class="return-grid">
    ${this.renderReturnPacking(catalog)}
    ${this.renderDeparture(catalog)}
    ${this.renderObligations(catalog)}
    ${this.renderReconciliation(catalog)}
  </div>
</div>`;
    }
    handleClick(container: PresentationContainer, target: Element): boolean {
        const itemButton = target.closest("[data-return-item-action]");
        if (itemButton) {
            const id = itemButton.dataset.tripItemId;
            if (itemButton.dataset.returnItemAction === "advance" && id)
                void this.advanceItem(container, id, itemButton);
            return true;
        }
        return false;
    }
    handleChange(container: PresentationContainer, target: HTMLInputElement): boolean {
        if (target.matches("[data-return-task-toggle]")) {
            const id = target.dataset.taskId;
            if (id) void this.setTask(container, id, target.checked, target);
            return true;
        }
        return false;
    }
    private renderNotice(catalog: any) {
        const { context, summary } = catalog;
        if (summary.clear) {
            return `<aside class="return-notice return-notice--clear" role="status"><strong>Return is clear.</strong><span>No carried item or unfinished obligation currently needs action.</span></aside>`;
        }
        if (context.status === "upcoming") {
            return `<aside class="return-notice" role="note"><strong>This trip has not started yet.</strong><span>Return is previewing the eventual close-out state from the records already in Plan.</span></aside>`;
        }
        if (context.dayOffset > 0) {
            return `<aside class="return-notice" role="note"><strong>${context.dayOffset} ${context.dayOffset === 1 ? "day" : "days"} until planned return.</strong><span>You can reconcile items gradually; nothing here is stored twice.</span></aside>`;
        }
        if (context.dayOffset === 0) {
            return `<aside class="return-notice" role="note"><strong>Planned return day.</strong><span>Prioritise return packing, departure events and anything still unresolved.</span></aside>`;
        }
        const elapsed = Math.abs(context.dayOffset);
        return `<aside class="return-notice" role="note"><strong>Trip ended ${elapsed} ${elapsed === 1 ? "day" : "days"} ago.</strong><span>The workspace remains available until your belongings and obligations are reconciled.</span></aside>`;
    }
    private renderReturnPacking(catalog: any) {
        const total = catalog.needsReturnPacking.length + catalog.returnPacked.length;
        return `
<section class="return-panel return-packing tc-card" aria-labelledby="return-packing-title">
  <header class="return-panel__header">
    <div><p class="kicker">Return packing</p><h3 id="return-packing-title">Bring it home</h3><p>${total ? `${total} ${total === 1 ? "item" : "items"} in the return flow` : "Nothing waiting for return packing"}</p></div>
    <a class="return-panel__link" href="${this.router.tripWorkspaceHash(catalog.trip.id, "plan")}">Open Packing</a>
  </header>
  ${catalog.needsReturnPacking.length ? this.renderItemGroup("Needs return packing", catalog.needsReturnPacking, "Return pack") : ""}
  ${catalog.returnPacked.length ? this.renderItemGroup("Packed for return", catalog.returnPacked, "Mark home") : ""}
  ${total === 0 ? `<div class="return-empty"><p>Return packing is clear.</p><span>Items move here automatically when Packing says they are With me or Return packed.</span></div>` : ""}
</section>`;
    }
    private renderItemGroup(label: any, entries: any, action: any) {
        return `
<div class="return-item-group">
  <p class="return-subhead">${escapeHtml(label)}</p>
  ${entries.map((entry: any) => this.renderItemAction(entry, action)).join("")}
</div>`;
    }
    private renderItemAction(entry: any, action: any) {
        const meta = [entry.tripItem.quantity > 1 ? `Qty ${entry.tripItem.quantity}` : "", entry.tripItem.bag ?? "", entry.tripItem.location ?? ""].filter(Boolean).join(" · ");
        return `
<div class="return-item-row">
  <div><strong>${escapeHtml(entry.item.name)}</strong>${meta ? `<small>${escapeHtml(meta)}</small>` : ""}</div>
  <button class="tc-button" type="button" data-return-item-action="advance" data-trip-item-id="${escapeHtml(entry.tripItem.id)}">${escapeHtml(action)}</button>
</div>`;
    }
    private renderDeparture(catalog: any) {
        return `
<section class="return-panel return-departure tc-card" aria-labelledby="return-departure-title">
  <header class="return-panel__header">
    <div><p class="kicker">Departure workflow</p><h3 id="return-departure-title">Departure day</h3><p>${escapeHtml(Format.weekdayDate(catalog.trip.endDate))}</p></div>
    <a class="return-panel__link" href="${this.router.tripWorkspaceHash(catalog.trip.id, "plan")}">Edit itinerary</a>
  </header>
  ${catalog.departureEvents.length ? `
    <div class="return-event-list" role="list">
      ${catalog.departureEvents.map((entry: any) => this.renderDepartureEvent(entry)).join("")}
    </div>` : `<div class="return-empty"><p>No departure-day events.</p><span>Add transport, checkout or another timed event in Itinerary if it matters to the return.</span></div>`}
</section>`;
    }
    private renderDepartureEvent(entry: any) {
        const meta = [entry.event.location, entry.people.map((person: any) => person.name).join(", ")].filter(Boolean);
        return `
<article class="return-event${entry.event.completed ? " is-complete" : ""}" role="listitem">
  <time datetime="${escapeHtml(entry.event.startsAt)}">${escapeHtml(Format.time(entry.event.startsAt, false, entry.timeZone))}</time>
  <div><strong>${escapeHtml(entry.event.title)}</strong>${meta.length ? `<small>${meta.map(escapeHtml).join(" · ")}</small>` : ""}</div>
</article>`;
    }
    private renderObligations(catalog: any) {
        const total = catalog.tasksOutstanding.length + catalog.outstandingPayables.length;
        const completedTotal = catalog.tasksCompleted.length;
        const currency = catalog.money.settings.currency;
        return `<section class="return-panel return-obligations tc-card" aria-labelledby="return-obligations-title"><header class="return-panel__header"><div><p class="kicker">Unfinished obligations</p><h3 id="return-obligations-title">Finish what remains</h3><p>${total ? `${catalog.tasksOutstanding.length} ${catalog.tasksOutstanding.length === 1 ? "task" : "tasks"} · ${catalog.outstandingPayables.length} ${catalog.outstandingPayables.length === 1 ? "payment" : "payments"}` : "Nothing outstanding"}</p></div><a class="return-panel__link" href="${catalog.outstandingPayables.length ? this.router.tripMoneyHash(catalog.trip.id) : this.router.tripWorkspaceHash(catalog.trip.id, "plan")}">${catalog.outstandingPayables.length ? "Open Money" : "Open Plan"}</a></header>${total ? `<div class="return-check-list">${catalog.tasksOutstanding.map((task: any) => this.renderTaskCheck(task.id, task.title, false)).join("")}${catalog.outstandingPayables.map((entry: any) => this.renderPayable(entry, currency)).join("")}</div>` : `<div class="return-empty"><p>Nothing unfinished.</p></div>`}${completedTotal ? `<details class="completed-records"><summary>Completed tasks · ${completedTotal}</summary><div class="return-check-list completed-records__list">${catalog.tasksCompleted.map((task: any) => this.renderTaskCheck(task.id, task.title, true)).join("")}</div></details>` : ""}</section>`;
    }
    private renderTaskCheck(id: any, title: any, completed: any = false) {
        return `<label class="return-check-row${completed ? " is-complete" : ""}"><input type="checkbox" data-return-task-toggle data-task-id="${escapeHtml(id)}"${completed ? " checked" : ""} aria-label="${completed ? "Undo" : "Complete"} ${escapeHtml(title)}"/><span class="return-check-row__box" aria-hidden="true"></span><span class="return-check-row__body"><strong>${escapeHtml(title)}</strong><small>Task${completed ? " · Completed" : ""}</small></span></label>`;
    }
    private renderPayable(entry: any, currency: any) {
        const payable = entry.payable;
        const meta = [payable.amount !== undefined ? Format.currency(payable.amount, currency) : "", payable.dueDate ? `Due ${Format.date(payable.dueDate, false)}` : "No due date"].filter(Boolean).join(" · ");
        return `<div class="return-check-row"><span class="return-check-row__box" aria-hidden="true"></span><span class="return-check-row__body"><strong>${escapeHtml(payable.title)}</strong><small>Payment · ${escapeHtml(meta)}</small></span></div>`;
    }
    private renderReconciliation(catalog: any) {
        const tracked = catalog.summary.trackedItems;
        return `
<section class="return-panel return-reconciliation tc-card" aria-labelledby="return-reconciliation-title">
  <header class="return-panel__header">
    <div><p class="kicker">Item reconciliation</p><h3 id="return-reconciliation-title">Account for belongings</h3><p>${tracked ? `${catalog.summary.home} of ${tracked} tracked items home` : "No carried items to reconcile yet"}</p></div>
    <span class="tc-chip${tracked > 0 && catalog.summary.reconciliationPercent === 100 ? " tc-chip--accent" : ""}">${tracked ? `${catalog.summary.reconciliationPercent}%` : "Clear"}</span>
  </header>
  ${catalog.needsStatus.length ? this.renderItemGroup("Needs status update", catalog.needsStatus, "Confirm with me") : ""}
  ${catalog.home.length ? `
    <div class="return-item-group">
      <p class="return-subhead">Home</p>
      ${catalog.home.map((entry: any) => `<div class="return-item-row return-item-row--static"><div><strong>${escapeHtml(entry.item.name)}</strong><small>${entry.tripItem.acquiredDuringTrip ? "Acquired on trip · home" : "Reconciled home"}</small></div><span class="tc-chip tc-chip--accent">Home</span></div>`).join("")}
    </div>` : ""}
  ${catalog.notCarried.length ? `
    <div class="return-item-group return-item-group--muted">
      <p class="return-subhead">Not currently carried</p>
      ${catalog.notCarried.map((entry: any) => `<div class="return-item-row return-item-row--static"><div><strong>${escapeHtml(entry.item.name)}</strong><small>${entry.tripItem.state === "need" ? "Not packed" : "Ready, but not recorded as packed"}</small></div><span class="tc-chip">${entry.tripItem.state === "need" ? "Need" : "Ready"}</span></div>`).join("")}
    </div>` : ""}
  ${tracked === 0 && catalog.notCarried.length === 0 ? `<div class="return-empty"><p>No packing records yet.</p><span>Add items in Plan → Packing; Return will reconcile the same TripItem records.</span></div>` : ""}
</section>`;
    }
    private async setTask(container: any, id: any, completed: any, input: any) {
        input.disabled = true;
        try { await this.service.setTaskCompleted(id, completed); await this.refresh(container); }
        catch (error) { console.error("Return task update failed.", error); input.checked = !completed; input.disabled = false; }
    }
    private async advanceItem(container: any, id: any, button: any) {
        if (button.disabled)
            return;
        button.disabled = true;
        try {
            await this.service.advanceItem(id);
            await this.refresh(container);
        }
        catch (error) {
            console.error("Return item update failed.", error);
            button.disabled = false;
        }
    }
    private async refresh(container: any) {
        const trip = this.trip;
        const region = container.querySelector("[data-return-region]");
        if (!trip || !region)
            return;
        const catalog = await this.service.catalog(trip);
        region.outerHTML = this.render(catalog);
        await this.notifyTripDataChanged(container, trip.id);
    }
    private contextLabel(catalog: any) {
        if (catalog.summary.clear)
            return "Return clear";
        if (catalog.context.status === "upcoming")
            return `Ends ${Format.date(catalog.trip.endDate, false)}`;
        if (catalog.context.dayOffset > 0)
            return `${catalog.context.dayOffset}d to return`;
        if (catalog.context.dayOffset === 0)
            return "Return day";
        return `Ended ${Format.date(catalog.trip.endDate, false)}`;
    }
}

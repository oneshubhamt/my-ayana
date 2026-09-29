import * as Application from "../application";
import type { TripId, TripKind } from "../domain";
import type { TripDataChangedHandler } from "./contracts";
import { GoalsHabitsController } from "./goals-habits";
import { tripPresentationEmphasis } from "./emphasis";
import { ItineraryController } from "./itinerary";
import { PackingController } from "./packing";
import { PreparationController } from "./preparation";
import { escapeHtml } from "./primitives";
import { TaskController } from "./tasks";

export class PlanController {
    declare readonly preparationUI: PreparationController;
    declare readonly tasksUI: TaskController;
    declare readonly packingUI: PackingController;
    declare readonly itineraryUI: ItineraryController;
    declare readonly goalsHabitsUI: GoalsHabitsController;
    constructor(
        preparation: Application.PreparationService,
        tasks: Application.TaskService,
        packing: Application.PackingService,
        itinerary: Application.ItineraryService,
        goalsHabits: Application.GoalsHabitsService,
    ) {
        this.preparationUI = new PreparationController(preparation);
        this.tasksUI = new TaskController(tasks);
        this.packingUI = new PackingController(packing);
        this.itineraryUI = new ItineraryController(itinerary);
        this.goalsHabitsUI = new GoalsHabitsController(goalsHabits);
    }
    useTrip(tripId: TripId | null): void {
        this.preparationUI.useTrip(tripId);
        this.tasksUI.useTrip(tripId);
        this.packingUI.useTrip(tripId);
        this.itineraryUI.useTrip(tripId);
        this.goalsHabitsUI.useTrip(tripId);
    }
    setTripDataChangedHandler(handler: TripDataChangedHandler | null): void {
        this.preparationUI.setTripDataChangedHandler(handler);
        this.tasksUI.setTripDataChangedHandler(handler);
        this.packingUI.setTripDataChangedHandler(handler);
        this.itineraryUI.setTripDataChangedHandler(handler);
        this.goalsHabitsUI.setTripDataChangedHandler(handler);
    }
    render(catalog: Application.PlanReadModel, kind: TripKind): string {
        const emphasis = tripPresentationEmphasis(kind);
        const modules: Readonly<Record<string, string>> = {
            preparation: `<div data-plan-module="preparation" data-preparation-region>${this.preparationUI.render(catalog.preparation)}</div>`,
            tasks: `<div data-plan-module="tasks" data-task-region>${this.tasksUI.render(catalog.tasks)}</div>`,
            packing: `<div data-plan-module="packing" data-packing-region>${this.packingUI.render(catalog.packing)}</div>`,
            itinerary: `<div data-plan-module="itinerary" data-itinerary-region>${this.itineraryUI.render(catalog.itinerary)}</div>`,
            "goals-habits": `<div data-plan-module="goals-habits" data-goals-habits-region>${this.goalsHabitsUI.render(catalog.goalsHabits)}</div>`
        };
        return `
<div class="plan-workspace plan-workspace--${kind}" data-workspace-stage="plan" data-trip-emphasis="${kind}">
  <section class="plan-intro" aria-labelledby="workspace-stage-title">
    <p class="kicker">${escapeHtml(emphasis.plan.eyebrow)}</p>
    <h2 id="workspace-stage-title">${escapeHtml(emphasis.plan.title)}</h2>
    <p>${escapeHtml(emphasis.plan.description)}</p>
  </section>

  ${emphasis.plan.moduleOrder.map((module: any) => modules[module]).join("")}
</div>`;
    }
    handleClick(container: HTMLElement, target: Element): boolean {
        return this.preparationUI.handleClick(container, target)
            || this.tasksUI.handleClick(container, target)
            || this.packingUI.handleClick(container, target)
            || this.itineraryUI.handleClick(container, target)
            || this.goalsHabitsUI.handleClick(container, target);
    }
    handleChange(container: HTMLElement, target: Element): boolean {
        if (target instanceof HTMLInputElement && this.preparationUI.handleChange(container, target)) return true;
        if (target instanceof HTMLInputElement && this.tasksUI.handleChange(container, target)) return true;
        if (this.packingUI.handleChange(container, target))
            return true;
        if (target instanceof HTMLInputElement && this.itineraryUI.handleChange(container, target))
            return true;
        return this.goalsHabitsUI.handleChange(container, target);
    }
    handleSubmit(container: HTMLElement, form: HTMLFormElement): boolean {
        return this.preparationUI.handleSubmit(container, form)
            || this.tasksUI.handleSubmit(container, form)
            || this.packingUI.handleSubmit(container, form)
            || this.itineraryUI.handleSubmit(container, form)
            || this.goalsHabitsUI.handleSubmit(container, form);
    }
}

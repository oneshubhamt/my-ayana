import type { InboxRepository } from "../../data";
import type { InboxItem, InboxItemId, Trip } from "../../domain";
import { Records } from "../foundation";
import type { DocumentService } from "./resources";
import type { ItineraryService } from "./itinerary";
import type { InboxCatalog, InboxDestination, InboxOrganizeInput } from "./models";
import type { MoneyService } from "./money";
import type { PackingService } from "./packing";
import type { RememberService } from "./remember";
import type { TripService } from "./trips";
import type { GoalsHabitsService, PreparationService, TaskService } from "./work-items";

export class InboxValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "InboxValidationError";
    }
}

interface InboxDestinationServices {
    readonly preparation: PreparationService;
    readonly tasks: TaskService;
    readonly packing: PackingService;
    readonly itinerary: ItineraryService;
    readonly goalsHabits: GoalsHabitsService;
    readonly remember: RememberService;
    readonly money: MoneyService;
    readonly documents: DocumentService;
}

interface InboxDestinationHandler {
    readonly label: string;
    readonly tripRequired: boolean;
    readonly move: (item: InboxItem, input: InboxOrganizeInput, trip: Trip | undefined) => Promise<unknown>;
}

function requireTrip(trip: Trip | undefined): Trip {
    if (!trip)
        throw new InboxValidationError("Choose a trip for this destination.");
    return trip;
}

export class InboxDestinationHandlers {
    private readonly handlers: Map<InboxDestination, InboxDestinationHandler>;

    constructor(services: InboxDestinationServices) {
        const tripHandler = (label: string, move: (item: InboxItem, input: InboxOrganizeInput, trip: Trip) => Promise<unknown>): InboxDestinationHandler => ({
            label,
            tripRequired: true,
            move: (item, input, trip) => move(item, input, requireTrip(trip)),
        });
        this.handlers = new Map<InboxDestination, InboxDestinationHandler>([
            ["preparation", tripHandler("Preparation", (item, _input, trip) => services.preparation.create(trip.id, { title: item.content }))],
            ["task", tripHandler("Task", (item, _input, trip) => services.tasks.create(trip.id, { title: item.content }))],
            ["packing", tripHandler("Packing", (item, _input, trip) => services.packing.add(trip.id, { name: item.content, quantity: 1, acquiredDuringTrip: false }))],
            ["itinerary", tripHandler("Itinerary", async (item, input, trip) => {
                if (!input.startsAtLocal?.trim())
                    throw new InboxValidationError("Add when this event happens.");
                return services.itinerary.create(trip.id, { title: item.content, startsAtLocal: input.startsAtLocal });
            })],
            ["goal", tripHandler("Goal", (item, _input, trip) => services.goalsHabits.createGoal(trip.id, { title: item.content }))],
            ["habit", tripHandler("Habit", (item, input, trip) => services.goalsHabits.createHabit(trip.id, { title: item.content, cadence: input.cadence ?? "flexible" }))],
            ["note", tripHandler("Remember · Note", (item, _input, trip) => services.remember.createJournalEntry(trip.id, { type: "note", content: item.content }))],
            ["person", tripHandler("Remember · Person", (item, _input, trip) => services.remember.createEncounter(trip.id, { name: item.content }))],
            ["place", tripHandler("Remember · Place", (item, _input, trip) => services.remember.createPlaceVisit(trip.id, { name: item.content }))],
            ["expense", tripHandler("Money · Expense", async (item, input, trip) => {
                if (input.amount === undefined)
                    throw new InboxValidationError("Add the expense amount.");
                return services.money.createExpense(trip.id, {
                    amount: input.amount,
                    ...(input.categoryName?.trim() ? { categoryName: input.categoryName } : {}),
                    note: item.content,
                });
            })],
            ["document", {
                label: "Document",
                tripRequired: false,
                move: (item, input) => services.documents.create({
                    title: item.content,
                    kind: input.documentKind ?? "other",
                    reusable: input.documentScope !== "trip",
                    ...(input.documentScope === "trip" && input.tripId ? { tripId: input.tripId } : {}),
                    ...(input.documentReference?.trim() ? { referenceNumber: input.documentReference } : {}),
                    ...(input.documentUrl?.trim() ? { externalUrl: input.documentUrl } : {}),
                    ...(input.documentNotes?.trim() ? { notes: input.documentNotes } : {}),
                }),
            }],
        ]);
    }
    has(destination: InboxDestination): boolean {
        return this.handlers.has(destination);
    }
    requiresTrip(destination: InboxDestination): boolean {
        return this.require(destination).tripRequired;
    }
    move(destination: InboxDestination, item: InboxItem, input: InboxOrganizeInput, trip?: Trip): Promise<unknown> {
        return this.require(destination).move(item, input, trip);
    }
    label(destination: InboxDestination): string {
        return this.require(destination).label;
    }
    private require(destination: InboxDestination): InboxDestinationHandler {
        const handler = this.handlers.get(destination);
        if (!handler)
            throw new InboxValidationError("Choose where this Inbox item belongs.");
        return handler;
    }
}

export class InboxService {
    constructor(
        private readonly repository: InboxRepository,
        private readonly trips: TripService,
        private readonly destinations: InboxDestinationHandlers,
    ) {}
    async catalog(): Promise<InboxCatalog> {
        const [items, tripCatalog] = await Promise.all([this.repository.list(), this.trips.catalog("all")]);
        return {
            items: [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
            trips: tripCatalog.items,
        };
    }
    get(id: InboxItemId): Promise<InboxItem | undefined> {
        return this.repository.get(id);
    }
    async capture(contentValue: string): Promise<InboxItem> {
        const timestamp = Records.now();
        const item: InboxItem = {
            id: Records.createId<InboxItemId>("inbox"),
            content: this.validateContent(contentValue),
            createdAt: timestamp,
            updatedAt: timestamp,
        };
        await this.repository.save(item);
        return item;
    }
    async update(id: InboxItemId, contentValue: string): Promise<InboxItem> {
        const existing = await this.requireItem(id);
        const item = Records.patch(existing, { content: this.validateContent(contentValue), updatedAt: Records.now() });
        await this.repository.save(item);
        return item;
    }
    delete(id: InboxItemId): Promise<void> {
        return this.repository.delete(id);
    }
    async organize(id: InboxItemId, input: InboxOrganizeInput): Promise<void> {
        const item = await this.requireItem(id);
        if (!this.destinations.has(input.destination))
            throw new InboxValidationError("Choose where this Inbox item belongs.");
        let trip: Trip | undefined;
        if (this.destinations.requiresTrip(input.destination)) {
            if (!input.tripId)
                throw new InboxValidationError("Choose a trip for this destination.");
            trip = await this.trips.get(input.tripId);
            if (!trip)
                throw new InboxValidationError("Choose a valid trip.");
        }
        await this.destinations.move(input.destination, item, input, trip);
        await this.repository.delete(item.id);
    }
    destinationLabel(destination: InboxDestination): string {
        return this.destinations.label(destination);
    }
    private validateContent(value: string): string {
        const content = value.replace(/\r\n?/g, "\n").trim();
        if (!content)
            throw new InboxValidationError("Capture something before adding it.");
        if (content.length > 1200)
            throw new InboxValidationError("Keep an Inbox item under 1,200 characters.");
        return content;
    }
    private requireItem(id: InboxItemId): Promise<InboxItem> {
        return Records.require(this.repository.get(id), "Inbox item not found.");
    }
}

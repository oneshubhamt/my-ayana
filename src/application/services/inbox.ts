import type { InboxRepository } from "../../data";
import type { InboxItem, InboxItemId } from "../../domain";
import { Records } from "../foundation";
import type { InboxCatalog, InboxDestination, InboxOrganizeInput } from "./models";
import type { TripService } from "./trips";

class InboxValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "InboxValidationError";
    }
}

export class InboxDestinationHandlers {
    label(destination: InboxDestination): string {
        return { keep: "its home", preparation: "Preparation", task: "Task", packing: "Packing", itinerary: "Itinerary", goal: "Goal", habit: "Habit", note: "Remember · Note", person: "Remember · Person", place: "Remember · Place", expense: "Money · Expense", document: "Document" }[destination];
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
    async capture(contentValue: string, writing?: import("../../domain/graph/temporal-payloads").WritingSession): Promise<InboxItem> {
        const timestamp = Records.now();
        const item: InboxItem = {
            id: Records.createId<InboxItemId>("inbox"),
            content: this.validateContent(contentValue),
            createdAt: timestamp,
            updatedAt: timestamp,
        };
        await this.repository.capture(item, writing);
        return (await this.repository.get(item.id))!;
    }
    async update(id: InboxItemId, contentValue: string): Promise<InboxItem> {
        const existing = await this.requireItem(id);
        const item = Records.patch(existing, { content: this.validateContent(contentValue), updatedAt: Records.now() });
        await this.repository.save(item);
        return (await this.repository.get(item.id))!;
    }
    delete(id: InboxItemId): Promise<void> {
        return this.repository.delete(id);
    }
    preview(id: InboxItemId, input: InboxOrganizeInput) { return this.repository.graph.preview(id, input); }
    async organize(id: InboxItemId, input: InboxOrganizeInput) { return (await this.repository.graph.sort(id, input)).event?.id; }
    mark(id: string, inbox: boolean, revision: import("../../domain/graph/clocks").Revision) { return this.repository.graph.mark(id, inbox, revision); }
    undo(id: import("../../domain/graph/identity").UUID) { return this.repository.graph.undo(id); }
    restore(item: InboxItem) { return this.repository.restore(item); }
    destinationLabel(destination: InboxDestination): string {
        return this.destinations.label(destination);
    }
    private validateContent(value: string): string {
        const content = value.replace(/\r\n?/g, "\n").trim();
        if (!content)
            throw new InboxValidationError("Capture something before adding it.");
        if (content.length > 1_000_000)
            throw new InboxValidationError("Keep an Inbox item under 1,000,000 characters.");
        return content;
    }
    private requireItem(id: InboxItemId): Promise<InboxItem> {
        return Records.require(this.repository.get(id), "Inbox item not found.");
    }
}

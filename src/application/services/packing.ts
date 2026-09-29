import { DATA_LIMITS } from "../../data";
import type { ItemRepository, TripItemRepository } from "../../data";
import type { Item, ItemId, TripId, TripItem, TripItemId, TripItemState } from "../../domain";
import { ItemCategories, Records, Reusable, Text } from "../foundation";
import { TripSelectors } from "../selectors";
import type { ItemLibraryCatalogEntry, PackingAddInput, PackingCatalog, TripItemUpdateInput } from "./models";
import { ResourceValidation, ResourceValidationError } from "./validation";

export const PACKING_STATES: readonly TripItemState[] = ["need", "ready", "packed", "with-me", "return-packed", "home"];
export const isTripItemState = (value: unknown): value is TripItemState => PACKING_STATES.includes(value as TripItemState);

export class PackingValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "PackingValidationError";
    }
}

export class PackingService {
    constructor(
        private readonly itemRepository: ItemRepository,
        private readonly tripItemRepository: TripItemRepository,
    ) {}
    async catalog(tripId: TripId): Promise<PackingCatalog> {
        const [items, tripItems] = await Promise.all([this.itemRepository.list(), this.tripItemRepository.listForTrip(tripId)]);
        return TripSelectors.selectPacking({ items, tripItems });
    }
    getTripItem(id: TripItemId): Promise<TripItem | undefined> {
        return this.tripItemRepository.get(id);
    }
    getItem(id: ItemId): Promise<Item | undefined> {
        return this.itemRepository.get(id);
    }
    async add(tripId: TripId, input: PackingAddInput): Promise<{ item: Item; tripItem: TripItem }> {
        const name = this.validateName(input.name);
        const quantity = this.validateQuantity(input.quantity);
        const category = ItemCategories.normalize(input.category, (message) => new PackingValidationError(message));
        const itemIndex = Reusable.indexByName(await this.itemRepository.list(), (candidate) => candidate.name);
        const resolved = await Reusable.resolveByName<Item>(name, itemIndex, () => {
            const timestamp = Records.now();
            return { id: Records.createId<ItemId>("item"), name, category, createdAt: timestamp, updatedAt: timestamp };
        }, (item) => this.itemRepository.save(item));
        const item = resolved.record;
        const tripItems = await this.tripItemRepository.listForTrip(tripId);
        if (tripItems.some((candidate) => candidate.itemId === item.id)) {
            if (resolved.created)
                await this.itemRepository.delete(item.id);
            throw new PackingValidationError("That item is already on this trip.");
        }
        const tripItem = this.createTripItem(tripId, item.id, quantity, input.acquiredDuringTrip);
        try {
            await this.tripItemRepository.save(tripItem);
        }
        catch (error) {
            if (resolved.created)
                await this.itemRepository.delete(item.id);
            throw error;
        }
        return { item, tripItem };
    }
    async addLibraryItem(tripId: TripId, itemId: ItemId): Promise<{ item: Item; tripItem: TripItem }> {
        const item = await Records.require(this.itemRepository.get(itemId), "Item not found.");
        const tripItems = await this.tripItemRepository.listForTrip(tripId);
        if (tripItems.some((candidate) => candidate.itemId === item.id)) {
            throw new PackingValidationError("That item is already on this trip.");
        }
        const tripItem = this.createTripItem(tripId, item.id, 1, false);
        await this.tripItemRepository.save(tripItem);
        return { item, tripItem };
    }
    async updateTripItem(id: TripItemId, input: TripItemUpdateInput): Promise<TripItem> {
        const existing = await this.requireTripItem(id);
        const next = Records.patch(existing, {
            quantity: this.validateQuantity(input.quantity),
            state: this.validateState(input.state),
            acquiredDuringTrip: input.acquiredDuringTrip,
            bag: this.optional(input.bag, 100, "Keep the bag name under 100 characters."),
            location: this.optional(input.location, 120, "Keep the location under 120 characters."),
            notes: this.optional(input.notes, 600, "Keep notes under 600 characters."),
            updatedAt: Records.now(),
        });
        await this.tripItemRepository.save(next);
        return next;
    }
    async advance(id: TripItemId): Promise<TripItem> {
        const existing = await this.requireTripItem(id);
        const currentIndex = PACKING_STATES.indexOf(existing.state);
        const state = currentIndex < 0 ? undefined : PACKING_STATES[currentIndex + 1];
        if (!state)
            return existing;
        const next = Records.patch(existing, { state, updatedAt: Records.now() });
        await this.tripItemRepository.save(next);
        return next;
    }
    removeFromTrip(id: TripItemId): Promise<void> {
        return this.tripItemRepository.delete(id);
    }
    private createTripItem(tripId: TripId, itemId: ItemId, quantity: number, acquiredDuringTrip: boolean): TripItem {
        const timestamp = Records.now();
        return {
            id: Records.createId<TripItemId>("trip-item"),
            tripId,
            itemId,
            state: acquiredDuringTrip ? "with-me" : "need",
            quantity,
            acquiredDuringTrip,
            createdAt: timestamp,
            updatedAt: timestamp,
        };
    }
    private requireTripItem(id: TripItemId): Promise<TripItem> {
        return Records.require(this.tripItemRepository.get(id), "Trip item not found.");
    }
    private validateName(value: string | undefined): string {
        return Text.required(value, 140, "Add an item name.", "Keep the item name under 140 characters.", (message) => new PackingValidationError(message));
    }
    private validateQuantity(value: number | undefined): number {
        if (value === undefined || !Number.isInteger(value) || value < 1 || value > DATA_LIMITS.tripItemQuantity) {
            throw new PackingValidationError("Quantity must be a whole number from 1 to 9,999.");
        }
        return value;
    }
    private validateState(value: string | undefined): TripItemState {
        if (!isTripItemState(value))
            throw new PackingValidationError("Choose a valid item state.");
        return value;
    }
    private optional(value: string | undefined, maxLength: number, message: string): string | undefined {
        return Text.optional(value, maxLength, message, (error) => new PackingValidationError(error));
    }
}

export class ItemLibraryService {
    constructor(
        private readonly items: ItemRepository,
        private readonly tripItems: TripItemRepository,
    ) {}
    async catalog(): Promise<ItemLibraryCatalogEntry[]> {
        const [items, tripItems] = await Promise.all([this.items.list(), this.tripItems.list()]);
        const usage = new Map<ItemId, { trips: Set<TripId>; references: number }>();
        tripItems.forEach((entry) => {
            const current = usage.get(entry.itemId) ?? { trips: new Set<TripId>(), references: 0 };
            current.trips.add(entry.tripId);
            current.references += 1;
            usage.set(entry.itemId, current);
        });
        return items.map((item) => {
            const itemUsage = usage.get(item.id);
            return { item, tripCount: itemUsage?.trips.size ?? 0, referenceCount: itemUsage?.references ?? 0 };
        }).sort((a, b) => a.item.name.localeCompare(b.item.name, undefined, { sensitivity: "base" }));
    }
    async create(name: string, category?: string): Promise<Item> {
        const normalized = ResourceValidation.requiredName(name, 140, "Add an item name.");
        const normalizedCategory = ItemCategories.normalize(category, (message) => new ResourceValidationError(message));
        ResourceValidation.unique((await this.items.list()).map((item) => ({ id: item.id, name: item.name })), normalized);
        const timestamp = Records.now();
        const item: Item = { id: Records.createId<ItemId>("item"), name: normalized, category: normalizedCategory, createdAt: timestamp, updatedAt: timestamp };
        await this.items.save(item);
        return item;
    }
    async update(id: ItemId, name: string, category?: string): Promise<Item> {
        const existing = await Records.require(this.items.get(id), "Item not found.");
        const normalized = ResourceValidation.requiredName(name, 140, "Add an item name.");
        const normalizedCategory = ItemCategories.normalize(category, (message) => new ResourceValidationError(message));
        ResourceValidation.unique((await this.items.list()).map((item) => ({ id: item.id, name: item.name })), normalized, id);
        const item = Records.patch(existing, { name: normalized, category: normalizedCategory, updatedAt: Records.now() });
        await this.items.save(item);
        return item;
    }
    async delete(id: ItemId): Promise<void> {
        if ((await this.tripItems.list()).some((entry) => entry.itemId === id))
            throw new ResourceValidationError("Remove this item from its trips before deleting it from the Item Library.");
        await this.items.delete(id);
    }
}

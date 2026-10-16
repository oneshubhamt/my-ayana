import type { UUID } from "../../domain/graph/identity";
import { DATA_LIMITS } from "../../data";
import type { ItemRepository, TripItemRepository } from "../../data";
import type { ISOInstant, Item, ItemId, TripId, TripItem, TripItemId, TripItemState } from "../../domain";
import type { ListLine } from "../things/lines";
import { ItemCategories, Records, Reusable, Text } from "../foundation";
import type { ThingGrouping } from "../things/grouping";
import { STARTER_ITEMS } from "../things/knowledge";
import type { ItemInput, ItemLibraryCatalogEntry, PackingAddInput, TripItemUpdateInput } from "./models";
import { ResourceValidation, ResourceValidationError } from "./validation";

/** Once a thing is packed, it has been got: the "to get" mark goes. */
function gotten(state: TripItemState): { toGet?: undefined } {
    return state === "need" || state === "ready" || state === "lost" ? {} : { toGet: undefined };
}

const PACKING_STATES: readonly TripItemState[] = ["need", "ready", "packed", "with-me", "return-packed", "home", "lost"];
const isTripItemState = (value: unknown): value is TripItemState => PACKING_STATES.includes(value as TripItemState);

/** One thing as written on a list: "2 gingers", "trimmer charger?", "cream (for the eyes)". */
export interface ThingDraft {
    readonly name: string;
    readonly quantity?: number;
    readonly maybe?: boolean;
    readonly note?: string;
    readonly category?: string;
    readonly acquired?: boolean;
    readonly toGet?: boolean;
}

/** What writing out the whole list changes (or would change, for a preview). */
export interface ListResult {
    readonly added: readonly string[];
    readonly updated: readonly string[];
    readonly removed: readonly string[];
}

export interface DraftResult {
    readonly added: number;
    readonly updated: number;
    /** Group the things ended up in, when one was given. */
    readonly group?: string;
}

/** Timestamps a millisecond apart, so things keep the order they were written in. */
let lastStamp = 0;
function stamps(count: number): ISOInstant[] {
    // Strictly increasing, even for lines added within the same millisecond.
    const base = Math.max(Date.now(), lastStamp + 1);
    lastStamp = base + Math.max(0, count - 1);
    return Array.from({ length: count }, (_, index) => new Date(base + index).toISOString() as ISOInstant);
}

class PackingValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "PackingValidationError";
    }
}

export class PackingService {
    constructor(
        private readonly itemRepository: ItemRepository,
        private readonly tripItemRepository: TripItemRepository,
        private readonly grouping: ThingGrouping,
    ) {}
    relationshipChoices(tripId: TripId) { return this.tripItemRepository.relationshipChoices(tripId); }
    getTripItem(id: TripItemId): Promise<TripItem | undefined> {
        return this.tripItemRepository.get(id);
    }
    async add(tripId: TripId, input: PackingAddInput): Promise<{ item: Item; tripItem: TripItem }> {
        const name = this.validateName(input.name);
        const quantity = this.validateQuantity(input.quantity);
        const library = await this.itemRepository.list();
        const guess = input.category?.trim() ? undefined : this.grouping.groupsFor([name], library)[0];
        const category = ItemCategories.normalize(input.category?.trim() || guess?.group, (message) => new PackingValidationError(message));
        const unsure = !input.category?.trim() && this.grouping.automatic && !guess?.sure;
        const existing = Reusable.indexByName(library, (candidate) => candidate.name).get(Text.key(name));
        const timestamp = Records.now();
        const item: Item = existing ?? { id: Records.createId<ItemId>("item"), name, category, createdAt: timestamp, updatedAt: timestamp, ...(unsure ? { guessed: true } : {}) };
        const tripItems = await this.tripItemRepository.listForTrip(tripId);
        if (tripItems.some((candidate) => candidate.itemId === item.id)) throw new PackingValidationError("That item is already on this trip.");
        const tripItem = this.createTripItem(tripId, item.id, quantity, input.acquiredDuringTrip);
        await this.tripItemRepository.saveBatch(existing ? [] : [item], [tripItem]);
        return { item: await Records.require(this.itemRepository.get(item.id), "Item not found."), tripItem: await this.requireTripItem(tripItem.id) };
    }
    /** Adds library items that are not on the trip yet, in one atomic write. Returns how many were added. */
    async addItems(tripId: TripId, itemIds: readonly ItemId[]): Promise<number> {
        const [items, tripItems] = await Promise.all([this.itemRepository.list(), this.tripItemRepository.listForTrip(tripId)]);
        const byId = new Map(items.map((item) => [item.id, item]));
        const onTrip = new Set(tripItems.map((tripItem) => tripItem.itemId));
        const chosen = [...new Set(itemIds)]
            .map((id) => byId.get(id))
            .filter((item): item is Item => item !== undefined && !onTrip.has(item.id));
        const times = stamps(chosen.length);
        const additions = chosen.map((item, index) => this.createTripItem(tripId, item.id, item.defaultQuantity ?? 1, false, times[index]));
        await this.tripItemRepository.saveBatch([], additions);
        return additions.length;
    }
    /** Puts every "always bring" item on the trip. */
    async addEssentials(tripId: TripId): Promise<number> {
        const items = await this.itemRepository.list();
        return this.addItems(tripId, items.filter((item) => item.essential).map((item) => item.id));
    }
    /** Brings over everything from another trip, with its quantities, as fresh "to pack" items. */
    async copyFromTrip(tripId: TripId, sourceTripId: TripId): Promise<number> {
        if (tripId === sourceTripId) return 0;
        const [source, current] = await Promise.all([this.tripItemRepository.listForTrip(sourceTripId), this.tripItemRepository.listForTrip(tripId)]);
        const onTrip = new Set(current.map((tripItem) => tripItem.itemId));
        const chosen = source
            .filter((tripItem) => !tripItem.acquiredDuringTrip && !onTrip.has(tripItem.itemId))
            .sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity) || a.createdAt.localeCompare(b.createdAt));
        const times = stamps(chosen.length);
        const additions = chosen.map((tripItem, index) => Records.patch(
            this.createTripItem(tripId, tripItem.itemId, tripItem.quantity, false, times[index]),
            { notes: tripItem.notes, bag: tripItem.bag },
        ));
        await this.tripItemRepository.saveBatch([], additions);
        return additions.length;
    }
    /** Moves several items of one trip to the same state at once. */
    async setStates(tripId: TripId, ids: readonly TripItemId[], state: TripItemState): Promise<number> {
        const validState = this.validateState(state);
        const wanted = new Set(ids);
        const timestamp = Records.now();
        const changed = (await this.tripItemRepository.listForTrip(tripId))
            .filter((tripItem) => wanted.has(tripItem.id) && tripItem.state !== validState)
            .map((tripItem) => Records.patch(tripItem, { state: validState, ...gotten(validState), updatedAt: timestamp }));
        await this.tripItemRepository.saveBatch([], changed);
        return changed.length;
    }
    async find(id: TripItemId): Promise<TripItem> {
        const item = await this.requireTripItem(id);
        return item.state === "lost" ? this.setState(id, item.previousState ?? "need") : item;
    }
    async setState(id: TripItemId, state: TripItemState): Promise<TripItem> {
        const existing = await this.requireTripItem(id);
        const validState = this.validateState(state);
        if (existing.state === validState) return existing;
        const next = Records.patch(existing, { state: validState, ...gotten(validState), updatedAt: Records.now() });
        await this.tripItemRepository.save(next);
        return this.requireTripItem(next.id);
    }
    /**
     * Adds a written line of things in one atomic step, in order. Things already on the
     * trip are updated (quantity, maybe, note) rather than duplicated. When a group is
     * named, the things move into it, so the list reads the way it was written.
     */
    async addDrafts(tripId: TripId, drafts: readonly ThingDraft[], group?: string): Promise<DraftResult> {
        const [result] = await this.addLines(tripId, [{ ...(group ? { group } : {}), items: drafts }]);
        return result ?? { added: 0, updated: 0 };
    }
    /**
     * Adds several written lines at once, each with its own group or none, in one atomic step:
     * a pasted list is kept whole or not at all. Each line is grouped as a line.
     */
    async addLines(tripId: TripId, lines: readonly { readonly group?: string; readonly items: readonly ThingDraft[] }[]): Promise<DraftResult[]> {
        const fail = (message: string) => new PackingValidationError(message);
        const [items, tripItems] = await Promise.all([this.itemRepository.list(), this.tripItemRepository.listForTrip(tripId)]);
        const itemsByKey = Reusable.indexByName(items, (item) => item.name);
        const onTrip = new Map(tripItems.map((tripItem) => [tripItem.itemId, tripItem]));
        const itemWrites = new Map<ItemId, Item>();
        const tripItemWrites = new Map<TripItemId, TripItem>();
        const results: DraftResult[] = [];
        for (const line of lines) {
            const groupName = line.group?.trim() ? matchCategory(capitalize(ItemCategories.normalize(line.group, fail)), items) : undefined;
            // The same thing twice in one line adds up: "3 shirts, 4 shirts" is 7 shirts.
            const merged = new Map<string, ThingDraft>();
            for (const draft of line.items.filter((candidate) => candidate.name.trim())) {
                const key = Text.key(draft.name);
                const previous = merged.get(key);
                merged.set(key, previous ? { ...previous, ...draft, name: previous.name, quantity: (previous.quantity ?? 1) + (draft.quantity ?? 1) } : draft);
            }
            const unique = [...merged.values()];
            // Things written together are grouped together: the line agrees with itself.
            const guessed = groupName ? [] : this.grouping.groupsFor(unique.map((draft) => draft.name), items);
            const times = stamps(unique.length);
            let added = 0;
            let updated = 0;
            unique.forEach((draft, index) => {
                const name = this.validateName(draft.name);
                const at = times[index] ?? Records.now();
                let item = itemsByKey.get(Text.key(name));
                if (!item) {
                    const guess = guessed[index];
                    const category = ItemCategories.normalize(groupName ?? guess?.group ?? (this.grouping.automatic ? draft.category : undefined), fail);
                    // Grouped for you, but not surely (or nothing fitted): marked, until you move or confirm it.
                    const unsure = !groupName && !draft.category && this.grouping.automatic && !guess?.sure;
                    item = { id: Records.createId<ItemId>("item"), name, category: matchCategory(category, items), createdAt: at, updatedAt: at, ...(unsure ? { guessed: true } : {}) };
                    itemsByKey.set(Text.key(name), item);
                    itemWrites.set(item.id, item);
                }
                else if (groupName && Text.key(ItemCategories.value(item)) !== Text.key(groupName)) {
                    item = Records.patch(item, { category: groupName, updatedAt: at });
                    itemsByKey.set(Text.key(name), item);
                    itemWrites.set(item.id, item);
                }
                const note = this.optional(draft.note, 600, "Keep notes under 600 characters.");
                const existing = onTrip.get(item.id);
                if (existing) {
                    const next = Records.patch(existing, {
                        quantity: draft.quantity ? this.validateQuantity(draft.quantity) : existing.quantity,
                        maybe: draft.maybe || undefined,
                        toGet: draft.toGet || existing.toGet,
                        notes: note ?? existing.notes,
                        updatedAt: at,
                    });
                    onTrip.set(item.id, next);
                    tripItemWrites.set(next.id, next);
                    updated += 1;
                    return;
                }
                const created = Records.patch(
                    this.createTripItem(tripId, item.id, this.validateQuantity(draft.quantity ?? item.defaultQuantity ?? 1), Boolean(draft.acquired), at),
                    { maybe: draft.maybe || undefined, toGet: draft.toGet || undefined, notes: note },
                );
                onTrip.set(item.id, created);
                tripItemWrites.set(created.id, created);
                added += 1;
            });
            results.push({ added, updated, ...(groupName ? { group: groupName } : {}) });
        }
        await this.tripItemRepository.saveBatch([...itemWrites.values()], [...tripItemWrites.values()]);
        return results;
    }
    async setToGet(id: TripItemId, toGet: boolean): Promise<TripItem> {
        const existing = await this.requireTripItem(id);
        const next = Records.patch(existing, { toGet: toGet || undefined, updatedAt: Records.now() });
        await this.tripItemRepository.save(next);
        return this.requireTripItem(next.id);
    }
    async setMaybe(id: TripItemId, maybe: boolean): Promise<TripItem> {
        const existing = await this.requireTripItem(id);
        const next = Records.patch(existing, { maybe: maybe || undefined, updatedAt: Records.now() });
        await this.tripItemRepository.save(next);
        return this.requireTripItem(next.id);
    }
    /** Decides a "maybe" by packing it: sets the state and clears the doubt in one step. */
    async settle(id: TripItemId, state: TripItemState): Promise<TripItem> {
        const existing = await this.requireTripItem(id);
        const valid = this.validateState(state);
        const next = Records.patch(existing, { state: valid, maybe: undefined, ...gotten(valid), updatedAt: Records.now() });
        await this.tripItemRepository.save(next);
        return this.requireTripItem(next.id);
    }
    async updateTripItem(id: TripItemId, input: TripItemUpdateInput): Promise<TripItem> {
        const existing = await this.requireTripItem(id);
        const state = this.validateState(input.state);
        const next = Records.patch(existing, {
            quantity: this.validateQuantity(input.quantity),
            state,
            ...gotten(state),
            acquiredDuringTrip: input.acquiredDuringTrip,
            bagId: input.bagId === undefined ? (input.bag === undefined ? existing.bagId : undefined) : input.bagId || undefined,
            placeId: input.placeId === undefined ? existing.placeId : input.placeId || undefined,
            personId: input.personId === undefined ? existing.personId : input.personId || undefined,
            intentIds: input.intentIds ?? existing.intentIds,
            bag: this.optional(input.bag ?? (input.bagId === "" ? "" : existing.bag), 100, "Keep the bag name under 100 characters."),
            location: this.optional(input.location, 120, "Keep the location under 120 characters."),
            notes: this.optional(input.notes, 600, "Keep notes under 600 characters."),
            updatedAt: Records.now(),
        });
        await this.tripItemRepository.save(next);
        return this.requireTripItem(next.id);
    }
    removeFromTrip(id: TripItemId): Promise<UUID | undefined> {
        return this.tripItemRepository.remove(id);
    }
    /** Checked undo restores the deletion only while none of its relationships have changed. */
    async restoreTripItem(event: UUID | undefined): Promise<void> {
        if (event) await this.tripItemRepository.undo(event);
    }
    /**
     * Makes the trip's list match a written-out list, in one atomic step. The text is the
     * truth for what is on the list, its groups, quantities, maybes, notes and "to get";
     * where each thing is on the journey (packed, with you…) is kept. Things no longer
     * written are taken off this trip. With `preview`, nothing is saved.
     */
    async writeList(tripId: TripId, lines: readonly ListLine[], preview = false): Promise<ListResult> {
        const fail = (message: string) => new PackingValidationError(message);
        const [items, tripItems] = await Promise.all([this.itemRepository.list(), this.tripItemRepository.listForTrip(tripId)]);
        const itemsByKey = Reusable.indexByName(items, (item) => item.name);
        const itemsById = new Map(items.map((item) => [item.id, item]));
        const onTrip = new Map(tripItems.map((tripItem) => [tripItem.itemId, tripItem]));
        // The same thing written twice adds up, and stays where it was first written.
        const wanted = new Map<string, { draft: ListLine["items"][number]; group?: string }>();
        // A line written without a heading is grouped as a line: its things agree with each other.
        const guessed = new Map<string, { group: string; sure: boolean }>();
        for (const line of lines) {
            if (line.group?.trim()) continue;
            this.grouping.groupsFor(line.items.map((draft) => draft.name), items).forEach((guess, index) => {
                const draft = line.items[index];
                if (guess && draft) guessed.set(Text.key(draft.name), guess);
            });
        }
        for (const line of lines) {
            const group = line.group?.trim() ? matchCategory(capitalize(ItemCategories.normalize(line.group, fail)), items) : undefined;
            for (const draft of line.items) {
                const key = Text.key(draft.name);
                if (!key) continue;
                const previous = wanted.get(key);
                wanted.set(key, previous
                    ? { ...previous, draft: { ...previous.draft, quantity: (previous.draft.quantity ?? 1) + (draft.quantity ?? 1) } }
                    : { draft, ...(group ? { group } : {}) });
            }
        }
        const times = stamps(wanted.size);
        const itemWrites = new Map<ItemId, Item>();
        const tripItemWrites: TripItem[] = [];
        const kept = new Set<TripItemId>();
        const added: string[] = [];
        const updated: string[] = [];
        let position = 0;
        for (const { draft, group } of wanted.values()) {
            const at = times[position] ?? Records.now();
            const name = this.validateName(draft.name);
            let item = itemsByKey.get(Text.key(name));
            let regrouped = false;
            if (!item) {
                const guess = guessed.get(Text.key(name));
                const category = ItemCategories.normalize(group ?? guess?.group ?? (this.grouping.automatic ? draft.category : undefined), fail);
                const unsure = !group && !draft.category && this.grouping.automatic && !guess?.sure;
                item = { id: Records.createId<ItemId>("item"), name, category: matchCategory(category, items), createdAt: at, updatedAt: at, ...(unsure ? { guessed: true } : {}) };
                itemsByKey.set(Text.key(name), item);
                itemWrites.set(item.id, item);
            }
            else if (group && Text.key(ItemCategories.value(item)) !== Text.key(group)) {
                item = Records.patch(item, { category: group, updatedAt: at });
                itemWrites.set(item.id, item);
                regrouped = true;
            }
            const quantity = this.validateQuantity(draft.quantity ?? 1);
            const notes = this.optional(draft.note, 600, "Keep notes under 600 characters.");
            const existing = onTrip.get(item.id);
            if (existing) {
                const unpacked = existing.state === "need" || existing.state === "ready";
                const toGet = (draft.toGet && unpacked) || undefined;
                const changed = regrouped || existing.quantity !== quantity || Boolean(existing.maybe) !== Boolean(draft.maybe)
                    || (existing.notes ?? "") !== (notes ?? "") || (unpacked && Boolean(existing.toGet) !== Boolean(toGet));
                if (changed) updated.push(item.name);
                if (changed || existing.position !== position) {
                    tripItemWrites.push(Records.patch(existing, {
                        quantity, maybe: draft.maybe || undefined, notes, toGet: unpacked ? toGet : existing.toGet, position, ...(changed ? { updatedAt: at } : {}),
                    }));
                }
                kept.add(existing.id);
            }
            else {
                tripItemWrites.push(Records.patch(this.createTripItem(tripId, item.id, quantity, false, at), {
                    maybe: draft.maybe || undefined, toGet: draft.toGet || undefined, notes, position,
                }));
                added.push(item.name);
            }
            position += 1;
        }
        const removed = tripItems.filter((tripItem) => !kept.has(tripItem.id));
        if (!preview) await this.tripItemRepository.saveBatch([...itemWrites.values()], tripItemWrites, removed.map((tripItem) => tripItem.id));
        return { added, updated, removed: removed.map((tripItem) => itemsById.get(tripItem.itemId)?.name ?? "something") };
    }
    private createTripItem(tripId: TripId, itemId: ItemId, quantity: number, acquiredDuringTrip: boolean, at?: ISOInstant): TripItem {
        const timestamp = at ?? stamps(1)[0] ?? Records.now();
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
        private readonly grouping: ThingGrouping,
    ) {}
    /** Every thing you keep, with its group: the examples new things are grouped by. */
    examples(): Promise<readonly Item[]> {
        return this.items.list();
    }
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
        }).sort((a, b) => Text.compare(a.item.name, b.item.name));
    }
    async create(input: ItemInput): Promise<Item> {
        const normalized = await this.normalize(input);
        const timestamp = Records.now();
        const item = Records.patch<Item>(
            { id: Records.createId<ItemId>("item"), name: normalized.name, category: normalized.category, createdAt: timestamp, updatedAt: timestamp },
            { essential: normalized.essential, defaultQuantity: normalized.defaultQuantity },
        );
        await this.items.save(item);
        return Records.require(this.items.get(item.id), "Item not found.");
    }
    async update(id: ItemId, input: ItemInput): Promise<Item> {
        const existing = await Records.require(this.items.get(id), "Item not found.");
        const normalized = await this.normalize({ essential: existing.essential ?? false, defaultQuantity: existing.defaultQuantity, ...input }, id);
        // Moved or renamed by you: its group is yours now, no longer a guess.
        const item = Records.patch(existing, { ...normalized, guessed: undefined, updatedAt: Records.now() });
        await this.items.save(item);
        return Records.require(this.items.get(item.id), "Item not found.");
    }
    /** Your groups for these things are right as they stand: their guesses become yours. */
    async confirmGroups(ids: readonly ItemId[]): Promise<number> {
        const wanted = new Set(ids);
        const timestamp = Records.now();
        const confirmed = (await this.items.list()).filter((item) => wanted.has(item.id) && item.guessed).map((item) => Records.patch(item, { guessed: undefined, updatedAt: timestamp }));
        await this.items.saveMany(confirmed);
        return confirmed.length;
    }
    /**
     * Sort my unsorted things: for things the app left in Miscellaneous (never one you put there),
     * the group each now fits, by the things you have grouped since. Nothing is changed.
     */
    async sortProposals(ids?: readonly ItemId[]): Promise<{ readonly itemId: ItemId; readonly name: string; readonly group: string }[]> {
        const items = await this.items.list();
        const within = ids ? new Set(ids) : undefined;
        const unsorted = items.filter((item) => item.guessed && ItemCategories.value(item) === "Miscellaneous" && (!within || within.has(item.id)));
        return unsorted.flatMap((item) => {
            const guess = this.grouping.groupsFor([item.name], items.filter((other) => other.id !== item.id))[0];
            return guess ? [{ itemId: item.id, name: item.name, group: guess.group }] : [];
        });
    }
    /** Moves things into groups in one step, as the person chose; returns the checked graph event for Undo. */
    async applyGroups(moves: readonly { readonly itemId: ItemId; readonly group: string }[]): Promise<UUID | undefined> {
        const fail = (message: string) => new ResourceValidationError(message);
        const items = await this.items.list();
        const byId = new Map(items.map((item) => [item.id, item]));
        const timestamp = Records.now();
        const after: Item[] = [];
        for (const { itemId, group } of moves) {
            const item = byId.get(itemId);
            if (!item) continue;
            after.push(Records.patch(item, { category: matchCategory(ItemCategories.normalize(group, fail), items), guessed: undefined, updatedAt: timestamp }));
        }
        return this.items.saveMany(after);
    }
    /** Restores a group action with fresh revisions, rejecting intervening edits. */
    async restoreItems(event: UUID | undefined): Promise<void> {
        if (event) await this.items.undo(event);
    }
    async setEssential(id: ItemId, essential: boolean): Promise<Item> {
        const existing = await Records.require(this.items.get(id), "Item not found.");
        const item = Records.patch(existing, { essential: essential || undefined, updatedAt: Records.now() });
        await this.items.save(item);
        return Records.require(this.items.get(item.id), "Item not found.");
    }
    /** Fills an empty library with common belongings in one step. Skips names that already exist. */
    async addStarterItems(): Promise<number> {
        const existing = new Set((await this.items.list()).map((item) => Text.key(item.name)));
        const timestamp = Records.now();
        const additions = STARTER_ITEMS
            .filter((starter) => !existing.has(Text.key(starter.name)))
            .map((starter): Item => Records.patch<Item>(
                { id: Records.createId<ItemId>("item"), name: starter.name, category: starter.category, createdAt: timestamp, updatedAt: timestamp },
                { essential: starter.essential || undefined },
            ));
        await this.items.saveMany(additions);
        return additions.length;
    }
    /** Renames a group everywhere. Naming it like another group merges the two. */
    async renameGroup(from: string, to: string): Promise<{ group: string; moved: number }> {
        const items = await this.items.list();
        const target = matchCategory(capitalize(ItemCategories.normalize(to, (message) => new ResourceValidationError(message))), items.filter((item) => Text.key(ItemCategories.value(item)) !== Text.key(from)));
        return this.items.renameGroup(from, target);
    }
    async delete(id: ItemId): Promise<void> {
        await this.items.delete(id);
    }
    private async normalize(input: ItemInput, exceptId?: ItemId): Promise<Pick<Item, "name" | "category"> & { essential: true | undefined; defaultQuantity: number | undefined }> {
        const name = ResourceValidation.requiredName(input.name, 140, "Add an item name.");
        const library = await this.items.list();
        const category = ItemCategories.normalize(input.category?.trim() || this.grouping.groupsFor([name], library)[0]?.group, (message) => new ResourceValidationError(message));
        ResourceValidation.unique(library.map((item) => ({ id: item.id, name: item.name })), name, exceptId);
        const quantity = input.defaultQuantity;
        if (quantity !== undefined && (!Number.isInteger(quantity) || quantity < 1 || quantity > DATA_LIMITS.tripItemQuantity))
            throw new ResourceValidationError("Quantity must be a whole number from 1 to 9,999.");
        return { name, category, essential: input.essential ? true : undefined, defaultQuantity: quantity === 1 ? undefined : quantity };
    }
}

/** Uses an existing group's spelling when the name matches one ("clothes" → "Clothes"). */
function matchCategory(name: string, items: readonly Pick<Item, "category">[]): string {
    const key = Text.key(name);
    return ItemCategories.list(items).find((category) => Text.key(category) === key) ?? name;
}

function capitalize(name: string): string {
    return name.charAt(0).toLocaleUpperCase() + name.slice(1);
}

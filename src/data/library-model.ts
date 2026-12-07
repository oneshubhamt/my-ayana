import { projectCorrections } from "./observations-model";
import { MEMORY_COLLECTIONS, projectMemory, writeMemoryCollection } from "./memory-model";
import { MONEY_COLLECTIONS, projectMoney, writeMoneyCollection } from "./money-model";
import { projectIntents, writeIntentCollection, INTENT_COLLECTIONS } from "./intent-model";
import type { DomainEntityMap, Document, Item, Person, Trip, TripMoneySettings, TripItem, TripWhereabouts, ISOInstant } from "../domain";
import { unpackTrail } from "../domain/graph/trail";
import type { Role } from "../domain/graph/schema";
import { ContractError } from "../domain/graph/codec";
import { recordId, uuid7, type UUID } from "../domain/graph/identity";
import { isLive, type GraphSnapshot, type StoredLink } from "../domain/graph/persistence";
import type { GraphRecord, RecordOf } from "../domain/graph/records";
import type { Revision } from "../domain/graph/clocks";
import { amountFromDecimal, amountToDecimal } from "../domain/graph/values";
import { LEGACY_STORES } from "../domain/storage";
import { instantText } from "../domain/graph/record-values";

/** Service collections, not physical stores. Each is projected from one graph authority. */
export const LIBRARY_COLLECTIONS = [LEGACY_STORES.trips, LEGACY_STORES.items, LEGACY_STORES.people, LEGACY_STORES.places, LEGACY_STORES.documents, LEGACY_STORES.expenseCategories, LEGACY_STORES.tripMoneySettings, LEGACY_STORES.tripItems, LEGACY_STORES.tripWhereabouts, ...INTENT_COLLECTIONS, ...MONEY_COLLECTIONS, ...MEMORY_COLLECTIONS, "corrections"] as const;
export type LibraryCollection = typeof LIBRARY_COLLECTIONS[number];
export type LibraryViews = { readonly [K in LibraryCollection]: readonly DomainEntityMap[K][] };
export const isLibraryCollection = (name: string): name is LibraryCollection => (LIBRARY_COLLECTIONS as readonly string[]).includes(name);
export const libraryName = (name: string): string => name.trim().replace(/\s+/g, " ").toLocaleLowerCase();
const idAs = <T extends string>(id: string): T => id as unknown as T;
const optional = <K extends string, T>(key: K, value: T | undefined) => value === undefined ? {} : { [key]: value } as { [P in K]: T };
const metadata = (record: GraphRecord) => ({ createdAt: instantText(record.createdAt.milliseconds) as ISOInstant, updatedAt: instantText(record.stamp.wall) as ISOInstant, revision: record.revision });
export function overallBudget(records: readonly GraphRecord[], links: readonly StoredLink[], owner: UUID): RecordOf<"budget"> | undefined {
    return records.find((record): record is RecordOf<"budget"> => record.kind === "budget" && record.owner === owner && record.data.span === undefined && !links.some((link) => !link.deleted && link.from === record.id && link.role === "in"));
}

/** These view shapes serve existing screens; they are never written into separate library stores. */
export function projectLibrary(snapshot: Pick<GraphSnapshot, "records" | "links"> & Partial<Pick<GraphSnapshot, "events">>): LibraryViews {
    const records = snapshot.records.filter(isLive), links = snapshot.links.filter((link) => !link.deleted);
    const byId = new Map(records.map((record) => [record.id, record]));
    const tripItems: TripItem[] = [], tripWhereabouts: TripWhereabouts[] = [];
    const target = (id: string, role: Role) => links.find((link) => link.from === id && link.role === role)?.to;
    const trips: Trip[] = [], items: Item[] = [], people: Person[] = [], documents: Document[] = [], places: DomainEntityMap["places"][] = [], expenseCategories: DomainEntityMap["expenseCategories"][] = [], tripMoneySettings: TripMoneySettings[] = [];
    for (const record of records) {
        const base = metadata(record);
        switch (record.kind) {
            case "journey": {
                trips.push({ ...base, id: idAs(record.id), name: record.data.name, kind: record.data.stay === "long" ? "extended" : "short", ...(record.data.dates ? { startDate: idAs<NonNullable<Trip["startDate"]>>(record.data.dates.first), endDate: idAs<NonNullable<Trip["endDate"]>>(record.data.dates.last) } : {}), timeZone: idAs(record.data.zone), ...optional("parentId", target(record.id, "in") as Trip["parentId"]), ...optional("landscape", record.data.landscape), rates: record.data.rates });
                const trails = records.filter((row): row is RecordOf<"trail"> => row.kind === "trail" && row.owner === record.id);
                const latest = trails.flatMap((row) => unpackTrail(row.data.day, row.data.points).slice(-1).map((point) => ({ point, zone: row.data.zone }))).sort((a, b) => b.point.milliseconds - a.point.milliseconds)[0];
                if (latest || record.data.landscape) tripWhereabouts.push({ ...base, tripId: idAs(record.id), ...optional("landscape", record.data.landscape), ...(latest ? { latitude: latest.point.latitude, longitude: latest.point.longitude, accuracy: latest.point.accuracy, seenAt: instantText(latest.point.milliseconds) as ISOInstant, timeZone: idAs<Trip["timeZone"]>(latest.zone) } : {}) });
                const budget = overallBudget(records, links, record.id);
                tripMoneySettings.push({ ...base, tripId: idAs(record.id), currency: idAs(record.data.currency), rates: record.data.rates,
                    ...(budget ? { budgetAmount: Number(amountToDecimal(budget.data.limit)), budgetLimit: budget.data.limit, budgetId: budget.id, budgetRevision: budget.revision } : {}) });
                break;
            }
            case "thing": {
                const link = links.find((link) => link.from === record.id && link.role === "in"), group = link && byId.get(recordId(link.to));
                items.push({ ...base, id: idAs(record.id), name: record.data.name, ...(record.data.aliases.length ? { aliases: record.data.aliases } : {}), category: group?.kind === "group" ? group.data.name : "Miscellaneous",
                    ...(group ? { groupId: group.id, groupRevision: group.revision } : {}),
                    ...(record.data.essential ? { essential: true } : {}), ...(record.data.quantity !== 1 ? { defaultQuantity: record.data.quantity } : {}), ...(link?.suggested ? { guessed: true } : {}) });
                break;
            }
            case "carried": {
                const bagId = target(record.id, "in"), bag = bagId && byId.get(recordId(bagId)), thing = bag && bag.kind === "carried" ? byId.get(bag.data.thing) : undefined;
                const state = (value: string) => (value === "packed-for-home" ? "return-packed" : value) as TripItem["state"];
                tripItems.push({ ...base, id: idAs(record.id), tripId: idAs(record.owner!), itemId: idAs(record.data.thing), state: state(record.data.condition.state), quantity: record.data.quantity, acquiredDuringTrip: record.data.acquired,
                    ...(record.data.condition.state === "lost" ? { previousState: state(record.data.condition.previous) as Exclude<TripItem["state"], "lost"> } : {}),
                    ...optional("bagId", bagId as TripItem["bagId"]), ...(thing?.kind === "thing" ? { bag: thing.data.name } : {}),
                    ...optional("placeId", target(record.id, "at") as TripItem["placeId"]), ...optional("personId", target(record.id, "with") as TripItem["personId"]),
                    intentIds: links.filter((link) => link.from === record.id && link.role === "for").map((link) => link.to),
                    ...optional("location", record.data.spot), ...optional("notes", record.data.notes), ...optional("position", record.data.order),
                    ...(record.data.maybe ? { maybe: true } : {}), ...(record.data.toGet ? { toGet: true } : {}) });
                break;
            }
            case "person": {
                const first = (kind: "phone" | "email" | "link" | "other") => record.data.contacts.find((contact) => contact.kind === kind)?.value;
                people.push({ ...base, id: idAs(record.id), name: record.data.name, ...(record.data.aliases.length ? { aliases: record.data.aliases } : {}), ...optional("phone", first("phone")), ...optional("email", first("email")), ...optional("socialLink", first("link")), ...optional("otherContact", first("other")), ...optional("notes", record.data.notes) });
                break;
            }
            case "place": places.push({ ...base, id: idAs(record.id), name: record.data.name, ...(record.data.aliases.length ? { aliases: record.data.aliases } : {}) }); break;
            case "category": expenseCategories.push({ ...base, id: idAs(record.id), name: record.data.name }); break;
            case "document": {
                const details = { ...base, id: idAs<Document["id"]>(record.id), title: record.data.name, kind: record.data.type as Document["kind"], ...optional("referenceNumber", record.data.number), ...optional("externalUrl", record.data.url), ...optional("notes", record.data.notes) };
                documents.push(record.owner ? { ...details, reusable: false, tripId: idAs(record.owner) } : { ...details, reusable: true });
                break;
            }
        }
    }
    return Object.freeze({ trips, items, people, places, documents, expenseCategories, tripMoneySettings, tripItems, tripWhereabouts, ...projectIntents(snapshot), ...projectMoney(snapshot), ...projectMemory(snapshot), corrections: projectCorrections(snapshot.events ?? []) });
}

export type LibraryWrite = { readonly kind: "put"; readonly storeName: LibraryCollection; readonly record: DomainEntityMap[LibraryCollection] } | { readonly kind: "delete"; readonly storeName: LibraryCollection; readonly key: IDBValidKey };
export type LibraryDraft = { readonly id: UUID; readonly kind: GraphRecord["kind"]; readonly data: object; readonly owner?: UUID; readonly inbox: boolean };

/** Build one graph action from explicit service edits, preserving richer fields the screen doesn't edit. */
export function libraryAction(snapshot: GraphSnapshot, operations: readonly LibraryWrite[]) {
    const live = snapshot.records.filter(isLive), byId = new Map(live.map((record) => [record.id, record]));
    const put = new Map<UUID, LibraryDraft>(), remove = new Set<UUID>(), expect = new Map<UUID, Revision | null>();
    const putLinks: { from: UUID; role: Role; to: UUID; suggested?: boolean }[] = [];
    const removeLinks: { from: string; role: Role; to: string }[] = [], transitions: UUID[] = [];
    const relationship = (from: UUID, role: Role, targets: readonly string[]) => {
        for (const link of snapshot.links) if (!link.deleted && link.from === from && link.role === role && !targets.includes(link.to)) removeLinks.push({ from, role, to: link.to });
        for (const to of targets) putLinks.push({ from, role, to: recordId(to) });
    };
    const groups = new Map(live.filter((record): record is RecordOf<"group"> => record.kind === "group").map((record) => [libraryName(record.data.name), { id: record.id, name: record.data.name }]));
    const save = (id: UUID, kind: GraphRecord["kind"], data: object, revision: Revision | undefined, owner?: UUID) => {
        expect.set(id, revision ?? null);
        put.set(id, { id, kind, data, inbox: byId.get(id)?.inbox ?? false, ...(owner ? { owner } : {}) });
    };
    const markInbox = (id: UUID, inbox: boolean) => { const row = put.get(id); if (!row) throw new ContractError("Inbox marking needs a record draft."); put.set(id, { ...row, inbox }); };
    const orders = new Map<string, number>();
    for (const row of live) if (row.kind === "carried") orders.set(row.owner!, Math.max(orders.get(row.owner!) ?? -1, row.data.order ?? -1));
    const orderFor = (owner: string) => { const next = (orders.get(owner) ?? -1) + 1; orders.set(owner, next); return next; };
    const bagFor = (item: TripItem): string | undefined => {
        if (item.bagId) return item.bagId;
        if (!item.bag?.trim()) return undefined;
        const key = libraryName(item.bag), drafts = [...put.values()];
        const thing = [...live, ...drafts].find((row) => row.kind === "thing" && "name" in row.data && typeof row.data.name === "string" && libraryName(row.data.name) === key);
        const thingId = thing?.id ?? uuid7(), owner = recordId(item.tripId);
        if (!thing) save(thingId, "thing", { name: item.bag.trim(), aliases: [], essential: false, quantity: 1 }, undefined);
        const scheduled = operations.find((operation) => operation.kind === "put" && operation.storeName === LEGACY_STORES.tripItems && "itemId" in operation.record && operation.record.itemId === String(thingId) && operation.record.tripId === item.tripId);
        if (scheduled?.kind === "put" && "id" in scheduled.record) return scheduled.record.id;
        const carried = [...live, ...drafts].find((row) => row.kind === "carried" && row.owner === owner && "thing" in row.data && row.data.thing === thingId);
        if (carried) return carried.id;
        const id = uuid7();
        save(id, "carried", { thing: thingId, condition: { state: "need" }, quantity: 1, maybe: false, toGet: false, acquired: false, order: orderFor(owner) }, undefined, owner);
        return id;
    };
    for (const operation of operations) {
        if (operation.storeName === "corrections") throw new ContractError("Corrections are immutable observations; use the learning service.");
        if (writeMemoryCollection(operation, { snapshot, byId, save, relationship, putLinks, removeLinks, remove, expect, transitions, markInbox })) continue;
        if (writeMoneyCollection(operation, { snapshot, byId, save, relationship, putLinks, removeLinks, remove, expect, transitions, markInbox })) continue;
        if (writeIntentCollection(operation, { snapshot, byId, save, relationship, putLinks, removeLinks, remove, expect, transitions, markInbox })) continue;
        if (operation.kind === "delete") {
            if (operation.storeName === LEGACY_STORES.tripMoneySettings || operation.storeName === LEGACY_STORES.tripWhereabouts) throw new ContractError("Journey money settings cannot be deleted independently of their journey.");
            const id = recordId(operation.key), previous = byId.get(id);
            const kind = { trips: "journey", items: "thing", people: "person", places: "place", documents: "document", expenseCategories: "category", tripItems: "carried" }[operation.storeName as "trips" | "items" | "people" | "places" | "documents" | "expenseCategories" | "tripItems"];
            if (previous && previous.kind !== kind) throw new ContractError("The record does not belong to this library collection.");
            if (previous) { remove.add(id); expect.set(id, previous.revision); }
            continue;
        }
        if (operation.storeName === LEGACY_STORES.tripWhereabouts) throw new ContractError("Whereabouts is a read model; append to the trail instead.");
        const value = operation.record as Exclude<typeof operation.record, DomainEntityMap["corrections"]>;
        if (operation.storeName === LEGACY_STORES.tripMoneySettings) {
            const settings = value as TripMoneySettings, owner = recordId(settings.tripId), journey = byId.get(owner);
            if (journey?.kind !== "journey") throw new ContractError("The journey no longer exists.");
            if (settings.currency !== journey.data.currency) save(owner, "journey", { ...journey.data, currency: settings.currency }, settings.revision);
            const budget = overallBudget(live, snapshot.links, owner);
            if (settings.budgetAmount === undefined) {
                if (budget) { remove.add(budget.id); expect.set(budget.id, settings.budgetRevision ?? null); }
            } else {
                const id = budget?.id ?? uuid7();
                save(id, "budget", { limit: settings.budgetLimit ?? amountFromDecimal(String(settings.budgetAmount), settings.currency) }, settings.budgetRevision, owner);
            }
            continue;
        }
        if (!("id" in value)) throw new ContractError("A library edit needs an identity.");
        const id = recordId(value.id), previous = byId.get(id);
        switch (operation.storeName) {
            case LEGACY_STORES.trips: {
                const trip = value as Trip;
                save(id, "journey", { ...(previous?.kind === "journey" ? previous.data : { rates: [], currency: snapshot.settings.find((row) => row.key === "defaultCurrency")?.value ?? "INR" }), name: trip.name, dates: trip.startDate && trip.endDate ? { first: trip.startDate, last: trip.endDate } : undefined, zone: trip.timeZone, stay: trip.kind === "extended" ? "long" : "short", landscape: trip.landscape, ...(trip.rates ? { rates: trip.rates } : {}) }, trip.revision);
                relationship(id, "in", trip.parentId ? [trip.parentId] : []);
                break;
            }
            case LEGACY_STORES.tripItems: {
                const item = value as TripItem, state = (value: string) => value === "return-packed" ? "packed-for-home" : value;
                const old = previous?.kind === "carried" ? previous : undefined;
                const condition = item.state === "lost" ? { state: "lost", previous: old?.data.condition.state === "lost" ? old.data.condition.previous : state(old?.data.condition.state ?? item.previousState ?? "need") } : { state: state(item.state) };
                save(id, "carried", { thing: item.itemId, condition, quantity: item.quantity, maybe: item.maybe === true, toGet: item.toGet === true, acquired: item.acquiredDuringTrip, ...optional("spot", item.location), ...optional("notes", item.notes), order: item.position ?? old?.data.order ?? orderFor(item.tripId) }, item.revision, recordId(item.tripId));
                if (old && JSON.stringify(old.data.condition) !== JSON.stringify(condition)) transitions.push(id);
                const bag = bagFor(item);
                relationship(id, "in", bag ? [bag] : []);
                relationship(id, "at", item.placeId ? [item.placeId] : []);
                relationship(id, "with", item.personId ? [item.personId] : []);
                relationship(id, "for", item.intentIds ?? []);
                break;
            }
            case LEGACY_STORES.items: {
                const item = value as Item;
                save(id, "thing", { ...(previous?.kind === "thing" ? previous.data : { aliases: [] }), name: item.name, essential: item.essential === true, quantity: item.defaultQuantity ?? 1 }, item.revision);
                if (item.groupId && item.groupRevision) expect.set(recordId(item.groupId), item.groupRevision);
                const name = item.category.trim() || "Miscellaneous", key = libraryName(name);
                let group = groups.get(key);
                if (!group) { group = { id: uuid7(), name }; groups.set(key, group); save(group.id, "group", { name }, undefined); }
                putLinks.push({ from: id, role: "in", to: group.id, ...(item.guessed ? { suggested: true } : {}) });
                break;
            }
            case LEGACY_STORES.people: {
                const person = value as Person, old = previous?.kind === "person" ? previous.data : { aliases: [], contacts: [] };
                const contacts = [...old.contacts];
                for (const [kind, field] of [["phone", "phone"], ["email", "email"], ["link", "socialLink"], ["other", "otherContact"]] as const) {
                    const at = contacts.findIndex((contact) => contact.kind === kind), next = person[field];
                    if (next === undefined) { if (at >= 0) contacts.splice(at, 1); }
                    else if (at >= 0) contacts[at] = { ...contacts[at]!, kind, value: next };
                    else contacts.push({ kind, value: next });
                }
                save(id, "person", { name: person.name, aliases: old.aliases, contacts, ...optional("notes", person.notes) }, person.revision);
                break;
            }
            case LEGACY_STORES.places: save(id, "place", { ...(previous?.kind === "place" ? previous.data : { aliases: [] }), name: (value as DomainEntityMap["places"]).name }, value.revision); break;
            case LEGACY_STORES.expenseCategories: save(id, "category", { name: (value as DomainEntityMap["expenseCategories"]).name }, value.revision); break;
            case LEGACY_STORES.documents: {
                const document = value as Document, old = previous?.kind === "document" ? previous.data : undefined;
                save(id, "document", { name: document.title, type: document.kind, ...optional("number", document.referenceNumber), ...optional("url", document.externalUrl), ...optional("notes", document.notes), ...optional("expires", old?.expires), ...optional("reminderDays", old?.reminderDays) }, document.revision, document.reusable ? undefined : recordId(document.tripId));
                if (document.reusable && previous?.kind === "document" && previous.owner) {
                    const journey = byId.get(previous.owner)!;
                    expect.set(journey.id, journey.revision);
                    putLinks.push({ from: journey.id, role: "uses", to: id });
                }
                break;
            }
        }
    }
    return { put: [...put.values()], remove: [...remove], expect: [...expect].map(([id, revision]) => ({ id, revision })), putLinks, removeLinks, transitions };
}

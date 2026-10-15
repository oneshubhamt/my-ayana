import type { DomainEntityMap, Document, Item, Person, Trip, TripMoneySettings, ISOInstant } from "../domain";
import { ContractError } from "../domain/graph/codec";
import { recordId, uuid7, type UUID } from "../domain/graph/identity";
import { isLive, type GraphSnapshot, type StoredLink } from "../domain/graph/persistence";
import type { GraphRecord, RecordOf } from "../domain/graph/records";
import type { Revision } from "../domain/graph/clocks";
import { amountFromDecimal, amountToDecimal } from "../domain/graph/values";
import { LEGACY_STORES } from "../domain/storage";

/** Service collections, not physical stores. Each is projected from one graph authority. */
export const LIBRARY_COLLECTIONS = [LEGACY_STORES.trips, LEGACY_STORES.items, LEGACY_STORES.people, LEGACY_STORES.places, LEGACY_STORES.documents, LEGACY_STORES.expenseCategories, LEGACY_STORES.tripMoneySettings] as const;
export type LibraryCollection = typeof LIBRARY_COLLECTIONS[number];
export type LibraryViews = { readonly [K in LibraryCollection]: readonly DomainEntityMap[K][] };
export const isLibraryCollection = (name: string): name is LibraryCollection => (LIBRARY_COLLECTIONS as readonly string[]).includes(name);
export const libraryName = (name: string): string => name.trim().replace(/\s+/g, " ").toLocaleLowerCase();
const idAs = <T extends string>(id: string): T => id as unknown as T;
const optional = <K extends string, T>(key: K, value: T | undefined) => value === undefined ? {} : { [key]: value } as { [P in K]: T };
const metadata = (record: GraphRecord) => ({ createdAt: new Date(record.createdAt.milliseconds).toISOString() as ISOInstant, updatedAt: new Date(record.stamp.wall).toISOString() as ISOInstant, revision: record.revision });
export function overallBudget(records: readonly GraphRecord[], links: readonly StoredLink[], owner: UUID): RecordOf<"budget"> | undefined {
    return records.find((record): record is RecordOf<"budget"> => record.kind === "budget" && record.owner === owner && record.data.span === undefined && !links.some((link) => !link.deleted && link.from === record.id && link.role === "in"));
}

/** These view shapes serve existing screens; they are never written into separate library stores. */
export function projectLibrary(snapshot: Pick<GraphSnapshot, "records" | "links">): LibraryViews {
    const records = snapshot.records.filter(isLive), links = snapshot.links.filter((link) => !link.deleted);
    const byId = new Map(records.map((record) => [record.id, record]));
    const trips: Trip[] = [], items: Item[] = [], people: Person[] = [], documents: Document[] = [], places: DomainEntityMap["places"][] = [], expenseCategories: DomainEntityMap["expenseCategories"][] = [], tripMoneySettings: TripMoneySettings[] = [];
    for (const record of records) {
        const base = metadata(record);
        switch (record.kind) {
            case "journey": {
                trips.push({ ...base, id: idAs(record.id), name: record.data.name, kind: record.data.stay === "long" ? "extended" : "short", startDate: idAs(record.data.dates.first), endDate: idAs(record.data.dates.last), timeZone: idAs(record.data.zone) });
                const budget = overallBudget(records, links, record.id);
                tripMoneySettings.push({ ...base, tripId: idAs(record.id), currency: idAs(record.data.currency),
                    ...(budget ? { budgetAmount: Number(amountToDecimal(budget.data.limit)), budgetId: budget.id, budgetRevision: budget.revision } : {}) });
                break;
            }
            case "thing": {
                const link = links.find((link) => link.from === record.id && link.role === "in"), group = link && byId.get(recordId(link.to));
                items.push({ ...base, id: idAs(record.id), name: record.data.name, category: group?.kind === "group" ? group.data.name : "Miscellaneous",
                    ...(group ? { groupId: group.id, groupRevision: group.revision } : {}),
                    ...(record.data.essential ? { essential: true } : {}), ...(record.data.quantity !== 1 ? { defaultQuantity: record.data.quantity } : {}), ...(link?.suggested ? { guessed: true } : {}) });
                break;
            }
            case "person": {
                const first = (kind: "phone" | "email" | "link" | "other") => record.data.contacts.find((contact) => contact.kind === kind)?.value;
                people.push({ ...base, id: idAs(record.id), name: record.data.name, ...optional("phone", first("phone")), ...optional("email", first("email")), ...optional("socialLink", first("link")), ...optional("otherContact", first("other")), ...optional("notes", record.data.notes) });
                break;
            }
            case "place": places.push({ ...base, id: idAs(record.id), name: record.data.name }); break;
            case "category": expenseCategories.push({ ...base, id: idAs(record.id), name: record.data.name }); break;
            case "document": {
                const details = { ...base, id: idAs<Document["id"]>(record.id), title: record.data.name, kind: record.data.type as Document["kind"], ...optional("referenceNumber", record.data.number), ...optional("externalUrl", record.data.url), ...optional("notes", record.data.notes) };
                documents.push(record.owner ? { ...details, reusable: false, tripId: idAs(record.owner) } : { ...details, reusable: true });
                break;
            }
        }
    }
    return Object.freeze({ trips, items, people, places, documents, expenseCategories, tripMoneySettings });
}

export type LibraryWrite = { readonly kind: "put"; readonly storeName: LibraryCollection; readonly record: DomainEntityMap[LibraryCollection] } | { readonly kind: "delete"; readonly storeName: LibraryCollection; readonly key: IDBValidKey };
type Draft = { readonly id: UUID; readonly kind: GraphRecord["kind"]; readonly data: object; readonly owner?: UUID; readonly inbox: boolean };

/** Build one graph action from explicit service edits, preserving richer fields the screen doesn't edit. */
export function libraryAction(snapshot: GraphSnapshot, operations: readonly LibraryWrite[]) {
    const live = snapshot.records.filter(isLive), byId = new Map(live.map((record) => [record.id, record]));
    const put = new Map<UUID, Draft>(), remove = new Set<UUID>(), expect = new Map<UUID, Revision | null>();
    const putLinks: { from: UUID; role: "in" | "uses"; to: UUID; suggested?: boolean }[] = [];
    const groups = new Map(live.filter((record): record is RecordOf<"group"> => record.kind === "group").map((record) => [libraryName(record.data.name), { id: record.id, name: record.data.name }]));
    const save = (id: UUID, kind: GraphRecord["kind"], data: object, revision: Revision | undefined, owner?: UUID) => {
        expect.set(id, revision ?? null);
        put.set(id, { id, kind, data, inbox: byId.get(id)?.inbox ?? false, ...(owner ? { owner } : {}) });
    };
    for (const operation of operations) {
        if (operation.kind === "delete") {
            if (operation.storeName === LEGACY_STORES.tripMoneySettings) throw new ContractError("Journey money settings cannot be deleted independently of their journey.");
            const id = recordId(operation.key), previous = byId.get(id);
            const kind = { trips: "journey", items: "thing", people: "person", places: "place", documents: "document", expenseCategories: "category" }[operation.storeName];
            if (previous && previous.kind !== kind) throw new ContractError("The record does not belong to this library collection.");
            if (previous) { remove.add(id); expect.set(id, previous.revision); }
            continue;
        }
        const value = operation.record;
        if (operation.storeName === LEGACY_STORES.tripMoneySettings) {
            const settings = value as TripMoneySettings, owner = recordId(settings.tripId), journey = byId.get(owner);
            if (journey?.kind !== "journey") throw new ContractError("The journey no longer exists.");
            if (settings.currency !== journey.data.currency) save(owner, "journey", { ...journey.data, currency: settings.currency }, settings.revision);
            const budget = overallBudget(live, snapshot.links, owner);
            if (settings.budgetAmount === undefined) {
                if (budget) { remove.add(budget.id); expect.set(budget.id, settings.budgetRevision ?? null); }
            } else {
                const id = budget?.id ?? uuid7();
                save(id, "budget", { limit: amountFromDecimal(String(settings.budgetAmount), settings.currency) }, settings.budgetRevision, owner);
            }
            continue;
        }
        if (!("id" in value)) throw new ContractError("A library edit needs an identity.");
        const id = recordId(value.id), previous = byId.get(id);
        switch (operation.storeName) {
            case LEGACY_STORES.trips: {
                const trip = value as Trip;
                save(id, "journey", { ...(previous?.kind === "journey" ? previous.data : { rates: [], currency: snapshot.settings.find((row) => row.key === "defaultCurrency")?.value ?? "INR" }), name: trip.name, dates: { first: trip.startDate, last: trip.endDate }, zone: trip.timeZone, stay: trip.kind === "extended" ? "long" : "short" }, trip.revision);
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
    return { put: [...put.values()], remove: [...remove], expect: [...expect].map(([id, revision]) => ({ id, revision })), putLinks };
}

import type { PortableSettings, SettingKey } from "../../domain/graph/settings";
import type {
  AppSettingsRepository,
  DocumentRepository,
  EncounterRepository,
  ItineraryRepository,
  PersonRepository,
  TripRepository,
} from "../../data";
import type { Document, DocumentId, DocumentKind, Person, PersonId, Trip, TripId, ThemePreference } from "../../domain";
import { Records, Reusable, Text, normalizeTwoDecimalCurrencyCode } from "../foundation";
import type { DocumentCatalogEntry, DocumentInput, PeopleCatalogEntry, PersonInput } from "./models";
import { ResourceValidation, ResourceValidationError, oneOf } from "./validation";

type PersonDetails = Pick<Person, "phone" | "email" | "otherContact" | "socialLink" | "notes">;

export class PeopleService {
    constructor(
        private readonly people: PersonRepository,
        private readonly encounters: EncounterRepository,
        private readonly itinerary: ItineraryRepository,
    ) {}
    async catalog(): Promise<PeopleCatalogEntry[]> {
        const [people, encounters, itinerary] = await Promise.all([this.people.list(), this.encounters.list(), this.itinerary.list()]);
        const usage = new Map<PersonId, { trips: Set<TripId>; encounters: number; itinerary: number }>();
        const entryFor = (personId: PersonId) => {
            const entry = usage.get(personId) ?? { trips: new Set<TripId>(), encounters: 0, itinerary: 0 };
            usage.set(personId, entry);
            return entry;
        };
        encounters.forEach((encounter) => { const entry = entryFor(encounter.personId); entry.trips.add(encounter.tripId); entry.encounters += 1; });
        itinerary.forEach((event) => event.personIds.forEach((personId) => { const entry = entryFor(personId); entry.trips.add(event.tripId); entry.itinerary += 1; }));
        return people.map((person) => {
            const personUsage = usage.get(person.id);
            return { person, tripCount: personUsage?.trips.size ?? 0, encounterCount: personUsage?.encounters ?? 0, itineraryCount: personUsage?.itinerary ?? 0 };
        }).sort((a, b) => Text.compare(a.person.name, b.person.name));
    }
    async create(input: PersonInput): Promise<Person> {
        const { name, details } = this.normalize(input);
        const timestamp = Records.now();
        const person = Records.patch<Person>({ id: Records.createId<PersonId>("person"), name, createdAt: timestamp, updatedAt: timestamp }, details);
        await this.people.save(person);
        return Records.require(this.people.get(person.id), "Person not found.");
    }
    /** The people with these names: someone already known is found again, anyone new is added. */
    async idsFor(names: readonly string[]): Promise<PersonId[]> {
        const known = await this.people.list();
        const ids: PersonId[] = [];
        for (const raw of names) {
            const name = ResourceValidation.requiredName(raw, 120, "Add the person's name.");
            const match = known.find((person) => Text.key(person.name) === Text.key(name));
            const person = match ?? await this.create({ name });
            if (!match) known.push(person);
            if (!ids.includes(person.id)) ids.push(person.id);
        }
        return ids;
    }
    /** Someone's phone number or email, kept with them: someone known is found again, anyone new is added. */
    async keepContact(name: string, contact: { readonly phone?: string; readonly email?: string }, detail?: string): Promise<Person> {
        const [id] = await this.idsFor([name]);
        const { id: _, createdAt: __, updatedAt: ___, ...kept } = await Records.require(this.people.get(id as PersonId), "Person not found.");
        // A detail said with the number ("hotel staff") is kept as their note, unless they have one already.
        return this.update(id as PersonId, { ...kept, ...contact, ...(detail && !kept.notes ? { notes: detail } : {}) });
    }
    async update(id: PersonId, input: PersonInput): Promise<Person> {
        const existing = await Records.require(this.people.get(id), "Person not found.");
        const { name, details } = this.normalize(input);
        const person = Records.patch(existing, { name, ...details, updatedAt: Records.now() });
        await this.people.save(person);
        return Records.require(this.people.get(person.id), "Person not found.");
    }
    async delete(id: PersonId): Promise<void> {
        const [encounters, itinerary] = await Promise.all([this.encounters.list(), this.itinerary.list()]);
        if (encounters.some((entry) => entry.personId === id) || itinerary.some((event) => event.personIds.includes(id)))
            throw new ResourceValidationError("This person is still referenced by a trip. Remove those trip relationships before deleting the permanent contact.");
        await this.people.delete(id);
    }
    private normalize(input: PersonInput): { name: string; details: { [K in keyof PersonDetails]: PersonDetails[K] | undefined } } {
        const name = ResourceValidation.requiredName(input.name, 120, "Add the person's name.");
        const email = ResourceValidation.optionalText(input.email, 180, "Keep the email under 180 characters.");
        if (email && !/^\S+@\S+\.\S+$/.test(email)) throw new ResourceValidationError("Enter a valid email address or leave it blank.");
        const socialLink = ResourceValidation.optionalText(input.socialLink, 500, "Keep the social link under 500 characters.", false);
        if (socialLink && !/^https?:\/\//i.test(socialLink)) throw new ResourceValidationError("Social links must start with http:// or https://.");
        return {
            name,
            details: {
                phone: ResourceValidation.optionalText(input.phone, 80, "Keep the phone number under 80 characters."),
                email,
                otherContact: ResourceValidation.optionalText(input.otherContact, 240, "Keep other contact details under 240 characters."),
                socialLink,
                notes: ResourceValidation.optionalText(input.notes, 1500, "Keep person notes under 1,500 characters.", false),
            },
        };
    }
}

const DOCUMENT_KINDS: readonly DocumentKind[] = ["passport", "ticket", "booking", "insurance", "permit", "other"];
type DocumentLifecycle = { readonly reusable: true } | { readonly reusable: false; readonly tripId: TripId };
type DocumentDetails = Pick<Document, "referenceNumber" | "externalUrl" | "notes">;

export class DocumentService {
    constructor(
        private readonly documents: DocumentRepository,
        private readonly itinerary: ItineraryRepository,
        private readonly trips: TripRepository,
    ) {}
    list(): Promise<Document[]> {
        return this.documents.list();
    }
    async catalog(): Promise<DocumentCatalogEntry[]> {
        const [documents, itinerary, trips] = await Promise.all([this.documents.list(), this.itinerary.list(), this.trips.list()]);
        const usage = new Map<DocumentId, { trips: Set<TripId>; itinerary: number }>();
        itinerary.forEach((event) => event.documentIds.forEach((documentId) => {
            const entry = usage.get(documentId) ?? { trips: new Set<TripId>(), itinerary: 0 };
            entry.trips.add(event.tripId);
            entry.itinerary += 1;
            usage.set(documentId, entry);
        }));
        const tripById = new Map<TripId, Trip>(trips.map((trip) => [trip.id, trip]));
        return documents.map((document): DocumentCatalogEntry => {
            const documentUsage = usage.get(document.id);
            const ownerTrip = document.reusable === false ? tripById.get(document.tripId) : undefined;
            return {
                document,
                scope: document.reusable === false ? "trip" : "global",
                ...(ownerTrip ? { ownerTrip } : {}),
                tripCount: documentUsage?.trips.size ?? 0,
                itineraryCount: documentUsage?.itinerary ?? 0,
            };
        }).sort((a, b) => Text.compare(a.document.title, b.document.title));
    }
    async create(input: DocumentInput): Promise<Document> {
        const [normalized, lifecycle, existing] = await Promise.all([
            Promise.resolve(this.normalize(input)),
            this.normalizeLifecycle(input),
            this.documents.list(),
        ]);
        this.assertUnique(existing, lifecycle, normalized.title);
        const timestamp = Records.now();
        const id = Records.createId<DocumentId>("document");
        const base: Document = lifecycle.reusable
            ? { id, title: normalized.title, kind: normalized.kind, reusable: true, createdAt: timestamp, updatedAt: timestamp }
            : { id, title: normalized.title, kind: normalized.kind, reusable: false, tripId: lifecycle.tripId, createdAt: timestamp, updatedAt: timestamp };
        const document = Records.patch(base, normalized.details);
        await this.documents.save(document);
        return Records.require(this.documents.get(document.id), "Document not found.");
    }
    createTripDocument(tripId: TripId, input: Omit<DocumentInput, "reusable" | "tripId">): Promise<Document> {
        return this.create({ ...input, reusable: false, tripId });
    }
    async update(id: DocumentId, input: DocumentInput): Promise<Document> {
        const existing = await Records.require(this.documents.get(id), "Document not found.");
        const normalized = this.normalize(input);
        const lifecycle: DocumentLifecycle = existing.reusable === false ? { reusable: false, tripId: existing.tripId } : { reusable: true };
        this.assertUnique(await this.documents.list(), lifecycle, normalized.title, id);
        const document = Records.patch(existing, { title: normalized.title, kind: normalized.kind, ...normalized.details, updatedAt: Records.now() });
        await this.documents.save(document);
        return Records.require(this.documents.get(document.id), "Document not found.");
    }
    /** Keeps the same document identity and leaves its journey a uses link, atomically. */
    async makeReusable(id: DocumentId): Promise<Document> {
        const existing = await Records.require(this.documents.get(id), "Document not found.");
        if (existing.reusable) return existing;
        this.assertUnique(await this.documents.list(), { reusable: true }, existing.title, id);
        const { tripId: _owner, ...details } = existing;
        await this.documents.save({ ...details, reusable: true });
        return Records.require(this.documents.get(id), "Document not found.");
    }
    async prepareForItinerary(tripId: TripId, titles: readonly string[]): Promise<{ ids: DocumentId[]; created: Document[] }> {
        if (titles.length === 0)
            return { ids: [], created: [] };
        if (!(await this.trips.get(tripId)))
            throw new ResourceValidationError("Trip not found for related documents.");
        const documents = await this.documents.list();
        const index = (records: readonly Document[]) => Reusable.indexByName(records, (document) => document.title);
        const tripDocuments = index(documents.filter((document) => document.reusable === false && document.tripId === tripId));
        const reusableDocuments = index(documents.filter((document) => document.reusable !== false));
        const ids: DocumentId[] = [], created: Document[] = [];
        for (const title of titles) {
            const key = Text.key(title);
            const existing = tripDocuments.get(key) ?? reusableDocuments.get(key);
            if (existing) {
                ids.push(existing.id);
                continue;
            }
            const normalized = this.normalize({ title, kind: "other" });
            const timestamp = Records.now();
            const document: Document = { id: Records.createId<DocumentId>("document"), title: normalized.title, kind: normalized.kind, tripId, reusable: false, createdAt: timestamp, updatedAt: timestamp };
            tripDocuments.set(key, document);
            ids.push(document.id); created.push(document);
        }
        return { ids, created };
    }
    async delete(id: DocumentId): Promise<void> {
        if ((await this.itinerary.list()).some((event) => event.documentIds.includes(id)))
            throw new ResourceValidationError("This document is still linked to an itinerary event. Remove that relationship before deleting the document record.");
        await this.documents.delete(id);
    }
    private normalize(input: DocumentInput): { title: string; kind: DocumentKind; details: { [K in keyof DocumentDetails]: DocumentDetails[K] | undefined } } {
        const kind = oneOf(input.kind ?? "other", DOCUMENT_KINDS, () => new ResourceValidationError("Choose a valid document type."));
        const title = ResourceValidation.requiredName(input.title, 180, "Add a document title.");
        const rawUrl = ResourceValidation.optionalText(input.externalUrl, 1000, "Keep the link under 1,000 characters.", false);
        let externalUrl: string | undefined;
        if (rawUrl) {
            let url: URL;
            try { url = new URL(rawUrl); }
            catch { throw new ResourceValidationError("Enter a valid http or https link."); }
            if (url.protocol !== "http:" && url.protocol !== "https:") throw new ResourceValidationError("Document links must use http or https.");
            externalUrl = url.toString();
        }
        return {
            title,
            kind,
            details: {
                referenceNumber: ResourceValidation.optionalText(input.referenceNumber, 180, "Keep the reference under 180 characters."),
                externalUrl,
                notes: ResourceValidation.optionalText(input.notes, 1500, "Keep document notes under 1,500 characters.", false),
            },
        };
    }
    private async normalizeLifecycle(input: DocumentInput): Promise<DocumentLifecycle> {
        if (input.reusable !== false)
            return { reusable: true };
        const tripId = String(input.tripId ?? "").trim() as TripId;
        if (!tripId)
            throw new ResourceValidationError("Choose a trip for a trip-specific document.");
        if (!(await this.trips.get(tripId)))
            throw new ResourceValidationError("Choose a valid trip for this document.");
        return { reusable: false, tripId };
    }
    private sameScope(document: Document, lifecycle: DocumentLifecycle): boolean {
        if (lifecycle.reusable)
            return document.reusable !== false;
        return document.reusable === false && document.tripId === lifecycle.tripId;
    }
    private assertUnique(documents: readonly Document[], lifecycle: DocumentLifecycle, title: string, exceptId?: DocumentId): void {
        ResourceValidation.unique(
            documents.filter((document) => this.sameScope(document, lifecycle)).map((document) => ({ id: document.id, name: document.title })),
            title,
            exceptId,
        );
    }
}

export class SettingsService {
    constructor(private readonly settings: AppSettingsRepository) {}
    preferences(): Promise<PortableSettings> { return this.settings.preferences(); }
    getPreference<K extends SettingKey>(key: K): Promise<PortableSettings[K]> { return this.settings.getPreference(key); }
    setPreference<K extends SettingKey>(key: K, value: PortableSettings[K]): Promise<void> { return this.settings.setPreference(key, value); }
    getTheme(): Promise<ThemePreference> { return this.settings.getTheme(); }
    setTheme(value: ThemePreference): Promise<void> { return this.settings.setTheme(value); }
    onChange(listener: () => void): () => void { return this.settings.onChange(listener); }
    getDefaultCurrency(): Promise<string> { return this.settings.getDefaultCurrency(); }
    async setDefaultCurrency(value: string): Promise<string> {
        const currency = normalizeTwoDecimalCurrencyCode(value);
        if (!currency) throw new ResourceValidationError("Use a supported three-letter currency with two decimal places, such as INR, USD or EUR.");
        await this.settings.setDefaultCurrency(currency);
        return currency;
    }
}

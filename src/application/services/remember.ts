import type { MemoryRepository, MemoryEdit, NoteEdit } from "../../data/memories";
import type { MomentData, WritingSession } from "../../domain/graph/temporal-payloads";
import type {
  EncounterRepository,
  JournalRepository,
  PersonRepository,
  PlaceRepository,
  PlaceVisitRepository,
  TripRepository,
} from "../../data";
import type {
  Encounter,
  EncounterId,
  ISODate,
  ISOInstant,
  JournalEntry,
  JournalEntryId,
  JournalEntryType,
  Person,
  PersonId,
  Place,
  PlaceId,
  PlaceVisit,
  PlaceVisitId,
  TripId,
} from "../../domain";
import { Dates, Records, Time, Text } from "../foundation";
import { TripSelectors } from "../selectors";
import type { EncounterInput, JournalInput, PlaceVisitInput, RememberCatalog } from "./models";
import { oneOf } from "./validation";
import { instantMilliseconds } from "../../domain/graph/record-values";

type RegularJournalType = Exclude<JournalEntryType, "final-reflection">;
const JOURNAL_TYPES: readonly RegularJournalType[] = ["journal", "note", "decision", "reflection"];
type Optionals<T, K extends keyof T> = { readonly [P in K]: T[P] | undefined };

class RememberValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "RememberValidationError";
    }
}

interface NormalizedPerson extends Optionals<Person, "phone" | "email" | "otherContact" | "socialLink" | "notes"> {
    readonly personId?: PersonId;
    readonly name?: string;
}
type NormalizedEncounter = { readonly person: NormalizedPerson } & Optionals<Encounter, "occurredAt" | "place" | "context" | "notes" | "followUpNote">;
type NormalizedPlaceVisit = { readonly placeId?: PlaceId; readonly name?: string } & Optionals<PlaceVisit, "occurredAt" | "context" | "notes">;

export class RememberService {
    constructor(
        private readonly journal: JournalRepository,
        private readonly people: PersonRepository,
        private readonly encounters: EncounterRepository,
        private readonly places: PlaceRepository,
        private readonly placeVisits: PlaceVisitRepository,
        private readonly tripRepository: TripRepository,
        private readonly memories: MemoryRepository,
    ) {}
    private writing: () => WritingSession | undefined = () => undefined;
    observeWritingWith(provider: () => WritingSession | undefined): void { this.writing = provider; }
    writingObservation(): WritingSession | undefined { return this.writing(); }
    private async saveJournal(entry: JournalEntry, creating = false) {
        const first = { milliseconds: instantMilliseconds(entry.occurredAt), zone: Time.systemTimeZone() as string as WritingSession["first"]["zone"] };
        const writing = this.writing() ?? (creating ? { first, last: first } : undefined);
        await this.memories.saveNote({ id: entry.id, ...(entry.revision ? { revision: entry.revision } : {}), owner: entry.tripId, text: entry.content, type: entry.type, pinned: !!entry.pinnedToToday, importantUntil: entry.importantUntil ?? null, ...(writing ? { writing } : {}) });
    }
    saveNote(input: NoteEdit) { return this.memories.saveNote(input); }
    saveMoment(data: MomentData, input?: MemoryEdit) { return this.memories.saveMoment(data, input); }
    undo(id: import("../../domain/graph/identity").UUID) { return this.memories.undo(id); }
    async catalog(tripId: TripId): Promise<RememberCatalog> {
        const [journalEntries, encounters, people, placeVisits, places, trip] = await Promise.all([
            this.journal.listForTrip(tripId),
            this.encounters.listForTrip(tripId),
            this.people.list(),
            this.placeVisits.listForTrip(tripId),
            this.places.list(),
            this.tripRepository.get(tripId),
        ]);
        return TripSelectors.selectRemember({ journalEntries, encounters, people, placeVisits, places }, trip ?? { timeZone: Time.systemTimeZone() });
    }
    async createJournalEntry(tripId: TripId, input: JournalInput): Promise<JournalEntry> {
        const { pinnedToToday, importantUntil, ...normalized } = this.normalizeJournal(input, await this.timeZoneForTrip(tripId));
        const timestamp = Records.now();
        const entry = Records.patch<JournalEntry>(
            { id: Records.createId<JournalEntryId>("journal"), tripId, ...normalized, createdAt: timestamp, updatedAt: timestamp },
            { pinnedToToday: pinnedToToday || undefined, importantUntil },
        );
        await this.saveJournal(entry, true);
        return (await this.journal.get(entry.id))!;
    }
    async updateJournalEntry(id: JournalEntryId, input: JournalInput): Promise<JournalEntry> {
        const existing = await Records.require(this.journal.get(id), "Journal entry not found.");
        if (existing.type === "final-reflection")
            throw new RememberValidationError("Edit the final reflection in its dedicated field.");
        const { pinnedToToday, ...normalized } = this.normalizeJournal(input, await this.timeZoneForTrip(existing.tripId), existing.content === "");
        const entry = Records.patch(existing, { revision: input.revision ?? existing.revision, ...normalized, pinnedToToday: pinnedToToday || undefined, updatedAt: Records.now() });
        await this.saveJournal(entry);
        return (await this.journal.get(entry.id))!;
    }
    deleteJournalEntry(id: JournalEntryId): Promise<void> { return this.journal.delete(id); }
    async saveFinalReflection(tripId: TripId, contentValue: string, expected?: Pick<JournalEntry, "id" | "revision"> | null): Promise<JournalEntry> {
        const content = this.requiredText(contentValue, 1_000_000, "Write a final reflection before saving it.", "Keep the final reflection under 1,000,000 characters.", false);
        const entries = await this.journal.listForTrip(tripId);
        const existing = entries.find((entry) => entry.type === "final-reflection");
        if (expected === null && existing || expected && existing?.id !== expected.id) throw new RememberValidationError("The final reflection changed. Reopen it before saving.");
        const timestamp = Records.now();
        const entry: JournalEntry = existing
            ? { ...existing, ...(expected?.revision ? { revision: expected.revision } : {}), content, updatedAt: timestamp }
            : { id: Records.createId<JournalEntryId>("reflection"), tripId, type: "final-reflection", content, occurredAt: timestamp, createdAt: timestamp, updatedAt: timestamp };
        await this.saveJournal(entry, !existing);
        return (await this.journal.get(entry.id))!;
    }
    async createEncounter(tripId: TripId, input: EncounterInput): Promise<Encounter> {
        const { person: personInput, ...details } = this.normalizeEncounter(input, await this.timeZoneForTrip(tripId));
        const personState = await this.resolvePerson(personInput);
        const timestamp = Records.now();
        const encounter = Records.patch<Encounter>(
            { id: Records.createId<EncounterId>("encounter"), tripId, personId: personState.record.id, createdAt: timestamp, updatedAt: timestamp },
            details,
        );
        await this.saveEncounter(encounter, personState);
        return (await this.encounters.get(encounter.id))!;
    }
    async updateEncounter(id: EncounterId, input: EncounterInput): Promise<Encounter> {
        const existing = await Records.require(this.encounters.get(id), "Encounter not found.");
        const { person: personInput, ...details } = this.normalizeEncounter(input, await this.timeZoneForTrip(existing.tripId));
        const personState = await this.resolvePerson(personInput);
        // Once you've written into a meeting it's yours: unticking its plan no longer takes it back.
        const encounter = Records.patch(existing, { revision: input.revision ?? existing.revision, personId: personState.record.id, ...(existing.personIds ? { personIds: existing.personIds.map((person) => person === existing.personId ? personState.record.id : person) } : {}), ...details, updatedAt: Records.now() });
        await this.saveEncounter(encounter, personState);
        return (await this.encounters.get(encounter.id))!;
    }
    deleteEncounter(id: EncounterId): Promise<void> { return this.encounters.delete(id); }
    async createPlaceVisit(tripId: TripId, input: PlaceVisitInput): Promise<PlaceVisit> {
        const { placeId, name, ...details } = this.normalizePlaceVisit(input, await this.timeZoneForTrip(tripId));
        const placeState = await this.resolvePlace(placeId, name);
        const timestamp = Records.now();
        const visit = Records.patch<PlaceVisit>(
            { id: Records.createId<PlaceVisitId>("visit"), tripId, placeId: placeState.record.id, createdAt: timestamp, updatedAt: timestamp },
            details,
        );
        await this.placeVisits.saveWithLifecycle(visit, placeState.created ? placeState.record : undefined);
        return (await this.placeVisits.get(visit.id))!;
    }
    async updatePlaceVisit(id: PlaceVisitId, input: PlaceVisitInput): Promise<PlaceVisit> {
        const existing = await Records.require(this.placeVisits.get(id), "Place visit not found.");
        const { placeId, name, ...details } = this.normalizePlaceVisit(input, await this.timeZoneForTrip(existing.tripId));
        const placeState = await this.resolvePlace(placeId, name);
        const visit = Records.patch(existing, { revision: input.revision ?? existing.revision, placeId: placeState.record.id, ...details, updatedAt: Records.now() });
        await this.placeVisits.saveWithLifecycle(visit, placeState.created ? placeState.record : undefined);
        return (await this.placeVisits.get(visit.id))!;
    }
    async deletePlaceVisit(id: PlaceVisitId): Promise<void> {
        const visit = await this.placeVisits.get(id);
        if (visit)
            await this.placeVisits.deleteWithLifecycle(visit);
    }
    private async saveEncounter(encounter: Encounter, personState: { record: Person; created: boolean }): Promise<void> {
        if (personState.created)
            await this.encounters.saveWithNewPerson(personState.record, encounter);
        else
            await this.encounters.save(encounter);
    }
    private normalizeJournal(input: JournalInput, timeZone: string, allowEmpty = false): {
        type: RegularJournalType; content: string; occurredAt: ISOInstant; pinnedToToday: boolean; importantUntil: ISODate | undefined;
    } {
        const type = oneOf(input.type, JOURNAL_TYPES, () => new RememberValidationError("Choose a valid journal entry type."));
        const content = allowEmpty && !input.content?.trim() ? "" : this.requiredText(input.content, 1_000_000, "Write something worth keeping.", "Keep the entry under 1,000,000 characters.", false);
        const occurredAt = this.optionalDateTime(input.occurredAtLocal, timeZone) ?? Records.now();
        const rawImportantUntil = input.importantUntil?.trim();
        let importantUntil: ISODate | undefined;
        if (rawImportantUntil) {
            if (!Dates.isIsoDate(rawImportantUntil))
                throw new RememberValidationError("Choose a valid important-until date.");
            importantUntil = rawImportantUntil;
        }
        return { type, content, occurredAt, pinnedToToday: Boolean(input.pinnedToToday), importantUntil };
    }
    private normalizeEncounter(input: EncounterInput, timeZone: string): NormalizedEncounter {
        const personId = input.personId?.trim() as PersonId | undefined;
        const email = this.optionalText(input.email, 180, "Keep the email under 180 characters.");
        if (email && !/^\S+@\S+\.\S+$/.test(email))
            throw new RememberValidationError("Enter a valid email address or leave it blank.");
        const socialLink = this.optionalText(input.socialLink, 500, "Keep the social link under 500 characters.", false);
        if (socialLink && !/^https?:\/\//i.test(socialLink))
            throw new RememberValidationError("Social links must start with http:// or https://.");
        const person: NormalizedPerson = {
            ...(personId
                ? { personId }
                : { name: this.requiredText(input.name, 120, "Add the person's name or choose a saved person.", "Keep the name under 120 characters.", true) }),
            phone: this.optionalText(input.phone, 80, "Keep the phone number under 80 characters."),
            email,
            otherContact: this.optionalText(input.otherContact, 240, "Keep other contact details under 240 characters."),
            socialLink,
            notes: this.optionalText(input.personNotes, 1500, "Keep person notes under 1,500 characters.", false),
        };
        return {
            person,
            occurredAt: this.optionalDateTime(input.occurredAtLocal, timeZone),
            place: this.optionalText(input.place, 180, "Keep where you met under 180 characters."),
            context: this.optionalText(input.context, 500, "Keep the context under 500 characters."),
            notes: this.optionalText(input.notes, 1500, "Keep encounter notes under 1,500 characters.", false),
            followUpNote: this.optionalText(input.followUpNote, 500, "Keep the follow-up note under 500 characters.", false),
        };
    }
    private normalizePlaceVisit(input: PlaceVisitInput, timeZone: string): NormalizedPlaceVisit {
        const placeId = input.placeId?.trim() as PlaceId | undefined;
        return {
            ...(placeId
                ? { placeId }
                : { name: this.requiredText(input.name, 180, "Add the place name or choose a saved place.", "Keep the place name under 180 characters.", true) }),
            occurredAt: this.optionalDateTime(input.occurredAtLocal, timeZone),
            context: this.optionalText(input.context, 500, "Keep the context under 500 characters."),
            notes: this.optionalText(input.notes, 1500, "Keep place notes under 1,500 characters.", false),
        };
    }
    private async resolvePerson(input: NormalizedPerson): Promise<{ record: Person; created: boolean }> {
        const { personId, name, ...details } = input;
        if (personId) {
            const person = await this.people.get(personId);
            if (!person)
                throw new RememberValidationError("Choose a valid saved person or create a new one.");
            return { record: person, created: false };
        }
        // Meeting someone again: the same name is the same person, not a second copy.
        const known = name ? (await this.people.list()).find((person) => Text.key(person.name) === Text.key(name)) : undefined;
        if (known) return { record: known, created: false };
        const timestamp = Records.now();
        const person = Records.patch<Person>({ id: Records.createId<PersonId>("person"), name: name ?? "", createdAt: timestamp, updatedAt: timestamp }, details);
        return { record: person, created: true };
    }
    private async resolvePlace(placeId: PlaceId | undefined, name: string | undefined): Promise<{ record: Place; created: boolean }> {
        if (placeId) {
            const place = await this.places.get(placeId);
            if (!place)
                throw new RememberValidationError("Choose a valid saved place or create a new one.");
            return { record: place, created: false };
        }
        const matches = name ? (await this.places.list()).filter((place) => Text.key(place.name) === Text.key(name)) : [];
        if (matches.length === 1) return { record: matches[0]!, created: false };
        const timestamp = Records.now();
        return { record: { id: Records.createId<PlaceId>("place"), name: name ?? "", createdAt: timestamp, updatedAt: timestamp }, created: true };
    }
    private optionalDateTime(value: string | undefined, timeZone: string): ISOInstant | undefined {
        return Dates.optionalLocalDateTimeToIso(value, timeZone, "Choose a valid date and time for this trip's time zone.", (message) => new RememberValidationError(message));
    }
    private async timeZoneForTrip(tripId: TripId): Promise<string> {
        const trip = await Records.require(this.tripRepository.get(tripId), "Trip not found.");
        return trip.timeZone ?? Time.systemTimeZone();
    }
    private requiredText(value: string | undefined, max: number, emptyMessage: string, longMessage: string, collapseWhitespace: boolean): string {
        return Text.required(value, max, emptyMessage, longMessage, (message) => new RememberValidationError(message), collapseWhitespace);
    }
    private optionalText(value: string | undefined, max: number, longMessage: string, collapseWhitespace = true): string | undefined {
        return Text.optional(value, max, longMessage, (message) => new RememberValidationError(message), collapseWhitespace);
    }
}

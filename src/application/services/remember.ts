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
  ItineraryEvent,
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
import { Dates, Records, Temporal, Text } from "../foundation";
import { TripSelectors } from "../selectors";
import type { EncounterInput, JournalInput, PlaceVisitInput, RememberCatalog } from "./models";
import { oneOf } from "./validation";

type RegularJournalType = Exclude<JournalEntryType, "final-reflection">;
const JOURNAL_TYPES: readonly RegularJournalType[] = ["journal", "note", "decision", "reflection"];
type Optionals<T, K extends keyof T> = { readonly [P in K]: T[P] | undefined };

export class RememberValidationError extends Error {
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
    ) {}
    async catalog(tripId: TripId): Promise<RememberCatalog> {
        const [journalEntries, encounters, people, placeVisits, places, trip] = await Promise.all([
            this.journal.listForTrip(tripId),
            this.encounters.listForTrip(tripId),
            this.people.list(),
            this.placeVisits.listForTrip(tripId),
            this.places.list(),
            this.tripRepository.get(tripId),
        ]);
        return TripSelectors.selectRemember({ journalEntries, encounters, people, placeVisits, places }, trip ?? { timeZone: Temporal.systemTimeZone() });
    }
    journalEntry(id: JournalEntryId): Promise<JournalEntry | undefined> {
        return this.journal.get(id);
    }
    async createJournalEntry(tripId: TripId, input: JournalInput): Promise<JournalEntry> {
        const { pinnedToToday, importantUntil, ...normalized } = this.normalizeJournal(input, await this.timeZoneForTrip(tripId));
        const timestamp = Records.now();
        const entry = Records.patch<JournalEntry>(
            { id: Records.createId<JournalEntryId>("journal"), tripId, ...normalized, createdAt: timestamp, updatedAt: timestamp },
            { pinnedToToday: pinnedToToday || undefined, importantUntil },
        );
        await this.journal.save(entry);
        return entry;
    }
    async updateJournalEntry(id: JournalEntryId, input: JournalInput): Promise<JournalEntry> {
        const existing = await Records.require(this.journal.get(id), "Journal entry not found.");
        if (existing.type === "final-reflection")
            throw new RememberValidationError("Edit the final reflection in its dedicated field.");
        const { pinnedToToday, ...normalized } = this.normalizeJournal(input, await this.timeZoneForTrip(existing.tripId));
        const entry = Records.patch(existing, { ...normalized, pinnedToToday: pinnedToToday || undefined, updatedAt: Records.now() });
        await this.journal.save(entry);
        return entry;
    }
    deleteJournalEntry(id: JournalEntryId): Promise<void> { return this.journal.delete(id); }
    async saveFinalReflection(tripId: TripId, contentValue: string): Promise<JournalEntry> {
        const content = this.requiredText(contentValue, 6000, "Write a final reflection before saving it.", "Keep the final reflection under 6,000 characters.", false);
        const entries = await this.journal.listForTrip(tripId);
        const existing = entries.find((entry) => entry.type === "final-reflection");
        const timestamp = Records.now();
        const entry: JournalEntry = existing
            ? { ...existing, content, updatedAt: timestamp }
            : { id: Records.createId<JournalEntryId>("reflection"), tripId, type: "final-reflection", content, occurredAt: timestamp, createdAt: timestamp, updatedAt: timestamp };
        await this.journal.save(entry);
        return entry;
    }
    encounterEntry(id: EncounterId): Promise<Encounter | undefined> { return this.encounters.get(id); }
    async createEncounter(tripId: TripId, input: EncounterInput): Promise<Encounter> {
        const { person: personInput, ...details } = this.normalizeEncounter(input, await this.timeZoneForTrip(tripId));
        const personState = await this.resolvePerson(personInput);
        const timestamp = Records.now();
        const encounter = Records.patch<Encounter>(
            { id: Records.createId<EncounterId>("encounter"), tripId, personId: personState.record.id, createdAt: timestamp, updatedAt: timestamp },
            details,
        );
        await this.saveEncounter(encounter, personState);
        return encounter;
    }
    async updateEncounter(id: EncounterId, input: EncounterInput): Promise<Encounter> {
        const existing = await Records.require(this.encounters.get(id), "Encounter not found.");
        const { person: personInput, ...details } = this.normalizeEncounter(input, await this.timeZoneForTrip(existing.tripId));
        const personState = await this.resolvePerson(personInput);
        // Once you've written into a meeting it's yours: unticking its plan no longer takes it back.
        const encounter = Records.patch(existing, { personId: personState.record.id, ...details, fromPlanId: undefined, updatedAt: Records.now() });
        await this.saveEncounter(encounter, personState);
        return encounter;
    }
    deleteEncounter(id: EncounterId): Promise<void> { return this.encounters.delete(id); }
    /**
     * A plan with people in it has happened: everyone on it who hasn't been met yet on this
     * journey is now met, at the plan's time and place. Meeting someone twice stays one face.
     */
    async meetFromPlan(event: ItineraryEvent): Promise<number> {
        if (!event.personIds.length) return 0;
        const met = new Set((await this.encounters.listForTrip(event.tripId)).map((encounter) => encounter.personId));
        let added = 0;
        for (const personId of event.personIds) {
            if (met.has(personId) || !(await this.people.get(personId))) continue;
            const timestamp = Records.now();
            await this.encounters.save(Records.patch<Encounter>(
                { id: Records.createId<EncounterId>("encounter"), tripId: event.tripId, personId, createdAt: timestamp, updatedAt: timestamp },
                { occurredAt: event.startsAt, place: event.location, context: event.title, fromPlanId: event.id },
            ));
            met.add(personId);
            added += 1;
        }
        return added;
    }
    /**
     * The plan was unticked: the meetings its tick recorded are taken back, so those faces are
     * expected again. A meeting you've since written into (a note, a follow-up, a change) stays.
     */
    async unmeetFromPlan(event: ItineraryEvent): Promise<number> {
        const recorded = (await this.encounters.listForTrip(event.tripId))
            .filter((encounter) => encounter.fromPlanId === event.id);
        for (const encounter of recorded) await this.encounters.delete(encounter.id);
        return recorded.length;
    }
    async personForEncounter(id: EncounterId): Promise<Person | undefined> {
        const encounter = await this.encounters.get(id);
        return encounter ? this.people.get(encounter.personId) : undefined;
    }
    placeVisit(id: PlaceVisitId): Promise<PlaceVisit | undefined> { return this.placeVisits.get(id); }
    async createPlaceVisit(tripId: TripId, input: PlaceVisitInput): Promise<PlaceVisit> {
        const { placeId, name, ...details } = this.normalizePlaceVisit(input, await this.timeZoneForTrip(tripId));
        const placeState = await this.resolvePlace(placeId, name);
        const timestamp = Records.now();
        const visit = Records.patch<PlaceVisit>(
            { id: Records.createId<PlaceVisitId>("visit"), tripId, placeId: placeState.record.id, createdAt: timestamp, updatedAt: timestamp },
            details,
        );
        await this.placeVisits.saveWithLifecycle(visit, placeState.created ? placeState.record : undefined);
        return visit;
    }
    async updatePlaceVisit(id: PlaceVisitId, input: PlaceVisitInput): Promise<PlaceVisit> {
        const existing = await Records.require(this.placeVisits.get(id), "Place visit not found.");
        const { placeId, name, ...details } = this.normalizePlaceVisit(input, await this.timeZoneForTrip(existing.tripId));
        const placeState = await this.resolvePlace(placeId, name);
        const visit = Records.patch(existing, { placeId: placeState.record.id, ...details, updatedAt: Records.now() });
        await this.placeVisits.saveWithLifecycle(visit, placeState.created ? placeState.record : undefined, existing.placeId);
        return visit;
    }
    async deletePlaceVisit(id: PlaceVisitId): Promise<void> {
        const visit = await this.placeVisits.get(id);
        if (visit)
            await this.placeVisits.deleteWithLifecycle(visit);
    }
    async placeForVisit(id: PlaceVisitId): Promise<Place | undefined> {
        const visit = await this.placeVisits.get(id);
        return visit ? this.places.get(visit.placeId) : undefined;
    }
    journalTypeLabel(type: JournalEntryType | string): string {
        if (type === "journal") return "Journal";
        if (type === "note") return "Note";
        if (type === "decision") return "Decision";
        if (type === "reflection") return "Reflection";
        return "Final reflection";
    }
    private async saveEncounter(encounter: Encounter, personState: { record: Person; created: boolean }): Promise<void> {
        if (personState.created)
            await this.encounters.saveWithNewPerson(personState.record, encounter);
        else
            await this.encounters.save(encounter);
    }
    private normalizeJournal(input: JournalInput, timeZone: string): {
        type: RegularJournalType; content: string; occurredAt: ISOInstant; pinnedToToday: boolean; importantUntil: ISODate | undefined;
    } {
        const type = oneOf(input.type, JOURNAL_TYPES, () => new RememberValidationError("Choose a valid journal entry type."));
        const content = this.requiredText(input.content, 6000, "Write something worth keeping.", "Keep the entry under 6,000 characters.", false);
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
        const timestamp = Records.now();
        return { record: { id: Records.createId<PlaceId>("place"), name: name ?? "", createdAt: timestamp, updatedAt: timestamp }, created: true };
    }
    private optionalDateTime(value: string | undefined, timeZone: string): ISOInstant | undefined {
        return Dates.optionalLocalDateTimeToIso(value, timeZone, "Choose a valid date and time for this trip's time zone.", (message) => new RememberValidationError(message));
    }
    private async timeZoneForTrip(tripId: TripId): Promise<string> {
        const trip = await Records.require(this.tripRepository.get(tripId), "Trip not found.");
        return trip.timeZone ?? Temporal.systemTimeZone();
    }
    private requiredText(value: string | undefined, max: number, emptyMessage: string, longMessage: string, collapseWhitespace: boolean): string {
        return Text.required(value, max, emptyMessage, longMessage, (message) => new RememberValidationError(message), collapseWhitespace);
    }
    private optionalText(value: string | undefined, max: number, longMessage: string, collapseWhitespace = true): string | undefined {
        return Text.optional(value, max, longMessage, (message) => new RememberValidationError(message), collapseWhitespace);
    }
}

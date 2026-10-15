import type { ItineraryRepository, TripRepository } from "../../data";
import type { Document, IanaTimeZone, ISODate, ItineraryEvent, ItineraryEventId, ReminderMinutesBefore, TripId } from "../../domain";
import { Dates, Records, Temporal, Text } from "../foundation";
import { TripSelectors } from "../selectors";
import type { TripSnapshotLoader } from "../snapshots";
import type { ItineraryCatalog, ItineraryInput } from "./models";
import type { DocumentService } from "./resources";

const REMINDER_VALUES: readonly ReminderMinutesBefore[] = [0, 15, 30, 60, 120, 1440];

class ItineraryValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "ItineraryValidationError";
    }
}

type NormalizedItinerary = Pick<ItineraryEvent, "title" | "startsAt" | "personIds" | "documentIds" | "expenseIds">
    & { readonly [K in "location" | "timeZone" | "reminderMinutesBefore" | "notes" | "allDay" | "endDate"]: ItineraryEvent[K] | undefined };

export class ItineraryService {
    constructor(
        private readonly itineraryRepository: ItineraryRepository,
        private readonly documents: DocumentService,
        private readonly snapshotLoader: TripSnapshotLoader,
        private readonly tripRepository: TripRepository,
        /** Ticking a plan with people in it records meeting them. */
        private readonly meetings?: { meetFromPlan(event: ItineraryEvent): Promise<number>; unmeetFromPlan(event: ItineraryEvent): Promise<number> },
    ) {}
    async catalog(tripId: TripId): Promise<ItineraryCatalog> {
        const [snapshot, trip] = await Promise.all([
            this.snapshotLoader.load(tripId, "itinerary"),
            this.tripRepository.get(tripId),
        ]);
        return TripSelectors.selectItinerary(snapshot, new Date(), trip ?? { timeZone: Temporal.systemTimeZone() });
    }
    get(id: ItineraryEventId): Promise<ItineraryEvent | undefined> {
        return this.itineraryRepository.get(id);
    }
    async create(tripId: TripId, input: ItineraryInput): Promise<ItineraryEvent> {
        const { title, startsAt, personIds, documentIds, expenseIds, newDocuments, ...optional } = await this.normalize(input, tripId);
        const timestamp = Records.now();
        const event = Records.patch<ItineraryEvent>({
            id: Records.createId<ItineraryEventId>("event"),
            tripId,
            title,
            startsAt,
            personIds,
            documentIds,
            expenseIds,
            completed: false,
            createdAt: timestamp,
            updatedAt: timestamp,
        }, optional);
        await this.itineraryRepository.saveWithDocuments(event, newDocuments);
        return event;
    }
    async update(id: ItineraryEventId, input: ItineraryInput): Promise<ItineraryEvent> {
        const existing = await Records.require(this.itineraryRepository.get(id), "Itinerary event not found.");
        const { newDocuments, ...normalized } = await this.normalize(input, existing.tripId);
        const next = Records.patch(existing, { ...normalized, updatedAt: Records.now() });
        await this.itineraryRepository.saveWithDocuments(next, newDocuments);
        return next;
    }
    delete(id: ItineraryEventId): Promise<void> {
        return this.itineraryRepository.delete(id);
    }
    /** Puts a removed plan back exactly as it was, for undo. */
    async restore(event: ItineraryEvent): Promise<void> {
        await this.itineraryRepository.save(event);
    }
    /** Moves a plan to another day or time and nothing else; a plan over several days keeps its length. */
    async reschedule(id: ItineraryEventId, startsAtLocal: string, allDay: boolean): Promise<ItineraryEvent> {
        const existing = await Records.require(this.itineraryRepository.get(id), "Itinerary event not found.");
        const trip = await Records.require(this.tripRepository.get(existing.tripId), "Trip not found.");
        const zone = existing.timeZone ?? trip.timeZone ?? Temporal.systemTimeZone();
        const fail = (message: string) => new ItineraryValidationError(message);
        const startsAt = Dates.localDateTimeToIso(allDay ? `${startsAtLocal.slice(0, 10)}T00:00` : startsAtLocal, zone, "Add when it happens.", "Choose a valid date and time.", fail);
        const shift = Temporal.dayDistance(Temporal.dateInTimeZone(new Date(existing.startsAt), zone), Temporal.dateInTimeZone(new Date(startsAt), zone));
        const endDate = existing.endDate ? Temporal.addDays(existing.endDate, shift) as ISODate : undefined;
        const next = Records.patch(existing, { startsAt, allDay: allDay || undefined, endDate, updatedAt: Records.now() });
        await this.itineraryRepository.save(next);
        return next;
    }
    async setCompleted(id: ItineraryEventId, completed: boolean): Promise<ItineraryEvent> {
        const existing = await Records.require(this.itineraryRepository.get(id), "Itinerary event not found.");
        if (Boolean(existing.completed) === completed)
            return existing;
        const next = Records.patch(existing, { completed, updatedAt: Records.now() });
        await this.itineraryRepository.save(next);
        if (completed) await this.meetings?.meetFromPlan(next);
        else await this.meetings?.unmeetFromPlan(next);
        return next;
    }
    private async normalize(input: ItineraryInput, tripId: TripId): Promise<NormalizedItinerary & { newDocuments: Document[] }> {
        const fail = (message: string) => new ItineraryValidationError(message);
        const title = Text.required(input.title, 180, "Add what is happening.", "Keep this under 180 characters.", fail);
        const trip = await Records.require(this.tripRepository.get(tripId), "Trip not found.");
        const tripTimeZone = trip.timeZone ?? Temporal.systemTimeZone();
        const override = input.timeZone?.trim();
        if (override && !Temporal.isValidTimeZone(override))
            throw new ItineraryValidationError("Choose a valid IANA time zone or leave the event on the trip time zone.");
        const effectiveTimeZone = override || tripTimeZone;
        // A plan for the whole day keeps only its date, at local midnight.
        const allDay = Boolean(input.allDay);
        const local = input.startsAtLocal ?? "";
        const startsAt = Dates.localDateTimeToIso(allDay && local.length >= 10 ? `${local.slice(0, 10)}T00:00` : local, effectiveTimeZone, "Add when it happens.", "Choose a valid date and time for the selected time zone.", fail);
        const startDate = Temporal.dateInTimeZone(new Date(startsAt), effectiveTimeZone);
        const rawEnd = input.endDate?.trim();
        if (rawEnd && !Dates.isIsoDate(rawEnd))
            throw new ItineraryValidationError("Choose a valid last day.");
        if (rawEnd && rawEnd < startDate)
            throw new ItineraryValidationError("The last day can't come before the first.");
        const endDate = rawEnd && rawEnd > startDate ? rawEnd as ISODate : undefined;
        const timeZone = override && override !== tripTimeZone ? override as IanaTimeZone : undefined;
        const personIds = [...new Set(input.personIds ?? [])];
        const expenseIds = [...new Set(input.expenseIds ?? [])];
        const documentTitles = this.parseRelationshipNames(input.documents ?? "", 180, "document");
        const [snapshot, documents] = await Promise.all([
            this.snapshotLoader.load(tripId, "itinerary"),
            this.documents.prepareForItinerary(tripId, documentTitles),
        ]);
        const validPersonIds = new Set(snapshot.people.map((person) => person.id));
        if (personIds.some((id) => !validPersonIds.has(id)))
            throw new ItineraryValidationError("Choose saved people for this event.");
        const validExpenseIds = new Set(snapshot.expenses.map((expense) => expense.id));
        if (expenseIds.some((id) => !validExpenseIds.has(id)))
            throw new ItineraryValidationError("Choose expenses from this trip.");
        return {
            title,
            startsAt,
            personIds,
            documentIds: documents.ids,
            newDocuments: documents.created,
            expenseIds,
            timeZone,
            location: Text.optional(input.location, 180, "Keep the location under 180 characters.", fail),
            // A reminder needs a time to count back from.
            reminderMinutesBefore: allDay ? undefined : this.normalizeReminder(input.reminderMinutesBefore),
            allDay: allDay || undefined,
            endDate,
            notes: Text.optional(input.notes, 1200, "Keep notes under 1,200 characters.", fail),
        };
    }
    private normalizeReminder(value: number | null | undefined): ReminderMinutesBefore | undefined {
        if (value === null || value === undefined || Number.isNaN(value))
            return undefined;
        if (!REMINDER_VALUES.includes(value as ReminderMinutesBefore))
            throw new ItineraryValidationError("Choose a valid reminder time.");
        return value as ReminderMinutesBefore;
    }
    private parseRelationshipNames(raw: string, maxLength: number, label: string): string[] {
        const seen = new Set<string>();
        const values: string[] = [];
        for (const part of raw.split(",")) {
            const value = part.trim().replace(/\s+/g, " ");
            if (!value)
                continue;
            if (value.length > maxLength)
                throw new ItineraryValidationError(`Keep each ${label} name under ${maxLength} characters.`);
            const key = Text.key(value);
            if (!seen.has(key)) {
                seen.add(key);
                values.push(value);
            }
        }
        return values;
    }
}

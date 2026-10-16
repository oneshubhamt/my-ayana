import type { TripAggregateRepository, TripRepository } from "../../data";
import type { ISODate, Trip, TripId, TripKind } from "../../domain";
import { Dates, Records, Temporal, Text } from "../foundation";
import type { TripCatalog, TripFilter, TripInput, TripTemporalStatus } from "./models";

class TripValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "TripValidationError";
    }
}

const STATUS_RANK: Readonly<Record<TripTemporalStatus, number>> = { active: 0, upcoming: 1, unscheduled: 2, past: 3 };

export class TripService {
    constructor(
        private readonly repository: TripRepository,
        private readonly aggregateRepository: TripAggregateRepository,
    ) {}
    async catalog(filter: TripFilter = "all"): Promise<TripCatalog> {
        const trips = await this.repository.list();
        return {
            items: this.sortTrips(trips.filter((trip) => this.matchesFilter(trip, filter))),
            counts: this.countTrips(trips),
        };
    }
    get(id: TripId): Promise<Trip | undefined> {
        return this.repository.get(id);
    }
    async create(input: TripInput): Promise<Trip> {
        const timestamp = Records.now();
        const trip: Trip = {
            id: Records.createId<TripId>("trip"),
            ...this.validateAndNormalize(input),
            createdAt: timestamp,
            updatedAt: timestamp,
        };
        await this.repository.save(trip);
        return Records.require(this.repository.get(trip.id), "Trip not found.");
    }
    async update(id: TripId, input: TripInput): Promise<Trip> {
        const existing = await Records.require(this.repository.get(id), "Trip not found.");
        const trip = Records.patch(existing, { startDate: undefined, endDate: undefined, parentId: undefined, landscape: undefined, ...this.validateAndNormalize(input), updatedAt: Records.now() });
        await this.repository.save(trip);
        return Records.require(this.repository.get(trip.id), "Trip not found.");
    }
    delete(id: TripId): Promise<void> {
        return this.aggregateRepository.delete(id);
    }
    classify(trip: Trip, reference: Date | string = new Date()): TripTemporalStatus {
        const today = typeof reference === "string" ? reference : Temporal.dateInTimeZone(reference, trip.timeZone ?? Temporal.systemTimeZone());
        return Temporal.classifyTrip(trip, today);
    }
    private countTrips(trips: readonly Trip[]): TripCatalog["counts"] {
        const counts = { all: trips.length, active: 0, upcoming: 0, extended: 0, past: 0, unscheduled: 0 };
        trips.forEach((trip) => {
            counts[this.classify(trip)] += 1;
            if (trip.kind === "extended")
                counts.extended += 1;
        });
        return counts;
    }
    private matchesFilter(trip: Trip, filter: TripFilter): boolean {
        if (filter === "all")
            return true;
        if (filter === "extended")
            return trip.kind === "extended";
        return this.classify(trip) === filter;
    }
    private sortTrips(trips: readonly Trip[]): Trip[] {
        return [...trips].sort((a, b) => {
            const aStatus = this.classify(a);
            const bStatus = this.classify(b);
            const rankDifference = STATUS_RANK[aStatus] - STATUS_RANK[bStatus];
            if (rankDifference !== 0)
                return rankDifference;
            const byDate = aStatus === "past" && bStatus === "past"
                ? (b.endDate ?? "").localeCompare(a.endDate ?? "")
                : (a.startDate ?? "").localeCompare(b.startDate ?? "");
            return byDate || Text.compare(a.name, b.name);
        });
    }
    private validateAndNormalize(input: TripInput): Pick<Trip, "name" | "kind" | "startDate" | "endDate" | "timeZone" | "parentId" | "landscape" | "rates"> {
        const name = Text.required(input.name, 120, "Give this trip a name.", "Keep the trip name under 120 characters.", (message) => new TripValidationError(message));
        if (input.kind !== "short" && input.kind !== "extended")
            throw new TripValidationError("Choose a valid trip type.");
        const kind: TripKind = input.kind;
        if ((input.startDate || input.endDate) && (!Dates.isIsoDate(input.startDate) || !Dates.isIsoDate(input.endDate)))
            throw new TripValidationError("Choose valid start and end dates.");
        const startDate = (input.startDate || undefined) as ISODate | undefined;
        const endDate = (input.endDate || undefined) as ISODate | undefined;
        if (endDate && startDate && endDate < startDate)
            throw new TripValidationError("End date cannot be before the start date.");
        const timeZone = input.timeZone?.trim() || Temporal.systemTimeZone();
        if (!Temporal.isValidTimeZone(timeZone))
            throw new TripValidationError("Choose a valid IANA time zone, such as Asia/Kolkata or Europe/London.");
        return { name, kind, ...(startDate && endDate ? { startDate, endDate } : {}), timeZone, ...(input.parentId ? { parentId: input.parentId } : {}), ...(input.landscape ? { landscape: input.landscape } : {}), ...(input.rates ? { rates: input.rates } : {}) };
    }
}

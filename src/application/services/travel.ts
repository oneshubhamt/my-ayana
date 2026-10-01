import type { HabitCheckInRepository } from "../../data";
import type { HabitCadence, HabitCheckInId, HabitId, ISODate, Trip, TripId } from "../../domain";
import { Records, Temporal } from "../foundation";
import { TripSelectors } from "../selectors";
import type { TripSnapshotLoader } from "../snapshots";
import type { TravelCatalog } from "./models";
import type { GoalsHabitsService } from "./work-items";

export class TravelService {
    constructor(
        private readonly goalsHabits: GoalsHabitsService,
        private readonly habitCheckIns: HabitCheckInRepository,
        private readonly snapshotLoader: TripSnapshotLoader,
    ) {}
    async catalog(trip: Trip, now: Date = new Date()): Promise<TravelCatalog> {
        const snapshot = await this.snapshotLoader.load(trip.id, "travel");
        return TripSelectors.selectTravel(snapshot, trip, now);
    }
    async setHabitSatisfied(habitId: HabitId, tripId: TripId, date: ISODate, satisfied: boolean): Promise<void> {
        const habit = await this.goalsHabits.habit(habitId);
        if (!habit || habit.tripId !== tripId)
            throw new Error("Habit not found for this trip.");
        const existing = await this.habitCheckIns.listForHabit(habitId);
        const matching = existing.filter((checkIn) => inHabitPeriod(checkIn.date, date, habit.cadence));
        if (!satisfied) {
            await Promise.all(matching.map((checkIn) => this.habitCheckIns.delete(checkIn.id)));
            return;
        }
        if (matching.length > 0)
            return;
        await this.habitCheckIns.save({
            id: Records.createId<HabitCheckInId>("habit-checkin"),
            tripId,
            habitId,
            date,
            createdAt: Records.now(),
        });
    }
}

function inHabitPeriod(checkInDate: ISODate, referenceDate: ISODate, cadence: HabitCadence): boolean {
    if (cadence === "daily" || cadence === "flexible")
        return checkInDate === referenceDate;
    const start = Temporal.startOfIsoWeek(referenceDate);
    const end = Temporal.addDays(start, 6);
    return checkInDate >= start && checkInDate <= end;
}

import type { HabitId, ISODate, Trip, TripId } from "../../domain";
import { TripSelectors } from "../selectors";
import type { TripSnapshotLoader } from "../snapshots";
import type { TravelCatalog } from "./models";
import type { IntentService } from "./intents";
import { Time } from "../foundation";

export class TravelService {
    constructor(private readonly intents: IntentService, private readonly snapshotLoader: TripSnapshotLoader) {}
    async catalog(trip: Trip, now: Temporal.Instant = Time.now()): Promise<TravelCatalog> {
        return TripSelectors.selectTravel(await this.snapshotLoader.load(trip.id, "travel"), trip, now);
    }
    async setHabitSatisfied(habitId: HabitId, tripId: TripId, date: ISODate, satisfied: boolean): Promise<void> {
        const habit = await this.intents.get(habitId);
        if (!habit || habit.owner !== String(tripId)) throw new Error("Habit not found for this trip.");
        await this.intents.satisfy(habitId, date, satisfied);
    }
}

import { clockAt } from "../domain/graph/time";
import { ContractError } from "../domain/graph/codec";
import { recordId, semanticId } from "../domain/graph/identity";
import { isLive } from "../domain/graph/persistence";
import type { RecordOf } from "../domain/graph/records";
import { TRAIL_CHUNKS_PER_DAY, TRAIL_POINTS_PER_CHUNK, packTrail, unpackTrail, type TrailPoint } from "../domain/graph/trail";
import type { AppDatabase } from "./database";
import { utcDay } from "../domain/graph/values";

/** Autonomous observations are append-only and never participate in user undo. */
export class TrailRepository {
    constructor(private readonly database: AppDatabase) {}

    async points(owner: string): Promise<readonly TrailPoint[]> {
        return (await this.database.graph.owned(recordId(owner), "trail")).flatMap((row) => row.kind === "trail" ? unpackTrail(row.data.day, row.data.points) : []).sort((a, b) => a.milliseconds - b.milliseconds);
    }

    async append(owner: string, point: TrailPoint, zone: string): Promise<boolean> {
        const journeyId = recordId(owner), day = utcDay(point.milliseconds);
        const ids = await Promise.all(Array.from({ length: TRAIL_CHUNKS_PER_DAY }, (_, part) => semanticId(journeyId, ["trail", day, String(part)])));
        let kept = false;
        await this.database.graph.editFeatures((snapshot) => {
            const journey = snapshot.records.find((row) => isLive(row) && row.id === journeyId);
            if (!journey || !isLive(journey) || journey.kind !== "journey" || !journey.data.dates) return { writes: [] };
            const localDay = clockAt({ milliseconds: point.milliseconds, zone: journey.data.zone }).day;
            if (localDay < journey.data.dates.first || localDay > journey.data.dates.last) return { writes: [] };
            const chunks = snapshot.records.filter((row): row is RecordOf<"trail"> => isLive(row) && row.kind === "trail" && row.owner === journeyId);
            // A delayed browser callback or concurrent tab cannot reinsert an old/forgotten point.
            const boundary = Math.max(-Infinity, ...chunks.map((row) => row.data.forgottenThrough ?? -Infinity), ...chunks.flatMap((row) => unpackTrail(row.data.day, row.data.points).slice(-1).map((point) => point.milliseconds)));
            if (point.milliseconds <= boundary) return { writes: [] };
            const today = chunks.filter((row) => row.data.day === day).sort((a, b) => b.data.part - a.data.part);
            const last = today.find((row) => row.data.points !== ""), lastPoints = last ? unpackTrail(day, last.data.points) : [];
            const part = last ? last.data.part + (lastPoints.length === TRAIL_POINTS_PER_CHUNK ? 1 : 0) : 0;
            if (part >= TRAIL_CHUNKS_PER_DAY) throw new ContractError("This day's trail is full.");
            const existing = today.find((row) => row.data.part === part), points = existing ? unpackTrail(day, existing.data.points) : [];
            const id = ids[part]!;
            if (existing && existing.id !== id) throw new ContractError("The trail has an invalid day identity.");
            kept = true;
            return { writes: [], action: { expect: [{ id, revision: existing?.revision ?? null }], put: [{ id, kind: "trail", owner: journeyId, inbox: false,
                data: { day, part, zone, points: packTrail(day, [...(existing ? points : []), point]), ...(existing?.data.forgottenThrough === undefined ? {} : { forgottenThrough: existing.data.forgottenThrough }) } }] } };
        });
        return kept;
    }

    forget(owner?: string): Promise<number> {
        return this.database.graph.forgetTrails(owner === undefined ? undefined : recordId(owner));
    }
}

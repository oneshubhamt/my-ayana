import { recordId, semanticId } from "./identity";
import { ContractError, integer, object, text } from "./codec";
import { timeZone } from "./record-values";
import { day } from "./values";

/** One Ki-point chunk is 16 KiB before base64; eight chunks bound a UTC day's writes. */
export const TRAIL_POINTS_PER_CHUNK = 1024;
export const TRAIL_CHUNKS_PER_DAY = 8;
export interface TrailPoint { readonly milliseconds: number; readonly latitude: number; readonly longitude: number; readonly accuracy: number }

export function unpackTrail(date: string, packed: string): readonly TrailPoint[] {
    day(date);
    if (packed.length > Math.ceil(TRAIL_POINTS_PER_CHUNK * 16 / 3) * 4 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(packed)) throw new ContractError("Invalid packed trail.");
    const bytes = Uint8Array.from(atob(packed), (character) => character.charCodeAt(0));
    if (bytes.length % 16 || btoa(String.fromCharCode(...bytes)) !== packed) throw new ContractError("Invalid trail bytes.");
    const view = new DataView(bytes.buffer), midnight = Date.parse(`${date}T00:00:00Z`), points: TrailPoint[] = [];
    let previous = -1;
    for (let offset = 0; offset < bytes.length; offset += 16) {
        const time = view.getUint32(offset), latitude = view.getInt32(offset + 4) / 100_000, longitude = view.getInt32(offset + 8) / 100_000, accuracy = view.getUint32(offset + 12);
        if (time >= 86_400_000 || time <= previous || Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || accuracy > 1_000_000) throw new ContractError("Invalid or unordered trail point.");
        points.push(Object.freeze({ milliseconds: midnight + time, latitude, longitude, accuracy })); previous = time;
    }
    return Object.freeze(points);
}

export function packTrail(date: string, points: readonly TrailPoint[]): string {
    day(date);
    if (points.length > TRAIL_POINTS_PER_CHUNK) throw new ContractError("This trail chunk is full.");
    const midnight = Date.parse(`${date}T00:00:00Z`), bytes = new Uint8Array(points.length * 16), view = new DataView(bytes.buffer);
    points.forEach((point, index) => {
        if (![point.milliseconds, point.latitude, point.longitude, point.accuracy].every(Number.isFinite) || !Number.isSafeInteger(point.milliseconds) || Math.abs(point.latitude) > 90 || Math.abs(point.longitude) > 180 || point.accuracy < 0 || point.accuracy > 1_000_000 || point.milliseconds < midnight || point.milliseconds >= midnight + 86_400_000) throw new ContractError("Invalid trail point.");
        view.setUint32(index * 16, point.milliseconds - midnight); view.setInt32(index * 16 + 4, Math.round(point.latitude * 100_000)); view.setInt32(index * 16 + 8, Math.round(point.longitude * 100_000)); view.setUint32(index * 16 + 12, Math.round(point.accuracy));
    });
    const packed = btoa(String.fromCharCode(...bytes)); unpackTrail(date, packed); return packed;
}

export function trailData(value: unknown) {
    const fields = object(value, ["day", "part", "points", "zone", "forgottenThrough"]), date = day(fields["day"]), part = integer(fields["part"], "trail part");
    if (part >= TRAIL_CHUNKS_PER_DAY) throw new ContractError("Too many trail chunks in one day.");
    const points = fields["points"] === "" ? "" : text(fields["points"], "packed trail", 22_000), decoded = unpackTrail(date, points);
    const forgottenThrough = fields["forgottenThrough"] === undefined ? undefined : integer(fields["forgottenThrough"], "forgotten trail boundary", -62_135_596_800_000);
    if (forgottenThrough !== undefined && decoded.some((point) => point.milliseconds <= forgottenThrough)) throw new ContractError("A forgotten point cannot return.");
    return Object.freeze({ day: date, part, points, zone: timeZone(fields["zone"]), ...(forgottenThrough === undefined ? {} : { forgottenThrough }) });
}

/** Hashing happens before an IDB transaction starts, never across its request callbacks. */
export async function checkTrailIdentity(record: { readonly id: string; readonly owner?: string; readonly data: unknown }): Promise<void> {
    const data = trailData(record.data), owner = recordId(record.owner);
    if (record.id !== await semanticId(owner, ["trail", data.day, String(data.part)])) throw new ContractError("The trail has an invalid journey/day identity.");
}

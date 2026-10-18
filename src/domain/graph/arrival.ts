import type { Position } from "./values";

/** A conservative point-place arrival: the uncertainty circles must fit within 250 metres. */
export function atArrivalPlace(observed: Position, place: Position): boolean {
    const radians = Math.PI / 180;
    const latitude = (observed.latitude - place.latitude) * radians, longitude = (observed.longitude - place.longitude) * radians;
    const h = Math.sin(latitude / 2) ** 2 + Math.cos(observed.latitude * radians) * Math.cos(place.latitude * radians) * Math.sin(longitude / 2) ** 2;
    const distance = 6_371_000 * 2 * Math.asin(Math.sqrt(Math.min(1, h)));
    return distance + observed.accuracy + place.accuracy <= 250;
}

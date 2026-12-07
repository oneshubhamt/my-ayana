import { ContractError, integer, member, object } from "./codec";

declare const zoneBrand: unique symbol;
export type TimeZone = string & { readonly [zoneBrand]: true };

// The host's IANA names are stable for this page's lifetime. A bounded cache avoids
// resolving the same zone thousands of times while validating graph/history rows.
const knownZones = new Set<string>();

/** Validate against the host's IANA database. Preserve the supplied name, including aliases. */
export function timeZone(value: unknown): TimeZone {
    if (typeof value !== "string" || value.length > 100 || !/^[A-Za-z][A-Za-z0-9._+-]*(?:\/[A-Za-z0-9._+-]+)*$/.test(value)) throw new ContractError("Invalid named time zone.");
    if (knownZones.has(value)) return value as TimeZone;
    try { Temporal.Instant.fromEpochMilliseconds(0).toZonedDateTimeISO(value); }
    catch { throw new ContractError("Unknown time zone."); }
    if (knownZones.size >= 128) knownZones.delete(knownZones.values().next().value!);
    knownZones.add(value);
    return value as TimeZone;
}

/** An observed instant and the observer's zone; no inference of a future wall-clock time. */
export interface RecordedInstant { readonly milliseconds: number; readonly zone: TimeZone }

export function recordedInstant(value: unknown): RecordedInstant {
    const fields = object(value, ["milliseconds", "zone"]);
    const milliseconds = integer(fields["milliseconds"], "instant milliseconds", -62_135_596_800_000);
    if (milliseconds > 253_402_300_799_999) throw new ContractError("Instant is outside years 0001–9999.");
    return Object.freeze({ milliseconds, zone: timeZone(fields["zone"]) });
}

export const CARRIED_STATES = ["need", "ready", "packed", "with-me", "packed-for-home", "home"] as const;
export type PresentCarriedState = typeof CARRIED_STATES[number];
export type CarriedState =
    | { readonly state: PresentCarriedState }
    | { readonly state: "lost"; readonly previous: PresentCarriedState };

/** A state codec, not a transition rule. Losing something retains the state to restore. */
export function carriedState(value: unknown): CarriedState {
    const fields = object(value, ["state", "previous"]);
    if (fields["state"] === "lost") return Object.freeze({ state: "lost", previous: member(fields["previous"], CARRIED_STATES, "previous carried state") });
    if (fields["previous"] !== undefined) throw new ContractError("Only a lost thing retains its previous state.");
    return Object.freeze({ state: member(fields["state"], CARRIED_STATES, "carried state") });
}

export function count(value: unknown): number { return integer(value, "count", 1); }

export function webUrl(value: unknown): string {
    if (typeof value !== "string" || value !== value.trim() || value.length > 4096 || /[\u0000-\u0020\u007f]/.test(value)) throw new ContractError("Invalid web link.");
    let url: URL;
    try { url = new URL(value); } catch { throw new ContractError("Invalid web link."); }
    if (!/^https?:\/\//i.test(value) || !["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new ContractError("Use an HTTP or HTTPS link without credentials.");
    return value;
}

/** The ISO text an instant is stored as: UTC, with milliseconds ("2026-12-07T09:30:00.000Z"). */
export function instantText(milliseconds: number): string {
    return Temporal.Instant.fromEpochMilliseconds(Math.trunc(milliseconds)).toString({ fractionalSecondDigits: 3 });
}

/** Epoch milliseconds from stored ISO text with its offset; NaN when the text is not an instant. */
export function instantMilliseconds(text: unknown): number {
    if (typeof text !== "string") return NaN;
    try { return Temporal.Instant.from(text).epochMilliseconds; }
    catch { return NaN; }
}

/** This moment, in epoch milliseconds: what the graph's stamps and recorded instants keep. */
export function nowMilliseconds(): number {
    return Temporal.Now.instant().epochMilliseconds;
}

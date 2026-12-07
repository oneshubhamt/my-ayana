import { ContractError, integer, list } from "./codec";

declare const uuidBrand: unique symbol;
export type UUID = string & { readonly [uuidBrand]: true };
export const MAX_CLOCK_WALL = 281_474_976_710_655; // UUIDv7's unsigned 48-bit Unix milliseconds.

/** Canonical RFC 9562 spelling; namespace UUIDs may predate v5/v7. */
export function uuid(value: unknown): UUID {
    if (typeof value !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value)) throw new ContractError("Invalid canonical UUID.");
    return value as UUID;
}

export function recordId(value: unknown): UUID {
    const id = uuid(value);
    if (id[14] !== "5" && id[14] !== "7") throw new ContractError("Record ids must be UUIDv5 or UUIDv7.");
    return id;
}

export function deviceId(value: unknown): UUID {
    const id = uuid(value);
    if (id[14] !== "7") throw new ContractError("A device needs a UUIDv7 identity.");
    return id;
}

export function clockWall(value: unknown): number {
    const result = integer(value, "clock milliseconds");
    if (result > MAX_CLOCK_WALL) throw new ContractError("Clock milliseconds are out of range.");
    return result;
}

function spelling(bytes: Uint8Array): UUID {
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    return uuid(`${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`);
}

/** Time ordered between milliseconds; random within one millisecond, not a logical clock. */
export function uuid7(milliseconds: number = Temporal.Now.instant().epochMilliseconds, entropy: Uint8Array = crypto.getRandomValues(new Uint8Array(16))): UUID {
    let remaining = clockWall(milliseconds);
    if (!(entropy instanceof Uint8Array) || entropy.length !== 16) throw new ContractError("UUIDv7 needs sixteen random bytes.");
    const bytes = new Uint8Array(entropy);
    for (let index = 5; index >= 0; index -= 1) {
        bytes[index] = remaining % 256;
        remaining = Math.floor(remaining / 256);
    }
    bytes[6] = 0x70 | (bytes[6]! & 0x0f);
    bytes[8] = 0x80 | (bytes[8]! & 0x3f);
    return spelling(bytes);
}

function nameText(value: unknown): string {
    if (typeof value !== "string" || value.length > 16_384) throw new ContractError("Invalid UUID name.");
    // TextEncoder replaces lone surrogates: reject them rather than aliasing distinct names.
    for (const character of value) {
        const point = character.codePointAt(0)!;
        if (point >= 0xd800 && point <= 0xdfff) throw new ContractError("A UUID name must be valid Unicode.");
    }
    return value;
}

/** SHA-1 here is the UUIDv5 naming standard, never a content-integrity or security hash. */
export async function uuid5(namespace: UUID, name: string): Promise<UUID> {
    const hex = uuid(namespace).replace(/-/g, "");
    const encoded = new TextEncoder().encode(nameText(name));
    const input = new Uint8Array(16 + encoded.length);
    for (let index = 0; index < 16; index += 1) input[index] = Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16);
    input.set(encoded, 16);
    const bytes = new Uint8Array(await crypto.subtle.digest("SHA-1", input)).slice(0, 16);
    bytes[6] = 0x50 | (bytes[6]! & 0x0f);
    bytes[8] = 0x80 | (bytes[8]! & 0x3f);
    return spelling(bytes);
}

/** A versioned tuple encoding avoids delimiter collisions. Callers include the purpose first. */
export function semanticId(namespace: UUID, parts: readonly string[]): Promise<UUID> {
    const checked = list(parts, nameText, 16);
    if (!checked[0]?.trim()) throw new ContractError("Semantic identity needs a purpose.");
    return uuid5(namespace, JSON.stringify(["ayana.semantic-id", 1, ...checked]));
}

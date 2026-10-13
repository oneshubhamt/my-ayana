/** Small runtime boundaries shared by the graph's values and topology. */
export class ContractError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "ContractError";
    }
}

export function object(value: unknown, fields: readonly string[]): Record<string, unknown> {
    if (value === null || typeof value !== "object" || Array.isArray(value)) throw new ContractError("Expected an object.");
    const prototype: unknown = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) throw new ContractError("Expected a plain data object.");
    const result = value as Record<string, unknown>;
    for (const key of Reflect.ownKeys(result)) {
        if (typeof key !== "string" || !fields.includes(key)) throw new ContractError(`Unknown field: ${String(key)}.`);
        const descriptor = Object.getOwnPropertyDescriptor(result, key);
        if (!descriptor?.enumerable || !("value" in descriptor)) throw new ContractError("Expected enumerable data fields.");
    }
    return result;
}

export function text(value: unknown, label: string, limit: number): string {
    if (typeof value !== "string" || !value.trim() || value.length > limit) throw new ContractError(`Invalid ${label}.`);
    return value.trim();
}

export function integer(value: unknown, label: string, minimum = 0): number {
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < minimum) throw new ContractError(`Invalid ${label}.`);
    return value === 0 ? 0 : value; // JSON has only one zero.
}

export function member<const T extends string>(value: unknown, allowed: readonly T[], label: string): T {
    if (typeof value !== "string" || !allowed.includes(value as T)) throw new ContractError(`Invalid ${label}.`);
    return value as T;
}

export function boolean(value: unknown): boolean {
    if (typeof value !== "boolean") throw new ContractError("Expected a boolean.");
    return value;
}

export function list<T>(value: unknown, decode: (raw: unknown) => T, limit: number): readonly T[] {
    if (!Array.isArray(value) || value.length > limit) throw new ContractError("Invalid list size.");
    // Array.from visits holes too, so a sparse array cannot evade its element codec.
    return Object.freeze(Array.from(value, decode));
}

export function optional<K extends string, T>(key: K, value: unknown, decode: (raw: unknown) => T): { readonly [P in K]?: T } {
    return (value === undefined ? {} : { [key]: decode(value) }) as { readonly [P in K]?: T };
}

/** Small runtime boundaries shared by the graph's values and topology. */
export class ContractError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "ContractError";
    }
}

export function object(value: unknown, fields: readonly string[]): Record<string, unknown> {
    if (value === null || typeof value !== "object" || Array.isArray(value)) throw new ContractError("Expected an object.");
    const result = value as Record<string, unknown>;
    for (const key of Object.keys(result)) {
        if (!fields.includes(key)) throw new ContractError(`Unknown field: ${key}.`);
    }
    return result;
}

export function text(value: unknown, label: string, limit: number): string {
    if (typeof value !== "string" || !value.trim() || value.length > limit) throw new ContractError(`Invalid ${label}.`);
    return value.trim();
}

export function integer(value: unknown, label: string, minimum = 0): number {
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < minimum) throw new ContractError(`Invalid ${label}.`);
    return value;
}

export function member<const T extends string>(value: unknown, allowed: readonly T[], label: string): T {
    if (typeof value !== "string" || !allowed.includes(value as T)) throw new ContractError(`Invalid ${label}.`);
    return value as T;
}

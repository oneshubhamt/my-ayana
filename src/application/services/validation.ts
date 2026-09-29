import { Text } from "../foundation";

export class ResourceValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "ResourceValidationError";
    }
}

interface NamedRecord {
    readonly id: string;
    readonly name: string;
}

export const ResourceValidation = Object.freeze({
    unique(entries: readonly NamedRecord[], name: string, exceptId?: string): void {
        const key = Text.key(name);
        if (entries.some((entry) => entry.id !== exceptId && Text.key(entry.name) === key))
            throw new ResourceValidationError("A permanent record with this name already exists.");
    },
    requiredName(value: string | undefined, max: number, emptyMessage: string): string {
        return Text.required(value, max, emptyMessage, `Keep this under ${max} characters.`, (message) => new ResourceValidationError(message));
    },
    optionalText(value: string | undefined, max: number, longMessage: string, collapseWhitespace = true): string | undefined {
        return Text.optional(value, max, longMessage, (message) => new ResourceValidationError(message), collapseWhitespace);
    },
});

/** Returns `value` if it is one of `allowed`, otherwise throws the error built by `fail`. */
export function oneOf<T extends string | number>(value: unknown, allowed: readonly T[], fail: () => Error): T {
    if (!allowed.includes(value as T))
        throw fail();
    return value as T;
}

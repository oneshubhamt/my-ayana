import type { CorrectionRepository } from "../../data";
import type { Correction, CorrectionId } from "../../domain";
import { Records } from "../foundation";
import { isKind } from "../reading/corrections";
import type { CaptureKind } from "../reading/intent";

/** The most corrections kept: the oldest go first. */
export const MOST_CORRECTIONS = 500;

/**
 * Your corrections of the + bar, kept when *Learn from my corrections* is on: a line the bar read
 * as one kind and you kept as another. They stay on this device, go into backups, and can be
 * let go one by one or all at once (with Undo).
 */
export class CorrectionService {
    constructor(private readonly repository: CorrectionRepository) {}

    /** Every correction, oldest first. */
    async list(): Promise<Correction[]> {
        return (await this.repository.list()).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
    }

    /** Keeps a correction; a line kept as the kind guessed is none. */
    async record(input: { readonly text: string; readonly kind: CaptureKind; readonly guessed: CaptureKind }): Promise<Correction | undefined> {
        const text = input.text.trim().replace(/\s+/g, " ").slice(0, 1200);
        if (!text || input.kind === input.guessed || !isKind(input.kind) || !isKind(input.guessed)) return undefined;
        const correction: Correction = { id: Records.createId<CorrectionId>("correction"), text, kind: input.kind, guessed: input.guessed, createdAt: Records.now() };
        const older = await this.list();
        const over = older.slice(0, Math.max(0, older.length + 1 - MOST_CORRECTIONS));
        await this.repository.replace([correction], over.map((each) => each.id));
        return correction;
    }

    /** Lets one correction go, and gives it back for Undo. */
    async remove(id: CorrectionId): Promise<Correction | undefined> {
        const correction = await this.repository.get(id);
        if (correction) await this.repository.delete(id);
        return correction;
    }

    /** Forgets every correction, and gives them back for Undo. */
    async forget(): Promise<readonly Correction[]> {
        const all = await this.list();
        await this.repository.replace([], all.map((each) => each.id));
        return all;
    }

    /** Keeps corrections given back by Undo. */
    restore(corrections: readonly Correction[]): Promise<void> {
        return this.repository.replace(corrections, []);
    }
}

/** Adapted from study-director refactor/background-coordination, 53e5bf1. */
export class Sha256 { update(bytes: Uint8Array): this; hex(): string }
export function hashBlob(blob: Blob, progress?: (value: { loaded: number; total: number; phase: string }) => void): Promise<string>;

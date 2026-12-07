import { withRecoveryLock } from "../../data/recovery-lock";
import { unpackTrail } from "../../domain/graph/trail";
import type { AppSettingsRepository, BackupEnvelope } from "../../data";
import type { Checkpoint, CheckpointRepository } from "../../domain";
import { Records, Time } from "../foundation";
import type { BackupService } from "./backup";
import type { BackupRestoreResult } from "./models";
import { isLive, isObservation } from "../../domain/graph/persistence";
import { instantMilliseconds } from "../../domain/graph/record-values";

export interface CheckpointPayload {
    readonly unavailableFiles?: readonly string[];
    readonly fingerprint: string;
    readonly recordCount: number;
    readonly tripCount: number;
    readonly envelope: BackupEnvelope;
}

export interface CheckpointSummary {
    readonly unavailableFiles?: number;
    readonly id: string;
    readonly createdAt: string;
    readonly recordCount: number;
    readonly tripCount: number;
}

export interface SafetyStatus {
    readonly recordCount: number;
    readonly lastCheckpointAt?: string;
    readonly lastExportedAt?: string;
    readonly daysSinceExport?: number;
    /** True when there is data worth keeping that has never left this browser, or not for a while. */
    readonly suggestExport: boolean;
}

export type CaptureResult = "saved" | "unchanged" | "empty";

/** Keep this many automatic snapshots. */
export const CHECKPOINT_LIMIT = 12;
/** Changes within this window refresh the newest snapshot instead of adding another. */
const CHECKPOINT_MERGE_MS = 60 * 60 * 1000;
/** Nudge towards a file backup after this many days. */
const EXPORT_NUDGE_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

/** FNV-1a: a fast, stable fingerprint for "has anything changed". Not for security. */
function fingerprint(text: string): string {
    let hash = 0x811c9dc5;
    for (let index = 0; index < text.length; index += 1) {
        hash ^= text.charCodeAt(index);
        hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0).toString(16).padStart(8, "0");
}

/**
 * Quiet protection for data that only lives in this browser: automatic local
 * snapshots, one-tap restore, and a gentle nudge to save a file copy.
 */
export class SafetyNetService {
    constructor(
        private readonly backups: BackupService,
        private readonly checkpoints: CheckpointRepository<CheckpointPayload>,
        private readonly settings: AppSettingsRepository,
        /** A number that changes whenever stored data does; lets an unchanged capture skip all work. */
        private readonly changes?: () => number,
    ) {}

    private capturedAt: number | undefined;

    private exclusive<T>(work: () => Promise<T>): Promise<T> { return withRecoveryLock(work); }
    capture(now: Temporal.Instant = Time.now()): Promise<CaptureResult> { return this.exclusive(() => this.captureChecked(now)); }
    private async captureChecked(now: Temporal.Instant): Promise<CaptureResult> {
        const mark = this.changes?.();
        if (mark !== undefined && mark === this.capturedAt)
            return "unchanged";
        const result = await this.captureNow(now);
        this.capturedAt = mark;
        return result;
    }

    captureBeforeRestore(now: Temporal.Instant = Time.now()): Promise<CaptureResult> { return this.exclusive(() => this.captureNow(now, true)); }
    private async captureNow(now: Temporal.Instant, preserveDamagedState = false): Promise<CaptureResult> {
        const exported = await this.backups.exportBackup();
        const unavailableFiles = preserveDamagedState ? await this.backups.unavailableFiles(exported) : [];
        if (!preserveDamagedState) await this.backups.verifySnapshot(exported);
        // Automatic recovery never becomes a second archive of private reading evidence.
        const envelope = { ...exported, graph: { ...exported.graph, events: exported.graph.events.filter((event) => !isObservation(event)) } };
        const recordCount = countRecords(envelope);
        if (recordCount === 0)
            return "empty";
        const print = fingerprint(JSON.stringify([envelope.data, envelope.graph, ...(unavailableFiles.length ? [unavailableFiles] : [])]));
        const latest = await this.checkpoints.latest();
        if (latest?.payload.fingerprint === print)
            return "unchanged";
        await this.checkpoints.save({
            id: Records.createId("checkpoint"),
            createdAt: Time.iso(now),
            payload: { fingerprint: print, recordCount, tripCount: envelope.graph.records.filter((record) => isLive(record) && record.kind === "journey").length, envelope, ...(unavailableFiles.length ? { unavailableFiles } : {}) },
        });
        if (!preserveDamagedState && latest && now.epochMilliseconds - instantMilliseconds(latest.createdAt) < CHECKPOINT_MERGE_MS)
            await this.checkpoints.delete(latest.id);
        await this.prune();
        return "saved";
    }

    async list(): Promise<CheckpointSummary[]> {
        return (await this.checkpoints.list()).map(summarize);
    }

    /** Restores a snapshot. The current state is captured first, so a restore can itself be undone. */
    restore(id: string, now: Temporal.Instant = Time.now()): Promise<BackupRestoreResult> {
        return this.exclusive(() => this.restoreNow(id, now));
    }
    private async restoreNow(id: string, now: Temporal.Instant): Promise<BackupRestoreResult> {
        const checkpoint = await Records.require(this.checkpoints.get(id), "That snapshot is no longer available.");
        await this.backups.verifySnapshot(checkpoint.payload.envelope);
        await this.captureNow(now, true);
        return this.backups.restoreSnapshot(checkpoint.payload.envelope);
    }

    /** Scrub local recovery copies before forgetting the live trail; retries are harmless. */
    forgetTrail(work: () => Promise<number>, owner?: string): Promise<number> {
        return this.exclusive(async () => {
            for (const checkpoint of await this.checkpoints.list()) {
                const envelope = checkpoint.payload.envelope;
                const records = envelope.graph.records.map((record) => {
                    if (!isLive(record) || record.kind !== "trail" || (owner && record.owner !== owner)) return record;
                    return { ...record, data: { ...record.data, points: "", forgottenThrough: Math.max(Time.now().epochMilliseconds, record.data.forgottenThrough ?? 0, ...unpackTrail(record.data.day, record.data.points).map((point) => point.milliseconds)) } };
                });
                const next = { ...envelope, graph: { ...envelope.graph, records } };
                await this.checkpoints.save({ ...checkpoint, payload: { ...checkpoint.payload, envelope: next, fingerprint: fingerprint(JSON.stringify([next.data, next.graph])) } });
            }
            this.capturedAt = undefined;
            return work();
        });
    }

    forgetObservations(work: () => Promise<void>): Promise<void> {
        return this.exclusive(async () => {
            for (const checkpoint of await this.checkpoints.list()) {
                const old = checkpoint.payload.envelope;
                const envelope = { ...old, graph: { ...old.graph, events: old.graph.events.filter((event) => !isObservation(event)) } };
                await this.checkpoints.save({ ...checkpoint, payload: { ...checkpoint.payload, envelope, fingerprint: fingerprint(JSON.stringify([envelope.data, envelope.graph])) } });
            }
            this.capturedAt = undefined;
            await work();
        });
    }

    async markExported(now: Temporal.Instant = Time.now()): Promise<void> {
        await this.settings.setLastExportedAt(Time.iso(now));
    }

    async status(now: Temporal.Instant = Time.now()): Promise<SafetyStatus> {
        const [latest, lastExportedAt, summary] = await Promise.all([
            this.checkpoints.latest(),
            this.settings.getLastExportedAt(),
            this.backups.summary(),
        ]);
        const recordCount = summary.recordCount;
        const daysSinceExport = lastExportedAt === undefined ? undefined : Math.floor((now.epochMilliseconds - instantMilliseconds(lastExportedAt)) / DAY_MS);
        const changedSinceExport = lastExportedAt === undefined || (latest !== undefined && latest.createdAt > lastExportedAt);
        return {
            recordCount,
            ...(latest ? { lastCheckpointAt: latest.createdAt } : {}),
            ...(lastExportedAt !== undefined ? { lastExportedAt } : {}),
            ...(daysSinceExport !== undefined ? { daysSinceExport } : {}),
            suggestExport: recordCount > 0 && changedSinceExport && (daysSinceExport === undefined || daysSinceExport >= EXPORT_NUDGE_DAYS),
        };
    }

    private async prune(): Promise<void> {
        const all = await this.checkpoints.list();
        await Promise.all(all.slice(CHECKPOINT_LIMIT).map((checkpoint) => this.checkpoints.delete(checkpoint.id)));
    }
}

function countRecords(envelope: BackupEnvelope): number {
    return Object.values(envelope.data).reduce((total, records) => total + records.length, 0) + envelope.graph.records.filter(isLive).length + envelope.graph.settings.length;
}

function summarize(checkpoint: Checkpoint<CheckpointPayload>): CheckpointSummary {
    return {
        ...(checkpoint.payload.unavailableFiles?.length ? { unavailableFiles: checkpoint.payload.unavailableFiles.length } : {}),
        id: checkpoint.id,
        createdAt: checkpoint.createdAt,
        recordCount: checkpoint.payload.recordCount,
        tripCount: checkpoint.payload.tripCount,
    };
}

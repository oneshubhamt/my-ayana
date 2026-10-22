import { withRecoveryLock } from "../../data/recovery-lock";
import { OpfsFileStorage, readVerified, writeVerified, type FileStorage } from "../../data/files";
import { inspectArchive, makeArchive } from "../../data/file-archive";
import { fileContent, retainedFiles } from "../../domain/graph/files";
import type { GraphSnapshot } from "../../domain/graph/persistence";
import type { BackupArtifact } from "../../domain";
import type { BackupEnvelope, BackupRepository } from "../../data";
import type { BackupCodec } from "../../domain";
import { isLive } from "../../domain/graph/persistence";
import { Records, normalizeSupportedCurrencyCode } from "../foundation";
import type { BackupInspection, BackupRestoreResult } from "./models";


export class BackupService {
    constructor(
        private readonly backupRepository: BackupRepository,
        private readonly codec: BackupCodec<BackupEnvelope>,
        private readonly files: FileStorage = new OpfsFileStorage(),
    ) {}
    summary(): ReturnType<BackupRepository["summary"]> {
        return this.backupRepository.summary();
    }
    async exportBackup(): Promise<BackupEnvelope> {
        const contract = this.backupRepository.backupContract();
        const snapshot = await this.backupRepository.exportSnapshot();
        const setting = (key: "theme" | "defaultCurrency") => snapshot.graph.settings.find((item) => item.key === key)?.value ?? (key === "theme" ? "system" : "INR");
        return {
            format: contract.format,
            formatVersion: contract.formatVersion,
            databaseSchemaVersion: this.backupRepository.databaseVersion() as BackupEnvelope["databaseSchemaVersion"],
            exportedAt: Records.now(),
            settings: { themePreference: setting("theme") as BackupEnvelope["settings"]["themePreference"], defaultCurrency: setting("defaultCurrency") },
            ...snapshot,
        };
    }
    encodeBackup(backup: BackupEnvelope): string {
        if (retainedFiles(backup.graph).length) throw new Error("This data has files. Save a file-complete Ayana backup.");
        return this.codec.encode(backup);
    }
    parse(text: string): BackupEnvelope {
        let value: unknown;
        try { value = this.codec.decode(text); }
        catch { throw new Error("Backup is not valid JSON."); }
        return this.backupRepository.validateBackup(value);
    }
    inspectBackup(text: string): BackupInspection {
        const backup = this.parse(text);
        const defaultCurrency = normalizeSupportedCurrencyCode(backup.settings.defaultCurrency);
        if (!defaultCurrency) throw new Error("Backup default currency is not supported by the money model.");
        const recordCount = Object.values(backup.data).reduce((total, records) => total + records.length, 0) + backup.graph.records.filter(isLive).length;
        return {
            backup,
            recordCount,
            tripCount: backup.graph.records.filter((record) => isLive(record) && record.kind === "journey").length,
            exportedAt: backup.exportedAt,
            defaultCurrency,
            themePreference: backup.settings.themePreference,
        };
    }
    async restoreBackup(text: string): Promise<BackupRestoreResult> {
        const { backup, ...result } = this.inspectBackup(text);
        if (retainedFiles(backup.graph).length) throw new Error("This backup needs its file bytes. Choose the complete .ayana file.");
        await withRecoveryLock(() => this.backupRepository.restoreData(backup.data, backup.graph));
        return result;
    }
    private retained: () => Promise<readonly GraphSnapshot[]> = async () => [];
    retainWith(read: () => Promise<readonly GraphSnapshot[]>) { this.retained = read; }
    /** Caller holds the lifetime lock during snapshot publication/restoration. */
    async verifySnapshot(backup: BackupEnvelope): Promise<void> {
        for (const row of retainedFiles(backup.graph)) await readVerified(this.files, row);
    }
    async unavailableFiles(backup: BackupEnvelope): Promise<readonly string[]> {
        const missing: string[] = [];
        for (const row of retainedFiles(backup.graph)) try { await readVerified(this.files, row); } catch { missing.push(row.id); }
        return missing;
    }
    async restoreSnapshot(backup: BackupEnvelope): Promise<BackupRestoreResult> {
        const inspected = this.inspectBackup(this.codec.encode(backup));
        await this.verifySnapshot(inspected.backup);
        await this.backupRepository.restoreData(inspected.backup.data, inspected.backup.graph);
        const { backup: _backup, ...result } = inspected; return result;
    }
    async exportFile(): Promise<BackupArtifact> {
        return withRecoveryLock(async () => {
            const backup = await this.exportBackup();
            if (!retainedFiles(backup.graph).length) return { filename: `ayana-backup-${backup.exportedAt.slice(0,10)}.json`, mediaType: "application/json", content: this.encodeBackup(backup) };
            return { filename: `ayana-backup-${backup.exportedAt.slice(0,10)}.ayana`, mediaType: "application/octet-stream", content: await makeArchive(backup, this.files) };
        });
    }
    private async decodeFile(file: Blob) {
        const prefix = await file.slice(0,8).text();
        if (prefix === "AYAF01\r\n") return inspectArchive(file);
        if (file.size > 64 * 1024 ** 2) throw new Error("This JSON backup is too large.");
        const backup = this.parse(await file.text());
        if (retainedFiles(backup.graph).length) throw new Error("This backup is missing its file bytes.");
        return { backup, contents: new Map<string, Blob>() };
    }
    async inspectFile(file: Blob): Promise<BackupInspection> {
        const { backup } = await this.decodeFile(file); return this.inspectBackup(this.codec.encode(backup));
    }
    async restoreFile(file: Blob): Promise<BackupRestoreResult> {
        const { backup, contents } = await this.decodeFile(file);
        return withRecoveryLock(async () => {
            const current = await this.backupRepository.exportSnapshot();
            const retained = new Map<string, string>();
            for (const snapshot of [current.graph, ...await this.retained()]) for (const row of retainedFiles(snapshot)) {
                const content = fileContent(row), previous = retained.get(row.id);
                if (previous && previous !== content) throw new Error("Retained snapshots disagree about a file's original bytes.");
                retained.set(row.id, content);
            }
            for (const row of retainedFiles(backup.graph)) {
                const previous = retained.get(row.id);
                if (previous && previous !== fileContent(row)) throw new Error("This backup reuses an existing file identity for different bytes.");
            }
            for (const row of retainedFiles(backup.graph)) await writeVerified(this.files, row, contents.get(row.id)!);
            return this.restoreSnapshot(backup);
        });
    }
}

import type { BackupEnvelope, BackupRepository } from "../../data";
import type { BackupCodec } from "../../domain";
import { isLive } from "../../domain/graph/persistence";
import { Records, normalizeTwoDecimalCurrencyCode } from "../foundation";
import type { BackupInspection, BackupRestoreResult } from "./models";


export class BackupService {
    constructor(
        private readonly backupRepository: BackupRepository,
        private readonly codec: BackupCodec<BackupEnvelope>,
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
        const defaultCurrency = normalizeTwoDecimalCurrencyCode(backup.settings.defaultCurrency);
        if (!defaultCurrency) throw new Error("Backup default currency is not supported by the current two-decimal Money model.");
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
        await this.backupRepository.restoreData(backup.data, backup.graph);
        return result;
    }
}

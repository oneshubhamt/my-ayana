import type { AppSettingsRepository, BackupEnvelope, BackupRepository } from "../../data";
import type { BackupCodec, ThemePreference } from "../../domain";
import { Records, normalizeTwoDecimalCurrencyCode } from "../foundation";
import type { BackupInspection, BackupRestoreResult } from "./models";

export const BackupPrivacyContract = Object.freeze({
    manualExport: "plaintext-user-initiated",
    automaticCloudBackup: "encrypted-or-explicit-plaintext-opt-in",
    localDatabaseEncryptionRequired: false,
    silentCloudUploadAllowed: false,
});

export class BackupService {
    constructor(
        private readonly backupRepository: BackupRepository,
        private readonly settings: AppSettingsRepository,
        private readonly codec: BackupCodec<BackupEnvelope>,
    ) {}
    summary(): ReturnType<BackupRepository["summary"]> {
        return this.backupRepository.summary();
    }
    async exportBackup(themePreference: ThemePreference): Promise<BackupEnvelope> {
        const contract = this.backupRepository.backupContract();
        return {
            format: contract.format,
            formatVersion: contract.formatVersion,
            databaseSchemaVersion: this.backupRepository.databaseVersion() as BackupEnvelope["databaseSchemaVersion"],
            exportedAt: Records.now(),
            settings: { themePreference, defaultCurrency: await this.settings.getDefaultCurrency() },
            data: await this.backupRepository.exportData(),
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
        const recordCount = Object.values(backup.data).reduce((total, records) => total + records.length, 0);
        return {
            backup,
            recordCount,
            tripCount: backup.data.trips.length,
            exportedAt: backup.exportedAt,
            defaultCurrency,
            themePreference: backup.settings.themePreference,
        };
    }
    async restoreBackup(text: string): Promise<BackupRestoreResult> {
        const { backup, ...result } = this.inspectBackup(text);
        await this.backupRepository.restoreData(backup.data, result.defaultCurrency);
        return result;
    }
}

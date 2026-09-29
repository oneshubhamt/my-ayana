import type {
    BackupArtifact,
    BackupDestination,
    BackupWriteReceipt,
} from "../domain";

export class BrowserDownloadBackupDestination implements BackupDestination {
    async write(artifact: BackupArtifact): Promise<BackupWriteReceipt> {
        const blob = new Blob([artifact.content], { type: artifact.mediaType });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = artifact.filename;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 0);
        return { bytes: blob.size };
    }
}

export interface AttachmentStorage {
  write(key: string, data: Uint8Array, mediaType?: string): Promise<void>;
  read(key: string): Promise<Uint8Array | undefined>;
  delete(key: string): Promise<void>;
}

export interface BackupCodec<T> {
  encode(value: T): string;
  decode(serialized: string): unknown;
}

export interface BackupArtifact {
  readonly filename: string;
  readonly mediaType: string;
  readonly content: string;
}

export interface BackupWriteReceipt {
  readonly bytes: number;
}

export interface BackupDestination {
  write(artifact: BackupArtifact): Promise<BackupWriteReceipt>;
}

export interface BackupEncryption {
  encrypt(plaintext: string): Promise<string>;
  decrypt(ciphertext: string): Promise<string>;
}

export interface Checkpoint<T = unknown> {
  readonly id: string;
  readonly createdAt: string;
  readonly payload: T;
}

export interface CheckpointRepository<T = unknown> {
  save(checkpoint: Checkpoint<T>): Promise<void>;
  latest(): Promise<Checkpoint<T> | undefined>;
  /** Newest first. */
  list(): Promise<Checkpoint<T>[]>;
  get(id: string): Promise<Checkpoint<T> | undefined>;
  delete(id: string): Promise<void>;
}

export interface StorageHealthProvider {
  healthCheck(): Promise<boolean>;
}

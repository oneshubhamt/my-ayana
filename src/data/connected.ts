import type { BackupCodec } from "../domain";

export class JsonBackupCodec<T> implements BackupCodec<T> {
  encode(value: T): string {
    return JSON.stringify(value, null, 2);
  }

  decode(serialized: string): unknown {
    return JSON.parse(serialized) as unknown;
  }
}

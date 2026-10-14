import { STORAGE } from "../domain/storage";
import type { Checkpoint, CheckpointRepository } from "../domain";

/**
 * Automatic local snapshots live in their own small database, outside the user
 * data schema, so a restore can never erase the snapshots it came from.
 */
const CHECKPOINT_DATABASE_NAME = STORAGE.checkpoints;
const CHECKPOINT_STORE = STORAGE.checkpointStore;

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Checkpoint storage failed."));
  });
}

export class IndexedDbCheckpointRepository<T> implements CheckpointRepository<T> {
  private database: Promise<IDBDatabase> | null = null;

  constructor(private readonly name: string = CHECKPOINT_DATABASE_NAME) {}

  async save(checkpoint: Checkpoint<T>): Promise<void> {
    await this.write((store) => store.put(checkpoint));
  }

  async latest(): Promise<Checkpoint<T> | undefined> {
    return (await this.list())[0];
  }

  async list(): Promise<Checkpoint<T>[]> {
    const database = await this.open();
    const all = await request(database.transaction(CHECKPOINT_STORE, "readonly").objectStore(CHECKPOINT_STORE).getAll());
    return (all as Checkpoint<T>[]).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async get(id: string): Promise<Checkpoint<T> | undefined> {
    const database = await this.open();
    return (await request(database.transaction(CHECKPOINT_STORE, "readonly").objectStore(CHECKPOINT_STORE).get(id))) as Checkpoint<T> | undefined;
  }

  async delete(id: string): Promise<void> {
    await this.write((store) => store.delete(id));
  }

  private async write(operation: (store: IDBObjectStore) => IDBRequest): Promise<void> {
    const database = await this.open();
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(CHECKPOINT_STORE, "readwrite");
      operation(transaction.objectStore(CHECKPOINT_STORE));
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("Checkpoint storage failed."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Checkpoint storage was aborted."));
    });
  }

  private open(): Promise<IDBDatabase> {
    this.database ??= new Promise<IDBDatabase>((resolve, reject) => {
      const opening = indexedDB.open(this.name, 1);
      opening.onupgradeneeded = () => {
        if (!opening.result.objectStoreNames.contains(CHECKPOINT_STORE))
          opening.result.createObjectStore(CHECKPOINT_STORE, { keyPath: "id" });
      };
      opening.onsuccess = () => resolve(opening.result);
      opening.onerror = () => reject(opening.error ?? new Error("Checkpoint storage failed to open."));
    });
    return this.database;
  }
}

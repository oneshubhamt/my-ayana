import type { DomainEntityMap } from "../domain";

declare const persistedRecordBrand: unique symbol;

/**
 * Nominal collection boundary. For remaining feature stores this is a persisted row;
 * for library collections it is a graph projection or an explicit graph edit input.
 * The brand has no runtime representation.
 */
export type PersistedRecord<T, Store extends string> = T & {
  readonly [persistedRecordBrand]: Store;
};

export type PersistedUserRecordMap = {
  readonly [K in keyof DomainEntityMap]: PersistedRecord<
    DomainEntityMap[K],
    Extract<K, string>
  >;
};

export type PersistedUserStoreName = keyof PersistedUserRecordMap;
export type PersistedUserRecord =
  PersistedUserRecordMap[PersistedUserStoreName];

/**
 * Remaining feature rows still share their service shape. Library values instead
 * cross libraryAction/projectLibrary in AppDatabase; these casts do not persist
 * those view shapes or bypass the graph codecs and revision checks.
 */
export const PersistedRecordAdapters = Object.freeze({
  toDomain<K extends keyof DomainEntityMap>(
    _store: K,
    record: PersistedUserRecordMap[K],
  ): DomainEntityMap[K] {
    return record as unknown as DomainEntityMap[K];
  },

  toPersisted<K extends keyof DomainEntityMap>(
    _store: K,
    record: DomainEntityMap[K],
  ): PersistedUserRecordMap[K] {
    return record as unknown as PersistedUserRecordMap[K];
  },

  listToDomain<K extends keyof DomainEntityMap>(
    store: K,
    records: readonly PersistedUserRecordMap[K][],
  ): DomainEntityMap[K][] {
    return records.map((record) => this.toDomain(store, record));
  },
});

import type { DomainEntityMap } from "../domain";

declare const persistedRecordBrand: unique symbol;

/**
 * Persistence-only nominal wrapper. The brand has no runtime representation;
 * it prevents IndexedDB records from silently becoming the domain contract.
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
 * The current v15 persistence shape is intentionally isomorphic to the domain
 * records. All crossing still goes through these adapters so a future schema
 * can diverge without making IndexedDB the application contract.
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

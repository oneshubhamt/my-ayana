import type { Landscape } from "../domain";
import type { PersistedUserRecordMap } from "./records";

/**
 * The redesign branch keeps its own database so it can never touch data created
 * by the main app in the same browser. Move data across with a JSON backup.
 */
export const DATABASE_NAME = "ayana";
export const DATABASE_VERSION = 17;

export const DATA_LIMITS = Object.freeze({
  moneyAmount: 1_000_000_000_000,
  tripItemQuantity: 9_999,
});

/** Every landscape a journey's land can be chosen as; the type checks the list is whole. */
export const LANDSCAPES = Object.freeze(["green hills", "meadow", "alpine", "palm coast", "tea terraces", "boulder hills", "desert", "city"] as const satisfies readonly Landscape[]);
type MissingLandscape = Exclude<Landscape, (typeof LANDSCAPES)[number]>;
const everyLandscape: [MissingLandscape] extends [never] ? true : MissingLandscape = true;
void everyLandscape;

export const STORES = Object.freeze({
  trips: "trips",
  inboxItems: "inboxItems",
  corrections: "corrections",
  workItems: "workItems",
  habits: "habits",
  habitCheckIns: "habitCheckIns",
  items: "items",
  tripItems: "tripItems",
  people: "people",
  encounters: "encounters",
  itineraryEvents: "itineraryEvents",
  documents: "documents",
  journalEntries: "journalEntries",
  places: "places",
  placeVisits: "placeVisits",
  tripMoneySettings: "tripMoneySettings",
  tripWhereabouts: "tripWhereabouts",
  expenseCategories: "expenseCategories",
  categoryBudgets: "categoryBudgets",
  expenses: "expenses",
  payables: "payables",
  appMeta: "appMeta",
} as const);

export type UserStoreName = keyof PersistedUserRecordMap;
export type StoreName = UserStoreName | typeof STORES.appMeta;

export interface AppMetaRecord {
  readonly key: string;
  readonly value: unknown;
  readonly updatedAt: string;
}

export interface DatabaseRecordMap extends PersistedUserRecordMap {
  readonly appMeta: AppMetaRecord;
}

export type UserData = {
  readonly [K in UserStoreName]: readonly PersistedUserRecordMap[K][];
};

export const USER_STORES = Object.freeze(
  (Object.values(STORES) as StoreName[]).filter(
    (store): store is UserStoreName => store !== STORES.appMeta,
  ),
);

export const TRIP_AGGREGATE_STORES = Object.freeze([
  STORES.trips,
  STORES.workItems,
  STORES.habits,
  STORES.habitCheckIns,
  STORES.tripItems,
  STORES.encounters,
  STORES.itineraryEvents,
  STORES.documents,
  STORES.journalEntries,
  STORES.placeVisits,
  STORES.tripMoneySettings,
  STORES.tripWhereabouts,
  STORES.categoryBudgets,
  STORES.expenses,
  STORES.payables,
] as const);

export const TRIP_SCOPED_INDEX_STORES = Object.freeze([
  STORES.workItems,
  STORES.habits,
  STORES.habitCheckIns,
  STORES.tripItems,
  STORES.encounters,
  STORES.itineraryEvents,
  STORES.documents,
  STORES.journalEntries,
  STORES.placeVisits,
  STORES.categoryBudgets,
  STORES.expenses,
  STORES.payables,
] as const);

interface IndexDefinition {
  readonly name: string;
  readonly keyPath: string | readonly string[];
  readonly options?: IDBIndexParameters;
}

interface StoreDefinition {
  readonly name: StoreName;
  readonly options: IDBObjectStoreParameters;
  readonly indexes?: readonly IndexDefinition[];
}

const STORE_DEFINITIONS: readonly StoreDefinition[] = [
  { name: STORES.trips, options: { keyPath: "id" } },
  { name: STORES.inboxItems, options: { keyPath: "id" } },
  { name: STORES.corrections, options: { keyPath: "id" } },
  { name: STORES.workItems, options: { keyPath: "id" }, indexes: [{ name: "byTripId", keyPath: "tripId" }] },
  { name: STORES.habits, options: { keyPath: "id" }, indexes: [{ name: "byTripId", keyPath: "tripId" }] },
  {
    name: STORES.habitCheckIns,
    options: { keyPath: "id" },
    indexes: [
      { name: "byTripId", keyPath: "tripId" },
      { name: "byHabitId", keyPath: "habitId" },
      { name: "byHabitAndDate", keyPath: ["habitId", "date"], options: { unique: true } },
    ],
  },
  { name: STORES.items, options: { keyPath: "id" } },
  {
    name: STORES.tripItems,
    options: { keyPath: "id" },
    indexes: [
      { name: "byTripId", keyPath: "tripId" },
      { name: "byTripAndItem", keyPath: ["tripId", "itemId"], options: { unique: true } },
    ],
  },
  { name: STORES.people, options: { keyPath: "id" } },
  { name: STORES.encounters, options: { keyPath: "id" }, indexes: [{ name: "byTripId", keyPath: "tripId" }] },
  { name: STORES.itineraryEvents, options: { keyPath: "id" }, indexes: [{ name: "byTripId", keyPath: "tripId" }] },
  { name: STORES.documents, options: { keyPath: "id" }, indexes: [{ name: "byTripId", keyPath: "tripId" }] },
  { name: STORES.journalEntries, options: { keyPath: "id" }, indexes: [{ name: "byTripId", keyPath: "tripId" }] },
  { name: STORES.places, options: { keyPath: "id" } },
  {
    name: STORES.placeVisits,
    options: { keyPath: "id" },
    indexes: [
      { name: "byTripId", keyPath: "tripId" },
      { name: "byPlaceId", keyPath: "placeId" },
    ],
  },
  { name: STORES.tripMoneySettings, options: { keyPath: "tripId" } },
  { name: STORES.tripWhereabouts, options: { keyPath: "tripId" } },
  { name: STORES.expenseCategories, options: { keyPath: "id" } },
  {
    name: STORES.categoryBudgets,
    options: { keyPath: "id" },
    indexes: [
      { name: "byTripId", keyPath: "tripId" },
      { name: "byCategoryId", keyPath: "categoryId" },
      { name: "byTripAndCategory", keyPath: ["tripId", "categoryId"], options: { unique: true } },
    ],
  },
  {
    name: STORES.expenses,
    options: { keyPath: "id" },
    indexes: [
      { name: "byTripId", keyPath: "tripId" },
      { name: "byCategoryId", keyPath: "categoryId" },
    ],
  },
  {
    name: STORES.payables,
    options: { keyPath: "id" },
    indexes: [
      { name: "byTripId", keyPath: "tripId" },
      { name: "byCategoryId", keyPath: "categoryId" },
    ],
  },
  { name: STORES.appMeta, options: { keyPath: "key" } },
];

function ensureStore(
  database: IDBDatabase,
  transaction: IDBTransaction,
  definition: StoreDefinition,
): void {
  const store = database.objectStoreNames.contains(definition.name)
    ? transaction.objectStore(definition.name)
    : database.createObjectStore(definition.name, definition.options);

  const desired = new Map((definition.indexes ?? []).map((index) => [index.name, index]));
  for (const existing of Array.from(store.indexNames)) {
    if (!desired.has(existing)) {
      store.deleteIndex(existing);
    }
  }
  for (const index of desired.values()) {
    if (!store.indexNames.contains(index.name)) {
      store.createIndex(index.name, index.keyPath as string | string[], index.options);
    }
  }
}

export function ensureCurrentSchema(
  database: IDBDatabase,
  transaction: IDBTransaction,
): void {
  for (const definition of STORE_DEFINITIONS) {
    ensureStore(database, transaction, definition);
  }
}

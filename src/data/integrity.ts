import { STORES, USER_STORES, type UserStoreName } from "./schema";

type RecordLike = Record<string, unknown>;
export type IntegrityData = Partial<Record<UserStoreName, readonly unknown[]>>;

export interface IntegrityDetail {
  readonly relationship: string;
  readonly recordId: unknown;
  readonly value: unknown;
  readonly reason: string;
}

export interface IntegrityResult {
  readonly total: number;
  readonly counts: Readonly<Record<string, number>>;
  readonly details: readonly IntegrityDetail[];
}

interface ReferenceRelationship {
  readonly name: string;
  readonly fromStore: UserStoreName;
  readonly fromField: string;
  readonly toStore: UserStoreName;
  readonly toField: string;
  readonly array?: boolean;
  readonly optional?: boolean;
  readonly requiredWhen?: (record: RecordLike) => boolean;
}

interface UniqueConstraint {
  readonly name: string;
  readonly store: UserStoreName;
  readonly fields: readonly string[];
}

const asRecord = (value: unknown): RecordLike =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as RecordLike)
    : {};

const hasOwn = (value: object, key: PropertyKey): boolean =>
  Object.prototype.hasOwnProperty.call(value, key);

const records = (
  data: IntegrityData,
  store: UserStoreName,
): readonly RecordLike[] => (data[store] ?? []).map(asRecord);

const REFERENCE_RELATIONSHIPS: readonly ReferenceRelationship[] =
  Object.freeze([
    { name: "habits.tripId→trips.id", fromStore: STORES.habits, fromField: "tripId", toStore: STORES.trips, toField: "id" },
    { name: "habitCheckIns.tripId→trips.id", fromStore: STORES.habitCheckIns, fromField: "tripId", toStore: STORES.trips, toField: "id" },
    { name: "habitCheckIns.habitId→habits.id", fromStore: STORES.habitCheckIns, fromField: "habitId", toStore: STORES.habits, toField: "id" },
    { name: "tripItems.tripId→trips.id", fromStore: STORES.tripItems, fromField: "tripId", toStore: STORES.trips, toField: "id" },
    { name: "tripItems.itemId→items.id", fromStore: STORES.tripItems, fromField: "itemId", toStore: STORES.items, toField: "id" },
    { name: "encounters.tripId→trips.id", fromStore: STORES.encounters, fromField: "tripId", toStore: STORES.trips, toField: "id" },
    { name: "encounters.personId→people.id", fromStore: STORES.encounters, fromField: "personId", toStore: STORES.people, toField: "id" },
    { name: "itineraryEvents.tripId→trips.id", fromStore: STORES.itineraryEvents, fromField: "tripId", toStore: STORES.trips, toField: "id" },
    { name: "itineraryEvents.personIds[]→people.id", fromStore: STORES.itineraryEvents, fromField: "personIds", toStore: STORES.people, toField: "id", array: true },
    {
      name: "documents.tripId→trips.id",
      fromStore: STORES.documents,
      fromField: "tripId",
      toStore: STORES.trips,
      toField: "id",
      optional: true,
      requiredWhen: (record) => record.reusable === false,
    },
    { name: "itineraryEvents.documentIds[]→documents.id", fromStore: STORES.itineraryEvents, fromField: "documentIds", toStore: STORES.documents, toField: "id", array: true },
    { name: "itineraryEvents.expenseIds[]→expenses.id", fromStore: STORES.itineraryEvents, fromField: "expenseIds", toStore: STORES.expenses, toField: "id", array: true },
    { name: "journalEntries.tripId→trips.id", fromStore: STORES.journalEntries, fromField: "tripId", toStore: STORES.trips, toField: "id" },
    { name: "placeVisits.tripId→trips.id", fromStore: STORES.placeVisits, fromField: "tripId", toStore: STORES.trips, toField: "id" },
    { name: "placeVisits.placeId→places.id", fromStore: STORES.placeVisits, fromField: "placeId", toStore: STORES.places, toField: "id" },
    { name: "tripMoneySettings.tripId→trips.id", fromStore: STORES.tripMoneySettings, fromField: "tripId", toStore: STORES.trips, toField: "id" },
    { name: "tripWhereabouts.tripId→trips.id", fromStore: STORES.tripWhereabouts, fromField: "tripId", toStore: STORES.trips, toField: "id" },
    { name: "categoryBudgets.tripId→trips.id", fromStore: STORES.categoryBudgets, fromField: "tripId", toStore: STORES.trips, toField: "id" },
    { name: "categoryBudgets.categoryId→expenseCategories.id", fromStore: STORES.categoryBudgets, fromField: "categoryId", toStore: STORES.expenseCategories, toField: "id" },
    { name: "expenses.tripId→trips.id", fromStore: STORES.expenses, fromField: "tripId", toStore: STORES.trips, toField: "id" },
    { name: "expenses.categoryId→expenseCategories.id", fromStore: STORES.expenses, fromField: "categoryId", toStore: STORES.expenseCategories, toField: "id", optional: true },
    { name: "payables.tripId→trips.id", fromStore: STORES.payables, fromField: "tripId", toStore: STORES.trips, toField: "id" },
    { name: "payables.categoryId→expenseCategories.id", fromStore: STORES.payables, fromField: "categoryId", toStore: STORES.expenseCategories, toField: "id", optional: true },
    { name: "payables.expenseId→expenses.id", fromStore: STORES.payables, fromField: "expenseId", toStore: STORES.expenses, toField: "id", optional: true },
    { name: "workItems.tripId→trips.id", fromStore: STORES.workItems, fromField: "tripId", toStore: STORES.trips, toField: "id" },
  ]);

const UNIQUE_INTEGRITY_CONSTRAINTS: readonly UniqueConstraint[] = Object.freeze([
  { name: "habitCheckIns.habitId+date", store: STORES.habitCheckIns, fields: ["habitId", "date"] },
  { name: "tripItems.tripId+itemId", store: STORES.tripItems, fields: ["tripId", "itemId"] },
  { name: "categoryBudgets.tripId+categoryId", store: STORES.categoryBudgets, fields: ["tripId", "categoryId"] },
]);

const labelKey = (value: unknown): string =>
  typeof value === "string"
    ? value.trim().replace(/\s+/g, " ").toLocaleLowerCase()
    : "";

export function analyzeIntegrity(data: IntegrityData = {}): IntegrityResult {
  const counts: Record<string, number> = {};
  const details: IntegrityDetail[] = [];
  const add = (
    name: string,
    recordId: unknown,
    value: unknown,
    reason: string,
  ): void => {
    counts[name] = (counts[name] ?? 0) + 1;
    details.push({
      relationship: name,
      recordId: recordId ?? null,
      value,
      reason,
    });
  };

  for (const relationship of REFERENCE_RELATIONSHIPS) {
    const targets = new Set(
      records(data, relationship.toStore)
        .map((record) => record[relationship.toField])
        .filter((value) => value !== undefined && value !== null),
    );
    counts[relationship.name] = 0;

    for (const record of records(data, relationship.fromStore)) {
      const raw = record[relationship.fromField];
      const values = relationship.array
        ? Array.isArray(raw)
          ? raw
          : []
        : [raw];

      for (const value of values) {
        if (value === undefined || value === null || value === "") {
          const required =
            !relationship.optional || relationship.requiredWhen?.(record) === true;
          if (required && !relationship.array) {
            add(
              relationship.name,
              record.id ?? record.tripId,
              value,
              "missing-required-reference",
            );
          }
          continue;
        }
        if (!targets.has(value)) {
          add(
            relationship.name,
            record.id ?? record.tripId,
            value,
            "dangling-reference",
          );
        }
      }
    }
  }

  for (const constraint of UNIQUE_INTEGRITY_CONSTRAINTS) {
    const seen = new Set<string>();
    counts[constraint.name] = 0;
    for (const record of records(data, constraint.store)) {
      const key = constraint.fields
        .map((field) => String(record[field] ?? ""))
        .join("\u0000");
      if (seen.has(key)) {
        add(constraint.name, record.id, key, "duplicate-unique-key");
      }
      seen.add(key);
    }
  }

  const checkCanonicalLabels = (
    name: string,
    source: readonly RecordLike[],
    keyFor: (record: RecordLike) => string,
  ): void => {
    const seen = new Set<string>();
    counts[name] = 0;
    for (const record of source) {
      const key = keyFor(record);
      if (!key) {
        continue;
      }
      if (seen.has(key)) {
        add(name, record.id, key, "duplicate-canonical-label");
      }
      seen.add(key);
    }
  };

  checkCanonicalLabels(
    "items.canonicalName",
    records(data, STORES.items),
    (record) => labelKey(record.name),
  );
  checkCanonicalLabels(
    "expenseCategories.canonicalName",
    records(data, STORES.expenseCategories),
    (record) => labelKey(record.name),
  );
  checkCanonicalLabels(
    "documents.scope+canonicalTitle",
    records(data, STORES.documents),
    (record) =>
      `${record.reusable === false ? `trip:${String(record.tripId ?? "")}` : "global"}\u0000${labelKey(record.title)}`,
  );

  const maps = Object.fromEntries(
    USER_STORES.map((store) => [
      store,
      new Map(
        records(data, store).map((record) => [
          record.id ?? record.tripId,
          record,
        ]),
      ),
    ]),
  ) as Record<UserStoreName, Map<unknown, RecordLike>>;

  counts["documents.ownership"] = 0;
  for (const document of records(data, STORES.documents)) {
    if (document.reusable === false && !document.tripId) {
      add(
        "documents.ownership",
        document.id,
        document.tripId,
        "trip-document-missing-tripId",
      );
    }
    if (document.reusable === true && hasOwn(document, "tripId")) {
      add(
        "documents.ownership",
        document.id,
        document.tripId,
        "reusable-document-has-tripId",
      );
    }
  }

  const moneySettingsTrips = new Set(
    records(data, STORES.tripMoneySettings).map((record) => record.tripId),
  );
  counts["money.canonicalSettings"] = 0;
  for (const store of [
    STORES.categoryBudgets,
    STORES.expenses,
    STORES.payables,
  ] as const) {
    for (const record of records(data, store)) {
      if (record.tripId && !moneySettingsTrips.has(record.tripId)) {
        add(
          "money.canonicalSettings",
          record.id,
          record.tripId,
          "missing-canonical-money-settings",
        );
      }
    }
  }

  counts["habitCheckIns.tripConsistency"] = 0;
  for (const checkIn of records(data, STORES.habitCheckIns)) {
    const habit = maps[STORES.habits].get(checkIn.habitId);
    if (habit && habit.tripId !== checkIn.tripId) {
      add(
        "habitCheckIns.tripConsistency",
        checkIn.id,
        checkIn.habitId,
        "cross-trip-reference",
      );
    }
  }

  counts["itineraryEvents.documentTripConsistency"] = 0;
  counts["itineraryEvents.expenseTripConsistency"] = 0;
  for (const event of records(data, STORES.itineraryEvents)) {
    for (const documentId of Array.isArray(event.documentIds)
      ? event.documentIds
      : []) {
      const document = maps[STORES.documents].get(documentId);
      if (
        document?.reusable === false &&
        document.tripId !== event.tripId
      ) {
        add(
          "itineraryEvents.documentTripConsistency",
          event.id,
          documentId,
          "cross-trip-reference",
        );
      }
    }
    for (const expenseId of Array.isArray(event.expenseIds)
      ? event.expenseIds
      : []) {
      const expense = maps[STORES.expenses].get(expenseId);
      if (expense && expense.tripId !== event.tripId) {
        add(
          "itineraryEvents.expenseTripConsistency",
          event.id,
          expenseId,
          "cross-trip-reference",
        );
      }
    }
  }

  counts["payables.expenseTripConsistency"] = 0;
  for (const payable of records(data, STORES.payables)) {
    if (!payable.expenseId) {
      continue;
    }
    const expense = maps[STORES.expenses].get(payable.expenseId);
    if (expense && expense.tripId !== payable.tripId) {
      add(
        "payables.expenseTripConsistency",
        payable.id,
        payable.expenseId,
        "cross-trip-reference",
      );
    }
  }

  const referencedPlaces = new Set(
    records(data, STORES.placeVisits).map((record) => record.placeId),
  );
  counts["places.lifecycle"] = 0;
  for (const place of records(data, STORES.places)) {
    if (!referencedPlaces.has(place.id)) {
      add(
        "places.lifecycle",
        place.id,
        place.id,
        "orphan-convenience-entity",
      );
    }
  }

  const referencedCategories = new Set(
    [
      ...records(data, STORES.categoryBudgets).map((record) => record.categoryId),
      ...records(data, STORES.expenses).map((record) => record.categoryId),
      ...records(data, STORES.payables).map((record) => record.categoryId),
    ].filter(Boolean),
  );
  counts["expenseCategories.lifecycle"] = 0;
  for (const category of records(data, STORES.expenseCategories)) {
    if (!referencedCategories.has(category.id)) {
      add(
        "expenseCategories.lifecycle",
        category.id,
        category.id,
        "orphan-convenience-entity",
      );
    }
  }

  return {
    total: details.length,
    counts,
    details,
  };
}

import type { ThemePreference } from "../domain";
import { analyzeIntegrity } from "./integrity";
import { AppDatabase } from "./database";
import {
  DATA_LIMITS,
  DATABASE_VERSION,
  LANDSCAPES,
  STORES,
  USER_STORES,
  type UserData,
  type UserStoreName,
} from "./schema";
import { DEFAULT_CURRENCY_KEY } from "./repositories";

export const BACKUP_FORMAT = "ayana.backup";
export const BACKUP_FORMAT_VERSION = 1;

export const BackupContract = Object.freeze({
  format: BACKUP_FORMAT,
  formatVersion: BACKUP_FORMAT_VERSION,
});

interface BackupSettings {
  readonly themePreference: ThemePreference;
  readonly defaultCurrency: string;
}

export interface BackupEnvelope {
  readonly format: typeof BACKUP_FORMAT;
  readonly formatVersion: typeof BACKUP_FORMAT_VERSION;
  readonly databaseSchemaVersion: typeof DATABASE_VERSION;
  readonly exportedAt: string;
  readonly settings: BackupSettings;
  readonly data: UserData;
}

interface RecordSchema {
  readonly key: string;
  readonly required: readonly string[];
  readonly optional: readonly string[];
}

const BACKUP_RECORD_SCHEMAS: Readonly<Record<UserStoreName, RecordSchema>> =
  Object.freeze({
    [STORES.trips]: { key: "id", required: ["id", "name", "kind", "startDate", "endDate", "timeZone", "createdAt", "updatedAt"], optional: [] },
    [STORES.inboxItems]: { key: "id", required: ["id", "content", "createdAt", "updatedAt"], optional: [] },
    [STORES.corrections]: { key: "id", required: ["id", "text", "kind", "guessed", "createdAt"], optional: [] },
    [STORES.workItems]: { key: "id", required: ["id", "tripId", "kind", "title", "completed", "createdAt", "updatedAt"], optional: ["priority", "dueAt", "note", "completedAt"] },
    [STORES.habits]: { key: "id", required: ["id", "tripId", "title", "cadence", "createdAt", "updatedAt"], optional: [] },
    [STORES.habitCheckIns]: { key: "id", required: ["id", "tripId", "habitId", "date", "createdAt"], optional: [] },
    [STORES.items]: { key: "id", required: ["id", "name", "category", "createdAt", "updatedAt"], optional: ["essential", "defaultQuantity", "guessed"] },
    [STORES.tripItems]: { key: "id", required: ["id", "tripId", "itemId", "state", "quantity", "acquiredDuringTrip", "createdAt", "updatedAt"], optional: ["bag", "location", "notes", "maybe", "toGet", "position"] },
    [STORES.people]: { key: "id", required: ["id", "name", "createdAt", "updatedAt"], optional: ["phone", "email", "otherContact", "socialLink", "notes"] },
    [STORES.encounters]: { key: "id", required: ["id", "tripId", "personId", "createdAt", "updatedAt"], optional: ["occurredAt", "place", "context", "notes", "followUpNote", "fromPlanId"] },
    [STORES.itineraryEvents]: { key: "id", required: ["id", "tripId", "title", "startsAt", "personIds", "documentIds", "expenseIds", "completed", "createdAt", "updatedAt"], optional: ["location", "reminderMinutesBefore", "notes", "timeZone", "allDay", "endDate"] },
    [STORES.documents]: { key: "id", required: ["id", "title", "kind", "reusable", "createdAt", "updatedAt"], optional: ["tripId", "referenceNumber", "externalUrl", "notes"] },
    [STORES.journalEntries]: { key: "id", required: ["id", "tripId", "type", "content", "occurredAt", "createdAt", "updatedAt"], optional: ["pinnedToToday", "importantUntil"] },
    [STORES.places]: { key: "id", required: ["id", "name", "createdAt", "updatedAt"], optional: [] },
    [STORES.placeVisits]: { key: "id", required: ["id", "tripId", "placeId", "createdAt", "updatedAt"], optional: ["occurredAt", "context", "notes"] },
    [STORES.tripMoneySettings]: { key: "tripId", required: ["tripId", "currency", "createdAt", "updatedAt"], optional: ["budgetAmount"] },
    [STORES.tripWhereabouts]: { key: "tripId", required: ["tripId", "createdAt", "updatedAt"], optional: ["latitude", "longitude", "accuracy", "seenAt", "timeZone", "landscape"] },
    [STORES.expenseCategories]: { key: "id", required: ["id", "name", "createdAt", "updatedAt"], optional: [] },
    [STORES.categoryBudgets]: { key: "id", required: ["id", "tripId", "categoryId", "amount", "createdAt", "updatedAt"], optional: [] },
    [STORES.expenses]: { key: "id", required: ["id", "tripId", "amount", "occurredOn", "createdAt", "updatedAt"], optional: ["categoryId", "place", "note", "paymentMethod"] },
    [STORES.payables]: { key: "id", required: ["id", "tripId", "title", "paid", "createdAt", "updatedAt"], optional: ["amount", "categoryId", "dueDate", "notes", "expenseId"] },
  });

const BACKUP_TEXT_LIMITS: Readonly<
  Partial<Record<UserStoreName, Readonly<Record<string, number>>>>
> = Object.freeze({
  [STORES.trips]: { name: 120 },
  [STORES.inboxItems]: { content: 1200 },
  [STORES.corrections]: { text: 1200, kind: 20, guessed: 20 },
  [STORES.workItems]: { title: 180, note: 1200 },
  [STORES.habits]: { title: 180 },
  [STORES.items]: { name: 140, category: 80 },
  [STORES.tripItems]: { bag: 100, location: 120, notes: 600 },
  [STORES.people]: { name: 120, phone: 80, email: 180, otherContact: 240, socialLink: 500, notes: 1500 },
  [STORES.encounters]: { place: 180, context: 500, notes: 1500, followUpNote: 500 },
  [STORES.itineraryEvents]: { title: 180, location: 180, notes: 1200 },
  [STORES.documents]: { title: 180, referenceNumber: 180, externalUrl: 1000, notes: 1500 },
  [STORES.journalEntries]: { content: 6000 },
  [STORES.places]: { name: 180 },
  [STORES.placeVisits]: { context: 500, notes: 1500 },
  [STORES.expenseCategories]: { name: 80 },
  [STORES.expenses]: { place: 180, note: 1200, paymentMethod: 100 },
  [STORES.payables]: { title: 180, notes: 1200 },
});

class BackupValidationError extends Error {
  constructor(
    message: string,
    readonly details: readonly string[] = [],
  ) {
    super(message);
    this.name = "BackupValidationError";
  }
}

type RecordLike = Record<string, unknown>;

const isObject = (value: unknown): value is RecordLike =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const hasOwn = (value: object, key: PropertyKey): boolean =>
  Object.prototype.hasOwnProperty.call(value, key);

const isText = (value: unknown): value is string => typeof value === "string";
const isNonEmptyText = (value: unknown): value is string =>
  isText(value) && value.trim().length > 0;
const isInstant = (value: unknown): value is string =>
  isText(value) && Number.isFinite(Date.parse(value));

const isDate = (value: unknown): value is string => {
  if (!isText(value) || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
};

const isTimeZone = (value: unknown): value is string => {
  if (!isNonEmptyText(value) || value.length > 64) {
    return false;
  }
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value }).format();
    return true;
  } catch {
    return false;
  }
};

const isCurrencyCode = (value: unknown): value is string =>
  isText(value) && /^[A-Z]{3}$/.test(value);

const isTwoDecimalCurrency = (value: unknown): value is string => {
  if (!isCurrencyCode(value)) {
    return false;
  }
  try {
    const options = new Intl.NumberFormat("en", {
      style: "currency",
      currency: value,
    }).resolvedOptions();
    return (
      options.minimumFractionDigits === 2 &&
      options.maximumFractionDigits === 2
    );
  } catch {
    return false;
  }
};

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

const isNonNegativeNumber = (value: unknown): value is number =>
  isFiniteNumber(value) && value >= 0 && value <= DATA_LIMITS.moneyAmount;

const isPositiveNumber = (value: unknown): value is number =>
  isFiniteNumber(value) && value > 0 && value <= DATA_LIMITS.moneyAmount;

const isIdArray = (value: unknown): value is string[] =>
  Array.isArray(value) &&
  value.every(isNonEmptyText) &&
  new Set(value).size === value.length;

const isCanonicalText = (
  store: UserStoreName,
  field: string,
  value: unknown,
): value is string => {
  const limit = BACKUP_TEXT_LIMITS[store]?.[field];
  return (
    limit !== undefined &&
    isText(value) &&
    value.trim().length > 0 &&
    value.length <= limit
  );
};

function fieldIsValid(
  store: UserStoreName,
  field: string,
  value: unknown,
): boolean {
  if (["id", "tripId", "habitId", "itemId", "personId", "placeId", "categoryId", "expenseId", "fromPlanId"].includes(field)) return isNonEmptyText(value);
  if (["createdAt", "updatedAt", "startsAt", "dueAt", "occurredAt", "completedAt", "seenAt"].includes(field)) return isInstant(value);
  if (field === "latitude") return isFiniteNumber(value) && Math.abs(value) <= 90;
  if (field === "longitude") return isFiniteNumber(value) && Math.abs(value) <= 180;
  if (field === "accuracy") return isFiniteNumber(value) && value >= 0 && value <= 1_000_000;
  if (field === "landscape") return (LANDSCAPES as readonly unknown[]).includes(value);
  if (["startDate", "endDate", "date", "importantUntil", "occurredOn", "dueDate"].includes(field)) return isDate(value);
  if (field === "timeZone") return isTimeZone(value);
  // A correction's kinds are words the app reads (it ignores any it doesn't know), not flags.
  if (store === STORES.corrections && (field === "kind" || field === "guessed")) return isNonEmptyText(value);
  if (["completed", "acquiredDuringTrip", "reusable", "paid", "pinnedToToday", "essential", "guessed", "maybe", "toGet", "allDay"].includes(field)) return typeof value === "boolean";
  if (field === "budgetAmount") return isNonNegativeNumber(value);
  if (field === "amount") return isPositiveNumber(value);
  if (field === "position") return Number.isInteger(value) && Number(value) >= 0 && Number(value) < 100_000;
  if (field === "quantity" || field === "defaultQuantity") return Number.isInteger(value) && Number(value) > 0 && Number(value) <= DATA_LIMITS.tripItemQuantity;
  if (field === "reminderMinutesBefore") return [0, 15, 30, 60, 120, 1440].includes(Number(value));
  if (["personIds", "documentIds", "expenseIds"].includes(field)) return isIdArray(value);
  // Amounts are kept to two decimals, so a currency must have two (as the default must too).
  if (field === "currency") return isTwoDecimalCurrency(value);

  if (field === "kind") {
    if (store === STORES.trips) return value === "short" || value === "extended";
    if (store === STORES.workItems) return value === "preparation" || value === "task" || value === "goal";
    if (store === STORES.documents) return ["passport", "ticket", "booking", "insurance", "permit", "other"].includes(String(value));
    return isNonEmptyText(value);
  }

  if (field === "cadence") return ["daily", "weekly", "flexible"].includes(String(value));
  if (field === "state") return ["need", "ready", "packed", "with-me", "return-packed", "home"].includes(String(value));
  if (field === "priority") return ["normal", "important"].includes(String(value));
  if (field === "type") return ["journal", "note", "decision", "reflection", "final-reflection"].includes(String(value));

  if (field === "email") {
    return isCanonicalText(store, field, value) && /^\S+@\S+\.\S+$/.test(value);
  }

  if (field === "socialLink" || field === "externalUrl") {
    if (!isCanonicalText(store, field, value)) {
      return false;
    }
    try {
      const url = new URL(value);
      return url.protocol === "http:" || url.protocol === "https:";
    } catch {
      return false;
    }
  }

  return isCanonicalText(store, field, value);
}

function validateRecord(
  store: UserStoreName,
  record: unknown,
  schema: RecordSchema,
  index: number,
  errors: string[],
): void {
  if (!isObject(record)) {
    errors.push(`${store}[${index}] must be an object.`);
    return;
  }

  const allowed = new Set([...schema.required, ...schema.optional]);

  for (const field of schema.required) {
    if (!hasOwn(record, field)) {
      errors.push(`${store}[${index}] is missing ${field}.`);
    } else if (!fieldIsValid(store, field, record[field])) {
      errors.push(`${store}[${index}].${field} has an invalid value.`);
    }
  }

  for (const field of schema.optional) {
    if (
      hasOwn(record, field) &&
      record[field] !== undefined &&
      !fieldIsValid(store, field, record[field])
    ) {
      errors.push(`${store}[${index}].${field} has an invalid value.`);
    }
  }

  for (const field of Object.keys(record)) {
    if (!allowed.has(field)) {
      errors.push(`${store}[${index}] contains unsupported field ${field}.`);
    }
  }

  // a journey's latest position is whole or absent: where, how sure, when and in which zone
  if (store === STORES.tripWhereabouts) {
    const position = ["latitude", "longitude", "accuracy", "seenAt", "timeZone"].filter((field) => hasOwn(record, field) && record[field] !== undefined);
    if (position.length !== 0 && position.length !== 5) errors.push(`${store}[${index}] has part of a position.`);
  }

  if (store === STORES.documents) {
    if (record.reusable === false && !isNonEmptyText(record.tripId)) {
      errors.push(`${store}[${index}] trip-owned document requires tripId.`);
    }
    if (record.reusable === true && hasOwn(record, "tripId")) {
      errors.push(`${store}[${index}] reusable document must not contain tripId.`);
    }
  }

  if (store === STORES.workItems) {
    if (
      record.kind !== "task" &&
      ["priority", "dueAt", "note"].some((field) => hasOwn(record, field))
    ) {
      errors.push(`${store}[${index}] non-task work item contains task-only fields.`);
    }
  }

  if (
    store === STORES.trips &&
    typeof record.startDate === "string" &&
    typeof record.endDate === "string" &&
    record.endDate < record.startDate
  ) {
    errors.push(`${store}[${index}] endDate is before startDate.`);
  }
}

/**
 * A backup from the schema before journeys had whereabouts (16) is the same but for that store: it is read
 * as having none, so a backup made before stage 5 still restores.
 */
function upgradeBackup(value: unknown): unknown {
  if (!isObject(value) || value.databaseSchemaVersion !== 16 || !isObject(value.data) || hasOwn(value.data, STORES.tripWhereabouts)) return value;
  return { ...value, databaseSchemaVersion: DATABASE_VERSION, data: { ...value.data, [STORES.tripWhereabouts]: [] } };
}

function validateBackup(original: unknown): BackupEnvelope {
  const value = upgradeBackup(original);
  if (!isObject(value)) {
    throw new BackupValidationError("Backup must be a JSON object.");
  }

  const errors: string[] = [];

  if (value.format !== BACKUP_FORMAT) {
    errors.push("Backup format identifier is not recognized.");
  }
  if (value.formatVersion !== BACKUP_FORMAT_VERSION) {
    errors.push(`Backup format version must be ${BACKUP_FORMAT_VERSION}.`);
  }
  if (value.databaseSchemaVersion !== DATABASE_VERSION) {
    errors.push(
      `Backup database schema v${String(value.databaseSchemaVersion ?? "?")} does not match Ayana v${DATABASE_VERSION}.`,
    );
  }
  if (!isInstant(value.exportedAt)) {
    errors.push("Backup exportedAt must be a valid timestamp.");
  }

  if (!isObject(value.settings)) {
    errors.push("Backup settings are missing.");
  } else {
    if (!["system", "light", "dark"].includes(String(value.settings.themePreference))) {
      errors.push("Backup theme preference is invalid.");
    }
    if (!isTwoDecimalCurrency(value.settings.defaultCurrency)) {
      errors.push("Backup default currency is invalid for Ayana's two-decimal Money model.");
    }
    for (const field of Object.keys(value.settings)) {
      if (!["themePreference", "defaultCurrency"].includes(field)) {
        errors.push(`Backup settings contain unsupported field ${field}.`);
      }
    }
  }

  if (!isObject(value.data)) {
    errors.push("Backup data is missing.");
  } else {
    const expected = new Set<string>(USER_STORES);
    for (const store of USER_STORES) {
      const storeData = value.data[store];
      if (!Array.isArray(storeData)) {
        errors.push(`Backup data.${store} must be an array.`);
        continue;
      }

      const schema = BACKUP_RECORD_SCHEMAS[store];
      storeData.forEach((record, index) =>
        validateRecord(store, record, schema, index, errors),
      );

      const seen = new Set<unknown>();
      for (const record of storeData) {
        if (!isObject(record)) {
          continue;
        }
        const key = record[schema.key];
        if (key === undefined || key === null) {
          continue;
        }
        if (seen.has(key)) {
          errors.push(`${store} contains duplicate primary key ${String(key)}.`);
        }
        seen.add(key);
      }
    }

    for (const store of Object.keys(value.data)) {
      if (!expected.has(store)) {
        errors.push(`Backup contains unknown store ${store}.`);
      }
    }

    const integrity = analyzeIntegrity(value.data);
    for (const detail of integrity.details) {
      errors.push(`${detail.relationship}: ${detail.reason}.`);
    }
  }

  if (errors.length > 0) {
    throw new BackupValidationError(
      `Backup validation failed: ${errors.slice(0, 3).join(" ")}`,
      errors,
    );
  }

  return value as unknown as BackupEnvelope;
}

export class BackupRepository {
  constructor(private readonly database: AppDatabase) {}


  async exportData(): Promise<UserData> {
    const entries = await Promise.all(
      USER_STORES.map(async (store) => [store, await this.database.getAll(store)] as const),
    );
    return Object.fromEntries(entries) as unknown as UserData;
  }

  async summary(): Promise<{
    readonly recordCount: number;
    readonly tripCount: number;
    readonly databaseVersion: number;
  }> {
    const records = await Promise.all(
      USER_STORES.map((store) => this.database.getAll(store)),
    );
    const tripIndex = USER_STORES.indexOf(STORES.trips);
    return {
      recordCount: records.reduce((total, entries) => total + entries.length, 0),
      tripCount: tripIndex >= 0 ? records[tripIndex]?.length ?? 0 : 0,
      databaseVersion: DATABASE_VERSION,
    };
  }

  async restoreData(
    data: UserData,
    defaultCurrency: string,
  ): Promise<void> {
    await this.database.replaceUserDataAtomically(data, [
      {
        key: DEFAULT_CURRENCY_KEY,
        value: defaultCurrency,
        updatedAt: new Date().toISOString(),
      },
    ]);
  }

  backupContract(): typeof BackupContract {
    return BackupContract;
  }

  validateBackup(value: unknown): BackupEnvelope {
    return validateBackup(value);
  }

  databaseVersion(): number {
    return DATABASE_VERSION;
  }
}

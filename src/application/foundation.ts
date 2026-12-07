import { currency as checkedCurrency } from "../domain/graph/values";
import { uuid7 } from "../domain/graph/identity";
import type {
    CurrencyCode,
    IanaTimeZone,
    ISODate,
    ISOInstant,
    Item,
    Trip,
    StorageHealthProvider,
} from "../domain";
import type { StorageStatus } from "./contracts";

type ErrorFactory = (message: string) => Error;

/** Field changes for a record: a value sets the field, `undefined` removes it. */
export type RecordPatch<T> = { readonly [K in keyof T]?: T[K] | undefined };

export interface RecordsApi {
    createId<T extends string = string>(prefix: string): T;
    require<T>(value: T | null | undefined | Promise<T | null | undefined>, message: string): Promise<T>;
    patch<T extends object>(base: T, changes: RecordPatch<T>): T;
    now(): ISOInstant;
}

export interface TextApi {
    required(value: string | null | undefined, maxLength: number, emptyMessage: string, longMessage: string, makeError: ErrorFactory, collapseWhitespace?: boolean): string;
    optional(value: string | null | undefined, maxLength: number, longMessage: string, makeError: ErrorFactory, collapseWhitespace?: boolean): string | undefined;
    key(value: string): string;
    /** Two names in order, as a person reads them: case and accents aside. */
    compare(a: string, b: string): number;
    assignOptional(target: Record<PropertyKey, unknown>, key: PropertyKey, value: unknown): void;
    setOptional(target: Record<PropertyKey, unknown>, key: PropertyKey, value: unknown): void;
}

export interface ReusableApi {
    indexByName<T>(records: readonly T[], nameOf: (record: T) => string): Map<string, T>;
    resolveByName<T>(
        name: string,
        index: Map<string, T>,
        create: () => T,
        save: (record: T) => Promise<unknown>,
    ): Promise<{ record: T; created: boolean }>;
}

export interface CompletionSummary {
    readonly total: number;
    readonly completed: number;
    readonly outstanding: number;
    readonly percent: number;
    readonly complete: boolean;
}

export interface CompletionApi {
    summarize<T extends { readonly completed: boolean }>(items: readonly T[]): CompletionSummary;
}

export interface DatesApi {
    isIsoDate(value: unknown): value is ISODate;
    localDateTimeToIso(value: string, timeZone: string, emptyMessage: string, invalidMessage: string, makeError: ErrorFactory): ISOInstant;
    optionalLocalDateTimeToIso(value: string | null | undefined, timeZone: string, invalidMessage: string, makeError: ErrorFactory): ISOInstant | undefined;
}

export interface ZonedDateParts {
    readonly year: number;
    readonly month: number;
    readonly day: number;
    readonly hour: number;
    readonly minute: number;
    readonly second: number;
}

/** An instant as the app passes one around: a Temporal.Instant, the ISO text it is stored as, or epoch milliseconds. */
export type InstantInput = Temporal.Instant | string | number;

/**
 * Every date and time in Ayana goes through Temporal, by way of these few helpers: the clock, the
 * ISO text instants and days are stored as, days in a zone, and formatting for people to read.
 */
export interface TimeApi {
    /** This moment: the one place Ayana reads the clock. */
    now(): Temporal.Instant;
    /** An instant from stored ISO text (with its offset) or epoch milliseconds. */
    instant(value: InstantInput): Temporal.Instant;
    /** Epoch milliseconds, as the graph and the sky keep them. */
    epoch(value: InstantInput): number;
    /** The ISO text an instant is stored as: UTC with milliseconds ("2026-12-07T09:30:00.000Z"). */
    iso(value: InstantInput): ISOInstant;
    localIsoDate(at?: InstantInput): ISODate;
    classifyTrip(trip: Pick<Trip, "startDate" | "endDate">, today?: string): "active" | "upcoming" | "past" | "unscheduled";
    dayDistance(start: string, end: string): number;
    /** Noon on a calendar day, in a zone (the device's when none is named). */
    noon(value: string, timeZone?: string): Temporal.Instant;
    addDays(value: string, days: number): ISODate;
    startOfIsoWeek(value: string): ISODate;
    /** The day of the week: 1 for Monday to 7 for Sunday. */
    weekday(value: string): number;
    /** Whether a year, month and day name a day on the calendar (no 31 June). */
    exists(year: number, month: number, day: number): boolean;
    formatter(locale: string | undefined, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat;
    systemTimeZone(): IanaTimeZone;
    isValidTimeZone(value: unknown): value is IanaTimeZone;
    normalizeTimeZone(value?: string | null, fallback?: string): IanaTimeZone;
    zonedParts(at: InstantInput, timeZone: string): ZonedDateParts;
    dateInTimeZone(at?: InstantInput, timeZone?: string): ISODate;
    instantToTripLocal(instant: InstantInput | null | undefined, timeZone?: string): string;
    /** A wall-clock time in a zone, resolved as the graph resolves one: a time in a fold is the earlier, a time in a gap moves forward by the gap. */
    localDateTimeToInstant(value: string, timeZone?: string): ISOInstant;
    resolveEventTimeZone(
        event: { readonly timeZone?: string } | null | undefined,
        trip: { readonly timeZone?: string } | null | undefined,
    ): IanaTimeZone;
    /** An instant for people to read, in a zone. */
    format(at: InstantInput, timeZone: string, options: Intl.DateTimeFormatOptions, locale?: string): string;
    /** A calendar day for people to read, as that day wherever they are. */
    formatDay(value: string, options: Intl.DateTimeFormatOptions, locale?: string): string;
}

export interface ItemCategoriesApi {
    readonly defaults: readonly string[];
    value(item: Pick<Item, "category"> | null | undefined): string;
    normalize(value: unknown, errorFactory: ErrorFactory): string;
    list(items: readonly Pick<Item, "category">[]): string[];
}

export class StoragePersistenceService {
    async request(): Promise<StorageStatus["persistenceStatus"]> {
        const storage = navigator.storage;
        if (!storage || typeof storage.persist !== "function")
            return "unsupported";
        try {
            if (typeof storage.persisted === "function" && (await storage.persisted())) {
                return "granted";
            }
            return (await storage.persist()) ? "granted" : "not-granted";
        }
        catch {
            return "not-granted";
        }
    }
}

export class StorageStatusService {
    declare private readonly storageInfo: StorageHealthProvider;
    declare private readonly persistence: StoragePersistenceService;
    constructor(storageInfo: StorageHealthProvider, persistence: StoragePersistenceService) {
        this.storageInfo = storageInfo;
        this.persistence = persistence;
    }
    async check(): Promise<StorageStatus> {
        const databaseOk = await this.storageInfo.healthCheck();
        const persistenceStatus = await this.persistence.request();
        return { databaseOk, persistenceStatus };
    }
}

export const Records = {} as RecordsApi;
{
    function createId<T extends string = string>(_prefix: string): T {
        return uuid7() as unknown as T;
    }
    Records.createId = createId;
    async function require<T>(value: T | null | undefined | Promise<T | null | undefined>, message: string): Promise<T> {
        const record = await value;
        if (!record)
            throw new Error(message);
        return record;
    }
    Records.require = require;
    function patch<T extends object>(base: T, changes: RecordPatch<T>): T {
        const next: Record<string, unknown> = { ...(base as Record<string, unknown>) };
        for (const [key, value] of Object.entries(changes)) {
            if (value === undefined)
                delete next[key];
            else
                next[key] = value;
        }
        return next as T;
    }
    Records.patch = patch;
    Records.now = () => Time.iso(Time.now());
}
export const Text = {} as TextApi;
{
    function required(value: string | null | undefined, maxLength: number, emptyMessage: string, longMessage: string, makeError: ErrorFactory, collapseWhitespace = true): string {
        const trimmed = value?.trim() ?? "";
        const normalized = collapseWhitespace ? trimmed.replace(/\s+/g, " ") : trimmed.replace(/\r\n?/g, "\n");
        if (!normalized)
            throw makeError(emptyMessage);
        if (normalized.length > maxLength)
            throw makeError(longMessage);
        return normalized;
    }
    Text.required = required;
    function optional(value: string | null | undefined, maxLength: number, longMessage: string, makeError: ErrorFactory, collapseWhitespace = true): string | undefined {
        const trimmed = value?.trim() ?? "";
        const normalized = collapseWhitespace ? trimmed.replace(/\s+/g, " ") : trimmed.replace(/\r\n?/g, "\n");
        if (normalized.length > maxLength)
            throw makeError(longMessage);
        return normalized || undefined;
    }
    Text.optional = optional;
    function key(value: string): string {
        return value.trim().replace(/\s+/g, " ").toLocaleLowerCase();
    }
    Text.key = key;
    // One collator, made once: comparing with options builds a new one on every call, which a sort of hundreds of names feels.
    const collator = new Intl.Collator(undefined, { sensitivity: "base" });
    Text.compare = (a, b) => collator.compare(a, b);
    function assignOptional(target: Record<PropertyKey, unknown>, key: PropertyKey, value: unknown): void {
        if (value !== undefined)
            target[key] = value;
    }
    Text.assignOptional = assignOptional;
    function setOptional(target: Record<PropertyKey, unknown>, key: PropertyKey, value: unknown): void {
        if (value === undefined)
            delete target[key];
        else
            target[key] = value;
    }
    Text.setOptional = setOptional;
}
export const Reusable = {} as ReusableApi;
{
    function indexByName<T>(records: readonly T[], nameOf: (record: T) => string): Map<string, T> {
        return new Map(records.map((record) => [Text.key(nameOf(record)), record]));
    }
    Reusable.indexByName = indexByName;
    async function resolveByName<T>(name: string, index: Map<string, T>, create: () => T, save: (record: T) => Promise<unknown>): Promise<{ record: T; created: boolean }> {
        const key = Text.key(name);
        const existing = index.get(key);
        if (existing)
            return { record: existing, created: false };
        const record = create();
        await save(record);
        index.set(key, record);
        return { record, created: true };
    }
    Reusable.resolveByName = resolveByName;
}
export const Completion = {} as CompletionApi;
{
    function summarize<T extends { readonly completed: boolean }>(items: readonly T[]): CompletionSummary {
        const total = items.length;
        const completed = items.filter((item) => item.completed).length;
        const outstanding = total - completed;
        return {
            total,
            completed,
            outstanding,
            percent: total === 0 ? 0 : Math.round((completed / total) * 100),
            complete: total > 0 && outstanding === 0
        };
    }
    Completion.summarize = summarize;
}
export const Dates = {} as DatesApi;
{
    function isIsoDate(value: unknown): value is ISODate {
        if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
            return false;
        try { Temporal.PlainDate.from(value); return true; }
        catch { return false; }
    }
    Dates.isIsoDate = isIsoDate;
    function localDateTimeToIso(value: string, timeZone: string, emptyMessage: string, invalidMessage: string, makeError: ErrorFactory): ISOInstant {
        const normalized = value.trim();
        if (!normalized)
            throw makeError(emptyMessage);
        try {
            return Time.localDateTimeToInstant(normalized, timeZone);
        }
        catch {
            throw makeError(invalidMessage);
        }
    }
    Dates.localDateTimeToIso = localDateTimeToIso;
    function optionalLocalDateTimeToIso(value: string | null | undefined, timeZone: string, invalidMessage: string, makeError: ErrorFactory): ISOInstant | undefined {
        const normalized = value?.trim();
        if (!normalized)
            return undefined;
        try {
            return Time.localDateTimeToInstant(normalized, timeZone);
        }
        catch {
            throw makeError(invalidMessage);
        }
    }
    Dates.optionalLocalDateTimeToIso = optionalLocalDateTimeToIso;
}

export function normalizeCurrencyCode(value: string | null | undefined): CurrencyCode | null {
    const normalized = value?.trim().toUpperCase() ?? "";
    return /^[A-Z]{3}$/.test(normalized) ? normalized as CurrencyCode : null;
}

export function normalizeSupportedCurrencyCode(value: string | null | undefined): CurrencyCode | null {
    const normalized = normalizeCurrencyCode(value);
    try { return normalized ? checkedCurrency(normalized) as CurrencyCode : null; } catch { return null; }
}

/**
 * A bounded memo, the one cache: what `make` gives for a key is kept, and once `limit` keys are kept
 * they are all let go together (the simplest bound; what is still in use is soon made again). For
 * work asked again and again with the same answer: a line read at every keystroke, the same
 * moment read many times over. Keys are compared as a Map compares them.
 */
export function memo<K, V>(limit: number): (key: K, make: () => V) => V {
    const kept = new Map<K, V>();
    return (key, make) => {
        if (kept.has(key)) return kept.get(key) as V;
        const value = make();
        if (kept.size >= limit) kept.clear();
        kept.set(key, value);
        return value;
    };
}

export const Time = {} as TimeApi;
{
    const pad = (value: number, width = 2) => String(value).padStart(width, "0");
    function now(): Temporal.Instant {
        return Temporal.Now.instant();
    }
    Time.now = now;
    function instant(value: InstantInput): Temporal.Instant {
        if (typeof value === "number") return Temporal.Instant.fromEpochMilliseconds(Math.trunc(value));
        return typeof value === "string" ? Temporal.Instant.from(value) : value;
    }
    Time.instant = instant;
    Time.epoch = (value) => instant(value).epochMilliseconds;
    Time.iso = (value) => instant(value).toString({ fractionalSecondDigits: 3 }) as ISOInstant;
    function classifyTrip(trip: Pick<Trip, "startDate" | "endDate">, today: string = Time.localIsoDate()): "active" | "upcoming" | "past" | "unscheduled" {
        if (!trip.startDate || !trip.endDate) return "unscheduled";
        if (trip.endDate < today)
            return "past";
        if (trip.startDate > today)
            return "upcoming";
        return "active";
    }
    Time.classifyTrip = classifyTrip;
    // Days are read many times over while a screen is drawn; the same few are parsed once.
    const days = memo<string, Temporal.PlainDate>(512);
    const plain = (value: string) => days(value, () => Temporal.PlainDate.from(value));
    Time.dayDistance = (start, end) => plain(start).until(plain(end), { largestUnit: "days" }).days;
    Time.noon = (value, timeZone = systemTimeZone()) =>
        plain(value).toZonedDateTime({ timeZone: normalizeTimeZone(timeZone), plainTime: "12:00" }).toInstant();
    Time.addDays = (value, count) => plain(value).add({ days: count }).toString() as ISODate;
    Time.startOfIsoWeek = (value) => { const date = plain(value); return date.subtract({ days: date.dayOfWeek - 1 }).toString() as ISODate; };
    Time.weekday = (value) => plain(value).dayOfWeek;
    Time.exists = (year, month, day) => {
        try { Temporal.PlainDate.from({ year, month, day }, { overflow: "reject" }); return true; }
        catch { return false; }
    };
    // Building an Intl formatter is costly; the same few are reused many times per screen.
    const formatters = memo<string, Intl.DateTimeFormat>(200);
    function formatter(locale: string | undefined, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
        return formatters(`${locale ?? ""}|${JSON.stringify(options)}`, () => new Intl.DateTimeFormat(locale, options));
    }
    Time.formatter = formatter;
    let systemZone: { readonly zone: IanaTimeZone; readonly at: number } | undefined;
    function systemTimeZone(): IanaTimeZone {
        // Asked for often; the device's zone rarely changes, so it is read at most once a minute.
        const elapsed = performance.now();
        if (systemZone && elapsed - systemZone.at < 60000) return systemZone.zone;
        let zone: IanaTimeZone;
        try { zone = (Temporal.Now.timeZoneId() || "UTC") as IanaTimeZone; }
        catch { zone = "UTC" as IanaTimeZone; }
        systemZone = { zone, at: elapsed };
        return zone;
    }
    Time.systemTimeZone = systemTimeZone;
    const validZones = new Set<string>();
    function isValidTimeZone(value: unknown): value is IanaTimeZone {
        if (!value || typeof value !== "string") return false;
        if (validZones.has(value)) return true;
        // Temporal also reads a zone out of a whole date-time ("…[Asia/Tokyo]"); only a zone's own name counts.
        try { if (Temporal.Instant.fromEpochMilliseconds(0).toZonedDateTimeISO(value).timeZoneId.toLowerCase() !== value.toLowerCase()) return false; }
        catch { return false; }
        validZones.add(value);
        return true;
    }
    Time.isValidTimeZone = isValidTimeZone;
    function normalizeTimeZone(value?: string | null, fallback: string = systemTimeZone()): IanaTimeZone {
        const normalized = value?.trim();
        if (!normalized) return fallback as IanaTimeZone;
        if (!isValidTimeZone(normalized)) throw new RangeError("Invalid IANA time zone.");
        return normalized;
    }
    Time.normalizeTimeZone = normalizeTimeZone;
    // The same moment is read many times over (each keystroke reads "now" several times), and the
    // answer depends on nothing else, so recent answers are remembered.
    const recentParts = memo<string, ZonedDateParts>(256);
    function zonedParts(at: InstantInput, timeZone: string): ZonedDateParts {
        return recentParts(`${typeof at === "object" ? at.epochMilliseconds : at}|${timeZone}`, () => {
            const zoned = instant(at).toZonedDateTimeISO(normalizeTimeZone(timeZone));
            return { year: zoned.year, month: zoned.month, day: zoned.day, hour: zoned.hour, minute: zoned.minute, second: zoned.second };
        });
    }
    Time.zonedParts = zonedParts;
    function dateInTimeZone(at: InstantInput = now(), timeZone: string = systemTimeZone()): ISODate {
        const parts = zonedParts(at, timeZone);
        return `${pad(parts.year, 4)}-${pad(parts.month)}-${pad(parts.day)}` as ISODate;
    }
    Time.dateInTimeZone = dateInTimeZone;
    Time.localIsoDate = (at = now()) => dateInTimeZone(at, systemTimeZone());
    function instantToTripLocal(at: InstantInput | null | undefined, timeZone: string = systemTimeZone()): string {
        if (!at) return "";
        let parts: ZonedDateParts;
        try { parts = zonedParts(at, timeZone); }
        catch { return ""; }
        return `${pad(parts.year, 4)}-${pad(parts.month)}-${pad(parts.day)}T${pad(parts.hour)}:${pad(parts.minute)}`;
    }
    Time.instantToTripLocal = instantToTripLocal;
    function localDateTimeToInstant(value: string, timeZone: string = systemTimeZone()): ISOInstant {
        if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(value)) throw new RangeError("Invalid local date-time.");
        const local = Temporal.PlainDateTime.from(value);
        return Time.iso(local.toZonedDateTime(normalizeTimeZone(timeZone), { disambiguation: "compatible" }).toInstant());
    }
    Time.localDateTimeToInstant = localDateTimeToInstant;
    function resolveEventTimeZone(event: { readonly timeZone?: string } | null | undefined, trip: { readonly timeZone?: string } | null | undefined): IanaTimeZone {
        return normalizeTimeZone(event?.timeZone, normalizeTimeZone(trip?.timeZone));
    }
    Time.resolveEventTimeZone = resolveEventTimeZone;
    Time.format = (at, timeZone, options, locale) =>
        formatter(locale, { ...options, timeZone: normalizeTimeZone(timeZone) }).format(typeof at === "number" ? at : Time.epoch(at));
    // A day is shown as noon on that day in UTC, read in UTC: the same day for everyone, wherever they are.
    Time.formatDay = (value, options, locale) =>
        formatter(locale, { ...options, timeZone: "UTC" }).format(plain(value).toZonedDateTime({ timeZone: "UTC", plainTime: "12:00" }).epochMilliseconds);
}

/**
 * The groups a list starts with: what people carry on a trip of a few days and on a stay of
 * months, for a family, a trek, work or a pilgrimage. Only groups with things in them are shown.
 */
const DEFAULT_ITEM_CATEGORIES = Object.freeze([
    "Clothing",
    "Footwear",
    "Toiletries",
    "Medicines",
    "Electronics",
    "Documents & money",
    "Books & stationery",
    "Food & snacks",
    "Bedding & linen",
    "Kitchen",
    "Accessories",
    "Bags & organisers",
    "Outdoors & sport",
    "Laundry & cleaning",
    "Baby & kids",
    "Gifts",
    "Miscellaneous"
]);
export const ItemCategories: ItemCategoriesApi = Object.freeze({
    defaults: DEFAULT_ITEM_CATEGORIES,
    value(item: Pick<Item, "category"> | null | undefined): string {
        const value = typeof item?.category === "string" ? item.category.trim().replace(/\s+/g, " ") : "";
        return value || "Miscellaneous";
    },
    normalize(value: unknown, errorFactory: ErrorFactory): string {
        const normalized = String(value ?? "").trim().replace(/\s+/g, " ") || "Miscellaneous";
        if (normalized.length > 80)
            throw errorFactory("Keep the item category under 80 characters.");
        return normalized;
    },
    list(items: readonly Pick<Item, "category">[]): string[] {
        const seen = new Set<string>();
        const result: string[] = [];
        for (const value of [...DEFAULT_ITEM_CATEGORIES, ...items.map((item: Pick<Item, "category">) => ItemCategories.value(item))]) {
            const key = value.toLocaleLowerCase();
            if (seen.has(key))
                continue;
            seen.add(key);
            result.push(value);
        }
        return result;
    }
});

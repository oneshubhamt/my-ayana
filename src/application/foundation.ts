import type { StorageInfoRepository } from "../data";
import type {
    CurrencyCode,
    IanaTimeZone,
    ISODate,
    ISOInstant,
    Item,
    Trip,
} from "../domain";
import type { StorageStatus } from "./contracts";

type ErrorFactory = (message: string) => Error;

export interface RecordsApi {
    createId<T extends string = string>(prefix: string): T;
    require<T>(value: T | null | undefined | Promise<T | null | undefined>, message: string): Promise<T>;
}

export interface TextApi {
    required(value: string, maxLength: number, emptyMessage: string, longMessage: string, makeError: ErrorFactory, collapseWhitespace?: boolean): string;
    optional(value: string | null | undefined, maxLength: number, longMessage: string, makeError: ErrorFactory, collapseWhitespace?: boolean): string | undefined;
    key(value: string): string;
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

export interface TemporalApi {
    localIsoDate(date?: Date): ISODate;
    classifyTrip(trip: Pick<Trip, "startDate" | "endDate">, today?: string): "active" | "upcoming" | "past";
    dayDistance(start: string, end: string): number;
    isoDateAtNoon(value: string): Date;
    addDays(value: string, days: number): ISODate;
    startOfIsoWeek(value: string): ISODate;
    systemTimeZone(): IanaTimeZone;
    isValidTimeZone(value: unknown): value is IanaTimeZone;
    normalizeTimeZone(value?: string | null, fallback?: string): IanaTimeZone;
    zonedParts(date: Date, timeZone: string): ZonedDateParts;
    dateInTimeZone(date?: Date, timeZone?: string): ISODate;
    instantToTripLocal(instant: string | Date | null | undefined, timeZone?: string): string;
    localDateTimeToInstant(value: string, timeZone?: string): ISOInstant;
    resolveEventTimeZone(
        event: { readonly timeZone?: string } | null | undefined,
        trip: { readonly timeZone?: string } | null | undefined,
    ): IanaTimeZone;
    formatTripDateTime(instant: string | Date, timeZone: string, options: Intl.DateTimeFormatOptions): string;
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
    declare private readonly storageInfo: StorageInfoRepository;
    declare private readonly persistence: StoragePersistenceService;
    constructor(storageInfo: StorageInfoRepository, persistence: StoragePersistenceService) {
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
    function createId(prefix: any) {
        if (typeof crypto.randomUUID === "function")
            return crypto.randomUUID();
        return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    }
    Records.createId = createId;
    async function require(value: any, message: any) {
        const record = await value;
        if (!record)
            throw new Error(message);
        return record;
    }
    Records.require = require;
}
export const Text = {} as TextApi;
{
    function required(value: any, maxLength: any, emptyMessage: any, longMessage: any, makeError: any, collapseWhitespace: any = true) {
        const trimmed = value.trim();
        const normalized = collapseWhitespace ? trimmed.replace(/\s+/g, " ") : trimmed.replace(/\r\n?/g, "\n");
        if (!normalized)
            throw makeError(emptyMessage);
        if (normalized.length > maxLength)
            throw makeError(longMessage);
        return normalized;
    }
    Text.required = required;
    function optional(value: any, maxLength: any, longMessage: any, makeError: any, collapseWhitespace: any = true) {
        const trimmed = value?.trim() ?? "";
        const normalized = collapseWhitespace ? trimmed.replace(/\s+/g, " ") : trimmed.replace(/\r\n?/g, "\n");
        if (normalized.length > maxLength)
            throw makeError(longMessage);
        return normalized || undefined;
    }
    Text.optional = optional;
    function key(value: any) {
        return value.trim().replace(/\s+/g, " ").toLocaleLowerCase();
    }
    Text.key = key;
    function assignOptional(target: any, key: any, value: any) {
        if (value !== undefined)
            target[key] = value;
    }
    Text.assignOptional = assignOptional;
    function setOptional(target: any, key: any, value: any) {
        if (value === undefined)
            delete target[key];
        else
            target[key] = value;
    }
    Text.setOptional = setOptional;
}
export const Reusable = {} as ReusableApi;
{
    function indexByName(records: any, nameOf: any) {
        return new Map(records.map((record: any) => [Text.key(nameOf(record)), record]));
    }
    Reusable.indexByName = indexByName;
    async function resolveByName(name: any, index: any, create: any, save: any) {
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
    function summarize(items: any) {
        const total = items.length;
        const completed = items.filter((item: any) => item.completed).length;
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
    function isIsoDate(value: any) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value))
            return false;
        const [yearText, monthText, dayText] = value.split("-");
        const year = Number(yearText);
        const month = Number(monthText);
        const day = Number(dayText);
        const date = new Date(year, month - 1, day);
        return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
    }
    Dates.isIsoDate = isIsoDate;
    function localDateTimeToIso(value: any, timeZone: any, emptyMessage: any, invalidMessage: any, makeError: any) {
        const normalized = value.trim();
        if (!normalized)
            throw makeError(emptyMessage);
        try {
            return Temporal.localDateTimeToInstant(normalized, timeZone);
        }
        catch {
            throw makeError(invalidMessage);
        }
    }
    Dates.localDateTimeToIso = localDateTimeToIso;
    function optionalLocalDateTimeToIso(value: any, timeZone: any, invalidMessage: any, makeError: any) {
        const normalized = value?.trim();
        if (!normalized)
            return undefined;
        try {
            return Temporal.localDateTimeToInstant(normalized, timeZone);
        }
        catch {
            throw makeError(invalidMessage);
        }
    }
    Dates.optionalLocalDateTimeToIso = optionalLocalDateTimeToIso;
}

export function normalizeCurrencyCode(value: string): CurrencyCode | null {
    const normalized = value.trim().toUpperCase();
    return /^[A-Z]{3}$/.test(normalized) ? normalized as CurrencyCode : null;
}

export function normalizeTwoDecimalCurrencyCode(value: string): CurrencyCode | null {
    const currency = normalizeCurrencyCode(value);
    if (!currency)
        return null;
    try {
        const options = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions();
        return options.minimumFractionDigits === 2 && options.maximumFractionDigits === 2 ? currency : null;
    }
    catch {
        return null;
    }
}

export const Temporal = {} as TemporalApi;
{
    function localIsoDate(date: any = new Date()) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");
        return `${year}-${month}-${day}`;
    }
    Temporal.localIsoDate = localIsoDate;
    function classifyTrip(trip: any, today: any = localIsoDate()) {
        if (trip.endDate < today)
            return "past";
        if (trip.startDate > today)
            return "upcoming";
        return "active";
    }
    Temporal.classifyTrip = classifyTrip;
    function dayDistance(start: any, end: any) {
        const [sy, sm, sd] = start.split("-").map(Number);
        const [ey, em, ed] = end.split("-").map(Number);
        return Math.round((Date.UTC(ey ?? 0, (em ?? 1) - 1, ed ?? 1) - Date.UTC(sy ?? 0, (sm ?? 1) - 1, sd ?? 1)) / 86400000);
    }
    Temporal.dayDistance = dayDistance;
    function isoDateAtNoon(value: any) {
        const [year, month, day] = value.split("-").map(Number);
        return new Date(year ?? 0, (month ?? 1) - 1, day ?? 1, 12);
    }
    Temporal.isoDateAtNoon = isoDateAtNoon;
    function addDays(value: any, days: any) {
        const date = isoDateAtNoon(value);
        date.setDate(date.getDate() + days);
        return localIsoDate(date);
    }
    Temporal.addDays = addDays;
    function startOfIsoWeek(value: any) {
        const date = isoDateAtNoon(value);
        const day = date.getDay() || 7;
        date.setDate(date.getDate() - day + 1);
        return localIsoDate(date);
    }
    Temporal.startOfIsoWeek = startOfIsoWeek;
    function systemTimeZone() {
        try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; }
        catch { return "UTC"; }
    }
    Temporal.systemTimeZone = systemTimeZone;
    function isValidTimeZone(value: any) {
        if (!value || typeof value !== "string") return false;
        try { new Intl.DateTimeFormat("en-US", { timeZone: value }).format(0); return true; }
        catch { return false; }
    }
    Temporal.isValidTimeZone = isValidTimeZone;
    function normalizeTimeZone(value: any, fallback: any = systemTimeZone()) {
        const normalized = value?.trim();
        if (!normalized) return fallback;
        if (!isValidTimeZone(normalized)) throw new RangeError("Invalid IANA time zone.");
        return normalized;
    }
    Temporal.normalizeTimeZone = normalizeTimeZone;
    function zonedParts(date: any, timeZone: any) {
        const formatter = new Intl.DateTimeFormat("en-CA", {
            timeZone: normalizeTimeZone(timeZone), year: "numeric", month: "2-digit", day: "2-digit",
            hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
        });
        const parts = Object.fromEntries(formatter.formatToParts(date).filter((part: any) => part.type !== "literal").map((part: any) => [part.type, part.value]));
        return { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day), hour: Number(parts.hour), minute: Number(parts.minute), second: Number(parts.second) };
    }
    Temporal.zonedParts = zonedParts;
    function dateInTimeZone(date: any = new Date(), timeZone: any = systemTimeZone()) {
        const parts = zonedParts(date, timeZone);
        const pad = (value: any) => String(value).padStart(2, "0");
        return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
    }
    Temporal.dateInTimeZone = dateInTimeZone;
    function instantToTripLocal(instant: any, timeZone: any = systemTimeZone()) {
        if (!instant) return "";
        const date = instant instanceof Date ? instant : new Date(instant);
        if (Number.isNaN(date.getTime())) return "";
        const parts = zonedParts(date, timeZone);
        const pad = (value: any) => String(value).padStart(2, "0");
        return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}T${pad(parts.hour)}:${pad(parts.minute)}`;
    }
    Temporal.instantToTripLocal = instantToTripLocal;
    function offsetMilliseconds(date: any, timeZone: any) {
        const parts = zonedParts(date, timeZone);
        return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second) - Math.floor(date.getTime() / 1000) * 1000;
    }
    function parseLocalDateTime(value: any) {
        const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
        if (!match) throw new RangeError("Invalid local date-time.");
        const [year, month, day, hour, minute]: any[] = match.slice(1, 6).map(Number);
        const second = Number(match[6] ?? "0");
        const check = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
        if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day || check.getUTCHours() !== hour || check.getUTCMinutes() !== minute || check.getUTCSeconds() !== second)
            throw new RangeError("Invalid local date-time.");
        return { year, month, day, hour, minute, second };
    }
    function localDateTimeToInstant(value: any, timeZone: any = systemTimeZone()) {
        const zone = normalizeTimeZone(timeZone);
        const target = parseLocalDateTime(value);
        const localUtc = Date.UTC(target.year, target.month - 1, target.day, target.hour, target.minute, target.second);
        const probes = [-86400000, -43200000, 0, 43200000, 86400000].map((delta: any) => new Date(localUtc + delta));
        const offsets = [...new Set(probes.map((probe: any) => offsetMilliseconds(probe, zone)))];
        const matches = offsets.map((offset: any) => new Date(localUtc - offset)).filter((candidate: any) => {
            const parts = zonedParts(candidate, zone);
            return parts.year === target.year && parts.month === target.month && parts.day === target.day && parts.hour === target.hour && parts.minute === target.minute && parts.second === target.second;
        }).sort((a: any, b: any) => a.getTime() - b.getTime());
        if (!matches.length) throw new RangeError("This local time does not exist in the selected time zone.");
        return matches[0]!.toISOString();
    }
    Temporal.localDateTimeToInstant = localDateTimeToInstant;
    function resolveEventTimeZone(event: any, trip: any) {
        return normalizeTimeZone(event?.timeZone, normalizeTimeZone(trip?.timeZone));
    }
    Temporal.resolveEventTimeZone = resolveEventTimeZone;
    function formatTripDateTime(instant: any, timeZone: any, options: any) {
        return new Intl.DateTimeFormat(undefined, { ...options, timeZone: normalizeTimeZone(timeZone) }).format(new Date(instant));
    }
    Temporal.formatTripDateTime = formatTripDateTime;
}

const DEFAULT_ITEM_CATEGORIES = Object.freeze([
    "Personal care",
    "Clothing",
    "Electronics",
    "Medicines",
    "Books & documents",
    "Miscellaneous"
]);
export const ItemCategories: ItemCategoriesApi = Object.freeze({
    defaults: DEFAULT_ITEM_CATEGORIES,
    value(item: any) {
        const value = typeof item?.category === "string" ? item.category.trim().replace(/\s+/g, " ") : "";
        return value || "Miscellaneous";
    },
    normalize(value: any, errorFactory: any) {
        const normalized = String(value ?? "").trim().replace(/\s+/g, " ") || "Miscellaneous";
        if (normalized.length > 80)
            throw errorFactory("Keep the item category under 80 characters.");
        return normalized;
    },
    list(items: any) {
        const seen = new Set();
        const result: any[] = [];
        for (const value of [...DEFAULT_ITEM_CATEGORIES, ...items.map((item: any) => ItemCategories.value(item))]) {
            const key = value.toLocaleLowerCase();
            if (seen.has(key))
                continue;
            seen.add(key);
            result.push(value);
        }
        return result;
    }
});

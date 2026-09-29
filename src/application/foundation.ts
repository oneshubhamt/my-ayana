import type { StorageInfoRepository } from "../data";

export class StoragePersistenceService {
    async request() {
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
    async check() {
        const databaseOk = await this.storageInfo.healthCheck();
        const persistenceStatus = await this.persistence.request();
        return { databaseOk, persistenceStatus };
    }
}

export const Records: any = {};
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
export const Text: any = {};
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
export const Reusable: any = {};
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
export const Completion: any = {};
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
export const Dates: any = {};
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

export function normalizeCurrencyCode(value: any) {
    const normalized = value.trim().toUpperCase();
    return /^[A-Z]{3}$/.test(normalized) ? normalized : null;
}

export function normalizeTwoDecimalCurrencyCode(value: any) {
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

export const Temporal: any = {};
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
export const ItemCategories = Object.freeze({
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

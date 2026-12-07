/**
 * Ayana keeps every date and time with Temporal. Browsers that have it (Chrome, Edge and Firefox
 * today) use their own; for one without it, or with only part of it, temporal.js (the polyfill,
 * built beside app.js and served from Ayana's own folder, never a CDN) is loaded by a script tag
 * before the app starts, so it works from a file as well as a server. Nothing in app.js touches
 * Temporal before `start` runs.
 */
const NEEDED = ["Now", "Instant", "ZonedDateTime", "PlainDate", "PlainDateTime", "PlainTime", "Duration"] as const;

export function hasTemporal(): boolean {
    const api = (globalThis as { Temporal?: Partial<Record<(typeof NEEDED)[number], unknown>> }).Temporal;
    return api !== undefined && NEEDED.every((name) => api[name] !== undefined);
}

export function withTemporal(start: () => void, source = "temporal.js"): void {
    if (hasTemporal()) { start(); return; }
    // An unfinished native Temporal steps aside, or the polyfill would leave it in place.
    delete (globalThis as { Temporal?: unknown }).Temporal;
    const script = document.createElement("script");
    script.src = source;
    script.addEventListener("load", () => start(), { once: true });
    script.addEventListener("error", () => start(), { once: true });
    document.head.append(script);
}

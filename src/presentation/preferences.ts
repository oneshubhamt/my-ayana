import type { SettingsService, ThingGrouping } from "../application";
import { DEFAULT_SETTINGS, type PortableSettings, type SettingKey } from "../domain/graph/settings";
import { kernel } from "./kernel";

export const PREFERENCES_EVENT = "ayana:preferences";
let current: PortableSettings = DEFAULT_SETTINGS;
let settings: SettingsService | undefined;
let grouping: ThingGrouping | undefined;
let sequence = 0;

/** Synchronous screen reads use the last committed snapshot, never localStorage choices. */
export function preference<K extends SettingKey>(key: K): PortableSettings[K] { return current[key]; }

async function refresh(): Promise<void> {
    const request = ++sequence;
    const next = await settings!.preferences();
    if (request !== sequence) return;
    const changed = JSON.stringify(current) !== JSON.stringify(next);
    current = next;
    grouping!.configure({ automatic: next.grouping === "on" });
    kernel.setThemePreference(next.theme);
    if (changed) window.dispatchEvent(new CustomEvent(PREFERENCES_EVENT));
}

/** Load before accepting input, so a stale mirror cannot enable learning or select a reader. */
export async function initializePreferences(service: SettingsService, things: ThingGrouping): Promise<void> {
    settings = service; grouping = things;
    service.onChange(() => { void refresh().catch(() => undefined); });
    try { await refresh(); }
    catch { /* Safe defaults remain; Settings exposes storage health and failed saves. */ }
}

export async function writePreference<K extends SettingKey>(key: K, value: PortableSettings[K]): Promise<void> {
    if (!settings) throw new Error("Settings have not finished loading.");
    await settings.setPreference(key, value);
    await refresh();
}

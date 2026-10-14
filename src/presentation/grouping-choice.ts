import { STORAGE } from "../domain/storage";
import type { ThingGrouping } from "../application";

/**
 * Whether new things are grouped for you: on unless switched off in Settings. Off, a new thing goes
 * into the group you name, or Miscellaneous; your own grouping works the same either way. A choice
 * for this device, like the reader.
 */
const KEY = STORAGE.local.grouping;

export function groupingChoice(): boolean {
    try { return localStorage.getItem(KEY) !== "off"; }
    catch { return true; }
}

export function writeGroupingChoice(grouping: ThingGrouping, automatic: boolean): void {
    try { localStorage.setItem(KEY, automatic ? "on" : "off"); }
    catch { /* It lasts for this visit. */ }
    grouping.configure({ automatic });
}

/** Applies the choice kept on this device; called once as the app starts. */
export function applyGroupingChoice(grouping: ThingGrouping): void {
    grouping.configure({ automatic: groupingChoice() });
}

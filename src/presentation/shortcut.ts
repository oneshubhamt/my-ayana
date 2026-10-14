import { STORAGE } from "../domain/storage";
import type { JourneyModel } from "../application";
import type { IconName } from "./icons";

/**
 * The shortcut in the bar: one part of travel you tend many times a day, chosen in Settings.
 * Each opens the journey in focus at the moment that fits, shows a truthful mark without
 * opening anything, and keeps a door to its view across journeys.
 */
export type ShortcutChoice = "things" | "people" | "journal";

export const SHORTCUTS: ReadonlyArray<{
    readonly choice: ShortcutChoice;
    readonly label: string;
    readonly icon: IconName;
    readonly hint: string;
}> = [
    { choice: "things", label: "Things", icon: "bag", hint: "Pack, tick, leave nothing behind" },
    { choice: "people", label: "People & places", icon: "pin", hint: "Who you'll meet and who you met" },
    { choice: "journal", label: "Journal & rhythm", icon: "note", hint: "Today's words and habits" },
];

const KEY = STORAGE.local.shortcut;
export const SHORTCUT_EVENT = "ayana:shortcutchange";

function readShortcut(): ShortcutChoice {
    try {
        const value = localStorage.getItem(KEY);
        return value === "people" || value === "journal" ? value : "things";
    }
    catch {
        return "things";
    }
}

export function writeShortcut(choice: ShortcutChoice): void {
    try { localStorage.setItem(KEY, choice); }
    catch { /* It lasts for this visit. */ }
    remembered = choice;
    window.dispatchEvent(new CustomEvent(SHORTCUT_EVENT, { detail: choice }));
}

let remembered: ShortcutChoice | undefined;
/** The choice, read once and then remembered (and read again when another tab changes it). */
export function shortcut(): ShortcutChoice {
    remembered ??= readShortcut();
    return remembered;
}
if (typeof window !== "undefined") {
    window.addEventListener("storage", (event) => {
        if (event.key !== KEY) return;
        remembered = undefined;
        window.dispatchEvent(new CustomEvent(SHORTCUT_EVENT, { detail: shortcut() }));
    });
}

/** What a journey shows on the shortcut, without opening anything. */
export interface JourneyMarks {
    /** Belongings through the moment that fits now. */
    readonly things?: { readonly done: number; readonly total: number };
    /** Today's habits, while the journey is under way. */
    readonly habits?: { readonly done: number; readonly total: number };
    /** Someone from the plans is expected today. */
    readonly expectedToday?: boolean;
}

export function marksFor(journey: JourneyModel): JourneyMarks {
    const habits = journey.glance.rhythm.habits;
    return {
        things: { done: journey.things.done.length, total: journey.things.total },
        ...(journey.temporal === "active" && habits.length ? { habits: { done: habits.filter(({ status }) => status.satisfied).length, total: habits.length } } : {}),
        expectedToday: journey.glance.company.expected.some((person) => person.isToday),
    };
}

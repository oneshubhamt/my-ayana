import type { DayMark, HabitStatus } from "../../application";
import type { HabitCadence } from "../../domain";
import { html, type SafeHtml } from "../dom";
import { icon } from "../icons";
import { Time } from "../../application";

export const CADENCES: ReadonlyArray<{ readonly cadence: HabitCadence; readonly label: string }> = [
    { cadence: "daily", label: "Daily" },
    { cadence: "weekly", label: "Weekly" },
    { cadence: "flexible", label: "When it fits" },
];

const LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
const letter = (date: string) => LETTERS[Time.weekday(date) % 7] ?? "";

/**
 * A habit with the whole journey laid out as days: kept, missed, today, still ahead.
 * `marks` holds one entry per journey day so far (true when kept).
 */
export function habitRow(status: HabitStatus, marks: readonly (boolean | null)[], days: readonly DayMark[], active: boolean): SafeHtml {
    const keptDays = marks.filter(Boolean).length;
    return html`<li class="habit-row ${status.satisfied ? "is-kept" : ""}" data-key="${status.habit.id}">
        <div class="habit-row__top">
            <button class="moment__tick" type="button" data-act="check" data-id="${status.habit.id}" data-done="${status.satisfied ? "1" : "0"}" ${!status.habit.cancelled && (active || status.habit.intent?.repeat?.scope === "independent") ? "" : "disabled"} aria-pressed="${status.satisfied ? "true" : "false"}" aria-label="${status.periodLabel}: ${status.habit.title}"><span class="tick" aria-hidden="true">${icon("check", "icon icon--tick")}</span></button>
            <button class="moment__body" type="button" data-act="habit" data-id="${status.habit.id}">
                <span class="beat__title">${status.habit.title}<small>${status.habit.intent ? `${CADENCES.find((option) => option.cadence === status.habit.cadence)?.label} · ${status.periodLabel}` : `${CADENCES.find((option) => option.cadence === status.habit.cadence)?.label}${marks.length ? ` · kept ${keptDays} of ${marks.length} days` : ""}`}</small></span>
            </button>
        </div>
        ${days.length > 1 ? html`<div class="habit-row__days" aria-hidden="true">${days.map((day, index) => {
            const state = day.isToday ? (marks[index] ? "is-kept is-today" : "is-today") : index < marks.length && marks[index] !== null ? (marks[index] ? "is-kept" : "is-missed") : "is-ahead";
            return html`<span class="habit-day ${state}"><i></i><small>${letter(day.date)}</small></span>`;
        })}</div>` : ""}
    </li>`;
}

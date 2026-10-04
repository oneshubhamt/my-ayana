import { canonicalZone, Routes, Temporal } from "../../application";
import type { Landscape, Trip } from "../../domain";
import type { ScreenContext } from "../contracts";
import { errorMessage, formChecked, formValue, html } from "../dom";
import { confirmSheet, openSheet, toast } from "../ui";

let zones: string[] | null = null;
/**
 * The time zones to choose from, by their canonical names, always with the journey's own. Browsers list
 * some by an old name (Chrome has Asia/Calcutta, not Asia/Kolkata): without this, a journey's own zone
 * could be missing from the list, and saving would quietly give it the first one there.
 */
function timeZones(including: string): string[] {
    if (!zones) {
        const supported = (Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf;
        zones = [...new Set((supported ? supported("timeZone") : [Temporal.systemTimeZone()]).map(canonicalZone))].sort();
    }
    return zones.includes(including) ? zones : [...zones, including].sort();
}

/** Create or edit a journey: a name and two dates. Everything else is optional. */
/** The landscapes to choose from, for the rare mistake (HERO.md §10), in the words of the edit sheet. */
const LANDSCAPE_WORDS: readonly (readonly [Landscape, string])[] = [
    ["green hills", "Green hills"], ["meadow", "Meadow"], ["alpine", "Mountains"], ["palm coast", "Palm coast"],
    ["tea terraces", "Tea terraces"], ["boulder hills", "Rocky hills"], ["desert", "Desert"], ["city", "City"],
];

export function openTripEditor(context: ScreenContext, existing?: Trip, onSaved?: (trip: Trip) => void): void {
    // an existing journey's landscape, if its traveller chose one, before the sheet opens
    if (existing) void context.deps.whereabouts.get(existing.id).then((whereabouts) => editor(context, existing, onSaved, whereabouts?.landscape), () => editor(context, existing, onSaved));
    else editor(context, existing, onSaved);
}

function editor(context: ScreenContext, existing: Trip | undefined, onSaved: ((trip: Trip) => void) | undefined, landscape?: Landscape): void {
    const today = Temporal.localIsoDate();
    const zone = canonicalZone(existing?.timeZone ?? Temporal.systemTimeZone());
    const body = (message = "") => html`
        <form class="form" data-trip-form novalidate>
            <label class="field field--hero">
                <span class="field__label">Where to?</span>
                <input name="name" required maxlength="120" autocomplete="off" placeholder="Lisbon, a week in the hills…" value="${existing?.name ?? ""}" autofocus>
            </label>
            <div class="field-row">
                <label class="field"><span class="field__label">Leave</span><input type="date" name="startDate" required value="${existing?.startDate ?? today}"></label>
                <label class="field"><span class="field__label">Back</span><input type="date" name="endDate" required value="${existing?.endDate ?? Temporal.addDays(today, 4)}"></label>
            </div>
            <details class="disclosure">
                <summary>More options</summary>
                <label class="toggle"><input type="checkbox" name="extended" ${existing?.kind === "extended" ? "checked" : ""}><span>Extended stay (weeks or months)</span></label>
                <label class="field"><span class="field__label">Local time zone</span>
                    <select name="timeZone">${timeZones(zone).map((name) => html`<option value="${name}" ${name === zone ? "selected" : ""}>${name.replace(/_/g, " ")}</option>`)}</select>
                </label>
                ${existing ? html`<label class="field"><span class="field__label">Landscape</span>
                    <select name="landscape"><option value="" ${landscape ? "" : "selected"}>Automatic</option>${LANDSCAPE_WORDS.map(([value, words]) => html`<option value="${value}" ${value === landscape ? "selected" : ""}>${words}</option>`)}</select>
                </label>` : ""}
            </details>
            <p class="form__error" role="alert">${message}</p>
            <div class="sheet__actions">
                ${existing ? html`<button class="btn btn--quiet btn--danger-text" type="button" data-act="delete">Delete journey</button>` : ""}
                <button class="btn btn--primary" type="submit">${existing ? "Save" : "Start this journey"}</button>
            </div>
        </form>`;
    openSheet({
        title: existing ? "Edit journey" : "A new journey",
        body: body(),
        async onSubmit(form, sheet) {
            const input = {
                name: formValue(form, "name"),
                kind: formChecked(form, "extended") ? "extended" : "short",
                startDate: formValue(form, "startDate"),
                endDate: formValue(form, "endDate"),
                timeZone: formValue(form, "timeZone") || zone,
            };
            try {
                if (existing) {
                    const saved = await context.deps.trips.update(existing.id, input);
                    const chosen = (formValue(form, "landscape") || undefined) as Landscape | undefined;
                    if (chosen !== landscape) await context.deps.whereabouts.chooseLandscape(existing.id, chosen);
                    context.changed();
                    onSaved?.(saved);
                    return true;
                }
                const trip = await context.deps.trips.create(input);
                const added = await context.deps.packing.addEssentials(trip.id);
                context.changed();
                sheet.close();
                context.deps.router.go(Routes.trip(trip.id));
                if (added) toast(`${added} essentials are already on the list`);
                onSaved?.(trip);
                return false;
            }
            catch (error) {
                sheet.update(body(errorMessage(error)));
                return false;
            }
        },
        async onAction(action) {
            if (action.dataset.act !== "delete" || !existing) return false;
            const sure = await confirmSheet("Delete this journey?", `${existing.name} and everything planned in it will be removed. Your things stay in your library.`, "Delete", true);
            if (!sure) return false;
            await context.deps.trips.delete(existing.id);
            context.changed();
            context.deps.router.go(Routes.home);
            toast("Journey deleted");
            return true;
        },
    });
}

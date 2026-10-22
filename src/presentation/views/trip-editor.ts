import { openFiles } from "./files-sheet";
import { canonicalZone, readJourneyRates, writeJourneyRates, Routes, Temporal } from "../../application";
import type { Landscape, Trip, TripId } from "../../domain";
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

/** Create or edit a journey; its dates can stay open. */
/** The landscapes to choose from, for the rare mistake (HERO.md §10), in the words of the edit sheet. */
const LANDSCAPE_WORDS: readonly (readonly [Landscape, string])[] = [
    ["green hills", "Green hills"], ["meadow", "Meadow"], ["alpine", "Mountains"], ["palm coast", "Palm coast"],
    ["tea terraces", "Tea terraces"], ["boulder hills", "Rocky hills"], ["desert", "Desert"], ["city", "City"],
];

export function openTripEditor(context: ScreenContext, existing?: Trip, onSaved?: (trip: Trip) => void): void {
    void Promise.all([context.deps.trips.catalog(), existing ? context.deps.money.catalog(existing.id) : context.deps.settings.getDefaultCurrency()]).then(([catalog, money]) => editor(context, existing, onSaved, catalog.items, typeof money === "string" ? money : money.settings.currency)).catch((error: unknown) => toast(errorMessage(error), undefined, "bad"));
}

function editor(context: ScreenContext, existing: Trip | undefined, onSaved: ((trip: Trip) => void) | undefined, trips: readonly Trip[], currency: string): void {
    const landscape = existing?.landscape;

    const zone = canonicalZone(existing?.timeZone ?? Temporal.systemTimeZone());
    const body = (message = "") => html`
        <form class="form" data-trip-form novalidate>
            <label class="field field--hero">
                <span class="field__label">Where to?</span>
                <input name="name" required maxlength="120" autocomplete="off" placeholder="Lisbon, a week in the hills…" value="${existing?.name ?? ""}" autofocus>
            </label>
            <div class="field-row">
                <label class="field"><span class="field__label">Leave</span><input type="date" name="startDate" value="${existing?.startDate ?? ""}"></label>
                <label class="field"><span class="field__label">Back</span><input type="date" name="endDate" value="${existing?.endDate ?? ""}"></label>
            </div>
            <p class="field__hint">Dates can stay open.</p>
            <details class="disclosure">
                <summary>More options</summary>
                <label class="field"><span class="field__label">Part of a longer journey</span><select name="parentId"><option value="">On its own</option>${trips.filter((trip) => trip.id !== existing?.id).map((trip) => html`<option value="${trip.id}" ${trip.id === existing?.parentId ? "selected" : ""}>${trip.name}</option>`)}</select></label>
                <label class="toggle"><input type="checkbox" name="extended" ${existing?.kind === "extended" ? "checked" : ""}><span>Extended stay (weeks or months)</span></label>
                <label class="field"><span class="field__label">Local time zone</span>
                    <select name="timeZone">${timeZones(zone).map((name) => html`<option value="${name}" ${name === zone ? "selected" : ""}>${name.replace(/_/g, " ")}</option>`)}</select>
                </label>
                ${html`<label class="field"><span class="field__label">Landscape</span>
                    <select name="landscape"><option value="" ${landscape ? "" : "selected"}>Automatic</option>${LANDSCAPE_WORDS.map(([value, words]) => html`<option value="${value}" ${value === landscape ? "selected" : ""}>${words}</option>`)}</select>
                </label>`}
                <label class="field"><span class="field__label">Exchange rates in ${currency}</span><textarea name="rates" rows="2" placeholder="USD 83.50">${writeJourneyRates(existing?.rates ?? [], currency)}</textarea><span class="field__hint">The cost of 1 foreign unit, one currency per line.</span></label>
            </details>
            <p class="form__error" role="alert">${message}</p>
            <div class="sheet__actions">
                ${existing ? html`<button class="btn btn--quiet" type="button" data-act="files">Photos, PDFs & audio</button>` : ""}
                ${existing ? html`<button class="btn btn--quiet" type="button" data-act="forget-trail">Forget this journey's trail</button>` : ""}
                ${existing ? html`<button class="btn btn--quiet btn--danger-text" type="button" data-act="delete">Delete journey</button>` : ""}
                <button class="btn btn--primary" type="submit">${existing ? "Save" : "Start this journey"}</button>
            </div>
        </form>`;
    openSheet({
        title: existing ? "Edit journey" : "A new journey",
        body: body(),
        async onSubmit(form, sheet) {
            let input;
            try { input = {
                name: formValue(form, "name"),
                kind: formChecked(form, "extended") ? "extended" : "short",
                startDate: formValue(form, "startDate"),
                endDate: formValue(form, "endDate"),
                timeZone: formValue(form, "timeZone") || zone,
                rates: readJourneyRates(formValue(form, "rates"), currency),
                ...(formValue(form, "parentId") ? { parentId: formValue(form, "parentId") as TripId } : {}),
                ...(formValue(form, "landscape") ? { landscape: formValue(form, "landscape") as Landscape } : {}),
            }; } catch (error) { sheet.update(body(errorMessage(error))); return false; }
            try {
                if (existing) {
                    const saved = await context.deps.trips.update(existing.id, input);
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
            if (action.dataset.act === "files" && existing) { await openFiles(context, existing.id, existing.name); return false; }
            if (action.dataset.act === "forget-trail" && existing) {
                if (await confirmSheet("Forget this journey's trail?", "Its saved positions and local snapshot copies will be removed. Downloaded backups keep their copies.", "Forget", true)) { await context.deps.whereabouts.forgetPositions(existing.id); context.changed(); toast("Trail forgotten"); return true; }
                return false;
            }
            if (action.dataset.act !== "delete" || !existing) return false;
            const sure = await confirmSheet("Delete this journey?", `${existing.name} and everything planned in it, including attached files, will be removed. Your things stay in your library.`, "Delete", true);
            if (!sure) return false;
            await context.deps.trips.delete(existing.id);
            context.changed();
            context.deps.router.go(Routes.home);
            toast("Journey deleted");
            return true;
        },
    });
}

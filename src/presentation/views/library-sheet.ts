import { ItemCategories, Routes, type ItemLibraryCatalogEntry } from "../../application";
import type { ItemId, TripId } from "../../domain";
import type { ScreenContext } from "../contracts";
import { haptic, html } from "../dom";
import { icon } from "../icons";
import { openSheet } from "../ui";

/** Everything you own that travels, by group. Tap to put it on this trip; the sheet stays open. */
export async function openLibrarySheet(context: ScreenContext, tripId: TripId, onTrip: ReadonlySet<ItemId>, onChange: () => Promise<void>): Promise<void> {
    const entries = await context.deps.library.catalog();
    const added = new Set<ItemId>(onTrip);
    let filter = "";
    const body = () => {
        const key = filter.trim().toLocaleLowerCase();
        const visible = key ? entries.filter((entry) => entry.item.name.toLocaleLowerCase().includes(key)) : entries;
        const groups = ItemCategories.list(visible.map((entry) => entry.item))
            .map((name) => ({ name, entries: visible.filter((entry) => ItemCategories.value(entry.item) === name) }))
            .filter((group) => group.entries.length);
        const chip = (entry: ItemLibraryCatalogEntry) => {
            const on = added.has(entry.item.id);
            return html`<button class="chip ${on ? "is-on" : ""}" type="button" data-act="add" data-id="${entry.item.id}" ${on ? "disabled" : ""} data-key="lib-${entry.item.id}">
                ${icon(on ? "check" : "plus", "icon icon--xs")}${entry.item.name}</button>`;
        };
        return html`<div class="library-sheet">
            ${entries.length > 12 ? html`<input class="filter" type="search" name="filter" placeholder="Find…" aria-label="Find a thing" value="${filter}">` : ""}
            ${entries.length === 0 ? html`<p class="muted">Your things are empty. Add some from the Your things page, or type into the + bar.</p>` : ""}
            ${groups.map((group) => html`<section class="library-sheet__group" data-key="libgroup-${group.name}">
                <h3 class="section-label">${group.name}</h3>
                <div class="suggest__chips">${group.entries.map(chip)}</div>
            </section>`)}
            <button class="link link--quiet library-sheet__all" type="button" data-act="all">Edit your things</button>
        </div>`;
    };
    const sheet = openSheet({
        title: "Your things",
        body: body(),
        async onAction(action) {
            if (action.dataset.act === "all") {
                context.deps.router.go(Routes.things);
                return true;
            }
            if (action.dataset.act !== "add" || !action.dataset.id) return false;
            const id = action.dataset.id as ItemId;
            haptic(4);
            added.add(id);
            sheet.update(body());
            await context.deps.packing.addItems(tripId, [id]);
            context.changed();
            await onChange();
            return false;
        },
    });
    sheet.element.addEventListener("input", (event) => {
        if (event.target instanceof HTMLInputElement && event.target.name === "filter") {
            filter = event.target.value;
            sheet.update(body());
        }
    });
}

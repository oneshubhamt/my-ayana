import { mouseFirst } from "../device";
import { ItemCategories, Routes, listText, parseList, THINGS_MODES, type JourneyModel, type ListResult, type PackingEntry, type ThingsGroup, type ThingsMode, type ThingsView } from "../../application";
import type { ScreenContext } from "../contracts";
import { errorMessage, formValue, haptic, html, type SafeHtml } from "../dom";
import { plural } from "../format";
import { icon } from "../icons";
import { openSheet, toast } from "../ui";

/**
 * The spread: every group laid out at once, like things on a bed before they go in
 * the bag. Groups are small pouches; things are words inside them. Tap a thing to
 * pack it (or whatever the moment asks); hold it for its details.
 */

export interface SpreadState {
    /** The group whose "add" line is open, or "" for a new group. */
    readonly adding?: string | undefined;
    /** A group named but not filled yet. */
    readonly draftGroup?: string | undefined;
    /** How many columns the spread has room for. */
    readonly columns?: number;
    /** Whether to still show the quiet "hold for details" hint. */
    readonly showHint: boolean;
}

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-");

export function spread(things: ThingsView, state: SpreadState): SafeHtml {
    const groups: ThingsGroup[] = [...things.groups];
    if (state.draftGroup && !groups.some((group) => group.name.toLowerCase() === state.draftGroup?.toLowerCase())) {
        groups.push({ name: state.draftGroup, entries: [], done: 0, total: 0, complete: false });
    }
    // Columns (two on a phone, more on a wide screen), each group in the shortest: balanced,
    // and stable while things are ticked.
    const count = Math.max(1, state.columns ?? 2);
    const columns: ThingsGroup[][] = Array.from({ length: count }, () => []);
    const heights: number[] = Array.from({ length: count }, () => 0);
    for (const group of groups) {
        const target = heights.indexOf(Math.min(...heights));
        columns[target]?.push(group);
        heights[target] = (heights[target] ?? 0) + group.entries.length + 2.5;
    }
    const done = THINGS_MODES[things.mode].done;
    return html`${state.showHint && groups.length ? html`<p class="spread__hint" id="hold-hint">${mouseFirst() ? "Click to tick · right-click for details · drag to another group" : "Tap to tick · hold for details, or hold and drag"}</p>` : ""}
    <div class="spread" style="--columns:${count}">
        ${columns.map((column, index) => html`<div class="spread__col" data-key="col-${index}">${column.map((group) => pouch(group, things.mode, done, state))}</div>`)}
    </div>`;
}

function pouch(group: ThingsGroup, mode: ThingsMode, done: readonly string[], state: SpreadState): SafeHtml {
    const adding = state.adding === group.name;
    const percent = group.total ? group.done / group.total : 0;
    const circumference = 2 * Math.PI * 9;
    // Long names get a touch smaller, so they break between words rather than inside them.
    const long = group.name.length > 13 || group.name.split(/\s+/).some((word) => word.length > 11);
    return html`<section class="pouch ${group.complete ? "is-complete" : ""} ${long ? "pouch--long" : ""}" data-key="pouch-${slug(group.name)}" id="pouch-${slug(group.name)}" data-drop-group="${group.name}" aria-labelledby="pouch-name-${slug(group.name)}">
        <header class="pouch__head">
            <button class="pouch__tick" type="button" data-act="group-toggle" data-group="${group.name}" aria-pressed="${group.complete ? "true" : "false"}" aria-label="${group.complete ? `Untick all of ${group.name}` : `Tick all of ${group.name}, ${group.done} of ${group.total} done`}" ${group.total ? "" : "disabled"}>
                <svg class="pouch__ring" viewBox="0 0 22 22" aria-hidden="true">
                    <circle class="pouch__track" cx="11" cy="11" r="9"/>
                    <circle class="pouch__arc" cx="11" cy="11" r="9" stroke-dasharray="${circumference.toFixed(2)}" stroke-dashoffset="${(circumference * (1 - percent)).toFixed(2)}"/>
                </svg>
                ${icon("check", "icon icon--tick")}
            </button>
            <h3 class="pouch__name" id="pouch-name-${slug(group.name)}" data-group-name="${group.name}">${group.name}</h3>
        </header>
        <div class="pouch__things">
            ${group.entries.map((entry) => token(entry, done.includes(entry.tripItem.state)))}
            ${adding
                ? html`<form class="pouch__add" data-add-line data-group="${group.name}" autocomplete="off">
                    <input name="line" maxlength="600" placeholder="${group.entries.length ? "walnut, 2 gingers…" : "3 blankets, towel…"}" aria-label="Add to ${group.name}" enterkeyhint="done" autofocus>
                </form>`
                : mode === "pack" ? html`<button class="token token--add" type="button" data-act="group-add" data-group="${group.name}" aria-label="Add to ${group.name}">${icon("plus", "icon icon--xs")}</button>` : ""}
        </div>
    </section>`;
}

export function token(entry: PackingEntry, done: boolean, inert = false): SafeHtml {
    const { item, tripItem } = entry;
    const maybe = Boolean(tripItem.maybe);
    const toGet = Boolean(tripItem.toGet) && !done;
    // Grouped for you, not surely: a faint "?" until you move or confirm it.
    const guess = Boolean(item.guessed) && item.category.trim() !== "" && item.category !== "Miscellaneous";
    const label = [
        item.name,
        guess ? "group guessed" : "",
        tripItem.quantity > 1 ? `${tripItem.quantity}` : "",
        maybe ? "not decided yet" : "",
        toGet ? "still to get" : "",
        tripItem.location ? `at ${tripItem.location}` : "",
    ].filter(Boolean).join(", ");
    return html`<button class="token ${done ? "is-done" : ""} ${maybe ? "is-maybe" : ""} ${toGet ? "is-get" : ""}" type="button"
        data-key="${tripItem.id}" data-thing="${tripItem.id}" data-act="toggle" data-id="${tripItem.id}"
        aria-pressed="${done ? "true" : "false"}" aria-label="${label}" aria-describedby="hold-hint" ${inert ? "disabled" : ""}>
        <span class="token__mark" aria-hidden="true">${icon("check", "icon icon--token")}</span>
        <span class="token__name">${item.name}</span>
        ${tripItem.quantity > 1 ? html`<span class="token__qty" aria-hidden="true">×${tripItem.quantity}</span>` : ""}
        ${tripItem.location ? html`<span class="token__at" aria-hidden="true">${icon("pin", "icon icon--token")}</span>` : ""}
        ${guess ? html`<span class="token__guess" aria-hidden="true">?</span>` : ""}
    </button>`;
}

/** The things on this journey grouped for you but not surely, and those left unsorted (never one you placed). */
export function guesses(journey: JourneyModel): { readonly guessed: readonly PackingEntry[]; readonly unsorted: readonly PackingEntry[] } {
    const entries = journey.packing.entries.filter((entry) => entry.item.guessed);
    return {
        guessed: entries.filter((entry) => entry.item.category.trim() && entry.item.category !== "Miscellaneous"),
        unsorted: entries.filter((entry) => !entry.item.category.trim() || entry.item.category === "Miscellaneous"),
    };
}

/**
 * Check the guesses: each thing grouped for you but not surely, with its group to keep or change.
 * Done keeps them as they now stand; every one becomes yours.
 */
export function openGuesses(context: ScreenContext, journey: JourneyModel, onDone: () => Promise<void>): void {
    const { guessed } = guesses(journey);
    const groups = ItemCategories.list(journey.packing.entries.map((entry) => entry.item)).filter((group) => group !== "Miscellaneous");
    openSheet({
        title: "Check the guesses",
        body: html`<form class="form guess-form">
            <p class="card__sub">Grouped for you, not surely. Change any that are wrong; the rest stay as they are.</p>
            <div class="guess-list">${guessed.map((entry) => html`<label class="guess-row"><span class="guess-row__name">${entry.item.name}</span>
                <select name="${entry.item.id}" aria-label="Group for ${entry.item.name}">${[...new Set([entry.item.category, ...groups, "Miscellaneous"])].map((group) => html`<option value="${group}" ${group === entry.item.category ? "selected" : ""}>${group}</option>`)}</select>
            </label>`)}</div>
            <div class="sheet__actions"><button class="btn btn--primary" type="submit">Done</button></div>
        </form>`,
        async onSubmit(form) {
            const moves = guessed.flatMap((entry) => {
                const group = formValue(form, entry.item.id);
                return group && group !== entry.item.category ? [{ itemId: entry.item.id, group }] : [];
            });
            const moved = new Set(moves.map((move) => move.itemId));
            try {
                const before = await context.deps.library.applyGroups(moves);
                await context.deps.library.confirmGroups(guessed.filter((entry) => !moved.has(entry.item.id)).map((entry) => entry.item.id));
                context.changed();
                await onDone();
                haptic([6, 30, 10]);
                toast(moves.length ? `${plural(moves.length, "thing")} moved, the rest kept` : "All kept as they are", moves.length ? {
                    label: "Undo",
                    run: async () => { await context.deps.library.restoreItems(before); context.changed(); await onDone(); },
                } : undefined, "good");
                return true;
            }
            catch (error) {
                toast(errorMessage(error), undefined, "bad");
                return false;
            }
        },
    });
}

/**
 * Sort my unsorted things: for things left in Miscellaneous because nothing fitted (never one you
 * put there), the group each fits now, by what you have grouped since. Each can be left out.
 */
export async function openSort(context: ScreenContext, journey: JourneyModel, onDone: () => Promise<void>): Promise<void> {
    const { unsorted } = guesses(journey);
    const proposals = await context.deps.library.sortProposals(unsorted.map((entry) => entry.item.id));
    if (!proposals.length) {
        toast("Nothing fits a group yet. Move one by hand and the rest learn from it.");
        return;
    }
    openSheet({
        title: "Sort unsorted things",
        body: html`<form class="form guess-form">
            <p class="card__sub">${plural(proposals.length, "thing")} now fit${proposals.length === 1 ? "s" : ""} a group. Untick any you'd rather leave.</p>
            <div class="guess-list">${proposals.map((proposal) => html`<label class="guess-row guess-row--tick"><input type="checkbox" name="move" value="${proposal.itemId}" checked>
                <span class="guess-row__name">${proposal.name}</span><span class="guess-row__to">${icon("arrow", "icon icon--xs")} ${proposal.group}</span>
            </label>`)}</div>
            <div class="sheet__actions"><button class="btn btn--primary" type="submit">Sort</button></div>
        </form>`,
        async onSubmit(form) {
            const chosen = new Set([...form.querySelectorAll<HTMLInputElement>('input[name="move"]:checked')].map((input) => input.value));
            const moves = proposals.filter((proposal) => chosen.has(proposal.itemId)).map(({ itemId, group }) => ({ itemId, group }));
            if (!moves.length) return true;
            try {
                const before = await context.deps.library.applyGroups(moves);
                context.changed();
                await onDone();
                haptic([6, 30, 10]);
                toast(`${plural(moves.length, "thing")} sorted`, { label: "Undo", run: async () => { await context.deps.library.restoreItems(before); context.changed(); await onDone(); } }, "good");
                return true;
            }
            catch (error) {
                toast(errorMessage(error), undefined, "bad");
                return false;
            }
        },
    });
}

/** The suitcase: one slim bar, a compartment per group, each filling as it's packed. */
export function suitcase(things: ThingsView): SafeHtml {
    const parts = things.groups.filter((group) => group.total > 0);
    if (parts.length === 0) return html``;
    return html`<div class="suitcase" role="group" aria-label="Groups at a glance">
        ${parts.map((group) => html`<button class="suitcase__part ${group.complete ? "is-complete" : ""}" type="button" data-act="to-group" data-group="${group.name}"
            style="flex-grow:${group.total}" aria-label="${group.name}: ${group.done} of ${group.total}" data-key="part-${slug(group.name)}">
            <i style="--fill:${(group.done / group.total).toFixed(3)}"></i>
        </button>`)}
    </div>`;
}

/**
 * The suitcase with its labels: a compartment for each group, filling as it's packed.
 * On the journey's card it stands in for the whole spread; each opens the spread there.
 */
export function compartments(things: ThingsView, tripId: string): SafeHtml {
    const parts = things.groups.filter((group) => group.total > 0);
    return html`<div class="compartments" role="list" aria-label="Groups">
        ${parts.map((group) => html`<a class="compartment ${group.complete ? "is-complete" : ""}" role="listitem" href="${Routes.tripSection(tripId, "things")}"
            data-act="to-things" data-focus-group="${group.name}" data-key="compartment-${slug(group.name)}" style="--fill:${(group.done / group.total).toFixed(3)}"
            aria-label="${group.name}: ${group.done} of ${group.total}">
            <span class="compartment__name">${group.name}</span><small>${group.done}/${group.total}</small>
        </a>`)}
    </div>`;
}

export function scrollToGroup(root: ParentNode, name: string, smooth: boolean): void {
    const target = root.querySelector<HTMLElement>(`#pouch-${slug(name)}`);
    if (!target) return;
    target.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "center" });
    target.classList.remove("is-found");
    void target.offsetWidth;
    target.classList.add("is-found");
}

/**
 * The page: the whole list as plain text, one group per line, the way it would be
 * kept in a notes app. Edit freely; saving makes the list match what's written.
 */
export function openPage(context: ScreenContext, journey: JourneyModel, onDone: () => Promise<void>): void {
    const tripId = journey.trip.id;
    const original = listText(journey.packing);
    let latest: ListResult = { added: [], updated: [], removed: [] };
    let timer: number | undefined;
    const summary = (result: ListResult) => {
        const parts = [
            result.added.length ? `${result.added.length} new` : "",
            result.updated.length ? `${result.updated.length} changed` : "",
        ].filter(Boolean);
        const removed = result.removed.length
            ? `Takes off ${result.removed.length > 4 ? `${result.removed.slice(0, 3).join(", ")} and ${result.removed.length - 3} more` : result.removed.join(", ")}`
            : "";
        return [parts.join(" · "), removed].filter(Boolean).join(". ") || "Nothing changed yet";
    };
    const saveLabel = (result: ListResult) => result.removed.length ? `Save · take off ${result.removed.length}` : "Save";
    const sheet = openSheet({
        title: journey.trip.name,
        className: "sheet--page",
        body: html`<form class="form page-form">
            <textarea class="page-form__text" name="list" rows="8" maxlength="20000" spellcheck="false" autocapitalize="sentences"
                aria-label="Your list, one group per line" placeholder="${"Clothing: 3 t-shirts, socks, jacket?\nToiletries: toothbrush, buy sunscreen\nDocuments: passport, tickets (printed)"}">${original}</textarea>
            <p class="page-form__legend">One group per line, then its things. <span>3 socks</span> <span>jacket?</span> maybe <span>(a note)</span> <span>buy …</span> to get</p>
            <div class="sheet__actions">
                <p class="page-form__changes" aria-live="polite">Nothing changed yet</p>
                <button class="btn btn--primary" type="submit">Save</button>
            </div>
        </form>`,
        async onSubmit(form) {
            const lines = parseList(formValue(form, "list"));
            try {
                const result = await context.deps.packing.writeList(tripId, lines);
                context.changed();
                await onDone();
                haptic([6, 30, 10]);
                const changed = result.added.length + result.updated.length + result.removed.length;
                toast(changed ? summary(result) : "List kept as it was", undefined, "good");
                return true;
            }
            catch (error) {
                const note = sheet.element.querySelector(".page-form__changes");
                if (note) note.textContent = errorMessage(error);
                return false;
            }
        },
    });
    const area = sheet.element.querySelector<HTMLTextAreaElement>("textarea");
    const note = sheet.element.querySelector<HTMLElement>(".page-form__changes");
    const button = sheet.element.querySelector<HTMLButtonElement>('button[type="submit"]');
    area?.addEventListener("input", () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(async () => {
            try {
                latest = await context.deps.packing.writeList(tripId, parseList(area.value), true);
                if (note) note.textContent = summary(latest);
                if (button) button.textContent = saveLabel(latest);
                sheet.element.classList.toggle("is-removing", latest.removed.length > 0);
            }
            catch (error) {
                if (note) note.textContent = errorMessage(error);
            }
        }, 260);
    });
    // Start at the end of the list, ready to add a line.
    if (area) {
        area.focus({ preventScroll: true });
        area.setSelectionRange(area.value.length, area.value.length);
    }
}

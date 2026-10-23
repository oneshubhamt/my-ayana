import type { PackingEntry } from "../../application";
import type { TripItemState, TripItem } from "../../domain";
import type { ScreenContext } from "../contracts";
import { errorMessage, formValue, haptic, html } from "../dom";
import { icon } from "../icons";
import { openSheet, toast } from "../ui";

const STATE_WORDS: Readonly<Record<TripItemState, string>> = {
    need: "To pack",
    ready: "To pack",
    packed: "Packed",
    "with-me": "With me",
    "return-packed": "Packed for home",
    home: "Home", lost: "Lost",
};

const STATE_CHOICES: readonly TripItemState[] = ["need", "packed", "with-me", "return-packed", "home"];

/** Everything about one belonging on one trip, without leaving the list. */
export function openItemSheet(context: ScreenContext, entry: PackingEntry, groups: readonly string[], onChange: () => Promise<void>): void {
    void context.deps.packing.relationshipChoices(entry.tripItem.tripId).then((choices) => showItemSheet(context, entry, groups, onChange, choices)).catch((error: unknown) => toast(errorMessage(error)));
}
function showItemSheet(context: ScreenContext, entry: PackingEntry, groups: readonly string[], onChange: () => Promise<void>, choices: Awaited<ReturnType<ScreenContext["deps"]["packing"]["relationshipChoices"]>>): void {
    let current = entry;
    const choose = (name: string, label: string, value: string | undefined, options: readonly { readonly id: string; readonly name: string }[]) => html`<label class="field"><span class="field__label">${label}</span><select name="${name}"><option value="">None</option>${options.map((option) => html`<option value="${option.id}" ${option.id === value ? "selected" : ""}>${option.name}</option>`)}</select></label>`;
    // "To get" belongs before packing; "Bought here" once it's travelling.
    const atHome = () => current.tripItem.state === "need" || current.tripItem.state === "ready";
    const body = (message = "") => html`
        <form class="form" data-item-form>
            <div class="item-sheet__top">
                <div class="stepper" role="group" aria-label="Quantity">
                    <button class="icon-btn" type="button" data-act="less" aria-label="One less" ${current.tripItem.quantity <= 1 ? "disabled" : ""}>${icon("minus")}</button>
                    <output class="stepper__value" aria-live="polite">${current.tripItem.quantity}</output>
                    <button class="icon-btn" type="button" data-act="more" aria-label="One more">${icon("plus")}</button>
                </div>
                <div class="item-sheet__flags">
                    <button class="chip ${current.item.essential ? "is-on" : ""}" type="button" data-act="essential" aria-pressed="${current.item.essential ? "true" : "false"}">${icon(current.item.essential ? "starFilled" : "star", "icon icon--xs")} Always</button>
                    <button class="chip ${current.tripItem.maybe ? "is-on" : ""}" type="button" data-act="maybe" aria-pressed="${current.tripItem.maybe ? "true" : "false"}">Not sure yet</button>
                    ${atHome() ? html`<button class="chip ${current.tripItem.toGet ? "is-on" : ""}" type="button" data-act="to-get" aria-pressed="${current.tripItem.toGet ? "true" : "false"}">To get</button>` : ""}
                    ${!atHome() || current.tripItem.acquiredDuringTrip ? html`<button class="chip ${current.tripItem.acquiredDuringTrip ? "is-on" : ""}" type="button" data-act="bought" aria-pressed="${current.tripItem.acquiredDuringTrip ? "true" : "false"}">Bought here</button>` : ""}
                </div>
            </div>
            <fieldset class="choices choices--scroll">
                <legend class="field__label">Group</legend>
                ${[...new Set([current.item.category, ...groups])].map((group) => html`
                    <button class="chip ${group === current.item.category ? "is-on" : ""}" type="button" data-act="group" data-group="${group}">${group}</button>`)}
            </fieldset>
            <fieldset class="choices">
                <legend class="field__label">Status</legend>
                ${(current.tripItem.state === "lost" ? [] : STATE_CHOICES).map((state) => html`
                    <button class="chip ${STATE_WORDS[current.tripItem.state] === STATE_WORDS[state] ? "is-on" : ""}" type="button" data-act="state" data-state="${state}">${STATE_WORDS[state]}</button>`)}
                <button class="chip" type="button" data-act="${current.tripItem.state === "lost" ? "found" : "lost"}">${current.tripItem.state === "lost" ? "Found it" : "Mark as lost"}</button>
            </fieldset>
            <div class="field-row">
                <label class="field"><span class="field__label">Bag or pocket</span><input name="bag" maxlength="100" autocomplete="off" placeholder="Cabin bag…" value="${current.tripItem.bag ?? ""}"></label>
                <details class="fold"><summary>Exact spot</summary><label class="field"><span class="field__label">Where you left it</span><input name="location" maxlength="120" autocomplete="off" placeholder="Hotel desk…" value="${current.tripItem.location ?? ""}"></label></details>
            </div>
            <div class="field-row">${choose("placeId", "At", current.tripItem.placeId, choices.places)}${choose("personId", "With", current.tripItem.personId, choices.people)}</div>
            ${choices.intents.length ? html`<fieldset><legend class="field__label">Needed for</legend>${choices.intents.map((intent) => html`<label class="toggle"><input type="checkbox" name="intent" value="${intent.id}" ${current.tripItem.intentIds?.includes(intent.id) ? "checked" : ""}><span>${intent.name}</span></label>`)}</fieldset>` : ""}
            <label class="field"><span class="field__label">Note</span><input name="notes" maxlength="600" autocomplete="off" placeholder="Anything to remember" value="${current.tripItem.notes ?? ""}"></label>
            <p class="form__error" role="alert">${message}</p>
            <div class="sheet__actions">
                <button class="btn btn--quiet btn--danger-text" type="button" data-act="remove">Remove from trip</button>
                <button class="btn btn--primary" type="submit">Done</button>
            </div>
        </form>`;
    // Every field goes back on each save, so nothing unseen (like a location) is lost.
    const save = async (patch: { quantity?: number; state?: TripItemState; acquiredDuringTrip?: boolean; bag?: string; location?: string; notes?: string; placeId?: TripItem["placeId"] | ""; personId?: TripItem["personId"] | ""; intentIds?: readonly string[] }) => {
        current = {
            item: current.item,
            tripItem: await context.deps.packing.updateTripItem(current.tripItem.id, {
                quantity: patch.quantity ?? current.tripItem.quantity,
                state: patch.state ?? current.tripItem.state,
                acquiredDuringTrip: patch.acquiredDuringTrip ?? current.tripItem.acquiredDuringTrip,
                bag: patch.bag ?? current.tripItem.bag ?? "",
                ...(patch.placeId === undefined ? {} : { placeId: patch.placeId }),
                ...(patch.personId === undefined ? {} : { personId: patch.personId }),
                ...(patch.intentIds === undefined ? {} : { intentIds: patch.intentIds }),
                location: patch.location ?? current.tripItem.location ?? "",
                notes: patch.notes ?? current.tripItem.notes ?? "",
            }),
        };
        context.changed();
        await onChange();
    };
    let pending: Promise<unknown> = Promise.resolve();
    openSheet({
        title: entry.item.name,
        body: body(),
        onAction(action, sheet) {
            return pending = pending.then(async () => {
            // Chips repaint the sheet; keep whatever is half-typed in the fields.
            const repaint = (message = "") => {
                const typed = [...sheet.element.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input[name]:not([type=checkbox]), select[name]")].map((input) => [input.name, input.value] as const);
                const checked = [...sheet.element.querySelectorAll<HTMLInputElement>("input[name=intent]:checked")].map((input) => input.value);
                sheet.update(body(message));
                for (const [name, value] of typed) {
                    const input = sheet.element.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${name}"]`);
                    if (input) input.value = value;
                }
                sheet.element.querySelectorAll<HTMLInputElement>("input[name=intent]").forEach((input) => { input.checked = checked.includes(input.value); });
            };
            try {
                switch (action.dataset.act) {
                    case "found": current = { ...current, tripItem: await context.deps.packing.find(current.tripItem.id) }; context.changed(); await onChange(); break;
                    case "lost": await save({ state: "lost" }); break;
                    case "less": await save({ quantity: Math.max(1, current.tripItem.quantity - 1) }); break;
                    case "more": await save({ quantity: current.tripItem.quantity + 1 }); break;
                    case "state": haptic(); await save({ state: action.dataset.state as TripItemState }); break;
                    case "maybe":
                        current = { ...current, tripItem: await context.deps.packing.setMaybe(current.tripItem.id, !current.tripItem.maybe) };
                        context.changed();
                        await onChange();
                        break;
                    case "bought": await save({ acquiredDuringTrip: !current.tripItem.acquiredDuringTrip }); break;
                    case "to-get":
                        current = { ...current, tripItem: await context.deps.packing.setToGet(current.tripItem.id, !current.tripItem.toGet) };
                        context.changed();
                        await onChange();
                        break;
                    case "group": {
                        const group = action.dataset.group ?? current.item.category;
                        if (group === current.item.category) break;
                        const item = await context.deps.library.update(current.item.id, { name: current.item.name, category: group });
                        current = { ...current, item };
                        haptic(4);
                        context.changed();
                        await onChange();
                        break;
                    }
                    case "essential": {
                        const item = await context.deps.library.setEssential(current.item.id, !current.item.essential);
                        current = { ...current, item };
                        context.changed();
                        toast(item.essential ? `${item.name} will join every new journey` : `${item.name} is no longer automatic`);
                        break;
                    }
                    case "remove": {
                        const removal = await context.deps.packing.removeFromTrip(current.tripItem.id);
                        context.changed();
                        await onChange();
                        toast(`${current.item.name} removed`, {
                            label: "Undo",
                            run: async () => {
                                await context.deps.packing.restoreTripItem(removal);
                                await onChange();
                            },
                        });
                        return true;
                    }
                }
                repaint();
            }
            catch (error) {
                repaint(errorMessage(error));
            }
            return false;
            });
        },
        async onSubmit(form, sheet) {
            const patch = { bag: formValue(form, "bag"), location: formValue(form, "location"), notes: formValue(form, "notes"), placeId: formValue(form, "placeId") as NonNullable<TripItem["placeId"]> | "", personId: formValue(form, "personId") as NonNullable<TripItem["personId"]> | "", intentIds: [...form.querySelectorAll<HTMLInputElement>("input[name=intent]:checked")].map((input) => input.value) };
            await pending;
            try {
                await save(patch);
                return true;
            }
            catch (error) {
                sheet.update(body(errorMessage(error)));
                return false;
            }
        },
    });
}

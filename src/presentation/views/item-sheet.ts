import type { PackingEntry } from "../../application";
import type { TripItemState } from "../../domain";
import type { ScreenContext } from "../contracts";
import { errorMessage, formValue, haptic, html } from "../dom";
import { icon } from "../icons";
import { openSheet, toast } from "../ui";

export const STATE_WORDS: Readonly<Record<TripItemState, string>> = {
    need: "To pack",
    ready: "To pack",
    packed: "Packed",
    "with-me": "With me",
    "return-packed": "Packed for home",
    home: "Home",
};

const STATE_CHOICES: readonly TripItemState[] = ["need", "packed", "with-me", "return-packed", "home"];

/** Everything about one belonging on one trip, without leaving the list. */
export function openItemSheet(context: ScreenContext, entry: PackingEntry, groups: readonly string[], onChange: () => Promise<void>): void {
    let current = entry;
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
                    <button class="chip ${current.tripItem.acquiredDuringTrip ? "is-on" : ""}" type="button" data-act="bought" aria-pressed="${current.tripItem.acquiredDuringTrip ? "true" : "false"}">Bought here</button>
                </div>
            </div>
            <fieldset class="choices choices--scroll">
                <legend class="field__label">Group</legend>
                ${[...new Set([current.item.category, ...groups])].map((group) => html`
                    <button class="chip ${group === current.item.category ? "is-on" : ""}" type="button" data-act="group" data-group="${group}">${group}</button>`)}
            </fieldset>
            <fieldset class="choices">
                <legend class="field__label">Where it is</legend>
                ${STATE_CHOICES.map((state) => html`
                    <button class="chip ${STATE_WORDS[current.tripItem.state] === STATE_WORDS[state] ? "is-on" : ""}" type="button" data-act="state" data-state="${state}">${STATE_WORDS[state]}</button>`)}
            </fieldset>
            <label class="field"><span class="field__label">Bag or pocket</span><input name="bag" maxlength="100" autocomplete="off" placeholder="Cabin bag, backpack…" value="${current.tripItem.bag ?? ""}"></label>
            <label class="field"><span class="field__label">Note</span><input name="notes" maxlength="600" autocomplete="off" placeholder="Anything to remember" value="${current.tripItem.notes ?? ""}"></label>
            <p class="form__error" role="alert">${message}</p>
            <div class="sheet__actions">
                <button class="btn btn--quiet btn--danger-text" type="button" data-act="remove">Remove from trip</button>
                <button class="btn btn--primary" type="submit">Done</button>
            </div>
        </form>`;
    const save = async (patch: { quantity?: number; state?: TripItemState; bag?: string; notes?: string }) => {
        current = {
            item: current.item,
            tripItem: await context.deps.packing.updateTripItem(current.tripItem.id, {
                quantity: patch.quantity ?? current.tripItem.quantity,
                state: patch.state ?? current.tripItem.state,
                acquiredDuringTrip: current.tripItem.acquiredDuringTrip,
                bag: patch.bag ?? current.tripItem.bag ?? "",
                notes: patch.notes ?? current.tripItem.notes ?? "",
            }),
        };
        context.changed();
        await onChange();
    };
    openSheet({
        title: entry.item.name,
        body: body(),
        async onAction(action, sheet) {
            try {
                switch (action.dataset.act) {
                    case "less": await save({ quantity: Math.max(1, current.tripItem.quantity - 1) }); break;
                    case "more": await save({ quantity: current.tripItem.quantity + 1 }); break;
                    case "state": haptic(); await save({ state: action.dataset.state as TripItemState }); break;
                    case "maybe":
                        current = { ...current, tripItem: await context.deps.packing.setMaybe(current.tripItem.id, !current.tripItem.maybe) };
                        context.changed();
                        await onChange();
                        break;
                    case "bought":
                        current = {
                            ...current,
                            tripItem: await context.deps.packing.updateTripItem(current.tripItem.id, {
                                quantity: current.tripItem.quantity, state: current.tripItem.state, acquiredDuringTrip: !current.tripItem.acquiredDuringTrip,
                                bag: current.tripItem.bag ?? "", notes: current.tripItem.notes ?? "",
                            }),
                        };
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
                    case "remove":
                        await context.deps.packing.removeFromTrip(current.tripItem.id);
                        context.changed();
                        await onChange();
                        toast(`${current.item.name} removed`, {
                            label: "Undo",
                            run: async () => {
                                await context.deps.packing.addItems(current.tripItem.tripId, [current.item.id]);
                                await onChange();
                            },
                        });
                        return true;
                }
                sheet.update(body());
            }
            catch (error) {
                sheet.update(body(errorMessage(error)));
            }
            return false;
        },
        async onSubmit(form, sheet) {
            try {
                await save({ bag: formValue(form, "bag"), notes: formValue(form, "notes") });
                return true;
            }
            catch (error) {
                sheet.update(body(errorMessage(error)));
                return false;
            }
        },
    });
}

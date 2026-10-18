import type { Trip } from "../../domain";
import type { ScreenContext } from "../contracts";
import { amountToDecimal } from "../../domain/graph/values";
import { Temporal } from "../../application";
import { errorMessage, html } from "../dom";
import { confirmSheet, openSheet, toast } from "../ui";

/** One editor follows a sum through planning, payment, receipt and correction. */
export async function openMoneyEntrySheet(context: ScreenContext, trip: Trip, id: string | undefined, done: () => Promise<void>): Promise<void> {
    const [catalog, plans] = await Promise.all([context.deps.money.catalog(trip.id), context.deps.itinerary.catalog(trip.id)]);
    const sum = id ? await context.deps.money.entry(id) : undefined;
    if (id && !sum) return;
    const category = catalog.categories.find((row) => row.id === sum?.categoryId);
    let state: "planned" | "done" = sum ? sum.paid ? "done" : "planned" : "done";
    let values: Record<string, string> = { title: sum?.title ?? "", amount: sum?.sum ? amountToDecimal(sum.sum) : "", currency: sum?.currency ?? catalog.settings.currency,
        direction: sum?.direction ?? "out", date: sum?.occurredOn ?? Temporal.dateInTimeZone(new Date(), trip.timeZone), due: sum?.dueDate ?? "",
        clock: sum?.dueAt ? `${sum.dueAt.day}T${sum.dueAt.time}` : "", zone: sum?.dueAt?.zone ?? trip.timeZone,
        remind: sum?.reminder ? String(sum.reminder.lead.value * (sum.reminder.lead.unit === "days" ? 1440 : 1)) : "",
        category: category?.name ?? "", home: sum?.homeAmount ? amountToDecimal(sum.homeAmount) : "", method: sum?.paymentMethod ?? "", place: sum?.place ?? "", notes: sum?.notes ?? "", for: sum?.forId ?? "" };
    const related = [...plans.entries.map(({ event }) => ({ id: String(event.id), title: event.title })), ...catalog.payables.map(({ payable }) => ({ id: String(payable.id), title: payable.title })), ...catalog.expenses.map(({ expense }) => ({ id: String(expense.id), title: expense.note ?? "Expense" }))].filter((row) => row.id !== id);
    if (sum?.forId && !related.some((row) => row.id === sum.forId)) related.push({ id: sum.forId, title: "Linked record" });
    const capture = (form: HTMLFormElement) => { values = { ...values, ...Object.fromEntries([...new FormData(form).entries()].map(([key, value]) => [key, String(value)])) }; };
    const body = (message = "") => html`<form class="form">
        <div class="choices" aria-label="Money state">${(["done", "planned"] as const).map((choice) => html`<button class="chip ${state === choice ? "is-on" : ""}" type="button" data-act="state" data-state="${choice}">${choice === "done" ? "Recorded" : "Planned"}</button>`)}</div>
        <label class="field field--hero"><span class="field__label">What for</span><input name="title" required maxlength="500" value="${values["title"]}"></label>
        <div class="field-row">
            <label class="field"><span class="field__label">Amount</span><input name="amount" inputmode="decimal" ${state === "done" ? "required" : ""} placeholder="${state === "planned" ? "Not known yet" : "0"}" value="${values["amount"]}"></label>
            <label class="field"><span class="field__label">Currency</span><input name="currency" maxlength="3" required autocapitalize="characters" value="${values["currency"]}"></label>
        </div>
        <label class="field"><span class="field__label">Direction</span><select name="direction"><option value="out" ${values["direction"] === "out" ? "selected" : ""}>Outgoing</option><option value="in" ${values["direction"] === "in" ? "selected" : ""}>Incoming · refund or receipt</option></select></label>
        ${state === "done" ? html`<label class="field"><span class="field__label">Day</span><input name="date" type="date" required value="${values["date"]}"></label>` : html`
            <label class="field"><span class="field__label">Due on a day</span><input name="due" type="date" value="${values["due"]}"></label>
            <details class="fold" ${values["clock"] ? "open" : ""}><summary>Use a clock deadline instead</summary>
                <label class="field"><span class="field__label">Due at · clear the day above</span><input name="clock" type="datetime-local" step="0.001" value="${values["clock"]}"></label>
                <label class="field"><span class="field__label">Time zone</span><input name="zone" value="${values["zone"]}"></label>
                <label class="field"><span class="field__label">Remind me before · minutes</span><input name="remind" type="number" min="0" placeholder="No reminder" value="${values["remind"]}"></label>
            </details>`}
        <label class="field"><span class="field__label">Category</span><input name="category" maxlength="80" list="sum-categories" value="${values["category"]}"></label>
        <datalist id="sum-categories">${catalog.categories.map((row) => html`<option value="${row.name}"></option>`)}</datalist>
        <details class="fold" ${values["home"] ? "open" : ""}><summary>Payment details</summary>
            <label class="field"><span class="field__label">Actual cost in ${catalog.settings.currency} · for foreign money</span><input name="home" inputmode="decimal" placeholder="Use the journey rate" value="${values["home"]}"></label>
            <label class="field"><span class="field__label">Paid with</span><input name="method" maxlength="100" placeholder="Cash, card, UPI…" value="${values["method"]}"></label>
            <label class="field"><span class="field__label">Where</span><input name="place" value="${values["place"]}"></label>
            <label class="field"><span class="field__label">For a plan or another sum</span><select name="for"><option value="">None</option>
                ${related.map((row) => html`<option value="${row.id}" ${values["for"] === row.id ? "selected" : ""}>${row.title}</option>`)}
            </select></label>
            <label class="field"><span class="field__label">Notes</span><textarea name="notes" rows="2">${values["notes"]}</textarea></label>
        </details>
        <p class="form__error" role="alert">${message}</p>
        <div class="sheet__actions">${id ? html`<button class="btn btn--quiet btn--danger-text" type="button" data-act="delete">Delete</button>` : ""}<button class="btn btn--primary" type="submit">Save</button></div>
    </form>`;
    openSheet({ title: id ? "Money" : "Add money", body: body(),
        async onSubmit(form, sheet) {
            capture(form);
            try {
                const result = await context.deps.money.saveEntry(trip.id, { state, title: values["title"]!, amount: values["amount"]!, currency: values["currency"]!, direction: values["direction"] === "in" ? "in" : "out",
                    occurredOn: values["date"]!, dueDate: values["due"]!, dueAtLocal: values["clock"]!, timeZone: values["zone"]!, reminderMinutesBefore: values["remind"] === "" ? null : Number(values["remind"]),
                    homeCost: values["home"] || null, categoryName: values["category"]!, paymentMethod: values["method"]!, place: values["place"]!, notes: values["notes"]!, forId: values["for"] || null, ...(sum?.revision ? { revision: sum.revision } : {}) }, id);
                context.changed(); await done();
                toast("Money saved", result.eventId ? { label: "Undo", run: async () => { await context.deps.money.undo(result.eventId!); context.changed(); await done(); } } : undefined, "good");
                return true;
            } catch (error) { sheet.update(body(errorMessage(error))); return false; }
        },
        async onAction(action, sheet) {
            if (action.dataset.act === "state") { const form = sheet.element.querySelector("form"); if (form) capture(form); state = action.dataset.state === "planned" ? "planned" : "done"; sheet.update(body()); return false; }
            if (action.dataset.act === "delete" && sum) {
                if (!(await confirmSheet("Delete this sum?", "It will be removed from this journey's money.", "Delete", true))) return false;
                try {
                    const removed = await context.deps.money.deletePayable(sum.id, sum.revision); context.changed(); await done();
                    toast("Money deleted", removed ? { label: "Undo", run: async () => { await context.deps.money.restorePayable(removed); context.changed(); await done(); } } : undefined);
                    return true;
                } catch (error) { sheet.update(body(errorMessage(error))); return false; }
            }
            return false;
        },
    });
}

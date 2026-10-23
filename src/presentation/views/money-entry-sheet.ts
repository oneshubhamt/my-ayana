import type { Trip } from "../../domain";
import type { ScreenContext } from "../contracts";
import { amountToDecimal } from "../../domain/graph/values";
import { Temporal } from "../../application";
import { errorMessage, html } from "../dom";
import { confirmSheet, openSheet, toast } from "../ui";

/** One editor follows a sum through planning, payment, receipt and correction. */
export async function openMoneyEntrySheet(context: ScreenContext, trip: Trip | undefined, id: string | undefined, done: () => Promise<void>): Promise<void> {
    const catalog = trip ? await context.deps.money.catalog(trip.id) : undefined;
    const everyday = trip ? undefined : await context.deps.everyday.catalog();
    const sum = id ? await context.deps.money.record(id) : undefined;
    if (sum && (sum.owner !== trip?.id || sum.inbox)) return;
    const projected = id && trip ? await context.deps.money.entry(id) : undefined;
    const entry = everyday?.money.find((row) => row.record.id === id);
    const categories = catalog?.categories ?? everyday!.categories.map((row) => ({ id: row.id, name: row.data.name }));
    const homeCurrency = catalog?.settings.currency ?? sum?.data.homeAmount?.currency ?? everyday!.currency;
    const zone = trip?.timeZone ?? Temporal.systemTimeZone();
    const data = sum?.data, amount = data?.value.amount;
    const category = categories.find((row) => row.id === projected?.categoryId)?.name ?? entry?.category;
    const forId = projected?.forId ?? entry?.forId;
    let state: "planned" | "done" = data?.value.state ?? "done";
    let values: Record<string, string> = { title: data?.name ?? "", amount: amount ? amountToDecimal(amount) : "", currency: amount?.currency ?? homeCurrency,
        direction: data?.value.direction ?? "out", date: (data && "on" in data ? data.on : undefined) ?? Temporal.dateInTimeZone(new Date(), zone), due: data && "due" in data ? data.due ?? "" : "",
        clock: data?.dueAt ? `${data.dueAt.day}T${data.dueAt.time}` : "", zone: data?.dueAt?.zone ?? zone,
        remind: data?.reminder ? String(data.reminder.lead.value * (data.reminder.lead.unit === "days" ? 1440 : 1)) : "",
        category: category ?? "", home: data?.homeAmount ? amountToDecimal(data.homeAmount) : "", method: data?.method ?? "", place: projected?.place ?? entry?.place ?? "", notes: data?.notes ?? "", for: forId ?? "" };
    const related = trip && catalog ? [...(await context.deps.itinerary.catalog(trip.id)).entries.map(({ event }) => ({ id: String(event.id), title: event.title })), ...catalog.payables.map(({ payable }) => ({ id: String(payable.id), title: payable.title })), ...catalog.expenses.map(({ expense }) => ({ id: String(expense.id), title: expense.note ?? "Expense" }))].filter((row) => row.id !== id)
        : [...everyday!.intents, ...everyday!.money].filter(({ record }) => record.id !== id).map(({ record }) => ({ id: String(record.id), title: record.data.name }));
    if (forId && !related.some((row) => row.id === forId)) related.push({ id: forId, title: "Linked record" });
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
        <datalist id="sum-categories">${categories.map((row) => html`<option value="${row.name}"></option>`)}</datalist>
        <details class="fold" ${values["home"] ? "open" : ""}><summary>Payment details</summary>
            <label class="field"><span class="field__label">Actual cost in ${homeCurrency} · for foreign money</span><input name="home" inputmode="decimal" placeholder="${trip ? "Use the journey rate" : "Optional actual cost"}" value="${values["home"]}"></label>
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
                const result = await context.deps.money.saveEntry(trip?.id, { state, title: values["title"]!, amount: values["amount"]!, currency: values["currency"]!, direction: values["direction"] === "in" ? "in" : "out",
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
                if (!(await confirmSheet("Delete this sum?", trip ? "It will be removed from this journey's money." : "It will be removed from Everyday.", "Delete", true))) return false;
                try {
                    const removed = await context.deps.money.removeEntry(sum.id, sum.revision, trip?.id); context.changed(); await done();
                    toast("Money deleted", removed ? { label: "Undo", run: async () => { await context.deps.money.undo(removed); context.changed(); await done(); } } : undefined);
                    return true;
                } catch (error) { sheet.update(body(errorMessage(error))); return false; }
            }
            return false;
        },
    });
}

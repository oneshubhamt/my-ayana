import type { BudgetReport } from "../../application";
import type { Trip } from "../../domain";
import type { ScreenContext } from "../contracts";
import { amountToDecimal } from "../../domain/graph/values";
import { errorMessage, formValue, html } from "../dom";
import { openSheet, toast } from "../ui";

export function openBudgetSheet(context: ScreenContext, trip: Trip, currency: string, report: BudgetReport | undefined, done: () => Promise<void>): void {
    const record = report?.record;
    let values = { amount: record ? amountToDecimal(record.data.limit) : "", currency: record?.data.limit.currency ?? currency, category: report?.category?.name ?? "", first: record?.data.span?.first ?? "", last: record?.data.span?.last ?? "" };
    const body = (message = "") => html`<form class="form">
        <div class="field-row"><label class="field"><span class="field__label">Limit</span><input name="amount" inputmode="decimal" required value="${values.amount}"></label><label class="field"><span class="field__label">Currency</span><input name="currency" maxlength="3" required value="${values.currency}"></label></div>
        <label class="field"><span class="field__label">Category</span><input name="category" placeholder="All categories" value="${values.category}"></label>
        <div class="field-row"><label class="field"><span class="field__label">From</span><input name="first" type="date" value="${values.first}"></label><label class="field"><span class="field__label">Through</span><input name="last" type="date" value="${values.last}"></label></div>
        <p class="muted">Leave dates empty for the whole journey. Choose the same date for a day, or the first and last dates of a month.</p>
        <p class="form__error" role="alert">${message}</p><div class="sheet__actions">${record ? html`<button class="btn btn--quiet btn--danger-text" type="button" data-act="delete">Delete</button>` : ""}<button class="btn btn--primary" type="submit">Save</button></div>
    </form>`;
    openSheet({ title: record ? "Budget" : "Add a budget", body: body(),
        async onSubmit(form, sheet) {
            values = { amount: formValue(form, "amount"), currency: formValue(form, "currency"), category: formValue(form, "category"), first: formValue(form, "first"), last: formValue(form, "last") };
            try {
                const saved = await context.deps.money.saveBudget(trip.id, { amount: values.amount, currency: values.currency, categoryName: values.category, first: values.first, last: values.last, ...(record ? { id: record.id, revision: record.revision } : {}) });
                context.changed(); await done();
                toast("Budget saved", saved.eventId ? { label: "Undo", run: async () => { await context.deps.money.undo(saved.eventId!); context.changed(); await done(); } } : undefined, "good");
                return true;
            } catch (error) { sheet.update(body(errorMessage(error))); return false; }
        },
        async onAction(action, sheet) {
            if (action.dataset.act !== "delete" || !record) return false;
            try {
                const eventId = await context.deps.money.deleteCategoryBudget(record.id, record.revision); context.changed(); await done();
                toast("Budget deleted", eventId ? { label: "Undo", run: async () => { await context.deps.money.undo(eventId); context.changed(); await done(); } } : undefined);
                return true;
            } catch (error) { sheet.update(body(errorMessage(error))); return false; }
        },
    });
}

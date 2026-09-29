import type { MoneyCatalog } from "../../application";
import type { ExpenseId, Trip } from "../../domain";
import type { ScreenContext } from "../contracts";
import { errorMessage, formValue, html } from "../dom";
import { dayName, money } from "../format";
import { icon } from "../icons";
import { openSheet, toast } from "../ui";

/** The whole money picture for a trip: budget, spent, and every expense by day. */
export function openMoneySheet(context: ScreenContext, trip: Trip, today: string, onChange: () => Promise<void>): void {
    const load = () => context.deps.money.catalog(trip.id);
    const body = (catalog: MoneyCatalog, message = "") => {
        const currency = catalog.settings.currency;
        const summary = catalog.summary;
        const byDay = new Map<string, MoneyCatalog["expenses"]>();
        for (const entry of catalog.expenses) {
            const list = byDay.get(entry.expense.occurredOn) ?? [];
            list.push(entry);
            byDay.set(entry.expense.occurredOn, list);
        }
        const spentPercent = summary.planned ? Math.min(100, Math.round((summary.actual / summary.planned) * 100)) : 0;
        return html`
            <div class="money-sheet">
                <div class="money-sheet__figure">
                    <p class="figure">${money(summary.remaining ?? summary.actual, currency)}</p>
                    <p class="figure__label">${summary.remaining !== undefined ? (summary.remaining < 0 ? "over budget" : "left to spend") : "spent so far"}</p>
                </div>
                ${summary.planned !== undefined ? html`<div class="meter ${summary.remaining !== undefined && summary.remaining < 0 ? "is-over" : ""}"><span style="width:${spentPercent}%"></span></div>
                    <p class="muted">${money(summary.actual, currency)} of ${money(summary.planned, currency)} · ${money(summary.spentToday, currency)} today</p>` : ""}
                <form class="form form--inline" data-budget-form>
                    <label class="field"><span class="field__label">Budget</span><input name="budget" inputmode="decimal" placeholder="No budget" value="${summary.planned ?? ""}"></label>
                    <label class="field field--narrow"><span class="field__label">Currency</span><input name="currency" maxlength="3" value="${currency}" ${catalog.currencyLocked ? "readonly" : ""} aria-describedby="currency-note"></label>
                    <button class="btn btn--quiet" type="submit">Save</button>
                </form>
                ${catalog.currencyLocked ? html`<p class="muted small" id="currency-note">Currency is fixed once spending is recorded.</p>` : ""}
                <p class="form__error" role="alert">${message}</p>
                <h3 class="section-label">Spending</h3>
                ${catalog.expenses.length === 0
                    ? html`<p class="muted">Nothing yet. Type something like <em>“₹450 taxi”</em> into the + bar.</p>`
                    : [...byDay.entries()].map(([day, entries]) => html`
                        <div class="ledger-day">
                            <p class="ledger-day__label">${dayName(day, today)}<span>${money(entries.reduce((sum, entry) => sum + entry.expense.amount, 0), currency)}</span></p>
                            <ul class="ledger">
                                ${entries.map((entry) => html`<li class="ledger__row" data-key="${entry.expense.id}">
                                    <span class="ledger__what">${entry.expense.note ?? entry.category?.name ?? "Expense"}${entry.category ? html`<small>${entry.category.name}</small>` : ""}</span>
                                    <span class="ledger__amount">${money(entry.expense.amount, currency)}</span>
                                    <button class="icon-btn icon-btn--sm" type="button" data-act="delete-expense" data-id="${entry.expense.id}" aria-label="Delete ${entry.expense.note ?? "expense"}">${icon("trash")}</button>
                                </li>`)}
                            </ul>
                        </div>`)}
            </div>`;
    };
    void load().then((catalog) => {
        let latest = catalog;
        openSheet({
            title: `Money · ${trip.name}`,
            body: body(catalog),
            async onSubmit(form, sheet) {
                const raw = formValue(form, "budget").replace(/[^\d.]/g, "");
                try {
                    await context.deps.money.saveSettings(trip.id, {
                        currency: formValue(form, "currency").toUpperCase(),
                        ...(raw ? { budgetAmount: Number(raw) } : {}),
                    });
                    latest = await load();
                    sheet.update(body(latest));
                    context.changed();
                    await onChange();
                    toast("Budget saved", undefined, "good");
                }
                catch (error) {
                    sheet.update(body(latest, errorMessage(error)));
                }
                return false;
            },
            async onAction(action, sheet) {
                if (action.dataset.act !== "delete-expense" || !action.dataset.id) return false;
                const id = action.dataset.id as ExpenseId;
                await context.deps.money.deleteExpense(id);
                latest = await load();
                sheet.update(body(latest));
                context.changed();
                await onChange();
                toast("Expense deleted");
                return false;
            },
        });
    });
}

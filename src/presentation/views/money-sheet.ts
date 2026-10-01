import type { MoneyCatalog, MoneyExpenseEntry } from "../../application";
import type { CategoryBudgetId, ExpenseCategoryId, ExpenseId, PayableId, Trip } from "../../domain";
import type { ScreenContext } from "../contracts";
import { errorMessage, formValue, haptic, html } from "../dom";
import { dayName, money } from "../format";
import { icon } from "../icons";
import { confirmSheet, openSheet, toast, type SheetHandle } from "../ui";
import { openPayableSheet } from "./plan-sheets";

const amountOf = (raw: string): number | undefined => {
    const cleaned = raw.replace(/[^\d.]/g, "");
    return cleaned ? Number(cleaned) : undefined;
};

/** The whole money picture for a trip: budget, spending by day, what's still to pay, and categories. */
export function openMoneySheet(context: ScreenContext, trip: Trip, today: string, onChange: () => Promise<void>): void {
    const load = () => context.deps.money.catalog(trip.id);
    let latest: MoneyCatalog | undefined;
    let sheet: SheetHandle | undefined;
    const refresh = async (message = "") => {
        latest = await load();
        sheet?.update(body(latest, message));
        context.changed();
        await onChange();
    };

    const body = (catalog: MoneyCatalog, message = "") => {
        const currency = catalog.settings.currency;
        const summary = catalog.summary;
        const byDay = new Map<string, MoneyExpenseEntry[]>();
        for (const entry of catalog.expenses) byDay.set(entry.expense.occurredOn, [...(byDay.get(entry.expense.occurredOn) ?? []), entry]);
        const spentPercent = summary.planned ? Math.min(100, Math.round((summary.actual / summary.planned) * 100)) : 0;
        const unpaid = catalog.payables.filter((entry) => !entry.payable.paid);
        const paid = catalog.payables.filter((entry) => entry.payable.paid);
        return html`
            <div class="money-sheet">
                <div class="money-sheet__figure">
                    <p class="figure">${money(Math.abs(summary.remaining ?? summary.actual), currency)}</p>
                    <p class="figure__label">${summary.remaining !== undefined ? (summary.remaining < 0 ? "over budget" : "left to spend") : "spent so far"}${summary.payableAmount ? ` · ${money(summary.payableAmount, currency)} still to pay` : ""}</p>
                </div>
                ${summary.planned !== undefined ? html`<div class="meter ${summary.remaining !== undefined && summary.remaining < 0 ? "is-over" : ""}"><span style="width:${spentPercent}%"></span></div>
                    <p class="muted">${money(summary.actual, currency)} of ${money(summary.planned, currency)} · ${money(summary.spentToday, currency)} today</p>` : ""}
                <form class="form form--inline" data-form="budget">
                    <label class="field"><span class="field__label">Budget</span><input name="budget" inputmode="decimal" placeholder="No budget" value="${summary.planned ?? ""}"></label>
                    <label class="field field--narrow"><span class="field__label">Currency</span><input name="currency" maxlength="3" value="${currency}" ${catalog.currencyLocked ? "readonly" : ""}></label>
                    <button class="btn btn--quiet" type="submit">Save</button>
                </form>
                ${catalog.currencyLocked ? html`<p class="muted small">Currency is fixed once money is recorded.</p>` : ""}
                <p class="form__error" role="alert">${message}</p>

                <section class="money-block">
                    <h3 class="section-label">To pay</h3>
                    ${unpaid.length ? html`<ul class="ledger">${unpaid.map(({ payable, category }) => html`<li class="ledger__row" data-key="${payable.id}">
                        <button class="moment__tick" type="button" data-act="pay" data-id="${payable.id}" aria-label="Mark ${payable.title} paid"><span class="tick" aria-hidden="true">${icon("check", "icon icon--tick")}</span></button>
                        <button class="ledger__what" type="button" data-act="payable" data-id="${payable.id}">${payable.title}<small>${[payable.dueDate ? `due ${dayName(payable.dueDate, today)}` : "", category?.name ?? ""].filter(Boolean).join(" · ")}</small></button>
                        <span class="ledger__amount">${payable.amount !== undefined ? money(payable.amount, currency) : ""}</span>
                    </li>`)}</ul>` : ""}
                    <form class="add-thing add-thing--flush" data-form="payable" autocomplete="off">
                        <span class="add-thing__plus" aria-hidden="true">${icon("plus", "icon icon--sm")}</span>
                        <input name="line" maxlength="200" placeholder="Hotel balance 5000 by friday" aria-label="Add something to pay">
                    </form>
                    ${paid.length ? html`<p class="muted small">${paid.length} paid</p>` : ""}
                </section>

                <section class="money-block">
                    <h3 class="section-label">Spending</h3>
                    <form class="add-thing add-thing--flush" data-form="expense" autocomplete="off">
                        <span class="add-thing__plus" aria-hidden="true">${icon("plus", "icon icon--sm")}</span>
                        <input name="line" maxlength="200" inputmode="text" placeholder="450 taxi" aria-label="Add spending">
                    </form>
                    ${catalog.expenses.length === 0
                        ? ""
                        : [...byDay.entries()].map(([day, entries]) => html`
                            <div class="ledger-day" data-key="day-${day}">
                                <p class="ledger-day__label">${dayName(day, today)}<span>${money(entries.reduce((sum, entry) => sum + entry.expense.amount, 0), currency)}</span></p>
                                <ul class="ledger">${entries.map((entry) => html`<li class="ledger__row" data-key="${entry.expense.id}">
                                    <button class="ledger__what" type="button" data-act="expense" data-id="${entry.expense.id}">${entry.expense.note ?? entry.category?.name ?? "Expense"}<small>${[entry.category?.name, entry.expense.place, entry.expense.paymentMethod].filter(Boolean).join(" · ")}</small></button>
                                    <span class="ledger__amount">${money(entry.expense.amount, currency)}</span>
                                </li>`)}</ul>
                            </div>`)}
                </section>

                <details class="fold" data-keep-open>
                    <summary>Categories & budgets <span class="fold__count">${catalog.categoryManagement.length}</span></summary>
                    <ul class="ledger">${catalog.categoryManagement.map(({ category, referenceCount }) => {
                        const summaryRow = catalog.categorySummaries.find((row) => row.category.id === category.id);
                        return html`<li class="ledger__row" data-key="cat-${category.id}">
                            <button class="ledger__what" type="button" data-act="category" data-id="${category.id}">${category.name}<small>${summaryRow ? `${money(summaryRow.actual, currency)} spent${summaryRow.budget ? ` of ${money(summaryRow.budget.amount, currency)}` : ""}` : referenceCount ? "" : "unused"}</small></button>
                            ${summaryRow?.remaining !== undefined ? html`<span class="ledger__amount ${summaryRow.remaining < 0 ? "is-over" : ""}">${money(summaryRow.remaining, currency)} left</span>` : ""}
                        </li>`;
                    })}</ul>
                    <form class="add-thing add-thing--flush" data-form="category" autocomplete="off">
                        <span class="add-thing__plus" aria-hidden="true">${icon("plus", "icon icon--sm")}</span>
                        <input name="line" maxlength="120" placeholder="Budget a category: Food 3000" aria-label="Budget a category">
                    </form>
                </details>
            </div>`;
    };

    const openExpense = (id: ExpenseId) => {
        const entry = latest?.expenses.find((candidate) => candidate.expense.id === id);
        if (!entry || !latest) return;
        const { expense } = entry;
        const categories = latest.categories.map((category) => category.name);
        const form = (message = "") => html`<form class="form">
            <div class="field-row">
                <label class="field"><span class="field__label">Amount</span><input name="amount" inputmode="decimal" required value="${expense.amount}"></label>
                <label class="field"><span class="field__label">Day</span><input type="date" name="date" required value="${expense.occurredOn}"></label>
            </div>
            <label class="field"><span class="field__label">What for</span><input name="note" maxlength="1200" value="${expense.note ?? ""}"></label>
            <label class="field"><span class="field__label">Category</span><input name="category" maxlength="80" list="money-categories" value="${entry.category?.name ?? ""}" placeholder="Food, Transport…"></label>
            <datalist id="money-categories">${categories.map((name) => html`<option value="${name}"></option>`)}</datalist>
            <div class="field-row">
                <label class="field"><span class="field__label">Where</span><input name="place" maxlength="180" value="${expense.place ?? ""}"></label>
                <label class="field"><span class="field__label">Paid with</span><input name="method" maxlength="100" value="${expense.paymentMethod ?? ""}" placeholder="Card, cash…"></label>
            </div>
            <p class="form__error" role="alert">${message}</p>
            <div class="sheet__actions">
                <button class="btn btn--quiet btn--danger-text" type="button" data-act="delete">Delete</button>
                <button class="btn btn--primary" type="submit">Save</button>
            </div>
        </form>`;
        openSheet({
            title: "Spending",
            body: form(),
            async onSubmit(element, inner) {
                try {
                    const amount = amountOf(formValue(element, "amount"));
                    await context.deps.money.updateExpense(id, {
                        ...(amount !== undefined ? { amount } : {}),
                        occurredOn: formValue(element, "date"),
                        note: formValue(element, "note"),
                        categoryName: formValue(element, "category"),
                        place: formValue(element, "place"),
                        paymentMethod: formValue(element, "method"),
                    });
                    await refresh();
                    return true;
                }
                catch (error) {
                    inner.update(form(errorMessage(error)));
                    return false;
                }
            },
            async onAction(action) {
                if (action.dataset.act !== "delete") return false;
                if (!(await confirmSheet("Delete this expense?", "It will be removed from the trip's spending.", "Delete", true))) return false;
                await context.deps.money.deleteExpense(id);
                await refresh();
                toast("Expense deleted");
                return true;
            },
        });
    };

    const openCategory = (id: ExpenseCategoryId) => {
        const row = latest?.categoryManagement.find((candidate) => candidate.category.id === id);
        if (!row || !latest) return;
        const budget = latest.categorySummaries.find((candidate) => candidate.category.id === id)?.budget;
        const form = (message = "") => html`<form class="form">
            <label class="field"><span class="field__label">Name</span><input name="name" maxlength="80" required value="${row.category.name}"></label>
            <label class="field"><span class="field__label">Budget on this trip</span><input name="budget" inputmode="decimal" placeholder="None" value="${budget?.amount ?? ""}"></label>
            <p class="form__error" role="alert">${message}</p>
            <div class="sheet__actions">
                ${row.referenceCount === 0 ? html`<button class="btn btn--quiet btn--danger-text" type="button" data-act="delete">Delete</button>` : ""}
                <button class="btn btn--primary" type="submit">Save</button>
            </div>
        </form>`;
        openSheet({
            title: row.category.name,
            className: "sheet--compact",
            body: form(),
            async onSubmit(element, inner) {
                try {
                    const name = formValue(element, "name").trim();
                    if (name && name !== row.category.name) await context.deps.money.renameCategory(id, name);
                    const amount = amountOf(formValue(element, "budget"));
                    if (amount) await context.deps.money.saveCategoryBudget(trip.id, { categoryName: name || row.category.name, amount });
                    else if (budget) await context.deps.money.deleteCategoryBudget(budget.id as CategoryBudgetId);
                    await refresh();
                    return true;
                }
                catch (error) {
                    inner.update(form(errorMessage(error)));
                    return false;
                }
            },
            async onAction(action) {
                if (action.dataset.act !== "delete") return false;
                await context.deps.money.deleteCategory(id);
                await refresh();
                return true;
            },
        });
    };

    void load().then((catalog) => {
        latest = catalog;
        sheet = openSheet({
            title: `Money · ${trip.name}`,
            body: body(catalog),
            async onSubmit(form) {
                try {
                    if (form.dataset.form === "category") {
                        const text = formValue(form, "line").trim();
                        const match = /^(.*?)[\s:–-]*([\d][\d,]*(?:\.\d{1,2})?)\s*$/.exec(text.replace(/[₹$€£¥]/g, ""));
                        const name = match?.[1]?.trim();
                        if (!name || !match?.[2]) throw new Error("A category and an amount, like “Food 3000”.");
                        await context.deps.money.saveCategoryBudget(trip.id, { categoryName: name, amount: Number(match[2].replace(/,/g, "")) });
                        haptic(6);
                        await refresh();
                        sheet?.element.querySelector<HTMLInputElement>('[data-form="category"] input')?.focus();
                        return false;
                    }
                    if (form.dataset.form === "expense") {
                        const text = formValue(form, "line").trim();
                        if (!text) return false;
                        const intent = await context.deps.capture.understand(text, trip.id, "expense");
                        if (intent?.kind === "expense" && intent.amount) await context.deps.capture.save(intent, trip.id, text);
                        else throw new Error("Add an amount, like “450 taxi”.");
                        haptic(6);
                        await refresh();
                        sheet?.element.querySelector<HTMLInputElement>('[data-form="expense"] input')?.focus();
                        return false;
                    }
                    if (form.dataset.form === "payable") {
                        const input = form.querySelector("input");
                        const text = input?.value.trim() ?? "";
                        if (!text) return false;
                        const intent = await context.deps.capture.understand(`pay ${text}`, trip.id);
                        if (intent?.kind === "expense") {
                            await context.deps.money.createPayable(trip.id, {
                                title: intent.text,
                                ...(intent.amount ? { amount: intent.amount } : {}),
                                ...(intent.when ? { dueDate: intent.when.slice(0, 10) } : {}),
                            });
                        }
                        haptic(6);
                        await refresh();
                        sheet?.element.querySelector<HTMLInputElement>('[data-form="payable"] input')?.focus();
                        return false;
                    }
                    const raw = amountOf(formValue(form, "budget"));
                    await context.deps.money.saveSettings(trip.id, {
                        currency: formValue(form, "currency").toUpperCase(),
                        ...(raw !== undefined ? { budgetAmount: raw } : {}),
                    });
                    await refresh();
                    toast("Budget saved", undefined, "good");
                }
                catch (error) {
                    if (latest) sheet?.update(body(latest, errorMessage(error)));
                }
                return false;
            },
            async onAction(action) {
                const id = action.dataset.id ?? "";
                switch (action.dataset.act) {
                    case "expense": openExpense(id as ExpenseId); break;
                    case "category": openCategory(id as ExpenseCategoryId); break;
                    case "payable": await openPayableSheet(context, trip, id as PayableId, () => refresh()); break;
                    case "pay":
                        haptic();
                        await context.deps.money.setPayablePaid(id as PayableId, true);
                        await refresh();
                        toast("Marked paid", {
                            label: "Undo",
                            run: async () => { await context.deps.money.setPayablePaid(id as PayableId, false); await refresh(); },
                        });
                        break;
                }
                return false;
            },
        });
    });
}

import { budgetBalance } from "../../domain/graph/money";
import { openBudgetSheet } from "./budget-sheet";
import { openMoneyEntrySheet } from "./money-entry-sheet";
import { totalMoney } from "../../application/money";
import { moneyTotal, moneyAmount } from "../format";
import { amountToDecimal } from "../../domain/graph/values";
import type { MoneyCatalog, MoneyExpenseEntry } from "../../application";
import type { CategoryBudgetId, ExpenseCategoryId, PayableId, Trip } from "../../domain";
import type { ScreenContext } from "../contracts";
import { errorMessage, formValue, haptic, html } from "../dom";
import { dayName, money } from "../format";
import { icon } from "../icons";
import { openSheet, toast, type SheetHandle } from "../ui";
import { openPayableSheet } from "./plan-sheets";

const amountOf = (raw: string): string | undefined => raw.trim() || undefined;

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
        const balance = catalog.settings.budgetLimit ? budgetBalance(catalog.settings.budgetLimit, summary.total) : undefined;
        const byDay = new Map<string, MoneyExpenseEntry[]>();
        for (const entry of catalog.expenses) byDay.set(entry.expense.occurredOn, [...(byDay.get(entry.expense.occurredOn) ?? []), entry]);
        const spentPercent = summary.planned && summary.actual !== undefined ? Math.max(0, Math.min(100, Math.round((summary.actual / summary.planned) * 100))) : 0;
        const unpaid = catalog.payables.filter((entry) => !entry.payable.paid);

        return html`
            <div class="money-sheet">
                <div class="money-sheet__figure">
                    <p class="figure">${summary.remaining === undefined ? moneyTotal(summary.total) : balance ? moneyAmount({ ...balance, minor: Math.abs(balance.minor) }) : money(Math.abs(summary.remaining), currency)}</p>
                    <p class="figure__label">${summary.remaining !== undefined ? (summary.remaining < 0 ? "over budget" : "left to spend") : "net spent so far"}${summary.payableCount ? ` · ${moneyTotal(summary.pending)} still to pay` : ""}</p>
                </div>
                ${summary.planned !== undefined ? html`<div class="meter ${summary.remaining !== undefined && summary.remaining < 0 ? "is-over" : ""}"><span style="width:${spentPercent}%"></span></div>
                    <p class="muted">${moneyTotal(summary.total)} of ${catalog.settings.budgetLimit ? moneyAmount(catalog.settings.budgetLimit) : money(summary.planned, currency)} · ${moneyTotal(summary.today)} today</p>` : ""}
                <form class="form form--inline" data-form="budget">
                    <label class="field"><span class="field__label">Budget</span><input name="budget" inputmode="decimal" placeholder="No budget" value="${catalog.settings.budgetLimit ? amountToDecimal(catalog.settings.budgetLimit) : summary.planned ?? ""}"></label>
                    <label class="field field--narrow"><span class="field__label">Currency</span><input name="currency" maxlength="3" value="${currency}" ${catalog.currencyLocked ? "readonly" : ""}></label>
                    <button class="btn btn--quiet" type="submit">Save</button>
                </form>
                ${catalog.currencyLocked ? html`<p class="muted small">Clear rates and actual home costs before changing the home currency.</p>` : ""}
                <p class="form__error" role="alert">${message}</p>

                <section class="money-block">
                    <h3 class="section-label">To pay</h3>
                    ${unpaid.length ? html`<ul class="ledger">${unpaid.map(({ payable, category }) => html`<li class="ledger__row" data-key="${payable.id}">
                        <button class="moment__tick" type="button" data-act="pay" data-id="${payable.id}" aria-label="Mark ${payable.title} paid"><span class="tick" aria-hidden="true">${icon("check", "icon icon--tick")}</span></button>
                        <button class="ledger__what" type="button" data-act="payable" data-id="${payable.id}">${payable.title}<small>${payable.direction === "in" ? "Incoming · " : ""}${[payable.dueDate ? `due ${dayName(payable.dueDate, today)}` : "", category?.name ?? ""].filter(Boolean).join(" · ")}</small></button>
                        <span class="ledger__amount">${payable.sum ? moneyAmount(payable.sum) : "Amount unknown"}</span>
                    </li>`)}</ul>` : ""}
                    <form class="add-thing add-thing--flush" data-form="payable" autocomplete="off">
                        <span class="add-thing__plus" aria-hidden="true">${icon("plus", "icon icon--sm")}</span>
                        <input name="line" maxlength="200" placeholder="Hotel balance 5000 by friday" aria-label="Add something to pay">
                    </form>
                </section>

                <section class="money-block">
                    <h3 class="section-label">Recorded</h3><button class="btn btn--quiet" type="button" data-act="add-money">Add money · outgoing or incoming</button>
                    <form class="add-thing add-thing--flush" data-form="expense" autocomplete="off">
                        <span class="add-thing__plus" aria-hidden="true">${icon("plus", "icon icon--sm")}</span>
                        <input name="line" maxlength="200" inputmode="text" placeholder="450 taxi" aria-label="Add spending">
                    </form>
                    ${catalog.expenses.length === 0
                        ? ""
                        : [...byDay.entries()].map(([day, entries]) => html`
                            <div class="ledger-day" data-key="day-${day}">
                                <p class="ledger-day__label">${dayName(day, today)}<span>${moneyTotal(totalMoney(entries.map((row) => row.expense), catalog.settings))}</span></p>
                                <ul class="ledger">${entries.map((entry) => html`<li class="ledger__row" data-key="${entry.expense.id}">
                                    <button class="ledger__what" type="button" data-act="expense" data-id="${entry.expense.id}">${entry.expense.note ?? entry.category?.name ?? "Expense"}<small>${entry.expense.direction === "in" ? "Incoming · " : ""}${[entry.category?.name, entry.expense.place].filter(Boolean).join(" · ")}</small></button>
                                    <span class="ledger__amount">${entry.expense.sum ? moneyAmount(entry.expense.sum) : money(entry.expense.amount, entry.expense.currency ?? currency)}</span>
                                </li>`)}</ul>
                            </div>`)}
                </section>

                <section class="money-block">
                    <h3 class="section-label">Budgets</h3>
                    ${(catalog.budgets ?? []).map((report) => html`<button class="ledger__row" type="button" data-act="budget" data-id="${report.record.id}"><span class="ledger__what">${report.category?.name ?? "All categories"}<small>${report.record.data.span ? `${report.record.data.span.first} – ${report.record.data.span.last}` : "Whole journey"}</small></span><span class="ledger__amount">${moneyAmount(report.record.data.limit)}<small>${report.remaining ? `${moneyAmount(report.remaining)} left${report.total.converted ? " · converted" : ""}` : "Rates needed"}</small></span></button>`)}
                    <button class="btn btn--quiet" type="button" data-act="add-budget">Add a budget for a day, month or category</button>
                </section>
                <details class="fold" data-keep-open>
                    <summary>Categories & budgets <span class="fold__count">${catalog.categoryManagement.length}</span></summary>
                    <ul class="ledger">${catalog.categoryManagement.map(({ category, referenceCount }) => {
                        const summaryRow = catalog.categorySummaries.find((row) => row.category.id === category.id);
                        return html`<li class="ledger__row" data-key="cat-${category.id}">
                            <button class="ledger__what" type="button" data-act="category" data-id="${category.id}">${category.name}<small>${summaryRow ? `${moneyTotal(summaryRow.total)} spent${summaryRow.budget ? ` of ${moneyAmount(summaryRow.budget.limit)}` : ""}` : referenceCount ? "" : "unused"}</small></button>
                            ${summaryRow?.remaining !== undefined ? html`<span class="ledger__amount ${summaryRow.remaining < 0 ? "is-over" : ""}">${moneyAmount(budgetBalance(summaryRow.budget!.limit, summaryRow.total)!)} left</span>` : ""}
                        </li>`;
                    })}</ul>
                    <form class="add-thing add-thing--flush" data-form="category" autocomplete="off">
                        <span class="add-thing__plus" aria-hidden="true">${icon("plus", "icon icon--sm")}</span>
                        <input name="line" maxlength="120" placeholder="Budget a category: Food 3000" aria-label="Budget a category">
                    </form>
                </details>
            </div>`;
    };

    const openCategory = (id: ExpenseCategoryId) => {
        const row = latest?.categoryManagement.find((candidate) => candidate.category.id === id);
        if (!row || !latest) return;
        const budget = latest.categorySummaries.find((candidate) => candidate.category.id === id)?.budget;
        const form = (message = "") => html`<form class="form">
            <label class="field"><span class="field__label">Name</span><input name="name" maxlength="80" required value="${row.category.name}"></label>
            <label class="field"><span class="field__label">Budget on this trip</span><input name="budget" inputmode="decimal" placeholder="None" value="${budget ? amountToDecimal(budget.limit) : ""}"></label>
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
                const eventId = await context.deps.money.deleteCategory(id);
                await refresh();
                toast(`${row.category.name} deleted`, eventId ? { label: "Undo", run: async () => { await context.deps.money.undo(eventId); await refresh(); } } : undefined);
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
                        const match = /^(.*?)[\s:–-]*([\d][\d,]*(?:\.\d{1,4})?)\s*$/.exec(text.replace(/[₹$€£¥]/g, ""));
                        const name = match?.[1]?.trim();
                        if (!name || !match?.[2]) throw new Error("A category and an amount, like “Food 3000”.");
                        await context.deps.money.saveCategoryBudget(trip.id, { categoryName: name, amount: match[2].replace(/,/g, "") });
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
                            await context.deps.capture.save({ ...intent, planned: true }, trip.id, `pay ${text}`);
                        }
                        haptic(6);
                        await refresh();
                        sheet?.element.querySelector<HTMLInputElement>('[data-form="payable"] input')?.focus();
                        return false;
                    }
                    const raw = amountOf(formValue(form, "budget"));
                    await context.deps.money.saveSettings(trip.id, {
                        currency: formValue(form, "currency").toUpperCase(), ...(latest ? { expected: latest.settings } : {}),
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
                try { switch (action.dataset.act) {
                    case "expense": await openMoneyEntrySheet(context, trip, id, () => refresh()); break;
                    case "add-money": await openMoneyEntrySheet(context, trip, undefined, () => refresh()); break;
                    case "budget": openBudgetSheet(context, trip, latest!.settings.currency, latest?.budgets?.find((row) => row.record.id === id), () => refresh()); break;
                    case "add-budget": openBudgetSheet(context, trip, latest!.settings.currency, undefined, () => refresh()); break;
                    case "category": openCategory(id as ExpenseCategoryId); break;
                    case "payable": await openPayableSheet(context, trip, id as PayableId, () => refresh()); break;
                    case "pay": {
                        if (!latest?.payables.find((row) => row.payable.id === id)?.payable.sum) { await openMoneyEntrySheet(context, trip, id, () => refresh()); break; }
                        haptic();
                        const paid = await context.deps.money.setPayablePaid(id as PayableId, true);
                        await refresh();
                        toast("Marked paid", {
                            label: "Undo",
                            run: async () => { if (paid.eventId) await context.deps.money.undo(paid.eventId); await refresh(); },
                        });
                        break;
                    }
                } } catch (error) { if (latest) sheet?.update(body(latest, errorMessage(error))); }
                return false;
            },
        });
    });
}

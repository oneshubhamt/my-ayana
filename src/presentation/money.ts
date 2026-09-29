import type { ExpenseCategoryId, ExpenseId, IanaTimeZone, TripId } from "../domain";
import type { PresentationContainer } from "./contracts";
import * as Application from "../application";
import { Format } from "./format";
import { Accessibility, Feedback, escapeHtml } from "./primitives";

export class TripScopedController {
    declare protected tripId: TripId | null;
    declare private tripDataChanged: ((container: PresentationContainer, tripId: TripId) => void | Promise<void>) | null;
    constructor() {
        this.tripId = null;
        this.tripDataChanged = null;
    }
    useTrip(tripId: TripId | null): void {
        this.tripId = tripId;
    }
    setTripDataChangedHandler(handler: ((container: PresentationContainer, tripId: TripId) => void | Promise<void>) | null): void {
        this.tripDataChanged = handler;
    }
    async notifyTripDataChanged(container: PresentationContainer, tripId: TripId | null = this.tripId): Promise<void> {
        if (!tripId || !this.tripDataChanged)
            return;
        try {
            await this.tripDataChanged(container, tripId);
        }
        catch (error: any) {
            console.error("Trip derived summary refresh failed.", error);
        }
    }
}
export class MoneyController extends TripScopedController {
    declare private readonly money: Application.MoneyService;
    declare private tripTimeZone: IanaTimeZone | null;
    constructor(money: Application.MoneyService) {
        super();
        this.money = money;
        this.tripTimeZone = null;
    }
    override useTrip(tripId: any, tripTimeZone: any = null) {
        super.useTrip(tripId);
        this.tripTimeZone = tripId ? tripTimeZone : null;
    }
    render(catalog: Application.MoneyCatalog, tripTimeZone: string = Application.Temporal.systemTimeZone()): string {
        const currency = catalog.settings.currency;
        const budget = catalog.summary.planned;
        const remaining = catalog.summary.remaining;
        const actual = catalog.summary.actual;
        const categoryOptions = catalog.categories.map((category: any) => `<option value="${escapeHtml(category.name)}"></option>`).join("");
        const pendingLabel = catalog.summary.payableCount
            ? `${catalog.summary.payableCount} pending${catalog.summary.payableAmount ? ` · ${Format.currency(catalog.summary.payableAmount, currency)}` : ""}`
            : "No pending payments";
        const anchorValue = remaining === undefined ? Format.currency(actual, currency) : this.formatSignedMoney(remaining, currency);
        const anchorLabel = remaining === undefined ? "spent so far" : remaining < 0 ? "over budget" : "remaining";
        const budgetProgress = budget && budget > 0 ? Math.min(100, Math.max(0, (actual / budget) * 100)) : 0;
        return `<div class="money-workspace money-workspace--instrument" data-money-workspace>
<section class="money-position" aria-labelledby="money-position-title">
  <div class="money-position__main">
    <p class="kicker">Financial position · ${escapeHtml(currency)}</p>
    <h2 id="money-position-title">${escapeHtml(anchorValue)}</h2>
    <p class="money-position__label">${escapeHtml(anchorLabel)}</p>
    ${budget !== undefined ? `<div class="money-position__track" aria-label="${Math.round(budgetProgress)}% of budget spent"><i style="width:${budgetProgress}%"></i></div>` : `<p class="money-position__hint">Set a trip budget when you want remaining money to become the primary signal.</p>`}
  </div>
  <div class="money-position__facts">
    <div><span>Spent</span><strong>${escapeHtml(Format.currency(actual, currency))}</strong><small>${catalog.expenses.length} ${catalog.expenses.length === 1 ? "expense" : "expenses"}</small></div>
    <div><span>Budget</span><strong>${budget === undefined ? "—" : escapeHtml(Format.currency(budget, currency))}</strong><small>${budget === undefined ? "Not set" : "Planned for trip"}</small></div>
    <div><span>Today</span><strong>${escapeHtml(Format.currency(catalog.summary.spentToday, currency))}</strong><small>${escapeHtml(pendingLabel)}</small></div>
  </div>
</section>

<section class="money-ledger" aria-labelledby="money-ledger-title">
  <div class="money-ledger__head">
    <div><p class="kicker">Ledger</p><h3 id="money-ledger-title">Spending</h3></div>
    <span>${catalog.expenses.length ? "Newest first" : "No entries yet"}</span>
  </div>
  <div class="money-ledger__body">
    <aside class="money-capture" aria-label="Record an expense">
      <p class="money-capture__number">01</p>
      <div><span class="money-capture__eyebrow">Quick entry</span><h4>Record spend</h4><p>Amount first. Everything else can wait.</p></div>
      <form class="money-expense-capture" data-money-expense-form novalidate>
        <label class="form-field money-expense-amount"><span>Amount</span><input class="tc-field" type="number" name="amount" min="0.01" step="0.01" inputmode="decimal" required placeholder="0.00" /></label>
        <label class="form-field"><span>Category</span><input class="tc-field" type="text" name="categoryName" maxlength="80" list="money-category-list" placeholder="Optional" /></label>
        <button class="tc-button tc-button--primary" type="submit">Add expense</button>
        <details class="money-expense-more"><summary>More details</summary><div class="money-expense-more__grid">
          <label class="form-field"><span>Date</span><input class="tc-field" type="date" name="occurredOn" value="${escapeHtml(Application.Temporal.dateInTimeZone(new Date(), tripTimeZone))}" /></label>
          <label class="form-field"><span>Place</span><input class="tc-field" type="text" name="place" maxlength="180" /></label>
          <label class="form-field"><span>Payment method</span><input class="tc-field" type="text" name="paymentMethod" maxlength="100" placeholder="Optional" /></label>
          <label class="form-field money-expense-note"><span>Note</span><textarea class="tc-field" name="note" rows="2" maxlength="1200"></textarea></label>
        </div></details>
        <p class="form-message money-form-message" data-money-expense-message role="status" aria-live="polite"></p>
      </form>
      <datalist id="money-category-list">${categoryOptions}</datalist>
    </aside>
    <div class="money-ledger__entries">
      ${catalog.expenses.length ? `<div class="money-expense-list">${catalog.expenses.map((entry: any) => this.renderExpense(entry, currency)).join("")}</div>` : `<div class="money-empty tc-empty-state"><p class="empty-state__label">The ledger is clear</p><p>Add an expense when you spend.</p></div>`}
    </div>
  </div>
</section>

<section class="money-controls" aria-label="Financial planning and controls">
  <div class="money-controls__heading"><p class="kicker">Planning layer</p><h3>Budget, obligations & allocation</h3><p>Budget and obligations stay here, away from everyday expense capture.</p></div>

  <details class="money-drawer" ${budget === undefined ? "open" : ""}>
    <summary><span><b>Budget</b><small>${budget === undefined ? "Not set" : escapeHtml(Format.currency(budget, currency))}</small></span><span>Trip ceiling</span></summary>
    <div class="money-drawer__content">
      <form class="money-budget-form" data-money-settings-form novalidate>
        <label class="form-field"><span>Budget</span><input class="tc-field" type="number" name="budgetAmount" min="0" step="0.01" inputmode="decimal" value="${budget === undefined ? "" : escapeHtml(String(budget))}" placeholder="Optional" /></label>
        <label class="form-field money-currency-field"><span>Currency</span><input class="tc-field" type="text" name="currency" minlength="3" maxlength="3" value="${escapeHtml(currency)}" autocomplete="off" required ${catalog.currencyLocked ? 'readonly aria-readonly="true"' : ''} /><small>${catalog.currencyLocked ? "Locked while this trip has budget, expenses, category budgets or planned payments. Clear those Money records first to change currency." : "Three-letter currency using two decimal places, such as INR, USD or EUR."}</small></label>
        <button class="tc-button" type="submit">Save budget</button>
        <p class="form-message" data-money-settings-message role="status" aria-live="polite"></p>
      </form>
    </div>
  </details>

  <details class="money-drawer">
    <summary><span><b>Planned payments</b><small>${escapeHtml(pendingLabel)}</small></span><span>Future obligations</span></summary>
    <div class="money-drawer__content money-payables">
      <form class="money-payable-form" data-money-payable-form novalidate>
        <label class="form-field"><span>What?</span><input class="tc-field" type="text" name="title" maxlength="180" required placeholder="e.g. Hotel balance" /></label>
        <label class="form-field"><span>Amount</span><input class="tc-field" type="number" name="amount" min="0.01" step="0.01" inputmode="decimal" placeholder="Optional" /></label>
        <label class="form-field"><span>Category</span><input class="tc-field" type="text" name="categoryName" maxlength="80" list="money-category-list" placeholder="Optional" /></label>
        <button class="tc-button" type="submit">Add</button>
        <details class="money-expense-more"><summary>More details</summary><div class="money-expense-more__grid"><label class="form-field"><span>Due date</span><input class="tc-field" type="date" name="dueDate" /></label><label class="form-field money-expense-note"><span>Notes</span><textarea class="tc-field" name="notes" rows="2" maxlength="1200"></textarea></label></div></details>
        <p class="form-message" data-money-payable-message role="status" aria-live="polite"></p>
      </form>
      ${catalog.payables.length ? `<div class="money-expense-list">${catalog.payables.map((entry: any) => this.renderPayable(entry, currency)).join("")}</div>` : `<div class="money-empty tc-empty-state"><p class="empty-state__label">No pending payments</p><p>Add only obligations that still need to be settled.</p></div>`}
    </div>
  </details>

  <details class="money-drawer">
    <summary><span><b>Category budgets</b><small>${catalog.categorySummaries.length ? `${catalog.categorySummaries.length} active` : "No allocations"}</small></span><span>Allocation</span></summary>
    <div class="money-drawer__content money-categories">
      <form class="money-category-form" data-money-category-form novalidate>
        <label class="form-field"><span>Category</span><input class="tc-field" type="text" name="categoryName" maxlength="80" list="money-category-list" required placeholder="e.g. Food" /></label>
        <label class="form-field"><span>Planned</span><input class="tc-field" type="number" name="amount" min="0.01" step="0.01" inputmode="decimal" required placeholder="0.00" /></label>
        <button class="tc-button" type="submit">Set</button>
        <p class="form-message" data-money-category-message role="status" aria-live="polite"></p>
      </form>
      ${this.renderCategoryComparison(catalog, currency)}
    </div>
  </details>

  <details class="money-drawer">
    <summary><span><b>Categories</b><small>${catalog.categoryManagement.length ? `${catalog.categoryManagement.length} saved` : "None yet"}</small></span><span>Names & lifecycle</span></summary>
    <div class="money-drawer__content money-categories">
      <p class="itinerary-more__hint">Categories are shared across trips. Renaming changes the label everywhere; deletion is available only when nothing references the category.</p>
      ${catalog.categoryManagement.length ? `<div class="more-entity-list">${catalog.categoryManagement.map((entry: any) => this.renderCategoryManager(entry)).join("")}</div>` : `<div class="money-empty tc-empty-state"><p class="empty-state__label">No categories yet</p><p>Categories are created when first used and removed automatically when their final reference disappears.</p></div>`}
      <p class="form-message" data-money-category-manager-message role="status" aria-live="polite"></p>
    </div>
  </details>
</section>
${this.renderExpenseDialog(catalog)}
      </div>`;
    }
    handleClick(container: HTMLElement, target: Element): boolean {
        const edit = target.closest<HTMLElement>("[data-money-expense-edit]");
        if (edit?.dataset.moneyExpenseEdit) {
            void this.openExpenseEditor(container, edit.dataset.moneyExpenseEdit);
            return true;
        }
        const remove = target.closest<HTMLElement>("[data-money-expense-delete]");
        if (remove?.dataset.moneyExpenseDelete) {
            void this.deleteExpense(container, remove.dataset.moneyExpenseDelete);
            return true;
        }
        const deleteBudget = target.closest<HTMLElement>("[data-money-category-budget-delete]");
        if (deleteBudget?.dataset.moneyCategoryBudgetDelete) {
            void this.deleteCategoryBudget(container, deleteBudget.dataset.moneyCategoryBudgetDelete);
            return true;
        }
        const payablePaid = target.closest<HTMLElement>("[data-money-payable-paid]");
        if (payablePaid?.dataset.moneyPayablePaid) {
            void this.markPayablePaid(container, payablePaid.dataset.moneyPayablePaid, false, payablePaid);
            return true;
        }
        const payablePaidExpense = target.closest<HTMLElement>("[data-money-payable-paid-expense]");
        if (payablePaidExpense?.dataset.moneyPayablePaidExpense) {
            void this.markPayablePaid(container, payablePaidExpense.dataset.moneyPayablePaidExpense, true, payablePaidExpense);
            return true;
        }
        const payableDelete = target.closest<HTMLElement>("[data-money-payable-delete]");
        if (payableDelete?.dataset.moneyPayableDelete) {
            void this.deletePayable(container, payableDelete.dataset.moneyPayableDelete);
            return true;
        }
        const categoryDelete = target.closest<HTMLElement>("[data-money-category-delete]");
        if (categoryDelete?.dataset.moneyCategoryDelete) {
            void this.deleteCategory(container, categoryDelete.dataset.moneyCategoryDelete);
            return true;
        }
        const close = target.closest<HTMLElement>("[data-money-expense-dialog-close]");
        if (close) {
            container.querySelector<HTMLDialogElement>("[data-money-expense-dialog]")?.close();
            return true;
        }
        return false;
    }
    handleSubmit(container: HTMLElement, form: HTMLFormElement): boolean {
        if (form.matches("[data-money-expense-form]")) {
            void this.createExpense(container, form);
            return true;
        }
        if (form.matches("[data-money-settings-form]")) {
            void this.saveSettings(container, form);
            return true;
        }
        if (form.matches("[data-money-category-form]")) {
            void this.saveCategoryBudget(container, form);
            return true;
        }
        if (form.matches("[data-money-category-rename-form]")) {
            void this.renameCategory(container, form);
            return true;
        }
        if (form.matches("[data-money-payable-form]")) {
            void this.createPayable(container, form);
            return true;
        }
        if (form.matches("[data-money-expense-edit-form]")) {
            void this.updateExpense(container, form);
            return true;
        }
        return false;
    }
    private renderCategoryManager(entry: any) {
        const usage = [entry.expenseCount ? `${entry.expenseCount} expense${entry.expenseCount === 1 ? "" : "s"}` : "", entry.budgetCount ? `${entry.budgetCount} budget${entry.budgetCount === 1 ? "" : "s"}` : "", entry.payableCount ? `${entry.payableCount} payment${entry.payableCount === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · ") || "Unused";
        return `<form class="more-entity-row" data-money-category-rename-form novalidate><input type="hidden" name="categoryId" value="${escapeHtml(entry.category.id)}" /><label class="form-field"><span>Category name</span><input class="tc-field" name="categoryName" maxlength="80" value="${escapeHtml(entry.category.name)}" required /></label><span>${escapeHtml(usage)}</span><div class="more-entity-actions"><button class="tc-button tc-button--quiet" type="submit">Rename</button><button class="tc-button tc-button--quiet" type="button" data-money-category-delete="${escapeHtml(entry.category.id)}" ${entry.referenceCount ? `disabled aria-disabled="true" title="Remove or reassign ${entry.referenceCount} reference${entry.referenceCount === 1 ? "" : "s"} first"` : ""}>Delete</button></div></form>`;
    }
    private async renameCategory(container: any, form: any) {
        const id = form.elements.namedItem("categoryId");
        const name = form.elements.namedItem("categoryName");
        if (!(id instanceof HTMLInputElement) || !(name instanceof HTMLInputElement)) return;
        try {
            await this.money.renameCategory(id.value as ExpenseCategoryId, name.value);
            await this.refresh(container);
            Accessibility.announce("Expense category renamed.");
        }
        catch (error: any) {
            const message = container.querySelector("[data-money-category-manager-message]");
            if (message) { message.textContent = this.errorMessage(error); message.classList.add("is-error"); }
        }
    }
    private async deleteCategory(container: any, id: any) {
        try {
            await this.money.deleteCategory(id);
            await this.refresh(container);
            Accessibility.announce("Expense category deleted.");
        }
        catch (error: any) {
            const message = container.querySelector("[data-money-category-manager-message]");
            if (message) { message.textContent = this.errorMessage(error); message.classList.add("is-error"); }
        }
    }
    private renderExpense(entry: any, currency: any) {
        const expense = entry.expense;
        const meta = [entry.category?.name ?? "Uncategorised", Format.date(expense.occurredOn, false), expense.place, expense.paymentMethod].filter(Boolean).join(" · ");
        return `<article class="money-expense-row tc-list-row" data-object-kind="expense" data-expense-id="${escapeHtml(expense.id)}"><div class="money-expense-row__main"><strong>${escapeHtml(Format.currency(expense.amount, currency))}</strong><span>${escapeHtml(meta)}</span>${expense.note ? `<p>${escapeHtml(expense.note)}</p>` : ""}</div><div class="money-expense-row__actions"><button class="tc-button tc-button--quiet" type="button" data-money-expense-edit="${escapeHtml(expense.id)}">Edit</button><button class="tc-button tc-button--quiet" type="button" data-money-expense-delete="${escapeHtml(expense.id)}">Delete</button></div></article>`;
    }
    private renderPayable(entry: any, currency: any) {
        const payable = entry.payable;
        const meta = [entry.category?.name, payable.amount !== undefined ? Format.currency(payable.amount, currency) : undefined, payable.dueDate ? `Due ${Format.date(payable.dueDate, false)}` : undefined, payable.expenseId ? "Expense linked" : undefined].filter(Boolean).join(" · ");
        return `<article class="money-expense-row${payable.paid ? " is-paid" : ""}" data-object-kind="payable" data-payable-state="${payable.paid ? "paid" : "pending"}" data-payable-id="${escapeHtml(payable.id)}"><div class="money-expense-row__main"><strong>${escapeHtml(payable.title)}</strong>${meta ? `<span>${escapeHtml(meta)}</span>` : ""}${payable.notes ? `<p>${escapeHtml(payable.notes)}</p>` : ""}</div><div class="money-expense-row__actions">${payable.paid ? `<span class="tc-chip tc-chip--accent">Paid</span>` : `<button class="tc-button tc-button--quiet" type="button" data-money-payable-paid="${escapeHtml(payable.id)}">Mark paid</button>${payable.amount !== undefined ? `<button class="tc-button tc-button--quiet" type="button" data-money-payable-paid-expense="${escapeHtml(payable.id)}">Paid + expense</button>` : ""}`}<button class="tc-button tc-button--quiet" type="button" data-money-payable-delete="${escapeHtml(payable.id)}">Delete</button></div></article>`;
    }
    private renderCategoryComparison(catalog: any, currency: any) {
        if (!catalog.categorySummaries.length && catalog.uncategorizedActual === 0)
            return `<div class="money-category-empty"><p>No category activity yet.</p></div>`;
        const rows = catalog.categorySummaries.map((entry: any) => `<div class="money-category-row"><div><strong>${escapeHtml(entry.category.name)}</strong><small>${entry.budget ? "Category budget" : "Actual only"}</small></div><span>${entry.budget ? escapeHtml(Format.currency(entry.budget.amount, currency)) : "—"}</span><span>${escapeHtml(Format.currency(entry.actual, currency))}</span><span class="${entry.remaining !== undefined && entry.remaining < 0 ? "is-negative" : ""}">${entry.remaining === undefined ? "—" : escapeHtml(this.formatSignedMoney(entry.remaining, currency))}</span>${entry.budget ? `<button class="money-category-remove" type="button" data-money-category-budget-delete="${escapeHtml(entry.budget.id)}" aria-label="Remove ${escapeHtml(entry.category.name)} budget">×</button>` : `<span></span>`}</div>`).join("");
        const uncategorized = catalog.uncategorizedActual > 0 ? `<div class="money-category-row"><div><strong>Uncategorised</strong><small>Actual only</small></div><span>—</span><span>${escapeHtml(Format.currency(catalog.uncategorizedActual, currency))}</span><span>—</span><span></span></div>` : "";
        return `<div class="money-category-table"><div class="money-category-head"><span>Category</span><span>Planned</span><span>Actual</span><span>Remaining</span><span></span></div>${rows}${uncategorized}</div>`;
    }
    private renderExpenseDialog(catalog: any) {
        const categoryOptions = catalog.categories.map((category: any) => `<option value="${escapeHtml(category.name)}"></option>`).join("");
        return `<dialog class="money-dialog tc-dialog" data-money-expense-dialog aria-labelledby="money-expense-edit-title"><form class="money-dialog__body" data-money-expense-edit-form novalidate><input type="hidden" name="expenseId" /><header class="trip-dialog__header"><div><p class="kicker">Expense</p><h2 id="money-expense-edit-title">Edit expense</h2></div><button class="dialog-close" type="button" data-money-expense-dialog-close aria-label="Close">×</button></header><div class="money-dialog__fields"><div class="money-dialog__grid"><label class="form-field"><span>Amount</span><input class="tc-field" type="number" name="amount" min="0.01" step="0.01" required /></label><label class="form-field"><span>Category</span><input class="tc-field" type="text" name="categoryName" maxlength="80" list="money-edit-category-list" /></label><label class="form-field"><span>Date</span><input class="tc-field" type="date" name="occurredOn" required /></label><label class="form-field"><span>Place</span><input class="tc-field" type="text" name="place" maxlength="180" /></label><label class="form-field"><span>Payment method</span><input class="tc-field" type="text" name="paymentMethod" maxlength="100" /></label></div><label class="form-field"><span>Note</span><textarea class="tc-field" name="note" rows="3" maxlength="1200"></textarea></label><p class="form-message" data-money-edit-message role="status" aria-live="polite"></p></div><datalist id="money-edit-category-list">${categoryOptions}</datalist><footer class="trip-dialog__footer"><button class="tc-button" type="button" data-money-expense-dialog-close>Cancel</button><button class="tc-button tc-button--primary" type="submit">Save changes</button></footer></form></dialog>`;
    }
    private async createExpense(container: any, form: any) {
        if (!this.tripId)
            return;
        const button = form.querySelector("button[type='submit']");
        if (button)
            button.disabled = true;
        this.setFormMessage(form, "", false);
        try {
            const created = await this.money.createExpense(this.tripId, this.expenseInput(form));
            await this.refresh(container, { selector: `[data-expense-id="${created.id}"]`, kind: "enter" });
            Accessibility.announce("Expense added.");
            const next = container.querySelector("[data-money-expense-form]");
            if (next)
                this.setFormMessage(next, "Expense added.", false);
            next?.querySelector("input[name='amount']")?.focus();
        }
        catch (error: any) {
            this.setFormMessage(form, this.errorMessage(error), true);
            if (button)
                button.disabled = false;
        }
    }
    private async createPayable(container: any, form: any) {
        if (!this.tripId)
            return;
        const title = form.elements.namedItem("title");
        const amount = form.elements.namedItem("amount");
        const category = form.elements.namedItem("categoryName");
        const due = form.elements.namedItem("dueDate");
        const notes = form.elements.namedItem("notes");
        if (!(title instanceof HTMLInputElement))
            return;
        try {
            await this.money.createPayable(this.tripId, {
                title: title.value,
                ...(amount instanceof HTMLInputElement && amount.value ? { amount: Number(amount.value) } : {}),
                ...(category instanceof HTMLInputElement && category.value.trim() ? { categoryName: category.value } : {}),
                ...(due instanceof HTMLInputElement && due.value ? { dueDate: due.value } : {}),
                ...(notes instanceof HTMLTextAreaElement && notes.value.trim() ? { notes: notes.value } : {})
            });
            await this.refresh(container);
        }
        catch (error: any) {
            this.setFormMessage(form, this.errorMessage(error), true);
        }
    }
    private async markPayablePaid(container: any, id: any, createExpense: any, button: any) {
        if (button.disabled)
            return;
        button.disabled = true;
        try {
            await this.money.setPayablePaid(id, true, createExpense);
            await this.refresh(container, { selector: `[data-payable-id="${id}"]`, kind: "state" });
            Accessibility.announce(createExpense ? "Payment marked paid and expense recorded." : "Payment marked paid.");
        }
        catch (error: any) {
            console.error("Payment update failed.", error);
            button.disabled = false;
        }
    }
    private async deletePayable(container: any, id: any) {
        if (!window.confirm("Delete this planned payment? Any linked expense will remain."))
            return;
        try {
            await this.money.deletePayable(id);
            await this.refresh(container);
            Accessibility.announce("Planned payment deleted.");
        }
        catch (error: any) {
            console.error("Payment deletion failed.", error);
        }
    }
    private async saveSettings(container: any, form: any) {
        if (!this.tripId)
            return;
        const budget = form.elements.namedItem("budgetAmount");
        const currency = form.elements.namedItem("currency");
        if (!(budget instanceof HTMLInputElement) || !(currency instanceof HTMLInputElement))
            return;
        try {
            await this.money.saveSettings(this.tripId, { ...(budget.value.trim() ? { budgetAmount: Number(budget.value) } : {}), currency: currency.value });
            await this.refresh(container);
            const next = container.querySelector("[data-money-settings-form]");
            if (next)
                this.setFormMessage(next, "Budget saved.", false);
        }
        catch (error: any) {
            this.setFormMessage(form, this.errorMessage(error), true);
        }
    }
    private async saveCategoryBudget(container: any, form: any) {
        if (!this.tripId)
            return;
        const category = form.elements.namedItem("categoryName");
        const amount = form.elements.namedItem("amount");
        if (!(category instanceof HTMLInputElement) || !(amount instanceof HTMLInputElement))
            return;
        try {
            await this.money.saveCategoryBudget(this.tripId, { categoryName: category.value, amount: Number(amount.value) });
            await this.refresh(container);
            const next = container.querySelector("[data-money-category-form]");
            if (next)
                this.setFormMessage(next, "Category budget saved.", false);
        }
        catch (error: any) {
            this.setFormMessage(form, this.errorMessage(error), true);
        }
    }
    private async openExpenseEditor(container: any, id: any) {
        const [expense, category] = await Promise.all([this.money.expense(id), this.money.categoryForExpense(id)]);
        const dialog = container.querySelector("[data-money-expense-dialog]");
        const form = dialog?.querySelector("[data-money-expense-edit-form]");
        if (!expense || !dialog || !form)
            return;
        this.setInput(form, "expenseId", expense.id);
        this.setInput(form, "amount", String(expense.amount));
        this.setInput(form, "categoryName", category?.name ?? "");
        this.setInput(form, "occurredOn", expense.occurredOn);
        this.setInput(form, "place", expense.place ?? "");
        this.setInput(form, "paymentMethod", expense.paymentMethod ?? "");
        const note = form.elements.namedItem("note");
        if (note instanceof HTMLTextAreaElement)
            note.value = expense.note ?? "";
        this.setFormMessage(form, "", false);
        Accessibility.openDialog(dialog);
    }
    private async updateExpense(container: any, form: any) {
        const id = form.elements.namedItem("expenseId");
        if (!(id instanceof HTMLInputElement))
            return;
        try {
            await this.money.updateExpense(id.value as ExpenseId, this.expenseInput(form));
            form.closest("dialog")?.close();
            await this.refresh(container, { selector: `[data-expense-id="${id.value}"]`, kind: "state" });
            Accessibility.announce("Expense updated.");
        }
        catch (error: any) {
            this.setFormMessage(form, this.errorMessage(error), true);
        }
    }
    private async deleteExpense(container: any, id: any) {
        if (!window.confirm("Delete this expense?"))
            return;
        const row = container.querySelector(`[data-expense-id="${id}"]`);
        await Feedback.leave(row);
        try {
            await this.money.deleteExpense(id);
            await this.refresh(container);
            Accessibility.announce("Expense deleted.");
        }
        catch (error: any) {
            row?.classList.remove("is-leaving");
            throw error;
        }
    }
    private async deleteCategoryBudget(container: any, id: any) {
        if (!window.confirm("Remove this category budget? Expenses in the category will remain."))
            return;
        await this.money.deleteCategoryBudget(id);
        await this.refresh(container);
        Accessibility.announce("Category budget removed.");
    }
    private expenseInput(form: any) {
        const amount = form.elements.namedItem("amount");
        const category = form.elements.namedItem("categoryName");
        const date = form.elements.namedItem("occurredOn");
        const place = form.elements.namedItem("place");
        const note = form.elements.namedItem("note");
        const payment = form.elements.namedItem("paymentMethod");
        return {
            amount: amount instanceof HTMLInputElement ? Number(amount.value) : Number.NaN,
            ...(category instanceof HTMLInputElement && category.value.trim() ? { categoryName: category.value } : {}),
            ...(date instanceof HTMLInputElement && date.value ? { occurredOn: date.value } : {}),
            ...(place instanceof HTMLInputElement && place.value.trim() ? { place: place.value } : {}),
            ...(note instanceof HTMLTextAreaElement && note.value.trim() ? { note: note.value } : {}),
            ...(payment instanceof HTMLInputElement && payment.value.trim() ? { paymentMethod: payment.value } : {})
        };
    }
    private async refresh(container: any, feedback: any = undefined) {
        if (!this.tripId)
            return;
        const host = container.querySelector("[data-money-workspace]");
        if (!host)
            return;
        const catalog = await this.money.catalog(this.tripId);
        const wrapper = document.createElement("div");
        wrapper.innerHTML = this.render(catalog, this.tripTimeZone ?? Application.Temporal.systemTimeZone());
        const next = wrapper.firstElementChild;
        if (next) {
            host.replaceWith(next);
            Feedback.reveal(next, feedback);
        }
        await this.notifyTripDataChanged(container);
    }
    private setInput(form: any, name: any, value: any) {
        const input = form.elements.namedItem(name);
        if (input instanceof HTMLInputElement)
            input.value = value;
    }
    private setFormMessage(form: any, text: any, error: any = false) {
        const message = form.querySelector(".form-message");
        if (!message)
            return;
        message.textContent = text;
        message.classList.toggle("is-error", error);
    }
    private errorMessage(error: any) { return error instanceof Error ? error.message : "That money action could not be completed."; }
    private formatSignedMoney(amount: any, currency: any) {
        return amount < 0 ? `−${Format.currency(Math.abs(amount), currency)}` : Format.currency(amount, currency);
    }
}

import { DATA_LIMITS } from "../../data";
import type {
  AppSettingsRepository,
  CategoryBudgetRepository,
  ExpenseCategoryRepository,
  ExpenseRepository,
  ItineraryRepository,
  PayableRepository,
  TripMoneySettingsRepository,
  TripRepository,
} from "../../data";
import type {
  CategoryBudget,
  CategoryBudgetId,
  CurrencyCode,
  Expense,
  ExpenseCategory,
  ExpenseCategoryId,
  ExpenseId,
  ISODate,
  Payable,
  PayableId,
  TripId,
  TripMoneySettings,
} from "../../domain";
import { Dates, Records, Reusable, Temporal, Text, normalizeCurrencyCode, normalizeTwoDecimalCurrencyCode } from "../foundation";
import { TripSelectors } from "../selectors";
import type { CategoryBudgetInput, ExpenseInput, MoneyCatalog, MoneySettingsInput, PayableInput } from "./models";

export class MoneyValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "MoneyValidationError";
    }
}

interface Prepared<T> {
    readonly record: T;
    readonly created: boolean;
}

interface NormalizedExpense {
    readonly amount: number;
    readonly occurredOn: ISODate;
    readonly categoryName: string | undefined;
    readonly place: string | undefined;
    readonly note: string | undefined;
    readonly paymentMethod: string | undefined;
}

interface NormalizedPayable {
    readonly title: string;
    readonly amount: number | undefined;
    readonly categoryName: string | undefined;
    readonly dueDate: ISODate | undefined;
    readonly notes: string | undefined;
}

export class MoneyService {
    constructor(
        private readonly settingsRepository: TripMoneySettingsRepository,
        private readonly categoryRepository: ExpenseCategoryRepository,
        private readonly categoryBudgetRepository: CategoryBudgetRepository,
        private readonly expenseRepository: ExpenseRepository,
        private readonly payableRepository: PayableRepository,
        private readonly appSettingsRepository: AppSettingsRepository,
        private readonly itineraryRepository: ItineraryRepository,
        private readonly tripRepository: TripRepository,
    ) {}
    async catalog(tripId: TripId, now: Date = new Date()): Promise<MoneyCatalog> {
        const [moneySettings, expenseCategories, categoryBudgets, expenses, payables, defaultCurrency, trip] = await Promise.all([
            this.settingsRepository.get(tripId),
            this.categoryRepository.list(),
            this.categoryBudgetRepository.listForTrip(tripId),
            this.expenseRepository.listForTrip(tripId),
            this.payableRepository.listForTrip(tripId),
            this.appSettingsRepository.getDefaultCurrency(),
            this.tripRepository.get(tripId),
        ]);
        return TripSelectors.selectMoneySummary({
            tripId, moneySettings, expenseCategories, categoryBudgets, expenses, payables, defaultCurrency,
        }, now, trip?.timeZone ?? Temporal.systemTimeZone());
    }
    async saveSettings(tripId: TripId, input: MoneySettingsInput): Promise<TripMoneySettings> {
        const [existing, categoryBudgets, expenses, payables] = await Promise.all([
            this.settingsRepository.get(tripId),
            this.categoryBudgetRepository.listForTrip(tripId),
            this.expenseRepository.listForTrip(tripId),
            this.payableRepository.listForTrip(tripId),
        ]);
        const hasMoneyData = existing?.budgetAmount !== undefined || categoryBudgets.length > 0 || expenses.length > 0 || payables.length > 0;
        const existingCurrency = existing ? normalizeCurrencyCode(existing.currency) : null;
        const legacyCurrency = existingCurrency && !normalizeTwoDecimalCurrencyCode(existingCurrency) ? existingCurrency : null;
        let currency: CurrencyCode;
        if (legacyCurrency && hasMoneyData) {
            if (normalizeCurrencyCode(input.currency) !== legacyCurrency)
                throw new MoneyValidationError(`Trip currency is locked to legacy ${legacyCurrency} while Money records exist. Clear those records first, then choose a supported two-decimal currency.`);
            if (input.budgetAmount !== undefined && input.budgetAmount !== existing?.budgetAmount)
                throw new MoneyValidationError(`Historical ${legacyCurrency} Money is read-only. Clear the existing trip budget before changing monetary values.`);
            currency = legacyCurrency;
        }
        else {
            currency = this.validateCurrency(input.currency);
            if (hasMoneyData) {
                const canonicalCurrency = existing?.currency ?? this.validateCurrency(await this.appSettingsRepository.getDefaultCurrency());
                if (currency !== canonicalCurrency)
                    throw new MoneyValidationError(`Trip currency is locked to ${canonicalCurrency} while Money records exist. Clear the trip budget, category budgets, expenses and planned payments before changing it.`);
            }
        }
        const timestamp = Records.now();
        const next = Records.patch<TripMoneySettings>(
            { tripId, currency, createdAt: existing?.createdAt ?? timestamp, updatedAt: timestamp },
            { budgetAmount: input.budgetAmount === undefined ? undefined : this.validateNonNegativeAmount(input.budgetAmount, "Trip budget") },
        );
        await this.settingsRepository.save(next);
        return next;
    }
    async saveCategoryBudget(tripId: TripId, input: CategoryBudgetInput): Promise<CategoryBudget> {
        const categoryName = this.validateCategoryName(input.categoryName);
        const amount = this.validatePositiveAmount(input.amount, "Category budget");
        const [categoryState, settingsState, budgets] = await Promise.all([
            this.prepareCategory(categoryName),
            this.ensureCanonicalSettingsForWrite(tripId),
            this.categoryBudgetRepository.listForTrip(tripId),
        ]);
        const category = categoryState.record;
        const existing = budgets.find((budget) => budget.categoryId === category.id);
        const timestamp = Records.now();
        const budget: CategoryBudget = existing
            ? { ...existing, amount, updatedAt: timestamp }
            : { id: Records.createId<CategoryBudgetId>("category-budget"), tripId, categoryId: category.id, amount, createdAt: timestamp, updatedAt: timestamp };
        await this.settingsRepository.saveCategoryBudget(this.createdOnly(settingsState), this.createdOnly(categoryState), budget);
        return budget;
    }
    async deleteCategoryBudget(id: CategoryBudgetId): Promise<void> {
        const budget = await this.categoryBudgetRepository.get(id);
        if (!budget) return;
        await this.categoryBudgetRepository.delete(id);
        await this.cleanupCategoryIfUnused(budget.categoryId);
    }
    async createExpense(tripId: TripId, input: ExpenseInput): Promise<Expense> {
        const trip = await Records.require(this.tripRepository.get(tripId), "Trip not found.");
        const { categoryName, amount, occurredOn, ...details } = this.normalizeExpense(input, Temporal.dateInTimeZone(new Date(), trip.timeZone ?? Temporal.systemTimeZone()));
        const [categoryState, settingsState] = await Promise.all([
            categoryName ? this.prepareCategory(categoryName) : Promise.resolve(undefined),
            this.ensureCanonicalSettingsForWrite(tripId),
        ]);
        const timestamp = Records.now();
        const expense = Records.patch<Expense>(
            { id: Records.createId<ExpenseId>("expense"), tripId, amount, occurredOn, createdAt: timestamp, updatedAt: timestamp },
            { categoryId: categoryState?.record.id, ...details },
        );
        await this.settingsRepository.saveExpense(this.createdOnly(settingsState), this.createdOnly(categoryState), expense);
        return expense;
    }
    async updateExpense(id: ExpenseId, input: ExpenseInput): Promise<Expense> {
        const existing = await Records.require(this.expenseRepository.get(id), "Expense not found.");
        const { categoryName, ...fields } = this.normalizeExpense(input, existing.occurredOn);
        const [categoryState, settingsState] = await Promise.all([
            categoryName ? this.prepareCategory(categoryName) : Promise.resolve(undefined),
            this.ensureCanonicalSettingsForWrite(existing.tripId),
        ]);
        const expense = Records.patch(existing, { ...fields, categoryId: categoryState?.record.id, updatedAt: Records.now() });
        await this.settingsRepository.saveExpense(this.createdOnly(settingsState), this.createdOnly(categoryState), expense);
        if (existing.categoryId && existing.categoryId !== expense.categoryId)
            await this.cleanupCategoryIfUnused(existing.categoryId);
        return expense;
    }
    expense(id: ExpenseId): Promise<Expense | undefined> {
        return this.expenseRepository.get(id);
    }
    async deleteExpense(id: ExpenseId): Promise<void> {
        const expense = await this.expenseRepository.get(id);
        if (!expense)
            return;
        const timestamp = Records.now();
        const [events, payables] = await Promise.all([
            this.itineraryRepository.listForTrip(expense.tripId),
            this.payableRepository.listForTrip(expense.tripId),
        ]);
        const changedEvents = events
            .filter((event) => (event.expenseIds ?? []).includes(id))
            .map((event) => Records.patch(event, { expenseIds: (event.expenseIds ?? []).filter((expenseId) => expenseId !== id), updatedAt: timestamp }));
        const changedPayables = payables
            .filter((payable) => payable.expenseId === id)
            .map((payable) => Records.patch(payable, { expenseId: undefined, updatedAt: timestamp }));
        await this.expenseRepository.deleteWithReferenceUpdates(id, changedEvents, changedPayables);
        if (expense.categoryId)
            await this.cleanupCategoryIfUnused(expense.categoryId);
    }
    async categoryForExpense(id: ExpenseId): Promise<ExpenseCategory | undefined> {
        const expense = await this.expenseRepository.get(id);
        return expense?.categoryId ? this.categoryRepository.get(expense.categoryId) : undefined;
    }
    async createPayable(tripId: TripId, input: PayableInput): Promise<Payable> {
        const { categoryName, title, ...details } = this.normalizePayable(input);
        const [categoryState, settingsState] = await Promise.all([
            categoryName ? this.prepareCategory(categoryName) : Promise.resolve(undefined),
            this.ensureCanonicalSettingsForWrite(tripId),
        ]);
        const timestamp = Records.now();
        const payable = Records.patch<Payable>(
            { id: Records.createId<PayableId>("payable"), tripId, title, paid: false, createdAt: timestamp, updatedAt: timestamp },
            { categoryId: categoryState?.record.id, ...details },
        );
        await this.settingsRepository.savePayable(this.createdOnly(settingsState), this.createdOnly(categoryState), payable);
        return payable;
    }
    /** Changes a payment still to make (or already made): what, how much, when, its category and notes. */
    async updatePayable(id: PayableId, input: PayableInput): Promise<Payable> {
        const existing = await Records.require(this.payableRepository.get(id), "Payment not found.");
        const { categoryName, title, ...details } = this.normalizePayable(input);
        const categoryState = categoryName ? await this.prepareCategory(categoryName) : undefined;
        const next = Records.patch(existing, {
            title,
            amount: details.amount,
            dueDate: details.dueDate,
            notes: details.notes,
            categoryId: categoryState?.record.id,
            updatedAt: Records.now(),
        });
        await this.settingsRepository.savePayable(undefined, this.createdOnly(categoryState), next);
        if (existing.categoryId && existing.categoryId !== next.categoryId) await this.cleanupCategoryIfUnused(existing.categoryId);
        return next;
    }
    async deletePayable(id: PayableId): Promise<void> {
        const payable = await this.payableRepository.get(id);
        if (!payable) return;
        await this.payableRepository.delete(id);
        if (payable.categoryId)
            await this.cleanupCategoryIfUnused(payable.categoryId);
    }
    async setPayablePaid(id: PayableId, paid: boolean, createExpense = false): Promise<Payable> {
        const existing = await Records.require(this.payableRepository.get(id), "Payment not found.");
        if (!paid && existing.expenseId && await this.expenseRepository.get(existing.expenseId)) {
            throw new MoneyValidationError("This payment is linked to an expense. Remove that expense before marking it unpaid.");
        }
        const settingsState = await this.ensureCanonicalSettingsForWrite(existing.tripId);
        const timestamp = Records.now();
        const next = Records.patch(existing, { paid, updatedAt: timestamp });
        if (paid && createExpense && !next.expenseId) {
            if (next.amount === undefined)
                throw new MoneyValidationError("Add an amount before recording this payment as an expense.");
            const trip = await this.tripRepository.get(next.tripId);
            const expense = Records.patch<Expense>({
                id: Records.createId<ExpenseId>("expense"),
                tripId: next.tripId,
                amount: next.amount,
                occurredOn: Temporal.dateInTimeZone(new Date(), trip?.timeZone ?? Temporal.systemTimeZone()),
                note: `Paid: ${next.title}`,
                createdAt: timestamp,
                updatedAt: timestamp,
            }, { categoryId: next.categoryId });
            const linked = Records.patch(next, { expenseId: expense.id });
            if (settingsState.created)
                await this.settingsRepository.savePaidExpense(settingsState.record, linked, expense);
            else
                await this.payableRepository.savePaidWithExpense(linked, expense);
            return linked;
        }
        if (settingsState.created)
            await this.settingsRepository.savePayable(settingsState.record, undefined, next);
        else
            await this.payableRepository.save(next);
        return next;
    }
    async renameCategory(categoryId: ExpenseCategoryId, name: string): Promise<ExpenseCategory> {
        const existing = await Records.require(this.categoryRepository.get(categoryId), "Expense category not found.");
        const normalized = this.validateCategoryName(name);
        const targetKey = Text.key(normalized);
        const collision = (await this.categoryRepository.list()).find((category) => category.id !== categoryId && Text.key(category.name) === targetKey);
        if (collision)
            throw new MoneyValidationError(`A category named ${collision.name} already exists.`);
        if (existing.name === normalized)
            return existing;
        const next = Records.patch(existing, { name: normalized, updatedAt: Records.now() });
        await this.categoryRepository.save(next);
        return next;
    }
    async deleteCategory(categoryId: ExpenseCategoryId): Promise<void> {
        await Records.require(this.categoryRepository.get(categoryId), "Expense category not found.");
        const referenceCount = await this.categoryReferenceCount(categoryId);
        if (referenceCount > 0)
            throw new MoneyValidationError(`This category is still used by ${referenceCount} Money record${referenceCount === 1 ? "" : "s"}. Remove or reassign those references first.`);
        await this.categoryRepository.delete(categoryId);
    }
    private async ensureCanonicalSettingsForWrite(tripId: TripId): Promise<Prepared<TripMoneySettings>> {
        const existing = await this.settingsRepository.get(tripId);
        if (existing) {
            if (!normalizeTwoDecimalCurrencyCode(existing.currency))
                throw new MoneyValidationError(`This trip uses legacy currency ${existing.currency}. Historical Money is preserved read-only; clear its Money records, then choose a supported two-decimal currency before adding or editing Money.`);
            return { record: existing, created: false };
        }
        const currency = this.validateCurrency(await this.appSettingsRepository.getDefaultCurrency());
        const timestamp = Records.now();
        return { record: { tripId, currency, createdAt: timestamp, updatedAt: timestamp }, created: true };
    }
    /** The record to write alongside the main one: only when it was created for this write. */
    private createdOnly<T>(state: Prepared<T> | undefined): T | undefined {
        return state?.created ? state.record : undefined;
    }
    private normalizePayable(input: PayableInput): NormalizedPayable {
        const categoryName = input.categoryName?.trim();
        return {
            title: Text.required(input.title, 180, "Add what needs to be paid.", "Keep the payment title under 180 characters.", (message) => new MoneyValidationError(message)),
            amount: input.amount === undefined ? undefined : this.validatePositiveAmount(input.amount, "Payment amount"),
            categoryName: categoryName ? this.validateCategoryName(categoryName) : undefined,
            dueDate: input.dueDate?.trim() ? this.validateDate(input.dueDate) : undefined,
            notes: this.optionalText(input.notes, 1200, "Keep payment notes under 1,200 characters.", false),
        };
    }
    private normalizeExpense(input: ExpenseInput, defaultOccurredOn: string): NormalizedExpense {
        const categoryName = input.categoryName?.trim();
        return {
            amount: this.validatePositiveAmount(input.amount, "Expense amount"),
            occurredOn: this.validateDate(input.occurredOn ?? defaultOccurredOn),
            categoryName: categoryName ? this.validateCategoryName(categoryName) : undefined,
            place: this.optionalText(input.place, 180, "Keep the place under 180 characters."),
            note: this.optionalText(input.note, 1200, "Keep the expense note under 1,200 characters.", false),
            paymentMethod: this.optionalText(input.paymentMethod, 100, "Keep the payment method under 100 characters."),
        };
    }
    private async categoryReferenceCount(categoryId: ExpenseCategoryId): Promise<number> {
        const [budgets, expenses, payables] = await Promise.all([
            this.categoryBudgetRepository.listForCategory(categoryId),
            this.expenseRepository.listForCategory(categoryId),
            this.payableRepository.listForCategory(categoryId),
        ]);
        return budgets.length + expenses.length + payables.length;
    }
    private async cleanupCategoryIfUnused(categoryId: ExpenseCategoryId | undefined): Promise<void> {
        if (!categoryId) return;
        if (await this.categoryReferenceCount(categoryId) === 0)
            await this.categoryRepository.delete(categoryId);
    }
    private async prepareCategory(name: string): Promise<Prepared<ExpenseCategory>> {
        const index = Reusable.indexByName(await this.categoryRepository.list(), (category) => category.name);
        const existing = index.get(Text.key(name));
        if (existing) return { record: existing, created: false };
        const timestamp = Records.now();
        return { record: { id: Records.createId<ExpenseCategoryId>("expense-category"), name, createdAt: timestamp, updatedAt: timestamp }, created: true };
    }
    private validateCategoryName(value: string | undefined): string {
        return Text.required(value, 80, "Add a category name.", "Keep the category under 80 characters.", (message) => new MoneyValidationError(message));
    }
    private validateCurrency(value: string | undefined): CurrencyCode {
        const normalized = normalizeTwoDecimalCurrencyCode(value);
        if (!normalized)
            throw new MoneyValidationError("Use a supported three-letter currency with two decimal places, such as INR, USD or EUR.");
        return normalized;
    }
    private validatePositiveAmount(value: number | undefined, label: string): number {
        if (value === undefined || !Number.isFinite(value) || value <= 0 || value > DATA_LIMITS.moneyAmount)
            throw new MoneyValidationError(`${label} must be greater than zero.`);
        return Math.round(value * 100) / 100;
    }
    private validateNonNegativeAmount(value: number, label: string): number {
        if (!Number.isFinite(value) || value < 0 || value > DATA_LIMITS.moneyAmount)
            throw new MoneyValidationError(`${label} must be zero or greater.`);
        return Math.round(value * 100) / 100;
    }
    private validateDate(value: unknown): ISODate {
        if (!Dates.isIsoDate(value))
            throw new MoneyValidationError("Choose a valid expense date.");
        return value;
    }
    private optionalText(value: string | undefined, max: number, message: string, collapseWhitespace = true): string | undefined {
        return Text.optional(value, max, message, (error) => new MoneyValidationError(error), collapseWhitespace);
    }
}

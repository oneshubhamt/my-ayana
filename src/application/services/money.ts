import { budgetBalance } from "../../domain/graph/money";
import { totalMoney } from "../money";
import type { MoneyRepository, MoneyLinks } from "../../data";
import type { CategoryBudgetId, Expense, ExpenseCategoryId, ExpenseId, Payable, PayableId, TripId } from "../../domain";
import { ContractError } from "../../domain/graph/codec";
import type { UUID } from "../../domain/graph/identity";
import type { Revision } from "../../domain/graph/clocks";
import { RECORD_CODECS } from "../../domain/graph/payloads";
import type { RecordData } from "../../domain/graph/payloads";
import { amountFromDecimal, currency, daySpan, type Amount } from "../../domain/graph/values";
import { clockTime, type Reminder } from "../../domain/graph/time";
import { Records, Time, Text } from "../foundation";
import { TripSelectors } from "../selectors";
import type { BudgetInput, BudgetReport, CategoryBudgetInput, ExpenseInput, MoneyCatalog, MoneySettingsInput, MoneyEntryInput, PayableInput } from "./models";

export interface RemovedExpense { readonly expense: Expense; readonly eventId: UUID }
export interface RemovedPayable { readonly payable: Payable; readonly eventId: UUID }
const optional = <K extends string, T>(key: K, value: T | undefined) => value === undefined ? {} : { [key]: value } as { [P in K]: T };
const code = (value: string) => currency(value.trim().toUpperCase());
const name = (value: string | undefined, fallback?: string) => Text.required(value || fallback, 500, "Add what this sum is for.", "Keep the name under 500 characters.", (message) => new ContractError(message));
const decimal = (value: string | number, currency: string, positive = true): Amount => {
    const amount = amountFromDecimal(String(value).trim(), currency);
    if (positive && amount.minor === 0) throw new ContractError("The amount must be greater than zero.");
    return amount;
};

/** Human input becomes exact graph values here; payment is a transition of the same sum. */
export class MoneyService {
    constructor(private readonly repository: MoneyRepository) {}
    async catalog(tripId: TripId, now: Temporal.Instant = Time.now()): Promise<MoneyCatalog> {
        const snapshot = await this.repository.catalog(tripId);
        const budgets: BudgetReport[] = snapshot.budgets.flatMap((record) => {
            if (record.kind !== "budget") return [];
            const categoryId = snapshot.categoryBudgets.find((row) => String(row.id) === record.id)?.categoryId;
            const category = snapshot.expenseCategories.find((row) => row.id === categoryId), span = record.data.span, target = record.data.limit.currency;
            const expenses = snapshot.expenses.filter((row) => (!categoryId || row.categoryId === categoryId) && (!span || (String(row.occurredOn) >= String(span.first) && String(row.occurredOn) <= String(span.last))));
            const total = totalMoney(expenses, { currency: target as typeof snapshot.moneySettings.currency, rates: target === snapshot.moneySettings.currency ? snapshot.moneySettings.rates ?? [] : [] });
            const remaining = budgetBalance(record.data.limit, total);
            return [{ record, total, ...optional("category", category), ...(remaining === undefined ? {} : { remaining }) }];
        });
        return { ...TripSelectors.selectMoneySummary(snapshot, now, snapshot.trip.timeZone), budgets };
    }
    record(id: string) { return this.moneyRecord(id); }
    async removeEntry(id: string, revision: Revision, owner?: TripId) {
        const row = await this.moneyRecord(id);
        if (row.owner !== owner || row.inbox) throw new ContractError("This sum belongs elsewhere. Open it again before editing.");
        return this.repository.remove(id, revision);
    }
    entry(id: string) { return this.repository.payable(id); }
    async saveSettings(tripId: TripId, input: MoneySettingsInput) {
        const currency = code(input.currency ?? (await this.repository.catalog(tripId)).moneySettings.currency);
        const limit = input.budgetAmount === undefined ? undefined : decimal(input.budgetAmount, currency, false);
        await this.repository.saveSettings(tripId, currency, limit, input.expected);
        return (await this.repository.catalog(tripId)).moneySettings;
    }
    async saveBudget(tripId: TripId | undefined, input: BudgetInput) {
        const home = tripId ? (await this.repository.catalog(tripId)).moneySettings.currency : input.currency;
        if (!home) throw new ContractError("Choose the budget currency.");
        const limit = decimal(input.amount, code(input.currency ?? home), false);
        const span = input.first || input.last ? daySpan({ first: input.first, last: input.last ?? input.first }) : undefined;
        const result = await this.repository.save("budget", { limit, ...optional("span", span) }, { ...optional("id", input.id), ...optional("revision", input.revision), ...optional("owner", tripId), links: { categoryName: input.categoryName?.trim() ?? "" } });
        return { ...(await this.repository.get(result.id))!, eventId: result.eventId };
    }
    async saveCategoryBudget(tripId: TripId, input: CategoryBudgetInput) {
        const categoryName = name(input.categoryName), snapshot = await this.repository.catalog(tripId);
        const category = snapshot.expenseCategories.find((row) => Text.key(row.name) === Text.key(categoryName));
        const existing = snapshot.categoryBudgets.find((row) => row.categoryId === category?.id && !row.span);
        if (input.amount === undefined) throw new ContractError("Add the budget amount.");
        const saved = await this.saveBudget(tripId, { amount: input.amount, categoryName, ...optional("id", existing?.id), ...optional("revision", existing?.revision) });
        return (await this.repository.catalog(tripId)).categoryBudgets.find((row) => String(row.id) === saved.id)!;
    }
    async deleteCategoryBudget(id: CategoryBudgetId | string, revision?: Revision) { const record = await this.repository.get(id); if (record?.kind === "budget") return this.repository.remove(id, revision ?? record.revision); return undefined; }
    async saveEntry(tripId: TripId | undefined, input: MoneyEntryInput, id?: string) {
        const snapshot = tripId ? await this.repository.catalog(tripId) : undefined, old = id ? await this.moneyRecord(id) : undefined;
        if (old && (old.owner !== tripId || old.inbox)) throw new ContractError("This sum belongs elsewhere. Open it again before editing.");
        const home = snapshot?.moneySettings.currency ?? old?.data.homeAmount?.currency ?? await this.repository.defaultCurrency(), currency = code(input.currency ?? home);
        const zone = snapshot?.trip.timeZone ?? Time.systemTimeZone();
        const data = input.state === "planned" ? this.planned(input, home, zone, old?.data) : RECORD_CODECS.money.decode({
            ...old?.data, name: name(input.title), value: { state: "done", direction: input.direction ?? "out", amount: input.amount === undefined ? undefined : decimal(input.amount, currency) },
            on: input.occurredOn || Time.dateInTimeZone(Time.now(), zone), due: undefined, dueAt: undefined, reminder: undefined,
            method: input.paymentMethod?.trim() || undefined, notes: input.notes?.trim() || undefined, homeAmount: this.homeCost(input.homeCost, home),
        });
        return this.repository.save("money", data, { ...optional("id", id), ...optional("revision", input.revision ?? old?.revision), ...optional("owner", tripId), links: this.links(input) });
    }
    async createExpense(tripId: TripId, input: ExpenseInput): Promise<Expense> {
        const snapshot = await this.repository.catalog(tripId), currency = code(input.currency ?? snapshot.moneySettings.currency);
        if (input.amount === undefined) throw new ContractError("Add the amount.");
        const sum = decimal(input.amount, currency);
        const data = { name: name(input.note, "Expense"), value: { state: "done" as const, direction: input.direction ?? "out" as const, amount: sum },
            on: Time.dateInTimeZone(Time.now(), snapshot.trip.timeZone), ...optional("method", input.paymentMethod?.trim() || undefined), ...optional("notes", input.notes?.trim() || undefined),
            ...optional("homeAmount", this.homeCost(input.homeCost, snapshot.moneySettings.currency)), ...(input.occurredOn ? { on: input.occurredOn as ReturnType<typeof Time.dateInTimeZone> } : {}) };
        const result = await this.repository.save("money", RECORD_CODECS.money.decode(data), { owner: tripId, links: this.links(input) });
        return (await this.repository.expense(result.id))!;
    }
    async updateExpense(id: ExpenseId, input: ExpenseInput): Promise<Expense & { readonly eventId?: UUID }> {
        const existing = await Records.require(this.repository.expense(id), "Expense not found."), record = await this.moneyRecord(id);
        const snapshot = await this.repository.catalog(existing.tripId), currency = code(input.currency ?? existing.currency ?? snapshot.moneySettings.currency);
        if (input.amount === undefined) throw new ContractError("Add the amount.");
        const data = { ...record.data, name: name(input.note, "Expense"), value: { state: "done" as const, direction: input.direction ?? existing.direction ?? "out" as const, amount: decimal(input.amount, currency) },
            on: input.occurredOn ?? existing.occurredOn, notes: input.notes === undefined ? record.data.notes : input.notes.trim() || undefined, method: input.paymentMethod?.trim() || undefined,
            homeAmount: input.homeCost === undefined ? record.data.homeAmount : this.homeCost(input.homeCost, snapshot.moneySettings.currency) };
        const result = await this.repository.save("money", RECORD_CODECS.money.decode(data), { id, revision: input.revision ?? existing.revision!, owner: existing.tripId, links: this.links(input) });
        return { ...(await this.repository.expense(id))!, ...optional("eventId", result.eventId) };
    }
    async createPayable(tripId: TripId, input: PayableInput): Promise<Payable> {
        const snapshot = await this.repository.catalog(tripId);
        const data = this.planned(input, snapshot.moneySettings.currency, snapshot.trip.timeZone);
        const result = await this.repository.save("money", data, { owner: tripId, links: this.links(input) });
        return (await this.repository.payable(result.id))!;
    }
    async updatePayable(id: PayableId, input: PayableInput): Promise<Payable & { readonly eventId?: UUID }> {
        const existing = await Records.require(this.repository.payable(id), "Payment not found."), record = await this.moneyRecord(id);
        const snapshot = await this.repository.catalog(existing.tripId);
        const next = this.planned({ ...input, currency: input.currency ?? existing.currency ?? snapshot.moneySettings.currency }, snapshot.moneySettings.currency, snapshot.trip.timeZone, record.data);
        const data = existing.paid ? { ...next, value: { ...next.value, state: "done" }, due: undefined, dueAt: undefined, reminder: undefined, on: existing.occurredOn } : next;
        const result = await this.repository.save("money", RECORD_CODECS.money.decode(data), { id, revision: input.revision ?? existing.revision!, owner: existing.tripId, links: this.links(input) });
        return { ...(await this.repository.payable(id))!, ...optional("eventId", result.eventId) };
    }
    async setPayablePaid(id: PayableId, paid: boolean, options: { readonly amount?: string | number; readonly revision?: Revision } = {}): Promise<Payable & { readonly eventId?: UUID }> {
        const record = await this.moneyRecord(id), existing = await Records.require(this.repository.payable(id), "Payment not found.");
        if (existing.paid === paid) return existing;
        if (paid && options.amount === undefined && !record.data.value.amount) throw new ContractError("Add an amount before recording this payment.");
        const snapshot = await this.repository.catalog(existing.tripId);
        const data = { ...record.data, value: { ...record.data.value, state: paid ? "done" : "planned", ...(options.amount === undefined ? {} : { amount: decimal(options.amount, existing.currency) }) },
            on: paid ? Time.dateInTimeZone(Time.now(), snapshot.trip.timeZone) : undefined, due: undefined, dueAt: undefined, reminder: undefined };
        const result = await this.repository.save("money", RECORD_CODECS.money.decode(data), { id, revision: options.revision ?? record.revision, owner: existing.tripId });
        return { ...(await this.repository.payable(id))!, ...optional("eventId", result.eventId) };
    }
    async deleteExpense(id: ExpenseId): Promise<RemovedExpense | undefined> {
        const expense = await this.repository.expense(id); if (!expense) return undefined;
        const eventId = await this.repository.remove(id, expense.revision!); return eventId ? { expense, eventId } : undefined;
    }
    async deletePayable(id: PayableId, revision?: Revision): Promise<RemovedPayable | undefined> {
        const payable = await this.repository.payable(id); if (!payable) return undefined;
        const eventId = await this.repository.remove(id, revision ?? payable.revision!); return eventId ? { payable, eventId } : undefined;
    }
    async restoreExpense(removed: RemovedExpense) { await this.repository.undo(removed.eventId); }
    async restorePayable(removed: RemovedPayable) { await this.repository.undo(removed.eventId); }
    async undo(eventId: UUID) { await this.repository.undo(eventId); }
    async renameCategory(id: ExpenseCategoryId, value: string) { return this.repository.renameCategory(id, name(value)); }
    /** Its spending stays, without a category; the change it returns can be undone. */
    async deleteCategory(id: ExpenseCategoryId) { const record = await this.repository.get(id); return record?.kind === "category" ? this.repository.remove(id, record.revision) : undefined; }
    /** The full money contract also supports everyday sums and graph relationships without a journey. */
    saveSum(data: RecordData<"money">, options: { readonly id?: string; readonly revision?: Revision; readonly owner?: string; readonly links?: MoneyLinks }) { return this.repository.save("money", data, options); }
    private async moneyRecord(id: string) { const record = await this.repository.get(id); if (record?.kind !== "money") throw new ContractError("The sum no longer exists."); return record; }
    private homeCost(value: string | number | null | undefined, home: string) { return value == null || value === "" ? undefined : decimal(value, home); }
    private links(input: ExpenseInput | PayableInput): MoneyLinks {
        return { categoryName: input.categoryName?.trim() ?? "", placeName: input.place?.trim() ?? "", ...optional("forId", input.forId), ...optional("people", input.people) };
    }
    private planned(input: PayableInput, home: string, zone: string, old?: RecordData<"money">): RecordData<"money"> {
        const currency = code(input.currency ?? home), amount = input.amount === undefined || input.amount === "" ? undefined : decimal(input.amount, currency);
        const dueAt = input.dueAtLocal === undefined ? old?.dueAt : input.dueAtLocal ? clockTime({ day: input.dueAtLocal.slice(0, 10), time: input.dueAtLocal.slice(11), zone: input.timeZone ?? zone, disambiguation: "compatible" }) : undefined;
        const sameLead = old?.reminder && input.reminderMinutesBefore === old.reminder.lead.value * (old.reminder.lead.unit === "days" ? 1440 : 1);
        const reminder: Reminder | undefined = input.reminderMinutesBefore === undefined || sameLead ? old?.reminder : input.reminderMinutesBefore === null ? undefined : { lead: { unit: "minutes", value: input.reminderMinutesBefore } };
        return RECORD_CODECS.money.decode({ ...old, name: name(input.title), value: { state: "planned", direction: input.direction ?? old?.value.direction ?? "out", ...optional("amount", amount) },
            on: undefined, due: input.dueDate || undefined, dueAt, reminder, notes: input.notes?.trim() || undefined,
            method: input.paymentMethod === undefined ? old?.method : input.paymentMethod.trim() || undefined,
            homeAmount: !amount ? undefined : input.homeCost === undefined ? old?.homeAmount : this.homeCost(input.homeCost, home) });
    }
}

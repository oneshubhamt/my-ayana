import type { CategoryBudget, Expense, Payable, ISOInstant } from "../domain";
import { ContractError } from "../domain/graph/codec";
import { recordId, uuid7 } from "../domain/graph/identity";
import { isLive, type GraphSnapshot } from "../domain/graph/persistence";
import { amountFromDecimal, amountToDecimal } from "../domain/graph/values";
import type { Role } from "../domain/graph/schema";
import type { LibraryBuilder } from "./intent-model";
import type { LibraryWrite } from "./library-model";
import { instantText } from "../domain/graph/record-values";

export const MONEY_COLLECTIONS = ["expenses", "payables", "categoryBudgets"] as const;
const as = <T extends string>(id: string): T => id as T;
const optional = <K extends string, T>(key: K, value: T | undefined) => value === undefined ? {} : { [key]: value } as { [P in K]: T };

/** Paid and pending are views of one sum; their identity never changes with state. */
export function projectMoney(snapshot: Pick<GraphSnapshot, "records" | "links">) {
    const records = snapshot.records.filter(isLive), links = snapshot.links.filter((link) => !link.deleted);
    const byId = new Map(records.map((row) => [row.id, row]));
    const target = (id: string, role: Role) => links.find((link) => link.from === id && link.role === role)?.to;
    const expenses: Expense[] = [], payables: Payable[] = [], categoryBudgets: CategoryBudget[] = [];
    for (const row of records) {
        if (!row.owner) continue; // Everyday surfaces arrive in phase 11; graph queries include unowned money.
        const base = { tripId: as<Expense["tripId"]>(row.owner), revision: row.revision, createdAt: instantText(row.createdAt.milliseconds) as ISOInstant, updatedAt: instantText(row.stamp.wall) as ISOInstant };
        const category = target(row.id, "in");
        if (row.kind === "budget" && category) categoryBudgets.push({ ...base, id: as(row.id), categoryId: as(category), amount: Number(amountToDecimal(row.data.limit)), limit: row.data.limit, ...optional("span", row.data.span) });
        if (row.kind !== "money") continue;
        const data = row.data, on = "on" in data ? data.on : undefined, due = "due" in data ? data.due : undefined, value = data.value, placeId = target(row.id, "at"), place = placeId && byId.get(recordId(placeId));
        const journey = byId.get(row.owner), forId = target(row.id, "for");
        const facets = { ...base, direction: value.direction, currency: value.amount?.currency ?? (journey?.kind === "journey" ? journey.data.currency : "INR"),
            ...optional("forId", forId), ...optional("sum", value.amount), ...optional("homeAmount", data.homeAmount), ...optional("categoryId", category ? as<NonNullable<Expense["categoryId"]>>(category) : undefined),
            ...optional("place", place && place.kind === "place" ? place.data.name : undefined), ...optional("paymentMethod", data.method),
        };
        if (value.state === "done") expenses.push({ ...facets, id: as(row.id), sum: value.amount, amount: Number(amountToDecimal(value.amount)), occurredOn: as(on!), note: data.name });
        payables.push({ ...facets, id: as(row.id), title: data.name, paid: value.state === "done", ...(value.amount ? { amount: Number(amountToDecimal(value.amount)) } : {}),
            ...optional("occurredOn", on ? as<NonNullable<Payable["occurredOn"]>>(on) : undefined), ...optional("dueDate", due ? as<NonNullable<Payable["dueDate"]>>(due) : undefined),
            ...optional("dueAt", data.dueAt), ...optional("reminder", data.reminder), ...optional("notes", data.notes) });
    }
    return { expenses, payables, categoryBudgets };
}

export function writeMoneyCollection(operation: LibraryWrite, b: LibraryBuilder): boolean {
    if (!(MONEY_COLLECTIONS as readonly string[]).includes(operation.storeName)) return false;
    const id = recordId(operation.kind === "delete" ? operation.key : "id" in operation.record ? operation.record.id : undefined), previous = b.byId.get(id);
    const kind = operation.storeName === "categoryBudgets" ? "budget" : "money";
    if (previous && previous.kind !== kind) throw new ContractError("This edit names a different kind of record.");
    if (operation.kind === "delete") { if (previous) { b.remove.add(id); b.expect.set(id, previous.revision); } return true; }
    const row = operation.record as Expense | Payable | CategoryBudget, owner = recordId(row.tripId), journey = b.byId.get(owner);
    if (journey?.kind !== "journey") throw new ContractError("The journey no longer exists.");
    if (operation.storeName === "categoryBudgets") {
        const budget = row as CategoryBudget;
        b.save(id, "budget", { limit: budget.limit ?? amountFromDecimal(String(budget.amount), journey.data.currency), ...optional("span", budget.span) }, row.revision, owner);
    } else {
        const paid = operation.storeName === "expenses", expense = row as Expense, payable = row as Payable;
        const state = paid || payable.paid ? "done" : "planned", old = previous?.kind === "money" ? previous.data : undefined;
        const currency = expense.currency ?? journey.data.currency, sum = expense.sum ?? (row.amount === undefined ? undefined : amountFromDecimal(String(row.amount), currency));
        if (sum && (row.amount !== Number(amountToDecimal(sum)) || (expense.currency !== undefined && expense.currency !== sum.currency))) throw new ContractError("Edit the exact sum together with its displayed amount and currency.");
        const data = { ...old, name: paid ? expense.note || "Expense" : payable.title, value: { state, direction: expense.direction ?? "out", ...optional("amount", sum) },
            on: state === "done" ? expense.occurredOn : undefined, due: state === "planned" ? payable.dueDate : undefined,
            dueAt: state === "planned" ? payable.dueAt : undefined, reminder: state === "planned" ? payable.reminder : undefined,
            method: expense.paymentMethod, homeAmount: expense.homeAmount, ...(paid ? {} : { notes: payable.notes }) };
        b.save(id, "money", data, row.revision, owner);
        if (old && old.value.state !== state) b.transitions.push(id);
        if (expense.place) {
            const place = [...b.byId.values()].find((row) => row.kind === "place" && row.data.name.toLocaleLowerCase() === expense.place!.trim().toLocaleLowerCase()), placeId = place?.id ?? uuid7();
            if (!place) b.save(placeId, "place", { name: expense.place.trim(), aliases: [] }, undefined);
            b.relationship(id, "at", [placeId]);
        } else b.relationship(id, "at", []);
        // Preserve links outside this editor's vocabulary, including refunds linked to another sum.
        if (expense.forId !== undefined) b.relationship(id, "for", [expense.forId]);
    }
    b.relationship(id, "in", row.categoryId ? [row.categoryId] : []);
    return true;
}

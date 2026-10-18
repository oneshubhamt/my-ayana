import { openIntentSheet, openIntentDeleteSheet } from "./intent-sheet";
import { Temporal } from "../../application";
import type { ExpenseId, ItineraryEventId, PayableId, PersonId, ReminderMinutesBefore, Trip, WorkItemId } from "../../domain";
import type { ScreenContext } from "../contracts";
import { errorMessage, formChecked, formValue, haptic, html } from "../dom";
import { money } from "../format";
import { icon } from "../icons";
import { confirmSheet, openSheet, toast } from "../ui";

type Done = () => Promise<void>;

const REMINDERS: ReadonlyArray<{ readonly value: ReminderMinutesBefore | ""; readonly label: string }> = [
    { value: "", label: "None" },
    { value: 0, label: "At the time" },
    { value: 15, label: "15 min" },
    { value: 30, label: "30 min" },
    { value: 60, label: "1 hour" },
    { value: 120, label: "2 hours" },
    { value: 1440, label: "A day" },
];

function splitLocal(local: string): { date: string; time: string } {
    const [date = "", time = ""] = local.split("T");
    return { date, time: time.slice(0, 5) };
}

async function removeWithUndo(label: string, remove: () => Promise<void>, context: ScreenContext, done: Done): Promise<boolean> {
    const sure = await confirmSheet(`Delete ${label}?`, "This can't be undone, though a snapshot is kept for a while.", "Delete", true);
    if (!sure) return false;
    await remove();
    context.changed();
    await done();
    toast("Deleted");
    return true;
}

/** A to-do: what, when it's due (a day, optionally a time), how important, and a note. */
export async function openTaskSheet(context: ScreenContext, trip: Trip, id: WorkItemId, done: Done): Promise<void> {
    const task = await context.deps.tasks.get(id);
    if (!task) return;
    const due = task.dueAt ? splitLocal(Temporal.instantToTripLocal(task.dueAt, trip.timeZone)) : { date: "", time: "" };
    const allDay = task.dueOnDay ?? (!task.intent && due.time === "00:00");
    const body = (message = "") => html`<form class="form">
        <label class="field field--hero"><span class="field__label">To do</span><input name="title" maxlength="180" required value="${task.title}"></label>
        <div class="field-row">
            <label class="field"><span class="field__label">Due</span><input type="date" name="date" value="${due.date}"></label>
            <label class="field"><span class="field__label">Time (optional)</span><input type="time" name="time" value="${allDay ? "" : due.time}"></label>
        </div>
        <label class="toggle"><input type="checkbox" name="important" ${task.priority === "important" ? "checked" : ""}><span>Important</span></label>
        <label class="field"><span class="field__label">Note</span><textarea name="note" rows="3" maxlength="1200" placeholder="Anything to remember">${task.note ?? ""}</textarea></label>
        <p class="form__error" role="alert">${message}</p>
        <div class="sheet__actions">
            <button class="btn btn--quiet" type="button" data-act="facets">Timing & rhythm</button>
            <button class="btn btn--quiet btn--danger-text" type="button" data-act="delete">Delete</button>
            <button class="btn btn--primary" type="submit">Save</button>
        </div>
    </form>`;
    openSheet({
        title: "To do",
        body: body(),
        async onSubmit(form, sheet) {
            const date = formValue(form, "date");
            const time = formValue(form, "time");
            try {
                await context.deps.tasks.update(id, {
                    title: formValue(form, "title"),
                    priority: formChecked(form, "important") ? "important" : "normal",
                    note: formValue(form, "note"),
                    ...(date ? { dueAtLocal: `${date}T${time || "00:00"}`, dueOnDay: !time } : {}),
                });
                context.changed();
                await done();
                return true;
            }
            catch (error) {
                sheet.update(body(errorMessage(error)));
                return false;
            }
        },
        onAction: (action, sheet) => action.dataset.act === "facets" ? (sheet.close(), openIntentSheet(context, id, done)) : action.dataset.act === "delete" ? (sheet.close(), openIntentDeleteSheet(context, id, done), false) : false,
    });
}

/** Something to sort out before leaving. */
export async function openPrepSheet(context: ScreenContext, id: WorkItemId, done: Done): Promise<void> {
    const prep = await context.deps.preparation.get(id);
    if (!prep) return;
    const body = (message = "") => html`<form class="form">
        <label class="field field--hero"><span class="field__label">Before you go</span><input name="title" maxlength="180" required value="${prep.title}"></label>
        <p class="form__error" role="alert">${message}</p>
        <div class="sheet__actions">
            <button class="btn btn--quiet" type="button" data-act="facets">Timing & rhythm</button>
            <button class="btn btn--quiet btn--danger-text" type="button" data-act="delete">Delete</button>
            <button class="btn btn--primary" type="submit">Save</button>
        </div>
    </form>`;
    openSheet({
        title: "Before you go",
        className: "sheet--compact",
        body: body(),
        async onSubmit(form, sheet) {
            try {
                await context.deps.preparation.update(id, { title: formValue(form, "title") });
                context.changed();
                await done();
                return true;
            }
            catch (error) {
                sheet.update(body(errorMessage(error)));
                return false;
            }
        },
        onAction: (action, sheet) => action.dataset.act === "facets" ? (sheet.close(), openIntentSheet(context, id, done)) : action.dataset.act === "delete" ? (sheet.close(), openIntentDeleteSheet(context, id, done), false) : false,
    });
}

let zones: readonly string[] | undefined;
function zoneOptions(): readonly string[] {
    const intl = Intl as typeof Intl & { supportedValuesOf?: (key: "timeZone") => string[] };
    zones ??= intl.supportedValuesOf?.("timeZone") ?? [];
    return zones;
}

/** A plan: what, when, where, a reminder, and who or what it involves. */
export async function openEventSheet(context: ScreenContext, trip: Trip, id: ItineraryEventId, done: Done): Promise<void> {
    const [event, people, documents, moneyCatalog] = await Promise.all([
        context.deps.itinerary.get(id),
        context.deps.people.catalog(),
        context.deps.documents.list(),
        context.deps.money.catalog(trip.id),
    ]);
    if (!event) return;
    const zone = event.timeZone ?? trip.timeZone;
    const when = splitLocal(Temporal.instantToTripLocal(event.startsAt, zone));
    let reminder: ReminderMinutesBefore | "" = event.reminderMinutesBefore ?? "";
    const chosenPeople = new Set<PersonId>(event.personIds);
    const chosenExpenses = new Set<ExpenseId>(event.expenseIds);
    const documentNames = documents.filter((document) => event.documentIds.includes(document.id)).map((document) => document.title).join(", ");
    const currency = moneyCatalog.settings.currency;
    const body = (message = "") => html`<form class="form plan-form">
        <label class="field field--hero"><span class="field__label">What</span><input name="title" maxlength="180" required value="${event.title}"></label>
        <div class="field-row">
            <label class="field"><span class="field__label">Day</span><input type="date" name="date" required value="${when.date}"></label>
            <label class="field plan-form__time"><span class="field__label">Time</span><input type="time" name="time" value="${event.allDay ? "" : when.time}"></label>
        </div>
        <div class="field-row plan-form__span">
            <label class="toggle"><input type="checkbox" name="allDay" ${event.allDay ? "checked" : ""}><span>All day</span></label>
            <label class="field"><span class="field__label">Last day, if longer</span><input type="date" name="until" value="${event.endDate ?? ""}" min="${when.date}"></label>
        </div>
        <label class="field"><span class="field__label">Where</span><input name="location" maxlength="180" placeholder="Optional" value="${event.location ?? ""}"></label>
        <fieldset class="choices choices--scroll plan-form__remind">
            <legend class="field__label">Remind me</legend>
            ${REMINDERS.map((option) => html`<button class="chip ${option.value === reminder ? "is-on" : ""}" type="button" data-act="reminder" data-value="${option.value}">${option.label}</button>`)}
        </fieldset>
        <label class="field"><span class="field__label">Notes</span><textarea name="notes" rows="3" maxlength="1200" placeholder="Booking number, what to bring…">${event.notes ?? ""}</textarea></label>
        <fieldset class="choices"><legend class="field__label">With</legend>
            ${people.map(({ person }) => html`<button class="chip ${chosenPeople.has(person.id) ? "is-on" : ""}" type="button" data-act="person" data-id="${person.id}">${person.name}</button>`)}
            <input class="choices__new" name="newPeople" maxlength="300" placeholder="${people.length ? "Someone new" : "Who you'll meet: Ravi, Meera"}" aria-label="Add someone to this plan" autocomplete="off">
        </fieldset>
        <details class="disclosure" data-keep-open ${chosenExpenses.size || documentNames || event.timeZone ? "open" : ""}>
            <summary>Documents, spending, time zone</summary>
            <label class="field"><span class="field__label">Documents</span><input name="documents" maxlength="700" placeholder="Train ticket, hotel booking" value="${documentNames}"></label>
            ${moneyCatalog.expenses.length ? html`<fieldset class="choices"><legend class="field__label">Spending for this</legend>
                ${moneyCatalog.expenses.slice(0, 20).map(({ expense }) => html`<button class="chip ${chosenExpenses.has(expense.id) ? "is-on" : ""}" type="button" data-act="expense" data-id="${expense.id}">${expense.note ?? "Expense"} · ${money(expense.amount, currency)}</button>`)}
            </fieldset>` : ""}
            <label class="field"><span class="field__label">Time zone</span><input name="timeZone" list="time-zones" maxlength="64" autocomplete="off" spellcheck="false" value="${zone}"></label>
            <p class="muted small">The day and time above are read in this zone, so a flight can keep the clock of where it lands.</p>
            <datalist id="time-zones">${zoneOptions().map((name) => html`<option value="${name}"></option>`)}</datalist>
        </details>
        <p class="form__error" role="alert">${message}</p>
        <div class="sheet__actions">
            <button class="btn btn--quiet" type="button" data-act="facets">Timing & rhythm</button>
            <button class="btn btn--quiet btn--danger-text" type="button" data-act="delete">Delete</button>
            <button class="btn btn--primary" type="submit">Save</button>
        </div>
    </form>`;
    openSheet({
        title: "Plan",
        body: body(),
        async onSubmit(form, sheet) {
            try {
                // Names typed in are found among your people, or added.
                const newNames = formValue(form, "newPeople").split(/\s*(?:,|&|\band\b)\s*/i).map((name) => name.trim()).filter(Boolean);
                for (const personId of newNames.length ? await context.deps.people.idsFor(newNames) : []) chosenPeople.add(personId);
                await context.deps.itinerary.update(id, {
                    title: formValue(form, "title"),
                    // No time given, or "All day": the plan belongs to the whole day.
                    allDay: formChecked(form, "allDay") || !formValue(form, "time"),
                    startsAtLocal: `${formValue(form, "date")}T${formValue(form, "time") || "00:00"}`,
                    endDate: formValue(form, "until"),
                    timeZone: formValue(form, "timeZone").trim() || trip.timeZone,
                    location: formValue(form, "location"),
                    notes: formValue(form, "notes"),
                    reminderMinutesBefore: reminder === "" ? null : reminder,
                    personIds: [...chosenPeople],
                    documents: formValue(form, "documents"),
                    expenseIds: [...chosenExpenses],
                });
                context.changed();
                await done();
                return true;
            }
            catch (error) {
                sheet.update(body(errorMessage(error)));
                return false;
            }
        },
        onAction(action, sheet) {
            const toggle = <T>(set: Set<T>, value: T) => { if (set.has(value)) set.delete(value); else set.add(value); };
            switch (action.dataset.act) {
                case "facets": sheet.close(); return openIntentSheet(context, id, done);
                case "reminder":
                    reminder = action.dataset.value === "" ? "" : Number(action.dataset.value) as ReminderMinutesBefore;
                    break;
                case "person": toggle(chosenPeople, action.dataset.id as PersonId); break;
                case "expense": toggle(chosenExpenses, action.dataset.id as ExpenseId); break;
                case "delete": return (sheet.close(), openIntentDeleteSheet(context, id, done), false);
                default: return false;
            }
            haptic(4);
            // Keep what was typed while the chips change.
            const form = sheet.element.querySelector("form");
            const values = form ? Object.fromEntries(["title", "date", "time", "location", "notes", "documents", "timeZone"].map((name) => [name, formValue(form, name)])) : {};
            sheet.update(body());
            const next = sheet.element.querySelector("form");
            if (next) for (const [name, value] of Object.entries(values)) {
                const field = next.elements.namedItem(name);
                if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) field.value = value;
            }
            return false;
        },
    });
}

/** Money still to pay: mark it paid, optionally logging it as spent. */
export async function openPayableSheet(context: ScreenContext, trip: Trip, id: PayableId, done: Done): Promise<void> {
    const catalog = await context.deps.money.catalog(trip.id);
    const entry = catalog.payables.find((candidate) => candidate.payable.id === id);
    if (!entry) return;
    const { payable, category } = entry;
    const currency = catalog.settings.currency;
    const body = (message = "") => html`<form class="form">
        <div class="pay-now">
            ${payable.paid
                ? html`<p class="pay-now__done">${icon("check", "icon icon--sm")} Paid</p><button class="btn btn--quiet btn--small" type="button" data-act="unpaid">Mark unpaid</button>`
                : html`<button class="btn btn--primary btn--small" type="button" data-act="paid">Paid</button>
                    ${payable.amount !== undefined ? html`<button class="btn btn--soft btn--small" type="button" data-act="paid-log">${icon("wallet", "icon icon--sm")} Paid, log ${money(payable.amount, currency)}</button>` : ""}`}
        </div>
        <label class="field field--hero"><span class="field__label">To pay</span><input name="title" maxlength="180" required value="${payable.title}"></label>
        <div class="field-row">
            <label class="field"><span class="field__label">Amount</span><input name="amount" inputmode="decimal" value="${payable.amount ?? ""}" placeholder="${currency}"></label>
            <label class="field"><span class="field__label">Due</span><input type="date" name="due" value="${payable.dueDate ?? ""}"></label>
        </div>
        <label class="field"><span class="field__label">Category</span><input name="category" maxlength="80" list="pay-categories" value="${category?.name ?? ""}" placeholder="Stay, Transport…"></label>
        <datalist id="pay-categories">${catalog.categories.map((option) => html`<option value="${option.name}"></option>`)}</datalist>
        <label class="field"><span class="field__label">Notes</span><textarea name="notes" rows="2" maxlength="1200" placeholder="Account, reference…">${payable.notes ?? ""}</textarea></label>
        <p class="form__error" role="alert">${message}</p>
        <div class="sheet__actions">
            <button class="btn btn--quiet btn--danger-text" type="button" data-act="delete">Delete</button>
            <button class="btn btn--quiet" type="submit">Save</button>
        </div>
    </form>`;
    openSheet({
        title: "Payment",
        body: body(),
        async onSubmit(form, sheet) {
            const raw = formValue(form, "amount").replace(/[^\d.]/g, "");
            try {
                await context.deps.money.updatePayable(id, {
                    title: formValue(form, "title"),
                    ...(raw ? { amount: Number(raw) } : {}),
                    dueDate: formValue(form, "due"),
                    categoryName: formValue(form, "category"),
                    notes: formValue(form, "notes"),
                });
                context.changed();
                await done();
                return true;
            }
            catch (error) {
                sheet.update(body(errorMessage(error)));
                return false;
            }
        },
        async onAction(action) {
            try {
                switch (action.dataset.act) {
                    case "paid": await context.deps.money.setPayablePaid(id, true); break;
                    case "paid-log": await context.deps.money.setPayablePaid(id, true, true); break;
                    case "unpaid": await context.deps.money.setPayablePaid(id, false); break;
                    case "delete": return removeWithUndo("this payment", async () => { await context.deps.money.deletePayable(id); }, context, done);
                    default: return false;
                }
                haptic();
                context.changed();
                await done();
                return true;
            }
            catch (error) {
                toast(errorMessage(error), undefined, "bad");
                return false;
            }
        },
    });
}

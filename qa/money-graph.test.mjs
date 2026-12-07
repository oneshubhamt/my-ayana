import assert from "node:assert/strict";
import test from "node:test";
import { freshApp, storedData, runtime, say } from "./support/app.mjs";
const G = runtime.Graph;
const setup = async (currency = "INR") => {
  const app = freshApp(); await app.settings.setDefaultCurrency(currency);
  const trip = await app.trips.create({ name: "Money journey", kind: "short", timeZone: "Asia/Kolkata" });
  return { app, trip };
};
const live = async (app, kind) => (await app.database.graph.snapshot()).records.filter((row) => !row.deleted && row.kind === kind);

test("money and every budget live only in graph records; paying keeps identity, links and creation provenance", async () => {
  const { app, trip } = await setup();
  const payable = await app.money.createPayable(trip.id, { title: "Homestay", amount: "12.50", currency: "USD", categoryName: "Stay", dueAtLocal: "2026-10-19T10:00", timeZone: trip.timeZone, reminderMinutesBefore: 30 });
  const before = (await live(app, "money"))[0], paid = await app.money.setPayablePaid(payable.id, true);
  const after = (await live(app, "money"))[0];
  assert.equal(paid.id, payable.id); assert.equal(after.id, before.id);
  assert.deepEqual(after.createdAt, before.createdAt); assert.deepEqual(after.provenance, before.provenance);
  assert.deepEqual(after.data.value, { state: "done", direction: "out", amount: { minor: 1250, currency: "USD" } });
  for (const field of ["due", "dueAt", "reminder"]) assert.equal(field in after.data, false);
  assert.equal((await app.money.catalog(trip.id)).expenses[0].expense.id, payable.id);
  assert.equal((await app.money.catalog(trip.id)).payables.length, 0);
  await app.money.setPayablePaid(payable.id, true); assert.equal((await live(app, "money")).length, 1);
  await app.money.undo(paid.eventId);
  assert.deepEqual((await live(app, "money"))[0].data, before.data);
  const db = await app.database.open();
  for (const store of ["expenses", "payables", "categoryBudgets"]) assert.equal(db.objectStoreNames.contains(store), false);
});

test("decimal inputs respect pinned currency precision and never round into a different amount", async () => {
  const { app, trip } = await setup("JPY");
  for (const [currency, text, minor] of [["JPY", "123", 123], ["KWD", "1.234", 1234], ["CLF", "1.2345", 12345], ["USD", "0.01", 1], ["CAD", "90071992547409.91", Number.MAX_SAFE_INTEGER]]) {
    const row = await app.money.createExpense(trip.id, { currency, amount: text, note: currency });
    assert.deepEqual(row.sum, { currency, minor });
  }
  for (const [currency, amount] of [["JPY", "1.1"], ["USD", "0.001"], ["USD", "90071992547409.92"], ["USD", "-2"], ["USD", "0"], ["ZZZ", "1"]]) {
    const before = await storedData(app);
    await assert.rejects(app.money.createExpense(trip.id, { currency, amount })); assert.deepEqual(await storedData(app), before);
  }
  const backup = await app.backup.exportBackup(); assert.equal(backup.formatVersion, 9); assert.equal(backup.databaseSchemaVersion, 24);
  assert.equal(app.backup.parse(JSON.stringify(backup)).settings.defaultCurrency, "JPY");
});

test("native totals, exact rates, actual costs, incoming sums and unknowns remain distinct", async () => {
  const { app, trip } = await setup();
  await app.money.saveSettings(trip.id, { currency: "INR", budgetAmount: "1000" });
  await app.money.createExpense(trip.id, { amount: "10", currency: "USD", note: "Stay" });
  await app.money.createExpense(trip.id, { amount: "2", currency: "USD", direction: "in", note: "Refund" });
  await app.money.createExpense(trip.id, { amount: "50", currency: "INR", note: "Tea" });
  const unknown = await app.money.createPayable(trip.id, { title: "Guide" });
  await assert.rejects(app.money.setPayablePaid(unknown.id, true), /amount/);
  let catalog = await app.money.catalog(trip.id);
  assert.deepEqual(catalog.summary.total.currencies, [{ currency: "INR", minor: 5000 }, { currency: "USD", minor: 800 }]);
  assert.equal(catalog.summary.actual, undefined); assert.equal(catalog.summary.remaining, undefined); assert.equal(catalog.summary.pending.unknown, 1);
  await app.trips.update(trip.id, { ...trip, rates: [{ currency: "USD", numerator: 83, denominator: 1 }] });
  catalog = await app.money.catalog(trip.id);
  assert.equal(catalog.summary.total.home.minor, 71400); assert.equal(catalog.summary.total.converted, true); assert.equal(catalog.summary.remaining, 286);
  await app.money.createExpense(trip.id, { amount: "10", currency: "EUR", homeCost: "900", note: "Actual card cost" });
  assert.equal((await app.money.catalog(trip.id)).summary.total.home.minor, 161400);
  await assert.rejects(app.money.saveSettings(trip.id, { currency: "USD" }), /rates|home/);
});

test("conversion uses integer arithmetic, ties to even per sum, and checked overflow", () => {
  const rate = [{ currency: "USD", numerator: 1, denominator: 2 }];
  assert.equal(G.convertAmount({ currency: "USD", minor: 1 }, "INR", rate).minor, 0);
  assert.equal(G.convertAmount({ currency: "USD", minor: 3 }, "INR", rate).minor, 2);
  assert.equal(G.convertAmount({ currency: "USD", minor: 5 }, "INR", rate).minor, 2);
  assert.equal(G.sumMoney([1, 1].map((minor) => ({ value: { state: "done", direction: "out", amount: { currency: "USD", minor } } })), "INR", rate).home.minor, 0);
  assert.throws(() => G.convertAmount({ currency: "USD", minor: Number.MAX_SAFE_INTEGER }, "INR", [{ currency: "USD", numerator: 2, denominator: 1 }]), /exact range/);
  assert.throws(() => G.sumMoney([Number.MAX_SAFE_INTEGER, 1].map((minor) => ({ value: { state: "done", direction: "out", amount: { currency: "INR", minor } } })), "INR"), /exact range/);
});

test("budgets select a journey, category and inclusive day range; unknown conversion withholds a balance", async () => {
  const { app, trip } = await setup();
  await app.money.createExpense(trip.id, { amount: "100", occurredOn: "2026-10-01", categoryName: "Food" });
  await app.money.createExpense(trip.id, { amount: "20", direction: "in", occurredOn: "2026-10-02", categoryName: "Food" });
  await app.money.createExpense(trip.id, { amount: "300", occurredOn: "2026-10-03", categoryName: "Stay" });
  const a = await app.money.saveBudget(trip.id, { amount: "200", categoryName: "Food", first: "2026-10-01", last: "2026-10-31" });
  const b = await app.money.saveBudget(trip.id, { amount: "120", first: "2026-10-01", last: "2026-10-01" });
  const reports = (await app.money.catalog(trip.id)).budgets;
  assert.equal(reports.find((row) => row.record.id === a.id).remaining.minor, 12000);
  assert.equal(reports.find((row) => row.record.id === b.id).remaining.minor, 2000);
  await assert.rejects(app.money.saveBudget(trip.id, { amount: "250", categoryName: "Food", first: "2026-10-01", last: "2026-10-31" }), /already covers/);
  await app.money.createExpense(trip.id, { amount: "1", currency: "EUR", occurredOn: "2026-10-02", categoryName: "Food" });
  assert.equal((await app.money.catalog(trip.id)).budgets.find((row) => row.record.id === a.id).remaining, undefined);
  await assert.rejects(app.money.saveBudget(undefined, { amount: "20", currency: "USD" }), /span/);
  const everyday = await app.money.saveBudget(undefined, { amount: "20", currency: "USD", first: "2026-10-01", last: "2026-10-31" });
  assert.equal(everyday.owner, undefined);
});

test("money editors reject stale revisions; deletion undo restores links and never overwrites a later edit", async () => {
  const { app, trip } = await setup();
  const sum = await app.money.createExpense(trip.id, { amount: "10", note: "Taxi", categoryName: "Transport" });
  const plan = await app.itinerary.create(trip.id, { title: "Station", startsAtLocal: "2026-10-19T10:00" });
  const saved = await app.money.saveEntry(trip.id, { state: "done", title: "Taxi", amount: "12", forId: plan.id, categoryName: "Transport", revision: sum.revision }, sum.id);
  await assert.rejects(app.money.saveEntry(trip.id, { state: "done", title: "Old taxi", amount: "13", revision: sum.revision }, sum.id), G.StaleGraphAction);
  const removed = await app.money.deleteExpense(sum.id); await app.money.restoreExpense(removed);
  assert.equal((await app.money.entry(sum.id)).forId, plan.id);
  assert.equal((await live(app, "category")).length, 1, "library categories outlive their last use");
  await assert.rejects(app.money.undo(saved.eventId), G.StaleGraphAction);
});

test("payment reminders honor their zone and vanish on payment; a day deadline creates none", async () => {
  const { app, trip } = await setup();
  const planned = await app.money.createPayable(trip.id, { title: "Stay", amount: "100", dueAtLocal: "2026-10-19T10:00", timeZone: "Asia/Kolkata", reminderMinutesBefore: 30 });
  await app.money.createPayable(trip.id, { title: "Guide", dueDate: "2026-10-19" });
  const now = Temporal.Instant.from("2026-10-19T04:15:00Z");
  const journey = await app.journeys.journey(trip.id, now);
  assert.equal(journey.reminders.filter((row) => row.kind === "payment").length, 1);
  await app.money.setPayablePaid(planned.id, true);
  assert.equal((await app.journeys.journey(trip.id, now)).reminders.filter((row) => row.kind === "payment").length, 0);
});

test("one failed payment or category creation leaves graph, links and history unchanged", async () => {
  const { app, trip } = await setup(); const before = await storedData(app);
  app.idb.fail({ operation: "put", store: "events", name: "QuotaExceededError" });
  await assert.rejects(app.money.createExpense(trip.id, { amount: "25", categoryName: "New category", place: "New place" }));
  assert.deepEqual(await storedData(app), before);
});

test("capture keeps explicit currency and exact decimal text, then all answers use the same totals", async () => {
  const { app, trip } = await setup();
  await say(app, trip.id, "$12.50 taxi");
  const expense = (await app.money.catalog(trip.id)).expenses[0].expense;
  assert.deepEqual(expense.sum, { currency: "USD", minor: 1250 });
  const journey = await app.journeys.journey(trip.id);
  assert.equal(journey.money.summary.actual, undefined);
  assert.deepEqual(journey.glance.money.total.currencies, [{ currency: "USD", minor: 1250 }]);
});

test("writes reject overflowing totals and balances before they can make a journey unreadable", async () => {
  const { app, trip } = await setup("USD");
  await app.money.createExpense(trip.id, { amount: "90071992547409.91" });
  const before = await storedData(app);
  await assert.rejects(app.money.createExpense(trip.id, { amount: "0.01" }), /exact range/);
  assert.deepEqual(await storedData(app), before);
  assert.equal((await app.money.catalog(trip.id)).summary.total.home.minor, Number.MAX_SAFE_INTEGER);
});

test("budget settings and deletes reject stale editors; budget undo restores the scoped record", async () => {
  const { app, trip } = await setup();
  const initial = (await app.money.catalog(trip.id)).settings;
  await app.money.saveSettings(trip.id, { currency: "INR", budgetAmount: "100", expected: initial });
  await assert.rejects(app.money.saveSettings(trip.id, { currency: "INR", budgetAmount: "200", expected: initial }), /changed/);
  const budget = await app.money.saveBudget(trip.id, { amount: "30", categoryName: "Food" });
  const edited = await app.money.saveBudget(trip.id, { id: budget.id, revision: budget.revision, amount: "40", categoryName: "Food" });
  await assert.rejects(app.money.deleteCategoryBudget(budget.id, budget.revision), G.StaleGraphAction);
  const eventId = await app.money.deleteCategoryBudget(edited.id, edited.revision);
  await app.money.undo(eventId);
  assert.equal((await app.money.catalog(trip.id)).budgets.find((row) => row.record.id === budget.id).record.data.limit.minor, 4000);
});

test("capture payment and its corrected amount commit and undo as one action", async () => {
  const { app, trip } = await setup();
  const payable = await app.money.createPayable(trip.id, { title: "Homestay", amount: "100", dueDate: "2026-10-19" });
  const before = (await live(app, "money"))[0];
  const paid = await app.money.setPayablePaid(payable.id, true, { amount: "120", revision: payable.revision });
  assert.equal(paid.sum.minor, 12000); assert.equal(paid.paid, true);
  await app.money.undo(paid.eventId);
  assert.deepEqual((await live(app, "money"))[0].data, before.data);
});

test("refunds and missing rates cannot hide overflowing subtotals; category allocations remain exact", async () => {
  const { app, trip } = await setup("USD");
  await app.money.createExpense(trip.id, { amount: "90071992547409.91", categoryName: "Stay" });
  await app.money.createExpense(trip.id, { amount: "1", direction: "in", categoryName: "Food" });
  const before = await storedData(app);
  await assert.rejects(app.money.createExpense(trip.id, { amount: "0.01", categoryName: "Stay" }), /exact range/);
  assert.deepEqual(await storedData(app), before);
  await app.money.saveBudget(trip.id, { amount: "90071992547409.91", categoryName: "Stay" });
  const budgeted = await storedData(app);
  await assert.rejects(app.money.saveBudget(trip.id, { amount: "0.01", categoryName: "Other" }), /exact range/);
  assert.deepEqual(await storedData(app), budgeted);
  assert.throws(() => G.sumMoney([Math.floor(Number.MAX_SAFE_INTEGER / 2), 1].map((minor) => ({ value: { state: "done", direction: "out", amount: { currency: "USD", minor } } })).concat([{ value: { state: "done", direction: "out", amount: { currency: "JPY", minor: 1 } } }]), "INR", [{ currency: "USD", numerator: 2, denominator: 1 }]), /exact range/);
});

test("capture previews a sum in its own currency and payment retains its exact stored amount", async () => {
  const { app, trip } = await setup();
  const payable = await app.money.createPayable(trip.id, { title: "Stay", currency: "USD", amount: "90071992547409.91" });
  const [candidate] = await app.acts.candidates({ verb: "paid", target: "Stay" }, trip.id);
  assert.equal(candidate.currency, "USD");
  const outcome = await app.acts.apply(candidate, trip.id);
  assert.deepEqual((await app.money.entry(payable.id)).sum, { currency: "USD", minor: Number.MAX_SAFE_INTEGER });
  await outcome.undo(); assert.equal((await app.money.entry(payable.id)).paid, false);
});

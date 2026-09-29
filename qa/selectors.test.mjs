// Unit tests for the derived values the UI is built on: packing progress, trip status,
// return reconciliation, money and trip-local dates. Pure functions, no database.
import assert from "node:assert/strict";
import test, { describe } from "node:test";

const { Application } = await import(new URL("../.build/qa-runtime.mjs", import.meta.url));
const S = Application.TripSelectors;

const at = "2026-09-01T00:00:00.000Z";
const trip = (overrides = {}) => ({
  id: "trip-1", name: "Lisbon", kind: "short", startDate: "2026-10-10", endDate: "2026-10-14",
  timeZone: "Europe/Lisbon", createdAt: at, updatedAt: at, ...overrides,
});
const snapshot = (overrides = {}) => ({
  tripId: "trip-1", preparationTasks: [], tasks: [], items: [], tripItems: [], itineraryEvents: [],
  goals: [], habits: [], habitCheckIns: [], journalEntries: [], encounters: [], people: [],
  placeVisits: [], places: [], documents: [], moneySettings: undefined, expenseCategories: [],
  categoryBudgets: [], expenses: [], payables: [], defaultCurrency: "EUR", ...overrides,
});
const item = (id, name, category = "Electronics") => ({ id, name, category, createdAt: at, updatedAt: at });
const tripItem = (itemId, state, extra = {}) => ({
  id: `ti-${itemId}`, tripId: "trip-1", itemId, state, quantity: 1, acquiredDuringTrip: false, createdAt: at, updatedAt: at, ...extra,
});
const withItems = (states) => {
  const items = Object.keys(states).map((name) => item(name, name));
  return { items, tripItems: Object.entries(states).map(([name, state]) => tripItem(name, state)) };
};
const noonOn = (date, zoneOffset = "Z") => new Date(`${date}T12:00:00${zoneOffset}`);

describe("packing", () => {
  test("counts every state and measures departure readiness", () => {
    const packing = S.selectPacking(withItems({ charger: "need", passport: "ready", socks: "packed", phone: "with-me" }));
    assert.deepEqual(packing.summary.counts, { need: 1, ready: 1, packed: 1, "with-me": 1, "return-packed": 0, home: 0 });
    assert.equal(packing.summary.notPacked, 2);
    assert.equal(packing.summary.departureReady, 2);
    assert.equal(packing.summary.completionPercent, 50);
  });

  test("keeps the order things were written in", () => {
    const tripItems = [
      tripItem("zebra", "need", { createdAt: "2026-09-01T00:00:00.001Z" }),
      tripItem("apple", "packed", { createdAt: "2026-09-01T00:00:00.003Z" }),
      tripItem("mango", "need", { createdAt: "2026-09-01T00:00:00.002Z" }),
    ];
    const packing = S.selectPacking({ items: ["zebra", "apple", "mango"].map((id) => item(id, id)), tripItems });
    assert.deepEqual(packing.entries.map((entry) => entry.item.name), ["zebra", "mango", "apple"]);
  });

  test("undecided (maybe) things are listed but never counted", () => {
    const tripItems = [tripItem("a", "need"), tripItem("b", "packed"), tripItem("c", "need", { maybe: true })];
    const packing = S.selectPacking({ items: ["a", "b", "c"].map((id) => item(id, id)), tripItems });
    assert.equal(packing.entries.length, 3);
    assert.equal(packing.summary.total, 2);
    assert.equal(packing.summary.notPacked, 1);
    const status = S.selectTripStatus(snapshot({ items: ["a", "b", "c"].map((id) => item(id, id)), tripItems }), trip(), noonOn("2026-10-01"));
    assert.equal(status.packingOutstanding, 1);
  });

  test("drops trip items whose permanent item no longer exists", () => {
    const packing = S.selectPacking({ items: [item("a", "A")], tripItems: [tripItem("a", "need"), tripItem("ghost", "need")] });
    assert.equal(packing.entries.length, 1);
  });

  test("marks which library items are already on the trip", () => {
    const packing = S.selectPacking({ items: [item("a", "A"), item("b", "B")], tripItems: [tripItem("a", "need")] });
    assert.deepEqual(packing.library.map(({ item, onTrip }) => [item.id, onTrip]), [["a", true], ["b", false]]);
  });

  test("an empty trip is 0% ready, not NaN", () => {
    assert.equal(S.selectPacking({ items: [], tripItems: [] }).summary.completionPercent, 0);
  });
});

describe("trip status", () => {
  test("an upcoming trip with nothing planned has not started", () => {
    const status = S.selectTripStatus(snapshot(), trip(), noonOn("2026-10-01"));
    assert.equal(status.phase, "departure");
    assert.equal(status.status, "not-started");
  });

  test("unpacked items make departure need attention", () => {
    const status = S.selectTripStatus(snapshot(withItems({ charger: "need", socks: "packed" })), trip(), noonOn("2026-10-01"));
    assert.equal(status.status, "needs-attention");
    assert.equal(status.packingOutstanding, 1);
    assert.deepEqual(status.issues, ["1 item not departure-ready"]);
  });

  test("everything packed means ready to leave", () => {
    const status = S.selectTripStatus(snapshot(withItems({ charger: "packed", socks: "packed" })), trip(), noonOn("2026-10-01"));
    assert.equal(status.status, "ready");
  });

  test("during the trip, packed-but-not-confirmed items need attention", () => {
    const status = S.selectTripStatus(snapshot(withItems({ charger: "packed", phone: "with-me" })), trip(), noonOn("2026-10-11"));
    assert.equal(status.phase, "active");
    assert.equal(status.packingOutstanding, 1);
  });

  test("the last day is the return phase and counts what is still out", () => {
    const status = S.selectTripStatus(snapshot(withItems({ phone: "with-me", socks: "return-packed" })), trip(), noonOn("2026-10-14"));
    assert.equal(status.phase, "return");
    assert.equal(status.packingOutstanding, 1);
    assert.equal(status.status, "needs-attention");
  });

  test("after the trip, anything not confirmed home keeps it open", () => {
    const open = S.selectTripStatus(snapshot(withItems({ phone: "return-packed" })), trip(), noonOn("2026-10-20"));
    assert.equal(open.phase, "closure");
    assert.equal(open.status, "needs-attention");
    const done = S.selectTripStatus(snapshot(withItems({ phone: "home" })), trip(), noonOn("2026-10-20"));
    assert.equal(done.status, "complete");
  });

  test("a task due before departure counts only once it is due by then", () => {
    const tasks = [
      { id: "t1", tripId: "trip-1", title: "Visa", completed: false, dueAt: "2026-10-05T09:00:00.000Z", createdAt: at, updatedAt: at },
      { id: "t2", tripId: "trip-1", title: "Souvenirs", completed: false, dueAt: "2026-10-12T09:00:00.000Z", createdAt: at, updatedAt: at },
    ];
    const status = S.selectTripStatus(snapshot({ tasks }), trip(), noonOn("2026-10-01"));
    assert.equal(status.tasksOutstanding, 1);
  });
});

describe("return", () => {
  test("reconciles only what actually left home", () => {
    const result = S.selectReturn(
      snapshot(withItems({ spare: "need", phone: "with-me", socks: "return-packed", book: "home", charger: "packed" })),
      trip(), noonOn("2026-10-14"),
    );
    assert.equal(result.summary.trackedItems, 4);
    assert.equal(result.summary.home, 1);
    assert.equal(result.summary.reconciliationPercent, 25);
    assert.deepEqual(result.notCarried.map((entry) => entry.item.name), ["spare"]);
    assert.equal(result.summary.clear, false);
  });

  test("is clear once everything is home and nothing is owed", () => {
    const result = S.selectReturn(snapshot(withItems({ phone: "home", book: "home" })), trip(), noonOn("2026-10-14"));
    assert.equal(result.summary.clear, true);
    assert.equal(result.summary.reconciliationPercent, 100);
  });
});

describe("money", () => {
  const categories = [{ id: "food", name: "Food", createdAt: at, updatedAt: at }];
  const expense = (id, amount, occurredOn, categoryId) => ({ id, tripId: "trip-1", amount, occurredOn, ...(categoryId ? { categoryId } : {}), createdAt: at, updatedAt: at });

  test("remaining budget, uncategorised spend and category summaries", () => {
    const money = S.selectMoneySummary(snapshot({
      moneySettings: { tripId: "trip-1", currency: "EUR", budgetAmount: 500, createdAt: at, updatedAt: at },
      expenseCategories: categories,
      categoryBudgets: [{ id: "b1", tripId: "trip-1", categoryId: "food", amount: 200, createdAt: at, updatedAt: at }],
      expenses: [expense("e1", 120, "2026-10-11", "food"), expense("e2", 30, "2026-10-11")],
    }), noonOn("2026-10-11"), "Europe/Lisbon");
    assert.equal(money.summary.actual, 150);
    assert.equal(money.summary.remaining, 350);
    assert.equal(money.uncategorizedActual, 30);
    assert.equal(money.categorySummaries[0].remaining, 80);
    assert.equal(money.currencyLocked, true);
  });

  test("spent today uses the trip's date, not the device's", () => {
    // 20:00 UTC on the 11th is already the 12th in Kolkata.
    const money = S.selectMoneySummary(snapshot({ expenses: [expense("e1", 10, "2026-10-12")] }), new Date("2026-10-11T20:00:00Z"), "Asia/Kolkata");
    assert.equal(money.summary.spentToday, 10);
  });

  test("with no budget there is no remaining figure", () => {
    const money = S.selectMoneySummary(snapshot(), noonOn("2026-10-11"), "UTC");
    assert.equal(money.summary.remaining, undefined);
    assert.equal(money.settings.currency, "EUR");
  });
});

describe("travel and trip-local time", () => {
  test("day numbers follow the trip's time zone", () => {
    const tokyo = trip({ startDate: "2026-10-12", endDate: "2026-10-14", timeZone: "Asia/Tokyo" });
    // 16:00 UTC on the 11th is already 01:00 on the 12th in Tokyo: day 1 has begun.
    const travel = S.selectTravel(snapshot(), tokyo, new Date("2026-10-11T16:00:00Z"));
    assert.equal(travel.context.status, "active");
    assert.equal(travel.context.dayNumber, 1);
    assert.equal(travel.context.dayCount, 3);
  });

  test("splits items into what needs attention and what is with you", () => {
    const travel = S.selectTravel(snapshot(withItems({ a: "need", b: "packed", c: "with-me" })), trip(), noonOn("2026-10-11"));
    assert.equal(travel.summary.itemAttentionCount, 2);
    assert.equal(travel.summary.withMeCount, 1);
  });

  test("a reminder shows from its trigger until the event starts", () => {
    const event = { id: "ev", tripId: "trip-1", title: "Train", startsAt: "2026-10-11T12:00:00.000Z", personIds: [], documentIds: [], expenseIds: [], completed: false, reminderMinutesBefore: 30, createdAt: at, updatedAt: at };
    const before = S.selectTravel(snapshot({ itineraryEvents: [event] }), trip(), new Date("2026-10-11T11:20:00Z"));
    const during = S.selectTravel(snapshot({ itineraryEvents: [event] }), trip(), new Date("2026-10-11T11:45:00Z"));
    assert.equal(before.activeReminders.length, 0);
    assert.equal(during.activeReminders.length, 1);
    assert.equal(during.activeReminders[0].minutesUntilStart, 15);
  });

  test("a weekly habit stays satisfied for the whole ISO week", () => {
    const habit = { id: "h", tripId: "trip-1", title: "Call home", cadence: "weekly", createdAt: at, updatedAt: at };
    const checkIn = { id: "c", tripId: "trip-1", habitId: "h", date: "2026-10-12", createdAt: at }; // Monday
    const travel = S.selectTravel(snapshot({ habits: [habit], habitCheckIns: [checkIn] }), trip({ endDate: "2026-10-20" }), noonOn("2026-10-16"));
    assert.equal(travel.habits[0].satisfied, true);
  });
});

describe("tasks", () => {
  test("open first, then important, then soonest due", () => {
    const task = (id, extra) => ({ id, tripId: "trip-1", title: id, completed: false, createdAt: at, updatedAt: at, ...extra });
    const tasks = S.selectTasks({ tasks: [
      task("done", { completed: true, priority: "important" }),
      task("later", { dueAt: "2026-10-12T10:00:00.000Z" }),
      task("urgent", { priority: "important" }),
      task("sooner", { dueAt: "2026-10-11T10:00:00.000Z" }),
    ] });
    assert.deepEqual(tasks.items.map((entry) => entry.id), ["urgent", "sooner", "later", "done"]);
    assert.equal(tasks.summary.importantOutstanding, 1);
  });
});

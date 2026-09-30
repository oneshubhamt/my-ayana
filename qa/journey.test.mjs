// How a journey reads at any moment: the phase and what a tap means in it, the belongings
// list, readiness, the timeline and who is expected, each part at a glance, money, and
// trip-local time. Pure functions over plain records; no database.
import assert from "node:assert/strict";
import test, { describe } from "node:test";
import { Application, at, belongings, item, noon, plan, snapshot, task, trip, tripItem } from "./support/app.mjs";

const S = Application.TripSelectors;
const journey = (records, date, onTrip = trip()) => Application.selectJourney(snapshot(records), onTrip, noon(date), { allTripItems: records.tripItems ?? [] });

describe("moments", () => {
  test("the phase follows the journey's calendar, with the last day as the return", () => {
    const lisbon = trip();
    assert.deepEqual(["2026-10-01", "2026-10-10", "2026-10-12", "2026-10-14", "2026-10-15"].map((date) => Application.journeyPhase(lisbon, date)), ["before", "away", "away", "return", "after"]);
  });

  test("each moment has one meaningful tap, and tapping again undoes it", () => {
    const taps = [["need", "pack", "packed"], ["packed", "pack", "need"], ["packed", "away", "with-me"], ["with-me", "away", "packed"],
      ["with-me", "return", "return-packed"], ["return-packed", "return", "with-me"], ["packed", "return", "return-packed"], ["return-packed", "home", "home"], ["home", "home", "return-packed"]];
    for (const [from, mode, to] of taps) assert.equal(Application.toggledState(from, mode), to, `${from} in ${mode}`);
    assert.equal(Application.toggledState("need", "return"), undefined, "things that never left home are left alone");
  });

  test("the day and the countdown follow the journey's time zone, not the device's", () => {
    const tokyo = trip({ startDate: "2026-10-12", endDate: "2026-10-14", timeZone: "Asia/Tokyo" });
    // 16:00 UTC on the 11th is already 01:00 on the 12th in Tokyo: day 1 has begun.
    const model = Application.selectJourney(snapshot(), tokyo, new Date("2026-10-11T16:00:00Z"), { allTripItems: [] });
    assert.deepEqual([model.phase, model.dayNumber, model.dayCount], ["away", 1, 3]);
    assert.equal(journey({}, "2026-10-03").daysUntil, 7);
  });

  test("home focuses on the journey you're on, else one still coming home, else the next", () => {
    const make = (id, startDate, endDate) => trip({ id, startDate, endDate });
    const active = make("active", "2026-10-10", "2026-10-14");
    const next = make("next", "2026-11-01", "2026-11-05");
    const recent = make("recent", "2026-10-01", "2026-10-05");
    assert.equal(Application.selectFocusTrip([next, active, recent], noon("2026-10-12"), new Set()).id, "active");
    assert.equal(Application.selectFocusTrip([next, recent], noon("2026-10-12"), new Set(["recent"])).id, "recent");
    assert.equal(Application.selectFocusTrip([next, recent], noon("2026-10-12"), new Set()).id, "next");
  });
});

describe("belongings", () => {
  test("the list is shaped by the moment: what to pack, what to bring home, what never left", () => {
    const records = belongings({ a: "need", b: "packed", c: "with-me", d: "home" });
    const before = journey(records, "2026-10-01");
    assert.equal(before.things.mode, "pack");
    assert.deepEqual(before.things.pending.map((entry) => entry.item.id), ["a"]);
    assert.equal(before.things.percent, 75);
    const back = journey(records, "2026-10-14");
    assert.equal(back.things.mode, "return");
    assert.deepEqual(back.things.pending.map((entry) => entry.item.id).sort(), ["b", "c"]);
    assert.deepEqual(back.things.aside.map((entry) => entry.item.id), ["a"]);
  });

  test("keeps the written order, lists maybes without counting them, and drops things that no longer exist", () => {
    const tripItems = [
      tripItem("zebra", "need", { createdAt: "2026-09-01T00:00:00.001Z" }),
      tripItem("apple", "packed", { createdAt: "2026-09-01T00:00:00.003Z" }),
      tripItem("mango", "need", { createdAt: "2026-09-01T00:00:00.002Z", maybe: true }),
      tripItem("ghost", "need"),
    ];
    const packing = S.selectPacking({ items: ["zebra", "apple", "mango"].map((id) => item(id)), tripItems });
    assert.deepEqual(packing.entries.map((entry) => entry.item.name), ["zebra", "mango", "apple"]);
    assert.deepEqual([packing.summary.total, packing.summary.notPacked], [2, 1]);
    assert.equal(S.selectPacking({ items: [], tripItems: [] }).summary.completionPercent, 0, "an empty journey is 0% ready, not NaN");
  });

  test("groups follow the order they were first written; still-to-get counts only while packing", () => {
    const entry = (id, category, state, extra = {}) => ({ item: item(id, { category }), tripItem: tripItem(id, state, { createdAt: `2026-09-01T00:00:00.00${id.length}Z`, ...extra }) });
    const catalog = { entries: [entry("w", "Food", "need", { toGet: true }), entry("bb", "Bedding", "packed"), entry("ccc", "Bedding", "need", { maybe: true })] };
    const view = Application.selectThings(catalog, "pack");
    assert.deepEqual(view.groups.map((group) => [group.name, group.total, group.entries.length]), [["Food", 1, 1], ["Bedding", 1, 2]]);
    assert.equal(view.toGet.length, 1);
    assert.equal(Application.selectThings(catalog, "away").toGet.length, 0);
  });

  test("suggests essentials first, then what usually comes along", () => {
    const items = [item("passport", { essential: true }), item("kite"), item("hat")];
    const history = [{ tripId: "old1", itemId: "hat" }, { tripId: "old2", itemId: "hat" }, { tripId: "trip-1", itemId: "kite" }];
    assert.deepEqual(Application.selectSuggestions(items, history, "trip-1").map((entry) => [entry.item.id, entry.reason]), [["passport", "essential"], ["hat", "frequent"]]);
  });
});

describe("readiness", () => {
  // The journey's status through its life: what still needs you before, during and after.
  const status = (states, date, extra = {}) => S.selectTripStatus(snapshot({ ...belongings(states), ...extra }), trip(), noon(date));

  test("before leaving: nothing planned, something unpacked, all packed", () => {
    assert.deepEqual([status({}, "2026-10-01").phase, status({}, "2026-10-01").status], ["departure", "not-started"]);
    const unpacked = status({ charger: "need", socks: "packed" }, "2026-10-01");
    assert.deepEqual([unpacked.status, unpacked.packingOutstanding], ["needs-attention", 1]);
    assert.equal(status({ charger: "packed", socks: "packed" }, "2026-10-01").status, "ready");
  });

  test("away, on the last day, and after: whatever hasn't come home keeps it open", () => {
    assert.equal(status({ charger: "packed", phone: "with-me" }, "2026-10-11").packingOutstanding, 1);
    const last = status({ phone: "with-me", socks: "return-packed" }, "2026-10-14");
    assert.deepEqual([last.phase, last.packingOutstanding], ["return", 1]);
    assert.deepEqual([status({ phone: "return-packed" }, "2026-10-20").status, status({ phone: "home" }, "2026-10-20").status], ["needs-attention", "complete"]);
  });

  test("a to-do counts before leaving only once it is due by then", () => {
    const tasks = [task("visa", { dueAt: "2026-10-05T09:00:00.000Z" }), task("souvenirs", { dueAt: "2026-10-12T09:00:00.000Z" })];
    assert.equal(status({}, "2026-10-01", { tasks }).tasksOutstanding, 1);
  });

  test("the last day: what is still open, and a calm all-clear", () => {
    const entry = (id, state, extra = {}) => ({ item: item(id), tripItem: tripItem(id, state, extra) });
    const open = Application.selectLeaving({
      tasks: [task("t"), task("u", { completed: true })],
      payables: [{ id: "p", paid: false, amount: 3200 }, { id: "q", paid: true, amount: 50 }],
    }, { entries: [entry("a", "with-me"), entry("b", "return-packed"), entry("c", "with-me", { maybe: true }), entry("d", "need")] });
    assert.deepEqual(open, { toPack: 1, unpaid: 1, unpaidAmount: 3200, openTasks: 1, clear: false });
    assert.equal(Application.selectLeaving({ tasks: [], payables: [] }, { entries: [entry("b", "return-packed"), entry("d", "need")] }).clear, true, "things that never left home don't hold you back");
  });
});

describe("the timeline", () => {
  test("groups by the journey's local day, puts what's overdue first, and finds what's next", () => {
    const model = journey({
      itineraryEvents: [plan("tram", "2026-10-12T15:00:00Z"), plan("fado", "2026-10-12T20:00:00Z"), plan("yesterday", "2026-10-11T10:00:00Z")],
      tasks: [task("postcards"), task("late", { dueAt: "2026-10-11T09:00:00Z" })],
    }, "2026-10-12");
    assert.deepEqual(model.timeline.map((group) => group.key), ["overdue", "day", "anytime"]);
    assert.deepEqual(model.timeline[1].entries.map((entry) => entry.id), ["tram", "fado"]);
    assert.equal(model.next.id, "late");
  });

  test("a stay sits on each of its days, and what's next prefers a plan with a time", () => {
    const stay = plan("stay", "2026-10-10T23:00:00.000Z", { allDay: true, endDate: "2026-10-13" });
    const model = journey({ itineraryEvents: [stay, plan("tram", "2026-10-12T15:00:00Z")] }, "2026-10-12");
    const spans = model.timeline.filter((group) => group.key === "day").map((group) => `${group.date}:${group.entries.find((entry) => entry.id === "stay")?.span?.day}`);
    assert.deepEqual(spans, ["2026-10-12:2", "2026-10-13:3"], "from today on");
    assert.equal(model.next.id, "tram");
  });

  test("a reminder shows from its moment until the plan starts", () => {
    const train = plan("train", "2026-10-11T12:00:00.000Z", { reminderMinutesBefore: 30 });
    const at = (time) => S.selectTravel(snapshot({ itineraryEvents: [train] }), trip(), new Date(`2026-10-11T${time}:00Z`)).activeReminders;
    assert.equal(at("11:20").length, 0);
    assert.equal(at("11:45")[0].minutesUntilStart, 15);
    assert.equal(at("12:05").length, 0);
  });

  test("expected: people in open plans not yet met, each once, at their soonest plan", () => {
    const expected = Application.selectExpected({
      itineraryEvents: [
        plan("coffee", "2026-10-02T04:30:00.000Z", { personIds: ["ana", "joe"] }),
        plan("meet", "2026-10-01T18:30:00.000Z", { allDay: true, personIds: ["ana"] }),
        plan("old", "2026-09-30T04:30:00.000Z", { personIds: ["kim"], completed: true }),
      ],
      people: [{ id: "ana", name: "Ana" }, { id: "joe", name: "Joe" }, { id: "kim", name: "Kim" }],
      encounters: [{ personId: "joe" }],
    }, { timeZone: "Asia/Kolkata" }, "2026-10-02");
    assert.deepEqual(expected.map((person) => [person.id, person.planId, person.allDay, person.isToday]), [["ana", "meet", true, true]]);
  });
});

describe("each part at a glance", () => {
  const hampi = trip({ id: "t1", name: "Hampi", startDate: "2026-09-28", endDate: "2026-10-03", timeZone: "Asia/Kolkata" });
  const stamp = "2026-09-28T04:00:00.000Z";
  const glance = Application.selectGlance(snapshot({
    itineraryEvents: [plan("coracle", "2026-10-01T03:30:00.000Z", { tripId: "t1" })],
    tasks: [task("call home", { dueAt: "2026-09-30T18:30:00.000Z" })],
    payables: [{ id: "p1", tripId: "t1", title: "Homestay", amount: 3200, dueDate: "2026-10-02", paid: false }],
    expenses: [
      { id: "x1", tripId: "t1", amount: 450, occurredOn: "2026-09-30", categoryId: "c1" },
      { id: "x2", tripId: "t1", amount: 120, occurredOn: "2026-09-29", categoryId: "c2" },
      { id: "x3", tripId: "t1", amount: 800, occurredOn: "2026-09-30", categoryId: "c1" },
    ],
    expenseCategories: [{ id: "c1", name: "Transport" }, { id: "c2", name: "Food" }, { id: "c3", name: "Stay" }],
    categoryBudgets: [{ id: "b1", tripId: "t1", categoryId: "c3", amount: 5000 }],
    moneySettings: { tripId: "t1", currency: "INR", budgetAmount: 10000 },
    goals: [{ id: "g1", title: "Vittala at sunset", completed: true }],
    habitCheckIns: [{ id: "h1c", habitId: "h1", date: "2026-09-28" }, { id: "h2c", habitId: "h1", date: "2026-09-30" }],
    people: [{ id: "n1", name: "Lakshmi" }],
    encounters: [{ id: "en1", personId: "n1", context: "runs the homestay", createdAt: stamp }, { id: "en2", personId: "n1", createdAt: stamp }],
    places: [{ id: "pl1", name: "Mango Tree" }],
    placeVisits: [{ id: "pv1", placeId: "pl1", createdAt: stamp }],
  }), hampi, "2026-09-30", [{ habit: { id: "h1", title: "Stretch", cadence: "daily" }, satisfied: true, due: true, periodLabel: "Today" }]);

  test("days carry what falls on them, on their local day, and what was spent", () => {
    const byDate = Object.fromEntries(glance.days.map((day) => [day.date, day]));
    assert.equal(glance.days.length, 6);
    assert.equal(byDate["2026-10-01"].count, 2, "a plan, and a to-do due at local midnight");
    assert.equal(byDate["2026-10-02"].count, 1, "a payment on its due day");
    assert.deepEqual([byDate["2026-09-30"].spent, byDate["2026-09-30"].isToday, byDate["2026-09-29"].isPast], [1250, true, true]);
  });

  test("money: spent, budget, still to pay, and where it went", () => {
    assert.deepEqual([glance.money.spent, glance.money.budget, glance.money.toPay], [1370, 10000, 3200]);
    assert.deepEqual(glance.money.categories.map((category) => [category.name, category.amount, category.budget]), [["Transport", 1250, undefined], ["Food", 120, undefined], ["Stay", 0, 5000]]);
  });

  test("rhythm and company: a dot for each day so far; each person once, with how you met", () => {
    assert.deepEqual(glance.rhythm.habits[0].days, [true, false, true]);
    assert.deepEqual(glance.rhythm.goals, [{ id: "g1", title: "Vittala at sunset", done: true }]);
    assert.deepEqual(glance.company.people, [{ id: "n1", name: "Lakshmi", context: "runs the homestay" }]);
    assert.deepEqual(glance.company.places, [{ id: "pl1", name: "Mango Tree" }]);
  });
});

describe("money and rhythm over time", () => {
  const expense = (id, amount, occurredOn, categoryId) => ({ id, tripId: "trip-1", amount, occurredOn, ...(categoryId ? { categoryId } : {}), createdAt: at, updatedAt: at });

  test("what is left of the budget, overall and by category, including uncategorised spending", () => {
    const money = S.selectMoneySummary(snapshot({
      moneySettings: { tripId: "trip-1", currency: "EUR", budgetAmount: 500 },
      expenseCategories: [{ id: "food", name: "Food", createdAt: at, updatedAt: at }],
      categoryBudgets: [{ id: "b1", tripId: "trip-1", categoryId: "food", amount: 200 }],
      expenses: [expense("e1", 120, "2026-10-11", "food"), expense("e2", 30, "2026-10-11")],
    }), noon("2026-10-11"), "Europe/Lisbon");
    assert.deepEqual([money.summary.actual, money.summary.remaining, money.uncategorizedActual, money.categorySummaries[0].remaining], [150, 350, 30, 80]);
    assert.equal(S.selectMoneySummary(snapshot(), noon("2026-10-11"), "UTC").summary.remaining, undefined, "no budget, no remaining figure");
  });

  test("spent today is the journey's today: 20:00 UTC on the 11th is the 12th in Kolkata", () => {
    const money = S.selectMoneySummary(snapshot({ expenses: [expense("e1", 10, "2026-10-12")] }), new Date("2026-10-11T20:00:00Z"), "Asia/Kolkata");
    assert.equal(money.summary.spentToday, 10);
  });

  test("a weekly habit, kept on Monday, stays kept for the whole week", () => {
    const habit = { id: "h", tripId: "trip-1", title: "Call home", cadence: "weekly" };
    const travel = S.selectTravel(snapshot({ habits: [habit], habitCheckIns: [{ id: "c", tripId: "trip-1", habitId: "h", date: "2026-10-12" }] }), trip({ endDate: "2026-10-20" }), noon("2026-10-16"));
    assert.equal(travel.habits[0].satisfied, true);
  });
});

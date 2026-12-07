// How a journey reads at any moment: the phase and what a tap means in it, the belongings
// list, readiness, the timeline and who is expected, each part at a glance, money, and
// trip-local time. Pure functions over plain records; no database.
import assert from "node:assert/strict";
import test, { describe } from "node:test";
import { Application, at, belongings, item, noon, plan, snapshot, task, trip, tripItem } from "./support/app.mjs";
import { forAll } from "./support/property.mjs";

const S = Application.TripSelectors;
const STATES = ["need", "ready", "packed", "with-me", "return-packed", "home"];
const MODES = ["pack", "away", "return", "home"];
const ZONES = ["Asia/Kolkata", "Europe/Lisbon", "America/Los_Angeles", "Pacific/Kiritimati", "Pacific/Pago_Pago", "Asia/Kathmandu", "Australia/Lord_Howe", "UTC"];
const journey = (records, date, onTrip = trip()) => Application.selectJourney(snapshot(records), onTrip, noon(date), { allTripItems: records.tripItems ?? [] });

describe("moments", () => {
  test("the phase follows the journey's calendar, with the last day as the return", () => {
    const lisbon = trip();
    assert.deepEqual(["2026-10-01", "2026-10-10", "2026-10-12", "2026-10-14", "2026-10-15"].map((date) => Application.journeyPhase(lisbon, date)), ["before", "away", "away", "return", "after"]);
  });

  test("the day and the countdown follow the journey's time zone, not the device's", () => {
    const tokyo = trip({ startDate: "2026-10-12", endDate: "2026-10-14", timeZone: "Asia/Tokyo" });
    // 16:00 UTC on the 11th is already 01:00 on the 12th in Tokyo: day 1 has begun.
    const model = Application.selectJourney(snapshot(), tokyo, Temporal.Instant.from("2026-10-11T16:00:00Z"), { allTripItems: [] });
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
    for (const day of ["2026-10-01", "2026-10-11", "2026-10-14", "2026-10-20"]) {
      const lost = status({ phone: "lost" }, day);
      assert.equal(lost.packingOutstanding, 1); assert.equal(lost.status, "needs-attention");
    }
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
    assert.equal(open.pending.home.minor, 320000);
    const { pending, ...counts } = open;
    assert.deepEqual(counts, { toPack: 1, unpaid: 1, unpaidAmount: 3200, openTasks: 1, clear: false });
    assert.equal(Application.selectLeaving({ tasks: [], payables: [] }, { entries: [entry("b", "return-packed"), entry("d", "need")] }).clear, true, "things that never left home don't hold you back");
    const lost = Application.selectLeaving({ tasks: [], payables: [] }, { entries: [entry("phone", "lost")] });
    assert.equal(lost.toPack, 1); assert.equal(lost.clear, false, "A lost belonging cannot give an all-clear.");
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
    const at = (time) => S.selectTravel(snapshot({ itineraryEvents: [train] }), trip(), Temporal.Instant.from(`2026-10-11T${time}:00Z`)).activeReminders;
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
    const money = S.selectMoneySummary(snapshot({ expenses: [expense("e1", 10, "2026-10-12")] }), Temporal.Instant.from("2026-10-11T20:00:00Z"), "Asia/Kolkata");
    assert.equal(money.summary.spentToday, 10);
  });

});

describe("laws", () => {
  // The journey's belongings move along one line: need, ready, packed, with me, packed for
  // home, home. Each moment splits that line at its target: what is before it is still to
  // do, the target and after are done. A tap crosses the split one way, the next tap back.
  test("in every moment, a tap moves a thing across the split and the next tap undoes it (all 24 cases)", () => {
    const rank = (state) => STATES.indexOf(state);
    for (const mode of MODES) {
      const { target, undo, pending, done } = Application.THINGS_MODES[mode];
      assert.deepEqual(done, STATES.filter((state) => rank(state) >= rank(target)), `${mode}: done is everything from the target on`);
      assert.ok(pending.every((state) => rank(state) < rank(target)), `${mode}: pending comes before the target`);
      assert.ok(pending.includes(undo), `${mode}: undoing lands back among what is pending`);
      for (const state of STATES) {
        const next = Application.toggledState(state, mode);
        if (pending.includes(state)) assert.equal(next, target, `${mode}: ${state} is done by one tap`);
        else if (state === target) assert.equal(next, undo, `${mode}: the target is undone by one tap`);
        else assert.equal(next, undefined, `${mode}: ${state} is not this moment's to change`);
        if (next !== undefined) assert.equal(Application.toggledState(Application.toggledState(next, mode), mode), next, `${mode}: taps alternate`);
      }
    }
  });

  test("the belongings view partitions the list, and its counts add up", async () => {
    await forAll((gen) => ({
      mode: gen.pick(MODES),
      entries: gen.list((g) => ({ state: g.pick(STATES), group: g.pick(["Clothing", "Bedding", "Food", ""]), maybe: g.bool(0.2) }), 0),
    }), ({ mode, entries }) => {
      const catalog = { entries: entries.map((entry, index) => ({ item: item(`i${index}`, { category: entry.group }), tripItem: tripItem(`i${index}`, entry.state, entry.maybe ? { maybe: true } : {}) })) };
      const view = Application.selectThings(catalog, mode);
      const ids = (list) => list.map((entry) => entry.item.id);
      const inView = view.groups.flatMap((group) => ids(group.entries));
      assert.deepEqual([...inView, ...ids(view.aside)].sort(), ids(catalog.entries).sort(), "every thing is in a group or set aside, once");
      assert.equal(view.total, view.pending.length + view.done.length);
      assert.equal(view.groups.reduce((sum, group) => sum + group.total, 0), view.total, "group totals add up to the total");
      assert.equal(view.groups.reduce((sum, group) => sum + group.done, 0), view.done.length);
      assert.ok(view.percent >= 0 && view.percent <= 100 && (view.total > 0 || view.percent === 0));
      assert.ok(![...view.pending, ...view.done].some((entry) => entry.tripItem.maybe), "a maybe is never counted");
    });
  });

  test("a plan sits on each of its days from today on, once, with its place in the span", async () => {
    const lisbon = trip({ startDate: "2026-10-10", endDate: "2026-10-20", timeZone: "Europe/Lisbon" });
    await forAll((gen) => ({
      today: gen.date("2026-10-10", "2026-10-20"),
      plans: gen.list((g) => {
        const start = g.date("2026-10-08", "2026-10-20");
        const allDay = g.bool();
        const hour = String(g.int(0, 23)).padStart(2, "0");
        const end = g.bool(0.4) ? g.date(start, "2026-10-22") : undefined;
        return { start, allDay, hour, end };
      }),
    }), ({ today, plans }) => {
      const events = plans.map((p, index) => plan(`p${index}`, Application.Time.localDateTimeToInstant(`${p.start}T${p.allDay ? "00" : p.hour}:00`, "Europe/Lisbon"), {
        ...(p.allDay ? { allDay: true } : {}), ...(p.end && p.end > p.start ? { endDate: p.end } : {}),
      }));
      const now = Application.Time.localDateTimeToInstant(`${today}T12:00`, "Europe/Lisbon");
      const days = Application.selectJourney(snapshot({ itineraryEvents: events }), lisbon, Temporal.Instant.from(now), { allTripItems: [] }).timeline.filter((group) => group.key === "day");
      assert.deepEqual(days.map((group) => group.date), [...new Set(days.map((group) => group.date))].sort(), "days are distinct and in order");
      events.forEach((event, index) => {
        const p = plans[index];
        const last = event.endDate ?? p.start;
        const expected = [];
        for (let date = p.start; date <= last; date = Application.Time.addDays(date, 1)) if (date >= today) expected.push(date);
        const found = days.flatMap((group) => group.entries.filter((entry) => entry.id === event.id).map((entry) => ({ date: group.date, span: entry.span })));
        assert.deepEqual(found.map((entry) => entry.date), expected, `${event.id} is on each of its days from today, once`);
        const length = Math.round((Date.parse(last) - Date.parse(p.start)) / 86_400_000) + 1;
        for (const { date, span } of found) {
          if (length === 1) assert.equal(span, undefined);
          else assert.deepEqual(span, { day: Math.round((Date.parse(date) - Date.parse(p.start)) / 86_400_000) + 1, of: length });
        }
      });
    });
  });

  test("money adds up: by category, overall, today, and against the budget", async () => {
    const categories = ["food", "stay", "transport"].map((id) => ({ id, name: id, createdAt: at, updatedAt: at }));
    await forAll((gen) => ({
      budget: gen.bool(0.7) ? gen.int(0, 50_000) : undefined,
      today: gen.date("2026-10-10", "2026-10-14"),
      expenses: gen.list((g) => ({ cents: g.int(1, 500_000), date: g.date("2026-10-08", "2026-10-16"), category: g.pick([...categories.map((c) => c.id), undefined]) })),
    }), ({ budget, today, expenses }) => {
      const records = expenses.map((e, index) => ({ id: `e${index}`, tripId: "trip-1", amount: e.cents / 100, occurredOn: e.date, ...(e.category ? { categoryId: e.category } : {}), createdAt: at, updatedAt: at }));
      const money = S.selectMoneySummary(snapshot({
        expenses: records, expenseCategories: categories,
        ...(budget !== undefined ? { moneySettings: { tripId: "trip-1", currency: "EUR", budgetAmount: budget, createdAt: at, updatedAt: at } } : {}),
      }), Temporal.Instant.from(`${today}T12:00:00Z`), "UTC");
      const cents = (value) => Math.round(value * 100);
      const total = expenses.reduce((sum, e) => sum + e.cents, 0);
      assert.equal(cents(money.summary.actual), total, "spent is the sum of what was spent");
      assert.equal(money.categorySummaries.reduce((sum, c) => sum + cents(c.actual), 0) + cents(money.uncategorizedActual), total, "categories and the uncategorised make up the whole");
      assert.equal(cents(money.summary.spentToday), expenses.filter((e) => e.date === today).reduce((sum, e) => sum + e.cents, 0));
      if (budget === undefined) assert.equal(money.summary.remaining, undefined);
      else assert.equal(cents(money.summary.remaining), budget * 100 - total, "what remains is the budget less what was spent");
    });
  });

  test("a journey's today is the date on a clock in its time zone, wherever the device is", async () => {
    await forAll((gen) => ({ instant: gen.int(Date.UTC(2020, 0, 1), Date.UTC(2032, 0, 1)), zone: gen.pick(ZONES) }), ({ instant, zone }) => {
      const oracle = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(instant));
      assert.equal(Application.Time.dateInTimeZone(instant, zone), oracle);
    }, { runs: 400 });
  });

  test("calendar arithmetic: days add up, and a week starts on the Monday on or before", async () => {
    await forAll((gen) => ({ date: gen.date("2020-01-01", "2032-12-31"), a: gen.int(-400, 400), b: gen.int(-400, 400) }), ({ date, a, b }) => {
      const T = Application.Time;
      assert.equal(T.addDays(T.addDays(date, a), b), T.addDays(date, a + b));
      const monday = T.startOfIsoWeek(date);
      assert.equal(new Date(`${monday}T00:00:00Z`).getUTCDay(), 1, "a Monday");
      const gap = (Date.parse(date) - Date.parse(monday)) / 86_400_000;
      assert.ok(gap >= 0 && gap <= 6, "on or before, within the week");
    }, { runs: 300 });
  });

  test("a weekly habit kept once is kept for exactly the days of that week", async () => {
    const long = trip({ startDate: "2026-10-01", endDate: "2026-11-30" });
    await forAll((gen) => ({ kept: gen.date("2026-10-01", "2026-11-30"), asked: gen.date("2026-10-01", "2026-11-30") }), ({ kept, asked }) => {
      const habit = { id: "h", tripId: "trip-1", title: "Call home", cadence: "weekly", createdAt: at, updatedAt: at };
      const travel = S.selectTravel(snapshot({ habits: [habit], habitCheckIns: [{ id: "c", tripId: "trip-1", habitId: "h", date: kept, createdAt: at }] }), long, noon(asked));
      const sameWeek = Application.Time.startOfIsoWeek(kept) === Application.Time.startOfIsoWeek(asked);
      assert.equal(travel.habits[0].satisfied, sameWeek);
    }, { runs: 300 });
  });
});

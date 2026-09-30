// What you do in Ayana, through the same services the screens call, over the real data
// layer: the + bar, filling and ticking a journey's things, the written list, plans and the
// people in them, intentions, money, and the inbox.
import assert from "node:assert/strict";
import test, { describe } from "node:test";
import { Application, everything, freshApp, say, packingOf } from "./support/app.mjs";

// Wednesday 30 September 2026, 09:00 in Kolkata, on the third day of a journey.
const now = new Date("2026-09-30T03:30:00Z");
async function journey(overrides = {}) {
  const app = freshApp();
  const trip = await app.trips.create({ name: "Hampi", kind: "short", startDate: "2026-09-28", endDate: "2026-10-03", timeZone: "Asia/Kolkata", ...overrides });
  return { app, trip };
}
const things = async (app, tripId) => (await packingOf(app, tripId)).entries;
const named = async (app, tripId) => Object.fromEntries((await things(app, tripId)).map((entry) => [entry.item.name, entry]));

describe("the + bar keeps what it understood, where it belongs", () => {
  // Each phrase, and what should be stored for it. Parsing alone is covered by capture.test;
  // this checks the whole way to the database.
  const cases = [
    ["2 t-shirts", async (app, trip) => {
      const { "T-shirts": entry } = await named(app, trip.id);
      assert.equal(entry.tripItem.quantity, 2);
      assert.equal(entry.item.category, "Clothing");
    }],
    ["₹450 taxi", async (app, trip) => {
      const [expense] = (await everything(app)).expenses;
      assert.equal(expense.amount, 450);
      assert.equal(expense.occurredOn, "2026-09-30", "on the journey's local day");
    }],
    ["dinner at Mango Tree 8pm tomorrow", async (app, trip) => {
      const [event] = (await everything(app)).itineraryEvents;
      assert.equal(event.startsAt, "2026-10-01T14:30:00.000Z", "8 pm in Kolkata");
      assert.equal(event.title, "Dinner at Mango Tree");
    }],
    ["call the homestay tomorrow 6pm", async (app) => {
      const [task] = (await everything(app)).workItems;
      assert.equal(task.kind, "task");
      assert.equal(task.dueAt, "2026-10-01T12:30:00.000Z");
    }],
    ["pay homestay ₹3200 on friday", async (app) => {
      const [payable] = (await everything(app)).payables;
      assert.deepEqual([payable.amount, payable.dueDate, payable.paid], [3200, "2026-10-02", false]);
    }],
    ["hoping to see the sunrise at Matanga", async (app) => {
      const [goal] = (await everything(app)).workItems;
      assert.deepEqual([goal.kind, goal.title], ["goal", "See the sunrise at Matanga"]);
    }],
    ["stretch every morning", async (app) => {
      const [habit] = (await everything(app)).habits;
      assert.deepEqual([habit.title, habit.cadence], ["Stretch", "daily"]);
    }],
    ["met Lakshmi at the homestay", async (app) => {
      const { people, encounters } = await everything(app);
      assert.deepEqual(people.map((person) => person.name), ["Lakshmi"]);
      assert.equal(encounters[0].place, "the homestay");
    }],
    ["staying with Meera from thu to sat", async (app) => {
      const { people, itineraryEvents: [event] } = await everything(app);
      assert.deepEqual(people.map((person) => person.name), ["Meera"]);
      assert.deepEqual([event.allDay, event.endDate, event.personIds.length], [true, "2026-10-03", 1]);
    }],
    ["the lady at the temple said come back at dawn for the light", async (app) => {
      const [entry] = (await everything(app)).journalEntries;
      assert.match(entry.content, /come back at dawn/);
    }],
  ];
  for (const [phrase, check] of cases) {
    test(phrase, async () => {
      const { app, trip } = await journey();
      await say(app, trip.id, phrase, now);
      await check(app, trip);
    });
  }

  test("with no journey, a line waits in the inbox, and can be moved to one later", async () => {
    const { app, trip } = await journey();
    await say(app, undefined, "ask Meera about the night bus", now);
    const [waiting] = (await app.inbox.catalog()).items;
    await app.inbox.organize(waiting.id, { destination: "task", tripId: trip.id });
    assert.equal((await app.inbox.catalog()).items.length, 0);
    assert.deepEqual((await everything(app)).workItems.map((entry) => [entry.kind, entry.title]), [["task", "ask Meera about the night bus"]]);
  });
});

describe("filling a journey with things", () => {
  test("the starter set is added once, with essentials marked", async () => {
    const { app } = await journey();
    assert.ok(await app.library.addStarterItems() > 10);
    assert.equal(await app.library.addStarterItems(), 0, "running it again adds nothing");
    const passport = (await app.library.catalog()).find((entry) => entry.item.name === "Passport");
    assert.equal(passport.item.essential, true);
  });

  test("essentials land on a new journey in one step, at their usual quantity, and never twice", async () => {
    const { app, trip } = await journey();
    await app.library.create({ name: "Socks", essential: true, defaultQuantity: 4 });
    await app.library.create({ name: "Kite" });
    assert.equal(await app.packing.addEssentials(trip.id), 1);
    assert.equal(await app.packing.addEssentials(trip.id), 0);
    const [socks] = await things(app, trip.id);
    assert.deepEqual([socks.item.name, socks.tripItem.quantity, socks.tripItem.state], ["Socks", 4, "need"]);
  });

  test("copying an earlier journey brings its things fresh, but not what was bought there", async () => {
    const { app, trip: old } = await journey({ startDate: "2026-06-01", endDate: "2026-06-05" });
    const { tripItem } = await app.packing.add(old.id, { name: "Charger", quantity: 2, acquiredDuringTrip: false });
    await app.packing.add(old.id, { name: "Souvenir mug", quantity: 1, acquiredDuringTrip: true });
    await app.packing.setState(tripItem.id, "home");
    const next = await app.trips.create({ name: "Kochi", kind: "short", startDate: "2026-12-01", endDate: "2026-12-04" });
    assert.equal(await app.packing.copyFromTrip(next.id, old.id), 1);
    const [charger] = await things(app, next.id);
    assert.deepEqual([charger.item.name, charger.tripItem.quantity, charger.tripItem.state], ["Charger", 2, "need"]);
  });

  test("a thing added by name alone is filed where it usually goes", async () => {
    const { app, trip } = await journey();
    const { item } = await app.packing.add(trip.id, { name: "USB cable", quantity: 1, acquiredDuringTrip: false });
    assert.equal(item.category, "Electronics");
  });
});

describe("ticking things", () => {
  test("a tap moves a thing one meaningful step for the moment, and a second tap undoes it", async () => {
    const { app, trip } = await journey();
    await app.packing.add(trip.id, { name: "Hat", quantity: 1, acquiredDuringTrip: false });
    const [hat] = await things(app, trip.id);
    const tap = (mode) => Application.toggleThing(app.packing, hat.tripItem.id, mode);
    assert.equal((await tap("pack")).state, "packed");
    assert.equal((await tap("pack")).state, "need");
    await tap("pack");
    assert.equal((await tap("away")).state, "with-me");
    assert.equal((await tap("return")).state, "return-packed");
    assert.equal((await tap("home")).state, "home");
  });

  test("a group is ticked at once, and only within its journey", async () => {
    const { app, trip } = await journey();
    const other = await app.trips.create({ name: "Kochi", kind: "short", startDate: "2026-12-01", endDate: "2026-12-04" });
    const a = await app.packing.add(trip.id, { name: "A", quantity: 1, acquiredDuringTrip: false });
    const b = await app.packing.add(trip.id, { name: "B", quantity: 1, acquiredDuringTrip: false });
    const elsewhere = await app.packing.add(other.id, { name: "C", quantity: 1, acquiredDuringTrip: false });
    assert.equal(await app.packing.setStates(trip.id, [a.tripItem.id, b.tripItem.id, elsewhere.tripItem.id], "packed"), 2);
    assert.equal((await app.packing.getTripItem(elsewhere.tripItem.id)).state, "need");
    await assert.rejects(app.packing.setState(a.tripItem.id, "lost"), "an unknown state is refused");
  });

  test("still to get: written or set by hand, and cleared once packed", async () => {
    const { app, trip } = await journey();
    await say(app, trip.id, "Toiletries: buy razor, paste (to buy), soap (the lavender one)", now);
    let list = await named(app, trip.id);
    assert.equal(list.Razor.tripItem.toGet, true);
    assert.equal(list.Paste.tripItem.toGet, true);
    assert.equal(list.Soap.tripItem.toGet, undefined);
    assert.equal(list.Soap.tripItem.notes, "the lavender one", "an ordinary note stays a note");
    await app.packing.setState(list.Razor.tripItem.id, "packed");
    await app.packing.setToGet(list.Soap.tripItem.id, true);
    list = await named(app, trip.id);
    assert.equal(list.Razor.tripItem.toGet, undefined, "packed means got");
    assert.equal(list.Soap.tripItem.toGet, true);
  });

  test("editing one detail of a thing never drops another; an emptied one is removed", async () => {
    const { app, trip } = await journey();
    const { tripItem } = await app.packing.add(trip.id, { name: "Charger", quantity: 1, acquiredDuringTrip: false });
    await app.packing.setToGet(tripItem.id, true);
    const placed = await app.packing.updateTripItem(tripItem.id, { quantity: 1, state: "need", acquiredDuringTrip: false, location: "Hotel desk", bag: "Cabin", notes: "" });
    assert.deepEqual([placed.location, placed.bag, placed.toGet], ["Hotel desk", "Cabin", true]);
    const cleared = await app.packing.updateTripItem(tripItem.id, { quantity: 2, state: "need", acquiredDuringTrip: false, location: "", bag: "Cabin", notes: "" });
    assert.deepEqual([cleared.location, cleared.bag, cleared.quantity], [undefined, "Cabin", 2]);
  });
});

describe("the written list", () => {
  const order = async (app, tripId) => (await things(app, tripId)).map((entry) => entry.item.name);

  test("a line lands in its group, in order, adding up repeats and updating what is there", async () => {
    const { app, trip } = await journey();
    await app.packing.add(trip.id, { name: "Socks", quantity: 1, acquiredDuringTrip: false });
    await say(app, trip.id, "clothes: 3 pajamas, 3 shirts, 4 shirts, socks x5, belt?", now);
    const list = await named(app, trip.id);
    assert.equal(list.Shirts.tripItem.quantity, 7, "the same thing twice in one line adds up");
    assert.equal(list.Socks.tripItem.quantity, 5);
    assert.equal(list.Socks.item.category, "Clothes", "naming a group moves a thing into it");
    assert.equal(list.Belt.tripItem.maybe, true);
    assert.deepEqual(await order(app, trip.id), ["Socks", "Pajamas", "Shirts", "Belt"]);
  });

  test("the list reads back as written, and saving it unchanged changes nothing", async () => {
    const { app, trip } = await journey();
    const written = "Clothing: 3 T-shirts, Socks, Jacket?\nToiletries: Toothbrush, buy Sunscreen, Cream (for the eyes, at night)";
    await app.packing.writeList(trip.id, Application.parseList(written));
    const text = Application.listText(await packingOf(app, trip.id));
    assert.equal(text, written);
    const before = await everything(app);
    assert.deepEqual(await app.packing.writeList(trip.id, Application.parseList(text)), { added: [], updated: [], removed: [] });
    assert.deepEqual(await everything(app), before);
  });

  test("editing the text previews, then adds, changes, removes and reorders, keeping what is packed", async () => {
    const { app, trip } = await journey();
    await app.packing.writeList(trip.id, Application.parseList("Clothing: Socks, Jacket\nToiletries: Toothbrush, Razor"));
    const { Socks } = await named(app, trip.id);
    await app.packing.setState(Socks.tripItem.id, "packed");
    const edited = Application.parseList("Toiletries: Toothbrush, Soap\nClothing: 2 Socks, Jacket?");
    assert.deepEqual(await app.packing.writeList(trip.id, edited, true), { added: ["Soap"], updated: ["Socks", "Jacket"], removed: ["Razor"] });
    assert.deepEqual(await order(app, trip.id), ["Socks", "Jacket", "Toothbrush", "Razor"], "a preview saves nothing");
    await app.packing.writeList(trip.id, edited);
    assert.deepEqual(await order(app, trip.id), ["Toothbrush", "Soap", "Socks", "Jacket"]);
    const after = (await named(app, trip.id)).Socks.tripItem;
    assert.deepEqual([after.state, after.quantity], ["packed", 2]);
    await app.packing.addDrafts(trip.id, [{ name: "Scarf" }], "Clothing");
    assert.deepEqual(await order(app, trip.id), ["Toothbrush", "Soap", "Socks", "Jacket", "Scarf"], "things added later follow the list");
  });

  test("renaming a group can merge it into another", async () => {
    const { app } = await journey();
    await app.library.create({ name: "Shirt", category: "Clothes" });
    await app.library.create({ name: "Scarf", category: "Clothing" });
    assert.equal((await app.library.renameGroup("Clothes", "clothing")).group, "Clothing");
    assert.deepEqual((await everything(app)).items.map((item) => item.category), ["Clothing", "Clothing"]);
  });
});

describe("plans and the people in them", () => {
  async function dinner() {
    const { app, trip } = await journey();
    await say(app, trip.id, "dinner with Meera and Ravi at Mango Tree 8pm tomorrow", now);
    const [event] = (await everything(app)).itineraryEvents;
    const met = async () => (await everything(app)).encounters;
    return { app, trip, event, met };
  }

  test("ticking a plan meets everyone in it, at its place, once", async () => {
    const { app, event, met } = await dinner();
    await app.itinerary.setCompleted(event.id, true);
    assert.deepEqual((await met()).map((entry) => [entry.place, entry.context, entry.fromPlanId]), [["Mango Tree", "Dinner with Meera and Ravi", event.id], ["Mango Tree", "Dinner with Meera and Ravi", event.id]]);
    await app.itinerary.setCompleted(event.id, false);
    await app.itinerary.setCompleted(event.id, true);
    assert.equal((await met()).length, 2, "ticking again meets no one twice");
  });

  test("unticking takes those meetings back, unless you've written into one", async () => {
    const { app, event, met } = await dinner();
    await app.itinerary.setCompleted(event.id, true);
    await app.itinerary.setCompleted(event.id, false);
    assert.equal((await met()).length, 0);
    await app.itinerary.setCompleted(event.id, true);
    const [kept] = await met();
    await app.remember.updateEncounter(kept.id, { personId: kept.personId, context: kept.context, place: kept.place, notes: "Brought mangoes" });
    await app.itinerary.setCompleted(event.id, false);
    assert.deepEqual((await met()).map((entry) => entry.notes), ["Brought mangoes"]);
  });

  test("people are found by name whatever the case, and anyone new is added once", async () => {
    const { app } = await journey();
    const meera = await app.people.create({ name: "Meera" });
    const ids = await app.people.idsFor(["meera", "Ravi", "RAVI"]);
    assert.equal(ids.length, 2);
    assert.equal(ids[0], meera.id);
    assert.deepEqual((await everything(app)).people.map((person) => person.name).sort(), ["Meera", "Ravi"]);
  });

  test("a plan for the whole day sits at local midnight with no reminder, and gets its time back", async () => {
    const { app, trip } = await journey();
    const day = await app.itinerary.create(trip.id, { title: "Temple day", startsAtLocal: "2026-10-01T15:30", allDay: true, reminderMinutesBefore: 60 });
    assert.deepEqual([day.allDay, day.startsAt, day.reminderMinutesBefore], [true, "2026-09-30T18:30:00.000Z", undefined]);
    const timed = await app.itinerary.update(day.id, { title: "Temple day", startsAtLocal: "2026-10-01T15:30", allDay: false });
    assert.deepEqual(["allDay" in timed, timed.startsAt], [false, "2026-10-01T10:00:00.000Z"]);
  });

  test("a plan over several days keeps its last day, which can't come before its first", async () => {
    const { app, trip } = await journey();
    assert.equal((await app.itinerary.create(trip.id, { title: "Stay", startsAtLocal: "2026-09-30T00:00", allDay: true, endDate: "2026-10-02" })).endDate, "2026-10-02");
    assert.equal((await app.itinerary.create(trip.id, { title: "One day", startsAtLocal: "2026-09-30T10:00", endDate: "2026-09-30" })).endDate, undefined);
    await assert.rejects(app.itinerary.create(trip.id, { title: "Backwards", startsAtLocal: "2026-10-02T10:00", endDate: "2026-10-01" }), /can't come before/);
  });

  test("on the journey, expected people are listed until met, and a stay shows on each of its days", async () => {
    const { app, trip } = await journey();
    await say(app, trip.id, "staying with Meera from wed to fri", now);
    const model = await app.journeys.journey(trip.id, now);
    assert.deepEqual(model.glance.company.expected.map((person) => [person.name, person.isToday, person.allDay]), [["Meera", true, true]]);
    const spans = model.timeline.filter((group) => group.key === "day").flatMap((group) => group.entries.filter((entry) => entry.span).map((entry) => `${group.date} ${entry.span.day}/${entry.span.of}`));
    assert.deepEqual(spans, ["2026-09-30 1/3", "2026-10-01 2/3", "2026-10-02 3/3"]);
    await app.itinerary.setCompleted((await everything(app)).itineraryEvents[0].id, true);
    assert.deepEqual((await app.journeys.journey(trip.id, now)).glance.company.expected, [], "once met, no longer expected");
  });
});

describe("intentions, money and settings", () => {
  test("an intention remembers when it was reached, and forgets it when opened again", async () => {
    const { app, trip } = await journey();
    const goal = await app.goalsHabits.createGoal(trip.id, { title: "See the sunrise" });
    const reached = await app.goalsHabits.setGoalCompleted(goal.id, true);
    assert.ok(reached.completed && typeof reached.completedAt === "string");
    const reopened = await app.goalsHabits.setGoalCompleted(goal.id, false);
    assert.ok(!reopened.completed && !("completedAt" in reopened));
  });

  test("paying something owed records the spending once, in its category", async () => {
    const { app, trip } = await journey();
    const payable = await app.money.createPayable(trip.id, { title: "Homestay", amount: 3200, categoryName: "Stay", dueDate: "2026-10-02" });
    await app.money.setPayablePaid(payable.id, true, true);
    const { expenses, expenseCategories, payables } = await everything(app);
    assert.equal(expenses.length, 1);
    assert.equal(expenses[0].amount, 3200);
    assert.equal(expenseCategories.find((category) => category.id === expenses[0].categoryId).name, "Stay");
    assert.equal(payables[0].expenseId, expenses[0].id);
    const { summary } = await app.money.catalog(trip.id, now);
    assert.deepEqual([summary.actual, summary.payableCount], [3200, 0], "spent, and nothing left to pay");
  });

  test("editing something owed keeps what, how much and when; emptied details are removed", async () => {
    const { app, trip } = await journey();
    const payable = await app.money.createPayable(trip.id, { title: "Homestay", amount: 3000 });
    const edited = await app.money.updatePayable(payable.id, { title: "Homestay balance", amount: 3200, dueDate: "2026-10-02", notes: "UPI to Lakshmi", categoryName: "Stay" });
    assert.deepEqual([edited.title, edited.amount, edited.dueDate, edited.notes], ["Homestay balance", 3200, "2026-10-02", "UPI to Lakshmi"]);
    const cleared = await app.money.updatePayable(payable.id, { title: "Homestay balance" });
    assert.deepEqual([cleared.amount, cleared.dueDate, cleared.categoryId], [undefined, undefined, undefined]);
  });

  test("a journey's currency is fixed once money is spent in it", async () => {
    const { app, trip } = await journey();
    await say(app, trip.id, "₹450 taxi", now);
    await assert.rejects(app.money.saveSettings(trip.id, { currency: "USD" }));
    assert.equal((await app.money.saveSettings(trip.id, { currency: "INR", budgetAmount: 10000 })).budgetAmount, 10000);
  });
});

describe("what is refused", () => {
  const refusals = [
    ["a journey that ends before it starts", (app) => app.trips.create({ name: "Back", kind: "short", startDate: "2026-10-05", endDate: "2026-10-01" })],
    ["a journey with no name", (app) => app.trips.create({ name: "  ", kind: "short", startDate: "2026-10-01", endDate: "2026-10-05" })],
    ["a journey in a time zone that doesn't exist", (app) => app.trips.create({ name: "Nowhere", kind: "short", startDate: "2026-10-01", endDate: "2026-10-05", timeZone: "Mars/Olympus" })],
    ["a thing with no name", (app, trip) => app.packing.add(trip.id, { name: "", quantity: 1, acquiredDuringTrip: false })],
    ["spending nothing", (app, trip) => app.money.createExpense(trip.id, { amount: 0 })],
    ["a plan at no time", (app, trip) => app.itinerary.create(trip.id, { title: "Dinner", startsAtLocal: "" })],
    ["a habit with an unknown rhythm", (app, trip) => app.goalsHabits.createHabit(trip.id, { title: "Stretch", cadence: "hourly" })],
    ["an empty inbox line", (app) => app.inbox.capture("   ")],
  ];
  for (const [name, attempt] of refusals) {
    test(name, async () => {
      const { app, trip } = await journey();
      const before = await everything(app);
      await assert.rejects(attempt(app, trip));
      assert.deepEqual(await everything(app), before, "nothing is saved");
    });
  }
});

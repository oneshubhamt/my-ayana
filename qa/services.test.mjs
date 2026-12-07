// What you do in Ayana, through the same services the screens call, over the real data
// layer: the + bar, filling and ticking a journey's things, the written list, plans and the
// people in them, intentions, money, and the inbox.
import assert from "node:assert/strict";
import test, { describe } from "node:test";
import { Application, everything, freshApp, say, packingOf } from "./support/app.mjs";
import { forAll } from "./support/property.mjs";

// Wednesday 30 September 2026, 09:00 in Kolkata, on the third day of a journey.
const now = Temporal.Instant.from("2026-09-30T03:30:00Z");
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
    ["₹450 taxi yesterday", async (app) => {
      const [expense] = (await everything(app)).expenses;
      assert.deepEqual([expense.amount, expense.note, expense.occurredOn], [450, "Taxi", "2026-09-29"]);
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
    ["met Lakshmi yesterday at the temple", async (app) => {
      const { people, encounters: [encounter] } = await everything(app);
      assert.deepEqual(people.map((person) => person.name), ["Lakshmi"]);
      assert.deepEqual([encounter.place, encounter.occurredAt], ["the temple", "2026-09-29T06:30:00.000Z"], "yesterday, at noon in Kolkata");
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

describe("the + bar makes new kinds of things, where they belong", () => {
  test("a new journey, from anywhere, with its days and its essentials", async () => {
    const { app } = await journey();
    await app.library.create({ name: "Passport", essential: true });
    const outcome = await say(app, undefined, "new journey Goa 12-18 oct", now);
    const goa = (await everything(app)).trips.find((trip) => trip.name === "Goa");
    assert.deepEqual([goa.startDate, goa.endDate, goa.kind, outcome.tripId], ["2026-10-12", "2026-10-18", "short", goa.id]);
    assert.deepEqual((await packingOf(app, goa.id)).entries.map((entry) => entry.item.name), ["Passport"], "essentials are on it, as from the journey editor");
  });
  test("a passport outlives journeys; a ticket belongs to the one in view", async () => {
    const { app, trip } = await journey();
    await say(app, trip.id, "passport Z1234567 expires 2031", now);
    await say(app, trip.id, "PNR AB12C9 flight to Goa", now);
    const { documents } = await everything(app);
    const byTitle = Object.fromEntries(documents.map((document) => [document.title, document]));
    assert.deepEqual([byTitle.Passport.reusable, byTitle.Passport.referenceNumber, byTitle.Passport.notes], [true, "Z1234567", "Expires 2031"]);
    assert.deepEqual([byTitle["Flight to Goa"].reusable, byTitle["Flight to Goa"].tripId, byTitle["Flight to Goa"].kind], [false, trip.id, "ticket"]);
  });
  test("a habit kept is checked in for its day, not added again", async () => {
    const { app, trip } = await journey();
    await say(app, trip.id, "yoga daily", now);
    await say(app, trip.id, "did yoga", now);
    await say(app, trip.id, "yoga done yesterday", now);
    const { habits, habitCheckIns } = await everything(app);
    assert.equal(habits.length, 1);
    assert.deepEqual(habitCheckIns.map((entry) => entry.date).sort(), ["2026-09-29", "2026-09-30"]);
  });
  test("a place visited, a budget, and a plan's reminder", async () => {
    const { app, trip } = await journey();
    await say(app, trip.id, "visited the Vittala temple yesterday", now);
    await say(app, trip.id, "budget 20k", now);
    await say(app, trip.id, "dinner 8pm tomorrow, remind me 30 min before", now);
    const { places, placeVisits, tripMoneySettings, itineraryEvents } = await everything(app);
    assert.deepEqual([places[0].name, placeVisits.length], ["The Vittala temple", 1]);
    assert.equal(tripMoneySettings[0].budgetAmount, 20000);
    assert.deepEqual([itineraryEvents[0].title, itineraryEvents[0].reminderMinutesBefore], ["Dinner", 30]);
  });
});

describe("acting on what is kept: the right record, what changes, and undo", () => {
  const context = { now, timeZone: "Asia/Kolkata" };
  async function kept() {
    const { app, trip } = await journey();
    for (const line of ["charger", "phone charger", "laptop charger", "3 socks", "toothbrush", "₹450 taxi", "pay homestay ₹3200 on friday",
      "dinner 8pm tomorrow", "call the bank tomorrow", "meet Ravi friday 5pm", "sunscreen"]) await say(app, trip.id, line, now);
    const act = async (text) => {
      const parsed = Application.parseAct(text, context);
      return { parsed, candidates: await app.acts.candidates(parsed, trip.id, now) };
    };
    return { app, trip, act };
  }
  const without = (records) => JSON.stringify(records.map(({ updatedAt, revision, groupRevision, ...rest }) => rest));

  test("one match is the guess, with its change; undo puts everything back", async () => {
    const { app, trip, act } = await kept();
    const cases = [
      ["packed toothbrush", "thing", { kind: "state", from: "need", to: "packed" }],
      ["make socks 4", "thing", { kind: "quantity", from: 3, to: 4 }],
      ["taxi was 500 not 450", "expense", { kind: "amount", from: 450, to: 500 }],
      ["paid the homestay", "payable", { kind: "paid", amount: 3200 }],
      ["met Ravi", "person", { kind: "met", plan: "Meet Ravi" }],
      ["done: call the bank", "task", { kind: "done" }],
      ["move dinner to 9pm", "plan", { kind: "when", from: "2026-10-01T20:00", to: "2026-10-01T21:00", allDay: false }],
      ["remove sunscreen", "thing", { kind: "remove" }],
      ["cancel dinner", "plan", { kind: "remove" }],
      ["remove taxi", "expense", { kind: "remove" }],
      ["remove homestay", "payable", { kind: "remove" }],
      ["remove call the bank", "task", { kind: "remove" }],
    ];
    for (const [text, record, change] of cases) {
      const before = await everything(app);
      const { candidates } = await act(text);
      assert.equal(candidates.length, 1, `${text}: one match`);
      assert.deepEqual([candidates[0].record, candidates[0].change], [record, change], text);
      const outcome = await app.acts.apply(candidates[0], trip.id, now);
      assert.notDeepEqual(await everything(app), before, `${text}: something changed`);
      await outcome.undo();
      const after = await everything(app);
      // Undo puts back the same records, with their own identities: only the time they were touched may differ.
      for (const store of ["tripItems", "items", "expenses", "expenseCategories", "payables", "itineraryEvents", "workItems", "encounters"]) {
        assert.equal(without(after[store]), without(before[store]), `${text}: ${store} exactly as they were`);
      }
    }
  });

  test("several matches are all offered; none, and nothing is", async () => {
    const { act } = await kept();
    const chargers = await act("packed charger");
    assert.deepEqual(chargers.candidates.map((candidate) => candidate.name), ["Charger"], "the same words beat a word in common");
    const many = await act("remove chargers");
    assert.deepEqual(many.candidates.map((candidate) => candidate.name), ["Charger"]);
    const both = await act("packed phone");
    assert.deepEqual(both.candidates.map((candidate) => candidate.name), ["Phone charger"]);
    const cables = await act("packed charg");
    assert.deepEqual(cables.candidates.map((candidate) => candidate.name).sort(), ["Charger", "Laptop charger", "Phone charger"], "a part of a name matches each, and each is offered");
    assert.deepEqual((await act("remove kite")).candidates, [], "nothing of yours: no act, the line reads as before");
    assert.deepEqual((await act("met Meera")).candidates, [], "someone not expected is simply met, as before");
  });
});

describe("the + bar answers questions from what is kept, and changes nothing", () => {
  test("spending, a day, what's left, what's owed, to-dos and who's expected", async () => {
    const { app, trip } = await journey();
    for (const line of ["₹120 chai", "₹450 taxi", "₹300 lunch", "₹200 tea yesterday", "dinner 8pm tomorrow", "charger", "3 t-shirts",
      "pay homestay ₹3200 on friday", "call the homestay tomorrow 6pm", "meet Ravi friday 5pm"]) await say(app, trip.id, line, now);
    const before = await everything(app);
    const answer = (ask) => app.journeys.answer(ask, trip.id, now);

    const all = await answer({ kind: "spent" });
    assert.deepEqual([all.total, all.count, { name: all.categories[0].name, amount: all.categories[0].amount }], [1070, 4, { name: "Food", amount: 620 }]);
    assert.deepEqual([(await answer({ kind: "spent", on: "food" })).total, (await answer({ kind: "spent", on: "taxis" })).on], [620, "Transport"]);
    assert.equal((await answer({ kind: "spent", day: "2026-09-29" })).total, 200, "only what was spent that day");
    assert.deepEqual((await answer({ kind: "day", date: "2026-10-01" })).entries.map((entry) => entry.title), ["Call the homestay", "Dinner"], "in time order");
    assert.equal((await answer({ kind: "day", date: "2026-09-29" })).past, true);
    assert.deepEqual((await answer({ kind: "left" })).names.sort(), ["Charger", "T-shirts"]);
    assert.equal((await answer({ kind: "owed" })).total, 3200);
    assert.deepEqual((await answer({ kind: "todo" })).entries.map((entry) => entry.title), ["Call the homestay"]);
    assert.deepEqual((await answer({ kind: "meeting" })).people.map((person) => person.name), ["Ravi"]);
    assert.equal((await answer({ kind: "next" })).entry.title, "Call the homestay");

    assert.deepEqual(await everything(app), before, "asking changed nothing");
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
    await assert.rejects(app.packing.setState(a.tripItem.id, "teleported"), "an unknown state is refused");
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

describe("the written list, as a law", () => {
  // Writing a list and reading it back is a round trip: what is read back means what was
  // written, and writing that again changes nothing at all.
  const GROUPS = ["Clothing", "Toiletries", "Snacks", "Documents", "Bedding", "Kitchen"];
  const THINGS = ["socks", "hat", "scarf", "charger", "towel", "soap", "dates", "walnuts", "passport", "tickets", "blanket", "torch", "umbrella", "sandals", "cap", "mug"];
  const NOTES = ["the blue one", "for the eyes, at night", "spare"];
  const generate = (gen) => {
    const names = gen.distinct((g) => g.pick(THINGS), 1, 10);
    const groups = gen.distinct((g) => g.pick(GROUPS), 1, 4);
    const lines = groups.map((group) => ({ group, things: [] }));
    for (const name of names) gen.pick(lines).things.push({
      name, quantity: gen.bool(0.3) ? gen.int(2, 9) : 1, maybe: gen.bool(0.2), toGet: gen.bool(0.2), note: gen.bool(0.2) ? gen.pick(NOTES) : undefined,
    });
    return lines.filter((line) => line.things.length);
  };
  const write = (lines) => lines.map(({ group, things }) => `${group}: ${things.map((t) => `${t.toGet ? "buy " : ""}${t.quantity > 1 ? `${t.quantity} ` : ""}${t.name}${t.note ? ` (${t.note})` : ""}${t.maybe ? "?" : ""}`).join(", ")}`).join("\n");
  const meaning = (text) => Application.parseList(text).map((line) => ({
    group: line.group,
    things: line.items.map((thing) => ({ name: thing.name, quantity: thing.quantity ?? 1, maybe: Boolean(thing.maybe), toGet: Boolean(thing.toGet), note: thing.note ?? "" })),
  }));

  test("read back, a list means what was written; written again, nothing changes", async () => {
    await forAll(generate, async (lines) => {
      const { app, trip } = await journey();
      const text = write(lines);
      await app.packing.writeList(trip.id, Application.parseList(text));
      const readBack = Application.listText(await packingOf(app, trip.id));
      assert.deepEqual(meaning(readBack), meaning(text), "it means what was written");
      const before = await everything(app);
      assert.deepEqual(await app.packing.writeList(trip.id, Application.parseList(readBack)), { added: [], updated: [], removed: [] });
      assert.deepEqual(await everything(app), before, "and changes nothing");
    }, { runs: 60 });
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
    assert.deepEqual((await met()).map((entry) => entry.notes), ["Brought mangoes", "Brought mangoes"], "both participants share the edited meeting");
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
    await app.money.setPayablePaid(payable.id, true);
    const { expenses, expenseCategories, payables } = await everything(app);
    assert.equal(expenses.length, 1);
    assert.equal(expenses[0].amount, 3200);
    assert.equal(expenseCategories.find((category) => category.id === expenses[0].categoryId).name, "Stay");
    assert.equal(payables[0].id, expenses[0].id);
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

  test("changing the home currency keeps each recorded sum in its own currency", async () => {
    const { app, trip } = await journey();
    await say(app, trip.id, "₹450 taxi", now);
    await app.money.saveSettings(trip.id, { currency: "USD" });
    assert.equal((await app.money.catalog(trip.id)).summary.actual, undefined);
    assert.equal((await app.money.catalog(trip.id)).expenses[0].expense.sum.currency, "INR");
    assert.equal((await app.money.saveSettings(trip.id, { currency: "INR", budgetAmount: 10000 })).budgetAmount, 10000);
  });
});

describe("the inbox and home", () => {
  // Moving a note out of the inbox puts its words in exactly one new record where it was
  // sent, and empties the inbox; a move that can't be made changes nothing.
  // destination: [the store that gains a record, where the note's words land, extra input]
  const destinations = {
    preparation: ["workItems", "workItems", {}], task: ["workItems", "workItems", {}], goal: ["workItems", "workItems", {}],
    packing: ["tripItems", "items", {}], habit: ["habits", "habits", { cadence: "daily" }], note: ["journalEntries", "journalEntries", {}],
    person: ["encounters", "people", {}], place: ["placeVisits", "places", {}], itinerary: ["itineraryEvents", "itineraryEvents", { startsAtLocal: "2026-10-01T09:00" }],
    expense: ["expenses", "expenses", { amount: 45 }], document: ["documents", "documents", { documentReference: "Z1" }],
  };
  for (const [destination, [store, words, extra]] of Object.entries(destinations)) {
    test(`a note moved to ${destination}`, async () => {
      const { app, trip } = await journey();
      const note = await app.inbox.capture("Night bus");
      const before = await everything(app);
      await app.inbox.organize(note.id, { destination, tripId: trip.id, ...extra });
      const after = await everything(app);
      assert.deepEqual(after.inboxItems, [], "the inbox is empty");
      assert.equal(after[store].length, before[store].length + 1, `one new record in ${store}`);
      const added = after[words].filter((record) => !before[words].some((old) => old.id === record.id));
      assert.ok(added.some((record) => Object.values(record).includes("Night bus")), `the note's words are in ${words}`);
    });
  }

  test("a move that can't be made changes nothing", async () => {
    const { app, trip } = await journey();
    const note = await app.inbox.capture("Night bus");
    const before = await everything(app);
    for (const input of [{ destination: "itinerary", tripId: trip.id }, { destination: "expense", tripId: trip.id }, { destination: "packing" }, { destination: "task", tripId: "no-such-trip" }, { destination: "nowhere", tripId: trip.id }]) {
      await assert.rejects(app.inbox.organize(note.id, input), JSON.stringify(input));
      assert.deepEqual(await everything(app), before);
    }
  });

  test("home focuses on one journey; every other is on the shelf once, those under way first", async () => {
    const { app, trip } = await journey();
    const later = await app.trips.create({ name: "Kochi", kind: "short", startDate: "2026-12-01", endDate: "2026-12-04" });
    const overlapping = await app.trips.create({ name: "Weekend", kind: "short", startDate: "2026-09-29", endDate: "2026-10-01" });
    const past = await app.trips.create({ name: "Goa", kind: "short", startDate: "2026-06-01", endDate: "2026-06-05" });
    await app.packing.add(past.id, { name: "Hat", quantity: 1, acquiredDuringTrip: false });
    await app.inbox.capture("Night bus");
    const home = await app.journeys.home(now);
    const shelved = home.shelf.map((entry) => entry.trip.id);
    assert.deepEqual([home.focus.trip.id, ...shelved].sort(), [trip.id, later.id, overlapping.id, past.id].sort(), "each journey once");
    assert.equal(home.shelf[0].status, "active", "one under way at the same time comes first");
    assert.ok(home.shelf[0].now.dayNumber >= 1, "with its day");
    assert.deepEqual([home.libraryCount, home.inboxCount], [1, 1]);
    assert.deepEqual((await app.journeys.copySources(trip.id)).map((entry) => entry.trip.id), [past.id], "only journeys with things can seed another");
  });
});

describe("adding and removing", () => {
  // Whatever can be added can be removed without a trace. Some records deliberately outlive
  // what made them (a person you met, a place, a spending category, a journey's money
  // settings), so each kind is added and removed once first; after that, adding and then
  // removing it must leave the database exactly as it was.
  const kinds = {
    "a thing on the journey": [(app, trip) => app.packing.add(trip.id, { name: "Kite", quantity: 1, acquiredDuringTrip: false }).then((added) => added.tripItem.id), (app, id) => app.packing.removeFromTrip(id)],
    "something spent": [(app, trip) => app.money.createExpense(trip.id, { amount: 120, categoryName: "Food", note: "chai" }).then((expense) => expense.id), (app, id) => app.money.deleteExpense(id)],
    "something owed": [(app, trip) => app.money.createPayable(trip.id, { title: "Guide", amount: 800, categoryName: "Stay", dueDate: "2026-10-02" }).then((payable) => payable.id), (app, id) => app.money.deletePayable(id)],
    "a category's budget": [(app, trip) => app.money.saveCategoryBudget(trip.id, { categoryName: "Food", amount: 3000 }).then((budget) => budget.id), (app, id) => app.money.deleteCategoryBudget(id)],
    "a plan": [(app, trip) => app.itinerary.create(trip.id, { title: "Coracle", startsAtLocal: "2026-10-01T09:00", location: "the ghat" }).then((event) => event.id), (app, id) => app.itinerary.delete(id)],
    "a plan with people, ticked": [async (app, trip) => {
      const event = await app.itinerary.create(trip.id, { title: "Dinner", startsAtLocal: "2026-10-01T20:00", personIds: await app.people.idsFor(["Meera"]) });
      await app.itinerary.setCompleted(event.id, true);
      return event.id;
    }, (app, id) => app.intents.remove(id, false)],
    "a to-do": [(app, trip) => app.tasks.create(trip.id, { title: "Call the bank", dueAtLocal: "2026-10-01T10:00" }).then((task) => task.id), (app, id) => app.tasks.delete(id)],
    "something to do before leaving": [(app, trip) => app.preparation.create(trip.id, { title: "Get cash" }).then((prep) => prep.id), (app, id) => app.preparation.delete(id)],
    "an intention": [(app, trip) => app.goalsHabits.createGoal(trip.id, { title: "See the sunrise" }).then((goal) => goal.id), (app, id) => app.goalsHabits.deleteGoal(id)],
    "a habit, kept": [async (app, trip) => {
      const habit = await app.goalsHabits.createHabit(trip.id, { title: "Stretch", cadence: "daily" });
      await app.travel.setHabitSatisfied(habit.id, trip.id, "2026-09-30", true);
      return habit.id;
    }, (app, id) => app.goalsHabits.deleteHabit(id)],
    "a journal entry": [(app, trip) => app.remember.createJournalEntry(trip.id, { type: "note", content: "Loud river." }).then((entry) => entry.id), (app, id) => app.remember.deleteJournalEntry(id)],
    "someone met": [(app, trip) => app.remember.createEncounter(trip.id, { name: "Lakshmi", context: "the homestay" }).then((encounter) => encounter.id), (app, id) => app.remember.deleteEncounter(id)],
    "a place visited": [(app, trip) => app.remember.createPlaceVisit(trip.id, { name: "Vittala temple" }).then((visit) => visit.id), (app, id) => app.remember.deletePlaceVisit(id)],
    "a document": [(app) => app.documents.create({ title: "Passport", kind: "passport", reusable: true, referenceNumber: "Z1" }).then((document) => document.id), (app, id) => app.documents.delete(id)],
    "an inbox note": [(app) => app.inbox.capture("Ask about the night bus").then((note) => note.id), (app, id) => app.inbox.delete(id)],
    "a journey": [(app) => app.trips.create({ name: "Kochi", kind: "short", startDate: "2026-12-01", endDate: "2026-12-04" }).then((trip) => trip.id), (app, id) => app.trips.delete(id)],
  };
  for (const [name, [add, remove]] of Object.entries(kinds)) {
    test(name, async () => {
      const { app, trip } = await journey();
      await remove(app, await add(app, trip));
      const before = await everything(app);
      const id = await add(app, trip);
      assert.notDeepEqual(await everything(app), before, "adding it changes something");
      await remove(app, id);
      assert.deepEqual(await everything(app), before, "removing it leaves no trace");
    });
  }

  test("a place stays in the library after its last visit is removed", async () => {
    const { app, trip } = await journey();
    const first = await app.remember.createPlaceVisit(trip.id, { name: "Vittala temple" });
    const second = await app.remember.createPlaceVisit(trip.id, { placeId: first.placeId });
    await app.remember.deletePlaceVisit(first.id);
    assert.equal((await everything(app)).places.length, 1);
    await app.remember.deletePlaceVisit(second.id);
    assert.equal((await everything(app)).places.length, 1);
    assert.equal((await app.remember.catalog(trip.id)).places.length, 0, "visited places still show only actual visits");
  });

  test("category names remain unique; removing a category unlinks money without deleting it", async () => {
    const { app, trip } = await journey();
    const chai = await app.money.createExpense(trip.id, { amount: 120, categoryName: "Tea" });
    await app.money.createExpense(trip.id, { amount: 300, categoryName: "Meals" });
    const before = await everything(app);
    await assert.rejects(app.money.renameCategory(chai.categoryId, "meals"), /canonicalName|already exists/);
    assert.deepEqual(await everything(app), before, "refused, nothing changes");
    const removal = await app.money.deleteCategory(chai.categoryId);
    assert.equal((await app.money.entry(chai.id)).categoryId, undefined);
    assert.equal((await app.money.entry(chai.id)).sum.minor, 12000);
    assert.deepEqual((await everything(app)).expenseCategories.map((category) => category.name), ["Meals"]);
    await app.money.undo(removal);
    assert.equal((await app.money.entry(chai.id)).categoryId, chai.categoryId, "Undo gives the category back, with its spending in it");
    assert.deepEqual((await everything(app)).expenseCategories.map((category) => category.name).sort(), ["Meals", "Tea"]);
  });
});

describe("someone's number, said in the + bar", () => {
  test("is kept with them: someone known is found again, anyone new is added, a detail becomes their note; no meeting is made", async () => {
    const { app, trip } = await journey();
    const first = await say(app, trip.id, "Lara hotel staff +91 98200 45123");
    assert.match(first.label, /Lara/);
    await say(app, trip.id, "Lara lara@hotel.com");
    const people = (await app.people.catalog()).map((entry) => entry.person);
    assert.equal(people.length, 1, "found again by name");
    assert.deepEqual([people[0].name, people[0].phone, people[0].email, people[0].notes], ["Lara", "+91 98200 45123", "lara@hotel.com", "hotel staff"]);
    assert.equal((await app.people.catalog())[0].encounterCount, 0, "a number is no meeting");
  });
});

describe("learning from your corrections", () => {
  test("a correction is kept only with consent, keeps the original words, and is forgotten permanently", async () => {
    const app = freshApp();
    await app.database.graph.setSetting("learning", "on");
    assert.equal(await app.corrections.record({ text: "dinner 8", kind: "event", guessed: "event" }), undefined, "kept as guessed: nothing to learn");
    await app.corrections.record({ text: "  museum   2 tomorrow ", kind: "expense", guessed: "event" });
    await app.corrections.record({ text: "visit the fort friday", kind: "task", guessed: "event" });
    const kept = await app.corrections.list();
    assert.deepEqual(kept.map(({ text, kind, guessed }) => [text, kind, guessed]), [["  museum   2 tomorrow ", "expense", "event"], ["visit the fort friday", "task", "event"]]);
    const one = await app.corrections.remove(kept[0].id);
    assert.equal((await app.corrections.list()).length, 1);
    assert.equal(await app.corrections.restore(one), 1, "Undo, while the screen holds what was forgotten, keeps it again");
    const sameWords = (rows) => rows.map(({ text, kind, guessed }) => [text, kind, guessed]);
    assert.deepEqual(sameWords(await app.corrections.list()), sameWords(kept), "with its own words, kind and order");
    const all = await app.corrections.forget();
    assert.deepEqual([all.corrections.length, (await app.corrections.list()).length], [2, 0]);
    assert.equal((await app.corrections.observations()).length, 0, "nothing of what was forgotten is stored");
  });
  test("only the most recent are kept", async () => {
    const app = freshApp();
    await app.database.graph.setSetting("learning", "on");
    for (let index = 0; index < Application.MOST_CORRECTIONS + 3; index += 1) await app.corrections.record({ text: `line ${index}`, kind: "task", guessed: "event" });
    const kept = await app.corrections.list();
    assert.equal(kept.length, Application.MOST_CORRECTIONS);
    assert.equal(kept[0].text, "line 3", "the oldest went first");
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

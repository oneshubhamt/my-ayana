// Behaviour of the belongings lifecycle: filling a trip with taps instead of typing,
// moving many things at once, undoing a tap, and the automatic safety net.
import assert from "node:assert/strict";
import test, { describe } from "node:test";

const { Application } = await import(new URL("../.build/qa-runtime.mjs", import.meta.url));

class MemoryRepo {
  constructor() { this.records = new Map(); }
  async get(id) { return this.records.get(id); }
  async list() { return [...this.records.values()]; }
  async listForTrip(tripId) { return (await this.list()).filter((record) => record.tripId === tripId); }
  async save(record) { this.records.set(record.id, structuredClone(record)); }
  async delete(id) { this.records.delete(id); }
}

function setup() {
  const items = new MemoryRepo();
  const tripItems = new MemoryRepo();
  tripItems.saveBatch = async (newItems, newTripItems, removedIds = []) => {
    for (const item of newItems) await items.save(item);
    for (const tripItem of newTripItems) await tripItems.save(tripItem);
    for (const id of removedIds) await tripItems.delete(id);
  };
  return {
    items,
    tripItems,
    packing: new Application.PackingService(items, tripItems),
    library: new Application.ItemLibraryService(items, tripItems),
  };
}

describe("item knowledge", () => {
  test("files common belongings without asking", () => {
    assert.equal(Application.guessItemCategory("Phone charger"), "Electronics");
    assert.equal(Application.guessItemCategory("toothbrush"), "Personal care");
    assert.equal(Application.guessItemCategory("Rain jacket"), "Clothing");
    assert.equal(Application.guessItemCategory("Passport"), "Books & documents");
    assert.equal(Application.guessItemCategory("headache tablets"), "Medicines");
    assert.equal(Application.guessItemCategory("Lucky stone"), undefined);
  });

  test("adding by name alone picks a sensible category", async () => {
    const { packing } = setup();
    const { item } = await packing.add("t1", { name: "USB cable", quantity: 1, acquiredDuringTrip: false });
    assert.equal(item.category, "Electronics");
  });
});

describe("filling a trip", () => {
  test("the starter set creates a library once, with essentials marked", async () => {
    const { library, items } = setup();
    const added = await library.addStarterItems();
    assert.ok(added > 10);
    assert.equal(await library.addStarterItems(), 0, "running it again adds nothing");
    const passport = (await items.list()).find((item) => item.name === "Passport");
    assert.equal(passport.essential, true);
  });

  test("essentials land on a new trip in one step, with default quantities", async () => {
    const { library, packing } = setup();
    const socks = await library.create({ name: "Socks", essential: true, defaultQuantity: 4 });
    await library.create({ name: "Kite" });
    assert.equal(await packing.addEssentials("t1"), 1);
    const catalog = await packing.catalog("t1");
    assert.deepEqual(catalog.entries.map((entry) => [entry.item.id, entry.tripItem.quantity, entry.tripItem.state]), [[socks.id, 4, "need"]]);
    assert.equal(await packing.addEssentials("t1"), 0, "nothing is added twice");
  });

  test("copying a previous trip brings quantities but not things bought there", async () => {
    const { packing } = setup();
    const charger = await packing.add("old", { name: "Charger", quantity: 2, acquiredDuringTrip: false });
    await packing.add("old", { name: "Souvenir mug", quantity: 1, acquiredDuringTrip: true });
    await packing.advance(charger.tripItem.id);
    assert.equal(await packing.copyFromTrip("new", "old"), 1);
    const [entry] = (await packing.catalog("new")).entries;
    assert.equal(entry.item.name, "Charger");
    assert.equal(entry.tripItem.quantity, 2);
    assert.equal(entry.tripItem.state, "need", "copied items start fresh");
  });
});

describe("moving things", () => {
  test("several items can be packed at once, only within the trip", async () => {
    const { packing } = setup();
    const a = await packing.add("t1", { name: "A", quantity: 1, acquiredDuringTrip: false });
    const b = await packing.add("t1", { name: "B", quantity: 1, acquiredDuringTrip: false });
    const other = await packing.add("t2", { name: "C", quantity: 1, acquiredDuringTrip: false });
    const moved = await packing.setStates("t1", [a.tripItem.id, b.tripItem.id, other.tripItem.id], "packed");
    assert.equal(moved, 2);
    assert.equal((await packing.getTripItem(other.tripItem.id)).state, "need");
  });

  test("retreat undoes one step and stops at the start", async () => {
    const { packing } = setup();
    const { tripItem } = await packing.add("t1", { name: "Hat", quantity: 1, acquiredDuringTrip: false });
    await packing.advance(tripItem.id);
    assert.equal((await packing.retreat(tripItem.id)).state, "need");
    assert.equal((await packing.retreat(tripItem.id)).state, "need");
  });

  test("an item can jump straight to a state", async () => {
    const { packing } = setup();
    const { tripItem } = await packing.add("t1", { name: "Hat", quantity: 1, acquiredDuringTrip: false });
    assert.equal((await packing.setState(tripItem.id, "with-me")).state, "with-me");
    await assert.rejects(packing.setState(tripItem.id, "lost"));
  });

  test("essential flag can be toggled and cleared", async () => {
    const { library } = setup();
    const item = await library.create({ name: "Glasses" });
    assert.equal((await library.setEssential(item.id, true)).essential, true);
    assert.equal("essential" in (await library.setEssential(item.id, false)), false);
  });
});

describe("safety net", () => {
  function safetyNet(initial) {
    let data = structuredClone(initial);
    const checkpoints = new MemoryRepo();
    checkpoints.latest = async () => (await checkpoints.list())[0];
    checkpoints.list = async () => [...checkpoints.records.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    let restored = null;
    let lastExportedAt;
    const backups = {
      async exportBackup() { return { format: "x", data: structuredClone(data) }; },
      encodeBackup: (envelope) => JSON.stringify(envelope),
      async restoreBackup(text) { restored = JSON.parse(text); return { recordCount: 0 }; },
      async summary() { return { recordCount: Object.values(data).reduce((sum, list) => sum + list.length, 0) }; },
    };
    const settings = {
      async getLastExportedAt() { return lastExportedAt; },
      async setLastExportedAt(value) { lastExportedAt = value; },
    };
    const service = new Application.SafetyNetService(backups, checkpoints, settings, () => "system");
    return { service, checkpoints, setData: (next) => { data = structuredClone(next); }, restored: () => restored };
  }
  const oneTrip = { trips: [{ id: "t1" }], items: [] };
  const hour = 60 * 60 * 1000;

  test("does nothing for an empty app and skips unchanged data", async () => {
    const empty = safetyNet({ trips: [], items: [] });
    assert.equal(await empty.service.capture(), "empty");
    const net = safetyNet(oneTrip);
    const start = new Date("2026-10-01T10:00:00Z");
    assert.equal(await net.service.capture(start), "saved");
    assert.equal(await net.service.capture(new Date(start.getTime() + 3 * hour)), "unchanged");
  });

  test("changes within an hour refresh the newest snapshot instead of piling up", async () => {
    const net = safetyNet(oneTrip);
    const start = new Date("2026-10-01T10:00:00Z");
    await net.service.capture(start);
    net.setData({ trips: [{ id: "t1" }, { id: "t2" }], items: [] });
    await net.service.capture(new Date(start.getTime() + 10 * 60 * 1000));
    assert.equal((await net.service.list()).length, 1);
    net.setData({ trips: [{ id: "t1" }], items: [{ id: "i" }] });
    await net.service.capture(new Date(start.getTime() + 2 * hour));
    assert.equal((await net.service.list()).length, 2);
  });

  test("keeps a bounded history", async () => {
    const net = safetyNet(oneTrip);
    for (let index = 0; index < Application.CHECKPOINT_LIMIT + 5; index += 1) {
      net.setData({ trips: [{ id: `t${index}` }], items: [] });
      await net.service.capture(new Date(Date.UTC(2026, 9, 1) + index * 2 * hour));
    }
    assert.equal((await net.service.list()).length, Application.CHECKPOINT_LIMIT);
  });

  test("restoring saves the present first, so it can be undone", async () => {
    const net = safetyNet(oneTrip);
    const start = new Date("2026-10-01T10:00:00Z");
    await net.service.capture(start);
    const [first] = await net.service.list();
    net.setData({ trips: [{ id: "t1" }, { id: "t2" }], items: [] });
    await net.service.restore(first.id, new Date(start.getTime() + 2 * hour));
    assert.deepEqual(net.restored().data, oneTrip);
    assert.equal((await net.service.list()).length, 2);
  });

  test("suggests a file backup until one is made, then again after two weeks of changes", async () => {
    const net = safetyNet(oneTrip);
    const start = new Date("2026-10-01T10:00:00Z");
    await net.service.capture(start);
    assert.equal((await net.service.status(start)).suggestExport, true);
    await net.service.markExported(new Date(start.getTime() + hour));
    assert.equal((await net.service.status(new Date(start.getTime() + 2 * hour))).suggestExport, false);
    net.setData({ trips: [{ id: "t1" }, { id: "t2" }], items: [] });
    const later = new Date(start.getTime() + 15 * 24 * hour);
    await net.service.capture(later);
    assert.equal((await net.service.status(later)).suggestExport, true);
  });
});

describe("written lists", () => {
  const line = (text) => Application.parseThingsLine(text);

  test("a heading, then things, with quantities, maybes and notes", () => {
    const parsed = line("Clothes - 3 pajamas, socks x5, belt, sunscreen (spf 50), trimmer charger?");
    assert.equal(parsed.group, "Clothes");
    assert.deepEqual(parsed.items.map(({ name, quantity, maybe, note }) => [name, quantity ?? 1, Boolean(maybe), note ?? ""]), [
      ["Pajamas", 3, false, ""], ["Socks", 5, false, ""], ["Belt", 1, false, ""], ["Sunscreen", 1, false, "spf 50"], ["Trimmer charger", 1, true, ""],
    ]);
  });

  test("dashes inside words stay words; spaced dashes separate", () => {
    const parsed = line("Mobile-charger, earphone - laptop-charger");
    assert.equal(parsed.group, undefined);
    assert.deepEqual(parsed.items.map((item) => item.name), ["Mobile-charger", "Earphone", "Laptop-charger"]);
  });

  test("a single word is not a list", () => {
    assert.equal(line("Books"), undefined);
  });

  test("the + bar reads a whole line and words like 'covers' are not rupees", () => {
    const ctx = { now: new Date("2026-09-30T09:00:00Z"), timeZone: "Asia/Kolkata" };
    const intent = Application.parseCapture("3 blankets, 3 towels, 1 bedsheet, 2 pillow covers", ctx);
    assert.equal(intent.kind, "thing");
    assert.equal(intent.items.length, 4);
    assert.equal(Application.parseCapture("Foodstuff - walnut, almond, 2 gingers, fruits", ctx).group, "Foodstuff");
  });

  test("a line lands in its group, in order, and updates what is already there", async () => {
    const { packing, items } = setup();
    await packing.add("t1", { name: "Socks", quantity: 1, acquiredDuringTrip: false });
    const result = await packing.addDrafts("t1", [
      { name: "Pajamas", quantity: 3 }, { name: "Shirts", quantity: 3 }, { name: "shirts", quantity: 4 }, { name: "Socks", quantity: 5 }, { name: "Belt", maybe: true },
    ], "clothes");
    assert.deepEqual([result.added, result.updated, result.group], [3, 1, "Clothes"]);
    const catalog = await packing.catalog("t1");
    const byName = Object.fromEntries(catalog.entries.map((entry) => [entry.item.name, entry]));
    assert.equal(byName.Shirts.tripItem.quantity, 7, "the same thing twice in one line adds up");
    assert.equal(byName.Socks.tripItem.quantity, 5);
    assert.equal(byName.Socks.item.category, "Clothes", "naming a group moves the thing into it");
    assert.equal(byName.Belt.tripItem.maybe, true);
    assert.deepEqual(catalog.entries.map((entry) => entry.item.name), ["Socks", "Pajamas", "Shirts", "Belt"]);
    assert.equal((await items.list()).length, 4);
  });

  test("groups follow the order they were first written, and maybes settle by packing", async () => {
    const { packing } = setup();
    await packing.addDrafts("t1", [{ name: "Walnut" }, { name: "Almond" }], "Foodstuff");
    await packing.addDrafts("t1", [{ name: "Blanket" }, { name: "Towel", maybe: true }], "Bedding");
    const catalog = await packing.catalog("t1");
    const view = Application.selectThings(catalog, "pack");
    assert.deepEqual(view.groups.map((group) => [group.name, group.total, group.entries.length]), [["Foodstuff", 2, 2], ["Bedding", 1, 2]]);
    const towel = catalog.entries.find((entry) => entry.item.name === "Towel");
    const settled = await packing.settle(towel.tripItem.id, "packed");
    assert.equal(settled.state, "packed");
    assert.equal("maybe" in settled, false);
  });

  test("renaming a group can merge it into another", async () => {
    const { library, items } = setup();
    await library.create({ name: "Shirt", category: "Clothes" });
    await library.create({ name: "Scarf", category: "Clothing" });
    const result = await library.renameGroup("Clothes", "clothing");
    assert.equal(result.group, "Clothing");
    assert.deepEqual((await items.list()).map((item) => item.category), ["Clothing", "Clothing"]);
  });
});

describe("still to get, and where it is", () => {
  test("a written line can mark things to get, and packing clears the mark", async () => {
    const { packing, tripItems } = setup();
    const line = Application.parseThingsLine("Toiletries: buy razor, paste (to buy), soap (the lavender one)");
    await packing.addDrafts("t1", line.items, line.group);
    const byName = async () => {
      const catalog = await packing.catalog("t1");
      return Object.fromEntries(catalog.entries.map((entry) => [entry.item.name, entry.tripItem]));
    };
    let things = await byName();
    assert.equal(things.Razor.toGet, true);
    assert.equal(things.Paste.toGet, true);
    assert.equal(things.Soap.toGet, undefined);
    assert.equal(things.Soap.notes, "the lavender one", "an ordinary note stays a note");
    await packing.setState(things.Razor.id, "packed");
    things = await byName();
    assert.equal(things.Razor.toGet, undefined, "packed means got");
    await packing.setToGet(things.Soap.id, true);
    assert.equal((await tripItems.get(things.Soap.id)).toGet, true);
  });

  test("editing one detail never drops another", async () => {
    const { packing } = setup();
    const { tripItem } = await packing.add("t1", { name: "Charger", quantity: 1, acquiredDuringTrip: false });
    const placed = await packing.updateTripItem(tripItem.id, { quantity: 1, state: "with-me", acquiredDuringTrip: false, location: "Hotel desk", bag: "", notes: "" });
    assert.equal(placed.location, "Hotel desk");
    const cleared = await packing.updateTripItem(tripItem.id, { quantity: 2, state: "with-me", acquiredDuringTrip: false, location: "", bag: "", notes: "" });
    assert.equal(cleared.location, undefined, "an emptied field is removed");
  });

  test("the pack view counts what is still to get", () => {
    const entry = (id, state, extra = {}) => ({ item: { id, name: id, category: "Misc" }, tripItem: { id, itemId: id, state, quantity: 1, createdAt: id, ...extra } });
    const packingModel = { entries: [entry("a", "need", { toGet: true }), entry("b", "ready"), entry("c", "packed")] };
    assert.equal(Application.selectThings(packingModel, "pack").toGet.length, 1);
    assert.equal(Application.selectThings(packingModel, "away").toGet.length, 0);
  });
});

describe("the last day", () => {
  test("what is still open before leaving, and a calm all-clear", () => {
    const entry = (id, state, extra = {}) => ({ item: { id, name: id, category: "Misc" }, tripItem: { id, itemId: id, state, quantity: 1, createdAt: id, ...extra } });
    const packing = { entries: [entry("a", "with-me"), entry("b", "return-packed"), entry("c", "with-me", { maybe: true }), entry("d", "need")] };
    const open = Application.selectLeaving({
      tasks: [{ id: "t", completed: false }, { id: "u", completed: true }],
      payables: [{ id: "p", paid: false, amount: 3200 }, { id: "q", paid: true, amount: 50 }],
    }, packing);
    assert.deepEqual(open, { toPack: 1, unpaid: 1, unpaidAmount: 3200, openTasks: 1, clear: false });
    const clear = Application.selectLeaving({ tasks: [], payables: [] }, { entries: [entry("b", "return-packed"), entry("d", "need")] });
    assert.equal(clear.clear, true, "things that never left home don't hold you back");
  });
});

describe("each part of a journey at a glance", () => {
  const trip = { id: "t1", name: "Hampi", startDate: "2026-09-28", endDate: "2026-10-03", timeZone: "Asia/Kolkata", kind: "short" };
  const stamp = "2026-09-28T04:00:00.000Z";
  const snapshot = {
    itineraryEvents: [{ id: "e1", tripId: "t1", title: "Coracle", startsAt: "2026-10-01T03:30:00.000Z", personIds: [], documentIds: [], expenseIds: [], completed: false }],
    tasks: [{ id: "k1", title: "Call home", completed: false, dueAt: "2026-09-30T18:30:00.000Z" }],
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
  };
  const habits = [{ habit: { id: "h1", title: "Stretch", cadence: "daily" }, satisfied: true, due: true, periodLabel: "Today" }];
  const glance = Application.selectGlance(snapshot, trip, "2026-09-30", habits);

  test("days carry what falls on them and what was spent", () => {
    assert.equal(glance.days.length, 6);
    const byDate = Object.fromEntries(glance.days.map((day) => [day.date, day]));
    assert.equal(byDate["2026-10-01"].count, 2, "a plan and a to-do due at local midnight, on their local day");
    assert.equal(byDate["2026-10-02"].count, 1, "a payment on its due day");
    assert.equal(byDate["2026-10-01"].isPast, false);
    assert.equal(byDate["2026-10-01"].spent, 0);
    assert.equal(byDate["2026-09-30"].spent, 1250);
    assert.equal(byDate["2026-09-30"].isToday, true);
    assert.equal(byDate["2026-09-29"].isPast, true);
  });

  test("money: spent, budget, still to pay, and where it went", () => {
    assert.equal(glance.money.spent, 1370);
    assert.equal(glance.money.budget, 10000);
    assert.equal(glance.money.toPay, 3200);
    assert.deepEqual(glance.money.categories.map((category) => [category.name, category.amount]), [["Transport", 1250], ["Food", 120], ["Stay", 0]]);
    assert.equal(glance.money.categories.find((category) => category.name === "Stay").budget, 5000, "a budgeted category shows before any spending");
  });

  test("rhythm: a dot for each day so far", () => {
    assert.deepEqual(glance.rhythm.habits[0].days, [true, false, true]);
    assert.deepEqual(glance.rhythm.goals, [{ id: "g1", title: "Vittala at sunset", done: true }]);
  });

  test("company: each person once, with how you met", () => {
    assert.deepEqual(glance.company.people, [{ id: "n1", name: "Lakshmi", context: "runs the homestay" }]);
    assert.deepEqual(glance.company.places, [{ id: "pl1", name: "Mango Tree" }]);
  });
});

describe("the page: the whole list as text", () => {
  const names = async (packing) => (await packing.catalog("t1")).entries.map((entry) => entry.item.name);
  const text = async (packing) => Application.listText(await packing.catalog("t1"));

  test("the list reads back as it was written, and saving it unchanged changes nothing", async () => {
    const { packing } = setup();
    const written = "Clothing: 3 T-shirts, Socks, Jacket?\nToiletries: Toothbrush, buy Sunscreen, Cream (for the eyes, at night)";
    const first = await packing.writeList("t1", Application.parseList(written));
    assert.deepEqual(first.added, ["T-shirts", "Socks", "Jacket", "Toothbrush", "Sunscreen", "Cream"]);
    assert.equal(await text(packing), written);
    const again = await packing.writeList("t1", Application.parseList(await text(packing)), true);
    assert.deepEqual(again, { added: [], updated: [], removed: [] });
  });

  test("editing the text adds, changes, removes and reorders, keeping where things are", async () => {
    const { packing } = setup();
    await packing.writeList("t1", Application.parseList("Clothing: Socks, Jacket\nToiletries: Toothbrush, Razor"));
    const socks = (await packing.catalog("t1")).entries.find((entry) => entry.item.name === "Socks");
    await packing.setState(socks.tripItem.id, "packed");
    const preview = await packing.writeList("t1", Application.parseList("Toiletries: Toothbrush, Soap\nClothing: 2 Socks, Jacket?"), true);
    assert.deepEqual(preview, { added: ["Soap"], updated: ["Socks", "Jacket"], removed: ["Razor"] });
    assert.deepEqual(await names(packing), ["Socks", "Jacket", "Toothbrush", "Razor"], "a preview saves nothing");
    await packing.writeList("t1", Application.parseList("Toiletries: Toothbrush, Soap\nClothing: 2 Socks, Jacket?"));
    assert.deepEqual(await names(packing), ["Toothbrush", "Soap", "Socks", "Jacket"], "the written order becomes the order");
    const after = (await packing.catalog("t1")).entries.find((entry) => entry.item.name === "Socks").tripItem;
    assert.equal(after.state, "packed");
    assert.equal(after.quantity, 2);
  });

  test("things added later follow the written list", async () => {
    const { packing } = setup();
    await packing.writeList("t1", Application.parseList("Clothing: Socks, Jacket"));
    await packing.addDrafts("t1", [{ name: "Scarf" }], "Clothing");
    assert.deepEqual(await names(packing), ["Socks", "Jacket", "Scarf"]);
  });

  test("a line without a heading keeps each thing's usual group", async () => {
    const { packing } = setup();
    await packing.writeList("t1", Application.parseList("passport, phone charger"));
    const groups = (await packing.catalog("t1")).entries.map((entry) => entry.item.category);
    assert.deepEqual(groups, ["Books & documents", "Electronics"]);
  });
});

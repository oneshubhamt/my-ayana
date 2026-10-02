// Things grouped for you when you don't name a group, and lists written or pasted as one block.
import assert from "node:assert/strict";
import test, { describe, afterEach } from "node:test";

import { Application, freshApp, packingOf } from "./support/app.mjs";
import { asLines, asSingles, groupSets, keywordGroups, measureGroups } from "./support/groups.mjs";
import { LABELLED_CONTEXT, loadMeaningTable } from "./support/readings.mjs";
const { grouper, groupsFor, configureGrouping, parseCapture, latticeEngine, rulesEngine } = Application;

const meaning = loadMeaningTable();
const sets = groupSets();
afterEach(() => configureGrouping({ automatic: true, meaning: undefined }));

describe("grouping things", () => {
  test("on things it was never tuned on, it files more right than the keyword table, and none confidently wrong", () => {
    for (const [name, entries] of [["held out", asSingles(sets.heldOut)], ["development", asSingles(sets.dev)], ["lines", asLines(sets.lines)]]) {
      const ours = measureGroups(grouper({ meaning }), entries);
      const keywords = measureGroups(keywordGroups, entries);
      assert.ok(ours.right > keywords.right, `${name}: ${ours.right} right, against ${keywords.right}`);
      assert.equal(ours.wrong, 0, `${name}: filed confidently wrong: ${ours.misses.join("; ")}`);
      // A "?" on a wrong group is a question, not a mistake made silently; still, it is rare.
      assert.ok(ours.unsureWrong <= 0.05 * ours.things, `${name}: ${ours.unsureWrong} wrong with a "?"`);
    }
  });
  test("your groups first: things follow the groups you keep, under your names", () => {
    const yours = grouper({ library: sets.yours.library, meaning });
    assert.equal(yours.groupFor("soap")?.group, "Toiletries", "your Toiletries stands for the starter Personal care");
    assert.equal(yours.groupFor("tonge cleaner")?.group, "Toiletries", "a slip of one of yours is yours");
    assert.equal(yours.groupFor("steel bottle")?.group, "Kitchen");
    assert.equal(yours.groupFor("laptop charger")?.group, "Electronics");
    const asked = sets.yours.asked.map(({ item, groups }) => ({ names: [item], groups: [groups] }));
    const measured = measureGroups(yours, asked);
    assert.ok(measured.right > measureGroups(keywordGroups, asked).right && measured.wrong === 0, `${measured.right} of ${measured.things}`);
  });
  test("a line agrees with itself: what nothing places takes its line's group", () => {
    const [, cheera] = grouper({ meaning }).groupLine(["brush", "cheera", "soap", "toothpaste", "shampoo"]);
    assert.deepEqual(cheera, { group: "Personal care", sure: false, by: "line" });
    assert.equal(grouper({ meaning }).groupLine(["cheera", "taxi"])[0], undefined, "too few to agree");
  });
  test("switched off, nothing is grouped for you", () => {
    configureGrouping({ automatic: false });
    assert.deepEqual(groupsFor(["soap", "almonds"], []), [undefined, undefined]);
  });
});

describe("filing things", () => {
  const journey = async () => {
    const app = freshApp();
    const trip = await app.trips.create({ name: "Goa", kind: "short", startDate: "2026-10-01", endDate: "2026-10-03" });
    const groupOf = async (name) => (await packingOf(app, trip.id)).entries.find((entry) => entry.item.name.toLowerCase() === name)?.item.category;
    return { app, trip, groupOf };
  };
  test("a new thing goes into its group; a heading you write always wins; a thing you keep keeps its own", async () => {
    const { app, trip, groupOf } = await journey();
    await app.packing.addDrafts(trip.id, [{ name: "almonds" }, { name: "blanket" }]);
    assert.equal(await groupOf("almonds"), "Food");
    assert.equal(await groupOf("blanket"), "Bedding");
    await app.packing.addDrafts(trip.id, [{ name: "walnuts" }], "Snacks");
    assert.equal(await groupOf("walnuts"), "Snacks");
    await app.library.create({ name: "Kindle", category: "Books & documents" });
    await app.packing.addDrafts(trip.id, [{ name: "Kindle" }]);
    assert.equal(await groupOf("kindle"), "Books & documents");
  });
  test("switched off, a new thing waits in Miscellaneous unless you name its group", async () => {
    configureGrouping({ automatic: false });
    const { app, trip, groupOf } = await journey();
    await app.packing.addDrafts(trip.id, [{ name: "almonds", category: "Food" }, { name: "charger" }]);
    assert.equal(await groupOf("charger"), "Miscellaneous");
    await app.packing.addDrafts(trip.id, [{ name: "biscuits" }], "Food");
    assert.equal(await groupOf("biscuits"), "Food");
  });
  test("several lists at once are kept whole, each in its own group", async () => {
    const { app, trip, groupOf } = await journey();
    const results = await app.packing.addLines(trip.id, [{ group: "Medicines", items: [{ name: "crocin" }, { name: "dolo" }] }, { items: [{ name: "brush" }, { name: "cheera" }, { name: "soap" }] }]);
    assert.deepEqual(results.map((result) => result.added), [2, 3]);
    assert.equal(await groupOf("crocin"), "Medicines");
    assert.equal(await groupOf("cheera"), "Personal care");
    // A bad line fails the whole block: nothing of it is kept.
    await assert.rejects(app.packing.addLines(trip.id, [{ items: [{ name: "towel" }] }, { items: [{ name: "x".repeat(400) }] }]));
    assert.equal(await groupOf("towel"), undefined);
  });
});

describe("lists written or pasted as one block", () => {
  const block = "Medicines - ahaglow, clindamycine-adaplene, eye stuff; Copper, normal bottle, glass; Mobile-charger, earphone, laptop-charger, harddisk, trimmer-charger?; Books; Clothes - 3 pajamas - 3 shirts , 4 shirts, 4 pants , 3 ug, 5 socks, belt ; 3 blankets, 3 towels, 1 bedsheet, 2 pillow covers; Brush, cheera, soap, toothpaste, shampoo; Id, atm, other cards, cash, keys ; Foodstuff - walnut, almond, anjeer, chohara, flax - beet, 2 gingers, fruits";
  test("your packing list, pasted whole: nine lists, the headings as written, by either engine", () => {
    for (const engine of [rulesEngine, latticeEngine]) {
      const reading = engine.read(block, LABELLED_CONTEXT);
      assert.equal(reading.as, "keep");
      assert.deepEqual(reading.intent.lists.map((line) => [line.group ?? null, line.items.length]), [["Medicines", 3], [null, 3], [null, 5], [null, 1], ["Clothes", 7], [null, 4], [null, 5], [null, 5], ["Foodstuff", 8]], engine.name);
    }
    assert.equal(parseCapture("Clothes: 3 shirts, socks. Toiletries: brush, paste", LABELLED_CONTEXT).lists.length, 2, "a full stop before a capital is a new line");
  });
  test("a block only where it says so: one list, or lines that are no lists, read as before", () => {
    assert.equal(parseCapture("brush; soap; paste", LABELLED_CONTEXT).lists, undefined, "one list with semicolons");
    assert.equal(parseCapture("brush; soap; paste", LABELLED_CONTEXT).items.length, 3);
    for (const line of ["taxi 450; dinner at 8", "Clothes - shirts; dinner tomorrow", "note: call mom; pack charger"]) assert.equal(parseCapture(line, LABELLED_CONTEXT).lists, undefined, line);
  });
  test("saved through the + bar: every thing, each list in its group", async () => {
    const app = freshApp();
    const trip = await app.trips.create({ name: "Goa", kind: "short", startDate: "2026-10-01", endDate: "2026-10-03" });
    const intent = await app.capture.understand(block, trip.id);
    const outcome = await app.capture.save(intent, trip.id, block);
    assert.match(outcome.label, /9 lists/);
    const entries = (await packingOf(app, trip.id)).entries;
    const group = (name) => entries.find((entry) => entry.item.name.toLowerCase() === name)?.item.category;
    assert.equal(group("ahaglow"), "Medicines");
    assert.equal(group("walnut"), "Foodstuff");
    assert.equal(group("pajamas"), "Clothes");
    assert.equal(group("cheera"), "Personal care");
    assert.equal(group("bedsheet"), "Bedding");
    assert.equal(entries.find((entry) => entry.item.name.toLowerCase() === "shirts")?.tripItem.quantity, 7, "3 shirts and 4 shirts are 7");
  });
});

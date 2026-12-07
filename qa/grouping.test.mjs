// Things grouped for you when you don't name a group, and runs of things written without commas.
import assert from "node:assert/strict";
import test, { describe } from "node:test";

import { Application, FirstReader, freshApp, packingOf } from "./support/app.mjs";
import { asLines, asSingles, groupSets, keywordGroups, measureGroups } from "./support/groups.mjs";
import { LABELLED_CONTEXT, loadMeaningTable } from "./support/readings.mjs";
const { grouper, ThingGrouping, latticeEngine, itemKnowledge, splitThings, ItemCategories } = Application;
const { parseCapture } = FirstReader;

const meaning = loadMeaningTable();
const sets = groupSets();

describe("grouping things", () => {
  test("the starter groups: what people carry on short trips and long stays", () => {
    assert.deepEqual(ItemCategories.defaults, ["Clothing", "Footwear", "Toiletries", "Medicines", "Electronics", "Documents & money", "Books & stationery", "Food & snacks", "Bedding & linen", "Kitchen", "Accessories", "Bags & organisers", "Outdoors & sport", "Laundry & cleaning", "Baby & kids", "Gifts", "Miscellaneous"]);
  });
  test("on things written blind, it files far more right than the keyword table did, and rarely wrong without asking", () => {
    assert.ok(sets.heldOut.length >= 500, "the blind set is there");
    for (const [name, entries] of [["held out", asSingles(sets.heldOut)], ["development", asSingles(sets.dev)], ["lines", asLines(sets.lines)]]) {
      const ours = measureGroups(grouper({ meaning }), entries);
      const keywords = measureGroups(keywordGroups, entries);
      assert.ok(ours.right >= keywords.right + 0.3 * ours.things, `${name}: ${ours.right} right, against ${keywords.right}`);
      assert.ok(ours.wrong <= 0.02 * ours.things && ours.wrong <= keywords.wrong, `${name}: filed confidently wrong ${ours.wrong} times`);
      // A "?" on a wrong group is a question, not a mistake made silently; still, it is rare.
      assert.ok(ours.unsureWrong <= 0.05 * ours.things, `${name}: ${ours.unsureWrong} wrong with a "?"`);
    }
    assert.ok(measureGroups(grouper({ meaning }), asSingles(sets.heldOut)).right >= 0.72 * sets.heldOut.length, "three in four blind things filed right");
  });
  test("your groups first: things follow the groups you keep, under your names", () => {
    const yours = grouper({ library: sets.yours.library, meaning });
    assert.equal(yours.groupFor("soap")?.group, "Bathroom", "your Bathroom stands for the starter Toiletries");
    assert.equal(yours.groupFor("tonge cleaner")?.group, "Bathroom", "a slip of one of yours is yours");
    assert.equal(yours.groupFor("steel bottle")?.group, "Pantry");
    assert.equal(yours.groupFor("laptop charger")?.group, "Electronics");
    const asked = sets.yours.asked.map(({ item, groups }) => ({ names: [item], groups: [groups] }));
    const measured = measureGroups(yours, asked);
    assert.ok(measured.right > measureGroups(keywordGroups, asked).right && measured.wrong === 0, `${measured.right} of ${measured.things}`);
  });
  test("words compared as words: the same word beats its plural, a space inside a word is no space", () => {
    assert.equal(grouper({}).groupFor("glass")?.group, "Kitchen", "the glass, not the glasses");
    assert.equal(grouper({}).groupFor("tooth paste")?.group, "Toiletries");
    assert.equal(grouper({}).groupFor("ladoos")?.group, "Food & snacks", "a spelling of laddoo");
  });
  test("neighbours agree: what nothing places takes the group of the things around it", () => {
    const [, mystery] = grouper({ meaning }).groupLine(["brush", "zorbax", "soap", "toothpaste", "shampoo"]);
    assert.deepEqual(mystery, { group: "Toiletries", sure: false, by: "line" });
    assert.equal(grouper({ meaning }).groupLine(["zorbax", "taxi"])[0], undefined, "too few to agree");
  });
  test("placed by meaning alone, it asks", () => {
    for (const guess of grouper({ meaning }).groupLine(asSingles(sets.dev).flatMap(({ names }) => names))) if (guess?.by === "near" && guess.sure) assert.ok(guess.group);
    const byMeaning = grouper({ meaning }, { near: 2 }).groupFor("cardigan");
    assert.ok(!byMeaning || !byMeaning.sure);
  });
  test("switched off, nothing is grouped for you", () => {
    const grouping = new ThingGrouping();
    assert.equal(grouping.groupsFor(["soap"], [])[0]?.group, "Toiletries", "on unless switched off");
    grouping.configure({ automatic: false });
    assert.deepEqual(grouping.groupsFor(["soap", "almonds"], []), [undefined, undefined]);
  });
});

describe("runs of things written without commas", () => {
  const known = itemKnowledge();
  const names = (line) => splitThings(line.split(/\s+/), known)?.map((thing) => `${thing.quantity ? `${thing.quantity} ` : ""}${thing.name}`);
  test("a known thing stays whole, two known things part, a describing word joins its thing, counts count", () => {
    assert.deepEqual(names("toothbrush toothpaste phone charger 3 shirts socks belt"), ["toothbrush", "toothpaste", "phone charger", "3 shirts", "socks", "belt"]);
    assert.deepEqual(names("steel tiffin woollen cap laptop mouse"), ["steel tiffin", "woollen cap", "laptop", "mouse"]);
    assert.deepEqual(names("two pairs of jeans and a water bottle"), ["2 jeans", "water bottle"]);
    assert.equal(names("phone charger"), undefined, "one thing: nothing to cut");
  });
  test("measured: most things found in dumps written blind, and the + bar reads them as things", () => {
    const norm = (text) => text.toLowerCase().replace(/[^a-z ]/g, "").replace(/\s+/g, " ").trim();
    let found = 0;
    let of = 0;
    for (const dump of sets.heldOutDumps) {
      const reading = latticeEngine.read(dump.line, { ...LABELLED_CONTEXT, meaning });
      const got = (reading.as === "keep" ? reading.intent.items ?? [{ name: reading.intent.text }] : []).map((item) => norm(item.name));
      found += dump.items.filter((item) => got.includes(norm(item.item))).length;
      of += dump.items.length;
    }
    // 307 of 471 when written (65%); comma-less dumps are the weak part (see PARSER.md).
    assert.ok(found >= 0.6 * of, `${found} of ${of} things found`);
    const things = (dumps) => dumps.filter((dump) => latticeEngine.read(dump.line, { ...LABELLED_CONTEXT, meaning }).intent.kind === "thing").length;
    const written = sets.dumps.filter((each) => each.style !== "synthetic");
    assert.equal(things(written), written.length, "every dump of ours reads as things");
    const synthetic = sets.dumps.filter((each) => each.style === "synthetic");
    assert.ok(things(synthetic) >= 0.95 * synthetic.length, `${things(synthetic)} of ${synthetic.length} made-up dumps read as things`);
  });
  test("a clause before a list belongs to it: 'I need to pack …', 'we need …'", () => {
    const read = (line) => latticeEngine.read(line, { ...LABELLED_CONTEXT, meaning }).intent;
    assert.deepEqual(read("okay so I need to pack three shirts two pairs of jeans my charger and the power bank").items.map((item) => item.name), ["Shirts", "Jeans", "Charger", "Power bank"]);
    assert.equal(read("I need to call mom").kind, "task", "a to-do stays a to-do");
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
    await app.packing.addDrafts(trip.id, [{ name: "almonds" }, { name: "blanket" }, { name: "hangers" }]);
    assert.deepEqual([await groupOf("almonds"), await groupOf("blanket"), await groupOf("hangers")], ["Food & snacks", "Bedding & linen", "Laundry & cleaning"]);
    await app.packing.addDrafts(trip.id, [{ name: "walnuts" }], "Snacks");
    assert.equal(await groupOf("walnuts"), "Snacks");
    await app.library.create({ name: "Kindle", category: "Reading" });
    await app.packing.addDrafts(trip.id, [{ name: "Kindle" }]);
    assert.equal(await groupOf("kindle"), "Reading");
  });
  test("switched off, a new thing waits in Miscellaneous unless you name its group", async () => {
    const { app, trip, groupOf } = await journey();
    app.grouping.configure({ automatic: false });
    await app.packing.addDrafts(trip.id, [{ name: "almonds", category: "Food & snacks" }, { name: "charger" }]);
    assert.equal(await groupOf("charger"), "Miscellaneous");
    await app.packing.addDrafts(trip.id, [{ name: "biscuits" }], "Food");
    assert.equal(await groupOf("biscuits"), "Food");
  });
  test("several lines at once are kept whole, each in its own group", async () => {
    const { app, trip, groupOf } = await journey();
    const results = await app.packing.addLines(trip.id, [{ group: "Medicines", items: [{ name: "crocin" }, { name: "dolo" }] }, { items: [{ name: "brush" }, { name: "zorbax" }, { name: "soap" }] }]);
    assert.deepEqual(results.map((result) => result.added), [2, 3]);
    assert.equal(await groupOf("crocin"), "Medicines");
    assert.equal(await groupOf("zorbax"), "Toiletries");
    // A bad line fails the whole: nothing of it is kept.
    await assert.rejects(app.packing.addLines(trip.id, [{ items: [{ name: "towel" }] }, { items: [{ name: "x".repeat(400) }] }]));
    assert.equal(await groupOf("towel"), undefined);
  });
  test("a run of things through the + bar: each its own thing, each in its group", async () => {
    const { app, trip, groupOf } = await journey();
    const line = "toothbrush passport 3 kurtas chappals phone charger almonds";
    const reading = latticeEngine.read(line, { now: Temporal.Now.instant(), timeZone: "Asia/Kolkata", inJourney: true, journeys: [] });
    await app.capture.save(reading.intent, trip.id, line);
    assert.deepEqual(await Promise.all(["toothbrush", "passport", "kurtas", "chappals", "phone charger", "almonds"].map(groupOf)), ["Toiletries", "Documents & money", "Clothing", "Footwear", "Electronics", "Food & snacks"]);
  });
});

describe("guesses you can check, and unsorted things you can sort", () => {
  const journey = async () => {
    const app = freshApp();
    const trip = await app.trips.create({ name: "Goa", kind: "short", startDate: "2026-10-01", endDate: "2026-10-03" });
    const item = async (name) => (await app.library.examples()).find((each) => each.name.toLowerCase() === name);
    return { app, trip, item };
  };
  test("a sure group is no guess; an unsure one, or none, is marked until you move or confirm it", async () => {
    const { app, trip, item } = await journey();
    await app.packing.addDrafts(trip.id, [{ name: "almonds" }, { name: "brush" }, { name: "flurbo" }, { name: "soap" }]);
    assert.equal((await item("almonds")).guessed, undefined, "almonds: sure");
    assert.deepEqual([(await item("flurbo")).category, (await item("flurbo")).guessed], ["Toiletries", true], "flurbo: its neighbours' group, asked");
    await app.packing.addDrafts(trip.id, [{ name: "zorbax" }]);
    assert.deepEqual([(await item("zorbax")).category, (await item("zorbax")).guessed], ["Miscellaneous", true], "nothing fits: unsorted");
    await app.packing.addDrafts(trip.id, [{ name: "quibble" }], "Gifts");
    assert.equal((await item("quibble")).guessed, undefined, "a group you name is no guess");
    await app.library.update((await item("flurbo")).id, { name: "flurbo", category: "Kitchen" });
    assert.deepEqual([(await item("flurbo")).category, (await item("flurbo")).guessed], ["Kitchen", undefined], "moved by you: yours");
  });
  test("checking confirms the guesses; sorting proposes groups for the unsorted, applies the ones chosen, and undoes", async () => {
    const { app, trip, item } = await journey();
    await app.packing.addDrafts(trip.id, [{ name: "brush" }, { name: "flurbo" }, { name: "soap" }]);
    assert.equal(await app.library.confirmGroups([(await item("flurbo")).id]), 1);
    assert.equal((await item("flurbo")).guessed, undefined);
    await app.packing.addDrafts(trip.id, [{ name: "zorbax" }]);
    assert.deepEqual(await app.library.sortProposals(), [], "nothing fits yet");
    // You file a thing like it; now the unsorted one fits there too.
    await app.packing.addDrafts(trip.id, [{ name: "zorbax cream" }], "Skin");
    const proposals = await app.library.sortProposals();
    assert.deepEqual(proposals.map(({ name, group }) => [name, group]), [["zorbax", "Skin"]]);
    const before = await app.library.applyGroups(proposals.map(({ itemId, group }) => ({ itemId, group })));
    assert.deepEqual([(await item("zorbax")).category, (await item("zorbax")).guessed], ["Skin", undefined]);
    await app.library.restoreItems(before);
    assert.deepEqual([(await item("zorbax")).category, (await item("zorbax")).guessed], ["Miscellaneous", true], "undone exactly");
    // A thing you put in Miscellaneous yourself is never proposed.
    await app.library.update((await item("zorbax")).id, { name: "zorbax", category: "Miscellaneous" });
    assert.deepEqual(await app.library.sortProposals(), []);
  });
});

describe("the + bar is one line", () => {
  test("no block of lists: semicolons part things as commas do, and each line means what it says", () => {
    assert.equal(parseCapture("brush; soap; paste", LABELLED_CONTEXT).items.length, 3);
    for (const line of ["taxi 450; dinner at 8", "Clothes - shirts; dinner tomorrow"]) assert.equal(parseCapture(line, LABELLED_CONTEXT).lists, undefined, line);
    assert.equal(latticeEngine.read("Medicines - crocin, dolo; Clothes - 3 shirts", LABELLED_CONTEXT).intent.lists, undefined);
  });
});

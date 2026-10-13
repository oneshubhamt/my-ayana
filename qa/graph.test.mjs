import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { Graph as G } from "../.build/qa-runtime.mjs";
import { forAll } from "./support/property.mjs";

describe("calendar days are values, not elapsed hours", () => {
  test("accepts actual Gregorian dates, including leap centuries, and rejects rollover", () => {
    for (const value of ["0001-01-01", "0099-12-31", "2000-02-29", "2024-02-29", "9999-12-31"]) assert.equal(G.day(value), value);
    for (const value of ["0000-01-01", "1900-02-29", "2025-02-29", "2026-04-31", "2026-13-01", "2026-1-01", "2026-01-01T00:00Z", null, 0]) assert.throws(() => G.day(value), G.ContractError);
    assert.throws(() => G.addDays(G.day("9999-12-31"), 1), G.ContractError);
    assert.throws(() => G.addDays(G.day("0001-01-01"), -1), G.ContractError);
    assert.throws(() => G.addDays(G.day("2026-01-01"), 0.5), G.ContractError);
  });

  test("calendar movement has an inverse and counts the intervening dates", async () => {
    await forAll((gen) => [gen.date("1900-01-01", "2100-01-01"), gen.int(-4000, 4000)], ([value, count]) => {
      const shifted = G.addDays(G.day(value), count);
      assert.equal(G.addDays(shifted, -count), value);
      assert.equal(G.daysBetween(G.day(value), shifted), count);
    });
    assert.equal(G.addDays(G.day("2026-03-08"), 1), "2026-03-09");
    assert.equal(G.addDays(G.day("2026-11-01"), 1), "2026-11-02");
  });

  test("inclusive stays intersect on their shared day, symmetrically", async () => {
    const a = G.daySpan({ first: "2026-10-01", last: "2026-10-03" });
    const b = G.daySpan({ first: "2026-10-03", last: "2026-10-05" });
    assert.deepEqual(G.intersectDays(a, b), { first: "2026-10-03", last: "2026-10-03" });
    assert.equal(G.intersectDays(a, G.daySpan({ first: "2026-10-04", last: "2026-10-04" })), undefined);
    assert.throws(() => G.daySpan({ first: "2026-10-05", last: "2026-10-03" }), G.ContractError);
    await forAll((gen) => [gen.int(0, 30), gen.int(0, 30), gen.int(0, 30), gen.int(0, 30)], ([a, b, c, d]) => {
      const span = (x, y) => G.daySpan({ first: G.addDays(G.day("2026-01-01"), Math.min(x, y)), last: G.addDays(G.day("2026-01-01"), Math.max(x, y)) });
      assert.deepEqual(G.intersectDays(span(a, b), span(c, d)), G.intersectDays(span(c, d), span(a, b)));
    });
  });
});

describe("money stays exact and uncertainty stays visible", () => {
  const done = (minor, currency = "INR", direction = "out") => G.moneyValue({ state: "done", direction, amount: { minor, currency } });

  test("parses and prints the smallest unit of zero-, two-, three- and four-decimal currencies", () => {
    for (const [code, decimal, minor] of [["JPY", "450", 450], ["INR", "450.25", 45025], ["KWD", "1.005", 1005], ["CLF", "1.0001", 10001]]) {
      assert.deepEqual(G.amountFromDecimal(decimal, code), { minor, currency: code });
      assert.equal(G.amountToDecimal({ minor, currency: code }), decimal);
    }
    assert.equal(G.amountToDecimal(G.amountFromDecimal("0.1", "INR")), "0.10");
    // CLDR display rounding differs from ISO storage units for these currencies.
    assert.deepEqual(G.amountFromDecimal("1.25", "AFN"), { minor: 125, currency: "AFN" });
    assert.deepEqual(G.amountFromDecimal("1.005", "IQD"), { minor: 1005, currency: "IQD" });
    assert.deepEqual(G.amountFromDecimal("90071992547409.91", "INR"), { minor: Number.MAX_SAFE_INTEGER, currency: "INR" });
    for (const value of ["1.001", "-1", "NaN", "1e3", " 1", "1,000", "90071992547409.92"]) assert.throws(() => G.amountFromDecimal(value, "INR"), G.ContractError);
    assert.throws(() => G.amountFromDecimal("1.1", "JPY"), G.ContractError);
    assert.throws(() => G.amount({ minor: 1, currency: "ZZZ" }), G.ContractError);
    assert.throws(() => G.amount({ minor: 1.5, currency: "INR" }), G.ContractError);
  });

  test("decimal conversion round-trips without losing a smallest unit", async () => {
    await forAll((gen) => ({ minor: gen.int(0, 1_000_000_000), currency: gen.pick(["INR", "JPY", "KWD", "CLF"]) }), (value) => {
      assert.deepEqual(G.amountFromDecimal(G.amountToDecimal(value), value.currency), value);
    });
  });

  test("a payment can be planned before its amount is known; unknown is never silently zero", () => {
    const unknown = G.moneyValue({ state: "planned", direction: "out" });
    assert.equal(Object.hasOwn(unknown, "amount"), false);
    assert.deepEqual(G.moneyTotals([unknown]), []);
    assert.throws(() => G.moneyValue({ ...unknown, state: "done" }), G.ContractError);
    assert.throws(() => done(0), G.ContractError);
    assert.throws(() => G.moneyValue({ state: "done", direction: "sideways", amount: { minor: 1, currency: "INR" } }), G.ContractError);
  });

  test("currencies stay separate, planned sums stay out, and a refund cancels the spending", () => {
    const planned = G.moneyValue({ state: "planned", direction: "out", amount: { minor: 10000, currency: "INR" } });
    assert.deepEqual(G.moneyTotals([done(500), done(100, "INR", "in"), done(50, "JPY"), planned]), [{ currency: "INR", minor: 400 }, { currency: "JPY", minor: 50 }]);
    assert.deepEqual(G.moneyTotals([done(500), done(500, "INR", "in")]), [{ currency: "INR", minor: 0 }]);
    assert.deepEqual(G.moneyTotals([done(500, "INR", "in")]), [{ currency: "INR", minor: -500 }]);
  });

  test("totals are order-independent even when an intermediate total exceeds the safe range", async () => {
    const largest = Number.MAX_SAFE_INTEGER;
    const values = [done(largest), done(largest), done(largest, "INR", "in")];
    assert.deepEqual(G.moneyTotals(values), [{ currency: "INR", minor: largest }]);
    assert.deepEqual(G.moneyTotals(values.toReversed()), G.moneyTotals(values));
    assert.throws(() => G.moneyTotals([done(largest), done(1)]), G.ContractError);
    await forAll((gen) => gen.list(() => [gen.int(1, 100000), gen.pick(["INR", "JPY"]), gen.pick(["in", "out"])], 1, 20), (entries) => {
      const values = entries.map(([minor, code, direction]) => done(minor, code, direction));
      assert.deepEqual(G.moneyTotals(values), G.moneyTotals(values.toReversed()));
    });
  });
});

test("positions are bounded and keep their uncertainty", () => {
  assert.deepEqual(G.position({ latitude: -90, longitude: 180, accuracy: 0 }), { latitude: -90, longitude: 180, accuracy: 0 });
  for (const change of [{ latitude: 91 }, { longitude: -181 }, { accuracy: -1 }, { latitude: NaN }, { accuracy: Infinity }]) {
    assert.throws(() => G.position({ latitude: 15, longitude: 76, accuracy: 20, ...change }), G.ContractError);
  }
});

const edge = (from, role, to) => ({ from, role, to });
const fixture = () => G.topology({ nodes: [
  { id: "trip", kind: "journey" }, { id: "side", kind: "journey" },
  { id: "ravi", kind: "person" }, { id: "meera", kind: "person" },
  { id: "cafe", kind: "place" }, { id: "town", kind: "place" },
  { id: "charger", kind: "thing" }, { id: "bag", kind: "thing" },
  { id: "packed-charger", kind: "carried", owner: "trip", thing: "charger" },
  { id: "packed-bag", kind: "carried", owner: "trip", thing: "bag" },
  { id: "group", kind: "group" }, { id: "category", kind: "category" },
  { id: "dinner", kind: "intent", owner: "trip" }, { id: "meeting", kind: "moment", owner: "trip" },
  { id: "bill", kind: "money", owner: "trip" }, { id: "refund", kind: "money", owner: "trip" },
  { id: "budget", kind: "budget", owner: "trip" },
  { id: "passport", kind: "document" }, { id: "ticket", kind: "document", owner: "trip" },
  { id: "note", kind: "note", owner: "trip" }, { id: "photo", kind: "file", owner: "note" },
  { id: "trail", kind: "trail", owner: "trip" },
], links: [
  edge("dinner", "at", "cafe"), edge("dinner", "with", "ravi"), edge("meeting", "with", "ravi"),
  edge("meeting", "from", "dinner"), edge("bill", "for", "dinner"), edge("bill", "in", "category"),
  edge("charger", "in", "group"), edge("packed-charger", "in", "packed-bag"),
  edge("note", "mentions", "dinner"), edge("photo", "shows", "cafe"), edge("trip", "uses", "passport"),
  edge("side", "in", "trip"), edge("cafe", "in", "town"),
] });

describe("typed relationships describe the traveller's world", () => {
  test("a person can join several plans; one plan can include several people", () => {
    const after = G.editTopology(fixture(), { putLinks: [edge("dinner", "with", "meera"), edge("trip", "with", "ravi")] });
    assert.equal(after.links.filter((link) => link.from === "dinner" && link.role === "with").length, 2);
    assert.equal(after.links.filter((link) => link.to === "ravi").length, 3);
  });

  test("one-slot edits replace the old target, including a different allowed target kind", () => {
    const before = fixture();
    const after = G.editTopology(before, { putLinks: [edge("dinner", "at", "town"), edge("bill", "for", "refund")] });
    assert.deepEqual(after.links.filter((link) => link.from === "dinner" && link.role === "at"), [edge("dinner", "at", "town")]);
    assert.deepEqual(after.links.filter((link) => link.from === "bill" && link.role === "for"), [edge("bill", "for", "refund")]);
    // A stale request to remove the old relationship must not erase the new one.
    assert.deepEqual(G.editTopology(after, { removeLinks: [edge("dinner", "at", "cafe")] }), after);
  });

  test("a carried thing has one custodian, and its bag is carried on the same journey", () => {
    const before = G.editTopology(fixture(), { putLinks: [edge("packed-charger", "with", "ravi")] });
    const after = G.editTopology(before, { putLinks: [edge("packed-charger", "with", "meera")] });
    assert.deepEqual(after.links.filter((link) => link.from === "packed-charger" && link.role === "with"), [edge("packed-charger", "with", "meera")]);
    assert.throws(() => G.editTopology(before, { putNodes: [{ id: "other-bag", kind: "carried", owner: "side", thing: "bag" }], putLinks: [edge("packed-charger", "in", "other-bag")] }), /same journey/);
  });

  test("invalid relationships, missing endpoints, duplicate slots and borrowed owned documents are rejected", () => {
    const before = fixture();
    for (const link of [edge("dinner", "at", "ravi"), edge("dinner", "with", "missing"), edge("trip", "uses", "ticket")]) {
      assert.throws(() => G.editTopology(before, { putLinks: [link] }), G.ContractError);
    }
    assert.throws(() => G.topology({ nodes: before.nodes, links: [...before.links, edge("dinner", "at", "town")] }), /slot/);
    assert.throws(() => G.editTopology(before, { putLinks: [edge("dinner", "at", "town"), edge("dinner", "at", "cafe")] }), /twice/);
  });

  test("a bag, place or journey never contains itself, directly or indirectly", () => {
    for (const link of [edge("packed-bag", "in", "packed-charger"), edge("town", "in", "cafe"), edge("trip", "in", "side"), edge("trip", "in", "trip")]) {
      assert.throws(() => G.editTopology(fixture(), { putLinks: [link] }), /cycle/);
    }
  });

  test("ownership and intrinsic references are checked; each thing is carried once per journey", () => {
    for (const node of [
      { id: "bad", kind: "carried", thing: "charger" }, { id: "bad", kind: "carried", owner: "trip", thing: "ravi" },
      { id: "bad", kind: "person", owner: "trip" }, { id: "bad", kind: "file", owner: "missing" },
      { id: "bad", kind: "carried", owner: "trip", thing: "charger" },
    ]) assert.throws(() => G.editTopology(fixture(), { putNodes: [node] }), G.ContractError);
  });
});

describe("graph edits either preserve all laws or publish nothing", () => {
  test("deleting a journey deletes its ownership subtree and links, but keeps the library and side trips", () => {
    const after = G.editTopology(fixture(), { removeNodes: ["trip"] });
    assert.deepEqual(after.nodes.map((node) => node.id), ["bag", "cafe", "category", "charger", "group", "meera", "passport", "ravi", "side", "town"]);
    assert.deepEqual(after.links, [edge("cafe", "in", "town"), edge("charger", "in", "group")]);
  });

  test("deleting a person keeps plans and moments, even the moment's last relationship", () => {
    const before = G.topology({ nodes: [{ id: "ravi", kind: "person" }, { id: "meeting", kind: "moment" }], links: [edge("meeting", "with", "ravi")] });
    assert.deepEqual(G.editTopology(before, { removeNodes: ["ravi"] }), { nodes: [{ id: "meeting", kind: "moment" }], links: [] });
  });

  test("deleting a library thing removes its carried instances and their attachments, not its bag", () => {
    const before = G.editTopology(fixture(), { putNodes: [{ id: "receipt", kind: "file", owner: "packed-charger" }] });
    const after = G.editTopology(before, { removeNodes: ["charger"] });
    for (const key of ["charger", "packed-charger", "receipt"]) assert.equal(after.nodes.some((node) => node.id === key), false);
    assert.ok(after.nodes.some((node) => node.id === "packed-bag"));
  });

  test("retyping checks incoming as well as outgoing relationships and retains identity when explicitly repaired", () => {
    const before = fixture();
    const retype = { id: "cafe", kind: "person" };
    assert.throws(() => G.editTopology(before, { putNodes: [retype] }), G.ContractError);
    const after = G.editTopology(before, { putNodes: [retype], removeLinks: [edge("dinner", "at", "cafe"), edge("cafe", "in", "town")] });
    assert.deepEqual(after.nodes.find((node) => node.id === "cafe"), retype);
    assert.ok(after.links.some((link) => link.from === "photo" && link.to === "cafe"));
  });

  test("an explicitly rehomed record survives deleting its old owner in the same edit", () => {
    const after = G.editTopology(fixture(), { putNodes: [{ id: "note", kind: "note" }], removeNodes: ["trip"] });
    assert.ok(after.nodes.some((node) => node.id === "note"));
    assert.ok(after.nodes.some((node) => node.id === "photo"));
  });

  test("retyping and replacing a now-invalid incoming slot validate together", () => {
    const after = G.editTopology(fixture(), {
      putNodes: [{ id: "cafe", kind: "person" }],
      removeLinks: [edge("cafe", "in", "town")],
      putLinks: [edge("dinner", "at", "town")],
    });
    assert.equal(after.nodes.find((node) => node.id === "cafe").kind, "person");
    assert.deepEqual(after.links.filter((link) => link.from === "dinner" && link.role === "at"), [edge("dinner", "at", "town")]);
  });

  test("a failed multi-record edit leaves the input and its callers untouched", () => {
    const input = structuredClone(fixture()), snapshot = structuredClone(input);
    assert.throws(() => G.editTopology(input, { putNodes: [{ id: "new", kind: "person" }], putLinks: [edge("new", "at", "ravi")] }), G.ContractError);
    assert.deepEqual(input, snapshot);
    const result = G.topology(input);
    input.nodes[0].id = "changed-outside";
    assert.deepEqual(result, snapshot);
    assert.throws(() => result.nodes.push({ id: "oops", kind: "person" }), TypeError);
    assert.throws(() => { result.nodes[0].id = "oops"; }, TypeError);
  });

  test("ordering does not change meaning, and repeated upserts or deletions have no extra effect", async () => {
    const before = fixture();
    assert.deepEqual(G.topology({ nodes: before.nodes.toReversed(), links: before.links.toReversed() }), before);
    await forAll((gen) => gen.pick(before.nodes).id, (key) => {
      const after = G.editTopology(before, { removeNodes: [key] });
      assert.deepEqual(G.editTopology(after, { removeNodes: [key] }), after);
      assert.deepEqual(G.topology(after), after);
    });
    const edit = { putNodes: [{ id: "new", kind: "person" }], putLinks: [edge("dinner", "with", "new")] };
    assert.deepEqual(G.editTopology(G.editTopology(before, edit), edit), G.editTopology(before, edit));
  });

  test("untrusted input cannot add undeclared fields or ambiguous identities", () => {
    for (const input of [null, [], { nodes: [], links: [], extra: true }, { nodes: "bad", links: [] }, { nodes: [{ id: " x ", kind: "person" }], links: [] }, { nodes: [{ id: "x", kind: "alien" }], links: [] }]) assert.throws(() => G.topology(input), G.ContractError);
    assert.throws(() => G.editTopology(fixture(), { putNodes: "bad" }), G.ContractError);
    assert.throws(() => G.editTopology(fixture(), { putNodes: [{ id: "x", kind: "person" }, { id: "x", kind: "place" }] }), /twice/);
    assert.throws(() => G.editTopology(fixture(), { putNodes: [{ id: "x", kind: "person" }], removeNodes: ["x"] }), /keep and delete/);
  });
});

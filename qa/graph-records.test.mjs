import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { createHash } from "node:crypto";
import { Graph as G } from "../.build/qa-runtime.mjs";
import { forAll } from "./support/property.mjs";

const id = (n) => G.uuid7(n, new Uint8Array(16));
const A = id(1), B = id(2), C = id(3);
const DNS = G.uuid("6ba7b810-9dad-11d1-80b4-00c04fd430c8");
const entry = (device, sequence) => ({ device, sequence });
const stamp = (device = A, wall = 1000, counter = 0) => ({ device, wall, counter });

describe("portable UUID identity", () => {
  test("UUIDv7 follows the RFC 9562 vector and preserves all 48 timestamp bits", () => {
    const entropy = Uint8Array.from(Buffer.from("0000000000000cc398c4dc0c0c07398f", "hex"));
    const original = entropy.slice();
    assert.equal(G.uuid7(1645557742000, entropy), "017f22e2-79b0-7cc3-98c4-dc0c0c07398f");
    assert.deepEqual(entropy, original);
    assert.equal(G.uuid7(G.MAX_CLOCK_WALL, new Uint8Array(16)).slice(0, 13), "ffffffff-ffff");
    assert.equal(G.deviceId(G.uuid7())[14], "7");
    for (const n of [-1, 0.5, NaN, G.MAX_CLOCK_WALL + 1]) assert.throws(() => G.uuid7(n), G.ContractError);
    assert.throws(() => G.uuid7(1, new Uint8Array(15)), G.ContractError);
  });

  test("UUIDv7 sorts by milliseconds even with random bits in the opposite order", async () => {
    await forAll((gen) => gen.int(0, G.MAX_CLOCK_WALL - 1), (milliseconds) => {
      const early = G.uuid7(milliseconds, new Uint8Array(16).fill(255));
      const later = G.uuid7(milliseconds + 1, new Uint8Array(16));
      assert.ok(early < later);
      assert.equal(Number.parseInt(early.slice(0, 13).replaceAll("-", ""), 16), milliseconds);
    });
  });

  test("UUIDv5 matches the standard DNS vector and an independent Unicode digest", async () => {
    assert.equal(await G.uuid5(DNS, "www.example.com"), "2ed6657d-e927-568b-95e1-2665a8aea6a2");
    const name = "क्योटो / 京都 🌸";
    const bytes = createHash("sha1").update(Buffer.from(DNS.replaceAll("-", ""), "hex")).update(name, "utf8").digest().subarray(0, 16);
    bytes[6] = (bytes[6] & 15) | 0x50;
    bytes[8] = (bytes[8] & 63) | 0x80;
    const hex = bytes.toString("hex");
    const expected = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    assert.equal(await G.uuid5(DNS, name), expected);
    assert.equal(G.recordId(expected), expected);
    assert.throws(() => G.deviceId(expected), G.ContractError);
    for (const name of ["\ud800", "\udc00", "a".repeat(16385)]) await assert.rejects(() => G.uuid5(DNS, name), G.ContractError);
  });

  test("meaning-based IDs frame components and purposes, without normalizing the meaning", async () => {
    const trail = await G.semanticId(DNS, ["trail", A, "2026-10-13", "0"]);
    assert.equal(await G.semanticId(DNS, ["trail", A, "2026-10-13", "0"]), trail);
    assert.notEqual(await G.semanticId(DNS, ["trail", A, "2026-10-13", "1"]), trail);
    assert.notEqual(await G.semanticId(DNS, ["ab", "c"]), await G.semanticId(DNS, ["a", "bc"]));
    assert.notEqual(await G.semanticId(DNS, ["trail", "a:b", "c"]), await G.semanticId(DNS, ["trail", "a", "b:c"]));
    assert.notEqual(await G.semanticId(DNS, ["name", "é"]), await G.semanticId(DNS, ["name", "é"]));
    assert.throws(() => G.semanticId(DNS, []), G.ContractError);
    assert.throws(() => G.semanticId(DNS, [""]), G.ContractError);
    for (const bad of [DNS, "017F22E2-79B0-7CC3-98C4-DC0C0C07398F", ` ${A}`, A.replace("-8000-", "-0000-"), "x", null]) assert.throws(() => G.recordId(bad), G.ContractError);
  });
});

describe("hybrid clock order and independent causal knowledge", () => {
  test("ticks survive a stopped/backward clock, receive future edits, and roll counter overflow", () => {
    const first = G.tickClock(A, 1000);
    assert.deepEqual(first, stamp(A));
    assert.deepEqual(G.tickClock(A, 1000, first), stamp(A, 1000, 1));
    assert.deepEqual(G.tickClock(A, 10, first), stamp(A, 1000, 1));
    assert.deepEqual(G.tickClock(A, 2000, first), stamp(A, 2000));
    assert.deepEqual(G.tickClock(A, 100, first, stamp(B, 3000, 5)), stamp(A, 3000, 6));
    assert.deepEqual(G.tickClock(A, 100, stamp(A, 1000, 9), stamp(B, 1000, 2)), stamp(A, 1000, 10));
    assert.deepEqual(G.tickClock(A, 1000, stamp(A, 1000, G.MAX_CLOCK_COUNTER)), stamp(A, 1001));
    assert.throws(() => G.tickClock(A, 1, stamp(B)), G.ContractError);
    assert.throws(() => G.tickClock(A, 1, stamp(A, G.MAX_CLOCK_WALL, G.MAX_CLOCK_COUNTER)), G.ContractError);
    assert.throws(() => G.changeStamp(stamp(A, 1, G.MAX_CLOCK_COUNTER + 1)), G.ContractError);
    assert.throws(() => G.changeStamp(stamp(A, 1, -1)), G.ContractError);
  });

  test("every send/receive step follows both observations despite physical-clock regressions", async () => {
    await forAll((gen) => gen.list(() => [gen.int(0, 10000), gen.int(0, 10000), gen.int(0, 100)], 1, 20), (steps) => {
      let previous;
      for (const [now, remoteWall, remoteCounter] of steps) {
        const remote = stamp(B, remoteWall, remoteCounter);
        const next = G.tickClock(A, now, previous, remote);
        assert.equal(G.compareStamps(next, remote), 1);
        if (previous) assert.equal(G.compareStamps(next, previous), 1);
        previous = next;
      }
    });
    assert.equal(G.compareStamps(stamp(A), stamp(B)), -1);
    assert.equal(G.compareStamps(stamp(A), stamp(A)), 0);
  });

  test("a total clock order does not turn independent edits into causal successors", () => {
    const a = G.advanceRevision([], A), b = G.advanceRevision([], B);
    assert.equal(G.compareStamps(stamp(A, 1000), stamp(B, 9000)), -1);
    assert.equal(G.revisionRelation(a, b), "concurrent");
    const received = G.joinRevisions(a, b);
    const next = G.advanceRevision(received, A);
    assert.equal(G.revisionRelation(a, next), "before");
    assert.equal(G.revisionRelation(next, b), "after");
    assert.equal(G.revisionRelation(next, next), "equal");
    assert.deepEqual(next, [entry(A, 2), entry(B, 1)]);
  });

  test("causal joins satisfy commutativity, associativity and idempotence for three devices", async () => {
    await forAll((gen) => Array.from({ length: 3 }, () => [A, B, C].flatMap((device) => gen.bool() ? [entry(device, gen.int(1, 100))] : [])), ([a, b, c]) => {
      assert.deepEqual(G.joinRevisions(a, b), G.joinRevisions(b, a));
      assert.deepEqual(G.joinRevisions(G.joinRevisions(a, b), c), G.joinRevisions(a, G.joinRevisions(b, c)));
      assert.deepEqual(G.joinRevisions(a, a), G.revision(a));
      const joined = G.joinRevisions(a, b);
      assert.ok(["equal", "before"].includes(G.revisionRelation(a, joined)));
      assert.equal(G.revisionRelation(a, G.advanceRevision(a, A)), "before");
    });
  });

  test("causal frontiers reject duplicate devices, truncation and overflow", () => {
    for (const invalid of [[entry(A, 0)], [entry(A, 1.5)], [entry(A, 1), entry(A, 2)], [entry(DNS, 1)]]) assert.throws(() => G.revision(invalid), G.ContractError);
    assert.throws(() => G.advanceRevision([entry(A, Number.MAX_SAFE_INTEGER)], A), G.ContractError);
    const limit = Array.from({ length: G.MAX_REVISION_DEVICES }, (_, i) => entry(id(i + 10), 1));
    assert.equal(G.revision(limit).length, G.MAX_REVISION_DEVICES);
    assert.throws(() => G.joinRevisions(limit, [entry(A, 1)]), G.ContractError);
    const source = [entry(B, 1), entry(A, 2)];
    const decoded = G.revision(source);
    source[0].sequence = 90;
    assert.deepEqual(decoded, [entry(A, 2), entry(B, 1)]);
    assert.ok(Object.isFrozen(decoded) && Object.isFrozen(decoded[0]));
  });
});

const data = {
  file: { name: "scan.pdf", type: "application/pdf", size: 20, hash: "a".repeat(64) },
  journey: { name: "Hampi", dates: { first: "2026-10-13", last: "2026-10-20" }, zone: "Asia/Kolkata", stay: "short", currency: "INR", rates: [] },
  place: { name: "The temple", aliases: ["Temple"] },
  person: { name: "A friend", aliases: [], contacts: [] },
  thing: { name: "Charger", aliases: [], essential: true, quantity: 1 },
  group: { name: "Electronics" },
  carried: { thing: id(14), condition: { state: "need" }, quantity: 1, maybe: false, toGet: false, acquired: false },
  money: { name: "Taxi", value: { state: "planned", direction: "out" } },
  budget: { limit: { minor: 0, currency: "INR" } },
  category: { name: "Travel" },
  document: { name: "Passport", type: "passport" },
  intent: { name: "Call home", end: "action", status: { state: "open" }, important: false },
  moment: {},
  trail: { day: "2026-10-01", part: 0, points: G.packTrail("2026-10-01", [{ milliseconds: Date.parse("2026-10-01T12:00:00Z"), latitude: 15, longitude: 76, accuracy: 20 }]), zone: "Asia/Kolkata" },
  note: { type: "note", text: "A thought", pinned: false, sessions: [] },
};

function rawRecord(kind, changes = {}) {
  return {
    schema: 1, version: kind === "money" ? 2 : 1, id: kind === "trail" ? G.recordId("00000000-000a-5000-8000-000000000000") : id(10), kind,
    ...(["carried", "budget", "trail"].includes(kind) ? { owner: id(11) } : {}),
    createdAt: { milliseconds: 1000, zone: "Asia/Kolkata" }, stamp: stamp(), revision: [entry(A, 1)],
    provenance: { source: "user", device: A }, inbox: false,
    data: structuredClone(data[kind]), ...changes,
  };
}

function withData(kind, changes) { return rawRecord(kind, { data: { ...data[kind], ...changes } }); }
function rejects(kind, changes) { assert.throws(() => G.graphRecord(withData(kind, changes)), G.ContractError); }

describe("versioned persisted records", () => {
  test("decoded records stay detached and deeply immutable without trusting caller objects or skipping topology", () => {
    const frozen = value => { if (value && typeof value === "object") { assert.ok(Object.isFrozen(value)); Object.values(value).forEach(frozen); } };
    for (const kind of Object.keys(data)) frozen(G.graphRecord(rawRecord(kind)));
    const raw = rawRecord("person"), checked = G.graphRecord(raw);
    raw.data.name = "";
    assert.equal(checked.data.name, data.person.name);
    assert.throws(() => G.graphRecord(raw), G.ContractError);
    assert.throws(() => G.graphRecord(Object.freeze(raw)), G.ContractError);
    assert.deepEqual(G.recordGraph({ records: [checked], links: [] }).records, [checked]);
    assert.throws(() => G.recordGraph({ records: [checked], links: [{ from: checked.id, role: "with", to: id(999) }] }), G.ContractError);
  });

  test("every implemented kind survives a JSON round trip and an idempotent read", () => {
    assert.deepEqual(Object.keys(G.RECORD_CODECS).sort(), Object.keys(data).sort());
    for (const kind of Object.keys(data)) {
      const record = G.graphRecord(rawRecord(kind));
      assert.deepEqual(G.graphRecord(JSON.parse(JSON.stringify(record))), record);
      assert.deepEqual(G.graphRecord(record), record);
    }
    // JavaScript distinguishes -0, but JSON does not: canonicalize at the numeric boundary.
    const zero = G.graphRecord(rawRecord("place", {
      createdAt: { milliseconds: -0, zone: "UTC" }, stamp: stamp(A, -0, -0),
      data: { ...data.place, position: { latitude: -0, longitude: -0, accuracy: -0 } },
    }));
    assert.deepEqual(G.graphRecord(JSON.parse(JSON.stringify(zero))), zero);
    assert.equal(G.amount({ minor: -0, currency: "JPY" }).minor, 0);
  });

  test("invalid payloads and unknown schema versions fail before accepting opaque data", () => {
    for (const kind of ["unknown"]) assert.throws(() => G.graphRecord(rawRecord(kind)), G.ContractError);
    for (const changes of [{ version: 0 }, { version: 2 }, { schema: 2 }, { version: "1" }, { id: DNS }, { extra: true }, { data: { ...data.thing, group: id(15) } }]) {
      assert.throws(() => G.graphRecord(rawRecord("thing", changes)), G.ContractError);
    }
  });

  test("malformed envelopes cannot invent clocks, provenance, inbox flags or owners", () => {
    for (const changes of [
      { stamp: stamp(A, 999) }, { revision: [] }, { revision: [entry(B, 1)] },
      { createdAt: { milliseconds: 1000, zone: "Mars/Olympus" } }, { inbox: "false" },
      { provenance: { source: "reader", device: A } }, { provenance: { source: "sync", device: A } },
      { provenance: { source: "user", device: A, engine: "fake" } },
      { owner: id(11) }, { createdAt: { milliseconds: -Infinity, zone: "UTC" } },
    ]) assert.throws(() => G.graphRecord(rawRecord("thing", changes)), G.ContractError);
    assert.throws(() => G.graphRecord(rawRecord("carried", { owner: undefined })), G.ContractError);
    assert.throws(() => G.graphRecord(rawRecord("carried", { owner: id(10) })), G.ContractError);
    for (const source of ["reader", "import"]) {
      const provenance = source === "reader" ? { source, device: B, engine: "lattice", version: "2" } : { source, device: B };
      assert.deepEqual(G.graphRecord(rawRecord("thing", { provenance })).provenance, provenance);
    }
  });

  test("reads detach and deeply freeze nested data and never invoke field getters", () => {
    const raw = withData("person", { contacts: [{ kind: "phone", value: "+91 00000", label: "travel" }] });
    const record = G.graphRecord(raw);
    raw.data.contacts[0].value = "changed";
    raw.revision[0].sequence = 99;
    raw.createdAt.zone = "UTC";
    assert.equal(record.data.contacts[0].value, "+91 00000");
    assert.equal(record.revision[0].sequence, 1);
    assert.equal(record.createdAt.zone, "Asia/Kolkata");
    const frozen = (value) => {
      if (value !== null && typeof value === "object") {
        assert.ok(Object.isFrozen(value));
        for (const child of Object.values(value)) frozen(child);
      }
    };
    frozen(record);
    let invoked = false;
    const getter = Object.defineProperty(rawRecord("thing"), "data", { enumerable: true, get() { invoked = true; return data.thing; } });
    assert.throws(() => G.graphRecord(getter), G.ContractError);
    assert.equal(invoked, false);
    for (const bad of [new Date(), Object.create(rawRecord("thing")), { ...rawRecord("thing"), [Symbol("hidden")]: true }]) assert.throws(() => G.graphRecord(bad), G.ContractError);
  });

  test("library names, multiple contacts and positions remain bounded and typed", () => {
    assert.equal(G.graphRecord(withData("thing", { name: "  Cable  ", aliases: ["USB-C", "Charging wire"] })).data.name, "Cable");
    for (const aliases of [["Charger"], ["Cable", " Cable "], Array(101).fill("Cable"), new Array(1)]) rejects("thing", { aliases });
    for (const quantity of [0, 0.5, Number.MAX_SAFE_INTEGER + 1]) rejects("thing", { quantity });
    rejects("thing", { essential: 1 });
    rejects("place", { position: { latitude: 20, longitude: 181, accuracy: 10 } });
    rejects("person", { contacts: [{ kind: "fax", value: "123" }] });
    rejects("person", { contacts: [{ kind: "link", value: "javascript:alert(1)" }] });
    const person = G.graphRecord(withData("person", { contacts: [
      { kind: "phone", value: "one" }, { kind: "phone", value: "two" },
      { kind: "email", value: "name@example.test" }, { kind: "link", value: "https://example.test/profile" }, { kind: "other", value: "ask at reception" },
    ] }));
    assert.equal(person.data.contacts.length, 5);
    const place = G.graphRecord(withData("place", { position: { latitude: 15, longitude: 76, accuracy: 20 }, atlasId: "town:1", notes: "near the river" }));
    assert.equal(place.data.position.accuracy, 20);
  });

  test("journeys retain calendar spans, named zones and exact exchange ratios", () => {
    const record = G.graphRecord(withData("journey", { rates: [
      { currency: "USD", numerator: 8350, denominator: 100 }, { currency: "JPY", numerator: 56, denominator: 1 },
    ], landscape: "boulder hills" }));
    assert.deepEqual(record.data.rates, [{ currency: "JPY", numerator: 56, denominator: 1 }, { currency: "USD", numerator: 167, denominator: 2 }]);
    for (const rates of [
      [{ currency: "USD", numerator: 1.5, denominator: 1 }], [{ currency: "USD", numerator: 1, denominator: 0 }],
      [{ currency: "INR", numerator: 1, denominator: 1 }], Array(2).fill({ currency: "USD", numerator: 1, denominator: 1 }),
    ]) rejects("journey", { rates });
    rejects("journey", { dates: { first: "2026-10-20", last: "2026-10-13" } });
    rejects("journey", { stay: "weekend" });
    rejects("journey", { landscape: "imaginary" });
    for (const zone of ["+05:30", "Asia/Imaginary", "", " UTC"]) rejects("journey", { zone });
    assert.equal(G.timeZone("UTC"), "UTC");
  });

  test("carried records retain recoverable lost state, count, uncertainty and exact spot", () => {
    const carried = G.graphRecord(withData("carried", { condition: { state: "lost", previous: "packed" }, quantity: 3, maybe: true, toGet: true, acquired: true, order: 0, spot: "desk", notes: "blue cable" }));
    assert.equal(carried.data.condition.previous, "packed");
    assert.equal(carried.data.spot, "desk");
    for (const condition of [{ state: "lost" }, { state: "lost", previous: "lost" }, { state: "home", previous: "packed" }, { state: "unknown" }]) rejects("carried", { condition });
    for (const state of G.CARRIED_STATES) assert.equal(G.carriedState({ state }).state, state);
    rejects("carried", { thing: DNS });
    rejects("carried", { order: -1 });
  });

  test("money distinguishes deadlines, recorded days and a known home-currency cost", () => {
    const planned = G.graphRecord(withData("money", { due: "2026-10-20" }));
    assert.equal(planned.data.value.amount, undefined);
    const sum = { state: "done", direction: "out", amount: { minor: 1000, currency: "USD" } };
    const done = G.graphRecord(withData("money", { value: sum, on: "2026-10-13", homeAmount: { minor: 83500, currency: "INR" }, method: "card", position: { latitude: 15, longitude: 76, accuracy: 10 }, notes: "fare" }));
    assert.equal(done.data.homeAmount.minor, 83500);
    rejects("money", { value: sum });
    rejects("money", { value: sum, on: "2026-10-13", due: "2026-10-20" });
    rejects("money", { on: "2026-10-13" });
    rejects("money", { homeAmount: { minor: 1, currency: "INR" } });
    rejects("money", { value: sum, on: "2026-10-13", homeAmount: { minor: 1, currency: "USD" } });
    rejects("money", { value: sum, on: "2026-10-13", homeAmount: { minor: 0, currency: "INR" } });
  });

  test("independent budgets need a span; document reminders need an expiry", () => {
    assert.throws(() => G.graphRecord(rawRecord("budget", { owner: undefined })), G.ContractError);
    const budget = rawRecord("budget", { owner: undefined, data: { limit: { minor: 0, currency: "JPY" }, span: { first: "2026-10-01", last: "2026-10-31" } } });
    assert.equal(G.graphRecord(budget).data.limit.minor, 0);
    const doc = G.graphRecord(withData("document", { number: "A-001", url: "https://example.test/ticket", expires: "2030-10-13", reminderDays: 30, notes: "copy" }));
    assert.equal(doc.data.reminderDays, 30);
    rejects("document", { reminderDays: 1 });
    rejects("document", { expires: "2030-10-13", reminderDays: -1 });
    for (const url of ["file:///etc/passwd", "javascript:alert(1)", "https://user:password@example.test", "https://example.test/\npath", "/relative", "https:example.test"]) rejects("document", { url });
  });
});

describe("records and relationships share one validation boundary", () => {
  const snapshot = () => ({ records: [
    rawRecord("journey", { id: id(11) }), rawRecord("thing", { id: id(14) }), rawRecord("group", { id: id(15) }),
    rawRecord("carried", { id: id(16) }), rawRecord("person", { id: id(17) }),
  ], links: [{ from: id(14), role: "in", to: id(15) }, { from: id(16), role: "with", to: id(17) }] });

  test("round-trip snapshots validate and canonicalize complete payloads and relationships", () => {
    const raw = snapshot(), checked = G.recordGraph(raw);
    assert.deepEqual(G.recordGraph(JSON.parse(JSON.stringify(checked))), checked);
    assert.deepEqual(G.recordGraph({ records: raw.records.toReversed(), links: raw.links.toReversed() }), checked);
    assert.ok(Object.isFrozen(checked) && Object.isFrozen(checked.records) && Object.isFrozen(checked.links));
  });

  test("a valid individual codec is insufficient for ownership, references or role compatibility", () => {
    const raw = snapshot();
    const attempts = [
      { ...raw, records: raw.records.filter((record) => record.kind !== "journey") },
      { ...raw, records: raw.records.filter((record) => record.kind !== "thing") },
      { ...raw, records: [...raw.records, rawRecord("carried", { id: id(18) })] },
      { ...raw, records: [...raw.records, raw.records[0]] },
      { ...raw, links: [...raw.links, { from: id(16), role: "at", to: id(17) }] },
      { ...raw, links: [{ from: id(16), role: "with", to: id(90) }] },
      { ...raw, records: raw.records.map((record) => record.kind === "journey" ? rawRecord("person", { id: id(11) }) : record) },
    ];
    for (const attempt of attempts) assert.throws(() => G.recordGraph(attempt), G.ContractError);
    assert.deepEqual(snapshot(), raw);
  });

  test("a journey's home amount uses that journey's currency, including when rehomed", () => {
    const raw = snapshot();
    const money = rawRecord("money", { id: id(19), owner: id(11), data: {
      ...data.money, value: { state: "done", direction: "out", amount: { minor: 1000, currency: "USD" } },
      on: "2026-10-13", homeAmount: { minor: 83500, currency: "INR" },
    } });
    assert.equal(G.recordGraph({ ...raw, records: [...raw.records, money] }).records.length, 6);
    const secondJourney = rawRecord("journey", { id: id(20), data: { ...data.journey, currency: "EUR" } });
    const moved = { ...money, owner: secondJourney.id };
    assert.throws(() => G.recordGraph({ ...raw, records: [...raw.records, secondJourney, moved] }), G.ContractError);
    const corrected = { ...moved, data: { ...moved.data, homeAmount: { minor: 1000, currency: "EUR" } } };
    assert.equal(G.recordGraph({ ...raw, records: [...raw.records, secondJourney, corrected] }).records.length, 7);
  });
});

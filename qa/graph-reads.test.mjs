import assert from "node:assert/strict";
import { test } from "node:test";
import { freshApp, Data } from "./support/app.mjs";
import { Graph as G } from "../.build/qa-runtime.mjs";

const id = (n) => G.uuid7(n, new Uint8Array(16));
const J = id(1), J2 = id(2), T = id(3), T2 = id(4), C = id(5), C2 = id(6), GROUP = id(7), P = id(8);
const draft = (id, kind, data, owner) => ({ id, kind, inbox: false, data, ...(owner ? { owner } : {}) });
const journey = (id, name) => draft(id, "journey", { name, dates: { first: "2026-10-01", last: "2026-10-10" }, stay: "short", zone: "Asia/Kolkata", currency: "INR", rates: [] });
const thing = (id, name) => draft(id, "thing", { name, aliases: [], essential: false, quantity: 1 });
const carried = (id, owner, thing) => draft(id, "carried", { thing, condition: { state: "need" }, quantity: 1, maybe: false, toGet: false, acquired: false }, owner);
const expect = (record) => ({ id: record.id, revision: record.revision });
const edit = (record, data = record.data, owner = record.owner) => draft(record.id, record.kind, data, owner);
async function fresh() {
  const app = freshApp(), graph = new Data.GraphRepository(app.database);
  const put = [journey(J, "Hampi"), journey(J2, "Goa"), thing(T, "Camera"), thing(T2, "Book"), carried(C, J, T), carried(C2, J2, T2), draft(GROUP, "group", { name: "Electronics" }), draft(P, "place", { name: "Temple", aliases: [] })];
  await graph.commit({ expect: put.map(({ id }) => ({ id, revision: null })), put, putLinks: [{ from: T, role: "in", to: GROUP }, { from: C, role: "at", to: P }] });
  return { ...app, graph };
}

test("a journey closes over owned records and library references in one transaction, without unrelated records or history", async () => {
  const app = await fresh(), database = await app.database.open(), transactions = [];
  const transact = database.transaction.bind(database);
  database.transaction = (names, mode) => { transactions.push({ names, mode }); return transact(names, mode); };
  const snapshot = await app.graph.journey(J);
  assert.deepEqual(snapshot.records.map((record) => record.id), [J, T, C, GROUP, P].sort());
  assert.deepEqual(snapshot.owned, [C]);
  assert.equal(snapshot.links.length, 2);
  assert.deepEqual(transactions, [{ names: ["records", "links"], mode: "readonly" }]);
  assert.ok(Object.isFrozen(snapshot.records[0].data));
  assert.strictEqual(await app.graph.journey(J), snapshot);
  assert.equal(transactions.length, 1, "a remembered journey makes no database requests");
});

test("incoming boundary links include their sources without expanding the other journey's ownership", async () => {
  const app = await fresh();
  const data = { name: "Ravi", aliases: [], contacts: [] };
  const person = draft(id(10), "person", data);
  await app.graph.commit({ expect: [{ id: person.id, revision: null }], put: [person], putLinks: [{ from: person.id, role: "at", to: P }] });
  // P is a reference, so unrelated incoming links to it are intentionally outside the journey boundary.
  assert.ok(!(await app.graph.journey(J)).records.some((record) => record.id === person.id));
  const root = (await app.graph.related(J)).record;
  const other = (await app.graph.related(J2)).record;
  await app.graph.commit({ expect: [expect(other)], putLinks: [{ from: J2, role: "in", to: J }] });
  const snapshot = await app.graph.journey(J);
  assert.ok(snapshot.records.some((record) => record.id === J2));
  assert.ok(!snapshot.records.some((record) => record.id === C2));
  assert.deepEqual(snapshot.owned, [C]);
  assert.equal(snapshot.journey.id, root.id);
});

test("kind, owner-kind and role-filtered adjacency queries preserve their public contracts", async () => {
  const { graph } = await fresh();
  assert.deepEqual((await graph.byKind("carried")).map((r) => r.id), [C, C2]);
  assert.deepEqual((await graph.owned(J, "carried")).map((r) => r.id), [C]);
  assert.deepEqual(await graph.owned(J, "note"), []);
  assert.equal((await graph.related(C, "at")).outgoing[0].to, P);
  assert.deepEqual((await graph.related(C, "in")).outgoing, []);
  await assert.rejects(graph.byKind("imaginary"), G.ContractError);
  await assert.rejects(graph.journey(T), /not a journey/);
});

test("unrelated changes preserve a journey cache; referenced records and new owned records invalidate it", async () => {
  const { graph } = await fresh(), first = await graph.journey(J);
  let record = (await graph.related(T2)).record;
  await graph.commit({ expect: [expect(record)], put: [edit(record, { ...record.data, name: "Other book" })] });
  assert.strictEqual(await graph.journey(J), first);
  record = (await graph.related(GROUP)).record;
  await graph.commit({ expect: [expect(record)], put: [edit(record, { name: "Cameras" })] });
  const renamed = await graph.journey(J);
  assert.notStrictEqual(renamed, first);
  assert.equal(renamed.records.find((r) => r.id === GROUP).data.name, "Cameras");
  const extra = carried(id(20), J, T2);
  await graph.commit({ expect: [{ id: extra.id, revision: null }], put: [extra] });
  assert.ok((await graph.journey(J)).owned.includes(extra.id));
});

test("moving an owner invalidates both ranges and link deletion refreshes incoming queries", async () => {
  const { graph } = await fresh();
  await graph.owned(J); await graph.owned(J2); const pointing = await graph.related(P);
  let record = (await graph.related(C)).record;
  await graph.commit({ expect: [expect(record)], put: [edit(record, record.data, J2)] });
  assert.equal((await graph.owned(J)).length, 0);
  assert.equal((await graph.owned(J2)).length, 2);
  record = (await graph.related(C)).record;
  await graph.commit({ expect: [expect(record)], removeLinks: [{ from: C, role: "at", to: P }] });
  assert.equal((await graph.related(P)).incoming.length, 0);
  assert.equal(pointing.incoming.length, 1, "previous snapshots stay immutable");
});

test("empty queries invalidate on creation; retyping invalidates both kind ranges", async () => {
  const { graph } = await fresh(), missing = id(100);
  assert.equal((await graph.journey(missing)).journey, undefined);
  const created = journey(missing, "New");
  await graph.commit({ expect: [{ id: missing, revision: null }], put: [created] });
  assert.equal((await graph.journey(missing)).journey.data.name, "New");
  await graph.byKind("thing"); const groups = await graph.byKind("group");
  const record = (await graph.related(T2)).record, owned = (await graph.related(C2)).record;
  await graph.commit({ expect: [expect(record), expect(owned)], retypes: [T2], remove: [C2], put: [draft(T2, "group", { name: "Books" })] });
  assert.ok(!(await graph.byKind("thing")).some((r) => r.id === T2));
  assert.equal((await graph.byKind("group")).length, groups.length + 1);
});

test("aborted writes preserve cached snapshots and failed reads are retried", async () => {
  const app = await fresh(), snapshot = await app.graph.journey(J), record = (await app.graph.related(T)).record;
  app.idb.fail({ store: "records", operation: "put" });
  await assert.rejects(app.graph.commit({ expect: [expect(record)], put: [edit(record, { ...record.data, name: "Failure" })] }));
  assert.strictEqual(await app.graph.journey(J), snapshot);
  const graph = new Data.GraphRepository(app.database);
  app.idb.fail({ store: "records", operation: "get" });
  await assert.rejects(graph.journey(J));
  assert.equal((await graph.journey(J)).journey.id, J);
});

test("an indexed journey rejects an invalid relationship slot and retries after repair", async () => {
  const app = await fresh(), database = await app.database.open();
  const link = (await app.graph.snapshot()).links.find((item) => item.from === T);
  const invalid = { ...link, key: JSON.stringify([link.from, link.role, link.to]) };
  const replace = (before, after) => Data.snapshotTransaction(database, ["links"], "readwrite", (_, transaction) => {
    const store = transaction.objectStore("links"); store.delete(before.key); store.put(after);
  });
  await replace(link, invalid);
  await assert.rejects(app.graph.journey(J), /invalid slot/);
  await replace(invalid, link);
  assert.equal((await app.graph.journey(J)).journey.id, J);
});

test("a read racing a commit is coherent and cannot leave a stale cached result", async () => {
  const app = await fresh(), view = await app.graph.view(), changed = view.records.filter((r) => r.id === J || r.id === T);
  const reader = new Data.GraphRepository(app.database);
  const reading = reader.journey(J);
  await app.graph.commit({ expect: changed.map(expect), put: changed.map((r) => edit(r, { ...r.data, name: "Together" })) });
  const snapshot = await reading;
  const names = snapshot.records.filter((r) => r.id === J || r.id === T).map((r) => r.data.name);
  assert.ok(names.every((name) => name === "Together") || names.every((name) => name !== "Together"));
  assert.equal((await reader.journey(J)).journey.data.name, "Together");
});

test("all portable settings validate, survive backup/restore and keep independent cache entries", async () => {
  const app = await fresh();
  const desired = { theme: "dark", sky: "simple", moon: "english", defaultCurrency: "EUR", shortcut: "journal", reader: "rules", grouping: "off", learning: "on" };
  for (const [key, value] of Object.entries(desired)) await app.settings.setPreference(key, value);
  assert.deepEqual(await app.settings.preferences(), desired);
  for (const key of G.SETTING_KEYS) await assert.rejects(app.settings.setPreference(key, "invalid"), G.ContractError);
  const cachedJourney = await app.graph.journey(J);
  const currency = app.graph.getSetting("defaultCurrency"); await currency;
  await app.settings.setPreference("sky", "living");
  assert.strictEqual(app.graph.getSetting("defaultCurrency"), currency);
  assert.strictEqual(await app.graph.journey(J), cachedJourney);
  const backup = await app.backup.exportBackup();
  const target = freshApp(); await target.backup.restoreBackup(JSON.stringify(backup));
  assert.deepEqual(await target.settings.preferences(), { ...desired, sky: "living" });
});

test("undoing a new preference restores that key's default; restore clears remembered queries", async () => {
  const app = await fresh(), backup = await app.backup.exportBackup();
  const action = await app.graph.commit({ settings: [{ key: "moon", value: "english", expected: null }] });
  await app.graph.undo(action.event.id);
  assert.equal(await app.graph.getSetting("moon"), "tithi");
  const before = await app.graph.journey(J), record = (await app.graph.related(J)).record;
  await app.graph.commit({ expect: [expect(record)], put: [edit(record, { ...record.data, name: "Changed" })] });
  await app.graph.journey(J);
  await app.backup.restoreBackup(JSON.stringify(backup));
  const restored = await app.graph.journey(J);
  assert.equal(restored.journey.data.name, before.journey.data.name);
  assert.notStrictEqual(restored, before);
});

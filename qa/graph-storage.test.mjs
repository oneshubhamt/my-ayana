import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { freshApp, Data, everything } from "./support/app.mjs";
import { Graph as G } from "../.build/qa-runtime.mjs";

const id = (n) => G.uuid7(n, new Uint8Array(16));
const J = id(1), T = id(2), C = id(3), P = id(4), I = id(5);
const draft = (id, kind, data, owner) => ({ id, kind, data, inbox: false, ...(owner ? { owner } : {}) });
const seed = () => [
  draft(J, "journey", { name: "Hampi", dates: { first: "2026-10-01", last: "2026-10-10" }, stay: "short", zone: "Asia/Kolkata", currency: "INR", rates: [] }),
  draft(T, "thing", { name: "Camera", aliases: [], essential: true, quantity: 1 }),
  draft(C, "carried", { thing: T, condition: { state: "need" }, quantity: 1, maybe: false, toGet: false, acquired: false }, J),
  draft(P, "place", { name: "Hampi", aliases: [] }),
];
const fresh = () => { const app = freshApp(); return { ...app, graph: new Data.GraphRepository(app.database) }; };
const create = (graph, records = seed()) => graph.commit({ expect: records.map(({ id }) => ({ id, revision: null })), put: records });
const expect = (record) => ({ id: record.id, revision: record.revision });
const edit = (record, data = record.data) => draft(record.id, record.kind, data, record.owner);
async function raw(app) {
  const db = await app.database.open();
  return Data.snapshotTransaction(db, Data.GRAPH_STORE_NAMES, "readonly", (rows) => structuredClone(rows));
}

describe("the persistent graph action boundary", () => {
  test("records, causal metadata, events and installation clock survive closing and reopening", async () => {
    const app = fresh(), first = await create(app.graph), saved = await raw(app);
    assert.equal(first.event.records.length, 4);
    assert.equal((await app.graph.view()).records.length, 4);
    assert.equal(saved.settings.length, 1);
    assert.equal(saved.settings[0].clock.device, first.event.actor.device);
    app.database.close();
    assert.deepEqual(await raw(app), saved);
    const related = await app.graph.related(J);
    assert.equal(related.owned[0].id, C);
    assert.ok(Object.isFrozen(first.snapshot.records[0].data));
  });
  test("stale writers conflict while independent records can change from the same snapshot", async () => {
    const app = fresh(); await create(app.graph);
    const view = await app.graph.view(), thing = view.records.find((r) => r.id === T), place = view.records.find((r) => r.id === P);
    const command = (record, name) => ({ expect: [expect(record)], put: [edit(record, { ...record.data, name })] });
    const peer = new Data.GraphRepository(new Data.AppDatabase());
    const results = await Promise.allSettled([app.graph.commit(command(thing, "Camera one")), peer.commit(command(thing, "Camera two"))]);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    assert.ok(results.find((r) => r.status === "rejected").reason instanceof G.StaleGraphAction);
    await peer.commit(command(place, "Vittala"));
    assert.equal((await peer.related(P)).record.data.name, "Vittala");
    assert.equal((await app.graph.snapshot()).events.length, 3);
  });
  test("invalid final topology, state changes and forged envelope fields publish nothing", async () => {
    const app = fresh(); await create(app.graph); const before = await raw(app);
    const carried = (await app.graph.related(C)).record;
    await assert.rejects(app.graph.commit({ expect: [expect(carried)], put: [edit(carried, { ...carried.data, condition: { state: "packed" } })] }), /transition/);
    await assert.rejects(app.graph.commit({ expect: [expect(carried)], putLinks: [{ from: C, role: "in", to: C }] }), /cycle/);
    await assert.rejects(app.graph.commit({ expect: [expect(carried)], put: [{ ...edit(carried), revision: [] }] }), G.ContractError);
    assert.deepEqual(await raw(app), before);
  });
  test("every store write failure rolls back data, events, clock and notifications", async () => {
    for (const sync of [false, true]) {
    for (const [store, operation] of [["records", "put"], ["links", "put"], ["events", "put"], ["settings", "put"]]) {
      const app = fresh(); await create(app.graph); const before = await raw(app), generation = app.database.generation;
      const carried = (await app.graph.related(C)).record;
      app.idb.fail({ store, operation, sync });
      await assert.rejects(app.graph.commit({ expect: [expect(carried)], putLinks: [{ from: C, role: "at", to: P }] }));
      assert.deepEqual(await raw(app), before, `${store} aborts all writes`);
      assert.equal(app.database.generation, generation, "no commit notice on abort");
    }
    }
  });
  test("commands detach before waiting and reject accessors without executing them", async () => {
    const app = fresh(); const records = seed(), command = { expect: records.map(({ id }) => ({ id, revision: null })), put: records };
    const pending = app.graph.commit(command); records[0].data.name = "Changed while waiting";
    await pending; assert.equal((await app.graph.related(J)).record.data.name, "Hampi");
    let called = false;
    await assert.rejects(app.graph.commit({ get put() { called = true; return []; } }), G.ContractError);
    assert.equal(called, false);
  });
  test("wall-clock rollback cannot reverse durable change order", async () => {
    const app = fresh(); await create(app.graph); const before = await app.graph.snapshot(), now = Date.now;
    try { Date.now = () => 1; await app.settings.setTheme("dark"); } finally { Date.now = now; }
    const after = await app.graph.snapshot(), last = after.events.find((event) => event.settings.length);
    assert.ok(G.compareStamps(last.stamp, before.events[0].stamp) > 0);
    assert.equal(last.actor.device, before.events[0].actor.device);
  });
  test("snapshot readers see either side of a multi-record action, never half of it", async () => {
    const app = fresh(); await create(app.graph); const before = await app.graph.view();
    const items = before.records.filter((r) => r.id === T || r.id === P);
    const action = { expect: items.map(expect), put: items.map((r) => edit(r, { ...r.data, name: "Together" })) };
    const pending = app.graph.commit(action);
    const backup = await app.backup.exportBackup(); await pending;
    const names = backup.graph.records.filter((r) => r.id === T || r.id === P).map((r) => r.data.name);
    assert.ok(names.every((name) => name === "Together") || names.every((name) => name !== "Together"));
  });
  test("retyping checks incoming links and needs explicit repair in the same action", async () => {
    const app = fresh(); await create(app.graph); let carried = (await app.graph.related(C)).record;
    await app.graph.commit({ expect: [expect(carried)], putLinks: [{ from: C, role: "at", to: P }] });
    const place = (await app.graph.related(P)).record; carried = (await app.graph.related(C)).record;
    const action = { expect: [expect(place), expect(carried)], retypes: [P], put: [draft(P, "person", { name: "Ravi", aliases: [], contacts: [] })] };
    await assert.rejects(app.graph.commit(action), G.ContractError);
    await app.graph.commit({ ...action, removeLinks: [{ from: C, role: "at", to: P }], putLinks: [{ from: C, role: "with", to: P }] });
    assert.equal((await app.graph.related(P)).record.kind, "person");
  });
  test("link slots retain provenance and revisions; replacing a slot invalidates its source read", async () => {
    const app = fresh(); await create(app.graph);
    const carried = (await app.graph.related(C)).record;
    const result = await app.graph.commit({ expect: [expect(carried)], putLinks: [{ from: C, role: "at", to: P }] });
    const link = result.snapshot.links[0];
    assert.equal(link.provenance.source, "user");
    assert.equal(link.key, JSON.stringify([C, "at"]));
    await assert.rejects(app.graph.commit({ expect: [expect(carried)], removeLinks: [{ from: C, role: "at", to: P }] }), G.StaleGraphAction);
    const current = (await app.graph.related(C)).record;
    const noOp = await app.graph.commit({ expect: [expect(current)], putLinks: [{ from: C, role: "at", to: P }] });
    assert.equal(noOp.event, undefined);
    assert.equal((await app.graph.snapshot()).events.length, 2);
  });
  test("deleting an owner cascades, retains tombstones, and undo restores identity with new revisions", async () => {
    const app = fresh(); await create(app.graph);
    const journey = (await app.graph.related(J)).record;
    const removed = await app.graph.commit({ expect: [expect(journey)], remove: [J] });
    assert.deepEqual((await app.graph.view()).records.map((r) => r.id), [T, P]);
    assert.equal(removed.snapshot.records.filter((r) => !G.isLive(r)).length, 2);
    await assert.rejects(create(app.graph, [seed()[0]]), G.StaleGraphAction);
    await app.graph.undo(removed.event.id);
    const restored = (await app.graph.related(J)).record;
    assert.equal(restored.id, journey.id);
    assert.deepEqual(restored.createdAt, journey.createdAt);
    assert.equal(G.revisionRelation(restored.revision, journey.revision), "after");
    assert.equal((await app.graph.view()).records.length, 4);
  });
  test("undo refuses later edits and refuses to orphan newly added dependencies", async () => {
    const app = fresh(); const creation = await create(app.graph);
    const thing = (await app.graph.related(T)).record;
    await app.graph.commit({ expect: [expect(thing)], put: [edit(thing, { ...thing.data, name: "Edited" })] });
    const saved = await raw(app);
    await assert.rejects(app.graph.undo(creation.event.id), G.StaleGraphAction);
    assert.deepEqual(await raw(app), saved);
    const other = fresh(); const parent = await create(other.graph, [seed()[0]]);
    await create(other.graph, [seed()[1], seed()[2]]);
    await assert.rejects(other.graph.undo(parent.event.id), /owner/);
  });
  test("lost and found preserve the previous packing state, with explicit transitions", async () => {
    const app = fresh(); await create(app.graph); let carried = (await app.graph.related(C)).record;
    const change = (condition) => app.graph.commit({ expect: [expect(carried)], transitions: [C], put: [edit(carried, { ...carried.data, condition })] });
    await assert.rejects(change({ state: "lost", previous: "packed" }), /previous/);
    await change({ state: "packed" }); carried = (await app.graph.related(C)).record;
    await change({ state: "lost", previous: "packed" }); carried = (await app.graph.related(C)).record;
    await assert.rejects(change({ state: "home" }), /restores/);
    await change({ state: "packed" });
    assert.equal((await app.graph.related(C)).record.data.condition.state, "packed");
  });
  test("intent completion and reopening are validated against the persisted before state", async () => {
    const app = fresh(); await create(app.graph, [draft(I, "intent", { name: "Visit", end: "action", status: { state: "open" }, important: false })]);
    let intent = (await app.graph.related(I)).record;
    const change = (status) => app.graph.commit({ expect: [expect(intent)], transitions: [I], put: [edit(intent, { ...intent.data, status })] });
    await change({ state: "done", at: { milliseconds: Date.now(), zone: "UTC" } }); intent = (await app.graph.related(I)).record;
    await assert.rejects(change({ state: "cancelled", at: { milliseconds: Date.now(), zone: "UTC" } }), /Reopen/);
    await change({ state: "open" });
  });
});

describe("settings and recoverable snapshots", () => {
  test("settings are independently stamped; simultaneous writes to different keys survive", async () => {
    const app = fresh(); const peer = new Data.GraphRepository(new Data.AppDatabase());
    await Promise.all([app.graph.setSetting("theme", "dark"), peer.setSetting("defaultCurrency", "EUR")]);
    assert.equal(await app.settings.getTheme(), "dark"); assert.equal(await app.settings.getDefaultCurrency(), "EUR");
    const snapshot = await app.graph.snapshot();
    assert.equal(snapshot.events.length, 2); assert.equal(snapshot.settings.length, 2);
    assert.equal(new Set(snapshot.events.map((event) => event.actor.device)).size, 1);
    assert.notDeepEqual(snapshot.settings[0].stamp, snapshot.settings[1].stamp);
  });
  test("every accepted default currency remains readable by the current money screens and backup contract", async () => {
    const app = fresh();
    for (const code of ["ZZZ", "usd", "INVALID"]) await assert.rejects(app.graph.setSetting("defaultCurrency", code), G.ContractError);
    for (const code of ["INR", "EUR", "USD", "JPY", "KWD", "CLF", "AFN"]) {
      await app.graph.setSetting("defaultCurrency", code);
      assert.equal(app.backup.parse(JSON.stringify(await app.backup.exportBackup())).settings.defaultCurrency, code);
    }
  });
  test("backup/restore includes all graph facts and starts a fresh installation identity", async () => {
    const source = fresh(); await create(source.graph); await source.settings.setTheme("dark");
    const local = (await raw(source)).settings.find((s) => s.key === "@installation");
    const backup = await source.backup.exportBackup();
    assert.equal(backup.settings.themePreference, "dark");
    assert.ok(!JSON.stringify(backup.graph.settings).includes("@installation"));
    const target = fresh(); await target.backup.restoreBackup(JSON.stringify(backup));
    assert.deepEqual(await target.graph.snapshot(), backup.graph);
    const restored = (await raw(target)).settings.find((s) => s.key === "@installation");
    assert.notEqual(restored.device, local.device);
    await target.settings.setTheme("light");
    const setting = (await target.graph.snapshot()).settings.find((s) => s.key === "theme");
    assert.equal(setting.revision.length, 2);
  });
  test("restore failures leave both old feature stores and new graph stores untouched", async () => {
    const app = fresh(); await create(app.graph);
    const backup = await app.backup.exportBackup(); await app.settings.setTheme("dark");
    const before = await raw(app), legacy = await everything(app);
    app.idb.fail({ store: "records", operation: "put" });
    await assert.rejects(app.backup.restoreBackup(JSON.stringify(backup)));
    assert.deepEqual(await raw(app), before); assert.deepEqual(await everything(app), legacy);
  });
  test("corrupt graph backups and conflicting preference projections are rejected before restore", async () => {
    const app = fresh(); await create(app.graph); const backup = await app.backup.exportBackup(), before = await raw(app);
    const bad = structuredClone(backup); bad.graph.records = bad.graph.records.filter((r) => r.id !== J);
    await assert.rejects(app.backup.restoreBackup(JSON.stringify(bad)), /owner/);
    await assert.rejects(app.backup.restoreBackup(JSON.stringify({ ...backup, settings: { ...backup.settings, themePreference: "dark" } })), /disagree/);
    assert.deepEqual(await raw(app), before);
  });
  test("automatic checkpoints notice graph-only edits and restore them", async () => {
    const app = fresh(); await create(app.graph);
    assert.equal(await app.safety.capture(Temporal.Instant.from("2026-10-13T00:00:00Z")), "saved");
    await app.settings.setTheme("dark");
    assert.equal(await app.safety.capture(Temporal.Instant.from("2026-10-13T02:00:00Z")), "saved");
    assert.equal((await app.safety.list()).length, 2);
  });
});

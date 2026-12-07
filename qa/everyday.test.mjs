import assert from "node:assert/strict";
import { test } from "node:test";
import { freshApp, storedData, runtime } from "./support/app.mjs";
const { Graph: G, Application: A } = runtime;
const now = Temporal.Instant.from("2026-10-23T06:00:00Z"), today = "2026-10-23";
const data = (extra = {}) => G.intentData({ name: "Renew passport", end: "action", important: false, status: { state: "open" }, ...extra });
const read = (app, at = now, zone = "Asia/Kolkata") => app.everyday.catalog(at, zone);
const plan = (app, extra = {}) => app.intents.save({ data: data(extra) });

test("Everyday selects only unowned, sorted intents and sums; inbox and journey identities stay separate", async () => {
    const app = freshApp(), trip = await app.trips.create({ name: "Journey", kind: "short", timeZone: "UTC" });
    await app.intents.save({ owner: trip.id, data: data() });
    const due = await plan(app, { when: { type: "by-day", day: today } });
    const hidden = await plan(app, { name: "Waiting" });
    await app.database.graph.commit({ expect: [{ id: hidden.id, revision: hidden.revision }], put: [{ id: hidden.id, kind: "intent", inbox: true, data: hidden.data }] });
    const unknown = await app.money.saveEntry(undefined, { state: "planned", title: "Plumber", dueDate: today });
    await app.money.saveEntry(trip.id, { state: "planned", title: "Hotel", amount: "200" });
    const model = await read(app);
    assert.deepEqual(model.intents.map((row) => row.record.id), [due.id]);
    assert.deepEqual(model.money.map((row) => row.record.id), [unknown.id]);
    assert.equal(model.openCount, 2); assert.equal(model.dueCount, 2); assert.equal(model.planned.unknown, 1);
    assert.equal(model.intents[0].record.owner, undefined);
    assert.equal(A.resolveRoute("#/everyday").name, "everyday");
    await app.settings.setPreference("shortcut", "inbox");
    assert.equal((await app.settings.preferences()).shortcut, "inbox");
});

test("Everyday expands moved schedules in their own zone and counts quota quantities within the calendar period", async () => {
    const app = freshApp();
    const row = await plan(app, { name: "Read", rhythmStart: { day: "2026-10-22", time: "08:00", zone: "Pacific/Honolulu" }, repeat: { type: "schedule", scope: "independent", frequency: "day", interval: 1, except: [], also: [], moves: [{ from: { day: "2026-10-22", time: "08:00" }, to: { day: "2026-10-22", time: "19:00" } }] } });
    let model = await read(app);
    assert.equal(model.intents[0].today, "2026-10-22"); assert.equal(model.intents[0].next.nominal.time, "08:00:00.000"); assert.equal(model.dueCount, 1);
    await app.intents.keep(row.id, "2026-10-22", 1, model.intents[0].next.nominal);
    model = await read(app); assert.equal(model.intents[0].canKeep, false); assert.equal(model.dueCount, 0); assert.match(model.intents[0].detail, /1 of 1/);
    const quota = await plan(app, { name: "Walk", rhythmStart: { day: "2026-10-01", zone: "Asia/Kolkata" }, repeat: { type: "quota", scope: "independent", unit: "week", target: 3 } });
    await app.intents.keep(quota.id, "2026-10-15", 10);
    await app.intents.keep(quota.id, today, 2);
    let q = (await read(app)).intents.find((entry) => entry.record.id === quota.id);
    assert.match(q.detail, /2 of 3/); assert.equal(q.due, true);
    await app.intents.keep(quota.id, today, 1); q = (await read(app)).intents.find((entry) => entry.record.id === quota.id);
    assert.equal(q.due, false); assert.match(q.detail, /3 of 3/);
});

test("Everyday never borrows an arrival from a journey and clock deadlines use their explicit zone", async () => {
    const app = freshApp(), place = G.uuid7();
    await app.database.graph.commit({ put: [{ id: place, kind: "place", inbox: false, data: { name: "Station", aliases: [], position: { latitude: 12, longitude: 77, accuracy: 5 } } }], expect: [{ id: place, revision: null }] });
    await app.intents.save({ data: data({ when: { type: "arrival" } }), place });
    await app.money.saveEntry(undefined, { state: "planned", title: "Bill", dueAtLocal: "2026-10-23T08:00", timeZone: "Pacific/Honolulu" });
    const model = await read(app); assert.equal(model.dueCount, 0); assert.equal(model.intents[0].detail, "On arriving at Station");
    assert.equal((await read(app, Temporal.Instant.from("2026-10-23T19:00Z"))).dueCount, 1);
});

test("Everyday money preserves identity, native balances, links, exact decimals and checked undo", async () => {
    const app = freshApp(), related = await plan(app);
    const first = await app.money.saveEntry(undefined, { state: "planned", title: "Renewal", currency: "KWD", amount: "1.234", categoryName: "Documents", forId: related.id, dueDate: today });
    const before = await app.money.record(first.id);
    const paid = await app.money.saveEntry(undefined, { state: "done", title: "Renewal", currency: "KWD", amount: "1.234", revision: before.revision, categoryName: "Documents", forId: related.id }, first.id);
    await app.money.saveEntry(undefined, { state: "done", title: "Refund", currency: "JPY", amount: "150", direction: "in" });
    let model = await read(app);
    assert.deepEqual(model.recorded.currencies, [{ currency: "JPY", minor: -150 }, { currency: "KWD", minor: 1234 }]); assert.equal(model.recorded.home, undefined);
    const after = await app.money.record(first.id); assert.equal(after.createdAt.milliseconds, before.createdAt.milliseconds); assert.equal(after.data.due, undefined);
    assert.equal(model.money.find((row) => row.record.id === first.id).forId, related.id);
    await assert.rejects(app.money.saveEntry(undefined, { state: "planned", title: "Stale", revision: before.revision }, first.id));
    await app.money.undo(paid.eventId); assert.equal((await app.money.record(first.id)).data.value.state, "planned");
    const current = await app.money.record(first.id), removed = await app.money.removeEntry(first.id, current.revision);
    assert.equal((await read(app)).money.length, 1); await app.money.undo(removed); assert.equal((await read(app)).money.length, 2);
    const trip = await app.trips.create({ name: "Other", kind: "short", timeZone: "UTC" });
    await assert.rejects(app.money.saveEntry(trip.id, { state: "planned", title: "Moved" }, first.id), /elsewhere/);
    await assert.rejects(app.money.removeEntry(first.id, current.revision, trip.id), /elsewhere/);
});

test("completion rejects a stale Everyday view, reopens coherently, and write failures leave no partial facts", async () => {
    const app = freshApp(), original = await plan(app);
    const changed = await app.intents.save({ id: original.id, revision: original.revision, data: data({ name: "New name" }) });
    await assert.rejects(app.intents.state(original.id, "done", now, original.revision), /changed/);
    assert.equal((await app.intents.kept(original.id)).length, 0);
    await app.intents.state(changed.id, "done", now, changed.revision);
    assert.equal((await read(app)).openCount, 0); assert.equal((await app.intents.kept(changed.id)).length, 1);
    await app.intents.state(changed.id, "open", now);
    assert.equal((await read(app)).openCount, 1); assert.equal((await app.intents.kept(changed.id)).length, 0);
    const before = await storedData(app);
    app.idb.fail({ operation: "put", store: "events", name: "QuotaExceededError" });
    await assert.rejects(app.money.saveEntry(undefined, { state: "done", title: "Unwritten", amount: "12.34", categoryName: "New category" }));
    assert.deepEqual(await storedData(app), before);
});

test("Home focuses the parent family while preserving each side trip's independent records and sky", async () => {
    const app = freshApp();
    const parent = await app.trips.create({ name: "Long stay", kind: "extended", timeZone: "UTC", startDate: "2026-10-01", endDate: "2026-11-01" });
    const child = await app.trips.create({ name: "Weekend", kind: "short", timeZone: "UTC", startDate: "2026-10-22", endDate: "2026-10-25", parentId: parent.id });
    const inner = await app.trips.create({ name: "Island", kind: "short", timeZone: "UTC", startDate: today, endDate: today, parentId: child.id });
    await app.tasks.create(inner.id, { title: "Return ferry" });
    const home = await app.journeys.home(now);
    assert.equal(home.focus.trip.id, parent.id); assert.equal(home.focus.sideTrips[0].trip.id, child.id);
    assert.equal(home.focus.sideTrips[0].sideTrips[0].trip.id, inner.id);
    assert.equal(home.focus.timeline.flatMap((group) => group.entries).some((row) => row.title === "Return ferry"), false);
    assert.deepEqual(home.focus.sky, home.focus.sideTrips[0].sideTrips[0].sky);
});

test("changing the default currency never relabels an Everyday sum's actual home cost", async () => {
    const app = freshApp();
    const saved = await app.money.saveEntry(undefined, { state: "done", title: "Receipt", currency: "JPY", amount: "150", homeCost: "90" });
    const original = await app.money.record(saved.id);
    await app.settings.setDefaultCurrency("USD");
    await app.money.saveEntry(undefined, { state: "done", title: "Corrected receipt", currency: "JPY", amount: "150", homeCost: "90", revision: original.revision }, saved.id);
    const record = await app.money.record(saved.id);
    assert.deepEqual(record.data.homeAmount, { currency: "INR", minor: 9000 });
    assert.deepEqual((await read(app)).recorded.currencies, [{ currency: "JPY", minor: 150 }]);
    assert.equal((await read(app)).recorded.home, undefined);
});

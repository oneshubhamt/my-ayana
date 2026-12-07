import assert from "node:assert/strict";
import { test } from "node:test";
import { freshApp, storedData, runtime } from "./support/app.mjs";
const { Graph: G, Application: A } = runtime;
const make = (app, name = "Hampi", extra = {}) => app.trips.create({ name, kind: "short", startDate: "2026-10-01", endDate: "2026-10-31", timeZone: "Asia/Kolkata", ...extra });
const add = (app, trip, name) => app.packing.add(trip.id, { name, quantity: 1, acquiredDuringTrip: false });
const reading = (minute = 0, patch = {}) => ({ latitude: 15.335 + minute / 1000, longitude: 76.46, accuracy: 30, at: Temporal.Instant.fromEpochMilliseconds(Date.UTC(2026, 9, 12, 6, minute)), timeZone: "Asia/Kolkata", ...patch });
const live = (app, kind) => app.database.graph.byKind(kind);
const edit = (app, trip, fields) => app.trips.update(trip.id, { ...trip, ...fields });

test("open dates have no invented calendar, no recording, and can be set and cleared", async () => {
    const app = freshApp(), trip = await make(app, "Someday", { startDate: "", endDate: "" });
    assert.equal(app.trips.classify(trip), "unscheduled");
    const model = await app.journeys.journey(trip.id);
    assert.equal(model.dayCount, 0); assert.equal(model.dayNumber, undefined); assert.equal(model.phase, "before"); assert.deepEqual(model.glance.days, []);
    assert.equal((await app.whereabouts.note(trip.id, reading())).kept, false);
    await assert.rejects(edit(app, trip, { startDate: "2026-10-01" }), /dates/);
    const dated = await edit(app, trip, { startDate: "2026-10-01", endDate: "2026-10-31" });
    assert.equal(app.trips.classify(dated, "2026-10-12"), "active");
    assert.equal((await edit(app, dated, { startDate: "", endDate: "" })).startDate, undefined);
    assert.equal((await live(app, "journey"))[0].data.dates, undefined);
});

test("side trips keep independent records, appear in their parent, and the innermost journey supplies the sky", async () => {
    const app = freshApp(), parent = await make(app, "Bangalore", { kind: "extended" });
    const child = await make(app, "Hampi", { parentId: parent.id, landscape: "boulder hills" });
    const inner = await make(app, "Anegundi", { parentId: child.id, landscape: "green hills" });
    await add(app, child, "Camera"); await add(app, parent, "Book");
    await app.whereabouts.note(inner.id, reading());
    const now = reading().at, model = await app.journeys.journey(parent.id, now);
    assert.equal(model.sideTrips[0].trip.id, child.id); assert.equal(model.sideTrips[0].packing.entries.length, 1); assert.equal(model.packing.entries.length, 1);
    assert.equal(model.sky.place.latitude, 15.335); assert.equal(A.selectRecordingTrip((await app.trips.catalog()).items, now, parent.id).id, inner.id);
    const before = await storedData(app); await assert.rejects(edit(app, parent, { parentId: inner.id }), /cycle|cyclic/i); assert.deepEqual(await storedData(app), before);
    await app.trips.delete(parent.id);
    assert.equal((await app.trips.get(child.id)).parentId, undefined, "in is an ordinary link; a side trip survives the parent");
    assert.equal((await app.journeys.journey(child.id, now)).packing.entries.length, 1);
});

test("exchange quotes round trip exactly across currency precisions and stay on the journey", async () => {
    const rates = A.readJourneyRates("USD 83.50\nJPY 0.55\nKWD 271.125", "INR");
    assert.deepEqual(rates.map(({ numerator, denominator }) => [numerator, denominator]), [[167, 2], [55, 1], [2169, 80]]);
    assert.deepEqual(A.readJourneyRates(A.writeJourneyRates(rates, "INR"), "INR"), rates);
    for (const bad of ["USD 0", "USD -1", "USD 1\nUSD 2", "INR 2", "USD 1/0", "xxx 3"]) assert.throws(() => A.readJourneyRates(bad, "INR"));
    const app = freshApp(), trip = await make(app, "Hampi", { rates });
    await edit(app, trip, { name: "Hampi and beyond" });
    assert.deepEqual((await app.trips.get(trip.id)).rates, [...rates].sort((a, b) => a.currency.localeCompare(b.currency)));
    const before = await storedData(app);
    await assert.rejects(app.money.saveSettings(trip.id, { currency: "EUR" }), /exchange rates/);
    assert.deepEqual(await storedData(app), before, "An old quote cannot acquire a different home unit.");
    await edit(app, await app.trips.get(trip.id), { rates: [] });
    assert.equal((await app.money.saveSettings(trip.id, { currency: "EUR" })).currency, "EUR");
});

test("carried belongings have one authority, stable order, nested bags and checked cycles", async () => {
    const app = freshApp(), trip = await make(app);
    await app.packing.addDrafts(trip.id, [{ name: "Camera" }, { name: "Charger" }, { name: "Notebook" }]);
    let model = await app.journeys.journey(trip.id);
    assert.deepEqual(model.packing.entries.map(({ item }) => item.name), ["Camera", "Charger", "Notebook"]);
    const camera = model.packing.entries[0].tripItem;
    const inPouch = await app.packing.updateTripItem(camera.id, { ...camera, bag: "Pouch" });
    assert.ok(inPouch.bagId); assert.equal(inPouch.bag, "Pouch");
    const pouch = await app.packing.getTripItem(inPouch.bagId);
    const inBag = await app.packing.updateTripItem(pouch.id, { ...pouch, bag: "Backpack" });
    const backpack = await app.packing.getTripItem(inBag.bagId);
    const before = await storedData(app);
    await assert.rejects(app.packing.updateTripItem(backpack.id, { ...backpack, bagId: camera.id }), /cycle|cyclic/i);
    assert.deepEqual(await storedData(app), before);
    assert.equal(app.database.db.objectStoreNames.contains("tripItems"), false);
    assert.equal((await live(app, "carried")).length, 5);
    const elsewhere = await make(app, "Goa"), other = await add(app, elsewhere, "Wallet");
    await assert.rejects(app.packing.updateTripItem(other.tripItem.id, { ...other.tripItem, bagId: backpack.id }), /owner|journey/i);
    assert.equal(await app.packing.copyFromTrip(elsewhere.id, trip.id), 5);
    const copies = (await app.journeys.journey(elsewhere.id)).packing.entries;
    const cameraCopy = copies.find((entry) => entry.item.name === "Camera").tripItem;
    const pouchCopy = copies.find((entry) => entry.item.name === "Pouch").tripItem;
    assert.equal(cameraCopy.bagId, pouchCopy.id); assert.ok(pouchCopy.bagId); assert.notEqual(pouchCopy.bagId, backpack.id);
});

test("lost restores the exact prior state; ordinary detail edits preserve it and counts expose it", async () => {
    const app = freshApp(), trip = await make(app), { tripItem } = await add(app, trip, "Camera");
    await app.packing.setState(tripItem.id, "return-packed");
    const lost = await app.packing.setState(tripItem.id, "lost");
    assert.equal(lost.previousState, "return-packed");
    const updated = await app.packing.updateTripItem(lost.id, { ...lost, quantity: 2, notes: "Last seen by the ghat" });
    assert.equal(updated.state, "lost"); assert.equal(updated.previousState, "return-packed");
    await assert.rejects(app.packing.setState(lost.id, "home"), /restores/);
    const journey = await app.journeys.journey(trip.id);
    assert.equal(journey.things.lost.length, 1);
    assert.equal(journey.packing.summary.notPacked, 1); assert.equal(journey.packing.summary.departureReady, 0);
    assert.equal((await app.packing.find(lost.id)).state, "return-packed");
});

test("carried at, with, for and exact spot are distinct and undo restores links", async () => {
    const app = freshApp(), trip = await make(app), { tripItem } = await add(app, trip, "Camera");
    const person = await app.people.create({ name: "Ravi" });
    const placeId = G.uuid7(), intentId = G.uuid7();
    await app.database.graph.commit({ expect: [placeId, intentId].map((id) => ({ id, revision: null })), put: [
        { id: placeId, kind: "place", inbox: false, data: { name: "Homestay", aliases: [] } },
        { id: intentId, kind: "intent", owner: trip.id, inbox: false, data: { name: "Photograph the river", end: "action", important: false, status: { state: "open" } } },
    ] });
    const linked = await app.packing.updateTripItem(tripItem.id, { ...tripItem, personId: person.id, placeId, intentIds: [intentId], location: "Reception shelf", bag: "Camera bag" });
    assert.deepEqual([linked.personId, linked.placeId, linked.intentIds, linked.location], [person.id, placeId, [intentId], "Reception shelf"]);
    const removal = await app.packing.removeFromTrip(linked.id); assert.equal(await app.packing.getTripItem(linked.id), undefined);
    await app.packing.restoreTripItem(removal); const restored = await app.packing.getTripItem(linked.id);
    assert.equal(restored.bagId, linked.bagId); assert.equal(restored.personId, person.id);
    await app.library.delete(restored.itemId);
    assert.equal(await app.packing.getTripItem(restored.id), undefined); assert.ok(await app.packing.getTripItem(restored.bagId));
});

test("packed trail facts retain days, reject late and poor readings, and are absent from undo history", async () => {
    const app = freshApp(), trip = await make(app);
    assert.equal((await app.whereabouts.note(trip.id, reading())).kept, true);
    assert.equal((await app.whereabouts.note(trip.id, reading(11))).kept, true);
    assert.equal((await app.whereabouts.note(trip.id, reading(4, { latitude: 17 }))).kept, false);
    assert.equal((await app.whereabouts.note(trip.id, reading(20, { accuracy: 5000 }))).kept, false);
    assert.equal((await app.whereabouts.note(trip.id, reading(0, { at: Temporal.Instant.from("2026-10-13T00:00:00Z") }))).kept, true);
    const points = await app.whereabouts.trail(trip.id); assert.equal(points.length, 3);
    const trails = await live(app, "trail"); assert.equal(trails.length, 2);
    for (const row of trails) { assert.equal(row.id, await G.semanticId(G.recordId(trip.id), ["trail", row.data.day, String(row.data.part)])); assert.equal(Buffer.from(row.data.points, "base64").length % 16, 0); }
    const backup = await app.backup.exportBackup();
    assert.equal(backup.data.tripWhereabouts, undefined); assert.equal(app.database.db.objectStoreNames.contains("tripWhereabouts"), false);
    assert.ok(!backup.graph.events.some((event) => event.records.some((delta) => delta.after.kind === "trail" || delta.before?.kind === "trail")));
    const old = trails[0];
    await assert.rejects(app.database.graph.commit({ expect: [{ id: old.id, revision: old.revision }], put: [{ id: old.id, kind: "trail", owner: old.owner, inbox: false, data: { ...old.data, points: "" } }] }), /append/);
});

test("trail forgetting scrubs live facts and local recovery copies, keeps landscape, and rejects delayed callbacks", async () => {
    const app = freshApp(), trip = await make(app, "Hampi", { landscape: "boulder hills" });
    await app.whereabouts.note(trip.id, reading());
    await app.safety.capture();
    const other = await make(app, "Goa"); await app.whereabouts.note(other.id, reading());
    assert.equal(await app.whereabouts.forgetPositions(trip.id), 1);
    assert.deepEqual(await app.whereabouts.trail(trip.id), []);
    assert.equal((await app.whereabouts.get(trip.id)).landscape, "boulder hills");
    assert.equal((await app.whereabouts.note(trip.id, reading(20))).kept, false);
    assert.equal((await app.whereabouts.trail(other.id)).length, 1);
    const checkpoint = (await app.safety.list())[0]; await app.safety.restore(checkpoint.id);
    assert.deepEqual(await app.whereabouts.trail(trip.id), []);
    assert.equal((await app.backup.exportBackup()).graph.records.filter((row) => row.kind === "trail").every((row) => row.data.points === ""), true);
});

test("packed trail boundaries reject corrupt bytes and preserve a full chunk exactly", () => {
    const day = "2026-10-12", start = Date.parse(`${day}T00:00:00Z`);
    const points = Array.from({ length: G.TRAIL_POINTS_PER_CHUNK }, (_, i) => ({ milliseconds: start + i * 1000, latitude: i / 10000, longitude: -(i / 10000) || 0, accuracy: i }));
    const packed = G.packTrail(day, points); assert.deepEqual(G.unpackTrail(day, packed), points);
    assert.equal(Buffer.from(packed, "base64").length, 16 * points.length);
    for (const bad of [packed.slice(1), "AAAA", " ", "===="]) assert.throws(() => G.unpackTrail(day, bad));
    assert.throws(() => G.packTrail(day, [...points, points[0]]));
    assert.throws(() => G.packTrail(day, [points[1], points[0]]));
});

test("full trail chunks roll over, reject overflow atomically, and can record again after forgetting", async () => {
    const app = freshApp(), day = new Date().toISOString().slice(0, 10), start = Date.parse(`${day}T00:00:00Z`);
    const trip = await make(app, "Hampi", { startDate: day, endDate: day, timeZone: "UTC" });
    const chunk = async (part) => ({ id: await G.semanticId(trip.id, ["trail", day, String(part)]), kind: "trail", owner: trip.id, inbox: false,
        data: { day, part, zone: "Asia/Kolkata", points: G.packTrail(day, Array.from({ length: G.TRAIL_POINTS_PER_CHUNK }, (_, i) => ({ milliseconds: start + (part * G.TRAIL_POINTS_PER_CHUNK + i) * 1000, latitude: part === 1 && i === 0 ? 16 : 15, longitude: 76.46, accuracy: 30 }))) } });
    const first = await chunk(0);
    await app.database.graph.commit({ expect: [{ id: first.id, revision: null }], put: [first] });
    const after = (seconds) => reading(0, { at: Temporal.Instant.fromEpochMilliseconds(start + seconds * 1000), latitude: 16, opening: true });
    assert.equal((await app.whereabouts.note(trip.id, after(1024))).kept, true);
    assert.deepEqual((await live(app, "trail")).map((row) => G.unpackTrail(day, row.data.points).length).sort((a, b) => a - b), [1, 1024]);
    const drafts = await Promise.all(Array.from({ length: 7 }, (_, i) => chunk(i + 1))), existing = await live(app, "trail");
    await app.database.graph.commit({ expect: drafts.map((row) => ({ id: row.id, revision: existing.find((old) => old.id === row.id)?.revision ?? null })), put: drafts });
    const before = await storedData(app);
    await assert.rejects(app.whereabouts.note(trip.id, after(8192)), /full/); assert.deepEqual(await storedData(app), before);
    await app.whereabouts.forgetPositions(trip.id);
    const future = Math.max(Date.now(), start + 8192 * 1000) + 1000, date = new Date(future).toISOString().slice(0, 10);
    const currentTrip = await app.trips.get(trip.id); await edit(app, currentTrip, { startDate: date, endDate: date });
    assert.equal((await app.whereabouts.note(trip.id, reading(0, { at: Temporal.Instant.fromEpochMilliseconds(future), opening: true }))).kept, true);
    assert.equal((await app.whereabouts.trail(trip.id)).length, 1);
});

test("trail identity is checked before restore and concurrent callbacks cannot duplicate a point", async () => {
    const app = freshApp(), trip = await make(app);
    const results = await Promise.all([app.whereabouts.note(trip.id, reading()), app.whereabouts.note(trip.id, reading())]);
    assert.equal(results.filter((result) => result.kept).length, 1); assert.equal((await app.whereabouts.trail(trip.id)).length, 1);
    const backup = JSON.parse(JSON.stringify(await app.backup.exportBackup()));
    const row = backup.graph.records.find((row) => row.kind === "trail");
    row.id = await G.semanticId(trip.id, ["wrong-day"]);
    const before = await storedData(app);
    await assert.rejects(app.backup.restoreBackup(JSON.stringify(backup)), /identity/); assert.deepEqual(await storedData(app), before);
    await app.trips.delete(trip.id);
    assert.equal((await app.whereabouts.note(trip.id, reading(20))).kept, false);
});

test("forgetting more than a thousand day chunks is atomic and does not create history copies", async () => {
    const app = freshApp(), trip = await make(app, "Long stay", { startDate: "2023-01-01", endDate: "2026-10-31" });
    const rows = await Promise.all(Array.from({ length: 1001 }, async (_, i) => {
        const milliseconds = Date.UTC(2023, 0, 1) + i * 86400000, day = new Date(milliseconds).toISOString().slice(0, 10);
        return { id: await G.semanticId(trip.id, ["trail", day, "0"]), kind: "trail", owner: trip.id, inbox: false,
            data: { day, part: 0, zone: "UTC", points: G.packTrail(day, [{ milliseconds, latitude: 15, longitude: 76, accuracy: 30 }]) } };
    }));
    for (let i = 0; i < rows.length; i += 1000) {
        const put = rows.slice(i, i + 1000); await app.database.graph.commit({ expect: put.map((row) => ({ id: row.id, revision: null })), put });
    }
    const before = await app.database.graph.snapshot();
    const durable = await storedData(app);
    app.idb.fail({ name: "QuotaExceededError", operation: "put", store: "records", after: 500 });
    await assert.rejects(app.whereabouts.forgetPositions(), { name: "QuotaExceededError" });
    assert.deepEqual(await storedData(app), durable, "A partial erase cannot advance records, clocks or history.");
    assert.equal(await app.whereabouts.forgetPositions(), 1);
    const after = await app.database.graph.snapshot();
    assert.equal(after.records.filter((row) => row.kind === "trail" && row.data.points === "").length, 1001);
    assert.deepEqual(after.events, before.events);
});

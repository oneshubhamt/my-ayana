// Knowing where (HERO.md §5): a journey's whereabouts, kept, chosen and forgotten through the app's own
// services over an in-memory database; the pure choice of where its sky is from; and the record in backups.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { Application, Data, everything, freshApp, livedInJourney } from "./support/app.mjs";

const HAMPI = { latitude: 15.335, longitude: 76.46, accuracy: 40, timeZone: "Asia/Kolkata" };
const at = (iso) => new Date(iso);

async function journey() {
  const app = freshApp();
  const trip = await app.trips.create({ name: "Hampi", kind: "short", startDate: "2026-09-28", endDate: "2026-10-03", timeZone: "Asia/Kolkata" });
  return { app, trip };
}

describe("where a journey's sky is from", () => {
  const seen = "2026-09-30T03:30:00.000Z";
  const whereabouts = { tripId: "t", ...HAMPI, seenAt: seen };
  test("a position seen in the last half hour is the phone's own; an older one, where the journey last was", () => {
    const fresh = Application.whereFrom(whereabouts, at("2026-09-30T03:59:00Z")).place;
    assert.equal(fresh.source, "phone");
    assert.equal(fresh.approximate, false, "times from a real position are exact");
    assert.equal(fresh.latitude, HAMPI.latitude);
    assert.equal(Application.whereFrom(whereabouts, at("2026-09-30T04:01:00Z")).place.source, "last");
  });
  test("with no position, nothing is known and the sky falls back to the time zone's city", () => {
    assert.deepEqual(Application.whereFrom(undefined, at(seen)), {});
    const sky = Application.selectSky({ id: "t", timeZone: "Asia/Kolkata", endDate: "2026-10-03" }, at(seen), "away", Application.whereFrom({ tripId: "t" }, at(seen)));
    assert.equal(sky.place.source, "zone");
    assert.equal(sky.place.name, "Kolkata");
  });
  test("the sky is drawn from the position: Hampi's sunrise, not Kolkata's", () => {
    const trip = { id: "t", timeZone: "Asia/Kolkata", endDate: "2026-10-03" };
    const here = Application.selectSky(trip, at(seen), "away", Application.whereFrom(whereabouts, at(seen)));
    const zone = Application.selectSky(trip, at(seen), "away");
    // Hampi is about 12° west of Kolkata: the sun rises there about 48 minutes later
    const minutes = (here.sunrise - zone.sunrise) / 60000;
    assert.ok(minutes > 35 && minutes < 60, `sunrise ${minutes.toFixed(0)} min later`);
  });
  test("a chosen landscape is the land, with its own climate for the seasons", () => {
    const { land } = Application.whereFrom({ tripId: "t", landscape: "desert" }, at(seen));
    assert.equal(land.chosen, "desert");
    assert.equal(land.dress, "desert");
    assert.equal(land.climate, "BWh");
    assert.equal(Application.chosenLand("tea terraces").terraces, true);
    assert.equal(Application.chosenLand("city").built, "city");
  });
  test("the nearest known place is named only within 30 km", () => {
    assert.equal(Application.nearPlace(22.6, 88.4), "Kolkata");
    assert.equal(Application.nearPlace(HAMPI.latitude, HAMPI.longitude), undefined);
    assert.equal(Application.canonicalZone("Asia/Calcutta"), "Asia/Kolkata");
  });
});

describe("a journey's whereabouts", () => {
  test("the phone's readings are kept when the journey moves or time passes, and say when the sky should be drawn again", async () => {
    const { app, trip } = await journey();
    const read = (minutes, north = 0, timeZone = "Asia/Calcutta") => app.whereabouts.note(trip.id, { ...HAMPI, latitude: HAMPI.latitude + north, at: new Date(Date.parse("2026-09-30T03:30:00Z") + minutes * 60000), timeZone });
    assert.deepEqual(await read(0), { kept: true, redraw: true }, "the first reading");
    const [first] = (await everything(app)).tripWhereabouts;
    assert.equal(first.timeZone, "Asia/Kolkata", "the zone by its canonical name");
    assert.deepEqual(await read(2, 0.001), { kept: false, redraw: false }, "100 m, two minutes on: nothing to keep");
    assert.deepEqual(await read(3, 0.003), { kept: true, redraw: false }, "330 m on: kept, the sky the same");
    assert.deepEqual(await read(14, 0.003), { kept: true, redraw: false }, "ten minutes on: kept again, still fresh");
    assert.deepEqual(await read(16, 0.02), { kept: true, redraw: true }, "2 km on: the sky moves");
    assert.deepEqual(await read(60, 0.02), { kept: true, redraw: true }, "after an old reading, the phone's own again");
    assert.deepEqual(await read(61, 0.02, "Asia/Kathmandu"), { kept: true, redraw: true }, "a new time zone");
    assert.deepEqual(await app.whereabouts.note(trip.id, { ...HAMPI, latitude: 95, at: new Date(), timeZone: "UTC" }), { kept: false, redraw: false }, "nothing impossible is kept");
  });
  test("a reading for a journey deleted is let go, never left behind", async () => {
    const { app, trip } = await journey();
    await app.trips.delete(trip.id);
    assert.deepEqual(await app.whereabouts.note(trip.id, { ...HAMPI, at: new Date(), timeZone: "Asia/Kolkata" }), { kept: false, redraw: false });
    assert.equal((await everything(app)).tripWhereabouts.length, 0);
  });
  test("deleting a journey deletes its whereabouts", async () => {
    const { app, trip } = await journey();
    await app.whereabouts.note(trip.id, { ...HAMPI, at: new Date(), timeZone: "Asia/Kolkata" });
    await app.trips.delete(trip.id);
    assert.equal((await everything(app)).tripWhereabouts.length, 0);
  });
  test("a landscape is chosen and given back; with no position, Automatic leaves nothing", async () => {
    const { app, trip } = await journey();
    await app.whereabouts.chooseLandscape(trip.id, "alpine");
    assert.equal((await app.whereabouts.get(trip.id)).landscape, "alpine");
    await app.whereabouts.chooseLandscape(trip.id, undefined);
    assert.equal((await everything(app)).tripWhereabouts.length, 0);
    await assert.rejects(app.whereabouts.chooseLandscape(trip.id, "moonscape"));
  });
  test("forgetting where journeys have been forgets every position and keeps the landscapes chosen", async () => {
    const { app, trip } = await journey();
    const other = await app.trips.create({ name: "Kyoto", kind: "short", startDate: "2026-11-01", endDate: "2026-11-05", timeZone: "Asia/Tokyo" });
    await app.whereabouts.note(trip.id, { ...HAMPI, at: new Date(), timeZone: "Asia/Kolkata" });
    await app.whereabouts.chooseLandscape(trip.id, "boulder hills");
    await app.whereabouts.note(other.id, { latitude: 35.01, longitude: 135.77, accuracy: 20, at: new Date(), timeZone: "Asia/Tokyo" });
    assert.equal(await app.whereabouts.forgetPositions(), 2);
    assert.deepEqual((await everything(app)).tripWhereabouts.map(({ tripId, landscape, latitude }) => ({ tripId, landscape, latitude })), [{ tripId: trip.id, landscape: "boulder hills", latitude: undefined }]);
    assert.equal(await app.whereabouts.latest(), undefined);
  });
  test("the journey's model draws its sky from where it last was", async () => {
    const { app, trip } = await journey();
    await app.whereabouts.note(trip.id, { ...HAMPI, at: new Date(), timeZone: "Asia/Kolkata" });
    const model = await app.journeys.journey(trip.id);
    assert.equal(model.sky.place.latitude, HAMPI.latitude);
    assert.notEqual(model.sky.place.source, "zone");
  });
});

describe("whereabouts in backups", () => {
  test("a backup carries each journey's whereabouts and restores them exactly", async () => {
    const app = freshApp();
    await livedInJourney(app);
    const before = await everything(app);
    assert.equal(before.tripWhereabouts.length, 1);
    const text = app.backup.encodeBackup(await app.backup.exportBackup("system"));
    const again = freshApp();
    await again.backup.restoreBackup(text);
    assert.deepEqual(await everything(again), before);
  });
  test("a backup made before journeys had whereabouts (schema 16) still restores", async () => {
    const app = freshApp();
    await livedInJourney(app);
    const backup = JSON.parse(app.backup.encodeBackup(await app.backup.exportBackup("system")));
    const { tripWhereabouts: _, ...older } = backup.data;
    const again = freshApp();
    await again.backup.restoreBackup(JSON.stringify({ ...backup, databaseSchemaVersion: 16, data: older }));
    assert.equal((await everything(again)).tripWhereabouts.length, 0);
    assert.equal((await everything(again)).trips.length, 1);
  });
  test("a backup's whereabouts are checked: no part of a position, no landscape unknown, no journey missing", async () => {
    const app = freshApp();
    await livedInJourney(app);
    const backup = JSON.parse(app.backup.encodeBackup(await app.backup.exportBackup("system")));
    const [kept] = backup.data.tripWhereabouts;
    const broken = (whereabouts) => JSON.stringify({ ...backup, data: { ...backup.data, tripWhereabouts: [whereabouts] } });
    const { latitude: _, ...partial } = kept;
    for (const [why, whereabouts] of [["part of a position", partial], ["a landscape unknown", { ...kept, landscape: "moonscape" }], ["a latitude past the pole", { ...kept, latitude: 91 }], ["a journey missing", { ...kept, tripId: "nowhere" }]]) {
      await assert.rejects(freshApp().backup.restoreBackup(broken(whereabouts)), undefined, why);
    }
    assert.equal(Data.DATABASE_VERSION, 17);
  });
});

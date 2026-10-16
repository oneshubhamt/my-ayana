// Keeping what you've written safe: the database's shape, all-or-nothing writes, deleting a
// journey, backups that restore exactly, and the automatic safety net. The app's real data
// layer and services run over an in-memory IndexedDB.
import assert from "node:assert/strict";
import test, { describe } from "node:test";
import { Application, Data, everything, storedData, freshApp, livedInJourney, packingOf } from "./support/app.mjs";
import { installIndexedDb } from "./support/indexeddb.mjs";
import { forAll } from "./support/property.mjs";
import { say } from "./support/app.mjs";

/** Resolves once pending IndexedDB callbacks and any late rejections have run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

/** Runs `work`, and fails if it lets a promise rejection go unhandled. */
async function withoutStrayRejections(work) {
  const stray = [];
  const note = (reason) => stray.push(reason);
  process.on("unhandledRejection", note);
  try { return await work(); }
  finally {
    await settle();
    process.off("unhandledRejection", note);
    assert.deepEqual(stray, [], "no promise rejection was left unhandled");
  }
}

describe("the database's shape", () => {
  test("a fresh database has every store and index, unique where a pair must be unique", async () => {
    const app = freshApp();
    await app.database.open();
    const database = app.database.db;
    for (const store of [...Data.USER_STORES, ...Data.GRAPH_STORE_NAMES, Data.STORES.appMeta]) assert.ok(database.objectStoreNames.contains(store), `${store} exists`);
    const unique = (store, index) => database.transaction(store).objectStore(store).index(index).unique;
    assert.equal(database.objectStoreNames.contains(Data.STORES.tripItems), false, "carried uniqueness is checked by graph topology");
    assert.equal(unique(Data.STORES.habitCheckIns, "byHabitAndDate"), true);
    assert.equal(unique(Data.STORES.categoryBudgets, "byTripAndCategory"), true);
  });

  test("opening an older database keeps its data, adds what is missing and drops what is obsolete", async () => {
    installIndexedDb();
    // An older version: one store, with an index the app no longer uses and none it needs.
    await new Promise((resolve, reject) => {
      const opening = indexedDB.open(Data.DATABASE_NAME, Data.DATABASE_VERSION - 1);
      opening.onupgradeneeded = () => {
        const habits = opening.result.createObjectStore(Data.STORES.habits, { keyPath: "id" });
        habits.createIndex("obsolete", "title");
        habits.put({ id: "h1", tripId: "t1", title: "Stretch", cadence: "daily" });
      };
      opening.onsuccess = () => { opening.result.close(); resolve(); };
      opening.onerror = () => reject(opening.error);
    });
    const database = new Data.AppDatabase();
    const opened = await database.open();
    for (const store of [...Data.USER_STORES, ...Data.GRAPH_STORE_NAMES, Data.STORES.appMeta]) assert.ok(opened.objectStoreNames.contains(store), `${store} exists`);
    const habits = opened.transaction(Data.STORES.habits).objectStore(Data.STORES.habits);
    assert.ok(habits.indexNames.contains("byTripId"));
    assert.ok(!habits.indexNames.contains("obsolete"));
    assert.deepEqual((await database.getAll(Data.STORES.habits)).map((habit) => habit.title), ["Stretch"]);
  });

  test("a habit kept twice on one day is one check-in, and unkeeping it removes it", async () => {
    const app = freshApp();
    const { trip } = await livedInJourney(app);
    const [habit] = (await app.goalsHabits.catalog(trip.id)).habits;
    const checkIns = async () => (await everything(app)).habitCheckIns.filter((checkIn) => checkIn.habitId === habit.id && checkIn.date === "2026-09-30");
    await Promise.all([
      app.travel.setHabitSatisfied(habit.id, trip.id, "2026-09-30", true),
      app.travel.setHabitSatisfied(habit.id, trip.id, "2026-09-30", true),
    ].map((saving) => saving.catch(() => undefined)));
    assert.equal((await checkIns()).length, 1);
    await app.travel.setHabitSatisfied(habit.id, trip.id, "2026-09-30", false);
    assert.equal((await checkIns()).length, 0);
  });
});

describe("writes are all or nothing", () => {
  // Each multi-record write, and a failure part-way through it. The database must be exactly
  // as it was, the caller must hear of the failure, and nothing may be left unhandled.
  const cases = [
    {
      name: "several records at once",
      fault: { operation: "put", after: 1, sync: true },
      write: (app) => app.database.writeAtomically([
        { kind: "put", storeName: Data.STORES.items, record: { id: Application.Records.createId("test"), name: "A", category: "Misc", createdAt: "x", updatedAt: "x" } },
        { kind: "put", storeName: Data.STORES.people, record: { id: Application.Records.createId("test"), name: "B", createdAt: "x", updatedAt: "x" } },
      ]),
    },
    {
      name: "a failure when the write runs, not when it is made",
      fault: { operation: "put", after: 1 },
      write: (app) => app.database.writeAtomically([
        { kind: "put", storeName: Data.STORES.items, record: { id: Application.Records.createId("test"), name: "A", category: "Misc", createdAt: "x", updatedAt: "x" } },
        { kind: "put", storeName: Data.STORES.people, record: { id: Application.Records.createId("test"), name: "B", createdAt: "x", updatedAt: "x" } },
      ]),
    },
    {
      name: "replacing everything (a restore)",
      fault: { operation: "put", after: 1 },
      write: async (app) => app.backup.restoreBackup(JSON.stringify(await app.backup.exportBackup())),
    },
    {
      name: "deleting a journey with all it owns",
      fault: { operation: "delete", store: Data.STORES.itineraryEvents },
      write: (app, trip) => app.trips.delete(trip.id),
    },
    {
      name: "a place visit that creates its place",
      fault: { operation: "put", store: Data.STORES.placeVisits, sync: true },
      write: (app, trip) => app.remember.createPlaceVisit(trip.id, { name: "Hemakuta hill" }),
    },
    {
      name: "removing a visit while retaining its library place",
      fault: { operation: "delete", store: Data.STORES.placeVisits, sync: true },
      write: async (app, trip) => app.remember.deletePlaceVisit((await app.remember.catalog(trip.id)).places[0].visit.id),
    },
  ];

  for (const { name, fault, write } of cases) {
    test(name, async () => {
      const app = freshApp();
      const { trip } = await livedInJourney(app);
      const before = await storedData(app);
      app.idb.fail({ name: "QuotaExceededError", ...fault });
      await withoutStrayRejections(() => assert.rejects(write(app, trip), { name: "QuotaExceededError" }));
      assert.deepEqual(await storedData(app), before);
    });
  }
});

describe("deleting a journey", () => {
  test("takes everything that belongs to it, and nothing that outlives it", async () => {
    const app = freshApp();
    const { trip } = await livedInJourney(app);
    const other = await app.trips.create({ name: "Kochi", kind: "short", startDate: "2026-12-01", endDate: "2026-12-04" });
    await app.packing.add(other.id, { name: "Umbrella", quantity: 1, acquiredDuringTrip: false });
    const before = await everything(app);
    await app.trips.delete(trip.id);
    const after = await everything(app);
    for (const [store, records] of Object.entries(after)) {
      assert.ok(!records.some((record) => record.tripId === trip.id || record.id === trip.id), `${store} keeps nothing of the journey`);
    }
    // What you own outlives any one journey: your things, the people you know, reusable documents.
    for (const store of ["items", "people", "places", "expenseCategories", "inboxItems"]) assert.deepEqual(after[store], before[store], `${store} is untouched`);
    assert.deepEqual(after.documents, before.documents.filter((document) => document.tripId !== trip.id));
    assert.equal((await packingOf(app, other.id)).entries.length, 1, "the other journey is untouched");
  });
});

describe("remembered reads", () => {
  test("a write is seen by the very next read, and remembered records can't be changed in place", async () => {
    const app = freshApp();
    const trip = await app.trips.create({ name: "Goa", kind: "short", startDate: "2026-10-01", endDate: "2026-10-03" });
    const [first] = await app.database.getAll(Data.STORES.trips);
    assert.throws(() => { first.name = "Changed"; }, TypeError);
    await app.trips.update(trip.id, { name: "Goa, again", kind: "short", startDate: "2026-10-01", endDate: "2026-10-03" });
    assert.equal((await app.database.getAll(Data.STORES.trips))[0].name, "Goa, again");
    assert.equal((await app.database.getRecord(Data.STORES.trips, trip.id)).name, "Goa, again");
  });
});

describe("backups", () => {
  test("a backup restores every record exactly, into a fresh app", async () => {
    const source = freshApp();
    await livedInJourney(source);
    const written = await everything(source);
    await source.settings.setTheme("dark");
    const file = source.backup.encodeBackup(await source.backup.exportBackup());

    const target = freshApp();
    await target.trips.create({ name: "Something already here", kind: "short", startDate: "2026-01-01", endDate: "2026-01-02" });
    const result = await target.backup.restoreBackup(file);
    assert.equal(result.tripCount, 1);
    assert.equal(result.themePreference, "dark");
    assert.deepEqual(await everything(target), written, "the restore replaces what was there with exactly what was saved");
    // And what was restored still works: the journey reads back as it did.
    const [journey] = (await target.trips.catalog("all")).items;
    const read = async (app) => JSON.stringify(await app.journeys.journey(journey.id, new Date("2026-09-30T06:00:00Z")));
    assert.equal(await read(target), await read(source));
  });

  test("any journey, however it was written, restores exactly", async () => {
    const PHRASES = ["3 t-shirts", "socks x5", "buy razor", "Snacks: dates, walnuts?", "₹450 taxi", "€12 coffee", "dinner 8pm tomorrow", "picnic on friday",
      "staying with Meera from thu to sat", "meet Ravi at the station tomorrow 6pm", "met Lakshmi at the homestay", "call the bank", "get cash before we leave",
      "pay homestay ₹3200 by friday", "hope to see the sunrise", "stretch daily", "the river was loud all night and the stars were out"];
    await forAll((gen) => ({ phrases: gen.list((g) => g.pick(PHRASES), 1), ticks: gen.list((g) => g.int(0, 99)), theme: gen.pick(["light", "dark", "system"]) }), async ({ phrases, ticks, theme }) => {
      const source = freshApp();
      const trip = await source.trips.create({ name: "Hampi", kind: "short", startDate: "2026-09-28", endDate: "2026-10-03", timeZone: "Asia/Kolkata" });
      const now = new Date("2026-09-30T03:30:00Z");
      for (const phrase of phrases) await say(source, trip.id, phrase, now);
      const things = (await packingOf(source, trip.id)).entries;
      for (const pick of ticks) if (things.length) await Application.toggleThing(source.packing, things[pick % things.length].tripItem.id, "pack");
      const written = await everything(source);
      await source.settings.setTheme(theme);
      const file = source.backup.encodeBackup(await source.backup.exportBackup());
      const target = freshApp();
      assert.equal((await target.backup.restoreBackup(file)).themePreference, theme);
      assert.deepEqual(await everything(target), written);
    }, { runs: 25 });
  });

  test("a damaged or foreign file is refused, and nothing is touched", async (context) => {
    const app = freshApp();
    await livedInJourney(app);
    const before = await everything(app);
    const good = JSON.parse(app.backup.encodeBackup(await app.backup.exportBackup()));
    const damaged = {
      "not JSON": "{ this is not",
      "another app's file": JSON.stringify({ ...good, format: "someone-else" }),
      "from a newer Ayana": JSON.stringify({ ...good, databaseSchemaVersion: Data.DATABASE_VERSION + 1 }),
      "a store Ayana doesn't know": JSON.stringify({ ...good, data: { ...good.data, mystery: [] } }),
      "a record pointing at a missing journey": JSON.stringify({ ...good, graph: { ...good.graph, records: good.graph.records.filter((record) => record.kind !== "journey") } }),
      "a field of the wrong kind": JSON.stringify({ ...good, graph: { ...good.graph, records: good.graph.records.map((record) => record.kind === "carried" ? { ...record, data: { ...record.data, quantity: "two" } } : record) } }),
      "a date that isn't one": JSON.stringify({ ...good, data: { ...good.data, itineraryEvents: good.data.itineraryEvents.map((event) => ({ ...event, endDate: "next week" })) } }),
      "an unsupported currency": JSON.stringify({ ...good, settings: { ...good.settings, defaultCurrency: "JPY" } }),
      "a journey in a currency without two decimals": JSON.stringify({ ...good, graph: { ...good.graph, records: good.graph.records.map((record) => record.kind === "journey" ? { ...record, data: { ...record.data, currency: "JPY" } } : record) } }),
    };
    for (const [name, file] of Object.entries(damaged)) {
      await context.test(name, async () => {
        await assert.rejects(app.backup.restoreBackup(file));
        assert.deepEqual(await everything(app), before);
      });
    }
  });
});

describe("the safety net", () => {
  const hour = 60 * 60 * 1000;
  const start = new Date("2026-10-01T10:00:00Z");
  const at = (hours) => new Date(start.getTime() + hours * hour);

  test("takes a snapshot only when there is something new to keep", async () => {
    const app = freshApp();
    assert.equal(await app.safety.capture(start), "empty");
    await app.trips.create({ name: "Goa", kind: "short", startDate: "2026-10-01", endDate: "2026-10-03" });
    assert.equal(await app.safety.capture(at(0)), "saved");
    assert.equal(await app.safety.capture(at(3)), "unchanged");
  });

  test("changes within an hour refresh the newest snapshot; later ones add another, up to a limit", async () => {
    const app = freshApp();
    const trip = await app.trips.create({ name: "Goa", kind: "short", startDate: "2026-10-01", endDate: "2026-10-03" });
    await app.safety.capture(at(0));
    await app.packing.add(trip.id, { name: "Hat", quantity: 1, acquiredDuringTrip: false });
    await app.safety.capture(at(0.2));
    assert.equal((await app.safety.list()).length, 1);
    for (let index = 1; index <= Application.CHECKPOINT_LIMIT + 3; index += 1) {
      await app.packing.add(trip.id, { name: `Thing ${index}`, quantity: 1, acquiredDuringTrip: false });
      await app.safety.capture(at(index * 2));
    }
    assert.equal((await app.safety.list()).length, Application.CHECKPOINT_LIMIT);
  });

  test("restoring a snapshot brings the data back, and first saves the present so it can be undone", async () => {
    const app = freshApp();
    const trip = await app.trips.create({ name: "Goa", kind: "short", startDate: "2026-10-01", endDate: "2026-10-03" });
    await app.packing.add(trip.id, { name: "Hat", quantity: 1, acquiredDuringTrip: false });
    await app.safety.capture(at(0));
    const kept = await everything(app);
    const [snapshot] = await app.safety.list();
    await app.packing.add(trip.id, { name: "Kite", quantity: 1, acquiredDuringTrip: false });
    const present = await everything(app);
    await app.safety.restore(snapshot.id, at(2));
    assert.deepEqual(await everything(app), kept);
    const [undo] = await app.safety.list();
    await app.safety.restore(undo.id, at(3));
    assert.deepEqual(await everything(app), present, "the restore itself can be undone");
  });

  test("suggests a file backup until one is made, then again after two weeks of changes", async () => {
    const app = freshApp();
    const trip = await app.trips.create({ name: "Goa", kind: "short", startDate: "2026-10-01", endDate: "2026-10-03" });
    await app.safety.capture(at(0));
    assert.equal((await app.safety.status(at(0))).suggestExport, true);
    await app.safety.markExported(at(1));
    assert.equal((await app.safety.status(at(2))).suggestExport, false);
    await app.packing.add(trip.id, { name: "Hat", quantity: 1, acquiredDuringTrip: false });
    await app.safety.capture(at(15 * 24));
    assert.equal((await app.safety.status(at(15 * 24))).suggestExport, true);
  });
});

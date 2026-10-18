import assert from "node:assert/strict";
import { test } from "node:test";
import { freshApp, storedData, Data, Application } from "./support/app.mjs";
import { Graph as G } from "../.build/qa-runtime.mjs";

const journey = (app) => app.trips.create({ name: "Hampi", kind: "short", startDate: "2026-10-01", endDate: "2026-10-08", timeZone: "Asia/Kolkata" });
const draft = (kind, data, owner) => ({ id: G.uuid7(), kind, data, inbox: false, ...(owner ? { owner } : {}) });
const create = (app, put) => app.database.graph.commit({ put, expect: put.map(({ id }) => ({ id, revision: null })) });
const edit = (app, record, data) => app.database.graph.commit({ put: [{ id: record.id, kind: record.kind, inbox: record.inbox, data, ...(record.owner ? { owner: record.owner } : {}) }], expect: [{ id: record.id, revision: record.revision }] });
const record = async (app, id) => (await app.database.graph.related(id)).record;
const collection = (app, name) => app.database.getAll(name);

test("library collections have one graph authority and no shadow physical stores", async () => {
  const app = freshApp(), trip = await journey(app);
  await app.library.create({ name: "Camera", category: "Electronics" });
  await app.people.create({ name: "Meera", phone: "123" });
  await app.remember.createPlaceVisit(trip.id, { name: "Vittala" });
  await app.documents.create({ title: "Train", kind: "ticket", reusable: false, tripId: trip.id });
  await app.money.createExpense(trip.id, { amount: 30, categoryName: "Food" });
  await app.money.saveSettings(trip.id, { currency: "INR", budgetAmount: 1000 });
  for (const name of Data.LIBRARY_COLLECTIONS) assert.equal(app.database.db.objectStoreNames.contains(name), false, name);
  const graph = await app.database.graph.snapshot();
  for (const kind of ["journey", "thing", "group", "person", "place", "document", "category", "budget"]) assert.equal(graph.records.filter((row) => G.isLive(row) && row.kind === kind).length, 1, kind);
  assert.equal(graph.links.filter((link) => !link.deleted && link.role === "in").length, 2);
  const backup = await app.backup.exportBackup();
  assert.equal(backup.formatVersion, 6); assert.equal(backup.databaseSchemaVersion, 23);
  assert.deepEqual(Object.keys(backup.data).sort(), [...Data.USER_STORES].sort());
  for (const name of Data.LIBRARY_COLLECTIONS) assert.throws(() => app.backup.parse(JSON.stringify({ ...backup, data: { ...backup.data, [name]: [] } })), /unknown store/);
});

test("editing through the screens preserves richer graph fields and checks stale revisions", async () => {
  const app = freshApp();
  const person = draft("person", { name: "Meera", aliases: ["M"], contacts: [{ kind: "phone", value: "111", label: "Home" }, { kind: "phone", value: "222", label: "Work" }] });
  const place = draft("place", { name: "Hampi", aliases: ["Hampe"], position: { latitude: 15, longitude: 76, accuracy: 10 }, atlasId: "local:1", notes: "Old town" });
  const doc = draft("document", { name: "Passport", type: "passport", expires: "2030-01-01", reminderDays: 30 });
  await create(app, [person, place, doc]);
  const stale = (await collection(app, "people"))[0];
  await app.people.update(person.id, { name: "Meera Rao", phone: "333" });
  const next = await record(app, person.id);
  assert.deepEqual(next.data.aliases, ["M"]);
  assert.deepEqual(next.data.contacts, [{ kind: "phone", value: "333", label: "Home" }, { kind: "phone", value: "222", label: "Work" }]);
  const before = await storedData(app);
  await assert.rejects(app.database.putRecord("people", { ...stale, name: "Stale edit" }), G.StaleGraphAction);
  assert.deepEqual(await storedData(app), before);
  await app.database.putRecord("places", { ...(await collection(app, "places"))[0], name: "Hampi town" });
  assert.deepEqual((await record(app, place.id)).data, { ...place.data, name: "Hampi town" });
  await app.documents.update(doc.id, { title: "New passport", kind: "passport", reusable: true });
  assert.equal((await record(app, doc.id)).data.expires, "2030-01-01");
  assert.equal((await record(app, doc.id)).data.reminderDays, 30);
});

test("groups retain identity when renamed, merge by links, and invalidate stale views", async () => {
  const app = freshApp(), camera = await app.library.create({ name: "Camera", category: "Electronics" });
  const hat = await app.library.create({ name: "Hat", category: "Clothes" });
  await app.library.renameGroup("Electronics", "Devices");
  const renamed = (await collection(app, "items")).find((item) => item.id === camera.id);
  assert.equal(renamed.groupId, camera.groupId); assert.equal(renamed.category, "Devices");
  await assert.rejects(app.database.putRecord("items", { ...camera, essential: true }), G.StaleGraphAction);
  await app.library.renameGroup("Devices", "Clothes");
  assert.equal((await collection(app, "items")).find((item) => item.id === camera.id).groupId, hat.groupId);
  assert.equal((await app.database.graph.snapshot()).records.find((row) => row.id === camera.groupId).deleted, true);
});

test("suggestion confirmation changes the link revision, and group undo protects subsequent edits", async () => {
  const app = freshApp(), trip = await journey(app);
  await app.packing.add(trip.id, { name: "Flurbo", quantity: 1, acquiredDuringTrip: false });
  const item = (await collection(app, "items"))[0], before = (await app.database.graph.snapshot()).links.find((link) => link.from === item.id);
  assert.equal(before.suggested, true);
  await app.library.confirmGroups([item.id]);
  const after = (await app.database.graph.snapshot()).links.find((link) => link.from === item.id);
  assert.equal(after.suggested, undefined); assert.equal(G.revisionRelation(after.revision, before.revision), "after");
  const receipt = await app.library.applyGroups([{ itemId: item.id, group: "Tools" }]);
  await app.library.restoreItems(receipt);
  assert.equal((await collection(app, "items"))[0].category, item.category);
  const second = await app.library.applyGroups([{ itemId: item.id, group: "Kitchen" }]);
  await app.library.setEssential(item.id, true);
  await assert.rejects(app.library.restoreItems(second), G.StaleGraphAction);
});

for (const store of ["records", "links", "events", "settings"]) test(`a mixed library/packing action rolls back ${store} failure, history and clock included`, async () => {
  const app = freshApp(), trip = await journey(app), before = await storedData(app), generation = app.database.generation;
  app.idb.fail({ store, operation: "put", name: "QuotaExceededError" });
  await assert.rejects(app.packing.add(trip.id, { name: "New camera", quantity: 1, acquiredDuringTrip: false }), { name: "QuotaExceededError" });
  assert.deepEqual(await storedData(app), before); assert.equal(app.database.generation, generation);
});

test("library deletion and a concurrent feature reference cannot leave an orphan", async () => {
  for (const deletionFirst of [true, false]) {
    const app = freshApp(), trip = await journey(app), person = await app.people.create({ name: "Meera" });
    const peer = new Data.AppDatabase();
    const save = () => peer.putRecord("encounters", { id: Application.Records.createId("encounter"), tripId: trip.id, personId: person.id, met: false, createdAt: Application.Records.now(), updatedAt: Application.Records.now() });
    const remove = () => app.database.deleteRecord("people", person.id);
    const results = await Promise.allSettled((deletionFirst ? [remove, save] : [save, remove]).map((run) => run()));
    assert.equal(results.filter((result) => result.status === "fulfilled").length, deletionFirst ? 1 : 2, "deleting a person after a moment unlinks the ordinary relationship");
    const encounters = await peer.getAll("encounters"), people = await peer.getAll("people");
    assert.ok(encounters.every((encounter) => people.some((person) => person.id === encounter.personId)));
    peer.close();
  }
});

test("currency and overall budget belong to the journey; changing home currency never relabels a sum", async () => {
  const app = freshApp(); await app.settings.setDefaultCurrency("EUR"); const trip = await journey(app);
  await app.settings.setDefaultCurrency("USD");
  assert.equal((await record(app, trip.id)).data.currency, "EUR");
  await app.money.saveSettings(trip.id, { currency: "EUR", budgetAmount: 123.45 });
  const budget = (await app.database.graph.view()).records.find((row) => row.kind === "budget");
  assert.equal(budget.owner, trip.id); assert.equal(G.amountToDecimal(budget.data.limit), "123.45");
  await app.money.saveSettings(trip.id, { currency: "EUR" });
  await app.money.createExpense(trip.id, { amount: 10 });
  const current = await record(app, trip.id);
  await edit(app, current, { ...current.data, currency: "USD" });
  assert.equal((await collection(app, "expenses"))[0].sum.currency, "EUR");
  assert.equal((await app.money.catalog(trip.id)).summary.actual, undefined);
});

test("money deletion and undo share one transaction while library categories survive", async () => {
  const app = freshApp(), trip = await journey(app), expense = await app.money.createExpense(trip.id, { amount: 10, categoryName: "Food" });
  const before = await storedData(app);
  app.idb.fail({ store: "records", operation: "put", name: "QuotaExceededError" });
  await assert.rejects(app.money.deleteExpense(expense.id), { name: "QuotaExceededError" });
  assert.deepEqual(await storedData(app), before);
  const removed = await app.money.deleteExpense(expense.id);
  assert.equal((await collection(app, "expenseCategories")).length, 1);
  const deleted = await storedData(app);
  app.idb.fail({ store: "records", operation: "put", name: "QuotaExceededError" });
  await assert.rejects(app.money.restoreExpense(removed), { name: "QuotaExceededError" });
  assert.deepEqual(await storedData(app), deleted);
  await app.money.restoreExpense(removed);
  assert.equal((await collection(app, "expenseCategories"))[0].id, expense.categoryId);
  assert.equal((await collection(app, "expenses"))[0].id, expense.id);
  assert.equal(G.revisionRelation((await collection(app, "expenses"))[0].revision, expense.revision), "after");
});

test("journey removal cascades owned graph data and features but retains shared library data", async () => {
  const app = freshApp(), trip = await journey(app);
  const shared = await app.documents.create({ title: "Passport", kind: "passport", reusable: true });
  const owned = await app.documents.create({ title: "Train", kind: "ticket", reusable: false, tripId: trip.id });
  await app.money.saveSettings(trip.id, { currency: "INR", budgetAmount: 400 });
  await app.packing.add(trip.id, { name: "Camera", quantity: 1, acquiredDuringTrip: false });
  const budgetId = (await app.database.graph.view()).records.find((row) => row.kind === "budget").id;
  await app.trips.delete(trip.id);
  const graph = await app.database.graph.snapshot();
  assert.equal(graph.records.find((row) => row.id === trip.id).deleted, true);
  assert.equal(graph.records.find((row) => row.id === owned.id).deleted, true);
  assert.equal(graph.records.find((row) => row.id === budgetId).deleted, true);
  assert.ok(G.isLive(graph.records.find((row) => row.id === shared.id)));
  assert.equal((await collection(app, "items")).length, 1);
  assert.deepEqual(await collection(app, "tripItems"), []);
  app.backup.parse(JSON.stringify(await app.backup.exportBackup()));
});

test("making a document reusable keeps its identity and a journey uses link", async () => {
  const app = freshApp(), trip = await journey(app);
  const doc = await app.documents.create({ title: "Permit", kind: "permit", reusable: false, tripId: trip.id });
  const before = await storedData(app);
  app.idb.fail({ store: "links", operation: "put", name: "QuotaExceededError" });
  await assert.rejects(app.documents.makeReusable(doc.id), { name: "QuotaExceededError" });
  assert.deepEqual(await storedData(app), before);
  const reusable = await app.documents.makeReusable(doc.id);
  assert.equal(reusable.id, doc.id); assert.equal(reusable.reusable, true); assert.equal(reusable.tripId, undefined);
  assert.ok((await app.database.graph.snapshot()).links.some((link) => !link.deleted && link.from === trip.id && link.role === "uses" && link.to === doc.id));
  await app.trips.delete(trip.id);
  assert.equal((await collection(app, "documents"))[0].id, doc.id);
});

test("an overall budget is unambiguous and always in its journey currency", async () => {
  const app = freshApp(), trip = await journey(app);
  await app.money.saveSettings(trip.id, { currency: "INR", budgetAmount: 100 });
  const before = await storedData(app);
  await assert.rejects(create(app, [draft("budget", { limit: G.amountFromDecimal("200", "INR") }, trip.id)]), /one overall budget|already covers/);
  const current = await record(app, trip.id);
  await assert.rejects(edit(app, current, { ...current.data, currency: "USD" }), /budget.*currency/);
  assert.deepEqual(await storedData(app), before);
});

test("documents named by a plan are created with that plan or not at all", async () => {
  const app = freshApp(), trip = await journey(app), before = await storedData(app);
  const input = { title: "Train", startsAtLocal: "2026-10-03T10:00", documents: "Ticket, Reservation" };
  await assert.rejects(app.itinerary.create(trip.id, { ...input, personIds: [G.uuid7()] }), /saved people/);
  assert.deepEqual(await storedData(app), before, "validation cannot leave documents behind");
  app.idb.fail({ store: "records", operation: "put", after: 1, name: "QuotaExceededError" });
  await assert.rejects(app.itinerary.create(trip.id, input), { name: "QuotaExceededError" });
  assert.deepEqual(await storedData(app), before, "storage failure rolls back documents and history too");
  const plan = await app.itinerary.create(trip.id, input);
  assert.equal(plan.documentIds.length, 2);
  assert.ok((await collection(app, "documents")).every((document) => document.tripId === trip.id && plan.documentIds.includes(document.id)));
});

test("library reads reject corrupt membership slots and retry after repair", async () => {
  const app = freshApp(), item = await app.library.create({ name: "Camera", category: "Devices" });
  const db = await app.database.open(), link = (await app.database.graph.snapshot()).links.find((link) => link.from === item.id);
  await Data.snapshotTransaction(db, ["links"], "readwrite", (_rows, transaction) => {
    transaction.objectStore("links").delete(link.key);
    transaction.objectStore("links").put({ ...link, key: JSON.stringify([link.from, link.role, link.to]) });
  });
  const reader = new Data.GraphRepository(app.database);
  await assert.rejects(reader.collection("items"), /invalid slot/);
  await Data.snapshotTransaction(db, ["links"], "readwrite", (_rows, transaction) => {
    transaction.objectStore("links").clear(); transaction.objectStore("links").put(link);
  });
  assert.equal((await reader.collection("items"))[0].groupId, item.groupId);
});

test("a projected collection cannot delete another kind or the journey behind money settings", async () => {
  const app = freshApp(), trip = await journey(app), item = await app.library.create({ name: "Camera", category: "Devices" });
  const before = await storedData(app);
  await assert.rejects(app.database.deleteRecord("people", item.id), /does not belong/);
  await assert.rejects(app.database.deleteRecord("tripMoneySettings", trip.id), /cannot be deleted independently/);
  assert.deepEqual(await storedData(app), before);
});

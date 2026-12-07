import assert from "node:assert/strict";
import test from "node:test";
import { freshApp, runtime, storedData } from "./support/app.mjs";
const { Graph: G, Application: A } = runtime;
const setup = async () => { const app = freshApp(); const trip = await app.trips.create({ name: "Memories", kind: "short", timeZone: "Asia/Kolkata" }); return { app, trip }; };
const record = async (app, id) => (await app.database.graph.related(id)).record;
const at = (text, zone = "UTC") => G.recordedInstant({ milliseconds: Date.parse(text), zone });
const writing = (first, last = first, position) => ({ first: at(first), last: at(last), ...(position ? { position } : {}) });
const evidence = (extra = {}) => G.readingEvidence({ utterance: "  museum  2 tomorrow\n", engine: "lattice", engineVersion: "test-1", modelVersion: "test-model-1", semanticsVersion: "capture-v1/graph-v1", observedAt: at("2026-10-19T10:00:00Z"), context: { screen: "journey" }, selected: { kind: "event", when: "2026-10-20T14:00" }, candidates: [{ reading: { kind: "event" }, score: 1, probability: 0.6 }, { reading: { kind: "expense" }, score: 2, probability: 0.4 }], spans: [{ start: 2, end: 8, field: "name" }], offered: [], picked: [], uncertainty: { scope: "kind-only", entropy: 0.9709505944546686, margin: 0.2 }, sampling: "all-committed-v1", action: "kept", ...extra });

test("notes, visits, inbox and corrections have no physical feature stores", async () => {
    const { app, trip } = await setup();
    const note = await app.remember.createJournalEntry(trip.id, { type: "journal", content: "Evening" });
    const visit = await app.remember.createPlaceVisit(trip.id, { name: "Temple" });
    const inbox = await app.inbox.capture("Later");
    assert.equal((await record(app, note.id)).kind, "note"); assert.equal((await record(app, visit.id)).kind, "moment"); assert.equal((await record(app, inbox.id)).inbox, true);
    const db = await app.database.open(); assert.deepEqual([...db.objectStoreNames].sort(), ["appMeta", "events", "links", "records", "settings"]);
    const backup = await app.backup.exportBackup(); assert.deepEqual(backup.data, {}); assert.equal(backup.formatVersion, 9);
    assert.ok(!JSON.stringify(backup).includes("_waiting"));
});

test("long notes preserve coalesced observations by exact day, observer zone and geotag", async () => {
    const { app, trip } = await setup(), position = { latitude: 12, longitude: 76, accuracy: 10 };
    let saved = await app.remember.saveNote({ owner: trip.id, text: "a".repeat(12_000), writing: writing("2026-10-17T08:00:00Z", "2026-10-17T08:00:00Z", position) });
    const id = saved.record.id;
    saved = await app.remember.saveNote({ id, revision: saved.record.revision, text: "Second", writing: writing("2026-10-17T13:00:00Z", "2026-10-17T13:00:00Z", position) });
    assert.equal(saved.record.owner, trip.id); assert.equal(saved.record.data.sessions.length, 1);
    assert.equal(saved.record.data.sessions[0].first.milliseconds, Date.parse("2026-10-17T08:00:00Z")); assert.equal(saved.record.data.sessions[0].last.milliseconds, Date.parse("2026-10-17T13:00:00Z"));
    saved = await app.remember.saveNote({ id, revision: saved.record.revision, text: "Third", writing: writing("2026-10-17T14:00:00Z", "2026-10-17T14:00:00Z", { ...position, accuracy: 11 }) });
    assert.equal(saved.record.data.sessions.length, 2, "accuracy is part of the exact observation");
    const before = saved.record;
    saved = await app.remember.saveNote({ id, revision: before.revision, text: "Third", pinned: true });
    assert.deepEqual(saved.record.data.sessions, before.data.sessions, "pinning does not invent a writing observation");
    assert.equal((await app.database.graph.byKind("place")).length, 0, "coordinates never invent named places");
    await assert.rejects(app.remember.saveNote({ id, revision: before.revision, text: "Stale" }), G.StaleGraphAction);
    assert.equal((await app.database.getAll("journalEntries"))[0].sessions.length, 2);
});

test("writing coalescing is associative, commutative and idempotent without inferring continuity", () => {
    const a = writing("2026-10-17T08:00:00Z"), b = writing("2026-10-17T18:00:00Z"), c = writing("2026-10-18T08:00:00Z");
    const all = G.writingSessions([a, b, c]);
    assert.deepEqual(G.writingSessions([c, b, a, a]), all);
    assert.deepEqual(G.writingSessions([...G.writingSessions([a, b]), c]), all);
    assert.deepEqual(G.writingSessions([...all, ...all]), all);
    assert.equal(all.length, 2);
});

test("one moment is both a visit and a multi-person meeting; losing all links preserves the moment", async () => {
    const { app, trip } = await setup(); const a = await app.people.create({ name: "Ravi" }), b = await app.people.create({ name: "Meera" });
    const visit = await app.remember.createPlaceVisit(trip.id, { name: "Cafe", context: "Evening" });
    let row = await record(app, visit.id);
    const place = (await app.database.graph.related(row.id)).outgoing[0].to;
    await app.remember.saveMoment({ ...row.data, quantity: 2, position: { latitude: 12, longitude: 76, accuracy: 5 } }, { id: row.id, revision: row.revision, owner: trip.id, links: { with: [a.id, b.id] } });
    let catalog = await app.remember.catalog(trip.id);
    assert.equal(catalog.places[0].visit.id, visit.id); assert.equal((await app.database.getAll("encounters")).length, 2);
    const meeting = (await app.database.getAll("encounters"))[0];
    await app.remember.updateEncounter(meeting.id, { personId: meeting.personId, context: "Dinner", place: "Cafe", followUpNote: "Send the photo", revision: meeting.revision });
    row = await record(app, visit.id); assert.equal(row.data.quantity, 2); assert.equal(row.data.position.accuracy, 5);
    const follow = (await app.database.graph.related(row.id)).incoming.find((link) => link.role === "from"); assert.ok(follow);
    const next = await app.remember.saveMoment(row.data, { id: row.id, revision: row.revision, owner: trip.id, links: { at: [], with: [] } });
    assert.equal(next.record.id, visit.id); assert.equal((await app.database.getAll("placeVisits")).length, 0); assert.equal((await app.database.getAll("encounters")).length, 0);
    assert.ok(await record(app, place)); assert.ok(await record(app, row.id));
    await app.remember.undo(next.eventId); assert.equal((await app.database.getAll("encounters")).length, 2);
});

test("Everyday memories do not enter the inbox merely because they have no journey", async () => {
    const app = freshApp(); const note = await app.remember.saveNote({ text: "Home" }); const moment = await app.remember.saveMoment({});
    assert.equal(note.record.owner, undefined); assert.deepEqual(moment.record.data, {}); assert.equal((await app.inbox.catalog()).items.length, 0);
    await app.inbox.mark(moment.record.id, true, moment.record.revision); assert.equal((await app.inbox.catalog()).items[0].id, moment.record.id);
    await app.inbox.organize(moment.record.id, { destination: "keep" }); assert.equal((await record(app, moment.record.id)).inbox, false);
});

test("inbox sorting is one identity-preserving action and checked undo restores words, mark and links", async () => {
    const { app, trip } = await setup(), note = await app.inbox.capture("Call Ravi"), before = await record(app, note.id);
    const event = await app.inbox.organize(note.id, { destination: "task", tripId: trip.id, content: "Call Meera", revision: note.revision });
    const after = await record(app, note.id); assert.equal(after.kind, "intent"); assert.equal(after.data.name, "Call Meera"); assert.equal(after.owner, trip.id); assert.equal(after.inbox, false);
    assert.deepEqual(after.createdAt, before.createdAt); assert.deepEqual(after.provenance, before.provenance);
    await app.inbox.undo(event); const restored = await record(app, note.id);
    assert.equal(restored.kind, "note"); assert.equal(restored.data.text, "Call Ravi"); assert.equal(restored.inbox, true);
    const sorted = await app.inbox.organize(note.id, { destination: "task" });
    const current = await record(app, note.id); await app.intents.save({ id: current.id, revision: current.revision, data: { ...current.data, name: "Edited later" } });
    await assert.rejects(app.inbox.undo(sorted), G.StaleGraphAction);
});

test("inbox retyping previews incoming and outgoing link loss and detects a changed review", async () => {
    const { app, trip } = await setup(), person = await app.people.create({ name: "Ravi" });
    const memory = await app.remember.saveMoment({}, { owner: trip.id, links: { with: [person.id] } });
    await app.inbox.mark(person.id, true, (await record(app, person.id)).revision);
    const input = { destination: "note", content: "A note about Ravi" }, preview = await app.inbox.preview(person.id, input);
    assert.equal(preview.removals.length, 1); assert.match(preview.removals[0].label, /with/);
    const before = await storedData(app); await assert.rejects(app.inbox.organize(person.id, input), /Review/); assert.deepEqual(await storedData(app), before);
    const row = await record(app, memory.record.id); await app.remember.saveMoment({ name: "Edited meeting" }, { id: row.id, revision: row.revision, owner: trip.id });
    await assert.rejects(app.inbox.organize(person.id, { ...input, acceptedRemovals: preview.removals.map((row) => row.key) }), /Review/);
    const reviewed = await app.inbox.preview(person.id, input), event = await app.inbox.organize(person.id, { ...input, acceptedRemovals: reviewed.removals.map((row) => row.key) });
    assert.equal((await record(app, person.id)).kind, "note"); assert.equal((await app.database.graph.related(memory.record.id)).outgoing.length, 0);
    await app.inbox.undo(event); assert.equal((await app.database.graph.related(memory.record.id)).outgoing[0].to, person.id);
});

test("inbox retyping cannot orphan ownership or intrinsic carried references", async () => {
    const { app, trip } = await setup(); const packed = await app.packing.add(trip.id, { name: "Camera", quantity: 1, acquiredDuringTrip: false });
    const thing = (await app.database.graph.byKind("thing"))[0]; await app.inbox.mark(thing.id, true, thing.revision);
    assert.ok((await app.inbox.preview(thing.id, { destination: "note" })).blocked.length); await assert.rejects(app.inbox.organize(thing.id, { destination: "note" }), /dependent carried/);
    const journey = await record(app, trip.id); await app.inbox.mark(trip.id, true, journey.revision);
    assert.ok((await app.inbox.preview(trip.id, { destination: "note" })).blocked.length); void packed;
});

for (const store of ["records", "links", "events", "settings"]) test(`inbox sorting rolls back identity, auxiliary records and history on ${store} failure`, async () => {
    const { app, trip } = await setup(), note = await app.inbox.capture("Cafe"); const before = await storedData(app);
    app.idb.fail({ operation: "put", store, name: "QuotaExceededError" });
    await assert.rejects(app.inbox.organize(note.id, { destination: "place", tripId: trip.id }), { name: "QuotaExceededError" }); assert.deepEqual(await storedData(app), before);
});

test("learning is opt-in at commit; accepted interpretations never become correction labels", async () => {
    const app = freshApp(); assert.equal(await app.corrections.observe(evidence()), undefined);
    await app.database.graph.setSetting("learning", "on"); const id = await app.corrections.observe(evidence()); assert.ok(id);
    assert.equal((await app.corrections.list()).length, 0);
    await app.database.graph.setSetting("learning", "off"); assert.equal(await app.corrections.observe(evidence()), undefined);
    const event = (await app.corrections.observations())[0]; assert.equal(event.evidence.utterance, "  museum  2 tomorrow\n"); assert.ok(Object.isFrozen(event.evidence.selected));
    await assert.rejects(app.database.graph.undo(id), /no longer available/);
});

test("reading evidence survives record edits and exports but never automatic recovery or forgetting", async () => {
    const { app, trip } = await setup(); await app.database.graph.setSetting("learning", "on");
    const note = await app.remember.createJournalEntry(trip.id, { type: "note", content: "Museum" });
    const id = await app.corrections.observe(evidence({ action: "changed-kind", selected: { kind: "expense", amount: 2 }, previous: { kind: "event" }, offered: [note.id], picked: [note.id] }));
    const before = await app.corrections.observations(); await app.remember.updateJournalEntry(note.id, { type: "note", content: "A different evening", revision: note.revision });
    assert.deepEqual(await app.corrections.observations(), before);
    const exported = await app.backup.exportBackup(); assert.ok(exported.graph.events.some((row) => row.id === id)); assert.equal(app.backup.parse(JSON.stringify(exported)).graph.events.find((row) => row.id === id).evidence.utterance, evidence().utterance);
    await app.safety.capture(); const checkpoints = await app.safety.list(); assert.ok(checkpoints.length);
    await app.corrections.forget(); assert.equal((await app.corrections.observations()).length, 0);
    assert.ok(!(await app.database.graph.snapshot()).events.some((row) => "evidence" in row));
    await app.safety.restore(checkpoints[0].id); assert.equal((await app.corrections.observations()).length, 0);
    assert.equal(await app.corrections.feedback(id, "undo"), undefined, "delayed feedback cannot resurrect forgotten words");
});

test("observation failure rolls back evidence and clock; a forgotten reading also loses its feedback", async () => {
    const app = freshApp(); await app.database.graph.setSetting("learning", "on"); const before = await storedData(app);
    app.idb.fail({ operation: "put", store: "settings", name: "QuotaExceededError" }); await assert.rejects(app.corrections.observe(evidence()), { name: "QuotaExceededError" }); assert.deepEqual(await storedData(app), before);
    const correction = await app.corrections.record({ text: "museum 2", kind: "expense", guessed: "event" }); await app.corrections.feedback(correction.id, "undo"); assert.equal((await app.corrections.observations()).length, 2);
    await app.corrections.remove(correction.id); assert.equal((await app.corrections.observations()).length, 0);
});

test("evidence validates raw offsets, bounded plain JSON and honest unavailable uncertainty", () => {
    const valid = evidence(); assert.throws(() => G.readingEvidence({ ...valid, spans: [{ start: 0, end: 1000, field: "name" }] }));
    assert.throws(() => G.readingEvidence({ ...valid, uncertainty: { scope: "unavailable", entropy: 0 } }));
    assert.throws(() => G.readingEvidence({ ...valid, selected: { get kind() { throw Error("accessor invoked"); } } }), /data fields/);
    assert.throws(() => G.readingEvidence({ ...valid, candidates: [{ reading: {}, probability: 1.1 }] }));
    assert.throws(() => G.readingEvidence({ ...valid, utterance: "a".repeat(10001) }));
});

test("reader evidence retains parsed candidate meanings and original word spans without claiming semantic calibration", () => {
    const context = { now: Temporal.Instant.from("2026-10-19T08:00:00Z"), timeZone: "Asia/Kolkata" };
    const intent = A.latticeEngine.read("museum 2 tomorrow", context).intent;
    const observed = A.captureEvidence("museum 2 tomorrow", "lattice", context, intent, { screen: "journey", action: "kept" });
    assert.equal(observed.uncertainty.scope, "kind-only"); assert.ok(observed.candidates.some((row) => row.reading.kind === "event" && row.reading.when)); assert.ok(observed.spans.length);
    assert.equal(A.captureEvidence("note: sunset", "rules", context, { kind: "note", text: "sunset" }, { screen: "home", action: "kept" }).uncertainty.scope, "unavailable");
});

test("one long note appears on every observed day and in the memory sky, under one identity", async () => {
    const { app, trip } = await setup();
    let note = await app.remember.saveNote({ owner: trip.id, text: "First", writing: writing("2026-10-17T08:00:00Z") });
    note = await app.remember.saveNote({ id: note.record.id, revision: note.record.revision, text: "First and second", writing: writing("2026-10-18T08:00:00Z") });
    const projected = (await app.database.getAll("journalEntries"))[0], days = A.writingDays(projected, "Asia/Kolkata");
    assert.deepEqual(days.map((row) => row.day), ["2026-10-17", "2026-10-18"]);
    const memories = A.selectMemories([projected], { startDate: "2026-10-17", endDate: "2026-10-19" }, "Asia/Kolkata");
    assert.deepEqual(memories.map((row) => row.zone), ["UTC", "UTC"]); assert.equal(memories.length, 2); assert.deepEqual(memories.map((row) => row.id), [note.record.id, note.record.id]); assert.equal(memories[1].into - memories[0].into, 1);
});

test("the ordinary journal service consumes a writing observation and keeps the editor's revision", async () => {
    const { app, trip } = await setup();
    const position = { latitude: 12, longitude: 76, accuracy: 20 };
    app.remember.observeWritingWith(() => writing("2026-10-17T08:00:00Z", "2026-10-17T08:00:00Z", position));
    const note = await app.remember.createJournalEntry(trip.id, { type: "journal", content: "First" });
    assert.deepEqual(note.sessions[0].position, position);
    app.remember.observeWritingWith(() => writing("2026-10-18T08:00:00Z"));
    const next = await app.remember.updateJournalEntry(note.id, { type: "journal", content: "Second", revision: note.revision });
    assert.equal(next.sessions.length, 2); assert.equal(next.sessions[1].position, undefined);
    await assert.rejects(app.remember.updateJournalEntry(note.id, { type: "journal", content: "Stale", revision: note.revision }), G.StaleGraphAction);
});

test("inbox sorting records explicit interpretation atomically, and undo records feedback without changing it", async () => {
    const { app, trip } = await setup(); await app.database.graph.setSetting("learning", "on");
    const note = await app.inbox.capture("Museum"); const before = await storedData(app);
    app.idb.fail({ operation: "put", store: "events", after: 1, name: "QuotaExceededError" });
    await assert.rejects(app.inbox.organize(note.id, { destination: "task", tripId: trip.id }), { name: "QuotaExceededError" }); assert.deepEqual(await storedData(app), before);
    const event = await app.inbox.organize(note.id, { destination: "task", tripId: trip.id });
    const observed = (await app.corrections.observations())[0]; assert.equal(observed.evidence.selected.kind, "intent"); assert.equal(observed.evidence.context.changeEvent, event);
    await app.inbox.undo(event);
    const after = await app.corrections.observations(); assert.equal(after.length, 2); assert.deepEqual(after.find((row) => row.id === observed.id), observed); assert.equal(after.find((row) => row.id !== observed.id).evidence.action, "undo");
});

test("marking an already owned record for review does not erase it from its other views", async () => {
    const { app, trip } = await setup(), task = await app.tasks.create(trip.id, { title: "Walk" });
    const row = await record(app, task.id); await app.inbox.mark(row.id, true, row.revision);
    assert.equal((await app.database.getAll("workItems"))[0].id, row.id); assert.equal((await app.inbox.catalog()).items[0].id, row.id);
});

test("forgetting, consent changes and restores invalidate delayed learning writes", async () => {
    const app = freshApp(); await app.database.graph.setSetting("learning", "on");
    let notices = 0; const unsubscribe = app.corrections.onChange(() => notices++);
    let prepared = await app.corrections.prepare(evidence()); await app.corrections.forget();
    assert.equal(notices, 1, "Erasure invalidates derived learning even when no observation was committed."); unsubscribe();
    assert.equal(await app.corrections.commit(prepared), undefined);
    prepared = await app.corrections.prepare(evidence()); await app.database.graph.setSetting("learning", "off"); await app.database.graph.setSetting("learning", "on");
    assert.equal(await app.corrections.commit(prepared), undefined);
    prepared = await app.corrections.prepare(evidence()); const backup = await app.backup.exportBackup(); await app.backup.restoreBackup(JSON.stringify(backup));
    assert.equal(await app.corrections.commit(prepared), undefined); assert.equal((await app.corrections.observations()).length, 0);
});


test("final reflection editors reject stale saves and concurrent creation keeps one identity", async () => {
    const { app, trip } = await setup();
    const results = await Promise.allSettled([app.remember.saveFinalReflection(trip.id, "First", null), app.remember.saveFinalReflection(trip.id, "Second", null)]);
    assert.equal(results.filter((row) => row.status === "fulfilled").length, 1);
    const before = (await app.remember.catalog(trip.id)).finalReflection;
    const after = await app.remember.saveFinalReflection(trip.id, "Later", before);
    assert.equal(after.id, before.id);
    await assert.rejects(app.remember.saveFinalReflection(trip.id, "Stale", before));
    assert.equal((await app.remember.catalog(trip.id)).finalReflection.content, "Later");
});


test("backup feedback must reference retained observations without cycles", async () => {
    const app = freshApp(); await app.database.graph.setSetting("learning", "on");
    const source = await app.corrections.observe(evidence()); await app.corrections.feedback(source, "undo");
    const backup = await app.backup.exportBackup(), before = await storedData(app);
    const observations = backup.graph.events.filter((row) => row.type === "observation");
    const feedback = observations.find((row) => row.evidence.observation === source);
    const absent = structuredClone(backup); absent.graph.events = absent.graph.events.filter((row) => row.id !== source);
    await assert.rejects(app.backup.restoreBackup(JSON.stringify(absent)), /retained source observation/);
    const cycle = structuredClone(backup); cycle.graph.events.find((row) => row.id === source).evidence.observation = feedback.id;
    await assert.rejects(app.backup.restoreBackup(JSON.stringify(cycle)), /cycle/);
    assert.deepEqual(await storedData(app), before);
});


test("meeting and visit views share one fresh transaction after their moment changes", async () => {
    const { app, trip } = await setup(), person = await app.people.create({ name: "Ravi" }), place = { id: G.uuid7() };
    await app.database.graph.commit({ expect: [{ id: place.id, revision: null }], put: [{ id: place.id, kind: "place", inbox: false, data: { name: "Temple", aliases: [] } }] });
    const saved = await app.remember.saveMoment({ name: "Meeting" }, { owner: trip.id, links: { with: [person.id], at: [place.id] } });
    const database = await app.database.open(), transactions = [], transact = database.transaction.bind(database);
    database.transaction = (names, mode) => { transactions.push({ names, mode }); return transact(names, mode); };
    const read = () => Promise.all([app.database.graph.collection("encounters"), app.database.graph.collection("placeVisits")]);
    let [meetings, visits] = await read();
    assert.deepEqual(transactions, [{ names: ["records", "links"], mode: "readonly" }]);
    assert.equal(meetings[0].id, saved.record.id); assert.equal(visits[0].id, saved.record.id);
    const again = await read(); assert.strictEqual(again[0], meetings); assert.strictEqual(again[1], visits); assert.equal(transactions.length, 1);
    await app.remember.saveMoment({ name: "Edited" }, { id: saved.record.id, revision: saved.record.revision });
    transactions.length = 0; [meetings, visits] = await read();
    assert.equal(transactions.length, 1); assert.equal(meetings[0].context, "Edited"); assert.equal(visits[0].context, "Edited");
});

import assert from "node:assert/strict";
import test from "node:test";
import { freshApp, runtime, storedData, say } from "./support/app.mjs";
const { Graph: G, Application: A } = runtime;
const now = Temporal.Instant.from("2026-10-21T09:00:00Z");
const setup = async () => { const app = freshApp(); const trip = await app.trips.create({ name: "Hampi", kind: "short", timeZone: "Asia/Kolkata" }); return { app, trip }; };
const live = (snapshot) => snapshot.records.filter(G.isLive);
const evidence = (text, selected) => G.readingEvidence({ utterance: text, engine: "lattice", engineVersion: "test-9", modelVersion: "test-9", semanticsVersion: "capture-v2/graph-v1", observedAt: { milliseconds: now.epochMilliseconds, zone: "Asia/Kolkata" }, context: { screen: "journey", displayed: selected }, selected, candidates: [{ reading: selected }], spans: [], offered: [], picked: [], uncertainty: { scope: "unavailable" }, sampling: "all-committed-v1", action: "kept" });
const create = async (app, kind, data, extra = {}) => { const id = G.uuid7(); await app.database.graph.commit({ expect: [{ id, revision: null }], put: [{ id, kind, data, inbox: false, ...extra }] }); return id; };

test("one captured meeting commits people, place, one shared moment and evidence in one undoable event", async () => {
    const { app, trip } = await setup(); await app.database.graph.setSetting("learning", "on");
    const before = await app.database.graph.snapshot(), intent = { kind: "person", text: "Ravi and Meera", names: ["Ravi", "Meera"], place: "Cafe" };
    const prepared = await app.corrections.prepare(evidence("met Ravi and Meera at Cafe", intent));
    await app.capture.save(intent, trip.id, prepared.evidence.utterance, now, { prepared });
    const after = await app.database.graph.snapshot(), changes = after.events.filter(G.isChange).slice(before.events.filter(G.isChange).length);
    assert.equal(changes.length, 1); assert.equal(live(after).filter((row) => row.kind === "moment").length, 1);
    assert.equal((await app.database.getAll("encounters")).length, 2);
    const observation = after.events.find((row) => !G.isChange(row));
    assert.equal(observation.evidence.context.changeEvent, changes[0].id);
    assert.ok(observation.evidence.context.execution.records.every((row) => row.operation === "remove" || row.values.length));
    assert.equal(changes[0].actor.source, "reader");
    assert.ok(changes[0].records.filter((row) => G.isLive(row.after)).every((row) => row.after.provenance.source === "reader"));
    assert.ok(changes[0].links.every((row) => row.after.provenance.source === "reader"));
    await app.database.graph.undo(changes[0].id);
    assert.deepEqual(live(await app.database.graph.snapshot()).map((row) => row.id), live(before).map((row) => row.id));
    assert.equal((await app.corrections.observations()).at(-1).evidence.action, "undo");
});
for (const store of ["records", "links", "events", "settings"]) test(`a capture rolls back every fact, observation and clock on ${store} failure`, async () => {
    const { app, trip } = await setup(); await app.database.graph.setSetting("learning", "on");
    const intent = { kind: "person", text: "Ravi", names: ["Ravi"], expected: true, place: "Cafe" };
    const prepared = await app.corrections.prepare(evidence("meet Ravi at Cafe", intent));
    const before = await storedData(app); app.idb.fail({ operation: "put", store, name: "QuotaExceededError" });
    await assert.rejects(app.capture.save(intent, trip.id, "meet Ravi at Cafe", now, { prepared }), { name: "QuotaExceededError" });
    assert.deepEqual(await storedData(app), before);
});
test("invalid second item cannot leave the first behind", async () => {
    const app = freshApp(), before = await storedData(app);
    await assert.rejects(app.capture.save({ kind: "thing", text: "things", items: [{ name: "Charger" }, { name: "x".repeat(1000) }] }, undefined, "things"));
    assert.deepEqual(await storedData(app), before);
});
test("capture persists named references and event locations as graph links", async () => {
    const { app, trip } = await setup(), person = await app.people.create({ name: "Ravi" });
    await app.capture.save({ kind: "task", text: "Call Ravi", links: [{ kind: "person", id: person.id, name: "Ravi" }] }, trip.id, "Call Ravi", now);
    await say(app, trip.id, "dinner at Mango Tree 8pm tomorrow", now);
    const snapshot = await app.database.graph.snapshot(), task = live(snapshot).find((row) => row.kind === "intent" && row.data.name === "Call Ravi");
    assert.ok(snapshot.links.some((row) => !row.deleted && row.from === task.id && row.role === "with" && row.to === person.id));
    const place = live(snapshot).find((row) => row.kind === "place" && row.data.name === "Mango Tree"); assert.ok(place);
    assert.ok(snapshot.links.some((row) => !row.deleted && row.role === "at" && row.to === place.id));
});
test("aliases resolve to existing identities; exact collisions fail without writes", async () => {
    const { app, trip } = await setup(), person = await app.people.create({ name: "Ravi" });
    let row = await app.identities.get(person.id); await app.identities.aliases(row.id, ["Ravi bhaiya", "RAVI BHAIYA"], row.revision);
    await say(app, trip.id, "met Ravi bhaiya", now);
    assert.equal((await app.people.catalog()).length, 1);
    const index = A.indexRecords([{ id: person.id, kind: "person", name: "Ravi", aliases: ["Ravi bhaiya", "RV"] }]);
    assert.equal(index.find(["Ravi", "bhaiya"]).length, 1); assert.equal(index.find(["RV"])[0].record.id, person.id);
    const other = await app.people.create({ name: "Other Ravi" }); row = await app.identities.get(other.id); await app.identities.aliases(row.id, ["Ravi bhaiya"], row.revision);
    const before = await storedData(app); await assert.rejects(say(app, trip.id, "met Ravi bhaiya", now), /More than one/); assert.deepEqual(await storedData(app), before);
});
test("forgotten prepared evidence cannot return with a later successful capture", async () => {
    const { app, trip } = await setup(); await app.database.graph.setSetting("learning", "on");
    const intent = { kind: "note", text: "Evening" }, prepared = await app.corrections.prepare(evidence("Evening", intent));
    await app.corrections.forget(); await app.capture.save(intent, trip.id, "Evening", now, { prepared });
    assert.equal((await app.database.graph.byKind("note")).length, 1); assert.deepEqual(await app.corrections.observations(), []);
});
test("merge conserves aliases, contacts and incoming links, redirects chains, and undo restores both identities", async () => {
    const { app, trip } = await setup(), a = await app.people.create({ name: "Ravi", phone: "111" }), b = await app.people.create({ name: "Ravi bhaiya", phone: "222" }), c = await app.people.create({ name: "R" });
    const memory = await app.remember.saveMoment({}, { owner: trip.id, links: { with: [a.id, b.id] } });
    await app.database.graph.setSetting("learning", "on");
    const first = await app.identities.merge(await app.identities.preview(b.id, a.id));
    const row = await app.identities.get(b.id); assert.equal(row.id, a.id); assert.deepEqual(row.data.aliases, ["Ravi bhaiya"]); assert.equal(row.data.contacts.length, 2);
    assert.equal((await app.database.graph.related(memory.record.id)).outgoing.filter((link) => link.role === "with").length, 1);
    const second = await app.identities.merge(await app.identities.preview(a.id, c.id)); assert.equal((await app.identities.get(b.id)).id, c.id);
    const backup = await app.backup.exportBackup(); assert.ok(backup.graph.records.some((row) => row.id === b.id && row.mergedInto === a.id));
    await app.identities.undo(second); assert.equal((await app.identities.get(b.id)).id, a.id);
    // Undoing a later merge advances revisions, so the earlier undo cannot overwrite it.
    await assert.rejects(app.identities.undo(first), G.StaleGraphAction);
    assert.equal((await app.corrections.observations()).filter((row) => row.evidence.action === "merge").length, 2);
});
test("a merge's singular link keeps the survivor's place and checked undo restores the duplicate", async () => {
    const { app } = await setup(), a = await app.people.create({ name: "Ravi" }), b = await app.people.create({ name: "R" });
    const pa = await create(app, "place", { name: "A", aliases: [] }), pb = await create(app, "place", { name: "B", aliases: [] });
    for (const [id, to] of [[a.id, pa], [b.id, pb]]) { const row = await app.identities.get(id); await app.database.graph.commit({ expect: [{ id, revision: row.revision }], putLinks: [{ from: id, role: "at", to }] }); }
    const review = await app.identities.preview(b.id, a.id); assert.equal(review.conflicts.length, 1);
    const event = await app.identities.merge(review); assert.equal((await app.database.graph.related(a.id)).outgoing[0].to, pa);
    await app.identities.undo(event); assert.equal((await app.identities.get(b.id)).id, b.id); assert.equal((await app.database.graph.related(b.id)).outgoing[0].to, pb);
});
test("merging Things reconciles duplicate carried occurrences without dropping bag contents or other journeys", async () => {
    const { app, trip } = await setup(); const a = await app.library.create({ name: "Backpack" }), b = await app.library.create({ name: "Rucksack" });
    await app.packing.addItems(trip.id, [a.id, b.id]);
    const carried = await app.database.graph.byKind("carried"), duplicate = carried.find((row) => row.data.thing === b.id), survivor = carried.find((row) => row.data.thing === a.id);
    const note = await app.remember.saveNote({ owner: trip.id, text: "Bag", links: { mentions: [duplicate.id] } });
    const event = await app.identities.merge(await app.identities.preview(b.id, a.id));
    assert.equal((await app.database.graph.byKind("carried")).length, 1); assert.equal((await app.identities.get(duplicate.id)).id, survivor.id);
    assert.equal((await app.database.graph.related(note.record.id)).outgoing[0].to, survivor.id);
    await app.identities.undo(event); assert.equal((await app.database.graph.byKind("carried")).length, 2);
});
test("merge review rejects a new incoming link rather than discarding unreviewed data", async () => {
    const { app } = await setup(), a = await app.people.create({ name: "A" }), b = await app.people.create({ name: "B" });
    const review = await app.identities.preview(b.id, a.id); await app.remember.saveNote({ text: "B", links: { mentions: [b.id] } });
    const before = await storedData(app); await assert.rejects(app.identities.merge(review), /Review the merge again/); assert.deepEqual(await storedData(app), before);
});
test("redirect cycles and dangling targets are rejected by backup graph validation", async () => {
    const { app } = await setup(), a = await app.people.create({ name: "A" }), b = await app.people.create({ name: "B" });
    await app.identities.merge(await app.identities.preview(b.id, a.id)); const snapshot = await app.database.graph.snapshot();
    assert.throws(() => G.graphSnapshot({ ...snapshot, records: snapshot.records.map((row) => row.id === b.id ? { ...row, mergedInto: row.id } : row) }), /cycle/);
    assert.throws(() => G.graphSnapshot({ ...snapshot, records: snapshot.records.filter((row) => row.id !== a.id) }), /target identity/);
});

test("a future link addressed to a merged identity follows its redirect", async () => {
    const { app } = await setup(), a = await app.people.create({ name: "A" }), b = await app.people.create({ name: "B" });
    await app.identities.merge(await app.identities.preview(b.id, a.id));
    const note = await app.remember.saveNote({ text: "B", links: { mentions: [b.id] } });
    assert.equal((await app.database.graph.related(note.record.id)).outgoing[0].to, a.id);
    const backup = await app.backup.exportBackup(); await app.backup.restoreBackup(JSON.stringify(backup));
    assert.equal((await app.identities.get(b.id)).id, a.id);
});
test("an act preview cannot overwrite a later edit and whole-action Undo is checked", async () => {
    const { app, trip } = await setup(); await say(app, trip.id, "charger", now);
    const [candidate] = await app.acts.candidates({ verb: "quantity", target: "charger", amount: 3 }, trip.id, now);
    assert.ok(candidate.revisions.length);
    await app.packing.updateTripItem(candidate.id, { quantity: 2, state: "need", acquiredDuringTrip: false }); const before = await storedData(app);
    await assert.rejects(app.acts.apply(candidate, trip.id, now), G.StaleGraphAction); assert.deepEqual(await storedData(app), before);
    const [fresh] = await app.acts.candidates({ verb: "quantity", target: "charger", amount: 3 }, trip.id, now);
    const outcome = await app.acts.apply(fresh, trip.id, now); await app.packing.updateTripItem(fresh.id, { quantity: 4, state: "need", acquiredDuringTrip: false });
    await assert.rejects(outcome.undo(), G.StaleGraphAction);
});
test("ambiguous linked names expose choices and persist only the selected identity", async () => {
    const { app, trip } = await setup(), a = await app.people.create({ name: "Ravi" }), b = await app.people.create({ name: "Ravi Kumar" });
    const choices = [{ kind: "person", id: a.id, name: "Ravi" }, { kind: "person", id: b.id, name: "Ravi Kumar" }];
    const intent = { kind: "task", text: "Call Ravi", links: [{ ...choices[0], choices, start: 5, end: 9 }] }, before = await storedData(app);
    await assert.rejects(app.capture.save(intent, trip.id, "Call Ravi", now), (error) => error.choices?.length === 2);
    assert.deepEqual(await storedData(app), before);
    await app.capture.save({ ...intent, links: [{ ...choices[1], start: 5, end: 9 }] }, trip.id, "Call Ravi", now);
    const [row] = await app.database.graph.byKind("intent"); assert.equal((await app.database.graph.related(row.id)).outgoing[0].to, b.id);
});
for (const store of ["records", "links", "events", "settings"]) test(`merge failure at ${store} leaves identities, links, observations and clock unchanged`, async () => {
    const { app } = await setup(), a = await app.people.create({ name: "A" }), b = await app.people.create({ name: "B" });
    await app.remember.saveNote({ text: "B", links: { mentions: [b.id] } }); await app.database.graph.setSetting("learning", "on");
    const review = await app.identities.preview(b.id, a.id), before = await storedData(app);
    app.idb.fail({ operation: "put", store, name: "QuotaExceededError" });
    await assert.rejects(app.identities.merge(review), { name: "QuotaExceededError" }); assert.deepEqual(await storedData(app), before);
});

test("selected secondary-reference evidence retains offered alternatives and original offsets", async () => {
    const { app, trip } = await setup(), a = await app.people.create({ name: "Ravi" }), b = await app.people.create({ name: "Ravi Kumar" });
    await app.database.graph.setSetting("learning", "on");
    const choices = [{ kind: "person", id: a.id, name: "Ravi" }, { kind: "person", id: b.id, name: "Ravi Kumar" }];
    const intent = { kind: "task", text: "Call Ravi", links: [{ ...choices[1], choices, picked: true, start: 5, end: 9 }] };
    const prepared = await app.corrections.prepare(evidence("Call Ravi", intent));
    const outcome = await app.capture.save(intent, trip.id, "Call Ravi", now, { prepared });
    const observation = (await app.corrections.observations())[0], input = observation.evidence.context.execution.links.find((link) => link.to === b.id).inputs[0];
    assert.equal(input.choices.length, 2); assert.equal(input.picked, true); assert.equal(observation.evidence.utterance.slice(input.start, input.end), "Ravi");
    await outcome.undo(); assert.equal((await app.database.graph.byKind("intent")).length, 0);
});
test("a competing name creation invalidates an entire prepared capture", async () => {
    const { app, trip } = await setup(); const commit = app.database.graph.commitDraft.bind(app.database.graph);
    app.database.graph.commitDraft = async (...args) => { await app.people.create({ name: "Ravi" }); return commit(...args); };
    await assert.rejects(app.capture.save({ kind: "person", text: "Ravi", names: ["Ravi"], place: "Cafe" }, trip.id, "met Ravi at Cafe", now), G.StaleGraphAction);
    assert.equal((await app.people.catalog()).length, 1); assert.equal((await app.database.graph.byKind("place")).length, 0); assert.equal((await app.database.graph.byKind("moment")).length, 0);
});
test("journey merge rehomes owned records and undo restores their original owner", async () => {
    const { app, trip } = await setup(), other = await app.trips.create({ name: "Second", kind: "short", timeZone: "Asia/Kolkata" });
    const note = await app.remember.saveNote({ owner: other.id, text: "Second journey" });
    const event = await app.identities.merge(await app.identities.preview(other.id, trip.id));
    assert.equal((await app.identities.get(note.record.id)).owner, trip.id);
    await app.identities.undo(event); assert.equal((await app.identities.get(note.record.id)).owner, other.id);
});


test("a unique alias cannot silently select the wrong duplicate canonical name", async () => {
    const { app, trip } = await setup(); await app.people.create({ name: "Ravi" }); const second = await app.people.create({ name: "Ravi" });
    const row = await app.identities.get(second.id); await app.identities.aliases(row.id, ["Raviji"], row.revision);
    const before = await storedData(app); await assert.rejects(say(app, trip.id, "met Raviji", now), /More than one/); assert.deepEqual(await storedData(app), before);
});
test("repeating a person's name in one capture creates one participant and one moment", async () => {
    const { app, trip } = await setup(); await app.capture.save({ kind: "person", text: "Ravi and ravi", names: ["Ravi", "ravi"] }, trip.id, "met Ravi and ravi", now);
    assert.equal((await app.database.graph.byKind("person")).length, 1); assert.equal((await app.database.graph.byKind("moment")).length, 1);
});

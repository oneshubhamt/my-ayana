import assert from "node:assert/strict";
import { test } from "node:test";
import { freshApp, storedData, runtime, say } from "./support/app.mjs";
const { Graph: G, Application: A, Data: D } = runtime;
const journey = (app, extra = {}) => app.trips.create({ name: "Hampi", kind: "short", startDate: "2026-10-01", endDate: "2026-10-31", timeZone: "Asia/Kolkata", ...extra });
const data = (extra = {}) => G.intentData({ name: "Stretch", end: "action", status: { state: "open" }, important: false, ...extra });
const schedule = (extra = {}) => ({ type: "schedule", scope: "journey", frequency: "day", interval: 1, except: [], also: [], moves: [], ...extra });
const create = (app, trip, extra = {}) => app.intents.save({ ...(trip ? { owner: trip.id } : {}), data: data(extra) });
const edit = (app, row, extra) => app.intents.save({ id: row.id, ...(row.owner ? { owner: row.owner } : {}), revision: row.revision, data: data({ ...row.data, ...extra }) });
const current = (app, id) => app.intents.get(id);
const day = "2026-10-12", now = Temporal.Instant.from(`${day}T06:00:00Z`);

test("one intent moves between calendar, task, intention and rhythm without changing identity", async () => {
 const app = freshApp(), trip = await journey(app), task = await app.tasks.create(trip.id, { title: "Walk" });
 let row = await current(app, task.id);
 row = await edit(app, row, { when: { type: "day", day }, repeat: schedule(), zone: "Asia/Kolkata" });
 const model = await app.journeys.journey(trip.id, now);
 assert.equal(model.habits[0].habit.id, task.id); assert.ok(model.timeline.some((group) => group.entries.some((entry) => entry.id === task.id && entry.occurrenceDate === day)));
 assert.equal((await app.database.getAll("workItems")).length, 0);
 row = await edit(app, row, { when: undefined, repeat: undefined, zone: undefined, end: "state" });
 assert.equal((await app.goalsHabits.catalog(trip.id)).goals[0].id, task.id);
 assert.equal((await app.database.graph.byKind("intent")).length, 1);
 for (const store of ["workItems", "habits", "habitCheckIns", "itineraryEvents", "encounters"]) assert.equal(app.database.db.objectStoreNames.contains(store), false);
 const backup = await app.backup.exportBackup(); assert.equal(backup.formatVersion, 9); assert.equal(backup.databaseSchemaVersion, 24);
 for (const store of ["workItems", "habits", "habitCheckIns", "itineraryEvents", "encounters"]) assert.equal(store in backup.data, false);
});

test("completion, meeting people and place are atomic, with one shared moment", async () => {
 const app = freshApp(), trip = await journey(app), a = await app.people.create({ name: "Meera" }), b = await app.people.create({ name: "Ravi" });
 const plan = await app.itinerary.create(trip.id, { title: "Dinner", startsAtLocal: `${day}T20:00`, personIds: [a.id, b.id], location: "Mango Tree" });
 const before = await storedData(app); app.idb.fail({ operation: "put", store: "events", name: "QuotaExceededError" });
 await assert.rejects(app.itinerary.setCompleted(plan.id, true), { name: "QuotaExceededError" }); assert.deepEqual(await storedData(app), before);
 await app.itinerary.setCompleted(plan.id, true);
 const moments = await app.intents.kept(plan.id); assert.equal(moments.length, 1);
 const links = (await app.database.graph.related(moments[0].id)).outgoing;
 assert.equal(links.filter((link) => link.role === "with").length, 2); assert.equal(links.filter((link) => link.role === "at").length, 1);
 await app.itinerary.setCompleted(plan.id, false); assert.equal((await app.intents.kept(plan.id)).length, 0);
});

test("scheduled keeping is concurrent, idempotent, reversible and has nominal identity", async () => {
 const app = freshApp(), trip = await journey(app), row = await create(app, trip, { repeat: schedule(), rhythmStart: { day: "2026-10-01", zone: "Asia/Kolkata" } });
 await Promise.all([app.intents.satisfy(row.id, day, true), app.intents.satisfy(row.id, day, true)]);
 let kept = await app.intents.kept(row.id); assert.equal(kept.length, 1); assert.equal(kept[0].id, await G.occurrenceId(row.id, { day }));
 await app.intents.satisfy(row.id, day, false); assert.equal((await app.intents.kept(row.id)).length, 0);
 await app.intents.satisfy(row.id, day, true); kept = await app.intents.kept(row.id); assert.equal(kept[0].id, await G.occurrenceId(row.id, { day }));
 const checkIns = await app.database.getAll("habitCheckIns"), habit = (await app.database.getAll("habits"))[0];
 assert.equal(A.rhythmProgress(habit, checkIns, day, now).satisfied, true);
 await assert.rejects(app.intents.state(row.id, "done"), /repeating/);
});

test("intraday keeping and unkeeping is one atomic action, including a later restoration", async () => {
 const app = freshApp(), trip = await journey(app), row = await create(app, trip, { repeat: schedule({ times: ["08:00", "20:00"] }), rhythmStart: { day: "2026-10-01", time: "08:00", zone: "Asia/Kolkata" } });
 const before = await storedData(app); app.idb.fail({ operation: "put", store: "records", after: 1, name: "QuotaExceededError" });
 await assert.rejects(app.intents.satisfy(row.id, day, true)); assert.deepEqual(await storedData(app), before);
 await app.intents.satisfy(row.id, day, true); assert.equal((await app.intents.kept(row.id)).length, 2);
 await app.intents.satisfy(row.id, day, false); assert.equal((await app.intents.kept(row.id)).length, 0);
 await app.intents.satisfy(row.id, day, true); assert.equal((await app.intents.kept(row.id)).length, 2);
});

test("quota totals use quantities and ISO periods; flexible is never due", async () => {
 const app = freshApp(), trip = await journey(app), row = await create(app, trip, { repeat: { type: "quota", scope: "journey", unit: "week", target: 3 }, rhythmStart: { day: "2026-10-01", zone: "Asia/Kolkata" } });
 await app.intents.keep(row.id, day, 2);
 let model = await app.journeys.journey(trip.id, now); assert.equal(model.habits[0].satisfied, false); assert.match(model.habits[0].periodLabel, /2 of 3/);
 await Promise.all([app.intents.satisfy(row.id, day, true), app.intents.satisfy(row.id, day, true)]);
 assert.equal((await app.intents.kept(row.id)).reduce((n, row) => n + row.data.quantity, 0), 3);
 model = await app.journeys.journey(trip.id, Temporal.Instant.from("2026-10-19T06:00:00Z")); assert.equal(model.habits[0].satisfied, false);
 await edit(app, await current(app, row.id), { repeat: { type: "quota", scope: "journey", unit: "week" } });
 assert.equal((await app.journeys.journey(trip.id, now)).habits[0].due, false);
});

test("moving a kept occurrence retains its identity and completion on the actual day", async () => {
 const app = freshApp(), trip = await journey(app), row = await create(app, trip, { when: { type: "day", day: "2026-10-01" }, repeat: schedule(), zone: "Asia/Kolkata" });
 const identity = await app.intents.keep(row.id, day, 1, { day });
 await edit(app, row, { repeat: schedule({ moves: [{ from: { day }, to: { day: "2026-10-13" } }] }) });
 const model = await app.journeys.journey(trip.id, now), entries = model.timeline.flatMap((group) => group.entries);
 const moved = entries.find((entry) => entry.id === row.id && entry.nominal?.day === day);
 assert.equal(moved.occurrenceDate, "2026-10-13"); assert.equal(moved.done, true); assert.equal((await app.intents.kept(row.id))[0].id, identity);
 await assert.rejects(app.intents.keep(row.id, day, 1, { day }), /not scheduled/);
});

test("cancelled intents remain visible but leave readiness, reminders and rhythm due counts", async () => {
 const app = freshApp(), trip = await journey(app), task = await app.tasks.create(trip.id, { title: "Call", priority: "important" });
 await app.intents.state(task.id, "cancelled", now);
 const model = await app.journeys.journey(trip.id, now); assert.equal(model.status.tasksOutstanding, 0);
 assert.ok(model.timeline.flatMap((group) => group.entries).some((entry) => entry.id === task.id && entry.cancelled));
 await assert.rejects(app.intents.state(task.id, "done"), /Reopen/); await app.intents.state(task.id, "open"); await app.intents.state(task.id, "done");
 assert.equal((await app.intents.kept(task.id)).length, 1);
});

test("arrival and everyday intents keep their meaning without invented clock times", async () => {
 const app = freshApp(), place = await app.remember.createPlaceVisit((await journey(app)).id, { name: "Station" });
 const arrival = await app.intents.save({ data: data({ name: "Call on arrival", when: { type: "arrival" } }), place: place.placeId });
 assert.equal(arrival.owner, undefined); assert.equal(arrival.inbox, false); assert.equal(arrival.data.when.type, "arrival");
 await assert.rejects(create(app, undefined, { when: { type: "before-leaving" } }), /journey/);
 const open = await journey(app, { startDate: "", endDate: "" });
 await assert.rejects(create(app, open, { repeat: schedule(), rhythmStart: { day, zone: "UTC" } }), /dates/);
 const habit = await create(app, undefined, { repeat: schedule({ scope: "independent" }), rhythmStart: { day, zone: "UTC" } });
 await app.intents.satisfy(habit.id, day, true); assert.equal((await app.intents.kept(habit.id)).length, 1);
});

test("removing an intent can retain or remove its moments and their historical nominal identity", async () => {
 for (const keep of [false, true]) {
  const app = freshApp(), trip = await journey(app), row = await create(app, trip, { repeat: schedule(), rhythmStart: { day, zone: "UTC" } });
  await app.intents.satisfy(row.id, day, true); const [moment] = await app.intents.kept(row.id);
  await app.intents.remove(row.id, keep);
  const remaining = await app.database.graph.byKind("moment"); assert.equal(remaining.length, keep ? 1 : 0);
  if (keep) { assert.deepEqual(remaining[0].data.nominal, { day }); assert.equal(remaining[0].data.nominalIntent, row.id); assert.equal((await app.database.graph.related(moment.id)).outgoing.length, 0); }
 }
});

test("backup restore validates semantic occurrence identity and preserves graph-only intents", async () => {
 const app = freshApp(), trip = await journey(app), row = await create(app, trip, { repeat: schedule(), rhythmStart: { day, zone: "UTC" } });
 await app.intents.satisfy(row.id, day, true);
 const backup = await app.backup.exportBackup(), before = await storedData(app), bad = structuredClone(backup);
 const moment = bad.graph.records.find((row) => row.kind === "moment"); moment.data.nominal.day = "2026-10-13";
 await assert.rejects(app.backup.restoreBackup(JSON.stringify(bad)), /semantic identity/); assert.deepEqual(await storedData(app), before);
 const fresh = freshApp(); await fresh.backup.restoreBackup(JSON.stringify(backup)); assert.equal((await fresh.intents.kept(row.id)).length, 1);
});

test("plan documents and spending have typed associations, and packing can name any intent", async () => {
 const app = freshApp(), trip = await journey(app), cost = await app.money.createExpense(trip.id, { amount: 10 });
 const plan = await app.itinerary.create(trip.id, { title: "Train", startsAtLocal: `${day}T08:00`, documents: "Ticket", expenseIds: [cost.id] });
 assert.deepEqual((await app.itinerary.get(plan.id)).expenseIds, [cost.id]);
 assert.ok((await app.database.graph.related(plan.id)).incoming.some((link) => link.role === "for"));
 const thing = await app.packing.add(trip.id, { name: "Boots", quantity: 1, acquiredDuringTrip: false });
 const choice = await app.packing.relationshipChoices(trip.id); assert.ok(choice.intents.some((row) => row.id === plan.id));
 await app.packing.updateTripItem(thing.tripItem.id, { ...thing.tripItem, intentIds: [plan.id] });
 assert.ok((await app.database.graph.related(plan.id)).incoming.some((link) => link.from === thing.tripItem.id));
});

test("editing a completed plan preserves its completion and edited history keeps its source when reopened", async () => {
 const app = freshApp(), trip = await journey(app), person = await app.people.create({ name: "Meera" });
 const plan = await app.itinerary.create(trip.id, { title: "Dinner", startsAtLocal: `${day}T20:00`, personIds: [person.id] });
 await app.itinerary.setCompleted(plan.id, true);
 const status = (await current(app, plan.id)).data.status, [moment] = await app.intents.kept(plan.id);
 await app.itinerary.update(plan.id, { title: "Dinner at home", startsAtLocal: `${day}T20:00`, personIds: [person.id] });
 assert.deepEqual((await current(app, plan.id)).data.status, status); assert.equal((await app.intents.kept(plan.id)).length, 1);
 await app.remember.updateEncounter(moment.id, { personId: person.id, context: "Dinner", notes: "Brought mangoes" });
 await app.intents.state(plan.id, "open");
 const [kept] = await app.intents.kept(plan.id); assert.equal(kept.id, moment.id); assert.equal(kept.data.notes, "Brought mangoes");
 assert.equal((await app.database.graph.related(moment.id)).outgoing.find((link) => link.role === "from").to, plan.id);
});

test("ordinary editors preserve interval length, day precision, calendar reminders and snoozes", async () => {
 const app = freshApp(), trip = await journey(app), clock = (date, time) => ({ day: date, time, zone: "Asia/Kolkata", disambiguation: "compatible" });
 const row = await create(app, trip, { when: { type: "clock", start: clock(day, "08:00"), end: clock(day, "10:30") }, reminder: { lead: { unit: "days", value: 1 }, snoozedUntil: { milliseconds: now.epochMilliseconds, zone: "Asia/Kolkata" } } });
 await app.itinerary.update(row.id, { title: "Walk together", startsAtLocal: `${day}T08:00` });
 let saved = await current(app, row.id); assert.equal(saved.data.when.end.time.slice(0, 5), "10:30"); assert.deepEqual(saved.data.reminder, row.data.reminder);
 await app.itinerary.reschedule(row.id, "2026-10-13T09:00", false);
 saved = await current(app, row.id); assert.equal(saved.data.when.end.day, "2026-10-13"); assert.equal(saved.data.when.end.time.slice(0, 5), "11:30");
 const task = await create(app, trip, { when: { type: "by-day", day } });
 await app.tasks.update(task.id, { title: "Call home", dueAtLocal: `${day}T00:00` });
 assert.equal((await current(app, task.id)).data.when.type, "by-day");
});

test("calendar-day, deadline and timed rhythm reminders respect snoozing, cancellation and keeping", async () => {
 const app = freshApp(), trip = await journey(app, { timeZone: "America/New_York", startDate: "2026-10-30", endDate: "2026-11-05" });
 const start = { day: "2026-11-01", time: "09:00", zone: "America/New_York", disambiguation: "compatible" };
 const plan = await create(app, trip, { when: { type: "clock", start }, reminder: { lead: { unit: "days", value: 1 } } });
 let model = await app.journeys.journey(trip.id, Temporal.Instant.from("2026-10-31T13:00:00Z")); assert.ok(model.reminders.some((row) => row.id === plan.id), "one calendar day spans the DST change");
 const deadline = await create(app, trip, { name: "Call", when: { type: "by-clock", at: start }, reminder: { lead: { unit: "minutes", value: 60 }, snoozedUntil: { milliseconds: Date.parse("2026-11-01T13:45:00Z"), zone: "America/New_York" } } });
 model = await app.journeys.journey(trip.id, Temporal.Instant.from("2026-11-01T13:30:00Z")); assert.equal(model.reminders.some((row) => row.id === deadline.id), false);
 const habit = await create(app, trip, { repeat: schedule(), rhythmStart: { day: "2026-10-30", time: "09:00", zone: "America/New_York" }, reminder: { lead: { unit: "minutes", value: 30 } } });
 model = await app.journeys.journey(trip.id, Temporal.Instant.from("2026-11-01T13:50:00Z")); assert.ok(model.reminders.some((row) => row.id === deadline.id && row.kind === "task")); assert.ok(model.reminders.some((row) => row.id === habit.id && row.kind === "habit"));
 await app.intents.state(deadline.id, "cancelled"); await app.intents.satisfy(habit.id, "2026-11-01", true);
 model = await app.journeys.journey(trip.id, Temporal.Instant.from("2026-11-01T13:50:00Z")); assert.ok(model.reminders.every((row) => row.id !== deadline.id && row.id !== habit.id));
});

test("deleting an intent unlinks spending atomically and retains the spending itself", async () => {
 const app = freshApp(), trip = await journey(app), cost = await app.money.createExpense(trip.id, { amount: 10 });
 const plan = await app.itinerary.create(trip.id, { title: "Train", startsAtLocal: `${day}T08:00`, expenseIds: [cost.id] });
 const before = await storedData(app); app.idb.fail({ operation: "put", store: "events", name: "QuotaExceededError" });
 await assert.rejects(app.intents.remove(plan.id)); assert.deepEqual(await storedData(app), before);
 await app.intents.remove(plan.id); assert.equal((await app.database.getAll("expenses"))[0].forId, undefined); assert.equal((await app.database.getAll("expenses"))[0].amount, 10);
 await app.backup.restoreBackup(JSON.stringify(await app.backup.exportBackup()));
});

test("arrival becomes due from a later accurate trail point, remains due after leaving, and forgets with the trail", async () => {
 const app = freshApp(), date = new Date().toISOString().slice(0, 10), trip = await journey(app, { startDate: date, endDate: date, timeZone: "UTC" }), place = G.uuid7();
 await app.database.graph.commit({ expect: [{ id: place, revision: null }], put: [{ id: place, kind: "place", inbox: false, data: { name: "Station", aliases: [], position: { latitude: 15, longitude: 76, accuracy: 10 } } }] });
 await assert.rejects(create(app, trip, { when: { type: "arrival" } }), /place/);
 const row = await app.intents.save({ owner: trip.id, place, data: data({ when: { type: "arrival" } }) });
 assert.equal((await app.database.getAll("workItems"))[0].dueAt, undefined);
 const first = Temporal.Instant.fromEpochMilliseconds(row.createdAt.milliseconds + 1000), later = Temporal.Instant.fromEpochMilliseconds(first.epochMilliseconds + 11 * 60000);
 await app.whereabouts.note(trip.id, { latitude: 15, longitude: 76, accuracy: 400, at: first, timeZone: "UTC" });
 assert.equal((await app.database.getAll("workItems"))[0].dueAt, undefined, "the uncertainty does not establish arrival");
 await app.whereabouts.note(trip.id, { latitude: 15, longitude: 76, accuracy: 20, at: later, timeZone: "UTC" });
 assert.equal((await app.database.getAll("workItems"))[0].dueAt, later.toString({ fractionalSecondDigits: 3 }));
 await app.whereabouts.note(trip.id, { latitude: 16, longitude: 76, accuracy: 20, at: Temporal.Instant.fromEpochMilliseconds(later.epochMilliseconds + 11 * 60000), timeZone: "UTC" });
 const task = (await app.database.getAll("workItems"))[0]; assert.equal(task.dueAt, later.toString({ fractionalSecondDigits: 3 })); assert.equal(task.arrivalPlace, "Station");
 await app.whereabouts.forgetPositions(trip.id); assert.equal((await app.database.getAll("workItems"))[0].dueAt, undefined);
});

test("a journey supplies a day rhythm's zone and a snooze targets one repeated occurrence", async () => {
 const app = freshApp(), trip = await journey(app);
 await create(app, trip, { when: { type: "day", day }, repeat: schedule() });
 assert.equal((await app.journeys.journey(trip.id, now)).habits[0].due, true);
 const at = { day, time: "08:00", zone: "Asia/Kolkata", disambiguation: "compatible" };
 const row = await create(app, trip, { when: { type: "clock", start: at }, repeat: schedule({ times: ["08:00", "20:00"] }), reminder: { lead: { unit: "minutes", value: 15 }, snoozedUntil: { milliseconds: now.epochMilliseconds, zone: "Asia/Kolkata" } } });
 const model = await app.journeys.journey(trip.id, now);
 assert.equal(model.reminders.filter((entry) => entry.id === row.id).length, 1, "snoozing one occurrence cannot announce the entire future schedule");
});


test("explicit occurrence moves remain visible beyond journey dates", async () => {
 const app = freshApp(), trip = await journey(app), row = await create(app, trip, { when: { type: "day", day }, repeat: schedule({ count: 1, moves: [{ from: { day }, to: { day: "2026-11-05" } }] }) });
 const model = await app.journeys.journey(trip.id, now);
 assert.ok(model.timeline.some((group) => group.date === "2026-11-05" && group.entries.some((entry) => entry.id === row.id && entry.nominal.day === day)));
});


test("rhythm day marks distinguish unscheduled days from misses and quota days from period completion", async () => {
 const app = freshApp(), trip = await journey(app), weekly = await create(app, trip, { repeat: schedule({ frequency: "week", weekdays: [1] }), rhythmStart: { day: "2026-10-05", zone: "Asia/Kolkata" } });
 const quota = await create(app, trip, { repeat: { type: "quota", scope: "journey", unit: "week", target: 3 }, rhythmStart: { day: "2026-10-01", zone: "Asia/Kolkata" } });
 await app.intents.keep(quota.id, "2026-10-12", 3);
 const model = await app.journeys.journey(trip.id, Temporal.Instant.from("2026-10-13T06:00:00Z"));
 const marks = model.glance.rhythm.habits;
 assert.equal(marks.find((row) => row.status.habit.id === weekly.id).days[11], false, "an unkept scheduled Monday is missed");
 assert.equal(marks.find((row) => row.status.habit.id === weekly.id).days[12], null, "Tuesday was not scheduled");
 assert.equal(marks.find((row) => row.status.habit.id === quota.id).days[11], true);
 assert.equal(marks.find((row) => row.status.habit.id === quota.id).days[12], null, "weekly progress does not invent a Tuesday keeping");
});


test("the collection write boundary cannot bypass scheduled identity or keep a cancelled rhythm", async () => {
 const app = freshApp(), trip = await journey(app), row = await create(app, trip, { repeat: schedule(), rhythmStart: { day, zone: "UTC" } });
 const check = { id: G.uuid7(), tripId: trip.id, habitId: row.id, date: day, createdAt: now.toString({ fractionalSecondDigits: 3 }) };
 const before = await storedData(app);
 await assert.rejects(app.database.putRecord("habitCheckIns", check), /scheduled/); assert.deepEqual(await storedData(app), before);
 const nominal = { day }, id = await G.occurrenceId(row.id, nominal);
 await app.intents.state(row.id, "cancelled");
 await assert.rejects(app.database.putRecord("habitCheckIns", { ...check, id, nominal }), /open rhythm/);
});


test("capture retains a day deadline while an explicit midnight remains a clock deadline", async () => {
 const app = freshApp(), trip = await journey(app);
 await say(app, trip.id, "call home tomorrow", now);
 const [task] = await app.database.getAll("workItems"); assert.equal((await current(app, task.id)).data.when.type, "by-day");
 const midnight = await app.tasks.create(trip.id, { title: "Call at midnight", dueAtLocal: `${day}T00:00`, dueOnDay: false });
 assert.equal((await current(app, midnight.id)).data.when.type, "by-clock");
 const model = await app.journeys.journey(trip.id, now), entry = model.timeline.flatMap((group) => group.entries).find((row) => row.id === midnight.id);
 assert.equal(entry.allDay, undefined);
});

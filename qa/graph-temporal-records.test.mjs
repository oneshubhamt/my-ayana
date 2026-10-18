import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { Graph as G } from "../.build/qa-runtime.mjs";
import { forAll } from "./support/property.mjs";

const id = (n) => G.uuid7(n, new Uint8Array(16));
const device = id(1), journeyId = id(2), intentId = id(3), placeId = id(4);
const at = (text, zone = "UTC") => G.recordedInstant({ milliseconds: Date.parse(text), zone });
const clock = (day = "2026-10-13", time = "08:00", zone = "Asia/Kolkata") => G.clockTime({ day, time, zone, disambiguation: "compatible" });
const schedule = (changes = {}) => G.repeat({ type: "schedule", frequency: "day", interval: 1, scope: "independent", except: [], also: [], moves: [], ...changes });
const intent = (changes = {}) => ({ name: "Yoga", end: "action", status: { state: "open" }, important: false, ...changes });
function record(kind, data, changes = {}) {
  return { id: intentId, kind, schema: 1, version: kind === "money" ? 2 : 1,
    createdAt: { milliseconds: 0, zone: "UTC" }, stamp: { wall: 0, counter: 0, device }, revision: [{ device, sequence: 1 }],
    provenance: { source: "user", device }, inbox: false, data, ...changes };
}
const journey = () => record("journey", { name: "Hampi", dates: { first: "2026-10-13", last: "2026-10-20" }, zone: "Asia/Kolkata", stay: "short", currency: "INR", rates: [] }, { id: journeyId });
const graph = (records, links = []) => G.recordGraph({ records, links });

describe("intent facets combine with one authoritative recurrence anchor", () => {
  test("actions finish as done, intentions as reached, and completion times are explicit", () => {
    const time = at("2026-10-13T12:00:00Z");
    for (const [end, state] of [["action", "done"], ["state", "reached"], ["action", "cancelled"]]) {
      assert.equal(G.intentData(intent({ end, status: { state, at: time } })).status.state, state);
    }
    for (const changes of [
      { status: { state: "done" } }, { status: { state: "open", at: time } },
      { end: "action", status: { state: "reached", at: time } }, { end: "state", status: { state: "done", at: time } },
      { status: { state: "unknown" } }, { repeat: schedule(), rhythmStart: { day: "2026-10-13", zone: "UTC" }, status: { state: "done", at: time } },
    ]) assert.throws(() => G.intentData(intent(changes)), G.ContractError);
  });

  test("repeating plans derive the anchor from their when, and habits supply exactly one start", () => {
    const plan = G.intentData(intent({ when: { type: "clock", start: clock() }, repeat: schedule(), reminder: { lead: { unit: "minutes", value: 30 } } }));
    assert.deepEqual(G.intentAnchor(plan), { day: "2026-10-13", time: "08:00:00.000", zone: "Asia/Kolkata" });
    const habit = G.intentData(intent({ repeat: schedule(), rhythmStart: { day: "2026-10-13", zone: "UTC" } }));
    assert.deepEqual(G.intentAnchor(habit), { day: "2026-10-13", zone: "UTC" });
    for (const changes of [
      { repeat: schedule() }, { rhythmStart: habit.rhythmStart },
      { repeat: schedule(), rhythmStart: habit.rhythmStart, when: plan.when },
      { repeat: schedule(), when: { type: "by-day", day: "2026-10-13" } },
      { repeat: schedule(), when: { type: "arrival" } }, { repeat: schedule(), when: { type: "before-leaving" } },
      { repeat: schedule(), when: plan.when, zone: "UTC" },
    ]) assert.throws(() => G.intentData(intent(changes)), G.ContractError);
    assert.throws(() => G.intentAnchor(G.intentData(intent())), G.ContractError);
  });

  test("day-based repetition takes its journey zone or an explicit independent zone", () => {
    const dayPlan = record("intent", intent({ when: { type: "day", day: "2026-10-13" }, repeat: schedule({ scope: "journey" }) }), { owner: journeyId });
    assert.equal(graph([journey(), dayPlan]).records.length, 2);
    assert.throws(() => graph([{ ...dayPlan, owner: undefined }]), G.ContractError);
    const independent = record("intent", intent({ when: { type: "days", span: { first: "2026-10-13", last: "2026-10-14" } }, repeat: schedule(), zone: "Asia/Tokyo" }));
    assert.equal(G.intentAnchor(graph([independent]).records[0].data).zone, "Asia/Tokyo");
    assert.throws(() => graph([{ ...independent, data: { ...independent.data, zone: undefined } }]), G.ContractError);
  });

  test("before-leaving needs its journey; an arrival record survives losing its place", () => {
    const before = record("intent", intent({ when: { type: "before-leaving" } }));
    assert.throws(() => graph([before]), G.ContractError);
    assert.equal(graph([journey(), { ...before, owner: journeyId }]).records.length, 2);
    const arrival = record("intent", intent({ when: { type: "arrival" } }));
    const place = record("place", { name: "Hyderabad", aliases: [] }, { id: placeId });
    assert.equal(graph([arrival, place], [{ from: intentId, role: "at", to: placeId }]).links.length, 1);
    assert.equal(graph([arrival]).records[0].data.when.type, "arrival");
  });

  test("reminders need a clock anchor and quotas never acquire scheduled due times", () => {
    const reminder = { lead: { unit: "minutes", value: 15 }, snoozedUntil: at("2026-10-13T07:00:00Z") };
    assert.equal(G.intentData(intent({ when: { type: "by-clock", at: clock() }, reminder })).reminder.lead.value, 15);
    assert.throws(() => G.intentData(intent({ when: { type: "day", day: "2026-10-13" }, reminder })), G.ContractError);
    const quota = { type: "quota", scope: "independent", unit: "day", target: 8 };
    assert.equal(graph([record("intent", intent({ repeat: quota, rhythmStart: { day: "2026-10-13", zone: "UTC" } }))]).records.length, 1);
    assert.throws(() => graph([record("intent", intent({ repeat: quota, rhythmStart: { day: "2026-10-13", time: "08:00", zone: "UTC" } }))]), G.ContractError);
  });

  test("planned money keeps a day or clock deadline and reminders disappear on payment", () => {
    const data = { name: "Hotel", value: { state: "planned", direction: "out" }, dueAt: clock(), reminder: { lead: { unit: "days", value: 1 } } };
    assert.equal(G.graphRecord(record("money", data)).data.dueAt.time, "08:00:00.000");
    for (const invalid of [
      { ...data, due: "2026-10-13" }, { ...data, dueAt: undefined },
      { ...data, value: { state: "done", direction: "out", amount: { minor: 1000, currency: "INR" } }, on: "2026-10-13" },
    ]) assert.throws(() => G.graphRecord(record("money", invalid)), G.ContractError);
    assert.throws(() => G.graphRecord(record("money", data, { version: 1 })), G.ContractError);
  });

  test("a moved occurrence outside COUNT is rejected before the record can be persisted", () => {
    const invalid = intent({ repeat: schedule({ count: 1, moves: [{ from: { day: "2026-10-14" }, to: { day: "2026-10-16" } }] }), rhythmStart: { day: "2026-10-13", zone: "UTC" } });
    assert.throws(() => graph([record("intent", invalid)]), /outside the counted schedule/);
    const valid = { ...invalid, repeat: { ...invalid.repeat, also: [{ day: "2026-10-14" }] } };
    assert.equal(graph([record("intent", valid)]).records.length, 1);
  });
});

describe("moments and notes retain observed history", () => {
  test("moments may be undated or date-only, and survive losing their last relationship", () => {
    const moment = record("moment", { name: "Yoga", occurred: { type: "day", day: "2026-10-13" }, quantity: 3, nominalIntent: intentId, nominal: { day: "2026-10-13" } }, { id: id(5) });
    const habit = record("intent", intent());
    assert.equal(graph([habit, moment], [{ from: id(5), role: "from", to: intentId }]).links.length, 1);
    assert.deepEqual(graph([moment]).records[0].data.nominal, moment.data.nominal);
    assert.deepEqual(G.momentData({}), {});
    const observed = G.momentData({ occurred: { type: "instant", at: at("2026-10-13T12:00:00Z") }, notes: "at the beach", position: { latitude: 15, longitude: 76, accuracy: 10 } });
    assert.equal(observed.occurred.at.milliseconds, Date.parse("2026-10-13T12:00:00Z"));
    for (const invalid of [{ quantity: 0 }, { occurred: { type: "day", day: "2026-10-13", at: at("2026-10-13T12:00:00Z") } }, { occurred: { type: "instant" } }, { extra: true }]) assert.throws(() => G.momentData(invalid), G.ContractError);
  });

  test("writing sessions join within one local day and exact geotag without losing their range", () => {
    const position = { latitude: 15, longitude: 76, accuracy: 10 };
    const first = at("2026-10-13T08:00:00Z"), middle = at("2026-10-13T10:00:00Z"), last = at("2026-10-13T12:00:00Z");
    const sessions = [{ first: middle, last, position }, { first, last: first, position }];
    const result = G.writingSessions(sessions);
    assert.deepEqual(result, [{ first, last, position }]);
    assert.deepEqual(G.writingSessions(sessions.toReversed()), result);
    assert.deepEqual(G.writingSessions([...sessions, ...sessions]), result);
    sessions[0].position.latitude = 20;
    assert.equal(result[0].position.latitude, 15);
    assert.ok(Object.isFrozen(result) && Object.isFrozen(result[0].first) && Object.isFrozen(result[0].position));
  });

  test("writing on another local day or at another position remains a separate memory", () => {
    const before = at("2026-10-13T18:00:00Z", "Asia/Kolkata"), after = at("2026-10-13T19:00:00Z", "Asia/Kolkata");
    const point = { latitude: 15, longitude: 76, accuracy: 10 };
    const result = G.writingSessions([
      { first: before, last: before, position: point }, { first: after, last: after, position: point },
      { first: before, last: before, position: { ...point, latitude: 16 } }, { first: before, last: before },
    ]);
    assert.equal(result.length, 4);
    assert.throws(() => G.writingSessions([{ first: before, last: after }]), G.ContractError);
    assert.throws(() => G.writingSessions([{ first: after, last: before }]), G.ContractError);
    assert.throws(() => G.writingSessions([{ first: before, last: { ...before, zone: "UTC" } }]), G.ContractError);
  });

  test("writing-session coalescing is associative, commutative and idempotent", async () => {
    await forAll((gen) => gen.list(() => gen.int(0, 86399), 1, 15), (seconds) => {
      const values = seconds.map((second) => {
        const time = { milliseconds: Date.parse("2026-10-13T00:00:00Z") + second * 1000, zone: "UTC" };
        return { first: time, last: time };
      });
      const result = G.writingSessions(values);
      const middle = Math.floor(values.length / 2);
      assert.deepEqual(G.writingSessions([...G.writingSessions(values.slice(0, middle)), ...G.writingSessions(values.slice(middle))]), result);
      assert.deepEqual(G.writingSessions(values.toReversed()), result);
      assert.deepEqual(G.writingSessions([...result, ...result]), result);
    }, { runs: 50 });
  });

  test("all temporal kinds round-trip through frozen JSON records, with journal facets retained", () => {
    const note = { type: "final-reflection", text: "A long note\ncontinued later", pinned: true, importantUntil: "2026-10-20", sessions: [{ first: at("2026-10-13T12:00:00Z"), last: at("2026-10-13T12:00:00Z") }] };
    const values = [record("note", note), record("moment", { occurred: { type: "day", day: "2026-10-13" } }), record("intent", intent({ when: { type: "clock", start: clock() }, repeat: schedule(), notes: "morning" }))];
    for (const raw of values) {
      const decoded = G.graphRecord(raw);
      assert.deepEqual(G.graphRecord(JSON.parse(JSON.stringify(decoded))), decoded);
      assert.ok(Object.isFrozen(decoded.data));
    }
    for (const changed of [{ ...note, type: "unknown" }, { ...note, text: " " }, { ...note, pinned: "yes" }, { ...note, importantUntil: "2026-02-30" }]) assert.throws(() => G.noteData(changed), G.ContractError);
  });
});

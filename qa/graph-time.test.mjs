import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { Graph as G } from "../.build/qa-runtime.mjs";
import { forAll } from "./support/property.mjs";

const clock = (day, time = "08:00", zone = "America/New_York") => G.clockTime({ day, time, zone, disambiguation: "compatible" });
const instant = (iso, zone = "UTC") => ({ milliseconds: Date.parse(iso), zone });
const span = (first, last = first) => G.daySpan({ first, last });
const anchor = (day = "2026-01-01", time, zone = "UTC") => G.recurrenceAnchor({ day, ...(time === undefined ? {} : { time }), zone });
const schedule = (changes = {}) => G.repeat({ type: "schedule", scope: "independent", frequency: "day", interval: 1, except: [], also: [], moves: [], ...changes });
const quota = (changes = {}) => G.repeat({ type: "quota", scope: "independent", unit: "week", ...changes });
const days = (values) => values.map((value) => value.actual.day);

describe("civil time and elapsed time retain their different meanings", () => {
  test("clock codecs reject rollover, offsets and ambiguous precision, preserving exact milliseconds", () => {
    assert.equal(G.localTime("08:05"), "08:05:00.000");
    assert.equal(G.localTime("08:05:12"), "08:05:12.000");
    assert.equal(G.localTime("23:59:59.999"), "23:59:59.999");
    for (const value of ["24:00", "8:00", "12:60", "23:59:60", "12:00Z", "12:00:00.5", "12:00:00.0000", null]) assert.throws(() => G.localTime(value), G.ContractError);
    for (const change of [{ day: "2026-02-30" }, { disambiguation: "later" }, { disambiguation: undefined }, { zone: "+05:30" }, { extra: true }]) assert.throws(() => G.clockTime({ ...clock("2026-01-01"), ...change }), G.ContractError);
    assert.equal(G.recordedInstant({ milliseconds: -1, zone: "UTC" }).milliseconds, -1);
    assert.throws(() => G.recordedInstant({ milliseconds: 253402300800000, zone: "UTC" }), G.ContractError);
  });

  test("DST gaps shift by the gap and repeated hours select the earlier occurrence", () => {
    const spring = G.resolveClock(clock("2026-03-08", "02:30"));
    assert.equal(spring.milliseconds, Date.parse("2026-03-08T07:30:00Z"));
    assert.equal(G.clockAt(spring).time, "03:30:00.000");
    assert.equal(G.resolveClock(clock("2026-11-01", "01:30")).milliseconds, Date.parse("2026-11-01T05:30:00Z"));
    // A recorded instant keeps the second fold occurrence, even though its displayed clock cannot identify it alone.
    const later = instant("2026-11-01T06:30:00Z", "America/New_York");
    assert.equal(G.clockAt(later).time, "01:30:00.000");
    assert.equal(G.recordedInstant(later).milliseconds - G.resolveClock(G.clockAt(later)).milliseconds, 3600000);
  });

  test("half-hour transitions and a skipped whole day use the zone database", () => {
    const halfHour = G.resolveClock(clock("2026-10-04", "02:15", "Australia/Lord_Howe"));
    assert.equal(halfHour.milliseconds, Date.parse("2026-10-03T15:45:00Z"));
    assert.equal(G.clockAt(halfHour).time, "02:45:00.000");
    const skipped = G.resolveClock(clock("2011-12-30", "12:00", "Pacific/Apia"));
    assert.equal(skipped.milliseconds, Date.parse("2011-12-30T22:00:00Z"));
    assert.equal(G.clockAt(skipped).day, "2011-12-31");
  });

  test("a calendar-day reminder differs from 1440 elapsed minutes across DST", () => {
    const start = clock("2026-03-08", "08:00");
    const calendar = G.reminderAt(start, { lead: { unit: "days", value: 1 } });
    const elapsed = G.reminderAt(start, { lead: { unit: "minutes", value: 1440 } });
    assert.equal(G.clockAt(calendar).time, "08:00:00.000");
    assert.equal(G.clockAt(elapsed).time, "07:00:00.000");
    assert.equal(G.resolveClock(start).milliseconds - calendar.milliseconds, 23 * 3600000);
    const fall = clock("2026-11-01", "08:00");
    assert.equal(G.resolveClock(fall).milliseconds - G.reminderAt(fall, { lead: { unit: "days", value: 1 } }).milliseconds, 25 * 3600000);
    const snooze = instant("2026-03-08T13:00:00Z", "America/New_York");
    assert.deepEqual(G.reminderAt(start, { lead: { unit: "minutes", value: 30 }, snoozedUntil: snooze }), snooze);
    for (const lead of [{ unit: "hours", value: 1 }, { unit: "days", value: -1 }, { unit: "days", value: 36601 }, { unit: "minutes", value: 0.5 }]) assert.throws(() => G.duration(lead), G.ContractError);
  });

  test("calendar-month overflow is explicit and never becomes a fixed day count", () => {
    assert.equal(G.addMonths(G.day("2026-01-31"), 1, "constrain"), "2026-02-28");
    assert.equal(G.addMonths(G.day("2024-01-31"), 1, "constrain"), "2024-02-29");
    assert.equal(G.addMonths(G.day("2026-03-31"), -1, "constrain"), "2026-02-28");
    assert.throws(() => G.addMonths(G.day("2026-01-31"), 1, "reject"), G.ContractError);
    assert.throws(() => G.addMonths(G.day("9999-12-01"), 1, "constrain"), G.ContractError);
    assert.throws(() => G.addMonths(G.day("0001-01-01"), -1, "constrain"), G.ContractError);
  });

  test("flight endpoints compare instants rather than their local clock labels", () => {
    const flight = { type: "clock", start: clock("2026-10-13", "10:00", "Asia/Kolkata"), end: clock("2026-10-13", "09:30", "Asia/Dubai") };
    assert.equal(G.resolveClock(G.when(flight).end).milliseconds - G.resolveClock(flight.start).milliseconds, 3600000);
    assert.throws(() => G.when({ ...flight, end: clock("2026-10-13", "08:00", "Asia/Dubai") }), G.ContractError);
    assert.throws(() => G.when({ type: "day", day: "2026-10-13", at: flight.start }), G.ContractError);
    for (const value of [{ type: "day", day: "2026-10-13" }, { type: "by-day", day: "2026-10-13" }, { type: "days", span: span("2026-10-13", "2026-10-15") }, { type: "by-clock", at: flight.start }, { type: "before-leaving" }, { type: "arrival" }]) assert.deepEqual(G.when(value), value);
  });

  test("ordinary local times round-trip in explicit zones and keep their milliseconds", async () => {
    await forAll((gen) => [gen.date("2000-01-01", "2040-12-31"), gen.pick(["UTC", "Asia/Kolkata", "Asia/Kathmandu", "Asia/Tokyo"]), gen.int(0, 23)], ([date, zone, hour]) => {
      const value = clock(date, `${String(hour).padStart(2, "0")}:37:12.345`, zone);
      assert.deepEqual(G.clockAt(G.resolveClock(value)), value);
    });
  });

  test("without Temporal, zoned time fails loudly instead of substituting device-local dates", () => {
    // The app never reaches this: it starts only once Temporal is there, native or from temporal.js.
    const api = globalThis.Temporal;
    try {
      globalThis.Temporal = undefined;
      assert.throws(() => G.resolveClock(clock("2026-01-01")), TypeError);
    } finally { globalThis.Temporal = api; }
  });
});

describe("bounded recurrence preserves nominal identity", () => {
  test("a daily plan keeps its wall time over DST, with 23 or 25 elapsed hours", () => {
    const spring = G.occurrences(schedule(), anchor("2026-03-07", "08:00", "America/New_York"), span("2026-03-07", "2026-03-09"));
    assert.equal(spring[1].at.milliseconds - spring[0].at.milliseconds, 23 * 3600000);
    assert.equal(spring[2].at.milliseconds - spring[1].at.milliseconds, 24 * 3600000);
    assert.ok(spring.every((item) => item.nominal.time === "08:00:00.000"));
    const fall = G.occurrences(schedule(), anchor("2026-10-31", "08:00", "America/New_York"), span("2026-10-31", "2026-11-01"));
    assert.equal(fall[1].at.milliseconds - fall[0].at.milliseconds, 25 * 3600000);
  });

  test("weekly intervals start Monday and monthly dates skip invalid days", () => {
    const weekly = schedule({ frequency: "week", interval: 2, weekdays: [4, 1] });
    assert.deepEqual(days(G.occurrences(weekly, anchor("2026-01-01"), span("2026-01-01", "2026-01-20"))), ["2026-01-01", "2026-01-12", "2026-01-15"]);
    const monthly = schedule({ frequency: "month", monthDays: [31], count: 3 });
    assert.deepEqual(days(G.occurrences(monthly, anchor("2026-01-31"), span("2026-01-01", "2026-06-01"))), ["2026-01-31", "2026-03-31", "2026-05-31"]);
    const last = schedule({ frequency: "month", monthDays: [-1] });
    assert.deepEqual(days(G.occurrences(last, anchor("2024-01-31"), span("2024-01-01", "2024-03-31"))), ["2024-01-31", "2024-02-29", "2024-03-31"]);
    assert.throws(() => G.validateRepeatContext(weekly, anchor("2026-01-02")), G.ContractError);
  });

  test("intraday windows are finite civil times and count begins at the anchor time", () => {
    assert.deepEqual(G.timesEvery(G.localTime("09:00"), G.localTime("18:00"), 120), ["09:00:00.000", "11:00:00.000", "13:00:00.000", "15:00:00.000", "17:00:00.000"]);
    const rule = schedule({ times: ["08:00", "20:00"], count: 3 });
    const result = G.occurrences(rule, anchor("2026-01-01", "20:00"), span("2026-01-01", "2026-01-03"));
    assert.deepEqual(result.map((item) => item.key), ["time:2026-01-01T20:00:00.000", "time:2026-01-02T08:00:00.000", "time:2026-01-02T20:00:00.000"]);
    assert.throws(() => G.timesEvery(G.localTime("18:00"), G.localTime("09:00"), 60), G.ContractError);
    assert.throws(() => G.timesEvery(G.localTime("00:00"), G.localTime("23:59"), 1), G.ContractError);
    assert.throws(() => G.validateRepeatContext(rule, anchor("2026-01-01")), G.ContractError);
  });

  test("COUNT precedes exclusions, additions union with the base, and exclusions win", () => {
    const rule = schedule({ count: 3, except: [{ day: "2026-01-02" }], also: [{ day: "2026-01-01" }, { day: "2026-01-02" }, { day: "2026-01-10" }] });
    assert.deepEqual(days(G.occurrences(rule, anchor(), span("2026-01-01", "2026-01-12"))), ["2026-01-01", "2026-01-03", "2026-01-10"]);
  });

  test("moves into and out of a query retain their original key and UUID", async () => {
    const from = { day: "2026-01-01" }, to = { day: "2026-01-10" };
    const rule = schedule({ count: 2, moves: [{ from, to }] });
    assert.deepEqual(days(G.occurrences(rule, anchor(), span("2026-01-01", "2026-01-02"))), ["2026-01-02"]);
    const moved = G.occurrences(rule, anchor(), span("2026-01-10"));
    assert.equal(moved.length, 1);
    assert.deepEqual(moved[0].nominal, from);
    assert.deepEqual(moved[0].actual, to);
    const intent = G.uuid7(1, new Uint8Array(16));
    assert.equal(await G.occurrenceId(intent, moved[0].nominal), await G.occurrenceId(intent, from));
    assert.notEqual(await G.occurrenceId(intent, from), await G.occurrenceId(intent, to));
    const incoming = schedule({ count: 3, moves: [{ from: { day: "2026-01-03" }, to: from }] });
    const collisions = G.occurrences(incoming, anchor(), span("2026-01-01"));
    assert.equal(collisions.length, 2);
    assert.notEqual(collisions[0].key, collisions[1].key);
  });

  test("DST collisions keep two nominal occurrences and results sort by actual instants", () => {
    const rule = schedule({ times: ["02:30", "03:00", "03:30"] });
    const result = G.occurrences(rule, anchor("2026-03-08", "02:30", "America/New_York"), span("2026-03-08"));
    assert.equal(result.length, 3);
    assert.equal(result[0].actual.time, "03:00:00.000");
    assert.equal(result[1].at.milliseconds, result[2].at.milliseconds);
    assert.notEqual(result[1].key, result[2].key);
  });

  test("journey scope clips nominal occurrences while an explicit move can cross that boundary", () => {
    const rule = schedule({ scope: "journey", moves: [{ from: { day: "2026-01-03" }, to: { day: "2026-01-10" } }] });
    const owner = span("2026-01-02", "2026-01-04");
    assert.deepEqual(days(G.occurrences(rule, anchor(), span("2026-01-01", "2026-01-10"), owner)), ["2026-01-02", "2026-01-04", "2026-01-10"]);
    assert.throws(() => G.occurrences(rule, anchor(), owner), G.ContractError);
    assert.deepEqual(G.occurrences(schedule({ scope: "journey" }), anchor(), span("2026-01-01"), span("2025-01-01")), []);
  });

  test("malformed and contradictory rules fail instead of being silently repaired", () => {
    for (const change of [
      { frequency: "year" }, { interval: 0 }, { interval: 1201 }, { interval: 1.5 },
      { frequency: "week" }, { weekdays: [] }, { weekdays: [0] }, { weekdays: [1, 1] }, { monthDays: [1] },
      { frequency: "month", monthDays: [0] }, { frequency: "month", monthDays: [32] }, { frequency: "month", monthDays: [1], weekdays: [1] },
      { times: ["08:00", "08:00:00"] }, { times: [] }, { count: 0 }, { count: 2, until: "2026-01-03" },
      { also: [{ day: "2026-01-01" }, { day: "2026-01-01" }] },
      { moves: [{ from: { day: "2026-01-01" }, to: { day: "2026-01-01" } }] },
      { except: [{ day: "2026-01-01" }], moves: [{ from: { day: "2026-01-01" }, to: { day: "2026-01-02" } }] },
    ]) assert.throws(() => schedule(change), G.ContractError);
    for (const rule of [
      schedule({ until: "2025-12-31" }), schedule({ also: [{ day: "2025-12-31" }] }),
      schedule({ times: ["09:00"] }), schedule({ except: [{ day: "2026-01-02", time: "09:00" }] }),
      schedule({ interval: 2, moves: [{ from: { day: "2026-01-02" }, to: { day: "2026-01-05" } }] }),
      schedule({ count: 1, moves: [{ from: { day: "2026-01-02" }, to: { day: "2026-01-05" } }] }),
    ]) assert.throws(() => G.occurrences(rule, anchor(), span("2026-01-01", "2026-01-10")), G.ContractError);
  });

  test("expansion bounds fail explicitly without returning partial results", () => {
    assert.throws(() => G.occurrences(schedule(), anchor(), span("2026-01-01", "2037-01-01")), G.ContractError);
    assert.throws(() => G.occurrences(schedule({ frequency: "month", interval: 1200, monthDays: [1], count: 10 }), anchor("1900-01-01"), span("2130-01-01")), G.ContractError);
    const dense = schedule({ times: G.timesEvery(G.localTime("00:00"), G.localTime("23:45"), 15) });
    assert.throws(() => G.occurrences(dense, anchor("2026-01-01", "00:00"), span("2026-01-01", "2026-12-31")), /Too many occurrences/);
    assert.throws(() => G.occurrences(dense, anchor("2020-01-01", "00:00"), span("2020-01-01", "2026-01-01")), /candidate limit/);
  });

  test("old schedules seek the requested window without replaying an uncounted history", () => {
    assert.deepEqual(days(G.occurrences(schedule(), anchor("1900-01-01"), span("2026-01-01"))), ["2026-01-01"]);
    assert.deepEqual(G.occurrences(schedule({ count: 1 }), anchor("1900-01-01"), span("2026-01-01")), []);
    const dense = schedule({ times: G.timesEvery(G.localTime("00:00"), G.localTime("23:45"), 15) });
    assert.equal(G.occurrences(dense, anchor("2020-01-01", "00:00"), span("2026-01-01")).length, 96);
    const moved = schedule({ moves: [{ from: { day: "1900-01-01" }, to: { day: "2026-01-01" } }] });
    assert.equal(G.occurrences(moved, anchor("1900-01-01"), span("2026-01-01")).length, 2);
  });

  test("disjoint query windows partition a schedule, including moved occurrences", async () => {
    await forAll((gen) => ({ interval: gen.int(1, 7), split: gen.int(1, 27), moveDay: gen.int(1, 27) }), ({ interval, split, moveDay }) => {
      const rule = schedule({ interval, moves: [{ from: { day: "2026-01-01" }, to: { day: G.addDays(G.day("2026-01-01"), moveDay) } }] });
      const middle = G.addDays(G.day("2026-01-01"), split);
      const all = G.occurrences(rule, anchor(), span("2026-01-01", "2026-01-31"));
      const a = G.occurrences(rule, anchor(), span("2026-01-01", middle));
      const b = G.occurrences(rule, anchor(), span(G.addDays(middle, 1), "2026-01-31"));
      assert.deepEqual([...a, ...b], all);
      assert.equal(new Set(all.map((item) => item.key)).size, all.length);
      assert.deepEqual(G.repeat(JSON.parse(JSON.stringify(rule))), rule);
    });
  });

  test("calendar bounds and leap-year month-end schedules remain valid at both ends", () => {
    assert.deepEqual(days(G.occurrences(schedule(), anchor("9999-12-30"), span("9999-12-30", "9999-12-31"))), ["9999-12-30", "9999-12-31"]);
    assert.deepEqual(days(G.occurrences(schedule(), anchor("0001-01-01"), span("0001-01-01", "0001-01-02"))), ["0001-01-01", "0001-01-02"]);
    const last = schedule({ frequency: "month", monthDays: [-1] });
    assert.deepEqual(days(G.occurrences(last, anchor("1900-01-31"), span("1900-01-01", "1900-03-31"))), ["1900-01-31", "1900-02-28", "1900-03-31"]);
  });
});

describe("quotas are calendar buckets, not invented due times", () => {
  test("weekly/monthly quotas clip to their anchor and journey without prorating their target", () => {
    assert.deepEqual(G.quotaSpan(quota({ target: 3 }), anchor(), G.day("2026-01-03")), span("2026-01-01", "2026-01-04"));
    assert.deepEqual(G.quotaSpan(quota({ unit: "month", scope: "journey", target: 8 }), anchor("2024-01-01"), G.day("2024-02-15"), span("2024-02-10", "2024-02-20")), span("2024-02-10", "2024-02-20"));
    assert.deepEqual(G.quotaSpan(quota({ unit: "month" }), anchor("2024-01-01"), G.day("2024-02-15")), span("2024-02-01", "2024-02-29"));
    assert.equal(quota().target, undefined);
    assert.equal(G.quotaSpan(quota({ until: "2026-01-05" }), anchor(), G.day("2026-01-06")), undefined);
    assert.deepEqual(G.quotaSpan(quota({ unit: "day" }), anchor(), G.day("2026-01-03")), span("2026-01-03"));
    assert.throws(() => G.validateRepeatContext(quota(), anchor("2026-01-01", "08:00")), G.ContractError);
    assert.throws(() => quota({ target: 0 }), G.ContractError);
    assert.throws(() => G.occurrences(quota(), anchor(), span("2026-01-01")), G.ContractError);
    assert.throws(() => G.quotaSpan(schedule(), anchor(), G.day("2026-01-01")), G.ContractError);
  });
});

// Ayana's dates and times, all on Temporal (Time, in application/foundation.ts), checked against
// independent oracles: what Date says for UTC arithmetic and stored text, and the graph's own
// clock resolution for local times at daylight-saving changes.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { Application, runtime } from "./support/app.mjs";
import { forAll } from "./support/property.mjs";

const T = Application.Time, G = runtime.Graph;
const ZONES = ["UTC", "Asia/Kolkata", "Asia/Kathmandu", "America/New_York", "Europe/Lisbon", "Australia/Lord_Howe", "Pacific/Chatham", "America/Santiago"];
const DAY = 86_400_000;

describe("Time keeps instants and days as Ayana has always stored them", () => {
  test("an instant's stored text is UTC with milliseconds, as Date wrote it", async () => {
    await forAll((gen) => gen.int(-2_000_000_000_000, 4_000_000_000_000), (ms) => {
      assert.equal(T.iso(ms), new Date(ms).toISOString());
      assert.equal(T.epoch(T.iso(ms)), ms);
      assert.equal(G.instantText(ms), new Date(ms).toISOString());
      assert.equal(G.instantMilliseconds(G.instantText(ms)), ms);
    });
    assert.ok(Number.isNaN(G.instantMilliseconds("2026-10-01")), "a day alone is not an instant");
    assert.ok(Number.isNaN(G.instantMilliseconds("2026-10-01T10:00")), "nor is a time with no offset");
  });

  test("days are counted on the calendar: adding, counting, weeks and weekdays agree with UTC arithmetic", async () => {
    await forAll((gen) => ({ day: gen.date("1970-01-01", "2090-12-31"), n: gen.int(-800, 800) }), ({ day, n }) => {
      const later = new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
      assert.equal(T.addDays(day, n), later);
      assert.equal(G.addDays(day, n), later);
      assert.equal(T.dayDistance(day, later), n);
      assert.equal(G.daysBetween(day, later), n);
      const weekday = (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7 + 1;
      assert.equal(T.weekday(day), weekday);
      assert.equal(G.isoWeekday(day), weekday);
      assert.equal(T.startOfIsoWeek(day), T.addDays(day, 1 - weekday));
    });
    assert.equal(T.exists(2028, 2, 29), true);
    assert.equal(T.exists(2026, 2, 29), false);
    assert.equal(T.exists(2026, 6, 31), false);
  });
});

describe("local times resolve as the graph's clocks do", () => {
  const clock = (day, time, zone) => ({ day, time, zone, disambiguation: "compatible" });

  test("a time skipped at a daylight-saving change moves forward by the gap; a repeated one is the earlier", () => {
    // 02:30 does not happen in New York on 8 March 2026: it is read as 03:30, as a clock value is.
    assert.equal(T.localDateTimeToInstant("2026-03-08T02:30", "America/New_York"), "2026-03-08T07:30:00.000Z");
    // 01:30 happens twice on 1 November 2026: the first, still on daylight time.
    assert.equal(T.localDateTimeToInstant("2026-11-01T01:30", "America/New_York"), "2026-11-01T05:30:00.000Z");
    // Samoa skipped 30 December 2011 entirely.
    assert.equal(T.localDateTimeToInstant("2011-12-30T12:00", "Pacific/Apia"), "2011-12-30T22:00:00.000Z");
    assert.throws(() => T.localDateTimeToInstant("2026-02-30T10:00", "UTC"), RangeError, "a day that does not exist is refused");
  });

  test("any local time, in any zone, is the instant the graph resolves it to", async () => {
    await forAll((gen) => ({ day: gen.date("2000-01-01", "2040-12-31"), hour: gen.int(0, 23), minute: gen.pick([0, 15, 30, 45]), zone: gen.pick(ZONES) }), ({ day, hour, minute, zone }) => {
      const time = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
      const graph = G.resolveClock(clock(day, time, zone)).milliseconds;
      assert.equal(T.localDateTimeToInstant(`${day}T${time}`, zone), new Date(graph).toISOString());
    }, { runs: 300 });
  });

  test("an instant's day in a zone is the day Intl shows there", async () => {
    await forAll((gen) => ({ ms: gen.int(Date.UTC(2000, 0, 1), Date.UTC(2040, 0, 1)), zone: gen.pick(ZONES) }), ({ ms, zone }) => {
      const oracle = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(ms);
      assert.equal(T.dateInTimeZone(ms, zone), oracle);
      assert.equal(T.dateInTimeZone(T.iso(ms), zone), oracle);
      assert.equal(T.dateInTimeZone(Temporal.Instant.fromEpochMilliseconds(ms), zone), oracle);
    });
  });
});

describe("what Ayana shows by day does not depend on the device's own zone", () => {
  test("days, weeks, day names and formatted days read the same on a device in UTC+14 or UTC−11", () => {
    const probe = `
      const { Application: { Time: T } } = await import(${JSON.stringify(new URL("../.build/qa-runtime.mjs", import.meta.url).href)});
      const days = ["2026-03-29", "2026-10-25", "2026-12-31", "2028-02-29"];
      process.stdout.write(JSON.stringify(days.map((day) => [T.addDays(day, 1), T.addDays(day, -1), T.dayDistance("2026-01-01", day), T.startOfIsoWeek(day), T.weekday(day),
        T.formatDay(day, { weekday: "long", day: "numeric", month: "short" }, "en-GB"), T.dateInTimeZone(T.noon(day, "Asia/Kolkata"), "Asia/Kolkata"), T.localDateTimeToInstant(day + "T08:00", "Europe/Lisbon")])));`;
    const run = (zone) => {
      const result = spawnSync(process.execPath, [...process.execArgv, "--input-type=module", "-e", probe], { env: { ...process.env, TZ: zone }, encoding: "utf8", cwd: fileURLToPath(new URL("..", import.meta.url)) });
      assert.equal(result.status, 0, result.stderr);
      return result.stdout;
    };
    const utc = run("UTC");
    assert.equal(run("Pacific/Kiritimati"), utc);
    assert.equal(run("Pacific/Pago_Pago"), utc);
  });
});

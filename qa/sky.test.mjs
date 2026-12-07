// The real sky (HERO.md §6): the sun and moon against an almanac, to the minute; the laws they keep;
// the tithi; the zone cities; the journey's sky. Pure functions; no database.
import assert from "node:assert/strict";
import test, { describe } from "node:test";
import { Application, at, snapshot, trip } from "./support/app.mjs";
import { forAll } from "./support/property.mjs";

const { Astronomy: A } = Application;
const MINUTE = 60000, HOUR = 3600000, DAY = 86400000;

// Reference times: rise and set by the almanac convention (sea-level horizon, standard refraction,
// the upper limb), and the moon's quarters. Recorded once from Astronomy Engine 2.1.19, which is
// validated against JPL Horizons and the US Naval Observatory; the USNO's own tables were not
// reachable from where this was written. Null: the body does not rise (or set) that day.
const ALMANAC = {"source":"Astronomy Engine 2.1.19","rows":[{"name":"London","lat":51.5074,"lon":-0.1278,"from":"2026-01-15T00:00:00Z","sunrise":"2026-01-15T07:59:25Z","sunset":"2026-01-15T16:20:48Z","moonrise":"2026-01-15T06:00:17Z","moonset":"2026-01-15T12:39:35Z"},{"name":"London","lat":51.5074,"lon":-0.1278,"from":"2026-03-20T00:00:00Z","sunrise":"2026-03-20T06:03:23Z","sunset":"2026-03-20T18:13:30Z","moonrise":"2026-03-20T06:16:35Z","moonset":"2026-03-20T20:35:21Z"},{"name":"London","lat":51.5074,"lon":-0.1278,"from":"2026-06-21T00:00:00Z","sunrise":"2026-06-21T03:43:08Z","sunset":"2026-06-21T20:21:30Z","moonrise":"2026-06-21T11:40:29Z","moonset":"2026-06-21T23:45:54Z"},{"name":"London","lat":51.5074,"lon":-0.1278,"from":"2026-09-23T00:00:00Z","sunrise":"2026-09-23T05:48:06Z","sunset":"2026-09-23T17:56:40Z","moonrise":"2026-09-23T16:50:44Z","moonset":"2026-09-23T01:38:57Z"},{"name":"London","lat":51.5074,"lon":-0.1278,"from":"2026-12-21T00:00:00Z","sunrise":"2026-12-21T08:03:42Z","sunset":"2026-12-21T15:53:25Z","moonrise":"2026-12-21T13:08:54Z","moonset":"2026-12-21T05:07:05Z"},{"name":"London","lat":51.5074,"lon":-0.1278,"from":"2027-05-04T00:00:00Z","sunrise":"2027-05-04T04:27:28Z","sunset":"2027-05-04T19:28:14Z","moonrise":"2027-05-04T03:10:41Z","moonset":"2027-05-04T17:29:58Z"},{"name":"New York","lat":40.7128,"lon":-74.006,"from":"2026-01-15T05:00:00Z","sunrise":"2026-01-15T12:17:51Z","sunset":"2026-01-15T21:53:25Z","moonrise":"2026-01-15T10:07:18Z","moonset":"2026-01-15T18:46:01Z"},{"name":"New York","lat":40.7128,"lon":-74.006,"from":"2026-03-20T05:00:00Z","sunrise":"2026-03-20T10:59:17Z","sunset":"2026-03-20T23:08:11Z","moonrise":"2026-03-20T11:31:55Z","moonset":"2026-03-21T01:24:21Z"},{"name":"New York","lat":40.7128,"lon":-74.006,"from":"2026-06-21T05:00:00Z","sunrise":"2026-06-21T09:25:03Z","sunset":"2026-06-22T00:30:42Z","moonrise":"2026-06-21T16:49:31Z","moonset":"2026-06-22T04:50:34Z"},{"name":"New York","lat":40.7128,"lon":-74.006,"from":"2026-09-23T05:00:00Z","sunrise":"2026-09-23T10:44:37Z","sunset":"2026-09-23T22:51:20Z","moonrise":"2026-09-23T21:27:25Z","moonset":"2026-09-23T07:18:55Z"},{"name":"New York","lat":40.7128,"lon":-74.006,"from":"2026-12-21T05:00:00Z","sunrise":"2026-12-21T12:16:33Z","sunset":"2026-12-21T21:31:49Z","moonrise":"2026-12-21T19:00:03Z","moonset":"2026-12-21T09:34:43Z"},{"name":"New York","lat":40.7128,"lon":-74.006,"from":"2027-05-04T05:00:00Z","sunrise":"2027-05-04T09:51:09Z","sunset":"2027-05-04T23:55:07Z","moonrise":"2027-05-04T08:26:36Z","moonset":"2027-05-04T22:17:52Z"},{"name":"Hampi","lat":15.335,"lon":76.46,"from":"2026-01-14T19:00:00Z","sunrise":"2026-01-15T01:24:01Z","sunset":"2026-01-15T12:43:02Z","moonrise":"2026-01-14T22:25:18Z","moonset":"2026-01-15T09:41:53Z"},{"name":"Hampi","lat":15.335,"lon":76.46,"from":"2026-03-19T19:00:00Z","sunrise":"2026-03-20T00:58:31Z","sunset":"2026-03-20T13:05:00Z","moonrise":"2026-03-20T01:37:59Z","moonset":"2026-03-20T14:22:58Z"},{"name":"Hampi","lat":15.335,"lon":76.46,"from":"2026-06-20T19:00:00Z","sunrise":"2026-06-21T00:24:47Z","sunset":"2026-06-21T13:27:03Z","moonrise":"2026-06-21T06:23:40Z","moonset":"2026-06-21T18:43:59Z"},{"name":"Hampi","lat":15.335,"lon":76.46,"from":"2026-09-22T19:00:00Z","sunrise":"2026-09-23T00:43:15Z","sunset":"2026-09-23T12:49:44Z","moonrise":"2026-09-23T10:37:48Z","moonset":"2026-09-22T21:35:43Z"},{"name":"Hampi","lat":15.335,"lon":76.46,"from":"2026-12-20T19:00:00Z","sunrise":"2026-12-21T01:15:30Z","sunset":"2026-12-21T12:28:43Z","moonrise":"2026-12-21T09:41:08Z","moonset":"2026-12-20T22:04:04Z"},{"name":"Hampi","lat":15.335,"lon":76.46,"from":"2027-05-03T19:00:00Z","sunrise":"2027-05-04T00:29:34Z","sunset":"2027-05-04T13:12:35Z","moonrise":"2027-05-03T22:34:18Z","moonset":"2027-05-04T11:18:36Z"},{"name":"Quito","lat":-0.1807,"lon":-78.4678,"from":"2026-01-15T05:00:00Z","sunrise":"2026-01-15T11:19:23Z","sunset":"2026-01-15T23:27:17Z","moonrise":"2026-01-15T08:33:00Z","moonset":"2026-01-15T20:58:52Z"},{"name":"Quito","lat":-0.1807,"lon":-78.4678,"from":"2026-03-20T05:00:00Z","sunrise":"2026-03-20T11:17:59Z","sunset":"2026-03-20T23:24:29Z","moonrise":"2026-03-20T12:27:50Z","moonset":"2026-03-21T00:51:34Z"},{"name":"Quito","lat":-0.1807,"lon":-78.4678,"from":"2026-06-21T05:00:00Z","sunrise":"2026-06-21T11:12:23Z","sunset":"2026-06-21T23:19:04Z","moonrise":"2026-06-21T17:03:34Z","moonset":null},{"name":"Quito","lat":-0.1807,"lon":-78.4678,"from":"2026-09-23T05:00:00Z","sunrise":"2026-09-23T11:02:56Z","sunset":"2026-09-23T23:09:24Z","moonrise":"2026-09-23T20:59:01Z","moonset":"2026-09-23T08:36:03Z"},{"name":"Quito","lat":-0.1807,"lon":-78.4678,"from":"2026-12-21T05:00:00Z","sunrise":"2026-12-21T11:07:57Z","sunset":"2026-12-21T23:16:07Z","moonrise":"2026-12-21T20:55:40Z","moonset":"2026-12-21T08:23:03Z"},{"name":"Quito","lat":-0.1807,"lon":-78.4678,"from":"2027-05-04T05:00:00Z","sunrise":"2027-05-04T11:07:26Z","sunset":"2027-05-04T23:13:52Z","moonrise":"2027-05-04T09:23:20Z","moonset":"2027-05-04T21:45:43Z"},{"name":"Sydney","lat":-33.8688,"lon":151.2093,"from":"2026-01-14T14:00:00Z","sunrise":"2026-01-14T18:59:28Z","sunset":"2026-01-15T09:08:59Z","moonrise":"2026-01-14T15:20:52Z","moonset":"2026-01-15T06:32:08Z"},{"name":"Sydney","lat":-33.8688,"lon":151.2093,"from":"2026-03-19T14:00:00Z","sunrise":"2026-03-19T19:57:57Z","sunset":"2026-03-20T08:06:56Z","moonrise":"2026-03-19T20:55:41Z","moonset":"2026-03-20T08:33:47Z"},{"name":"Sydney","lat":-33.8688,"lon":151.2093,"from":"2026-06-20T14:00:00Z","sunrise":"2026-06-20T20:59:58Z","sunset":"2026-06-21T06:53:47Z","moonrise":"2026-06-21T01:24:58Z","moonset":"2026-06-21T13:38:53Z"},{"name":"Sydney","lat":-33.8688,"lon":151.2093,"from":"2026-09-22T14:00:00Z","sunrise":"2026-09-22T19:43:57Z","sunset":"2026-09-23T07:51:55Z","moonrise":"2026-09-23T04:24:45Z","moonset":"2026-09-22T17:41:42Z"},{"name":"Sydney","lat":-33.8688,"lon":151.2093,"from":"2026-12-20T14:00:00Z","sunrise":"2026-12-20T18:40:37Z","sunset":"2026-12-21T09:05:25Z","moonrise":"2026-12-21T06:05:50Z","moonset":"2026-12-20T15:29:22Z"},{"name":"Sydney","lat":-33.8688,"lon":151.2093,"from":"2027-05-03T14:00:00Z","sunrise":"2027-05-03T20:31:35Z","sunset":"2027-05-04T07:12:02Z","moonrise":"2027-05-03T17:55:18Z","moonset":"2027-05-04T05:29:05Z"},{"name":"Tromsø","lat":69.6492,"lon":18.9553,"from":"2026-01-14T23:00:00Z","sunrise":"2026-01-15T10:29:04Z","sunset":"2026-01-15T11:18:45Z","moonrise":null,"moonset":null},{"name":"Tromsø","lat":69.6492,"lon":18.9553,"from":"2026-03-19T23:00:00Z","sunrise":"2026-03-20T04:43:55Z","sunset":"2026-03-20T17:01:31Z","moonrise":"2026-03-20T04:09:00Z","moonset":"2026-03-20T20:42:53Z"},{"name":"Tromsø","lat":69.6492,"lon":18.9553,"from":"2026-06-20T23:00:00Z","sunrise":null,"sunset":null,"moonrise":"2026-06-21T10:17:49Z","moonset":"2026-06-21T22:13:39Z"},{"name":"Tromsø","lat":69.6492,"lon":18.9553,"from":"2026-09-22T23:00:00Z","sunrise":"2026-09-23T04:27:52Z","sunset":"2026-09-23T16:43:07Z","moonrise":"2026-09-23T17:08:58Z","moonset":null},{"name":"Tromsø","lat":69.6492,"lon":18.9553,"from":"2026-12-20T23:00:00Z","sunrise":null,"sunset":null,"moonrise":null,"moonset":null},{"name":"Tromsø","lat":69.6492,"lon":18.9553,"from":"2027-05-03T23:00:00Z","sunrise":"2027-05-04T01:05:08Z","sunset":"2027-05-04T20:21:32Z","moonrise":"2027-05-04T00:59:47Z","moonset":"2027-05-04T17:37:25Z"},{"name":"Reykjavík","lat":64.1466,"lon":-21.9426,"from":"2026-01-15T01:00:00Z","sunrise":"2026-01-15T10:54:50Z","sunset":"2026-01-15T16:20:08Z","moonrise":null,"moonset":null},{"name":"Reykjavík","lat":64.1466,"lon":-21.9426,"from":"2026-03-20T01:00:00Z","sunrise":"2026-03-20T07:28:37Z","sunset":"2026-03-20T19:43:25Z","moonrise":"2026-03-20T07:13:40Z","moonset":"2026-03-20T22:58:16Z"},{"name":"Reykjavík","lat":64.1466,"lon":-21.9426,"from":"2026-06-21T01:00:00Z","sunrise":"2026-06-21T02:55:19Z","sunset":"2026-06-22T00:03:50Z","moonrise":"2026-06-21T13:13:36Z","moonset":"2026-06-21T01:11:17Z"},{"name":"Reykjavík","lat":64.1466,"lon":-21.9426,"from":"2026-09-23T01:00:00Z","sunrise":"2026-09-23T07:13:33Z","sunset":"2026-09-23T19:25:03Z","moonrise":"2026-09-23T19:07:24Z","moonset":"2026-09-23T02:01:08Z"},{"name":"Reykjavík","lat":64.1466,"lon":-21.9426,"from":"2026-12-21T01:00:00Z","sunrise":"2026-12-21T11:22:16Z","sunset":"2026-12-21T15:29:26Z","moonrise":"2026-12-21T12:32:11Z","moonset":"2026-12-21T08:41:34Z"},{"name":"Reykjavík","lat":64.1466,"lon":-21.9426,"from":"2027-05-04T01:00:00Z","sunrise":"2027-05-04T04:50:41Z","sunset":"2027-05-04T22:00:50Z","moonrise":"2027-05-04T04:06:21Z","moonset":"2027-05-04T19:51:52Z"}],"phases":[[180,"2026-01-03T10:03:26Z"],[270,"2026-01-10T15:49:02Z"],[0,"2026-01-18T19:52:39Z"],[90,"2026-01-26T04:47:56Z"],[180,"2026-02-01T22:09:49Z"],[270,"2026-02-09T12:43:45Z"],[0,"2026-02-17T12:01:47Z"],[90,"2026-02-24T12:28:08Z"],[180,"2026-03-03T11:38:32Z"],[270,"2026-03-11T09:39:07Z"],[0,"2026-03-19T01:24:05Z"],[90,"2026-03-25T19:18:16Z"],[180,"2026-04-02T02:12:36Z"],[270,"2026-04-10T04:52:18Z"],[0,"2026-04-17T11:52:21Z"],[90,"2026-04-24T02:32:17Z"]]};

// The US Naval Observatory's own almanac (aa.usno.navy.mil, API 4.0.1), as published: times to the minute, UT.
// A published minute stands for anything within half a minute of it, so ours must fall within 90 s of it.
const USNO = [
  { name: "London", lat: 51.5074, lon: -0.1278, day: "2026-06-21", sunrise: "03:43", noon: "12:02", sunset: "20:22", moonrise: "11:41", moonset: "23:46", phase: [90, "21:55"] },
  { name: "New York", lat: 40.7128, lon: -74.006, day: "2026-01-15", sunrise: "12:18", noon: "17:05", sunset: "21:53", moonrise: "10:07", moonset: "18:46", phase: [0, "2026-01-18T19:52"] },
];

const t = (iso) => Date.parse(iso);
const near = (actual, expected, what) => assert.ok(Math.abs(actual - expected) <= MINUTE, `${what}: ${new Date(actual).toISOString()} vs ${new Date(expected).toISOString()}`);

describe("against the almanac", () => {
  for (const row of ALMANAC.rows) {
    test(`${row.name}, the day from ${row.from}: rise and set within a minute`, () => {
      const from = t(row.from), to = from + DAY;
      // Look a little wider than the day so an event at its edge is found, then match by direction.
      const sun = A.sunEvents(from - HOUR, to + HOUR, row.lat, row.lon);
      const moon = A.moonEvents(from - HOUR, to + HOUR, row.lat, row.lon);
      for (const [what, events, rising, expected] of [["sunrise", sun, true, row.sunrise], ["sunset", sun, false, row.sunset], ["moonrise", moon, true, row.moonrise], ["moonset", moon, false, row.moonset]]) {
        const ours = events.filter((e) => e.rising === rising);
        if (expected) {
          const hit = ours.map((e) => e.at).sort((a, b) => Math.abs(a - t(expected)) - Math.abs(b - t(expected)))[0];
          assert.ok(hit !== undefined, `${what} missing`);
          near(hit, t(expected), what);
        } else {
          assert.ok(!ours.some((e) => e.at > from + 2 * MINUTE && e.at < to - 2 * MINUTE), `no ${what} expected`);
        }
      }
    });
  }

  test("the moon's new, first quarter, full and last quarter fall within a minute", () => {
    for (const [degrees, when] of ALMANAC.phases) near(A.whenElongation(degrees, t(when) - 2 * DAY), t(when), `${degrees}°`);
  });

  test("the sky's stage follows the sun's height", () => {
    assert.deepEqual([10, 2, -0.5, -3, -9, -15, -30].map(A.skyStage), ["day", "golden", "golden", "civil", "nautical", "astronomical", "night"]);
  });
});

describe("against the US Naval Observatory", () => {
  for (const row of USNO) {
    test(`${row.name}, ${row.day}: as the USNO publishes it, to the minute`, () => {
      const from = t(`${row.day}T00:00:00Z`), to = from + DAY, at = (hm) => t(`${row.day}T${hm}:00Z`);
      const close = (ms, hm, what) => assert.ok(Math.abs(ms - at(hm)) <= 90000, `${what}: ${new Date(ms).toISOString()} vs ${hm}`);
      const sun = A.sunEvents(from, to, row.lat, row.lon), moon = A.moonEvents(from, to, row.lat, row.lon);
      close(sun.find((e) => e.rising).at, row.sunrise, "sunrise");
      close(sun.find((e) => !e.rising).at, row.sunset, "sunset");
      close(A.solarNoon(from, to, row.lat, row.lon), row.noon, "solar noon");
      close(moon.find((e) => e.rising).at, row.moonrise, "moonrise");
      close(moon.find((e) => !e.rising).at, row.moonset, "moonset");
      const phaseAt = row.phase[1].includes("T") ? t(`${row.phase[1]}:00Z`) : at(row.phase[1]);
      assert.ok(Math.abs(A.whenElongation(row.phase[0], phaseAt - 2 * DAY) - phaseAt) <= 90000, "phase");
    });
  }
});

describe("laws", () => {
  test("rise comes before solar noon, and noon before set, wherever the sun does both", async () => {
    await forAll((gen) => ({ lat: gen.int(-60, 60), lon: gen.int(-180, 180), day: gen.int(0, 3650) }), ({ lat, lon, day }) => {
      const from = Date.UTC(2020, 0, 1) + day * DAY - (lon / 15) * HOUR, to = from + DAY;
      const events = A.sunEvents(from, to, lat, lon), noon = A.solarNoon(from, to, lat, lon);
      const rise = events.find((e) => e.rising)?.at, set = events.find((e) => !e.rising)?.at;
      if (rise === undefined || set === undefined || noon === undefined || set < rise) return;
      assert.ok(rise < noon && noon < set);
    });
  });

  test("the lit fraction stays between 0 and 1 and changes smoothly, minute to minute", async () => {
    await forAll((gen) => gen.int(0, 3650 * 24), (hour) => {
      const ms = Date.UTC(2020, 0, 1) + hour * HOUR;
      const a = A.moonAt(ms, 0, 0).lit, b = A.moonAt(ms + MINUTE, 0, 0).lit;
      assert.ok(a >= 0 && a <= 1 && Math.abs(a - b) < 0.001);
    });
  });

  test("the tithi always advances, one at a time, through all thirty", () => {
    let last = A.tithiAt(Date.UTC(2026, 0, 1)).index, steps = 0;
    for (let ms = Date.UTC(2026, 0, 1); ms < Date.UTC(2026, 1, 1); ms += 2 * HOUR) {
      const index = A.tithiAt(ms).index;
      if (index !== last) { assert.equal(index, (last + 1) % 30); steps += 1; }
      last = index;
    }
    assert.ok(steps >= 29);
  });

  test("a tithi ends when the next begins", () => {
    const now = Date.UTC(2026, 9, 3, 6), tithi = A.tithiAt(now);
    assert.ok(tithi.ends !== undefined && tithi.ends > now);
    assert.equal(A.tithiAt(tithi.ends - MINUTE).index, tithi.index);
    assert.equal(A.tithiAt(tithi.ends + MINUTE).index, (tithi.index + 1) % 30);
  });

  test("the tithi's names run Shukla Pratipada to Purnima, then Krishna Pratipada to Amavasya", () => {
    assert.deepEqual([0, 10, 14, 15, 28, 29].map(A.tithiName), ["Shukla Pratipada", "Shukla Ekadashi", "Purnima", "Krishna Pratipada", "Krishna Chaturdashi", "Amavasya"]);
  });

  test("a crescent's bright limb faces the sun", () => {
    // Two days after a new moon, in the evening: the sun is below the western horizon, so the lit side faces west (position angle 180–360 from north through east).
    const crescent = A.moonAt(Date.UTC(2026, 9, 12, 13, 10), 15.335, 76.46);
    assert.ok(crescent.waxing && crescent.lit < 0.15 && crescent.brightLimb > 180);
  });

  test("showers are found near their peaks, and only then", () => {
    assert.equal(A.showerAt(Date.UTC(2026, 7, 12, 20))?.name, "Perseids");
    assert.equal(A.showerAt(Date.UTC(2026, 7, 12, 20))?.atPeak, true);
    assert.equal(A.showerAt(Date.UTC(2026, 2, 1)), undefined);
  });
});

describe("where the sky comes from", () => {
  test("every time zone the browser knows has a city, or is a plain offset", () => {
    for (const zone of Intl.supportedValuesOf("timeZone")) {
      const place = Application.skyPlace({ timeZone: zone });
      assert.ok(place.approximate && Number.isFinite(place.latitude) && Number.isFinite(place.longitude), zone);
      if (!/^(UTC|Etc\/)/.test(zone)) assert.ok(place.name, `${zone} has a city`);
    }
  });

  test("a zone's city is its own principal city, and old names follow their zone", () => {
    assert.equal(Application.zoneCity("Europe/Oslo")?.name, "Oslo");
    assert.deepEqual(Application.zoneCity("Asia/Calcutta"), Application.zoneCity("Asia/Kolkata"));
    assert.ok(Math.abs((Application.zoneCity("Asia/Kolkata")?.latitude ?? 0) - 22.53) < 0.01);
  });

  test("a zone with no city puts the sun's noon at local noon", () => {
    assert.equal(Application.skyPlace({ timeZone: "Etc/GMT-5" }).longitude, 75);
  });
});

describe("the journey's sky", () => {
  const sky = (zone, iso, phase = "away", endDate = "2026-10-08") => Application.selectSky({ id: "trip-sky", timeZone: zone, endDate }, Temporal.Instant.from(iso), phase);

  test("polar day and polar night say so", () => {
    assert.equal(sky("Arctic/Longyearbyen", "2026-06-21T12:00:00Z").polar, "day");
    assert.equal(sky("Arctic/Longyearbyen", "2026-12-21T12:00:00Z").polar, "night");
    assert.equal(sky("Asia/Kolkata", "2026-06-21T12:00:00Z").polar, undefined);
  });

  test("today's times fall within today there, in order", () => {
    const s = sky("Asia/Kolkata", "2026-10-03T10:30:00Z");
    assert.ok(s.day.start < s.sunrise && s.sunrise < s.solarNoon && s.solarNoon < s.sunset && s.sunset < s.day.end);
    assert.equal(s.stage, "day");
  });

  test("a finished journey keeps the moon of its last night, at its highest, or none", () => {
    const after = sky("Asia/Kolkata", "2026-10-30T10:00:00Z", "after", "2026-10-26");
    assert.ok(after.lastNight && after.lastNight.moon.lit > 0.95);
    // The moon two nights before new is up only near dawn, low; still above 2° by the rule, or absent.
    assert.equal(sky("Asia/Kolkata", "2026-10-03T10:30:00Z").lastNight, undefined);
  });

  test("the journey's model carries its sky", () => {
    const model = Application.selectJourney(snapshot(), trip({ timeZone: "Asia/Tokyo" }), Temporal.Instant.from("2026-10-11T16:00:00Z"), { allTripItems: [] });
    assert.equal(model.sky.place.name, "Tokyo");
  });
});

describe("the land and its seasons", () => {
  const L = Application;
  const land = (climate, extra = {}) => L.landFacts({ form: "hills", high: false, climate, sea: false, ...extra });

  test("the dress follows the climate type", () => {
    assert.deepEqual(["BWh", "BSh", "Am", "Cfb", "Dfc", "ET"].map((c) => L.dressOf(c)), ["desert", "dry", "tropical", "green", "cold", "cold"]);
  });

  test("boulders only on dry hills that are not high; terraces never from facts", () => {
    assert.equal(land("BSh").boulders, true);
    assert.equal(land("BSh", { high: true }).boulders, false);
    assert.equal(land("Cfb").boulders, false);
    assert.equal(land("Cwb").terraces, false);
  });

  test("seasons by climate: a monsoon in July, snow only when cold or high, none at the equator", () => {
    assert.equal(L.seasonAt(land("Am"), 19, 7), "wet");
    assert.equal(L.seasonAt(land("Am"), 19, 4), "hot");
    assert.equal(L.seasonAt(land("Af"), 1, 7), undefined);
    assert.equal(L.seasonAt(land("Cwb", { high: true }), 31, 1), "snow");
    assert.equal(L.seasonAt(land("Cwb"), 31, 1), undefined);
    assert.equal(L.seasonAt(land("Cfa"), 35, 11), "autumn");
    assert.equal(L.seasonAt(land("BWh"), 27, 6), "hot");
  });

  test("below the equator, the seasons come six months on", () => {
    assert.equal(L.seasonAt(land("Cfa"), -34, 4), "autumn");
    assert.equal(L.seasonAt(land("Dfc"), -50, 7), "snow");
  });

  test("rain and snow fall only in their season, on most of its days, the same for everyone", () => {
    const days = (climate, extra, lat, month) => Array.from({ length: 28 }, (_, d) => L.fallsOn(land(climate, extra), lat, 73, `2026-${String(month).padStart(2, "0")}-${String(d + 1).padStart(2, "0")}`));
    assert.ok(days("BWh", {}, 27, 7).every((x) => x === undefined), "never in a desert");
    const monsoon = days("Am", {}, 19, 7).filter((x) => x === "rain").length;
    assert.ok(monsoon >= 18 && monsoon <= 28, `${monsoon} wet days of 28 at the monsoon's height`);
    assert.ok(days("Dfc", {}, 60, 1).every((x) => x !== "rain"), "snow, not rain, in a cold winter");
    assert.deepEqual(days("Am", {}, 19, 7), days("Am", {}, 19, 7));
  });

  test("a journey always gets the same imagined land, and all six are used", () => {
    assert.deepEqual(L.imaginedLand("trip-a"), L.imaginedLand("trip-a"));
    const seen = new Set(Array.from({ length: 200 }, (_, i) => L.imaginedLand(`trip-${i}`).imagined));
    assert.equal(seen.size, 6);
  });
});

describe("the hero's picture", async () => {
  const { drawHero } = await import("./support/app.mjs").then((m) => m.runtime);
  const PHASES = ["before", "away", "return", "after"];
  const ZONES = ["Asia/Kolkata", "Australia/Sydney", "Europe/Oslo", "Arctic/Longyearbyen", "America/Argentina/Ushuaia", "UTC"];

  test("draws completely for any journey, land, hour, place and size: no gaps in the numbers", async () => {
    await forAll((gen) => ({ i: gen.int(0, 199), hour: gen.int(0, 8759), zone: ZONES[gen.int(0, ZONES.length - 1)], phase: PHASES[gen.int(0, 3)], width: gen.int(300, 1100), card: gen.bool(), days: gen.int(1, 150) }), ({ i, hour, zone, phase, width, card, days }) => {
      const now = Temporal.Instant.fromEpochMilliseconds(Date.UTC(2026, 0, 1) + hour * HOUR);
      const start = new Date(now.epochMilliseconds + (phase === "before" ? 5 : phase === "after" ? -days - 3 : -1) * DAY).toISOString().slice(0, 10);
      const end = new Date(Date.parse(start) + (days - 1) * DAY).toISOString().slice(0, 10);
      const t = trip({ id: `trip-${i}`, timeZone: zone, startDate: start, endDate: end });
      const sky = Application.selectSky(t, now, phase);
      const journey = { trip: t, phase, today: now.toString().slice(0, 10), dayCount: days, dayNumber: 2, daysUntil: 5, daysSince: 3, localHour: hour % 24, localMinute: 0, sky };
      const picture = drawHero(journey, { width, height: card ? 260 : 340, compact: card, still: hour % 2 === 0 });
      assert.ok(!/NaN|undefined|Infinity/.test(picture.svg), "every number is a number");
      assert.ok(picture.svg.startsWith("<svg") && /<\/(svg|div)>$/.test(picture.svg));
      assert.match(picture.ink, /^#/);
    }, { runs: 60 });
  });

  test("the same moment draws the same picture", () => {
    const t = trip({ id: "trip-same", timeZone: "Asia/Kolkata" });
    const now = Temporal.Instant.from("2026-10-03T12:00:00Z");
    const journey = { trip: t, phase: "away", today: "2026-10-03", dayCount: 6, dayNumber: 2, localHour: 17, localMinute: 30, sky: Application.selectSky(t, now, "away") };
    assert.equal(drawHero(journey, { width: 354, height: 340, still: true }).svg, drawHero(journey, { width: 354, height: 340, still: true }).svg);
  });
});

describe("the sky of memories", async () => {
  const { memoryStars } = await import("./support/app.mjs").then((m) => m.runtime);
  const memory = (into, final = false) => ({ id: `m${into}`, content: "x", at: "2026-10-01T00:00:00.000Z", final, into });

  test("a star for each entry while there are fifteen or fewer, the final reflection brightest-placed last", () => {
    const { stars, grouped } = memoryStars([memory(0.7), memory(1.2), memory(2.9), memory(6, true)], 6);
    assert.equal(grouped, false);
    assert.equal(stars.length, 4);
    assert.ok(stars[3].final);
  });

  test("beyond fifteen, one star a week (a month past four months), brighter where more was written, the final reflection its own", () => {
    const weeks = memoryStars([...Array.from({ length: 30 }, (_, i) => memory(i * 2 + 0.5)), memory(60, true)], 60);
    assert.equal(weeks.grouped, true);
    assert.ok(weeks.stars.every((star) => star.final || star.group?.days === 7));
    assert.equal(weeks.stars.filter((star) => !star.final).reduce((sum, star) => sum + star.entries.length, 0), 30, "every entry is in a week");
    assert.ok(weeks.stars.at(-1).final);
    const months = memoryStars(Array.from({ length: 40 }, (_, i) => memory(i * 4)), 160);
    assert.ok(months.stars.every((star) => star.group?.days === 30));
  });

  test("a finished journey's model carries its journal, placed along it in order", () => {
    const t = trip({ startDate: "2026-09-01", endDate: "2026-09-06", timeZone: "Asia/Kolkata" });
    const entries = [
      { id: "b", tripId: t.id, type: "journal", content: "second", occurredAt: "2026-09-03T04:30:00.000Z", createdAt: at, updatedAt: at },
      { id: "a", tripId: t.id, type: "journal", content: "first", occurredAt: "2026-09-01T12:30:00.000Z", createdAt: at, updatedAt: at },
      { id: "c", tripId: t.id, type: "final-reflection", content: "home", occurredAt: "2026-09-20T12:30:00.000Z", createdAt: at, updatedAt: at },
    ];
    const memories = Application.selectMemories(entries, t, "Asia/Kolkata");
    assert.deepEqual(memories.map((m) => m.content), ["first", "second", "home"]);
    assert.ok(Math.abs(memories[0].into - (18 / 24)) < 0.01, "6 pm on the first day");
    assert.equal(memories[2].into, 6, "a reflection written at home sits at the journey's end");
  });
});

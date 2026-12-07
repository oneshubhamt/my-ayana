// Studies of the hero (HERO.md): the app's own drawing of places whose land facts are given by hand,
// as Ayana's world will give them (stage 6), at fixed instants, written as one page to look at and
// compare with the prototype's reference screenshots (prototypes/reference/).
//
//   npm run build && node qa/hero-studies.mjs [out.html]      then open the page in a browser
//
// It is a picture to look at, not a test: the looks test (browser/looks.mjs) keeps the app's own screens.
import fs from "node:fs";
import { Application, drawHero } from "../.build/qa-runtime.mjs";

const PLACES = {
  hampi: { name: "Hampi", lat: 15.335, lon: 76.46, tz: "Asia/Kolkata", land: { form: "hills", high: false, climate: "BSh", sea: false } },
  jaisalmer: { name: "Jaisalmer", lat: 26.9157, lon: 70.9083, tz: "Asia/Kolkata", land: { form: "plains", high: false, climate: "BWh", sea: false } },
  munnar: { name: "Munnar", lat: 10.0889, lon: 77.0595, tz: "Asia/Kolkata", land: { form: "hills", high: false, climate: "Am", sea: false }, extra: { terraces: true } },
  palolem: { name: "Palolem", lat: 15.01, lon: 74.023, tz: "Asia/Kolkata", land: { form: "plains", high: false, climate: "Am", sea: true } },
  shimla: { name: "Shimla", lat: 31.1048, lon: 77.1734, tz: "Asia/Kolkata", land: { form: "mountains", high: true, climate: "Cwb", sea: false, built: "town" } },
  leh: { name: "Leh", lat: 34.1526, lon: 77.5771, tz: "Asia/Kolkata", land: { form: "mountains", high: true, climate: "BWk", sea: false, built: "town" } },
  mumbai: { name: "Mumbai", lat: 19.076, lon: 72.8777, tz: "Asia/Kolkata", land: { form: "plains", high: false, climate: "Am", sea: true, built: "mega", density: "dense", height: "tall" } },
  dubai: { name: "Dubai", lat: 25.2048, lon: 55.2708, tz: "Asia/Dubai", land: { form: "plains", high: false, climate: "BWh", sea: true, built: "large", density: "spread", height: "tall" } },
  kyoto: { name: "Kyoto", lat: 35.0116, lon: 135.7681, tz: "Asia/Tokyo", land: { form: "hills", high: false, climate: "Cfa", sea: false, built: "large", density: "dense", height: "low" } },
  oslo: { name: "Oslo", lat: 59.9139, lon: 10.7522, tz: "Europe/Oslo", land: { form: "hills", high: false, climate: "Dfb", sea: true, built: "city", density: "spread", height: "low" } },
  zermatt: { name: "Zermatt", lat: 46.0207, lon: 7.7491, tz: "Europe/Zurich", land: { form: "mountains", high: true, climate: "Dfc", sea: false, built: "town" } },
  tromso: { name: "Tromsø", lat: 69.6492, lon: 18.9553, tz: "Europe/Oslo", land: { form: "mountains", high: true, climate: "Dfc", sea: true, built: "town" } },
  sydney: { name: "Sydney", lat: -33.8688, lon: 151.2093, tz: "Australia/Sydney", land: { form: "plains", high: false, climate: "Cfa", sea: true, built: "large" } },
};

// The prototype's scenes (prototypes/reference/shoot.cjs): the same place, date and local time.
const SCENES = [
  ["hampi-noon", "hampi", "2026-10-03", "12:10"], ["hampi-golden", "hampi", "2026-10-03", "17:40"], ["hampi-full-moon", "hampi", "2026-10-26", "23:30"],
  ["hampi-crescent", "hampi", "2026-10-12", "18:40"], ["tromso-midnight-sun", "tromso", "2026-06-21", "00:30"], ["sydney-morning", "sydney", "2026-01-15", "08:00"],
  ["mumbai-day", "mumbai", "2026-10-03", "11:00"], ["mumbai-dusk", "mumbai", "2026-10-03", "18:40"], ["mumbai-night", "mumbai", "2026-10-03", "22:00"],
  ["dubai-day", "dubai", "2026-10-03", "11:00"], ["kyoto-day", "kyoto", "2026-11-20", "11:00"], ["kyoto-night", "kyoto", "2026-11-20", "22:00"],
  ["oslo-day", "oslo", "2026-05-20", "13:00"], ["jaisalmer-heat", "jaisalmer", "2026-05-20", "13:00"], ["munnar-monsoon", "munnar", "2026-07-20", "07:00"],
  ["palolem-wet-night", "palolem", "2026-10-02", "21:00"], ["shimla-spring", "shimla", "2026-04-10", "16:30"], ["shimla-monsoon", "shimla", "2026-08-06", "16:00"],
  ["leh-day", "leh", "2026-09-10", "10:00"], ["zermatt-snow", "zermatt", "2026-01-15", "14:00"], ["hampi-monsoon", "hampi", "2026-07-20", "16:30"],
];

const out = process.argv[2] ?? ".build/hero-studies.html";
const addDays = (date, n) => new Date(Date.parse(`${date}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

export function study(key, date, time, { phase = "away", width = 354, height = 340, compact = false, still = true } = {}) {
  const p = PLACES[key];
  const now = Temporal.Instant.from(Application.Time.localDateTimeToInstant(`${date}T${time}`, p.tz));
  const start = phase === "before" ? addDays(date, 12) : phase === "after" ? addDays(date, -8) : addDays(date, -1);
  const trip = { id: `study-${key}-${date}-${time}`, name: p.name, timeZone: p.tz, startDate: start, endDate: addDays(start, 5) };
  const place = { latitude: p.lat, longitude: p.lon, source: "name", approximate: false, name: p.name, timeZone: p.tz };
  const land = { ...Application.landFacts(p.land), ...(p.extra ?? {}) };
  const sky = Application.selectSky(trip, now, phase, { place, land });
  const [hour, minute] = time.split(":").map(Number);
  const journey = {
    trip, phase, today: date, dayCount: 6, localHour: hour, localMinute: minute, sky,
    ...(phase === "away" ? { dayNumber: 2 } : {}), ...(phase === "before" ? { daysUntil: 12 } : {}), ...(phase === "after" ? { daysSince: 3 } : {}),
  };
  return drawHero(journey, { width, height, compact, still });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const cards = SCENES.map(([name, key, date, time]) => {
    const picture = study(key, date, time);
    return `<figure><div class="hero" style="width:354px;height:340px">${picture.svg}<div class="words" style="color:${picture.ink};${picture.shade ? `text-shadow:${picture.shade}` : ""}"><i>Day 2 of 6 · ${time} there</i><b>${PLACES[key].name}</b></div></div><figcaption>${name} · ${picture.scene.season ?? "no season"}${picture.scene.sky.falling ? ` · ${picture.scene.sky.falling}` : ""}</figcaption></figure>`;
  });
  fs.writeFileSync(out, `<!doctype html><meta charset="utf-8"><title>Hero studies</title><style>
    body { margin: 16px; font: 13px system-ui; background: #f4eee3; display: flex; flex-wrap: wrap; gap: 14px; }
    figure { margin: 0; } .hero { position: relative; border-radius: 30px; overflow: hidden; }
    .hero > svg, .hero__picture { display: block; position: absolute; left: 0; top: 0; } .hero__clouds, .hero__sun { position: absolute; left: 0; right: 0; top: 0; overflow: hidden; } .hero__cloud, .hero__bloom, .hero__sun-core { position: absolute; overflow: visible; } .hero__bloom { border-radius: 50%; } .words { position: absolute; left: 22px; bottom: 18px; display: grid; gap: 2px; }
    .words i { font: italic 15px Georgia, serif; } .words b { font: 600 40px/0.95 Georgia, serif; }
  </style>${cards.join("")}`);
  console.log(`${cards.length} studies → ${out}`);
}

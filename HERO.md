# The hero: the sky over a journey

The design of the card that opens a journey, and why it is the way it is. This is a plan agreed in conversation and **not built yet**; as each part lands, this page is updated to describe the app as it is. Its principles sit in [STYLE.md](STYLE.md); how it is built will be in [ARCHITECTURE.md](ARCHITECTURE.md).

The whole of it in one line: **the sky is true; the arc is the Ayana.**

The + bar is Ayana's engine. The hero is its heart: the part people should love. It connects the app with the real world, the actual sky over the place you are travelling, right now. That only works if every part of it is true, so accuracy comes before ornament, and nothing in it is decoration for its own sake.

## 1. One picture, two truths

The hero today mixes two clocks: the colour of the sky follows the time of day, while the sun's place on the arc follows how far through the journey you are. The picture reads as a sun crossing the day, so it says two things at once and neither clearly. In the new hero each meaning gets its own object:

| What | Means | How it looks |
|---|---|---|
| **The sky** | The real sky over the journey, now | Colour, light, sun and moon exactly as they are there. |
| **The sun** | The real sun | Light more than an object: a bloom that lights the sky around it, at its true place. |
| **The moon** | The real moon | Its true phase, orientation and place; pale by day when it is really up. |
| **The arc** | The journey: *ayana*, a course | Rises from the left foot (the first day) to the right foot (the last). |
| **The traveller** | Where you are in the journey | A small dot in the journey's own hue, with a bright core and a soft halo. Clearly not a sun: smaller, coloured, crisp-edged. |

*Ayana* is Sanskrit for a course or a path, as in *uttarāyaṇa*, the sun's northward course. The arc keeps that meaning: a journey drawn as a course across the sky.

**Nothing ever covers the sun or the moon.** Not the land, not the arc, not the traveller, not the words. In front of everything else; behind nothing.

## 2. Knowing where

Everything true about the sky depends on where the journey is. Ayana finds out by itself; nobody types a place to get a sky.

**Where the position comes from**, best first:

1. **The phone's own position**, while a journey is under way. Ayana asks once, the first time the app opens, in one calm line saying why (*so the sky over your journey is the real one*). Browsers always show their own permission prompt the first time; no web app can skip it. After that it is automatic: whenever Ayana is open during a journey, it reads the position quietly, at low power (Wi-Fi and cell are plenty; the sun's times shift by about a minute per 15–20 km). There is nothing to tap, ever. The position comes from the phone itself and is never sent anywhere.
2. **Where the journey last was.** The journey remembers its latest position, so the sky stays right with location off, indoors without a fix, or after the journey ends.
3. **The journey's name, before you get there.** Before departure the phone is at home, not at the destination. If the journey's name is a place ("Hampi", "Kyoto"), Ayana finds it in a list of the world's places that ships with the app (GeoNames, on the device, no network). This is the fallback for the time before arrival, and only used when the match is confident.
4. **The journey's time zone.** Every time zone has a principal city with known coordinates (in the time zone database itself). The sky is close; sunrise and sunset times are shown as approximate.

**The time zone follows the place.** During a journey, it is the phone's own (the phone keeps it right as you cross borders). Before it, it comes from the place found by name. Nobody chooses a time zone; the trip editor's field becomes a correction tucked out of sight, there only for the rare mistake.

**Turning it off.** Settings has *Use my location* (on once allowed) and *Forget where journeys have been*. With it off, the sky falls back to steps 3 and 4.

**What is stored.** A new record per journey: its latest position (latitude, longitude, accuracy, when). Positions cannot be computed, so they are stored; everything else about the sky is computed from them, never stored. It is kept in backups like everything else. (Its name is to be settled: *place* and *location* already mean other things in Ayana.) This opens the door to geotagging later (where a note was written, where money was spent), as its own decision.

**Honest limits.** On iPhone, Safari may ask again from time to time unless the site is set to *Allow* in its settings. Location is read only while Ayana is open, which is all the hero needs.

## 3. The real sky

### What "almanac" means here

Sunrise, sunset, the moon's phase and its rising are predicted with standard astronomical formulas (Jean Meeus, *Astronomical Algorithms*; the NOAA solar calculations): the same mathematics behind published almanacs (the printed tables of sunrise and moon times). They are deterministic and run on the phone: no network, no updates, nothing that expires. They stay accurate for centuries (comfortably 1900–2100 within the target below). The only thing in the world that changes is time zone rules, and the phone's own clock keeps those current.

**Accuracy target: within one minute** for sunrise, sunset, moonrise and moonset; phases to the minute. Times follow the standard convention every almanac uses (a sea-level horizon, standard refraction, the sun's top edge at the horizon), so they match published tables. Real hills and weather can shift what you see, as they do with any almanac.

### Where the sun and moon are drawn

Two things decide where the sun is: the **time of day** (it crosses the sky) and the **season** (how high it climbs, how long it stays up, where it rises). The picture shows both, truthfully:

- **Across** is the sky's own turning (hour angle). The centre of the picture is due south (due north in the southern hemisphere), where everything is at its highest. The sun and moon move left to right at the steady speed the sky turns; the sun reaches the centre at solar noon.
- **Up** is height above the horizon (altitude), from the horizon line (0°) to the top (90°).
- **The season shows by itself.** In summer the sun rises further left, climbs higher and sets further right; in winter its course is short and low. No labels are needed.
- This projection never breaks, even in the tropics, where the summer sun passes north of overhead (Hampi in June), or in polar summer, when the sun circles all day.

**The horizon line is the true horizon.** The sun's top edge touches it at the published sunrise minute. **The landscape lives below it**, as seen from a height: far ridges, rooftops, dunes or sea recede toward you, and none rise above the line. So nothing hides a body that is really up. A body below the horizon is gone, but its light is not: twilight glows on the horizon where the sun is.

**Size is the one thing not to scale.** A moon drawn at true size would be a few pixels. Size is chosen to be beautiful; place, phase and orientation are exact.

**Polar days and nights are honest:** "The sun doesn't set today", "The sun doesn't rise today".

### The sun

Drawn as light: a small bright core in a wide bloom that lights the sky around it. Near the horizon it reddens and flattens slightly, as the air makes it do. All of it vector: radial gradients, no images.

### The moon

Drawn as it really is, with scientific accuracy over convention, always:

- **Phase, continuous.** The exact lit fraction at that moment, waxing or waning. Not a set of a few shapes: every day of the month, and every hour in between, is its own. The lit edge is the true terminator, half a circle joined to half an ellipse.
- **Orientation.** The lit side points toward the sun, tilted as seen from that latitude at that moment (the bright limb's angle, turned by the parallactic angle). A crescent lies like a boat in Hampi and stands upright in Oslo.
- **Surface.** Soft darkening toward the rim; faint maria (the dark seas) placed where they are on the real moon, drawn as soft vector shapes.
- **Earthshine.** A barely-there glow on the dark part, strongest at a thin crescent, which is what makes crescents look real.
- **Colour.** Silver high up; warmer and dimmer near the horizon, where its light passes through more air.
- **By day.** When the moon is really up in daylight, it shows, pale, as it does.

**Names**, one at a time, chosen in Settings → *Moon*:

- **Tithi** (default): the lunar day, from the moon's angle from the sun in steps of 12°. Shukla (waxing) Pratipada to Purnima, then Krishna (waning) Pratipada to Amavasya: 30 in all. Shown as it is at that moment, with when it ends: *Shukla Ekadashi · until 4:12 pm*.
- **English**: *Waxing gibbous · 78% lit*.

### The colour of the sky

Driven by the sun's real height, not the clock: night, astronomical, nautical and civil twilight, golden hour, day. So it is true in every season and at every latitude (a June night in Tromsø stays light). It blends continuously and is updated every minute, so it never jumps and is never quite the same twice.

**Without a place**, the sun, moon and colour still show, from the time zone's city (§2, step 4). The moon's phase is the same everywhere on Earth, so it is exact regardless.

## 4. The living sky

The sky is the one part of Ayana where things move without being touched, because a real sky does. Everything else stays still.

- **Warm light.** The sky, the edges of the land and the undersides of clouds warm on the side the sun is on, turning rose and gold as it sets. At night, the moon lights them faintly silver.
- **Stars** fade in through twilight in three depths, with a natural spread of sizes, slight differences of colour, and unhurried twinkles at different paces. For now they are generated, with no claim to be the real sky. (A real star field is in *Later*.)
- **Shooting stars.** They are real every clear night: a few an hour anywhere, sporadic ones, plus a dozen annual showers (Quadrantids, Lyrids, Eta Aquariids, Perseids, Orionids, Leonids, Geminids and others), each on its known dates. The hero shows them at night only, when the sky there is dark, on screen, never in the first seconds:
  - Time is compressed so they are seen, at a rate proportional to the real one: about one a minute on an ordinary night, more on a shower's nights, a little spectacle on its peak, streaking away from the shower's radiant.
  - Each is clearly visible: a bright, quick streak under a second. Never more than one at a time, except at a peak.
  - On a shower's nights the sun and moon card mentions it once: *Perseids tonight*.
- **Clouds.** Two or three, very soft, low opacity, drifting over a minute or two, lit by the light of the moment. Just enough to say the sky is breathing; they never cover the sun or the moon. They are not a weather report (Ayana works offline); their character follows the place's climate, so a desert sky has few and thin.

**Too much of a good thing is ugly.** Every effect is quiet; anything that pulls the eye for its own sake goes.

## 5. The arc and the traveller

- The arc rises from the horizon at the left edge to the horizon at the right. Its two feet carry the first and last dates in small type, which says *journey* without explanation.
- **Travelled:** the arc glows in the journey's hue, brightest just behind the traveller, like light trailing behind.
- **Ahead:** faint and dotted.
- **Days:** a small tick for each; past ones filled, today's lit. A long stay shows weeks instead. Tapping a tick (or anywhere along the arc, to the nearest day) opens that day.
- **The traveller** sits at the exact point of the journey: days through, plus how far through today it is there.
- The arc passes behind the sun and moon, never over them.

## 6. The land

Each journey has its own horizon, recognisable at a glance, and **never foolish**: no sea at Jaisalmer, no desert in Shimla, no city in an empty valley. The rule: **show only what real data says is there; otherwise stay neutral.**

**Character from data.** From the journey's position, a small map of the world that ships with the app (built once by a script from open data, loaded only when needed, offline) gives four facts:

| Fact | From | Shows |
|---|---|---|
| **Form**: plains, hills or mountains | Relief: how much the ground rises and falls nearby (GMTED2010 elevation, public domain) | Long low bands; soft rounded ridges; sharper ranges. |
| **Dress**: desert, dry, green, tropical, cold | Climate (Köppen–Geiger classification, CC BY) | Dunes and sand tones; sparse warm tones; green-greys; deep greens; snow only where it is really cold or high. |
| **Water**: sea | The coastline within a few kilometres (Natural Earth, public domain) | A band of sea, with the sun's or moon's glitter on it at their true place. |
| **Built**: city | Urban areas (Natural Earth, public domain) | A skyline, lit windows at night. |

They combine, as real places do: Jaisalmer, plains and desert; Hampi, dry boulder hills; Shimla, green mountains; Mumbai, sea and city; Dubai, desert, sea and city. Rivers and lakes are never drawn (too easy to get wrong). When the data is unsure, the land is neutral: gentle low ground that reads as land anywhere.

**Shape from the journey.** Within its character, the exact ridgelines, dune crests or skyline come from the journey's id, so the same journey always has the same horizon and two journeys to one city still differ. Far layers fade toward the sky's colour (aerial perspective); near ones are richer; all of them carry a little of the journey's hue and the light of the moment.

**Automatic by default.** Choosing is never needed. For the rare mistake, the journey's edit sheet has *Landscape: Automatic*, with the characters to choose from, out of the way.

Before a journey's position is known (§2), the land is drawn from the place found by its name; with nothing to go on, it is neutral.

## 7. A mood for each phase

Understated throughout: mature, grounded, never a gimmick.

- **Before: anticipation.** The real sky over the destination right now (*6:12 am in Kyoto*). The traveller waits at the left foot of the arc; the arc is all faint. A soft glow on the left horizon grows as departure nears.
- **Away.** The live sky, as it is there.
- **The last day.** The arc almost fully lit; its right foot, home, glows a little.
- **After: a sky of memories.** No longer live:
  - A still, deep blue night, muted and desaturated.
  - The arc fully traced and softened; the traveller resting at its end.
  - Each journal entry is a star, a touch brighter than the rest, placed along the journey by when it was written; hairline lines join them in order, the journey's own constellation. The final reflection, if there is one, is the brightest.
  - Slow twinkle, no labels. Tapping a star opens its entry.
  - It should feel like a quiet photograph, never an effect. *To try in the prototype:* the moon as it was on the last night there.

## 8. Motion

**The sky is alive; everything else is still.** Every motion still explains something:

- **Opening** (once per visit, about 1.2 s, never in the way of a tap): the arc draws itself up to today and the traveller arrives; the sun or moon travels its real course from where it rose to where it is now (which shows today's path, and so the season); the stars settle in.
- **Live:** recomputed every minute; changes blend, never jump.
- **Scrolling:** the land moves slower than the words; the hero folds into a slim bar with the title, a tiny true sun or moon, and *Day 3 of 6*.
- **Tapping:**
  - The sun or moon opens a small card: *Sunrise 6:14 · Sunset 6:21 pm*; *Shukla Ekadashi · until 4:12 pm · rises 3:02 pm*; while open, today's course of the sun is drawn faintly, rise to set.
  - A day on the arc opens that day; a memory star opens its entry.
- **Out of sight**, the sky stops and costs nothing; it picks up where it was.
- **Reduced motion:** the true still frame. Nothing drifts or streaks; the minute still updates.

## 9. Size, words and dark mode

- **No empty band.** The sky, the land and the arc fill the card. On a phone it is about 340 px tall, and folds away as you scroll.
- **Words never cover the sky.** *To decide in the prototype:* the title written on the land at the bottom (steady, readable ground, the sky left open above), or kept at the top with the sky's scale ending below it.
- **Readable at every hour.** Text colour follows the sky behind it, with a soft shade only when needed. A test sweeps every hour, at many latitudes, for contrast.
- **Dark mode keeps the truth.** At 9 am the sky is bright and blue, even in dark mode, because it is. It is a little softer (slightly less bright), and the card's edge settles into the dark page rather than glaring.
- **Home** shows the same scene in a smaller card.

## 10. How it is built

Fitting [ARCHITECTURE.md](ARCHITECTURE.md): pure rules inside, the browser at the edges, nothing computable stored.

- **Astronomy**: a pure module in `src/application/`: the sun's position, rise, set and twilights; the moon's position, phase, bright limb and parallactic angle, rise and set; the tithi and when it ends. No dependencies.
- **Where**: reading the phone's position is an adapter behind a port, so the rules never touch the browser. The rule for which position to use (§2) is a pure function.
- **The read model**: the journey model gains a computed `sky`: the place used and how it was found, the sun, the moon, the twilight, the times, the land's character.
- **Records**: a new store for each journey's latest position (and its landscape choice, if ever changed). Schema version bumped; backups include it.
- **Data files**, built by scripts in `scripts/` from open sources, loaded lazily and cached for offline: the places list (§2), the zone cities (§2) and the land map (§6). Their licences and credits go in the README and the guide.
- **Views**: `hero.ts` composes separate pieces: the sky (colour, light, stars, clouds, meteors), the sun, the moon, the land, the arc and traveller, the memory sky. All SVG: shapes and gradients, no images. Animation moves and fades (transform, opacity) wherever possible; gradients rather than blur filters.
- **Performance**: designed for good modern phones, at full quality. The existing budgets (CPU slowed 4×) stay the safety net; an effect is dropped only if measurement says so.
- **Tests**, keeping the rules:
  - Astronomy against published tables: several cities and dates, both hemispheres, the tropics, polar day and night, within a minute.
  - Properties: rise before noon before set; the lit fraction between 0 and 1 and continuous; the tithi always advancing.
  - Land: known places get the right character (Jaisalmer never has water; Mumbai has sea and city; Shimla has mountains).
  - Contrast at every hour; reference screenshots at fixed instants (noon, golden hour, a full moon, a thin crescent, before, after); the performance budgets with the sky running.

## 11. Order of work

0. **Prototype page**, outside the app: a month of moons; the sky projection through a day and through a year; words on the land or at the top; each landscape character; the arc and traveller beside a real sun. To settle the look before touching the app.
1. **Where**: the position, its record, the name lookup, the zone cities, the setting.
2. **Astronomy**, with its tests.
3. **The real sky**: projection, sun, moon, colour, horizon, the tap card, moon names.
4. **The living sky**: stars, shooting stars and showers, clouds, warm light, dark mode.
5. **The arc and the traveller.**
6. **The land.**
7. **The phases**, the sky of memories last.
8. **Motion.**
9. **Finish**: reference screenshots, performance, the guide, README, ARCHITECTURE and this page.

## Later

- **The real stars**: the actual stars over the place tonight, from a small bright-star catalogue. To explore, not promised, and only if it can live with the sky of memories.
- **Geotagging**: where a note was written, where money was spent. A separate decision, built on the same position.

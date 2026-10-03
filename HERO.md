# The hero: the sky over a journey

The design of the card that opens a journey, and why it is the way it is. It was agreed in conversation, round by round, and is **not built yet**. As each part lands, this page is updated to describe the app as it is.

This page is the single record of that conversation: every detail agreed, every proposal changed or dropped (§17), and a checklist to verify the build against (§19). Nobody should need the conversation to build it. The principle sits in [STYLE.md](STYLE.md); how it is built will be in [ARCHITECTURE.md](ARCHITECTURE.md).

The whole of it in one line: **the sky is true; the arc is the Ayana.**

## Contents

1. [Why the hero matters](#1-why-the-hero-matters)
2. [Where it starts: the hero today](#2-where-it-starts-the-hero-today)
3. [One picture, two truths](#3-one-picture-two-truths)
4. [The composition](#4-the-composition)
5. [Knowing where](#5-knowing-where)
6. [The real sky](#6-the-real-sky)
7. [The living sky](#7-the-living-sky)
8. [Seasons](#8-seasons)
9. [The arc and the traveller](#9-the-arc-and-the-traveller)
10. [The land](#10-the-land)
11. [A mood for each phase](#11-a-mood-for-each-phase)
12. [Motion](#12-motion)
13. [Words, dark mode, and the other cards](#13-words-dark-mode-and-the-other-cards)
14. [Ayana's world: one dataset, many uses](#14-ayanas-world-one-dataset-many-uses)
15. [Size](#15-size)
16. [How it is built](#16-how-it-is-built)
17. [Decisions, and what they changed](#17-decisions-and-what-they-changed)
18. [Order of work, and later](#18-order-of-work-and-later)
19. [Checklist](#19-checklist)

## 1. Why the hero matters

The + bar is Ayana's engine: the functional superhero. The hero is its heart: the part people love, and the emotional centre of the app. It connects the app with the real world: the actual sky over the place you are travelling, right now.

That only works if it is true, so these hold throughout:

- **True before beautiful.** Accuracy comes first. Scientific truth is never overruled by convention or by looks.
- **Automatic.** The hero asks nothing of anyone. It is computed, live, and never stored. Nobody types a place, picks a time zone or taps a button to get a sky.
- **Explainable, not random.** Everything shown follows from a fact: the time, the place, the date, the journey. The only free choices are minor aesthetic ones (the exact line of a ridge, the shape of a cloud, where a generated star sits, when a shooting star falls). They are seeded from the journey, so a journey always looks like itself.
- **Quiet.** Mature, grounded, never a gimmick. Too much of a good thing is ugly: each effect earns its place, and anything that pulls the eye for its own sake goes.
- **Vector, never images.** Everything is drawn from mathematics as SVG shapes and gradients: clean, and sharp at any size.
- **Full quality on good modern phones.** We do not design down for weak, cheap phones. An effect is dropped only if measurement shows it is too slow (§16).

## 2. Where it starts: the hero today

The audit that began this (code: `src/presentation/views/hero.ts`, `src/presentation/sky.ts`, `styles.css`, the hero section).

- **What it shows:**
  - An eyebrow: *Day 3 of 6 · 9:00 AM there*, or *In 12 days*, *Last day · heading home*, *Back 3 days*.
  - The journey's name, which the traveller typed. It is not a place Ayana knows.
  - The dates.
  - A sun on a dotted arc.
- **Where "there" comes from:** the journey's time zone, chosen in the trip editor (defaulting to the phone's). There is no location of any kind: no position, no map, no network.
- **Sky colour:** six fixed palettes by the hour there (night before 5 and from 21, dawn, morning, day, golden, dusk). The same hours apply everywhere on Earth, whatever the season or latitude, and the change is a jump.
- **The sun's place on the arc** is journey progress, not the time of day: `((day − 1) + hour/24) / days`. At night it becomes a moon in the same place.
- **Two clocks in one picture:** the colour says the time of day, while the sun says how far through the journey you are. Everyone reads a sun on an arc as the sun crossing the day, so the picture contradicts itself.
- **Stars exist but are almost never seen:** 18 dots of 1.2–2 px, only when it is before 5 or after 21 there. None at dusk, even though the dusk sky is already deep indigo.
- **Motion exists but is invisible:**
  - The gradient drifts over 26 s between near-identical colours.
  - The glow breathes over 5 s.
  - Stars twinkle (rarely shown).
  - The sun slides only on re-render.
  - The hero morphs between Home and the journey page (a view transition).
  - It pauses off screen, and reduced motion is respected. This groundwork stays.
- **Too tall, too plain:**
  - Text sits at the top and the arc at the bottom, pushed apart by `margin: auto`, leaving roughly 150 px of empty gradient. The full hero is at least `min(48vh, 360px)`, nearly half a phone's first screen.
  - It has one gradient, one circle and one dashed line: no ground, haze, cloud, depth or light.
  - The journey's hue shows only as a 35 % smudge in one corner.
- **Dark mode:** a bright pale-blue slab on a black page. On reflection this is semantically right, because it *is* morning there. It is kept, but softened (§13).

## 3. One picture, two truths

Each meaning gets its own object:

| What | Means | How it looks |
|---|---|---|
| **The sky** | The real sky over the journey, now | Colour, light, season, sun and moon exactly as they are there |
| **The sun** | The real sun | Light more than an object: a bloom that lights the sky around it, at its true place |
| **The moon** | The real moon | Its true phase, orientation and place; pale by day when it is really up |
| **The arc** | The journey: *ayana*, a course | Rises from the left foot (the first day) to the right foot (the last) |
| **The traveller** | Where you are in the journey | A small dot in the journey's own hue, with a bright core and a soft halo |

*Ayana* is Sanskrit for a course, a path, as in *uttarāyaṇa*, the sun's northward course. The old hero's sun on an arc already said this, and the arc stays at the centre of the picture as a journey drawn across the sky. (A path drawn on the ground was proposed and rejected, §17.)

The traveller must never be mistaken for the sun: it is smaller, coloured in the journey's hue and crisp-edged, while the sun is a large soft bloom.

## 4. The composition

**From back to front:**
1. The sky (colour, light, stars, meteors)
2. The clouds
3. The arc and the traveller
4. The land, entirely below the horizon line
5. The sun and moon, in front of everything, behind nothing

The words sit on the land.

**Nothing ever covers the sun or the moon:** not the land, a cloud, the arc, the traveller or the words.

**The horizon line is the true horizon** (0° altitude). The land lives below it, as seen from a height: far ridges, rooftops, dunes or sea recede toward you, and none rises above the line.

**The words sit at the bottom, on the land** (decided over the top-left and top-right):

- The sky stays open. With the true projection (§6), a high sun reaches the top of the picture: top centre at noon, the upper left in mid-morning, the upper right in mid-afternoon. Words in either top corner would sometimes sit over the sun or moon.
- The land is ours to colour, so it is always a steady, readable ground. The sky changes every minute.
- Sky things are in the sky and words are on the earth: a calmer, clearer picture.
- Top-right was considered and rejected: left-aligned text reads awkwardly against the right edge, and it is where the afternoon sun climbs.

The eyebrow, title and dates sit bottom-left on the land, so the land takes roughly the lower 40 %. A long title that wraps grows the land, never shrinks the sky below a minimum. The prototypes confirmed the proportions (§17).

**Size.** On a phone the hero is about 340 px tall, with no empty band: sky, arc and land fill it. It folds away as you scroll (§12). Home shows the same scene as a shorter full hero, about 260 px (decided in round 14, §17): sky, sun or moon, bow and land, with the words on their calm corner. The bow's markers and dates are left out at that size, and the whole card opens the journey.

## 5. Knowing where

Everything true about the sky depends on where the journey is. Ayana finds out by itself.

### Where the position comes from, best first

1. **The phone's real position, live**, while a journey is under way.
   - Read automatically whenever Ayana is open, at low power. Wi-Fi and cell are plenty: sunrise shifts by about a minute per 15–20 km.
   - It comes from the phone itself (its GPS and the system's location service), costs nothing, and is never sent anywhere by Ayana.
2. **Where the journey last was.** The journey remembers its latest position, so the sky stays right indoors without a fix, with location off, or after the journey ends.
3. **The journey's name, before you get there.** Before departure the phone is at home, not at the destination, and a map's shapes alone cannot help: they do not turn a name into a place. So Ayana looks the name up in the world's places that ship with the app: the same names the map labels its towns with (§14), from GeoNames. The lookup runs on the phone, offline, and asks no one (§15).
   - **Any word of the name can match:** "Hampi & Badami", "Mum's 60th in Jaipur". Plans' places are also read ("coracle ride, Hampi").
   - **Confident matches only:** a match is used only when it is clear, preferring the larger place and one that agrees with the journey's time zone, if set.
   - **It gives the time zone too.**
   - **When nothing matches** (a name that is not a place, or a corner of the wilderness the list does not know), the journey can be placed with one tap on Ayana's map (§14). It is out of the way and never required; until then the sky comes from the time zone (below) and the land is imagined (§10).
   - **It is replaced** by the phone's real position on arrival.
4. **The journey's time zone.** Every time zone has a principal city with known coordinates, recorded in the time zone database itself. The sky is close, the moon's phase is exact anyway, and sunrise and sunset times are marked as approximate.

**Why a place list at all, with the phone's real position:** the phone only knows where you are, not where you are going. The list is what makes the anticipation sky (§11) and the land before the trip exact. It is the fallback before arrival, never the source once you are there.

**Wilderness never depends on a name.** The land comes from the world's facts at the position (§10), which cover every square of land on Earth. On the trip, the phone's position is enough, however remote. The name matters only to find a place before you go.

### The place list: how many places

The list ships with the app (§15), so its size is the dial: more places find more journeys and cost more bytes. The build measures before deciding:

- **Tiers:** places of at least 15,000, 5,000 and 1,000 people, plus the named places travellers actually go to that are not towns: regions (Ladakh, Coorg, Spiti), islands (Santorini), parks, mountains, lakes, beaches and heritage sites (Hampi as a site, not only a village). GeoNames records all of these.
- **Packing:** the name, coordinates to about 1 km, the time zone as an index, a size class and, for cities, how densely and how tall they are built (§10), packed tightly and compressed. Each tier's size is measured, not guessed.
- **Match quality:** a test list of real journey names (towns, regions, islands, sites, wilderness, names with extra words such as "Hampi & Badami" or "Mum's 60th in Jaipur", and names in other scripts), scored for each tier.
- **Shared use:** the same list is the map's town labels (§14), *near …* in Settings, and places in the + bar. Its size counts once.
- **Decision:** the largest tier that fits the world's budget (§15), with the travellers' places always in.

**The time zone follows the place.**
- **During a journey**, it is the phone's own zone; the phone keeps it right as you cross borders.
- **Before a journey**, it comes from the place found by name.
- **Nobody chooses a time zone.** The trip editor's field becomes a correction tucked out of sight, for the rare mistake.

### Asking, once, and getting it back

- **First open:** Ayana shows its own calm card before anything else from the browser: *Let the sky follow your journey* (one line on why: the real sky, sunrise and the moon, where you are) with **Allow** and **Not now**.
  - Only **Allow** brings up the browser's prompt. Browsers always show their own prompt the first time, and no web app can skip it.
  - Because the browser's prompt is shown only after Allow, **Not now** never uses it up, and the question can be asked again from Settings.
- **After Allow:** automatic for good. There is never a button to press to update where you are.
- **Settings → Location** shows the state as it really is (the browser's Permissions API), and always offers a way forward:
  - **Use my location**: Ayana's own switch, on or off. Off stops reading the position and everything that depends on it (the live sky's position; later, geotagging). The sky falls back to the name and time zone.
  - **Not asked yet**, or the prompt was closed without an answer: an **Allow location** button brings the browser's prompt up again.
  - **Blocked in the browser:** browsers do not let a site ask again once blocked. Ayana says so plainly and gives the exact steps for this browser:
    - Chrome on Android: the lock icon → Permissions → Location.
    - Safari on iPhone: aA → Website Settings → Location.
    - An installed app: the system settings.
    - Ayana notices when it changes, with no restart.
  - **Allowed:** *On · updated 4 min ago · near Hosapete* (the nearest place, found offline in the same list).
  - **Forget where journeys have been:** deletes every stored position.
- **The only reminder:** when the sky is not from your real position, the sun or moon card (§12) says where it comes from in one quiet line: *From the journey's name · Location is off* (linking to Settings). There is nothing else and no nagging.

### What is stored

- **A new record per journey: its latest position** (latitude, longitude, accuracy, when). Positions cannot be computed, so they are stored. Everything else about the sky is computed from them, never stored, and backups include them.
- **Only for a journey under way.** While you are at home before a trip, your position is not saved to it.
- **Overlapping journeys:** if two are under way at once, the position goes to the one in focus.
- **Later, for the map (§14):** a thinned trail of positions along a journey, under the same rules: only on the phone, only for a journey under way, and deleted by *Forget where journeys have been*.
- **Naming:** the record's name is to be settled, because *place* and *location* already mean other things in Ayana (a place visited; where a thing is).

### Honest limits

- On iPhone, Safari may ask again from time to time unless the site is set to *Allow* in its settings.
- Location is read only while Ayana is open, which is all the hero needs. Nothing runs in the background.

## 6. The real sky

### Almanac accuracy

Sunrise, sunset, the moon's phase and its rising are predicted with standard astronomical formulas: Jean Meeus, *Astronomical Algorithms*, and NOAA's solar calculations. They are the mathematics behind almanacs (published tables of sunrise and moon times). They are deterministic and run on the phone, with no network, no updates and nothing that expires. They stay accurate for centuries, comfortably 1900–2100 within the target below. The only thing that changes in the world is time zone rules, and the phone keeps those current.

**Accuracy target: within one minute** for sunrise, sunset, moonrise and moonset, and the phases to the minute. Times follow the convention every almanac uses: a sea-level horizon, standard refraction, the sun's top edge at the horizon. So they match published tables. Real hills and weather can shift what you see, as with any almanac.

### Where the sun and moon are drawn

Two things decide where the sun is: the **time of day** (it crosses the sky) and the **season** (how high it climbs, how long it stays up, where it rises). The picture shows both:

- **Across** is the sky's own turning (the hour angle). The centre of the picture is due south (due north in the southern hemisphere), where everything is at its highest. The sun and moon move left to right at the steady speed the sky turns, and the sun reaches the centre at solar noon.
- **Up** is height above the horizon (altitude), from the horizon line (0°) to the top (90°).
- **The season shows by itself.** In summer the sun rises further left, climbs higher, stays longer and sets further right. In winter its course is short and low. No labels are needed.
- **It never breaks:** not in the tropics, where the summer sun passes north of overhead (Hampi in June), and not in polar summer, when the sun circles all day and wraps from the right edge to the left at midnight.

**Size is the one thing not to scale.** A moon at true size would be a few pixels. Size is chosen to be beautiful; place, phase and orientation are exact.

**Polar days and nights are honest:** *The sun doesn't set today*, *The sun doesn't rise today*.

### The sun

- **Drawn as light:** a small bright core in a wide bloom that lights the sky around it.
- **Near the horizon** it reddens and flattens slightly, as the air makes it do.
- **Its top edge touches the horizon line** at the published sunrise and sunset minute.
- **Below the horizon** it is gone, but its light is not: twilight glows on the horizon where it is.

### The moon

Drawn as it really is, with scientific accuracy over convention, always:

- **Phase, continuous.** The exact lit fraction at that moment, waxing or waning. Not a few fixed shapes: every day of the month, and every hour between, is its own. The lit edge is the true terminator: half a circle joined to half an ellipse.
- **Orientation.** The lit side points toward the sun, tilted as seen from that latitude at that moment (the bright limb's position angle, turned by the parallactic angle). A crescent lies like a boat in Hampi and stands upright in Oslo.
- **Surface.** Soft darkening toward the rim, and faint maria (the dark seas) placed where they are on the real moon, drawn as soft vector shapes.
- **Earthshine.** A barely-there glow on the dark part, strongest at a thin crescent, which is what makes crescents look real.
- **Colour.** Silver high up; warmer and dimmer near the horizon, where its light passes through more air.
- **By day.** When the moon is really up in daylight, it shows, pale, as it does.

**Moon names**, one at a time, never both, chosen in Settings → *Moon names*:

- **Tithi** (the default, fitting Ayana's name): the lunar day, from the moon's angle away from the sun in steps of 12°.
  - **The thirty, in order:** Shukla (waxing) Pratipada, Dwitiya, Tritiya, Chaturthi, Panchami, Shashthi, Saptami, Ashtami, Navami, Dashami, Ekadashi, Dwadashi, Trayodashi, Chaturdashi, Purnima; then Krishna (waning) Pratipada through Chaturdashi, and Amavasya.
  - **Shown as it is at this moment, with when it ends:** *Shukla Ekadashi · until 4:12 pm*.
  - **Truth over convention:** traditional calendars name a whole day by the tithi at sunrise, but Ayana shows the tithi actually in effect now.
- **English:** *Waxing gibbous · 78 % lit*.

### The colour of the sky

- **Driven by the sun's real height, not the clock.** The stages are night, astronomical, nautical and civil twilight, golden hour and day, so the colour is true in every season and at every latitude. A June night in Tromsø stays light.
- **It blends continuously, never jumping,** and is updated every minute, so it is never quite the same twice.

### Without a place

The sun, the moon and the colour still show, from the journey's time zone city (§5, step 4). The moon's phase is the same everywhere on Earth, so it is exact regardless.

## 7. The living sky

**The sky is alive; everything else is still.** The hero is the one place where things move without being touched, because a real sky does.

- **Warm light.**
  - The sky, the edges of the land and the undersides of clouds warm on the side the sun is on, turning rose and gold as it sets.
  - At night, the moon lights them faintly silver.
- **Stars.**
  - They fade in through twilight in three depths, with a natural spread of sizes, slight differences in colour, and unhurried twinkles at different paces.
  - For now they are generated (seeded), with no claim to be the real sky; the real star field is in *Later* (§18).
- **Shooting stars.** They are real every clear night, a few an hour anywhere (sporadic meteors). The dozen annual showers come back every year on known dates: Quadrantids (early January), Lyrids (late April), Eta Aquariids (early May), Delta Aquariids (late July), Perseids (mid August), Orionids (late October), Leonids (mid November), Geminids (mid December) and others.
  - No need to borrow them from elsewhere in the world. Time is compressed so they are seen, at a rate proportional to the real one: about one a minute on an ordinary night, more on a shower's nights, a little spectacle at its peak, streaking away from the shower's radiant.
  - Each is clearly visible: a bright, quick streak under a second.
  - Never more than one at a time (except at a peak), never in the first seconds, only when the sky there is dark, only on screen, never in the sky of memories.
  - On a shower's nights, the sun and moon card mentions it once: *Perseids tonight*.
- **Clouds.**
  - Two or three, very soft and at low opacity, drifting over a minute or two and lit by the light of the moment. Just enough to say the sky is breathing.
  - They never cover the sun or the moon.
  - They are not a weather report (Ayana works offline). Their character follows the place's climate and season: a desert sky has few and thin; the wet season brings fuller, softer ones.

## 8. Seasons

The season shows in the land, the light and the sky, true to the place: from its climate type, the hemisphere, the latitude, the altitude and the month, never the calendar alone. **Where and when the season brings rain or snow, rain or snow falls in the hero too** (round 15, §17). It is **the season's weather, not today's forecast**: Ayana works offline and does not know the weather, and the sun and moon card says so in one quiet line (*The wet season in Mumbai*).

| Season | Only where | What changes |
|---|---|---|
| **Wet season** (monsoon) | Climates with a wet season, in their wet months | Lusher, deeper greens; fuller, softer clouds; a cooler, softer light; a wet sheen; rain on most days |
| **Snow** | Climates with snowy winters, in their cold months, or where the place is high | Snow on the ground, peaks and rooftops; snow falling on most days |
| **Autumn** | Temperate climates with real seasons | Russet and gold in the land; now and then one leaf drifts across |
| **Spring** | Temperate climates with real seasons | Fresh greens, a hint of blossom colour; now and then one petal |
| **Hot season** | Hot climates, in their hottest months | A faint heat shimmer along the horizon at midday; bleached light |
| **Tropics without seasons** | Equatorial climates | Only wet and dry, if they have them |

- **Drifting details are rare:** at most one leaf or petal on screen at a time, every half-minute or so, never in the sky of memories.
- **Insects** (fireflies on warm humid nights, say) were considered and are left out unless the prototype makes a quiet case for them.
- **Rain and snow on most days of their season.** Whether it falls on a given day is chosen from the date, so it is the same for everyone that day and varies like real weather. How many days follows how wet or snowy the season is: nearly every day at the height of the monsoon, fewer at its edges. The ground and sky show the season every day regardless.
- **Fine, light and slow.** Thin streaks or soft flakes, never a storm. The sun or moon stays visible, and the words stay readable. None in the sky of memories. With reduced motion, the still frame shows the season in the land and sky.
- **Its cost is measured.** Falling rain and snow were dropped in round 12 partly as too costly. They are a few dozen moving strokes, measured on the slowed CPU (§16), and made lighter if needed, not removed.
- **If live weather ever arrives,** it needs the network: a separate privacy decision. The real weather would then replace the season's.
- **Data:** no separate climate data for the seasons. They are inferred from the climate type (Köppen–Geiger), which says which seasons a place has (wet summers, dry winters, snowy winters), with the hemisphere and month saying when, latitude where the edges fall, and altitude deepening the cold. It need not be perfect: it is the season's picture, not a record. Monthly climate normals (WorldClim) are no longer needed.

## 9. The arc and the traveller

- **The arc** rises from the horizon at the left edge to the horizon at the right. Its two feet carry the first and last dates in small type, which says *journey* without explanation.
- **Travelled:** the arc glows in the journey's hue, brightest just behind the traveller, like light trailing behind.
- **Ahead:** faint and dotted.
- **Days:** a small tick for each; past ones filled, today's lit. A long stay shows weeks instead.
  - Tapping a tick opens that day; tapping anywhere along the arc opens the nearest day.
  - Hit areas are finger-sized even when ticks are small.
- **The traveller** sits at the exact point of the journey: days through, plus how far through today it is there. Its colour comes from the journey's hue, chosen to sit well in both light and dark skies.
- **The arc passes behind the sun and moon,** never over them.

## 10. The land

Each journey has its own horizon, recognisable at a glance, and **never foolish**: no sea at Jaisalmer, no desert in Shimla, no city in an empty valley, no river in the Thar. The rule: **show only what real data says is there; otherwise stay neutral.**

**Character from data.** From the journey's position, Ayana's world (§14) gives these facts. It is built once by a script from open data, loaded only when needed, and works offline. The land reads the same layers the map draws, so nothing is stored twice.

| Fact | From | Shows |
|---|---|---|
| **Form**: plains, hills, mountains | The map's elevation bands: how much the ground rises and falls nearby (GMTED2010, public domain) | Long low bands; soft rounded ridges; sharper ranges |
| **Dress**: desert, dry, green, tropical, cold | Climate (Köppen–Geiger, CC BY), a small coarse layer | Dunes and sand; sparse warm tones; green-greys; deep greens; snow only where it is really cold or high |
| **Water**: sea | The map's coastline, within a few kilometres (Natural Earth, public domain) | A band of sea, with the sun's or moon's glitter on it at their true place |
| **Built**: city | A large place close by (the map's places, §14), with how dense and how tall it is built (Global Human Settlement Layer, CC BY; round 14, §17) | A skyline, windows lit at night; packed or spread out, tall or low, as the city really is |
| **Seasons** | Inferred from the climate type, hemisphere, latitude, altitude and month | §8 |

- **The facts combine, as real places do:**
  - Jaisalmer: plains and desert.
  - Hampi: dry boulder hills.
  - Shimla: green mountains.
  - Mumbai: sea and city.
  - Dubai: desert, sea and city.
- **Everywhere, not only cities.** The facts cover every square of land on Earth, so a sojourn in the wilderness (a valley in Spiti, a desert camp, a coast with no town) gets its true land as surely as a capital. Buildings appear only where a town really is.
- **Rivers and lakes are never drawn;** they are too easy to get wrong.
- **When the data is unsure,** the land is neutral: gentle low ground that reads as land anywhere.

**Shape from the journey.** Within its character, the exact ridgelines, dune crests or skyline come from the journey's id. The same journey always has the same horizon, and two journeys to one city still differ. Far layers fade toward the sky's colour (aerial perspective) and near ones are richer. All of them carry a little of the journey's hue and the light of the moment.

**Automatic.** Choosing is never needed. For the rare mistake, the journey's edit sheet has *Landscape: Automatic*, with the characters to choose from, out of the way.

**Before the position is known,** the land comes from the place found by name. With nothing to go on, it is neutral.

## 11. A mood for each phase

Understated throughout.

- **Before: anticipation.**
  - The real sky over the destination right now: *6:12 am in Kyoto*.
  - The traveller waits at the left foot of the arc; the arc is all faint.
  - A soft glow on the left horizon grows through the last month before departure.
- **Away.** The live sky, as it is there.
- **The last day.** The arc almost fully lit; its right foot, home, glows a little.
- **After: the sky of memories.**

### The sky of memories

Once a journey is over, you are home, and the live sky over Hampi no longer means anything to you. So a finished journey's hero stops being live and becomes a keepsake: a still night sky made from the journey itself.

**Where it is seen:**
- On Home, a finished journey stays in focus for up to two weeks while things are still unpacked.
- After that, it opens from *Journeys* whenever you look back.

**What it is:**
- A still, deep blue night, muted and desaturated. No live sun, no shooting stars, no drifting.
- The arc fully traced and softened, with the traveller resting at its end.
- Each journal entry is a star, a touch brighter than the background ones, placed along the journey by when it was written. Hairline lines join them in order: the journey's own constellation. The final reflection, if there is one, is the brightest.
- Slow twinkle, no labels. Tapping a star opens its entry.
- It should feel like a quiet photograph, never an effect.

**The moon in it: the moon of the last night there** (decided). The current moon would mean nothing here, and a made-up one would be false. The one true moon that belongs to the journey is the one that was over it on its last night. So the memory sky shows that moon: its phase, tilt and place in the sky as they were that night, over that place, from the journey's remembered position. Nobody needs to know which night it was. It is a quiet true detail, like the light in a photograph.

**Stars and moon together.** Stars alone would make a flat, uninteresting sky. The memory sky is the background stars, the journal's constellation, the last night's moon and the journey's land beneath, all muted, all still.

## 12. Motion

Every motion explains something:

- **Opening** (once per visit, about 1.2 s, never in the way of a tap; neither too long nor too short):
  - The arc draws itself up to today, and the traveller arrives.
  - The sun or moon travels its real course from where it rose to where it is now, which shows today's path and so the season.
  - The stars settle in.
- **Live:** recomputed every minute, and changes blend, never jump.
- **Scrolling:**
  - The land moves slower than the words.
  - The hero folds into a slim bar holding the title, a tiny true sun or moon (with its real phase), and *Day 3 of 6*.
- **Tapping:**
  - **The sun or the moon** opens a small card:
    - *Sunrise 6:14 · Sunset 6:21 pm*.
    - *Shukla Ekadashi · until 4:12 pm · rises 3:02 pm*.
    - *Perseids tonight*, on a shower's nights.
    - Where the sky comes from, if not your real position (§5).
    - While the card is open, today's course of the sun is drawn faintly, rise to set.
  - **A day on the arc** opens that day.
  - **A memory star** opens its entry.
- **Between screens:** the hero keeps its morph between Home and the journey page.
- **Out of sight:** the sky stops and costs nothing, and picks up where it was when it returns.
- **Reduced motion:** the true still frame. Nothing drifts, streaks or falls, and the minute still updates.

## 13. Words, dark mode, and the other cards

- **Readable at every hour.** The words sit on the land, which is always a steady ground (§4). Their colour still follows the scene, with a soft shade only if needed. A test sweeps every hour, at many latitudes, for contrast.
- **Dark mode keeps the truth.** At 9 am the sky is bright and blue even in dark mode, because it is. It is a little softer (slightly less bright), and the card's edge settles into the dark page instead of glaring.
- **Home** shows the same scene as a shorter full hero (§4), never a cropped strip of sky.
- **The welcome card** (no journeys yet, *Where to next?*) is proposed to show the true sky where you are, with no arc. To confirm.

## 14. Ayana's world: one dataset, many uses

**A real world map, with real detail.** A journey app should have one, and it fits Ayana: a vector world in Ayana's own colours, made with the same craft as the hero. Outlines alone are not enough. Mountains, cities and local features should be discernible:

- **Land and water:** coastlines, lakes, rivers (major and regional), islands.
- **Mountains:** layered elevation bands (for example 0–500 m, 500–1,000 m, 1,000–2,000 m, 2,000–4,000 m, above 4,000 m), drawn as soft tinted contours in the manner of a fine atlas. The Western Ghats, the Deccan plateau and the Himalaya are all readable at a glance. Named ranges and notable peaks are included.
- **Cities and towns:** with their names, sized by importance, so a region looks inhabited and you can find your way.
- **Borders:** countries and their states or provinces.
- **Detail:** good at country and region scale, and enough to place a town in its valley or on its coast. It is not a street map: street detail for the whole world cannot fit on a phone (§15).

**The data serves the whole app.** It is one dataset, built once by a script from open sources (Natural Earth, GMTED2010 elevation, GeoNames, Köppen–Geiger climate, the Global Human Settlement Layer) into one file that ships with the app (§15), with every byte doing more than one job:

| Layer | The map draws it | The hero uses it | The rest of Ayana uses it |
|---|---|---|---|
| **Places** (names and coordinates) | City and town labels | The destination before arrival (§5) | *Near Hosapete* in Settings; places in the + bar ("lunch in Hampi"); People & places on the map; geotags named |
| **Elevation bands** | Mountains and plateaus | The land's form: plains, hills, mountains (§10) | — |
| **Coastline and water** | Land, sea, lakes, rivers | The sea in the land (§10) | — |
| **Climate** | (a later layer, perhaps) | The land's dress and seasons (§8, §10) | — |
| **How cities are built** (density, height) | — | Cities as dense and tall as they are (§10) | — |

So the place list is not a cost paid "just for names": it is the map's labels. The elevation bands and coastline are the map's own shapes. The hero's land facts are read from the map rather than from a separate grid, which removes a duplicate.

**The map itself is its own feature**, designed in its own page after the hero. It is a keepsake, not navigation: street detail and directions belong to dedicated map apps.

- **A journey's map:** the line of where you went, in the journey's hue, across Ayana's own map. A journey within one region is shown close, with its towns, hills and coast; one that crosses states or countries on a wide map; one that crosses oceans on a globe that turns.
- **An atlas:** every journey's line on one world, your life of travel at a glance.
- **Before a journey:** where you are going, and the place to set a journey with a tap when its name is not found (§5).

**Drawn by Ayana, with no map service.** The map is SVG in Ayana's style, from the same shapes the hero reads, with a small projection of its own (flat for a region, a globe for the world). There is no map library, no tiles and no service, and it works offline.

**The line needs a trail.** Today a journey keeps only its latest position (§5). A line needs points along the way: a thinned trail (a point after moving a kilometre or two, or every hour or so), on the phone only. Ayana reads the position only while it is open (§5), so the line joins those moments, smoothed: the shape of the journey, not every road. Geotagged notes and spends (Later) add points.

**Honest limit:** at about 1:10 million, a trip within one city shows as a small loop beside the city's name. The map never pretends to show streets.

The hero work builds the dataset in the shape the map will need, so nothing is built twice.

## 15. Size

**The whole world ships with the app** (round 15, §17). Nothing is fetched region by region, no service is asked, and the hero, the name lookup and the map work offline from the first open. Ayana's world is one file, downloaded with the app from the same place as the app and kept.

**How the whole world fits:** Ayana keeps a few facts about the world, never a detailed copy of it.
- **Facts, not pictures.** For each square of land about 10 km across, a byte or so: flat, hilly or mountainous; desert, dry, temperate, tropical, monsoon or cold; near the sea or not. Neighbouring squares are nearly always alike, so this compresses to a small fraction. A wilderness costs the same as a city.
- **Shapes, simplified.** Coasts, borders, lakes, rivers and elevation bands at the scale of a fine atlas (about 1:10 million): enough for a beautiful map, not for streets.
- **Names, short.** A place is its name, a position to about 1 km, a time zone index and a size class: about 15–20 bytes before compression.

**Budget: about 1–2 MB for Ayana's world,** and about 2–3 MB for the whole app, within the 2–5 MB agreed. Estimates, to be measured in the build:

| Part | On the phone (compressed) |
|---|---|
| The app today: script, styles, fonts | under 1 MB |
| Sky, astronomy, land, arc and map code | about 50–100 KB |
| Land facts, whole world (form, climate, sea) | about 200–400 KB |
| Map shapes, whole world (coasts, borders, lakes, rivers, elevation bands) | about 400–800 KB |
| Places, by tier (§5): 15,000+ people … 1,000+ people, with travellers' places | about 250 KB … 1 MB |
| **Ayana's world in all** | **about 1–2 MB** |

- **The place list is the dial.** If the world runs over budget, the place list's tier comes down first, the map's detail second, and the land facts never.
- **Size budget tests** fail the build if any part grows past its budget.
- **Loaded once, in the background,** the first time the hero or map needs it, and kept in the browser's own storage. A full PWA (manifest and service worker) is a separate piece of work for later.

## 16. How it is built

This follows [ARCHITECTURE.md](ARCHITECTURE.md): pure rules inside, the browser at the edges, nothing computable stored.

- **Astronomy:** a pure module in `src/application/`, with no dependencies:
  - The sun's position, rise, set and twilights.
  - The moon's position, phase, bright limb, parallactic angle, rise and set.
  - The tithi and when it ends.
  - The meteor shower calendar.
- **Where:**
  - Reading the phone's position, and the permission's state, is an adapter behind a port, so the rules never touch the browser.
  - Choosing which position to use (§5) is a pure function, as is the name lookup.
- **The read model:** the journey model gains a computed `sky`:
  - The position used and how it was found.
  - The sun, the moon and the twilight stage.
  - The times.
  - The season.
  - The land's character.
- **Records:** a new store for each journey's latest position, plus its landscape choice if it was ever changed. The schema version is bumped, and backups include it.
- **Settings:** Location (§5) and Moon names (§6).
- **Ayana's world** (§14, §15): built by scripts in `scripts/` from open sources into one file (land facts, map shapes, places with their cities' density and height, and the zone cities), shipped with the app and kept offline. Licences and credits go in the README and the guide (GeoNames, Köppen–Geiger and the Global Human Settlement Layer require credit).
- **Views:** `hero.ts` composes separate pieces:
  - The sky: colour, light, stars, clouds, meteors, seasons.
  - The sun.
  - The moon.
  - The land.
  - The arc and the traveller.
  - The sky of memories.
  - The slim bar.
- **Rendering:**
  - All SVG: shapes and gradients, no images, and gradients rather than blur filters.
  - Animation moves and fades (transform and opacity) wherever possible.
  - The minute's update changes only what moved; it never redraws the page.
- **Performance:**
  - Designed for good modern phones, at full quality.
  - The existing budgets (CPU slowed 4×) stay the safety net, with the sky running. An effect is dropped only if measurement says so.
- **Tests**, keeping the rules:
  - **Astronomy against published tables:** several cities and dates, both hemispheres, the tropics, polar day and night, all within a minute.
  - **Properties:**
    - Rise comes before noon, and noon before set.
    - The lit fraction stays between 0 and 1 and is continuous.
    - The tithi always advances.
    - The sky's colour never jumps between minutes.
  - **The land:** known places get the right character. Jaisalmer never has water; Mumbai has sea and city; Shimla has mountains.
  - **Seasons:** snow only where the month freezes; a wet season only in wet climates.
  - **Location:** every permission state leads somewhere (§5).
  - **Contrast:** checked at every hour.
  - **Reference screenshots at fixed instants:** noon, golden hour, a full moon, a thin crescent, polar summer, before, after.
  - **Budgets:** performance with the sky running, and the size budget.

## 17. Decisions, and what they changed

The conversation, round by round, so nothing is lost.

**Round 1: the audit (§2).**
- Found the two clocks.
- Found that stars are almost never shown and that the motion is invisible.
- Found the empty band, the faint hue and the glaring dark mode.

**Round 2: proposals.**
- Split the meanings.
- A living sky: continuous colour, warm light, stars, shooting stars, clouds.
- A seeded landscape per journey.
- A mood for each phase, with the sky of memories.
- Motion: opening, scroll, taps.
- Fixing the size and dark mode.

**Round 3, kept:**
- The real sun and the true moon: continuous phase, orientation, surface, times.
- The living sky.
- The moods and the motion.
- The almanac accuracy, to within one minute.
- Polar honesty.
- Sky colour from the sun's height.
- A sky without a place.
- The new astronomy module, the position record and the hero split into pieces.
- SVG with gradients.
- Performance with a safety net.

**Round 3, changed:**
- **A path on the ground → the arc stays** as the Ayana: a course across the sky, travelled part glowing, the rest faint, the traveller a coloured dot.
- **Six landscape types chosen by the traveller → land from real data**, automatic, never foolish, with an override out of the way.
- **Typing or tapping where you are ("I'm here now") → rejected.** The phone's real position is read automatically after one permission.
- **Choosing a time zone → it follows the place.**
- **GeoNames as the way to find a place → demoted** to the fallback before arrival.
- **Moon names:** tithi by default, English as an option, never both at once.
- **Shooting stars:** clearly visible and not rare in the app. (The suggestion to borrow showers from across the world became a compressed real rate, since meteors fall every night and showers are annual.)
- **Dark mode's bright morning sky:** kept as true, softened.
- **Accuracy:** within a minute is enough; scientific truth over convention, always.
- **Vector only, beautiful at any scale.**
- **Real stars:** later, not now.

**Round 4: these clarifications.**
- **Words** go at the bottom, on the land (§4).
- **The sky of memories** was explained, and its moon is the true one from the last night or none (§11).
- **Settings** must always offer a way to ask for location again, or to unblock it, and to turn location and everything depending on it off (§5).
- **GeoNames stays** for before arrival, because a map does not turn names into places and the phone does not know where you are going (§5).
- **A real vector world map:** yes, as its own feature, designed next (§14).
- **The app's size:** 2–5 MB, preferring the low end, with a budget test and real PWA groundwork (§15).
- **Seasons** added, as season, never weather (§8).
- **This page** becomes the complete record, with a checklist (§19).

**Round 5: settling the open points.**
- **The sky of memories keeps the moon of the last night there**, together with the stars: background stars, the journal's constellation, that moon, and the journey's land, all muted and still. Stars alone would be flat (§11).
- **The world map gets real detail:** elevation bands for mountains, named ranges and peaks, cities and towns with names, regional rivers, states and provinces, not just coastlines and countries (§14).
- **One dataset, many uses:** the map's places are the place list; its elevation bands and coastline are the hero's land facts. No byte is paid for one use only (§14).
- **The place list is an experiment**, measured by tier for size and for how well it finds real journey names, and kept only if it earns its bytes (§5).
- **Regions, not one big file:** the world is cut into regions and the names into shards, fetched from Ayana's own host when first needed and kept offline, so a detailed map and a small app go together (§15). *(Superseded in round 15: one world file, shipped with the app.)*
- **No PWA work now.** A manifest and service worker are a separate piece, much later (§15).

**Round 6: the prototype** ([`prototypes/hero.html`](prototypes/hero.html), a single page that runs in any browser). It confirmed the astronomy (sunrise and sunset within a minute of published tables for London and New York; new and full moons within a minute; Tromsø's midnight sun) and proposed these, for review:
- **Below the equator the sky runs right to left.** Facing north, as the picture must there, east is on the right. Truth wins over the arc's direction; the arc still runs left to right as a journey.
- **The dates sit at the arc's feet,** so the words on the land are the eyebrow and the title; a dates line would say the same thing twice.
- **The drawn disc rests on the horizon.** A drawn sun or moon is far larger than the real one, so a strict "top edge at the true upper limb" made a moon 7° up look half set. Instead: its top edge meets the horizon at the published minute, it clears the horizon over the real two or three minutes, then rests on the horizon until its true centre climbs above it.
- **The moon's dark side shows only in a dark sky.** In daylight and twilight only the lit part is drawn, as the eye sees it.
- **The traveller marks today;** the arc has no separate tick for today beside it.
- **The memory moon is taken at its highest on the last night,** between sunset and sunrise; if it was not up, there is none.

**Round 7: your notes on the prototype (open; nothing decided or built yet).**
- **Working well, keep:** the opening, the shooting star, and how the sun and moon move.
- **The arc and the sun look alike.** Both trace an arc, so neither is distinct, and the picture can confuse. To rethink, keeping the arc as the Ayana.
- **Clouds jump.** They vanish and reappear somewhere else instead of drifting continuously from one side to the other. Cause found in the prototype: every redraw (each minute, each slider move) re-seeds their places and restarts their drift. They must drift continuously across redraws.
- **Shooting stars: more of them, not realism.** More frequent than in nature, but not so frequent they become silly. Large showers shown whenever they happen, to keep the sky surprising. The rate is to be agreed (§7). In the prototype they fall only when it is dark at the chosen place, so a daytime visit shows none.
- **The land is dull, and needs to be far better.** Plains and hills differ only in how much they undulate, and the city is weak. Wanted:
  - land that is more dynamic and interesting, and specific to the place, drawing on the place names and map data (§14);
  - a richer set of land templates;
  - gentle movement in the land itself.
- **Seasons barely show.** They only tint the land: no rain, no snow, nothing moving. Falling weather was ruled out as untrue (§8). You are not pushing for it, but the seasons need to read far more strongly.
- **The screen feels static.** No insects, no drifting things. These can come later, not now.
- **The hero must fold, not vanish.** In the prototype the hero scrolls away and a separate bar fades in at the top of the screen. Wanted instead:
  - **It stays.** The hero card itself stays at the top as you scroll, and shortens in height until it is a slim strip.
  - **It keeps its shape.** It remains its own card, the same rounded shape, width and gutters as the other panes on the screen, never a different-looking bar.
  - **The strip keeps the live sky.** It holds the sky's colour of the moment, a small true sun or moon at its real place across the strip, the title, and the day.
  - **The motion is continuous.** As it shortens, the land moves slower than the words, the arc and land fold away, and the words settle into one line. Scrolling back up unfolds it the same way.
- **The memory stars look like ordinary stars.** The journal's stars in the sky of memories are dull and cannot be told apart from the background, so nothing says they can be tapped or that they mean something. They need their own life (a twinkle, or some other gentle sign) that says *these are yours, touch one*.

**Round 8: the arc becomes the sun's real course (direction chosen; details open, not built).** Chosen from three ways to stop the arc and the sun looking alike. The arc is no longer a symbol drawn beside the sun: it *is* the sun's course across the sky today, there. That is literally an *ayana*, so the name and the picture finally say the same thing.
- **The arc is today's true course of the sun,** from sunrise to sunset, in the projection of §6. Its shape is the season: high and long in summer, low and short in winter. The sun always rides exactly on it, so there is only ever one arc.
- **The sun comes up properly.** The opening draws the arc by the sun travelling it, from sunrise to where the sun is now, so the course appears as the sun makes it. Travelled: glowing in the journey's hue. Ahead: faint and dotted.
- **The arc's feet are sunrise and sunset**, with their times in small type, replacing the journey's dates there.
- **At night the arc belongs to the moon.** The rule: the arc is the course of whichever light rules the sky now.
  - **Night with the moon up:** the arc is the moon's course tonight, rise to set, and the moon rides on it.
  - **Before the moon rises:** its coming course shows faint and dotted, with its rising time at its foot.
  - **The moon won't rise before dawn:** there is no arc, only stars.
  - **Twilight:** the sun's arc fades as the sky darkens and the moon's grows in, and the reverse at dawn.
  - **The moon by day:** drawn at its true place, pale, without a course (the sun's arc rules).
- **Polar days and nights:** the midnight sun's course runs edge to edge all day. In polar night, the moon's course alone.
- **The sky of memories:** the arc is the course of the moon on the last night there, with that moon on it and the journal's constellation above.
- **The traveller dot goes; the sun (or moon) is the traveller now.** Open: how the journey's days show. Options:
  - the eyebrow alone (*Day 3 of 6*);
  - a quiet row of day beads along the horizon line, today lit, each one opening its day;
  - the beads only in the slim bar.
- **Open: the journey's dates** now that the feet carry sunrise and sunset. Options: a small line under the title again, or only in Days.
- **Rules kept:** the two-clocks rule still holds. The arc shows only today's sky, never journey progress, so the sun's place and the journey's never contradict.

**Round 9: the second prototype** ([`prototypes/hero.html`](prototypes/hero.html)). Built from rounds 7 and 8, for review; nothing decided yet:
- **Three arcs to compare,** live and side by side, by day and by night:
  - **A**, the sun's course (the moon's by night), with the journey's days as beads on the horizon;
  - **B**, a low bow;
  - **C**, a thread of lanterns.
- **Shooting stars:** night only. The first comes within half a minute of a dark sky, then about one a minute, and several a minute on shower nights.
- **Clouds** drift continuously, phased by the clock, so a redraw never moves them.
- **The land, rebuilt:**
  - **Trees by climate:** palms by tropical seas, conifers in the cold, broadleaf in green places, acacia on dry hills.
  - **Land features:** boulders (Hampi), tea terraces (Munnar), fields and hedgerows on plains, dunes shaded on their lee side and rippled.
  - **Mountains and towns:** snow on high peaks, mist in the valleys, towns as small roofed houses with a tower.
  - **The sea:** a swell, a passing sail by day, foam at the shore.
- **Cities seen from above their rooftops:**
  - **Rows:** hazy far towers, mid-rises, near rooftops, in urban colours, lit on their sunny side.
  - **At dusk and night:** windows coming on as it darkens, street and shore lights, moving cars, blinking aircraft lights.
  - **The sky above:** the city's glow, which dims the faint stars.
- **Seasons, insects and drifting things:**
  - **Wet season:** lush greens, low fuller clouds, fireflies on humid nights, butterflies by day.
  - **Autumn and spring:** autumn trees and falling leaves; blossom and petals in spring.
  - **Snow:** bare branches and sparkle in the sun.
  - **Heat:** shimmer and dust in the light.
  - **Birds** cross at dawn and dusk.
  - **Falling rain and snow:** only as an experiment you can switch on, labelled as not the true weather.
- **Memory stars:**
  - They pulse slowly in the journey's light.
  - The constellation traces itself on opening.
  - A one-time hint, *Tap a star to read that day*, steps aside after the first tap, and a tapped star brightens.
- **The hero folds** into a slim card of the same shape as you scroll. The card holds the live sky's colour, the sun or moon at its true place across the strip, the title and the day.

**Round 10: decisions on the second prototype (decided; not built yet).**
- **The arc: B, made more restrained.** The low bow's position and the way it fills as the journey goes are kept. It becomes:
  - thinner than B now, but a little thicker than C's thread;
  - quieter, less prominent.
  - The day beads stay.
  - The sun moves freely in the sky above it, so the sun's course is not drawn as the arc (A is not taken, and C's lanterns are not taken).
- **Falling rain and snow: dropped.** They are untrue, and graphically too costly for what they give.
- **Seasons, insects and drifting things stay** as described in round 9, with no changes:
  - **Monsoon:** lush greens, low clouds, fireflies on humid nights, butterflies by day.
  - **Spring:** blossom and petals.
  - **Autumn:** russet trees and falling leaves.
  - **Winter:** bare branches and sparkle on snow.
  - **Heat:** shimmer and dust.
  - **Birds** at dawn and dusk.
  - **Restraint:** fireflies and the like are never many or too frequent, but they are there. All of them must be visible enough to be noticed: in review, the birds were seen, the butterflies, petals, fireflies and falling leaves were not.
- **Landscapes:** now good. Keep them.
- **Memory stars:** good as they are.
- **Cities still do not work.**
  - Mumbai looks broken: near towers stand behind the title and hurt it; the shore reads as a green hill with towers in a corner; the far skyline floats on the water.
  - **Cities must be automatic, for any city in the world, never designed per city.** The look comes from facts the data gives: the city's size (from the place list's population), sea or not, climate, and the hills behind. Its shapes come from the journey's seed. To be reworked.
- **Cost is a real concern.** The second prototype visibly strains a desktop computer.
  - The rule: graphics are not degraded now, but the hero must run smoothly on ordinary modern phones.
  - Before building, it is measured on a phone-class CPU (the existing 4× slowed budget).
  - It is designed to be cheap by construction:
    - one hero, not dozens;
    - the still land and sky drawn once and kept, only what moves redrawn;
    - far fewer separately animated elements;
    - no SVG filters;
    - paused out of view and in reduced motion.
  - Only if a measured effect still fails its budget is it cut, and then only with your agreement.

**Round 11: life through the year, cities, and the next step (noted).**
- **Verified and liked:** Hampi in October shows fireflies at night and butterflies by day. The rest of round 9 is approved.
- **Life wherever it is true, through the year.** Not something moving on every screen at every moment, but wherever a place and season reasonably have life, show it. No butterflies in a desert. To plan as a calendar of life by climate and season, each item only where it is true:
  - **Deserts:** wind lifting sand off the dune crests, a hawk circling, dust in the light, clear night skies.
  - **Cold and snow:** spindrift off ridges, chimney smoke from a town's houses, crows over snow.
  - **Seas and coasts:** gulls, sails, swell, foam.
  - **Mountains:** an eagle circling, mist in the valleys.
  - **Tropical places:** swaying palms, butterflies, fireflies.
  - **Temperate summers:** swallows, drifting seeds.
  - **Dry places:** kites wheeling in the heat.
  - **Warm dusks:** bats.
  - **Cities:** lights, traffic, aircraft lights crossing the night.
  - **Everywhere at night:** shooting stars.
- **Cities are the one part left to rework,** in their building placement and in how the buildings look. Their character must come automatically from facts about the place (its size, the sea, the climate, the hills), which is why place names and map data matter.
- **A journey whose name is not a place** (*Mum's 60th*) must not look plain. Since it is not a real place, its land need not be real: an imagined land, chosen from the journey's seed, beautiful rather than neutral.
- **Cities, the plan (not built):** automatic for any city, from facts alone.
  - **Facts used:** size from population (town, city, large city, megacity); the sea; climate, which decides materials and roofs; hills behind.
  - **Composition:** the words always sit on a calm, plain foreground. On the coast that is a waterfront wall, with lamps at night, looking across the water at the city. Inland it is a quiet silhouette of near rooftops with street trees.
  - **The city:** stands in the middle band as one coherent skyline. It rises to its tallest where the city's centre falls and tapers to low-rise at the edges, in two overlapping depths.
  - **Buildings:** glass towers reflecting the sky in large cities; setbacks, crowns, water tanks or pitched roofs by climate.
  - **Anchoring:** haze where the buildings meet the ground or water, and reflections on the water, so nothing floats.
  - **At night:** lit floors rather than scattered dots.
  - **A known limit:** data cannot know local height rules. Kyoto, a large city kept low by law, would show towers, so large cities' towers stay modest.
- **Long journeys (open; to design):** a month or three, or an extended stay.
  - **The arc's beads:** one per day up to about two weeks; one per week for longer journeys; one per month for stays of months. Today's bead is lit, the fill along the bow stays continuous, and the eyebrow keeps the exact day (*Day 34 of 92*). Tapping a bead opens that week or month.
  - **The constellation:** one star per entry while there are few (up to about fifteen). Beyond that:
    - one star per week (or per month for very long stays), brighter where more was written, joined in order;
    - the final reflection always its own star;
    - single entries as a faint dust of points along the journey;
    - tapping a star opens that week's entries.
  - **The aim:** the sky never becomes cluttered, however long the journey.
- **Next:** after the cities, reconcile everything and wire the hero into the live app.

**Round 12: the third prototype** ([`prototypes/hero.html`](prototypes/hero.html)), for final review before the app:
- **The arc** is the restrained low bow: thinner than B, a little thicker than C's thread, quiet. It fills in the journey's hue as the journey goes, with day beads and a small traveller. The sun and moon move freely above it.
- **Long journeys:**
  - **Beads:** one per day up to two weeks, per week up to about four months, per month beyond. The eyebrow keeps the exact day (*Day 34 of 92*), and tapping a bead opens that day, week or month.
  - **The constellation:** one star per entry up to fifteen. Beyond that, one star per week (per month past about four months), brighter where more was written, with each entry as faint dust and the final reflection its own star. Tapping a week's star shows its entries.
- **Cities, rebuilt automatically from facts** (size, sea, climate, hills):
  - **The skyline:** one coherent skyline, tallest where the centre falls and tapering at the edges, in two depths.
  - **Buildings:** glass towers reflecting the sky; setbacks and crowns, one landmark (stepped with a spire where the facts say supertall); water tanks in hot climates, pitched roofs in temperate and cold ones; a parapet catching the light, the shaded face; faint floor lines by day, lit floors as window rows by night; a blinking red light on the landmark.
  - **Anchored:** haze at the base and, on the coast, a reflection: a soft band by day, trails of light and a string of shore lights by night.
  - **The words' corner (bottom left) is always calm:**
    - on the coast, a waterfront wall with railing and lamps, rising on the left, with the city along the shore to the right;
    - inland, near rooftops rising on the left, with the skyline, a lit street with traffic, and street trees in the season's colours to the right.
- **An imagined land** for a journey whose name is not a place, chosen from the journey's seed among beautiful lands (green hills, meadow, alpine, a palm coast, tea terraces, boulder hills). Labelled imagined in the readout.
- **Falling rain and snow** removed (brought back by season in round 15).

**Round 13: the refined look (fourth prototype, for review).** The prototype keeps the *Current* look and adds a *Refined* one, with a switch and a side-by-side section (now, a night, the sky of memories, the Home card).
- **The dates and the bow, corrected.** The bow stays exactly as it was. The dates move instead, never the bow: each sits beside its end of the bow, inside it, with clear room (about 9 px, more when the traveller rests at that end).
- **The refined look:**
  - **One focal light:** the sun or moon leads; the bow, markers and land are quieter; the moon by day is paler (dimmed, never invisible).
  - **A painterly grade:** noon slightly less saturated, shadows warmed, highlights softened toward paper. Every colour passes through it.
  - **A whisper of paper grain:** a transparent speckle drawn once, needing no blending.
  - **Deeper, softer distance:** far land fades further into the sky, with a haze along the horizon.
  - **Fewer, slower movements that still breathe:** a third of the stars twinkle, slower; clouds, sway, swell and glints slower; the traveller still.
  - **Quieter captions:** the eyebrow and dates in italic serif, sentence case.
  - **Cities suggested more than drawn by day:** hazier skylines, floor lines gone, detail only where the light falls.
  - **The inland city foreground:** faint parapets and seams, fainter where the words sit.
  - **The sky of memories:** a warm, faded night with lifted blacks, like an old photograph.
- **For both looks:** the sun, moon, markers and stars are buttons to a keyboard and a screen reader, with words for what they hold.
- **Still to decide:** how the hero sits on Home (size and treatment of the smaller card).
- **For the app:** a readability test sweeping every hour and every land.

**Round 14: the look is chosen; what is still owed (noted, not built).**
- **The refined look is the one to build.** The *Current* look stays only in the prototype, for comparison, and goes when the prototype is retired.
- **Home: a shorter full hero,** not a sky window. The same scene at about 260 px: sky, sun or moon, bow and land, with the calm corner kept under the words. The bow's markers and dates are left out at that size, the whole card opens the journey, and the move between Home and the journey page carries the same sky across. A sky-only strip was considered and set aside: it loses the land, which is half of what makes each journey recognisable.
- **Owed from round 13, to finish in the app, not the prototype:**
  - **The inland city foreground.** The faint parapets and seams are there, but on a phone they can still read as one flat dark block (Kyoto). In the app it must read as near rooftops at a glance while staying quiet under the words. It is judged on a real phone, and strengthened if needed.
  - **Readable words everywhere.** Each scene already picks light or dark words for its ground and adds a soft shade when contrast falls short. Still owed: the automatic sweep, every hour across a day and a year, at many latitudes, over every land and city, both looks of the page (light and dark), and the sky of memories. Words must pass WCAG AA contrast against the ground actually behind them.
  - **Keyboard and screen reader, completely.** The basics work (the sun, moon, markers and stars are buttons with spoken words, and open with Enter or Space). Still owed:
    - focus moves into a card when it opens, and returns to what opened it when it closes;
    - Escape closes the card;
    - a sensible tab order: the sun or moon, then the bow's markers in order, then the stars in order;
    - what a card says is announced when it appears;
    - the hero as a whole has one short description (*The sky over Hampi now: late afternoon, a waxing gibbous moon rising*), and the drawing itself is hidden from screen readers;
    - the slim folded card and the Home card are each one link with words.
  - **Views not yet checked, each to be seen and fixed:**
    - the last day of a journey;
    - reduced motion (the true still frame, nothing moving);
    - the slim folded card, in the refined look;
    - polar day and polar night;
    - below the equator (the sky mirrored, the sun crossing to the north);
    - very long journey names, wrapping over the land;
    - narrow phones (about 320 px wide) and wide screens;
    - the Home card at its new size;
    - the welcome card (no journeys yet);
    - one-day journeys, and journeys of many months.
- **Cities as dense as they really are.** Today every city of a size gets about the same number of buildings, so Mumbai shows only a few. A metropolis should look like one: many buildings, packed close. But size is not density: Kyoto is dense and low, Oslo or Bergen spread out with trees between, Dubai tall but with gaps. So the city takes two facts, not one:
  - **How dense:** how closely it is built (people per built-up area).
  - **How tall:** its typical building height.
  - **What they change:**
    - *Dense*: more buildings, little or no sky between them, a third depth of buildings behind, a mass of mid-rise filling the gaps between towers, and the skyline running wider across the scene.
    - *Spread out*: fewer buildings with gaps, trees and hills showing between them, lower and more scattered.
    - *Tall*: towers, setbacks and a landmark. *Low*: a sea of roofs, a few modest blocks, no towers.
  - **Examples, as the data should place them:** Mumbai and Hong Kong dense and tall; Kyoto dense and low; Oslo and Bergen spread out and low; Dubai tall with gaps; a hill town small and close-packed.
  - **Where the facts come from (to confirm in the world data experiment):** the Global Human Settlement Layer (European Commission, open data, CC BY 4.0) publishes, for each urban centre, its population and built-up area, which gives density, and a layer of average building height. Reduced to a small density class and height class for each place in the place list, they should cost a few bytes per city. They also answer round 11's known limit: Kyoto stays low because the data says it is low, not by keeping every city's towers modest.
  - **Without those facts,** the city follows its size alone, with modest towers, as now.
  - **Kept true regardless:** the words' corner stays calm however dense the city; and a dense city is drawn as a few merged shapes, drawn once, so more buildings cost almost nothing on a phone.

**Round 15: nothing degraded, one world file, offline, and rain and snow by season.**
- **Considered and rejected: one online map service as the hero's only source of facts.** It would have meant thinner land, simpler cities and seasons, an internet connection, and a third party seeing each destination. The hero stays as designed: true, deep, alive, with dense cities, seasons, and the land before the trip.
- **One world file of our own, shipped with the app, offline.**
  - The open sources are ingredients a build script reads once; the app imports none of them and calls no service:
    - Natural Earth: coasts, land and borders;
    - GMTED2010: elevation;
    - GeoNames: places, population and time zones;
    - Köppen–Geiger: climate;
    - the Global Human Settlement Layer: how densely and how tall cities are built.
  - The script boils them down into one file of Ayana's own: land facts, map shapes, the place list and the zone cities.
  - The file ships with the app and is kept on the phone: no fetching by region, no shards, no service (§15).
  - The budget is about 1–2 MB for the world, accepted.
- **How the whole world fits:** facts, not pictures (§15). A byte or so for each square of land about 10 km across, which compresses well because neighbours are alike. Shapes are simplified to atlas scale, and names are short.
- **Every place on Earth, not only cities.**
  - The land facts cover every square of land, so a sojourn in the wilderness gets its true land from its position, with no name needed.
  - The place list (towns down to the chosen size, plus regions, islands, parks, mountains, lakes, beaches and heritage sites) is needed only to find a place by name before the trip.
  - When no name matches, the journey can be placed with a tap on the map, and is never required to be.
- **Seasons inferred, not looked up.** The climate type, hemisphere, latitude, altitude and month are enough: the season's picture, not a record. Monthly climate normals (WorldClim) are dropped as an ingredient.
- **Rain and snow are back, by season** (reversing round 12):
  - Where and when the season brings them, they fall, on most days of that season.
  - The days are chosen from the date, in proportion to how wet or snowy the season is.
  - Fine, light and slow, never hiding the sun, the moon or the words.
  - The card calls it the season, not a forecast.
- **The map, as intended: an aesthetic keepsake, not navigation.**
  - A journey's line in its hue, on Ayana's own low-detail vector map: close for a journey within one region, a wide map across states or countries, a globe across oceans.
  - Drawn by Ayana from the same file, with its own small projection: no map library, no tiles, no service.
  - It needs a thinned trail of positions along each journey, on the phone only.
  - It is designed in its own page later (§14).
- **Next: stage 0 of the plan below (§18).**

## 18. Order of work, and later

The prototype has done its job: the look is chosen (round 14, §17). The hero is now built into the app in stages. Each stage is complete and tested on its own, and is shown in the real app before the next begins.

0. **Settle.** This page is reconciled into the final spec: the refined look, the Home card, dense cities, and everything owed from round 14. Reference screenshots are taken from the prototype to build against.
1. **Astronomy.** The prototype's sun and moon move into a pure module, tested against published tables: rise and set to the minute, phases, tithi, polar day and night, both hemispheres. The journey's read model gains its `sky`. Until location exists, the sky comes from the time zone's city, marked approximate.
2. **The hero.** Rebuilt in the app's own code as separate pieces (§16): the sky, the sun and moon, the bow, the land, cities, life, the sky of memories. Built cheap from the start: still parts drawn once, only what moves updated each minute, paused off screen, reduced motion respected. The land uses the imagined lands until real data exists, so nothing is ever wrong. The Home card at about 260 px. Performance measured with the app's slowed-CPU budgets, and the numbers reported.
3. **Motion and touch.** The opening, the fold into the slim card, the sun and moon card, markers that open days and weeks, the moon names setting, and keyboard and screen reader access in full (round 14).
4. **Memories and long journeys.** The constellation from real journal entries, weekly and monthly grouping, and the moon of the last night.
5. **Location.** The one-time ask, each journey's latest position, Settings → Location in every state, and the name lookup before arrival (§5).
6. **Ayana's world.** The build scripts that turn the open sources into one world file: land facts, map shapes, the place list (with each city's density and height) and the zone cities; the size budgets; real land, real seasons with their rain and snow, and properly dense cities, everywhere on Earth.
7. **Finish.** The readability sweep, every view in round 14's list checked, reference screenshots, performance and size budgets, and the guide, README, ARCHITECTURE, STYLE and this page describing what was built. Then **the prototype is retired**: `prototypes/` is deleted, and this page keeps the record.

Seasons, with their rain and snow, are built in stage 2 from the climate type, and become real for each place in stage 6. Stages 1 to 4 give the whole experience with imagined lands; stages 5 and 6 make the land and its cities real.

**Later:**
- **The world map and atlas** (§14), in their own design page, drawing the same file: a journey's line, the atlas, the globe, and the trail they need.
- **A full PWA:** manifest and service worker, a separate piece of work.
- **Geotagging:** where a note was written, where money was spent. It builds on the same position, as its own decision.
- **The real stars:** the actual stars over the place tonight, from a small bright-star catalogue. To explore, not promised, and only if it can live with the sky of memories.
- **Live weather:** only with a network and an explicit privacy decision. The real weather would then replace the season's rain and snow (§8).

## 19. Checklist

Verify the build against this. Each line is a promise made in this page.

**Truth**
- [ ] The sky's colour follows the sun's real height, blends continuously, and updates every minute.
- [ ] The sun is at its true place (hour angle across, altitude up; centre is due south, or north in the southern hemisphere).
- [ ] The sun's top edge touches the horizon at the published sunrise and sunset minute (within one minute).
- [ ] The moon is at its true place, with its exact lit fraction, waxing or waning, and its true tilt for the latitude and moment.
- [ ] The moon has its surface (rim darkening and maria), earthshine on crescents, warmer colour near the horizon, and shows pale by day when up.
- [ ] Polar days and nights say so.
- [ ] The tithi is the one in effect now, with when it ends. Moon names are a setting (Tithi by default, English), shown one at a time.
- [ ] Without a place, the sky comes from the time zone's city, and times are marked approximate.
- [ ] Astronomy tests pass against published tables, within a minute.

**Where**
- [ ] The phone's position is read automatically while a journey is under way and Ayana is open, at low power, and never sent anywhere.
- [ ] Each journey remembers its latest position; positions are saved only to a journey under way.
- [ ] Before arrival, the place comes from the journey's name (and plans' places) via the place list (if the experiment keeps it), used only on a confident match, and gives the time zone.
- [ ] The time zone follows the place; the editor's field is only a hidden correction.
- [ ] The first open shows Ayana's own card before the browser prompt; *Not now* doesn't use up the prompt.
- [ ] Settings → Location handles every state: not asked, dismissed, blocked (with steps for this browser), allowed (with *updated · near …*). It has the *Use my location* switch and *Forget where journeys have been*.
- [ ] The only reminder is one line in the sun and moon card.

**The picture**
- [ ] Layers are, back to front: sky, clouds, arc, land, sun and moon. Nothing covers the sun or moon.
- [ ] The land stays below the true horizon line.
- [ ] The words sit bottom-left on the land; a long title grows the land, not into the sky.
- [ ] About 340 px on a phone, with no empty band.
- [ ] Home shows a shorter full hero (about 260 px): the same scene, the words on their calm corner, no markers or dates on the bow, and the whole card opens the journey.
- [ ] The arc has dates at its feet, a glowing travelled part, a faint dotted part ahead, and day ticks (weeks for long stays) that open their day.
- [ ] The traveller is a small, crisp dot in the journey's hue, never mistakable for the sun, at the exact point of the journey.
- [ ] Warm light on the sun's side; silver moonlight at night.
- [ ] Stars in three depths fade in through twilight.
- [ ] Shooting stars: about one a minute on ordinary dark nights, more on shower nights, clearly visible, one at a time, never at first, never in the sky of memories. Showers are named once in the card.
- [ ] Two or three soft clouds that follow the climate and season and never cover the sun or moon.
- [ ] Cities are as dense and as tall as the data says (a metropolis packed with buildings, Kyoto dense and low, a Norwegian city spread out), the words' corner stays calm however dense, and without those facts a city follows its size alone.
- [ ] The inland city foreground reads as near rooftops on a real phone, and stays quiet under the words.
- [ ] The land's character comes from data (form, dress, sea, city), combines, never draws rivers or lakes, and stays neutral when unsure. Its shapes are seeded by the journey, and there is an *Automatic* override in the edit sheet.
- [ ] Seasons show in the land, light and sky only where true (wet season, snow, autumn, spring, heat), inferred from the climate type, hemisphere, latitude, altitude and month; drifting details are rare.
- [ ] Rain and snow fall on most days of their season, chosen from the date and in proportion to the season; fine, light and slow; never hiding the sun or moon or the words; none in the sky of memories or with reduced motion; the card calls it the season, not a forecast.
- [ ] Dark mode keeps the true sky, slightly softened, and the edge settles into the page.
- [ ] Contrast holds at every hour: the sweep (hours of a day and a year, many latitudes, every land and city, light and dark page, the sky of memories) passes WCAG AA for the words.

**Phases**
- [ ] Before: the real sky over the destination, the traveller at the left foot, a horizon glow growing through the last month.
- [ ] Away: live. Last day: arc almost full, the home foot glowing.
- [ ] After: the sky of memories. It is still, muted, with journal entries as stars along the journey joined in order and the final reflection brightest. Stars open their entries; the moon is the one that was over the journey on its last night, at its true phase, tilt and place.

**Motion**
- [ ] Opening, once per visit, about 1.2 s: the arc draws to today, the sun or moon travels its course from rise to now, the stars settle.
- [ ] Scrolling: parallax, then a slim bar with title, tiny true sun or moon, and day.
- [ ] Tapping the sun or moon: times, tithi, shower, where the sky comes from, and today's sun course drawn faintly.
- [ ] Pauses off screen; reduced motion gives the true still frame.

**Access**
- [ ] The sun, moon, markers and stars are buttons with spoken words, opened with Enter or Space, in a sensible tab order.
- [ ] Opening a card moves focus into it and announces it; Escape closes it; focus returns to what opened it.
- [ ] The hero has one short description; the drawing itself is hidden from screen readers. The slim card and the Home card are each one link with words.

**Views seen and right**
- [ ] Before, away, the last day, after; one-day and many-month journeys.
- [ ] Reduced motion; the slim folded card; the Home card; the welcome card.
- [ ] Polar day and night; below the equator.
- [ ] Very long names; narrow phones (about 320 px) and wide screens; light and dark.

**Built well**
- [ ] The refined look (round 13): one focal light, the grade, the grain, deeper distance, slower motion, quiet captions, hazy cities by day, the warm sky of memories.
- [ ] SVG and gradients only, no images; sharp at any size.
- [ ] Performance budgets hold with the sky running on the slowed CPU.
- [ ] Ayana's world is one file that ships with the app, covers every square of land on Earth, works offline, and stays within about 1–2 MB (the app about 2–3 MB); each part stays within its budget.
- [ ] A journey in the wilderness gets its true land from its position, with no name needed.
- [ ] The hero's land facts are read from the same dataset the map will draw; nothing is stored twice.
- [ ] The place list's tier was chosen by measured size and match quality, with the travellers' places always in; an unmatched journey can be placed with a tap on the map.
- [ ] Data licences and credits in the README and the guide.
- [ ] STYLE, ARCHITECTURE, README, the guide and this page describe what was built.
- [ ] The prototype is retired: `prototypes/` is deleted.

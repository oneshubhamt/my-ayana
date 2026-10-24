# The hero: the sky over a journey

The design of the card that opens a journey, and why it is the way it is. It was agreed in conversation, round by round, and is being built in stages (§18). As each part lands, this page is updated to describe the app as it is.

**DATA phase 12:** journey screens read one coherent indexed graph directory. History cleanup preserves current trail facts and every note-writing session, so last-position skies and memory stars retain their source data. Side-trip pictures and Everyday surfaces landed in phase 11. The world atlas and other unbuilt hero stages below remain separate work.

**This page is the final spec** (settled in round 17, §17). §1–§16 describe the hero to build. §17 keeps the conversation round by round: every detail agreed, and every proposal changed or dropped. §18 is the order of work, and §19 the checklist to verify the build against. Nobody should need the conversation to build it.

**The prototype is the reference** ([`prototypes/hero.html`](prototypes/hero.html), with screenshots at fixed instants in [`prototypes/reference/`](prototypes/reference/)). Where this page and the prototype agree, the prototype's code is what the app follows. Where a later round changed something the prototype doesn't show (round 14 onward: the Home card, dense cities, access, readable words everywhere, rain and snow by season, the world file), this page wins.

The principle sits in [STYLE.md](STYLE.md); how it is built will be in [ARCHITECTURE.md](ARCHITECTURE.md). The world's data the hero draws on, the place list and the map are designed in [PLACES.md](PLACES.md).

**DATA phase 8:** long notes now appear on every observed writing day in the journal and memory sky, retaining one identity. Star placement, accessible labels and cards use the writing session's observer zone. The final reflection remains one star at its latest writing day. Recent permitted phone callbacks can geotag note writing; atlas lookup, map drawing and automatic money geotagging remain separate work.

The whole of it in one line: **the sky is true; the arc is the Ayana.**

## Contents

1. [Why the hero matters](#1-why-the-hero-matters)
2. [Where it starts: the hero today](#2-where-it-starts-the-hero-today)
3. [One picture, two truths](#3-one-picture-two-truths)
4. [The composition](#4-the-composition)
5. [Knowing where](#5-knowing-where)
6. [The real sky](#6-the-real-sky)
7. [The living sky](#7-the-living-sky)
8. [Seasons and life](#8-seasons-and-life)
9. [The bow and the traveller](#9-the-bow-and-the-traveller)
10. [The land](#10-the-land)
11. [A mood for each phase](#11-a-mood-for-each-phase)
12. [Motion](#12-motion)
13. [Words, the look, dark mode, and the other cards](#13-words-the-look-dark-mode-and-the-other-cards)
14. [Ayana's world and the map](#14-ayanas-world-and-the-map)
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
- **Vector, never images.** Everything is drawn from mathematics as SVG shapes and gradients: clean, and sharp at any size. The one texture is the paper grain (§13), a faint speckle generated on the phone, never an image file.
- **Full quality on good modern phones.** We do not design down for weak, cheap phones. An effect is dropped only if measurement shows it is too slow (§16).

## 2. Where it starts: the hero today

The audit that began this (code: `src/presentation/views/hero.ts`, `src/presentation/sky.ts`, `styles.css`, the hero section). It describes the app until stage 2 (§18) replaces it.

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
| **The bow** | The journey: *ayana*, a course | A quiet low bow across the sky, from the first day (left) to the last (right), filling in the journey's hue as the journey goes |
| **The traveller** | Where you are in the journey | A small crisp dot on the bow in the journey's hue, with a soft halo |

*Ayana* is Sanskrit for a course, a path, as in *uttarāyaṇa*, the sun's northward course. The bow is a journey drawn across the sky. It is never the sun's course: the sun and moon move freely above it, at their true places (round 10, §17).

The traveller must never be mistaken for the sun: it is smaller, coloured in the journey's hue and crisp-edged, while the sun is a large soft bloom.

## 4. The composition

**From back to front:**
1. **The sky:** its colour; the twilight glow on the horizon where the sun is; a city's glow at night; the glow at the bow's feet before a journey and on its last day (§11).
2. **Stars and shooting stars.**
3. **The moon's glow** at night.
4. **Clouds.**
5. **The bow, its markers and the traveller;** in the sky of memories, the journal's constellation.
6. **The land and its cities,** entirely below the horizon line.
7. **Life** (birds, insects, drifting leaves) and the season's rain or snow.
8. **The sun and the moon,** in front of everything, behind nothing.

Over the picture lie the paper grain and the words, which sit on the land.

**Nothing ever covers the sun or the moon:** not the land, a cloud, the bow, the traveller, life, rain or the words.

**The horizon line is the true horizon** (0° altitude). The land lives below it, as seen from a height: far ridges, rooftops, dunes or sea recede toward you, and none rises above the line.

**The words sit at the bottom, on the land** (decided over the top-left and top-right):

- The sky stays open. With the true projection (§6), a high sun reaches the top of the picture: top centre at noon, the upper left in mid-morning, the upper right in mid-afternoon. Words in either top corner would sometimes sit over the sun or moon.
- The land is ours to colour, so it is always a steady, readable ground. The sky changes every minute.
- Sky things are in the sky and words are on the earth: a calmer, clearer picture.
- Top-right was considered and rejected: left-aligned text reads awkwardly against the right edge, and it is where the afternoon sun climbs.

The eyebrow and title sit bottom-left on the land, which is always calm there (§10). The journey's dates sit beside the bow's ends (§9), so there is no dates line under the title.

**Proportions:**
- **The horizon line** is at 60 % of the hero's height: the sky takes the upper 60 %, the land the lower 40 %.
- **The scene scales with its size.** It is designed at a phone card's width (354 px); every length is multiplied by width ÷ 354, but never by more than height ÷ 300, so a wide desktop card is the same picture with more sky across it, not a giant sun.
- **On a phone** the hero is 340 px tall, with no empty band: sky, bow and land fill it. It folds to a slim card of 64 px as you scroll (§12).
- **On Home** it is the same scene as a shorter full hero, about 260 px (round 14): sky, sun or moon, bow and land, with the words on their calm corner. The bow's markers and dates are left out at that size, and the whole card opens the journey.
- **A long title that wraps** makes the hero taller by its extra lines, so the land grows and the sky keeps its height.

## 5. Knowing where

Everything true about the sky depends on where the journey is. Ayana finds out by itself.

### Where the position comes from, best first

1. **The phone's real position, live**, while a journey is under way.
   - Read automatically whenever Ayana is open, at low power. Wi-Fi and cell are plenty: sunrise shifts by about a minute per 15–20 km.
   - It comes from the phone itself (its GPS and the system's location service), costs nothing, and is never sent anywhere by Ayana.
2. **Where the journey last was.** The journey remembers its latest position, so the sky stays right indoors without a fix, with location off, or after the journey ends.
3. **The journey's name, before you get there.** Before departure the phone is at home, not at the destination, and a map's shapes alone cannot help: they do not turn a name into a place. So Ayana looks the name up in the world's places that ship with the app: the same names the map labels its towns with, from GeoNames. The lookup runs on the phone, offline, and asks no one ([PLACES.md §4](PLACES.md#4-the-place-list)).
   - **Any word of the name can match:** "Hampi & Badami", "Mum's 60th in Jaipur". Plans' places are also read ("coracle ride, Hampi").
   - **Confident matches only:** a match is used only when it is clear, preferring the larger place and one that agrees with the journey's time zone, if set.
   - **It gives the time zone too.**
   - **When nothing matches** (a name that is not a place, or a corner of the wilderness the list does not know), the journey can be placed with one tap on Ayana's map, once the map exists ([PLACES.md §6](PLACES.md#6-the-map)). It is out of the way and never required; until then the sky comes from the time zone (below) and the land is imagined (§10).
   - **It is replaced** by the phone's real position on arrival.
4. **The journey's time zone.** Every time zone has a principal city with known coordinates, recorded in the time zone database itself (its `zone.tab`). The sky is close, the moon's phase is exact anyway, and sunrise and sunset times are marked as approximate (*≈ 6:14 AM*).

**Why a place list at all, with the phone's real position:** the phone only knows where you are, not where you are going. The list is what makes the anticipation sky (§11) and the land before the trip exact. It is the fallback before arrival, never the source once you are there.

**Wilderness never depends on a name.** The land comes from the world's facts at the position (§10), which cover every square of land on Earth. On the trip, the phone's position is enough, however remote. The name matters only to find a place before you go.

### The place list

How many places the list holds, how it is packed and how the tier is chosen are designed in [PLACES.md §4](PLACES.md#4-the-place-list). It holds towns down to the chosen size, plus the places travellers go that are not towns: regions, islands, parks, mountains, lakes, beaches and heritage sites.

**The time zone follows the place.**
- **During a journey**, it is the phone's own zone; the phone keeps it right as you cross borders.
- **Before a journey**, it comes from the place found by name.
- **Nobody chooses a time zone.** The trip editor's field becomes a correction tucked out of sight, for the rare mistake.

### Asking, once, and getting it back

- **First open:** Ayana shows its own calm card before anything else from the browser: *Let the sky follow your journey* (one line on why: the real sky, sunrise and the moon, where you are) with **Allow** and **Not now**. It sits under the sky on Home and on the journey page, where the sky it is about is in view, until it is answered, and only while asking can still help (not once the browser has said no).
  - Only **Allow** brings up the browser's prompt. Browsers always show their own prompt the first time, and no web app can skip it.
  - Because the browser's prompt is shown only after Allow, **Not now** never uses it up, and the question can be asked again from Settings.
- **After Allow:** automatic for good. There is never a button to press to update where you are.
- **Settings → Location** shows the state as it really is (the browser's Permissions API), and always offers a way forward:
  - **Use my location**: Ayana's own switch, on or off. Off stops reading the position and everything that depends on it (the live sky's position and note-writing geotags). The sky falls back to the name and time zone.
  - **Not asked yet**, or the prompt was closed without an answer: an **Allow location** button brings the browser's prompt up again.
  - **Blocked in the browser:** browsers do not let a site ask again once blocked. Ayana says so plainly and gives the exact steps for this browser:
    - Chrome on Android: the lock icon → Permissions → Location.
    - Safari on iPhone: aA → Website Settings → Location.
    - An installed app: the system settings.
    - Ayana notices when it changes, with no restart.
  - **Allowed:** *On · updated 4 min ago · near Hosapete* (the nearest known place within 30 km, found offline in the same list; until the place list arrives with Ayana's world, the places known are the time zones' cities, so most positions are not named yet).
  - **Forget where journeys have been:** deletes every stored position.
- **The only reminder:** when the sky is not from your real position, the sun or moon card (§12) says where it comes from in one quiet line: *From the journey's name · Location is off* (linking to Settings). There is nothing else and no nagging. The reason is given only for a journey under way, since before it the phone is at home and after it the journey keeps where it last was: *Location is off*, *Location is blocked*, *Location isn't on*, or *Finding where you are*.

### How the position is read and used

- **Reading** (`presentation/location.ts`): once allowed, with *Use my location* on, while Ayana is on screen and a journey is under way, the browser is asked to follow the position at low power (no satellite precision; a reading up to five minutes old will do). Ayana never brings the browser's prompt up by itself: only *Allow* does.
- **Which journey:** the innermost dated journey under way in the focused journey's family; otherwise the deepest underway journey, then the one begun last. A parent reads its active side trip's sky. An undated journey does not record. One visible tab holds the recorder Web Lock; hiding or turning location off releases it.
- **Kept** on that journey on its first fresh reading this opening, then when it has moved 250 m since the last position kept, or ten minutes have passed, or the phone's time zone has changed. The time zone is kept by its canonical name (browsers still report some by an old one: *Asia/Calcutta*).
- **Its sky** is drawn again when the position moves 1 km or more (sunrise moves by about a minute per 15–20 km), when the time zone changes, or when an old position becomes the phone's own again; not at every reading.
- **The phone's, or where the journey last was:** a position seen in the last half hour is the phone's own, with exact times. An older one is *where the journey last was* (the sun card says when: *From where the journey last was, 3 h ago*), still with exact times, since it is a real position. Choosing between them is a pure function (`whereFrom`).
- **The time zone of the sky** is the one the phone had at that position. The journey's own time zone, which its days and plans use, is not changed by a reading; it follows the place found by name with Ayana's world (stage 6).

### What is stored

- **Graph trail records**, introduced by DATA phase 5: points packed into bounded chunks per journey and UTC day, with latitude/longitude, accuracy and time; the latest phone time zone is kept on the chunk. These facts are local and included in backups. Everything about the sky is computed from them.
- **Whereabouts is a read model**, not a physical store: `TripWhereabouts` projects the last trail point and the journey's chosen landscape. `tripWhereabouts` was removed in schema 21. Reading and deleting a journey cannot leave orphan trail points.
- **Only for a dated journey under way.** Before or after it, your position is not saved to it. Poor accuracy (over 1 km), duplicate and out-of-order observations are rejected.
- **Privacy:** *Forget where journeys have been* clears positions in live data and local recovery snapshots, without clearing landscapes. The journey editor can forget one journey. A timestamp boundary rejects delayed callbacks; trail bytes never enter undo history. A previously downloaded backup remains the person's responsibility.
- **Map drawing is later** ([PLACES.md §7](PLACES.md#7-the-trail)). The same facts will supply it; GPS does not invent Place records, atlas matches or landscape classifications.

### Honest limits

- On iPhone, Safari may ask again from time to time unless the site is set to *Allow* in its settings.
- Location is read only while Ayana is open, which is all the hero needs. Nothing runs in the background.

## 6. The real sky

### Almanac accuracy

Sunrise, sunset, the moon's phase and its rising are predicted with standard astronomical formulas: Jean Meeus, *Astronomical Algorithms* (the moon, chapter 47; its bright limb and the parallactic angle, chapters 48 and 14), and NOAA's solar calculations. They are the mathematics behind almanacs (published tables of sunrise and moon times). They are deterministic and run on the phone, with no network, no updates and nothing that expires. They stay accurate for centuries, comfortably 1900–2100 within the target below. The only thing that changes in the world is time zone rules, and the phone keeps those current.

**Accuracy target: within one minute** for sunrise, sunset, moonrise and moonset, and the phases to the minute. Times follow the convention every almanac uses: a sea-level horizon, standard refraction, the sun's top edge at the horizon (the sun's centre at −0.833°; the moon's at 0.7275 × its parallax − 0.567°). So they match published tables. Real hills and weather can shift what you see, as with any almanac.

### Where the sun and moon are drawn

Two things decide where the sun is: the **time of day** (it crosses the sky) and the **season** (how high it climbs, how long it stays up, where it rises). The picture shows both:

- **Across** is the sky's own turning (the hour angle), from −180° at the left edge to +180° at the right. The centre of the picture is due south, where everything is at its highest. The sun and moon move left to right at the steady speed the sky turns, and the sun reaches the centre at solar noon.
- **Below the equator the picture faces north,** so it is mirrored: the sun crosses from right to left, and the centre is due north (round 6). The bow still runs left to right, as a journey.
- **Up** is height above the horizon (altitude), from the horizon line (0°) to the top of the picture, less a small margin (90°).
- **The season shows by itself.** In summer the sun rises further left, climbs higher, stays longer and sets further right. In winter its course is short and low. No labels are needed.
- **It never breaks:** not in the tropics, where the summer sun passes north of overhead (Hampi in June), and not in polar summer, when the sun circles all day and wraps from the right edge to the left at midnight.

**Size is the one thing not to scale.** A moon at true size would be a few pixels. Size is chosen to be beautiful (the sun's core 10 px, the moon 13 px, at a phone's width); place, phase and orientation are exact.

**The drawn disc rests on the horizon** (round 6). A drawn sun or moon is far larger than the real one, so its top edge meets the horizon line at the published rise or set minute, it lifts clear over the next few degrees of height, and above that its course follows its true altitude, with refraction. Below the horizon it is gone.

**Polar days and nights are honest:** *The sun doesn't set today*, *The sun doesn't rise today*.

### The sun

- **Drawn as light:** a small bright core in a wide bloom (about 95 px across at a phone's width) that lights the sky around it. The bloom breathes very slowly.
- **Near the horizon** it reddens (below 12° its core and bloom warm toward orange) and flattens slightly (below 2°), as the air makes it do.
- **Below the horizon** it is gone, but its light is not: twilight glows on the horizon where it is, from 25° above down to 16° below, rose in twilight and amber at sunset.

### The moon

Drawn as it really is, with scientific accuracy over convention, always:

- **Phase, continuous.** The exact lit fraction at that moment, waxing or waning. Not a few fixed shapes: every day of the month, and every hour between, is its own. The lit edge is the true terminator: half a circle joined to half an ellipse.
- **Orientation.** The lit side points toward the sun, tilted as seen from that latitude at that moment (the bright limb's position angle, turned by the parallactic angle). A crescent lies like a boat in Hampi and stands upright in Oslo.
- **Surface.** Soft darkening toward the rim, and faint maria (the dark seas) placed where they are on the real moon, drawn as soft vector shapes, turned with the moon's north.
- **Earthshine.** A barely-there glow on the dark part, strongest at a thin crescent, which is what makes crescents look real.
- **The dark side shows only in a dark sky** (round 6). It fades in as the sun goes from 4° to 11° below the horizon. In daylight and twilight only the lit part is drawn, as the eye sees it.
- **Colour.** Silver high up; warmer and dimmer near the horizon (below 14°), where its light passes through more air. A soft halo at night, and a faint glow around it that grows with its phase.
- **By day.** When the moon is really up in daylight, it shows, pale (dimmed, never invisible).

**Moon names**, one at a time, never both, chosen in Settings → *Moon names*:

- **Tithi** (the default, fitting Ayana's name): the lunar day, from the moon's angle away from the sun in steps of 12°.
  - **The thirty, in order:** Shukla (waxing) Pratipada, Dwitiya, Tritiya, Chaturthi, Panchami, Shashthi, Saptami, Ashtami, Navami, Dashami, Ekadashi, Dwadashi, Trayodashi, Chaturdashi, Purnima; then Krishna (waning) Pratipada through Chaturdashi, and Amavasya.
  - **Shown as it is at this moment, with when it ends:** *Shukla Ekadashi · until 4:12 pm*.
  - **Truth over convention:** traditional calendars name a whole day by the tithi at sunrise, but Ayana shows the tithi actually in effect now.
- **English:** *Waxing gibbous · 78 % lit*. New, first quarter, full and last quarter are named within 6° of their exact angle; between them, waxing or waning crescent or gibbous.

### The colour of the sky

- **Driven by the sun's real height, not the clock.** Three colours (top, middle, horizon) are set at fixed heights of the sun from deep night through astronomical, nautical and civil twilight, golden hour and day up to the zenith, and blended between them. So the colour is true in every season and at every latitude. A June night in Tromsø stays light.
- **The stages, as the card names them:** daylight (sun 6° and higher), golden hour (down to −0.83°), civil twilight (to −6°), nautical twilight (to −12°), astronomical twilight (to −18°), night.
- **It blends continuously, never jumping,** and is updated every minute, so it is never quite the same twice.

### Without a place

The sun, the moon and the colour still show, from the journey's time zone city (§5, step 4). The moon's phase is the same everywhere on Earth, so it is exact regardless.

## 7. The living sky

**The sky is alive; everything else is still.** The hero is the one place where things move without being touched, because a real sky does. Every motion is slow, and phased by the clock, so a redraw never moves anything (§12).

- **Light.**
  - The sky, the edges of the land and the undersides of clouds warm on the side the sun is on, turning rose and gold as it sets.
  - At night, the moon lights them faintly silver.
- **Stars.**
  - About 116, in three depths (70 faint, 34 middle, 12 bright), with a natural spread of sizes and slight differences in colour (a few blue-white, a few warm).
  - They fade in as the sun sinks from 4° to 14° below the horizon.
  - About a third of them twinkle, slowly, each at its own pace.
  - A bright moon thins the faintest; a city's glow thins all but the brightest.
  - For now they are generated (seeded), with no claim to be the real sky; the real star field is in *Later* (§18).
- **Shooting stars.** They are real every clear night, and the annual showers come back on known dates: Quadrantids (early January), Lyrids (late April), Eta Aquariids (early May), Delta Aquariids (late July), Perseids (mid August), Orionids (late October), Leonids (mid November), Geminids (mid December).
  - **More often than in nature, never silly** (round 7): only in a dark sky (the sun 12° or more below the horizon), the first within half a minute of the sky going dark, then about one a minute on an ordinary night, three to seven a minute on a shower's nights, and ten a minute at its peak. Gaps are random, never under a few seconds.
  - **On a shower's nights** they streak away from the shower's radiant, at its true place, when it is up.
  - **Each is clearly visible:** a bright, quick streak of under a second.
  - Never more than one at a time (except at a peak), only on screen, never in the sky of memories, never with reduced motion.
  - On a shower's nights, the moon's card mentions it once: *Perseids tonight*.
- **Clouds.**
  - A few, very soft and at low opacity, drifting across the whole sky over three to five minutes, lit by the light of the moment: white with soft grey undersides by day, cream and rose at golden hour, mauve in twilight, faint blue-grey at night (a little brighter when the moon is up).
  - Their number and fullness follow the place's climate and season: one thin cloud over a desert, two over dry land, three elsewhere; the wet season brings five, lower and fuller; the hot season thins them.
  - They pass behind the sun and moon, never over them.
  - They are not a weather report (Ayana works offline).
- **A city's glow.** At night a city lights its own sky from the horizon up, by its size, and dims the faint stars.

## 8. Seasons and life

The season shows in the land, the light and the sky, true to the place, from its climate type, the hemisphere, the latitude, the altitude and the month, never the calendar alone. **Where and when the season brings rain or snow, rain or snow falls in the hero too** (round 15, §17). It is **the season's weather, not today's forecast**: Ayana works offline and does not know the weather, and the sun card says so in one quiet line (*The wet season in Mumbai*).

| Season | Only where | What changes |
|---|---|---|
| **Wet season** (monsoon) | Climates with a wet season, in their wet months | Lusher, deeper greens; fuller, lower clouds; mist in the hills; rain on most days |
| **Snow** | Climates with snowy winters, in their cold months, or where the place is high | Snow on the ground, peaks and rooftops; bare broadleaf trees; snow sparkling in the sun; snow falling on most days |
| **Autumn** | Temperate climates with real seasons | Russet and gold trees; now and then one leaf drifts across |
| **Spring** | Temperate climates with real seasons | Fresh greens, blossom on some trees; now and then one petal |
| **Hot season** | Hot climates, in their hottest months | A faint heat shimmer on the far land at midday; dust in the light; fewer, thinner clouds |
| **Tropics without seasons** | Equatorial climates | Only wet and dry, if they have them |

### Which season, from the climate type

The climate type (Köppen–Geiger) says which seasons a place has; the hemisphere and the month say when; the latitude moves the edges (a later spring and an earlier autumn further from the equator); and altitude deepens the cold (snow in the cold months where the place is high). It need not be perfect: it is the season's picture, not a record.

| Climate | Seasons, northern hemisphere (southern: six months on) |
|---|---|
| **Af** equatorial | None |
| **Am, Aw, As** monsoon and savanna | Wet in the high-sun months (about June to September); hot in the months before it (about March to May) |
| **BWh, BSh** hot desert and steppe | Hot in the hottest months (about May to August) |
| **BWk, BSk** cold desert and steppe | Snow in the coldest months if high; hot in midsummer if low |
| **Cfa, Cfb, Cfc** temperate | Spring (about March to May), autumn (about September to November); snow in winter only if high |
| **Csa, Csb** Mediterranean | Spring, autumn, and a hot summer |
| **Cwa, Cwb** monsoon temperate | Wet in summer (about July to September), spring, autumn; snow in winter if high |
| **D** continental | Snow in winter (about December to March), spring, autumn; a wet summer for **Dw** |
| **E** polar and tundra | Snow for most of the year; a short summer with no season shown |

Where two could apply (a high place in a wet month), the order is snow, wet, hot, autumn, spring.

### Rain and snow

- **On most days of their season.** Whether it falls on a given day is chosen from the date and the place, so it is the same for everyone that day and varies like real weather. How many days follows how wet or snowy the season is: nearly every day at its height, fewer at its edges. The ground and sky show the season every day regardless.
- **Fine, light and slow.** Thin streaks or soft flakes, a few dozen at a time, never a storm. They fall in front of the land and the sky, behind the sun, the moon and the words, which stay visible and readable.
- **None in the sky of memories.** With reduced motion, the still frame shows the season in the land and sky, with no falling strokes.
- **Its cost is measured.** Falling rain and snow were dropped in round 12 partly as too costly. They are a few dozen moving strokes, measured on the slowed CPU (§16), and made lighter if needed, not removed.
- **If live weather ever arrives,** it needs the network: a separate privacy decision. The real weather would then replace the season's.

### Life

Wherever a place and its season reasonably have life, it shows; never where it would be untrue (no butterflies in a desert), never many, never often, but always visible enough to be noticed (rounds 10 and 11).

- **Fireflies** on warm, humid nights, away from cities: a few, wandering and blinking.
- **Butterflies** by day in spring, the wet season and the tropics, away from cities: two.
- **Motes in the light:** dust in heat and dry air, pollen in spring, rising slowly where the sun is.
- **Snow sparkling** in the sun.
- **Birds** crossing at dawn and dusk (the sun between 4° below and 14° above the horizon): a small flock every half-minute or so.
- **A falling leaf** in autumn where there are broadleaf trees, or **a petal** in spring: one at a time, every ten seconds or so.
- **Near trees sway** a little; **the sea's swell** moves and its foam laps the shore; **mist** drifts in the valleys.
- **The rest of the calendar of life** (round 11), each only where it is true: on deserts, wind lifting sand off the dune crests and a hawk circling; in cold and snow, spindrift off ridges, chimney smoke from a town, crows over snow; on coasts, gulls; in mountains, an eagle; in temperate summers, swallows and drifting seeds; in dry heat, kites wheeling; at warm dusks, bats; over cities at night, an aircraft's lights crossing.

None of it in the sky of memories, with reduced motion, or off screen.

## 9. The bow and the traveller

The bow is the journey (round 10: the low bow, made restrained).

- **Its shape:** a low curve across the sky, rising from the horizon just beyond the left edge to just beyond the right, its peak about a quarter of the way up the sky. Thin and quiet, never as bright as the sun or moon.
- **The journey runs along its middle:** from the first day, a little in from the left end, to the last day, a little in from the right (8 % and 92 % of the way along the curve).
- **The whole of it** is drawn faintly; **the travelled part** fills in the journey's hue, with a soft glow.
- **Markers** sit along it: a bead for each day on a journey of up to two weeks, for each week up to about four months, and for each month beyond. Past ones are filled in the journey's hue; those ahead are faint. Today's (or this week's, or month's) is the traveller itself. Tapping a marker opens that day, week or month in Days; each has a finger-sized target even when the beads are small.
- **The dates** of the first and last days sit beside the bow's ends, inside it, just above the horizon, in small italic serif: a caption, not a label (round 13). They keep clear room from the ends (about 9 px, and 15 px when the traveller rests at that end).
- **The traveller** sits at the exact point of the journey: days through, plus how far through today it is there, kept a little in from either end while the journey is under way. It waits at the start before the journey, and rests at the end after it. It is a small crisp dot in the journey's hue, with a thin ring against the sky and a soft halo, and it is still.
- **Its colour** comes from the journey's hue, a lighter tint on a dark sky and a deeper one on a bright sky, so it sits well in both.
- **The bow passes behind the sun and moon,** never over them.

## 10. The land

Each journey has its own horizon, recognisable at a glance, and **never foolish**: no sea at Jaisalmer, no desert in Shimla, no city in an empty valley, no river in the Thar. The rule: **show only what real data says is there; otherwise stay neutral, or, with no place at all, imagine.**

### The land facts

This is the list the hero reads at the journey's position. [PLACES.md](PLACES.md#3-the-land-facts-the-5-km-world) delivers it, from Ayana's world (stage 6); until then the land is imagined.

| Fact | Values | From |
|---|---|---|
| **Form** | Plains, hills or mountains | The square's low, typical and high ground: how much it rises and falls (GMTED2010) |
| **High** | Yes or no: the high ground nearby reaches where snow lies long (about 2,000 m in the subtropics, lower toward the poles) | The square's high ground |
| **Climate** | The Köppen–Geiger type (*Cwb*, *BWh*, …) | Köppen–Geiger |
| **Dress** | Desert, dry, green, tropical or cold, from the climate type | Derived: *BW* desert; *BS* dry; *A* tropical; *C* green; *D* and *E* cold; *ET* or high and cold, cold |
| **Sea** | Yes or no: the coast within a few kilometres | Natural Earth's coastline |
| **Built** | None, town, city, large city or megacity | The nearest place in the place list and its population (GeoNames) |
| **How dense** | Spread out, typical or dense | People per built-up area (GHSL), for a city |
| **How tall** | Low, mid or tall | The typical building height (GHSL), for a city |

Everything else is derived from these, never stored: the season (§8), the trees, the features and the city's look below.

- **Boulders** appear on dry hills that are not high, the rocky ground of places like Hampi.
- **Tea terraces** are not in any of these facts, so they appear only in an imagined land until the land-cover ingredient arrives, much later ([PLACES.md §9](PLACES.md#9-much-later-1-km-regions-and-the-region-map)).
- **Rivers and lakes are never drawn;** they are too easy to get wrong.
- **When the data is unsure,** the land is neutral: gentle low ground that reads as land anywhere.
- **Everywhere, not only cities.** The facts cover every square of land on Earth, so a sojourn in the wilderness (a valley in Spiti, a desert camp, a coast with no town) gets its true land as surely as a capital. Buildings appear only where a town really is.

**The facts combine, as real places do:**
- Jaisalmer: plains and desert, dunes.
- Hampi: dry hills, boulders.
- Shimla: green mountains, high, a town.
- Leh: dry mountains, high, a town.
- Mumbai: plains, tropical, sea, a dense and tall megacity.
- Dubai: plains, desert, sea, a tall city with gaps.
- Kyoto: green hills, a dense and low large city.
- Oslo: cold hills, sea, a spread-out, low city.

### The look

- **Three depths** of land: far, middle and near. Far ridges fade toward the sky's colour (aerial perspective) with a haze along the horizon; near ones are richer. All carry a little of the journey's hue and the light of the moment: darker at night with a little moonlight, warm at sunrise and sunset, a rim of light along the ridges on the light's side, and faces turned away from the light shaded.
- **Form:** long low bands on plains; soft rounded ridges in hills; sharper ranges, with faceted shade, in mountains; dunes, shaded on their lee side and rippled, in a sandy desert.
- **Trees by climate:** palms by tropical and desert seas; broadleaf trees in green and tropical places; conifers in the cold and in green mountains; acacias on dry, low land; none in an inland desert or on high dry land. In autumn broadleaf trees turn russet and gold, in spring some blossom, in snow they are bare, in the wet season deep green.
- **Features:** fields and hedgerows on plains, coloured by the season; boulders; terraces (imagined lands only, above); mist in hilly valleys around dawn and dusk and in the wet season; snow caps on far high mountains, and snow over everything in a snowy season.
- **The sea:** a band of water coloured by the sky, a gentle swell, the sun's or moon's glitter on it at their true place, a passing sail by day, and foam lapping the shore. Hills, if any, rise on one side.
- **Towns:** small houses with pitched roofs and a tower, on the slope.

### Cities

Automatic for any city in the world, from the facts alone, never designed per city (rounds 10–14).

- **One coherent skyline** in the middle depth, tallest where the city's centres fall (one, or two for the largest) and tapering to low-rise at the edges, in two depths.
- **Its size** sets how tall the tallest buildings are and how many centres it has.
- **How dense** (round 14): a dense city has many more buildings with little or no sky between them, a third depth behind, a mass of mid-rise filling the gaps between towers, and its skyline running wider across the scene. A spread-out city has fewer buildings with gaps, trees and hills between them, lower and more scattered.
- **How tall** (round 14): a tall city has towers, setbacks and one landmark (stepped, with a spire where the city is tallest, as in Dubai). A low city is a sea of roofs and a few modest blocks, with no towers, as in Kyoto.
- **Without those two facts,** the city follows its size alone, with modest towers.
- **Buildings:** glass towers reflecting the sky; materials by climate (pale stone in hot places, greys and brick in the cold); water tanks on flat roofs in hot climates, pitched roofs in temperate and cold ones; the face away from the light shaded, and the edge toward it catching light. By day the city is suggested more than drawn: hazy, with detail only where the light falls.
- **At dusk and night:** lit floors as rows of windows, coming on as it darkens; a few blinking red lights on the tallest; street lights and moving cars; on the coast, trails of light on the water and a string of shore lights.
- **Anchored:** haze where the buildings meet the ground or water and, on the coast, the city's reflection, so nothing floats.
- **The words' corner (bottom left) is always calm, however dense the city:**
  - **On the coast:** a waterfront wall with a railing and lamps, rising toward the left, with the city along the shore to the right.
  - **Inland:** near rooftops rising toward the left, with the skyline, a lit street with traffic, and street trees in the season's colours to the right. The near rooftops read as rooftops at a glance (parapets catching light, seams between buildings, a few lit windows at night), and stay quiet under the words. This is judged on a real phone (round 14).
- **Drawn cheaply:** a dense city is a few merged shapes, drawn once, so more buildings cost almost nothing.

### Shape from the journey

Within its character, the exact ridgelines, dune crests or skyline come from the journey's id. The same journey always has the same horizon, and two journeys to one city still differ.

### An imagined land

When no place is known (before stage 6, a journey whose name is not a place, or a journey with only a time zone), the land is **imagined**: beautiful rather than neutral, and never claimed as real (round 11). It is chosen from the journey's seed among six: green hills, a green meadow, alpine mountains, a palm coast, tea terraces, and dry boulder hills. Each carries a climate type for its seasons (green hills and meadow *Cfb*, alpine *Dfc* and high, palm coast *Am*, tea terraces *Cwb*, boulder hills *BSh*), with the hemisphere and latitude of the sky's position. The sun card says so: *The land is imagined*.

**Automatic.** Choosing is never needed. For the rare mistake, the journey's edit sheet has *Landscape: Automatic*, with the characters to choose from, under *More options* (built in stage 5): the six imagined lands (*Green hills*, *Meadow*, *Mountains*, *Palm coast*, *Tea terraces*, *Rocky hills*), a *Desert* of dunes (*BWh*) and a *City* (*Cfa*, a typical city of mid height). A chosen land carries its own climate for the seasons, as an imagined one does, and the sun card says *The land as you chose it*. With Ayana's world (stage 6), a choice may keep the real climate and change only the look; to decide then.

## 11. A mood for each phase

Understated throughout.

- **Before: anticipation.**
  - The real sky over the destination right now: *In 12 days · 6:12 AM in Kyoto*.
  - The traveller waits at the start of the bow; the bow is all faint.
  - A soft glow in the journey's hue on the left horizon grows through the last month before departure.
- **Away.** The live sky, as it is there.
- **The last day.** The bow almost fully lit; its right end, home, glows a little.
- **After: the sky of memories.**

### The sky of memories

Once a journey is over, you are home, and the live sky over Hampi no longer means anything to you. So a finished journey's hero stops being live and becomes a keepsake: a still night sky made from the journey itself.

**Where it is seen:**
- On Home, a finished journey stays in focus for up to two weeks while things are still unpacked.
- After that, it opens from *Journeys* whenever you look back.

**What it is:**
- **A warm, faded night, like an old photograph** (round 13): its blacks lifted, its colours softened toward sepia. No live sun, no shooting stars, no clouds, no life, no rain.
- **Every star shows,** still, with a slow twinkle.
- **The bow** fully traced and softened, with the traveller resting at its end.
- **The journal as a constellation:** each journal entry is a star, a touch brighter than the background, warm, and pulsing slowly in the journey's light, placed above the bow at the point of the journey when it was written. Hairline lines join them in order: the journey's own constellation. The final reflection, if there is one, is the brightest.
- **Long journeys** (round 12): one star per entry up to fifteen. Beyond that, one star per week (per month past about four months), brighter where more was written, with each entry as a faint dust of points along the way, and the final reflection always its own star.
- **On opening,** the constellation traces itself and its stars appear in order.
- **A one-time hint,** *Tap a star to read that day*, steps aside after the first tap. A tapped star brightens for a moment and opens its entry (or the week's or month's entries).
- **The land** of the journey beneath, muted; a city's windows lit dimly.
- It should feel like a quiet photograph, never an effect.

**The moon in it: the moon of the last night there** (decided). The current moon would mean nothing here, and a made-up one would be false. The one true moon that belongs to the journey is the one that was over it on its last night. So the memory sky shows that moon at its highest that night (between 5 pm and 7 am, with the sun at least 6° down), with its phase, tilt and place as they were, over that place, from the journey's remembered position. If it was not up (below 2°), there is none. Nobody needs to know which night it was; its card says *The moon on your last night there*.

## 12. Motion

Every motion explains something:

- **Arrival** (every time a hero comes on screen, on Home and on the journey page, in both looks; round 21). The picture comes in the app's beat (120 ms, the + bar's pause too), in turns, and comes to rest together, never in the way of a tap:
  - The screen's own frame shows the hero's shape in the sky's colours of the moment; the picture is drawn in the next frame, as the screen fades in.
  - **At once:** the sky, the land and its buildings, the sun and the moon.
  - **First beat:** the words rise in, as the app's cards do (12 px, 260 ms), and the bow draws itself up to today, the traveller riding it. On the simpler sky, its line draws and its traveller rides it the same way.
  - **Second beat:** the night (the stars and the moon's glow) and the clouds fade in.
  - **Third beat:** life fades in.
  - Everything comes to rest on the sixth beat (720 ms). The starts are staggered and the ending is shared: one tempo, with each thing taking the time its weight needs, reads as natural; everything at once reads as a cut, and every timing different reads as scattered.
  - A kept picture (§16) arrives the same way, so arriving looks the same every time.
  - Nothing waits on it: the sun, moon and markers can be tapped from the first frame, and scrolling folds the hero at once (the words' rise gives way to the fold).
- **Opening** (each time a journey is opened from outside it: Home, the list of journeys, another journey, Settings, the app starting; not on moving between its own panes; never with reduced motion): the arrival above, stretched to come to rest on the tenth beat (1.2 s), as:
  - The sun or moon travels its real course from where it rose to where it is now, which shows today's path and so the season.
  - In the sky of memories, the constellation traces itself and its stars appear in order.
- **Live:** recomputed every minute (§16). Every drift is phased by the clock, so the new minute's picture continues exactly where the last one was: nothing jumps.
- **Scrolling: the hero folds, and stays** (round 7). As the page scrolls, the hero card stays at the top and shortens until it is a slim card, 64 px tall, keeping its shape: the same rounded card, width and gutters as the other panes.
  - As it shortens, the sky slides up, the land moves slower than the words, and the words fade.
  - The slim card fades in over the last part of the fold: the sky's colour of the moment, a small true sun or moon (with its real phase) at its real place across the strip, the title, and the day (*Day 3 of 6*).
  - Scrolling back up unfolds it the same way. Tapping the slim card unfolds it.
- **Tapping:**
  - **The sun** opens a small card: *Sunrise 6:14 AM · Sunset 6:21 PM*; the solar noon and how high the sun climbs; the stage of the sky; the season, if any; where the sky comes from, if not your real position (§5). While the card is open, today's course of the sun is drawn faintly, rise to set.
  - **The moon** opens a small card: *Shukla Ekadashi · until 4:12 PM*; *Rises 3:02 PM · Sets 3:40 AM*; *Perseids tonight*, on a shower's nights; where the sky comes from.
  - **A marker on the bow** opens that day, week or month in Days.
  - **A memory star** opens its entry.
  - **A card** sits on the side away from what opened it, and closes with its ×, with Escape, or with a tap elsewhere in the picture.
- **Between screens:** the hero keeps its morph between Home and the journey page, carrying the same sky across.
- **Out of sight:** the sky stops and costs nothing, and picks up where it was when it returns.
- **Reduced motion:** the true still frame. Nothing drifts, streaks, twinkles or falls, the arrival and the opening are skipped (the picture comes whole, in the frame after the screen's), and the minute still updates.

## 13. Words, the look, dark mode, and the other cards

### The look

The refined look (round 13, chosen in round 14):

- **One focal light:** the sun or moon leads; the bow, its markers and the land are quieter; the moon by day is paler.
- **A painterly grade:** every colour passes through it. Noon is slightly less saturated, shadows warmed, highlights softened toward paper. The sky of memories is graded like an old photograph: faded, warm, its blacks lifted.
- **A whisper of paper grain** over the whole picture: a transparent speckle generated once on the phone, needing no blending.
- **Deeper, softer distance:** far land fades further into the sky, with a haze along the horizon.
- **Fewer, slower movements that still breathe:** a third of the stars twinkle; clouds, sway, swell and glints are slow; the traveller is still.
- **Cities suggested more than drawn by day:** hazier skylines, no floor lines, detail only where the light falls.

### Words

- **Captions like a book's:** the eyebrow in italic serif, in sentence case (*Day 3 of 6 · 9:00 AM there*); the title large in the serif (about 42 px at a phone's width).
- **The eyebrow says:** *Day 3 of 6 · 9:00 AM there* while away; *In 12 days · 6:12 AM in Kyoto* before (*Tomorrow* the day before); *Last day · heading home*; *Back 3 days* after (*Back since yesterday*).
- **Readable at every hour.** The words sit on the land, which is always a steady ground (§4). Each scene picks light or dark words for the colour of the land behind them, and adds a soft shade only where contrast would fall short. The words must pass WCAG AA contrast against the ground actually behind them: a test sweeps every hour across a day and a year, at many latitudes, over every land and city, in light and dark, and in the sky of memories (round 14).

### Dark mode

**Dark mode keeps the truth.** At 9 am the sky is bright and blue even in dark mode, because it is. The scene is a little softer (a faint dark veil over the picture, under the sun, moon and words), and the card's edge settles into the dark page instead of glaring.

### The other cards

- **Home** shows the same scene as a shorter full hero (§4), never a cropped strip of sky.
- **The welcome card** (no journeys yet, *Where to next?*) is proposed to show the true sky where you are, with no bow. It is still to confirm, and stays as it is until then.

### The simpler sky, a choice in Settings

**Settings → Look → The sky over a journey: Living or Simple** (round 19). *Living* is the hero this page describes, and the default. *Simple* keeps the earlier hero's look, for whoever prefers it, on Home and on the journey page alike:

- **Its look, as it was:** a sky gradient in one of six palettes, a few stars at night, the journey's dotted arc with a sun (or moon) at the journey's point, and the words at the top with the dates under the title.
- **More compact than it was:** 260 px on the journey page (it was up to 360) and 210 px on Home (it was 250), so less of it is empty sky.
- **Only the look is its own; everything else is shared** with the living sky:
  - its colour follows the sun's real height there, not fixed hours of the clock (morning and evening palettes by which side of noon the sun is on);
  - it is recomputed every minute, pauses out of sight, and stands still with reduced motion;
  - its sun (or moon) is a button to touch, the keyboard and a screen reader, opening the same sun or moon card (focus in, announced, Escape, focus back);
  - it has the same one-sentence description, with the drawing hidden from screen readers;
  - on the journey page it folds into its own slim card as you scroll, with the same unfolding;
  - the sky, the moon names and every later improvement to them reach both.
- **What it does not have,** being simple: the land, clouds, life, rain and snow, the bow's day markers and the opening.

**Moon names** sit beside it in Settings → Look: *Tithi* (the default) or *English* (§6).

## 14. Ayana's world and the map

Designed in [PLACES.md](PLACES.md) (moved there in round 16, §17), because the world's data and the map serve the whole app, not only the hero. In short:

- **One file of Ayana's own,** built by a script from open sources, shipped with the app, and kept offline. No map service or library is involved.
- **The land facts:** every square of land on Earth, about 5 km across, knows its form (with its low, typical and high ground), its climate type, how near the sea is, and whether it is built up and how densely.
- **The place list:** finds a journey's place by its name before you go.
- **The map, later:** a keepsake of where you went, drawn by Ayana from the same file.
- **Much later:** 1 km regions and a region map, as a refinement.

**What the hero reads from it:**
- The land facts at the journey's position (§10): form, high, climate, sea, built, how dense and how tall.
- The place list, for the destination before arrival (§5).
- The zone cities, for a sky before any place is known (§5). Until the world file exists, these come from the time zone database's own table (`zone.tab`), turned into a small table in the app's code (stage 1).

**The hero never waits for it.** Until the file is built (stage 6, §18) or loaded, the land is imagined (§10) and the sky comes from the time zone's city.

## 15. Size

The budgets for Ayana's world are in [PLACES.md §5](PLACES.md#5-size): about 2 MB for the world, and about 2–3 MB for the whole app, within the 2–5 MB agreed. The hero's own code (sky, astronomy, land, cities, life and the bow) is about 100 KB as written, about 30 KB compressed, measured from the prototype; the zone cities about 15 KB. Size budget tests fail the build if any part grows past its budget.

## 16. How it is built

This follows [ARCHITECTURE.md](ARCHITECTURE.md): pure rules inside, the browser at the edges, nothing computable stored.

- **Astronomy:** a pure module in `src/application/`, with no dependencies, ported from the prototype:
  - The sun's position, rise, set and solar noon (NOAA).
  - The moon's position, lit fraction, waxing or waning, bright limb, parallactic angle, rise and set (Meeus, chapter 47's main terms).
  - Rise and set found by scanning in ten-minute steps and halving to well under a second.
  - The tithi and when it ends; when the moon reaches a given angle from the sun; English phase names.
  - The meteor shower calendar, with each radiant's place in the sky.
- **Where:**
  - The zone cities: every time zone's principal city, from the time zone database, as a small table.
  - Reading the phone's position, and the permission's state, is an adapter behind a port, so the rules never touch the browser (stage 5).
  - Choosing which position to use (§5) is a pure function, as is the name lookup.
- **The read model:** the journey model gains a computed `sky`:
  - The position used and how it was found (the phone, the journey's last position, its name, or its time zone's city), and whether its times are approximate.
  - The sun and the moon now, the stage of the sky, and the times: sunrise, sunset, solar noon, moonrise, moonset, the tithi and when it ends, a shower if any.
  - The season and whether rain or snow falls today.
  - The land: its facts, or an imagined land and which.
  - For a finished journey, the moon of its last night.
- **Records:** a new store for each journey's latest position, plus its landscape choice if it was ever changed (its whereabouts, §5). The schema version is 17, and backups include it (stage 5).
- **Settings:** Location (§5) and Moon names (§6).
- **Ayana's world:** built by scripts in `scripts/` from open sources into one file, shipped with the app and kept offline. Designed in [PLACES.md](PLACES.md).
- **Views:** the hero is composed of separate pieces, each a pure function from the sky's model to SVG:
  - The colour: the sky's colours, the grade.
  - The sky: its gradient and glows, stars, clouds.
  - The sun and the moon.
  - The bow, its markers and the traveller; the constellation.
  - The land, with its trees and features; the sea; towns; cities.
  - Life, and rain and snow.
  - The sky of memories.
  - The slim card, and the sun and moon cards.
  - What moves after drawing (the arrival and the opening, shooting stars, birds and the calendar of life, drifting leaves) and the touch (the cards, the fold) are a small controller at the browser's edge (`live.ts`, `motion.ts`, `touch.ts`), shared by both looks.
  - The simpler sky (§13) is its own view (`views/hero-simple.ts`) on the same controller.
- **Rendering:**
  - All SVG: shapes and gradients, no images, and gradients rather than blur filters. The one filter is the heat shimmer, on the far land only, at midday in a hot season; it stays only if measurement allows.
  - Motion is CSS animation of transform and opacity, phased by the clock.
  - **What moves large, or crosses the sky, is its own layer.** A browser repaints a shape that moves inside an SVG on the main thread; a separate layer it moves for free. So the clouds and the sun's breathing bloom are their own layers (between the sky and the land, and above everything, as the order of §4 requires), and the shore's foam laps by brightening and settling rather than by sliding its dashes. Measured on the slowed CPU, the moving hero then costs the same as a still one, in every scene tried: day, night, a night city, rain, snow, fireflies (round 18). Birds, the calendar of life's flyers and drifting leaves are each a tiny layer of their own too (round 19).
  - Each minute the hero's picture is recomputed and replaced in one step; nothing else on the page is redrawn, and between minutes nothing is redrawn at all.
  - A dense city or a field of stars is a few merged shapes, not hundreds of elements.
  - **The picture is in layers, in the order of §4, each arriving on its beat** (round 21): the sky; the night (stars, meteors, the moon's glow); the clouds; the bow and constellation; the land; life; the moon; the flyers; the sun. A layer waiting for its beat is not drawn at all (`display: none`), so the screen it arrives with costs little; when it is shown, its drifts carry on from when the picture was drawn (one CSS variable, `--late`, that every drift's delay counts), so nothing is out of phase with the clock.
  - The hero's own background is the sky's colours as a CSS gradient: the screen's first frame shows it, and the picture follows in the next.
- **Performance:**
  - Designed for good modern phones, at full quality.
  - The existing budgets (CPU slowed 4×) stay the safety net, with the sky running. An effect is dropped only if measurement says so, and then only with agreement (round 10).
- **Tests**, keeping the rules:
  - **Astronomy against published tables:** several cities and dates, both hemispheres, the tropics, polar day and night, all within a minute.
  - **Properties:**
    - Rise comes before noon, and noon before set.
    - The lit fraction stays between 0 and 1 and is continuous.
    - The tithi always advances.
    - The sky's colour never jumps between minutes.
  - **The land:** known places get the right character. Jaisalmer never has water; Mumbai has sea and city; Shimla has mountains.
  - **Seasons:** snow only where the month is cold or the place high; a wet season only in wet climates.
  - **Location:** every permission state leads somewhere (§5).
  - **Contrast:** checked at every hour (§13).
  - **Reference screenshots at fixed instants:** noon, golden hour, a full moon, a thin crescent, polar summer, before, after, compared with the prototype's (§18).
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
- **How the whole world fits:** facts, not pictures (§15). A byte or so for each square of land about 10 km across (5 km from round 16), which compresses well because neighbours are alike. Shapes are simplified to atlas scale, and names are short.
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

**Round 16: the world's own page, 5 km squares, and what comes much later.**
- **[PLACES.md](PLACES.md) is created** for everything that knows *where*: Ayana's world, the place list, the map, the trail, geotags, and people and places. §14 and §15 here now only say what the hero reads and point there. Reading the phone's position stays here (§5), because the sky needs it first.
- **5 km squares for the whole world**, not 10 km, shipped with the app. The world aims at about 2 MB.
  - Each square's facts are boiled down from finer data (about 250 m to 1 km), so a coarse square still knows its valley floor and its ridges.
  - 1 km for the whole world would be about 10–40 MB, and a hectare gigabytes, so neither ships whole.
- **Built first:** the 5 km world, with the place list and zone cities, for the hero (stage 6).
- **Later, after the hero:** the map at world level, then the trail of points along a journey, then geotags and people linked to where you met them.
- **Much later, as a refinement of the map:**
  - 1 km land facts for the regions your journeys go to;
  - the land-cover ingredient;
  - the region map at about 1:250,000, with the city's real outline, so a trip within one city is drawn across its shape.

  It needs region files served by Ayana's own site and cached on the phone, an online step built in its own time. The 5 km world stays the fallback.
- **The map keeps** coasts, rivers, lakes, mountains, borders and named places, **never** streets, buildings, addresses or routes.
- **Next: stage 0, starting with this page** (§18).

**Round 17: stage 0, the final spec.** This page was reconciled into the spec to build, and the build began.
- **The body (§1–§16) now says only what is decided.** Wording from earlier rounds that later rounds changed is gone from it: the bow replaces the arc with feet and ticks, the dates sit beside its ends, the traveller is still, the fold keeps the card's shape, shooting stars are more frequent than nature, and life and rain and snow are in.
- **The prototype is the reference,** except where round 14 onward changed it; reference screenshots at fixed instants are kept in `prototypes/reference/` until the prototype is retired.
- **The land facts are fixed** (§10): form, high, climate, dress, sea, built, how dense, how tall. PLACES.md delivers exactly these.
  - Boulders are derived (dry hills that are not high), so Hampi keeps them from the facts.
  - Tea terraces are in no fact, so they stay in imagined lands until land cover arrives, much later.
  - The prototype's hand-entered month lists for each place give way to seasons inferred from the climate type (§8's table).
- **Imagined lands carry a climate type,** so seasons, rain and snow work before the world file exists.
- **The zone cities come from the time zone database's own table** in stage 1, so a sky never waits for the world file.
- **The paper grain is the one texture,** generated on the phone, and the heat shimmer the one filter, kept only if measured cheap.
- **A long title grows the hero** by its extra lines, so the sky keeps its height.
- **The rest of round 11's calendar of life** (hawks, gulls, bats, chimney smoke and the rest) is built in stage 3, after the prototype's own set.
- **The landscape override** is built with the position record in stage 5, since both are stored per journey.
- **Still open:** the welcome card's sky (§13).

**Round 18: stage 2, the hero in the app.**
- **Built from the prototype**, piece by piece (§16), and compared with its reference screenshots place by place: the same skies, moons, lands, seasons and cities.
- **Imagined lands until Ayana's world exists:** each journey is given one of the six, with its climate, so seasons, rain and snow are already true to it.
- **A city's density and height** (round 14) are drawn when the facts give them: a dense city gets a third depth and mid-rise filling its gaps, a spread-out one gaps with trees, a low one no towers, a tall one always its landmark.
- **Performance, measured on the slowed CPU:**
  - The moving hero costs no more than a still one, once the clouds and the sun's bloom are their own layers and the foam laps by brightening (§16). Before that, its motion took most of the slowed CPU's spare time.
  - A screen refresh (a tap) does not redraw or compare the picture when it has not changed: the tap is back to its old time.
  - The picture's first appearance, when a page with a hero opens, added about 30–40 ms on the slowed CPU and put opening the journey page and Home over the 160 ms page budget. The budget stays; the hero was made to fit it, without changing how it looks or moves:
    - **Kept between screens.** Each hero's drawn picture is kept, built, as you move between screens; a screen showing the same picture (the same journey, size and minute) gets it back as it is, before it is painted, with its drifts carried on to now. Nothing is drawn or built again.
    - **Prepared ahead.** In an idle moment, Home draws the journey page's picture, and the journey page Home's card, so the next screen has it ready.
    - **The sky once a minute.** A journey's sky is computed once per minute, however often the screens ask.
    - **Still shapes merged.** What never moves and does not overlap is drawn as one shape per colour: the still stars, a house's lit windows, a tower and its crown, a row of hedges, the waterfront's lamps. The picture has a sixth fewer pieces (a third fewer on a night sky); the pixels are the same to the eye (differences only in the smoothing of edges), and every scene keeps exactly as many moving things as before. Overlapping city buildings stay separate pieces for now: merging them needs their hidden parts cut away first, a later refinement.
    - **Measured:** opening the journey page and Home now take the same time as before the hero existed (Things → Journey 113 ms, Journey → Home 84 ms against 160), taps 60 ms against 90, an idle page no long tasks.
  - Considered and set aside: drawing the picture in a worker thread with OffscreenCanvas (it leaves SVG, and redraws every frame of motion); a worker only for the calculations saves too little, since most of the cost is the browser building and painting the picture.
- **The page's budgets are noisy on a shared machine** (the same measure ranges ±50 % run to run); the + bar's keystroke budget misses on the build without the hero as well.
- **Stage 2's last piece,** the hero's short description for screen readers, came with stage 3 (round 19).

**Round 19: stage 3, motion and touch, and the simpler sky as a choice.**
- **Motion and touch, built:**
  - **The opening,** once per visit to a journey: the bow fills to today and the traveller travels; the sun or moon travels from where it rose to where it is now; the stars settle.
  - **The fold:** on the journey page the hero stays at the top and shortens to a slim card of the same shape (the sky's colour, a tiny true sun or moon at its place, the title, the day); the page passes under it, never through the gap above; tapping the slim card unfolds it.
  - **The sun and moon cards:** times, noon and its height, the stage of the sky, the season (*the season, not a forecast*), the tithi or English name with when it ends, rising and setting, a shower tonight, and where the sky comes from (*From the time zone's city, Kolkata · The land is imagined*); today's course of the sun is drawn faintly while its card is open.
  - **Markers open their day, week or month in Days.** Days shows today and the days ahead; a past day chosen on the bow is shown there too.
  - **Shooting stars** in a dark sky, at the night's rate, from a shower's radiant.
  - **The rest of the calendar of life** (round 11), each only where it is true: a hawk circling over deserts, an eagle over mountains, kites in dry heat, gulls on coasts, bats at warm dusks, swallows and drifting seeds in temperate summers, crows over snow, an aircraft's lights crossing a city's night, chimney smoke from a town in the cold, spindrift off snowy peaks, sand lifting off dune crests.
  - **Moon names** in Settings: Tithi or English.
- **Keyboard and screen reader, in full** (round 14's list): the sun, moon and markers are buttons that say what they open, in order; a card takes the focus and is announced, closes with its ×, Escape or a tap elsewhere, and gives the focus back; the hero has one short description and the drawing is hidden; the slim card is one button with words, and the Home card one link. The memory stars come with stage 4.
- **The simpler sky as a choice** (§13): the earlier hero's look, more compact, sharing everything else.
- **Cost, kept to the rule of §16:** the flyers and drifting leaves are their own layers, and the controller looks at a hero only when it arrives or changes, never on every change elsewhere on the page. Page changes and taps measure as they did before stage 3, side by side on the same machine (which runs slower today than yesterday, and slower than the budgets for typing in the + bar, with or without the hero).
- **Tests:** `qa/browser/hero.mjs` (the buttons and their words, the card by touch and keyboard, a marker opening its day, the fold, the choice in Settings and the simpler sky's shared touch).

**Round 20: stage 4, the sky of memories from the real journal.**
- **A finished journey carries its journal** in its model: every entry, placed along the journey by when it was written there (one written before the journey sits at its start; a reflection written at home, at its end).
- **The constellation,** as the prototype drew it: a star for each entry up to fifteen; beyond, a star for each week (each month past about four months), brighter where more was written, with each entry as a faint dust along the way (one shape); the final reflection always its own star, last. The stars pulse slowly in the journey's light; hairlines join them in order.
- **Each star is a button** that says what it holds (*A memory from Wednesday, Sep 23. Read it*; *The week from Sep 28: 4 entries. Read them*; *Your final reflection. Read it*). Tapping one brightens it for a moment and opens a card with the entry and when it was written (or a week's first three), and a link to the journal; the card takes the focus, Escape closes it, and the focus goes back to the star.
- **The one-time hint,** *Tap a star to read that day*, shows until the first star is tapped, then never again in this browser.
- **On opening,** the constellation traces itself and its stars appear in order, once per visit.
- **The moon of the last night** was already in place (stage 1).
- **Tests:** the grouping rules and the journal's placement (`qa/sky.test.mjs`), and the stars in the app (`qa/browser/hero.mjs`), from a seeded finished journey with six entries and a final reflection.

**Round 21: where the page change's time went, and the arrival.**
- **Measured honestly first.** Round 18's parity was one run each. Alternating runs against main on the same machine (36 changes each, CPU slowed 4×, motion off) showed Things → Journey about 70 ms slower than main. A profile of the change found why:
  - The router's own `focus` and `scrollTo` lay the new screen out at once, on main too (about 100 ms on the slowed CPU): the first thing that asks the browser where something is pays for that layout.
  - The hero's controller asked too early, while the screen was half built, and made the browser work out styles and layout twice: carrying a kept picture's drifts on by looking up each of its animations (14 ms), measuring the window (7 ms), and reading the scroll (most of the rest).
  - The picture itself, styled and painted in the screen's first frame: about 40 ms.
- **What changed:**
  - A kept picture's drifts carry on with one style value that every drift's delay counts (`--late`), with nothing looked up; the window's size is read once and again only when it changes; the scroll is read in the next frame, when the page is laid out anyway; the controller's check on each change is a cheaper one.
  - **The arrival** (§12): the picture is in layers that come in the app's beat, the screen's first frame showing only the sky's colours behind the hero. It is the progressive drawing asked for, and it looks it: the land first, then the words and the bow, then the night and the clouds, then life, all coming to rest together. It plays every time, a kept picture too, so arriving always looks the same; the sun's rise from where it rose is the opening, played each time a journey is opened from outside it, not on moving between its own panes.
- **Measured after,** alternating with main as before: Things → Journey ready in about 113 ms against main's 98, and painted in about 145 ms against 126 (the gap was 30 and 55 before the arrival, 70 before this round). The rest is the hero's words, buttons and slim card, and the screen's work around them: stage 7's speed pass picks it up. A single run of the page budget swings from about 85 to 210 ms on this machine, on main as on this branch, so both sometimes pass 160.
- **The + bar's pause, in the same beat:** its hint reads on once typing pauses for 120 ms (and every three beats in a long run of typing), not at every key; grouping follows straight after, not a beat later. A keystroke now shows its letter in about 1 ms on the slowed CPU; the hint after a pause takes what a keystroke used to (about 10 ms). Enter, the chips and a tap always read the line as it is. Its budget test times the two apart.

**Round 22: stage 5, knowing where.**
- **Built as §5 describes:** Ayana's own question under the sky on Home and the journey page; the phone's position read at low power while a journey is under way and kept on it; the sky drawn from it (exact times, no ≈), or from where the journey last was; Settings → Location in every state (on with *updated … · near …*, off, not asked with *Allow location*, blocked with this browser's own steps, a browser that cannot share its position), with *Use my location* and *Forget where journeys have been*; the one quiet line in the sun and moon cards, with why, leading to Settings; and *Landscape* in the edit sheet.
- **Decided along the way:** the record's name (*whereabouts*); the half hour that makes a position the phone's own; when a reading is kept (250 m, ten minutes, a new zone) and when the sky is drawn again (1 km); which journey a reading belongs to; the landscapes to choose from (the six imagined, a desert, a city); a position named only within 30 km of a known place. The journey's own time zone is left to the name lookup (stage 6).
- **Two faults found and fixed:**
  - **The edit sheet moved Indian journeys to Abidjan.** Chrome lists India's time zone as *Asia/Calcutta*, not *Asia/Kolkata*, so a journey's own zone was missing from the list and saving any edit gave it the first zone there. The list now uses canonical names and always has the journey's own.
  - **A hero drawn again in place by its screen kept its old scene,** so its sun and moon cards could describe the previous sky. Its scene now follows its picture.
- **Measured:** page changes and taps within their budgets as before (the controller reads the journeys once per screen change, off the screen's own work).
- **Tests:** `qa/whereabouts.test.mjs` (the choice of position, keeping and redrawing, deleting with the journey, forgetting, landscapes, backups), `qa/browser/location.mjs` (the question and *Not now*, allowed with the browser's own position emulation, blocked, switched off, forgetting, a landscape chosen and the zone kept).

## 18. Order of work, and later

The prototype has done its job: the look is chosen (round 14, §17). The hero is now built into the app in stages. Each stage is complete and tested on its own, and is shown in the real app before the next begins.

0. **Settle.** *Done (round 17).* This page is reconciled into the final spec, and reference screenshots are taken from the prototype to build against: [`prototypes/reference/`](prototypes/reference/), 39 scenes at fixed instants (each place's land and season, noon, golden hour, dusk, a full moon, a thin crescent, the moon by day, polar day and night, below the equator, cities by day, dusk and night, before, the last day, after, long journeys, both cards, the fold, the Home card, dark mode). They are retaken with `prototypes/reference/shoot.cjs`.
1. **Astronomy.** *Built (round 17): `src/application/astronomy.ts`, `sky.ts` and `zone-cities.ts` (from `scripts/zones.mjs`), tested in `qa/sky.test.mjs`. Rise and set agree within a minute at seven places from the equator to Tromsø, in every season, and the moon's quarters to the minute, against reference times recorded from Astronomy Engine; the USNO's own tables are still to be checked against. A journey's sky costs about 3 ms.* The prototype's sun and moon move into a pure module, tested against published tables: rise and set to the minute, phases, tithi, polar day and night, both hemispheres. The zone cities table. The journey's read model gains its `sky`. Until location exists, the sky comes from the time zone's city, marked approximate.
2. **The hero.** *Built (rounds 18 and 19), within the app's performance budgets: `src/presentation/hero/` (colour, scene, sky, bow, land with towns and cities, life with rain and snow, the sun and moon, the controller), drawn on the journey page and as Home's card, with imagined lands and seasons, recomputed each minute, still with reduced motion, and paused out of sight. `qa/hero-studies.mjs` draws the prototype's places with their facts given by hand, to compare with `prototypes/reference/`.* Rebuilt in the app's own code as separate pieces (§16): the sky, the sun and moon, the bow, the land, cities, seasons with their rain and snow, the prototype's life, the sky of memories. Built cheap from the start: still parts drawn once, only what moves updated each minute, paused off screen, reduced motion respected. The land uses the imagined lands until real data exists, so nothing is ever wrong. The Home card at about 260 px. Performance measured with the app's slowed-CPU budgets, and the numbers reported.
3. **Motion and touch.** *Built (round 19), with the simpler sky as a choice in Settings (§13).* The opening, the fold into the slim card, the sun and moon cards, markers that open days and weeks, shooting stars, the rest of the calendar of life, the moon names setting, and keyboard and screen reader access in full (round 14).
4. **Memories and long journeys.** *Built (round 20).* The constellation from real journal entries, weekly and monthly grouping, the one-time hint, and the moon of the last night.
5. **Location.** *Built (round 22); persistence moved in DATA phase 5.* The one-time ask, each journey's latest trail point, Settings → Location in every state (§5), and the landscape override on the journey. Trail facts, recorder ownership and local recovery erasure now follow DATA §2.8.
6. **Ayana's world, first version** ([PLACES.md §10](PLACES.md#10-order-of-work)): the land facts at 5 km, the place list and the zone cities, with their size budgets. The hero then gets real land, real seasons with their rain and snow, and properly dense cities, everywhere on Earth, and finds a journey's place by its name before arrival.
7. **Finish.** A last pass on the hero's speed and responsiveness, on both looks: opening a page, a tap, a minute's redraw, scrolling the fold, and the moving sky, measured on the slowed CPU and on real phones, and refined until each sits with a margin under its budget (merging the overlapping city buildings is the known next step, round 18). The readability sweep, every view in round 14's list checked, reference screenshots, performance and size budgets, and the guide, README, ARCHITECTURE, STYLE and this page describing what was built. Then **the prototype is retired**: `prototypes/` is deleted, and this page keeps the record.

Seasons, with their rain and snow, are built in stage 2 from the climate type, and become real for each place in stage 6. Stages 1 to 4 give the whole experience with imagined lands; stages 5 and 6 make the land and its cities real.

**Later:**
- **The map, trail drawing, geotags, people and places:** designed in [PLACES.md](PLACES.md), built after the hero, on the same file. Trail persistence landed in DATA phase 5; note-writing geotags landed in DATA phase 8.
- **1 km regions and the region map:** much later, a refinement needing Ayana's own hosting and caching ([PLACES.md §9](PLACES.md#9-much-later-1-km-regions-and-the-region-map)).
- **A full PWA:** manifest and service worker, a separate piece of work.
- **Geotagging:** where a note was written, where money was spent ([PLACES.md §8](PLACES.md#8-geotags-people-and-places)).
- **The real stars:** the actual stars over the place tonight, from a small bright-star catalogue. To explore, not promised, and only if it can live with the sky of memories.
- **Live weather:** only with a network and an explicit privacy decision. The real weather would then replace the season's rain and snow (§8).

## 19. Checklist

Verify the build against this. Each line is a promise made in this page.

**Truth**
- [x] The sky's colour follows the sun's real height, blends continuously, and updates every minute.
- [x] The sun is at its true place (hour angle across, altitude up; the centre is due south, or due north and mirrored in the southern hemisphere).
- [x] The drawn disc's top edge touches the horizon at the published sunrise and sunset minute (within one minute), and rests on the horizon until its true centre climbs above it.
- [x] The moon is at its true place, with its exact lit fraction, waxing or waning, and its true tilt for the latitude and moment.
- [x] The moon has its surface (rim darkening and maria), earthshine on crescents, its dark side only in a dark sky, warmer colour near the horizon, and shows pale by day when up.
- [x] Polar days and nights say so.
- [x] The tithi is the one in effect now, with when it ends. Moon names are a setting (Tithi by default, English), shown one at a time.
- [x] Without a place, the sky comes from the time zone's city, and times are marked approximate.
- [x] Astronomy tests pass against published tables, within a minute.

**Where**
- [x] The phone's position is read automatically while a journey is under way and Ayana is open, at low power, and never sent anywhere.
- [x] Each journey remembers its latest position; positions are saved only to a journey under way.
- [ ] Before arrival, the place comes from the journey's name (and plans' places) via the place list, used only on a confident match, and gives the time zone.
- [ ] The time zone follows the place; the editor's field is only a hidden correction.
- [x] The first open shows Ayana's own card before the browser prompt; *Not now* doesn't use up the prompt.
- [x] Settings → Location handles every state: not asked, dismissed, blocked (with steps for this browser), allowed (with *updated · near …*). It has the *Use my location* switch and *Forget where journeys have been*.
- [x] The only reminder is one line in the sun and moon cards.

**The picture**
- [x] Layers are, back to front: sky, stars, clouds, bow, land, life and rain, sun and moon. Nothing covers the sun or moon.
- [x] The land stays below the true horizon line, at 60 % of the height.
- [x] The words sit bottom-left on the land; a long title grows the hero, not into the sky.
- [x] 340 px on a phone, with no empty band; the scene scales with its width.
- [x] Home shows a shorter full hero (about 260 px): the same scene, the words on their calm corner, no markers or dates on the bow, and the whole card opens the journey.
- [x] The bow is quiet and low, with the journey from 8 % to 92 % along it, a glowing travelled part in the journey's hue, faint ahead, and markers by day, week or month that open in Days.
- [x] The dates sit beside the bow's ends, inside it, in italic serif, with clear room.
- [x] The traveller is a small, crisp, still dot in the journey's hue, never mistakable for the sun, at the exact point of the journey.
- [x] Warm light on the sun's side; silver moonlight at night.
- [x] Stars in three depths fade in through twilight; a third twinkle slowly; the moon and a city thin the faint ones.
- [x] Shooting stars: only in a dark sky, the first within half a minute, about one a minute on ordinary nights, more on shower nights from the radiant, clearly visible, one at a time, never in the sky of memories. Showers are named once in the card.
- [x] Clouds follow the climate and season, drift continuously across redraws, and pass behind the sun and moon.
- [ ] Cities are as dense and as tall as the data says (a metropolis packed with buildings, Kyoto dense and low, a Norwegian city spread out), the words' corner stays calm however dense, and without those facts a city follows its size alone.
- [ ] The inland city foreground reads as near rooftops on a real phone, and stays quiet under the words.
- [ ] The land's character comes from the facts of §10 (form, high, climate, dress, sea, built, density, height), combines, never draws rivers or lakes, and stays neutral when unsure. Its shapes are seeded by the journey, and there is an *Automatic* override in the edit sheet.
- [x] With no place, the land is one of the six imagined lands, and the card says so.
- [ ] Seasons show in the land, light and sky only where true (wet season, snow, autumn, spring, heat), inferred from the climate type, hemisphere, latitude, altitude and month.
- [x] Rain and snow fall on most days of their season, chosen from the date and in proportion to the season; fine, light and slow; never hiding the sun or moon or the words; none in the sky of memories or with reduced motion; the card calls it the season, not a forecast.
- [x] Life shows only where true: fireflies, butterflies, motes, sparkle, birds at dawn and dusk, a leaf or petal now and then, and the rest of round 11's calendar; never many, always noticeable.
- [x] Dark mode keeps the true sky, slightly softened, and the edge settles into the page.
- [ ] Contrast holds at every hour: the sweep (hours of a day and a year, many latitudes, every land and city, light and dark page, the sky of memories) passes WCAG AA for the words.

**Phases**
- [ ] Before: the real sky over the destination, the traveller at the start of the bow, a glow on the left horizon growing through the last month.
- [ ] Away: live. Last day: the bow almost full, its home end glowing.
- [x] After: the sky of memories. It is still, warm and faded, with journal entries as stars along the journey joined in order and the final reflection brightest; long journeys grouped by week or month. Stars open their entries; the moon is the one that was over the journey on its last night, at its true phase, tilt and place.

**Motion**
- [x] Arrival, every time, in the app's beat: the sky, land, sun and moon at once; the words and the bow on the first beat; the night and clouds on the second; life on the third; all at rest on the sixth. Both looks.
- [x] Opening, each time a journey is opened from outside it (not between its own panes), 1.2 s: the arrival stretched, the sun or moon travelling its course from rise to now, the constellation tracing itself.
- [x] Scrolling: the hero stays and folds into a slim card of the same shape, with the sky's colour, a tiny true sun or moon at its place, the title and the day; unfolding the same way.
- [x] Tapping the sun or moon: times, tithi, shower, season, where the sky comes from, and today's sun course drawn faintly.
- [x] Every drift is phased by the clock: nothing jumps when the minute's picture replaces the last.
- [x] Pauses off screen; reduced motion gives the true still frame.

**Access**
- [x] The sun, moon, markers and stars are buttons with spoken words, opened with Enter or Space, in a sensible tab order (the sun or moon, then the markers in order, then the stars in order).
- [x] Opening a card moves focus into it and announces it; Escape closes it; focus returns to what opened it.
- [x] The hero has one short description; the drawing itself is hidden from screen readers. The slim card and the Home card are each one link with words.

**The simpler sky**
- [x] Settings → Look offers the living sky (the default) and the simpler one, and Moon names (Tithi or English).
- [x] The simpler sky keeps the earlier look, more compact (260 px on the journey page, 210 px on Home).
- [x] It shares everything but the look: the real sun's colour each minute, the sun or moon card by touch and keyboard, the description, the fold into its slim card, pausing out of sight, reduced motion.

**Views seen and right**
- [ ] Before, away, the last day, after; one-day and many-month journeys.
- [ ] Reduced motion; the slim folded card; the Home card; the welcome card.
- [ ] Polar day and night; below the equator.
- [ ] Very long names; narrow phones (about 320 px) and wide screens; light and dark.

**Built well**
- [x] The refined look (round 13): one focal light, the grade, the grain, deeper distance, slower motion, quiet captions, hazy cities by day, the warm sky of memories.
- [x] SVG and gradients only, no images; sharp at any size. The grain is generated; the heat shimmer is the only filter.
- [x] Performance budgets hold with the sky running on the slowed CPU.
- [ ] The land's facts come from Ayana's world ([PLACES.md](PLACES.md), whose own checklist covers the file, its size and its sources).
- [ ] A journey in the wilderness gets its true land from its position, with no name needed.
- [ ] The hero's land facts are read from the same file the map will draw; nothing is stored twice.
- [ ] When no name matches, the sky comes from the time zone's city and the land is imagined; once the map exists, a tap on it can place the journey.
- [ ] Data licences and credits in the README and the guide.
- [ ] STYLE, ARCHITECTURE, README, the guide and this page describe what was built.
- [ ] The prototype is retired: `prototypes/` is deleted.

---

**Note, to revisit:** the shore's foam now laps by brightening and settling back, every six seconds or so, instead of its dashes sliding along the shore as in the prototype; the sliding was the costliest motion in the hero (round 18). To be judged when seen in the app; the sliding can come back as its own layer if it looks better.

### Phase 11 · Side-trip pictures

Home and the seventh journey section use still pictures prepared from each child's normal scene before the screen is painted. They never register with the live hero controller, never start animation, and have no astronomical hit targets. Home keeps the family root as its main hero; its sky continues to follow the innermost active journey. Small squares disclose their names on hover, focus or hold; journey strips show the names alongside the pictures. Photos remain an optional future alternative to these hero pictures.

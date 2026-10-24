# Places: Ayana's world, the map, and where journeys go

The design of everything in Ayana that knows *where*:
- the world's facts the hero draws its land from;
- the list of places that finds a journey by its name;
- the map that keeps where you went;
- the trail of points along a journey;
- later, geotags and the people met along the way.

**DATA phase 12:** journey views now read their graph closure, shared places and settings coherently. Yearly change compaction preserves current trail and note-writing facts; forgetting location remains an explicit separate action that also clears local recovery copies. The atlas, map renderer and automatic money geotagging remain planned.

It was agreed in conversation alongside the hero ([HERO.md](HERO.md), rounds 14–16) and is being built in parts. DATA phase 5 supplies trail persistence and the hero's last-point read model. DATA phase 8 supplies note-writing geotags from a permitted phone callback at most one minute old, writing days in the journal/memory sky, and one shared moment for a visit and its people. Geotags never guess a named place or reuse an old trail point. The atlas, map drawing, automatic money geotagging and broader map surfaces remain planned. As each part lands, this page is updated to describe the app as it is.

[HERO.md](HERO.md) keeps what the hero does with all this: reading the phone's position, the land, the seasons. This page keeps the data and the map, so nothing is designed twice.

## Contents

1. [Principles](#1-principles)
2. [Ayana's world: one file](#2-ayanas-world-one-file)
3. [The land facts: the 5 km world](#3-the-land-facts-the-5-km-world)
4. [The place list](#4-the-place-list)
5. [Size](#5-size)
6. [The map](#6-the-map)
7. [The trail](#7-the-trail)
8. [Geotags, people and places](#8-geotags-people-and-places)
9. [Much later: 1 km regions and the region map](#9-much-later-1-km-regions-and-the-region-map)
10. [Order of work](#10-order-of-work)
11. [Decisions](#11-decisions)
12. [Checklist](#12-checklist)

## 1. Principles

- **Our own data, on the phone.** Ayana keeps its own small picture of the world, built from open data and shipped with the app. It works offline from the first open. No map service, no map library, no tiles, and no third party ever learns where you are going.
- **Facts, not pictures.** Ayana stores a few facts about each part of the world, never a detailed copy of it. That is how the whole world fits in a couple of megabytes.
- **The whole world, not only cities.** A camp in the wilderness is as much a journey as a capital, and the data covers every square of land on Earth.
- **A keepsake, not navigation.** The map shows where you went, beautifully. Streets, addresses, routes and directions belong to dedicated map apps, and Ayana never keeps them.
- **Positions are private.** Where you have been stays on the phone, goes into your backups, and can be forgotten in one tap.
- **Every byte does more than one job.** The place list is the map's labels, the hero's destination and *near …* in Settings. The map's coast is the hero's sea.

## 2. Ayana's world: one file

A build script reads the open sources once, on our side, and boils them down into **one file of Ayana's own**. The app imports none of the sources and calls no service.

| Ingredient | Gives the file | Licence | When |
|---|---|---|---|
| **Natural Earth** | Coasts, land, lakes, rivers, borders | Public domain | First |
| **GMTED2010** | Elevation: the land's form, and the map's mountain bands | Public domain | First |
| **GeoNames** | Places: names, positions, population, time zones; regions, islands, parks, mountains, lakes, beaches, heritage sites | CC BY (credit) | First |
| **Köppen–Geiger** | Climate type, from which the seasons are inferred ([HERO.md §8](HERO.md#8-seasons-and-life)) | CC BY (credit) | First |
| **Global Human Settlement Layer** (European Commission) | How densely and how tall each city is built; later, a city's built-up outline | CC BY 4.0 (credit) | First |
| **A land-cover map** (such as ESA WorldCover) | Forest, fields, bare ground, built-up, at fine scale | Open (credit) | Much later (§9) |

**What the file holds:**
- **The land facts** (§3): the world in 5 km squares.
- **The place list** (§4).
- **The zone cities:** each time zone's principal city, for a sky before any place is known.
- **The map's shapes** (§6), added when the map is built.

**How it reaches the phone:** it ships with the app, from the same place as the app. It is loaded once, in the background, the first time the hero or map needs it, and kept in the browser's own storage. Nothing is fetched region by region, and nothing about you is sent. A full PWA (manifest and service worker) is separate work for later.

**Credits:** the licences and credits go in the README and the in-app guide.

## 3. The land facts: the 5 km world

**Every square of land on Earth, about 5 km across, has a few facts,** about a byte or two. They are exactly the list the hero reads ([HERO.md §10](HERO.md#the-land-facts), fixed in round 17):
- **Form:** plains, hills or mountains, from the square's low, typical and high ground. The hero's ridges take their proportions from these.
- **High:** whether the high ground nearby reaches where snow lies long.
- **Climate type:** the Köppen–Geiger type (*Cwb*, *BWh*, …). The land's dress and its seasons are derived from it ([HERO.md §8](HERO.md#8-seasons-and-life), [§10](HERO.md#10-the-land)).
- **Sea:** whether the coast is within a few kilometres, measured at build time against the fine coastline.
- **Built:** whether the square is town or city, how densely it is built and how tall (GHSL). The city's size comes from the place list's population (§4).

**Coarse squares still know fine things.** Each square's facts are boiled down from finer source data, about 250 m to 1 km. A square in Spiti knows that it is mountainous, with a valley floor near 3,800 m and ridges to 5,500 m, and that it is cold desert. The square is the size of the summary, not of what is known.

**Why 5 km, and not finer:**

| Square | Squares of land | Size, compressed (rough) | |
|---|---|---|---|
| 10 km | about 1.5 million | about 0.2–0.4 MB | Easily shipped; first proposed |
| **5 km** | **about 6 million** | **about 0.5–1.5 MB** | **Chosen: shipped whole** |
| 1 km | about 150 million | about 10–40 MB | Too large for the whole world; fine for a region (§9) |
| 100 m | about 15 billion | gigabytes | Not sensible; climate data does not exist that fine |

These are orders of magnitude. The build measures the real sizes before anything is fixed. Neighbouring squares are nearly always alike, which is why they compress so well.

**What it serves:**
- the hero's land, everywhere, with no name needed: a valley in Spiti, a desert camp, a coast with no town;
- the hero's seasons;
- the map's shading, later.

## 4. The place list

**What it is for:** finding a journey's place from its name before you get there, when the phone is still at home ([HERO.md §5](HERO.md#5-knowing-where)). Once you arrive, the phone's position takes over. The land never depends on the list: it comes from the land facts at the position.

**Shared use:** the same list is the map's labels (§6), *near …* in Settings, places in the + bar ("lunch in Hampi"), and later the names of geotags (§8). Its size counts once.

**How many places:** the list ships with the app, so its size is the dial. More places find more journeys and cost more bytes. The build measures before deciding:
- **Tiers:** places of at least 15,000, 5,000 and 1,000 people, plus the named places travellers go to that are not towns:
  - regions (Ladakh, Coorg, Spiti);
  - islands (Santorini);
  - parks and protected areas;
  - mountains and lakes;
  - beaches;
  - heritage sites (Hampi as a site, not only a village).
- **Packing:** for each place:
  - the name;
  - coordinates to about 1 km;
  - the time zone as an index;
  - a size class;
  - for cities, how densely and how tall they are built.

  Packed tightly and compressed, about 15–20 bytes a place before compression. Each tier's size is measured, not guessed.
- **Match quality:** a test list of real journey names, scored for each tier. It includes towns, regions, islands, sites and wilderness; names with extra words, such as "Hampi & Badami" or "Mum's 60th in Jaipur"; and names in other scripts.
- **Decision:** the largest tier that fits the budget (§5), with the travellers' places always in.

**When nothing matches** (a name that is not a place, or a corner of the wilderness the list does not know), the sky comes from the time zone's city and the land is imagined. Once the map exists, the journey can also be placed with one tap on it. Nothing ever requires that.

## 5. Size

**Aim: Ayana's world in about 2 MB,** with the whole app about 2–3 MB, inside the 2–5 MB agreed for the app. Estimates, to be measured in the build:

| Part | On the phone, compressed | When |
|---|---|---|
| The app today: script, styles, fonts | under 1 MB | — |
| Sky, astronomy, land and arc code | about 50 KB | With the hero |
| Land facts, whole world, 5 km (§3) | about 0.5–1.5 MB | First |
| Places, by tier (§4): 15,000+ people … 1,000+ people, with travellers' places | about 250 KB … 1 MB | First |
| The zone cities | a few KB | First |
| Map shapes, whole world, about 1:10 million (§6) | about 400–800 KB | With the map |
| Map code | about 30–50 KB | With the map |

- **If the world runs over budget,** the place list's tier comes down first and the map's detail second. The land facts are the last thing to give way, and even then their squares never grow past 10 km.
- **Size budget tests** fail the build if any part grows past its budget.

## 6. The map

**A keepsake of where you went,** in Ayana's own style: a calm, low-detail vector world, made with the same craft as the hero. It is its own feature, built after the hero.

**What it shows:**
- **A journey's map:** the line of where you went, in the journey's hue. The view fits the journey:
  - a journey within one region is shown close, with its towns, hills and coast;
  - one that crosses states or countries, on a wide map;
  - one that crosses oceans, on a globe that turns.
- **An atlas:** every journey's line on one world, your life of travel at a glance.
- **Before a journey:** where you are going, and the place to set a journey with a tap when its name is not found (§4).

**What it keeps:**
- coasts, islands, lakes and major rivers;
- mountains as soft layered elevation bands (for example 0–500, 500–1,000, 1,000–2,000, 2,000–4,000 and above 4,000 m), in the manner of a fine atlas, so the Western Ghats, the Deccan and the Himalaya read at a glance;
- named ranges and notable peaks;
- countries and their states or provinces;
- cities, towns and named places, sized by importance, so a region looks inhabited.

**What it never keeps:** streets, buildings, addresses, routes or directions.

**Drawn by Ayana:**
- SVG, from the same file the hero reads, with a small projection of its own: flat for a region, a globe for the world.
- No map library, no tiles, no service. It works offline.

**Detail:** the world level, about 1:10 million, is good at country and region scale, and enough to place a town in its valley or on its coast.

**Honest limit:** at that scale, a trip within one city shows as a small loop beside the city's name. The map never pretends to show streets. The region map (§9) lifts this much later.

## 7. The trail

How the trail is kept (bounded records per journey per UTC day, their points packed together) is in [DATA.md](DATA.md) §2.8.

**Built in DATA phase 5:** a journey keeps packed trail facts, and the hero derives its latest position from them ([HERO.md §5](HERO.md#5-knowing-where)). There is no separate latest-position store. Drawing those points on the map is still later work. Each semantic journey/day/part record holds at most 1,024 points, with eight parts per UTC day. Full chunks roll over; overflowing the daily bound fails atomically.

**What a web app can know:** the position can be read only while Ayana is open. There is no tracking in the background, so the trail is made from what can honestly be known:
- **While Ayana is visible:** phase 5 keeps the existing HERO cadence: 250 m, ten minutes, or a changed phone time zone; readings with accuracy worse than 1 km are skipped. The earlier map proposal of 0.5–1 km/hour may thin the map's read view later; it does not replace the hero's recording rule. One permitted recorder holds a Web Lock, separate from graph writes.
- **Every time Ayana is opened:** its first fresh reading while a dated journey is under way, so a day spent mostly out of the app still has its observed stops. Nested journeys record on the innermost underway journey in the focused family.
- **Later: notes and spends with places** (geotags, §8): points that carry meaning.

**Drawn honestly:**
- where points are close, the line is solid;
- across long gaps, a soft arc, like a flight, so it never claims a road it does not know;
- where you stayed, a small ring.

**Kept privately:**
- About 16 bytes a point, so a month is a few KB.
- Only on the phone, only for a journey under way, and included in backups.
- *Forget where journeys have been* (Settings → Location) clears live trails and local recovery copies, retaining a timestamp boundary to reject delayed callbacks. The journey editor can forget its own trail. Trail coordinates are absent from undo history; previously downloaded backups remain outside the app's control.

## 8. Geotags, people and places

How geotags are kept (a position on the note, sum or moment, named from the place list) is in [DATA.md](DATA.md) §2.8.

Later, each as its own decision, built on the same position and the same place list:
- **Geotags:** where a note was written and where money was spent, named from the place list (*near Hosapete*).
- **People and places:** the people met along the way, linked to where you met them, shown on the journey's map.

These are designed with this page when their time comes.

## 9. Much later: 1 km regions and the region map

**A refinement, much later,** after the 5 km world, the map and the trail are built and lived with. It needs an online step: region files hosted and served by Ayana's own site, and cached on the phone. That is a piece of infrastructure in its own right.

**What it adds:**
- **Land facts at 1 km** for the regions your journeys go to. This gives:
  - the altitude where you are, so a hill town is told from the plain below it, and the snow line is right;
  - whether you are in a valley or on a ridge;
  - whether you are inside a town or just outside it;
  - with the land-cover ingredient (§2), whether the ground nearby is forest, fields or bare rock.
- **The region map, about 1:250,000:**
  - coasts and rivers to about 100 m;
  - lakes;
  - finer hills;
  - **the city's real built-up outline**;
  - parks and protected areas;
  - village and neighbourhood names.

  A trip within one city becomes a line across the city's own shape, with its coast, river, hills and districts. Streets are still never kept.

**How it would work:**
- A region the size of a state is about 100–300 KB.
- It downloads once from Ayana's own site, never a third party, when a journey's place becomes known. You usually plan at home and online, so it is on the phone before you leave.
- Without it, the 5 km world and the world map are used, so nothing ever breaks offline.

## 10. Order of work

1. **The world file, first version, for the hero:**
   - the land facts at 5 km;
   - the place list, its tier chosen by measurement;
   - the zone cities;
   - the size budgets.

   This is the hero's stage 6 ([HERO.md §18](HERO.md#18-order-of-work-and-later)).
2. **The map, world level:**
   - the shapes added to the file;
   - journeys placed on the world: an atlas from each journey's place and latest position;
   - the globe;
   - tap to place a journey.
3. **The trail**, and the journey's line drawn from it.
4. **Geotags; people and places.**
5. **Much later:** 1 km regions, the land-cover ingredient, the region map (§9).

## 11. Decisions

The conversation that led here is recorded round by round in [HERO.md §17](HERO.md#17-decisions-and-what-they-changed), rounds 14–16. In short:

- **One online map service was considered as the hero's only source and rejected.** It would have meant thinner land, an internet connection, and a third party seeing each destination.
- **One world file of our own** is built from open sources and shipped with the app. It works offline, with no service. About 1–2 MB was accepted, now aiming at about 2 MB with 5 km squares.
- **Seasons are inferred** from climate type, hemisphere, latitude, altitude and month. Monthly climate normals (WorldClim) are dropped.
- **The whole world, not only cities:** the land facts cover every square of land, so wilderness journeys need no name.
- **5 km squares, not 10 km,** for the whole world.
- **1 km regions, the region map and the land-cover ingredient** come much later, as a refinement needing Ayana's own hosting and caching.
- **The map is a keepsake, not navigation.** It is drawn by Ayana, from the same file, at world level first.
- **A trail of points** makes the journey's line, honest about what a web app can know. It comes after the map's first version.
- **Geotags, and people linked to where you met them,** come later, on the same foundations.
- **This page** holds the world, the map and the trail; [HERO.md](HERO.md) holds the hero.

## 12. Checklist

Verify the build against this. Each line is a promise made in this page.

**The world file**
- [ ] One file of Ayana's own, built by scripts in `scripts/` from the open sources; the app imports none of them and calls no service.
- [ ] It ships with the app, loads once in the background, is kept, and works offline from the first open.
- [ ] The land facts cover every square of land on Earth at about 5 km, each boiled down from finer source data.
- [ ] The place list's tier was chosen by measured size and match quality, with the travellers' places always in.
- [ ] Ayana's world stays within about 2 MB, and each part within its budget; budget tests fail the build otherwise.
- [ ] Licences and credits are in the README and the guide (GeoNames, Köppen–Geiger and the Global Human Settlement Layer require credit).

**The map** (when built)
- [ ] Drawn by Ayana in its own style, from the same file: no map library, tiles or service; offline.
- [ ] Coasts, lakes, rivers, elevation bands, ranges and peaks, borders and named places; never streets, buildings, addresses or routes.
- [ ] The view fits the journey: close for one region, a wide map across states or countries, a globe across oceans.
- [ ] A journey can be placed with a tap when its name is not found.

**The trail** (persistence built in DATA phase 5; drawing later)
- [x] Points kept on moving 250 m, after ten minutes or a changed time zone while visible, and on each opening; poor readings skipped (§7).
- [ ] Solid where points are close, a soft arc across gaps, a ring where you stayed.
- [x] Only on the phone, only for a dated journey under way, in backups, and cleared from live data and local recovery by *Forget where journeys have been*.

**Much later**
- [ ] 1 km regions and the region map, from Ayana's own site, cached; the 5 km world is always the fallback.

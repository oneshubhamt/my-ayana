# Ayana — Data

How Ayana's data should be shaped: what exists in a traveller's world, how it all connects, and how that is kept on the phone. **A draft for discussion** (4 October 2026): nothing here is built or decided yet. Decisions are recorded in §10 as they are made. How data is kept today is in [ARCHITECTURE.md](ARCHITECTURE.md) §5–6 and pictured in the *Ayana's data map* page.

Ayana is a new app with no one's data yet (ARCHITECTURE.md §1), so the shape can change freely: no migration, no bridge for older backups.

## Contents

1. [The aim](#1-the-aim)
2. [What Study Director teaches](#2-what-study-director-teaches)
3. [What exists](#3-what-exists)
4. [How it connects](#4-how-it-connects)
5. [A graph database?](#5-a-graph-database)
6. [The shape on the phone](#6-the-shape-on-the-phone)
7. [Every place data lives](#7-every-place-data-lives)
8. [What it leaves room for](#8-what-it-leaves-room-for)
9. [Open questions](#9-open-questions)
10. [Decisions](#10-decisions)
11. [Order of work](#11-order-of-work)

## 1. The aim

- **One way to write each thing.** A place is written once, as a place, and everything that happened there points at it. The same for a person, a thing, a plan. Today *where* is written six ways (a place visited, a meeting's place, a plan's location, a spending's place, where a thing is kept, a journey's position), and none of them meet.
- **A web of relationships.** People, places, things, plans, to-dos, intentions, money and the journal can each be connected to the others, in as many ways as life connects them. The journal can point at anything.
- **Nothing breaks when a link is missing.** A relationship is always welcome and never required: a plan with no place, a note that mentions nobody, a spending with no category are whole as they are.
- **Minimal and lasting.** As few kinds of record and stores as the world needs; room for what comes later (the trail, geotags, photos, perhaps several devices) without reshaping again.
- **Fast and robust.** A journey opens in one read; every write is all or nothing; every record is checked when it is read; nothing derived is ever stored.

## 2. What Study Director teaches

Study Director (read-only, its `main` branch; its data layer only) keeps six IndexedDB stores (`dailyRecords` by date, `dailySummaries`, `areaNotes`, `activeSessions`, `appMeta`, `assets`), attachment bytes in OPFS, and a little in localStorage and sessionStorage. Each record is a large document: a whole day, with its tasks and timings inside it.

**Worth taking:**
- **Every storage surface is classified in one contract** (`contracts/data-architecture.mjs`): canonical, derived (with what it is rebuilt from), recovery, device-local, migration, external. A test fails the build if any key, store or file is used without being listed. Ayana has no such inventory; its keys are minted where they are used.
- **Each kind of record has a versioned schema and a codec** (`DailyRecord.v16`) that checks and bounds every record when it is read or imported, not only when a backup is restored.
- **Preferences that travel live in the database and in backups;** localStorage holds only a disposable copy for the first paint (the theme), repaired from the database once it opens. Ayana keeps most preferences only in localStorage, so a backup loses them.
- **Bytes go to OPFS, their description to IndexedDB,** and a file counts as saved only after it is read back and checked. This is the shape for photos and for the world file.
- **Every durable name is defined once** (stores, keys, folders), never typed ad hoc.

**Worth not repeating:**
- **References hidden inside text.** An attachment is found by scanning every note's content for its id; there is no list of what points at what, so cleaning up means reading everything.
- **Names as identities.** An area is a normalised string on each task, not a record: it cannot be renamed, and two spellings are two areas.
- **A grab-bag store.** `appMeta` holds 27 families, some of them real user data (the plan library, deletion history) beside operational state.
- **Machinery for problems Ayana does not have.** Leases, scrubs, journals and reconciliation exist for incremental backups to Google Drive and a device folder, kept by several devices. Ayana keeps none of that and should not carry its weight until it does.
- **Documents too large to query across.** A day holds its tasks inside it, so "every task in this area" means reading every day; a derived store of summaries was added to make up for it.

## 3. What exists

The kinds of thing in a traveller's world that have an identity of their own. Proposed, with what each replaces today:

| Kind | What it is | Today |
|---|---|---|
| **Journey** | A trip: name, dates, time zone, kind; its landscape if chosen | `trips`, part of `tripWhereabouts` |
| **Place** | Anywhere: a town, a temple, a café, a homestay, a station. A name, and when known a position and its place in the world's list (PLACES.md) | `places`, and five free-text fields |
| **Person** | Someone known: name and ways to reach them | `people` |
| **Thing** | Something of yours, in your library: name, group, essential | `items` |
| **Carried** | A thing on a journey: its state (need → packed → with me → home), how many, which bag | `tripItems` |
| **Plan** | Something at a time, a day or several days: dinner, a train, a stay | `itineraryEvents` |
| **Task** | Something to do: a to-do, something before leaving, or an intention | `workItems` |
| **Habit** | A rhythm kept on a journey; its **days kept** belong to it | `habits`, `habitCheckIns` |
| **Money** | One sum: planned (to pay, by a date) or spent (on a day) | `expenses` and `payables` |
| **Category** | A kind of spending: stay, food, travel | `expenseCategories` |
| **Document** | A passport, a ticket, a booking | `documents` |
| **Moment** | Something that happened: you met someone, you went somewhere, or both at once | `encounters` and `placeVisits` |
| **Note** | The journal: a note, a decision, a reflection, the final reflection; an inbox line is a note not yet given a journey | `journalEntries`, `inboxItems` |
| **Position** | Where the phone was, when: the latest one now, the trail later | part of `tripWhereabouts` |

Three merges are proposed, each to be decided (§9): **Money** (to pay and spent are one sum at two moments), **Moment** ("met Ravi at the temple" is one thing that happened, not a meeting and a visit), and **Note** (an inbox line is a note waiting for a home).

Some things are **not** kinds, because they are worked out: a day (a date), a journey's phase, status, readiness, totals, who is expected, the sky.

## 4. How it connects

### Two sorts of relationship

- **Belongs to.** A record that exists only inside something else: a plan, a task, a money sum, a moment, a note, a carried thing, a habit belong to their journey; a day kept belongs to its habit. Deleting the owner deletes them. This is how a journey's records are found together, in one read. A record belongs to one owner at most; your library (things, people, places, categories, reusable documents) belongs to no journey.
- **Links.** Everything else: a plan *at* a place *with* a person; a sum *for* a plan; a note that *mentions* anything. Links are many-to-many, optional and typed. Each is its own small record (from, role, to), readable from either end, so "everything at the Vittala temple" or "every plan with Meera" is one lookup.

### The roles

A short, fixed vocabulary, so a link always says what it means:

| Role | From → to | Example |
|---|---|---|
| **at** | anything that happens → a place | dinner *at* Mango Tree; spent *at* the market; kept *at* the hotel drawer |
| **with** | anything that happens → a person | dinner *with* Meera; met *with* Lakshmi; paid *with* Ravi |
| **about** | a task, a sum, a plan, a carried thing → a thing | buy sunscreen *about* sunscreen; a scarf bought; carried *about* (the thing itself) |
| **for** | a task, a sum, a document → a plan or a task | book a table *for* dinner; the bill *for* dinner; the ticket *for* the train |
| **from** | a moment, a sum → the plan it came from | met Meera *from* the dinner plan; spent *from* to pay |
| **in** | a sum → a category; a carried thing → a bag (a thing); a place → a larger place | taxi *in* travel; the charger *in* the cabin bag; the temple *in* Hampi |
| **to** | a journey → a place | Hampi & Badami *to* Hampi, *to* Badami |
| **mentions** | a note → anything | "the boulders glow at dusk" *mentions* Hampi |

### Who can point at what

| From ↓ · to → | Place | Person | Thing | Plan | Task | Category | Document |
|---|---|---|---|---|---|---|---|
| **Journey** | to | | | | | | |
| **Plan** | at | with | about | | | | |
| **Task** | at | with | about | for | for | | |
| **Money** | at | with | about | for · from | for | in | |
| **Moment** | at | with | | from | | | |
| **Carried** | at | | about · in | | | | |
| **Habit** | at | with | | | | | |
| **Document** | | about (whose) | | for | | | |
| **Place** | in | | | | | | |
| **Note** | mentions anything: places, people, things, plans, tasks, sums, moments, documents, other notes | | | | | | |

Each cell is a proposal; adding one later is a new row in the vocabulary's rules, not a new store.

### The rules

1. **A link is never required.** Every screen draws a record whole without its links, and draws its links when there are some.
2. **A link goes when either end goes,** in the same transaction. Nothing ever points at nothing.
3. **One way to write each thing.** There are no free-text places, people or things inside records. When you type "dinner at Mango Tree", the + bar finds Mango Tree among your places (by spelling, sound and meaning, as it finds things today) or makes it, and links it.
4. **Links are made where words are read:** the + bar, the forms and the journal all make them from what you write, and you can add, change or remove one by hand.
5. **Links carry no meaning of their own beyond their role.** Anything that needs more (an amount, a state) belongs on a record.

## 5. A graph database?

The data is a graph, so the question is right. The answer proposed is **a graph model, kept in an ordinary database**, not a graph database engine:

- **The size is small.** A heavy traveller has thousands of records over years, tens of thousands at most. Every question Ayana asks is one or two steps away ("plans with Meera", "everything in Hampi", "what this note mentions"). At this size, a link store indexed both ways answers each in a millisecond or two, and a graph held in memory walks in microseconds.
- **Kùzu and its fork LadybugDB are open (MIT) and could be used or changed,** and LadybugDB is alive (its browser package, `@ladybugdb/wasm-core` 0.21.2, was published on 1 October 2026). Kùzu itself was archived when Apple bought its company in October 2025. As the store of Ayana's data, LadybugDB does not fit today:
  - **Weight:** its browser build is 14.7 MB of WebAssembly (3.6 MB compressed), in a 24 MB worker script; all of Ayana's code is 1 MB. It must be downloaded, compiled and started before the first screen can show a journey.
  - **Durability:** in the browser it keeps its files in memory and copies them to IndexedDB only when asked (`syncfs`), whole files at a time. A write is not safe when it returns; a phone that closes a tab in the background loses what was not yet copied. IndexedDB keeps each write when its transaction completes.
  - **Purpose:** it is built for analytics over large graphs (columnar storage, parallel queries). Ayana's graph is small and its questions short.
  - **A fork is a C++ project,** built with Emscripten, to be kept up by us.
  - **Where it could serve:** as an optional engine for exploring connections, loaded only when asked and fed from the store, which stays the record of truth. The shape proposed in §6 is already a property graph (records are nodes, links are typed relationships), so it would map onto LadybugDB's node and relationship tables directly. Nothing in this design closes that door.
- **Other graph stores in WebAssembly** (RDF triple stores, Datalog engines) keep their data in memory and are research tools.
- **What makes data robust is elsewhere:** checked records, all-or-nothing writes, links that cannot dangle, backups. A graph engine helps with none of it.

**The engine underneath** stays **IndexedDB**: built into every browser, nothing to download, fast to open, already proven here. Two alternatives were weighed:
- **SQLite in WebAssembly, on OPFS** (the official build's `opfs-sahpool` store, in a worker): mature, SQL with recursive queries and full-text search, ACID. About a megabyte to load and start before the first screen, every read crosses to a worker, and one tab at a time holds the database. It is the step to take if Ayana ever needs real SQL or full-text search over years of journals.
- **Postgres in WebAssembly (PGlite):** several megabytes; too heavy for a phone-first app that must open in under a second.

The repositories keep the engine behind one boundary, so moving to SQLite later would change the data layer only.

## 6. The shape on the phone

**Three stores in one database,** instead of twenty-two:

| Store | Holds | Key | Indexes |
|---|---|---|---|
| **`records`** | Every record of every kind | `id` | by owner (`[owner, kind]`): a journey's records in one read; by kind; by kind and day, for what needs a date order |
| **`links`** | Every link | `[from, role, to]`: one link of a role between two records, never two | by target (`[to, role]`): what points here |
| **`settings`** | The few settings that travel with you (theme, sky look, moon names, default currency, the shortcut, the reader, grouping, learning) | `key` | none |

- **Ids** are UUID version 7: unique on any device, sortable by when they were made. A record that must be unique by meaning gets an id made from it (a day kept is `habitId/2026-09-30`), so a duplicate cannot be written.
- **Every record** carries `id`, `kind`, its `owner` when it belongs to something, `createdAt`, `updatedAt`, and its kind's fields. Each kind has a versioned schema and a codec that checks it on every read and write (Study Director's lesson).
- **A journey opens in one read:** its records by owner, then the links touching them, then the library records they point at. The read model and everything shown are worked out from that, as today.
- **Deleting** a record deletes what belongs to it and every link touching any of them, in one transaction.
- **Search** (the + bar's index) and the read models stay in memory, rebuilt from the stores.
- **Corrections** (what the reader learned) are records of their own kind, owned by nothing.

## 7. Every place data lives

One registry, checked by a test (Study Director's lesson), naming every surface and its authority:

| Surface | Authority | Holds |
|---|---|---|
| IndexedDB `ayana`: `records`, `links`, `settings` | **Your data** | Everything you write, and the settings that travel |
| IndexedDB `ayana-checkpoints` | **Recovery** | Up to 12 whole copies, at idle moments |
| localStorage | **This phone only** | Tips seen, location asked and on, and a copy of the theme for the first paint (a mirror of `settings`) |
| sessionStorage | **This tab only** | Where the next screen opens |
| Memory | **Worked out** | Read models, the sky, search, the hero's pictures |
| Files with the app; later the world file (Cache Storage or OPFS) | **The same for everyone** | `app.js`, word meanings, fonts; land facts and the world's places |
| OPFS (later) | **Your data, as bytes** | Photos and scans, described by records |
| Backup file | **A copy you keep** | `records`, `links`, `settings` |

## 8. What it leaves room for

- **The trail and geotags (PLACES.md §7–8):** positions are records owned by their journey; a geotag is an *at* link to a place made from a position.
- **The world's places (PLACES.md §4):** a place record can hold the id of its entry in the world file, so "Hampi" the place you went is also Hampi on the map. The world file's list is called **the atlas**, so *places* keeps meaning the places you have been.
- **Photos and documents' scans:** bytes in OPFS, a record describing each, links from it like any other record.
- **More than one device, someday:** ids made on any device never collide, every record and link knows when it changed, so two copies can be merged record by record. Deletion marks would be added then.
- **New kinds and new roles** are a new schema and a new line in the vocabulary, with no new store.
- **A place's page, a person's page, a thing's history** are each one lookup in `links`.

## 9. Open questions

1. **Money:** one sum, planned or spent, instead of *to pay* and *spending*?
2. **Moments:** one record for what happened (met, went, both), instead of meetings and visits?
3. **Inbox:** a note without a journey, or its own kind?
4. **Places shared across journeys:** is Mango Tree the same place on every journey to Hampi (proposed: yes)?
5. **Bags:** is a bag a thing (proposed: yes, with carried things *in* it)?
6. **Intentions:** a kind of task (as now), or their own kind?
7. **The roles and the matrix (§4):** what is missing, and what should not be allowed?
8. **Which settings travel with backups,** and which stay on this phone?
9. **Photos:** to plan for now, or later?
10. **Several devices:** ever, or never?

## 10. Decisions

None yet.

## 11. Order of work

1. **Agree what exists and how it connects** (§3, §4, §9): this discussion.
2. **Agree the shape** (§6, §7): stores, ids, codecs, the surface registry.
3. **Build the data layer anew** behind the same services, with nothing to migrate.
4. **Move each part onto it:** things, plans, money, people and places, the journal, rhythm, the sky; the + bar making links as it reads.
5. **Show the web:** a place's page, a person's page, what a note mentions.

Then PLACES.md's world file (the hero's stage 6), on the new shape.

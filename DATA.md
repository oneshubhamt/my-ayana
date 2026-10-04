# Ayana — Data

How Ayana's data should be shaped: what exists in a traveller's world, how it all connects, and how that is kept on the phone. **A design in progress** (4 October 2026): nothing here is built yet. What is decided is in §10; what is still open, in §9. How data is kept today is in [ARCHITECTURE.md](ARCHITECTURE.md) §5–6 and pictured in the *Ayana's data map* page.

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

The kinds of thing in a traveller's world that have an identity of their own (decided, §10):

| Kind | What it is | Belongs to | Today |
|---|---|---|---|
| **Journey** | A trip: name, dates, time zone, kind; its landscape if chosen | nothing | `trips`, part of `tripWhereabouts` |
| **Place** | Anywhere: a town, a temple, a café, a homestay, a station. A name; when known, a position and its entry in the atlas (PLACES.md). Shared by every journey: Mango Tree is one place, however often you go | nothing | `places`, and five free-text fields |
| **Person** | Someone known: name and ways to reach them | nothing | `people` |
| **Thing** | Something of yours: name, group, essential. A bag is a thing too (below) | nothing | `items` |
| **Carried** | A thing on a journey: its state (need → packed → with me → home), how many | its journey | `tripItems` |
| **Plan** | Something at a time, a day or several days: dinner, a train, a stay | its journey | `itineraryEvents` |
| **Task** | Something to do: a to-do, something before leaving, or an intention | its journey | `workItems` |
| **Habit** | A rhythm kept on a journey | its journey | `habits` |
| **Day kept** | A day a habit was kept | its habit | `habitCheckIns` |
| **Money** | One sum, going **out** (spending, paying) or **in** (received, a refund), and **planned** (to pay or to receive, perhaps by a date) or **done** (on a day). Paying a planned sum makes it done: the same record, its state changed. Amounts are always positive; direction and state say what it is. Money in is the rarer case and stays quiet in the app | its journey | `expenses`, `payables` |
| **Category** | A kind of spending: stay, food, travel | nothing | `expenseCategories` |
| **Document** | A passport, a ticket, a booking: its number, when it expires | its journey, or nothing when reusable | `documents` |
| **Moment** | Something that happened: you went somewhere, you met someone, or both. Each is optional: a temple visited alone is a moment *at* a place; meeting Ravi is a moment *with* him; "met Ravi at the temple" is one moment with both. Its words come from what it has | its journey | `encounters`, `placeVisits` |
| **Note** | The journal: a note, a decision, a reflection, the final reflection. A note with no journey is in the **inbox** | its journey, or nothing | `journalEntries`, `inboxItems` |
| **File** | A photo, a scan, a PDF: its bytes in OPFS, this record describing them (name, type, size, checksum) | nothing | (new) |
| **Position** | Where the phone was, when: the latest one now, the trail later | its journey | part of `tripWhereabouts` |

**A bag is a thing.** Your cabin bag is in your library like your charger. On a journey, a carried thing can be *in* a carried bag, and the bag itself is carried, packed and brought home like anything else. Nothing marks a thing as a bag: it is one because things are in it, so a pouch or a box works the same way.

**The inbox** is where anything goes when it has no home yet. Today it holds lines typed with no journey in view, each sent somewhere by a tap. As notes with no journey, it can later take photos and files too, and the + bar's reader can suggest what each one is (a plan, a thing, a sum) for you to accept or change, so sorting it is a tap. That classifier is later work (LATER.md).

Some things are **not** kinds, because they are worked out: a day (a date), a journey's phase, status, readiness, totals, who is expected, the sky.

## 4. How it connects

### Two sorts of relationship

- **Belongs to** (the third column above): a record that exists only inside something else. A journey's plans, tasks, sums, moments, notes, carried things and habits belong to it; a day kept belongs to its habit. Deleting the owner deletes what belongs to it, and asks first. This is how a journey's records are found together, in one read.
- **Links:** every other relationship. A plan *at* a place *with* a person; a sum *for* a plan; a note that *mentions* anything. Links are many-to-many and **always optional**. Each is its own small record (from, role, to), readable from either end, so "everything at the Vittala temple" or "every plan with Meera" is one lookup.

### Missing, and deleted

- **Missing information is normal.** Any link may be absent: a plan with no place, a sum with no category, a moment with nobody in it, a person with no place. Every record is whole without its links, and every screen draws it so; when a link is there, it is shown.
- **Deleting one end deletes only the link, never the other record.** Delete Meera, and the dinner plan stays; it no longer says *with Meera*. Delete the dinner plan, and Meera stays, with her other plans and moments. "No dangling links" means only this: no link is left pointing at a record that is gone, a broken arrow. It never means a record needs its links.
- **Deleting something used elsewhere says so first:** "Meera is in 3 plans and 2 moments. They stay, without her."
- **Two links are part of what a record is,** and only these: a carried thing is always *about* its thing (it is that thing, on this journey), and a day kept belongs to its habit. A thing removed from your library leaves the journeys it was on, after asking.

### The roles

A short, fixed vocabulary, so a link always says what it means:

| Role | From → to | Example |
|---|---|---|
| **at** | a plan, task, sum, moment, carried thing or habit → a place | dinner *at* Mango Tree; spent *at* the market; kept *at* the hotel; yoga *at* the beach |
| **with** | a plan, task, sum, moment or habit → a person | dinner *with* Meera; met Lakshmi; paid *with* Ravi; call the bank *with* Ravi |
| **about** | a plan, task, sum or carried thing → a thing | buy sunscreen; a scarf bought; the carried charger is *about* the charger |
| **for** | a task, sum or document → a plan or a task | book a table *for* dinner; the bill *for* dinner; the ticket *for* the train |
| **from** | a moment → the plan it came from | met Meera *from* the dinner plan |
| **in** | a sum → a category; a carried thing → a carried bag; a place → a larger place | taxi *in* travel; the charger *in* the cabin bag; the temple *in* Hampi |
| **to** | a journey → a place | Hampi & Badami *to* Hampi and *to* Badami |
| **whose** | a document → a person | Meera's passport |
| **mentions** | a note → anything | "the boulders glow at dusk" *mentions* Hampi |
| **shows** | a file → anything | a photo *shows* the temple, Meera, the dinner |

### Who can point at what

| From ↓ · to → | Place | Person | Thing | Plan | Task | Category | Carried | Anything |
|---|---|---|---|---|---|---|---|---|
| **Journey** | to | | | | | | | |
| **Plan** | at | with | about | | | | | |
| **Task** | at | with | about | for | for | | | |
| **Money** | at | with | about | for | for | in | | |
| **Moment** | at | with | | from | | | | |
| **Carried** | at | | about | | | | in (a bag) | |
| **Habit** | at | with | | | | | | |
| **Document** | | whose | | for | | | | |
| **Place** | in | | | | | | | |
| **Note** | | | | | | | | mentions |
| **File** | | | | | | | | shows |

A new cell later is a line in the vocabulary's rules, not a new store.

### The rules

1. **A link is never required,** except the two that are part of what a record is (above).
2. **Deleting a record deletes its links and what belongs to it, never what it links to,** in one transaction.
3. **One way to write each thing.** There are no free-text places, people or things inside records. When you type "dinner at Mango Tree", the + bar finds Mango Tree among your places (by spelling, sound and meaning, as it finds things today) or makes it, and links it.
4. **Links are made where words are read:** the + bar, the forms and the journal make them from what you write, and you can add, change or remove one by hand.
5. **A link carries nothing but its role.** Anything that needs more (an amount, a state) belongs on a record.

### The shape is a category

The kinds (§3) and the roles (§4) form a **typed schema**: each kind is an object, each role a typed arrow (*with*: Plan → Person, *at*: Moment → Place), and the data is an assignment of records and links to them. In category theory this is exactly a database schema as a category, with the data as a functor from it to sets (Spivak's categorical databases and ologs). The experimental reader Ω (`claude/experimental-parser`, PARSER.md Part 5.2) models meaning the same way: semantic sorts with typed compositions such as Plan ⊗ Person → Plan.

So the reader and the data share one vocabulary: **the schema of kinds and roles is written once, and both use it.** A reading the reader composes ("dinner with Ravi at Mango Tree") is a small diagram of a record and its links; saving it writes that diagram. Whatever mathematics the reader grows into (sheaves gluing local meanings, operads composing several inputs, tensors carrying multi-way relations), what it produces lands as records and typed links, which this shape holds without change. The mathematics must still earn its place by measurement, as PARSER.md requires of every candidate.

### Ready for the reader's mathematics

The experimental reader Ω is built much later, once the app is mature; the data is shaped now so that it can arrive without reshaping anything. What it needs from the data:

- **Observations, not only conclusions** (PARSER.md: *reuse observations, not conclusions*). Every reading the + bar makes is kept as an **observation**: the line as typed, when, the engine and its version, the reading chosen, the runner-up and how sure it was (entropy, margin), and what you did with it (kept, changed the kind, picked the other reading, undid it). Corrections become one case of this. Learning, calibration (conformal sets), Bayesian updating and every blind comparison between engines need exactly this record of what was read and what was meant; it cannot be rebuilt afterwards.
- **Where each record and link came from:** made by you, suggested by the reader, or brought in from another device. A link the reader suggests can be shown as a suggestion and confirmed with a tap.
- **A record of changes:** each change to a record or link (what, when, by whom: you, the reader, sync) appended, compacted over time. It serves the reader's learning (how you correct things), sync (combining checkpoints), undo, and any later study of how a journey unfolds over time.
- **The schema as data** (*The shape is a category*): kinds, roles, which kinds each role joins, and each kind's facets, versioned, in one module both the data layer and the reader import. A later change of schema is then a map between schemas (in categorical terms, a functor: Spivak's data migrations), not hand-written conversion.
- **Everything learned is derived:** vectors, embeddings, graph spectra, per-person statistics live in memory or a rebuildable cache, never as your data, and each names what it is rebuilt from (Study Director's lesson).

These add one store to §6: **`events`**, append-only, holding observations and changes (corrections included). The design stays a graph in `records` and `links`, with `settings` and `events` beside it.

### Mathematics proposed for Ω

Additions to PARSER.md's Part 5.2 (on `claude/experimental-parser`), each with its job and what it reads from the data. Like every candidate there, each must earn its place by measurement.

| Mathematics | Job in Ayana | Reads |
|---|---|---|
| **DisCoCat / DisCoCirc** (Coecke and others: categorical compositional distributional semantics) | The established meeting point of Ω's category theory and tensors: grammar as a category, meanings as tensors, composition as tensor contraction along the grammar's diagram. The natural backbone for Ω6, rather than inventing one | observations; the schema |
| **String diagrams** | The working notation for Ω's typed compositions: a reading drawn as a diagram, which is also its explanation (*explainability is a proof object*) | the schema |
| **Lenses and optics** | Two-way maps between a line and its records: editing the plan's time rewrites what the line meant; a correction updates both. The categorical account of "the screen and the data agree" | records; changes |
| **Polynomial functors** (Spivak and Niu) | The + bar as an interactive system: what it shows, what you answer, how a question narrows to a decision. A principled model of asking ("Plan?") | observations |
| **Markov categories** (Fritz) | Probability that composes along the same diagrams as meaning: Ω7's Bayesian inference stated categorically, so uncertainty travels through a composed reading | observations |
| **Cellular sheaves and sheaf Laplacians** (Hansen and Ghrist) | Sheaves over the record graph, not only over a line: checking that what records say agrees across links (a plan at one place, a moment from it at another), and spreading context along links | records; links |
| **E-graphs and equality saturation** | Holding every equivalent reading of a line compactly, and choosing among them by cost: a practical step before homotopy type theory for "these parses mean the same" | the schema |
| **Hypergraphs and simplicial complexes** | A moment with three people at a place is one relation among five, not ten pairs. Topological learning on such higher-order relations (the record is the hyperedge; its links are its members) | records; links |
| **Box and hyperbolic embeddings** | Containment and hierarchy as geometry: a temple inside Hampi inside Karnataka, a charger in a bag, a thing's group | links (*in*) |
| **Gromov–Wasserstein transport** | Matching the shape of what a line says (who, where, what, when) to the shape of your records, not only word to word | records; links |
| **Hawkes processes and Gaussian processes on time** | Your rhythms: when you tend to spend, plan, write; which habits hold. Gentle predictions ("dinner around 8?") and better guesses of the day and time a line means | changes; records |
| **Conformal risk control** | Asking only when needed, with a guaranteed bound on how often a silent guess is wrong | observations |
| **Minimum description length** | Learning new phrasings from your corrections only when they truly compress what you write, so one-off lines teach nothing | observations |
| **Formal concept analysis** | Discovering groups of things (and of places, of plans) from what they share, as a lattice of concepts: groups for packing, kinds of places | records; links |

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

**Four stores in one database,** instead of twenty-two:

| Store | Holds | Key | Indexes |
|---|---|---|---|
| **`records`** | Every record of every kind | `id` | by owner (`[owner, kind]`): a journey's records in one read; by kind; by kind and day, for what needs a date order |
| **`links`** | Every link | `[from, role, to]`: one link of a role between two records, never two | by target (`[to, role]`): what points here |
| **`events`** | Observations of the reader and changes to records and links, appended (§4, *Ready for the reader's mathematics*) | `id` (time-ordered) | by subject (`[subject]`); by type |
| **`settings`** | The few settings that travel with you (theme, sky look, moon names, default currency, the shortcut, the reader, grouping, learning) | `key` | none |

- **Ids** are UUID version 7: unique on any device, sortable by when they were made. A record that must be unique by meaning gets an id made from it (a day kept is `habitId/2026-09-30`), so a duplicate cannot be written.
- **Every record** carries `id`, `kind`, its `owner` when it belongs to something, `createdAt`, `updatedAt`, and its kind's fields. Each kind has a versioned schema and a codec that checks it on every read and write (Study Director's lesson).
- **A journey opens in one read:** its records by owner, then the links touching them, then the library records they point at. The read model and everything shown are worked out from that, as today.
- **Deleting** a record deletes what belongs to it and every link touching any of them, in one transaction.
- **Search** (the + bar's index) and the read models stay in memory, rebuilt from the stores.
- **Corrections** are observations in `events`, not records of their own.
- **Every record and link** carries when it last changed and who made it (you, the reader, another device), and a deletion is remembered (which record, when) for combining checkpoints from several devices later (§8).

## 7. Every place data lives

One registry, checked by a test (Study Director's lesson), naming every surface and its authority:

| Surface | Authority | Holds |
|---|---|---|
| IndexedDB `ayana`: `records`, `links`, `settings`, `events` | **Your data** | Everything you write, the settings that travel, and what the reader observed and what changed |
| IndexedDB `ayana-checkpoints` | **Recovery** | Up to 12 whole copies, at idle moments |
| localStorage | **This phone only** | Tips seen, location asked and on, and a copy of the theme for the first paint (a mirror of `settings`) |
| sessionStorage | **This tab only** | Where the next screen opens |
| Memory | **Worked out** | Read models, the sky, search, the hero's pictures |
| Files with the app; later the world file (Cache Storage or OPFS) | **The same for everyone** | `app.js`, word meanings, fonts; land facts and the world's places |
| OPFS (later) | **Your data, as bytes** | Photos and scans, described by records |
| Backup file | **A copy you keep** | `records`, `links`, `settings`, `events` |

## 8. What it leaves room for

- **Several devices** (decided, §10), as Study Director does it: each device saves checkpoints of the whole data set, and another device brings one in and combines it with its own. For that, from the start: ids made on any device never collide; every record and link knows when it last changed; a deletion is remembered (which record, when) so combining knows *deleted there* from *never seen here*. Fewer checkpoints than Study Director's fifteen may do; how many is decided when sync is built.
- **Photos, scans and PDFs** (decided, §10): bytes in OPFS, a file record describing each, written only once read back and checked; linked to anything with *shows*, or a document's own file.
- **The trail and geotags (PLACES.md §7–8):** positions belong to their journey; a geotag is an *at* link to a place made from a position.
- **The world's places (PLACES.md §4):** a place can hold the id of its entry in the world file, so the Hampi you went to is also Hampi on the map. The world file's list is called **the atlas**, so *places* keeps meaning the places you have been.
- **The inbox, sorted for you:** the reader suggests a kind for each line, photo or file; you accept or change it.
- **New kinds and new roles** are a new schema and a line in the vocabulary, with no new store.
- **A place's page, a person's page, a thing's history** are each one lookup in `links`.
- **SQLite on OPFS,** much later, once the IndexedDB shape has matured, if a need appears (full-text search over years of journals). Not before.

## 9. Open questions

1. **The roles and the table (§4):** anything missing, or anything that should not be allowed?
2. **One kind for everything you mean to do?** Today there are five: to-do, before leaving, intention (goal), plan, habit. Each is something you intend; they differ only in facets:

   | Today | What it is, as facets of one *intent* |
   |---|---|
   | To-do | no time; done or not |
   | Before leaving | due before the journey starts |
   | Plan | at a time, a day or several days; often a place, people, a reminder |
   | Intention (goal) | an end state rather than an action; reached or not |
   | Habit | repeats (daily, weekly, flexible); its days kept |

   Proposed: **one kind, the intent,** with these facets, all optional; the app's words (plan, to-do, intention, habit) and its views (Days, To-do, Rhythm) are drawn from the facets. Giving a to-do a time puts it on the calendar; making it repeat makes it a habit; nothing is converted. Simpler for you (one way to write what you mean to do) and for the reader, whose hardest choice today is between plan and to-do. Packing stays apart: a carried thing is a thing's state on a journey, not an action. To decide.

## 10. Decisions

Agreed on 4 October 2026, or defaults taken where the answer was left to judgement (marked *default*):

- **From Study Director, taken:** one registry of every storage surface, checked by a test; a versioned schema and codec per kind of record; preferences in the database, travelling with backups, with a disposable copy in localStorage only for the first paint, and device-only choices (tips seen, location asked and on) staying in localStorage, as Study Director does; file bytes in OPFS with their description in IndexedDB. Its mistakes (§2) are avoided.
- **A graph, kept in IndexedDB,** in `records` and `links`, with `settings` and an append-only `events` store beside them (§6). One `records` store for every kind is deliberate: a journey opens in one read, and a link can point at any record. IndexedDB does not check links itself; the one write path does (§4's rules), so nothing can be written around it.
- **Links are optional,** and deleting a record never deletes what it links to (§4).
- **One way to write each thing:** no free-text places, people or things in any record.
- **Intentions** are a kind of task (until question 2 in §9 is decided).
- **Money** has a direction (out or in) and a state (planned or done): spending, paying, receiving, refunds and money owed either way, in one kind. Money in stays a small part of the app.
- **The schema of kinds and roles is written once,** shared by the data and the reader (§4, *The shape is a category*).
- **Moment** is one kind for what happened: at a place, with people, both, or (as a note of something done) neither.
- **The inbox** is notes with no journey; a classifier for it comes later.
- **Places are shared** across journeys, and a place can be *in* a larger place (*default*).
- **A bag is a thing;** carried things can be *in* a carried bag.
- **Photos, scans and PDFs** are planned for now, built later (LATER.md).
- **Ayana will sync between devices,** by checkpoints as Study Director does; ids, change times and remembered deletions are in the shape from the start, the sync itself later.
- **Ids** are UUID version 7 (*default*).
- **SQLite on OPFS** is a much later question, after the IndexedDB shape has matured.

## 11. Order of work

1. **Agree what exists and how it connects** (§3, §4, §9).
2. **Agree the shape** (§6, §7): stores, ids, codecs, the surface registry.
3. **Build the data layer anew** behind the same services, with nothing to migrate.
4. **Move each part onto it:** things, plans, money, people and places, moments, the journal, rhythm, the sky; the + bar making links as it reads.
5. **Show the web:** a place's page, a person's page, what a note mentions.

Then PLACES.md's world file (the hero's stage 6), on the new shape.

# Ayana — Data log

Why Ayana's data layer is as it is, and what each phase of the data programme changed. [DATA.md](DATA.md) says *what* is built; this page says *why*, briefly: the mathematics behind it, the engine chosen, what Study Director taught, the alternatives turned down, how the design was reached, and the notes the code alone won't explain. Each phase adds a few lines, never a diary.

## Contents

1. [The mathematics, in brief](#1-the-mathematics-in-brief)
2. [Why IndexedDB, not a graph database](#2-why-indexeddb-not-a-graph-database)
3. [What Study Director taught](#3-what-study-director-taught)
4. [Decisions, and what was turned down](#4-decisions-and-what-was-turned-down)
5. [How the design was reached](#5-how-the-design-was-reached)
6. [Implementation notes](#6-implementation-notes)
7. [Phases](#7-phases)

## 1. The mathematics, in brief

**Reasoned from the app up.** The shape is chosen for what the app asks of its data (DATA.md §1), and the mathematics for what those uses need. The mathematics the app uses most (time, money, state, identity, combining devices) is ordinary and well proven, and belongs to the data layer; the reader's more ambitious mathematics is graded in OMEGA-2.md by what it would do for these same uses.

**The schema is a category with attributes.** Kinds are objects, roles are arrows, values are attributes into a few value types; the data is an instance of that schema (Spivak's categorical databases and ologs; an *attributed C-set*). *Why:* it is the smallest structure that holds what the app does (short questions over a few thousand records, a journey in one read, many-to-many relations, relations of three or more parts held as records), and it is the structure the reader composes meanings in (Ω's sorts and typed compositions such as Plan ⊗ Person → Plan), so one schema serves both. A reading is a small diagram of a record, its values and its links; saving it writes that diagram. Whatever mathematics the reader grows into, its results land as records, values, links and actions. A later change of schema is a map between schemas (a functor), not hand-written conversion.

**Links, values and actions are different things.** Ω0's first signature mixed them (`plan.withPerson`, `plan.onDate`, `action.movePlan`): a link is an arrow between records, a value an attribute of one record, an action an edit from one state of the data to the next. The schema keeps them apart (DATA.md §5).

**A role allowed once is a function; a role allowed many times is a relation.** *At most one* (a sum *in* one category) is a partial function from records to records; *any* (dinner *with* several people) is a relation. They are stored differently: a function as one slot keyed `[from, role]`, a relation as rows keyed `[from, role, to]`. *Why:* a set union cannot keep a function a function (two devices could each fill the slot), but a slot with "latest wins" can.

**Belongs-to is a forest.** Every record has at most one owner, and ownership never loops, so the owners form a forest; deleting a node deletes its subtree, after asking. Links are separate and never cascade. *Why:* deletion has one meaning, and a journey's records are one subtree, read together.

**Merging is a quotient.** Merging two Ravis declares two nodes the same: every arrow into either now arrives at one. The merged-away record is remembered with the id it went into, so arrows made elsewhere follow it.

**Combining devices is a join, then a fixed repair.** Each record, setting and slot is a register (the latest stamp wins); each many-role link is an element of a set (added or removed by its latest stamp). These merge as a join-semilattice: commutative, associative, idempotent. Some rules the join alone can break (a link to a deleted record; an owner deleted elsewhere; a loop made by two *in* links), so a repair follows: drop the dangling link, move the orphan to the inbox, break the loop at the older link, follow merges. The repair reads only the joined state, so combining stays order-free and idempotent. A real conflict (both devices changed what the same record says) is kept as two versions for a quiet choice. *Stamps* are hybrid logical clocks (physical time, a counter, the device), which order events across devices even when their clocks disagree (Kulkarni and others, 2014).

**Sums form a group per currency.** Amounts are whole numbers of a currency's smallest unit, so adding is exact; the sums of one currency form a group (they add, subtract, cancel). Several currencies form a direct sum, one coordinate per currency, so totals are per currency. Conversion needs a rate, and offline a rate is data you give, never something worked out.

**Time: kept as meant, computed in UTC.** A clock time keeps its local time and zone (what you meant: dinner at 8 in Kyoto); all arithmetic (order, overlap, length) is on the UTC instant it stands for. The model is Temporal's: plain date, zoned date-time, instant, duration, with its rule for times skipped or repeated at daylight-saving changes. Intervals relate as in Allen's interval algebra (before, meets, overlaps, during…).

**A repeat rule generates a set of dates.** A schedule is a subset of RFC 5545's `RRULE`: a function from a rule and a window to the dates something is due, its except dates removed and also-on dates added. A quota is a count over a span. What is due, kept and missed are worked out from the rule and the moments; nothing about them is stored.

**State is a small finite machine,** declared per kind and checked by the codec: carried things, intents, money (DATA.md §4.2).

**Intent and moment are duals.** An intent is what you mean to do; a moment is what happened; *from* joins a moment to the intent it fulfilled. A ticked plan gives a meeting, a kept habit gives a moment, a follow-up comes from a meeting. One relation covers what a separate *kept* kind would have done.

**Identity by meaning.** A record unique by what it is (a trail's day, a setting, one date of a repeating intent) gets a name-based UUID (version 5) made from that meaning; every other record a UUID version 7 (random, ordered by time). Two devices making "the same" record make the same id, and the join meets it once.

**Lenses: a line and its record, both ways.** A reading maps a line to a record and its links; editing the record should rewrite what the line meant, and a correction should update both. Lenses (get and put, with their laws) are the account of that; they need to know which words gave which value, so observations keep those spans.

**The trail is a set of points.** Points are facts (a time and a position), never edited, so two devices' trails combine by union. They are kept in one record per journey per day, packed (about 16 bytes a point; a record per point would cost about ten times as much), the day being the points' UTC date; the latest position and the stays are worked out.

**The web is a typed graph,** links indexed from both ends, so every question the app asks is one or two indexed lookups.

## 2. Why IndexedDB, not a graph database

The data is a graph, so a graph database was the right question. The answer: **a graph model, kept in an ordinary database.**

- **The size is small.** A heavy traveller has thousands of records over years, tens of thousands at most, and every question is one or two steps ("plans with Meera", "everything in Hampi"). A link store indexed both ways answers each in a millisecond or two; a graph in memory walks in microseconds.
- **Neo4j** runs as a server (Java) and cannot run inside a phone's browser, offline.
- **Kùzu and its fork LadybugDB** are open (MIT) and could be used or changed; LadybugDB is alive (`@ladybugdb/wasm-core` 0.21.2, 1 October 2026); Kùzu was archived when Apple bought its company in October 2025. As the store of record LadybugDB does not fit: its browser build is 14.7 MB of WebAssembly (3.6 MB compressed) in a 24 MB worker script, against all of Ayana's 1 MB; it keeps files in memory and copies them to IndexedDB only when asked (`syncfs`), whole files at a time, so a write is not safe when it returns; it is built for analytics over large graphs; and a fork is a C++ project to maintain. It could serve later as an optional engine for exploring connections, fed from the store: the design is already a property graph and maps onto its node and relationship tables.
- **Other WebAssembly graph stores** (RDF triple stores, Datalog engines) keep data in memory and are research tools.
- **What makes data robust is elsewhere:** checked records, all-or-nothing writes, links that cannot dangle, backups. A graph engine helps with none of it.
- **SQLite in WebAssembly on OPFS** (`opfs-sahpool`, in a worker) is mature, with SQL, recursive queries and full-text search, but about a megabyte to load before the first screen, a worker hop per read, and one tab at a time. It is the step if Ayana ever needs real SQL or full-text search over years of journals, after the IndexedDB shape has matured.
- **Postgres in WebAssembly (PGlite)** is several megabytes, too heavy for an app that must open in under a second.

## 3. What Study Director taught

Study Director (its `main` branch, data layer) keeps six IndexedDB stores (`dailyRecords` by date, `dailySummaries`, `areaNotes`, `activeSessions`, `appMeta`, `assets`), each record a large document (a whole day, its tasks inside), attachment bytes in OPFS, and a little in localStorage and sessionStorage. Read from its code on 4 October 2026. The owner has full permission to copy any of it; each copy is noted under §6.

**Taken:**
- **One registry of every storage surface** (`contracts/data-architecture.mjs`): canonical, derived (with what it is rebuilt from), recovery, device-local, migration, external; a test fails if anything is used unlisted.
- **A versioned schema and codec per kind** (`DailyRecord.v16`), checking every record when read or imported, not only at restore.
- **Preferences in three tiers:** portable preferences as one typed, versioned record (`PortablePreferences.v2`) in IndexedDB, carried by backups; startup mirrors (theme, presentation, font size) in localStorage, disposable, repaired once the record is read, a contract test failing if a mirror is treated as real; device-only choices in localStorage. Ayana refines it: one entry per setting, each with its own stamp, so two devices changing different settings both keep their change.
- **Files:** bytes in OPFS under opaque names, their description in IndexedDB (type, size, name, SHA-256), the type read from the first bytes; images (PNG, JPEG, GIF, WebP, AVIF) and PDF; an image kept unless beyond 4,096 px a side or 12 megapixels, then scaled in a worker; up to 12 MiB an image. It refuses attachments when opened directly as a file, because browsers refuse OPFS there; checked for Ayana in Chromium on 4 October 2026: opened as a file, IndexedDB works and OPFS is refused; on `localhost`, both work.
- **Every durable name defined once.**
- **Locks** across tabs, and later **backups** (chunked, compressed, optionally encrypted, with files) and checkpoints.

**Not repeated:**
- **References hidden inside text:** an attachment is found by scanning every note for its id; no list of what points at what.
- **Names as identities:** an area is a string on each task, so it cannot be renamed and two spellings are two areas.
- **A grab-bag store:** `appMeta` holds 27 families, some of them real user data, beside operational state.
- **Machinery for problems Ayana does not have:** leases, scrubs, journals and reconciliation for incremental backups by several devices.
- **Documents too large to query across:** "every task in this area" means reading every day, so a derived store of summaries was added.

## 4. Decisions, and what was turned down

| Decision | Turned down, and why |
|---|---|
| A typed graph in IndexedDB, four stores | A graph database engine, SQLite or Postgres (§2) |
| One `records` store for every kind | A store per kind: tidier indexes, but a journey would need many reads and a link could not point at any record simply |
| A role allowed once keyed by slot | One key for all links: combining devices could leave two targets where one is allowed |
| Join and repair, a quiet *two versions* for real conflicts | Asking at every conflict (tiresome); last-writer-wins alone (loses a version silently) |
| Sync as a checkpoint handoff, one device active | Continuous sync with several devices writing: machinery Ayana does not need, and conflicts far more often |
| Web Locks around each write action | One tab owning the database and others read-only: a regression for anyone with two tabs open |
| One intent kind with facets | Plans, to-dos, intentions and habits apart: the same thing in four shapes, converted back and forth, and the reader's hardest choice (plan or to-do) |
| One money kind with direction and state | Spending and money to pay apart, linked when paid: two records for one sum |
| One moment kind (place and people optional) | Meetings and visits apart: "met Ravi at the temple" split in two |
| Kept times as moments *from* their intent | A *kept* kind of its own: one more kind, and a kept time could not have a place, people or words |
| Budget its own small kind | Folded into money: every total and "still to pay" would have to step around it |
| The inbox as a mark on any record | The inbox as notes with no journey: it could hold only lines, and an intent with no journey would look unsorted |
| Groups as records | A group as a name on each thing: renaming rewrites every thing, two spellings make two groups (§3, names as identities) |
| Rates as data you give | Rates "worked out": impossible offline with no service to ask |
| Time kept as meant, computed in UTC | Everything in UTC: loses what you meant ("8 pm in Kyoto"); everything local: arithmetic across zones breaks |
| Where a note was written as positions, not a link | A note *at* one place: a long journal is written in many places |
| Files only when Ayana is served | IndexedDB Blobs when opened as a file: the owner prefers OPFS, files are new (no regression), and Study Director does the same |
| The atlas in OPFS, read from the app's files when opened as a file | Only the app's files: loaded whole into memory each time; only OPFS: the hero's land would regress when opened as a file |
| Trail in day records | A record per point: about ten times the size |
| Backups kept working through the rebuild (a plain copy of the stores) | Switching them off, as the owner allowed: not needed, and it would weaken the red line |

## 5. How the design was reached

All on 4 October 2026, in conversation with the owner:

1. **A first draft** from the app as it was (schema 17) and from Study Director: a typed graph in IndexedDB, `records`, `links` and `settings`; links always optional; one way to write each thing.
2. **Merges agreed:** one money kind, one moment kind, the inbox as notes not yet given a journey; places shared, a bag a thing, photos planned, sync by checkpoints.
3. **The intent fold** and repeat rules of any frequency; money in as well as out; a fourth store, `events`, for the reader's observations; OMEGA-2.md begun.
4. **From the app's real use:** intents and sums outside journeys; the schema with attributes (links, values, actions); how many per role; value types for time and money; identity (other names, merging); observations for calibration; change compaction; hybrid clocks.
5. **The roles reviewed** against every field kept and how people travel: Budget and Group added; who travels with you, *uses*, where a person lives, who has a thing, *about* a thing, a booking *at* a place, follow-ups, refunds; the inbox holding anything; every *where* folded into one shape; the trail; documents kept once; files in OPFS. Checked against the data map's eight findings: all addressed (migration not needed).
6. **The owner's amendments:** the red line of no regression; never a form; preferences in three tiers; a carried thing *with* one person; positions, not a link, for where a note was written; *about* a document; *knows*; side trips; long notes; Important; groups told from bags; the atlas in OPFS; Study Director's file rules; Everyday and side trips on screen.
7. **Checked from first principles and against Ω** (R1–R11): slots for *at most one*; join and repair; checkpoint handoff with one device active; Web Locks; rates as data; time computed in UTC; facets combine; kept times as moments; inbox sorting keeps ids; name-based ids; long notes' sessions joined; observations keep spans; the reader's sorts from the schema. Folded in from LATER.md: reminders and snoozing, plans from a time to a time, cancelled, on arriving, *for* a plan, lists of contacts, *lost*.

## 6. Implementation notes

*(Filled in as each phase is built: the key layouts, the write path's order of checks, how the trail's day records join, and each piece copied from Study Director with what was changed.)*

## 7. Phases

### Phase 0: design (4 October 2026)

- DATA.md checked from first principles and against Ω and OMEGA-2.md; refinements R1–R11 agreed (§5, round 7), and the LATER.md items folded in.
- The order of work set at thirteen phases (DATA.md §10); backups kept working through the rebuild.
- LATER.md consolidated: grouped by area, each item saying only what is left, duplicates merged, what moved into the programme pointed to.
- DATA.md rewritten as a clean specification: each decision stated once where it belongs, defaults in one list (DATA.md §11), the reasoning moved here. OMEGA-2.md trimmed to the reader's side.
- Study Director read for preferences, files and photo sizes; OPFS checked in Chromium.
- OMEGA.md: Ω's programme (PARSER.md Part 5 on `claude/experimental-parser`, commit `8f77cc3`) copied onto this branch, its opening formulas repaired (backslashes lost in the original), with a note that Ω0's sort list is superseded by DATA.md §5; a copy, with the same corrections, kept in old-docs/.

### Phase 1: the regression net (4 October 2026)

- `qa/regression.test.mjs`: DATA.md §12 as a checklist, every row mapped to the tests that prove it (services, read models or the real app; never the storage, so the proofs survive the rebuild). One test keeps the checklist row for row with §12, read from the page itself; another fails if a named test does not exist.
- Gaps found and filled, each written and read back through the services: a long stay and a journey's changes; a to-do's importance, due time and note; habit cadences; a plan's documents, spending, place and notes; a meeting's place, subject, notes and follow-up; a place visit's why and notes; a person's every contact; a sum's place, note and how it was paid; a document's kind, number, link and notes, library or journey; a journal entry's type, day, pin and "important until"; the default currency seeding journeys.
- Two new browser tests: a second tab sees what the first saves without a reload (proved to fail when the cross-tab notice is removed), and Settings says whether the browser keeps the data for good. `qa/support/browser.mjs` gained `tab()`, a second tab sharing storage.
- Measured: `npm run qa` green: 428 unit and integration tests, coverage 90.1% of functions (floor 86%), 83 browser tests, 7 speed budgets. The reader untouched.
- For running the browser tests here, `CHROME_BIN` points at the installed Chromium.


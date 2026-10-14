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

**The schema has a categorical interpretation.** Entity kinds and typed relationships give a useful schema for both storage and the reader. An attributed C-set representation needs relationship objects with source/target functions for many-valued relations, and an explicit representation of optionality: partial functions and arbitrary relations are not automatically total arrows in Set. This interpretation clarifies composition; the executable schema and graph invariants remain the contract. A schema mapping does not itself implement a data transformation or prove preservation of application behaviour. A reading proposes records, values, links and actions against that contract.

**Links, values and actions are different things.** Ω0's first signature mixed them (`plan.withPerson`, `plan.onDate`, `action.movePlan`): a link is an arrow between records, a value an attribute of one record, an action an edit from one state of the data to the next. The schema keeps them apart (DATA.md §5).

**A role allowed once is a function; a role allowed many times is a relation.** *At most one* (a sum *in* one category) is a partial function from records to records; *any* (dinner *with* several people) is a relation. They are stored differently: a function as one slot keyed `[from, role]`, a relation as rows keyed `[from, role, to]`. *Why:* a set union cannot keep a function a function (two devices could each fill the slot), but a slot with "latest wins" can.

**Belongs-to is a forest.** Every record has at most one owner, and ownership never loops, so the owners form a forest; deleting a node deletes its subtree, after asking. Links are separate and never cascade. *Why:* deletion has one meaning, and a journey's records are one subtree, read together.

**Merging is a quotient.** Merging two Ravis declares two nodes the same: every arrow into either now arrives at one. The merged-away record is remembered with the id it went into, so arrows made elsewhere follow it.

**Combining devices joins retained facts, then projects a valid graph.** Register/set joins need to satisfy commutativity, associativity and idempotence; a deterministic destructive repair does not preserve those laws automatically. A cycle suppressed after two saves may cease to exist when a third save supersedes one edge. Keep the information needed to recompute the projection; do not merge repaired views as if they were raw state. Deletions, aliases, conflicts and compaction need explicit causal/retention rules. Hybrid logical clocks supply an ordering compatible with observed causality, not a detector of concurrency. Sync is deferred until these laws pass three-device and interrupted-handoff tests.

**Sums form a group per currency.** Amounts are whole numbers of a currency's smallest unit, so adding is exact; the sums of one currency form a group (they add, subtract, cancel). Several currencies form a direct sum, one coordinate per currency, so totals are per currency. Conversion needs a rate, and offline a rate is data you give, never something worked out.

**Time: calendar meaning and elapsed time are different algebras.** A local date is not an instant. Generate calendar days and recurring local times before resolving their zone; compare instants and measure elapsed durations in UTC. Across daylight-saving transitions a calendar day need not last 24 hours. A nominal recurrence identity survives moving that occurrence. Intervals need explicit endpoint inclusion and DST disambiguation rules.

**A repeat rule generates a set of dates.** A schedule is a subset of RFC 5545's `RRULE`: a function from a rule and a window to the dates something is due, its except dates removed and also-on dates added. A quota is a count over a span. What is due, kept and missed are worked out from the rule and the moments; nothing about them is stored.

**State is a small finite machine,** declared per kind and checked by the codec: carried things, intents, money (DATA.md §4.2).

**Intent and moment are complementary domain concepts.** An intent is what you mean to do; a moment is what happened; *from* joins a moment to the intent it fulfilled. A ticked plan gives a meeting, a kept habit gives a moment, a follow-up comes from a meeting. One relation covers what a separate *kept* kind would have done.

**Identity by meaning.** A record unique by what it is (a trail's day, a setting, one date of a repeating intent) gets a name-based UUID (version 5) made from that meaning; every other record a UUID version 7 (random, ordered by time). Two devices making "the same" record make the same id, and the join meets it once.

**Lenses are a candidate for structured edits.** Arbitrary natural-language parsing is lossy and many-to-one; source spans alone cannot guarantee lens round-trip laws. Preserve an immutable original observation, and either retain enough source/format information or define canonical rendering and the intended equivalence relation. Editing a record creates a new change; it does not rewrite the historical evidence of what the person typed.

**The trail is a set of points.** Points are facts (a time and a position), never edited, so two devices' trails combine by union. They are kept in one record per journey per day, packed (about 16 bytes a point; a record per point would cost about ten times as much), the day being the points' UTC date; the latest position and the stays are worked out.

**The web is a typed graph,** links indexed from both ends, so common questions use bounded indexed traversals. A whole journey is one coherent snapshot operation, not necessarily one IndexedDB request; descendants, referenced library records and cache invalidation must be measured.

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
| Join of retained facts and a visible projection, a quiet *two versions* for real conflicts | Asking at every conflict (tiresome); last-writer-wins alone (loses a version silently) |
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

- Pass 2a adds `src/domain/graph/`: a closed vocabulary of 15 kinds and 12 roles, ownership rules, value codecs, and a pure topology transaction planner. `GraphNode` describes identity/relationships only; it is deliberately not a full persisted record codec.
- Topology snapshots are detached, frozen and sorted. Edits validate the complete resulting topology; replacing a single-valued slot is explicit, stale edge removal cannot remove its replacement, and retyping checks incoming edges too. Deletion follows ownership and the intrinsic Thing → Carried dependency, never ordinary links. A child explicitly rehomed in the same edit survives. Kind-specific payloads, database transactions and undo remain to be integrated.
- Calendar-day arithmetic uses UTC only as a Gregorian day ordinal, not as a claim that a local day is 24 hours. Money parses decimal text into safe integers and accumulates signed currency totals with BigInt before a checked conversion back to JSON-safe integers.
- Currency metadata is pinned to `datasets/currency-codes` commit `7cdc784a3090d253721a1f00cfd5843b46a4dc64` (public-domain dataset derived from SIX tables); current rows with numeric minor units. Browser display defaults are unsuitable: e.g. CLDR can display AFN without decimals although its ISO minor unit is 2. No runtime network or dependency is added. Direct access to SIX returned HTTP 403; the pinned public dataset records the source and preparation method.
- No Study Director code was copied in this pass.
- Pass 2b adds the envelope and ten kind codecs (`records.ts`, `payloads.ts`), reusable recorded-instant/zone and packing-state values, and UUID/clock/causal primitives. See its phase entry below for the exact boundary; decoding is not a persistent write or a merge algorithm.
- Pass 2c adds native Temporal-backed time operations, a bounded schedule/quota core, intent/moment/note codecs and payment clock reminders. Its exact supported subset and remaining work are in DATA.md §4.1 and the phase entry below.
- Pass 2d/3a connects those contracts to IndexedDB: four graph stores, atomic actions and undo, installation clocks, tombstones and change events. Theme and default currency are the first application consumers; backups and checkpoints include a coherent graph snapshot. Other feature services remain on their existing stores until their complete moves.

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


### Pass 2a: graph and value contracts (13 October 2026)

- Created `funny-shannon-2` from `ce232d8a1309e6ddbcd5f6758cab21d1c5893ca1`; the earlier funny-shannon branch is preserved. The owner authorised flexible implementation and accepted the contract corrections without migration/compatibility requirements.
- Revised DATA.md and the Ω notes: retained merge facts versus visible projection; clocks versus causality; calendar versus elapsed time; unknown planned money; moment-based packing transitions; whole-graph retyping/deletion; opt-in committed observations, forgetting and calibration; coherent snapshots and cache dependencies; file-complete recovery and cross-store crash handling. These are contracts for subsequent work, not claims that sync, recurrence, files or Ω have been implemented.
- Built the pure value and topology foundation described in §6. No application persistence or screen was moved in this pass. `app.js` rebuilt byte-for-byte identically to the branch base; no runtime dependency was added.
- Validation on Node v26.11.1: all 24 new graph/value tests passed, including generated inverse/order/idempotence laws; the complete unit/integration suite passed, with the final code rerun by `npm run qa:coverage`. Function coverage is 90.3% overall (floor 86%), and 100% for the topology and value modules. Architecture and regression-checklist checks passed; `git diff --check` passed.
- Browser and performance suites were not rerun: no shipped browser code changed, and this environment's Chromium policy blocks the suites' direct-file URL. That restriction remains an integration gate; it is not recorded as a passing browser run.
- Next pass: persisted record envelopes and kind-specific field codecs, identity and causal metadata, then the storage registry and the first transactional storage slice. Zoned instants, recurrence, state actions, merge/projection, undo and query-specific caching are still outstanding. The topology planner is a reference for graph laws, not a claim of persistent atomicity or production write-performance readiness.

### Pass 2b: persisted record contracts and causal identity (13 October 2026)

- Added canonical UUIDv7 (48-bit timestamp plus secure random bits), RFC UUIDv5 using Web Crypto, and versioned tuple encoding for semantic names. UUID ordering within a millisecond and after wall-clock rollback is deliberately unspecified; hybrid clocks order changes. Name hashing rejects lone Unicode surrogates rather than letting UTF-8 replacement alias different names. Semantic namespaces and concrete trail/occurrence keys remain for their write paths.
- Added pure hybrid-clock send/receive steps, counter rollover and range checks; separately, per-record revision vectors with advance, join and before/after/equal/concurrent comparison. Three-device joins satisfy associativity, commutativity and idempotence within the supported range. A 256-device bound fails explicitly; it never prunes causal facts. Device identity lifecycle, durable clock updates, remote-skew admission, delivery watermarks, retained concurrent payloads and merge projection are still to be built. Joining a vector is not merging records.
- Established an envelope with graph/payload versions, UUID, ownership, creation instant and zone, change stamp, causal revision, creation provenance and inbox flag. Creation provenance remains distinct from the current writer and from learning observations. Codecs reject unknown fields and unsupported versions, validate bounded values, and return detached frozen data. The common object boundary also rejects inherited/class objects, accessors and hidden fields. Integer and position codecs normalize negative zero so decoded records remain stable across JSON round trips.
- Added payloads for journey, place, person, thing, group, carried, money, budget, category and document. Alternate names and multiple contacts are retained; group membership belongs to its link; lost packing state retains the state to restore. Planned money may lack an amount, done money requires a day and amount, and an independent budget requires a span. Journey rates are reduced exact positive ratios of home minor units to foreign minor units; conversion/rounding is not implemented here. Document expiry reminders require an expiry date. Named zones are validated against the host's IANA database and preserved, not resolved into future instants.
- `recordGraph` composes the payload codecs with the existing topology validator, including ownership, required Thing references, relationship cardinality and home-currency consistency when money moves between journeys. Its reference snapshot limits are 100,000 records and 500,000 links, not a measured hot-write performance promise. Link provenance and persistent link/event envelopes remain outstanding.
- Intent, moment, note, file and trail codecs explicitly fail until their contracts are implemented. Planned-money reminders/snoozing, local clock-time resolution and recurrence remain for the temporal pass; file/trail formats need their own bounds and recovery work. No untyped payload escape hatch is provided. No production persistence or UI was switched, no runtime dependency added, and no Study Director code copied.
- Validation on Node v26.11.1: 21 new tests, 45 focused graph/value/record tests passing; the full unit/integration suite passed via `npm test`, then all 473 tests were rerun successfully by the final `npm run qa:coverage` after the last corrections. Overall function coverage is 90.6% (floor 86%); the graph modules have 100% function coverage. UUID reference vectors, Unicode naming, rollback/overflow clocks, three-device causal laws, frozen JSON round trips, malformed envelopes, kind rules and cross-record constraints are covered. Strict compilation, architecture/regression checks and `git diff --check` passed. Generated `app.js` remains byte-identical. Browser/performance suites were not rerun: the shipped bundle did not change, and the previously recorded direct-file Chromium policy restriction remains.
- Next pass: zoned clock times, temporal facets and recurrence contracts, followed by intent/moment/note codecs and state actions. Then the storage registry and first transactional graph slice can consume these boundaries. Files/trails will retain their explicit rejection until their full protocols land.

### Pass 2c: temporal values, recurrence and recorded history (13 October 2026)

- Added `time.ts`: canonical local clock values, native Temporal resolution with explicit compatible disambiguation, independently zoned interval ends, calendar-month overflow policy and calendar-day versus elapsed-minute reminders. Observed instants now support pre-1970 history and explicit year bounds. Recorded instants remain authoritative across ambiguous local-hour projections.
- Added `recurrence.ts`: daily/weekly/monthly schedules, selected weekdays/month dates, intraday times/windows, count/until, exclusions/additions/moves, nominal keys and intent-namespaced UUIDv5 identities. Counted move sources are validated before persistence can accept them. ISO-week/month quotas expose clipped calendar buckets without fabricating due times or treating flexible targets as zero. Expansion is bounded and returns starts by requested civil day, with resolved instants for timed starts; it is not yet a timeline interval or UTC-range query.
- Added `temporal-payloads.ts` and registered three more codecs (thirteen kinds total). Intent facets use one anchor, distinguish done/reached/cancelled, and keep repeated intents open or cancelled. Before-leaving requires its journey. Arrival preserves the ordinary-link deletion rule: a missing target leaves an unresolved intent, rather than an invalid surviving record. Moments retain optional history and nominal information after unlinking. Notes preserve all existing journal facets and coalesce exact day/zone/geotag writing sessions, with generated join-law tests. Geotag coalescing deliberately does not guess physical proximity or named places.
- Money payload version 2 adds an explicit clock deadline and snoozable reminder. Day and clock deadlines are mutually exclusive; completed money cannot retain a pending deadline/reminder. Old money payload versions reject, with no conversion. No production storage or screens were switched and no runtime dependency was added.
- Native Temporal is present in this Node v26.11.1 environment and Chromium 154. Aligned package/lockfile engines, QA build target and CI's Node version with the owner's earlier Node 26 upgrade instruction. Browser feature gating remains for graph UI integration; the shipped app bundle still uses the existing implementation. No Study Director code was copied.
- The implemented recurrence subset and limits are recorded in DATA.md. Quota exception dates, richer RRULE clauses, per-occurrence duration expansion, state-action validation, durable clocks/events, native-capability UI and storage integration are outstanding. File/trail codecs remain explicitly rejected until their formats, bounds and recovery protocols are built.
- Validation on Node v26.11.1: 33 new tests and all 78 focused graph tests passed, covering DST gaps/folds, historical instants, elapsed/calendar reminders, recurrence identity/moves/counts/bounds, old-anchor queries, quotas, temporal record constraints and writing-session join laws. Strict compilation and the full unit/integration suite passed, with the final implementation rerun by `npm run qa:coverage`: 90.8% function coverage (floor 86%), including 100% for recurrence. A focused Chromium 154 smoke test served over localhost passed for native Temporal gap resolution, daily wall-time recurrence and stable Web Crypto occurrence IDs, with no page errors. `git diff --check` passed and generated `app.js` remains byte-identical. The full browser/performance suites were not rerun: the shipped bundle did not change and the previously recorded direct-file Chromium policy restriction remains an integration gate.
- Next pass: the storage registry and a first transactional graph slice with validated state actions and change events. This can begin with journey/library/packing records while richer temporal application behaviour remains separately scoped.

### Pass 2d/3a: transactional persistence, settings and recovery (14 October 2026)

- Added schema 18's `records`, `links`, `settings` and `events` stores, with kind/owner, relationship endpoint and event-time indexes. One registry now names the databases, stores, durable keys, lock/channel, startup mirrors, device/session choices and reserved OPFS directories. A source check rejects unregistered durable names. The existing feature stores remain until their services and screens move together; no old data or backup conversion is provided.
- Added a detached, validated action boundary for record drafts, revision preconditions, deletions, link edits, settings, explicit state transitions and retyping. Callers cannot forge envelope metadata. Relationship changes advance their source record too, so a stale link choice cannot overwrite a later one. Ownership and Thing → Carried deletion cascade; ordinary links are removed without deleting their targets. Incoming relationships and the complete resulting payload/topology are checked together. No-op actions do not append events or advance the durable clock.
- Reads, validation and writes run in one active IndexedDB transaction. Web Locks serialize browser actions; the overlapping readwrite transaction also serializes hosts without Web Locks. Records, link slots, settings, before/after events and the installation's hybrid clock commit together. Failed requests, validation and injected storage faults roll everything back and publish no commit notice. Identity and clock survive reopening, and clock rollback cannot reverse change order.
- Added record/link tombstones and validated undo. Undo checks the current state of every affected subject against the original event, restores identities with fresh revisions, and rejects later edits or newly orphaned dependencies. It allows unrelated records to change. Losing/finding preserves packing state; intents reopen before another closing transition; payment transitions satisfy their destination payload rules. Feature-specific action services, repeated-intent keeping and screen-specific packing transitions remain for the feature moves.
- Theme and default currency now use independently stamped graph settings. Startup repairs the disposable theme mirror, and committed changes reach other tabs. Settings reads are cached per key and invalidated by relevant notices, avoiding extra transactions on unrelated feature writes. The last-export hint is device-local. Default currency remains limited to the intersection supported by ISO two-decimal values and the current money display; graph money records retain their broader exact-currency support.
- Backup format 2 exports all current feature stores and graph stores in one coherent transaction, including tombstones and retained change history. Its settings summary must match the authoritative rows. Restore validates the complete graph, replaces both representations atomically, and installs a fresh device identity with a clock beyond the restored frontier. Installation metadata is not portable. Checkpoints detect graph-only and setting-only changes. File-complete backups remain dependent on the later file protocol.
- The graph engine is a bounded reference implementation: 100,000 record states, 500,000 link states, 20,000 retained events and 1,000 entries per command list. Actions and snapshots currently validate the whole graph and history. These limits are guards, not measured production capacity; indexed feature queries, narrower cache dependencies and event compaction remain explicit work. Remote merge/admission, learning observations, files and trails are not implemented by this pass. No runtime dependency was added and no Study Director code was copied.
- Added real Chromium coverage for persistent graph actions, simultaneous stale writers in two tabs, reloads, authoritative theme recovery and cross-tab preference updates. The QA harness can serve the actual app on localhost with `AYANA_QA_HTTP=1`, allowing browser and performance checks in this environment despite its direct-file navigation policy. Location tests now set their permission precondition explicitly, and the motion test records animation starts so a finished animation cannot disappear before inspection; application location/motion behaviour is unchanged.
- Validation on Node v26.11.1: strict compilation, the full unit/integration suite through `npm run qa:coverage`, and the focused graph/storage suite passed. Function coverage is 91.0% (floor 86%). All 85 browser tests passed in Chromium 154 over localhost. `git diff --check` passed. The direct-file browser path remains unverified here because of the managed browser policy.
- Performance is not fully green on this runner: the unchanged standard budgets passed 4 of 7 tests. Three browser timing checks failed (journey updates, navigation and capture hints). A temporary build of the preceding commit, `67cf4e4`, using the same localhost harness and unchanged budgets passed 3 of 7: it failed the same three browser checks and a reader benchmark. Its first Things navigation took 501 ms versus 404 ms in this pass, and its median hint took 11.5 ms versus 11 ms. A sequential-file run still exceeded timing budgets but confirmed same-frame tap feedback, 4 transactions for a habit, 6 for a plan, 4 for a thing and 3 for a group, within their exact limits. These comparisons do not establish a new persistence regression or a passing performance gate; the timing failures remain recorded for follow-up. No budget was relaxed.
- Next implementation scope: move journey/library/packing services, read models and screens through this common action boundary as a complete feature slice, with measured indexed reads and preserved interaction behaviour. This is separate from later temporal/money feature moves, capture/learning, files, trail and sync work in §10.

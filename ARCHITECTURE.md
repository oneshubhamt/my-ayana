# Ayana — Architecture

How Ayana is built, as it is today. What it does for someone using it is in the [README](README.md); how it is tested is in [qa/README.md](qa/README.md). History lives in Git, not here.

**A new app, with no one's data yet.** Ayana is in development and has no users: there is no stored data anywhere, and no backup file, that must be carried forward. A change to the data's shape needs no migration path, no reading of older backups and no bridge between versions: the schema version moves on and the old shape is gone. This holds until Ayana is first released, when it is to be decided again.

## 1. Model

**Journeys and belongings.** Ayana is organised around journeys (`Trip`) and what travels on them. A permanent `Item` (in *Your things*) goes on a journey as a `TripItem`, which carries that journey's state, quantity and details. These are service views of graph journey, thing and carried records.

**Phase.** A dated journey's phase comes from its dates, in its own time zone: `before`, `away`, `return` (its last day) and `after` (`journeyPhase`). The phase decides which moment belongings open in and which part of the journey leads. Open-date journeys remain unscheduled, open in preparation and have no invented day count.

**Moments.** A `TripItem` has six ordinary states on a line — need, ready, packed, with me, packed for home, home — plus lost, which remembers the prior state for finding it again. The interface speaks in four moments: *Pack*, *Away*, *Return*, *Home* (`THINGS_MODES` in `src/application/journey.ts`). Each moment splits the line at its target: states before it are still to do, the target and after are done, and one tap crosses the split either way (`toggledState`). Things that never left home are set aside, not counted, on the way back. Lost belongings remain outstanding in every phase. The moment follows the calendar unless nothing has left home yet.

**Belongings' details.** Things are shown in groups (the item's category), in the order written: by `position` once the list has been written out as text, then by creation time. A *maybe* is shown but never counted; *to get* clears itself when the thing is packed; `location` is where it is right now, separate from the bag it travels in. The written list round-trips through text: `listText` writes it, `parseList` reads it, and `PackingService.writeList` makes the journey match in one atomic write (or, previewing, only reports what would change).

**The six parts** of a journey, in a fixed order: days, people & places, money, things, rhythm, journal (`CHAPTERS`). At most one leads because it matters now: things before leaving and on the last day, the journal after (`chapterOrder`). Each part's glance comes from one pure selector, `selectGlance`; the last day's open ends from `selectLeaving`.

**The + bar** reads a line locally as one of nine kinds: a thing (or a whole group line of things, or a run of things written without commas), spending (or money still to pay, or the budget), a plan (with a reminder when asked), a to-do (or something to do before leaving), a note, a rhythm (an intention, a habit when it has a cadence, or one of the journey's habits kept), a person (met, or to meet) or a place visited, a new journey, or a document. A line is read by one function: a reader engine turns the words into a single `LineReading` (nothing, a question, an act until its records are known, or something to keep), and `settle` decides between them once the act's records are found; the preview and Enter use that same decision, so the screen never chooses between readings. The engine is the lattice (`latticeEngine`, `src/application/reading/engine.ts`; [PARSER.md](PARSER.md)): what a line says in the app's own words comes first (a kind named first, "note: …"; a jump, "open Goa"; a new journey, a document with its number, a habit kept, a place visited, the budget; a reminder at the end), then every other line is read by a model of the line's possible pieces, a question among its kinds (what it asks, read by `askedIn` from the app's words in it), whose likeliest kind is the guess, the runner-up offered beside it when the two are near (`alternative`), and the bar asks ("Plan?") when it isn't sure. A new kind the line may be (a document's number, a stay over days with no journey in view) is offered, never forced. A phone number or an email beside a name is kept with that person. A slip in the app's own words or the grammar ("bfeore I go") is read as meant when the whole line reads better so (`respell.ts`); a word typed as a word is never read as another, and nothing typed is changed. The lattice also reads the journey's records (an index of their names, matched by spelling, sound and meaning, built in the presentation layer (`capture-bar.ts`) from `ActService.kept` when the bar opens) and word meanings (`meaning.js`, loaded beside `app.js` the first time the bar is used): an act ("packed charger", read by `parseAct`) names the records it means by id, and `ActService` works out each one's before → after and applies it with its undo; none, and the line is read as before. `JourneyService.answer` answers a question from the journey's read model and changes nothing. `CaptureService.save` writes what was understood to the journey in view, or to the inbox when there is none; lines typed into forms, inbox notes and the money sheet are read by the same engine (`readIntent`). The first, rule-based reader (`src/application/rules/`) is kept, isolated, and can still be chosen in Settings; nothing else depends on it. With *Learn from my corrections* on (a portable preference, off unless chosen), a line saved as another kind than the bar's own guess is kept as a `Correction` (`CorrectionService`, its own store, in backups); the bar reads the next line of the same shape (`lineShape`: numbers and days aside) as you kept it, the model's guess offered as the `alternative`, and nothing else changes.

**Plans over time.** A plan is `allDay` when it belongs to a day rather than a time (stored at local midnight, never with a reminder); a plan written without a time is all day. `endDate` (inclusive) spans it over several days: `planDays` lists them, and the timeline shows it on each, from today on, with its place in the span.

**People in plans.** Someone *expected* is derived from an open intent linked to that person, with no meeting on the journey yet. Completion keeps one shared moment and its people/place links atomically; encounter views expose one row per person under that moment's identity. Reopening removes untouched generated moments and retains edited ones. Deleting the intent explicitly chooses whether to keep its recorded moments.

## 2. Domain rules

- Permanent things stay separate from a journey's records of them: Item → TripItem, Person → Encounter, Place → PlaceVisit. Library places, people and your things outlive visits and journeys.
- Ids are identity; names are labels. The + bar finds a person by name, whatever the case, before adding a new one.
- Preparation, tasks, goals and habits are graph intent facets. `workItems`, `habits` and `habitCheckIns` are service projections; repeated keeping uses nominal occurrence identities or bounded quota periods.
- What can be computed is never stored: status, readiness, progress, expected people, what's still open, money summaries, the sky.
- A journey's whereabouts (`TripWhereabouts`) is a read model of its latest trail point and chosen landscape (HERO.md §5, §10), without separate position storage. Only a visible, permitted recorder appends to a live, dated journey under way. Forgetting erases trail coordinates from live data and local recovery copies while preserving the journey's landscape; downloaded backups remain outside the app's control.
- Whatever can be added can be removed without a trace.

## 3. Layers

~~~text
Presentation  →  Application  →  Domain  ←  Data  →  IndexedDB
~~~

Dependencies point inward; the Presentation never touches IndexedDB (both are enforced by `qa/architecture.test.mjs`). `src/bootstrap.ts` is where they meet: `composeServices()` builds the data layer and every service, and `composeAyana()` hands them to the shell. The tests build the app with the same `composeServices()`.

**Domain** (`src/domain/`) — ids, records, store names, and the ports other layers implement (section 11).

**Data** (`src/data/`)

- `schema.ts` — stores, indexes, and the schema version; `database.ts` — `AppDatabase`: opening and reconciling the schema, remembered reads, atomic writes;
- `repositories.ts` — repositories for service collections, with the multi-record writes that must happen together;
- `graph-store.ts`, `graph-reads.ts` — graph actions and undo, coherent indexed journey/adjacency reads, bounded caches with dependency notices, and portable settings;
- `library-model.ts` — explicit graph edits and projected service views; `library-integrity.ts` and `feature-guards.ts` — references checked inside the write transaction;
- `money.ts`, `money-model.ts` — atomic money/budget actions and exact service projections;
- `memories.ts`, `memory-model.ts`, `inbox.ts` — note/moment commands, journal/visit/inbox views and reviewed identity-preserving sorting;
- `observations.ts`, `observations-model.ts` — consent-gated immutable evidence, bounded retention, permanent erasure and explicit-correction projections;
- `records.ts` — persisted record shapes; `integrity.ts` — relationships between records, checked on restore;
- `backup.ts` — the backup envelope, its validation, export and replace-all restore; `connected.ts` — the JSON codec;
- `checkpoints.ts` — the safety net's own small database.

**Application** (`src/application/`)

- the + bar's reader, in layers, each building only on those before it (kept so by `qa/architecture.test.mjs`):
  - `language/` — what is true of English, whatever the line: `text` (tidying), `vocabulary` (the closed classes: grammar, the app's own words, days, months, number words, units, currencies), `forms` (verb forms), `words` (stems, slips named by kind, sound keys), `spelling` (what a word that is no word may have been), `meaning` (word vectors), `spacing` (where glued words part), `time` and `money` (days, times and amounts as written);
  - `things/` — belongings by name: `starter-groups` and `knowledge` (the starter catalogues), `lines` (a written list), `runs` (where one thing ends and the next begins), `grouping` (the group a thing joins; `ThingGrouping`, made once and handed in);
  - `records/` — the records index: your words matched to the journey's records;
  - `lattice/` — the model: `tokens`, `respell` (the line as typed and as it may have been meant, each at the cost of its slips), `lists` (whether a line lists things), `scan` (every way each run of words could be read), `frames`, `costs` and `learned` (the cost table), `rank` (shortest paths and probabilities), `learn` (fitting and calibrating the table);
  - `reading/` — a line read: `intent` (the kinds), `kinds` (each kind built from its words), `explicit` (what a line says in the app's own words), `ask` and `act`, `details` (a kind's details from the reading that won), `engine` (the lattice reader), `reading` (`LineReading`, `settle`), `engines` (the registry);
  - `rules/` — the first reader, isolated: chosen only through the registry of engines (Settings), kept to compare against;
- `journey.ts` — the journey read model: phase, moments, belongings, timeline, expected people, glances, the last day, home's focus;
- `selectors.ts` — the underlying derived values: packing, status, money, travel (habits, reminders), goals and habits, itinerary, people and places;
- `snapshots.ts` — `TripSnapshotLoader`: projects a coherent indexed journey directory into the fields a view needs (`journey`, `travel`, `itinerary`);
- `services/` — one module per feature: `packing` (and Your things), `itinerary`, `money`, `remember` (journal, meetings, places), `work-items`, `trips`, `travel` (habit check-ins), `inbox`, `resources` (people, documents, settings), `journey` (home and journey models, and `CaptureService`), `backup`, `safety-net`; shared contracts in `models.ts`;
- `foundation.ts` — records (`Records.patch` sets fields and removes those given as `undefined`), text, dates and time zones (`Time`: the clock, days, zones and formatting, all on Temporal; nothing in the app uses `Date`), currencies, and `memo`, the one bounded cache; `router.ts` — routes.

**Presentation** (`src/presentation/`) — section 10.

## 4. Reading

~~~text
IndexedDB → repositories → TripSnapshotLoader (a profile) → snapshot → pure selectors → read model → screen
~~~

Journey screens load their indexed ownership/reference closure, shared libraries and default currency in one readonly transaction. Profiles project that coherent directory into the fields each screen needs. Pure functions derive what is shown; these views are never persisted. The data layer remembers bounded queries and invalidates affected record, owner, kind, link-endpoint and setting dependencies. Shared projections are deeply frozen. Notices also invalidate an inactive tab before its next read; one active tab remains the normal use case.

## 5. Persistence

*Implemented on `funny-shannon-2`:* the DATA programme through phase 12 uses schema 24. `GraphRepository` supplies typed records and links, causal revisions, tombstones, atomic change events/undo, indexed reads and selective caches. The library, core journeys, journey currency/overall budgets and all eight portable settings use it. Carried items and trails also use the graph. Plans, tasks, goals and habits are graph intents; kept times and meetings are graph moments. Money, budgets, notes and visits use the graph. The inbox is a record flag; corrections are a view of immutable observation events. All 21 old feature stores are retired. Every date and time goes through Temporal: the browser's own, or, where a browser lacks it, `temporal.js` (built from the pinned `temporal-polyfill` beside `app.js`, loaded by `presentation/temporal-loader.ts` before the app starts). [DATA.md](DATA.md) specifies the destination; [DATA-LOG.md](DATA-LOG.md) records completed passes, validation and remaining boundaries.

- IndexedDB database `ayana`, schema version 24, keeps `records`, `links`, `settings` and `events`, plus local health/export metadata in `appMeta`. Their names and browser preference keys come from `src/domain/storage.ts`, checked by QA. There is no legacy-record conversion.
- `trips`, `items`, `people`, `places`, `documents`, `expenseCategories`, `tripMoneySettings`, `tripItems`, `tripWhereabouts`, `workItems`, `habits`, `habitCheckIns`, `itineraryEvents`, `encounters`, `expenses`, `payables`, `categoryBudgets`, `journalEntries`, `placeVisits`, `inboxItems` and `corrections` are service collection names only; their physical stores are gone. `libraryAction` and `projectLibrary` cross the graph boundary. Rich fields absent from current editors are retained. Group rename changes one stable record; merge retargets membership links; suggestion confirmation advances the link revision; group undo uses the checked event.
- Core journeys are graph owners for documents and budgets. Making a document reusable preserves its identity and leaves its former journey a `uses` link. Library places survive their last visit; the visited-place screen still derives its entries from visits. Categories also survive their last use; deleting one unlinks its sums and budgets, subject to unique budget scopes. One overall budget per journey uses that journey's currency.
- Journeys can have open dates, a chosen landscape, exact rational rates and an ordinary `in` link to a parent journey. Side trips keep independent records; deleting their parent unlinks them. Parent views expose child summaries without combining currencies, and their sky follows the innermost underway journey in the family. Undated journeys have no invented day count or trail recording.
- Carried records reference their shared Thing, retain written order and lost/found state, and link `in` a carried bag, `at` a Place, `with` a Person and `for` graph intents. A named bag creates/reuses a real Thing and carried record in the same transaction; nested bags must share a journey and cannot form cycles. The exact spot stays a value. Plans, tasks and habits are available as `for` targets.
- Intent facets are one record: a calendar time selects Days, a repeat selects Rhythm, and an action/state end determines completion. `IntentRepository` plans saves, state changes, quantities, occurrence keeping and deletion against live state inside the write transaction. Calendar and rhythm views are projections, with no second completion flag or physical store. The reader's familiar kinds map to these facets.
- One-off completion writes the status, one shared moment and its people/place links atomically. Reopening retracts untouched generated history; edited moments retain their `from` link. An encounter view has one entry per participant but all participants share the same moment identity. Meeting and visit views share one coherent cached indexed read, invalidated together when their source changes. Follow-ups are intents `from` that moment. Deletion offers to keep or remove recorded moments.
- Scheduled moments use UUIDv5 from the intent and nominal date/time. A move changes the occurrence's actual date, not its identity; removed sources leave the historical namespace on retained moments. Writes and backups check that identity. Concurrent keeping is idempotent; restoring several removed occurrences composes checked undo into one event. Quotas sum quantities in clipped ISO calendar periods; flexible rhythms have no due count.
- Reminders resolve actual occurrence clocks and calendar-day leads through Temporal. Snoozing applies to the last occurrence whose trigger precedes the snooze; it cannot announce the whole future schedule. Deadlines and timed rhythms share the reminder read model. Arrival becomes due from the first later journey trail observation whose uncertainty circle, plus the target Place's, fits within 250 metres. Unknown coordinates stay unresolved; forgetting the trail removes the derived arrival signal.
- Money and budgets have one graph authority. `MoneyRepository` saves the sum or limit, its named category/place and relationships in one checked action. Paying changes the state of the same identity, clearing deadlines/reminders; capture corrections use checked undo. Plan costs derive from `money for intent` links, including pending sums; deleting a plan unlinks its costs without deleting money. Money snapshots read sums, limits, categories and journey rates together in one indexed transaction.
- Trails use semantic UUIDv5 identities per journey/UTC-day/part, packed at 16 bytes per point before base64, at most 1,024 points per chunk and eight chunks per day. Appends preserve prefixes, reject stale callbacks and validate against the live journey's dates. The hero's whereabouts is the last point plus journey landscape, derived without a second position record. GPS never creates a named place or guesses landscape.
- A visible, permitted recorder holds its own Web Lock, separate from the short write lock. First fresh readings and the existing 250 m / ten-minute / time-zone sampling rule feed the trail; accuracy worse than 1 km is skipped. Hiding, turning location off or leaving releases recording. Trail points are excluded from undo history. Forgetting serializes with local checkpoint capture/restore, scrubs their copies and live facts, and retains a timestamp boundary; downloaded backups cannot be erased.
- Service adapters and full graph commands read, decide, validate and write inside one transaction. Notes preserve their writing sessions and omitted links; a shared moment can appear as a visit and a meeting with several people. The inbox flag is independent of ownership and kind. Sorting retains identity and creation metadata, reviews incompatible links against their live revisions, and commits the new payload, owner, flag, links and eligible learning evidence atomically. Checked undo restores the original record and links. Web Locks serialize actions rather than restricting the number of open tabs; selective notices also keep an inactive tab's future reads fresh.

- `CommandDraft` gives the existing services an isolated graph workspace with no IndexedDB access or broadcasts. Capture and act commands validate there, then `commitDraft` checks traced read values, object presence, collection membership and every written row against the original snapshot and writes one causal change, with checked whole-action Undo. Captured meetings coalesce into one moment with several participants; supported named references become links. Act previews carry revisions of their subjects and reject stale execution.
- Capture creation and changed links have reader provenance. When consent is live, the same transaction appends immutable execution evidence, including the exact displayed reading and changed values/links. Derived values do not acquire fabricated source spans. Delayed evidence cannot survive forgetting or an off/on consent cycle.
- Person/place/thing aliases participate in the records index and exact capture resolution. `IdentityService` previews same-kind merges against the complete graph; singular links and scalar conflicts favor the survivor, contacts/names join, owners and links transfer, and overlapping carried copies reconcile. The deleted identities retain redirect targets. New link commands resolve target redirects; checked undo restores identities and relationships. Nominal occurrence/trail identities and incompatible scopes remain protected, so some merges are explicitly refused.

- Decoded record outputs are detached and deeply frozen. A private weak proof reuses their completed field validation within later checks; caller objects, even caller-frozen ones, still decode, and relationship/context checks run over the full graph or the conservatively closed affected component described below.
- Graph writes check read revisions, explicit state moves/retyping and the complete resulting graph. One transaction saves data, link slots, tombstones, history and the installation clock; notices are sent only after commit. Web Locks serialize actions across tabs; the same read/decide/write transaction also serializes them in hosts without Web Locks. Undo is a new validated action and rejects intervening changes to its subjects.
- Graph journey reads follow ownership and references within one readonly transaction, without scanning unrelated records or history. Kind, owner and role-filtered adjacency queries use indexes. At most 64 frozen query results are remembered; notices name changed ids, ranges, endpoints and setting keys, so unrelated commits preserve completed reads in both tabs. Restore clears all entries. Full graph snapshots and writes still validate the complete bounded graph and retained history; incremental write validation and history compaction remain later work.
- Theme, sky look, moon names, default currency, shortcut, reader, grouping and learning are portable settings carried by backups and checkpoints. The shell loads a committed snapshot before accepting input; saves and cross-tab notices refresh it. `presentation/preferences.ts` supplies synchronous reads of that snapshot. The theme in localStorage is only a first-paint mirror, repaired from IndexedDB. Device permissions, hints and the last-export reminder stay local.
- Writes that must happen together happen in one transaction, and a failure part-way leaves the database exactly as it was: deleting a journey with everything it owns, an intent with its kept moments when requested, a plan with documents it creates, spending with a category it creates, recording payment of the same planned sum, writing out a list, and restoring a backup.
- Journey-owned records are deleted with their journey, including any marked for sorting; unowned inbox records, your things, people, places, spending categories and reusable documents survive.

## 6. Backup, restore and snapshots

- `FileService` publishes an immutable file identity only after OPFS write, readback and SHA-256 verification. Graph publication accepts a private verified-byte proof; the ordinary commit boundary refuses new bare file metadata. A failed publication leaves collectible bytes, without a partial graph action. Originals use UUID paths in `files/`; derived image thumbnails use `thumbnails/`. Small images remain original; a short-lived worker normalizes oversized images and generates thumbnails. PDFs use native previews and audio uses native playback, with download available.
- File creation, byte reads for views/downloads, archive export/import, snapshot publication/restore and the sweep take the recovery lifetime lock before any graph write lock. Views/downloads detach bytes before releasing it. Sweeps fail closed on unreadable retention state and protect live files, retained undo history and all local snapshots. Startup schedules idle history compaction followed by sweeping; Settings offers the same maintenance, and the files sheet also offers a sweep.
- Ordinary snapshots require complete verified files; pre-restore snapshots can preserve damaged current metadata with explicit unavailable-file identities/counts. They do not coalesce away the last good snapshot. A valid archive can repair current missing or corrupt bytes, while identity conflicts with current or retained snapshot content are refused. OPFS is outside the IndexedDB transaction; staging failures leave the graph intact and orphan bytes collectible. Local snapshots do not duplicate bytes and cannot survive wholesale browser-storage loss.


- A backup uses `format: "ayana.backup"`, format version 9 (database schema 24), saved by the person, never uploaded. Without file references it is JSON; otherwise a `.ayana` archive wraps the manifest and all live/history file bytes. The 44-byte header contains `AYAF01\r\n`, a little-endian manifest length and SHA-256; file parts follow in UUID order, derived from the graph rather than a second index. Manifest/part integrity, lengths, signatures and image dimensions are validated before any writes. The archive is bounded to 512 MiB (64 MiB manifest). One readonly transaction captures the four graph stores; the former feature `data` envelope must be empty. Its settings summary is a checked projection of the authoritative setting records.
- A backup must match the current format/schema and validate every payload and live relationship. All sums, limits and the default-currency preference use the pinned ISO 4217 table, including zero-, three- and four-decimal currencies. There is no migration path; the current shape is the only one.
- Restoring replaces graph data in one transaction; it never merges. Tombstones and change history are included. Installation identity is excluded from portable data: restore creates a fresh actor and a clock beyond the restored frontier, in the same transaction. Failed restores leave the data and prior actor untouched.
- The safety net (`SafetyNetService`) keeps up to 12 snapshots in their own database (`ayana-checkpoints`), so a restore can never erase them. A snapshot is taken only when data has changed, at an idle moment; changes within an hour refresh the newest. Restoring one first saves the present, so it can be undone. Settings suggests saving a file when none has been, or two weeks after the last one if things have changed.
- Immutable reading observations are excluded from automatic recovery snapshots. Forgetting learning scrubs retained local snapshots and live observations without undo or a before-image, and invalidates in-memory learning. A consent revision, installation identity and erasure generation reject delayed observation writes after off/on, restore or forgetting. Downloaded backups can contain evidence and cannot be erased by the app.
- Any future cloud backup needs an explicit privacy and encryption contract; Ayana never syncs silently.

## 7. Time

Every journey has an IANA time zone; a plan may have its own. Instants are stored in UTC, as ISO text with milliseconds or epoch milliseconds. A local time typed into a form or the + bar is resolved as the graph resolves a clock value: in an hour repeated at a daylight-saving change it is the earlier, and in an hour skipped it moves forward by the gap (Temporal's `compatible`). Everything a person sees by day — today, day numbers, what falls on a day, spent today, habits kept — uses the relevant journey or plan zone. Notes are the exception: each writing session retains its observer zone, and the journal and memory sky show each observed writing day under the same note identity. A current phone callback (at most one minute old) can supply a geotag while location is on; an old trail point or named place cannot.

## 8. Money

Each sum keeps an exact positive amount in integer minor units, direction (`in`/`out`) and state (`planned`/`done`). Only planned amounts may be unknown. Journey currency is the home unit for summaries, not a label imposed on sums. Changing it leaves native amounts untouched; existing rates must first be cleared and actual home costs/overall limits must remain consistent.

`domain/graph/money.ts` accumulates with BigInt, applies rational rates in home minor units per foreign minor unit, and rounds each converted sum once, half-to-even. A sum's actual home cost takes precedence. Totals subtract incoming from outgoing and preserve native totals, missing-rate currencies and unknown counts. Home totals and budget balances are withheld if conversion is incomplete; converted figures are labelled. Writes and rate changes reject totals or balances outside the safe-integer range before they can make a view unreadable.

Budgets filter by owner, optional category and inclusive day span, with one limit per owner/category/span/currency scope. An unowned budget requires a span; an overall journey budget uses its home currency. Progress uses done sums only, net of incoming money. Non-home budget scopes use their own native currency without inventing cross-rates. Library categories outlive their last use and cannot take another category's name. The shared editors retain exact decimal input, reject stale saves/deletes and provide checked undo. Everyday sums use the same editor and commands as journey money, with explicit unowned scope and checked revisions. Unowned budgets remain available through the action API. Everyday totals keep native currency balances; changing the default currency cannot reinterpret an earlier actual home cost.

## 9. Inbox and documents

Any supported record can be marked for sorting. Sorting to a task, carried thing, plan, sum, moment, note or document preserves that record's identity and creation metadata; sorting as a person/place creates or reuses the library identity and makes the original a linked moment. A review names incompatible relationships before removing them, and one atomic action changes the payload, owner, links and inbox flag. Undo restores the same identity; stale reviews/saves fail without partial changes. Documents are either reusable (global) or owned by a journey and deleted with it; documents refer to their plan through a `for` link.

**Everyday (phase 11).** `EverydayService` reads intents, money, kept moments, categories and places from one remembered indexed directory, excluding journey-owned and inbox-marked records. Recurrence uses the same nominal occurrence and calendar-quota functions as journey views, in each intent's zone. A missing arrival signal stays unresolved; Everyday never borrows a journey's trail. Completion and keeping use the existing intent commands; stale completion and cancellation reject before writing any moment. Home's card depends on open/due records, while Settings always links to the page.

**Side-trip surfaces.** Home selects the root of the focused journey family. Child pictures lead to direct children, with descendants reached through those children's pages; the family is omitted from the ordinary Home shelf. Each journey adds a seventh section only when it has children. `views/side-trips.ts` prepares still pictures before paint using the normal scene renderer, without registering a live hero. Hover, keyboard focus and touch hold reveal accessible names. Only the main hero has live motion.

## 10. Presentation

Plain TypeScript, no framework.

- `dom.ts` — the `html` tagged template escapes every value unless it is markup built in code, so user text can never become HTML. `morph` updates the page in place, keeping unchanged elements and focus, and animates keyed elements (`data-key`) from where they were: every new position is read before anything moves, and each element moves only by its own share, so nested things never travel twice. `MOTION` holds the shared easings and durations, and one setting for each of three small touches: moves settle with a slight (2%) overshoot (`land`, a `linear()` easing sampled from a damped spring, `springEasing`); a tick's mark swells and settles under the finger (`pop`, about 0.2 s); and the first few cards in view arrive one after another when a journey is entered from Home, the first time only, within the page transition (`cascade`). All use transform and opacity and are off with reduced motion.
- `anticipate.ts` — a tick shows in the frame of the tap (`anticipate`); saves run one at a time in tap order (`inTurn`), each acting on what was shown, and the screen settles to what was stored.
- `shell.ts` — routing, screen changes (View Transitions where supported; the next screen is built and filled first), the shortcut, toasts, keyboard.
- `capture-bar.ts` — the + bar: the line read as you type, its hint (the guess, the "or", the kinds, a question's answer, an act's records), and Enter, which does what the hint says.
- `screens/` — home, a journey (`trip.ts`, with its Things page), journeys, the journal, rhythm and people pages, the people and documents directories, the inbox, Everyday, settings and the guide.
- `views/` — the parts' cards (`chapters.ts`), the sky (`hero.ts`, `sky.ts`: time-of-day skies and each journey's hue, which tints the app while it is on screen), the spread, suitcase and page (`spread.ts`), the sweep, and sheets for a thing, plans, money, Your things and a journey.
- `location.ts` — the phone's position (HERO.md §5): Ayana's own question before the browser's, the browser's answer (the Permissions API, followed as it changes), one recorder while Ayana is visible and a journey is under way, accepted readings kept on the innermost underway journey in the focused family (`WhereaboutsService.note`), and the state for Settings → Location and the sun and moon cards. The hero itself (`hero/`) is described in HERO.md §16.
- `shortcut.ts`, `switcher.ts` — the shortcut in the bar (a portable preference), its marks, and holding it to switch.
- `device.ts` — screen and pointer: layouts widen at 760px and 1100px; with a mouse, words become click / right-click / drag and dragging needs no hold. Every hold has a mouse and keyboard equivalent, and the click that ends a hold or drag is swallowed (`swallowNextClick`) so it never lands on what the hold opened.
- `ui.ts` — sheets (native modal dialogs), confirmations, toasts, one-time tips; `kernel.ts` — theme; `format.ts`, `icons.ts`.

`styles.css` holds the design tokens (paper and ink, per-journey accents via `--hue`, radii, shadows, motion), the dark theme, and reduced-motion and forced-colours support. The fonts (Fraunces and Instrument Sans, SIL OFL) are bundled in `fonts/`.

Accessibility: every action is a real button or link; sheets trap focus and close on Escape; a route change moves focus to the page heading; touch targets are at least 44px; no page scrolls sideways on a phone, tablet or desktop; motion respects `prefers-reduced-motion`.

Routes (`src/application/router.ts`); anything else falls back to home:

~~~text
#/                     home
#/journeys             all journeys
#/trip/:id             a journey
#/trip/:id/things      its things: the spread, moments, the page
#/trip/:id/journal     its journal and reflection
#/trip/:id/rhythm      its intentions and habits
#/trip/:id/people      its people and places
#/things               your things
#/people               everyone, across journeys
#/documents            documents
#/inbox                inbox
#/everyday             plans, rhythms and money outside journeys
#/settings             settings, backups, snapshots
#/guide                how Ayana works
~~~

## 11. Ports

The domain defines the boundaries where Ayana meets storage outside its own database, each with one implementation today: `BackupCodec` (JSON), `BackupDestination` (a browser download), `CheckpointRepository` (the snapshots database) and `StorageHealthProvider` (a write-and-read probe). A new port is added when a feature needs it, not before.

## 12. TypeScript and build

All application source is TypeScript under `src/`, compiled with `strict` and more: `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noUnusedLocals`, `noUnusedParameters`, `isolatedModules`. There is no `any` in the domain, data and application layers, and no type-checker escape hatch anywhere.

~~~text
src/main.ts → strict typecheck → esbuild → app.js (one classic script) → index.html
~~~

`app.js` is generated and checked in, so `index.html` opens straight from the file with no toolchain; it is never edited by hand. The build also writes a module bundle for the tests (`.build/qa-runtime.mjs`, from `src/qa-exports.ts`; not checked in).

## 13. Quality

A change is complete when what it affects is verified: audit → objectives → implementation → verify the objectives → QA.

The tests, their principles and where a new one goes are in [qa/README.md](qa/README.md). `npm run qa` runs everything CI runs: unit and integration tests, coverage of the rules (a ratchet), the app in Chromium on phone, tablet and desktop with reference screenshots, and performance budgets. CI also checks that rebuilding leaves `app.js` unchanged.

Guardrails:

- no hand edits to `app.js`;
- no persistence access from the Presentation;
- nothing derived is stored;
- no compatibility layers for old data or old code: the current schema and backup format are the contract;
- no new runtime dependency without a concrete need;
- no framework, backend or service worker unless a product need justifies one.


Phase 12 closes the storage programme with these explicit limits:

- `incremental.ts` validates ordinary edits over the connected component affected by the action. Closure follows both directions of ownership, live links, intrinsic references and redirects; global group-name, unowned-money and nominal-occurrence cohorts remain included. The unchanged complement has a private immutable validation proof. Imports, restoration, undo and consolidated command drafts retain the full reference validator. Differential cases compare the component planner with that validator. Closure still scans the graph and shared references can connect a large component; this is not a constant-time write guarantee.
- A warm writer checks the installation device and generation inside its write transaction before reusing its validated snapshot. Cold writers load and validate all stores; only successful commits publish a replacement cache. Restore invalidates it. Ordinary writes avoid rereading and decoding the retained journal. Read tracking guards base values, including missing fields and scan membership; a concurrent unread payload may survive a capture, while changed reads, phantoms and overlapping writes reject it atomically. Broad scans remain conservative.
- `history.ts` condenses change events strictly older than the previous UTC calendar anniversary, retaining the entire boundary day and clamping leap day. A non-undoable `history` event retains each affected identity's first/latest retained state. Currently deleted identities keep only tombstones, including merge redirects. Current records, link slots and causal deletion facts are never physically discarded. Reading observations have their separate bounded consent/erasure policy; trails never enter the journal. Backup format 9 admits this third event kind without changing the four graph stores or schema 24.
- `MaintenanceService` runs after startup idle time or from Settings. Compaction takes the recovery lock before the graph lock; file sweeping subsequently checks current facts, retained change/history events and every recovery snapshot. Compaction failure aborts its transaction; a later sweep failure leaves already compacted history valid and files available for retry. Existing snapshots are not rewritten by cleanup.

Device synchronization and conflict reconciliation, closed-app reminders, the atlas/maps programme and the Ω research engine remain separately scoped. Full graph mathematics, calibrated semantic inference and distributed convergence are distinct claims; this close-out adds no unmeasured inference or merge guarantee.

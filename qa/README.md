# How Ayana is tested

## Principles

1. **Test what someone relies on, not how the code is arranged.** A test is named for the rule it keeps ("a stay sits on each of its days"), so a failure reads as the rule that broke. Internals, class names and wording that may change are not tested.
2. **Prefer laws to examples.** Where a rule can be stated for every input, state it and check it over generated inputs: a round trip (write, read back, write again), a partition (every thing is in exactly one place), a sum (money adds up), an identity (add then remove leaves no trace), an ordering (saves run in turn). Where the space is small, check all of it. Keep an example when it documents one specific case: a phrase, a date, a time zone.
3. **Check relations, not magic numbers.** "As many laid out as there are essentials in the library", not "13". The starter set, the copy and the layout can change without breaking a test that still holds.
4. **Run the real thing, fake only the edges.** The app's own services and data layer (`composeServices()`, the same wiring the browser uses) over an in-memory IndexedDB that follows the browser's rules; the real app in a real browser. The fakes are IndexedDB in Node and the clock.
5. **Be deterministic.** A pinned clock and time zone (both `Date` and `Temporal.Now`, which is how the app reads the clock); seeded generators; seeds built the same way byte for byte; waits for conditions, never for time. A failing law prints its seed and case, and reruns the same way.
6. **A test must fail for the bug it guards.** When adding one, break the code it protects and watch it fail. A test that can't fail protects nothing.
7. **Fast where it can be.** Logic is tested in Node, in seconds. The browser is for what only a browser shows: layout, touch and mouse, the page's own storage, how it looks.

## Layout

| Where | What it covers |
| --- | --- |
| `capture.test.mjs` | The first, rule-based reader (kept, isolated, to compare against; reached through `FirstReader`), and the reading builders it shares with the lattice: what it understands, phrase by phrase, and which lines are questions or jumps; that any text is read as one of its kinds, or as nothing without a letter or digit, never throws, and can be kept as any kind; and that every line in `reference/phrases.json` reads exactly as recorded |
| `reader.test.mjs` | The lattice reader, stage by stage: tokens, each scanner on its own (days, numbers and their evidence, word forms, line shapes), the laws every lattice keeps, the passes checked against brute force, entropy, the details, the tolerance and made-up-word laws, and the labelled lines in `reference/labelled.json`, on which the lattice engine must never be worse than the rules engine |
| `journey.test.mjs` | The read models: moments and what a tap means (all 24 cases), belongings, readiness, the timeline and who is expected, each part at a glance, money, trip-local time and the calendar |
| `sky.test.mjs` | The real sky: rise and set against an almanac to the minute, the moon's quarters, the laws (rise before noon before set, a smooth lit fraction, the tithi always advancing), every time zone's city, polar day and night, the moon of the last night |
| `whereabouts.test.mjs` | Knowing where: which position a journey's sky is from (the phone's, where it last was, its time zone's city), when a reading is kept and the sky drawn again, deleting with the journey, forgetting where journeys have been, chosen landscapes, and whereabouts in backups |
| `services.test.mjs` | What you do, through the real services: the + bar's lines landing where they belong, filling and ticking things, the written list (a round trip), plans and people, money, the inbox and home, adding and removing (16 kinds), and what is refused |
| `regression.test.mjs` | The red line of DATA.md: every store, field, surface and feature kept today (DATA.md §12) mapped to the tests that prove it through the services or the real app; the map kept row for row with §12, every test it names existing, and the details no other test touched written and read back |
| `data.test.mjs` | Keeping data safe: the database's shape, all-or-nothing writes under injected failures, deleting a journey, remembered reads, backups (any journey restores exactly; damaged files change nothing), the safety net |
| `memory-graph.test.mjs` | Graph-only notes/visits/inbox, session join laws, shared moments, identity-preserving sorting and reviewed link removal, rollback/undo/stale editors, observer days, consent leases, evidence retention and privacy erasure |
| `money-graph.test.mjs` | Same-identity payments and undo, exact currency precision, rational conversion and overflow, scoped budgets, stale writes, atomic failures and payment reminders |
| `graph-storage.test.mjs` | Persistent graph actions, stale writes, state moves, retyping, rollback of all stores and clock state, tombstones, conflict-safe undo, coherent backups and fresh restore identities |
| `library-graph.test.mjs` | Graph-only library authority, rich-field preservation, stable groups and checked undo, mixed-write rollback, racing references, journey/budget ownership and document promotion |
| `graph-reads.test.mjs` | Indexed journey/reference closure, coherent reads racing writes, selective cache dependencies, owner moves and retyping, aborted writes and failed reads, all eight portable preferences and restore invalidation |
| `storage-registry.test.mjs` | Database names, stores and browser preference keys come from the shared registry |
| `browser/graph.mjs` | Real IndexedDB and Web Locks across tabs; all portable settings survive reload, ignore stale local choices and refresh after commit; failed saves preserve the prior choice; a measured journey reads only its closure in one transaction and its cache invalidates selectively across tabs |
| `screens.test.mjs` | Helpers the screens rely on: saves in turn, links, the spring's easing |
| `architecture.test.mjs` | Layer boundaries (and the reader's own layers, with the first reader isolated), strictness, the direct-file contract |
| `browser/things.mjs` | Your things and a journey's belongings: library, taps, holds and carrying, the written page, the sweep, setting off |
| `browser/journey.mjs` | The + bar, plans and money, every part of the journey, people in plans, the last day, editing, deleting and copying journeys, all journeys, the inbox and the guide |
| `browser/memory.mjs` | Reviewed inbox sorting/undo, recent permitted phone geotags and location-off behavior, accepted evidence with permanent forgetting, exact foreign-currency inbox sorting |
| `browser/money.mjs` | Foreign payments and conversion, unknown amounts, incoming money, exact decimals, scoped budgets and reload/undo in the real editor |
| `browser/data.mjs` | Reload, a backup file saved and restored, going back to a snapshot, Settings, unknown links |
| `browser/devices.mjs` | Every main page fits phone, tablet and desktop; every control on every screen and sheet has a name; wider layouts; touch, mouse and keyboard; the shortcut |
| `browser/motion.mjs` | Motion that explains: a tick springs (and only a tick), moves settle with a slight overshoot, a journey's cards arrive the first time it is entered from Home and within the page transition; none of it with reduced motion |
| `browser/hero.mjs` | The hero: its arrival in turns on the app's beat (a kept picture too; whole with reduced motion), the sun and markers as buttons that say what they open, the sun's card by touch and keyboard (focus in, Escape, focus back), a marker opening its day, the fold into the slim card, the living and simpler skies chosen in Settings |
| `browser/location.mjs` | Knowing where in the real app, with the browser's own position and permission emulation: Ayana's question and *Not now*, allowed (the position kept and the sky drawn from it), blocked (this browser's steps), *Use my location* off, forgetting, a landscape chosen in the edit sheet (and the journey's time zone kept) |
| `browser/looks.mjs` | Reference screenshots of the scenes that carry Ayana's character |
| `perf/budgets.mjs` | Performance with the CPU slowed 4×: taps, changing page, opening the app, and typing into the + bar on a journey of 1,000 records (a keystroke, and its hint after a pause) |
| `grouping.test.mjs` | Things grouped for you, against `reference/groups.json` (ours) and `reference/groups-heldout.json` (written blind): the starter groups, far more right than the keyword table, rarely wrong without asking; your groups first; neighbours; switched off. Runs of things cut into things; guesses checked and unsorted things sorted; the + bar one line |
| `perf/reader.mjs` | The + bar's reader, a keystroke at a time, with 1,000 and 10,000 records |
| `learn.mjs` | Not a test: fits the reader's cost table to the labelled lines (5-fold cross-validated) and calibrates it; `--write` ships it to `src/application/lattice/learned.ts` |
| `files.test.mjs` / `browser/files.mjs` | Verified byte publication, fault/cancellation rollback, immutable file identities, retained-history cleanup, complete archives and damaged-state repair; actual OPFS, image worker, audio playback and file-only journal notes on localhost |
| `time.test.mjs` / `browser/temporal.mjs` | Dates and times on Temporal: stored text as Ayana has always written it, calendar arithmetic and local times at daylight-saving changes against independent oracles, days the same in any device zone; in Chromium with native Temporal taken away, `temporal.js` loaded and the basics kept on the journey's clock |
| `coverage.mjs` | Coverage of the rules, per source file, with a ratchet floor |
| `support/` | `app.mjs` (the app over in-memory IndexedDB), `indexeddb.mjs`, `property.mjs` (laws), `browser.mjs` (driving Chromium), `seed.mjs` (journeys to start from), `without-temporal.mjs` (Node as a browser without Temporal: `temporal.js` in its place) |

## Where a new test goes

- A rule about **words, dates, amounts or states**, computable from records: a law (or example) in `capture`, `journey`, or `screens`.
- Something **you do** that changes what is stored: `services.test.mjs`, through `freshApp()`.
- Anything about **keeping data**: `data.test.mjs`.
- A **new field or feature** kept: a row in DATA.md §12 and in `regression.test.mjs`'s checklist, with the tests that prove it; the checklist test fails until both agree.
- Something only a **browser** shows (layout, a gesture, the page's own storage): a scenario in `browser/`, starting from a seed (`seed.mjs`) rather than clicking its way there. Check service read models with `page.stored()` and physical graph facts/history with `page.rawStored()` where it matters. Both start from independent IndexedDB reads.
- A change to **how Ayana looks**: the reference screenshots will say so; accept it deliberately.
- A change to **how a line is read**: `reference/phrases.json` will say so, phrase by phrase; accept it deliberately with `AYANA_UPDATE_REFERENCES=1 npm test` and read the diff. A new phrase worth keeping goes in the file with only its words.
- `reference/labelled.json` holds the kinds each line may rightly be read as, decided by reasoning rather than copied from either engine; `reference/records.json` lines that name a fixed set of records; `reference/heldout.json` and `reference/heldout-personas.json` lines written blind (half the persona lines, at odd places, are a development set that may be read; the rest are measured and never tuned on: don't read them to fix a misreading). Change a label only with a reason, and never to make a reader pass. `npm run qa:reader` prints how both engines read them all, by set, kind, style and rewriting.

## Commands

~~~bash
npm test               # build, then unit and integration tests, natively and again on temporal.js alone
npm run test:without-temporal  # just the second run: the tests as a browser without Temporal (Safari, for now) runs them
npm run qa:coverage    # coverage of the rules; fails below the floor
npm run qa:browser     # the app in Chromium (set CHROME_BIN if Chrome isn't on the path)
npm run qa:perf        # performance budgets
npm run qa             # all of it, as CI runs it
~~~

- `AYANA_SEED=7 AYANA_RUNS=20 npm test` explores the laws with another seed and twenty times the cases.
- `AYANA_UPDATE_REFERENCES=1 npm run qa:browser` accepts an intended change to how Ayana looks. On a mismatch, the new screenshot and a diff are in `qa/reference/changed/` (and uploaded by CI).
- The coverage floor is a ratchet: raise it as tests grow; never lower it.
- `AYANA_QA_HTTP=1` runs browser and performance checks against the same app on a temporary localhost server. Use it when a managed Chromium policy blocks direct-file navigation; the default direct-file path stays intact. A hosted run does not prove direct-file browser behavior.
- Performance budgets are exact (frames, transactions, things out of place) or timed (milliseconds, long tasks). Timed ones get slack on a shared runner: `AYANA_PERF_SLACK`, 3 when `CI` is set.

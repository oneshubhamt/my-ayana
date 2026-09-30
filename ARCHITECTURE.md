# Ayana — Architecture

This document describes the current system. Historical migration steps belong in Git history and merged pull requests, not in the active architecture contract.

## 1. Product model

Ayana is organised around journeys and the belongings that travel on them.

Screens:

- Home — the focus journey (the one you're on, else one still coming home, else the next) and every part of it as an equal tile, then a shelf of other journeys
- Journey — one scrolling page of six parts of equal standing (things, days, money, journal, rhythm, people & places), with an index to each; the order follows the phase (`chapterOrder` in `src/presentation/views/chapters.ts`)
- Your things — the permanent belongings library; starred ("always bring") items seed every new journey
- Settings — look, default currency, backups and snapshots
- Inbox — captures that had no journey to go to; each can be moved to any destination
- Journey sections — Journal, Rhythm (goals and habits), People & places in full, reached from each part's arrow

Each part's glance comes from one pure selector, `selectGlance` in `src/application/journey.ts`: the journey's days with what falls on each and what was spent, money by category and budget, habits with a mark for every day so far, and each person and place once.
- People and Documents — the cross-journey directories

Belongings keep the six stored states (need, ready, packed, with-me, return-packed, home), but the interface speaks in four moments — Pack, Away, Return, Home — each with one meaningful tap (see `THINGS_MODES` in `src/application/journey.ts`). The moment follows the calendar unless nothing has left home yet.

Belongings are shown in groups (the item category), in the order they were written: by `position` once the whole list has been written out on the page, then by strictly increasing creation time for anything added later. The page round-trips through text: `listText` writes the list, `parseList` reads it back, and `PackingService.writeList` makes the trip match in one atomic write (adds, updates, removals and order), or only reports what would change when previewing. A trip item may be a *maybe*: visible, but excluded from counts, progress and sweeps until settled. It may also be marked *to get* (still to buy, borrow or find); the mark clears itself when the thing is packed. `location` records where a thing is right now, separate from the bag it travels in. The item sheet can still set any of the six stored states directly.

On the last day of a journey, `selectLeaving` gathers what is still open before leaving: things with you not yet packed for home, unpaid payments and open to-dos. Home puts other journeys that are under way at the same time at the front of the shelf, each with its day and next moment.

The + bar parses short phrases locally (`src/application/capture.ts`) into a thing (or a whole group line of things), task, before-trip preparation, plan, expense, payment still to make, or note; shows the guess; and saves it to the journey on screen. A sentence stays a note even when it has a comma in it: list parts must be short names.

## 2. Domain rules

Permanent entities remain separate from trip-specific state where the distinction is useful:

- Item → TripItem
- Person → Encounter
- Place → PlaceVisit

Record IDs define identity; display names are labels. Duplicate Person and Place names are valid, but capture reuses a person of the same name rather than creating a second one.

Someone *expected* is derived, not stored: a person linked to one of the journey's open plans (`ItineraryEvent.personIds`) with no Encounter on that journey (`selectExpected`). Ticking a plan records an Encounter for each of its people not yet met there, at the plan's time and place, remembering the plan (`fromPlanId`, via `RememberService.meetFromPlan`). Unticking takes those meetings back (`unmeetFromPlan`); editing a meeting makes it yours (clears `fromPlanId`), so it stays.

A plan is `allDay` when it belongs to a day rather than a time (stored at local midnight, never with a reminder); the + bar makes any plan written without a time all day. `endDate` (inclusive) lets a plan span several days: `planDays` lists them, and the timeline, the day counts and expected people treat it as present on each one.

Ticks show at once (`anticipate`) and are saved in turn (`inTurn`), each as it looked when tapped, so quick repeated taps can't act on stale data.

Operational concepts remain distinct:

- Preparation — work required before departure
- Task — operational action
- Goal — finite desired outcome (shown as an *intention*); `completedAt` records when it was reached and is cleared if it's reopened
- Habit — recurring behaviour

Today, Trip Status, readiness, warnings and summaries are derived from source records. They are not stored as duplicate records.

## 3. Engineering layers

The dependency direction is:

~~~text
Presentation
    ↓
Application
    ↓
Domain contracts
    ↑
Data adapters
    ↓
IndexedDB
~~~

In practical composition:

~~~text
src/main.ts
    ↓
src/bootstrap.ts
    ↓
Data → Application → Presentation
    ↓
AppShell.mount()
~~~

Bootstrap is the composition boundary. Presentation must not construct or access raw persistence dependencies directly.

### Domain

src/domain/ owns shared primitives, IDs, domain records, store names and capability ports.

### Data

src/data/ owns:

- IndexedDB schema/opening
- repositories and transactions
- persisted-record contracts
- persisted ↔ domain adapters
- integrity validation
- backup/restore persistence
- local implementations of connected-data ports where available

### Application

src/application/ owns:

- use cases and orchestration
- routing
- snapshot loading
- selectors and derived policy
- read models
- feature services
- backup/storage-status orchestration

Transient snapshots and read models are Application contracts; they are not persisted entities.

Layout:

- `selectors.ts` — pure functions that derive every calculated value (packing progress, trip status, return reconciliation, money, reminders) from a snapshot;
- `snapshots.ts` — the snapshot loader and read-model composition;
- `services/` — one module per feature (`packing.ts`, `money.ts`, `itinerary.ts`, `remember.ts`, `trips.ts`, `travel.ts`, `inbox.ts`, `work-items.ts`, `resources.ts`, `backup.ts`), with shared contracts in `services/models.ts`.

Records are updated with `Records.patch`, which sets fields and removes those given as `undefined`, so services never need untyped objects.

### Presentation

src/presentation/ owns:

- screens and controllers
- dialogs and forms
- formatting and navigation metadata
- lifecycle workspaces
- AppShell rendering

Exported Presentation boundaries are explicitly typed. Implementation-only helpers remain private or file-internal.

## 4. TypeScript contract

All canonical application source is TypeScript under src/.

The compiler runs with strict checking plus additional safeguards including:

- noUncheckedIndexedAccess
- exactOptionalPropertyTypes
- noImplicitOverride
- noFallthroughCasesInSwitch
- noImplicitReturns
- noUnusedLocals
- noUnusedParameters
- isolatedModules

Compatibility namespace wrappers, mutable historical globals and ts-nocheck suppression boundaries are not part of the current source architecture.

Internal implementation types may be pragmatic where browser/DOM shapes are dynamic, but public architectural boundaries must remain explicit and compiler-visible.

## 5. Build boundary

src/main.ts is bundled by esbuild into a single classic browser artifact:

~~~text
TypeScript source
      ↓
strict typecheck
      ↓
esbuild
      ↓
app.js
      ↓
index.html / browser
~~~

app.js is generated and must never be hand-edited. It is checked in only to preserve the direct-file workflow in which a user can open index.html without installing a development toolchain.

The build also creates a Git-ignored QA-only module bundle under .build/ for regression instrumentation.

Build and QA scripts use Node .mjs tooling. They are not application source.

## 6. Persistence

Canonical structured persistence is IndexedDB:

- database: ayana, its own database, separate from the original app's in the same browser; data moves across with a JSON backup (the backup format is shared with the original app, which is why its name is unchanged)
- current schema version: 15
- automatic snapshots: a separate `ayana-checkpoints` database holds up to 12 recent snapshots, written only when data changed (see `SafetyNetService`); a capture with no writes since the last one costs nothing, and captures wait for an idle moment
- remembered reads: `AppDatabase` keeps each store's last read until a write touches that store (in this tab or, via a BroadcastChannel, another), so a refresh after one change re-reads only what changed. Remembered records are frozen, so a shared copy can never be edited in place.

The Data layer reconciles the current physical schema during upgrade. The current architecture does not maintain a historical migration registry or legacy persisted-shape compatibility layer.

Trip-owned records are deleted atomically with their Trip where required. Reusable/global entities remain outside Trip ownership.

Relationship-sensitive writes use atomic transactions when partial success would violate invariants. Examples include:

- Trip aggregate deletion
- Habit deletion with HabitCheckIns
- first-use Expense Category creation with the Money record that references it
- Money relationship updates that must change linked records together
- restore replace-all writes

A failed atomic write must leave the previous consistent state intact.

## 7. Read path and derived state

The canonical read path is:

~~~text
IndexedDB
    ↓
Repositories
    ↓
TripSnapshotLoader
    ↓
transient snapshot
    ↓
pure selectors
    ↓
read model / focused query
    ↓
Presentation
~~~

Snapshot profiles load only the stores required by a surface. Source data should be read once per snapshot load rather than repeatedly through nested service composition. Reads are remembered by the Data layer until a write touches their store (section 6), so reloading a snapshot after one change is cheap.

Shared derived projections such as the Trip header/status are refreshed by the workspace composition boundary when their source data changes.

Derived surfaces must update from canonical source records; they must not maintain independent copies.

## 8. Journey lifecycle

A journey's phase is derived from its dates in its own time zone: before, away, the return day (the last day), and after. The phase decides the default moment for belongings and what home puts first. Return reconciliation counts only what actually left home.

## 9. Money

Each Trip has one primary currency owned by TripMoneySettings.

The global default currency initializes future Trip settings; it does not reinterpret historical amounts.

Money summaries are derived. Currency cannot be changed while existing monetary records would make that change ambiguous.

Current writes support currencies compatible with the application's two-decimal amount model. Legacy values that fall outside that model may be preserved read-only until the relevant records are cleared.

## 10. Inbox

Inbox is a capture/orchestration capability.

An Inbox item can later become a Trip-related preparation item, task, packing item, itinerary event, goal, habit, note, person, place, expense or document.

The Inbox record is removed only after the destination write succeeds.

## 11. Documents and ownership

Documents have explicit ownership:

- reusable documents are global and do not belong to a Trip;
- trip-owned documents carry a Trip relationship and are deleted with that Trip.

Itinerary and other features reference documents by ID. Large media/file storage is not part of the current local structured-data model.

## 12. Backup, restore and privacy

Manual JSON backup uses a versioned envelope independent of the IndexedDB schema version.

Restore is replace-all, not merge:

1. parse the complete backup;
2. validate structure, constraints and relationships;
3. open one atomic write transaction;
4. replace canonical user data;
5. abort without changing existing data if validation or persistence fails.

Backups are plaintext and user-initiated. Ayana does not silently upload local data.

Automatic snapshots stay on the device. Restoring one first snapshots the present, so a restore can be undone. The app suggests saving a file copy when data has never been exported, or has changed and the last export is more than two weeks old.

Future automatic cloud backup must introduce an explicit privacy/encryption contract rather than silently syncing raw travel data.

## 13. Time

Every Trip stores an explicit IANA timezone.

Itinerary events inherit the Trip timezone unless an event-level override is present. Absolute system timestamps remain UTC.

Operational date calculations for Travel, Today, Trip Status, Return and Money use the Trip-local date rather than assuming the device timezone.

## 14. Routing

Canonical hash routes:

~~~text
#/                home
#/journeys        all journeys
#/trip/:id        one journey
#/trip/:id/things    all things: the spread, moments, the page
#/trip/:id/journal   journal and reflection
#/trip/:id/rhythm    goals and habits
#/trip/:id/people    people and places met
#/people          everyone, across journeys
#/documents       documents
#/guide           how Ayana works
#/things          your things
#/settings        settings, backups, snapshots
#/inbox           inbox
~~~

Unknown routes fall back to home. Route parsing lives in `src/application/router.ts`.

## 15. Presentation contract

Presentation is plain TypeScript with no framework:

- `dom.ts` — the `html` tagged template escapes every interpolated value unless it is trusted markup built in code, so user text can never become HTML; `morph` updates the page in place, keeping unchanged elements and focus, and animates keyed (`data-key`) elements to their new positions. Every new position is read before anything moves, and a keyed element moves only by its own share of the movement (its keyed ancestors carry it the rest), so nested things never travel twice; `MOTION` holds the shared spring and durations;
- `shortcut.ts` — the shortcut in the bar (Things, People & places, Journal & rhythm; a per-device preference) and the marks a journey shows on it: things' progress, today's habits, someone expected today;
- `device.ts` — screen and pointer: `mouseFirst()` (hover and a fine pointer: words become click / right-click / drag, and a mouse drags without a hold), `wideScreen()` and `spreadColumns()` (2, 3 or 4), and `whenLayoutChanges` to repaint when a breakpoint or pointer changes. Layouts widen at 760px and 1100px; the horizon uses a wider, lower arc on wide screens;
- `switcher.ts` — hold the shortcut to switch it: the choices rise as a menu (`menuitemradio`), slide and let go or tap; arrow keys open it; the link can't be dragged or long-pressed into the system menu, and the click that ends a hold is swallowed;
- `anticipate.ts` — a tick, a thing or a group's ring changes in the same frame as the tap; the change is saved behind it and the screen settles to what was stored (or back, if saving failed);
- `shell.ts` — routing, screen transitions (View Transitions where supported; the next screen is built and filled first, so the transition never waits on data), the + bar and toasts;
- `screens/` — home, journey, things, journeys, settings, inbox, the journey sections (journal, rhythm, people) and the people and documents directories;
- `views/` — the spread, suitcase and page for belongings (`spread.ts`), the sky hero, sheets for a belonging, plans, tasks, preparation, payments, money, the library and journey editing, and the sweep;
- `sky.ts` — time-of-day skies and each journey's hue, which tints the whole app while it is on screen.

`styles.css` holds every design token (paper and ink colours, per-journey accents via `--hue`, radii, shadows, motion), dark theme, reduced motion and forced-colours support. Fonts (Fraunces, Instrument Sans; SIL OFL) are bundled in `fonts/` so the app looks the same offline.

Every hold has a mouse and keyboard equivalent (right-click, double-click on a group's name, Shift+Enter, arrow keys), and the click that ends a hold or a drag is swallowed (`swallowNextClick`) so it never lands on the sheet the hold opened.

Accessibility invariants: every action is a real button or link; sheets are native modal dialogs with focus trapping and Escape; route changes move focus to the page heading; 44px touch targets; no sideways scroll at 390px; motion respects prefers-reduced-motion.

## 16. Connected-data boundary

The Domain layer defines ports for capabilities that may later connect local Ayana data to external storage:

- AttachmentStorage
- BackupCodec
- BackupDestination
- BackupEncryption
- CheckpointRepository
- StorageHealthProvider

Current local JSON backup, browser download and storage-health capabilities satisfy the relevant local boundaries. Cloud Drive, OPFS attachment storage, encryption engines and checkpoint synchronization are deferred until a concrete feature requires them.

## 17. Quality gates

A change is complete only after its affected surfaces are verified.

The canonical development sequence is:

audit → objectives → implementation → objective verification → targeted QA

Tests live in `qa/`. They check behaviour that matters to someone using Ayana, named in plain words, rather than internals or wording that will change. The layers:

- `capture.test.mjs` — what the + bar understands, phrase by phrase, and that no input makes it throw;
- `journey.test.mjs` — the read models: moments and what a tap means in each, belongings, readiness, the timeline and expected people, each part at a glance, money and trip-local time (pure functions over plain records);
- `services.test.mjs` — what you do, through the app's real services and data layer: the + bar's lines landing where they belong, filling and ticking things, the written list, plans and the people in them, money, and what is refused;
- `data.test.mjs` — keeping data safe: schema creation and reconciliation, all-or-nothing writes under injected failures, deleting a journey, remembered reads, backups that restore exactly (and damaged ones that change nothing), and the safety net;
- `architecture.test.mjs` — layer boundaries, strictness and the direct-file contract;
- `browser-smoke.mjs` — the real app in headless Chromium over the file:// URL: phone, tablet and desktop, a backup saved and restored, and a no-sideways-scroll check on every sheet it opens;
- `perf-budget.mjs` — performance with the CPU slowed 4×: every tap shows in the same frame and touches at most six stores, an idle page has no long tasks, page changes are quick, and motion starts exactly where things were. Exact budgets hold everywhere; timed ones get slack on a shared CI runner (`AYANA_PERF_SLACK`, 3 when `CI` is set).

`qa/support/` holds what the tests share. `app.mjs` builds the app with `composeServices()`, the same wiring the browser uses, over `indexeddb.mjs`, an in-memory IndexedDB that follows the browser's rules where Ayana depends on them (versioned upgrades, transactions that commit all or nothing and run in order, inactive transactions, unique indexes) and can inject failures. It also offers a lived-in journey touching every kind of record, and builders for read-model inputs.

`npm test` builds and runs every `*.test.mjs` in a few seconds. `npm run qa` adds the browser and performance suites; CI runs all three:

~~~bash
npm run qa
~~~

CI must also confirm that rebuilding leaves the checked-in generated app.js unchanged.

Architectural guardrails:

- no hand edits to generated app.js;
- no persistence access from Presentation;
- no duplicate persisted derived state;
- no historical compatibility namespaces/suppression boundaries;
- no new runtime dependency without a concrete requirement;
- no framework/backend/PWA layer unless a product requirement justifies it.

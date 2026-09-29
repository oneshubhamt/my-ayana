# Ayana — Architecture

This document describes the current system. Historical migration steps belong in Git history and merged pull requests, not in the active architecture contract.

## 1. Product model

Ayana is organized around the lifecycle of a Trip.

Application-level navigation:

- Trips — upcoming, active, extended and past travel
- Today — derived operational view across relevant travel
- Inbox — fast capture before organization
- More — global items, people, documents, export and settings

Trip lifecycle:

- Plan
- Travel
- Return
- Remember

Money is a trip-level cross-cutting workspace rather than a lifecycle stage.

Short trips and extended stays use the same underlying model. Trip kind changes presentation emphasis only.

## 2. Domain rules

Permanent entities remain separate from trip-specific state where the distinction is useful:

- Item → TripItem
- Person → Encounter
- Place → PlaceVisit

Record IDs define identity; display names are labels. Duplicate Person and Place names are valid.

Operational concepts remain distinct:

- Preparation — work required before departure
- Task — operational action
- Goal — finite desired outcome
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

- database: ayana (the redesign keeps its own database so it never touches data from the main app in the same browser; move data across with a JSON backup)
- current schema version: 15
- automatic snapshots: a separate `ayana-checkpoints` database holds up to 12 recent snapshots, written only when data changed (see `SafetyNetService`)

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

Snapshot profiles load only the stores required by a surface. Source data should be read once per snapshot load rather than repeatedly through nested service composition.

Shared derived projections such as the Trip header/status are refreshed by the workspace composition boundary when their source data changes.

Derived surfaces must update from canonical source records; they must not maintain independent copies.

## 8. Trip lifecycle

### Plan

Plan contains preparation, packing, itinerary, goals and habits.

Packing uses reusable Items plus TripItem state. The conceptual lifecycle is:

Need → Ready → Packed → With me → Return packed → Home

Optional bag/location metadata remains secondary.

### Travel

Travel synthesizes current itinerary, tasks, habits, items, expenses and Inbox access. Today is a derived operational summary, not a separate datastore.

### Return

Return emphasizes return packing, belongings still unaccounted for, departure events, outstanding obligations and confirmation that belongings reached home.

### Remember

Remember contains journal/notes, decision notes, people encountered, places visited and final reflection. Reusable Person/Place records stay separate from trip-specific Encounter/PlaceVisit records.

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

Canonical hash routes are:

~~~text
#/trips
#/today
#/inbox
#/more
#/more/items
#/more/people
#/more/documents
#/more/export
#/more/settings
#/trip/:id/plan
#/trip/:id/travel
#/trip/:id/return
#/trip/:id/remember
#/trip/:id/money
~~~

Route identifiers are owned by the Application layer. Presentation decorates them with labels and UI metadata.

## 15. Presentation contract

styles.css is the presentation source of truth for design tokens, responsive behaviour, touch/coarse-pointer handling, safe areas, reduced motion, forced colours/high contrast and component styling.

Presentation code owns runtime theme preference/application only.

Accessibility invariants include:

- visible keyboard focus
- route/dialog focus management
- mobile-safe form sizing
- coarse-pointer target sizing
- narrow/high-zoom reflow
- reduced-motion handling
- forced-colours compatibility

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

Tests live in `qa/`:

- `selectors.test.mjs` — unit tests for derived values, including trip-local dates;
- `application-services.test.mjs` — service behaviour against in-memory repositories;
- `data-transactions.test.mjs` and `data-schema.test.mjs` — atomic writes, rollback, schema reconciliation and backup validation;
- `architecture.test.mjs` — layer boundaries, strictness and the direct-file contract;
- `browser-smoke.mjs` — the real app in headless Chromium over the file:// URL.

`npm test` builds and runs every `*.test.mjs`. For substantial changes, run the full suite:

~~~bash
npm run test:full
~~~

CI must also confirm that rebuilding leaves the checked-in generated app.js unchanged.

Architectural guardrails:

- no hand edits to generated app.js;
- no persistence access from Presentation;
- no duplicate persisted derived state;
- no historical compatibility namespaces/suppression boundaries;
- no new runtime dependency without a concrete requirement;
- no framework/backend/PWA layer unless a product requirement justifies it.

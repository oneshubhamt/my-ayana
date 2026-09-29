# Ayana — Current Architecture

## Product architecture

Application level:

- Trips
- Today
- Inbox
- More

Inside a trip:

- Plan
- Travel
- Return
- Remember

Money is a trip-level cross-cutting workspace, not a lifecycle stage. Short trips and extended stays use the same data model and feature architecture; `trip.kind` changes presentation emphasis only.

## Domain distinctions

Permanent entities remain separate from trip-specific state:

- Item → TripItem
- Person → Encounter
- Place → PlaceVisit

Identity policy:

- record IDs are identity; display names are labels;
- duplicate Person and Place names are valid;
- Encounter/Itinerary relationships reuse People only through explicit `personId` selection;
- PlaceVisit relationships reuse Places only through explicit `placeId` selection;
- People are user-owned permanent records; Places are currently reference-owned convenience records and are removed after their final PlaceVisit disappears;
- Expense Categories are ID-referenced taxonomy records with intentional normalized-label de-duplication and orphan cleanup after their final Money reference disappears.

Operational concepts are distinct:

- Preparation = work required to get ready
- Task = operational action
- Goal = desired outcome
- Habit = recurring behaviour

Today and Trip Status are derived only and are never persisted as duplicate state.

## Engineering direction

```text
UI
  ↓
Application
  ├─ commands / use cases
  └─ read models / pure selectors
  ↓
Data repositories
  ↓
IndexedDB
```

Bootstrap/composition is the only layer that constructs raw Data dependencies for the application graph.

### Canonical read path

```text
IndexedDB
  ↓
Repositories
  ↓
TripSnapshotLoader
  ↓
transient TripSnapshot
  ↓
pure selectors
  ↓
TripReadModelService / focused feature queries
  ↓
UI
```

Trip snapshots are transient. Snapshot profiles load only the stores needed by a surface. Feature-service `catalog()` methods remain only where they support a narrow post-mutation refresh; the former nested/controller catalog composition layer is absent.

Current one-trip regression metrics:

| Surface | Phase 15.3 baseline | Current | Reduction |
|---|---:|---:|---:|
| Plan | 31 | 14 | 54.8% |
| Travel | 44 | 15 | 65.9% |
| Return | 31 | 14 | 54.8% |
| Remember | 22 | 17 | 22.7% |
| Global Today | 28 | 16 | 42.9% |
| **Total** | **156** | **76** | **51.3%** |

Every required store is read at most once per initial read-model query.

## Phase 17.10 architecture closure

Shared derived projections now have one composition-level invalidation owner: `TripWorkspaceScreen`.
Feature controllers continue to refresh their focused region after a successful mutation, then notify the
workspace only when the changed source can affect Trip Status or the Money instrument. The workspace
reloads the canonical header read model and replaces only the Trip header/instruments. Remember changes
do not trigger this read because those records are not inputs to the shared summary.

Lifecycle navigation uses one `TripReadModelService.workspace()` load to render the new lifecycle stage
and the shared header/instruments together. It does not issue a second header query.

Focused Itinerary reads now use the dedicated `TripSnapshotLoader` profile `itinerary`.
`ItineraryService` no longer depends on `MoneyService` and no longer composes `MoneyService.catalog()`
for catalog, edit-entry, or validation paths. Money relationships are selected from the same transient
snapshot used for People, Documents, and Itinerary records.

The current initial read-model counts remain Plan 14, Travel 15, Return 14, Remember 17, and one-trip
Today 15, with each required repository read at most once per snapshot load.


## Phase 17.11 transaction failure hygiene

The storage layer now uses one `abortTransactionAndDrain(transaction, completed)` helper for synchronous
request-queueing failures in write transactions. `writeAtomically()`, Place/PlaceVisit lifecycle writes,
Restore, and Trip aggregate deletion therefore share one failure policy:

```text
queue write fails synchronously
  ↓
abort transaction
  ↓
await/drain transaction completion or abort rejection
  ↓
rethrow the original write error
```

This preserves rollback while preventing the aborted transaction's completion promise from surfacing as
an unhandled rejection after the caller has already handled the original error. No schema, route, read-model,
or product architecture changes are introduced.

## Trip Status

One pure policy derives lifecycle-specific meaning:

- before travel → Departure readiness
- active travel → Trip attention
- planned return date → Return readiness
- after travel → Closure status

Goals are outcomes, not operational blockers. Future-dated Tasks/payments do not become premature departure or return blockers. Human-readable status/phase labels belong to UI formatting rather than a separate status service.

## Money

Money remains canonical in its trip workspace while projecting restrained derived signals into Travel, Today and Return. Each trip has one primary currency whose authoritative value is `TripMoneySettings.currency`; monetary records do not duplicate it. If settings do not yet exist, the first Expense, CategoryBudget or Payable commits the new settings record atomically with that first monetary record. A trip currency cannot change while any trip budget, category budget, Expense or Payable exists. The global default is therefore only an initializer, never a live interpretation of historical amounts.

The current numeric amount policy supports new Money writes only for three-letter currencies whose standard `Intl.NumberFormat` currency model uses exactly two fraction digits. Legacy non-two-decimal Trip currencies are preserved without conversion but are read-only for new/edited Money until the Trip's Money records are cleared and a supported currency is selected. If a legacy global default is unsupported, v15 normalizes the future default to INR while preserving that legacy code on Trips whose historical Money needs it. Broader minor-unit/FX support remains deliberately deferred.

No derived financial summary is persisted.

## Inbox

Inbox is a capture/orchestration capability. `InboxService` depends on its repository, Trip service and a destination-handler registry. Handlers own conversion into Preparation, Task, Packing, Itinerary, Goal, Habit, Note, Person, Place, Expense and Document records.

The Inbox item is deleted only after the destination write succeeds.

## Application service boundaries

`More` is a UI/navigation grouping only. Application capabilities are bounded through Item Library, People, Documents, Settings, Backup and Storage Status services.

Presentation does not access raw Data repositories, `AppDatabase`, IndexedDB version constants or persistence primitives directly.

## Storage and write integrity

Canonical structured persistence: IndexedDB.

- database: `travel-companion`
- version: 15
- object stores: 20
- indexes: 20

Preparation, Task, and Goal retain separate domain services but Phase 17.5 stores them together in one typed `workItems` store with one `byTripId` index. Phase 17.1 added `Trip.timeZone` and optional `ItineraryEvent.timeZone` without adding any store or index. Phase 17.2 changes Money invariants only. Phase 17.3 changes identity/lifecycle policy only. Phase 17.4 gives Documents explicit reusable-vs-trip ownership with `Document.reusable` plus conditional `tripId`, and adds one justified `documents.byTripId` index without introducing another store or join table.

### Atomic aggregate writes

Trip deletion is one IndexedDB read/write transaction across 14 stores. Reusable/global Item, Person, Place, reusable Document, Expense Category, Inbox and app metadata records remain outside Trip ownership; Documents with `reusable=false + tripId` participate in the aggregate and are deleted with their Trip. Person records remain user-owned after Encounter deletion; Place and Expense Category lifecycle cleanup happens only when their own reference sets become empty. Any failure aborts the transaction and preserves the full Trip aggregate.

Habit deletion plus all HabitCheckIns is likewise committed through one atomic write batch. Auto-created Expense Categories now join the same atomic write as the Expense, CategoryBudget or Payable that first references them, so a failed Money write cannot leave a category orphan. Relationship-sensitive Money operations continue to update their linked records atomically where required.

### Current data-footprint classification

The current Phase 17.10 footprint is **20 stores / 20 indexes / 152 persisted field slots / 24 reference edges**. Phase 17.10 changes no persisted schema; it closes UI/read-model composition gaps while carrying the Phase 17.9 v15 data model forward unchanged. Every remaining index has a named query, lifecycle, uniqueness, or integrity purpose; there are **0 unjustified indexes** and **0 known unused persisted fields**. The Phase 17.5 finite-work consolidation reduced the Trip aggregate from 16 to 14 stores.

### Schema upgrades

The canonical Data layer opens IndexedDB at schema version 15 and reconciles the **current physical schema** in `onupgradeneeded`:

```text
indexedDB.open("travel-companion", 15)
  ↓
onupgradeneeded
  ↓
ensureCurrentSchema()
  ↓
create missing current stores/indexes
remove obsolete indexes
preserve existing store records
```

There is no historical migration registry in the current TypeScript Data layer and no v10→v15 persisted-shape transformation code. Historical compatibility transforms from earlier programme phases were intentionally retired during the TypeScript conversion. A partial/current-shape database can be reconciled structurally without clearing its records; a backup restore must already match the current backup/database contract and is rejected when its `databaseSchemaVersion` is not 15. Add version-specific data transformation only when a future real persisted-data transition requires it.

## Data hygiene policy

`Payable.paid` is the only payment-completion source; the unused `paidAt` field has been removed. Storage health checks use a temporary `appMeta` probe that is read and deleted inside the same transaction, so diagnostics leave no persistent metadata. Encounter `followUpNote` is contextual memory only; actionable follow-up belongs in the Task domain. Expense Categories are shared ID-backed taxonomy records: rename preserves references, explicit deletion is blocked while referenced, and auto-created categories are removed when their final reference disappears.

`Data.Integrity.analyze(data)` is the canonical on-demand integrity checker. It covers all 24 reference edges plus the three IndexedDB uniqueness constraints, canonical-label conflicts, cross-trip consistency, Document ownership, required Money settings, and orphan convenience entities. The former compatibility alias has been removed. Integrity analysis is intended for QA, Restore and real migrations, not continuous production scanning.

## Backup, Restore and privacy

Backup files use a versioned envelope whose file-format version is independent from the IndexedDB schema version:

```text
format
formatVersion
databaseSchemaVersion
exportedAt
settings
data
```

Restore is replace-all rather than merge. The complete backup is parsed and validated before any persistent write. Validation covers current store/field shapes, canonical required/optional field rules, bounded/non-empty text semantics, the same Money/quantity upper bounds used by normal writes, supported reminders, a two-decimal global default, legacy-preservable trip currencies, primary and unique keys, canonical normalized-label uniqueness, all 24 reference edges, required TripMoneySettings, cross-trip relationship constraints, Document ownership, convenience-entity lifecycle and backed-up settings. Duplicate Person and Place labels remain valid because identity is record-ID based. A valid restore clears and rewrites all 19 canonical user-data stores plus the default-currency metadata inside one IndexedDB transaction. Failure aborts the transaction and preserves the previous database.

Manual JSON backup is plaintext and user-initiated. Ayana performs no cloud upload. Any future automatic cloud backup must encrypt the payload or require explicit plaintext opt-in; silent raw-data synchronization is outside the privacy contract. Local IndexedDB encryption is not currently required.

## Temporal data policy

Every Trip stores an explicit IANA timezone. Itinerary events inherit that timezone unless an event-level override is present. Task deadlines and Journal/Encounter/PlaceVisit occurrence timestamps are stored as UTC instants converted from local civil time using the owning Trip timezone; they do not duplicate the timezone field. `createdAt` and `updatedAt` remain absolute UTC system timestamps.

Travel, Today, Trip Status, Return and Money date-boundary selectors use Trip-local dates. Quick Expense defaults and Travel Habit mutations also use the Trip-local operational date rather than the device date. Itinerary grouping/edit/display uses the event's effective timezone.

## Document data policy

Every Document has a valid `kind` and explicit lifecycle. `reusable=true` records are global and omit `tripId`; `reusable=false` records require `tripId` and are owned by that Trip. More → Documents creates reusable records by default. Itinerary creates a trip-owned `kind=other` record only when no reusable or same-trip title match exists. Inbox explicitly chooses reusable or trip scope. Itinerary relationships remain `documentIds[]`; no join store or media storage is introduced. For legacy data, a `ticket` or `booking` referenced by exactly one Trip is inferred as trip-owned during the corrective migration; ambiguous or multi-trip records remain reusable.

## Routing

Canonical hash routes:

```text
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
```

The obsolete bare `#/trip/:id` alias is not supported. `Application.ROUTE_VOCABULARY` owns route identifiers; UI metadata decorates those identifiers with labels/descriptions.

## UI composition

Trips is separated into:

- TripManagementController
- TripsListScreen
- TripWorkspaceScreen

TripWorkspaceScreen composes Plan, Travel, Return, Remember and Money controllers.

MoreScreen is a navigation shell over bounded Item Library, People, Documents, Export and Settings controllers. The intent is responsibility separation without micro-component fragmentation.

## Presentation contract

`styles.css` is the sole presentation source of truth for semantic design tokens, responsive breakpoints, touch/coarse-pointer behaviour, safe areas, reduced motion, forced colours/high contrast and component styling.

JavaScript Presentation code owns runtime theme preference/application only. There is no parallel presentation manifest.

Accessibility/mobile invariants include visible keyboard focus, route/dialog focus management, safe-area handling, mobile form sizing, coarse-pointer targets, narrow/high-zoom reflow, reduced motion and forced-colours handling.

## Current architecture re-audit

The de novo Programme 16 audit identified two residual architecture gaps: focused module mutations could leave the shared Trip header/instruments stale, and focused Itinerary reads still composed `MoneyService.catalog()`. Phase 17.10 closes both gaps.

Shared derived invalidation is owned by `TripWorkspaceScreen`; lifecycle transitions use one canonical workspace snapshot; focused Itinerary reads use a dedicated snapshot profile with no MoneyService dependency. The remaining higher-fan-in coordinators are deliberate composition boundaries rather than domain/service leakage. No rewrite, framework migration, global state framework, backend, migration registry or compatibility layer is warranted.

Phase 17.18 closes the comprehensive regression/certification pass. Phase 17.19 closes the remaining architecture contract: exported Presentation classes have small explicitly typed public surfaces; Data owns nominal persisted-record contracts with explicit adapters to Domain entities; Application snapshots/read models remain distinct; and Domain owns the Connected Data ports required before 18.x.

Current Connected Data ports are `AttachmentStorage`, `BackupCodec`, `BackupDestination`, `BackupEncryption`, `CheckpointRepository` and `StorageHealthProvider`. Existing local JSON backup, browser-download and storage-health capabilities satisfy the relevant ports. No Drive, OPFS attachment store, encryption engine or checkpoint store is implemented by 17.19.


## Phase 17.12 TypeScript source foundation

The repository previously retained only the generated browser runtime even though Ayana's intended engineering direction was TypeScript. Phase 17.12 restores a canonical TypeScript build without changing runtime behavior or the v15 persistence contract.

```text
src/app.ts
   ↓ TypeScript 7.0.2
app.js
   ↓
browser
```

`app.js` remains checked in as the browser-ready artifact so direct-file use remains available. CI installs the pinned compiler, rebuilds `app.js`, and then runs the existing architecture and IndexedDB transaction regressions.

The recovered source is temporarily one `@ts-nocheck` TypeScript compilation unit because the original typed declarations/modules are not present in repository history. This is a migration boundary, not the desired end state. Future refactoring should split the canonical source along the existing Data → Application → Presentation → Bootstrap boundaries, introduce explicit types at those boundaries, and remove suppression incrementally. New substantial infrastructure should be authored as typed TypeScript rather than added to the generated-style monolith.

No Study Director attachment/cloud donor code is incorporated in this phase.


### TypeScript 7 build contract

TypeScript 7 removes the legacy `module: "none"` and `outFile` modes. Ayana therefore compiles the current single canonical source with `module: "preserve"` into a temporary `.build/` directory, then promotes the single emitted file to root `app.js`. This preserves the existing direct-open runtime while keeping the compiler configuration compatible with TypeScript 7.


## Phase 17.13 TypeScript build/module foundation

Phase 17.13 replaces the single transitional TypeScript compilation unit with a real ES-module source foundation:

```text
src/main.ts
  ├─ src/domain/*        strict, canonical domain primitives
  └─ src/legacy/app.ts   temporary recovered runtime boundary
          ↓
   TypeScript 7.0.2 strict typecheck
          ↓
      esbuild 0.28.2
          ↓
        app.js
```

The browser distribution remains one generated `app.js` consumed by the unchanged `index.html`. The runtime still exposes the historical `TravelCompanion` global explicitly so existing QA and direct-file behavior remain compatible during staged extraction.

Strictness is now the default for the source tree. `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, and `noImplicitReturns` are enabled globally. Only `src/legacy/app.ts` retains `@ts-nocheck`.

The initial domain contracts mirror the current v15 canonical records and constrained values; they do not introduce schema or persistence changes. Data behavior remains in the legacy boundary until Phase 17.14 extracts it into typed Data modules.


## Phase 17.14 Data conversion

Ayana's Data layer is now strict modular TypeScript under `src/data/`:

```text
src/domain/*
      ↓
src/data/schema.ts
src/data/database.ts
src/data/integrity.ts
src/data/repositories.ts
src/data/backup.ts
      ↓
temporary legacy Data namespace adapter
      ↓
Application / UI
```

The database remains `travel-companion` v15. Current stores, indexes, atomic transaction semantics, referential/invariant analysis and backup persistence remain authoritative. The former Data implementation has been removed from the legacy monolith.

Per the current development decision, historical v10→v15 persisted-shape migrations and legacy compatibility transforms are not part of the new Data layer. `onupgradeneeded` now ensures only the current v15 physical schema. Application/UI conversion remains deferred to Phases 17.15–17.17.


## Phase 17.15 Application conversion

The Application layer has been extracted from the recovered runtime into `src/application/`:

```text
src/domain/*
      ↓
src/data/*
      ↓
src/application/contracts.ts
src/application/foundation.ts
src/application/snapshots.ts
src/application/services.ts
src/application/router.ts
      ↓
temporary Application namespace adapter
      ↓
Presentation / Bootstrap
```

Application responsibilities now outside the suppression boundary include storage-status orchestration, record/text/temporal helpers, snapshot profiles/loaders, selectors, Trip read models, lifecycle services, Inbox, Money, resource services, backup application orchestration, and hash routing.

The stable snapshot boundary is explicitly typed: `TripSnapshot`, `TripSnapshotProfile`, `TripSnapshotRepositories`, lifecycle and route contracts consume the canonical Domain/Data types. The recovered implementations still contain explicit `any` at internal transitional seams where preserving behavior was safer than inventing types during extraction; these are compiler-visible (not `@ts-nocheck`) and are cleanup debt for the strict-closure/refinement passes, not a hidden suppression boundary.

`src/legacy/app.ts` now contains Presentation and Bootstrap only. The temporary `TravelCompanion.Application` adapter remains solely so the not-yet-converted Presentation/Bootstrap code can consume the extracted modules without a simultaneous UI rewrite.


## Phase 17.16 Presentation conversion

Ayana's Presentation layer is now modular TypeScript under `src/presentation/`:

```text
src/domain/*
      ↓
src/data/*
      ↓
src/application/*
      ↓
src/presentation/
  contracts.ts
  kernel.ts
  navigation.ts
  primitives.ts
  format.ts
  emphasis.ts
  today.ts / inbox.ts / more.ts
  preparation.ts / tasks.ts / packing.ts
  itinerary.ts / goals-habits.ts
  plan.ts / travel.ts / return.ts / remember.ts
  money.ts / trips.ts / shell.ts
      ↓
temporary Presentation namespace adapter
      ↓
Bootstrap
```

Presentation responsibilities outside the suppression boundary now include theme handling, route presentation metadata, escaping/feedback/accessibility helpers, formatting, Today and Inbox screens, More/resource forms, Money UI, all trip lifecycle controllers, trip management/list/workspace screens, and AppShell route rendering.

Stable Presentation boundaries are explicit through `PresentationKernelContract`, `AppShellDependencies` and `PresentationRoute`. Recovered UI implementations retain explicit `any` at internal transitional seams where behavior-preserving extraction is preferable to speculative type reconstruction. They remain compiler-visible and use no `@ts-nocheck`.

`src/legacy/app.ts` now contains Bootstrap composition/startup only. Phase 17.17 removes that final suppression boundary and temporary namespace adapters.


## Phase 17.17 Bootstrap + strict closure

The staged JavaScript-to-TypeScript migration is now structurally closed:

```text
src/main.ts
    ↓
src/bootstrap.ts
    ↓
┌───────────────────────────────┐
│ Data → Application → Presentation │
└───────────────────────────────┘
    ↓
AppShell.mount()
```

`src/bootstrap.ts` is the sole composition root. It constructs repositories, read models, application services and Presentation dependencies directly through ES-module imports. `src/main.ts` only installs startup.

The old runtime compatibility structures are removed from canonical source:

- no `src/legacy/app.ts`;
- no `src/application/namespace.ts`;
- no `src/presentation/namespace.ts`;
- no `legacyDataNamespace`, `legacyApplicationNamespace`, `legacyUiNamespace` or `legacyPresentationNamespace`;
- no mutable `TravelCompanion` global;
- no recovered source namespace/IIFE registration wrappers;
- no `@ts-nocheck` or broad `@ts-ignore`.

The browser distribution intentionally remains a single classic `app.js` generated by esbuild with IIFE output format. That wrapper is a build artifact used to preserve direct-file execution; it is not part of the source architecture and exposes no historical namespace global.

For regression tests that need direct access to Data/Application/Presentation exports, the build also emits a QA-only ES-module bundle under `.build/qa-runtime.mjs`. It is ignored by Git and is not part of the browser distribution.

Application service constructor dependencies and externally callable method boundaries are explicitly typed. Internal implementation `any` annotations inherited from recovery remain compiler-visible cleanup debt for Phase 17.18, especially inside selectors/helpers and Presentation implementation details.


## Phase 17.18 full regression / architecture cleanup

Phase 17.18 is the final cleanup/certification pass over the modular TypeScript architecture. It does not introduce a framework, runtime dependency, service worker, manifest, backend or persistence-version change.

The compiler now rejects unused locals and parameters. Stale compatibility exports are removed, permissive `[key: string]: any` class escape hatches are prohibited across Application and Presentation, and stable router/controller/service dependency boundaries are typed. Residual explicit `any` is confined to implementation-local recovered seams where DOM/event or selector shapes remain intentionally dynamic; it is no longer used as a class-wide structural escape hatch.

Canonical full QA is:

```text
npm run test:full
  ├─ strict TypeScript + dead-code checks
  ├─ generated app.js build/syntax
  ├─ Phase 17.11–17.17 cumulative regressions
  ├─ Phase 17.18 dependency/architecture/schema/backup regression
  └─ direct-file headless Chromium + real IndexedDB route/persistence smoke
```

CI additionally verifies that rebuilding leaves checked-in `app.js` unchanged.

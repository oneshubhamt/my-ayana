# Phase 17.18 — Full regression / architecture cleanup

## Objective

Close the TypeScript migration programme with a comprehensive cleanup and certification pass over the existing product. Preserve product behavior, direct-file operation, IndexedDB schema v15 and the established Data → Application → Presentation → Bootstrap architecture.

## Audit findings and completed work

### Dead-code and type architecture

- Enabled `noUnusedLocals` and `noUnusedParameters` in the strict compiler contract.
- Removed compiler-detected stale imports/locals/parameters.
- Removed unused compatibility aliases including `TripLike`, `WorkItemLike`, `InboxItemLike`, `ReferentialIntegrity` and `BackupValidation`.
- Removed class-wide `[key: string]: any` escape hatches from Application and Presentation.
- Tightened stable router, storage, snapshot, read-model, formatting/navigation, screen/controller and branded-ID boundaries where runtime shapes are known.
- Added explicit exported contracts for foundation helpers, Trip selectors/read models, router results, navigation/formatting helpers and top-level screen mounts.
- Removed the duplicate `RouteVocabulary` compatibility export; `ROUTE_VOCABULARY` is the single canonical route vocabulary.
- Added a permanent programme-closure QA gate that rejects exported `any` helper/function boundaries, class-wide `any` index signatures, TypeScript suppression directives and reintroduced recovered namespace globals.
- Kept remaining implementation-local `any` only at dynamic recovered selector/DOM/rendering seams rather than inventing speculative types.

### Dependency audit

- Runtime npm dependency count remains zero.
- Development dependencies remain exactly pinned to TypeScript and esbuild; `package-lock.json` locks the complete development dependency graph and CI installs it with `npm ci`.
- Browser distribution remains one generated classic `app.js`.
- No framework, service worker, PWA manifest, backend or new state-management/runtime layer was introduced.

### Persistence and schema QA

Phase 17.18 QA verifies:

- fresh current-schema creation;
- all canonical stores;
- critical unique indexes;
- partial-schema reconciliation;
- removal of obsolete indexes during reconciliation;
- preservation of existing store records during structural reconciliation;
- current backup validation;
- rejection of stale schema-version backups;
- rejection of unknown backup stores;
- rejection of dangling referential data;
- all pre-existing atomic write/rollback/health-check regressions.

Historical v10→v15 persisted-shape transformations remain intentionally absent from the current TypeScript Data layer. The supported upgrade behavior is current-schema structural reconciliation; future data transforms require an explicit future schema transition.

### Browser QA

The full suite launches real headless Chromium against the checked-in direct-file distribution. It waits for asynchronous route settlement through the Chrome DevTools Protocol rather than snapshotting an in-flight DOM.

Coverage includes:

- Trips, Today, Inbox and all More sections;
- fresh empty states and invalid-form error handling;
- real IndexedDB v15 creation and critical index inspection;
- Trip creation, editing and deletion through the actual UI;
- browser Back/Forward and switching between multiple Trips;
- short-trip and extended-stay presentation behavior;
- Trip Plan, Travel, Return, Remember and Money routes;
- real Preparation and Packing UI creation;
- the full Packing lifecycle through `Need → Ready → Packed → With me → Return packed → Home`;
- acquired-during-trip item behavior;
- cross-trip Global Today aggregation and automatic derived-surface refresh after source mutation;
- past-trip filtering and viewing;
- Inbox capture/delete through the UI;
- real JSON export invocation and filename/content checks;
- phone-width responsive overflow checks;
- native keyboard activation, dialog focus entry, Escape close and focus restoration;
- deleted/missing Trip and invalid-route recovery;
- route-settlement performance budgets;
- persistence of UI-created data after a full page reload.

A deterministic Application-layer CRUD/lifecycle matrix complements the browser regression and covers Trip, Preparation, Task, Packing, Goal, Habit, Itinerary, Journal, Encounter, PlaceVisit, Money, Item Library, People, Documents, Settings and Inbox create/read/update/delete or lifecycle transitions.

The harness uses Node 20's built-in experimental WebSocket client and adds no package dependency.

## Canonical verification

```bash
npm test
npm run qa:browser
npm run test:full
```

`npm run test:full` is the canonical Phase 17.18 certification command and is what CI runs. CI also rebuilds and verifies that checked-in `app.js` is current.

## Closure criteria

Phase 17.18 is complete only when:

1. strict typecheck and compiler dead-code checks pass;
2. all cumulative Phase 17.11–17.17 regressions pass;
3. Phase 17.18 architecture/dependency/persistence checks pass;
4. exported TypeScript programme-boundary closure checks pass;
5. deterministic Application CRUD/lifecycle regression passes;
6. UI-driven direct-file Chromium/IndexedDB full regression passes;
7. generated `app.js` is unchanged after the canonical build;
8. documentation describes the actual current schema and QA contract.

No further migration phase is implied by this pass.

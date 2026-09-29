# Phase 17.18 — Full regression / architecture cleanup

## Objective

Close the TypeScript migration programme with a comprehensive cleanup and certification pass over the existing product. Preserve product behavior, direct-file operation, IndexedDB schema v15 and the established Data → Application → Presentation → Bootstrap architecture.

## Audit findings and completed work

### Dead-code and type architecture

- Enabled `noUnusedLocals` and `noUnusedParameters` in the strict compiler contract.
- Removed compiler-detected stale imports/locals/parameters.
- Removed unused compatibility aliases including `TripLike`, `WorkItemLike`, `InboxItemLike`, `ReferentialIntegrity` and `BackupValidation`.
- Removed class-wide `[key: string]: any` escape hatches from Application and Presentation.
- Tightened stable router, storage, snapshot, screen/controller and branded-ID boundaries where runtime shapes are known.
- Kept remaining implementation-local `any` only at dynamic recovered selector/DOM/rendering seams rather than inventing speculative types.

### Dependency audit

- Runtime npm dependency count remains zero.
- Development dependencies remain exactly pinned to TypeScript and esbuild.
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
- real IndexedDB v15 creation and critical index inspection;
- creation of a real Trip record in IndexedDB;
- Trip Plan, Travel, Return, Remember and Money routes;
- route titles and error-state absence;
- persisted Trip visibility after a full page reload.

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
4. direct-file Chromium/IndexedDB smoke QA passes;
5. generated `app.js` is unchanged after the canonical build;
6. documentation describes the actual current schema/migration and QA contract.

No further migration phase is implied by this pass.

# Phase 17.19 — Architectural completion

## Objective

Close the three architectural gaps found by the de novo audit of the complete TypeScript conversion programme without changing product behavior or implementing Connected Data features.

Historical persisted-shape migration compatibility remains intentionally out of scope because Ayana is a new application.

## Completed work

### Presentation boundary typing

- Every exported Presentation class now has a deliberately small public surface.
- Public controller/screen methods have explicit parameter and return types.
- DOM delegation boundaries use concrete `HTMLElement`, `Element`, `HTMLInputElement`, `HTMLFormElement`, `Event` and route/read-model types.
- Shared trip-derived refresh callbacks use `TripDataChangedHandler`.
- Implementation-only rendering, form, CRUD and dialog helpers are private or file-internal.
- More section controllers are file-internal; `MoreScreen` is the exported screen boundary.
- Phase 17.19 QA scans every exported Presentation class and rejects public `any` fields, parameters or return boundaries.

### Persisted/domain/read-model separation

- Domain owns `DomainEntityMap`; it no longer defines persistence record types.
- Data owns nominal `PersistedUserRecordMap` records.
- `PersistedRecordAdapters` provide explicit `toDomain` / `toPersisted` crossings.
- Generic and specialized repositories adapt IndexedDB records into Domain entities on reads and Domain entities into persisted records on writes.
- The current v15 persisted shape remains intentionally isomorphic to the Domain shape; the nominal boundary exists so a future persisted schema may diverge without redefining the application contract.
- `TripSnapshot`, `PlanReadModel` and `TripWorkspaceReadModel` remain distinct Application/read-model contracts.

### Connected Data ports before 18.x

Domain now defines Ayana-facing ports for:

- `AttachmentStorage`
- `BackupCodec`
- `BackupDestination`
- `BackupEncryption`
- `CheckpointRepository`
- `StorageHealthProvider`

Existing local capabilities are adapted to these ports:

- `JsonBackupCodec` implements `BackupCodec`;
- `BrowserDownloadBackupDestination` implements `BackupDestination`;
- `StorageInfoRepository` implements `StorageHealthProvider`;
- `BackupService` depends on `BackupCodec`;
- `StorageStatusService` depends on `StorageHealthProvider`;
- Bootstrap composes the local implementations.

17.19 intentionally does **not** implement OPFS attachment storage, Drive synchronization, backup encryption, or checkpoint persistence. Those are 18.x feature concerns.

## Verification

The pre-existing cumulative suite remains unchanged and is still executed through:

```bash
npm run test:full
```

Phase 17.19 adds, rather than substitutes, its architectural closure assertions:

```bash
npm run qa:17.19
npm run test:programme
```

`npm run test:programme` runs the complete pre-existing full suite first, then the Phase 17.19 architectural checks. CI additionally rebuilds `app.js` and verifies generated-artifact freshness.

## Closure criteria

17.19 is complete only when:

1. every exported Presentation class has no public `any` boundary and only its intended public methods;
2. persisted records are owned by Data and explicitly adapted to/from Domain entities;
3. transient snapshots/read models remain distinct from both persisted and Domain contracts;
4. the six Connected Data ports exist;
5. current local backup/storage implementations cross the appropriate ports;
6. no Drive/OPFS feature implementation is introduced;
7. the unchanged cumulative 17.11–17.18 suite passes;
8. the new 17.19 closure assertions pass;
9. generated `app.js` is current.

After this phase, the TypeScript conversion programme is architecturally complete and 18.x may begin on the stable ports.

# Ayana TypeScript Migration

## Governing end state

Ayana is fully converted only when the canonical application source is modular TypeScript, strict checking passes, generated JavaScript is not hand-edited, the recovered namespace/IIFE structure is gone, and Data/Application/Presentation/Bootstrap boundaries have explicit types.

## Current stage: Phase 17.19 — architectural completion

- `src/main.ts` is the minimal typed browser entry.
- `src/bootstrap.ts` is the typed composition root.
- `src/domain/` contains canonical domain primitives and records.
- `src/data/` contains schema, IndexedDB, transactions, repositories, integrity and backup persistence.
- `src/application/` contains application utilities, snapshots/selectors/read models, services/use cases and routing.
- `src/presentation/` contains presentation primitives, formatting, screens, forms/dialogs, lifecycle controllers, trip screens and AppShell.
- `src/legacy/app.ts` is removed.
- Application and Presentation namespace adapter modules are removed.
- The historical `TravelCompanion` global and recovered mutable namespace/IIFE registration pattern are removed from canonical source.
- Every canonical TypeScript module participates in strict TypeScript 7.0.2 checking.
- Application services use concrete typed constructor dependencies and typed externally callable method boundaries.
- Exported foundation helpers, selector/read-model APIs, router results, formatting/navigation helpers and every exported Presentation controller/screen boundary have explicit contracts.
- The duplicate `RouteVocabulary` compatibility alias is removed; route consumers use the single canonical `ROUTE_VOCABULARY` export.
- There are zero `@ts-nocheck` and broad `@ts-ignore` directives in `src/`.
- esbuild produces root `app.js` for direct-file browser use and a Git-ignored QA-only module bundle for regression instrumentation.
- `package-lock.json` locks the complete pinned development toolchain graph; CI uses `npm ci`.
- Historical persisted-shape migration compatibility remains intentionally out of scope.
- Compiler dead-code enforcement is enabled with `noUnusedLocals` and `noUnusedParameters`.
- Application/Presentation class-wide `any` index signatures are removed; Phase 17.19 additionally rejects public `any` fields, parameters and return boundaries on every exported Presentation class.
- Stale compatibility type/export aliases identified by the audit are removed.
- Domain, persistence and Application/read-model responsibilities are explicit: Domain owns `DomainEntityMap`, Data owns nominal `PersistedUserRecordMap` records plus adapters, and Application owns transient snapshots/read models.
- Domain defines the Connected Data ports required before 18.x; current JSON backup, browser-download and storage-health implementations satisfy those ports without adding Drive/OPFS functionality.
- Full QA includes dependency constraints, current-schema/backup regression, a deterministic Application CRUD/lifecycle matrix, UI-driven direct-file Chromium + IndexedDB regression, and Phase 17.19 architecture assertions.

## Strictness contract

New source must compile under the repository's strict TypeScript configuration. Suppression boundaries and compatibility globals may not be reintroduced.

Phase 17.19 completes the remaining public Presentation boundary work: exported controllers/screens expose only explicitly typed public methods, while implementation-only rendering/CRUD/dialog helpers are private or file-internal. Internal implementation `any` may remain only behind those typed public boundaries. The closure gates prevent public `any`, broad index signatures and historical namespace/suppression escape hatches from returning.

## Migration end state

The staged TypeScript migration is architecturally complete at Phase 17.19. Domain/Data/read-model responsibilities are separated, exported Presentation boundaries are typed, and Connected Data capability ports exist before 18.x. Future work should be feature- or defect-driven rather than another migration stage. New code must preserve the strict/no-unused compiler contract, layer direction, port boundaries, zero runtime dependency footprint and canonical programme QA.

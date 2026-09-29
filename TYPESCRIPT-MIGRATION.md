# Ayana TypeScript Migration

## Governing end state

Ayana is fully converted only when the canonical application source is modular TypeScript, strict checking passes, generated JavaScript is not hand-edited, the recovered namespace/IIFE structure is gone, and Data/Application/Presentation/Bootstrap boundaries have explicit types.

## Current stage: Phase 17.18 — regression and architecture cleanup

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
- Exported foundation helpers, selector/read-model APIs, router results, formatting/navigation helpers and top-level screen mounts have explicit contracts.
- The duplicate `RouteVocabulary` compatibility alias is removed; route consumers use the single canonical `ROUTE_VOCABULARY` export.
- There are zero `@ts-nocheck` and broad `@ts-ignore` directives in `src/`.
- esbuild produces root `app.js` for direct-file browser use and a Git-ignored QA-only module bundle for regression instrumentation.
- `package-lock.json` locks the complete pinned development toolchain graph; CI uses `npm ci`.
- Historical persisted-shape migration compatibility remains intentionally out of scope.
- Compiler dead-code enforcement is enabled with `noUnusedLocals` and `noUnusedParameters`.
- Application/Presentation class-wide `any` index signatures are removed and forbidden by Phase 17.18 QA.
- Stale compatibility type/export aliases identified by the audit are removed.
- Full QA includes dependency constraints, current-schema/backup regression, a deterministic Application CRUD/lifecycle matrix and UI-driven direct-file Chromium + IndexedDB regression coverage across trip switching, short/extended trips, packing lifecycle, derived Today, past trips, export, responsive layout, keyboard/focus behavior, deletion/error recovery and reload persistence.

## Strictness contract

New source must compile under the repository's strict TypeScript configuration. Suppression boundaries and compatibility globals may not be reintroduced.

Phase 17.18 removes every class-wide `[key: string]: any` escape hatch from Application and Presentation and closes the exported helper/read-model/router/presentation boundaries identified by the final audit. Exported Application service boundaries, selector/read-model contracts, routing, composition, formatting/navigation helpers and stable Presentation dependencies are typed. Some implementation-local `any` annotations remain in recovered selector/DOM-event/rendering code where the runtime shape is deliberately dynamic; they remain visible to strict TypeScript and are not suppression boundaries. A programme-closure QA gate prevents exported `any` helper/function surfaces and historical namespace/suppression escape hatches from returning.

## Migration end state

The staged TypeScript migration and its final architecture/regression cleanup are complete at Phase 17.18. Future work should be feature- or defect-driven rather than another migration stage. New code must preserve the strict/no-unused compiler contract, module boundaries, zero runtime dependency footprint and canonical full regression QA.

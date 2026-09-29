# Ayana TypeScript Migration

## Governing end state

Ayana is fully converted only when the canonical application source is modular TypeScript, strict checking passes, generated JavaScript is not hand-edited, the recovered namespace/IIFE structure is gone, and Data/Application/Presentation/Bootstrap boundaries have explicit types.

## Current stage: Phase 17.17 — strict closure reached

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
- There are zero `@ts-nocheck` and broad `@ts-ignore` directives in `src/`.
- esbuild produces root `app.js` for direct-file browser use and a Git-ignored QA-only module bundle for regression instrumentation.
- Historical persisted-shape migration compatibility remains intentionally out of scope.

## Strictness contract

New source must compile under the repository's strict TypeScript configuration. Suppression boundaries and compatibility globals may not be reintroduced.

Explicit `any` still exists at recovered internal implementation seams, particularly selector/helper internals and Presentation implementation details. Exported Application service constructor dependencies and callable method boundaries no longer rely on `any`. The remaining annotations stay compiler-visible and are Phase 17.18 cleanup debt.

## Remaining pass

- 17.18 — Full regression / architecture cleanup

17.18 performs the final explicit-any reduction, dead-code/duplication cleanup, dependency review and comprehensive application QA over the now fully modular TypeScript architecture.

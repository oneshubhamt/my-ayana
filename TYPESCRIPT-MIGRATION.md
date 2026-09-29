# Ayana TypeScript Migration

## Governing end state

Ayana is fully converted only when the canonical application source is modular TypeScript, strict checking passes, generated JavaScript is not hand-edited, the recovered namespace/IIFE structure is gone, and Data/Application/Presentation/Bootstrap boundaries have explicit types.

## Current stage: Phase 17.16

- `src/main.ts` is the canonical entry point.
- `src/domain/` contains canonical domain primitives and records.
- `src/data/` contains schema, IndexedDB, transactions, repositories, integrity and backup persistence.
- `src/application/` contains application utilities, snapshots/selectors/read models, services/use cases and routing.
- `src/presentation/` now contains presentation primitives, formatting, screens, forms/dialogs, lifecycle controllers, trip screens and AppShell.
- `src/presentation/contracts.ts` defines typed kernel, AppShell dependency and route-facing boundaries.
- `src/legacy/app.ts` now contains Bootstrap only and is the sole `@ts-nocheck` boundary.
- TypeScript 7.0.2 performs authoritative checking with no emit; esbuild produces root `app.js`.
- Historical persisted-shape migration compatibility remains intentionally out of scope.

## Strictness contract

New modules must compile under the repository's strict TypeScript configuration. No new `@ts-nocheck` or broad `@ts-ignore` boundary is permitted.

Phase 17.16 preserves recovered UI behavior while making every Presentation file compiler-visible. Explicit `any` remains at internal recovered seams; stable Presentation boundaries are typed. Final explicit-any, namespace and dead-code cleanup belongs to 17.17/17.18.

## Remaining passes

- 17.17 — Bootstrap + strict closure
- 17.18 — Full regression/architecture cleanup

17.17 removes the final legacy Bootstrap file, wires composition directly through ES modules, removes the temporary TravelCompanion namespace adapters, and eliminates `@ts-nocheck`. 17.18 then performs explicit-any/dead-code/dependency cleanup and comprehensive QA.

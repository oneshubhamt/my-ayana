# Ayana TypeScript Migration

## Governing end state

Ayana is fully converted only when the canonical application source is modular TypeScript, strict checking passes, generated JavaScript is not hand-edited, the recovered namespace/IIFE structure is gone, and Data/Application/Presentation/Bootstrap boundaries have explicit types.

## Current stage: Phase 17.15

- `src/main.ts` is the canonical entry point.
- `src/domain/` contains canonical domain primitives and records.
- `src/data/` contains schema, IndexedDB, transactions, repositories, integrity and backup persistence.
- `src/application/` now contains application foundation utilities, temporal logic, snapshots/selectors/read models, services/use cases, and routing.
- `src/application/contracts.ts` defines typed snapshot/Data-port/lifecycle/route boundaries.
- `src/legacy/app.ts` now contains Presentation and Bootstrap only and is the sole `@ts-nocheck` boundary.
- TypeScript 7.0.2 performs authoritative checking with no emit; esbuild produces root `app.js`.
- Historical persisted-shape migration compatibility remains intentionally out of scope.

## Strictness contract

New modules must compile under the repository's strict TypeScript configuration. Extracted layers consume canonical Domain/Data contracts rather than duplicate persistence models.

Phase 17.15 deliberately favors behavior-preserving extraction over speculative typing of every recovered local variable. Internal explicit `any` annotations remain visible compiler-checked technical debt; stable Application boundaries are typed. No new `@ts-nocheck` or broad `@ts-ignore` boundary is permitted.

## Remaining passes

- 17.16 — Presentation conversion
- 17.17 — Bootstrap + strict closure
- 17.18 — Full regression/architecture cleanup

17.16 should consume exported Application modules/contracts directly. 17.17 removes the temporary TravelCompanion namespace bridge and the final `@ts-nocheck` file. 17.18 performs the final explicit-any/dead-code/dependency cleanup and comprehensive QA.

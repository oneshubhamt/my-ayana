# Ayana TypeScript Migration

## Governing end state

Ayana is fully converted only when the canonical application source is modular TypeScript, strict checking passes, generated JavaScript is not hand-edited, the recovered namespace/IIFE structure is gone, and Data/Application/Presentation/Bootstrap boundaries have explicit types.

## Current stage: Phase 17.14

- `src/main.ts` is the canonical entry point.
- `src/domain/` contains strict canonical domain primitives and record contracts.
- `src/data/` contains strict schema, IndexedDB, transaction, repository, integrity and backup persistence modules.
- `src/legacy/app.ts` now contains only Application/UI/Bootstrap and remains the sole temporary `@ts-nocheck` boundary.
- TypeScript 7.0.2 performs authoritative strict checking with no emit.
- esbuild 0.28.2 bundles `src/main.ts` to the browser-ready root `app.js`.
- IndexedDB remains at the current v15 schema.
- Historical persisted-shape migration compatibility is intentionally out of scope.

## Strictness contract

New modules must pass the repository's strict compiler settings. Do not add new `@ts-nocheck` or broad `@ts-ignore` suppressions. Extracted layers must consume the canonical types in `src/domain/` rather than create parallel record models.

## Remaining passes

- 17.15 — Application conversion
- 17.16 — Presentation conversion
- 17.17 — Bootstrap + strict closure
- 17.18 — Full regression/architecture cleanup

Phase 17.15 must consume the strict Data repository/API contracts rather than reach into IndexedDB directly.

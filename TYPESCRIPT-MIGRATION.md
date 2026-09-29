# Ayana TypeScript Migration

## Governing end state

Ayana is fully converted only when the canonical application source is modular TypeScript, strict checking passes, generated JavaScript is not hand-edited, the recovered namespace/IIFE structure is gone, and Data/Application/Presentation/Bootstrap boundaries have explicit types.

## Current stage: Phase 17.13

- `src/main.ts` is the canonical entry point.
- `src/domain/` contains strict shared/domain primitives.
- `src/legacy/app.ts` contains the recovered runtime and is the only temporary `@ts-nocheck` boundary.
- TypeScript 7.0.2 performs authoritative type checking with no emit.
- esbuild 0.28.2 bundles `src/main.ts` to the browser-ready root `app.js`.
- `index.html` continues to load the single generated `app.js` artifact.
- The IndexedDB v15 contract and current runtime behavior are unchanged.

## Strictness contract

New modules must pass the repository's strict compiler settings. Do not add new `@ts-nocheck` or broad `@ts-ignore` suppressions.

## Remaining passes

- 17.14 — Data conversion
- 17.15 — Application conversion
- 17.16 — Presentation conversion
- 17.17 — Bootstrap + strict closure
- 17.18 — Full regression/architecture cleanup

Phase 17.14 must consume the canonical domain contracts from `src/domain/` rather than create parallel record definitions.

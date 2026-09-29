# Phase 17.13 — TypeScript Build/Module Foundation

## Objective

Establish a real modular TypeScript build before extracting application behavior.

## Contract

- `src/main.ts` is the canonical entry.
- `tsc` is strict and typecheck-only.
- esbuild produces the single browser-ready root `app.js`.
- `index.html` remains directly runnable against that artifact.
- `src/legacy/app.ts` is the only temporary `@ts-nocheck` boundary.
- New modules must be strict TypeScript.
- IndexedDB remains v15 and runtime behavior is unchanged.

## Implemented

- ES-module composition root.
- Recovered runtime isolated under `src/legacy/`.
- Branded IDs and date/time/currency primitives.
- Canonical record interfaces/unions for all 19 user-data record families.
- Typed persisted user-store map.
- TypeScript 7.0.2 strict checking plus esbuild 0.28.2 bundling.
- Dedicated Phase 17.13 structural QA.

## Deferred

Data implementation extraction, repository typing, application services, presentation, and bootstrap decomposition remain Phases 17.14–17.17. Study Director donor code remains paused.

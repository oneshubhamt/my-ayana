# Ayana TypeScript Source Migration

## Purpose

Ayana was intended to be developed in TypeScript, but the repository only retained the generated browser runtime `app.js`. This pass restores a canonical TypeScript source and build pipeline without changing product behavior, routes, persistence, schema, or UI.

## Contract

- `src/app.ts` is the canonical application source.
- `app.js` remains the browser-ready generated runtime so Ayana can still be opened directly from `index.html`.
- TypeScript 5.8.3 is pinned as the development compiler.
- CI builds from `src/app.ts` before running the existing regression suite.
- IndexedDB remains database version 15; no schema or migration change is part of this pass.
- No Study Director donor code is imported in this pass.

## Transitional compatibility boundary

The recovered source begins with `// @ts-nocheck`. This is deliberate and temporary: the previous repository contains emitted JavaScript rather than the original typed source declarations. Treating the emitted bundle as strict TypeScript immediately would create large volumes of artificial declaration work and risk behavior changes.

The migration therefore proceeds in two layers:

1. **Canonicalization:** completed by this pass — TypeScript source, compiler, build and CI become authoritative.
2. **Typing/modularization:** subsequent passes split Data/Application/Presentation/Bootstrap into source modules, introduce explicit types at stable boundaries, and remove `@ts-nocheck` incrementally until strict checking is practical.

No new feature development should deepen the monolithic generated-source debt. New substantial modules should be authored as typed TypeScript and integrated through the canonical source tree.

## Verification

A pass is acceptable only if:

- `npm run build` succeeds;
- generated `app.js` parses;
- the existing architecture regression suite passes;
- the actual IndexedDB transaction suite passes;
- direct-open `index.html` compatibility is retained.

# Phase 17.17 — Bootstrap + Strict Closure

## Objective

Close Ayana's staged TypeScript conversion by making Bootstrap a normal typed composition root and deleting the recovered compatibility runtime architecture.

## Contract

- `src/main.ts` is a minimal browser entry.
- `src/bootstrap.ts` owns dependency construction and startup installation.
- Data, Application and Presentation are consumed through direct ES-module imports.
- No legacy runtime file or mutable compatibility namespace remains.
- No canonical source file uses `@ts-nocheck` or broad `@ts-ignore`.
- Strict TypeScript remains enabled across `src/**/*.ts`.
- The browser distribution remains one generated classic `app.js` for direct-file use.
- Existing product behavior, route semantics and IndexedDB v15 behavior remain unchanged.
- Study Director donor work remains paused.

## Implemented

- direct Data/Application/Presentation ES-module barrels;
- acyclic Application dependency graph with `ItemCategories` moved into foundation;
- Presentation direct imports replacing `UI.*` registration;
- typed Application service constructor dependencies and externally callable method boundaries;
- typed `composeAyana()` dependency composition root;
- typed `installAyana()` startup;
- removal of `src/legacy/app.ts`;
- removal of Application/Presentation namespace adapter modules;
- removal of the `TravelCompanion` runtime global;
- QA-only ES-module runtime for regression instrumentation;
- cumulative QA updated to test direct modules rather than compatibility globals.

## Deliberate non-goal

Recovered internal explicit `any` annotations are not all eliminated in this pass. Application service dependency/public-call boundaries are typed; remaining implementation-local annotations stay compiler-visible and are targeted by 17.18 cleanup.

## Verification

Completion requires strict TypeScript build, browser bundle generation, zero suppression/global/IIFE-source checks, existing architecture and transaction regressions, all previous conversion QA, dedicated 17.17 strict-closure QA, and generated-artifact freshness.

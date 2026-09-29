# Phase 17.15 — Application Conversion

## Objective

Extract Ayana's Application layer into modular TypeScript: services/use cases, shared application utilities, temporal logic, snapshot loading, selectors/read models, and routing.

## Contract

- Domain and Data remain authoritative lower layers.
- Application code does not move persistence logic out of `src/data/`.
- `src/application/contracts.ts` owns stable Application boundary types.
- All Application files participate in strict TypeScript checking; none may use `@ts-nocheck`.
- Existing product behavior, routes and IndexedDB v15 semantics remain unchanged.
- Presentation and Bootstrap remain deferred.
- Study Director donor work remains paused.

## Implemented

- application foundation utilities and storage-status orchestration;
- temporal/date/currency helpers;
- Trip snapshot profiles and typed repository port contract;
- Trip selectors and Trip read models;
- preparation/task/goals/habits/packing/itinerary/travel/today/return/remember services;
- Trip, Inbox, Money, item/person/document/settings/backup application services;
- hash router and route vocabulary;
- module exports plus a temporary namespace adapter for Presentation/Bootstrap.

## Transitional debt

The recovered service/selectors implementation contains explicit `any` annotations at internal seams to preserve behavior during extraction. These are compiler-visible and are not suppression directives. Stable snapshot/Data-port/lifecycle/route contracts are explicitly typed. Final explicit-any and namespace cleanup belongs to strict closure / Phase 17.18.

## Verification

Completion requires strict typecheck, successful bundle, existing architecture and transaction regressions, Phase 17.13/17.14 QA, dedicated 17.15 structural QA, and generated-artifact freshness.

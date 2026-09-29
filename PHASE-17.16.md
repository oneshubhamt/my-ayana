# Phase 17.16 — Presentation Conversion

## Objective

Extract Ayana's Presentation layer into modular TypeScript: controllers, screens, forms, dialogs, formatting, accessibility/presentation primitives, and presentation-side route rendering.

## Contract

- Domain, Data and Application remain authoritative lower layers.
- Presentation consumes exported Application contracts/services rather than persistence directly.
- Every `src/presentation/` file participates in strict TypeScript checking and uses no `@ts-nocheck`.
- Existing product behavior, route semantics and IndexedDB v15 behavior remain unchanged.
- Bootstrap composition/startup remains deferred to 17.17.
- Study Director donor work remains paused.

## Implemented

- presentation kernel/theme handling;
- route presentation metadata and navigation icons;
- escaping, feedback, accessibility and dialog helpers;
- date/time/currency/status formatting;
- Today and Inbox screens;
- More resource/settings/export forms and dialogs;
- Money controller;
- preparation/tasks/packing/itinerary/goals-habits controllers;
- Plan/Travel/Return/Remember controllers;
- Trip management, list and workspace screens;
- AppShell route rendering/navigation;
- typed kernel/AppShell/route-facing contracts;
- temporary Presentation/UI namespace adapter for Bootstrap only.

## Transitional debt

Recovered UI internals still use explicit `any` annotations at behavior-sensitive seams. These are compiler-visible, not suppression directives. The final namespace and broad explicit-any cleanup is reserved for 17.17/17.18.

## Verification

Completion requires strict typecheck, successful bundle, existing architecture/transaction/Foundation/Data/Application QA, dedicated Presentation QA, and generated-artifact freshness.

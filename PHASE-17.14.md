# Phase 17.14 — Data Conversion

## Objective

Extract Ayana's complete Data layer from the recovered runtime into strict modular TypeScript while preserving the current v15 product/data contract.

## Contract

- `src/data/` is the sole canonical Data implementation.
- All Data modules compile under the repository's strict TypeScript settings.
- The existing IndexedDB database remains `travel-companion` version 15.
- Current store/index definitions, atomic write semantics, integrity rules, repositories and backup format remain authoritative.
- Historical migration compatibility is intentionally out of scope.
- `src/legacy/app.ts` retains only Application/UI/Bootstrap code and consumes Data through a temporary namespace adapter.
- No Study Director donor code is introduced.

## Implemented

- `schema.ts` — current store/index schema and Data constants.
- `database.ts` — IndexedDB access, transactions, rollback/failure hygiene and aggregate operations.
- `integrity.ts` — reference, uniqueness, ownership, cross-trip and convenience-entity integrity analysis.
- `repositories.ts` — typed entity/trip-scoped and specialized repositories.
- `backup.ts` — current-format backup validation, export and atomic replace persistence.
- `index.ts` — module exports plus the temporary legacy namespace adapter.
- Legacy Data implementation removed from `src/legacy/app.ts`.

## Deliberately omitted

Historical v10→v15 upgrade transforms and compatibility aliases beyond the temporary runtime namespace bridge are not carried into the new Data layer.

## Verification

Completion requires:

- strict TypeScript typecheck;
- successful esbuild bundle;
- Phase 17.13 foundation QA;
- Phase 17.14 structural Data QA;
- existing architecture regression suite;
- existing actual IndexedDB transaction/failure-hygiene suite.

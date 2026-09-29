# Ayana

Ayana is a local-first personal travel operating system for planning, travelling, returning, and preserving the useful record of a trip or extended stay.

## Run locally

No server, account, package install, or build step is required for normal use.

1. Download or clone the repository.
2. Open `index.html` in a modern browser.
3. Ayana stores structured application data locally in IndexedDB.

The app intentionally uses hash-based navigation so the browser-ready build works when opened directly from local files.

## Current release

**Phase 17.19 — Architectural completion**

This phase closes the remaining architectural TypeScript boundaries without changing product behavior, routes, IndexedDB v15, or data semantics.

- compiler dead-code checks (`noUnusedLocals` / `noUnusedParameters`) are enforced;
- stale compatibility aliases and permissive class index signatures are removed;
- every exported Presentation controller/screen boundary is explicitly typed and implementation-only helpers are private or file-internal;
- runtime dependencies remain zero; the exactly pinned TypeScript + esbuild development toolchain is lockfile-backed and CI installs it with `npm ci`;
- Data owns nominal persisted-record contracts and explicit persisted↔Domain adapters; snapshots/read models remain Application contracts;
- Ayana-facing Connected Data ports exist for attachment storage, backup codec/destination/encryption, checkpoints and storage health, while Drive/OPFS features remain deferred to 18.x;
- current-schema reconciliation, backup validation and atomic persistence regressions are part of canonical QA;
- direct-file Chromium QA exercises UI Trip CRUD, switching, short/extended behavior, packing lifecycle, derived Today, past-trip access, Inbox, export, responsive/mobile layout, keyboard/focus behavior, deletion/error recovery, all Trip lifecycle routes, Money, real IndexedDB v15 and persistence across reload;
- a deterministic Application regression matrix covers the major CRUD/lifecycle service families;
- esbuild still generates one classic root `app.js` so direct-file use remains intact.

## Product structure

Application level:

`Trips · Today · Inbox · More`

Inside a trip:

`Plan · Travel · Return · Remember`

Money is a cross-cutting trip workspace. Short trips and extended stays share one schema and feature architecture; trip kind changes emphasis rather than creating a second data model.

## Data model principles

Permanent entities and trip-specific records remain separate where useful:

- `Item` → `TripItem`
- `Person` → `Encounter`
- `Place` → `PlaceVisit`

Identity is record-ID based. Today, Trip Status, warnings, and summaries are derived rather than persisted as duplicate state.

Structured data lives in IndexedDB in the `travel-companion` database. The current schema is version 15.

## QA

Normal browser use still has no runtime dependency or build step. Development uses Node.js 20+ and the pinned TypeScript 7.0.2 compiler.

```bash
npm ci
npm test
npm run test:full
npm run test:programme
```

`npm test` strictly type-checks the canonical multi-module `src/` tree with TypeScript 7.0.2, bundles `src/main.ts` with esbuild, then runs syntax and regression checks against the generated root `app.js`.

`npm test` runs the cumulative Phase 17.11–17.18 syntax, architecture, transaction, TypeScript-layer, strict-closure and persistence regression checks. `npm run test:full` adds real headless-Chromium direct-file and IndexedDB QA. `npm run test:programme` runs that unchanged full suite and then the Phase 17.19 architectural-completion checks; CI runs the programme command.

## Architecture documentation

- [`ARCHITECTURE.md`](ARCHITECTURE.md) — current product and engineering architecture.
- [`DATA-ARCHITECTURE-17.11.md`](DATA-ARCHITECTURE-17.11.md) — persistence/data contract lineage.
- [`PATCH-VERIFICATION-17.11.md`](PATCH-VERIFICATION-17.11.md) — Phase 17.11 verification record.
- [`PHASE-17.18.md`](PHASE-17.18.md) — regression/cleanup certification record.
- [`PHASE-17.19.md`](PHASE-17.19.md) — architectural completion and pre-18.x port contract.

## Repository layout

```text
my-ayana/
├── src/
│   ├── domain/          # strict shared/domain primitives
│   ├── data/            # strict schema/IndexedDB/repositories/integrity/backup
│   ├── application/     # services, snapshots/read models, routing, application contracts
│   ├── presentation/    # screens/controllers/forms/dialogs/formatting/AppShell
│   ├── bootstrap.ts     # typed composition root + startup installation
│   ├── main.ts          # lean browser entry
│   └── qa-exports.ts    # QA-only module export surface
├── index.html
├── app.js              # generated browser runtime
├── styles.css
├── qa/
│   ├── verify-architecture-closure-17.11.mjs
│   ├── verify-transaction-patch-17.11.mjs
│   ├── verify-system-regression-17.18.mjs
│   ├── verify-typescript-programme-closure-17.18.mjs
│   ├── verify-application-crud-17.18.mjs
│   ├── verify-browser-smoke-17.18.mjs
│   └── verify-architectural-completion-17.19.mjs
├── ARCHITECTURE.md
├── DATA-ARCHITECTURE-17.11.md
├── PATCH-VERIFICATION-17.11.md
├── PHASE-17.18.md
├── PHASE-17.19.md
├── scripts/
│   └── build.mjs
├── tsconfig.json
├── TYPESCRIPT-MIGRATION.md
├── package.json
└── .github/workflows/qa.yml
```

## Development discipline

Substantial implementation passes should follow:

`audit → objectives → implementation → verify objectives → targeted QA`

When changes become substantial relative to the baseline, run full-system QA before considering the pass complete.

## TypeScript development source

Ayana's canonical entry is `src/main.ts`; `app.js` is generated. Domain, Data, Application, Presentation and Bootstrap all participate in strict TypeScript checking. There is no remaining `@ts-nocheck` boundary or historical runtime namespace adapter. Historical persisted-shape migration compatibility is intentionally not carried forward. See [`TYPESCRIPT-MIGRATION.md`](TYPESCRIPT-MIGRATION.md) for the completed conversion contract and ongoing architectural guardrails.

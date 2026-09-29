# Ayana

Ayana is a local-first personal travel operating system for planning, travelling, returning, and preserving the useful record of a trip or extended stay.

## Run locally

No server, account, package install, or build step is required for normal use.

1. Download or clone the repository.
2. Open `index.html` in a modern browser.
3. Ayana stores structured application data locally in IndexedDB.

The app intentionally uses hash-based navigation so the browser-ready build works when opened directly from local files.

## Current release

**Phase 17.17 — Bootstrap + strict closure**

This phase closes the staged TypeScript conversion without changing product behavior, routes, IndexedDB v15, or data semantics.

- `src/bootstrap.ts` is the typed composition root that wires Data → Application → Presentation;
- `src/main.ts` is now a minimal typed startup entry;
- the former `src/legacy/app.ts` runtime and Data/Application/Presentation compatibility namespace modules are removed;
- the recovered mutable namespace/IIFE registration pattern is gone from canonical source;
- every canonical TypeScript source file participates in strict checking with zero `@ts-nocheck`;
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
npm install
npm test
```

`npm test` strictly type-checks the canonical multi-module `src/` tree with TypeScript 7.0.2, bundles `src/main.ts` with esbuild, then runs syntax and regression checks against the generated root `app.js`.

This runs JavaScript syntax checks plus the cumulative Phase 17.11–17.17 architecture, transaction, TypeScript-layer and strict-closure regression checks.

GitHub Actions runs the same QA automatically on pushes to `main` and on pull requests.

## Architecture documentation

- [`ARCHITECTURE.md`](ARCHITECTURE.md) — current product and engineering architecture.
- [`DATA-ARCHITECTURE-17.11.md`](DATA-ARCHITECTURE-17.11.md) — current persistence/data contract.
- [`PATCH-VERIFICATION-17.11.md`](PATCH-VERIFICATION-17.11.md) — Phase 17.11 verification record.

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
│   └── verify-transaction-patch-17.11.mjs
├── ARCHITECTURE.md
├── DATA-ARCHITECTURE-17.11.md
├── PATCH-VERIFICATION-17.11.md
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

Ayana's canonical entry is `src/main.ts`; `app.js` is generated. Domain, Data, Application, Presentation and Bootstrap all participate in strict TypeScript checking. There is no remaining `@ts-nocheck` boundary or historical runtime namespace adapter. Historical persisted-shape migration compatibility is intentionally not carried forward. See [`TYPESCRIPT-MIGRATION.md`](TYPESCRIPT-MIGRATION.md) for the remaining staged conversion.

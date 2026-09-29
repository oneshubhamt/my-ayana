# Ayana

Ayana is a local-first personal travel operating system for planning, travelling, returning, and preserving the useful record of a trip or extended stay.

## Run locally

No server, account, package install, or build step is required for normal use.

1. Download or clone the repository.
2. Open `index.html` in a modern browser.
3. Ayana stores structured application data locally in IndexedDB.

The app intentionally uses hash-based navigation so the browser-ready build works when opened directly from local files.

## Current release

**Phase 17.12 — TypeScript source foundation (behavior-preserving migration)**

This release patches the robustness defect identified by the Phase 17.10 comprehensive QA. It introduces no schema, route, feature, data-semantic, HTML, CSS, or visual change.

The patch is bounded to IndexedDB transaction failure hygiene:

- one shared abort-and-drain helper for write transactions;
- `writeAtomically()` drains transaction completion after synchronous queueing failure;
- Place/PlaceVisit lifecycle writes use the same failure policy;
- Restore and Trip aggregate failure paths use the same policy.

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

`npm test` compiles the canonical `src/app.ts` source with TypeScript 7.0.2, promotes the emitted browser artifact to root `app.js`, then runs syntax and regression checks.

This runs JavaScript syntax checks plus the Phase 17.11 architecture and transaction regression checks.

GitHub Actions runs the same QA automatically on pushes to `main` and on pull requests.

## Architecture documentation

- [`ARCHITECTURE.md`](ARCHITECTURE.md) — current product and engineering architecture.
- [`DATA-ARCHITECTURE-17.11.md`](DATA-ARCHITECTURE-17.11.md) — current persistence/data contract.
- [`PATCH-VERIFICATION-17.11.md`](PATCH-VERIFICATION-17.11.md) — Phase 17.11 verification record.

## Repository layout

```text
my-ayana/
├── src/
│   └── app.ts          # canonical source (transitional monolith)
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
│   └── promote-build.mjs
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

Ayana's development source is now `src/app.ts`; `app.js` is a generated browser artifact. The first migration pass intentionally preserves the recovered emitted structure under a temporary `@ts-nocheck` boundary. See [`TYPESCRIPT-MIGRATION.md`](TYPESCRIPT-MIGRATION.md) for the staged strict-typing/modularization contract.

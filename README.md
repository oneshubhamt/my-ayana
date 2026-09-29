# Ayana

Ayana is a local-first personal travel operating system for planning, travelling, returning, and preserving the useful record of a trip or extended stay.

## Use the app

Normal use requires no server, account, package install, or build step:

1. Download or clone the repository.
2. Open index.html in a modern browser.
3. Ayana stores structured data locally in IndexedDB.

Hash-based navigation and the checked-in browser bundle keep direct-file use working.

## Product structure

Application level:

- Trips
- Today
- Inbox
- More

Inside a trip:

- Plan
- Travel
- Return
- Remember

Money is a cross-cutting trip workspace. Short trips and extended stays use the same schema and capabilities; trip kind changes emphasis rather than creating a second application.

Core data principles:

- permanent entities and trip-specific records are separate where useful;
- Today, Trip Status, warnings, readiness and summaries are derived rather than persisted as duplicate state;
- structured data is local-first in IndexedDB;
- capture should be fast and optional complexity should stay secondary;
- user data must remain exportable.

## Source and build

The canonical application source is TypeScript under src/.

- src/main.ts is the browser entry.
- src/bootstrap.ts is the composition root.
- src/domain/ contains shared domain contracts and records.
- src/data/ owns IndexedDB, repositories, integrity and backup persistence.
- src/application/ owns use cases, routing, snapshots, selectors and read models.
- src/presentation/ owns screens, controllers, forms, formatting and the application shell.

app.js is a generated browser artifact produced from src/main.ts by esbuild. Do not edit it by hand. It remains checked in so index.html can be opened directly without a local build toolchain.

The Node-based build and QA harness uses .mjs files. Those files are development tooling, not canonical application source. The generated app.js is marked as generated for GitHub Linguist so repository language statistics better represent the source code.

## Development

Requires Node.js 20+.

~~~bash
npm ci
npm run build
npm test
npm run test:full
~~~

- npm run build performs strict TypeScript checking and regenerates app.js.
- npm test runs the build plus the non-browser regression suite.
- npm run test:full adds direct-file Chromium/IndexedDB browser regression.
- CI runs npm run test:full and verifies that rebuilding produces no app.js diff.

The TypeScript configuration is intentionally strict, including unchecked-index, exact-optional-property, unused-symbol and control-flow checks. Canonical source contains no ts-nocheck compatibility boundary.

## Repository layout

~~~text
my-ayana/
├── src/
│   ├── domain/
│   ├── data/
│   ├── application/
│   ├── presentation/
│   ├── bootstrap.ts
│   ├── main.ts
│   └── qa-exports.ts
├── qa/                  # unit, behaviour, architecture and browser tests
├── scripts/             # build tooling
├── index.html
├── app.js               # generated browser bundle
├── styles.css
├── ARCHITECTURE.md      # current engineering contract
├── package.json
├── package-lock.json
├── tsconfig.json
└── .github/workflows/qa.yml
~~~

Historical migration notes and phase certificates are intentionally not kept in the working tree. Git history and merged pull requests preserve that record without making current documentation harder to navigate.

## Development discipline

For substantial work:

audit → objectives → implementation → verify objectives → targeted QA

When changes become substantial relative to the baseline, run the complete regression suite before merging.

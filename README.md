# Ayana

Ayana is a calm, local-first travel companion. It began as a way to never forget what you carry, and it still centres on that: your belongings, each journey's list, and bringing everything home. Plans, to-dos, spending and notes live alongside, without asking you to fill in forms.

## Use the app

Normal use requires no server, account, package install, or build step:

1. Download or clone the repository.
2. Open index.html in a modern browser.
3. Ayana stores everything locally in this browser (IndexedDB).

Hash-based navigation, bundled fonts and the checked-in browser bundle keep direct-file use working offline.

## How it works

- **Home** shows the journey that matters now under a sky that follows the destination's clock, then every part of it as an equal tile: things, days, money, journal, rhythm, people. Each tile opens the journey right at that part. Other journeys wait on a shelf below.
- **A journey** has six parts of equal standing, each with its own quiet way of showing itself, and an index under the sky to reach any of them in one tap. The parts always sit in the same order, the order of a day away: days, people & places, money, things, rhythm, journal. At most one card leads because it matters now: things before you leave and on the last day, the journal once you're home. The index under the sky and Home's tiles never move.
  - **Things**: a compact card: where packing stands, each group as a compartment filling as it's packed (tap one to open that group), a line to add things, the one-by-one check that fits the moment, and Write. Its arrow opens the full spread (below), where belongings follow the moment (Pack, Away, Return, Home) and one tap does the right thing for that moment; tapping again undoes it.
  - **Days**: a ribbon of the journey's days with a dot for each thing planned, and the chosen day as a line in time with “now” marked on it. Loose ends (overdue, before you go, anytime) sit alongside.
  - **Money**: what's spent as one figure, a bar showing where it went by category, a small column for each day, and what's still to pay.
  - **Journal**: the latest words as a quote, and a line to write one more right there.
  - **Rhythm**: habits with a dot for every day so far, intentions (goals) to tick, and one line to add either (“stretch daily” is a habit, anything else an intention).
  - **People & places**: the faces you'll meet (dashed) and met, the places that mattered, and a line to add someone.
- **The spread.** Belongings are laid out all at once, like things on a bed before they go in the bag: each group a small pouch, each thing a word inside it. Tap a word to tick it, tap a pouch's ring to tick the whole group, hold a word for its details, hold a group's name to rename it. A slim bar above (the suitcase) has a compartment per group that fills as you pack; tap one to jump to it.
- **The page.** “Write” shows the whole list as plain text, one group per line, the way you'd keep it in a notes app: `Toiletries: toothbrush, buy sunscreen, cream (for the eyes), trimmer?`. A “?” is a maybe, “3 towels” a quantity, “(…)” a note, “buy …” still to get. Edit freely; before saving it says what will be added, changed or taken off, and saving keeps where each thing is on the journey.
- **Still to get, and where it is.** “buy sunscreen” (or “adapter (to buy)” in a list) marks a thing still to get; packing it clears the mark. A thing's sheet keeps where it is right now (“hotel desk”), shown beside it and in the sweep, so leaving a place doesn't mean leaving it behind.
- **The last day** shows one quiet list of what's still open before leaving: things to pack for home, money to pay, open to-dos. When nothing is left, it says so.
- **Plans, to-dos and money to pay** share one timeline. A plan written without a time belongs to the whole day; “staying with Meera sat to mon” or “hostel friday for 3 nights” sits on each of its days. Tap a plan to add a reminder, people, linked documents or what it cost; “pay homestay ₹3200 by friday” waits there until it's paid.
- **How Ayana works**: a guide (the ? on Home, or Settings) explains every part and gesture in plain words, with example phrases that go straight into the + bar when tapped. A few one-time tips appear where a hidden gesture lives, then step aside.
- **Fuller pages** open from each part's arrow: the whole journal with pinned notes and a closing reflection, all goals and habits, and everyone and everywhere, with contact details. People and documents across journeys have their own pages under Settings.
- **The shortcut** at the right of the bar is the part you tend most: Things (the default), People & places, or Journal & rhythm. Hold it and the three choices rise above it; slide onto one and let go to switch (or let go, then tap one). Settings has the same choice. With a journey in focus it opens that part at the moment that fits; a thin ring shows how far things or today's habits have come, a dot that someone is expected today. With nothing in focus it opens that part across journeys: Your things, everyone you've met, or the latest journal.
- **Expected people.** "meet Ravi friday 5pm" (or a name in a plan's *With*) is someone you're going to meet: a dashed face on the journey, its Days rail and Home, and first on the People page before you leave or on the day. Tap *Met*, or tick the plan, and they fill in, met at the plan's place.
- **Journal & rhythm.** The journal follows the journey: before you leave it asks what you hope for (intentions) and the habits you'll keep; while away, today's habits come first with today's words; once home, your reflection, then each habit across the journey and every intention with the day you reached it.
- **Your things** is the permanent list of belongings, reached from Settings, from the bag when no journey is in focus, and from "Pick from your things" while packing. Starred things join every new journey automatically; a new journey can also start as a copy of a past one.
- **The + bar** takes plain phrases and works out what you meant, locally: “charger”, “3 t-shirts”, “₹450 taxi”, “dinner 8pm tomorrow”, “call the bank friday”, “before I go: renew insurance”, “pay the guide ₹800”, “bought a scarf”, “met Ana at the café”, “meet Ravi friday 5pm”, “hope to see the sunrise”, “stretch daily”. The guess is shown before saving and can be changed with one tap. The **+** opens it; while open it turns into **×**, which clears and closes it.
- **The sweep** goes through belongings one at a time, for packing, leaving a place, packing for home and unpacking. Anything missing can become a reminder.
- **Phone first, at home everywhere.** On a tablet or desktop the same design gets room: a journey's leading part runs across and the rest flow in two columns, Home's tiles in three, the spread in three or four. With a mouse, click ticks, right-click opens details (or renames a group, or switches the shortcut), dragging moves a thing, and the wheel scrolls sideways rows; hints and the guide say so. On a keyboard, `/` jumps to the + bar, Shift+Enter opens a thing, arrows walk days and parts.
- **Safety net**: automatic snapshots in the browser, one-tap restore, and a gentle nudge to save a backup file.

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

Requires Node.js 22+.

~~~bash
npm ci
npm run build
npm test
npm run qa
~~~

- npm run build performs strict TypeScript checking and regenerates app.js.
- npm test runs the build, then the unit and integration tests: the app's real services and data layer over an in-memory IndexedDB, in seconds.
- npm run qa adds coverage of the rules, the app in headless Chromium opened straight from index.html (phone, tablet and desktop, reference screenshots) and the performance budgets. See qa/README.md for how the tests are built and where a new one goes.
- CI runs all of it and verifies that rebuilding produces no app.js diff.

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
├── fonts/               # bundled Fraunces and Instrument Sans (SIL OFL)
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

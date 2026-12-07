# Ayana

Ayana is a calm, local-first travel companion. It began as a way never to forget what you carry, and that is still its heart: your belongings, each journey's list, and bringing everything home. Plans, people, money, habits and a journal live alongside, and none of it asks you to fill in forms: you write a line, and Ayana works out what you meant.

## Use it

1. Download or clone this repository.
2. Open `index.html` in a current browser.

Every date and time in Ayana goes through Temporal, JavaScript's calendar and clock. Chrome, Edge and Firefox have it built in; for a browser that does not yet (Safari, for now), Ayana loads its own copy, `temporal.js`, from beside `app.js`, never from the network.

There is no server, account, install or build step, and it works offline. Everything stays in this browser on this device (IndexedDB, with file bytes in OPFS); nothing is uploaded. Ayana keeps quiet snapshots as you go, and a backup file (Settings) keeps your data safe and moves it to another browser or device.

Location readings form a private trail while Ayana is visible and a dated journey is under way; the sky uses its last point. Settings can forget all trails, and a journey's editor can forget just its own. Forgetting also clears local recovery snapshots; previously downloaded backup files still contain what was exported. Drawing the trail on a map comes later.

Photos, PDFs and audio can be attached from a document, journal entry or journey editor, or kept from Settings to sort later. A loose or journey file can become a note of its own. Images can be up to 12 MiB; PDFs and audio up to 64 MiB. Files need Ayana served from localhost or its website with browser storage enabled; opening `index.html` directly still works for ordinary records. Images have previews, PDFs open in the browser viewer, and audio uses the browser’s player. Downloads remain available when a codec cannot play.

Settings saves a complete `.ayana` backup when files or their undo history are present, including verified bytes (up to 512 MiB per archive). Data without files uses JSON. Local snapshots protect referenced bytes against cleanup but cannot protect against the browser clearing all storage; keep a downloaded backup. Removing a file preserves recovery through undo history and retained snapshots. Full changes are kept for a year; older changes are condensed to first/latest values, and deleted records retain their deletion facts. Cleanup runs when idle and is also available under Settings → Older history. A condensed action cannot be undone.

Backups carry your choices too: theme, sky, moon names, default currency, shortcut, reader, grouping and learning from corrections. Location permission and dismissed hints stay with the device.

## How it works

### Home

The journey that matters now (the one you're on, else one still coming home, else the next), under a sky that follows the destination's clock, then each part of it as a tile that opens the journey at that part. Other journeys wait on a shelf; one under way at the same time comes first, with its day.

### A journey

A journey can start with its dates open. Its editor also keeps a chosen landscape, exchange quotes and a parent journey for side trips. Each side trip keeps its own belongings, plans and totals; its parent links to it and follows its sky while it is under way. Exchange quotes are kept exactly and used for money totals; a sum can also keep its actual home-currency cost.

One page of six parts, always in the same order, the order of a day away: **days, people & places, money, things, rhythm, journal**. An index under the sky reaches any of them in one tap. At most one card leads because it matters now: things before you leave and on the last day, the journal once you're home.

- **Days** — a ribbon of the journey's days with a dot for each thing planned, and the chosen day as a line in time with now marked on it. Loose ends (overdue, before you go, anytime) sit alongside.
- **People & places** — who you'll meet (dashed faces) and who you met, the places that mattered, and a line to add someone.
- **Money** — net spending, where it went by category, a column for each day, and pending payments or receipts. Each sum keeps its own currency; a combined home-currency total appears when your rates or actual costs cover it.
- **Things** — where packing stands, a compartment per group, a line to add things, and the one-by-one check that fits the moment.
- **Rhythm** — habits with a dot for each day so far, intentions to tick, and one line to add either.
- **Journal** — the latest words, and a line to write one more.

Each part's arrow opens its fuller page. People and documents across all journeys have their own pages, from Settings. A journey's document can be kept for other journeys from its sheet; its original journey stays linked to it. Places stay in your library after their visits are removed.

### Plans and rhythms

Plans, to-dos, preparation, intentions and habits share one underlying intent. Open an item's **Timing & rhythm** sheet to change its timing, repeat schedule or target, skip or move occurrences, set reminders, or cancel it. A repeating plan appears in both Days and Rhythm, with shared progress. You can record quantities such as three glasses or keep individual times in a day. Deleting an intent lets you keep its recorded moments.

Ticking a plan records one moment with everyone who was there. Editing that moment makes it retained history when the plan is reopened. Reminders and snoozes work while Ayana is open. Arrival tasks can become due from accurate trail points near a saved place with known coordinates; a name alone does not establish arrival.

### Money and budgets

A planned payment becomes recorded money without making a second entry. The same editor handles spending, refunds and receipts, exact amounts in each currency, categories, payment details and links to plans. An unknown planned amount stays unknown. Clock deadlines can have reminders while Ayana is open.

Budgets can cover the whole journey, one category or an inclusive date range. Refunds reduce net spending. A budget shows its balance only when all its spending can be valued in the budget currency. Categories stay in your library after their last use, and money and budget changes can be undone.

### Things

- **Moments.** Belongings follow the journey: *Pack*, *Away*, *Return*, *Home*. In each, one tap does the right thing (packs it, confirms it's with you, packs it for home, unpacks it), and tapping again undoes it.
- **The spread.** Everything laid out at once, like things on a bed before they go in the bag: each group a pouch, each thing a word in it. Tap a word to tick it, tap a pouch's ring to tick the group, hold a word for its details, hold a group's name to rename it, hold and drag a thing into another group.
- **Grouping for you.** A thing written without a heading goes into the group it fits: your own groups first (keep a "Pantry" group and the plate goes there), then seventeen starter groups for short trips and long stays (Clothing, Footwear, Toiletries, Medicines, Electronics, Documents & money, Books & stationery, Food & snacks, Bedding & linen, Kitchen, Accessories, Bags & organisers, Outdoors & sport, Laundry & cleaning, Baby & kids, Gifts, Miscellaneous), each known by example things; a thing nothing places takes its neighbours' group. Dump things in one line, with commas or without, typed or dictated ("toothbrush toothpaste phone charger 3 shirts crocin almonds"): each becomes its own thing in its own group. The + bar shows where things will go; a thing filed unsurely shows a faint `?`, and *Check guesses* and *Sort unsorted* tidy up in a tap. Settings can switch grouping off; headings, moving and renaming work the same either way.
- **The page.** *Write* shows the whole list as text, one group per line, as you'd keep it in a notes app: `Toiletries: toothbrush, buy sunscreen, cream (for the eyes), trimmer?`. A `?` is a maybe (shown, not counted), `3 towels` a quantity, `(…)` a note, `buy …` still to get. Edit freely; before saving, it says what will be added, changed or taken off, and saving keeps where each thing is.
- **Still to get, and where it is.** "buy sunscreen" marks a thing still to get; packing it clears the mark. A thing can remember where it is right now ("hotel desk"), so leaving a place doesn't mean leaving it behind.
- **Lost and found.** Mark a belonging as lost from its details; it stays easy to find in the list, and *Found it* restores its previous state. A bag is a real belonging and can itself go in another bag. Details distinguish a saved place, a person holding it and its exact spot.
- **The sweep** goes through belongings one at a time: packing, leaving a place, packing for home, unpacking.
- **The last day** shows one quiet list of what's still open (things to pack for home, money to pay, open to-dos) and says so when nothing is left.
- **Your things** is the permanent list of what you own. Starred things join every new journey; a journey can also start as a copy of an earlier one.

### Plans and people

Plans, to-dos and money to pay share one timeline. A plan written without a time belongs to the whole day; "staying with Meera sat to mon" or "hostel friday for 3 nights" sits on each of its days. A plan can hold a reminder, the people in it, documents and what it cost. "meet Ravi friday 5pm" makes Ravi someone you're expecting; tap *Met*, or tick the plan, and they are met there (unticking takes it back).

### Journal and rhythm

The journal follows the journey. Before you leave it asks what you hope for (intentions) and the habits you'll keep; while away, today's habits come first with today's words; once home, your reflection, then each habit across the journey and every intention with the day you reached it.

### The + bar

One line for everything, understood on the device: "charger", "3 t-shirts", "₹450 taxi", "spent 300 on lunch yesterday", "dinner 8pm tomorrow", "dinner tmrw at 8", "call the bank friday", "before I go: renew insurance", "pay the guide ₹800", "bought a scarf", "met Ana at the café", "meet Ravi friday 5pm", "hope to see the sunrise", "stretch daily". Times and days can be loose ("at 8", "noon", "in 2 days", "the 12th", "next week", "12-18 oct") and a slip like "fridya" is still Friday. It shows what it understood before saving, and one tap changes it; when a line could mean two things ("dinner 8": eight o'clock or eight spent; "next friday" said on a Tuesday: this Friday or the one after), the other reading waits under the guess. It starts journeys and keeps more than plans: "new journey Goa 12-18 oct", "passport Z1234567 expires 2031" (a document), "Ravi 98200 45123" (a number kept with a person), "did yoga" or "stretched" (a habit you keep, ticked), "visited the fort", "budget 20k", and "…, remind me 30 min before" on a plan. A new kind takes the guess only when the line says so in its words or names something you already have; otherwise the line means what it did, and the new kind is offered beneath. It changes what's already there: "packed charger", "taxi was 500", "paid the homestay", "met Ravi", "done: call the bank", "move dinner to 9pm", "make socks 4", "rename cream to eye cream", "remove sunscreen". It shows which one and its before → after first; when several match it lists them to pick from, never choosing silently; every change has an Undo; and when nothing of yours matches, the line reads as it always did. It answers questions too, without saving anything: "how much did I spend on food", "what's tomorrow", "what's next", "what's left to pack", "what do I still owe", "what's to do", "who am I meeting", and "in Goa" for another journey; Enter opens the part the answer came from. "open", "go to" or "show" goes somewhere: "open Goa", "open money", "go to settings". The rule is one sentence: only a line that begins with a question word or one of those is a question or a jump; anything else is kept as before, and the kinds beneath turn any line, a question too, into whatever you meant. With no journey in view, a line waits in the inbox until you move it. The **+** opens the bar; while open it is an **×** that clears and closes it. With *Learn from my corrections* on (Settings; off unless you choose it), a line you keep as another kind than the bar guessed is remembered, and the next line like it (other numbers and days aside) reads as you kept it, with the bar's guess beside it; Settings shows what it has learned, each line can be let go, and *Forget what it learned* permanently clears the retained evidence and derived learning. With learning on, up to 500 recent committed readings and explicit feedback stay on the device and in downloaded backups; accepting a guess does not teach it as a correction. Automatic recovery snapshots omit this evidence. Switching learning off stops new observations. Copies you already downloaded remain yours to manage.

People, Your things and visited Places have a **Names & duplicates** sheet. Keep other spellings there; the + bar finds the same identity through any of them. A merge first shows which record and details stay, moves its relationships, and offers Undo. If the records change during review, review them again before merging.

One line in the + bar now saves as one action, including the people, place and links it creates. A meeting with several people is one shared memory. A tied record reference asks which one; a stale preview or invalid relationship leaves the whole line unsaved. With learning on, its execution evidence is saved in that same transaction.

### Everyday and side trips

**Everyday** keeps plans, repeating rhythms and money that belong to no journey. Open it from Settings, or from its Home card while a plan or payment is open. Add a plan in one line and tap its words for timing, repetition or cancellation. Kept rhythms make ordinary moments; money keeps exact amounts and separate currency balances, including incoming sums and unknown planned amounts. The + bar outside a journey continues to use the Inbox when its hint says so.

A longer journey offers its **side trips** as a seventh part after the usual six. Home opens the whole journey family and shows small still pictures for its direct side trips. Tap one to open it; hover, focus or hold to reveal its name. Each side trip keeps its own belongings, plans and money. Only the main hero moves.

### The shortcut

The button at the right of the bar is the part you tend most: *Things* (the default), *People & places*, *Journal & rhythm*, or *Inbox*. Hold it and the choices rise above it; slide onto one and let go to switch. Settings has the same choice. With a journey in view it opens that part; a thin ring shows how far things or today's habits have come, and a dot that someone is expected today. The Inbox choice always opens the global Inbox.

### Phone, tablet and desktop

Phone first, at home everywhere. On wider screens the journey's parts flow in two columns, Home's tiles in three, the spread in three or four. With a mouse, a click ticks, a right-click opens details (or renames a group, or switches the shortcut), dragging moves a thing and the wheel scrolls sideways rows. On a keyboard, `/` jumps to the + bar, Shift+Enter opens a thing, and the arrows walk days and parts.

### Help

*How Ayana works* (the ? on Home, or Settings) explains every part and gesture in plain words, with phrases to try that go straight into the + bar. A few one-time tips appear where a hidden gesture lives, then step aside.

## Development

Requires Node.js 26+ (it has Temporal built in).

~~~bash
npm ci
npm run build   # strict TypeScript check, then app.js, file-worker.js and temporal.js
npm test        # unit and integration tests, natively and again on temporal.js (as in Safari)
npm run qa      # all of it, as CI runs it: coverage, the app in Chromium, performance
npm run qa:reader  # how the + bar's readers read every labelled line
~~~

For managed Chromium environments that block direct-file navigation, `AYANA_QA_HTTP=1 npm run qa` serves the same app on an ephemeral localhost port. The default continues to test opening `index.html` directly; attachment browser scenarios always start their own localhost server.

The source is TypeScript under `src/`; `app.js` and the short-lived attachment worker `file-worker.js` are generated from it and checked in so `index.html` opens without a build. Never edit `app.js` by hand; CI checks it matches the source. `meaning.js` holds the word meanings the + bar's reader loads when it is first used; it is built from open GloVe vectors by `scripts/meaning.mjs` (see its header) and checked in too.

- [ARCHITECTURE.md](ARCHITECTURE.md) — how Ayana is built: the model, its rules, the layers, persistence, and the engineering contract.
- [qa/README.md](qa/README.md) — how it is tested: principles, layout, and where a new test goes.
- [STYLE.md](STYLE.md) — what makes Ayana feel like Ayana: voice, design and code, in principles.
- [HERO.md](HERO.md) — the sky over a journey: the hero's design, agreed and being built.
- [PLACES.md](PLACES.md) — Ayana's world, the place list and the map: the design of everything that knows where.
- [PARSER.md](PARSER.md) — the + bar's lattice reader: its principles, mathematics, engineering and plan, and what is built so far.
- [LATER.md](LATER.md) — things to come back to.

~~~text
src/
  domain/         records, ids and ports shared by every layer
  data/           IndexedDB, repositories, backups and snapshots
  application/    rules, read models, the + bar's reading, services
  presentation/   the shell, screens and views
  bootstrap.ts    wires it all together
  main.ts         the browser entry
qa/               tests (see qa/README.md)
scripts/          the build, and the word meanings
fonts/            Fraunces and Instrument Sans (SIL OFL), bundled for offline use
index.html, styles.css, app.js (generated), meaning.js (word meanings, generated)
~~~

For substantial work: audit → objectives → implementation → verify the objectives → QA.

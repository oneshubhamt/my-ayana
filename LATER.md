# Later

Work to come back to, so it isn't lost. Each item says only what is left to do; what is already decided lives in its design page ([DATA.md](DATA.md), [PARSER.md](PARSER.md), [HERO.md](HERO.md), [PLACES.md](PLACES.md)), and each item points there. Nothing here is designed in full; each starts with a look at what Ayana already does.

## Planned in the data programme

Built as part of the data work (DATA.md §10), listed so they are not looked for here:

- **Web Locks**, so tabs on one device take turns (phase 3). DATA.md §6.4.
- **Photos, scans and PDFs** kept in OPFS, on documents, notes and journeys (phase 10). DATA.md §2.7.
- **The Everyday page** for intents and sums with no journey; **side trips** as a seventh part inside the longer journey and as small still squares beside Home's hero; **the inbox on the shortcut**; how a sum was paid and where a thing was left, behind a tap (phase 11). DATA.md §9.

## Data and sync

- **Sync between devices, by checkpoint handoff.** As Study Director does it: saves kept like a repository (backups as saves, for example in your Google Drive); one device active at a time for one profile; you finish on one and the next takes in its latest save. Not continuous sync with several devices writing at once. Study Director's conflict rules to be learned from its code. The data is shaped for it from the data programme's phase 3 (stamps, remembered deletions, name-based ids, merges remembered with where they went, each device's stamp of what it last took in), and combining two devices' saves is a join with a fixed repair, a real conflict kept as *two versions* for a quiet choice (DATA.md §7). How many checkpoints, and the rules in full, are decided when it is built.
- **Backups, as Study Director keeps them.** Its backup subsystem (chunked, compressed, optionally encrypted, carrying files) copied and adapted once the new data layer stands. Until then a plain backup of the stores keeps working (DATA.md §10, phase 3).

## Next: one data model

Decided 7 December 2026 (DATA-LOG.md): the graph is Ayana's only data model. Retire everything that keeps a second one, with no migration and no compatibility layer; the app installs afresh.
- **Screens and services read graph records and links directly** (`GraphRepository`'s reads), and change them only through graph actions.
- **Delete the translation layer:** `data/library-model.ts`, `intent-model.ts`, `money-model.ts`, `memory-model.ts`, `observations-model.ts` (projections to old shapes and writes back), `library-integrity.ts`, and the old repositories in `data/repositories.ts`.
- **Delete the old record shapes** in `domain/records.ts` once nothing names them, and the selectors written for them (`application/selectors.ts`), keeping the rules they carry, re-expressed on the graph.
- **Delete old services and screens** that a newer one covers (as Everyday and the intent sheet cover several older ones); keep a single path for each thing a person does.
- **Tests:** service tests on graph records; DATA §12's rows re-pointed to the tests that prove each capability, so the regression net stays whole.
- **Then the speed work that follows from it:** validate only the changed records and their neighbours, and plan a change before the storage transaction, so no tap leaves a long task (DATA-LOG.md, 7 December 2026).

## The platform

- **Retire `temporal.js` once Safari has Temporal.** Safari is testing it (Technology Preview); iOS does not have it yet. Where a browser has Temporal, Ayana already never loads `temporal.js`. Once the Safari versions people use have it, removing the fallback is deleting `temporal.js`, `presentation/temporal-loader.ts`, the `temporal-polyfill` dev dependency and the second test run (`npm run test:without-temporal`, `qa/browser/temporal.mjs`). DATA-LOG.md, 7 December 2026.

## Reminders

The data holds a reminder on any intent, on a planned sum before its day and on a document before it expires, with snoozing; a reminder with no plan ("remind me at 6 to call home") is an intent with a time (DATA.md §2.3, §2.5, §2.7). Left:
- **To-dos with a due time** carry no reminder of their own today; in the data they can.
- **Reaching you when Ayana is closed,** which a web app can do only with notifications and a service worker; and how and where a reminder shows while it is open.
- **Snoozing and repeating reminders** on screen, and reading them from the + bar.

## Days as a calendar

Plans from a time to a time, plans crossing time zones, and repeating plans with skips and moves are in the data (DATA.md §2.3, §4.1). Left, on screen:
- **A calendar people already know** (Google Calendar is the reference): day, several-day and month views; moving a plan by dragging it to another time or day; resizing it to change how long it lasts; plans that overlap sitting side by side.
- **The Days card at the top of a journey** (its ribbon of days, `daysCard`) is where the calendar begins: a glance at today's and the next days' plans and to-dos; a tap on a day opens it as a calendar (its hours, what is planned and due), and from there the week and the month. It stays a glance first.
- **A + inside Days** (and on a day) to add a plan, a to-do, a reminder or money to pay at that day and time, alongside the + bar; each kept to one step where possible.
- **Other journeys' plans,** and the days before and after a journey, when they matter.
- **Whatever else a traveller would miss:** invitations and people in plans; a plan's time zones shown when it crosses one. Directions belong to map apps, not Ayana (PLACES.md §1).

## Links between records, on screen

What links exist, and who can point at what, is decided (DATA.md §3), and the + bar makes them from what a line names in the data programme (phase 9), building on what it finds today (`links` on a reading: "call Sujan once I reach Hyderabad" names Sujan). Left: **which links to show, and how.** First find out which links people actually follow; show those quietly on a record's details (a plan's people and things, a person's plans and to-dos, a thing's plan and price), on both records, each opening the other; never a graph to manage. You can add or remove a link by hand.

## The + bar's surface

- **The kind chips** have grown from seven to nine and the row now scrolls. Find a calmer way to offer every kind without a longer row.
- **What the bar can do** (questions, jumps, new kinds, acting on what is kept) is invisible unless you read the guide. Find a quiet way for it to show what it can do, where and when it helps.

## The + bar's reader

**Reading what the data can now hold.** The data programme adds things the reader cannot yet read; each is measured on the labelled lines (`qa/reference/labelled.json`, their `gaps`) before it is built:
- **Habits and intentions, read better.** Rhythm is the weakest kind left (78% of its lines right). It misses a habit with no cadence said (*take medicine*); an intention said in the negative or for a stretch (*no sugar this week*, *no one drives after drinks*); a habit kept said in the past before the habit exists (*did 10k steps today*, *today also I wrote diary*); a habit missed (*I couldn't go on my run today*).
- **Repeat schedules of every kind** (every alternate day, twice a week, weekends, on given weekdays, monthly, on a date each month, several times a day, a number of times in a span, for a stretch, with exceptions) and what is due, now that the rule is in the data (DATA.md §2.3).
- **Budgets with a scope:** for a day ("total budget for today 10,000"), for a kind of spending ("spend 4000 on travel"), a limit ("can't spend more than 80k today"), and a change by a share ("increase it by 50%").
- **Plans said in the negative:** "I won't be able to visit the museum on the 14th" cancels, or offers to; "deferring the meeting with Ankit" puts it off.
- **To-dos due on arrival:** "call Sujan once I reach Hyderabad", due when the trail reaches the place.
- **Things lost and found:** "lost keys", "found keys".
- **Contact details, the rest:** a second number for someone, asking before replacing one already kept, and a link or handle said in the bar.

**Reading better:**
- **The journey's phase as a prior.** Small, visible cost shifts by where a journey stands: things to pack likelier before leaving, spending and plans while away, the journal once home.
- **Runs of things without commas, and dictated lists,** the weakest part of reading things: on blind dumps the + bar finds 65% of the things (with commas 89%, dictated 72%, without commas 43%). Likeliest gains: learn the cut's few costs from the corrections people make (moving or renaming a piece), as the cost table is learned; read more of dictation's openings by their grammar.
- **Records as evidence: a line that names something you already keep.** After the parser programme. A match settles much of what a line means, more surely than its words alone. Today records count only narrowly: an act finds its records ("packed charger"), a line links the records it names, a thing on your list makes reading a thing a little likelier, and your things guide grouping and the cutting of runs. The fuller design:
  - **for every kind:** "dinner with Ravi" when that plan exists is likely that plan; "yoga" with a Yoga habit is a time kept; "call the bank" with that to-do open is probably it; "Ravi" is the Ravi you know;
  - **weighed, never deciding:** the same name may mean *that one*, *another of it* (a quantity, a copy, a variant: "blue socks", "charger 2") or *something new*, ranked like the kinds and offered with an "or" when near; swayed by how exact the match is, what the line adds, the kind (a person named again is nearly always the same person), whether the record is open or done, and the journey's phase;
  - **across journeys,** more weakly than this journey's;
  - **measured first,** by growing `qa/reference/records.json` with lines that name records of every kind, including those that mean another or something new;
  - **learned from corrections** like any other choice (PARSER.md, phase 8);
  - **acts read by the model,** an act frame weighing the verb and the record together, once a match is evidence (today acts are read by their verbs before the model).
- **Slips, what is left** (PARSER.md, *Spelling*): a missing letter or wrong vowel in a short word before the word meanings load; a slip that makes another real word (*moe* for *move*, *pad* for *paid*); slips in words that judge (*beautifull*, *tiiring*), where proposing the commonest words earned nothing. A better account of how likely each slip is (keys near each other, sounds alike in Indian English) could be learned from real corrections.
- **Lines in Hindi written in Latin letters (Hinglish),** alone or mixed: "kal subah 6 baje nikalna hai", "Ravi ko call karna". How far to understand them is open (Hindi's grammar words as a second closed class, times and days in Hindi, word meanings for Hindi words); to be thought through before anything is built.

**Learning, measured on real corrections.** Today a corrected line is remembered by its shape, and nothing more is learned: nudging the cost table toward corrections, or leaning a close call toward the kind chosen more often, needed as many corrections or more on simulated people (PARSER.md, phase 8). Once there are enough real corrections (a few months of use), measure those ideas again on them, by the same rule: kept only if they need fewer corrections and change no other line for the worse.

**Speed:**
- **The first reader's keystroke, in the real app.** The real-app keystroke test (`qa/perf/budgets.mjs`) (8.4 ms median and 19.8 ms at the 95th percentile on a slowed CPU when written, almost all of it the hint and its grouping, not the reading) has only been run with the lattice. Run it with the first reader too, then tighten the budgets to what is measured, with a margin.
- **Tune the + bar's speed at the end,** once the reader's work is done. Since 4 October the hint reads once typing pauses for the app's beat (120 ms, HERO.md round 21), so a keystroke shows its letter in about 1 ms; the hint after a pause measures 9–12 ms against its 10 ms budget at the median (slowed CPU, busy machine). The reader alone has slowed since its budgets were set (phase 7, `d96d6af`): 1,000 records, median 0.46 → 0.59 ms, 95th percentile 2.05 → 2.3 ms against a budget of 2, from two wanted commits, `c730718` (0.46 → 0.51) and `869311e` (0.51 → 0.59); make the second cheaper by trying a correction only for a word not recognised. The keystroke in the real app has got faster since (about 14.8 → 10.4 ms median on that machine), but sits around its 10 ms budget; and the phase-7 commit that measured 8.4 ms when written measures about 14.8 ms on that machine, so timed budgets also depend on the machine they run on. The hero's own speed pass is in HERO.md §18, stage 7.
- **If the app ever grows slow, then and only then.** Today a keystroke is read in 0.4 ms at the median and 4.3 ms at the 95th percentile with 10,000 records (about 30 months of heavy use), held by `qa/perf/reader.mjs`. Should a budget fail, roughly in order of cost: build the records index in idle time; read in a web worker; keep the index across sessions; much later if ever, the reader in Rust compiled to WebAssembly. None of this until a measurement asks for it.

## Money

- **Spends sorted a little better.** A spend's category is already guessed from its words ("₹450 taxi" goes in travel). It can also learn from the categories you choose, as grouping learns your things. Kept small: no budget-tracking machinery, no long lists of names to learn. DATA.md §2.5.

## The inbox

- **Sorted for you.** Anything put in the inbox (a line, a plan, a sum, a photo, a file: any kind) gets a suggested kind from the + bar's reader, accepted or changed with a tap; you can also sort it yourself. DATA.md §2.6.

# Ayana — Data

> **The product contract: preserve what is useful, change deliberately.** §12 records today’s capabilities and the regression net. It is evidence, not a requirement to preserve primitive internals or accidental behaviour. Intentional changes are named and tested in each pass; useful existing behaviour, responsiveness, direct-file use and backups remain defaults. This is an unreleased app: no migration, legacy reader or compatibility layer is required.

This page is the specification of Ayana's data: what exists in a traveller's world, how it connects, and how it is kept on the phone. It is designed and agreed; it is built in the phases of §10, on `funny-shannon-2`, starting from `claude/funny-shannon-npjaz1` at `ce232d8a1309e6ddbcd5f6758cab21d1c5893ca1`. The original branch is preserved. Implementation passes may refine this design when the reason and resulting contract are recorded. Ayana has no one's data yet (ARCHITECTURE.md §1), so nothing is migrated and no older backup is read.

**Current implementation:** phases 1–12 are implemented on `funny-shannon-2`. Schema 24 gives every user record one graph authority in `records`, `links`, `settings` and `events`; all 21 old physical feature stores are gone. Local `appMeta` keeps health/export metadata only. The Inbox preserves identity, capture commits one checked action with reader provenance, and opt-in immutable observations have bounded retention and permanent erasure. Images, PDFs and audio use verified local files and complete recovery archives. Everyday and the broader journey surfaces are implemented. Phase 12 adds component validation, generation-checked write proofs, traced capture reads, coherent journey screen reads and yearly change compaction. Backup format 9 includes non-undoable first/latest history summaries. [DATA-AUDIT.md](DATA-AUDIT.md) distinguishes implemented contracts from future Ω research, synchronization and atlas/map work.

**Companion pages.** [DATA-LOG.md](DATA-LOG.md): why each part is as it is (the mathematics, the alternatives turned down) and what each phase changed. [OMEGA.md](OMEGA.md): the experimental reader Ω's programme. [OMEGA-2.md](OMEGA-2.md): the reader's further mathematics, and which of all of it is pursued. [PLACES.md](PLACES.md) and [HERO.md](HERO.md): the atlas, the trail's drawing and the sky. How data is kept today: [ARCHITECTURE.md](ARCHITECTURE.md) §5–6, pictured in [*Ayana's data map*](https://claude.ai/artifact/Wb85N2EmQByuuo3WxhobTn).

## Contents

1. [Principles](#1-principles)
2. [The kinds](#2-the-kinds)
3. [Links](#3-links)
4. [Values, states and identity](#4-values-states-and-identity)
5. [The schema](#5-the-schema)
6. [Storage](#6-storage)
7. [Several devices](#7-several-devices)
8. [With HERO.md and PLACES.md](#8-with-heromd-and-placesmd)
9. [Screens this design brings](#9-screens-this-design-brings)
10. [Order of work](#10-order-of-work)
11. [Defaults, and what is left out](#11-defaults-and-what-is-left-out)
12. [What is kept today, and where it goes](#12-what-is-kept-today-and-where-it-goes)

## 1. Principles

The measure is **CLEER**: clean, lean, efficient, elegant and reliable.

- **One way to write each thing.** A place is written once, as a place, and everything that happened there points at it; the same for a person, a thing, a plan. Today *where* alone is written six ways, and none of them meet (§2.8).
- **A web of relationships.** People, places, things, plans, money and the journal can each point at the others, as life connects them; the journal can point at anything.
- **Nothing breaks when a link is missing.** A link is always welcome and never required: a plan with no place, a note that mentions nobody, a sum with no category are whole as they are.
- **Minimal and lasting.** As few kinds and stores as the world needs, with room for what comes later (the trail, geotags, photos, several devices) without reshaping.
- **Fast and robust.** A journey opens from one coherent snapshot; every write is all or nothing; every record is checked when read; nothing worked out is ever stored.
- **Never a form.** Each kind needs only what makes it that thing (below); every other detail can be left empty. Rarely wanted details (how a sum was paid, the exact spot a thing was left) sit behind a tap. People record what matters to them, and nothing more is asked.

**What each kind needs, and nothing more:** a journey, place, person, thing, group or category: a name. An intent: what it is. A planned sum: what is owed or expected, with an amount optional until known; a recorded sum or a budget: an amount. A document: what it is. A note: words or a file. A new moment: one of a place, a person, a thing or words. These are creation requirements, not grounds to delete an existing moment when its last linked entity is removed: its identity and occurrence survive, displayed as “Moment” if necessary. A carried thing: its thing. A file: its bytes. Everything else is optional, a journey's dates included (§11).

**What the app asks of its data**, on every screen, and so what the shape is built to be best at:
- **Reading a line:** the + bar turns a line into a kind, its values and references to what you already keep ("dinner with Ravi at Mango Tree" finds Ravi and Mango Tree).
- **Time:** days, deadlines, before leaving, reminders, rhythm, a journey's phase and the sky are all laid out along it.
- **State:** a carried thing goes from need to home; an intent is done; a planned sum is paid.
- **Money:** sums, totals by category and by day, what is still to pay or to receive.
- **Short questions across the web:** "plans with Meera", "everything in Hampi": one or two steps over thousands of records.

The mathematics of these everyday uses (time, money, state, identity, combining devices) belongs to the data layer and is specified here; the reader's mathematics is in OMEGA-2.md. The reasoning behind both is in DATA-LOG.md.

## 2. The kinds

The kinds of thing that have an identity of their own:

| Kind | What it is | Belongs to | Today |
|---|---|---|---|
| **Journey** | A trip: name, dates, time zone, kind (short or long stay), home currency, exchange rates you set; its landscape if chosen | nothing | `trips`, `tripMoneySettings`, part of `tripWhereabouts` |
| **Place** | Anywhere: a town, a temple, a café, a homestay, a station. A name and other names; a position and its atlas id when known; shared by every journey | nothing | `places`, and five free-text fields |
| **Person** | Someone known: name, other names, ways to reach them (phones, emails, other contacts, links: any number of each), a note | nothing | `people` |
| **Thing** | Something of yours: name, other names, essential, how many by default, its group guessed (until moved or confirmed) | nothing | `items` |
| **Group** | A heading your things are sorted under (Toiletries, your own "Pantry") | nothing | a name on each thing (`items.category`) |
| **Carried** | A thing on a journey: which thing, its state, how many, maybe, still to get, got on the journey, its place in the written list, a note, the exact spot it was left | its journey | `tripItems` |
| **Intent** | Anything you mean to do: a plan, a to-do, something before leaving, an intention, a habit; told apart by its facets | its journey, or nothing | `itineraryEvents`, `workItems`, `habits` |
| **Moment** | Something that happened: a visit, a meeting, something that befell a thing, a habit kept | its journey, or nothing | `encounters`, `placeVisits`, `habitCheckIns` |
| **Money** | One sum: out or in, planned or done | its journey, or nothing | `expenses`, `payables` |
| **Budget** | How much you mean to spend, as a limit | its journey, or nothing (with a span) | `tripMoneySettings.budgetAmount`, `categoryBudgets` |
| **Category** | A kind of spending: stay, food, travel | nothing | `expenseCategories` |
| **Document** | A passport, a ticket, a booking, insurance, a visa | its journey, or nothing (the library) | `documents` |
| **Note** | The journal: a note, a decision, a reflection, the final reflection; or a line not yet understood | its journey, or nothing | `journalEntries`, `inboxItems` |
| **File** | A photo, a scan, a PDF or audio: this record describes bytes kept in OPFS | the record it was added to, or nothing | (new) |
| **Trail** | One day of where the phone was on a journey, its points packed together | its journey | part of `tripWhereabouts` |

**Not kinds, because they are worked out, never stored:** a day, a journey's phase, status, readiness, totals, who is expected, the sky, what is due and what was missed, the latest position and where you stayed (from the trail), the places you have been (from moments, notes and sums at them, and the trail).

### 2.1 Journeys

- **Outside a journey.** An intent, a sum, a budget, a moment or a note can belong to no journey: a habit kept all year, renewing a passport at home, a loan repaid. Each is whole as it is. Belonging to no journey is not being in the inbox (§2.6). Intents and sums with no journey have a page of their own, *Everyday* (working name; §9). *Before leaving* needs a journey to leave on.
- **Roaming is one journey.** Going to Hampi, Badami and Aihole on one trip is one journey: it goes *to* each place; its stay plans say which days are where, and so the order; its trail draws the way between.
- **A side trip is a journey *in* a longer one**: its own things to pack, money and sky, taken from inside a longer journey (a weekend in Hampi during six months in Bangalore). Each keeps its own records; the longer journey's screens include its side trips, worked out, never copied; the sky follows the innermost journey under way. The data needs nothing new for them: a side trip is a journey *in* the longer one, and its photo a file belonging to it or *showing* it. How side trips show: §9.

### 2.2 Things, groups, bags and carried things

- **A group sorts your list; a bag holds things.** The charger is under the group *Electronics* in your library and on the page; on this journey it is *in* the cabin bag. A thing has one group; on a journey a carried thing sits in one bag; a group or a bag holds any number of things. A group is a record, so renaming *Toiletries* is one change.
- **A bag is a thing.** Nothing marks it: a thing is a bag because things are in it, so a pouch or a box works the same, and a pouch can be in a backpack (never in itself, or in something inside it). The bag is carried, packed and brought home like anything else.
- **A carried thing is a thing on a journey.** Which thing it is is part of the record. It can be *at* where it was left, with the exact spot behind a tap ("desk", "reception": drawers and counters never become places); *with* a person who has it; *in* a bag; *for* the plans it is needed for (boots for the trek). Its states are in §4.2, including *lost*.

### 2.3 Intents

Everything you mean to do is one kind. What the app calls it, and where it shows, follow from its facets, all optional:

| Facet | Values | What it makes it |
|---|---|---|
| **When** | none; by a day (or a time on it); before leaving; at a time, or from a time to a time; on a day; over several days; on arriving at a place | none: a **to-do**. By a day, or before leaving: a to-do with a deadline. At a time, on a day or over days: a **plan**, on the calendar. On arriving: due when you reach its place ("call Sujan once I reach Hyderabad"), known from the trail. *Before leaving* points at its journey's start, so moving the journey moves it. An end time is optional |
| **Repeats** | a schedule or a quota (below) | a **habit**, in Rhythm; with a when as well, a **repeating plan**, also on the calendar on each day it is due |
| **End** | an action (the default), or an end state | an end state is an **intention**: reached, rather than done |
| **Done** | not yet, done (when), cancelled; for an intention, reached (when) | a cancelled intent is kept, struck through ("I won't make the museum on the 14th") |
| **Important** | marked or not | shown first, as important to-dos are today |
| **Reminder** | before its time, by how long; snoozed until | "remind me at 6 to call home" is an intent with that time and a reminder |

**Facets combine; nothing is converted.** A when puts the intent on the calendar, a repeat in Rhythm, both in both; taking either away takes it back out. Its links say where, with whom, about what and for what (§3). Packing stays apart: a carried thing is a state, not an action.

**The repeat rule.** What makes a habit a rhythm and not chance, set as freely as an alarm. It is one of two things, because each is worked out differently:
- **A schedule** names when it is due: every N days, weeks or months; on chosen weekdays ("Mondays and Thursdays"); on dates of the month; every alternate day; within a day at given times ("8 am and 8 pm") or every N hours between two times ("water every 2 hours, 9 to 6"). Its form is the part of the calendar standard's repeat rule (RFC 5545 `RRULE`) that Ayana needs.
- **A quota** names how many times in a span, kept whenever it suits: "8 glasses a day", "3 times a week"; or no count at all (today's *flexible* habit).

Either can have **for how long** (from a day, until a day, or a number of times, "daily for 21 days"; within its journey unless it says otherwise) and **except and also on** (dates left out, "except Sundays", "skip yoga today"; dates added or moved to, "this week's class on Thursday").

**Each time it is kept is a moment *from* the intent** (§2.4): when, how much if it counts (3 glasses), and where and with whom if you like. What is due, kept and **missed**, and how a rhythm holds, are worked out from the rule and its moments: a schedule's due times are counted from the rule; a quota's progress is its moments in the current span; a due time with no moment is missed. Deleting a habit asks whether to keep its moments.

**Phase 6 implementation:** the Timing & rhythm sheet edits the timing forms, independently zoned interval ends, schedule intervals/selected days/times, count or until, skips/additions/moves, quotas, importance, cancellation and reminders. It records a quota quantity or an individual scheduled occurrence; the main Rhythm tick satisfies the current day/period in one atomic action. A repeated plan shares its nominal kept identities with Days. Explicit moves remain visible outside journey dates. Undated journey calendars show today through thirty days ahead plus explicit moves; recurrence enumeration retains §4.1's bounds.

Arrival uses the linked Place's saved position and a later point in the intent's own journey trail. Both uncertainty circles must fit within 250 metres; this is a conservative point-place test, not a guessed city boundary. The first qualifying observation makes it due, even after leaving. Forgetting those trail facts removes that derived signal. A new arrival needs a Place; unlinking it leaves an unresolved trigger. Places without coordinates remain unresolved until known explicitly or through the future atlas. Reminders work while the app is open; background delivery remains a separate programme. Everyday is available in phase 11.

### 2.4 Moments

A moment is something that happened, as an intent is something you mean to do. Everything about it is optional: a temple visited alone is a moment *at* a place; meeting Ravi is a moment *with* him; "met Ravi at the temple" is one moment with both; "lost my sunglasses" is a moment *about* a thing; "did yoga at the beach" is a moment *from* the yoga habit. A ticked plan gives a moment *from* it (meeting the people it was with), and a follow-up is an intent *from* the moment. Its words come from what it has, plus what you add (what it was about, notes).

### 2.5 Money

- **An unknown amount stays unknown:** planned money can have no amount, as today’s payable can. It is never treated as zero; summaries distinguish known totals from sums not yet known. A done sum needs a positive known amount.
- **One sum, one record:** going **out** (spending, paying) or **in** (received, a refund), and **planned** (to pay or receive, perhaps by a day, with a reminder if wanted) or **done** (on a day). Paying a planned sum makes it done: the same record. Amounts are always positive, in the sum's own currency; direction and state say what it is. Money in is the rarer case and stays quiet in the app.
- **How it was paid** (cash, card, UPI) is kept only if you want it, behind a tap, picked from those used before.
- **Its category** is guessed from its words when read ("₹450 taxi" goes in travel), as today.
- **A budget is a limit, not a sum:** never spent or paid, so it is its own small kind, or every total would have to step around it. It covers a journey, a span (a day, a month) or one category.
- **Currencies.** Each sum keeps its own currency: a stopover in Dubai on a rupee journey keeps its dirhams. Totals are per currency. **Rates are yours to give:** Ayana is offline and asks no one. A journey keeps the rates you set, and a sum can keep what it cost in your home currency ("₹2,270 on the card"); with them, a converted total in your home currency is shown, marked as converted; without them, each currency is totalled on its own.


**Phase 7 contracts:** native and converted totals are net outgoing minus incoming. Rates are exact rational home minor units per foreign minor unit; each sum converts once with half-to-even rounding, then the converted sums add exactly. An actual home cost overrides the rate. Unknown amounts are counted separately and never presented as zero; missing conversion withholds the combined total and budget balance. Writes bound incoming and outgoing separately so filtered totals remain exact; they also reject overflow of partial converted totals, allocated category limits and budget balances. The default currency and editors accept the pinned zero-, two-, three- and four-decimal currencies without rounding input.

Budget scopes are unique by owner, category, inclusive span and currency; a whole-journey uncategorized budget uses its home currency. An unowned budget requires a span. Progress includes only done sums in that scope, net of incoming money. A budget in another currency needs native amounts in that currency; no cross-rate is invented. Categories outlive their final use. Removing a category unlinks records and must not create conflicting budget scopes.

The shared money editor handles planned/done state, direction, native amount, actual home cost, day/clock deadlines, reminders, category, payment method, place, notes and a related plan/sum. Paying keeps identity, creation provenance and links, and removes deadlines/reminders. Money snapshots read rates, limits and sums coherently; summary cards, charts, questions and departure use the same totals. Money and budget actions have checked undo. Unowned sums use Everyday in phase 11; unowned budgets remain supported by the action API.

### 2.6 Notes and the inbox

- **A long note.** A note is not one day's entry: a journal can be one long note written over many days and places. Each time it is written in is kept on it (when, and where the phone was if location is on; edits on one day at one place joined into one entry), so it shows on each day it was written and in the sky of memories on those days. Nothing about where a note was written is ever asked.
- **The inbox is a mark, not a kind:** any record can be **waiting to be sorted**: a line not yet understood (kept as a note), a plan, a sum, a thing, a photo, a PDF. What goes in: anything kept with no journey in view, unless it already has its home (a person goes to your people); anything you send there; a file added with nothing around it.
- **Sorting** gives it a home (a journey, or none), confirms or changes what it is, and takes the mark off, as one action with Undo. Changing what it is reads its words again as the chosen kind; **the record keeps its id**, so nothing pointing at it breaks; incoming and outgoing links, ownership and intrinsic references are revalidated together; incompatible links are shown in the preview and removed explicitly, and come back with Undo; the reading is kept as an observation. Later the reader suggests what each one is (LATER.md).

**Phase 8 details:** notes accept up to 1,000,000 characters. Content changes append observer sessions; pin-only edits do not. Equal observer day/zone/geotag (including accuracy) joins first/last instants, without claiming a continuous stay. The ordinary editor uses a recent permitted phone callback, at most one minute old, never an old trail point. Each observed day appears in the journal and memory sky with the same id and current text; the final reflection appears once at its latest writing day. Marking an owned record for sorting does not remove it from its journey totals or views. Reviewed link-removal tokens include live link and source revisions, so a changed preview must be reviewed again.

### 2.7 Documents and files

**Each document is kept once, where it belongs:**
- **In the library** (a passport, insurance, a licence, a visa used on several trips): it belongs to nothing, and a journey that needs it *uses* it; deleting the journey deletes only that link.
- **In its journey** (a ticket, a booking): it belongs to the journey and goes with it.
- **Making a journey's document reusable** is one action: it moves to the library and the journey keeps a *uses* link. Who it belongs to replaces today's `reusable` flag.
- A document holds what it is, its number, a link, when it expires (with a reminder before, if wanted) and a note; it is *whose*, *for* a plan, *at* a place; an intent or a sum can be *about* it ("renew the passport", "the visa fee").

**Files: photos, scans, PDFs and audio — implemented in phase 10**, adapted from Study Director `refactor/background-coordination` at `53e5bf1`:
- **What can be kept:** images (JPEG, PNG, WebP, AVIF, GIF), PDFs and audio (MP3, WAV, Ogg Opus/Vorbis, FLAC, M4A and WebM containers; playback depends on the browser codec): a photo of a ticket, a screenshot, a saved PDF. The type is read from the file's first bytes, never its name. iOS usually hands a browser a JPEG for a picked photo; a HEIC that arrives as it is is refused with a clear word. A Wallet pass or an email is not kept; a PDF or screenshot of it is.
- **Saved safely:** the bytes go to OPFS first, are read back and checked against their SHA-256, and only then is the file record written (name, type, size, checksum; an image's width and height). The creation protocol never commits a file record before its bytes have been checked. OPFS and IndexedDB do not share a transaction: interruption can leave orphan bytes; later eviction or damage can leave missing bytes. Recovery must distinguish these cases and never discard referenced bytes.
- **Size:** an image is kept as it is unless larger than 4,096 px on a side or 12 megapixels, when a background worker scales it down; up to 12 MiB an input image, 64 MiB per PDF or audio file. Oversized GIFs are refused rather than silently flattened. Complete archives are bounded to 512 MiB, with a 64 MiB manifest; this is an explicit initial capacity limit.
- **A file belongs to the record it was added to** (a passport's scans to the passport, a photo to its note or journey); deleting the record deletes its file records, after asking; unreferenced bytes are reclaimed only after checking snapshots. A file cannot own another file. It can also *show* anything (the temple, Meera; a receipt shows its sum).
- **Kept tidy:** image thumbnails are worked out and cached; PDFs use the native browser viewer, without rasterized PDF thumbnails. Audio has native playback controls and every supported file can be downloaded. Bytes no live record, retained undo event or snapshot names are removed; a record whose bytes are missing says so.
- **File-complete recovery ships with files.** Adding attachments cannot ship before export/import and safety snapshots account for their bytes. Deletion sweeps consider live records, retained undo history and every retained snapshot, and serialize with file creation and snapshot publication. Normal snapshots require verified bytes. Before a restore, a damaged current state can still be preserved as metadata with an explicit unavailable-file count; it never claims to contain the lost bytes. A complete verified archive can then repair the loss. The sweep runs after startup at idle and on request; undo history keeps deleted bytes until phase-12 compaction releases them.
- **A file-only note** can be made from a loose or journey attachment, keeping its identity and bytes. File names and *shows* links can be edited; content is immutable under its file identity.
- **Files need Ayana served** (`localhost` or its own site): browsers refuse OPFS when `index.html` is opened directly. There, adding a file says so plainly and everything else works as today. Files are new, so nothing regresses.

### 2.8 Where: places, the trail, geotags and the atlas

Today *where* is written six ways and *places* is about to mean two things. All of it folds into one shape:

| Today | In this design |
|---|---|
| A place visited; a meeting's place | A moment *at* a place |
| A plan's location | An intent *at* a place |
| A spending's place | A sum *at* a place |
| Where a thing is kept | A carried thing *at* a place, *with* a person or *in* a bag, plus the spot behind a tap |
| A journey's position (`tripWhereabouts`) | The journey's **trail** |
| (new) Where a note was written, a sum kept, a moment happened | A **position** on it (a geotag): one on a sum or moment; one per writing session on a note |
| (new) The world's places | **The atlas**; a place of yours can hold its atlas id |

- **A place** is one you know: a name, other names, a position when known, its atlas id when it matches, and *in* at most one larger place, so places form a tree (the temple in Hampi in Karnataka). It stays in your library when its last visit goes.
- **The trail** is **bounded chunks per journey per UTC day**, holding that day's points packed (when, latitude, longitude, accuracy: about 16 bytes a point). Points are facts, never edited. The latest position is the last point; where you stayed is worked out. What could go wrong, and its answer:
  - **two devices, the same day:** each chunk has an id made from journey, UTC day and part; future sync must join, sort and rechunk the day's point sets deterministically (§7), rather than merge chunk registers independently;
  - **which day:** the UTC date of its points, so a day never depends on a zone crossed mid-flight; a local day is worked out and may read chunks from two UTC dates;
  - **a long day:** 1,024 points per chunk (16 KiB before base64), eight chunks per UTC day; full chunks roll over and an overflowing append fails without writing;
  - **two tabs:** adding a point rewrites its chunk in one transaction, and one tab records the trail at a time (§6.4);
  - **two journeys under way** (a side trip inside a long stay): a point goes to the innermost;
  - **forgetting:** *Forget this journey's trail* in a journey; *Forget where journeys have been* in Settings.
- **A geotag** keeps the position, and its name (*near Hosapete*) is worked out from the atlas, never stored. A link *at* one of your places is made only when you name one, or when the reader suggests one nearby and you accept: places are never made behind your back.
- **The order of a journey's places** comes from its plans' days, not from links.
- **The map** draws a journey from its trail, else places it by its *to* places.
- **The atlas** is PLACES.md's world file (land facts in 5 km squares, the world's places, the zone cities, later the map's shapes; about 2 MB), and later region files at 1 km (100–300 KB each; the whole world at 1 km is not planned). It is the same for everyone, never edited, binary, read a square at a time and fetched again if lost: so it **lives in OPFS** (`atlas/`), copied there from the app's files on first use, with region files kept there as they arrive. When Ayana is opened directly from `index.html` it is read from the app's files into memory instead, as the word meanings are, so the hero's land works however Ayana is opened. Its contents and sizes are measured when built (the hero's stage 6).

## 3. Links

### 3.1 Two sorts of relationship

- **Belongs to:** a record that exists only inside another (the third column of §2). A journey's intents, sums, budgets, moments, notes, documents, carried things and trail belong to it; a file belongs to the record it was added to. Deleting the owner deletes what belongs to it, after asking. A journey's records are found together this way, in one read.
- **Links:** every other relationship, each a small record (from, role, to), readable from either end, **always optional**. Many-to-many unless a role allows only one (§3.3). A place's page, a person's page or a thing's history is one lookup.
- **One reference is part of a record,** not a link: which thing a carried thing is. A thing removed from your library leaves the journeys it was on, after asking.

### 3.2 Missing, and deleted

- **Missing information is normal.** Every record is whole without its links, and every screen draws it so.
- **Deleting one end deletes only the link.** Delete Meera, and the dinner plan stays, no longer *with Meera*; delete the plan, and Meera stays. "No dangling links" means only that no link points at a record that is gone; it never means a record needs its links.
- **Deleting something used elsewhere says so first:** "Meera is in 3 plans and 2 moments. They stay, without her."

### 3.3 The roles

A short, fixed vocabulary. **How many is counted from the record that points:** the charger is *with* at most one person, while Ravi can have any number of your things; a follow-up comes *from* one meeting, while one meeting can lead to many follow-ups. Any number of records may point at the same one.

| Role | From → to | How many from one record | Example |
|---|---|---|---|
| **at** | an intent, sum, moment, carried thing or document → a place; a person → where they live | at most one | dinner *at* Mango Tree; the charger left *at* the homestay; the booking *at* the homestay; Meera *at* Bangalore |
| **with** | an intent, sum or moment → a person; a journey → who travels with you; a carried thing → who has it | any; a carried thing at most one | dinner *with* Meera; owe Ravi 500; Goa *with* Meera and Ravi; the charger is *with* Ravi |
| **about** | an intent, sum or moment → a thing; an intent or sum → a document | any | buy sunscreen; a scarf bought; lost my sunglasses; renew the passport; the visa fee |
| **for** | an intent, sum or document → an intent; a sum → a sum; a carried thing → an intent | at most one; a carried thing any | book a table *for* dinner; the bill *for* dinner; the ticket *for* the train; the refund *for* the cancelled ticket; boots *for* the trek |
| **from** | a moment → the intent it came from; an intent → the moment it came from | at most one | met Meera *from* the dinner plan; did yoga *from* the habit; follow up with Lakshmi *from* meeting her |
| **in** | a sum or budget → a category; a thing → its group; a carried thing → a carried bag; a place → a larger place; a journey → the longer journey | at most one | taxi *in* travel; ₹5,000 for food; the charger *in* Electronics; the charger *in* the cabin bag; the temple *in* Hampi; the Hampi weekend *in* the Bangalore stay |
| **to** | a journey → a place | any | Hampi & Badami *to* Hampi and *to* Badami |
| **uses** | a journey → a library document | any | Goa *uses* my passport |
| **whose** | a document → a person | at most one | Meera's passport |
| **knows** | a person → a person | any | Meera *knows* Arjun; how (her husband) is a few words in the person's note |
| **mentions** | a note → anything | any | "the boulders glow at dusk" *mentions* Hampi |
| **shows** | a file → anything | any | a photo *shows* the temple; a receipt *shows* its sum |

*In* never makes a loop (a bag in itself or in something inside it; a place or a journey likewise). **Where a note was written is not a link** but a position per writing session (§2.6); the places it is about are what it *mentions*.

### 3.4 Who can point at what

| From ↓ · to → | Place | Person | Thing | Group | Journey | Intent | Moment | Money | Category | Carried | Document | Anything |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **Journey** | to | with | | | in | | | | | | uses | |
| **Intent** | at | with | about | | | for | from | | | | about | |
| **Money** | at | with | about | | | for | | for | in | | about | |
| **Budget** | | | | | | | | | in | | | |
| **Moment** | at | with | about | | | from | | | | | | |
| **Carried** | at | with | | | | for | | | | in (a bag) | | |
| **Thing** | | | | in | | | | | | | | |
| **Document** | at | whose | | | | for | | | | | | |
| **Place** | in | | | | | | | | | | | |
| **Person** | at | knows | | | | | | | | | | |
| **Note** | | | | | | | | | | | | mentions |
| **File** | | | | | | | | | | | | shows |

A new cell later is a line in the schema, not a new store.

### 3.5 The rules

1. **A link is never required.**
2. **Deleting a record deletes its links and what belongs to it, never what it links to,** in one transaction.
3. **One way to write each thing:** no free-text places, people or things inside records. "Dinner at Mango Tree" finds Mango Tree among your places (by spelling, sound and meaning) or makes it, and links it.
4. **Links are made where words are read:** the + bar, the forms and the journal make them; you can add, change or remove one by hand.
5. **A link carries nothing but its role.** Anything more (an amount, a state) belongs on a record.
6. **How many is kept by how links are keyed:** a role allowed once has one slot per record (keyed `[from, role]`), so a new link replaces the old in the same transaction, saying so where it matters ("the charger moves from the cabin bag to the day bag"); a role allowed many times is keyed `[from, role, to]`. This keeps *at most one* true even when two devices are combined.

## 4. Values, states and identity

### 4.1 Values

Every value on a record has one of a few types, each defined once with its codec:

| Type | What it is | Kept as |
|---|---|---|
| **Day** | A calendar day, the same everywhere | the date (`2026-10-12`) |
| **Clock time** | A time by a place's clock: dinner at 8 in Kyoto stays 8 pm in Kyoto | the local date and time, and the time zone (IANA) |
| **Instant** | When something happened or was written | milliseconds since 1970 (UTC), and the phone's time zone then |
| **When** | An intent's time (§2.3) | one of its forms; an interval's two ends each keep their own zone (a flight leaves 10:00 in Delhi, lands 14:00 in Dubai); *before leaving* points at the journey's start; *on arriving* points at a place |
| **Duration** | How long: a reminder's lead, a stay's nights | minutes or days |
| **Repeat** | A schedule or a quota, with except and also-on dates | the rule's parts, after RFC 5545 |
| **Amount** | A sum of money | a whole number of the currency's smallest unit (paise, cents; yen have none) and the currency (ISO 4217); never a fraction |
| **Count** | How many | a whole number above zero |
| **Position** | A point on Earth | latitude, longitude, and how far off it may be (metres) |
| **Text** | Words: a name, a note, the exact spot | a string, trimmed and bounded |
| **State** | Where a record stands (§4.2) | one of its kind's states |

**Time is kept as meant and computed in UTC.** A clock time keeps its local time and zone, after the model of JavaScript's Temporal (plain dates, zoned date-times, instants, durations), including its rule for times skipped or repeated at daylight-saving changes (the earlier of two; shifting forward by the size of a gap). Instant comparison and elapsed duration use UTC. Calendar arithmetic and recurrence generation operate on local dates and times first, then resolve each occurrence in its zone. “Tomorrow at 8” is not “24 hours later”; adding a calendar month is not adding a fixed duration. The supported DST disambiguation is explicit. A repeating occurrence has a stable nominal identity separate from a moved occurrence’s actual time. A plain day is placed on the time line by its journey's zone when needed.

**Pass 2c's temporal contract:**
- Clock values keep `day`, canonical `HH:mm:ss.SSS` local `time`, IANA `zone` and `disambiguation: "compatible"`. Temporal resolves them; there is no device-zone fallback or hand-written DST guess. Every date and time in the app goes through Temporal, and nothing uses `Date`: the browser's own Temporal, or, where a browser lacks it (Safari, for now), Ayana's `temporal.js`, the pinned `temporal-polyfill` built beside `app.js` and loaded from there before the app starts, never from a CDN. The app starts only once Temporal is present, so graph code never meets its absence (were it absent, resolution would fail loudly rather than guess a zone). A local time typed into a form resolves exactly as a clock value does (`compatible`). Node development, QA bundling and CI target Node 26, which has Temporal built in; the unit suite also runs on `temporal.js` alone, as part of `npm test`.
- Observed instants keep milliseconds and the observer's zone, including dates before 1970, bounded to UTC years 0001–9999. Clock values also use years 0001–9999; resolving or projecting beyond these bounds fails. Projecting the later instant in a repeated hour to a clock value loses which occurrence it was: preserve the observed instant. Future clock values keep the intended local time; resolutions use the host's current zone database.
- `When` distinguishes a day, inclusive days, a clock interval with independently zoned ends, a day/clock deadline, before-leaving and arrival. Intervals compare instants. Before-leaving needs a journey. Arrival uses its ordinary `at` link; losing that link preserves the record, with an unresolved trigger. Requiring a target at creation/execution belongs to the action layer, not a permanent relationship minimum.
- Reminders distinguish elapsed minutes from calendar days and can keep a snoozed instant. A reminder needs an explicit clock anchor; a date-only value never invents a time. Money payload version 2 supports either a day deadline or `dueAt` clock deadline, with a reminder only for the latter. Paying must remove pending deadline/reminder fields. Document expiry-day reminders remain their existing separate value.
- A repeat has exactly one anchor. A repeated plan derives it from its `when`; a habit without a calendar plan has `rhythmStart`. Day-based repetition takes an explicit intent zone or its journey's zone. The timing editor transfers the anchor explicitly when changing these facets. Deadlines and arrival/before-leaving triggers cannot repeat in this first contract; quotas use date-only anchors. A repeating intent stays open or cancelled; its kept times are moments, not a done/reached state on the intent.
- Schedules support every N days/weeks/months, ISO weekdays (Monday first), positive or negative month dates, and up to 96 intraday times. Alarm-style windows compile to that same finite time list. The anchor must match the rule; missing month dates are skipped, never clamped or counted. Calendar-month arithmetic separately requires an explicit constrain/reject policy. This is an RRULE-inspired subset, not a general RFC 5545 parser: DST gaps deliberately use Temporal's compatible shift, not RFC omission of nonexistent times.
- Choose `count` or inclusive `until`. Count applies to base occurrences before exclusions. Added occurrences form a set union, exclusions win, and moving an occurrence retains its nominal date/time key and UUIDv5 (namespaced by the intent). An added occurrence is within the anchor/end/journey bounds. An explicit move may carry an in-bounds source outside those bounds. Different nominal occurrences moved or resolved to the same instant remain distinct.
- Expansion returns occurrence **starts**. Its query is a window of requested civil days after explicit moves, before DST resolution; it is not a UTC-range query or an interval-overlap query. Each timed result includes its resolved instant and sorts by that instant. This distinction matters for a skipped civil day such as Samoa's 2011-12-30. Nominal identity never uses the resolved instant or an explicit move's destination. Window partitioning is tested for civil-date schedules; timeline interval expansion remains application work.
- Reference expansion is bounded: at most 3,660 inclusive query days, 36,600 scanned days, 100,000 candidates, 10,000 returned starts, and 1,000 entries in each exception list. Uncounted schedules seek directly to the query window; counted schedules scan from their anchor until the count is exhausted. Validated moved sources are fetched directly. Exceeding a limit fails without a partial result; these are safety bounds, not a claim of optimized hot-path performance. Counted moves are also checked at the record-graph boundary.
- Quotas define calendar-day, Monday-week or month buckets, an optional positive target, and anchor/end/journey bounds; partial buckets are clipped but targets are not prorated. Missing target means flexible, never zero. Quota exception dates, per-occurrence duration expansion, richer RRULE clauses, native-capability UI and before/after state actions remain later work.

**Sums add exactly.** Whole smallest units, per currency, from a pinned ISO 4217 minor-unit table (not browser display rounding); inputs and persisted totals stay within the safe-integer range, intermediate accumulation is exact and order-independent; a total in another currency only from your rates (§2.5). Implemented in phase 7 (ARCHITECTURE.md §8).

### 4.2 States

A record that moves through stages has a fixed set of states and moves, declared in the schema; the value codec checks the state; the action validator checks a move against its before-state, and each move is an action kept in `events`.

| Kind | States | Moves |
|---|---|---|
| **Carried** | need, ready, packed, with me, packed for home, home; lost | the existing moment-specific target and undo moves (for example need → packed in Pack), not adjacent ordinal steps; lost from any state, with its previous state retained, and found back to that state; a lost thing is never asked to be packed for home |
| **Intent** | not yet, done, cancelled; for an intention, reached | done and back; cancelled and back; a repeating intent is never done: its times are moments |
| **Money** | planned, done | paying or receiving makes it done; Undo takes it back |

### 4.3 Identity

"One way to write each thing" holds only if a mistake can be put right:
- **Other names:** a person, place or thing answers to several ("Ravi", "Ravi bhaiya"; "Mango Tree", "the Mango Tree café"); the reader finds it by any, and a new spelling can be added to one you keep rather than making a second record.
- **Merging** two records is one undoable action: every link and owned record of one moves to the other (where a role allows one, the kept record's link stays); its names join the other's; the duplicate is deleted and remembered **with the id it was merged into**, so a link made to it on another device follows it.
- **The reader learns from merges** as from corrections: they are observations of which names mean the same record.

Phase 9 implements same-kind identity merging as a reviewed graph command. Scalar conflicts keep the survivor's values; names and contacts join; singular-role conflicts keep its link. Merging Things also merges overlapping carried occurrences on a journey, preserving their incoming links and other belongings. The review is invalidated by changed facts, including new incoming links. Tombstones retain `mergedInto`; links submitted to a merged target follow the redirect chain. Undo restores the whole change and rejects later edits. The current naming/merge sheets are on People, Your things and visited Places; broader surfaces remain phase 11.

Identity merge is constrained by the existing graph invariants. It does not rewrite a scheduled occurrence's nominal UUID namespace or a trail chunk's journey/day identity. Merging an intent whose kept nominal moments would change source, a journey with observed trail chunks, conflicting budget scopes, or cyclic containment is rejected atomically. These observed identities need a separate reconciliation policy, not a guessed transfer. Merge observations are explicit identity feedback; they do not train the kind-correction learner as if identity were a kind label.

A capture plans through the ordinary services against a private coherent snapshot, then validates the unchanged read facts under the write lock. One storage transaction commits all records, links, history and eligible observation evidence. Intermediate planning has no database access or cache notices. Conflicting incoming changes reject the entire command; there is no partial save or automatic reinterpretation. Phase 12 traces the base values actually read, including object presence and collection membership, and checks all written rows. Changed read facts or phantoms reject the whole command; concurrent unread payload edits survive. Readers that scan broadly remain conservative. Final command drafts still use the full resulting-graph validator.

The reader's named references become schema-checked roles. Event locations and named meeting places are Places, not a second stored free-text location; an exact spot on a carried belonging remains a value. A meeting with several names becomes one moment. Exact aliases reuse an identity. Colliding primary names fail explicitly and can be disambiguated through distinct names/aliases or reviewed merging; tied secondary references offer a choice before saving. A selected reference that has disappeared or cannot fit the source's roles rejects the command.

Opt-in evidence retains the original line, selected reading, displayed reading/kinds/record choices, diagnostic candidate scores, clock/context, engine/model/schema versions, written values and links, created identities, and the committed change-event ID. Exact unique literal ranges use UTF-16 offsets into the original line; values without an exact literal range are labelled derived rather than assigned invented spans. Secondary reference token ranges are retained. Kind entropy remains diagnostic, not calibrated uncertainty over complete graph interpretations. Consent revision, installation identity and erasure generation are checked at the same commit boundary. Without learning consent, raw reading evidence is not retained; operational creation/link provenance still names the reader.


## 5. The schema

**One module** declares the kinds (§2), roles with how many (§3), value types (§4.1), states (§4.2) and actions, versioned. The data layer and the reader both import it; nothing keeps a second list. A reading produces three different things, and the schema keeps them apart:

| | What it is | Example | Where it lives |
|---|---|---|---|
| **A link** | An arrow between two records, by a role | dinner *with* Ravi | `links` |
| **A value** | A typed value on one record | dinner *on* Friday; a sum *of* ₹450 | the record |
| **An action** | A typed edit from one state of the data to the next | *move* dinner to 9 pm; *pay* the homestay | applied to records and links, kept in `events` |

- **Each kind has a versioned codec** that checks and bounds every record on every read and write.
- **The reader's sorts are generated from it, one to one:** kinds become entity sorts; Day, Days, Clock time, Duration, Amount, Count and Text become Ω's date, date-span, time, duration, amount, quantity and text; actions become its action sort. Ω0's own list (plan, task, payable, rhythm apart) is replaced when Ω resumes.
- **Schema changes** declare their semantic mapping explicitly. A categorical description can clarify that mapping but does not implement conversions or prove that behaviour is preserved. This unreleased app requires no legacy-data conversion. **New kinds and roles** are lines in the module, never a new store.

## 6. Storage

The engine is **IndexedDB**: built in, nothing to download, saved on commit, proven here. The repositories keep it behind one boundary. (Why not a graph database, SQLite or Postgres: DATA-LOG.md.)

### 6.1 Four stores in one database

| Store | Holds | Key | Indexes |
|---|---|---|---|
| **`records`** | Every record of every kind | `id` | by owner (`[owner, kind]`): a journey’s direct records; by kind, which also finds what belongs to nothing; by kind and day, for date order; **the inbox**, holding only records marked waiting to be sorted |
| **`links`** | Every link | a role allowed once: `[from, role]`; a role allowed many times: `[from, role, to]` (§3.5, rule 6) | by target (`[to, role]`): what points here |
| **`events`** | Changes, observations and compacted history (§6.5) | `id` (time-ordered) | by subject; by type |
| **`settings`** | The settings that travel with you, one entry each, checked by the schema: theme, sky look, moon names, default currency, the shortcut, the reader, grouping, learning from corrections | `key` | none |

The table describes the destination. Schema 24 indexes records by `kind`, `owner` and `[owner, kind]`, links by `from`, `to`, `role`, `[from, role]` and `[to, role]`, and events by `stamp.wall`, `type` and `evidence.observation`. The inbox uses a derived numeric `_waiting` index key (IndexedDB does not index booleans); that derived storage field is checked on read and excluded from canonical snapshots/backups. Date and record-subject indexes remain for the readers that will consume them. `appMeta` still holds local health/export metadata alongside the four graph stores.

### 6.2 Records, ids and reads

- **Every record** carries `id`, `kind`, its `owner` when it has one, `createdAt`, its change stamp (§6.4), who made it (you, the reader, another device), and its kind's fields.
- **The implemented envelope** has `schema` (graph vocabulary version), `version` (that kind's payload version), `id`, `kind`, optional `owner`, `createdAt` (milliseconds and observer's zone), `stamp`, `revision`, creation `provenance`, `inbox`, and a typed `data` payload. Unknown fields/versions are rejected; reads return detached, deeply frozen values. Creation provenance distinguishes user, reader (engine and version), and import; the original provenance survives a transfer to another device. The change stamp names the latest writer. Retyping retains identity and creation metadata and explicitly replaces the payload and incompatible relationships.
- **Implemented codecs** cover journey, place, person, thing, group, carried, money, budget, category, document, intent, moment, note, trail and file. `recordGraph` checks payloads together with topology and owner-dependent temporal context. File publication requires verified bytes; a file identity cannot change its type, size, checksum or image dimensions, including through retained history. Trail payloads are checked as bounded packed UTC-day chunks; asynchronous semantic-id verification runs before writes and restores. Notes retain their journal type, text, pin, important-until day and writing sessions; sessions on the same local day/zone with exactly equal geotags (including accuracy) coalesce to their earliest/latest instants. This does not infer continuous writing or a named place. Moments retain optional observed day/instant, count, geotag and historical nominal occurrence information even after losing their last link. Pass 2d/3a adds link provenance, persistent link/event envelopes and before/after state checks at the action boundary (§6.4); decoding alone does not authorize a transition.
- **Ids** are UUID version 7 (unique anywhere, ordered by time). A record unique by its meaning (a trail's day, a setting, one date of a repeating intent) gets a **name-based UUID (version 5)** from that meaning, so two devices make the same id.
- **Identity encoding:** UUIDs have one canonical lowercase spelling. UUIDv7 retains all 48 timestamp bits and uses cryptographic randomness; ids within one millisecond, or after a device-clock rollback, do not establish edit order. UUIDv5 uses the standard namespace and UTF-8 name; semantic names use a versioned JSON tuple with the purpose first, avoiding delimiter collisions. The semantic namespace and each kind's exact meaning key are fixed when that kind's write path is built. Compute asynchronous name hashes before entering an IndexedDB transaction.
- **A journey opens from one coherent repository snapshot:** its records, relevant owned descendants, incoming and outgoing links, and referenced library records. This may need several indexed requests within a consistent read transaction; it is not a one-request guarantee. Bound loaded records and measure latency. Consolidating stores must not invalidate every cached journey after an unrelated write: cache dependencies name affected records, owners or query ranges.
- **Implemented in pass 3b:** `GraphRepository.journey` follows ownership recursively, includes incoming links to that ownership subtree, and closes over outgoing references, intrinsic Thing references and owner ancestry in one readonly transaction. External journeys reached through links do not expand their owned subtrees. `related` reads one record, its direct children and incoming/outgoing links, optionally filtered by role; `byKind` and `owned` use indexes too. These queries exclude history and settings and validate and freeze their results. Each index range is limited to 10,000 records or 50,000 links; a journey also enforces those totals across its closure, with at most 100,000 scheduled requests. Overflow fails explicitly. The repository remembers at most 64 queries. Commit notices name affected record ids, old/new owner and kind ranges, link endpoints and setting keys; unrelated completed queries retain their snapshots across tabs. Pending reads are invalidated conservatively, failed reads are retried, and restore clears all cached queries. Phase 12 wires journey screens to `journeyDirectory`: the same indexed closure plus global library directories and default currency in one readonly transaction. The additional library ranges count against the closure bounds. Screen profiles project that shared result; they do not open separate feature transactions.
- **Implemented in phase 4:** library queries select their record kinds and relevant membership links through indexes in one transaction, then project the screen/service shapes. Group names and suggestion flags are read from `in` links and group records; currency comes from the journey and the overall limit from its budget. Those views are never persisted as duplicate library rows. Mixed writes validate both the graph and all remaining feature references before one commit. Ordinary feature writes check their referenced graph records within their write transaction. Web Locks serialize writer actions, not open tabs; tab notices let any later reader discard an affected cached result. This is separate from future device handoff.
- **Search** (the + bar's index) and the read models live in memory, rebuilt from the stores. Everything learned (vectors, embeddings, statistics) is likewise derived, in memory or a rebuildable cache, never stored as your data, and each names what it is rebuilt from.

### 6.3 The one write path

Every write goes through one path, in one transaction, so nothing is written around it:
- each record checked by its codec, each state move checked;
- the resulting graph checked against endpoint kinds, ownership, intrinsic references and cardinality (one slot where allowed once); no loop through ownership or *in*; a carried bag and its contents share a journey, and a thing is carried at most once per journey;
- deleting a record deletes what it owns and every link touching any of them;
- the change stamped, with who made it, and appended to `events`; a deletion remembered (which record or link, when).

Who made a record or link (you, the reader, another device) is kept on it, so a link the reader only suggests can be shown as a suggestion and confirmed with a tap.

IndexedDB does not check links itself; this path does. Validation is against the complete result of an action, including incoming relationships when retyping or merging. A pure topology planner publishes nothing on failure; persistent values, relationships and change events must then commit together. Undo is a new validated action and must not overwrite unrelated intervening changes.

Autonomous trail observations are the exception to undo history: their point bytes live only in trail records, with causal revisions and commit notifications. Repeated before/after copies would grow quadratically and could resurrect forgotten positions. Trail changes and links touching trails are excluded from durable undo events. Forgetting clears live chunks and retained local checkpoints, retaining a monotone timestamp boundary against delayed callbacks. Previously downloaded backups are outside the app's control.

### 6.4 Clocks, tabs and the fields sync needs

**Persistent action contract (passes 2d/3a and 3b):**
- `GraphRepository.commit` accepts detached plain-data actions: record drafts, required expected revisions (or explicit absence for creation), deletions, link additions/removals, and explicit transition/retype markers. Callers cannot supply creation metadata, revisions or clocks. Complete-record replacement removes optional fields by omission. The whole final graph must validate. Ordinary commits record local user actions; capture and acts consolidate a private command draft with reader provenance. Storage reuses the immutable snapshot already decoded in its transaction, avoiding a duplicate input validation; resulting graphs still undergo full validation.
- Link changes advance their source record as well as the link slot. Stale source reads cannot overwrite a later relationship choice. Ordinary-target deletion removes affected links and advances surviving sources; ownership and Thing → Carried deletion cascade. Unrelated record edits can commit from the same read snapshot. A no-op emits no event and consumes no durable clock step.
- State edits require explicit transition markers. Losing preserves the prior packing state and finding restores it; completed/cancelled intents must reopen before another closing transition; planned/done money changes must satisfy the resulting payload rules. Packing targets, repeated-intent keeping and money transitions use explicit action services.
- One synchronous decision inside an active IndexedDB request validates and queues every record/link/setting write, the change event and the installation's HLC. The promise resolves at transaction completion. No hashing, network or timer wait occurs inside the transaction. Any validation, request or quota failure aborts everything, including clock advancement, with no commit notification.
- Deletions retain record and link tombstones. Events keep before/after states, actor and stamp; ordinary creation cannot reuse a deleted record identity. Undo compares all affected current states to the event's after-states, then revalidates the inverse as a new causal action. It preserves identities and creation metadata and cannot orphan a new dependent record or overwrite a later edit.
- Installation identity and clock live in a reserved, nonportable settings row. Restore generates a fresh actor and advances beyond the restored frontier atomically. Export/restore use one transaction covering all graph stores; format version 9 requires the complete graph section, including tombstones/history and retained observations, with an empty former feature `data` envelope. No old backup conversion is provided. Checkpoints fingerprint graph data and settings too.
- Reference bounds are 100,000 stored record states, 500,000 link states, 20,000 retained action events, and 1,000 entries per command list. Full reference snapshots validate the complete bounded state, including history. Warm ordinary writes reuse a private immutable proof only after checking the installation device and generation in their transaction. They validate the affected connected component, including incoming relationships, intrinsic references, redirects and global uniqueness/arithmetic cohorts. Closure still scans the graph and can span it; no constant-time or production large-history throughput claim is made. Cold loads, restore, undo and command drafts retain full validation. Compaction bounds older events, and files have complete recovery. Distributed merge admission/projection remains later work.
- All eight portable choices are authoritative per-key settings: theme, sky look, moon names, default currency, shortcut, reader, grouping and learning. The app loads their committed snapshot before accepting input. Saves update the visible choice only after commit; changes in another tab and restores refresh the snapshot. The theme startup mirror is repaired after loading and on commit notices; backup never reads it as truth. Old localStorage choices are ignored, with no migration. Device permissions, dismissed hints and the last-export reminder remain local. The default currency accepts the pinned ISO 4217 minor-unit table, as do sums and budgets. Graph operations that resolve temporal values use Temporal, which the app makes sure of before it starts (the browser's own or `temporal.js`).

- **Change stamps are hybrid logical clocks:** the time, a counter for the same millisecond, and the device, with a defined tie-break so stamps have a total order. Clock order does not prove causality: conflict detection requires retained causal context or explicit revision ancestry, separate from the clock. Each device also keeps the stamp of what it last took in from each other device.
- **Per-record causal revisions** are sorted vectors of `(device, sequence)` entries. Missing means zero; a local edit increments that record's entry after incorporating its observed context. Componentwise maximum joins knowledge; componentwise comparison distinguishes before, after, equal and concurrent. This does not merge payloads or implement a conflict store. Concurrent payloads must still be retained; equal revisions with different payloads must be rejected by the future write/merge boundary. These vectors are not database-wide delivery watermarks. Writers on the same installation must serialize; restoring or forking an installation starts a new device identity so its counters cannot be reused. The present bound is 256 device entries per record, with explicit failure on overflow and no silent truncation.
- **Clock bounds:** unsigned 48-bit Unix milliseconds and a 32-bit logical counter, then canonical device id for ties. Counter overflow advances the logical millisecond; exhausting that range fails. Pass 2d/3a persists local clocks, revisions and data together. Admitting remote clock skew and tracking received watermarks belong to sync work.
- **Tabs take turns, with Web Locks:** each write action (read, decide, write) holds a Web Lock for its span, so two tabs never interleave halfway through an action; one tab records the trail at a time. Both tabs keep working as today (Study Director's locks, adapted). Tabs still tell each other of writes over `BroadcastChannel`.

### 6.5 Events: observations, changes and retained history

**Observations.** Transient keystroke previews stay in memory. With learning enabled, one observation is kept for a committed interpretation, plus explicit feedback referring to it (a correction, record choice, undo or merge). The opt-in and its deletion controls apply to observations and derived learning together. Accepted guesses are not ground-truth labels. Each observation records:
- the line as typed, when, and the engine and its version;
- the candidate readings with their scores (the best few), and how sure the bar was (entropy, margin);
- which words gave what: for the reading kept, the span behind each value and link ("at 8" gave the time; "Ravi" gave *with*);
- for each name in the line, the records offered and the one picked, or that a new one was made;
- the context: the journey in view, the screen, what the bar showed (the guess alone, an alternative, a question);
- what you did: kept it, changed the kind, picked another reading or record, undid it.

These cannot be rebuilt afterwards; learning, calibration and every fair comparison between readers need them (OMEGA-2.md).

**Observation contract (phases 8–9).** `events` now admits a strict immutable observation variant, separate from undoable changes. It retains the original untrimmed line, observer time/zone, engine/model/semantic versions, context, selected reading, diagnostic candidate meanings and scores, original token spans, offered/picked record ids, action and sampling policy. The shipped model version and a digest of the correction view identify the learning state used. Lattice entropy/margin are explicitly **kind-only**; rule/editor paths record uncertainty as unavailable. These are not full semantic probabilities, calibrated confidence, or an Ω silent-error guarantee. Token spans describe diagnostic lattice pieces; phase 9 adds written-value/link execution evidence and available original ranges, created identities, the last displayed reading (or an explicit not-displayed marker), and reader provenance on capture records and changed links. Selected secondary-reference choices retain their offered alternatives.

Learning is off by default. Eligible committed top-bar readings use `all-committed-v1`; explicit editor/undo feedback uses `explicit-feedback-v1`. Evidence is bounded to 10,000 utterance characters, 20 candidates, 200 spans and 64,000 JSON characters; inbox evidence additionally requires a selected payload of at most 40,000 JSON characters. Longer inbox notes still sort, without truncating the source to fit an observation. Retention keeps at most 500 events, ordered by HLC and identity, removing dependent feedback when its source goes. Only explicit changed-kind feedback becomes a correction label. Accepted guesses are evidence, never labels or an unbiased calibration set.

Inbox sorting, top-bar capture and acts commit their eligible observation atomically with the change. An evidence/storage failure rolls back the whole command. Delayed writes carry a lease over consent revision, installation and erasure generation; forgetting, off/on and restore invalidate it. Forgetting is permanent, clears derived caches and local recovery copies, and writes no undo before-image. Automatic recovery omits observations; downloaded backups can retain them and are outside the app's erasure control.

**Changes:** each change to a record or link (what, when, by whom: you, the reader, another device), serving undo, merging, learning and any later study of a journey. **Compaction** (§11): changes kept whole for a year, then folded into each record's first and latest state; a deleted record keeps only that it was deleted, and when. Observations have a bounded retention policy, with sampling rules and model/schema versions recorded. Corrections can be prioritised, but a correction-heavy sample is not an unbiased calibration set. Forgetting learning removes the relevant observations and derived models; operational change events must not reintroduce forgotten learning. Calibration data, training data and the final blind comparison are distinct. Operational tombstones and conflict ancestry have their own retention contract; an arbitrary one-year cutoff must not resurrect deleted data on another device.


**Implemented retention contract (phase 12):** full change events whose HLC wall time is strictly before the previous UTC calendar anniversary are compacted; the whole anniversary day is retained and leap day clamps to February 28. First/latest states are stored in a distinct, non-undoable history event. Currently deleted records and links keep only their tombstones in that summary, including merge redirects. Current operational state is never discarded. Recent Undo remains available; compacted actions are no longer undoable. Existing recovery snapshots retain their own history and file references. Startup idle cleanup and Settings → Older history use the same maintenance service. File sweeping protects bytes referenced by current records, either retained history form or any recovery snapshot. Observation erasure remains separate, and trail points never enter a summary.


### 6.6 Settings, in three tiers

As Study Director keeps preferences:
- **Settings that travel:** in `settings`, one entry each with its own stamp (so two devices changing different settings both keep their change), carried by backups.
- **Startup mirrors:** a disposable copy of the theme (and any setting the first paint needs) in localStorage, repaired from `settings` once read; a test fails if a mirror is ever read as the real value.
- **This phone only:** tips and hints seen, location asked and on, when this phone last saved a backup: in localStorage.

### 6.7 Every place data lives

One registry, checked by a test: any store, key or folder used without being listed fails the build. Every durable name (store, key, folder) is defined once, never typed where it is used.

| Surface | Authority | Holds |
|---|---|---|
| IndexedDB `ayana`: `records`, `links`, `events`, `settings` | **Your data** | Everything you write, the settings that travel, observations and changes |
| IndexedDB `ayana-checkpoints` | **Recovery** | Up to 12 whole copies of the stores, at idle moments. File bytes are not copied (they never change); a snapshot names the ones it needs, and the sweep keeps them |
| localStorage | **This phone only** | This phone's choices and the startup mirrors (§6.6) |
| sessionStorage | **This tab only** | Where the next screen opens |
| Memory | **Worked out** | Read models, the sky, search, the hero's pictures |
| Files with the app | **The same for everyone** | `app.js`, word meanings, fonts; the atlas as shipped |
| OPFS `files/` | **Your data, as bytes** | Photos, scans, PDFs and audio, one file per record, named by its id; only when Ayana is served |
| OPFS `thumbnails/` | **Worked out** | Small image previews, rebuilt when missing; PDFs use the native viewer |
| OPFS `atlas/` | **The same for everyone** | The atlas and region files; fetched again if lost; never in backups |
| Backup file | **A copy you keep** | The four stores. Through the rebuild a plain copy of whatever stores exist; later Study Director's backups, with files |

The database is kept for good (`navigator.storage.persist`), as today.

## 7. Several devices

**Sync is a checkpoint handoff, not continuous sync,** as Study Director does it: saves kept like a repository (backups as saves, for example in your Google Drive), and **one device active at a time** for one profile: you finish on one, and the next takes in its latest save. It is built after this programme (LATER.md); the data is ready for it from phase 3 (§6.2, §6.4).

**Combining two saves** happens only if the handoff was skipped (two devices used offline). It is a join of retained facts followed by a deterministic visible projection. The projection is never fed back as a destructive replacement for the merge state:
- **The join:** for each record, setting and link slot, the latest stamp wins; links allowed many times are a set, each added or removed by its latest stamp; a trail's day record joins the points of both.
- **The projection**, computed from the complete retained merge state: a link to a record deleted elsewhere is dropped; a record whose owner was deleted elsewhere goes to the inbox, not away; a loop made by two *in* links is broken at the older; a link to a merged record follows it.
- **A real conflict gets a quiet choice, never a question:** when both devices changed what the same record says since they last met, the later version shows and the other is kept beside it; a calm *two versions* item in the inbox offers keep this, keep that, or keep both, whenever you get to it.

The retained merge state must satisfy associativity, commutativity and idempotence; deterministic projection alone does not prove these laws. For example, `A in B` (older) and `B in A` (newer) form a cycle; discarding the older link during an intermediate merge loses information if a third save later replaces `B in A` with `B in C`. Keeping raw facts permits the valid `A in B` to reappear in the projection. Three-device permutations, deletion/recreation, merges and compaction are required test cases before sync can claim these laws. How many checkpoints, and Study Director's conflict rules in full, are settled when sync is built.

## 8. With HERO.md and PLACES.md

They change only in which records they read:
- **The hero's sky** reads a journey's latest position (the last point of its trail), else the place it goes *to*, found by name in the atlas (stage 6), else its time zone's city. Its **landscape** is a value on the journey.
- **The sky of memories** reads the journey's notes, by the days they were written in.
- **The atlas, the trail and geotags:** §2.8. The map draws a journey from its trail, else its *to* places.
- **Names:** *places* are the places you know (records); *the atlas* is the world's list.
- HERO.md and PLACES.md describe the current graph-backed trail and whereabouts projection. Their atlas, map and geotag work remains separate; phase 12 reconciles their implemented and still-planned boundaries.

## 9. Screens this design brings

Built in phase 11 (unless noted), each kept calm:
- **Everyday:** a page for intents and sums with no journey, reached as the inbox is: a card on Home when something on it is due or open, a link in Settings, later the shortcut.
- **Side trips inside the longer journey:** a seventh part, *Side trips*, after the six, present only when there are any. Each is a small strip: its own hero at its place, or one of its photos; a tap opens it.
- **Side trips on Home:** small squares beside the journey's hero, one per side trip, its hero or a photo, no name shown; they grow downward and leftward; a tap opens one. On a phone they may line up along the hero's lower edge instead. They are still pictures, prepared ahead (only the main hero moves, STYLE.md), and each carries its name for screen readers and on hold or hover.
- **The inbox on the shortcut,** beside *Things*, *People & places* and *Journal & rhythm*; Home's card and the link in Settings stay.
- **Behind a tap:** how a sum was paid; the exact spot a thing was left; a plan's end time ("until" appears only if wanted).
- **Shown simply:** a cancelled intent struck through; a lost thing; a to-do due on arriving.
- **Files** (phase 10): adding photos, PDFs and audio to documents, notes and journeys; a plain word when Ayana is opened as a file.

## 10. Order of work

Thirteen milestones, split into smaller implementation passes where useful. **A gradual swap:** schema 18 adds the four stores beside today's, in the same database, and each area moves over completely (domain types, repository on the new store, services) before its old store is removed. The services offer useful seams, but their contracts still name the old feature-specific records. Each vertical pass must explicitly move its service/read-model contract and preserve one authoritative representation; no speculative legacy compatibility layer is required. The reader keeps its kinds (plan, to-do, habit…), mapped onto intent facets where it saves. **After every pass:** run the checks appropriate to the changed behaviour, record actual results and blockers in DATA-LOG.md, and preserve the reader baseline unless deliberately changing it. Full browser and performance QA gates integration into the app. Do not repeatedly inspect blind evaluation data while developing Ω. The owner reviews each completed pass; passes may be regrouped under the current authorisation.

| # | Phase | What it delivers |
|---|---|---|
| 0 | **Design** (documents only, done) | This page, LATER.md consolidated, DATA-LOG.md begun |
| 1 | **The regression net** | §12 as a checklist test: every row proved through the services or the real app, never the storage, so it survives the move; gaps filled with tests of today's behaviour |
| 2 | **Foundations** (pure code, no screens) | The schema module and codecs (§5); the value types and their mathematics (time after Temporal's model, intervals, repeat rules, sums per currency, positions) with property tests; UUID version 7 and 5; the hybrid logical clock; the storage registry and its test (§6.7) |
| 3 | **The new store beside the old — complete** | Schemas 18–19; the write path (§6.3); Web Locks; coherent indexed journey and adjacency reads; selective remembered reads and tab messages; snapshots of the new stores; causal fields for future sync; all eight portable settings, startup mirrors and device-local choices; a plain backup of the stores. Passes 2d/3a and 3b; feature cutover begins in phase 4. |
| 4 | **The library — implemented** | Places, people, things and stable groups, categories, documents; graph-backed service read models and atomic dependent writes. Core journeys, home currency and overall budgets moved as ownership prerequisites. Seven old stores removed in schema 20. |
| 5 | **Journeys, carried things, the trail — implemented** | Optional dates, landscape, exact rates and side trips; carried belongings with lost/found state, nested bags, at/with/for links and an exact spot; bounded packed trail chunks and the hero reading their last point. Schema 21 removes `tripItems` and `tripWhereabouts`; format 4 includes trail facts with privacy-safe local recovery. |
| 6 | **The intent — implemented** | One intent authority for plans, to-dos, preparation, intentions and habits; scheduled/quota keeping as moments, shared meeting history, richer timing editor, cancellation, reminders/snooze and arrival from accurate trail facts. Schema 22 removes five physical stores; format 5 validates historical occurrence identities. Days and Rhythm derive their views. |
| 7 | **Money and budgets — implemented** | One money identity through planning/payment, exact minor-unit amounts, incoming/outgoing, rates and actual home costs, shared totals, scoped budgets, editors and checked undo. Schema 23 removes `expenses`, `payables` and `categoryBudgets`; format 6 contains their graph authority. |
| 8 | **Moments, notes, the inbox, observations — implemented** | Shared meeting/visit moments and follow-ups; long notes with observed writing sessions and memory-sky appearances; indexed inbox marking and identity-preserving reviewed sorting/undo; unowned memory commands; consent-gated immutable observations and permanent forgetting. Schema 24 retires the last four feature stores; backup format 7 is graph-only. Phase 9 completes capture execution metadata and link writing. |
| 9 | **The + bar writes links — implemented** | Whole-line graph actions and checked Undo; reader provenance and atomic execution evidence; named places/records as typed links; alias lookup/editing; reviewed identity merges with durable redirects. See §4.3 for bounded contracts. |
| 10 | **Files and complete recovery — implemented** | Verified OPFS images, PDFs and audio (§2.7); image worker and thumbnails; immutable file identities and shows links; file-only notes; retention-aware sweep; format-8 complete archives and recovery snapshots. Browser file tests run on `localhost`. |
| 11 | **The new surfaces — implemented** | Everyday intents/rhythms and sums, Home/Settings access, still side-trip pictures and seventh section, Inbox shortcut, optional detail disclosures (§9). |
| 12 | **Close-out — implemented** | Component validation and generation-checked immutable write proofs; traced capture read sets; coherent indexed journey screen directories; yearly first/latest compaction with deletion and file retention; backup format 9; documentation and full close-out QA (§12). |

Phases 6 and 9 are the largest.

**Copying from Study Director:** its code is copied and adapted wherever that is cleanest (the owner has full permission): the storage registry and test and codecs (phase 2), preference mirrors and Web Locks (phase 3), the OPFS file store and image worker (phase 10), later its backups. Each copy is noted in DATA-LOG.md.

**After the programme, each its own work** (LATER.md): Study Director's backups; sync by checkpoint handoff; the atlas (the hero's stage 6); reminders that reach a closed app; the calendar views; Ω.

## 11. Defaults, and what is left out

**Defaults** taken where the choice was left to judgement; each can be overruled:
- a journey's dates are optional;
- places are shared across journeys, and a place is *in* at most one larger place;
- ids are UUID version 7 (version 5 for what is unique by meaning);
- a journey has a home currency for its totals;
- changes are compacted after a year (§6.5), retaining operational tombstones and redirects;
- the trail is kept in bounded day chunks, keyed by journey, UTC date and part.

**Left out on purpose** (each a line in the schema later, not a reshaping):
- **splitting a bill in a group:** *with* on a sum is the other party; sharing costs among friends is a group-expense app's work;
- **order on links:** a journey's places are ordered by its plans' days;
- **kinds of tie between people** as roles of their own: one *knows*, with the words in a note;
- **a graph database engine** as the store, and **SQLite on OPFS** until a real need appears (full-text search over years of journals), after the IndexedDB shape has matured (DATA-LOG.md).

## 12. What is kept today, and where it goes

This table preserves the schema-17 starting checklist and maps every stored field and surrounding behaviour to the implemented graph. The executable regression checklist is `qa/regression.test.mjs`; focused graph, service and browser suites cover the later capabilities.

### Records

| Today | Fields | In the new shape |
|---|---|---|
| `trips` | name, kind (short or long stay), start and end dates, time zone | **Journey**: the same values (dates optional) |
| `tripMoneySettings` | currency, budget | the journey's home currency; a **budget** for the journey |
| `categoryBudgets` | a category, an amount | a **budget** *in* that category |
| `tripWhereabouts` | latest position (latitude, longitude, accuracy, when, time zone), landscape | the journey's **trail** (its last point); landscape a value on the journey |
| `items` | name, group, essential, how many by default, group guessed (`?`) | **Thing** *in* a **group**; essential and how many by default on the Thing; *guessed* on its group link |
| `tripItems` | its thing, state, how many, got on the journey, bag, where it is, note, maybe, still to get, place in the written list | **Carried**: its thing as part of the record; *in* its bag; *at* where it is (the spot behind a tap); every other field a value |
| `workItems` (before leaving) | title, done | **Intent**, when *before leaving*, done |
| `workItems` (task) | title, done, important, due, note | **Intent**, when *by a day (or a time)*, done, important, a note |
| `workItems` (goal) | title, done, reached when | **Intent** with an end state: reached, and when |
| `habits` | title, cadence: daily, weekly, flexible | **Intent** with a repeat rule: a daily schedule; once a week; kept whenever (a quota with no count) |
| `habitCheckIns` | the habit, the day | a **moment** *from* the habit, on that day |
| `itineraryEvents` | title, start, all day, last day, its time zone, location, reminder, people, documents, spending, done, notes | **Intent** with a when (a clock time with its zone, a day, or days) and a reminder; *at* a place; *with* people; documents *for* it; sums *for* it; done; a note |
| `encounters` | person, when, place (text), what about, notes, follow-up, the plan it came from | **Moment** *with* the person, *at* a place, *from* the plan; what about and notes as words; the follow-up an **intent** *from* the moment |
| `placeVisits` | place, when, why, notes | **Moment** *at* the place; why and notes as words |
| `places` | name; deleted with its last visit | **Place** (other names, a position, its atlas id when known); now stays in your library when its last visit goes, and "places you've been" is worked out from moments, so it still shows only where you went (a change, not a loss) |
| `people` | name, phone, email, other contact, link, notes | **Person**: the same values, each way to reach them now a list |
| `expenses` | amount, day, category, place (text), note, how paid | **Money**: out, done, on its day, *in* its category, *at* a place; a note; how paid behind a tap |
| `payables` | title, amount, category, due day, paid, notes, the spending it became | **Money**: out, planned (by its day) until paid, then done: the same record, so "the spending it became" is no longer needed |
| `expenseCategories` | name | **Category** |
| `documents` | title, kind, number, link, notes, reusable or its journey | **Document**: the same values; in the library (*used* by journeys) or its journey's |
| `journalEntries` | type (journal, note, decision, reflection, final reflection), words, when, pinned to today, important until | **Note**: the same values; each writing session kept |
| `inboxItems` | words | a **note** marked waiting to be sorted |
| `corrections` | the line, the kind kept, the kind guessed | an **observation** in `events` |
| `appMeta` | default currency; when the last backup was saved | default currency in `settings`; local health/export metadata stays in `appMeta` |

### Around the records

| Today | In the new shape |
|---|---|
| Settings in localStorage: theme, sky look, moon names, the shortcut, the reader, grouping, learning from corrections | `settings`, travelling with backups; the theme mirrored for the first paint |
| Location asked and on; tips and hints seen | localStorage, this phone only |
| `sessionStorage`: where the next screen opens | the same |
| Safety snapshots (`ayana-checkpoints`, up to 12, at idle moments) | the same, of the new stores |
| Backup file: save and restore, with the theme and default currency | format 9 graph backup; verified complete `.ayana` archive when files are referenced |
| The database kept for good (`navigator.storage.persist`) | the same |
| Tabs told of each other's writes (`BroadcastChannel` "ayana.database") | the same, with Web Locks besides |
| Writes all or nothing; reads remembered until a write touches them | one transaction per action; indexed query caches with record/range dependencies |
| Opened directly from `index.html`, offline, no server | the same: everything works there except adding files, which are new; the atlas is read from the app's files there |

### What the app does with them

Each must still work, whatever the data underneath (README.md, *How it works*):
- **Home:** the journey that matters now under its sky; tiles that open its parts; the shelf of other journeys; the inbox card.
- **A journey:** its six parts in order (days, people & places, money, things, rhythm, journal), the index, the leading card.
- **Things:** the four moments (Pack, Away, Return, Home) and their one-tap ticks with undo; the spread (ticking, pouches, holding for details, renaming a group, dragging between groups); grouping for you (your groups first, the seventeen starter groups, the faint `?`, *Check guesses*, *Sort unsorted*, switching it off); the page written as text (`?` maybe, quantities, `(…)` notes, `buy …` still to get, the diff before saving, keeping each thing's place); where a thing is right now; the sweep; the last day; your things; starred things joining new journeys; starting a journey as a copy of an earlier one.
- **Plans and people:** one timeline of plans, to-dos and money to pay; whole-day and several-day plans; reminders; the people, documents and cost of a plan; someone expected, and *Met*.
- **Journal and rhythm:** intentions and habits before leaving; today's habits and words while away; the reflection, each habit across the journey and every intention with its day once home.
- **The + bar:** every kind it keeps; acts on what is kept (before → after, a choice when several match, Undo); questions and jumps; the inbox when no journey is in view; learning from corrections; the reader's measured quality and speed.
- **Files:** local images, PDFs and audio on documents, notes and journeys; file-only notes; previews and downloads; verified complete export/restore and retention-aware cleanup.
- **The shortcut** with its ring and dot; **phone, tablet and desktop** manners; **help** and the one-time tips; **people** and **documents** across journeys.
- **The hero:** the sky over the journey's place (position, else destination, else time zone), its landscape, the sky of memories, the simpler sky.

### Phase 12 regression sign-off

The schema-17 checklist above is preserved through the graph cutover and signed off by `qa/regression.test.mjs`, the graph/service suites and real-browser checks. Close-out has passing evidence for 704 unit/integration scenarios (703 in the complete coverage run plus the added historical-identity check), 115 browser scenarios and all seven performance checks. The full browser run's three navigation failures were fixed and rechecked individually; complete passing suites were not rerun. Function coverage is 90.4% against the unchanged 86% floor. Browser checks used localhost; direct-file behaviour was not reverified in this managed Chromium environment. Full results, diagnostic benchmark scope and remaining separate programmes are recorded in the phase-12 entry of [DATA-LOG.md](DATA-LOG.md).

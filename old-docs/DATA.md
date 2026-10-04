# Ayana — Data

> **The red line: no regression.** Nothing Ayana does today may be lost, weakened or made harder by this work: no feature, no behaviour, no detail a record can hold, no speed, no way of opening the app. Every field and feature kept today is listed in §12 with where it goes in the new shape, and the existing tests must pass unchanged in what they check before any part moves over. Backups stay working throughout, as a plain copy of whatever stores exist, until Study Director's backups replace them (the owner allowed switching them off; it is not needed).

How Ayana's data should be shaped: what exists in a traveller's world, how it all connects, and how that is kept on the phone. **A design in progress** (4 October 2026): nothing here is built yet. What is decided is in §10; what is still open, in §9. How data is kept today is in [ARCHITECTURE.md](ARCHITECTURE.md) §5–6 and pictured in [*Ayana's data map*](https://claude.ai/artifact/Wb85N2EmQByuuo3WxhobTn). The work goes on in its own branch, `claude/funny-shannon-npjaz1`, and is merged into the app's branch when done.

Ayana is a new app with no one's data yet (ARCHITECTURE.md §1), so the shape can change freely: no migration, no bridge for older backups.

## Contents

1. [The aim](#1-the-aim)
2. [What Study Director teaches](#2-what-study-director-teaches)
3. [What exists](#3-what-exists)
4. [How it connects](#4-how-it-connects)
5. [A graph database?](#5-a-graph-database)
6. [The shape on the phone](#6-the-shape-on-the-phone)
7. [Every place data lives](#7-every-place-data-lives)
8. [What it leaves room for](#8-what-it-leaves-room-for)
9. [Open questions](#9-open-questions)
10. [Decisions](#10-decisions)
11. [Order of work](#11-order-of-work)
12. [What is kept today, and where it goes](#12-what-is-kept-today-and-where-it-goes)

## 1. The aim

The measure is **CLEER**: clean, lean, efficient, elegant and reliable.

- **One way to write each thing.** A place is written once, as a place, and everything that happened there points at it. The same for a person, a thing, a plan. Today *where* is written six ways (a place visited, a meeting's place, a plan's location, a spending's place, where a thing is kept, a journey's position), and none of them meet.
- **A web of relationships.** People, places, things, plans, to-dos, intentions, money and the journal can each be connected to the others, in as many ways as life connects them. The journal can point at anything.
- **Nothing breaks when a link is missing.** A relationship is always welcome and never required: a plan with no place, a note that mentions nobody, a spending with no category are whole as they are.
- **Minimal and lasting.** As few kinds of record and stores as the world needs; room for what comes later (the trail, geotags, photos, perhaps several devices) without reshaping again.
- **Fast and robust.** A journey opens in one read; every write is all or nothing; every record is checked when it is read; nothing derived is ever stored.
- **Never a form.** Almost everything is optional: each kind needs only what makes it that thing (below), and every other detail can be left empty. Rarely wanted details (how a sum was paid, the exact spot a thing was left) sit behind a tap, shown only to those who want them. People record what matters to them, and nothing more is asked.

**What each kind needs, and nothing more:** a journey, a place, a person, a thing, a group or a category: a name. An intent: what it is. A sum or a budget: an amount. A document: what it is. A note: words or a file. A moment: one of a place, a person, a thing or words. A carried thing: its thing. A file: its bytes. Everything else, dates included, is optional (*default* for a journey's dates, which are required today: a journey can now be kept before it is dated, and what needs dates says so).

### What the app asks of its data

The shape is chosen for how Ayana is used, and the mathematics for what that use needs: the data, and what operates on it, are reasoned from the app up, not from the mathematics down. What Ayana asks of its data, on every screen:

- **Reading a line.** The + bar turns a line into a kind, its values (a day, a sum, how many) and references to what you already keep: "dinner with Ravi at Mango Tree" finds Ravi and Mango Tree rather than making them again.
- **Time, everywhere.** The days, deadlines, before leaving, reminders, rhythm, a journey's phase and the sky are all drawn along time. It is the axis most of the app is laid out on.
- **State.** A carried thing goes from need to home; an intent is done; a planned sum is paid.
- **Money.** Sums, totals by category and by day, what is still to pay or to receive.
- **Short questions across the web.** "Plans with Meera", "everything in Hampi": one or two steps, over thousands of records.

The shape is built to be best at these. The mathematics of everyday use (time, money, state, identity, combining devices) is part of the data layer (§4, *The mathematics of everyday use*); the mathematics of reading belongs to the reader, each candidate graded by what it would do for these uses (OMEGA-2.md).

## 2. What Study Director teaches

Study Director (read-only, its `main` branch; its data layer only) keeps six IndexedDB stores (`dailyRecords` by date, `dailySummaries`, `areaNotes`, `activeSessions`, `appMeta`, `assets`), attachment bytes in OPFS, and a little in localStorage and sessionStorage. Each record is a large document: a whole day, with its tasks and timings inside it.

**Worth taking:**
- **Every storage surface is classified in one contract** (`contracts/data-architecture.mjs`): canonical, derived (with what it is rebuilt from), recovery, device-local, migration, external. A test fails the build if any key, store or file is used without being listed. Ayana has no such inventory; its keys are minted where they are used.
- **Each kind of record has a versioned schema and a codec** (`DailyRecord.v16`) that checks and bounds every record when it is read or imported, not only when a backup is restored.
- **Preferences that travel live in the database and in backups;** localStorage holds only a disposable copy for the first paint (the theme), repaired from the database once it opens. Ayana keeps most preferences only in localStorage, so a backup loses them.
- **Bytes go to OPFS, their description to IndexedDB,** and a file counts as saved only after it is read back and checked. This is the shape for photos and for the world file.
- **Every durable name is defined once** (stores, keys, folders), never typed ad hoc.

**Worth not repeating:**
- **References hidden inside text.** An attachment is found by scanning every note's content for its id; there is no list of what points at what, so cleaning up means reading everything.
- **Names as identities.** An area is a normalised string on each task, not a record: it cannot be renamed, and two spellings are two areas.
- **A grab-bag store.** `appMeta` holds 27 families, some of them real user data (the plan library, deletion history) beside operational state.
- **Machinery for problems Ayana does not have.** Leases, scrubs, journals and reconciliation exist for incremental backups to Google Drive and a device folder, kept by several devices. Ayana keeps none of that and should not carry its weight until it does.
- **Documents too large to query across.** A day holds its tasks inside it, so "every task in this area" means reading every day; a derived store of summaries was added to make up for it.

**How Study Director does the parts Ayana takes** (read from its code, 4 October 2026):
- **Preferences, in three tiers.** *Portable* preferences (name, theme, presentation, sounds, reminders) are one typed, versioned record (`PortablePreferences.v2`) in IndexedDB, checked by its codec and carried by backups. *Startup mirrors* (theme, presentation, font size) are disposable copies in localStorage for the first paint, repaired from the portable record once it is read; a contract test fails if a mirror is ever treated as the real value. *Device-only* choices (keep the screen awake, the install notice seen, system alerts) stay in localStorage. Ayana does the same, with one refinement: each setting is its own entry with its own change stamp (§6), so two devices changing different settings both keep their change when combined, where one record with one stamp would keep only the later.
- **Files.** Bytes in OPFS, one file per attachment with an opaque name; the description in IndexedDB (type, size, name, SHA-256); the type is read from the file's own first bytes, never trusted from its name. Images: PNG, JPEG, GIF, WebP, AVIF; and PDF. An image is kept as it is unless it is larger than 4,096 px on a side or 12 megapixels, when a worker scales it down; an image may be up to 12 MiB. **When `index.html` is opened directly as a file, it refuses attachments** and says to use its launcher or hosted address, because browsers do not allow OPFS there (checked for Ayana in Chromium on 4 October 2026: opened as a file, IndexedDB works and OPFS is refused; on `localhost`, both work).
- **Backups** are a large subsystem of their own (chunked, compressed, optionally encrypted, with files). Ayana adopts it later, adapted (§9).

**Reusing it.** Study Director's methods are reused freely, and its code is copied and adapted wherever that is the cleanest path (the owner has full permission to copy anything from it): its storage registry and test, its codecs, its preference mirrors, its Web Locks, its OPFS file store and image worker, later its backups and checkpoints. Each copy is noted in [DATA-LOG.md](DATA-LOG.md) with what was changed. Its machinery for problems Ayana does not have stays behind.

## 3. What exists

The kinds of thing in a traveller's world that have an identity of their own (decided, §10):

| Kind | What it is | Belongs to | Today |
|---|---|---|---|
| **Journey** | A trip: name, dates, time zone, kind (short or long stay), home currency; its landscape if chosen. A side trip can be *in* a longer journey (below) | nothing | `trips`, `tripMoneySettings`, part of `tripWhereabouts` |
| **Place** | Anywhere: a town, a temple, a café, a homestay, a station. A name and other names; when known, a position and its entry in the atlas (PLACES.md). Shared by every journey: Mango Tree is one place, however often you go | nothing | `places`, and five free-text fields |
| **Person** | Someone known: name, other names, ways to reach them (phones, emails, other contacts, links: any number of each), a note | nothing | `people` |
| **Thing** | Something of yours: name, other names, essential, how many by default. A bag is a thing too (below) | nothing | `items` |
| **Group** | A heading your things are sorted under: Toiletries, Electronics, your own "Pantry"; one of the spread's pouches. It sorts your list; it is not a bag (below). A record, so renaming it is one change | nothing | a name on each thing (`items.category`) |
| **Carried** | A thing on a journey: which thing it is, its state (need → packed → with me → home, or lost), how many, maybe, still to get, got on the journey, its place in the written list, a note; the exact spot it was left ("desk"), behind a tap | its journey | `tripItems` |
| **Intent** | Anything you mean to do: a plan, a to-do, something before leaving, an intention, a habit. One kind, told apart by its facets (below) | its journey, or nothing | `itineraryEvents`, `workItems`, `habits` |
| **Money** | One sum, going **out** (spending, paying) or **in** (received, a refund), and **planned** (to pay or to receive, perhaps by a date) or **done** (on a day). Paying a planned sum makes it done: the same record, its state changed. Amounts are always positive, each in its own currency (§4, *Values*); direction and state say what it is. How it was paid (cash, card, UPI) is a value, picked from those used before. Money in is the rarer case and stays quiet in the app | its journey, or nothing | `expenses`, `payables` |
| **Budget** | How much you mean to spend: on a journey, or over a span (a month), in all or *in* one category | its journey, or nothing (with a span) | `tripMoneySettings.budgetAmount`, `categoryBudgets` |
| **Category** | A kind of spending: stay, food, travel | nothing | `expenseCategories` |
| **Document** | A passport, a ticket, a booking, insurance, a visa: what it is, its number, a link, when it expires (and a reminder before, if wanted), a note; its photos and PDFs. Kept once, where it belongs (below) | its journey, or nothing (the library) | `documents` |
| **Moment** | Something that happened, as an intent is something you mean to do: you went somewhere, you met someone, something befell a thing (lost, broken, given), a habit was kept, or a mix. Each is optional: a temple visited alone is a moment *at* a place; meeting Ravi is a moment *with* him; "met Ravi at the temple" is one moment with both; "did yoga at the beach" is a moment *from* the yoga habit, with how much when it counts (3 glasses). Its words come from what it has | its journey, or nothing (a time kept of a habit with no journey) | `encounters`, `placeVisits`, `habitCheckIns` |
| **Note** | The journal: a note, a decision, a reflection, the final reflection; or a line kept before anyone knows what it is. One note can be a long journal written over many days and places (below); it can be pinned to today or kept important until a day | its journey, or nothing | `journalEntries`, `inboxItems` |
| **File** | A photo, a scan, a PDF: its bytes in OPFS, this record describing them (name, type, size, checksum) (below) | the record it was added to (a document, a note, a journey), or nothing | (new) |
| **Trail** | One day of where the phone was on a journey: its points, packed together (below) | its journey | part of `tripWhereabouts` |

**Outside a journey.** An intent or a sum can belong to no journey: a habit kept all year, renewing a passport at home, a loan repaid. Each is whole as it is. Belonging to no journey is not the same as being in the inbox (below). They are shown the way the inbox is reached: a page of their own (working name *Everyday*), with a card on Home when something on it is due or open, a link in Settings, and later a place among the shortcut's choices (owner, 4 October 2026). *Before leaving* needs a journey to leave on, so only an intent on a journey can have it.

**Names.** A person, a place or a thing has one name and may have other names it goes by ("Ravi", "Ravi bhaiya"; "Mango Tree", "the Mango Tree café"). The reader finds it by any of them, and a name typed for the first time can be added to one you already keep rather than making a second record (§4, *Identity*).

**Roaming, and side trips.** Going to Hampi, Badami and Aihole on one trip is **one journey**: it goes *to* each place, its stay plans say which days are where (and so the order), and its trail draws the way between. A **side trip** is different: a journey of its own (its own things to pack, money, sky) taken from inside a longer one, such as a weekend in Hampi during six months in Bangalore. It is a journey *in* the longer journey (§4). Each keeps its own records; the longer journey's screens can include its side trips, worked out, never copied, and the sky follows the journey under way that is innermost.

How side trips show (owner, 4 October 2026; built with the screens, LATER.md):
- **Inside the longer journey:** a seventh part, *Side trips*, after the six, present only when the journey has any (empty parts stay quiet). Each side trip is a small strip: its own hero at its place, or one of its photos, and a tap opens it.
- **On Home:** small squares beside the journey's hero, one per side trip, its hero or a photo, no name shown; they grow downward and leftward as side trips are added, and a tap opens one. On a phone they may line up along the hero's lower edge instead, if beside it crowds the sky.
- **Still pictures:** only the main hero moves (STYLE.md: the sky is alive, everything else is still); the small ones are pictures the hero prepares ahead.
- **Named for everyone:** each square carries its side trip's name for screen readers, and shows it when held or hovered.
- **The data needs nothing new:** side trips are journeys *in* the longer one; a photo is a file belonging to the side trip or *showing* it.

**A long note.** A note is not one day's entry: a journal can be one long note, written over many days and places and added to again and again. Each time it is written in is kept on it (when, and where the phone was if location is on), edits on one day at one place joined into one entry so the list stays short: so it shows on each day it was written, and in the sky of memories on those days (HERO.md §11). Nothing about a note's place is ever asked: where it was written comes from the phone, when location is on, or not at all.

**Money and budgets.** A budget is not a sum: it is a limit set over many sums, never itself spent or paid. Folded into money, every total and every "still to pay" would have to step around it, so it stays a small kind of its own beside money and categories; it can cover a journey, a span (a day, a month) or one category, and works as a limit. Like today, a sum's category is guessed from its words when it is read ("₹450 taxi" goes in travel); learning your own choices so spends sort themselves better is later work, kept small, and never a budget-tracking app (LATER.md). How a sum was paid is kept only if you want it, behind a tap. A planned sum can carry a reminder before its day. **Exchange rates are yours to give:** Ayana is offline and asks no one, so no rate can be fetched. A journey can keep the rates you set, and a sum can keep what it cost in your home currency ("₹2,270 on the card"); with them, a converted total in your preferred currency is shown, marked as converted; without them, each currency is totalled on its own.

### The intent

Everything you mean to do is one kind of record. What the app calls it, and where it shows it, follow from its facets, all optional:

| Facet | Values | What it makes it |
|---|---|---|
| **When** | none; by a day (or a time on it); before leaving; at a time, or from a time to a time; on a day; over several days; on arriving at a place | none: a **to-do**. By a day, or before leaving: a to-do with a deadline. At a time, on a day or over days: a **plan**, on the calendar. On arriving: a to-do due when you reach its place ("call Sujan once I reach Hyderabad"), known from the trail. *Before leaving* points at its journey's start rather than copying the date, so moving the journey moves it. An end time is optional, offered only if wanted |
| **Repeats** | a schedule or a quota (below) | a **habit**, in Rhythm, with each time kept; with a when as well, a **repeating plan**, on the calendar on each day it is due and in Rhythm |
| **End** | an action (the default), or an end state | an end state is an **intention**: reached or not, rather than done |
| **Done** | not yet; done (when); cancelled (kept, struck through: "I won't make the museum on the 14th"); for a repeating intent, its times kept, as moments | |
| **Important** | marked important, or not | shown first, as today's important to-dos are |
| **Reminder** | before its time, by how long; snoozed until, when put off | a reminder at a time with no plan ("remind me at 6 to call home") is an intent with that time and a reminder |

**Facets combine; nothing is ever converted.** Each facet puts the intent somewhere, independently: a when puts it on the calendar, a repeat in Rhythm, both in both. Giving a to-do a time puts it on the calendar, making it repeat puts it in Rhythm, and taking either away puts it back. Its links (§4) say where, with whom, about what and for what, whatever it is called. Packing stays apart: a carried thing is a thing's state on a journey, not an action.

**Repeating: the rule.** A habit is an intent with a rule, which is what makes it a rhythm and not chance, set as freely as an alarm and more (LATER.md's *repeat schedules of every kind*, now part of the design). A rule is one of two things, because each is worked out differently:

- **A schedule** names the times it is due:
  - **How often:** every N days, weeks or months; on chosen weekdays ("Mondays and Thursdays"); on dates of the month; every alternate day.
  - **Within a day:** at given times ("8 am and 8 pm"), or every N hours between two times ("water every 2 hours, 9 to 6").
  - Its form follows the calendar standard's repeat rule (RFC 5545's `RRULE`), the part of it Ayana needs, so it is well defined and well tested elsewhere.
- **A quota** names how many times in a span, kept whenever it suits: "8 glasses a day", "3 times a week", "twice a day"; or no count at all, kept whenever it suits (today's *flexible* habit).

Either can have:
- **For how long:** from a day, until a day, or for a number of times ("daily for 21 days"); within its journey unless it says otherwise, or for as long as you keep it when it has no journey.
- **Except, and also on:** days or dates left out ("except Sundays", "skip yoga today"), and dates added or moved to ("this week's class on Thursday"), as the calendar standard does.

Each time it is kept is a **moment** *from* the intent (when, how much if it counts, and where and with whom if you like: "ran with Meera on the beach"), so several in a day are as natural as one in a week. An intent is what you mean to do and a moment is what happened; *from* joins them, as a ticked plan already gives the meeting. What is due, what was kept, what was **missed** and how a rhythm holds are worked out from the rule and its moments, never stored: a schedule's due times are counted out from the rule; a quota's progress is the moments counted in the current span; a due time with no moment is missed. Deleting a habit asks whether to keep its moments.

**A bag is a thing.** Your cabin bag is in your library like your charger. On a journey, a carried thing can be *in* a carried bag, and the bag itself is carried, packed and brought home like anything else. Nothing marks a thing as a bag: it is one because things are in it, so a pouch or a box works the same way, and a pouch can be in a backpack (never in itself, or in something inside it).

**A group is not a bag.** A group is a heading your things are sorted under in your library and on the page: the charger is under *Electronics*. A bag holds things on a journey: the charger is *in* the cabin bag. The charger has one group, and on this journey sits in one bag; a group holds any number of things, and so does a bag. Today a group is only a name written on each thing, so renaming *Toiletries* means rewriting every thing under it, and two spellings make two groups; as a record, a group is renamed once (the lesson in §2).

**The inbox** is a place to drop anything, of any kind, to sort later: a line not yet understood, a plan, a sum, a thing, a person, a photo, a PDF. It is not a kind of record but a mark any record can carry: **waiting to be sorted**. So an intent or a sum can be in the inbox (dropped there to sort later) or simply belong to no journey (whole as it is): the mark tells them apart, not the missing journey.

- **What goes in:** anything kept with no journey in view, unless it already has its home (a person you add goes to your people, as now); anything you send there yourself; a file added with nothing around it. A line not yet understood is kept as a note with its words.
- **Sorting** gives it a home (a journey, or none), confirms or changes what it is, and takes the mark off, as one action with an Undo. Changing what it is (the note "pay the guide 800" becoming a sum) reads its words again as the kind you choose; **the record keeps its id**, so nothing pointing at it breaks; any link the new kind cannot hold is dropped and comes back with Undo; and the reading is kept as an observation.
- **Later,** the + bar's reader suggests what each one is (a plan, a thing, a sum) for you to accept or change, so sorting is a tap. That classifier is later work (LATER.md).
- **Easy to reach:** the inbox becomes one of the shortcut's choices beside *Things*, *People & places* and *Journal & rhythm*, as well as Home's card when something waits and the link in Settings, as today (LATER.md).

Some things are **not** kinds, because they are worked out: a day (a date), a journey's phase, status, readiness, totals, who is expected, the sky, the latest position and where you stayed (from the trail), the places you have been (from moments, notes and sums at them, and the trail).

### Where: places, the trail and geotags

Today *where* is written six ways, and *places* will mean two things (§1; [*Ayana's data map*](https://claude.ai/artifact/Wb85N2EmQByuuo3WxhobTn)). All of it folds into one place kind, one trail, and positions kept as values:

| Today | In this design |
|---|---|
| A place visited; a meeting's place | A moment *at* a place |
| A plan's location | An intent *at* a place |
| A spending's place | A sum *at* a place |
| Where a thing is kept | A carried thing *at* a place, *with* a person, or *in* a bag, each optional; the exact spot ("desk", "reception") a short value on it, behind a tap, so drawers and counters never become places |
| A journey's position (`tripWhereabouts`) | The journey's **trail** |
| (new) Where a note was written, a sum spent, a moment happened | A **position** on it, its geotag (PLACES.md §8): one for a sum or a moment, where it was kept; one for each time a note was written in (*A long note*) |
| (new) The world's places, in the world file | **The atlas**; a place of yours can hold its atlas id |

- **A place** is one you know: a name, other names, a position when known, its atlas id when it matches, and *in* one larger place, so places form a tree (the temple in Hampi in Karnataka).
- **The trail** (PLACES.md §7) is kept as **one record per journey per day**, holding that day's points packed together (when, latitude, longitude, accuracy: about 16 bytes a point, as PLACES.md budgets). A record for each point would cost ten times as much. Points are facts, never edited, so combining two devices' trails is putting their points together. The latest position is the last point, and where you stayed (the map's rings) is worked out from the points; neither is stored. Checked for what could go wrong:
  - **Two devices, the same day:** a day's record has an id made from its journey and day, so both devices write the same record, and combining joins their points rather than keeping one device's (the one exception to "the latest change wins", §6).
  - **Which day:** the day is the UTC date of its points, so a day never depends on a time zone crossed mid-flight; "a day's trail" in local time is worked out from the points, and may read two records.
  - **A long day of travel:** 500 km in a day is a few hundred points, a few KB. A day's record is capped (a set number of points, measured when built) and a second one is started beyond it.
  - **Two tabs:** adding a point reads and rewrites the day's record in one transaction, so two tabs never lose each other's points.
  - **Two journeys under way** (a side trip inside a long stay): a point goes to the innermost.
  - **Forgetting:** *Forget this journey's trail* in a journey, and *Forget where journeys have been* in Settings, delete the trail records.
- **A geotag** keeps the position itself, and its name (*near Hosapete*) is worked out from the atlas, never stored. A link *at* one of your places is made only when you name one, or when the reader suggests one of yours nearby and you accept it, so places are never made behind your back.
- **The order of a journey's places** comes from the days of its plans and stays, not from the links, which carry nothing but their role.
- **The map** draws a journey from its trail, and places it by the places it goes *to* when there is no trail yet (PLACES.md §6).

**The atlas** is the world file of PLACES.md (land facts in 5 km squares, the world's places, the zone cities, later the map's shapes): about 2 MB for the whole world, and later region files of 100–300 KB each at 1 km for the regions your journeys go to (PLACES.md §9; the whole world at 1 km, 10–40 MB, is not planned). Its nature decides its home: it is the same for everyone, never edited, binary, read a square or a place at a time, and fetched again if lost. That is what OPFS is for: large binary files read in parts without loading them whole, kept across sessions, outside your data and its backups. So **the atlas lives in OPFS** (`atlas/`), copied there from the app's files on first use, and region files are kept there as they arrive. When Ayana is opened directly from `index.html`, where browsers refuse OPFS, it is read from the app's files into memory instead, as the word meanings are today, so the hero's land keeps working however Ayana is opened (no regression). Its exact contents and sizes are measured when it is built (the hero's stage 6).

### Documents and files

**Each document is kept once, where it belongs:**
- **A library document** (a passport, insurance, a licence, a visa used on several trips) belongs to nothing. A journey that needs it points at it: the journey *uses* it. Deleting the journey deletes only that link.
- **A journey's document** (a ticket, a booking) belongs to its journey and goes with it.
- **Making a journey's document reusable** is one action: it moves to the library, and the journey keeps a *uses* link to it. Today's `reusable` flag goes: who it belongs to says it.
- A document is *whose* (Meera's passport), *for* a plan (the ticket for the train), *at* a place (the booking for the homestay); an intent can be *about* it ("renew the passport"); when it expires is a value, and a reminder of it is worked out.

**Photos, scans and PDFs, as Study Director keeps them** (§2):
- **What can be kept:** photos and pictures (JPEG, PNG, WebP, AVIF, GIF) and PDFs: a photo you took of a ticket or a passport, a screenshot, a PDF you saved. The type is read from the file's own first bytes, never from its name. An iPhone's camera writes HEIC, which most browsers cannot show; iOS usually hands a browser a JPEG when a photo is picked, and a HEIC that arrives as it is will be refused with a clear word until browsers can show it. Other formats (a Wallet pass, an email) are not kept; a PDF or a screenshot of them is.
- **The bytes go to OPFS, their description to IndexedDB:** a file record with its name, type, size, checksum (SHA-256), and for an image its width and height. The bytes are saved first, read back and checked against the checksum, and only then is the record written. A record never points at bytes that are not there.
- **Photo size, as Study Director:** a photo is kept as it is, unless it is larger than 4,096 px on a side or 12 megapixels, when it is scaled down to fit in a background worker; an image may be up to 12 MiB, a PDF more (its limit set when built).
- **A file belongs to the record it was added to:** a passport's scans to the passport, a ticket's PDF to the ticket, a photo to its note or its journey. Deleting the record deletes its files, after asking. A file added with nothing around it waits in the inbox.
- **A file can also *show* anything:** the temple, Meera, the dinner. A receipt shows its sum.
- **Thumbnails are worked out** and kept in a cache that can be rebuilt (§7).
- **Nothing is left behind:** bytes in OPFS that no record names are removed, and a record whose bytes are missing says so rather than breaking.
- **Files need Ayana served,** from `localhost` or its own site, as Study Director's do: browsers refuse OPFS when `index.html` is opened directly (§2). There, adding a file says so plainly, and everything else works as it does today. Files are new, so nothing is lost (no regression). The browser tests that touch files run on `localhost`.
- **Backups with files** come with Study Director's backup subsystem, adopted later (§9).

## 4. How it connects

### Two sorts of relationship

- **Belongs to** (the third column above): a record that exists only inside something else. A journey's intents, sums, budgets, moments, notes, documents, carried things and trail belong to it; a file belongs to the record it was added to. Deleting the owner deletes what belongs to it, and asks first. This is how a journey's records are found together, in one read.
- **Links:** every other relationship. A plan *at* a place *with* a person; a sum *for* a plan; a note that *mentions* anything. Links are many-to-many, unless a role allows only one (*The roles*), and **always optional**. Each is its own small record (from, role, to), readable from either end, so "everything at the Vittala temple" or "every plan with Meera" is one lookup.

### Missing, and deleted

- **Missing information is normal.** Any link may be absent: a plan with no place, a sum with no category, a moment with nobody in it, a person with no place. Every record is whole without its links, and every screen draws it so; when a link is there, it is shown.
- **Deleting one end deletes only the link, never the other record.** Delete Meera, and the dinner plan stays; it no longer says *with Meera*. Delete the dinner plan, and Meera stays, with her other plans and moments. "No dangling links" means only this: no link is left pointing at a record that is gone, a broken arrow. It never means a record needs its links.
- **Deleting something used elsewhere says so first:** "Meera is in 3 plans and 2 moments. They stay, without her."
- **One reference is part of what a record is,** and is kept on the record itself, not as a link: which thing a carried thing is (it is that thing, on this journey). A thing removed from your library leaves the journeys it was on, after asking. (A time a habit was kept is a moment *from* it, an ordinary link; §3.)

### The roles

A short, fixed vocabulary, so a link always says what it means. Each role also says **how many** links of it one record may have. **How many is counted from the record that points:** the charger is *with* at most one person, while Ravi can have any number of your things; a follow-up comes *from* at most one meeting, while one meeting can lead to any number of follow-ups. Any number of records may point at the same one (many plans at Mango Tree). Reviewed on 4 October 2026 against every field the app keeps today and against how people travel, then amended with the owner; added roles and uses are marked *new*:

| Role | From → to | How many from one record | Example |
|---|---|---|---|
| **at** | an intent, sum, moment, carried thing or document → a place; a person → where they live | at most one | dinner *at* Mango Tree; spent *at* the market; the charger left *at* the homestay; the booking *at* the homestay (*new*); Meera, *at* Bangalore (*new*) |
| **with** | an intent, sum or moment → a person; a journey → who travels with you; a carried thing → who has it | any; a carried thing at most one (a person can have any number of things) | dinner *with* Meera; met Lakshmi; owe Ravi 500; Goa *with* Meera and Ravi (*new*); the charger is *with* Ravi (*new*) |
| **about** | an intent, sum, moment or carried thing → a thing; an intent or sum → a document | any | buy sunscreen; a scarf bought; lost my sunglasses (*new*); renew the passport (*new*); the visa fee (*new*). A carried thing's own thing is kept on it, not as a link (above) |
| **for** | an intent, sum or document → an intent; a sum → a sum; a carried thing → the intent it is needed for | at most one; a carried thing any | book a table *for* dinner; the bill *for* dinner; the ticket *for* the train; the refund *for* the cancelled ticket (*new*); boots *for* the trek (*new*) |
| **from** | a moment → the intent it came from; an intent → the moment it came from | at most one | met Meera *from* the dinner plan; follow up with Lakshmi *from* meeting her (*new*) |
| **in** | a sum or budget → a category; a thing → its group; a carried thing → a carried bag; a place → a larger place; a journey → the longer journey it is a side trip of | at most one | taxi *in* travel; ₹5,000 for food (*new*); the charger *in* Electronics (*new*); the charger *in* the cabin bag; the temple *in* Hampi; Hampi weekend *in* Bangalore stay (*new*) |
| **to** | a journey → a place | any | Hampi & Badami *to* Hampi and *to* Badami |
| **uses** | a journey → a library document (*new*) | any | Goa *uses* my passport |
| **whose** | a document → a person | at most one | Meera's passport |
| **knows** | a person → a person (*new*) | any | Meera *knows* Arjun; how (her husband, a colleague) is a few words in the person's note |
| **mentions** | a note → anything | any | "the boulders glow at dusk" *mentions* Hampi |
| **shows** | a file → anything | any | a photo *shows* the temple, Meera, the dinner; a receipt *shows* its sum |

*At most one* serves the data and the reader alike. A place is in one larger place, so places form a tree, and "everything in Karnataka" is a walk down it. "Put the charger in the day bag" must take it out of the cabin bag, and the schema says so rather than a rule written for that line. *In* never makes a loop: a bag is never in itself or in something inside it, nor a place, nor a journey.

**Where a note was written is not a link.** A note can be one long journal written in many places, so it keeps a position for each time it was written in (§3, *A long note*), never one place; the places it is about are what it *mentions*.

**Left out on purpose,** as not worth their weight now (each is a line in the vocabulary later, not a reshaping):
- **Splitting a bill in a group.** *With* on a sum is the other party (who paid you, whom you paid, whom you owe); sharing costs among friends is a group-expense app's work.
- **Order on links.** The order of a journey's places comes from its plans' days (§3, *Roaming*).
- **Kinds of tie between people** as roles of their own (*husband*, *colleague*): one *knows*, with the words in a note, covers it without a growing vocabulary.

### Who can point at what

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

A new cell later is a line in the vocabulary's rules, not a new store.

### The rules

1. **A link is never required.** A carried thing's thing is not a link but part of the record (above).
2. **Deleting a record deletes its links and what belongs to it, never what it links to,** in one transaction.
3. **One way to write each thing.** There are no free-text places, people or things inside records. When you type "dinner at Mango Tree", the + bar finds Mango Tree among your places (by spelling, sound and meaning, as it finds things today) or makes it, and links it.
4. **Links are made where words are read:** the + bar, the forms and the journal make them from what you write, and you can add, change or remove one by hand.
5. **A link carries nothing but its role.** Anything that needs more (an amount, a state) belongs on a record.
6. **A role's how many is kept by the write path, and by how links are keyed:** a role allowed only once is keyed by its record and role (*the charger in*), not by its target, so there is one slot and a new link replaces the old in the same transaction, saying so where it matters ("the charger moves from the cabin bag to the day bag"). A role allowed many times is keyed by record, role and target. This is what keeps *at most one* true when two devices are combined (§6): a role allowed once is a partial function, a role allowed many times a relation, and each is stored as what it is.

### The shape is a category

The kinds (§3) and the roles (§4) form a **typed schema**: each kind is an object, each role a typed arrow (*with*: Intent → Person, *at*: Moment → Place), and the data is an assignment of records and links to them. In category theory this is exactly a database schema as a category, with the data as a functor from it to sets (Spivak's categorical databases and ologs). Because records also carry typed values (a day, a sum), the precise form is a schema **with attributes** (an attributed C-set): objects and arrows for kinds and links, and attributes from each kind to a small set of value types. The experimental reader Ω (`claude/experimental-parser`, PARSER.md Part 5.2) models meaning the same way: semantic sorts with typed compositions such as Plan ⊗ Person → Plan.

The schema keeps apart three things that a reading can produce, which Ω0's first signature mixes (`plan.withPerson`, `plan.onDate`, `action.movePlan`):

| | What it is | Example | Where it lives |
|---|---|---|---|
| **A link** | An arrow between two records, by a role | dinner *with* Ravi | `links` |
| **A value** | A typed value on one record (below) | dinner *on* Friday; a sum *of* ₹450 | the record |
| **An action** | A change from one state of the data to the next: a typed edit | *move* dinner to 9 pm; *pay* the homestay | applied to records and links, kept in `events` |

So the reader and the data share one vocabulary: **the schema of kinds, roles, values and actions is written once, in one module, and both use it.** The reader's sorts are made from it, not kept as a second list: Ω0's sorts still name plan, task, payable and rhythm apart, from before the intent and money were each made one kind, and are generated from the schema when Ω resumes. A reading the reader composes ("dinner with Ravi at Mango Tree") is a small diagram of a record, its values and its links; saving it writes that diagram. An action is an edit the reading names; the edit and the line agree in both directions, which is what OMEGA-2.md's lenses describe. Whatever mathematics the reader grows into, what it produces lands as records, values, typed links and actions, which this shape holds without change. The mathematics must still earn its place by measurement, as PARSER.md requires of every candidate.

### Values

Every value on a record has one of a few types, each defined once in the schema with its codec:

| Type | What it is | Kept as |
|---|---|---|
| **Day** | A calendar day, the same wherever you are | the date (`2026-10-12`) |
| **Clock time** | A time on a day by a place's clock: dinner at 8 in Kyoto stays 8 pm in Kyoto, wherever the phone is | the local date and time, and the time zone (IANA), as meant; computed on the UTC instant it stands for |
| **Instant** | When something happened or was written | milliseconds since 1970 (UTC), and the phone's time zone then |
| **When** | An intent's time (§3): none, by a day (or a time), before leaving, at a clock time or from one to another, on a day, over days, on arriving at a place | one of these; an interval's two ends each keep their own zone (a flight leaves 10:00 in Delhi, lands 14:00 in Dubai); *before leaving* points at the journey's start |
| **Duration** | How long: a reminder's lead, a stay's nights | minutes or days |
| **Repeat** | A schedule or a quota (§3), with its except and also-on dates | the rule's parts, after the calendar standard (RFC 5545) |
| **Amount** | A sum of money | a whole number of the currency's smallest unit (paise, cents; yen have none), and the currency (ISO 4217). Never a fraction, so sums add exactly |
| **Count** | How many | a whole number above zero |
| **Position** | A point on Earth: a place's, a geotag, a trail's point | latitude and longitude, and how far off it may be (metres) |
| **Text** | Words: a name, a note, the exact spot a thing was left | a string, trimmed and bounded |
| **State** | Where a record stands (below) | one of its kind's states |

**Time is kept as you meant it, and computed in one standard.** A clock time keeps its local time and zone, after the model of JavaScript's standard date-time API (Temporal): plain dates, local date-times with their zone, instants, durations, and its rule for a clock time skipped or repeated when clocks change for daylight saving (the earlier of two, or the time just after a gap). Every comparison, ordering, overlap and duration is worked on the UTC instant a value stands for, so the arithmetic is one standard with no zones in it; local time is for meaning and display only. A plain day is placed on the time line by its journey's zone when it needs to be.

**Currency belongs to each sum,** not to the journey: a stopover in Dubai on a journey paid in rupees keeps its dirhams as dirhams. A journey keeps a **home currency** it is totalled in by default. Totals are summed per currency. **Rates are data, not worked out:** offline, with no service to ask, a rate exists only if you give it (a journey's rates) or a sum carries what it cost in your home currency; from those, a converted total is shown and marked as converted; without them, each currency stands on its own. (ARCHITECTURE.md §8's one currency per journey and two-decimal amounts are today's app; this replaces them when built.)

### State

A record that moves through stages has a small, fixed set of states and the moves between them, declared in the schema; the codec refuses any other move, and each move is an action in `events`:

| Kind | States | Moves |
|---|---|---|
| **Carried** | need, ready, packed, with me, packed for home, home; lost | one step on, or back (tapping again undoes); lost from any state, and found back to where it was; a lost thing is never asked to be packed for home |
| **Intent** | not yet, done, cancelled; for an intention, reached | done and back; cancelled and back (kept, struck through); a repeating intent is never done, its times are kept as moments |
| **Money** | planned, done | paying (or receiving) makes it done; undo takes it back |

### Identity

"One way to write each thing" holds only if a mistake can be put right:

- **Other names** (§3, *Names*) let one record answer to several spellings, so a second record is rarely needed.
- **Merging** two records into one is an action of its own: every link and owned record of one moves to the other (where a role allows only one, the kept record's link stays), its names join the other's names, the duplicate is deleted and remembered **with the id it was merged into**, so a link made to it on another device follows it when devices are combined; it is undone as one step. Merging is what a quotient is: two records declared the same, and every arrow into either now arriving at one.
- **The reader learns from merges** as it learns from corrections: they are observations of which names mean the same record (*Ready for the reader's mathematics*).

### The mathematics of everyday use

The mathematics the app uses most is not the reader's. It belongs to the data layer, is decided now, and is ordinary, well-proven work, not research:

| Use | Mathematics | Where |
|---|---|---|
| **Time** | Values kept as meant (a clock time with its zone), computed on UTC instants; intervals on a time line (Allen's interval relations: before, during, overlaps) for plans, stays and journeys; repeat rules generating the dates something is due, with except and also-on dates | *Values*; §3, *The intent* |
| **Money** | Exact sums per currency, in whole smallest units (the sums of one currency form a group: they add, subtract and cancel exactly); conversion worked out, never stored | *Values* |
| **State** | Small finite state machines, checked by the codec | *State* |
| **Identity** | Merging as a quotient; finding a record by any of its names | *Identity* |
| **Several devices** | Combining checkpoints as a join followed by a fixed repair (commutative and idempotent), using hybrid logical clocks; *at most one* kept by how links are keyed | §6, §8 |
| **The web** | A typed graph, links indexed both ways: one- and two-step lookups | §6 |

The reader's mathematics, and which of it is pursued, is in OMEGA-2.md.

### Ready for the reader's mathematics

The experimental reader Ω is built much later, once the app is mature; the data is shaped now so that it can arrive without reshaping anything. What it needs from the data:

- **Observations, not only conclusions** (PARSER.md: *reuse observations, not conclusions*). Every reading the + bar makes is kept as an **observation** (corrections become one case of it):
  - the line as typed, when, and the engine and its version;
  - **the candidate readings with their scores** (the best few, not only the winner and the runner-up), and how sure the bar was (entropy, margin);
  - **which words gave what:** for the reading kept, the span of words behind each value and link ("at 8" gave the time, "Ravi" gave *with*), so a line and its record can be edited each from the other (OMEGA-2.md's lenses), and the reader learns from parts of lines, not only whole ones;
  - **for each name in the line, the records offered and the one picked**, or that a new one was made;
  - **the context:** the journey in view, the screen, and what the bar showed (the guess alone, an alternative, a question);
  - what you did with it: kept it, changed the kind, picked another reading or record, undid it.

  Calibration needs the score of the reading you finally kept, wherever it ranked; resolving names needs what was offered and what was chosen; both need the context. Learning, conformal calibration, Bayesian updating and every blind comparison between engines need exactly this record of what was read and what was meant; it cannot be rebuilt afterwards.
- **Where each record and link came from:** made by you, suggested by the reader, or brought in from another device. A link the reader suggests can be shown as a suggestion and confirmed with a tap.
- **A record of changes:** each change to a record or link (what, when, by whom: you, the reader, sync) appended. It serves the reader's learning (how you correct things), undo, merging, and any later study of how a journey unfolds over time. **Compaction is fixed from the start** (*default*): changes are kept whole for a year; older ones fold into each record's first and latest state, and a deleted record keeps only that it was deleted and when. Observations are kept whole; if they ever outgrow a set size, the oldest readings kept as guessed go first, and corrections and merges are never dropped.
- **The schema as data** (*The shape is a category*): kinds, roles, which kinds each role joins and how many, each kind's values and states, and the actions, versioned, in one module both the data layer and the reader import. A later change of schema is then a map between schemas (in categorical terms, a functor: Spivak's data migrations), not hand-written conversion. The reader's sorts are generated from it one to one: kinds become entity sorts; Day, Days, Clock time, Duration, Amount, Count and Text become Ω0's date, date-span, time, duration, amount, quantity and text; actions become its action sort.
- **Everything learned is derived:** vectors, embeddings, graph spectra, per-person statistics live in memory or a rebuildable cache, never as your data, and each names what it is rebuilt from (Study Director's lesson).

These add one store to §6: **`events`**, append-only, holding observations and changes (corrections included). The design stays a graph in `records` and `links`, with `settings` and `events` beside it.

### Mathematics for the reader

The mathematics proposed for Ω, what each reads from this shape, and how much each is expected to do for the app's real uses, is in [OMEGA-2.md](OMEGA-2.md). The high and medium value candidates are the ones to build and measure; the low value ones are noted, not built.

## 5. A graph database?

The data is a graph, so the question is right. The answer proposed is **a graph model, kept in an ordinary database**, not a graph database engine:

- **The size is small.** A heavy traveller has thousands of records over years, tens of thousands at most. Every question Ayana asks is one or two steps away ("plans with Meera", "everything in Hampi", "what this note mentions"). At this size, a link store indexed both ways answers each in a millisecond or two, and a graph held in memory walks in microseconds.
- **Neo4j,** the best-known graph database, runs as a server (Java) and cannot run inside a phone's browser, offline.
- **Kùzu and its fork LadybugDB are open (MIT) and could be used or changed,** and LadybugDB is alive (its browser package, `@ladybugdb/wasm-core` 0.21.2, was published on 1 October 2026). Kùzu itself was archived when Apple bought its company in October 2025. As the store of Ayana's data, LadybugDB does not fit today:
  - **Weight:** its browser build is 14.7 MB of WebAssembly (3.6 MB compressed), in a 24 MB worker script; all of Ayana's code is 1 MB. It must be downloaded, compiled and started before the first screen can show a journey.
  - **Durability:** in the browser it keeps its files in memory and copies them to IndexedDB only when asked (`syncfs`), whole files at a time. A write is not safe when it returns; a phone that closes a tab in the background loses what was not yet copied. IndexedDB keeps each write when its transaction completes.
  - **Purpose:** it is built for analytics over large graphs (columnar storage, parallel queries). Ayana's graph is small and its questions short.
  - **A fork is a C++ project,** built with Emscripten, to be kept up by us.
  - **Where it could serve:** as an optional engine for exploring connections, loaded only when asked and fed from the store, which stays the record of truth. The shape proposed in §6 is already a property graph (records are nodes, links are typed relationships), so it would map onto LadybugDB's node and relationship tables directly. Nothing in this design closes that door.
- **Other graph stores in WebAssembly** (RDF triple stores, Datalog engines) keep their data in memory and are research tools.
- **What makes data robust is elsewhere:** checked records, all-or-nothing writes, links that cannot dangle, backups. A graph engine helps with none of it.

**The engine underneath** stays **IndexedDB**: built into every browser, nothing to download, fast to open, already proven here. Two alternatives were weighed:
- **SQLite in WebAssembly, on OPFS** (the official build's `opfs-sahpool` store, in a worker): mature, SQL with recursive queries and full-text search, ACID. About a megabyte to load and start before the first screen, every read crosses to a worker, and one tab at a time holds the database. It is the step to take if Ayana ever needs real SQL or full-text search over years of journals.
- **Postgres in WebAssembly (PGlite):** several megabytes; too heavy for a phone-first app that must open in under a second.

The repositories keep the engine behind one boundary, so moving to SQLite later would change the data layer only.

## 6. The shape on the phone

**Four stores in one database,** instead of twenty-two:

| Store | Holds | Key | Indexes |
|---|---|---|---|
| **`records`** | Every record of every kind | `id` | by owner (`[owner, kind]`): a journey's records in one read; by kind, which also finds what belongs to nothing (an index leaves out a record without the key); by kind and day, for what needs a date order; **the inbox**: records marked waiting to be sorted, in one read (only those carry the mark, so the index holds only them) |
| **`links`** | Every link | a role allowed many times: `[from, role, to]`, one link of a role between two records, never two; a role allowed once: `[from, role]`, one slot (§4, rule 6) | by target (`[to, role]`): what points here |
| **`events`** | Observations of the reader and changes to records and links, appended (§4, *Ready for the reader's mathematics*) | `id` (time-ordered) | by subject (`[subject]`); by type |
| **`settings`** | The settings that travel with you, one entry each, checked by the schema (theme, sky look, moon names, default currency, the shortcut, the reader, grouping, learning from corrections): Study Director's portable preferences (§2) | `key` | none |

- **Ids** are UUID version 7: unique on any device, sortable by when they were made. A record that is unique by its meaning (a trail's day, a setting's key, one date of a repeating intent) gets a name-based UUID (version 5) made from that meaning, so two devices make the same id and a duplicate cannot be written.
- **Every record** carries `id`, `kind`, its `owner` when it belongs to something, `createdAt`, `updatedAt`, and its kind's fields. Each kind has a versioned schema and a codec that checks it on every read and write (Study Director's lesson).
- **A journey opens in one read:** its records by owner, then the links touching them, then the library records they point at. The read model and everything shown are worked out from that, as today.
- **Deleting** a record deletes what belongs to it and every link touching any of them, in one transaction.
- **Search** (the + bar's index) and the read models stay in memory, rebuilt from the stores.
- **Corrections** are observations in `events`, not records of their own.
- **Every record and link** carries when it last changed and who made it (you, the reader, another device), and a deletion is remembered (which record or link, when) for combining checkpoints from several devices later (§8).
- **When it last changed** is a **hybrid logical clock**: the time, a counter for changes in the same millisecond, and the device. Two devices' stamps can always be ordered, even when their clocks disagree. Each device also keeps the stamp of what it last took in from each other device, so combining can tell a change made since from one already seen.
- **Combining checkpoints** is a join followed by a fixed repair. The join: for each record, setting and link slot the latest stamp wins; links allowed many times are a set, each added or removed by its latest stamp; a trail's day record joins the points of both (§3, *Where*). The repair, the same whatever the order: a link to a record deleted elsewhere is dropped; a record whose owner was deleted elsewhere goes to the inbox, not away; a loop made by two *in* links is broken by dropping the older; a link to a merged record follows it. Because the repair depends only on the joined state, combining in any order, or the same checkpoint twice, gives the same result. **A real conflict gets a quiet choice, never a question:** when both devices changed what the same record says since they last met (a note's words, a plan's time), the later version shows and the other is kept beside it; a calm *two versions* item in the inbox offers keep this, keep that, or keep both, whenever you get to it. Nothing is lost silently, and nothing blocks you.
- **Tabs take turns, with Web Locks:** each write action (read, decide, write) holds a Web Lock for its span, so two tabs never interleave halfway through an action, and only one tab records the trail at a time. Both tabs keep working as today; they take turns, nothing goes read-only (Study Director's locks, adapted).

## 7. Every place data lives

One registry, checked by a test (Study Director's lesson), naming every surface and its authority:

| Surface | Authority | Holds |
|---|---|---|
| IndexedDB `ayana`: `records`, `links`, `settings`, `events` | **Your data** | Everything you write, the settings that travel, and what the reader observed and what changed |
| IndexedDB `ayana-checkpoints` | **Recovery** | Up to 12 whole copies of the records, at idle moments. File bytes are not copied: they never change once saved, and a checkpoint names the ones it needs, so the sweep keeps any byte a checkpoint names |
| localStorage | **This phone only** | Choices that belong to this phone: tips and hints seen, location asked and on, when this phone last saved a backup. **Startup mirrors:** a disposable copy of the theme (and any other setting the first paint needs), repaired from `settings` once it is read; a test fails if a mirror is ever read as the real value (Study Director's three tiers, §2) |
| sessionStorage | **This tab only** | Where the next screen opens |
| Memory | **Worked out** | Read models, the sky, search, the hero's pictures |
| Files with the app | **The same for everyone** | `app.js`, word meanings, fonts; the atlas as shipped (read from here into memory when Ayana is opened directly from `index.html`) |
| OPFS `files/` | **Your data, as bytes** | Photos, scans and PDFs, one file per record, named by its id. Only when Ayana is served (`localhost` or its site) |
| OPFS `atlas/` | **The same for everyone** | The atlas (the world file) and the region files as they arrive; fetched again if lost; never in backups (§3, *The atlas*) |
| OPFS `thumbnails/` | **Worked out** | Small pictures of photos and first pages, rebuilt from `files/` when missing |
| Backup file | **A copy you keep** | `records`, `links`, `settings`, `events`; how it carries file bytes is open (§9) |

## 8. What it leaves room for

- **Several devices** (decided, §10), as Study Director does it: a **checkpoint handoff**, not continuous sync. Saves are kept like a repository (backups as saves, for example in your Google Drive), and **one device is active at a time** for one profile: you finish on one, and the next takes in its latest save. Conflicts arise only if the handoff is skipped (two devices used offline), and combining (§6) is the safety net for that. For it, from the start: ids that never collide and name-based ids for what is unique by meaning; every record and link stamped by a hybrid logical clock; deletions remembered, merges with the id they went into; each device's stamp of what it last took in. Fewer checkpoints than Study Director's fifteen may do; how many, and its conflict rules in full, are decided when sync is built (LATER.md).
- **Photos, scans and PDFs** (decided, §10): bytes in OPFS, a file record describing each, written only once read back and checked; belonging to the record they were added to, and showing anything (§3, *Documents and files*).
- **The trail and geotags (PLACES.md §7–8):** the trail in day records belonging to their journey; a geotag a position kept on the note, sum or moment, named from the atlas (§3, *Where*).
- **The world's places (PLACES.md §4):** a place can hold the id of its entry in the world file, so the Hampi you went to is also Hampi on the map. The world file's list is called **the atlas**, so *places* keeps meaning the places you have been.
- **The inbox, sorted for you:** the reader suggests a kind for each line, photo or file; you accept or change it.
- **New kinds and new roles** are a new schema and a line in the vocabulary, with no new store.
- **A place's page, a person's page, a thing's history** are each one lookup in `links`.
- **SQLite on OPFS,** much later, once the IndexedDB shape has matured, if a need appears (full-text search over years of journals). Not before.

### With HERO.md and PLACES.md

The shape serves both, and they change only in which records they read:

- **The hero's sky** (HERO.md §5–6) reads a journey's latest **position** (the last point of its trail, replacing `tripWhereabouts`), else its destination: the place it goes *to*, found by name in the atlas (stage 6), else its time zone's city, as now. The **landscape** chosen is a value on the journey.
- **The sky of memories** (HERO.md §11) reads the journey's **notes**, as it reads journal entries now.
- **The atlas** (PLACES.md §2–4, the world file) is static, the same for everyone: it lives in OPFS (`atlas/`), copied there from the app's files on first use, read from the app's files into memory when Ayana is opened directly from `index.html` (§3, *The atlas*), named in the surface registry (§7), never in your data. A **place** of yours can hold the id of its atlas entry.
- **The trail** (PLACES.md §7) is the journey's day records of points; **geotags** (PLACES.md §8) are positions kept on notes, sums and moments, named from the atlas; the **map** draws a journey from its trail, else places it by its *to* places (§3, *Where*).
- **Names:** *places* are the places you know (records); *the atlas* is the world's list. HERO.md and PLACES.md describe today's stores (`tripWhereabouts`, `places`) and are updated when this design is built.

## 9. Open questions

None at present.

Settled since, and recorded in §10: where an intent or a sum with no journey is shown; how side trips show; the roles table, with the owner's amendments; files when Ayana is opened as a file (as Study Director: files need Ayana served); photo size (as Study Director). **Backups** stay working through the rebuild as a plain copy of whatever stores exist (phase 3), and Study Director's backup subsystem replaces it later, copied and adapted.

## 10. Decisions

Agreed on 4 October 2026, or defaults taken where the answer was left to judgement (marked *default*):

- **From Study Director, taken:** one registry of every storage surface, checked by a test; a versioned schema and codec per kind of record; preferences in the database, travelling with backups, with a disposable copy in localStorage only for the first paint, and device-only choices (tips seen, location asked and on) staying in localStorage, as Study Director does; file bytes in OPFS with their description in IndexedDB. Its mistakes (§2) are avoided.
- **A graph, kept in IndexedDB,** in `records` and `links`, with `settings` and an append-only `events` store beside them (§6). One `records` store for every kind is deliberate: a journey opens in one read, and a link can point at any record. IndexedDB does not check links itself; the one write path does (§4's rules), so nothing can be written around it.
- **Links are optional,** and deleting a record never deletes what it links to (§4).
- **One way to write each thing:** no free-text places, people or things in any record.
- **One kind for everything you mean to do:** plans, to-dos, before leaving, intentions and habits are one kind, the **intent**, told apart by its facets; a habit is an intent with a repeat rule of any frequency, within a day or across weeks, and each time it is kept is a record (§3).
- **Money** has a direction (out or in) and a state (planned or done): spending, paying, receiving, refunds and money owed either way, in one kind. Money in stays a small part of the app.
- **The schema of kinds and roles is written once,** shared by the data and the reader (§4, *The shape is a category*); since extended to values and actions (below).
- **Moment** is one kind for what happened: at a place, with people, both, or (as a note of something done) neither.
- **The inbox** holds anything of any kind, marked waiting to be sorted, no longer only notes with no journey; a classifier for it comes later.
- **Places are shared** across journeys, and a place can be *in* a larger place (*default*).
- **A bag is a thing;** carried things can be *in* a carried bag.
- **Photos, scans and PDFs** are supported by the data layer from the start (file records, bytes in OPFS); the screens to add and see them follow (below; LATER.md).
- **Ayana will sync between devices,** by checkpoints as Study Director does; ids, change times and remembered deletions are in the shape from the start, the sync itself later.
- **Ids** are UUID version 7 (*default*); records unique by meaning get name-based UUIDs (version 5).
- **A fourth store, `events`:** the reader's observations and the changes to records and links, appended (§4, §6).
- **SQLite on OPFS** is a much later question, after the IndexedDB shape has matured.

Agreed later on 4 October 2026, from asking what the app needs of its data (§1, *What the app asks of its data*):

- **The shape is reasoned from the app's use;** the mathematics of everyday use is part of the data layer, and the reader's mathematics is graded by its value to that use (§4; OMEGA-2.md).
- **An intent or a sum can belong to no journey** (§3, *Outside a journey*).
- **A schema with attributes:** links, values and actions are three different things, declared in one schema module with every value type, state and role (§4).
- **Each role says how many** links of it one record may have, counted from the record that points; the write path keeps it (§4).
- **Time has value types of its own:** days, clock times kept with their zone, instants, durations; *before leaving* points at the journey's start; a repeat rule is a schedule (in the calendar standard's form) or a quota (§3, §4).
- **Money is whole smallest units with a currency on each sum;** a journey has a home currency for its totals (*default*); totals are per currency and conversion is worked out (§4).
- **Identity:** other names for a person, place or thing; merging as an undoable action the reader learns from (§3, §4).
- **Observations keep what calibration needs:** the candidate readings with scores, the records offered for each name and the one picked, and the context (§4).
- **Changes stay in `events`, with compaction fixed from the start:** a year whole, then each record's first and latest state (*default*, §4).
- **Hybrid logical clocks and remembered deletions,** so combining devices is a join (§6, §8).
- **States and their moves** are declared and checked (§4).
- **The reader's sorts are generated from the schema:** Ω0's separate plan, task, payable and rhythm sorts are replaced when Ω resumes (§4).
- **The reader's mathematics:** the high and medium value candidates are pursued, each still measured and removed if it fails; the low value ones are noted, not built (OMEGA-2.md).

Agreed later still on 4 October 2026, checking the design against *Ayana's data map*'s eight findings, all addressed except migration, which is not needed:

- **The inbox holds anything:** any kind of record can be marked waiting to be sorted, and sorting gives it a home and, if need be, another kind (§3, *The inbox*).
- **Every *where* folds into one shape:** places as records *at* which things happen; the trail; positions as values for geotags; the atlas apart (§3, *Where*).
- **The trail is kept in day records** of packed points; the latest position and the stays are worked out (*default*, §3).
- **Each document is kept once:** in the library, used by journeys through *uses*, or in its journey (§3, *Documents and files*).
- **Photos, scans and PDFs in OPFS, as Study Director keeps them:** bytes saved and checked before their record is written; a file belongs to the record it was added to and can show anything; thumbnails worked out (§3, §7).
- **The world file ships with the app's files,** loaded as the word meanings are; OPFS holds only your own bytes (*default*, §7, §8). Replaced below: the atlas lives in OPFS.
- **When this phone last saved a backup** lives in localStorage, named in the registry (§7).

Agreed with the owner's amendments, 4 October 2026:

- **The red line: no regression** (top of this page; §12 lists what is kept today and where it goes). Backups stay working throughout (§11).
- **Never a form:** each kind needs only what makes it that thing; every other detail is optional, and rare details sit behind a tap (§1). A journey's dates become optional (*default*).
- **Preferences in Study Director's three tiers:** portable settings in `settings`, one entry each with its own stamp; startup mirrors in localStorage, disposable; device-only choices in localStorage (§2, §7).
- **The roles table, amended:** a carried thing is *with* at most one person (a person can have any number of things); where a note was written is not a link but a position for each time it was written in; an intent or a sum can be *about* a document; people *know* each other; a side trip is a journey *in* a longer journey; splitting bills and order on links stay out (§4).
- **A long note:** one note can be written over many days and places, each writing kept with when and where (§3).
- **Budget** stays a small kind beside money: a limit over sums, not a sum. A spend's category is still guessed from its words; learning to sort spends better is later and kept small (§3, LATER.md).
- **Important** is a facet of the intent, as to-dos can be important today (§3).
- **Group** is a heading things are sorted under, not a bag; renamed once (§3).
- **The trail's day records,** checked for two devices, days, long days, two tabs, side trips and forgetting; it can be forgotten per journey or all at once (§3).
- **The atlas** keeps its name and lives in OPFS, read from the app's files when Ayana is opened directly (§3, §7).
- **Files as Study Director:** photos and PDFs, the type read from the bytes, scaled down only beyond 4,096 px or 12 megapixels, in OPFS; they need Ayana served, which adds no regression since files are new (§2, §3).
- **The inbox** joins the shortcut's choices (§3, LATER.md).
- **Study Director's methods are reused,** and its code copied and adapted where cleanest, with its copyright holders' agreement (§2).
- **Intents and sums with no journey** have a page of their own, reached as the inbox is: a Home card, a link in Settings, later the shortcut (working name *Everyday*, §3).
- **Side trips** show as a seventh part inside the longer journey, present only when there are any, each a small strip of its hero or a photo; and on Home as small still squares beside the journey's hero, growing downward and leftward (§3, LATER.md).

Agreed on 4 October 2026, after checking the design from first principles and against the reader's mathematics (reasons in [DATA-LOG.md](DATA-LOG.md)):

- **At most one, kept by keying** (R1): a role allowed once is keyed by record and role, one slot; a role allowed many times by record, role and target. A carried thing's thing is a field, not a link (§4).
- **Combining is a join and a fixed repair** (R2): dangling links dropped, orphans to the inbox, loops broken by the older link, merges followed; a real conflict kept as *two versions* for a quiet choice, never a question (§6).
- **Sync is a checkpoint handoff,** one device active at a time per profile, as Study Director does it; designed for now, built later (R2a; §8, LATER.md).
- **Tabs take turns with Web Locks** (R2b; §6).
- **Rates are data you give;** a converted total only when there are rates, else each currency on its own (R3; §3, §4).
- **Time kept as meant, computed in UTC,** after Temporal's model; an interval's ends each keep their zone; an end time optional (R4; §4).
- **An intent's facets combine:** a when and a repeat make a repeating plan; except and also-on dates hold skips and moves; missed is worked out (R5; §3).
- **A kept time is a moment *from* its intent;** the *kept* kind goes; deleting a habit asks whether to keep its moments (R6; §3).
- **Sorting an inbox item into another kind keeps its id** (R7; §3).
- **Name-based ids** (UUID version 5) for what is unique by meaning (R8; §6).
- **A long note's writing sessions are joined** per day and place (R9; §3).
- **Observations keep which words gave what** (R10; §4); **the reader's sorts are generated from the schema** one to one (R11; §4).
- **From LATER.md, folded in now:** reminders on intents, planned sums and documents' expiry, with snoozing; a plan from a time to a time, across zones; repeating plans, skips, moves and missed times; a *cancelled* intent; *on arriving at* a place; a carried thing *for* a plan; any number of phones and emails; a *lost* carried thing; budgets for a day, a category or as a limit (§3, §4).
- **Places stay in your library** when their last visit goes; "places you've been" is worked out from moments, so it still shows only where you went (a change, not a loss; §12).
- **Backups keep working through the rebuild** as a plain copy of whatever stores exist, until Study Director's backups replace them; the owner's exception is not needed (§9, §11).
- **Study Director's code may be copied freely** (the owner has full permission), each copy noted in DATA-LOG.md (§2).

## 11. Order of work

Thirteen phases, agreed on 4 October 2026. **The approach is a gradual swap:** schema 18 adds the four new stores beside today's ones, in the same database, and each area then moves over completely (its domain types, its repository on the new store, its services) before its old store is removed. The services already sit behind repository interfaces (`src/application/contracts.ts`), so no throwaway adapter layer is needed. The reader keeps its kinds (plan, to-do, habit…), which map onto the intent's facets where it saves. After every phase `npm test` and `npm run qa` pass, the reader's readings (`npm run qa:reader`) do not move, and the owner reviews before the next begins. What each phase decided and why goes in [DATA-LOG.md](DATA-LOG.md).

| # | Phase | What it delivers |
|---|---|---|
| 0 | **Design amendments** (documents only) | This page brought up to date; LATER.md consolidated; DATA-LOG.md begun |
| 1 | **The regression net** | §12 as a checklist test: every row proved through the services or the real app, never the storage, so it survives the move; gaps filled with tests of today's behaviour |
| 2 | **Foundations** (pure code, no screens) | The schema module (kinds, roles and how many, values, states, actions) and codecs; the value types and their mathematics (time after Temporal's model, intervals, repeat rules with except and also-on dates, sums per currency, positions) with property tests; UUID version 7 and name-based ids; the hybrid logical clock; the storage registry and its test (§7) |
| 3 | **The new store beside the old** | Schema 18; the one write path (transactions, codecs, slots for *at most one*, cascades, no loops, links cleaned up, the inbox index); Web Locks; a journey in one read and "what points here"; remembered reads and tab messages as today; snapshots of the new stores; the fields sync will need; **settings move first**, in three tiers; a plain backup of the stores |
| 4 | **The library** | Places, people, things and groups, categories, documents |
| 5 | **Journeys, carried things, the trail** | Journeys (dates optional, landscape, side trips *in*); carried things (states with *lost*, bags in bags, *at*, *with*, the spot, *for*); the trail replacing `tripWhereabouts`, the hero reading its last point |
| 6 | **The intent** (the largest) | Plans, to-dos, before leaving, intentions and habits as one kind: the when, the repeat rule, important, cancelled, reminders, on arriving; kept times as moments *from* intents; Days, to-dos and Rhythm reading intents |
| 7 | **Money and budgets** | Spending and money to pay as one kind (direction, state, currency in whole smallest units, how paid, home-currency cost); rates; budgets |
| 8 | **Moments, notes, the inbox, observations** | Meetings and visits as moments, follow-ups *from* them; the journal as notes (long notes, writing sessions); the inbox as a mark on any record, sorting keeping the id; Everyday's data; corrections as observations (candidates, spans, context) |
| 9 | **The + bar writes links** | No free-text *where* left; the records a line names saved as links (*at*, *with*, *about*, *for*, *mentions*); other names; merging, undoable |
| 10 | **Files** | Photos and PDFs in OPFS (saved, read back and checked; type from the bytes; Study Director's sizes), thumbnails, the sweep; on documents, notes and journeys; a plain word when Ayana is opened as a file |
| 11 | **The new surfaces** | The Everyday page; side trips (the seventh part, Home's squares); the inbox on the shortcut; how paid and the spot behind a tap; cancelled, lost and on-arriving shown simply |
| 12 | **Close-out** | The old stores gone, four remaining; ARCHITECTURE.md, README.md, HERO.md and PLACES.md brought up to date; speed budgets held; the full `npm run qa`; §12 signed off |

Phases 6 and 9 are the largest. **After the programme, each its own work:** Study Director's backups; sync by checkpoint handoff; the atlas (the hero's stage 6, PLACES.md's world file, on the new shape); reminders that reach a closed app; the calendar views; Ω.

## 12. What is kept today, and where it goes

The red line made concrete: every store and field kept today (schema 17, `src/domain/records.ts`), and every surface and behaviour around them, with its place in the new shape. Nothing here may be lost. When the data layer is built, this becomes the checklist and its test (§11, phase 1).

### Records

| Today | Fields | In the new shape |
|---|---|---|
| `trips` | name, kind (short or long stay), start and end dates, time zone | **Journey**: the same values (dates optional) |
| `tripMoneySettings` | currency, budget | the journey's home currency; a **budget** for the journey |
| `categoryBudgets` | a category, an amount | a **budget** *in* that category |
| `tripWhereabouts` | latest position (latitude, longitude, accuracy, when, time zone), landscape | the journey's **trail** (its last point); landscape a value on the journey |
| `items` | name, group, essential, how many by default, group guessed (`?`) | **Thing** *in* a **group**; essential and how many by default as values; *guessed* a value, until moved or confirmed |
| `tripItems` | its thing, state, how many, got on the journey, bag, where it is, note, maybe, still to get, place in the written list | **Carried**: *about* its thing, *in* its bag, *at* where it is (and the spot behind a tap); every other field a value |
| `workItems` (before leaving) | title, done | **Intent**, when *before leaving*, done |
| `workItems` (task) | title, done, important, due, note | **Intent**, when *by a day (or a time)*, done, important, a note |
| `workItems` (goal) | title, done, reached when | **Intent** with an end state: reached, and when |
| `habits` | title, cadence: daily, weekly, flexible | **Intent** with a repeat rule: a daily schedule; once a week; kept whenever (a quota with no count) |
| `habitCheckIns` | the habit, the day | a **moment** *from* the habit, on that day |
| `itineraryEvents` | title, start, all day, last day, its time zone, location, reminder, people, documents, spending, done, notes | **Intent** with a when (a clock time with its zone, a day, or days), a reminder; *at* a place, *with* people; documents *for* it; sums *for* it; done; a note |
| `encounters` | person, when, place (text), what about, notes, follow-up, the plan it came from | **Moment** *with* the person, *at* a place, *from* the plan; what about and notes as words; the follow-up an **intent** *from* the moment |
| `placeVisits` | place, when, why, notes | **Moment** *at* the place; why and notes as words |
| `places` | name; deleted with its last visit | **Place** (with other names, a position, its atlas id when known); it now stays in your library when its last visit goes, and "places you've been" is worked out from moments, so it still shows only where you went |
| `people` | name, phone, email, other contact, link, notes | **Person**: the same values, each way to reach them now a list |
| `expenses` | amount, day, category, place (text), note, how paid | **Money**: out, done, on its day, *in* its category, *at* a place; note; how paid behind a tap |
| `payables` | title, amount, category, due day, paid, notes, the spending it became | **Money**: out, planned (by its day) until paid, then done: the same record, so the link to "the spending it became" is no longer needed |
| `expenseCategories` | name | **Category** |
| `documents` | title, kind, number, link, notes, reusable or its journey | **Document**: the same values; in the library (belonging to nothing, *used* by journeys) or its journey's |
| `journalEntries` | type (journal, note, decision, reflection, final reflection), words, when, pinned to today, important until | **Note**: the same values; when it was written in, each time |
| `inboxItems` | words | a **note** marked waiting to be sorted |
| `corrections` | the line, the kind kept, the kind guessed | an **observation** in `events` |
| `appMeta` | default currency; when the last backup was saved | default currency in `settings`; the last backup in localStorage |

### Around the records

| Today | In the new shape |
|---|---|
| Settings in localStorage: theme, sky look, moon names, the shortcut, the reader, grouping, learning from corrections | `settings`, travelling with backups; the theme mirrored for the first paint |
| Location asked and on; tips and hints seen | localStorage, this phone only |
| `sessionStorage`: where the next screen opens | the same |
| Safety snapshots (`ayana-checkpoints`, up to 12, at idle moments) | the same, of the new stores |
| Backup file: save and restore, with the theme and default currency | a plain backup of the stores through the rebuild (phase 3), Study Director's backups later |
| The database kept for good (`navigator.storage.persist`) | the same |
| Tabs told of each other's writes (`BroadcastChannel` "ayana.database") | the same |
| Writes all or nothing; reads remembered until a write touches them | the same: one transaction per action; remembered reads per store |
| Opened directly from `index.html`, offline, no server | the same: everything works there except adding files, which are new; the atlas is read from the app's files there |

### What the app does with them

Each must still work, whatever the data underneath (README.md, *How it works*):

- **Home:** the journey that matters now under its sky; tiles that open its parts; the shelf of other journeys; the inbox card.
- **A journey:** its six parts in order (days, people & places, money, things, rhythm, journal), the index, the leading card.
- **Things:** the four moments (Pack, Away, Return, Home) and their one-tap ticks with undo; the spread (ticking, pouches, holding for details, renaming a group, dragging between groups); grouping for you (your groups first, the seventeen starter groups, the faint `?`, *Check guesses*, *Sort unsorted*, switching it off); the page written as text (`?` maybe, quantities, `(…)` notes, `buy …` still to get, the diff before saving, keeping each thing's place); where a thing is right now; the sweep; the last day; your things; starred things joining new journeys; starting a journey as a copy of an earlier one.
- **Plans and people:** one timeline of plans, to-dos and money to pay; whole-day and several-day plans; reminders; the people, documents and cost of a plan; someone expected, and *Met*.
- **Journal and rhythm:** intentions and habits before leaving; today's habits and words while away; the reflection, each habit across the journey and every intention with its day once home.
- **The + bar:** every kind it keeps, acts on what is kept (with before → after, a choice when several match, and Undo), questions and jumps, the inbox when no journey is in view, learning from corrections, and the reader's measured quality and speed.
- **The shortcut,** with its ring and its dot; **phone, tablet and desktop** manners; **help** and the one-time tips; **people** and **documents** across journeys.
- **The hero:** the sky over the journey's place (position, else destination, else time zone), its landscape, the sky of memories, the simpler sky.


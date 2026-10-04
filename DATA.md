# Ayana — Data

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

## 1. The aim

The measure is **CLEER**: clean, lean, efficient, elegant and reliable.

- **One way to write each thing.** A place is written once, as a place, and everything that happened there points at it. The same for a person, a thing, a plan. Today *where* is written six ways (a place visited, a meeting's place, a plan's location, a spending's place, where a thing is kept, a journey's position), and none of them meet.
- **A web of relationships.** People, places, things, plans, to-dos, intentions, money and the journal can each be connected to the others, in as many ways as life connects them. The journal can point at anything.
- **Nothing breaks when a link is missing.** A relationship is always welcome and never required: a plan with no place, a note that mentions nobody, a spending with no category are whole as they are.
- **Minimal and lasting.** As few kinds of record and stores as the world needs; room for what comes later (the trail, geotags, photos, perhaps several devices) without reshaping again.
- **Fast and robust.** A journey opens in one read; every write is all or nothing; every record is checked when it is read; nothing derived is ever stored.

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

## 3. What exists

The kinds of thing in a traveller's world that have an identity of their own (decided, §10):

| Kind | What it is | Belongs to | Today |
|---|---|---|---|
| **Journey** | A trip: name, dates, time zone, kind, home currency; its landscape if chosen | nothing | `trips`, `tripMoneySettings`, part of `tripWhereabouts` |
| **Place** | Anywhere: a town, a temple, a café, a homestay, a station. A name and other names; when known, a position and its entry in the atlas (PLACES.md). Shared by every journey: Mango Tree is one place, however often you go | nothing | `places`, and five free-text fields |
| **Person** | Someone known: name, other names, and ways to reach them | nothing | `people` |
| **Thing** | Something of yours: name, other names, essential, how many by default. A bag is a thing too (below) | nothing | `items` |
| **Group** | A group of things: Toiletries, Electronics, your own "Pantry". A record, so renaming it is one change | nothing | a name on each thing (`items.category`) |
| **Carried** | A thing on a journey: its state (need → packed → with me → home), how many, maybe, still to get; where exactly, when it is left somewhere ("desk") | its journey | `tripItems` |
| **Intent** | Anything you mean to do: a plan, a to-do, something before leaving, an intention, a habit. One kind, told apart by its facets (below) | its journey, or nothing | `itineraryEvents`, `workItems`, `habits` |
| **Kept** | One time a repeating intent was kept: when, and how much if it counts | its intent | `habitCheckIns` |
| **Money** | One sum, going **out** (spending, paying) or **in** (received, a refund), and **planned** (to pay or to receive, perhaps by a date) or **done** (on a day). Paying a planned sum makes it done: the same record, its state changed. Amounts are always positive, each in its own currency (§4, *Values*); direction and state say what it is. How it was paid (cash, card, UPI) is a value, picked from those used before. Money in is the rarer case and stays quiet in the app | its journey, or nothing | `expenses`, `payables` |
| **Budget** | How much you mean to spend: on a journey, or over a span (a month), in all or *in* one category | its journey, or nothing (with a span) | `tripMoneySettings.budgetAmount`, `categoryBudgets` |
| **Category** | A kind of spending: stay, food, travel | nothing | `expenseCategories` |
| **Document** | A passport, a ticket, a booking: its number, when it expires. Kept once, where it belongs (below) | its journey, or nothing (the library) | `documents` |
| **Moment** | Something that happened: you went somewhere, you met someone, or both. Each is optional: a temple visited alone is a moment *at* a place; meeting Ravi is a moment *with* him; "met Ravi at the temple" is one moment with both. Its words come from what it has | its journey | `encounters`, `placeVisits` |
| **Note** | The journal: a note, a decision, a reflection, the final reflection; or a line kept before anyone knows what it is | its journey, or nothing | `journalEntries`, `inboxItems` |
| **File** | A photo, a scan, a PDF: its bytes in OPFS, this record describing them (name, type, size, checksum) (below) | the record it was added to (a document, a note, a journey), or nothing | (new) |
| **Trail** | One day of where the phone was on a journey: its points, packed together (below) | its journey | part of `tripWhereabouts` |

**Outside a journey.** An intent or a sum can belong to no journey: a habit kept all year, renewing a passport at home, a loan repaid. Each is whole as it is. Belonging to no journey is not the same as being in the inbox (below). Where they are shown is open (§9). *Before leaving* needs a journey to leave on, so only an intent on a journey can have it.

**Names.** A person, a place or a thing has one name and may have other names it goes by ("Ravi", "Ravi bhaiya"; "Mango Tree", "the Mango Tree café"). The reader finds it by any of them, and a name typed for the first time can be added to one you already keep rather than making a second record (§4, *Identity*).

### The intent

Everything you mean to do is one kind of record. What the app calls it, and where it shows it, follow from its facets, all optional:

| Facet | Values | What it makes it |
|---|---|---|
| **When** | none; by a day; before leaving; at a time; on a day; over several days | none: a **to-do**. By a day, or before leaving: a to-do with a deadline. At a time, on a day or over days: a **plan**, on the calendar. *Before leaving* points at its journey's start rather than copying the date, so moving the journey moves it |
| **Repeats** | a schedule or a quota (below) | a **habit**, in Rhythm, with each time kept |
| **End** | an action (the default), or an end state | an end state is an **intention**: reached or not, rather than done |
| **Done** | not yet; done (when); for a repeating intent, its times kept | |
| **Reminder** | before its time, by how long | |

Nothing is ever converted: giving a to-do a time puts it on the calendar, making it repeat puts it in Rhythm, and taking either away puts it back. Its links (§4) say where, with whom, about what and for what, whatever it is called. Packing stays apart: a carried thing is a thing's state on a journey, not an action.

**Repeating: the rule.** A habit is an intent with a rule, which is what makes it a rhythm and not chance, set as freely as an alarm and more (LATER.md's *repeat schedules of every kind*, now part of the design). A rule is one of two things, because each is worked out differently:

- **A schedule** names the times it is due:
  - **How often:** every N days, weeks or months; on chosen weekdays ("Mondays and Thursdays"); on dates of the month; every alternate day.
  - **Within a day:** at given times ("8 am and 8 pm"), or every N hours between two times ("water every 2 hours, 9 to 6").
  - Its form follows the calendar standard's repeat rule (RFC 5545's `RRULE`), the part of it Ayana needs, so it is well defined and well tested elsewhere.
- **A quota** names how many times in a span, kept whenever it suits: "8 glasses a day", "3 times a week", "twice a day".

Either can have:
- **For how long:** from a day, until a day, or for a number of times ("daily for 21 days"); within its journey unless it says otherwise, or for as long as you keep it when it has no journey.
- **Except:** days or dates left out ("except Sundays").

Each time it is kept is a **kept** record (when, and how much if it counts), so several in a day are as natural as one in a week. What is due, what was kept and how a rhythm holds are worked out from the rule and the kept records, never stored: a schedule's due times are counted out from the rule; a quota's progress is the kept records counted in the current span.

**A bag is a thing.** Your cabin bag is in your library like your charger. On a journey, a carried thing can be *in* a carried bag, and the bag itself is carried, packed and brought home like anything else. Nothing marks a thing as a bag: it is one because things are in it, so a pouch or a box works the same way.

**The inbox** is a place to drop anything, of any kind, to sort later: a line not yet understood, a plan, a sum, a thing, a person, a photo, a PDF. It is not a kind of record but a mark any record can carry: **waiting to be sorted**. So an intent or a sum can be in the inbox (dropped there to sort later) or simply belong to no journey (whole as it is): the mark tells them apart, not the missing journey.

- **What goes in:** anything kept with no journey in view, unless it already has its home (a person you add goes to your people, as now); anything you send there yourself; a file added with nothing around it. A line not yet understood is kept as a note with its words.
- **Sorting** gives it a home (a journey, or none), confirms or changes what it is, and takes the mark off, as one action with an Undo. Changing what it is (the note "pay the guide 800" becoming a sum) reads its words again as the kind you choose; the new record takes its place, keeps its links where the new kind allows them, and the line is kept as an observation.
- **Later,** the + bar's reader suggests what each one is (a plan, a thing, a sum) for you to accept or change, so sorting is a tap. That classifier is later work (LATER.md).

Some things are **not** kinds, because they are worked out: a day (a date), a journey's phase, status, readiness, totals, who is expected, the sky, the latest position and where you stayed (from the trail), the places you have been (from moments, notes and sums at them, and the trail).

### Where: places, the trail and geotags

Today *where* is written six ways, and *places* will mean two things (§1; [*Ayana's data map*](https://claude.ai/artifact/Wb85N2EmQByuuo3WxhobTn)). All of it folds into one place kind, one trail, and positions kept as values:

| Today | In this design |
|---|---|
| A place visited; a meeting's place | A moment *at* a place |
| A plan's location | An intent *at* a place |
| A spending's place | A sum *at* a place |
| Where a thing is kept | A carried thing *at* a place, *with* a person, or *in* a bag; the exact spot ("desk", "reception") a short value on it, so drawers and counters never become places |
| A journey's position (`tripWhereabouts`) | The journey's **trail** |
| (new) Where a note was written, a sum spent, a moment happened | A **position** value on it, its geotag (PLACES.md §8) |
| (new) The world's places, in the world file | **The atlas**; a place of yours can hold its atlas id |

- **A place** is one you know: a name, other names, a position when known, its atlas id when it matches, and *in* one larger place, so places form a tree (the temple in Hampi in Karnataka).
- **The trail** (PLACES.md §7) is kept as **one record per journey per day**, holding that day's points packed together (when, latitude, longitude, accuracy: about 16 bytes a point, as PLACES.md budgets). A record for each point would cost ten times as much. Points are facts, never edited, so combining two devices' trails is putting their points together. The latest position is the last point, and where you stayed (the map's rings) is worked out from the points; neither is stored. *Forget where journeys have been* deletes the trail records.
- **A geotag** keeps the position itself, and its name (*near Hosapete*) is worked out from the atlas, never stored. A link *at* one of your places is made only when you name one, or when the reader suggests one of yours nearby and you accept it, so places are never made behind your back.
- **The order of a journey's places** comes from the days of its plans and stays, not from the links, which carry nothing but their role.
- **The map** draws a journey from its trail, and places it by the places it goes *to* when there is no trail yet (PLACES.md §6).

### Documents and files

**Each document is kept once, where it belongs:**
- **A library document** (a passport, insurance, a licence, a visa used on several trips) belongs to nothing. A journey that needs it points at it: the journey *uses* it. Deleting the journey deletes only that link.
- **A journey's document** (a ticket, a booking) belongs to its journey and goes with it.
- **Making a journey's document reusable** is one action: it moves to the library, and the journey keeps a *uses* link to it. Today's `reusable` flag goes: who it belongs to says it.
- A document is *whose* (Meera's passport), *for* a plan (the ticket for the train), *at* a place (the booking for the homestay); when it expires is a value, and a reminder of it is worked out.

**Photos, scans and PDFs, as Study Director keeps them:**
- **The bytes go to OPFS, their description to IndexedDB:** a file record with its name, type, size, checksum (SHA-256), and for an image its width and height. The bytes are saved first, read back and checked against the checksum, and only then is the record written. A record never points at bytes that are not there.
- **A file belongs to the record it was added to:** a passport's scans to the passport, a ticket's PDF to the ticket, a photo to its note or its journey. Deleting the record deletes its files, after asking. A file added with nothing around it waits in the inbox.
- **A file can also *show* anything:** the temple, Meera, the dinner. A receipt shows its sum.
- **Thumbnails are worked out** and kept in a cache that can be rebuilt (§7).
- **Nothing is left behind:** bytes in OPFS that no record names are removed, and a record whose bytes are missing says so rather than breaking.
- Whether OPFS can be used when Ayana is opened from `index.html` with no server, how backups carry files, and whether a photo is kept whole or resized, are open (§9).

## 4. How it connects

### Two sorts of relationship

- **Belongs to** (the third column above): a record that exists only inside something else. A journey's intents, sums, budgets, moments, notes, documents, carried things and trail belong to it; each time a repeating intent is kept belongs to that intent; a file belongs to the record it was added to. Deleting the owner deletes what belongs to it, and asks first. This is how a journey's records are found together, in one read.
- **Links:** every other relationship. A plan *at* a place *with* a person; a sum *for* a plan; a note that *mentions* anything. Links are many-to-many, unless a role allows only one (*The roles*), and **always optional**. Each is its own small record (from, role, to), readable from either end, so "everything at the Vittala temple" or "every plan with Meera" is one lookup.

### Missing, and deleted

- **Missing information is normal.** Any link may be absent: a plan with no place, a sum with no category, a moment with nobody in it, a person with no place. Every record is whole without its links, and every screen draws it so; when a link is there, it is shown.
- **Deleting one end deletes only the link, never the other record.** Delete Meera, and the dinner plan stays; it no longer says *with Meera*. Delete the dinner plan, and Meera stays, with her other plans and moments. "No dangling links" means only this: no link is left pointing at a record that is gone, a broken arrow. It never means a record needs its links.
- **Deleting something used elsewhere says so first:** "Meera is in 3 plans and 2 moments. They stay, without her."
- **Two links are part of what a record is,** and only these: a carried thing is always *about* its thing (it is that thing, on this journey), and a time kept belongs to its intent. A thing removed from your library leaves the journeys it was on, after asking.

### The roles

A short, fixed vocabulary, so a link always says what it means. Each role also says **how many** links of it one record may have; any number of records may point at the same one (many plans at Mango Tree). Reviewed on 4 October 2026 against every field the app keeps today and against how people travel; what the review added is marked *new*, and the whole table is to be confirmed (§9):

| Role | From → to | How many from one record | Example |
|---|---|---|---|
| **at** | an intent, sum, moment, carried thing, note or document → a place; a person → where they live | at most one | dinner *at* Mango Tree; spent *at* the market; the charger left *at* the homestay; written *at* the fort (*new*); the booking *at* the homestay (*new*); Meera, *at* Bangalore (*new*) |
| **with** | an intent, sum or moment → a person; a journey → who travels with you; a carried thing → who has it | any; a carried thing at most one | dinner *with* Meera; met Lakshmi; owe Ravi 500; Goa *with* Meera and Ravi (*new*); the charger is *with* Ravi (*new*) |
| **about** | an intent, sum, moment or carried thing → a thing | any; a carried thing exactly one | buy sunscreen; a scarf bought; lost my sunglasses (*new*); the carried charger is *about* the charger |
| **for** | an intent, sum or document → an intent; a sum → a sum | at most one | book a table *for* dinner; the bill *for* dinner; the ticket *for* the train; the refund *for* the cancelled ticket (*new*) |
| **from** | a moment → the intent it came from; an intent → the moment it came from | at most one | met Meera *from* the dinner plan; follow up with Lakshmi *from* meeting her (*new*) |
| **in** | a sum or budget → a category; a thing → its group; a carried thing → a carried bag; a place → a larger place | at most one | taxi *in* travel; ₹5,000 for food (*new*); the charger *in* Electronics (*new*); the charger *in* the cabin bag; the temple *in* Hampi |
| **to** | a journey → a place | any | Hampi & Badami *to* Hampi and *to* Badami |
| **uses** | a journey → a library document (*new*) | any | Goa *uses* my passport |
| **whose** | a document → a person | at most one | Meera's passport |
| **mentions** | a note → anything | any | "the boulders glow at dusk" *mentions* Hampi |
| **shows** | a file → anything | any | a photo *shows* the temple, Meera, the dinner; a receipt *shows* its sum |

*At most one* serves the data and the reader alike. A place is in one larger place, so places form a tree, and "everything in Karnataka" is a walk down it. "Put the charger in the day bag" must take it out of the cabin bag, and the schema says so rather than a rule written for that line.

**Left out on purpose,** as not worth their weight now (each is a line in the vocabulary later, not a reshaping):
- **People's ties to each other** (Meera's husband).
- **A journey within a journey** (a side trip inside a long stay).
- **Splitting a bill in a group.** *With* on a sum is the other party (who paid you, whom you paid, whom you owe); sharing costs among friends is a group-expense app's work.
- **Order on links.** The order of a journey's places comes from its plans' days (§3, *Where*).

### Who can point at what

| From ↓ · to → | Place | Person | Thing | Group | Intent | Moment | Money | Category | Carried | Document | Anything |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **Journey** | to | with | | | | | | | | uses | |
| **Intent** | at | with | about | | for | from | | | | | |
| **Money** | at | with | about | | for | | for | in | | | |
| **Budget** | | | | | | | | in | | | |
| **Moment** | at | with | about | | from | | | | | | |
| **Carried** | at | with | about | | | | | | in (a bag) | | |
| **Thing** | | | | in | | | | | | | |
| **Document** | at | whose | | | for | | | | | | |
| **Place** | in | | | | | | | | | | |
| **Person** | at | | | | | | | | | | |
| **Note** | at | | | | | | | | | | mentions |
| **File** | | | | | | | | | | | shows |

A new cell later is a line in the vocabulary's rules, not a new store.

### The rules

1. **A link is never required,** except the two that are part of what a record is (above).
2. **Deleting a record deletes its links and what belongs to it, never what it links to,** in one transaction.
3. **One way to write each thing.** There are no free-text places, people or things inside records. When you type "dinner at Mango Tree", the + bar finds Mango Tree among your places (by spelling, sound and meaning, as it finds things today) or makes it, and links it.
4. **Links are made where words are read:** the + bar, the forms and the journal make them from what you write, and you can add, change or remove one by hand.
5. **A link carries nothing but its role.** Anything that needs more (an amount, a state) belongs on a record.
6. **A role's how many is kept by the write path:** a second link where only one is allowed replaces the first, in the same transaction, and says so where it matters ("the charger moves from the cabin bag to the day bag").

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
| **Clock time** | A time on a day by a place's clock: dinner at 8 in Kyoto stays 8 pm in Kyoto, wherever the phone is | the local date and time, and the time zone (IANA) |
| **Instant** | When something happened or was written | milliseconds since 1970 (UTC), and the phone's time zone then |
| **When** | An intent's time (§3): none, by a day, before leaving, at a clock time, on a day, over days | one of these; *before leaving* points at the journey's start |
| **Duration** | How long: a reminder's lead, a stay's nights | minutes or days |
| **Repeat** | A schedule or a quota (§3) | the rule's parts |
| **Amount** | A sum of money | a whole number of the currency's smallest unit (paise, cents; yen have none), and the currency (ISO 4217). Never a fraction, so sums add exactly |
| **Count** | How many | a whole number above zero |
| **Position** | A point on Earth: a place's, a geotag, a trail's point | latitude and longitude, and how far off it may be (metres) |
| **Text** | Words: a name, a note, the exact spot a thing was left | a string, trimmed and bounded |
| **State** | Where a record stands (below) | one of its kind's states |

**Currency belongs to each sum,** not to the journey: a stopover in Dubai on a journey paid in rupees keeps its dirhams as dirhams. A journey keeps a **home currency** it is totalled in by default. Totals are summed per currency; a total in one currency is worked out from rates, never stored, and says when it is a conversion. (ARCHITECTURE.md §8's one currency per journey and two-decimal amounts are today's app; this replaces them when built.)

### State

A record that moves through stages has a small, fixed set of states and the moves between them, declared in the schema; the codec refuses any other move, and each move is an action in `events`:

| Kind | States | Moves |
|---|---|---|
| **Carried** | need, ready, packed, with me, packed for home, home | one step on, or back (tapping again undoes) |
| **Intent** | not yet, done; for an intention, reached | done and back; a repeating intent is never done, its times are kept |
| **Money** | planned, done | paying (or receiving) makes it done; undo takes it back |

### Identity

"One way to write each thing" holds only if a mistake can be put right:

- **Other names** (§3, *Names*) let one record answer to several spellings, so a second record is rarely needed.
- **Merging** two records into one is an action of its own: every link and owned record of one moves to the other (where a role allows only one, the kept record's link stays), its names join the other's names, the duplicate is deleted and remembered, and it is undone as one step. Merging is what a quotient is: two records declared the same, and every arrow into either now arriving at one.
- **The reader learns from merges** as it learns from corrections: they are observations of which names mean the same record (*Ready for the reader's mathematics*).

### The mathematics of everyday use

The mathematics the app uses most is not the reader's. It belongs to the data layer, is decided now, and is ordinary, well-proven work, not research:

| Use | Mathematics | Where |
|---|---|---|
| **Time** | Intervals on a time line (Allen's interval relations: before, during, overlaps) for plans, stays and journeys; clock times with their zone; repeat rules counted out from the calendar standard's form | *Values*; §3, *The intent* |
| **Money** | Exact sums per currency, in whole smallest units (the sums of one currency form a group: they add, subtract and cancel exactly); conversion worked out, never stored | *Values* |
| **State** | Small finite state machines, checked by the codec | *State* |
| **Identity** | Merging as a quotient; finding a record by any of its names | *Identity* |
| **Several devices** | Combining checkpoints as a join (a merge that is commutative, associative and idempotent), using hybrid logical clocks | §6, §8 |
| **The web** | A typed graph, links indexed both ways: one- and two-step lookups | §6 |

The reader's mathematics, and which of it is pursued, is in OMEGA-2.md.

### Ready for the reader's mathematics

The experimental reader Ω is built much later, once the app is mature; the data is shaped now so that it can arrive without reshaping anything. What it needs from the data:

- **Observations, not only conclusions** (PARSER.md: *reuse observations, not conclusions*). Every reading the + bar makes is kept as an **observation** (corrections become one case of it):
  - the line as typed, when, and the engine and its version;
  - **the candidate readings with their scores** (the best few, not only the winner and the runner-up), and how sure the bar was (entropy, margin);
  - **for each name in the line, the records offered and the one picked**, or that a new one was made;
  - **the context:** the journey in view, the screen, and what the bar showed (the guess alone, an alternative, a question);
  - what you did with it: kept it, changed the kind, picked another reading or record, undid it.

  Calibration needs the score of the reading you finally kept, wherever it ranked; resolving names needs what was offered and what was chosen; both need the context. Learning, conformal calibration, Bayesian updating and every blind comparison between engines need exactly this record of what was read and what was meant; it cannot be rebuilt afterwards.
- **Where each record and link came from:** made by you, suggested by the reader, or brought in from another device. A link the reader suggests can be shown as a suggestion and confirmed with a tap.
- **A record of changes:** each change to a record or link (what, when, by whom: you, the reader, sync) appended. It serves the reader's learning (how you correct things), undo, merging, and any later study of how a journey unfolds over time. **Compaction is fixed from the start** (*default*): changes are kept whole for a year; older ones fold into each record's first and latest state, and a deleted record keeps only that it was deleted and when. Observations are kept whole; if they ever outgrow a set size, the oldest readings kept as guessed go first, and corrections and merges are never dropped.
- **The schema as data** (*The shape is a category*): kinds, roles, which kinds each role joins and how many, each kind's values and states, and the actions, versioned, in one module both the data layer and the reader import. A later change of schema is then a map between schemas (in categorical terms, a functor: Spivak's data migrations), not hand-written conversion.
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
| **`links`** | Every link | `[from, role, to]`: one link of a role between two records, never two | by target (`[to, role]`): what points here |
| **`events`** | Observations of the reader and changes to records and links, appended (§4, *Ready for the reader's mathematics*) | `id` (time-ordered) | by subject (`[subject]`); by type |
| **`settings`** | The few settings that travel with you (theme, sky look, moon names, default currency, the shortcut, the reader, grouping, learning) | `key` | none |

- **Ids** are UUID version 7: unique on any device, sortable by when they were made. A record that must be unique by meaning gets an id made from it, so a duplicate cannot be written.
- **Every record** carries `id`, `kind`, its `owner` when it belongs to something, `createdAt`, `updatedAt`, and its kind's fields. Each kind has a versioned schema and a codec that checks it on every read and write (Study Director's lesson).
- **A journey opens in one read:** its records by owner, then the links touching them, then the library records they point at. The read model and everything shown are worked out from that, as today.
- **Deleting** a record deletes what belongs to it and every link touching any of them, in one transaction.
- **Search** (the + bar's index) and the read models stay in memory, rebuilt from the stores.
- **Corrections** are observations in `events`, not records of their own.
- **Every record and link** carries when it last changed and who made it (you, the reader, another device), and a deletion is remembered (which record or link, when) for combining checkpoints from several devices later (§8).
- **When it last changed** is a **hybrid logical clock**: the time, a counter for changes in the same millisecond, and the device. Two devices' stamps can always be ordered, even when their clocks disagree.
- **Combining checkpoints** is then exact: for each record the latest stamp wins; links, which carry nothing but their role, are a set, each added or removed by its latest stamp. Combining in any order, or the same checkpoint twice, gives the same result (a join: commutative, associative, idempotent). This costs a few fields now and saves a rebuild later.

## 7. Every place data lives

One registry, checked by a test (Study Director's lesson), naming every surface and its authority:

| Surface | Authority | Holds |
|---|---|---|
| IndexedDB `ayana`: `records`, `links`, `settings`, `events` | **Your data** | Everything you write, the settings that travel, and what the reader observed and what changed |
| IndexedDB `ayana-checkpoints` | **Recovery** | Up to 12 whole copies of the records, at idle moments. File bytes are not copied: they never change once saved, and a checkpoint names the ones it needs, so the sweep keeps any byte a checkpoint names |
| localStorage | **This phone only** | Tips seen, location asked and on, when this phone last saved a backup, and a copy of the theme for the first paint (a mirror of `settings`) |
| sessionStorage | **This tab only** | Where the next screen opens |
| Memory | **Worked out** | Read models, the sky, search, the hero's pictures |
| Files with the app | **The same for everyone** | `app.js`, word meanings, fonts; later the world file (land facts and the atlas), shipped and loaded the same way as the word meanings (`meaning.js`) |
| OPFS `files/` | **Your data, as bytes** | Photos, scans and PDFs, one file per record, named by its id |
| OPFS `thumbnails/` | **Worked out** | Small pictures of photos and first pages, rebuilt from `files/` when missing |
| Backup file | **A copy you keep** | `records`, `links`, `settings`, `events`; how it carries file bytes is open (§9) |

## 8. What it leaves room for

- **Several devices** (decided, §10), as Study Director does it: each device saves checkpoints of the whole data set, and another device brings one in and combines it with its own. For that, from the start: ids made on any device never collide; every record and link knows when it last changed, by a hybrid logical clock; a deletion is remembered (which record, when) so combining knows *deleted there* from *never seen here*; and combining is a join, so order and repetition do not matter (§6). Fewer checkpoints than Study Director's fifteen may do; how many is decided when sync is built.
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
- **The atlas** (PLACES.md §2–4, the world file) is static, the same for everyone: it ships with the app's files and is loaded as the word meanings are (*default*, §7), never in your data; OPFS is kept for your own bytes. A **place** of yours can hold the id of its atlas entry.
- **The trail** (PLACES.md §7) is the journey's day records of points; **geotags** (PLACES.md §8) are positions kept on notes, sums and moments, named from the atlas; the **map** draws a journey from its trail, else places it by its *to* places (§3, *Where*).
- **Names:** *places* are the places you know (records); *the atlas* is the world's list. HERO.md and PLACES.md describe today's stores (`tripWhereabouts`, `places`) and are updated when this design is built.

## 9. Open questions

1. **The roles and the table (§4), reviewed:** confirm the additions marked *new* (who travels with you, a journey *uses* a library document, where a person lives, who has a carried thing, a moment *about* a thing, where a note was written, a booking *at* a place, a follow-up *from* a meeting, a refund *for* a sum, groups and budgets *in*), each role's *how many*, and what is left out on purpose. The review also added two kinds, **Budget** and **Group** (§3).
2. **Where an intent or a sum with no journey is shown** (§3, *Outside a journey*): on Home, on a page of its own, or both.
3. **OPFS when Ayana is opened from `index.html`** with no server: browsers may refuse OPFS there. Untested. The first step of the data layer tests it in Chromium and Safari; if it is refused, file bytes are kept as Blobs in IndexedDB behind the same boundary, and nothing else changes.
4. **Backups with files:** today's backup is one JSON file, and photos would make it very large. It probably becomes a bundle (the JSON and the files), or the files are left out and saved separately.
5. **Photos whole or resized:** a phone photo is 3–5 MB. Keep a resized copy by default (about 2,048 px on the long side), the original, or let you choose.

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
- **Ids** are UUID version 7 (*default*).
- **A fourth store, `events`:** the reader's observations and the changes to records and links, appended (§4, §6).
- **SQLite on OPFS** is a much later question, after the IndexedDB shape has matured.

Agreed later on 4 October 2026, from asking what the app needs of its data (§1, *What the app asks of its data*):

- **The shape is reasoned from the app's use;** the mathematics of everyday use is part of the data layer, and the reader's mathematics is graded by its value to that use (§4; OMEGA-2.md).
- **An intent or a sum can belong to no journey** (§3, *Outside a journey*).
- **A schema with attributes:** links, values and actions are three different things, declared in one schema module with every value type, state and role (§4).
- **Each role says how many** links of it one record may have; the write path keeps it (§4; the numbers are part of §9).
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
- **The world file ships with the app's files,** loaded as the word meanings are; OPFS holds only your own bytes (*default*, §7, §8).
- **When this phone last saved a backup** lives in localStorage, named in the registry (§7).

## 11. Order of work

1. **Agree what exists and how it connects** (§3, §4, §9).
2. **Agree the shape** (§4, §6, §7): stores, ids, the schema module (kinds, roles and how many, values, states, actions), codecs, clocks, the surface registry.
3. **Build the data layer anew** behind the same services, with nothing to migrate: the schema module first, then the value types and their mathematics (time, repeat rules, money, states), then the stores, the one write path, merging and combining; files in OPFS (testing first whether OPFS works when Ayana is opened from `index.html`, §9).
4. **Move each part onto it:** things and groups, plans, money and budgets, people and places, moments, the journal, rhythm, documents, the inbox, the sky and its trail; the + bar making links as it reads, and keeping observations.
5. **Show the web:** a place's page, a person's page, what a note mentions.

Then PLACES.md's world file (the hero's stage 6), on the new shape.

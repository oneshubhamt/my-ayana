# Ayana — Data log

Brief notes on how Ayana's data layer works and why: the mathematics behind it, the decisions and the alternatives turned down, the details the code alone won't explain, and what each phase of the data programme changed. The design is in [DATA.md](DATA.md); this page is its reasoning, kept short. Each phase adds a few lines, never a diary.

## The mathematics, in brief

**The schema is a category with attributes.** Kinds are objects, roles are arrows, values are attributes into a few value types; the data is an instance of that schema (Spivak's categorical databases and ologs; an *attributed C-set*). *Why:* it is the smallest structure that holds what the app does (short questions over a few thousand records, a journey in one read, many-to-many relations) and it is the same structure the reader composes meanings in, so one schema serves both. *Gives:* a later change of schema is a map between schemas (a functor), not hand-written conversion.

**A role allowed once is a function; a role allowed many times is a relation.** *At most one* (a sum *in* one category) is a partial function from records to records; *any* (a dinner *with* several people) is a relation. They are stored differently: a function as one slot keyed `[from, role]`, a relation as a set of rows keyed `[from, role, to]`. *Why:* a set union cannot keep a function a function (two devices could each fill the slot), but a slot with "latest wins" can.

**Belongs-to is a forest.** Every record has at most one owner, and ownership never loops, so the owners form a forest; deleting a node deletes its subtree (asking first). Links are separate and never cascade. *Why:* deletion then has one meaning, and a journey's records are one subtree, read together.

**Merging is a quotient.** Merging Ravi into Ravi is declaring two nodes the same: every arrow into either now arrives at one. The merged-away record is remembered with the id it went into, so arrows made elsewhere follow it.

**Combining devices is a join, then a fixed repair.** Each record, setting and slot is a register (the latest stamp wins); each many-role link is an element of a set (added or removed by its latest stamp). These merge as a join-semilattice: commutative, associative, idempotent. Some rules the join alone can break (a link to a deleted record; an owner deleted elsewhere; a loop made by two *in* links), so a repair follows: drop the dangling link, move the orphan to the inbox, break the loop at the older link, follow merges. The repair reads only the joined state, so combining stays order-free and idempotent. A real conflict (both devices changed what the same record says) is kept as two versions for a quiet choice. *Stamps* are hybrid logical clocks (physical time, a counter, the device), which order events across devices even when their clocks disagree (Kulkarni and others, 2014).

**Sums form a group per currency.** Amounts are whole numbers of a currency's smallest unit, so adding is exact; the sums of one currency form a group (they add, subtract, cancel). Several currencies form a direct sum, one coordinate per currency: totals are per currency. Conversion needs a rate, and a rate is data you give, never something worked out.

**Time: kept as meant, computed in UTC.** A clock time keeps its local time and zone (what you meant: dinner at 8 in Kyoto); all arithmetic (order, overlap, length) is on the UTC instant it stands for. The model is Temporal's: plain date, zoned date-time, instant, duration, with its rule for times skipped or repeated at daylight-saving changes. Intervals relate as in Allen's interval algebra (before, meets, overlaps, during…).

**A repeat rule generates a set of dates.** A schedule is a subset of RFC 5545's `RRULE`: a function from a rule and a window to the dates something is due, with its except dates removed and also-on dates added. A quota is a count over a span. What is due, kept and missed are worked out from the rule and the moments; nothing about them is stored.

**Intent and moment are duals.** An intent is what you mean to do; a moment is what happened; *from* joins a moment to the intent it fulfilled. A ticked plan gives a meeting, a kept habit gives a moment, a follow-up comes from a meeting. One relation covers what the old design needed a separate *kept* kind for.

**Identity by meaning.** A record unique by what it is (a trail's day, a setting, one date of a repeating intent) gets a name-based UUID (version 5) made from that meaning; every other record a UUID version 7 (random, ordered by time). Two devices making "the same" record then make the same id, and the join meets it once.

**Lenses: a line and its record, both ways.** A reading maps a line to a record and its links; editing the record should rewrite what the line meant, and a correction should update both. Lenses (get and put, with their laws) are the account of that; they need to know which words gave which value, so observations keep those spans.

**The trail is a set of points.** Points are facts (a time and a position), never edited, so two devices' trails combine by union. They are kept in one record per journey per day, packed (about 16 bytes a point), the day being the points' UTC date; the latest position and the stays are worked out.

## Decisions, and what was turned down

| Decision | Turned down, and why |
|---|---|
| A typed graph in IndexedDB, four stores | A graph database engine: Neo4j cannot run in a phone's browser; Kùzu and LadybugDB (MIT) weigh 14.7 MB of WebAssembly and keep files in memory until told to save. SQLite on OPFS: about 1 MB and a worker hop, worth it only if full SQL or full-text search is ever needed |
| One `records` store for every kind | A store per kind: tidier indexes, but a journey would need many reads and a link could not point at any record simply |
| A role allowed once keyed by slot | One key for all links: simpler, but combining devices could leave two targets where one is allowed |
| Join and repair, a quiet *two versions* for real conflicts | Asking at every conflict (tiresome); last-writer-wins alone (loses a version silently) |
| Sync as a checkpoint handoff, one device active | Continuous sync with several devices writing: machinery Ayana does not need, conflicts far more often |
| Web Locks around each write action | One tab owning the database and others read-only: a regression for anyone with two tabs open |
| Kept times as moments *from* their intent | A *kept* kind of its own: one more kind, and a kept time could not have a place, people or words |
| Budget its own small kind | Folded into money: every total and "still to pay" would have to step around it |
| Rates as data you give | Rates "worked out": impossible offline with no service to ask |
| Time kept as meant, computed in UTC | Everything in UTC: loses what you meant ("8 pm in Kyoto"); everything local: arithmetic across zones breaks |
| Files only when Ayana is served (`localhost` or its site) | IndexedDB Blobs as a fallback when opened as a file: the owner prefers OPFS, files are new (no regression), and Study Director does the same |
| The atlas in OPFS, read from the app's files when opened as a file | Only from the app's files: loads whole into memory each time; only OPFS: the hero's land would regress when opened as a file |
| Trail in day records | A record per point: about ten times the size |

## Implementation notes

*(Filled in as each phase is built: the key layouts, the write path's order of checks, how the trail's day records join, and each piece copied from Study Director with what was changed.)*

## Phases

### Phase 0 — design amendments (4 October 2026)

- DATA.md checked from first principles and against Ω and OMEGA-2.md; refinements R1–R11 agreed: slots for *at most one*; join and repair, *two versions*; checkpoint handoff, one device active; Web Locks; rates as data; time kept as meant, computed in UTC; facets combine (repeating plans, except and also-on, missed worked out); kept times as moments; inbox sorting keeps ids; name-based ids; long notes' sessions joined; observations keep spans; the reader's sorts generated from the schema.
- Folded in from LATER.md: reminders on intents, planned sums and documents, with snoozing; plans from a time to a time across zones; cancelled intents; *on arriving at* a place; a carried thing *for* a plan; lists of phones and emails; a *lost* carried thing; budget scopes confirmed.
- The order of work set at thirteen phases (DATA.md §11). Backups kept working through the rebuild rather than switched off.
- LATER.md consolidated: grouped by area, each item saying only what is left, duplicates merged, what moved into the data programme pointed to.
- Study Director's code may be copied freely (the owner has full permission); read for preferences, files and photo sizes; OPFS checked in Chromium (refused when opened as a file, working on `localhost`).

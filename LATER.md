# Later

Ideas to come back to, kept here so they aren't lost. None of this has been audited or designed yet; each item starts with a look at what Ayana already does.

## Reminders and to-dos

- Look at reminders as a whole: how a plan's reminder is set, when and where it shows, whether it reaches you when the app is closed, and how to-dos with a due time remind you (today they don't carry a reminder of their own).
- Decide whether reminders should be a module of their own (a reminder on anything: a plan, a to-do, money to pay, a document's expiry) or stay a detail of plans.
- Snoozing, repeating reminders, and a reminder for a time with no plan ("remind me at 6 to call home").

## Days as a calendar

- Make Days work like a calendar people already know (Google Calendar is the reference): day, several-day and month views; moving a plan by dragging it to another time or day; resizing a plan to change how long it lasts; plans that repeat.
- **The Days card at the top of a journey** (its ribbon of days, `daysCard`) is where the calendar begins: a glance at today's and the next days' plans and to-dos, a tap on a day opening that day as a calendar (its hours, what is planned and due), and from there the week and the month. It stays a glance first: the calendar opens from it, it doesn't replace it.
- Plans with an end time, not only a start, and how overlapping plans sit side by side.
- A **+** inside Days (and on a day) to add a plan, a to-do, a reminder or money to pay at that day and time, alongside the + bar. Work out what each of those asks for and keep it to one step where possible.
- Seeing other journeys' plans, or the days before and after a journey, when they matter.
- Whatever else a calendar does that a traveller would miss: invitations and people in plans, places with directions, time zones when a plan crosses one.

## Links between records

- **Plans, to-dos, people, places, things, money and the journal refer to each other**, and showing those links where each is kept may help, or may only add clutter: first find out which links people would actually follow, then build only those.
- **What is linked today**: a plan keeps its people, its documents, the spending on it and its place; a meeting remembers the plan it came from; money to pay knows the spending it became; the + bar already finds the records a line names besides its subject (`links` on a reading: "call Sujan once I reach Hyderabad" links Sujan).
- **What isn't**: a plan and its to-dos ("book the cab" for "airport 6am"), a plan and the things it needs (the trek and its boots), a to-do and the person it concerns ("call Ravi"), a journal line and the people, places, plans, goals and habits it mentions, a thing and what it cost.
- **How links should be made**: mostly by the reader, from what a line names (no forms to fill), with a way to add or remove one by hand. A link is shown on both records, and opens the other.
- **How they should be shown**: quietly, on a record's details (a plan's people and things, a person's plans and to-dos, a thing's plan and price); never a graph to manage.

## The + bar's surface

- The kind chips have grown from seven to nine and the row now scrolls. Find a calmer way to offer every kind without a longer row.
- Much of what the bar can do (questions, jumps, new kinds, acting on what's kept) is invisible unless you read the guide, so many people will never find it. Find a quiet way for the bar to show what it can do, where and when it's useful.

## The + bar's reader

- **The journey's phase as a prior.** Small, visible cost shifts by where a journey stands: things to pack are likelier before leaving, spending and plans while away, the journal once home.
- **Runs of things without commas, and dictated lists**, are the weakest part of reading things: on blind dumps the + bar finds 65% of the things (with commas 89%, dictated 72%, without commas 43%). The likeliest gains: learn the cut's few costs from the corrections people make (moving or renaming a piece), as the reader's cost table is learned; and read more of dictation's openings by their grammar.
- **History as evidence: a line that names something you already keep.** After the parser programme. A line often names one of your records, and a match settles much of what the line means and where it goes, more surely than reading its words alone. Today records count only narrowly: an act finds its records ("packed charger"), a line links the records it names, a thing on your list makes reading a thing a little likelier, and your things guide grouping and the cutting of runs. The fuller design:
  - **A match as evidence of the kind and the action, for every kind**: things, people, plans, to-dos, goals, habits, places, documents, money to pay. "Dinner with Ravi" when that plan exists is likely that plan (to move, tick, or add to), "yoga" with a Yoga habit is a check-in, "call the bank" with that to-do open is probably it (done, or a duplicate), "Ravi" is the Ravi you know.
  - **The same name may not be the same one.** You may want another of it ("socks" when socks are packed: one more?), a variant ("blue socks", "Ravi's charger", "charger 2"), or something new that merely sounds alike. So a match weighs on the reading and never decides it: the choices are *that one* (act on it), *another of it* (a quantity, or a copy), or *something new*, ranked like the kinds and offered with an "or" when they are near, as entropy already decides. What sways the choice: how exact the match is, what the line adds or leaves out, the kind (a person named again is nearly always the same person; a thing named again may be one more), whether the record is open or done, and the journey's phase.
  - **Across journeys**: the things you packed, the people you met and the places you went on earlier journeys are evidence too, more weakly than this journey's.
  - **Measured first**: grow `qa/reference/records.json` with lines that name records of every kind, including those that mean another or something new, and hold the reader to them before building.
  - **Learnt from corrections**: choosing *another* or *new* over *that one* is a correction like any other (phase 8).
  - **Acts read by the model, with it.** Acts (*packed charger*, *moved dinner to 9*, *skip yoga today*, *sorted the deposit*) are still read by their verbs, before the model, and only kept as acts when they name a record. Whether a line acts on something is the same question as whether it names something you keep, so acts belong in the model once a match is evidence: an act frame weighing the verb and the record together, offered with an "or" like any kind.
- **Learning more from your corrections, measured on real ones.** Today a corrected line is remembered by its shape, and nothing more is learned: nudging the cost table toward corrections, or leaning a close call toward the kind chosen more often, needed as many corrections or more on simulated people (PARSER.md, phase 8). The corrections are kept with what the bar guessed; once there are enough real ones (a few months of use), measure those ideas again on them, by the same rule: kept only if they need fewer corrections and change no other line for the worse.
- **The first reader's keystroke, measured in the real app.** The real-app keystroke test (`qa/perf/budgets.mjs`, 8.4 ms median and 19.8 ms at the 95th percentile on a slowed CPU, almost all of it the hint and its grouping, not the reading) has only been run with the lattice. Run it with the first reader too, for a fair comparison, then tighten the budgets to what is measured with a margin.
- **If the app ever grows slow, then and only then.** Today a keystroke is read in 0.4 ms at the median and 4.3 ms at the 95th percentile with 10,000 records (about 30 months of heavy use), inside a phone's frame, and a test holds it there (`qa/perf/reader.mjs`). Should a budget ever fail as the app grows, the options, roughly in order of cost: build the records index in idle time (`requestIdleCallback`) rather than when the bar opens; read in a web worker, so the page never waits on the reader; keep the index across sessions; and, much later if ever, the reader rewritten in Rust and compiled to WebAssembly. None of this is to be considered until a measurement asks for it.

- **Tune the + bar's speed and responsiveness, at the end.** Once the reader's work is done, a pass to tune and refine how quickly and smoothly the + bar reads and draws its hint as you type: the keystroke in the real app, on the slowed CPU, held with a margin under its budget (it measures 9–12 ms against 10 ms at the median on a busy machine, with or without the hero), and the reader itself under its budgets as the records grow. The hero's own speed pass is planned in HERO.md (§18, stage 7). Measured on 4 October, alternating runs on one machine: the reader alone (no browser) has slowed since its budgets were set in phase 7 (`d96d6af`): 1,000 records, median 0.46 → 0.59 ms and 95th percentile 2.05 → 2.3 ms (budget 2), so the code, not only the machine; the keystroke in the real app has got faster since then (about 14.8 → 10.4 ms median on that machine), but still sits around its 10 ms budget; and the same phase-7 commit that measured 8.4 ms there when written measures about 14.8 ms on that machine, so timed budgets also depend on the machine they run on.
- **Habits and intentions, read better.** Rhythm is the weakest kind left (78% of its lines right). What it misses: a habit with no cadence said (*take medicine*), an intention said in the negative or for a stretch (*no sugar this week*, *no one drives after drinks*), and a habit kept said in the past before the habit exists (*did 10k steps today*, *today also I wrote diary*). Much of it waits on repeat schedules (below).
- **Slips, what is left.** Slips in the words that say what to do are read (PARSER.md, *Spelling*). Left, each measured or reasoned out and not built: a missing letter or wrong vowel in a short word before the word meanings load (nothing can tell it from a word not known); a slip that makes another real word (*moe* for *move*, *pad* for *paid*), which the rule that a typed word is meant leaves alone; slips in words that judge (*beautifull*, *tiiring*), where proposing the commonest words earned nothing. A better account of how likely each slip is (letters near on the keyboard, sounds alike in Indian English) could be learned from real corrections.
- **Repeat schedules of every kind.** Habits and plans can repeat at many periodicities: every day, every alternate day, twice or thrice a week, on given weekdays ("Mondays and Thursdays"), every two weeks, monthly, on a date each month, a number of times in a span ("3 times a week"), for a stretch ("daily for 21 days"), or with exceptions ("except Sundays"). Reading them, storing them and showing what is due belong together, as one piece of work.
- **Lines in Hindi written in Latin letters (Hinglish)**, alone or mixed with English: "kal subah 6 baje nikalna hai", "Ravi ko call karna". How, and how far, the reader should understand them is still open: grammar words of Hindi as a second closed class, times and days in Hindi, the word meanings for Hindi words. To be thought through before anything is built.

## What the + bar's test lines show the app can't do yet

From the lines in `qa/reference/labelled.json` (their `gaps`). The reader can only read what the app can keep:

- **People's contact details, the rest.** A person's phone, email, other contact and social link are kept (People), and the + bar now reads a phone number or an email beside a name into them ("Chandravati 8376995692", "Sunil sunil@email.com"). Left: more than one number for someone, asking before replacing a number already kept, and a link or handle said in the bar.
- **Habit cadences** beyond daily and weekly: every alternate day, twice a week, weekends.
- **A habit missed**: "I couldn't go on my run today" marks the day missed, not only done.
- **Budgets with a scope**: for a day ("total budget for today 10,000"), for one kind of spending ("spend 4000 on travel"), a limit ("can't spend more than 80k today"), and changing the budget by a share ("increase it by 50%").
- **Plans said in the negative**: "I won't be able to visit the museum on the 14th" cancels or offers to cancel; "deferring the meeting with Ankit" puts it off.
- **To-dos due on arrival** somewhere, not at a time: "call Sujan once I reach Hyderabad".
- **Things lost and found**: "lost keys", "found keys".
- **Links between records**, shown where they are kept (see *Links between records* above).
- **Lines in Hindi written in Latin letters** ("kal subah 6 baje nikalna hai").


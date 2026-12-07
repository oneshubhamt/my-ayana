/**
 * The red line of DATA.md, as a test: every store, field, surface and feature kept today
 * (DATA.md §12) is proved by at least one test that goes through the services or the real
 * app, never the storage, so the proof survives the data layer's rebuild.
 *
 * The checklist below mirrors §12 row for row; a test keeps the two in step, another that
 * every test it names exists, and the tests at the end cover the details no other test
 * touched.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";

import { freshApp } from "./support/app.mjs";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const ref = (file, title) => ({ file, title });
const S = "qa/services.test.mjs", J = "qa/journey.test.mjs", D = "qa/data.test.mjs", W = "qa/whereabouts.test.mjs";
const G = "qa/grouping.test.mjs", C = "qa/capture.test.mjs", R = "qa/regression.test.mjs";
const BD = "qa/browser/data.mjs", BJ = "qa/browser/journey.mjs", BT = "qa/browser/things.mjs", BH = "qa/browser/hero.mjs";
const BV = "qa/browser/devices.mjs", BL = "qa/browser/location.mjs";

/** DATA.md §12, *Records*: each store kept today, and the tests that prove its fields. */
const RECORDS = {
  "`trips`": [ref(S, "a new journey, from anywhere, with its days and its essentials"), ref(J, "the phase follows the journey's calendar, with the last day as the return"), ref(R, "a long stay is a kind of journey, and a journey's name, days and time zone can change")],
  "`tripMoneySettings`": [ref(S, "changing the home currency keeps each recorded sum in its own currency"), ref(J, "money: spent, budget, still to pay, and where it went")],
  "`categoryBudgets`": [ref(J, "what is left of the budget, overall and by category, including uncategorised spending"), ref(BJ, "the money sheet lists what is owed, and takes spending and budgets in one line each")],
  "`tripWhereabouts`": [ref(W, "the phone's readings are kept when the journey moves or time passes, and say when the sky should be drawn again"), ref(W, "a landscape is chosen and given back; with no position, Automatic leaves nothing"), ref(W, "forgetting where journeys have been forgets every position and keeps the landscapes chosen")],
  "`items`": [ref(S, "the starter set is added once, with essentials marked"), ref(S, "essentials land on a new journey in one step, at their usual quantity, and never twice"), ref(BT, "an unsure group shows a faint ?, Check guesses lets you change it, and the unsorted can be sorted")],
  "`tripItems`": [ref(S, "a tap moves a thing one meaningful step for the moment, and a second tap undoes it"), ref(S, "still to get: written or set by hand, and cleared once packed"), ref(S, "editing one detail of a thing never drops another; an emptied one is removed"), ref(S, "copying an earlier journey brings its things fresh, but not what was bought there"), ref(J, "keeps the written order, lists maybes without counting them, and drops things that no longer exist")],
  "`workItems` (before leaving)": [ref(J, "a to-do counts before leaving only once it is due by then"), ref(BJ, "with no journey in view a note waits in the inbox, and moves where it belongs")],
  "`workItems` (task)": [ref(R, "a to-do keeps its importance, its due time and its note")],
  "`workItems` (goal)": [ref(S, "an intention remembers when it was reached, and forgets it when opened again")],
  "`habits`": [ref(R, "a habit can be daily, weekly or kept whenever"), ref(J, "a weekly habit kept once is kept for exactly the days of that week")],
  "`habitCheckIns`": [ref(D, "a habit kept twice on one day is one check-in, and unkeeping it removes it"), ref(S, "a habit kept is checked in for its day, not added again")],
  "`itineraryEvents`": [ref(S, "a plan for the whole day sits at local midnight with no reminder, and gets its time back"), ref(S, "a plan over several days keeps its last day, which can't come before its first"), ref(BJ, "a plan opens with its reminder and its own time zone"), ref(R, "a plan keeps its documents and the spending on it, its place and its notes")],
  "`encounters`": [ref(S, "ticking a plan meets everyone in it, at its place, once"), ref(S, "unticking takes those meetings back, unless you've written into one"), ref(R, "a meeting keeps where, what it was about, its notes and its follow-up")],
  "`placeVisits`": [ref(S, "a place visited, a budget, and a plan's reminder"), ref(R, "a place visit keeps why and its notes")],
  "`places`": [ref(S, "a place stays in the library after its last visit is removed")],
  "`people`": [ref(S, "people are found by name whatever the case, and anyone new is added once"), ref(R, "a person keeps every way to reach them, and a note")],
  "`expenses`": [ref(J, "money adds up: by category, overall, today, and against the budget"), ref(R, "a sum keeps where it was spent, how it was paid, and its note")],
  "`payables`": [ref(S, "paying something owed records the spending once, in its category"), ref(S, "editing something owed keeps what, how much and when; emptied details are removed")],
  "`expenseCategories`": [ref(S, "category names remain unique; removing a category unlinks money without deleting it")],
  "`documents`": [ref(S, "a passport outlives journeys; a ticket belongs to the one in view"), ref(R, "a document keeps its kind, number, link and notes, in the library or its journey")],
  "`journalEntries`": [ref(BJ, "the fuller pages: a journal entry, an intention, a habit across the journey's days, someone met"), ref(R, "a journal entry keeps its type and its day, and can be pinned to today or kept important until a day")],
  "`inboxItems`": [ref(S, "with no journey, a line waits in the inbox, and can be moved to one later"), ref(S, "a move that can't be made changes nothing")],
  "`corrections`": [ref(S, "a correction is kept only with consent, keeps the original words, and is forgotten permanently"), ref(S, "only the most recent are kept")],
  "`appMeta`": [ref(D, "suggests a file backup until one is made, then again after two weeks of changes"), ref(R, "the default currency seeds new journeys")],
};

/** DATA.md §12, *Around the records*. */
const AROUND = {
  "Settings in localStorage: theme, sky look, moon names, the shortcut, the reader, grouping, learning from corrections": [ref(BD, "Settings explains the safety net and keeps a snapshot; the theme can be chosen"), ref(BD, "Settings chooses the engine that reads the + bar, and the bar reads with it"), ref(BH, "Settings switches between the living sky and the simpler one"), ref(BV, "chosen in Settings, it opens that part of the journey; a ring shows only once something is done"), ref(BT, "switched off in Settings, new things wait in Miscellaneous; a heading still files them"), ref(BD, "learning from your corrections: a line kept as another kind is remembered, shown in Settings, and forgotten permanently")],
  "Location asked and on; tips and hints seen": [ref(BL, "Ayana asks first, with its own card; Not now never uses up the browser's question"), ref(BL, "Use my location off: nothing is read, and the sky says Location is off"), ref(BH, "each journal entry is a star that opens it; the hint steps aside after the first tap, for good")],
  "`sessionStorage`: where the next screen opens": [ref(BJ, "home shows the journey's parts as tiles, each opening the journey at that part")],
  "Safety snapshots (`ayana-checkpoints`, up to 12, at idle moments)": [ref(D, "takes a snapshot only when there is something new to keep"), ref(D, "changes within an hour refresh the newest snapshot; later ones add another, up to a limit"), ref(D, "restoring a snapshot brings the data back, and first saves the present so it can be undone"), ref(BD, "a snapshot in Settings takes the data back to that moment, and keeps today's as a snapshot too")],
  "Backup file: save and restore, with the theme and default currency": [ref(D, "a backup restores every record exactly, into a fresh app"), ref(D, "a damaged or foreign file is refused, and nothing is touched"), ref(BD, "a backup file restores exactly what it saved, and nothing added since")],
  "The database kept for good (`navigator.storage.persist`)": [ref(BD, "Ayana asks the browser to keep its data for good, and Settings says whether it will")],
  "Tabs told of each other's writes (`BroadcastChannel` \"ayana.database\")": [ref(BD, "a second tab sees what the first one saves, without a reload")],
  "Writes all or nothing; reads remembered until a write touches them": [ref(D, "takes everything that belongs to it, and nothing that outlives it"), ref(D, "a write is seen by the very next read, and remembered records can't be changed in place")],
  "Opened directly from `index.html`, offline, no server": [ref(BD, "everything is still there after a reload")],
};

/** DATA.md §12, *What the app does with them*. */
const FEATURES = {
  "Home": [ref(J, "home focuses on the journey you're on, else one still coming home, else the next"), ref(S, "home focuses on one journey; every other is on the shelf once, those under way first"), ref(BJ, "home shows the journey's parts as tiles, each opening the journey at that part")],
  "A journey": [ref(BJ, "the index names each part and takes you to it; each card takes a line"), ref(BJ, "away, the parts keep their fixed order and the bag opens this journey's things; another journey under way leads the shelf")],
  "Things": [ref(J, "in every moment, a tap moves a thing across the split and the next tap undoes it (all 24 cases)"), ref(BT, "a tap packs a thing and the progress follows; two quick taps cancel out"), ref(BT, "a thing held and carried joins another group, and the move can be undone"), ref(BT, "the page shows the whole list as text; an edit says what will change, then saves it"), ref(BT, "the sweep asks one thing at a time and can undo; setting off takes packed things with you"), ref(BT, "an unsure group shows a faint ?, Check guesses lets you change it, and the unsorted can be sorted"), ref(BT, "holding a thing opens its details without ticking it, and where it is shows"), ref(BJ, "on the last day, what is still open; once paid, clear to leave"), ref(BJ, "a new journey can start as a copy of an earlier one"), ref(S, "renaming a group can merge it into another"), ref(G, "neighbours agree: what nothing places takes the group of the things around it")],
  "Plans and people": [ref(J, "groups by the journey's local day, puts what's overdue first, and finds what's next"), ref(J, "a reminder shows from its moment until the plan starts"), ref(J, "expected: people in open plans not yet met, each once, at their soonest plan"), ref(BJ, "who you're expecting is listed until met; ticking a plan meets them, unticking takes it back"), ref(BJ, "a stay shows on each of its days; a plan without a time is all day")],
  "Journal and rhythm": [ref(J, "rhythm and company: a dot for each day so far; each person once, with how you met"), ref(BJ, "the fuller pages: a journal entry, an intention, a habit across the journey's days, someone met")],
  "The + bar": [ref(BJ, "it says what it understood before saving, and one tap changes that"), ref(BJ, "acting on something kept: before → after, Enter, and Undo"), ref(BJ, "when several of yours match, each is offered and nothing happens until one is picked"), ref(BJ, "a question is answered in the bar, and Enter goes where the answer lives, saving nothing"), ref(S, "with no journey, a line waits in the inbox, and can be moved to one later"), ref(BD, "learning from your corrections: a line kept as another kind is remembered, shown in Settings, and forgotten permanently")],
  "Files": [ref("qa/files.test.mjs", "file-complete archive restores identities, bytes, links, history and audio into an empty browser"), ref("qa/browser/files.mjs", "a journey attachment becomes a file-only note, keeps its shows link and opens from the journal")],
  "The shortcut": [ref(BV, "chosen in Settings, it opens that part of the journey; a ring shows only once something is done"), ref(BV, "held, it raises its choices; slide onto one and let go to switch, without opening it")],
  "The hero": [ref(W, "the sky is drawn from the position: Hampi's sunrise, not Kolkata's"), ref(W, "with no position, nothing is known and the sky falls back to the time zone's city"), ref(BH, "each journal entry is a star that opens it; the hint steps aside after the first tap, for good"), ref(BH, "it is shorter than it was, and shares the living sky's touch: its sun's card, its description, its fold")],
};

const CHECKLIST = { "Records": RECORDS, "Around the records": AROUND, "What the app does with them": FEATURES };

/** The rows of DATA.md §12, read from the page itself. */
function rowsOfSection12() {
  const page = fs.readFileSync(path.join(root, "DATA.md"), "utf8");
  const section = page.slice(page.indexOf("## 12."));
  const part = (heading) => {
    const start = section.indexOf(`### ${heading}`);
    const rest = section.slice(start + heading.length + 4);
    const end = rest.indexOf("\n### ");
    return end < 0 ? rest : rest.slice(0, end);
  };
  const firstColumn = (text) => text.split("\n")
    .filter((line) => line.startsWith("| ") && !/^\|[-| ]+\|$/.test(line))
    .slice(1)
    .map((line) => line.slice(2, line.indexOf(" | ")));
  const features = part("What the app does with them").split("\n")
    .filter((line) => line.startsWith("- **"))
    .map((line) => line.slice(4, line.indexOf("**", 4)).replace(/[:,]$/, ""));
  return {
    "Records": firstColumn(part("Records")),
    "Around the records": firstColumn(part("Around the records")),
    "What the app does with them": features,
  };
}

describe("the red line: everything kept today is proved by a test (DATA.md §12)", () => {
  test("this checklist and DATA.md §12 list the same rows, in the same order", () => {
    const rows = rowsOfSection12();
    for (const [part, entries] of Object.entries(CHECKLIST)) assert.deepEqual(Object.keys(entries), rows[part], part);
  });

  test("every row is proved by at least one test, and every test named exists", () => {
    const sources = new Map();
    for (const [part, entries] of Object.entries(CHECKLIST)) {
      for (const [row, refs] of Object.entries(entries)) {
        assert.ok(refs.length > 0, `${part}: ${row} has no test`);
        for (const { file, title } of refs) {
          if (!sources.has(file)) sources.set(file, fs.readFileSync(path.join(root, file), "utf8"));
          const source = sources.get(file);
          const named = [`test("${title}"`, `test(\`${title}\``, `test('${title}'`].some((form) => source.includes(form));
          assert.ok(named, `${part}: ${row} names a test that does not exist in ${file}: "${title}"`);
        }
      }
    }
  });
});

// The details no other test touched, written and read back through the services.

const TZ = "Asia/Kolkata";

async function aJourney(app, extra = {}) {
  return app.trips.create({ name: "Hampi", kind: "short", startDate: "2026-09-28", endDate: "2026-10-03", timeZone: TZ, ...extra });
}

describe("the details no other test touched, kept and read back", () => {
  test("a long stay is a kind of journey, and a journey's name, days and time zone can change", async () => {
    const app = freshApp();
    const stay = await aJourney(app, { name: "Bangalore", kind: "extended", endDate: "2027-03-28" });
    await app.trips.update(stay.id, { name: "Bangalore stay", kind: "extended", startDate: "2026-09-29", endDate: "2027-03-30", timeZone: "Asia/Calcutta" });
    const trip = (await app.trips.catalog()).items.find((candidate) => candidate.id === stay.id);
    assert.equal(trip.name, "Bangalore stay");
    assert.equal(trip.kind, "extended");
    assert.equal(trip.startDate, "2026-09-29");
    assert.equal(trip.endDate, "2027-03-30");
    assert.equal(trip.timeZone, "Asia/Calcutta");
  });

  test("a to-do keeps its importance, its due time and its note", async () => {
    const app = freshApp();
    const journey = await aJourney(app);
    const task = await app.tasks.create(journey.id, { title: "Call the bank", priority: "important", dueAtLocal: "2026-09-30T10:00", note: "about the card" });
    const kept = await app.tasks.get(task.id);
    assert.equal(kept.priority, "important");
    assert.equal(kept.note, "about the card");
    assert.equal(kept.dueAt, "2026-09-30T04:30:00.000Z");
    const model = await app.journeys.journey(journey.id, Temporal.Instant.from("2026-09-29T04:30:00Z"));
    const shown = model.timeline.flatMap((group) => group.entries).find((entry) => entry.id === task.id);
    assert.equal(shown.important, true);
    assert.equal(shown.at, "2026-09-30T04:30:00.000Z");
  });

  test("a habit can be daily, weekly or kept whenever", async () => {
    const app = freshApp();
    const journey = await aJourney(app);
    for (const [title, cadence] of [["Stretch", "daily"], ["Long walk", "weekly"], ["Sketch", "flexible"]]) await app.goalsHabits.createHabit(journey.id, { title, cadence });
    const habits = (await app.goalsHabits.catalog(journey.id)).habits;
    assert.deepEqual(Object.fromEntries(habits.map((habit) => [habit.title, habit.cadence])), { Stretch: "daily", "Long walk": "weekly", Sketch: "flexible" });
  });

  test("a plan keeps its documents and the spending on it, its place and its notes", async () => {
    const app = freshApp();
    const journey = await aJourney(app);
    const ticket = await app.documents.create({ title: "Train ticket", kind: "ticket", reusable: false, tripId: journey.id, referenceNumber: "PNR 4711" });
    const spent = await app.money.createExpense(journey.id, { amount: 1200, occurredOn: "2026-09-28", categoryName: "Travel" });
    const plan = await app.itinerary.create(journey.id, { title: "Train to Hospet", startsAtLocal: "2026-09-28T06:00", timeZone: TZ, location: "Bangalore station", notes: "coach B2", documents: "Train ticket", expenseIds: [spent.id] });
    const entry = (await app.itinerary.catalog(journey.id)).entries.find((candidate) => candidate.event.id === plan.id);
    assert.deepEqual(entry.documents.map((document) => document.id), [ticket.id]);
    assert.deepEqual(entry.event.expenseIds, [spent.id]);
    assert.equal(entry.event.location, "Bangalore station");
    assert.equal(entry.event.notes, "coach B2");
  });

  test("a meeting keeps where, what it was about, its notes and its follow-up", async () => {
    const app = freshApp();
    const journey = await aJourney(app);
    const met = await app.remember.createEncounter(journey.id, { name: "Lakshmi", occurredAtLocal: "2026-09-29T17:00", place: "the homestay", context: "the bus to Badami", notes: "knows the guide", followUpNote: "send her the photos" });
    const { encounter, person } = (await app.remember.catalog(journey.id)).encounters.find((entry) => entry.encounter.id === met.id);
    assert.equal(person.name, "Lakshmi");
    assert.equal(encounter.place, "the homestay");
    assert.equal(encounter.context, "the bus to Badami");
    assert.equal(encounter.notes, "knows the guide");
    assert.equal(encounter.followUpNote, "send her the photos");
  });

  test("a place visit keeps why and its notes", async () => {
    const app = freshApp();
    const journey = await aJourney(app);
    const visit = await app.remember.createPlaceVisit(journey.id, { name: "Vittala temple", occurredAtLocal: "2026-09-29T18:00", context: "the stone chariot", notes: "go back at dawn" });
    const { visit: kept, place } = (await app.remember.catalog(journey.id)).places.find((entry) => entry.visit.id === visit.id);
    assert.equal(place.name, "Vittala temple");
    assert.equal(kept.context, "the stone chariot");
    assert.equal(kept.notes, "go back at dawn");
  });

  test("a person keeps every way to reach them, and a note", async () => {
    const app = freshApp();
    const person = await app.people.create({ name: "Meera", phone: "98200 45123", email: "meera@example.com", otherContact: "Signal", socialLink: "https://example.com/meera", notes: "Ravi's sister" });
    const { person: kept } = (await app.people.catalog()).find((entry) => entry.person.id === person.id);
    assert.equal(kept.phone, "98200 45123");
    assert.equal(kept.email, "meera@example.com");
    assert.equal(kept.otherContact, "Signal");
    assert.equal(kept.socialLink, "https://example.com/meera");
    assert.equal(kept.notes, "Ravi's sister");
  });

  test("a sum keeps where it was spent, how it was paid, and its note", async () => {
    const app = freshApp();
    const journey = await aJourney(app);
    const spent = await app.money.createExpense(journey.id, { amount: 450, occurredOn: "2026-09-29", categoryName: "Travel", place: "Hospet bus stand", note: "auto to the temple", paymentMethod: "UPI" });
    const { expense, category } = (await app.money.catalog(journey.id)).expenses.find((entry) => entry.expense.id === spent.id);
    assert.equal(category.name, "Travel");
    assert.equal(expense.place, "Hospet bus stand");
    assert.equal(expense.note, "auto to the temple");
    assert.equal(expense.paymentMethod, "UPI");
  });

  test("a document keeps its kind, number, link and notes, in the library or its journey", async () => {
    const app = freshApp();
    const journey = await aJourney(app);
    const passport = await app.documents.create({ title: "Passport", kind: "passport", reusable: true, referenceNumber: "Z1234567", externalUrl: "https://example.com/passport", notes: "renew in 2031" });
    const booking = await app.documents.create({ title: "Homestay", kind: "booking", reusable: false, tripId: journey.id, referenceNumber: "HB-22" });
    const catalog = await app.documents.catalog();
    const library = catalog.find((entry) => entry.document.id === passport.id);
    assert.equal(library.scope, "global");
    assert.equal(library.document.kind, "passport");
    assert.equal(library.document.referenceNumber, "Z1234567");
    assert.equal(library.document.externalUrl, "https://example.com/passport");
    assert.equal(library.document.notes, "renew in 2031");
    const own = catalog.find((entry) => entry.document.id === booking.id);
    assert.equal(own.scope, "trip");
    assert.equal(own.ownerTrip.id, journey.id);
  });

  test("a journal entry keeps its type and its day, and can be pinned to today or kept important until a day", async () => {
    const app = freshApp();
    const journey = await aJourney(app);
    const entry = await app.remember.createJournalEntry(journey.id, { type: "decision", content: "Skip Badami; stay two more days.", occurredAtLocal: "2026-09-29T21:00", pinnedToToday: true, importantUntil: "2026-10-01" });
    const kept = (await app.remember.catalog(journey.id)).journalEntries.find((candidate) => candidate.id === entry.id);
    assert.equal(kept.type, "decision");
    assert.equal(kept.pinnedToToday, true);
    assert.equal(kept.importantUntil, "2026-10-01");
    assert.equal(kept.occurredAt, "2026-09-29T15:30:00.000Z");
  });

  test("the default currency seeds new journeys", async () => {
    const app = freshApp();
    await app.settings.setDefaultCurrency("EUR");
    const journey = await aJourney(app);
    assert.equal((await app.money.catalog(journey.id)).settings.currency, "EUR");
  });
});

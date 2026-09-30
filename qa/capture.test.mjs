// The "+" bar's understanding of short phrases, and the journey read model.
import assert from "node:assert/strict";
import test, { describe } from "node:test";

const { Application } = await import(new URL("../.build/qa-runtime.mjs", import.meta.url));
const { parseCapture, captureAs, splitDetail, parseHabit } = Application;

// Wednesday 30 September 2026, 10:00 in Lisbon (09:00 UTC).
const context = { now: new Date("2026-09-30T09:00:00Z"), timeZone: "Europe/Lisbon" };
const parse = (text) => parseCapture(text, context);

describe("capture: things", () => {
  test("a bare noun is something to pack, filed by category", () => {
    assert.deepEqual(parse("charger"), { kind: "thing", text: "Charger", category: "Electronics" });
  });
  test("quantities are understood", () => {
    const intent = parse("3 t-shirts");
    assert.equal(intent.kind, "thing");
    assert.equal(intent.text, "T-shirts");
    assert.equal(intent.quantity, 3);
    assert.equal(parse("socks x4").quantity, 4);
  });
  test("'pack my' and 'bring' are dropped", () => {
    assert.equal(parse("pack my toothbrush").text, "Toothbrush");
    assert.equal(parse("bring sunscreen").text, "Sunscreen");
  });
  test("small numbers with belongings stay things, not money", () => {
    assert.equal(parse("2 chargers").kind, "thing");
  });
});

describe("capture: money", () => {
  test("currency first or last", () => {
    assert.deepEqual(parse("₹450 taxi"), { kind: "expense", text: "Taxi", amount: 450, category: "Transport" });
    assert.equal(parse("dinner €32.50").amount, 32.5);
    assert.equal(parse("dinner €32.50").category, "Food");
    assert.equal(parse("1,200 rs hotel").amount, 1200);
  });
  test("a bare number counts as money only when it is about spending", () => {
    assert.equal(parse("taxi 450").kind, "expense");
    assert.equal(parse("coffee 4").amount, 4);
  });
});

describe("capture: plans and tasks", () => {
  test("a time makes it a plan, in the trip's time zone", () => {
    const intent = parse("dinner 8pm tomorrow");
    assert.equal(intent.kind, "event");
    assert.equal(intent.text, "Dinner");
    assert.equal(intent.when, "2026-10-01T20:00");
    assert.equal(intent.hasTime, true);
  });
  test("a clock time already past today means tomorrow", () => {
    assert.equal(parse("train 7:15").when, "2026-10-01T07:15");
    assert.equal(parse("museum 15:30").when, "2026-09-30T15:30");
  });
  test("weekdays and dates", () => {
    assert.equal(parse("flight friday 6am").when, "2026-10-02T06:00");
    assert.equal(parse("concert 12 oct 9pm").when, "2026-10-12T21:00");
    assert.equal(parse("tonight fado show").when, "2026-09-30T20:00");
  });
  test("action words make a task, with a due time when given", () => {
    assert.deepEqual(parse("call the bank"), { kind: "task", text: "Call the bank" });
    const due = parse("remember to book the ferry friday");
    assert.equal(due.kind, "task");
    assert.equal(due.text, "Book the ferry");
    assert.equal(due.when, "2026-10-02T00:00", "a day without a time is due that day");
    assert.equal(due.hasTime, false);
  });
});

describe("capture: before, paying, bought", () => {
  test("'before we leave' makes preparation, not a group heading", () => {
    assert.deepEqual(parse("before we leave: lock the cycle"), { kind: "task", text: "Lock the cycle", beforeTrip: true });
    assert.equal(parse("before I go - renew insurance").beforeTrip, true);
  });
  test("'pay' and 'owe' are money still to pay, with a due day", () => {
    assert.deepEqual(parse("pay homestay ₹3200 by friday"), { kind: "expense", planned: true, text: "Homestay", amount: 3200, when: "2026-10-02" });
    assert.equal(parse("owe Ana €20").planned, true);
  });
  test("bought or picked up means it came from the trip", () => {
    assert.deepEqual(parse("bought a scarf"), { kind: "thing", text: "Scarf", category: "Clothing", acquired: true });
    assert.equal(parse("got 2 postcards").quantity, 2);
    assert.equal(parse("picked up a sim card").acquired, true);
  });
  test("'buy' a belonging means it is still to get; bookings stay to-dos", () => {
    assert.deepEqual(parse("buy sunscreen"), { kind: "thing", text: "Sunscreen", category: "Personal care", toGet: true });
    assert.equal(parse("borrow a raincoat").toGet, true);
    assert.equal(parse("buy tickets").kind, "task");
    assert.equal(parse("buy travel insurance").kind, "task");
    assert.equal(parse("get the car washed").kind, "task");
    assert.equal(parse("buy sunscreen tomorrow").kind, "task", "a day makes it an errand");
  });
  test("'rs' inside a word is not rupees", () => {
    assert.equal(parse("covers").kind, "thing");
    assert.equal(parse("gingers").kind, "thing");
  });
});

describe("small lines on the quieter pages", () => {
  test("a name and a detail", () => {
    assert.deepEqual(splitDetail("Ana - guide at the fort"), { name: "Ana", detail: "guide at the fort" });
    assert.deepEqual(splitDetail("Passport: Z123"), { name: "Passport", detail: "Z123" });
    assert.deepEqual(splitDetail("  Ravi "), { name: "Ravi" });
    assert.deepEqual(splitDetail("Well-known"), { name: "Well-known" }, "a hyphen inside a word is not a separator");
  });
  test("a habit's cadence is read from its end", () => {
    assert.deepEqual(parseHabit("Meditate daily"), { title: "Meditate", cadence: "daily" });
    assert.deepEqual(parseHabit("call home, every week"), { title: "call home", cadence: "weekly" });
    assert.deepEqual(parseHabit("sketch"), { title: "sketch", cadence: "flexible" });
  });
});

describe("capture: notes and corrections", () => {
  test("a longer sentence is a note", () => {
    assert.equal(parse("The tram up to the castle was the best part of the whole day").kind, "note");
  });
  test("a sentence with a comma is still a note, not a list", () => {
    assert.equal(parse("The old tram line closes early on Sundays, worth knowing next time").kind, "note");
    assert.equal(parse("Electronics - laptop + charger, phone charger (the long braided one), power bank").items.length, 3);
  });
  test("explicit prefixes win", () => {
    assert.equal(parse("note: charger").kind, "note");
    assert.equal(parse("todo: passport photos").kind, "task");
  });
  test("any phrase can be re-read as another kind", () => {
    assert.equal(captureAs("charger", "task", context).kind, "task");
    const money = captureAs("coffee with Ana 3.5", "expense", context);
    assert.equal(money.amount, 3.5);
    assert.equal(captureAs("dinner 8pm", "thing", context).kind, "thing");
  });
  test("blank input is nothing", () => {
    assert.equal(parse("   "), undefined);
  });
});

describe("journey", () => {
  const at = "2026-09-01T00:00:00.000Z";
  const trip = { id: "t", name: "Lisbon", kind: "short", startDate: "2026-10-10", endDate: "2026-10-14", timeZone: "Europe/Lisbon", createdAt: at, updatedAt: at };
  const item = (id, extra = {}) => ({ id, name: id, category: "Clothing", createdAt: at, updatedAt: at, ...extra });
  const tripItem = (itemId, state) => ({ id: `ti-${itemId}`, tripId: "t", itemId, state, quantity: 1, acquiredDuringTrip: false, createdAt: at, updatedAt: at });
  const snapshot = (overrides = {}) => ({
    tripId: "t", preparationTasks: [], tasks: [], items: [], tripItems: [], itineraryEvents: [], goals: [], habits: [],
    habitCheckIns: [], journalEntries: [], encounters: [], people: [], placeVisits: [], places: [], documents: [],
    moneySettings: undefined, expenseCategories: [], categoryBudgets: [], expenses: [], payables: [], defaultCurrency: "EUR", ...overrides,
  });
  const noon = (date) => new Date(`${date}T12:00:00Z`);

  test("phase follows the calendar, with the last day as the return", () => {
    assert.equal(Application.journeyPhase(trip, "2026-10-01"), "before");
    assert.equal(Application.journeyPhase(trip, "2026-10-12"), "away");
    assert.equal(Application.journeyPhase(trip, "2026-10-14"), "return");
    assert.equal(Application.journeyPhase(trip, "2026-10-15"), "after");
  });

  test("each moment has one meaningful tap, and tapping again undoes it", () => {
    assert.equal(Application.toggledState("need", "pack"), "packed");
    assert.equal(Application.toggledState("packed", "pack"), "need");
    assert.equal(Application.toggledState("packed", "away"), "with-me");
    assert.equal(Application.toggledState("with-me", "return"), "return-packed");
    assert.equal(Application.toggledState("return-packed", "home"), "home");
    assert.equal(Application.toggledState("home", "home"), "return-packed");
    assert.equal(Application.toggledState("need", "return"), undefined, "things never taken are left alone");
  });

  test("the belongings list is shaped by the moment", () => {
    const items = ["a", "b", "c", "d"].map((id) => item(id));
    const tripItems = [tripItem("a", "need"), tripItem("b", "packed"), tripItem("c", "with-me"), tripItem("d", "home")];
    const before = Application.selectJourney(snapshot({ items, tripItems }), trip, noon("2026-10-01"), { allTripItems: tripItems });
    assert.equal(before.things.mode, "pack");
    assert.deepEqual(before.things.pending.map((entry) => entry.item.id), ["a"]);
    assert.equal(before.things.percent, 75);
    const back = Application.selectJourney(snapshot({ items, tripItems }), trip, noon("2026-10-14"), { allTripItems: tripItems });
    assert.equal(back.things.mode, "return");
    assert.deepEqual(back.things.pending.map((entry) => entry.item.id).sort(), ["b", "c"]);
    assert.deepEqual(back.things.aside.map((entry) => entry.item.id), ["a"]);
  });

  test("countdowns and day numbers", () => {
    const early = Application.selectJourney(snapshot(), trip, noon("2026-10-03"), { allTripItems: [] });
    assert.equal(early.daysUntil, 7);
    const during = Application.selectJourney(snapshot(), trip, noon("2026-10-12"), { allTripItems: [] });
    assert.equal(during.dayNumber, 3);
    assert.equal(during.dayCount, 5);
  });

  test("the timeline groups by trip-local day and finds what's next", () => {
    const event = (id, startsAt, extra = {}) => ({ id, tripId: "t", title: id, startsAt, personIds: [], documentIds: [], expenseIds: [], completed: false, createdAt: at, updatedAt: at, ...extra });
    const task = (id, extra = {}) => ({ id, tripId: "t", title: id, completed: false, createdAt: at, updatedAt: at, ...extra });
    const model = Application.selectJourney(snapshot({
      itineraryEvents: [event("tram", "2026-10-12T15:00:00Z"), event("fado", "2026-10-12T20:00:00Z"), event("yesterday", "2026-10-11T10:00:00Z")],
      tasks: [task("postcards"), task("late", { dueAt: "2026-10-11T09:00:00Z" })],
    }), trip, noon("2026-10-12"), { allTripItems: [] });
    assert.deepEqual(model.timeline.map((group) => group.key), ["overdue", "day", "anytime"]);
    assert.deepEqual(model.timeline[1].entries.map((entry) => entry.id), ["tram", "fado"]);
    assert.equal(model.next.id, "late");
  });

  test("suggests essentials first, then what usually comes along", () => {
    const items = [item("passport", { essential: true }), item("kite"), item("hat")];
    const history = [{ tripId: "old1", itemId: "hat" }, { tripId: "old2", itemId: "hat" }, { tripId: "t", itemId: "kite" }];
    const suggestions = Application.selectSuggestions(items, history, "t");
    assert.deepEqual(suggestions.map((entry) => [entry.item.id, entry.reason]), [["passport", "essential"], ["hat", "frequent"]]);
  });

  test("home focuses on the trip you're on, else one still coming home, else the next", () => {
    const make = (id, startDate, endDate) => ({ ...trip, id, startDate, endDate });
    const now = noon("2026-10-12");
    const active = make("active", "2026-10-10", "2026-10-14");
    const next = make("next", "2026-11-01", "2026-11-05");
    const recent = make("recent", "2026-10-01", "2026-10-05");
    assert.equal(Application.selectFocusTrip([next, active, recent], now, new Set()).id, "active");
    assert.equal(Application.selectFocusTrip([next, recent], now, new Set(["recent"])).id, "recent");
    assert.equal(Application.selectFocusTrip([next, recent], now, new Set()).id, "next");
  });
});

describe("capture: rhythm", () => {
  test("hoping for something is an intention for the journey", () => {
    assert.deepEqual(parse("hope to see Vittala at sunset"), { kind: "rhythm", text: "See Vittala at sunset" });
    assert.deepEqual(parse("I'd love to learn a dosa recipe"), { kind: "rhythm", text: "Learn a dosa recipe" });
    assert.deepEqual(parse("goal: swim in the river"), { kind: "rhythm", text: "Swim in the river" });
  });
  test("something kept every day or week is a habit", () => {
    assert.deepEqual(parse("stretch daily"), { kind: "rhythm", text: "Stretch", cadence: "daily" });
    assert.deepEqual(parse("every morning: meditate"), { kind: "rhythm", text: "Meditate", cadence: "daily" });
    assert.deepEqual(parse("call home weekly"), { kind: "rhythm", text: "Call home", cadence: "weekly" });
    assert.deepEqual(parseHabit("every evening walk by the river"), { title: "walk by the river", cadence: "daily" });
  });
  test("chosen as rhythm by hand, plain words become an intention", () => {
    assert.deepEqual(captureAs("see the ghats", "rhythm", context), { kind: "rhythm", text: "See the ghats" });
  });
});

describe("capture: people", () => {
  test("someone met, with where", () => {
    assert.deepEqual(parse("met Ana at the café"), { kind: "person", text: "Ana", names: ["Ana"], place: "the café" });
    assert.deepEqual(parse("met ana and luis - surfers from Porto"), { kind: "person", text: "Ana, Luis", names: ["Ana", "Luis"], detail: "surfers from Porto" });
  });
  test("someone to meet becomes a plan with them in it", () => {
    const intent = parse("meet Ravi at the station friday 5pm");
    assert.equal(intent.kind, "person");
    assert.equal(intent.expected, true);
    assert.deepEqual(intent.names, ["Ravi"]);
    assert.equal(intent.planTitle, "Meet Ravi");
    assert.equal(intent.place, "the station");
    assert.equal(intent.when, "2026-10-02T17:00");
    assert.equal(intent.hasTime, true);
  });
  test("staying with someone, with no time, belongs to the whole day", () => {
    const intent = parse("staying with Meera saturday");
    assert.equal(intent.expected, true);
    assert.equal(intent.planTitle, "Staying with Meera");
    assert.equal(intent.when, "2026-10-03T00:00");
    assert.equal(intent.hasTime, false);
    assert.equal(parse("dinner with Ravi and Meera tomorrow 8pm").planTitle, "Dinner with Ravi and Meera");
  });
  test("descriptions are not names: those stay plain plans", () => {
    assert.equal(parse("meet the guide at 9am tomorrow").kind, "event");
    assert.equal(parse("dinner with my sister 8pm").kind, "event");
    assert.equal(parse("meeting at 5pm").kind, "event");
    assert.notEqual(parse("met the owner").kind, "person");
  });
  test("chosen as a person by hand", () => {
    assert.deepEqual(captureAs("Ana - guide at the fort", "person", context), { kind: "person", text: "Ana", names: ["Ana"], detail: "guide at the fort" });
    const later = captureAs("Ravi friday", "person", context);
    assert.equal(later.expected, true);
    assert.equal(later.planTitle, "Meet Ravi");
  });
  test("existing phrases keep their meaning", () => {
    assert.equal(parse("call the bank friday").kind, "task");
    assert.equal(parse("dinner 8pm tomorrow").kind, "event");
    assert.equal(parse("₹450 taxi").kind, "expense");
    assert.equal(parse("charger").kind, "thing");
  });
});

describe("capture: plans over days, and plans without a time", () => {
  test("a plan without a time says so", () => {
    const intent = parse("dinner at the river friday");
    assert.equal(intent.kind, "event");
    assert.equal(intent.hasTime, false);
    assert.equal(intent.until, undefined);
  });
  test("a stay from one day to another has a last day", () => {
    const stay = parse("staying with Meera sat to mon");
    assert.equal(stay.kind, "person");
    assert.equal(stay.when, "2026-10-03T00:00");
    assert.equal(stay.until, "2026-10-05");
    const fair = parse("book fair from friday till sunday");
    assert.equal(fair.kind, "event");
    assert.equal(fair.text, "Book fair");
    assert.equal(fair.when.slice(0, 10), "2026-10-02");
    assert.equal(fair.until, "2026-10-04");
  });
  test("a dash between days is a span, not a list", () => {
    const festival = parse("jazz festival fri - sun");
    assert.equal(festival.kind, "event");
    assert.equal(festival.until, "2026-10-04");
  });
  test("so many nights from a day", () => {
    const hostel = parse("hostel in Porto friday for 3 nights");
    assert.equal(hostel.kind, "event");
    assert.equal(hostel.when.slice(0, 10), "2026-10-02");
    assert.equal(hostel.until, "2026-10-05");
    assert.equal(parse("retreat saturday for 2 days").until, "2026-10-04");
  });
  test("travelling to a place is not mistaken for a span", () => {
    const drive = parse("drive to Sintra friday 9am");
    assert.equal(drive.kind, "event");
    assert.equal(drive.until, undefined);
    assert.equal(drive.hasTime, true);
  });
});

// The "+" bar's understanding of short phrases, and the journey read model.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import test, { describe } from "node:test";

import { Application, FirstReader } from "./support/app.mjs";
import { forAll } from "./support/property.mjs";
const { captureAs, splitDetail, parseHabit } = Application;
const { parseCapture } = FirstReader;

// Wednesday 30 September 2026, 10:00 in Lisbon (09:00 UTC).
const context = { now: Temporal.Instant.from("2026-09-30T09:00:00Z"), timeZone: "Europe/Lisbon" };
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
    assert.deepEqual(parse("buy sunscreen"), { kind: "thing", text: "Sunscreen", category: "Toiletries", toGet: true });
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

describe("capture: rhythm", () => {
  test("hoping for something is an intention for the journey", () => {
    assert.deepEqual([parse("hoping to see the sunrise").kind, parse("I'm hoping to see the sunrise").text], ["rhythm", "See the sunrise"]);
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

// Lines as people actually write them: loose times, days said in passing, slips, and amounts
// written every which way. Each row lists only the parts of the reading it is about.
const reads = (phrase, expected) => {
  const intent = parse(phrase);
  for (const [key, value] of Object.entries(expected)) assert.deepEqual(intent?.[key], value, `${JSON.stringify(phrase)}: ${key}`);
};

describe("capture: times as people say them", () => {
  test("a bare hour after 'at' is a time, its half of the day read from the words around it", () => {
    reads("dinner tmrw at 8", { kind: "event", text: "Dinner", when: "2026-10-01T20:00", hasTime: true });
    reads("meet Ravi at 5", { kind: "person", names: ["Ravi"], place: undefined, when: "2026-09-30T17:00" });
    reads("dinner with Ravi at 8", { planTitle: "Dinner with Ravi", when: "2026-09-30T20:00" });
    reads("call mom at 6", { kind: "task", text: "Call mom", when: "2026-09-30T18:00" });
    reads("yoga at 7 in the morning", { text: "Yoga", when: "2026-10-01T07:00" });
  });
  test("a clock time without am or pm is read the same way; a leading zero is the morning as written", () => {
    reads("breakfast at 8:30", { when: "2026-10-01T08:30" });
    reads("dinner at 8:30", { when: "2026-09-30T20:30" });
    reads("show 6:30", { when: "2026-09-30T18:30" });
    reads("bus 06:30", { when: "2026-10-01T06:30" });
  });
  test("noon and midnight", () => {
    reads("lunch at noon", { kind: "event", text: "Lunch", when: "2026-09-30T12:00" });
    reads("call home at midnight", { when: "2026-10-01T00:00" });
  });
  test("a meal's number is its hour, unless it counts people", () => {
    reads("dinner 8 tomorrow", { kind: "event", text: "Dinner", when: "2026-10-01T20:00" });
    reads("lunch 1 tomorrow", { when: "2026-10-01T13:00" });
    reads("dinner 8 people tomorrow", { text: "Dinner 8 people", hasTime: false });
  });
});

describe("capture: days as people say them", () => {
  test("yesterday, in so many days or hours, next week, the weekend", () => {
    reads("in 2 days renew insurance", { kind: "task", text: "Renew insurance", when: "2026-10-02T00:00" });
    reads("call the bank in 2 hours", { kind: "task", when: "2026-09-30T12:00", hasTime: true });
    reads("call mom next week", { kind: "task", text: "Call mom", when: "2026-10-05T00:00" });
    reads("hike this weekend", { kind: "event", text: "Hike", when: "2026-10-03T12:00", hasTime: false });
    reads("last night dinner at the fort", { text: "Dinner at the fort", when: "2026-09-29T20:00" });
  });
  test("a day of the month is the next one to come", () => {
    reads("flight on the 12th", { kind: "event", text: "Flight", when: "2026-10-12T12:00" });
    reads("pay rent by the 2nd", { planned: true, text: "Rent", when: "2026-10-02" });
    reads("flight on the 31st", { when: "2026-10-31T12:00" });
  });
  test("days of one month, or across the new year, make a span", () => {
    reads("Goa trip 12-18 oct", { kind: "event", text: "Goa trip", when: "2026-10-12T12:00", until: "2026-10-18" });
    reads("retreat oct 12 to 18", { text: "Retreat", until: "2026-10-18" });
    reads("festival 28 dec - 3 jan", { when: "2026-12-28T12:00", until: "2027-01-03" });
  });
  test("the day can come first in a to-do", () => {
    reads("tomorrow call the bank", { kind: "task", text: "Call the bank", when: "2026-10-01T00:00" });
    reads("tomorrow remember to book the ferry", { kind: "task", text: "Book the ferry" });
  });
  test("someone met on a day: the day is when, not part of a name, and a weekday is the last one", () => {
    reads("met Ana yesterday at the café", { kind: "person", names: ["Ana"], place: "the café", when: "2026-09-29T12:00" });
    reads("met Ana friday", { names: ["Ana"], when: "2026-09-25T12:00" });
  });
});

describe("capture: slips", () => {
  const weekdays = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
  test("a day's name with two letters swapped, one doubled, or (in a longer name) one missing still reads as that day", () => {
    for (const day of weekdays) {
      const right = parse(`museum ${day} 3pm`).when;
      const slips = new Set();
      for (let index = 0; index < day.length; index += 1) {
        if (index < day.length - 1) slips.add(day.slice(0, index) + day[index + 1] + day[index] + day.slice(index + 2));
        slips.add(day.slice(0, index) + day[index] + day.slice(index));
        if (day.length >= 7) slips.add(day.slice(0, index) + day.slice(index + 1));
      }
      slips.delete(day);
      // One slip from Thursday and from Tuesday alike, so it is left as written.
      slips.delete("tursday");
      for (const slip of slips) assert.equal(parse(`museum ${slip} 3pm`).when, right, `${slip} is ${day}`);
    }
  });
  test("common spellings of tomorrow and the months", () => {
    reads("dinner tommorow 9pm", { text: "Dinner", when: "2026-10-01T21:00" });
    reads("wensday museum 3pm", { text: "Museum", when: "2026-09-30T15:00" });
    reads("concert 12 octber 9pm", { when: "2026-10-12T21:00" });
  });
  test("words that only look like days stay what they are", () => {
    reads("Frida", { kind: "thing", text: "Frida" });
    reads("meet Frida at the café", { names: ["Frida"], when: undefined });
    reads("sun hat", { kind: "thing", category: "Clothing" });
    reads("sun cream", { kind: "thing", category: "Toiletries" });
    reads("2 decks of cards", { kind: "thing", quantity: 2 });
    reads("3 marbles", { kind: "thing", quantity: 3 });
  });
});

describe("capture: money as people write it", () => {
  test("'spent' and 'paid' make any amount money, but time spent is not", () => {
    reads("spent 450 on taxi", { kind: "expense", text: "Taxi", amount: 450, category: "Transport" });
    reads("paid 300 for lunch", { kind: "expense", text: "Lunch", amount: 300 });
    reads("spent ₹1,200 on a sweater", { kind: "expense", amount: 1200 });
    assert.notEqual(parse("spent 3 hours at the fort").kind, "expense");
  });
  test("currency in words, after the amount, and thousands as k", () => {
    reads("lunch 300 rs", { kind: "expense", text: "Lunch", amount: 300 });
    reads("300 rupees lunch", { amount: 300 });
    reads("hotel 2.5k", { kind: "expense", amount: 2500, category: "Stay" });
    reads("₹2k hotel", { amount: 2000 });
    assert.notEqual(parse("5k run tomorrow").kind, "expense");
    reads("500 for the museum", { text: "The museum", amount: 500 });
  });
  test("money is spent on the day it names; a weekday is the last one; a day to come is money still to pay", () => {
    reads("₹450 taxi yesterday", { kind: "expense", text: "Taxi", amount: 450, when: "2026-09-29", planned: undefined });
    reads("lunch 300 friday", { kind: "expense", text: "Lunch", when: "2026-09-25" });
    reads("₹600 taxi tomorrow", { kind: "expense", planned: true, text: "Taxi", when: "2026-10-01" });
    reads("₹450 taxi", { when: undefined });
  });
  test("a number is never part of a name", () => {
    reads("coffee with Ana 3.5", { kind: "expense", amount: 3.5 });
  });
});

describe("capture: a line that could mean two things", () => {
  const other = (phrase) => parse(phrase).alternative;
  test("a meal and a small number: a time first, with the amount offered", () => {
    reads("dinner 8", { kind: "event", text: "Dinner", when: "2026-09-30T20:00" });
    assert.deepEqual(other("dinner 8"), { kind: "expense", text: "Dinner", amount: 8, category: "Food" });
  });
  test("anything else and a small number: an amount first, with the time offered", () => {
    reads("coffee 4", { kind: "expense", amount: 4 });
    assert.deepEqual([other("coffee 4").kind, other("coffee 4").when], ["event", "2026-09-30T16:00"]);
  });
  test("a small number before a day to come is a time first; after a day gone, money first", () => {
    reads("museum 2 tomorrow", { kind: "event", text: "Museum", when: "2026-10-01T14:00" });
    assert.deepEqual(other("museum 2 tomorrow"), { kind: "expense", planned: true, text: "Museum", amount: 2, when: "2026-10-01" });
    reads("taxi 8 yesterday", { kind: "expense", amount: 8, when: "2026-09-29" });
    assert.deepEqual([other("taxi 8 yesterday").kind, other("taxi 8 yesterday").when], ["event", "2026-09-29T08:00"]);
  });
  test("'next' on a weekday is the next one to come, with the one after offered", () => {
    // Wednesday: next Friday is this Friday, or the one after; so for next weekend.
    reads("dinner next friday 8pm", { when: "2026-10-02T20:00" });
    assert.equal(other("dinner next friday 8pm").when, "2026-10-09T20:00");
    reads("next weekend hike", { when: "2026-10-03T12:00" });
    assert.equal(other("next weekend hike").when, "2026-10-10T12:00");
    const stay = other("staying with Meera next sat to mon");
    assert.deepEqual([stay.when, stay.until], ["2026-10-10T00:00", "2026-10-12"], "a span moves whole");
    for (const plain of ["dinner friday 8pm", "hike this weekend", "call mom next week"]) assert.equal(other(plain), undefined, plain);
  });
  test("a slip as close to two days is read as the likelier, with the other offered", () => {
    // "tursday": Thursday missing a letter, or Tuesday with one wrong; a missing letter is the likelier slip.
    reads("museum tursday 3pm", { when: "2026-10-01T15:00" });
    assert.equal(other("museum tursday 3pm").when, "2026-10-06T15:00");
  });
  test("a line that says which it is offers nothing else", () => {
    for (const phrase of ["taxi 450", "dinner at 8", "dinner 8pm", "₹8 dinner", "charger", "3 t-shirts"]) {
      assert.equal(parse(phrase).alternative, undefined, phrase);
    }
  });
});

describe("the + bar's questions and jumps", () => {
  const journeys = [{ id: "goa", name: "Goa" }, { id: "hampi", name: "Hampi with Meera" }];
  const ask = (text, inJourney = true) => FirstReader.parseAsk(text, { ...context, journeys, inJourney });
  test("how much was spent, on what, on which day", () => {
    assert.deepEqual(ask("how much did I spend"), { kind: "spent" });
    assert.deepEqual(ask("How much have we spent on food so far?"), { kind: "spent", on: "food" });
    assert.deepEqual(ask("what did I spend yesterday"), { kind: "spent", day: "2026-09-29" });
    assert.deepEqual(ask("what did I spend on taxis today"), { kind: "spent", on: "taxis", day: "2026-09-30" });
  });
  test("what's on a day, and what's next", () => {
    assert.deepEqual(ask("what's tomorrow"), { kind: "day", date: "2026-10-01" });
    assert.deepEqual(ask("what's on friday?"), { kind: "day", date: "2026-10-02" });
    assert.deepEqual(ask("anything planned for the 12th"), { kind: "day", date: "2026-10-12" });
    assert.deepEqual(ask("what's next"), { kind: "next" });
  });
  test("what's left, owed, to do, and who's expected", () => {
    for (const text of ["what's left to pack", "what's left", "anything left to pack?", "what haven't I packed"]) assert.deepEqual(ask(text), { kind: "left" }, text);
    for (const text of ["what do I still owe", "what's still to pay", "do I owe anything"]) assert.deepEqual(ask(text), { kind: "owed" }, text);
    for (const text of ["what's left to do", "what do I need to do", "any to-dos", "what's overdue"]) assert.deepEqual(ask(text), { kind: "todo" }, text);
    for (const text of ["who am I meeting today", "who's expected"]) assert.deepEqual(ask(text), { kind: "meeting" }, text);
  });
  test("a question about another journey names it", () => {
    assert.deepEqual(ask("how much did I spend in Goa"), { kind: "spent", tripId: "goa" });
    assert.deepEqual(ask("how much did we spend on food in goa"), { kind: "spent", on: "food", tripId: "goa" });
    assert.deepEqual(ask("what's left to pack for the Hampi with Meera trip"), { kind: "left", tripId: "hampi" });
    assert.deepEqual(ask("what's tomorrow in Goa"), { kind: "day", date: "2026-10-01", tripId: "goa" });
  });
  test("going somewhere: open, go to or show, then a page, a journey, or a part of one", () => {
    assert.deepEqual(ask("open money"), { kind: "go", part: "money" });
    assert.deepEqual(ask("open the journal"), { kind: "go", part: "journal" });
    assert.deepEqual(ask("go to settings"), { kind: "go", place: "settings" });
    assert.deepEqual(ask("go to your things"), { kind: "go", place: "library" });
    assert.deepEqual(ask("open Goa"), { kind: "go", tripId: "goa" });
    assert.deepEqual(ask("show goa money"), { kind: "go", tripId: "goa", part: "money" });
    assert.deepEqual(ask("open hampi"), { kind: "go", tripId: "hampi" }, "the start of a name is enough");
    assert.deepEqual(ask("open people"), { kind: "go", part: "company" });
    assert.deepEqual(ask("open people", false), { kind: "go", place: "people" }, "with no journey in view, people means everyone");
  });
  test("a line that doesn't begin by asking is kept, read as before", () => {
    const keep = ["charger", "journal", "notes", "money", "settings", "people", "home", "Goa", "tomorrow", "friday", "to pay", "next", "spent", "total spent",
      "charger?", "journal?", "3 t-shirts", "₹450 taxi", "spent 450 on taxi", "spent the day at the beach", "dinner 8", "dinner 8pm tomorrow", "show 6:30",
      "go hiking tomorrow", "do laundry tomorrow", "call the bank friday", "todo: passport photos", "pay rent by the 2nd", "met Ana at the café",
      "meet Ravi friday 5pm", "hope to see the sunrise", "stretch daily", "what a view from the fort", "what's the wifi password at the homestay",
      "Toiletries: toothbrush, paste", "buy sunscreen", "money belt", "home made pickle"];
    for (const text of keep) assert.equal(ask(text), undefined, text);
  });
  test("any line, a question included, can still be kept as any kind", () => {
    for (const text of ["how much did I spend on food", "what's tomorrow", "open Goa", "who am I meeting", "what a view", "money"]) {
      for (const kind of Application.CAPTURE_KINDS) assert.equal(captureAs(text, kind, context).kind, kind, `${text} as ${kind}`);
    }
  });
  test("any text is read as a question, a jump or nothing, and never throws", async () => {
    const words = ["how much", "what's", "spent", "on", "in", "food", "goa", "tomorrow", "left", "to pack", "open", "go to", "money", "who", "meeting", "?", "next", "the 12th", "₹", "3"];
    await forAll((gen) => gen.list((g) => g.pick(words), 0, 8).join(" "), (text) => {
      const read = ask(text);
      assert.ok(read === undefined || ["go", "spent", "day", "next", "left", "owed", "todo", "meeting"].includes(read.kind), text);
    }, { runs: 400 });
  });
});

describe("capture: new kinds, taken only when the line is unmistakable", () => {
  const away = { ...context, habits: ["Yoga", "Stretch", "Walk by the river"] };
  const home = { ...context, noJourney: true };
  test("a new journey, by saying so: its name and days", () => {
    assert.deepEqual(parseCapture("new journey Goa 12-18 oct", home), { kind: "journey", text: "Goa", when: "2026-10-12", until: "2026-10-18" });
    assert.deepEqual(parseCapture("trip: Hampi oct 20 to 25", home), { kind: "journey", text: "Hampi", when: "2026-10-20", until: "2026-10-25" });
    assert.deepEqual(parseCapture("new trip to Ladakh", home), { kind: "journey", text: "Ladakh" }, "without days it starts today, and the preview says so");
  });
  test("days with no journey in view stay a plan, with a new journey offered; inside a journey nothing is offered", () => {
    const stay = parseCapture("Goa trip 12-18 oct", home);
    assert.deepEqual([stay.kind, stay.alternative], ["event", { kind: "journey", text: "Goa trip", when: "2026-10-12", until: "2026-10-18" }]);
    assert.equal(parseCapture("Goa trip 12-18 oct", away).alternative, undefined);
  });
  test("a document, by its details: a reference with no., ref, PNR or an expiry; else offered beside a thing", () => {
    assert.deepEqual(parse("passport Z1234567 expires 2031"), { kind: "document", text: "Passport", documentKind: "passport", reference: "Z1234567", expires: "2031" });
    assert.deepEqual(parse("PNR AB12C9 flight to Goa"), { kind: "document", text: "Flight to Goa", documentKind: "ticket", reference: "AB12C9" });
    assert.deepEqual(parse("doc: travel insurance policy no. TI-998877"), { kind: "document", text: "Travel insurance policy", documentKind: "insurance", reference: "TI-998877" });
    const plain = parse("passport Z1234567");
    assert.deepEqual([plain.kind, plain.alternative.kind, plain.alternative.reference], ["thing", "document", "Z1234567"]);
    assert.equal(parse("visa 12-18 oct").kind, "event", "dates are not a reference");
  });
  test("one of the journey's own habits, kept: did, done, or said in the past", () => {
    assert.deepEqual(parseCapture("did yoga", away), { kind: "rhythm", checkIn: true, text: "Yoga" });
    assert.deepEqual(parseCapture("yoga done", away), { kind: "rhythm", checkIn: true, text: "Yoga" });
    assert.deepEqual(parseCapture("stretched yesterday", away), { kind: "rhythm", checkIn: true, text: "Stretch", when: "2026-09-29" });
    assert.deepEqual(parseCapture("walked by the river", away), { kind: "rhythm", checkIn: true, text: "Walk by the river" });
    for (const [line, where] of [["yoga", away], ["did laundry", away], ["did yoga", context]]) {
      assert.notEqual(parseCapture(line, where).checkIn, true, `${line}: not a habit kept, so read as before`);
    }
  });
  test("a place visited, a budget, and a plan's reminder, each said in so many words", () => {
    assert.deepEqual(parse("visited the fort yesterday"), { kind: "person", visited: true, text: "The fort", place: "The fort", when: "2026-09-29T12:00" });
    assert.deepEqual(parse("been to Hampi bazaar"), { kind: "person", visited: true, text: "Hampi bazaar", place: "Hampi bazaar" });
    assert.deepEqual(parse("budget 20k"), { kind: "expense", budget: true, text: "Budget", amount: 20000 });
    assert.equal(parse("₹40,000 budget").amount, 40000);
    assert.equal(parse("budget hotel 2000").budget, undefined, "a budget hotel is spending");
    reads("dinner 8pm tomorrow, remind me 30 min before", { kind: "event", text: "Dinner", when: "2026-10-01T20:00", remind: 30 });
    reads("meet Ravi friday 5pm remind me an hour before", { kind: "person", remind: 60 });
    reads("call the bank remind me", { kind: "task", text: "Call the bank", remind: undefined });
  });
  test("each new kind can be chosen by hand for any line", () => {
    assert.deepEqual(captureAs("Goa 12-18 oct", "journey", context), { kind: "journey", text: "Goa", when: "2026-10-12", until: "2026-10-18" });
    assert.equal(captureAs("passport", "document", context).documentKind, "passport");
    assert.equal(captureAs("did yoga", "rhythm", away).checkIn, true);
  });
});

describe("acting on what you have: reading the verb, never the records", () => {
  const act = (text) => Application.parseAct(text, context);
  test("things: packed, unpacked, renamed, how many, into another group", () => {
    assert.deepEqual(act("packed charger"), { verb: "pack", target: "charger" });
    assert.deepEqual(act("the chargers are packed"), { verb: "pack", target: "chargers" });
    assert.deepEqual(act("unpacked my towel"), { verb: "unpack", target: "towel" });
    assert.deepEqual(act("rename cream to eye cream"), { verb: "rename", target: "cream", to: "eye cream" });
    assert.deepEqual(act("make socks 4"), { verb: "quantity", target: "socks", amount: 4 });
    assert.deepEqual(act("4 socks, not 3"), { verb: "quantity", target: "socks", amount: 4 });
    assert.deepEqual(act("move cables to electronics"), { verb: "move", target: "cables", to: "electronics" });
  });
  test("plans and to-dos: moved to a day or time, done, cancelled", () => {
    assert.deepEqual(act("move dinner to 9pm"), { verb: "move", target: "dinner", when: { hour: 21, minute: 0 } });
    assert.deepEqual(act("move the ferry to friday"), { verb: "move", target: "ferry", when: { date: "2026-10-02" } });
    assert.deepEqual(act("done: call the bank"), { verb: "done", target: "call the bank" });
    assert.deepEqual(act("coracle ride done"), { verb: "done", target: "coracle ride" });
    assert.deepEqual(act("cancel the hotel booking"), { verb: "cancel", target: "hotel booking" });
  });
  test("money and people: corrected, paid, met, removed", () => {
    assert.deepEqual(act("taxi was 500 not 450"), { verb: "amount", target: "taxi", amount: 500 });
    assert.deepEqual(act("change dinner to ₹1,200"), { verb: "amount", target: "dinner", amount: 1200 });
    assert.deepEqual(act("paid the homestay"), { verb: "paid", target: "homestay" });
    assert.deepEqual(act("paid the guide ₹800"), { verb: "paid", target: "guide", amount: 800 });
    assert.deepEqual(act("met Ravi"), { verb: "met", target: "ravi" });
    assert.deepEqual(act("remove sunscreen"), { verb: "remove", target: "sunscreen" });
  });
  test("a line without one of those verbs names no act", () => {
    for (const text of ["charger", "pack my toothbrush", "dinner 8pm tomorrow", "call the bank", "₹450 taxi", "spent 450 on taxi", "pay rent by the 2nd", "stretch daily", "what's left to pack"]) {
      assert.equal(act(text), undefined, text);
    }
  });
  test("how well words name a record: the same words, then all of them in the name, then a part", () => {
    const score = Application.matchScore;
    assert.deepEqual([score("charger", "Charger"), score("chargers", "charger"), score("charger", "Phone charger"), score("charg", "Phone charger"), score("towel", "Charger")], [3, 3, 2, 1, 0]);
  });
});

describe("written lists", () => {
  const line = (text) => Application.parseThingsLine(text);

  test("a heading, then things, with quantities, maybes and notes", () => {
    const parsed = line("Clothes - 3 pajamas, socks x5, belt, sunscreen (spf 50), trimmer charger?");
    assert.equal(parsed.group, "Clothes");
    assert.deepEqual(parsed.items.map(({ name, quantity, maybe, note }) => [name, quantity ?? 1, Boolean(maybe), note ?? ""]), [
      ["Pajamas", 3, false, ""], ["Socks", 5, false, ""], ["Belt", 1, false, ""], ["Sunscreen", 1, false, "spf 50"], ["Trimmer charger", 1, true, ""],
    ]);
  });

  test("dashes inside words stay words; spaced dashes separate; one word is not a list", () => {
    const parsed = line("Mobile-charger, earphone - laptop-charger");
    assert.equal(parsed.group, undefined);
    assert.deepEqual(parsed.items.map((item) => item.name), ["Mobile-charger", "Earphone", "Laptop-charger"]);
    assert.equal(line("Books"), undefined);
  });

  test("the + bar reads a whole line, and words like 'covers' are not rupees", () => {
    const intent = parse("3 blankets, 3 towels, 1 bedsheet, 2 pillow covers");
    assert.deepEqual([intent.kind, intent.items.length], ["thing", 4]);
    assert.equal(parse("Foodstuff - walnut, almond, 2 gingers, fruits").group, "Foodstuff");
  });
});

describe("odd input", () => {
  // Totality: whatever is typed, the + bar reads it as one of its kinds, or as nothing when
  // it holds no letter or digit, and it never throws.
  const alphabet = [..."abcdefghijklmnopqrstuvwxyz ABCDEFGHIJ 0123456789 ,.:;-–?!()₹$€£×x@#/\\'\"\n\t🙂é"];
  const words = ["pay", "buy", "met", "meet", "with", "hope to", "every", "daily", "at", "from", "to", "tomorrow", "mon", "8pm", "25:99", "₹", "rs", "x5", "3", "Clothes:", "-", ",", "?", "(note)", "before we leave", "for 3 nights", "sat to mon",
    "dinner", "at 8", "spent", "paid", "yesterday", "the 12th", "in 2 days", "next week", "fridya", "2k", "noon", "12-18 oct", "Ana", "tursday", "next friday", "next weekend", "museum 2"];
  const check = (text) => {
    const read = parse(text);
    if (!/[\p{L}\p{N}]/u.test(text)) assert.equal(read, undefined, "without a letter or a digit, a line means nothing");
    else assert.ok(read && Application.CAPTURE_KINDS.includes(read.kind), `${JSON.stringify(text)} is read as one of the kinds`);
    if (read?.alternative) {
      assert.notDeepEqual({ ...read, alternative: undefined }, { ...read.alternative, alternative: undefined }, `${JSON.stringify(text)} offers a different reading`);
      assert.equal(read.alternative.alternative, undefined, "the other reading offers nothing further");
      assert.ok(Application.CAPTURE_KINDS.includes(read.alternative.kind));
    }
    for (const kind of Application.CAPTURE_KINDS) assert.equal(captureAs(text, kind, context).kind, kind, "any line can be kept as any kind");
  };

  test("random characters", async () => {
    await forAll((gen) => gen.string(alphabet, 0, 60), check, { runs: 600 });
  });

  test("random phrases made of the words the + bar looks for", async () => {
    await forAll((gen) => gen.list((g) => g.pick(words), 0, 10).join(" "), check, { runs: 600 });
  });

  test("very long lines", () => {
    check("a".repeat(5000));
    check("socks, ".repeat(400));
  });
});

describe("every phrase in the reference list reads as it did", () => {
  // qa/reference/phrases.json holds a few hundred lines with how each is read, as a question or
  // jump and as something to keep. Any change in any reading fails here, so a new rule can't
  // quietly change what a simple line means. When a change is intended, accept it with
  // AYANA_UPDATE_REFERENCES=1 npm test, and look at the diff. A new phrase can be added with
  // only its words; accepting fills in its reading.
  const file = new URL("./reference/phrases.json", import.meta.url);
  const journeys = [{ id: "goa", name: "Goa" }, { id: "hampi", name: "Hampi with Meera" }];
  const readingOf = (phrase) => ({
    phrase,
    ask: FirstReader.parseAsk(phrase, { ...context, journeys, inJourney: true }) ?? null,
    act: Application.parseAct(phrase, context) ?? null,
    keep: parse(phrase) ?? null,
  });
  test("no reading has changed", () => {
    const stored = JSON.parse(readFileSync(file, "utf8"));
    const now = stored.map(({ phrase }) => readingOf(phrase));
    if (process.env.AYANA_UPDATE_REFERENCES) {
      writeFileSync(file, `${JSON.stringify(now, null, 1)}\n`);
      return;
    }
    const changed = now.filter((reading, index) => JSON.stringify(reading) !== JSON.stringify(stored[index]));
    assert.deepEqual(changed.map((reading) => reading.phrase), [], `These now read differently:\n${changed.map((reading) => {
      const before = stored.find((entry) => entry.phrase === reading.phrase);
      return `  ${JSON.stringify(reading.phrase)}\n    was ${JSON.stringify({ ask: before.ask, act: before.act, keep: before.keep })}\n    now ${JSON.stringify({ ask: reading.ask, act: reading.act, keep: reading.keep })}`;
    }).join("\n")}`);
  });
});

describe("one reading function, whichever engine", () => {
  const journeys = [{ id: "goa", name: "Goa" }, { id: "hampi", name: "Hampi with Meera" }];
  const inJourney = { ...context, journeys, inJourney: true };
  const { settle } = Application;
  const { rulesEngine } = FirstReader;
  test("the rules engine reads every reference phrase exactly as recorded: question, then act, then something to keep", () => {
    const stored = JSON.parse(readFileSync(new URL("./reference/phrases.json", import.meta.url), "utf8"));
    for (const { phrase, ask, act, keep } of stored) {
      const expected = ask ? { as: "ask", ask } : act ? { as: "act", act, ...(keep ? { otherwise: keep } : {}) } : keep ? { as: "keep", intent: keep } : { as: "nothing" };
      assert.deepEqual(rulesEngine.read(phrase, inJourney), expected, phrase);
    }
  });
  test("with no journey in view there is nothing to act on", () => {
    assert.equal(rulesEngine.read("packed charger", { ...context, journeys, inJourney: false }).as, "keep");
  });
  test("a kind chosen by hand, or the other reading tapped, is kept as chosen", () => {
    assert.deepEqual(rulesEngine.read("what's tomorrow", inJourney, { kind: "note" }), { as: "keep", intent: { kind: "note", text: "What's tomorrow" } });
    const other = parse("dinner 8").alternative;
    assert.deepEqual(rulesEngine.read("dinner 8", inJourney, { chosen: other }), { as: "keep", intent: other });
  });
  test("settling an act: unknown records or none read as before; one is chosen; several wait for a pick", () => {
    const act = { as: "act", act: { verb: "pack", target: "charger" }, otherwise: { kind: "thing", text: "Packed charger" } };
    const one = { record: "thing", id: "a", name: "Charger", change: { kind: "remove" }, currency: "INR" };
    const two = { ...one, id: "b", name: "Phone charger" };
    assert.deepEqual(settle(act), { as: "keep", intent: act.otherwise }, "records not yet known");
    assert.deepEqual(settle(act, []), { as: "keep", intent: act.otherwise }, "nothing of yours matches");
    assert.equal(settle(act, [one]).chosen, one);
    assert.equal(settle(act, [one, two]).chosen, undefined);
    assert.equal(settle(act, [one, two], 1).chosen, two);
    assert.deepEqual(settle({ as: "ask", ask: { kind: "next" } }), { as: "ask", ask: { kind: "next" } });
  });
});


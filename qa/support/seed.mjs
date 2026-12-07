/**
 * Journeys to start a browser test from, built by the app's own services (in Node, over
 * the in-memory IndexedDB) on the same pinned clock the browser runs on, then handed to
 * `page.seed()`. Building through the services keeps every record exactly as the app
 * would write it; nothing here is hand-made.
 */
import { readFileSync } from "node:fs";
import vm from "node:vm";

import { CLOCK } from "./browser.mjs";
import { say } from "./app.mjs";
import { installIndexedDb } from "./indexeddb.mjs";

/**
 * Runs `work` deterministically: the clock (Date and Temporal.Now) starts at `clock` and advances
 * exactly one millisecond each time it is read, and new ids come from a counter. The same seed is then
 * the same data, byte for byte, on every run and every machine (a journey's colour comes
 * from its id; ties in order fall back to it).
 */
async function deterministic(clock, work) {
  const Real = Date;
  let tick = new Real(clock).getTime();
  class Ticking extends Real {
    constructor(...args) { if (args.length === 0) super(tick++); else super(...args); }
    static now() { return tick++; }
  }
  const randomUUID = crypto.randomUUID;
  const getRandomValues = crypto.getRandomValues;
  let serial = 0;
  crypto.randomUUID = () => `00000000-0000-4000-8000-${String(++serial).padStart(12, "0")}`;
  crypto.getRandomValues = (array) => {
    const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
    for (let index = 0; index < bytes.length; index += 1) bytes[index] = ++serial % 256;
    return array;
  };
  // The app reads the clock through Temporal: its Now ticks with the same clock.
  const Now = Temporal.Now, realNow = { ...Object.fromEntries(Object.getOwnPropertyNames(Now).map((name) => [name, Now[name]])) };
  const instant = () => Temporal.Instant.fromEpochMilliseconds(tick++);
  const zoned = (zone = Now.timeZoneId()) => instant().toZonedDateTimeISO(zone);
  globalThis.Date = Ticking;
  Object.assign(Now, { instant, zonedDateTimeISO: zoned, plainDateTimeISO: (zone) => zoned(zone).toPlainDateTime(), plainDateISO: (zone) => zoned(zone).toPlainDate(), plainTimeISO: (zone) => zoned(zone).toPlainTime() });
  try { return await work(instant()); }
  finally {
    globalThis.Date = Real;
    Object.assign(Now, realNow);
    crypto.randomUUID = randomUUID;
    crypto.getRandomValues = getRandomValues;
  }
}

const zone = "Asia/Kolkata";
/** A date `days` from the pinned today, in Kolkata. */
export function day(days) {
  const today = new Date(CLOCK);
  const date = new Date(today.getTime() + days * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

let builds = 0;
async function build(steps) {
  // A fresh copy of the app's module for every build, so nothing it caches (the time zone,
  // formatters) carries from one build to the next and the clock is read the same way each time.
  const runtime = await import(new URL(`../../.build/qa-runtime.mjs?seed=${++builds}`, import.meta.url));
  return deterministic(CLOCK, async (now) => {
    const idb = installIndexedDb();
    const app = { ...runtime.composeServices(), idb };
    const context = await steps(app, now);
    const backup = await app.backup.exportBackup();
    return { data: { ...backup.data, ...backup.graph }, ...context };
  });
}

/** Your things, and a journey three days away with its essentials and a few lines written. */
export function packing() {
  return build(async (app, now) => {
    await app.library.addStarterItems();
    const trip = await app.trips.create({ name: "Lisbon", kind: "short", startDate: day(3), endDate: day(8), timeZone: zone });
    await app.packing.addEssentials(trip.id);
    for (const line of ["Bedding - 3 blankets, 2 towels, pillow cover?", "Toiletries: buy sunscreen", "dinner at the tasca 8pm on " + day(3), "call the bank"]) await say(app, trip.id, line, now);
    return { trip };
  });
}

/** A journey under way (its third day): things with you, plans today, someone expected, a stay, habits and money. */
export function away() {
  return build(async (app, now) => {
    await app.library.addStarterItems();
    const trip = await app.trips.create({ name: "Hampi", kind: "short", startDate: day(-2), endDate: day(3), timeZone: zone });
    await app.packing.addEssentials(trip.id);
    const things = (await app.journeys.journey(trip.id)).packing.entries;
    const taken = new Set(["Passport", "Wallet", "Phone", "Phone charger", "Socks", "Toothpaste"]);
    await app.packing.setStates(trip.id, things.filter((entry) => taken.has(entry.item.name)).map((entry) => entry.tripItem.id), "with-me");
    for (const line of [
      "coracle ride today 5pm",
      "meet Ravi at the station today 6pm",
      "staying with Meera today to tomorrow",
      "picnic by the river tomorrow",
      "met Lakshmi at the homestay",
      "hope to see the sunrise at Matanga",
      "stretch daily",
      "₹450 taxi",
      "pay homestay ₹3200 by friday",
    ]) await say(app, trip.id, line, now);
    await app.remember.createJournalEntry(trip.id, { type: "note", content: "The boulders glow at dusk." });
    return { trip };
  });
}

/** A journey that ended three days ago, with a journal written along it and a final reflection: the sky of memories. */
export function memories() {
  return build(async (app) => {
    const trip = await app.trips.create({ name: "Hampi", kind: "short", startDate: day(-8), endDate: day(-3), timeZone: zone });
    for (const [offset, time, content] of [
      [-8, "17:36", "Arrived as the light went gold."], [-7, "06:18", "Sunrise from the hill. Worth the climb."], [-7, "19:24", "The boulders glow at dusk."],
      [-6, "10:30", "Coracle ride across the river; the boatman sang."], [-5, "13:12", "Lunch with Meera. Stories of the old bazaar."], [-4, "21:24", "On the roof: more stars than I have seen in years."],
    ]) await app.remember.createJournalEntry(trip.id, { type: "journal", content, occurredAtLocal: `${day(offset)}T${time}` });
    await app.remember.saveFinalReflection(trip.id, "Slower days, fuller ones. I want to come back.");
    return { trip };
  });
}

/**
 * The journey under way, kept closely for three months: about 1,000 records (things, spending, plans,
 * to-dos), named from ordinary words, commoner ones likelier, the same every run. The heavy journey
 * the + bar's reader is held to.
 */
export function heavy() {
  const box = {};
  vm.runInNewContext(readFileSync(new URL("../../meaning.js", import.meta.url), "utf8"), { globalThis: box });
  const words = box.AYANA_MEANING.words.split(" ").slice(300, 3300);
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const word = () => words[Math.min(words.length - 1, Math.floor(Math.exp(random() * Math.log(words.length))) - 1)];
  const name = () => `${word()} ${word()}${random() < 0.4 ? ` ${word()}` : ""}`;
  return build(async (app, now) => {
    await app.library.addStarterItems();
    const trip = await app.trips.create({ name: "Hampi", kind: "extended", startDate: day(-60), endDate: day(30), timeZone: zone });
    await app.packing.addEssentials(trip.id);
    for (let batch = 0; batch < 8; batch += 1) await app.packing.addDrafts(trip.id, Array.from({ length: 50 }, () => ({ name: name() })));
    for (let index = 0; index < 300; index += 1) await app.money.createExpense(trip.id, { amount: 50 + Math.round(random() * 2000), occurredOn: day(-Math.floor(random() * 60)), note: name() });
    for (let index = 0; index < 200; index += 1) await app.itinerary.create(trip.id, { title: name(), startsAtLocal: `${day(Math.floor(random() * 90) - 60)}T${String(8 + Math.floor(random() * 12)).padStart(2, "0")}:00` });
    for (let index = 0; index < 100; index += 1) await app.tasks.create(trip.id, { title: name() });
    for (const line of ["meet Ravi at the station today 6pm", "met Lakshmi at the homestay", "stretch daily"]) await say(app, trip.id, line, now);
    return { trip };
  });
}

/** A journey ending today, with something still to pay, and another under way at the same time. */
export function lastDay() {
  return build(async (app, now) => {
    const trip = await app.trips.create({ name: "Kochi", kind: "short", startDate: day(-2), endDate: day(0), timeZone: zone });
    await app.packing.add(trip.id, { name: "Charger", quantity: 1, acquiredDuringTrip: false });
    const [charger] = (await app.journeys.journey(trip.id)).packing.entries;
    await app.packing.setState(charger.tripItem.id, "with-me");
    await say(app, trip.id, "pay guesthouse 1500", now);
    const weekend = await app.trips.create({ name: "Weekend", kind: "short", startDate: day(-1), endDate: day(1), timeZone: zone });
    return { trip, weekend };
  });
}

/** A nested journey family, each with its own belongings and landscape. */
export function nestedJourneys() {
  return build(async (app) => {
    const parent = await app.trips.create({ name: "Bangalore", kind: "extended", startDate: day(-10), endDate: day(50), timeZone: zone });
    const child = await app.trips.create({ name: "Hampi", kind: "short", startDate: day(-1), endDate: day(2), timeZone: zone, parentId: parent.id, landscape: "boulder hills" });
    const inner = await app.trips.create({ name: "Anegundi", kind: "short", startDate: day(0), endDate: day(1), timeZone: zone, parentId: child.id });
    await app.packing.add(parent.id, { name: "Book", quantity: 1, acquiredDuringTrip: false });
    await app.packing.add(child.id, { name: "Camera", quantity: 1, acquiredDuringTrip: false });
    return { parent, child, inner };
  });
}

/** One intent ready to change facets, plus a completed shared meeting to retain. */
export function intentJourney() {
  return build(async (app) => {
    const trip = await app.trips.create({ name: "Hampi", kind: "short", startDate: day(-2), endDate: day(3), timeZone: zone });
    const task = await app.tasks.create(trip.id, { title: "Stretch" });
    const person = await app.people.create({ name: "Meera" });
    const plan = await app.itinerary.create(trip.id, { title: "Breakfast", startsAtLocal: `${day(0)}T08:00`, personIds: [person.id] });
    await app.itinerary.setCompleted(plan.id, true);
    return { trip, task, plan, today: day(0) };
  });
}

export function moneyJourney() {
  return build(async (app) => {
    const trip = await app.trips.create({ name: "Kyoto", kind: "short", startDate: day(-2), endDate: day(5), timeZone: "Asia/Tokyo", rates: [{ currency: "JPY", numerator: 50, denominator: 1 }] });
    await app.money.saveSettings(trip.id, { currency: "INR", budgetAmount: "10000" });
    const payable = await app.money.createPayable(trip.id, { title: "Ryokan", amount: "1200", currency: "JPY", categoryName: "Stay", dueDate: day(1) });
    const unknown = await app.money.createPayable(trip.id, { title: "Guide", dueDate: day(1) });
    return { trip, payable, unknown };
  });
}

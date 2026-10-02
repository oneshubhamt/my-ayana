/**
 * Journeys to start a browser test from, built by the app's own services (in Node, over
 * the in-memory IndexedDB) on the same pinned clock the browser runs on, then handed to
 * `page.seed()`. Building through the services keeps every record exactly as the app
 * would write it; nothing here is hand-made.
 */
import { CLOCK } from "./browser.mjs";
import { say } from "./app.mjs";
import { installIndexedDb } from "./indexeddb.mjs";

/**
 * Runs `work` deterministically: the clock starts at `clock` and advances exactly one
 * millisecond each time it is read, and new ids come from a counter. The same seed is then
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
  let serial = 0;
  crypto.randomUUID = () => `00000000-0000-4000-8000-${String(++serial).padStart(12, "0")}`;
  globalThis.Date = Ticking;
  try { return await work(new Ticking()); }
  finally {
    globalThis.Date = Real;
    crypto.randomUUID = randomUUID;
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
    const app = { ...runtime.composeServices(() => "system"), idb };
    const context = await steps(app, now);
    const backup = await app.backup.exportBackup("system");
    return { data: backup.data, ...context };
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

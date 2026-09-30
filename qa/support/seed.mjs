/**
 * Journeys to start a browser test from, built by the app's own services (in Node, over
 * the in-memory IndexedDB) on the same pinned clock the browser runs on, then handed to
 * `page.seed()`. Building through the services keeps every record exactly as the app
 * would write it; nothing here is hand-made.
 */
import { CLOCK } from "./browser.mjs";
import { freshApp, say } from "./app.mjs";

/** Runs `work` with `Date` pinned to `clock`, as the browser's is. */
async function onClock(clock, work) {
  const Real = Date;
  const offset = new Real(clock).getTime() - Real.now();
  class Pinned extends Real {
    constructor(...args) { if (args.length === 0) super(Real.now() + offset); else super(...args); }
    static now() { return Real.now() + offset; }
  }
  globalThis.Date = Pinned;
  try { return await work(new Pinned()); }
  finally { globalThis.Date = Real; }
}

const zone = "Asia/Kolkata";
/** A date `days` from the pinned today, in Kolkata. */
export function day(days) {
  const today = new Date(CLOCK);
  const date = new Date(today.getTime() + days * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

async function build(steps) {
  return onClock(CLOCK, async (now) => {
    const app = freshApp();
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
    for (const line of ["Bedding - 3 blankets, 2 towels, pillow cover?", "buy sunscreen", "dinner at the tasca 8pm on " + day(3), "call the bank"]) await say(app, trip.id, line, now);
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
    await app.packing.setStates(trip.id, things.slice(0, 6).map((entry) => entry.tripItem.id), "with-me");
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

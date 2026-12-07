// Temporal in the real app. Every date and time in Ayana goes through Temporal; a browser without
// it (Safari, today) is given Ayana's own temporal.js, served beside app.js, never from a CDN.
// Here native Temporal is taken away before the app loads, as on such a browser, and the
// everyday basics are tried on the pinned clock: Wednesday 30 September 2026, 09:00 in Kolkata.
import assert from "node:assert/strict";
import { after, afterEach, before, test } from "node:test";
import { browserFor } from "../support/browser.mjs";
import { away, day } from "../support/seed.mjs";

const pages = browserFor({ before, after, afterEach });
const WITHOUT_TEMPORAL = "delete globalThis.Temporal;";
const loadedTemporal = `[...document.scripts].some((script) => script.getAttribute("src") === "temporal.js")`;
const nativeNow = `String(Temporal.Instant).includes("[native code]")`;

test("without Temporal, Ayana loads its own temporal.js and keeps a journey's spending and plans on its clock", async () => {
  const page = await pages.open({ instrument: WITHOUT_TEMPORAL });
  const { data, trip } = await away();
  await page.seed(data, `#/trip/${trip.id}`, "trip");
  assert.equal(await page.evaluate(loadedTemporal), true, "temporal.js was loaded");
  assert.equal(await page.evaluate(nativeNow), false, "the Temporal in use is Ayana's own");
  assert.equal(await page.evaluate("Temporal.Now.plainDateISO('Asia/Kolkata').toString()"), day(0), "its clock is the page's");
  const before = await page.stored();
  await page.say("₹120 chai");
  await page.say("dinner 8pm tomorrow");
  await page.until(async () => (await page.stored()).itineraryEvents.length === before.itineraryEvents.length + 1, "The plan is saved.");
  const { expenses, itineraryEvents } = await page.stored();
  assert.equal(expenses.find((expense) => expense.amount === 120).occurredOn, day(0), "spending is dated today, in Kolkata");
  assert.equal(itineraryEvents.find((event) => event.title === "Dinner").startsAt, "2026-10-01T14:30:00.000Z", "8 pm tomorrow, Kolkata time");
  await page.reload();
  await page.waitFor(`document.body.textContent.includes("Day 3 of 6")`, "After a reload the journey counts its days from the same clock.");
  assert.equal((await page.stored()).itineraryEvents.find((event) => event.title === "Dinner").startsAt, "2026-10-01T14:30:00.000Z", "the plan is kept");
});

test("without Temporal, a new journey and an everyday plan are made from the + bar and Everyday", async () => {
  const page = await pages.open({ instrument: WITHOUT_TEMPORAL });
  await page.go("#/", "home");
  assert.equal(await page.evaluate(loadedTemporal), true, "temporal.js was loaded");
  await page.say("new journey Goa 12-18 dec");
  await page.until(async () => (await page.rawStored()).records.some((row) => !row.deleted && row.kind === "journey" && row.data.dates?.first === "2026-12-12" && row.data.dates?.last === "2026-12-18"), "The journey is kept with its days.");
  await page.go("#/everyday", "everyday");
  await page.submitForm(".everyday__add", { title: "Read a little" });
  await page.until(async () => (await page.rawStored()).records.some((row) => !row.deleted && row.kind === "intent" && row.data.name === "Read a little"), "The plan is kept.");
});

test("with Temporal, temporal.js is never loaded", async () => {
  const page = await pages.open();
  await page.go("#/", "home");
  assert.equal(await page.evaluate(nativeNow), true, "the browser's own Temporal is in use");
  assert.equal(await page.evaluate(loadedTemporal), false, "nothing more was loaded");
});

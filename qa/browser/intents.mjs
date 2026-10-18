import assert from "node:assert/strict";
import { before, after, afterEach, test } from "node:test";
import { browserFor } from "../support/browser.mjs";
import { intentJourney } from "../support/seed.mjs";
const pages = browserFor({ before, after, afterEach });
async function facets(page, id) {
  await page.click(`[data-act="open-moment"][data-id="${id}"]`);
  await page.sheetOpen(); await page.click(`${page.sheet} [data-act="facets"]`);
  await page.waitFor(`document.querySelector(${JSON.stringify(`${page.sheet} [name=repeat]`)})`, "The timing and rhythm editor opens.");
}
const closed = (page) => page.waitFor('!document.querySelector("dialog.sheet[open]:not(.is-closing)")', "The edit is saved.");

test("one intent is edited into a twice-daily plan, kept in Days, and read consistently in Rhythm", async () => {
  const page = await pages.open(), { data, trip, task, today } = await intentJourney();
  await page.seed(data, `#/trip/${trip.id}`, "trip"); await facets(page, task.id);
  await page.submitForm(`${page.sheet} form`, { when: "clock", date: today, time: "08:00", repeat: "day", times: "08:00, 20:00", count: "4" });
  await closed(page); await page.fits("Intent timing editor and repeated plan");
  let stored = await page.rawStored(); assert.equal(stored.records.filter((row) => row.id === task.id).length, 1);
  assert.equal(stored.records.find((row) => row.id === task.id).data.repeat.times.length, 2);
  const tick = `[data-act=complete][data-id="${task.id}"][data-nominal-day="${today}"][data-nominal-time^="08:00"]`;
  await page.click(tick);
  await page.until(async () => (await page.stored()).habitCheckIns.length === 1, "One occurrence is kept.");
  await page.go(`#/trip/${trip.id}/rhythm`, "trip-section");
  await page.waitFor('document.querySelector(".habit-row")?.textContent.includes("1 of 2 today")', "The shared rhythm has partial progress.");
  await page.click(`[data-act=check][data-id="${task.id}"]`);
  await page.until(async () => (await page.stored()).habitCheckIns.length === 2, "Rhythm keeps the remaining occurrence.");
  await page.reload(); await page.waitFor('document.querySelector(".habit-row")?.textContent.includes("2 of 2 today")', "Both kept times survive a reload.");
});

test("invalid timing keeps the form, moved dates retain nominal identity, and cancelling can be reopened", async () => {
  const page = await pages.open(), { data, trip, task, today } = await intentJourney();
  await page.seed(data, `#/trip/${trip.id}`, "trip"); await facets(page, task.id);
  await page.submitForm(`${page.sheet} form`, { when: "arrival", repeat: "day", date: today });
  await page.waitFor('document.querySelector(".form__error")?.textContent.includes("repeat")', "The impossible arrival schedule is explained.");
  assert.equal(await page.evaluate('document.querySelector("[name=title]").value'), "Stretch");
  const tomorrow = new Date(`${today}T12:00Z`); tomorrow.setUTCDate(tomorrow.getUTCDate() + 1); const next = tomorrow.toISOString().slice(0, 10);
  await page.submitForm(`${page.sheet} form`, { when: "day", repeat: "day", moves: `${today} → ${next}`, count: "2" });
  await closed(page);
  await page.click(`[data-act=day][data-date="${next}"]`);
  await page.waitFor(`document.querySelector('[data-id="${task.id}"][data-occurrence="${next}"][data-nominal-day="${today}"]')`, "The moved occurrence has the original nominal date.");
  await facets(page, task.id); await page.click(`${page.sheet} [data-act=state]`); await closed(page);
  await page.waitFor(`document.querySelector('[data-act=complete][data-id="${task.id}"]')?.disabled`, "Cancelled occurrences remain visible without a completion action.");
  await facets(page, task.id); await page.click(`${page.sheet} [data-act=state]`); await closed(page);
  await page.waitFor(`document.querySelector('[data-act=complete][data-id="${task.id}"]')?.disabled === false`, "Reopening restores the occurrence action.");
});

test("the plan editor asks whether recorded moments stay when the intent is deleted", async () => {
  const page = await pages.open(), { data, trip, plan } = await intentJourney();
  await page.seed(data, `#/trip/${trip.id}`, "trip");
  const before = (await page.rawStored()).records.filter((row) => row.kind === "moment").map((row) => row.id);
  await page.click(`[data-act=open-moment][data-id="${plan.id}"]`); await page.sheetOpen();
  await page.click(`${page.sheet} [data-act=delete]`);
  await page.waitFor('document.querySelector("[name=keep-moments]")?.checked', "Deletion offers to keep recorded moments.");
  await page.submitForm(`${page.sheet} form`, {}); await closed(page);
  const stored = await page.rawStored(); assert.equal(stored.records.find((row) => row.id === plan.id).deleted, true);
  assert.deepEqual(stored.records.filter((row) => row.kind === "moment").map((row) => row.id), before);
  assert.equal((await page.stored()).encounters.length, 1);
});

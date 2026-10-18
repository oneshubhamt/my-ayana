import assert from "node:assert/strict";
import { before, after, afterEach, test } from "node:test";
import { browserFor } from "../support/browser.mjs";
import { moneyJourney, day } from "../support/seed.mjs";
const pages = browserFor({ before, after, afterEach });
const liveMoney = async (page) => (await page.rawStored()).records.filter((row) => !row.deleted && row.kind === "money");
async function openMoney(page) {
  await page.click('#chapter-money [data-act="money"]'); await page.sheetOpen();
  await page.waitFor(`document.querySelector(${JSON.stringify(`${page.sheet} [data-act=add-money]`)})`, "Money is ready.");
}
async function setup() {
  const page = await pages.open({ width: 390, height: 844 }); const seeded = await moneyJourney();
  await page.seed(seeded.data, `#/trip/${seeded.trip.id}`, "trip"); await openMoney(page); return { page, ...seeded };
}

test("a foreign payment changes one record, removes deadlines, converts totals, and undo restores it", async () => {
  const { page, payable } = await setup();
  await page.click(`${page.sheet} [data-act=pay][data-id="${payable.id}"]`);
  await page.until(async () => (await liveMoney(page)).find((row) => row.id === payable.id).data.value.state === "done", "The same sum is paid.");
  const paid = (await liveMoney(page)).find((row) => row.id === payable.id);
  assert.equal(paid.data.value.amount.currency, "JPY"); assert.equal(paid.data.due, undefined);
  await page.waitFor(`document.querySelector(${JSON.stringify(page.sheet)})?.textContent.includes("converted")`, "The converted total is labelled.");
  await page.fits("Money at phone width");
  await page.click(".toast button");
  await page.until(async () => (await liveMoney(page)).find((row) => row.id === payable.id).data.value.state === "planned", "Undo restores planned state.");
  assert.equal((await liveMoney(page)).find((row) => row.id === payable.id).data.due, payable.dueDate);
});

test("unknown money opens its editor, exact currencies reject fractions, and incoming money survives reload", async () => {
  const { page, unknown } = await setup();
  await page.click(`${page.sheet} [data-act=pay][data-id="${unknown.id}"]`);
  await page.waitFor(`document.querySelector(${JSON.stringify(`${page.sheet} [name=title]`)})?.value === "Guide"`, "An unknown amount opens for editing.");
  await page.click(`${page.sheet} [data-act=state][data-state=done]`);
  await page.submitForm(`${page.sheet} form`, { amount: "1.5", currency: "JPY", direction: "in", title: "Guide refund" });
  await page.waitFor(`document.querySelector(${JSON.stringify(`${page.sheet} .form__error`)})?.textContent.includes("smallest unit")`, "Fractional yen is refused.");
  assert.equal(await page.evaluate(`document.querySelector(${JSON.stringify(`${page.sheet} [name=amount]`)}).value`), "1.5", "The invalid edit stays available to correct.");
  await page.submitForm(`${page.sheet} form`, { amount: "150", currency: "JPY", direction: "in" });
  await page.until(async () => (await liveMoney(page)).find((row) => row.id === unknown.id).data.value.state === "done", "The receipt is kept.");
  const record = (await liveMoney(page)).find((row) => row.id === unknown.id);
  assert.deepEqual(record.data.value, { state: "done", direction: "in", amount: { minor: 150, currency: "JPY" } });
  await page.reload();
  assert.deepEqual((await liveMoney(page)).find((row) => row.id === unknown.id).data.value, record.data.value);
  await page.fits("The journey with incoming foreign money");
});

test("the editor keeps three-decimal costs and date-scoped budgets without inventing a missing rate", async () => {
  const { page } = await setup();
  await page.click(`${page.sheet} [data-act=add-money]`);
  await page.waitFor(`document.querySelector(${JSON.stringify(`${page.sheet} [name=title]`)})`, "The new sum editor opens.");
  await page.submitForm(`${page.sheet} form`, { title: "Coffee", amount: "1.234", currency: "KWD", category: "Food", date: day(0) });
  await page.until(async () => (await liveMoney(page)).some((row) => row.data.name === "Coffee"), "The exact cost is kept.");
  assert.deepEqual((await liveMoney(page)).find((row) => row.data.name === "Coffee").data.value.amount, { minor: 1234, currency: "KWD" });
  await page.waitFor(`document.querySelector(${JSON.stringify(`${page.sheet} [data-act=add-budget]`)})`, "The money sheet is shown again.");
  await page.click(`${page.sheet} [data-act=add-budget]`);
  await page.waitFor(`document.querySelector(${JSON.stringify(`${page.sheet} [name=first]`)})`, "The budget editor opens.");
  await page.submitForm(`${page.sheet} form`, { amount: "200", currency: "INR", category: "Food", first: day(0), last: day(0) });
  await page.until(async () => (await page.rawStored()).records.some((row) => !row.deleted && row.kind === "budget" && row.data.span?.first === day(0)), "The scoped budget is kept.");
  await page.waitFor(`document.querySelector(${JSON.stringify(page.sheet)})?.textContent.includes("Rates needed")`, "The budget withholds a balance without a conversion.");
  await page.fits("Scoped budgets at phone width");
});

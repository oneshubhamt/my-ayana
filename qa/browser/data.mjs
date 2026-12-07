import { Data } from "../support/app.mjs";
// Keeping your data, in the real app: it survives a reload, a backup file restores exactly
// what it saved (and nothing since), the safety net and theme live in Settings, and an
// unknown link recovers.
import assert from "node:assert/strict";
import fs from "node:fs";
import { after, afterEach, before, describe, test } from "node:test";
import { browserFor, find } from "../support/browser.mjs";
import { away } from "../support/seed.mjs";

const pages = browserFor({ before, after, afterEach });

describe("keeping your data", () => {
  test("everything is still there after a reload", async () => {
    const page = await pages.open();
    const { data, trip } = await away();
    await page.seed(data, `#/trip/${trip.id}`, "trip");
    const before = await page.stored();
    await page.say("₹80 lassi");
    await page.until(async () => (await page.stored()).expenses.length === before.expenses.length + 1, "The spending is saved.");
    const saved = await page.stored();
    await page.reload();
    await page.waitFor(`document.querySelector(".hero__title")?.textContent === "Hampi"`, "The journey is back.");
    assert.deepEqual(await page.stored(), saved);
  });

  test("a second tab sees what the first one saves, without a reload", async () => {
    const first = await pages.open();
    const { data, trip } = await away();
    await first.seed(data, `#/trip/${trip.id}`, "trip");
    const second = await pages.tab(first);
    await second.go(`#/trip/${trip.id}`, "trip");
    const spent = `document.querySelector(".capture-hint__guess")?.dataset.ask === "spent" ? document.querySelector(".capture-hint__what strong")?.textContent ?? "" : ""`;
    await second.type("how much did I spend");
    const before = await second.waitFor(spent, "The second tab answers what was spent.");
    await first.say("₹80 lassi");
    await first.until(async () => (await first.stored()).expenses.some((expense) => expense.amount === 80), "The first tab saves the spending.");
    await second.type("what's tomorrow");
    await second.type("how much did I spend");
    await second.waitFor(`(${spent}) !== "" && (${spent}) !== ${JSON.stringify(before)}`, "The second tab's answer includes what the first tab saved, with no reload.");
  });

  test("Ayana asks the browser to keep its data for good, and Settings says whether it will", async () => {
    const page = await pages.open();
    const { data } = await away();
    await page.seed(data, "#/settings", "settings");
    await page.waitFor(`["This browser has promised to keep it", "This browser may clear it if space runs low"].some((said) => document.body.textContent.includes(said))`, "Settings says whether the browser keeps Ayana's data for good.");
  });

  test("a backup file restores exactly what it saved, and nothing added since", async () => {
    const page = await pages.open();
    const { data, trip } = await away();
    await page.seed(data, "#/settings", "settings");
    const file = await page.download('[data-act="export"]');
    const backup = JSON.parse(fs.readFileSync(file, "utf8"));
    assert.equal(backup.format, "ayana.backup");
    const atBackup = await page.stored(), rawBackup = await page.rawStored();
    for (const [store, records] of Object.entries(await page.rawStored())) assert.deepEqual(backup.data[store] ?? backup.graph[store] ?? [], store === "records" ? records.map(Data.readStoredRecord) : records, `the file holds every ${store} record`);

    await page.go(`#/trip/${trip.id}`, "trip");
    await page.say("kite");
    await page.until(async () => (await page.stored()).items.some((item) => item.name === "Kite"), "Something is added after the backup.");
    await page.go("#/settings", "settings");
    await page.chooseFile("[data-restore-file]", file);
    await page.waitFor(`Boolean(document.querySelector('${page.sheet} [data-act="yes"]'))`, "Restoring asks first, saying what the file holds.");
    await page.click(`${page.sheet} [data-act="yes"]`);
    await page.waitFor(`${find([".toast", "Restored"])} !== undefined`, "The backup is restored.");
    assert.deepEqual(await page.stored(), atBackup, "every record is as it was saved; the kite is gone");
    assert.deepEqual(await page.rawStored(), rawBackup, "graph facts and history also restore exactly");
  });

  test("a snapshot in Settings takes the data back to that moment, and keeps today's as a snapshot too", async () => {
    const page = await pages.open();
    const { data, trip } = await away();
    await page.seed(data, "#/settings", "settings");
    // The app takes a snapshot soon after it opens, into its own small database.
    const snapshots = `new Promise((resolve) => { const o = indexedDB.open("ayana-checkpoints"); o.onsuccess = () => { const d = o.result; if (!d.objectStoreNames.contains("checkpoints")) { d.close(); resolve(0); return; } const r = d.transaction("checkpoints").objectStore("checkpoints").count(); r.onsuccess = () => { d.close(); resolve(r.result); }; }; })`;
    await page.until(async () => (await page.evaluate(snapshots)) > 0, "A snapshot is taken after opening.", 15_000);
    await page.go("#/", "home");
    await page.go("#/settings", "settings");
    const atSnapshot = await page.stored();
    await page.go(`#/trip/${trip.id}`, "trip");
    await page.say("₹80 lassi");
    await page.until(async () => (await page.stored()).expenses.length === atSnapshot.expenses.length + 1, "Something changes after the snapshot.");
    await page.go("#/settings", "settings");
    await page.evaluate(`(document.querySelector(".safety details").open = true, [...document.querySelectorAll('[data-act="restore-snapshot"]')].at(-1).click(), true)`);
    await page.waitFor(`Boolean(document.querySelector('${page.sheet} [data-act="yes"]'))`, "Going back asks first.");
    await page.click(`${page.sheet} [data-act="yes"]`);
    await page.waitFor(`${find([".toast", "Restored"])} !== undefined`, "It is restored.");
    assert.deepEqual(await page.stored(), atSnapshot, "the data is as it was at the snapshot");
    // Going back first kept today's state, so it can be undone: the newest snapshot has the lassi.
    const newest = await page.evaluate(`new Promise((resolve) => { const o = indexedDB.open("ayana-checkpoints"); o.onsuccess = () => { const r = o.result.transaction("checkpoints").objectStore("checkpoints").getAll(); r.onsuccess = () => resolve(r.result.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0].payload.envelope.graph.records.filter((row) => !row.deleted && row.kind === "money" && row.data.value.state === "done").length); }; })`);
    assert.equal(newest, atSnapshot.expenses.length + 1, "today's state is kept as a snapshot");
  });

  test("Settings explains the safety net and keeps a snapshot; the theme can be chosen", async () => {
    const page = await pages.open();
    const { data } = await away();
    await page.seed(data, "#/settings", "settings");
    await page.waitFor(`document.querySelector(".safety")?.textContent.includes("snapshot")`, "Settings explains the safety net.");
    await page.click('[data-act="theme"][data-theme="dark"]');
    await page.waitFor(`document.documentElement.dataset.theme === "dark"`, "Dark theme is chosen.");
    await page.reload();
    await page.waitFor(`document.documentElement.dataset.theme === "dark"`, "It stays chosen.");
  });

  test("Settings chooses the engine that reads the + bar, and the bar reads with it", async () => {
    const page = await pages.open();
    const { data, trip } = await away();
    await page.seed(data, "#/settings", "settings");
    await page.waitFor(`document.querySelector('[data-act="reader"][data-engine="lattice"]')?.getAttribute("aria-checked") === "true"`, "The lattice reads the bar at first.");
    await page.go(`#/trip/${trip.id}`, "trip");
    await page.type("hike to the waterfall tomorrow");
    await page.waitFor(`document.querySelector(".capture-hint__kind")?.textContent === "Plan?" && document.querySelector(".capture-hint__or")?.dataset.kind === "task"`, "Not sure, it asks: a plan, or a to-do.");
    await page.type("₹450 taxi");
    await page.waitFor(`document.querySelector(".capture-hint__kind")?.textContent === "Spend" && !document.querySelector(".capture-hint__or")`, "Sure, it states it, with nothing else offered.");
    await page.go("#/settings", "settings");
    await page.click('[data-act="reader"][data-engine="rules"]');
    await page.waitFor(`document.querySelector('[data-act="reader"][data-engine="rules"]')?.getAttribute("aria-checked") === "true"`, "The first reader can still be chosen while it is retired.");
    await page.go(`#/trip/${trip.id}`, "trip");
    await page.type("hike to the waterfall tomorrow");
    await page.waitFor(`document.querySelector(".capture-hint__kind")?.textContent === "Plan" && !document.querySelector(".capture-hint__or")`, "It reads with its rules: a plan, stated.");
  });

  test("learning from your corrections: a line kept as another kind is remembered, shown in Settings, and forgotten permanently", async () => {
    const page = await pages.open();
    const { data, trip } = await away();
    await page.seed(data, "#/settings", "settings");
    await page.waitFor(`document.querySelector('[data-act="learning"][data-on="no"]')?.getAttribute("aria-checked") === "true"`, "Learning is off at first.");
    await page.click('[data-act="learning"][data-on="yes"]');
    await page.go(`#/trip/${trip.id}`, "trip");
    await page.type("museum 2 tomorrow");
    await page.waitFor(`document.querySelector(".capture-hint__guess")?.dataset.kind === "event"`, "The bar reads a plan at two.");
    await page.click('[data-act="kind"][data-kind="expense"]');
    await page.evaluate(`document.querySelector("[data-capture]").requestSubmit() ?? true`);
    await page.until(async () => (await page.stored()).corrections?.length === 1, "The correction is kept.");
    await page.type("museum 4 friday");
    await page.waitFor(`document.querySelector(".capture-hint__guess")?.dataset.kind === "expense" && document.querySelector(".capture-hint__or")?.dataset.kind === "event"`, "A line of the same shape reads as it was kept, the plan offered beside it.");
    await page.go("#/settings", "settings");
    await page.waitFor(`document.querySelector("[data-learned]")?.textContent.includes("museum 2 tomorrow")`, "Settings shows what it learned.");
    await page.click('[data-act="forget"]');
    await page.waitFor(`!document.querySelector("[data-learned]")`, "Forgotten.");
    await page.click([".toast button", "Undo"]);
    await page.waitFor(`document.querySelector("[data-learned]")?.textContent.includes("museum 2 tomorrow")`, "Undo, while its message shows, gives it back.");
    await page.click('[data-act="forget"]');
    await page.waitFor(`!document.querySelector("[data-learned]")`, "Forgotten again, and this time left so.");
    await page.go(`#/trip/${trip.id}`, "trip"); await page.type("museum 4 friday");
    await page.waitFor(`document.querySelector(".capture-hint__guess")?.dataset.kind === "event"`, "The live reader also forgets the derived correction.");
    await page.go("#/settings", "settings"); await page.reload();
    await page.waitFor(`!document.querySelector("[data-learned]")`, "Evidence stays forgotten after reload.");
  });

  test("acts find your records by spelling and by meaning", async () => {
    const page = await pages.open();
    const { data, trip } = await away();
    await page.seed(data, `#/trip/${trip.id}`, "trip");
    await page.type("packed phone chargr");
    await page.waitFor(`document.querySelector(".capture-hint")?.textContent.includes("Phone charger")`, "A slip still finds the phone charger, with what packing it changes.");
    await page.type("the cab was 500");
    await page.waitFor(`document.querySelector(".capture-hint")?.textContent.includes("Taxi")`, "The word meanings load, and the cab is the taxi spent.");
  });

  test("an unknown link recovers to home", async () => {
    const page = await pages.open();
    await page.go("#/", "home");
    await page.evaluate(`(location.hash = "#/no-such-place", true)`);
    await page.waitFor(`location.hash === "#/" && Boolean(document.querySelector('[data-screen="home"]'))`, "Unknown routes recover to home.");
  });
});

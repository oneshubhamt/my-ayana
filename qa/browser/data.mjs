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

  test("a backup file restores exactly what it saved, and nothing added since", async () => {
    const page = await pages.open();
    const { data, trip } = await away();
    await page.seed(data, "#/settings", "settings");
    const file = await page.download('[data-act="export"]');
    const backup = JSON.parse(fs.readFileSync(file, "utf8"));
    assert.equal(backup.format, "ayana.backup");
    const atBackup = await page.stored();
    for (const [store, records] of Object.entries(atBackup)) assert.deepEqual(backup.data[store] ?? [], records, `the file holds every ${store} record`);

    await page.go(`#/trip/${trip.id}`, "trip");
    await page.say("kite");
    await page.until(async () => (await page.stored()).items.some((item) => item.name === "Kite"), "Something is added after the backup.");
    await page.go("#/settings", "settings");
    await page.chooseFile("[data-restore-file]", file);
    await page.waitFor(`Boolean(document.querySelector('${page.sheet} [data-act="yes"]'))`, "Restoring asks first, saying what the file holds.");
    await page.click(`${page.sheet} [data-act="yes"]`);
    await page.waitFor(`${find([".toast", "Restored"])} !== undefined`, "The backup is restored.");
    assert.deepEqual(await page.stored(), atBackup, "every record is as it was saved; the kite is gone");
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

  test("an unknown link recovers to home", async () => {
    const page = await pages.open();
    await page.go("#/", "home");
    await page.evaluate(`(location.hash = "#/no-such-place", true)`);
    await page.waitFor(`location.hash === "#/" && Boolean(document.querySelector('[data-screen="home"]'))`, "Unknown routes recover to home.");
  });
});

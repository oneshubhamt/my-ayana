import assert from "node:assert/strict";
import { before, after, afterEach, test } from "node:test";
import { browserFor } from "../support/browser.mjs";
import { nestedJourneys, packing } from "../support/seed.mjs";
const pages = browserFor({ before, after, afterEach });

test("a journey with open dates can be created, edited and reopened without inventing days", async () => {
    const page = await pages.open();
    await page.go("#/journeys", "journeys");
    await page.click('[data-act="new-trip"]');
    await page.waitFor('document.querySelector("[data-trip-form]")', "The editor opens.");
    await page.submitForm('[data-trip-form]', { name: "Someday in Spiti" });
    await page.waitFor('document.title === "Someday in Spiti · Ayana"', "The undated journey opens.");
    await page.fits("Journey with dates open");
    assert.equal((await page.stored()).trips[0].startDate, undefined);
    assert.doesNotMatch(await page.text('.hero'), /NaN|Invalid Date|Day 0/);
    await page.click('[data-act="edit-trip"]');
    await page.waitFor('document.querySelector("[data-trip-form]")', "The editor opens again.");
    await page.submitForm('[data-trip-form]', { rates: "USD 83.50\nJPY 0.55", landscape: "alpine" });
    await page.until(async () => (await page.stored()).trips[0].rates.length === 2, "Exact rates are kept.");
    await page.reload();
    await page.waitFor('document.title === "Someday in Spiti · Ayana"', "The journey returns.");
    assert.equal((await page.stored()).trips[0].landscape, "alpine");
});

test("a lost belonging stays accessible, is found in its previous state, and a named bag becomes a carried thing", async () => {
    const page = await pages.open(); const { data, trip } = await packing();
    await page.seed(data, `#/trip/${trip.id}/things`, "trip-section");
    const target = '.spread .token[data-thing]:not(.is-done)';
    const id = await page.evaluate(`document.querySelector('${target}').dataset.thing`);
    await page.hold(target);
    await page.waitFor('document.querySelector("[data-item-form]")', "The belonging opens.");
    await page.click(`${page.sheet} [data-act="state"][data-state="with-me"]`);
    await page.click(`${page.sheet} [data-act="lost"]`);
    await page.submitForm('[data-item-form]', { bag: "Camera pouch", location: "Reception shelf" });
    await page.waitFor('!document.querySelector("dialog.sheet[open]")', "The saved details close.");
    await page.waitFor(`document.querySelector('[aria-label="Lost things"]')`, "Lost remains visible.");
    assert.equal((await page.stored()).tripItems.find((row) => row.id === id).previousState, "with-me");
    await page.click(`[data-act="lost-thing"][data-id="${id}"]`);
    await page.waitFor(`document.querySelector(${JSON.stringify(`${page.sheet} [data-act=found]`)})`, "The lost item can be opened directly.");
    await page.click(`${page.sheet} [data-act="found"]`);
    await page.until(async () => (await page.stored()).tripItems.find((row) => row.id === id).state === "with-me", "Found restores its state.");
    const stored = await page.stored(), carried = stored.tripItems.find((row) => row.id === id), bag = stored.tripItems.find((row) => row.id === carried.bagId);
    assert.equal(stored.items.find((row) => row.id === bag.itemId).name, "Camera pouch");
    assert.equal(carried.location, "Reception shelf");
});

test("nested journeys record only on the innermost underway journey and use one recorder across tabs", async () => {
    const page = await pages.open();
    await page.browser("Browser.setPermission", { permission: { name: "geolocation" }, setting: "granted", browserContextId: page.contextId });
    await page.raw("Emulation.setGeolocationOverride", { latitude: 15.335, longitude: 76.46, accuracy: 30 });
    const { data, parent, child, inner } = await nestedJourneys();
    await page.seed(data, `#/trip/${parent.id}`, "trip");
    await page.until(async () => (await page.stored()).tripWhereabouts.some((row) => row.tripId === inner.id && row.latitude === 15.335), "The innermost journey gets the observation.");
    assert.ok((await page.stored()).tripWhereabouts.filter((row) => row.latitude !== undefined).every((row) => row.tripId === inner.id));
    await page.waitFor(`document.querySelector('[aria-label="Side trips"] a[href="#/trip/${child.id}"]')`, "The parent offers its side trip.");
    const tab = await pages.tab(page);
    await tab.raw("Emulation.setGeolocationOverride", { latitude: 15.34, longitude: 76.47, accuracy: 30 });
    await tab.go(`#/trip/${parent.id}`, "trip");
    await tab.waitFor(`navigator.locks.query().then((state) => state.held.filter((lock) => lock.name === "ayana.trail.recorder").length === 1)`, "Exactly one recorder owns the lock.");
    await tab.go("#/settings", "settings");
    await tab.click('[data-act="location-use"][data-on="no"]');
    await page.evaluate('document.dispatchEvent(new Event("visibilitychange"))');
    await tab.waitFor(`navigator.locks.query().then((state) => state.held.every((lock) => lock.name !== "ayana.trail.recorder"))`, "Turning location off releases the recorder.");
});

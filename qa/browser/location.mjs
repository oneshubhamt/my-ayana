// Knowing where (HERO.md §5): Ayana's own question before the browser's, the phone's position kept on
// the journey under way and its sky drawn from it, Settings → Location in each state, forgetting where
// journeys have been, and a landscape chosen in the edit sheet. The browser's answer and the phone's
// position are the browser's own emulation; on the pinned clock, a journey under way in Hampi.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { browserFor } from "../support/browser.mjs";
import { away } from "../support/seed.mjs";

const pages = browserFor({ before, after, afterEach });
const HAMPI = { latitude: 15.335, longitude: 76.46, accuracy: 40 };

/** The journey page, with the browser's answer about location given beforehand (or not: it would ask). */
async function journeyPage({ permission = "prompt", position } = {}) {
  const page = await pages.open({});
  if (permission) await page.browser("Browser.setPermission", { permission: { name: "geolocation" }, setting: permission, browserContextId: page.contextId });
  if (position) await page.raw("Emulation.setGeolocationOverride", position);
  const { data, trip } = await away();
  await page.seed(data, `#/trip/${trip.id}`, "trip");
  await page.waitFor(`document.querySelector('.hero [data-hero-act="sun"]')`, "The hero is drawn.");
  return { page, trip };
}

/** The sun's card, opened and read, then closed. */
async function sunCard(page) {
  await page.click('.hero [data-hero-act="sun"]');
  await page.waitFor(`document.querySelector(".hero__card")`, "The sun's card opens.");
  const text = await page.evaluate(`document.querySelector(".hero__card").textContent`);
  const why = await page.evaluate(`document.querySelector(".hero__card-why")?.textContent ?? ""`);
  await page.evaluate(`(document.querySelector(".hero__card-close").click(), true)`);
  return { text, why };
}

const whereabouts = async (page) => (await page.stored()).tripWhereabouts ?? [];

describe("knowing where", () => {
  test("Ayana asks first, with its own card; Not now never uses up the browser's question", async () => {
    const { page } = await journeyPage();
    await page.waitFor(`document.querySelector(".location-ask")?.textContent.includes("Let the sky follow your journey")`, "Ayana's own question is under the sky.");
    // until it is answered, the sky says why it isn't from the phone, and where it comes from
    const { text, why } = await sunCard(page);
    assert.match(text, /From the time zone's city, Kolkata/);
    assert.equal(why, "Location isn't on");
    await page.click('[data-act="location-later"]');
    await page.waitFor(`!document.querySelector(".location-ask")`, "Not now: the card goes.");
    await page.reload();
    await page.waitFor(`document.querySelector('.hero [data-hero-act="sun"]')`, "The journey is back.");
    assert.equal(await page.count(".location-ask"), 0, "and stays gone");
    // Settings can still ask
    await page.go("#/settings", "settings");
    assert.match(await page.text("#location"), /Not asked yet/);
    assert.equal(await page.count('#location [data-act="location-ask"]'), 1, "with a button to ask again");
  });

  test("allowed: the phone's position is kept on the journey under way, and the sky is drawn from it", async () => {
    const { page, trip } = await journeyPage({ position: HAMPI });
    // the person says yes to Ayana, then to the browser
    await page.browser("Browser.setPermission", { permission: { name: "geolocation" }, setting: "granted", browserContextId: page.contextId });
    await page.click('[data-act="location-allow"]');
    await page.until(async () => (await whereabouts(page)).length === 1, "The position is kept on the journey.");
    const [kept] = await whereabouts(page);
    assert.equal(kept.tripId, trip.id);
    assert.equal(kept.latitude, HAMPI.latitude);
    assert.equal(kept.longitude, HAMPI.longitude);
    assert.equal(kept.accuracy, HAMPI.accuracy);
    assert.equal(kept.timeZone, "Asia/Kolkata");
    // the sky is redrawn from it: exact times, no line saying where it comes from, no reason
    await page.waitFor(`!document.querySelector(".hero .visually-hidden")?.textContent.includes("Kolkata")`, "The sky is no longer the time zone's city's.");
    const { text, why } = await sunCard(page);
    assert.doesNotMatch(text, /time zone/);
    assert.doesNotMatch(text, /≈/, "times from the phone's position are exact");
    assert.equal(why, "");
    await page.go("#/settings", "settings");
    assert.match(await page.text("#location"), /On · updated just now/);
    assert.equal(await page.count('#location [data-act="location-forget"]'), 1);
  });

  test("blocked: Settings says so and gives this browser's steps; the sky says why it isn't from the phone", async () => {
    const { page } = await journeyPage({ permission: "denied" });
    assert.equal(await page.count(".location-ask"), 0, "nothing to ask once the browser has said no");
    assert.equal((await sunCard(page)).why, "Location is blocked");
    await page.go("#/settings", "settings");
    assert.match(await page.text("#location"), /Blocked in this browser/);
    assert.ok(await page.count("#location .location__steps li") >= 2, "the steps to allow it again");
  });

  test("Use my location off: nothing is read, and the sky says Location is off", async () => {
    const { page, trip } = await journeyPage({ permission: "granted", position: HAMPI });
    await page.until(async () => (await whereabouts(page)).length === 1, "Allowed already: the position is read by itself.");
    await page.go("#/settings", "settings");
    await page.click('[data-act="location-use"][data-on="no"]');
    assert.match(await page.text("#location"), /Off\./);
    // forgetting where journeys have been
    await page.click('[data-act="location-forget"]');
    await page.sheetOpen("Asked to be sure.");
    await page.click(`${page.sheet} [data-act="yes"]`);
    await page.until(async () => (await whereabouts(page)).length === 0, "Every position is forgotten.");
    await page.go(`#/trip/${trip.id}`, "trip");
    await page.waitFor(`document.querySelector('.hero [data-hero-act="sun"]')`, "The journey is back.");
    await new Promise((resolve) => setTimeout(resolve, 600));
    assert.equal((await whereabouts(page)).length, 0, "with location off, nothing is read again");
    const { text, why } = await sunCard(page);
    assert.match(text, /From the time zone's city, Kolkata/);
    assert.equal(why, "Location is off");
  });

  test("a landscape chosen in the edit sheet is the journey's land, and Automatic gives it back", async () => {
    const { page, trip } = await journeyPage({ permission: "denied" });
    assert.match((await sunCard(page)).text, /The land is imagined/);
    const choose = async (value) => {
      await page.click('[data-act="edit-trip"]');
      await page.sheetOpen("The edit sheet opens.");
      await page.evaluate(`(() => { const sheet = document.querySelector(${JSON.stringify(page.sheet)}); sheet.querySelector("details").open = true; sheet.querySelector('select[name="landscape"]').value = ${JSON.stringify(value)}; sheet.querySelector("form").requestSubmit(); return true; })()`);
      await page.waitFor(`!document.querySelector(${JSON.stringify(page.sheet)})`, "The sheet closes.");
    };
    await choose("desert");
    await page.until(async () => (await whereabouts(page))[0]?.landscape === "desert", "The landscape is kept on the journey.");
    assert.equal((await page.stored()).trips[0].timeZone, "Asia/Kolkata", "saving the sheet keeps the journey's own time zone (Chrome lists it as Asia/Calcutta)");
    // the journey is drawn again with it
    await page.waitFor(`document.querySelector('.hero [data-hero-act="sun"]')`, "The journey is drawn again.");
    assert.match((await sunCard(page)).text, /The land as you chose it/);
    await choose("");
    await page.until(async () => (await whereabouts(page)).length === 0, "Automatic: nothing left to keep.");
  });
});

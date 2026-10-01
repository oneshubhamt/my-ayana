// Phones, tablets and desktops, in the real app: every main page fits every screen, wider
// screens use their room, a mouse and a keyboard have their manners, and the shortcut in the
// bar can be switched by holding it (or right-clicking it).
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { browserFor } from "../support/browser.mjs";
import { away } from "../support/seed.mjs";

const pages = browserFor({ before, after, afterEach });

async function seeded(device) {
  const page = await pages.open({ device });
  const { data, trip } = await away();
  await page.seed(data, `#/trip/${trip.id}`, "trip");
  return { page, trip };
}

// What each screen is expected to do with its width: the journey's parts in one column or
// two, and the spread of things in two, three or four.
const LAYOUT = { phone: { parts: "auto", spread: 2 }, tablet: { parts: "2", spread: 3 }, desktop: { parts: "2", spread: 4 } };

describe("every screen size", () => {
  for (const [device, layout] of Object.entries(LAYOUT)) {
    test(`${device}: every main page fits, and the layout uses the room there is`, async () => {
      const { page, trip } = await seeded(device);
      await page.fits(`The journey on a ${device}`);
      assert.equal(await page.evaluate(`getComputedStyle(document.querySelector(".chapter-flow")).columnCount`), layout.parts, "the journey's parts flow as they should");
      await page.go(`#/trip/${trip.id}/things`, "trip-section");
      await page.fits(`Things on a ${device}`);
      assert.equal(await page.evaluate(`getComputedStyle(document.querySelector(".spread")).gridTemplateColumns.split(" ").length`), layout.spread, "the spread's columns");
      for (const [hash, screen] of [["#/", "home"], [`#/trip/${trip.id}/people`, "trip-section"], [`#/trip/${trip.id}/journal`, "trip-section"], ["#/settings", "settings"], ["#/guide", "guide"]]) {
        await page.go(hash, screen);
        await page.fits(`${hash} on a ${device}`);
      }
      await page.go(`#/trip/${trip.id}`, "trip");
      await page.click('[data-act="money"]');
      await page.sheetOpen();
      await page.fits(`The money sheet on a ${device}`);
    });
  }
});

describe("every control says what it is", () => {
  // A control a screen reader can't name is a control some people can't use: every visible
  // button, link and field needs a name (its text, a label, aria-label or a title).
  const unnamed = `[...document.querySelectorAll("button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=menuitemradio]")]
    .filter((control) => control.getClientRects().length && getComputedStyle(control).visibility !== "hidden")
    .filter((control) => !(control.textContent.trim() || control.getAttribute("aria-label") || control.getAttribute("aria-labelledby") || control.title || control.labels?.length || control.closest("label")))
    .map((control) => control.outerHTML.slice(0, 90))`;
  for (const device of ["phone", "desktop"]) {
    test(`on every screen and sheet, on a ${device}`, async () => {
      const { page, trip } = await seeded(device);
      const screens = [["#/", "home"], ["#/journeys", "journeys"], [`#/trip/${trip.id}`, "trip"], [`#/trip/${trip.id}/things`, "trip-section"], [`#/trip/${trip.id}/journal`, "trip-section"],
        [`#/trip/${trip.id}/rhythm`, "trip-section"], [`#/trip/${trip.id}/people`, "trip-section"], ["#/things", "things"], ["#/people", "people"], ["#/documents", "documents"],
        ["#/inbox", "inbox"], ["#/settings", "settings"], ["#/guide", "guide"]];
      const missing = [];
      for (const [hash, screen] of screens) {
        await page.go(hash, screen);
        missing.push(...(await page.evaluate(unnamed)).map((control) => `${hash}: ${control}`));
      }
      const sheets = [[`#/trip/${trip.id}`, "trip", '[data-act="money"]'], [`#/trip/${trip.id}`, "trip", '[data-act="edit-trip"]'], [`#/trip/${trip.id}`, "trip", ["#chapter-days [data-act=\"open-moment\"]", "Coracle"]],
        [`#/trip/${trip.id}/things`, "trip-section", '[data-act="page"]']];
      for (const [hash, screen, opener] of sheets) {
        await page.go(hash, screen);
        await page.click(opener);
        await page.sheetOpen();
        missing.push(...(await page.evaluate(unnamed)).map((control) => `${hash} sheet: ${control}`));
        await page.closeSheet();
      }
      assert.deepEqual(missing, []);
    });
  }
});

describe("touch on a tablet", () => {
  test("holding a thing with a finger opens its details, and lifting the finger leaves them open", async () => {
    const { page, trip } = await seeded("tablet");
    await page.go(`#/trip/${trip.id}/things`, "trip-section");
    const before = await page.evaluate(`document.querySelector(".spread .token[data-thing]").getAttribute("aria-pressed")`);
    await page.touchHold(".spread .token[data-thing]");
    await page.sheetOpen("The hold opens the thing's details.");
    await new Promise((resolve) => setTimeout(resolve, 400));
    assert.equal(await page.count(page.sheet), 1, "they stay open after the finger lifts");
    assert.equal(await page.evaluate(`document.querySelector(".spread .token[data-thing]").getAttribute("aria-pressed")`), before, "and the thing is not ticked");
  });
});

describe("a mouse and a keyboard", () => {
  test("right-click opens a thing's details; a click ticks it; “/” goes to the + bar", async () => {
    const { page, trip } = await seeded("desktop");
    await page.go(`#/trip/${trip.id}/things`, "trip-section");
    await page.rightClick(".spread .token[data-thing]");
    await page.sheetOpen("Right-clicking a thing opens its details.");
    await page.closeSheet();
    const first = await page.evaluate(`document.querySelector(".spread .token[data-thing]").getAttribute("aria-pressed")`);
    const at = await page.center(".spread .token[data-thing]");
    await page.mouse("mousePressed", at);
    await page.mouse("mouseReleased", at);
    await page.waitFor(`document.querySelector(".spread .token[data-thing]").getAttribute("aria-pressed") !== ${JSON.stringify(first)}`, "A click ticks it.");
    await page.evaluate(`document.activeElement?.blur() ?? true`);
    await page.key("/", "Slash");
    await page.waitFor(`document.activeElement?.matches("[data-capture-input]")`, "“/” jumps to the + bar.");
  });

});

describe("the shortcut in the bar", () => {
  test("chosen in Settings, it opens that part of the journey; a ring shows only once something is done", async () => {
    const { page, trip } = await seeded("phone");
    const bag = (property) => page.evaluate(`document.querySelector("[data-bag]").${property}`);
    await page.go("#/settings", "settings");
    await page.click('[data-act="shortcut"][data-choice="journal"]');
    await page.waitFor(`document.querySelector('[data-act="shortcut"][data-choice="journal"]')?.getAttribute("aria-checked") === "true"`, "The shortcut can be Journal & rhythm.");
    await page.go(`#/trip/${trip.id}`, "trip");
    await page.waitFor(`document.querySelector("[data-bag]").getAttribute("href") === ${JSON.stringify(`#/trip/${trip.id}/journal`)}`, "It opens this journey's journal.");
    assert.equal(await bag(`classList.contains("has-ring")`), false, "nothing kept yet today: no ring, so it never reads as a notification");
    await page.click('#chapter-rhythm [data-act="habit"]');
    await page.waitFor(`document.querySelector("[data-bag]").classList.contains("has-ring")`, "Keeping today's habit fills the ring.");
    await page.go("#/settings", "settings");
    await page.click('[data-act="shortcut"][data-choice="people"]');
    await page.go(`#/trip/${trip.id}`, "trip");
    await page.waitFor(`document.querySelector("[data-bag]").getAttribute("href") === ${JSON.stringify(`#/trip/${trip.id}/people`)} && document.querySelector("[data-bag]").classList.contains("has-dot")`, "As People & places, a dot says someone is expected today.");
  });

  test("held, it raises its choices; slide onto one and let go to switch, without opening it", async () => {
    const { page, trip } = await seeded("phone");
    const bag = await page.center("[data-bag]");
    await page.mouse("mouseMoved", bag);
    await page.mouse("mousePressed", bag);
    await page.waitFor(`!document.querySelector(".switcher").hidden && document.querySelectorAll(".switcher__item").length === 3`, "Holding it raises its three choices.");
    const journal = await page.center('[data-switch="journal"]');
    for (let step = 1; step <= 6; step += 1) await page.mouse("mouseMoved", { x: bag.x + (journal.x - bag.x) * step / 6, y: bag.y + (journal.y - bag.y) * step / 6 });
    await page.mouse("mouseReleased", journal);
    await page.waitFor(`document.querySelector(".switcher").hidden && document.querySelector("[data-bag]").getAttribute("href") === ${JSON.stringify(`#/trip/${trip.id}/journal`)} && location.hash === ${JSON.stringify(`#/trip/${trip.id}`)}`, "Letting go on Journal switches the shortcut and stays on the page.");
  });

  test("with a mouse, a right-click raises the choices", async () => {
    const { page } = await seeded("desktop");
    await page.rightClick("[data-bag]");
    await page.waitFor(`!document.querySelector(".switcher").hidden`, "Right-clicking the shortcut raises its choices.");
    await page.key("Escape", "Escape", 27);
    await page.waitFor(`document.querySelector(".switcher").hidden`, "Escape puts them away.");
  });
});

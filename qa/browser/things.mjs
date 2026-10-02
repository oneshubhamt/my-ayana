// Your things and a journey's belongings, in the real app: the library, the spread of
// things, taps, holds and carrying, the written page, the sweep and setting off.
// Counts are checked against what is stored, or against another part of the screen,
// never against fixed numbers that change whenever the starter set does.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { browserFor, find } from "../support/browser.mjs";
import { packing } from "../support/seed.mjs";

const pages = browserFor({ before, after, afterEach });

/** The spread's progress line agrees with its ticks: "N of M packed", maybes not counted. */
const progressAgrees = `(() => {
  const total = document.querySelectorAll(".spread .token[data-thing]:not(.is-maybe)").length;
  const done = document.querySelectorAll(".spread .token[data-thing].is-done:not(.is-maybe)").length;
  return total > 0 && document.querySelector(".card__sub")?.textContent.includes(done + " of " + total + " ");
})()`;

async function thingsPage(options) {
  const page = await pages.open(options);
  const { data, trip } = await packing();
  await page.seed(data, `#/trip/${trip.id}/things`, "trip-section");
  await page.waitFor(`document.querySelectorAll(".spread .token").length > 0`, "The things are laid out.");
  return { page, trip, data };
}

describe("your things", () => {
  test("a first visit invites a journey; one tap fills your things, essentials marked", async () => {
    const page = await pages.open();
    await page.go("#/", "home");
    assert.equal(await page.evaluate("document.title"), "Ayana");
    await page.waitFor(`Boolean(document.querySelector('[data-act="new-trip"]'))`, "An empty app offers to start a journey.");
    assert.deepEqual((await page.stored()).trips, [], "and holds nothing yet");
    await page.waitFor(`document.fonts.check('16px "Instrument Sans"') && document.fonts.check('32px "Fraunces"')`, "The bundled fonts load from file://.");
    await page.fits("Home");
    await page.click('[data-act="starter"]');
    await page.waitFor(`document.querySelector(".toast")?.textContent.includes("added")`, "Common things are added in one tap.");
    await page.go("#/things", "things");
    const { items } = await page.stored();
    assert.ok(items.length > 0);
    assert.equal(await page.count(".library__row"), items.length, "every stored thing is listed");
    assert.equal(await page.count('.star[aria-pressed="true"]'), items.filter((item) => item.essential).length, "the stars are the essentials");
  });

  test("what you type is shown as text, never run as markup", async () => {
    const page = await pages.open();
    await page.go("#/things", "things");
    await page.submitForm("[data-add-form]", { name: '<img src=x onerror="window.__xss=1">Hat' });
    await page.waitFor(`document.querySelectorAll(".library__row").length === 1`, "The typed thing joins your things.");
    assert.equal(await page.evaluate(`!document.querySelector(".library img") && window.__xss === undefined`), true);
  });

  test("a new journey starts with your essentials on its list", async () => {
    const page = await pages.open();
    await page.go("#/", "home");
    await page.click('[data-act="starter"]');
    await page.waitFor(`document.querySelector(".toast")?.textContent.includes("added")`, "Your things are added.");
    await page.click('[data-act="new-trip"]');
    await page.sheetOpen("The journey sheet opens.");
    await page.submitForm("[data-trip-form]", { name: "Lisbon", startDate: "2026-10-03", endDate: "2026-10-08" });
    await page.waitFor(`document.title === "Lisbon · Ayana" && Boolean(document.querySelector('[data-screen="trip"] #chapter-things'))`, "Creating a journey opens it.");
    await page.fits("The journey");
    await page.waitFor(`document.querySelector(".tip")?.textContent.includes("Every part of the journey")`, "A first visit explains the journey's cards.");
    await page.click('.tip [data-act="tip-close"]');
    await page.reload();
    await page.waitFor(`Boolean(document.querySelector("#chapter-things"))`, "The journey is back.");
    assert.equal(await page.count(".tip"), 0, "the explanation is given once");
    const { items } = await page.stored();
    await page.click("#chapter-things .compartment");
    await page.waitFor(`document.querySelectorAll(".spread .token[data-thing]").length === ${items.filter((item) => item.essential).length}`, "Each essential is on the list, waiting to be packed.");
    assert.equal(await page.count(".suitcase__part"), await page.count(".pouch"), "the suitcase has a compartment for each group");
  });
});

describe("a journey's things", () => {
  test("a tap packs a thing and the progress follows; two quick taps cancel out", async () => {
    const { page } = await thingsPage();
    await page.waitFor(progressAgrees, "Progress agrees with the ticks.");
    await page.click(".spread .token[data-thing]:not(.is-done)");
    await page.waitFor(`document.querySelectorAll(".spread .token.is-done").length === 1`, "The tap packs it.");
    await page.waitFor(progressAgrees, "Progress counts it.");

    // Two quick taps on a group, and on a thing: each second tap acts on what the first
    // showed. Saves run in turn, so once a last tap elsewhere is stored, these are too.
    const bedding = find([".pouch", "Bedding"]);
    const blankets = find([".token", "Blankets"]);
    await page.evaluate(`(() => {
      const ring = () => ${bedding}.querySelector('[data-act="group-toggle"]');
      ring().click(); ring().click();
      ${blankets}.click(); ${blankets}.click();
      ${find([".token", "Sunscreen"])}.click();
      return true;
    })()`);
    const stateOf = async (name) => {
      const { items, tripItems } = await page.stored();
      return tripItems.find((entry) => entry.itemId === items.find((item) => item.name === name).id).state;
    };
    await page.until(async () => (await stateOf("Sunscreen")) === "packed", "The last tap is saved.");
    const { items, tripItems } = await page.stored();
    const inBedding = new Set(items.filter((item) => item.category === "Bedding").map((item) => item.id));
    assert.deepEqual([...new Set(tripItems.filter((entry) => inBedding.has(entry.itemId)).map((entry) => entry.state))], ["need"], "the group and the thing, each tapped twice, are as they were");
    await page.waitFor(`${blankets}.getAttribute("aria-pressed") === "false" && !${bedding}.classList.contains("is-complete")`, "The screen agrees.");
  });

  test("a group ticks at once; a maybe is shown but never counted", async () => {
    const { page } = await thingsPage();
    const bedding = find([".pouch", "Bedding"]);
    await page.waitFor(`${bedding}.querySelector(".pouch__tick").getAttribute("aria-label").includes("0 of 2")`, "Three things, one a maybe: 0 of 2.");
    assert.equal(await page.evaluate(`${bedding}.querySelectorAll(".token.is-maybe").length`), 1);
    await page.evaluate(`${bedding}.querySelector('[data-act="group-toggle"]').click() ?? true`);
    await page.waitFor(`${bedding}.classList.contains("is-complete")`, "Ticking the group packs all of it.");
    await page.waitFor(progressAgrees, "Progress agrees.");
    await page.evaluate(`${bedding}.querySelector('[data-act="group-toggle"]').click() ?? true`);
    await page.waitFor(`${bedding}.querySelector(".pouch__tick").getAttribute("aria-label").includes("0 of 2")`, "Ticking it again unpacks it.");
  });

  test("holding a thing opens its details without ticking it, and where it is shows", async () => {
    const { page } = await thingsPage();
    const sunscreen = find([".token", "Sunscreen"]);
    assert.equal(await page.evaluate(`${sunscreen}.classList.contains("is-get")`), true, "“buy sunscreen” is still to get");
    await page.hold([".token", "Sunscreen"]);
    await page.waitFor(`Boolean(document.querySelector('${page.sheet} [data-item-form]'))`, "Holding a thing opens its details.");
    assert.equal(await page.evaluate(`${sunscreen}.getAttribute("aria-pressed")`), "false", "the lift that ends a hold doesn't tick it");
    await page.fits("The thing's details");
    await page.submitForm(`${page.sheet} [data-item-form]`, { location: "Hotel desk" });
    await page.waitFor(`${sunscreen}?.getAttribute("aria-label").includes("at Hotel desk")`, "The thing says where it is.");
  });

  test("a thing held and carried joins another group, and the move can be undone", async () => {
    const { page } = await thingsPage({ device: { width: 390, height: 2600, deviceScaleFactor: 1, mobile: true, touch: true } });
    await page.hold([".token", "Pillow cover"], { to: [".pouch", "Clothing"], tap: false });
    await page.waitFor(`[...document.querySelectorAll(".pouch")].find((pouch) => pouch.textContent.includes("Clothing"))?.textContent.includes("Pillow cover")`, "It joins the group it was carried to.");
    const { items } = await page.stored();
    assert.equal(items.find((item) => item.name === "Pillow cover").category, "Clothing");
    await page.waitFor(`document.querySelector(".toast")?.textContent.includes("Undo")`, "The move can be undone.");
    await page.click(".toast button");
    await page.waitFor(`[...document.querySelectorAll(".pouch")].find((pouch) => pouch.textContent.includes("Bedding"))?.textContent.includes("Pillow cover")`, "Undo puts it back.");
  });

  test("the page shows the whole list as text; an edit says what will change, then saves it", async () => {
    const { page } = await thingsPage();
    await page.click('[data-act="page"]');
    const written = await page.waitFor(`document.querySelector("${page.sheet} textarea[name=list]")?.value`, "The page shows the list as lines.");
    assert.match(written, /^Bedding: 3 Blankets, 2 Towels, Pillow cover\?$/m, "a group reads back as it was written");
    await page.fits("The page");
    await page.evaluate(`(() => {
      const area = document.querySelector("${page.sheet} textarea[name=list]");
      area.value = area.value.replace(", Pillow cover?", "") + "\\nSnacks: 4 granola bars, dates?";
      area.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    })()`);
    await page.waitFor(`document.querySelector(".page-form__changes")?.textContent.includes("2 new") && document.querySelector(".page-form__changes").textContent.includes("Takes off Pillow cover")`, "Before saving, it says what will change.");
    await page.click(`${page.sheet} button[type="submit"]`);
    await page.waitFor(`[...document.querySelectorAll(".pouch")].some((pouch) => pouch.textContent.includes("Snacks") && pouch.querySelector(".token.is-maybe"))`, "Saving lays out the new group.");
    const { items, tripItems } = await page.stored();
    const onList = new Set(tripItems.map((entry) => items.find((item) => item.id === entry.itemId).name));
    assert.ok(!onList.has("Pillow cover") && onList.has("Granola bars") && onList.has("Dates"));
  });

  test("the sweep asks one thing at a time and can undo; setting off takes packed things with you", async () => {
    const { page } = await thingsPage();
    await page.click('[data-act="sweep"][data-mode="pack"]');
    await page.waitFor(`Boolean(document.querySelector("dialog.sweep[open] [data-card]"))`, "The sweep opens.");
    await page.click('dialog.sweep [data-act="yes"]');
    await page.waitFor(`document.querySelector(".sweep__count")?.textContent.trim().startsWith("2 /")`, "It moves to the next thing.");
    await page.click('dialog.sweep [data-act="undo"]');
    await page.waitFor(`document.querySelector(".sweep__count")?.textContent.trim().startsWith("1 /")`, "The last answer can be undone.");
    await page.click('dialog.sweep [data-act="yes"]');
    await page.click('dialog.sweep [data-act="close"]');
    await page.waitFor(`!document.querySelector("dialog.sweep") && document.querySelectorAll(".spread .token.is-done").length === 1`, "Closing it keeps what was packed.");
    await page.waitFor(progressAgrees, "Progress agrees.");
    await page.click('[data-act="set-off"]');
    await page.waitFor(`document.querySelector('.segmented__item.is-on')?.textContent.includes("Away")`, "Setting off switches to the Away moment.");
    const { tripItems } = await page.stored();
    assert.deepEqual(tripItems.filter((entry) => entry.state !== "need").map((entry) => entry.state), ["with-me"], "the packed thing is now with you");
    await page.waitFor(`document.querySelector(".card__sub")?.textContent.includes("1 of 1 with you")`, "The list says so.");
  });
});

describe("grouping things for you", () => {
  test("a list pasted into the + bar becomes one line, shows where things will go, and files each thing in its group", async () => {
    const { page } = await thingsPage();
    // Pasted from a notes app, one thing a line: the bar is one line, so the breaks become commas.
    await page.evaluate(`(() => {
      const input = document.querySelector("[data-capture-input]");
      input.focus();
      const data = new DataTransfer();
      data.setData("text/plain", "crocin\\nbrush\\n- almonds");
      input.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
      return true;
    })()`);
    assert.equal(await page.evaluate(`document.querySelector("[data-capture-input]").value`), "crocin, brush, almonds", "each line break kept as a comma");
    await page.waitFor(`["Medicines", "Toiletries", "Food & snacks"].every((group) => document.querySelector(".capture-hint__groups")?.textContent.includes(group))`, "The hint names where they will go.");
    await page.evaluate(`document.querySelector("[data-capture]").requestSubmit() ?? true`);
    await page.waitFor(`document.querySelector("[data-capture-input]").value === ""`, "The line is saved.");
    const { items } = await page.stored();
    const group = (name) => items.find((item) => item.name.toLowerCase() === name)?.category;
    assert.deepEqual(["crocin", "brush", "almonds"].map(group), ["Medicines", "Toiletries", "Food & snacks"]);
  });
  test("an unsure group shows a faint ?, Check guesses lets you change it, and the unsorted can be sorted", async () => {
    const { page } = await thingsPage();
    await page.say("brush, flurbo, soap");
    await page.say("zorbax");
    await page.waitFor(`[...document.querySelectorAll(".token")].some((token) => /flurbo/i.test(token.textContent) && token.querySelector(".token__guess"))`, "flurbo, placed by its neighbours, shows a ?");
    assert.equal(await page.evaluate(`[...document.querySelectorAll(".token")].filter((token) => token.querySelector(".token__guess")).map((token) => token.querySelector(".token__name").textContent.toLowerCase()).join()`), "flurbo", "only the unsure one");
    await page.waitFor(`document.querySelector('[data-act="check-guesses"]')?.textContent.trim() === "Check 1 guess" && document.querySelector('[data-act="sort-unsorted"]')?.textContent.trim() === "Sort 1 unsorted"`, "Both offers appear, counted.");
    await page.click('[data-act="check-guesses"]');
    await page.sheetOpen("The guesses open.");
    await page.evaluate(`(() => { const select = document.querySelector('dialog[open] select'); select.value = "Kitchen"; return true; })()`);
    await page.evaluate(`document.querySelector("dialog[open] form").requestSubmit() ?? true`);
    await page.until(async () => (await page.stored()).items.find((item) => item.name.toLowerCase() === "flurbo")?.category === "Kitchen", "The changed group is saved.");
    const flurbo = (await page.stored()).items.find((item) => item.name.toLowerCase() === "flurbo");
    assert.equal(flurbo.guessed, undefined, "and is yours now");
    await page.waitFor(`!document.querySelector('[data-act="check-guesses"]')`, "Nothing left to check.");
    // Nothing fits zorbax yet: the offer says so and changes nothing.
    await page.click('[data-act="sort-unsorted"]');
    await page.waitFor(`document.querySelector(".toast")?.textContent.includes("Nothing fits a group yet")`, "It says nothing fits yet.");
  });
  test("switched off in Settings, new things wait in Miscellaneous; a heading still files them", async () => {
    const { page, trip } = await thingsPage();
    await page.go("#/settings", "settings");
    await page.click('[data-act="grouping"][data-on="no"]');
    await page.waitFor(`document.querySelector('[data-act="grouping"][data-on="no"]')?.getAttribute("aria-checked") === "true"`, "Grouping can be switched off.");
    await page.go(`#/trip/${trip.id}/things`, "trip-section");
    await page.say("almonds, biscuits");
    await page.say("Snacks: chikki");
    const { items } = await page.stored();
    const group = (name) => items.find((item) => item.name.toLowerCase() === name)?.category;
    assert.deepEqual(["almonds", "biscuits", "chikki"].map(group), ["Miscellaneous", "Miscellaneous", "Snacks"]);
  });
});

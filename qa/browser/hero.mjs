// The hero in the real app (HERO.md §12, §13, §19): what can be tapped and what it says, the sun's
// card by touch and by keyboard, a marker opening its day, the fold into the slim card, and the
// choice between the living sky and the simpler one. On the pinned clock: 30 September 2026,
// 09:00 in Kolkata, day 3 of a six-day journey.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { browserFor } from "../support/browser.mjs";
import { away } from "../support/seed.mjs";

const pages = browserFor({ before, after, afterEach });

async function journeyPage(simple = false) {
  const page = await pages.open();
  const { data, trip } = await away();
  await page.seed(data, `#/trip/${trip.id}`, "trip");
  if (simple) {
    await page.go("#/settings", "settings");
    await page.click('[data-act="sky-style"][data-style="simple"]');
    await page.go(`#/trip/${trip.id}`, "trip");
  }
  await page.waitFor(`document.querySelector('.hero [data-hero-act="sun"]')`, "The hero is drawn.");
  return { page, trip };
}

describe("the living sky", () => {
  test("the sun and the bow's markers are buttons that say what they open; the drawing is hidden", async () => {
    const { page } = await journeyPage();
    const names = await page.evaluate(`[...document.querySelectorAll(".hero .hero__hits button")].map((b) => b.getAttribute("aria-label"))`);
    assert.match(names[0], /^The sun\. Sunrise ≈ \d/);
    assert.equal(names.filter((name) => /^Open \w+day, \w+ \d+ in Days$/.test(name)).length, 6, "a marker for each of the six days");
    assert.equal(await page.evaluate(`document.querySelector(".hero__scene").getAttribute("aria-hidden")`), "true");
    assert.match(await page.evaluate(`document.querySelector(".hero .visually-hidden").textContent`), /^The sky over Kolkata now: daylight, the sun \d+° high/);
  });

  test("the picture arrives in turns, on the app's beat, every time; with reduced motion it comes whole", async () => {
    const { page, trip } = await journeyPage();
    // which layers are drawn, the moment the journey page arrives and after its arrival has come to rest
    // and whether the sun rises from where it rose (the opening)
    const arriving = `(async () => {
      location.hash = "#/trip/${trip.id}";
      await new Promise((resolve) => { const look = () => document.querySelector('[data-screen="trip"] .hero') ? resolve() : requestAnimationFrame(look); look(); });
      const shown = () => [...document.querySelectorAll(".hero .hero__layer")].filter((layer) => getComputedStyle(layer).display !== "none").length;
      const first = shown(), all = document.querySelectorAll(".hero .hero__layer").length;
      await new Promise((resolve) => setTimeout(resolve, 300));
      const rising = [...document.querySelectorAll('[data-screen="trip"] .hero__sun > *')].some((part) => part.style.transform);
      await new Promise((resolve) => setTimeout(resolve, 1100));
      return { first, later: shown(), all, rising };
    })()`;
    // moving within the app, as a person does, so the picture is kept between screens
    const toThings = async () => {
      await page.evaluate(`(location.hash = "#/trip/${trip.id}/things", true)`);
      await page.waitFor(`document.querySelector('[data-screen="trip-section"]') && !document.querySelector('[data-screen="trip"]')`, "Things is on screen.");
      await new Promise((resolve) => setTimeout(resolve, 600));
    };
    await toThings();
    const once = await page.evaluate(arriving);
    assert.equal(once.first, 0, "the screen's first frame shows only the sky's colours behind the hero");
    assert.equal(once.later, once.all, "every layer has come once the arrival is over");
    assert.ok(once.all >= 5, "the picture is in layers");
    assert.equal(once.rising, false, "moving between the journey's own panes: no opening");
    // back again: the kept picture arrives the same way
    await toThings();
    assert.deepEqual(await page.evaluate(arriving), once);
    // opened from Home, the journey plays its opening: the sun rises from where it rose
    await page.evaluate(`(location.hash = "#/", true)`);
    await page.waitFor(`document.querySelector('[data-screen="home"]') && !document.querySelector('[data-screen="trip-section"]')`, "Home is on screen.");
    await new Promise((resolve) => setTimeout(resolve, 600));
    assert.equal((await page.evaluate(arriving)).rising, true, "opening the journey from Home plays its opening");
    await page.motion(false);
    await toThings();
    await page.evaluate(`(location.hash = "#/trip/${trip.id}", true)`);
    await page.waitFor(`(() => { const layers = [...document.querySelectorAll('[data-screen="trip"] .hero .hero__layer')]; return layers.length > 0 && layers.every((layer) => getComputedStyle(layer).display !== "none"); })()`, "With reduced motion, the picture comes whole.");
  });

  test("the sun opens its card, which takes the focus; Escape closes it and gives the focus back", async () => {
    const { page } = await journeyPage();
    await page.evaluate(`(() => { const sun = document.querySelector('.hero [data-hero-act="sun"]'); sun.focus(); sun.click(); return true; })()`);
    await page.waitFor(`document.activeElement?.matches('.hero__card[role="dialog"]')`, "The card has the focus.");
    const text = await page.evaluate(`document.querySelector(".hero__card").textContent`);
    assert.match(text, /Sunrise ≈ .* Sunset ≈ /);
    assert.match(text, /Solar noon/);
    assert.match(text, /From the time zone's city, Kolkata/);
    assert.ok(await page.evaluate(`!!document.querySelector(".hero__course")`), "today's course of the sun is drawn while it is open");
    await page.evaluate(`document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })) && true`);
    await page.waitFor(`!document.querySelector(".hero__card") && document.activeElement?.dataset.heroAct === "sun"`, "Escape closes it, and the sun has the focus again.");
  });

  test("a marker opens its day in Days, a past one too", async () => {
    const { page } = await journeyPage();
    await page.evaluate(`document.querySelector('.hero__hit--marker[data-date="2026-09-28"]').click() ?? true`);
    await page.waitFor(`document.querySelector('#chapter-days [aria-selected="true"]')?.dataset.date === "2026-09-28"`, "Days shows the day the marker opened.");
  });

  test("scrolling folds the hero into a slim card that stays at the top; the slim card unfolds it", async () => {
    const { page } = await journeyPage();
    await page.evaluate(`scrollTo(0, 600) ?? true`);
    await page.waitFor(`document.querySelector(".hero").offsetHeight === 64 && getComputedStyle(document.querySelector(".hero__strip")).opacity === "1"`, "The hero is a slim card.");
    assert.ok(await page.evaluate(`Math.round(document.querySelector(".hero").getBoundingClientRect().top) <= 10`), "it stays at the top");
    await page.evaluate(`document.querySelector(".hero__strip").click() ?? true`);
    await page.waitFor(`scrollY === 0 && document.querySelector(".hero").offsetHeight > 300`, "The slim card unfolds the hero.");
  });
});

describe("the simpler sky, chosen in Settings", () => {
  test("Settings switches between the living sky and the simpler one", async () => {
    const page = await pages.open();
    const { data } = await away();
    await page.seed(data, "#/settings", "settings");
    await page.evaluate(`document.querySelector('[data-act="sky-style"][data-style="simple"]').click() ?? true`);
    await page.waitFor(`document.querySelector('[data-act="sky-style"][data-style="simple"]').getAttribute("aria-checked") === "true"`, "Simple is chosen.");
    await page.go("#/", "home");
    await page.waitFor(`document.querySelector('.hero[data-look="simple"]')`, "Home shows the simpler sky.");
    await page.go("#/settings", "settings");
    await page.evaluate(`document.querySelector('[data-act="sky-style"][data-style="living"]').click() ?? true`);
    await page.go("#/", "home");
    await page.waitFor(`document.querySelector('.hero[data-look="living"]')`, "and the living one again.");
  });

  test("it is shorter than it was, and shares the living sky's touch: its sun's card, its description, its fold", async () => {
    const { page } = await journeyPage(true);
    assert.equal(await page.evaluate(`document.querySelector(".hero").dataset.look`), "simple");
    assert.ok(await page.evaluate(`document.querySelector(".hero").offsetHeight <= 280`), "compact");
    assert.match(await page.evaluate(`document.querySelector(".hero .visually-hidden").textContent`), /^The sky over Kolkata now/);
    await page.evaluate(`(() => { const sun = document.querySelector('.hero [data-hero-act="sun"]'); sun.focus(); sun.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); return true; })()`);
    await page.waitFor(`document.activeElement?.matches('.hero__card[role="dialog"]')`, "Enter on its sun opens the same card.");
    await page.evaluate(`document.querySelector(".hero__card-close").click() ?? true`);
    await page.evaluate(`scrollTo(0, 600) ?? true`);
    await page.waitFor(`document.querySelector(".hero").offsetHeight === 64`, "It folds into a slim card too.");
  });
});

describe("the sky of memories", () => {
  test("each journal entry is a star that opens it; the hint steps aside after the first tap, for good", async () => {
    const { memories } = await import("../support/seed.mjs");
    const page = await pages.open();
    const { data, trip } = await memories();
    await page.seed(data, `#/trip/${trip.id}`, "trip");
    await page.waitFor(`document.querySelectorAll('.hero [data-hero-act="star"]').length === 7`, "Six entries and the final reflection are seven stars.");
    const names = await page.evaluate(`[...document.querySelectorAll('.hero [data-hero-act="star"]')].map((b) => b.getAttribute("aria-label"))`);
    assert.match(names[0], /^A memory from \w+day, \w+ \d+\. Read it$/);
    assert.equal(names[6], "Your final reflection. Read it");
    assert.ok(await page.evaluate(`!!document.querySelector(".hero__hint")`), "the hint shows until a star is tapped");
    await page.evaluate(`(() => { const star = document.querySelectorAll('.hero [data-hero-act="star"]')[1]; star.focus(); star.click(); return true; })()`);
    await page.waitFor(`document.activeElement?.matches(".hero__card--memory")`, "The memory's card has the focus.");
    assert.match(await page.evaluate(`document.querySelector(".hero__card").textContent`), /Sunrise from the hill\. Worth the climb\./);
    assert.ok(await page.evaluate(`!document.querySelector(".hero__hint") && localStorage.getItem("ayana.tip.stars") === "seen"`), "the hint has stepped aside for good");
    await page.evaluate(`document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })) && true`);
    await page.waitFor(`!document.querySelector(".hero__card") && document.activeElement?.dataset.heroAct === "star"`, "Escape gives the focus back to the star.");
    await page.reload();
    await page.waitFor(`document.querySelector('.hero [data-hero-act="star"]')`, "The sky of memories again.");
    assert.ok(await page.evaluate(`!document.querySelector(".hero__hint")`), "and no hint");
  });
});

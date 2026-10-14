// Motion that explains and never decorates: a tick springs where the finger is, things
// moving into place settle like a spring, and a journey's cards arrive one after another
// when it is entered. Each plays only when it explains something, finishes within the
// time the app already takes, and stays still with reduced motion.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { browserFor } from "../support/browser.mjs";
import { away, packing } from "../support/seed.mjs";

const pages = browserFor({ before, after, afterEach });

/** Animations now running that swell something past its size: the tick's spring. */
const springs = `document.getAnimations().filter((animation) => animation.effect?.getKeyframes?.().some((frame) => /scale\\((1\\.[0-9]+)\\)/.test(String(frame.transform)))).map((animation) => animation.effect.target.className.baseVal ?? animation.effect.target.className)`;

async function things(options) {
  const page = await pages.open(options);
  const { data, trip } = await packing();
  await page.seed(data, `#/trip/${trip.id}/things`, "trip-section");
  return page;
}

describe("a tick springs where the finger is", () => {
  test("ticking a thing springs its mark; unticking, and opening the page, do not", async () => {
    const page = await things();
    assert.deepEqual(await page.evaluate(springs), [], "nothing springs when the page opens");
    await page.click(".spread .token[data-thing]:not(.is-done)");
    assert.deepEqual(await page.evaluate(springs), ["token__mark"], "the tick's mark springs, once");
    await page.settle();
    await page.click(".spread .token[data-thing].is-done");
    assert.deepEqual(await page.evaluate(springs), [], "unticking does not");
  });

  test("ticking a group springs its ring", async () => {
    const page = await things();
    await page.click('.pouch:not(.is-complete) [data-act="group-toggle"]');
    assert.equal((await page.evaluate(springs)).length, 1);
  });

  test("with reduced motion, nothing springs", async () => {
    const page = await things({ reducedMotion: true });
    await page.click(".spread .token[data-thing]:not(.is-done)");
    assert.deepEqual(await page.evaluate(springs), []);
  });
});

describe("things moving into place settle like a spring", () => {
  test("a move overshoots a little and comes to rest", async () => {
    const page = await things({ instrument: `window.__moveEasings = [];
      const animateMove = Element.prototype.animate;
      Element.prototype.animate = function (frames, options) {
        if (typeof options?.easing === "string" && options.easing.startsWith("linear(")) window.__moveEasings.push(options.easing);
        return animateMove.call(this, frames, options);
      };` });
    await page.evaluate(`(window.__moveEasings.length = 0, true)`);
    await page.click('[data-act="mode"][data-mode="away"]');
    await page.waitFor(`window.__moveEasings.length > 0`, "Moving things starts a spring animation.");
    const easings = await page.evaluate(`[...new Set(window.__moveEasings)]`);
    assert.equal(easings.length, 1, "moves share one spring");
    // The browser writes each stop as "value position%"; the value comes first.
    const values = easings[0].replace(/^linear\(|\)$/g, "").split(",").map((stop) => Number.parseFloat(stop));
    assert.ok(Math.max(...values) > 1 && Math.max(...values) <= 1.03 && values.at(-1) === 1, "a slight overshoot, ending at rest");
  });
});

describe("a journey's cards arrive when it is entered", () => {
  // Cards that arrive are recorded as they start, so the check doesn't race their end.
  const instrument = `window.__arrivals = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      if (this.classList.contains("chapter") && Array.isArray(frames) && frames[0]?.opacity === 0) {
        window.__arrivals.push({ card: this.className, top: this.getBoundingClientRect().top, delay: options?.delay ?? 0, end: (options?.delay ?? 0) + (options?.duration ?? 0) });
      }
      return animate.call(this, frames, options);
    };`;
  const arrivals = "window.__arrivals.splice(0)";

  for (const device of ["phone", "tablet"]) {
    test(`from Home, the cards in view arrive one after another, within the page transition, and only the first time (${device})`, async () => {
      const page = await pages.open({ device, instrument });
      const { data, trip } = await away();
      await page.seed(data);
      await page.click(`a[href="#/trip/${trip.id}"]`);
      await page.waitFor(`document.querySelector('[data-screen="trip"]')`, "The journey opens.");
      const transition = await page.evaluate(`Math.max(0, ...document.getAnimations().filter((animation) => String(animation.effect?.pseudoElement ?? "").startsWith("::view-transition")).map((animation) => animation.effect.getComputedTiming().endTime))`);
      const cards = await page.evaluate(arrivals);
      const inView = await page.evaluate(`[...document.querySelectorAll(".chapter")].filter((card) => card.getBoundingClientRect().top < innerHeight).length`);
      assert.ok(cards.length >= 1 && cards.length <= Math.min(4, inView), `the cards in view arrive, a few at most (${cards.length} of ${inView} in view)`);
      assert.ok(cards.every((card) => card.top < innerHeightOf(device)), "only cards in view");
      if (inView > 1) assert.ok(cards.length > 1, "with several in view, several arrive");
      assert.ok(cards.every((card, index) => index === 0 || card.delay > cards[index - 1].delay), "one after another");
      if (transition > 0) assert.ok(Math.max(...cards.map((card) => card.end)) <= transition, `all within the page transition (${Math.max(...cards.map((card) => card.end))}ms of ${transition}ms)`);
      await page.settle();
      await page.go("#/", "home");
      await page.click(`a[href="#/trip/${trip.id}"]`);
      await page.waitFor(`document.querySelector('[data-screen="trip"]')`, "The journey opens again.");
      assert.deepEqual(await page.evaluate(arrivals), [], "the second time, it simply opens");
    });
  }

  test("going back to a journey from one of its pages, the cards are simply there", async () => {
    const page = await pages.open({ instrument });
    const { data, trip } = await away();
    await page.seed(data, `#/trip/${trip.id}/things`, "trip-section");
    await page.go(`#/trip/${trip.id}`, "trip");
    assert.deepEqual(await page.evaluate(arrivals), []);
  });

  test("with reduced motion, the cards are simply there", async () => {
    const page = await pages.open({ instrument, reducedMotion: true });
    const { data, trip } = await away();
    await page.seed(data);
    await page.click(`a[href="#/trip/${trip.id}"]`);
    await page.waitFor(`document.querySelector('[data-screen="trip"]')`, "The journey opens.");
    assert.deepEqual(await page.evaluate(arrivals), []);
  });
});

const innerHeightOf = (device) => ({ phone: 844, tablet: 1194 })[device];

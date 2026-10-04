/**
 * Performance, measured in the real app with the CPU slowed 4× to stand in for an ordinary
 * phone, on a journey under way (seeded, so every run measures the same thing).
 *
 * Budgets are of two kinds. Exact ones hold on any machine: a tap shows in the frame it
 * happens in, touches only a few database stores, and motion starts exactly where things
 * were. Timed ones (milliseconds, long tasks) depend on the machine, so a shared CI runner
 * gets slack: AYANA_PERF_SLACK, or 3 when CI is set, else 1.
 */
import assert from "node:assert/strict";
import { after, afterEach, before, test } from "node:test";
import { browserFor } from "../support/browser.mjs";
import { away, heavy } from "../support/seed.mjs";

const RATE = 4;
const SLACK = Number(process.env.AYANA_PERF_SLACK ?? (process.env.CI ? 3 : 1));
const pages = browserFor({ before, after, afterEach });
const report = [];
after(() => console.log(`Performance at ${RATE}× slower CPU${SLACK !== 1 ? `, timed budgets ×${SLACK}` : ""}:\n  ${report.join("\n  ")}`));

// Counts database transactions and long tasks from the first script on every page.
const instrument = `
  window.__perf = { tx: 0, long: [] };
  const transaction = IDBDatabase.prototype.transaction;
  IDBDatabase.prototype.transaction = function (...args) { window.__perf.tx += 1; return transaction.apply(this, args); };
  try { new PerformanceObserver((list) => { for (const entry of list.getEntries()) window.__perf.long.push(Math.round(entry.duration)); }).observe({ type: "longtask", buffered: true }); } catch {}
`;

/** Exact budgets hold as given; timed ones ("ms", "long") get the runner's slack. */
function budget(label, value, limit, unit) {
  const allowed = unit === "ms" ? Math.round(limit * SLACK) : unit === "long" ? limit + SLACK - 1 : limit;
  report.push(`${label.padEnd(50)} ${String(value).padStart(5)} ${unit.padEnd(4)} (budget ${allowed}${allowed !== limit ? `, ${limit} on a quiet machine` : ""})`);
  assert.ok(value <= allowed, `${label}: ${value} ${unit}, over the budget of ${allowed}.`);
}

async function journey() {
  const page = await pages.open({ instrument });
  const { data, trip } = await away();
  await page.seed(data, `#/trip/${trip.id}`, "trip");
  // Measure a quiet page: the snapshot taken after opening, and any other work, is done.
  await page.until(async () => {
    const before = await page.evaluate("window.__perf.tx");
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return before === await page.evaluate("window.__perf.tx");
  }, "The page goes quiet.", 20_000);
  await page.raw("Emulation.setCPUThrottlingRate", { rate: RATE });
  const reset = () => page.evaluate(`(window.__perf.tx = 0, window.__perf.long = [], true)`);
  const counters = () => page.evaluate(`({ tx: window.__perf.tx, longest: Math.max(0, ...window.__perf.long), long: window.__perf.long.length })`);
  const quiet = () => new Promise((resolve) => setTimeout(resolve, 900));
  /** A tap, timed from the click to the frame its result is on screen ("0 frames": the same task). */
  const tap = async (label, selector, shown) => {
    await reset();
    const frames = await page.evaluate(`(async () => {
      document.querySelector(${JSON.stringify(selector)}).click();
      if (${shown}) return 0;
      for (let frame = 1; frame <= 30; frame += 1) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        if (${shown}) return frame;
      }
      return 99;
    })()`);
    await quiet();
    const { tx, longest } = await counters();
    budget(`${label}: frames until it shows`, frames, 0, "fr");
    budget(`${label}: database transactions`, tx, 6, "tx");
    budget(`${label}: longest long task after`, longest, 90, "ms");
  };
  return { page, trip, reset, counters, tap };
}

test("taps on the journey show in the same frame, and an idle page stays idle", async () => {
  const { page, tap, reset, counters } = await journey();
  await tap("Keep a habit", '#chapter-rhythm [data-act="habit"]', `document.querySelector('#chapter-rhythm [data-act="habit"]').getAttribute("aria-pressed") === "true"`);
  await tap("Tick a plan", '#chapter-days [data-act="complete"]', `document.querySelector('#chapter-days [data-act="complete"]').getAttribute("aria-pressed") === "true"`);
  await reset();
  await new Promise((resolve) => setTimeout(resolve, 2500));
  budget("Idle journey: long tasks in 2.5 s", (await counters()).long, 0, "long");
  assert.ok(page);
});

test("changing page is quick (the work alone, with motion off)", async () => {
  const { page, trip } = await journey();
  await page.motion(false);
  const change = async (label, hash, ready, limit = 160) => {
    const time = await page.evaluate(`(async () => {
      const start = performance.now();
      location.hash = ${JSON.stringify(hash)};
      while (!(${ready})) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        if (performance.now() - start > 5000) return 9999;
      }
      return Math.round(performance.now() - start);
    })()`);
    budget(`${label}: ready`, time, limit, "ms");
    await new Promise((resolve) => setTimeout(resolve, 500));
  };
  const things = `document.querySelector('[data-screen="trip-section"] .spread .token')`;
  // The first visit reads the belongings for the first time; later visits are remembered.
  await change("Journey → Things (first visit)", `#/trip/${trip.id}/things`, things, 260);
  await change("Things → Journey", `#/trip/${trip.id}`, `document.querySelector('[data-screen="trip"] #chapter-days')`);
  await change("Journey → Home", "#/", `document.querySelector('[data-screen="home"] .tile')`);
  await change("Home → Things", `#/trip/${trip.id}/things`, things);
});

test("switching the moment moves things from exactly where they were; taps on things show at once", async () => {
  const { page, trip, tap } = await journey();
  await page.go(`#/trip/${trip.id}/things`, "trip-section");
  await page.click('[data-act="mode"][data-mode="pack"]');
  await page.settle();
  // Frozen at their first frame, everything that moves must sit exactly where it was.
  const { misplaced, moving } = await page.evaluate(`(async () => {
    const before = new Map([...document.querySelectorAll("[data-key]")].map((element) => [element.dataset.key, element.getBoundingClientRect()]));
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) { const animation = animate.apply(this, args); animation.pause(); animation.currentTime = 0; return animation; };
    document.querySelector('[data-act="mode"][data-mode="away"]').click();
    await new Promise((resolve) => setTimeout(resolve, 600));
    Element.prototype.animate = animate;
    let misplaced = 0, moving = 0;
    for (const element of document.querySelectorAll("[data-key]")) {
      const was = before.get(element.dataset.key);
      if (!was) continue;
      if (element.getAnimations().length) moving += 1;
      const now = element.getBoundingClientRect();
      if (now.bottom > 0 && now.top < innerHeight && Math.max(Math.abs(now.left - was.left), Math.abs(now.top - was.top)) > 1.5) misplaced += 1;
    }
    document.getAnimations().forEach((animation) => animation.finish());
    return { misplaced, moving };
  })()`);
  assert.ok(moving > 0, "switching the moment moves things");
  budget("Switch moment: things out of place at first frame", misplaced, 0, "");
  await page.click('[data-act="mode"][data-mode="pack"]');
  await page.settle();
  await tap("Tick a thing", '.spread .token[data-act="toggle"]:not(.is-done)', `document.querySelector('.spread .token[data-act="toggle"][aria-pressed="true"]')`);
  await tap("Tick a whole group", '.pouch:not(.is-complete) [data-act="group-toggle"]', `document.querySelector('.pouch.is-complete')`);
});

test("opening the app puts the first screen on stage quickly", async () => {
  const { page } = await journey();
  await page.go("#/", "home");
  await page.reload();
  await page.waitFor(`Boolean(document.querySelector('[data-screen="home"] .tile'))`, "Home comes back after a reload.");
  const opened = await page.evaluate(`Math.round(performance.getEntriesByType("mark").find((mark) => mark.name === "ayana:first-screen")?.startTime ?? 9999)`);
  budget("Open the app: first screen on stage", opened, 900, "ms");
});

// A keystroke shows its letter in its own task (the input event's); the hint is read and drawn once typing
// pauses for a beat, in a task of its own, so each is timed alone. On an ordinary phone a frame is 16.7 ms:
// the median hint fits one, the 95th percentile about one and a half; a keystroke takes next to nothing.
test("typing in the + bar: a keystroke shows at once, and its hint after a pause fits a frame, on a journey of 1,000 records", async () => {
  const page = await pages.open({ instrument });
  const { data, trip } = await heavy();
  await page.seed(data, `#/trip/${trip.id}`, "trip");
  // Opening the bar loads the word meanings and indexes the journey's records: once, before typing.
  await page.evaluate(`(document.querySelector("[data-capture-input]").focus(), true)`);
  await page.until(() => page.evaluate("Boolean(globalThis.AYANA_MEANING)"), "The word meanings load.", 20_000);
  await new Promise((resolve) => setTimeout(resolve, 1500));
  await page.raw("Emulation.setCPUThrottlingRate", { rate: RATE });
  const lines = [
    "dinner 8pm tomorrow", "₹450 taxi", "call the bank friday", "packed phone charger", "met Lakshmi at the homestay",
    "spent 300 on lunch yesterday", "toothbrush toothpaste phone charger 3 shirts socks belt", "what's tomorrow",
    "meet Ravi at the station friday 5pm, remind me 30 min before", "Toiletries: toothbrush, paste, razor?",
    "okay so I need to pack three shirts two pairs of jeans my charger and the power bank", "hope to see the sunrise",
  ];
  // Each keystroke as the browser delivers it: the line so far and its input event; then, as if typing paused
  // there, the hint it waits to draw (held back from the timer it would wait on, and run at once).
  const { keys, hints } = await page.evaluate(`(() => {
    const input = document.querySelector("[data-capture-input]");
    const keys = [], hints = [], waiting = [], timer = window.setTimeout;
    window.setTimeout = (work, wait, ...rest) => (wait > 0 && wait <= 400 ? waiting.push(() => work(...rest)) : timer(work, wait, ...rest));
    try {
      for (const line of ${JSON.stringify(lines)}) {
        for (let end = 1; end <= line.length; end += 1) {
          input.value = line.slice(0, end);
          waiting.length = 0;
          let start = performance.now();
          input.dispatchEvent(new Event("input", { bubbles: true }));
          keys.push(performance.now() - start);
          const paint = waiting.pop();
          waiting.length = 0;
          start = performance.now();
          paint?.();
          hints.push(performance.now() - start);
        }
      }
    } finally { window.setTimeout = timer; }
    return { keys: keys.sort((a, b) => a - b), hints: hints.sort((a, b) => a - b) };
  })()`);
  const at = (times, share) => Math.round(times[Math.min(times.length - 1, Math.floor(share * times.length))] * 10) / 10;
  budget(`A keystroke, 95th percentile (of ${keys.length})`, at(keys, 0.95), 2, "ms");
  budget(`Its hint after a pause, median`, at(hints, 0.5), 10, "ms");
  budget("Its hint after a pause, 95th percentile", at(hints, 0.95), 25, "ms");
});

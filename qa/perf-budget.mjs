/**
 * Performance budgets, measured in a real browser with the CPU slowed 4× to stand in
 * for an ordinary phone. Every tap must show in the same frame, touch only a handful of
 * database stores, and never hold the main thread long; an idle page must stay idle;
 * changing page must be quick. Run with `npm run qa:perf`.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { spawn, spawnSync } from "node:child_process";


const candidates = [
  process.env.CHROME_BIN,
  "google-chrome",
  "google-chrome-stable",
  "chromium",
  "chromium-browser",
].filter(Boolean);

const findBrowser = () => {
  for (const candidate of candidates) {
    const probe = spawnSync(candidate, ["--version"], { encoding: "utf8" });
    if (probe.status === 0) return candidate;
  }
  throw new Error("A Chromium/Chrome executable is required for browser QA.");
};

const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const rootPath = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const appUrl = pathToFileURL(path.join(rootPath, "index.html")).href;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "ayana-perf-qa-"));
const browser = findBrowser();

let checks = 0;
const check = (condition, message) => {
  assert.ok(condition, message);
  checks += 1;
};

const browserProcess = spawn(
  browser,
  [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--disable-dev-shm-usage",
    "--allow-file-access-from-files",
    `--user-data-dir=${profile}`,
    "--remote-debugging-port=0",
    "about:blank",
  ],
  { stdio: ["ignore", "ignore", "pipe"] },
);

const devToolsUrl = await new Promise((resolve, reject) => {
  let stderr = "";
  const timeout = setTimeout(() => {
    reject(new Error(`Chrome did not expose a DevTools endpoint. stderr: ${stderr}`));
  }, 15_000);

  browserProcess.stderr.setEncoding("utf8");
  browserProcess.stderr.on("data", (chunk) => {
    stderr += chunk;
    const match = /DevTools listening on (ws:\/\/[^\s]+)/.exec(stderr);
    if (!match?.[1]) return;
    clearTimeout(timeout);
    resolve(match[1]);
  });
  browserProcess.once("exit", (code) => {
    clearTimeout(timeout);
    reject(new Error(`Chrome exited before browser QA connected (code ${code}). stderr: ${stderr}`));
  });
});

if (typeof WebSocket !== "function") {
  browserProcess.kill("SIGTERM");
  throw new Error("Node WebSocket support is required; run this QA with --experimental-websocket on Node 20.");
}

const socket = new WebSocket(devToolsUrl);
await new Promise((resolve, reject) => {
  const timeout = setTimeout(() => reject(new Error("Timed out connecting to Chrome DevTools.")), 10_000);
  socket.onopen = () => {
    clearTimeout(timeout);
    resolve();
  };
  socket.onerror = () => {
    clearTimeout(timeout);
    reject(new Error("Chrome DevTools WebSocket connection failed."));
  };
});

let nextId = 1;
const pending = new Map();

socket.onmessage = (event) => {
  const message = JSON.parse(String(event.data));
  if (!message.id) return;
  const waiter = pending.get(message.id);
  if (!waiter) return;
  pending.delete(message.id);
  if (message.error) {
    waiter.reject(new Error(`${message.error.message} (${message.error.code})`));
  } else {
    waiter.resolve(message.result ?? {});
  }
};

const send = (method, params = {}, sessionId) => {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({
      id,
      method,
      params,
      ...(sessionId ? { sessionId } : {}),
    }));
  });
};

const evaluateFor = async (sessionId, expression) => {
  const response = await send(
    "Runtime.evaluate",
    {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    },
    sessionId,
  );
  if (response.exceptionDetails) {
    throw new Error(
      response.exceptionDetails.exception?.description
        ?? response.exceptionDetails.text
        ?? "Browser evaluation failed.",
    );
  }
  return response.result?.value;
};

const target = await send("Target.createTarget", { url: "about:blank" });
const attached = await send("Target.attachToTarget", { targetId: target.targetId, flatten: true });
const sessionId = attached.sessionId;
await send("Page.enable", {}, sessionId);
await send("Runtime.enable", {}, sessionId);

await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, sessionId);
// Count database work and long tasks from the first script on every page.
await send("Page.addScriptToEvaluateOnNewDocument", { source: `
  window.__perf = { tx: 0, long: [] };
  const transaction = IDBDatabase.prototype.transaction;
  IDBDatabase.prototype.transaction = function (...args) { window.__perf.tx += 1; return transaction.apply(this, args); };
  try { new PerformanceObserver((list) => { for (const entry of list.getEntries()) window.__perf.long.push(Math.round(entry.duration)); }).observe({ type: "longtask", buffered: true }); } catch {}
` }, sessionId);


const waitFor = async (expression, message, timeout = 15_000) => {
  const deadline = Date.now() + timeout;
  let value;
  while (Date.now() < deadline) {
    value = await evaluateFor(sessionId, expression);
    if (value) break;
    await delay(80);
  }
  check(Boolean(value), message);
  return value;
};
const js = (value) => JSON.stringify(value);
const day = (offset) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return date.toISOString().slice(0, 10);
};
const capture = async (text) => {
  await evaluateFor(sessionId, `(() => {
    const input = document.querySelector("[data-capture-input]");
    input.focus();
    input.value = ${js(text)};
    input.dispatchEvent(new Event("input", { bubbles: true }));
    document.querySelector("[data-capture]").requestSubmit();
    return true;
  })()`);
  await delay(350);
};
const reset = () => evaluateFor(sessionId, `(() => { window.__perf.tx = 0; window.__perf.long = []; return true; })()`);
const counters = () => evaluateFor(sessionId, `({ tx: window.__perf.tx, longest: Math.max(0, ...window.__perf.long), long: window.__perf.long.length })`);
const results = [];
/**
 * Budgets are of two kinds. Exact ones (frames until a tap shows, stores touched, things out
 * of place) hold on any machine. Timed ones (milliseconds, long tasks) depend on the machine,
 * so a shared CI runner gets slack: AYANA_PERF_SLACK, or 3 when CI is set, else 1.
 */
const SLACK = Number(process.env.AYANA_PERF_SLACK ?? (process.env.CI ? 3 : 1));
const budget = (label, value, limit, unit = "ms") => {
  const timed = unit === "ms" || unit === "long";
  const allowed = !timed ? limit : unit === "ms" ? Math.round(limit * SLACK) : limit + SLACK - 1;
  results.push(`${label.padEnd(50)} ${String(value).padStart(5)} ${unit.padEnd(4)} (budget ${allowed}${allowed !== limit ? `, ${limit} on a quiet machine` : ""})`);
  check(value <= allowed, `${label}: ${value} ${unit} is within the budget of ${allowed}.`);
};

/**
 * A tap is timed from the click to the first moment the result is on screen. "0 frames"
 * means it changed within the same task as the tap, so it is painted in the very next frame.
 */
const tap = async (label, selector, shown) => {
  await reset();
  const frames = await evaluateFor(sessionId, `(async () => {
    const element = document.querySelector(${js(selector)});
    if (!element) return -1;
    element.click();
    if (${shown}) return 0;
    for (let frame = 1; frame <= 30; frame += 1) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      if (${shown}) return frame;
    }
    return 99;
  })()`);
  await delay(900);
  const { tx, longest } = await counters();
  budget(`${label}: frames until it shows`, frames, 0, "fr");
  budget(`${label}: database reads and writes`, tx, 6, "tx");
  // Long tasks are the ones over 50 ms; 0 means none.
  budget(`${label}: longest long task after`, longest, 90);
};

const RATE = 4;
try {
  // A lived-in journey: things in groups, a habit, a few plans.
  await send("Page.navigate", { url: `${appUrl}#/` }, sessionId);
  await waitFor(`Boolean(document.querySelector('[data-act="new-trip"]'))`, "Home is ready.");
  await evaluateFor(sessionId, `document.querySelector('[data-act="new-trip"]').click() ?? true`);
  await waitFor(`document.querySelector("dialog.sheet[open] [data-trip-form]")`, "The journey sheet opens.");
  await evaluateFor(sessionId, `(() => {
    const form = document.querySelector("[data-trip-form]");
    form.elements.namedItem("name").value = "Perf journey";
    form.elements.namedItem("startDate").value = ${js(day(-2))};
    form.elements.namedItem("endDate").value = ${js(day(3))};
    form.requestSubmit();
    return true;
  })()`);
  await waitFor(`document.title === "Perf journey · Ayana"`, "The journey opens.");
  const tripId = await evaluateFor(sessionId, `location.hash.split("/")[2]`);
  for (const line of [
    "Clothes: 3 t-shirts, 2 shorts, socks, hat, rain jacket, sandals",
    "Toiletries: toothbrush, paste, sunscreen, cream, razor",
    "Electronics: phone charger, power bank, earphones, adapter",
    "Documents: passport, cash, tickets",
    "dinner at the river 8pm tomorrow",
    "coracle ride tomorrow 9am",
    "call the homestay",
  ]) await capture(line);
  await waitFor(`Boolean(document.querySelector('[data-form="rhythm"]'))`, "The rhythm line is ready.");
  await evaluateFor(sessionId, `(() => {
    const form = document.querySelector('[data-form="rhythm"]');
    form.querySelector("input").value = "stretch daily";
    form.requestSubmit();
    return true;
  })()`);
  await waitFor(`Boolean(document.querySelector('#chapter-rhythm [data-act="habit"]'))`, "A habit is on the journey.");
  await delay(600);

  await send("Emulation.setCPUThrottlingRate", { rate: RATE }, sessionId);

  // Taps on the journey.
  await tap("Tick a habit", '#chapter-rhythm [data-act="habit"]', `document.querySelector('#chapter-rhythm [data-act="habit"]').getAttribute("aria-pressed") === "true"`);
  await tap("Tick a plan", '#chapter-days [data-act="complete"]', `document.querySelector('#chapter-days [data-act="complete"]').getAttribute("aria-pressed") === "true"`);

  // An idle journey page: the sky keeps moving, the main thread stays free.
  await reset();
  await delay(2500);
  const idle = await counters();
  budget("Idle journey: long tasks in 2.5 s", idle.long, 0, "long");

  // Changing page, without the transition's own animation (reduced motion), is only the work.
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] }, sessionId);
  const change = async (label, hash, ready, limit = 160) => {
    const time = await evaluateFor(sessionId, `(async () => {
      const start = performance.now();
      location.hash = ${js(hash)};
      while (!(${ready})) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        if (performance.now() - start > 5000) return 9999;
      }
      return Math.round(performance.now() - start);
    })()`);
    budget(`${label}: ready`, time, limit);
    await delay(500);
  };
  // The first visit reads the belongings for the first time; later visits are remembered.
  await change("Journey → Things (first visit)", `#/trip/${tripId}/things`, `document.querySelector('[data-screen="trip-section"] .spread .token')`, 260);
  await change("Things → Journey", `#/trip/${tripId}`, `document.querySelector('[data-screen="trip"] #chapter-days')`);
  await change("Journey → Home", "#/", `document.querySelector('[data-screen="home"] .tile')`);
  await change("Home → Things", `#/trip/${tripId}/things`, `document.querySelector('[data-screen="trip-section"] .spread .token')`);
  await send("Emulation.setEmulatedMedia", { features: [] }, sessionId);

  // Taps on the Things page.
  await evaluateFor(sessionId, `document.querySelector('[data-act="mode"][data-mode="pack"]')?.click() ?? true`);
  await delay(700);
  // Motion continuity: frozen at its first frame, everything that moves sits exactly where it was.
  const continuity = await evaluateFor(sessionId, `(async () => {
    const before = new Map([...document.querySelectorAll("[data-key]")].map((element) => [element.dataset.key, element.getBoundingClientRect()]));
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) { const animation = animate.apply(this, args); animation.pause(); animation.currentTime = 0; return animation; };
    document.querySelector('[data-act="mode"][data-mode="away"]').click();
    await new Promise((resolve) => setTimeout(resolve, 600));
    Element.prototype.animate = animate;
    let misplaced = 0;
    let moving = 0;
    for (const element of document.querySelectorAll("[data-key]")) {
      const was = before.get(element.dataset.key);
      if (!was) continue;
      if (element.getAnimations().length) moving += 1;
      const now = element.getBoundingClientRect();
      if (now.bottom > 0 && now.top < innerHeight && Math.max(Math.abs(now.left - was.left), Math.abs(now.top - was.top)) > 1.5) misplaced += 1;
    }
    document.getAnimations().forEach((animation) => animation.finish());
    document.querySelector('[data-act="mode"][data-mode="pack"]').click();
    await new Promise((resolve) => setTimeout(resolve, 700));
    return { misplaced, moving };
  })()`);
  check(continuity.moving > 0, "Switching the moment moves things.");
  budget("Switch moment: things out of place at first frame", continuity.misplaced, 0, "");
  await tap("Tick a thing", '.spread .token[data-act="toggle"]:not(.is-done)', `document.querySelector('.spread .token[data-act="toggle"][aria-pressed="true"]')`);
  await tap("Tick a whole group", '.pouch:not(.is-complete) [data-act="group-toggle"]', `document.querySelector('.pouch.is-complete')`);

  // Opening the app.
  const startup = await evaluateFor(sessionId, `(async () => {
    location.hash = "#/";
    await new Promise((resolve) => setTimeout(resolve, 300));
    return true;
  })()`);
  check(startup, "Home before reload.");
  await send("Page.reload", {}, sessionId);
  await waitFor(`Boolean(document.querySelector('[data-screen="home"] .tile'))`, "Home comes back after a reload.");
  const opened = await evaluateFor(sessionId, `(() => {
    const at = performance.getEntriesByType("mark").find((mark) => mark.name === "ayana:first-screen");
    return at ? Math.round(at.startTime) : 9999;
  })()`);
  budget("Open the app: first screen on stage", opened, 900);
} finally {
  try {
    await send("Target.closeTarget", { targetId: target.targetId });
  } catch {
    // Browser shutdown below is authoritative.
  }
  socket.close();
  const browserExited = new Promise((resolve) => {
    if (browserProcess.exitCode !== null) {
      resolve();
      return;
    }
    browserProcess.once("exit", resolve);
  });
  browserProcess.kill("SIGTERM");
  await Promise.race([browserExited, delay(3_000)]);
  for (let attempt = 0; attempt < 8; attempt += 1) {
    try {
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 2, retryDelay: 100 });
      break;
    } catch (error) {
      if (attempt === 7) throw error;
      await delay(150);
    }
  }
}

console.log(`Performance at ${RATE}× slower CPU${SLACK !== 1 ? `, timed budgets ×${SLACK}` : ""}:\n  ${results.join("\n  ")}`);
console.log(`PASS: ${checks} performance budget checks`);

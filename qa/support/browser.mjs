/**
 * Driving the real app in headless Chromium, opened straight from index.html, over the
 * DevTools protocol (no test libraries).
 *
 * Every page opens in its own browser context, so its storage starts empty, and runs on a
 * pinned clock and time zone, so what it shows never depends on the day the tests run.
 * Data can be seeded directly (see seed.mjs) instead of being clicked into place.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { spawn, spawnSync } from "node:child_process";
import { Data } from "./app.mjs";
import { serveApp } from "./http.mjs";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
export const appUrl = process.env.AYANA_QA_HTTP === "1" ? await serveApp(root) : pathToFileURL(path.join(root, "index.html")).href;
const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

/** The moment every page lives in, unless a test asks for another: a Wednesday morning in Kolkata. */
export const CLOCK = "2026-09-30T09:00:00+05:30";
export const TIME_ZONE = "Asia/Kolkata";

export const DEVICES = {
  phone: { width: 390, height: 844, deviceScaleFactor: 2, mobile: true, touch: true },
  tablet: { width: 834, height: 1194, deviceScaleFactor: 2, mobile: true, touch: true },
  desktop: { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false, touch: false },
};

function findChrome() {
  for (const candidate of [process.env.CHROME_BIN, "google-chrome", "google-chrome-stable", "chromium", "chromium-browser"].filter(Boolean)) {
    if (spawnSync(candidate, ["--version"], { encoding: "utf8" }).status === 0) return candidate;
  }
  throw new Error("A Chromium or Chrome executable is needed; set CHROME_BIN.");
}

/** Starts Chromium. Call `close()` when done (a test's `after`). */
export async function openBrowser() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "ayana-qa-"));
  const chrome = spawn(findChrome(), [
    "--headless=new", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", "--allow-file-access-from-files",
    "--hide-scrollbars", "--font-render-hinting=none", "--force-color-profile=srgb", `--user-data-dir=${profile}`, "--remote-debugging-port=0", "about:blank",
  // In its own process group, so closing stops Chrome's helper processes too.
  ], { stdio: ["ignore", "ignore", "pipe"], detached: true });
  const endpoint = await new Promise((resolve, reject) => {
    let output = "";
    const timer = setTimeout(() => reject(new Error(`Chromium did not start: ${output}`)), 15_000);
    chrome.stderr.setEncoding("utf8");
    chrome.stderr.on("data", (chunk) => {
      output += chunk;
      const match = /DevTools listening on (ws:\/\/\S+)/.exec(output);
      if (match) { clearTimeout(timer); resolve(match[1]); }
    });
    chrome.once("exit", (code) => { clearTimeout(timer); reject(new Error(`Chromium exited (${code}): ${output}`)); });
  });
  const socket = new WebSocket(endpoint);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = () => reject(new Error("Could not reach Chromium.")); });

  let nextId = 1;
  const pending = new Map();
  const listeners = new Set();
  socket.onmessage = (event) => {
    const message = JSON.parse(String(event.data));
    if (!message.id) { listeners.forEach((listener) => listener(message)); return; }
    const waiter = pending.get(message.id);
    if (!waiter) return;
    pending.delete(message.id);
    if (message.error) waiter.reject(new Error(`${message.error.message} (${message.method ?? ""})`));
    else waiter.resolve(message.result ?? {});
  };
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });

  return {
    send,
    /** A fresh page: its own storage, a pinned clock and time zone, sized as `device`. */
    async page(options = {}) {
      const { browserContextId } = await send("Target.createBrowserContext", { disposeOnDetach: true });
      const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId });
      const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
      const page = new Page(send, sessionId, browserContextId, listeners);
      await page.start(options);
      return page;
    },
    /** Another tab beside `of`, sharing its storage, as a second tab of the same app would. */
    async tab(of, options = {}) {
      const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId: of.contextId });
      const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
      const page = new Page(send, sessionId, of.contextId, listeners);
      await page.start(options);
      return page;
    },
    async close() {
      try { socket.close(); } catch { /* Closing anyway. */ }
      // Stop the whole group, wait until Chrome has really gone (it keeps writing to its
      // profile until then), and only then remove the profile.
      const exited = new Promise((resolve) => (chrome.exitCode !== null || chrome.signalCode !== null ? resolve() : chrome.once("exit", resolve)));
      const stop = (signal) => { try { process.kill(-chrome.pid, signal); } catch { /* Already gone. */ } };
      stop("SIGTERM");
      if (await Promise.race([exited.then(() => true), delay(5_000).then(() => false)]) === false) {
        stop("SIGKILL");
        await exited;
      }
      stop("SIGKILL");
      await delay(100);
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    },
  };
}

const js = (value) => JSON.stringify(value);

/**
 * Where to find an element: a CSS selector, or `[selector, text]` for the first match
 * whose text includes `text`. Found afresh each time, since the app re-renders freely.
 */
export function find(target) {
  if (typeof target === "string") return `document.querySelector(${js(target)})`;
  const [selector, text] = target;
  return `[...document.querySelectorAll(${js(selector)})].find((node) => node.textContent.includes(${js(text)}))`;
}

export class Page {
  constructor(send, sessionId, contextId, listeners) {
    this.raw = (method, params = {}) => send(method, params, sessionId);
    this.browser = send;
    this.contextId = contextId;
    this.sessionId = sessionId;
    this.errors = [];
    listeners.add((message) => {
      if (message.sessionId !== sessionId) return;
      if (message.method === "Runtime.exceptionThrown") this.errors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
    });
  }

  async start({ device = "phone", clock = CLOCK, timeZone = TIME_ZONE, reducedMotion = false, instrument = "" } = {}) {
    await this.raw("Page.enable");
    await this.raw("Runtime.enable");
    await this.raw("Emulation.setTimezoneOverride", { timezoneId: timeZone });
    // The clock runs, from the pinned moment: dates are fixed, timers and animations are real.
    await this.raw("Page.addScriptToEvaluateOnNewDocument", { source: `(() => {
      const offset = ${new Date(clock).getTime()} - Date.now();
      const Real = Date;
      class Pinned extends Real {
        constructor(...args) { if (args.length === 0) super(Real.now() + offset); else super(...args); }
        static now() { return Real.now() + offset; }
      }
      globalThis.Date = Pinned;
      // The app reads the clock through Temporal: its Now runs from the same pinned moment. (Ayana's
      // temporal.js, where it stands in for a missing Temporal, reads Date.now and so is pinned already.)
      const Now = globalThis.Temporal?.Now;
      if (Now) {
        const instant = () => Temporal.Instant.fromEpochMilliseconds(Real.now() + offset);
        const zoned = (zone = Now.timeZoneId()) => instant().toZonedDateTimeISO(zone);
        Object.assign(Now, { instant, zonedDateTimeISO: zoned, plainDateTimeISO: (zone) => zoned(zone).toPlainDateTime(), plainDateISO: (zone) => zoned(zone).toPlainDate(), plainTimeISO: (zone) => zoned(zone).toPlainTime() });
      }
      // Browser geolocation timestamps use the real clock too: shift them by the same
      // offset as Date, retaining cached-reading age and the browser's native permission flow.
      if (navigator.geolocation) for (const method of ["getCurrentPosition", "watchPosition"]) {
        const native = navigator.geolocation[method].bind(navigator.geolocation);
        navigator.geolocation[method] = (success, ...rest) => native((position) => success({ coords: position.coords, timestamp: position.timestamp + offset }), ...rest);
      }
      // Page transitions: counted from the moment one is asked for until it has finished,
      // so a test never acts in the gap before its animation starts.
      window.__transitions = 0;
      const start = document.startViewTransition?.bind(document);
      if (start) document.startViewTransition = (...args) => {
        window.__transitions += 1;
        const transition = start(...args);
        transition.finished.finally(() => { window.__transitions -= 1; });
        return transition;
      };
    })();\n${instrument}` });
    if (reducedMotion) await this.motion(false);
    await this.device(device);
  }

  /** Resizes to a phone, tablet or desktop, with touch or a mouse to match. */
  async device(name) {
    const { touch, ...metrics } = typeof name === "string" ? DEVICES[name] : name;
    await this.raw("Emulation.setDeviceMetricsOverride", metrics);
    await this.raw("Emulation.setTouchEmulationEnabled", touch ? { enabled: true, maxTouchPoints: 5 } : { enabled: false });
    await this.raw("Emulation.setEmulatedMedia", { features: [
      { name: "hover", value: touch ? "none" : "hover" },
      { name: "pointer", value: touch ? "coarse" : "fine" },
      ...(this.still ? [{ name: "prefers-reduced-motion", value: "reduce" }] : []),
    ] });
  }

  /** Turns motion off (prefers-reduced-motion) or back on. */
  async motion(on) {
    this.still = !on;
    await this.raw("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: on ? "no-preference" : "reduce" }] });
  }

  async evaluate(expression) {
    const response = await this.raw("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description ?? response.exceptionDetails.text);
    return response.result?.value;
  }

  /** Waits until `expression` holds; fails with `message` (what should have happened) if it never does. */
  async waitFor(expression, message, timeout = 10_000) {
    const deadline = Date.now() + timeout;
    let value;
    for (;;) {
      value = await this.evaluate(expression).catch(() => undefined);
      if (value || Date.now() > deadline) break;
      await delay(50);
    }
    assert.ok(value, message);
    return value;
  }

  /** Waits until `condition` (an async function, run here in Node) holds. */
  async until(condition, message, timeout = 10_000) {
    const deadline = Date.now() + timeout;
    while (!(await condition())) {
      assert.ok(Date.now() < deadline, message);
      await delay(50);
    }
  }

  /** Waits until everything that moves has arrived: no page transition under way, and every animation with an end has ended. */
  settle() {
    return this.waitFor(`!window.__transitions && !document.getAnimations().some((animation) => animation.playState === "running" && Number.isFinite(animation.effect?.getComputedTiming().endTime))`, "The page settles.");
  }

  async go(hash, screen) {
    await this.raw("Page.navigate", { url: `${appUrl}${hash}` });
    await this.waitFor(`Boolean(document.querySelector('[data-screen="${screen}"]'))`, `${hash} shows the ${screen} screen.`);
    await this.settle();
  }

  async reload() {
    await this.raw("Page.reload", { ignoreCache: true });
    await this.waitFor(`document.readyState === "complete" && Boolean(document.querySelector("[data-screen]"))`, "The app comes back after a reload.");
  }

  count(selector) { return this.evaluate(`document.querySelectorAll(${js(selector)}).length`); }
  text(selector) { return this.evaluate(`document.querySelector(${js(selector)})?.textContent.trim() ?? ""`); }
  texts(selector) { return this.evaluate(`[...document.querySelectorAll(${js(selector)})].map((node) => node.textContent.trim())`); }
  click(target) {
    return this.evaluate(`(() => { const element = ${find(target)}; if (!(element instanceof HTMLElement)) throw new Error("Nothing to click at " + ${js(String(target))}); element.click(); return true; })()`);
  }
  /** Evaluates `expression` with `$` bound to the element `target` finds. */
  on(target, expression) {
    return this.evaluate(`(($) => (${expression}))(${find(target)})`);
  }

  /** Types into the + bar, without sending it. */
  /** Types a line into the + bar, and waits as a person would for its hint, which reads on once typing pauses. */
  type(text) {
    return this.evaluate(`(async () => {
      const input = document.querySelector("[data-capture-input]");
      input.focus();
      input.value = ${js(text)};
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 200));
      return true;
    })()`);
  }

  /** What the + bar understood the typed words as ("expense", "event", …). */
  guess() { return this.evaluate(`document.querySelector(".capture-hint__guess")?.dataset.kind ?? ""`); }

  /** Types a line into the + bar and sends it, then waits for it to be saved. */
  async say(text) {
    await this.type(text);
    await this.evaluate(`document.querySelector("[data-capture]").requestSubmit() ?? true`);
    await this.waitFor(`document.querySelector("[data-capture-input]").value === ""`, `"${text}" is saved.`);
  }

  /** Writes a line into one of the small forms on a page (`data-form`), and sends it. */
  async addLine(form, text) {
    const selector = `[data-form="${form}"]`;
    await this.waitFor(`Boolean(document.querySelector(${js(selector)}))`, `The ${form} line is there.`);
    await this.evaluate(`(() => {
      const form = document.querySelector(${js(selector)});
      form.querySelector("input, textarea").value = ${js(text)};
      form.requestSubmit();
      return true;
    })()`);
  }

  /** Fills named fields of the form matched by `selector` and submits it. */
  submitForm(selector, fields) {
    return this.evaluate(`(() => {
      const form = document.querySelector(${js(selector)});
      for (const [name, value] of Object.entries(${js(fields)})) form.elements.namedItem(name).value = value;
      form.requestSubmit();
      return true;
    })()`);
  }

  /** The sheet on top (a confirmation can open over another sheet). */
  get sheet() { return "dialog.sheet[open]:not(.is-closing):not(:has(~ dialog.sheet[open]:not(.is-closing)))"; }
  sheetOpen(message = "A sheet opens.") { return this.waitFor(`Boolean(document.querySelector(${js(this.sheet)}))`, message); }
  async closeSheet() {
    await this.click(`${this.sheet} [data-act="sheet-close"]`);
    await this.waitFor(`!document.querySelector(${js(this.sheet)})`, "The sheet closes.");
    await this.settle();
  }

  /** Nothing scrolls sideways: the page fits its width, as does any open sheet. */
  async fits(label) {
    const { page, width, sheet } = await this.evaluate(`({
      page: document.documentElement.scrollWidth, width: innerWidth,
      sheet: (() => { const sheet = document.querySelector(${js(this.sheet)}); return sheet ? sheet.scrollWidth - sheet.clientWidth : 0; })(),
    })`);
    assert.ok(page <= width, `${label} fits ${width}px without sideways scrolling (${page}px wide).`);
    assert.equal(sheet, 0, `${label}: the open sheet fits without sideways scrolling.`);
  }

  async center(target) {
    return this.evaluate(`(() => { const box = ${find(target)}.getBoundingClientRect(); return { x: box.left + box.width / 2, y: box.top + box.height / 2 }; })()`);
  }
  /** A real mouse event at a point: "mouseMoved", "mousePressed" or "mouseReleased". */
  mouse(type, { x, y }, button = "left") {
    const buttons = type === "mouseReleased" ? 0 : button === "right" ? 2 : 1;
    return this.raw("Input.dispatchMouseEvent", { type, x, y, button, buttons: type === "mouseMoved" ? 0 : buttons, clickCount: 1 });
  }
  async rightClick(target) {
    const at = await this.center(target);
    await this.mouse("mousePressed", at, "right");
    await this.mouse("mouseReleased", at, "right");
  }
  key(key, code = key, keyCode) {
    return this.raw("Input.dispatchKeyEvent", { type: "keyDown", key, code, ...(key.length === 1 ? { text: key } : {}), ...(keyCode ? { windowsVirtualKeyCode: keyCode } : {}) });
  }
  /**
   * A finger held on `target` for `ms`, then carried onto `to` (another target), then
   * lifted. `tap` adds the click that lifting a finger produces.
   */
  async hold(target, { ms = 600, to, tap = true } = {}) {
    await this.evaluate(`(async () => {
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const element = ${find(target)};
      const box = element.getBoundingClientRect();
      const x = box.left + 8, y = box.top + 8;
      element.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, clientX: x, clientY: y }));
      await wait(${ms});
      const destination = ${to ? find(to) : "null"};
      if (destination) {
        const end = destination.getBoundingClientRect();
        for (const step of [0.25, 0.6, 1]) {
          element.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: x + (end.left + 30 - x) * step, clientY: y + (end.top + 20 - y) * step }));
          await wait(40);
        }
      }
      element.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
      if (${tap}) element.click();
      return true;
    })()`);
  }

  /** A real finger, held on `target` for `ms` and lifted where it was: the browser makes the tap. */
  async touchHold(target, ms = 600) {
    const at = await this.center(target);
    const point = [{ x: at.x, y: at.y, radiusX: 4, radiusY: 4, force: 1, id: 1 }];
    await this.raw("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point });
    await delay(ms);
    await this.raw("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  }

  /** Clicks `selector` to download a file, and returns where it was saved. */
  async download(selector) {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "ayana-download-"));
    await this.browser("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: folder, browserContextId: this.contextId });
    await this.click(selector);
    const deadline = Date.now() + 10_000;
    while (Date.now() < deadline) {
      const [name] = fs.readdirSync(folder).filter((file) => !file.endsWith(".crdownload"));
      if (name) return path.join(folder, name);
      await delay(50);
    }
    throw new Error("Nothing was downloaded.");
  }

  /** Chooses `file` in the file input matched by `selector`. */
  async chooseFile(selector, file) {
    const { root } = await this.raw("DOM.getDocument", {});
    const { nodeId } = await this.raw("DOM.querySelector", { nodeId: root.nodeId, selector });
    await this.raw("DOM.setFileInputFiles", { nodeId, files: [file] });
  }

  /**
   * Opens the app with `data` (user stores → records, as a backup holds them) already in
   * its database, then shows `hash`.
   */
  async seed(data, hash = "#/", screen = "home") {
    data = { ...data, ...(data.records ? { records: data.records.map(Data.storedRecord) } : {}) };
    await this.go("#/", "home");
    await this.evaluate(`new Promise((resolve, reject) => {
      const data = ${js(data)};
      const opening = indexedDB.open("ayana");
      opening.onsuccess = () => {
        const database = opening.result;
        const stores = Object.keys(data).filter((store) => database.objectStoreNames.contains(store));
        const transaction = database.transaction(stores, "readwrite");
        for (const store of stores) {
          const target = transaction.objectStore(store);
          target.clear();
          for (const record of data[store]) target.put(record);
        }
        transaction.oncomplete = () => { database.close(); resolve(true); };
        transaction.onerror = () => reject(transaction.error);
      };
      opening.onerror = () => reject(opening.error);
    })`);
    // A new hash alone keeps the page (and what the app remembers); load it afresh.
    await this.evaluate(`(location.hash = ${js(hash)}, true)`);
    await this.reload();
    await this.waitFor(`Boolean(document.querySelector('[data-screen="${screen}"]'))`, `${hash} shows the ${screen} screen.`);
    await this.settle();
  }

  /** Service views projected from independent raw IndexedDB reads. */
  async stored() {
    const raw = await this.rawStored();
    return { ...Object.fromEntries(Data.USER_STORES.map((name) => [name, raw[name]])), ...Data.projectLibrary(raw) };
  }

  /** Physical records and portable history, without using the app's caches. */
  rawStored() {
    return this.evaluate(`new Promise((resolve, reject) => {
      const opening = indexedDB.open("ayana");
      opening.onsuccess = () => {
        const database = opening.result;
        const names = [...database.objectStoreNames].filter((name) => name !== "appMeta");
        const transaction = database.transaction(names, "readonly");
        const out = {};
        for (const name of names) {
          const request = transaction.objectStore(name).getAll();
          request.onsuccess = () => { out[name] = name === "settings" ? request.result.filter((row) => row.key !== "@installation") : request.result; };
        }
        transaction.oncomplete = () => { database.close(); resolve(out); };
        transaction.onerror = () => reject(transaction.error);
      };
      opening.onerror = () => reject(opening.error);
    })`);
  }

  async screenshot() {
    const { data } = await this.raw("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    return Buffer.from(data, "base64");
  }

  async close() {
    await this.browser("Target.disposeBrowserContext", { browserContextId: this.contextId }).catch(() => undefined);
  }
}

/**
 * One Chromium for a test file, and a fresh page per test: `const page = await pages.open()`.
 * After each test, no page it opened may have thrown an uncaught error.
 */
export function browserFor({ before, after, afterEach }) {
  let browser;
  let opened = [];
  before(async () => { browser = await openBrowser(); });
  afterEach(async () => {
    const errors = opened.flatMap((page) => page.errors);
    for (const page of opened) await page.close();
    opened = [];
    assert.deepEqual(errors, [], "the page threw no uncaught errors");
  });
  after(async () => { await browser?.close(); });
  return {
    async open(options) {
      const page = await browser.page(options);
      opened.push(page);
      return page;
    },
    /** A second tab beside `of`, sharing its storage. */
    async tab(of, options) {
      const page = await browser.tab(of, options);
      opened.push(page);
      return page;
    },
  };
}

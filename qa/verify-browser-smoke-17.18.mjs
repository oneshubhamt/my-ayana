import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { spawn, spawnSync } from "node:child_process";

const { Data } = await import(new URL("../.build/qa-runtime.mjs", import.meta.url));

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
  throw new Error("A Chromium/Chrome executable is required for Phase 17.18 browser QA.");
};

const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const rootPath = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const appUrl = pathToFileURL(path.join(rootPath, "index.html")).href;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "ayana-browser-qa-"));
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

const routeState = (selector) => `(() => {
  const main = document.querySelector("#main-content");
  return {
    ready: Boolean(document.querySelector(${JSON.stringify(selector)})),
    title: document.title,
    routeError: Boolean(document.querySelector("#app [data-screen='route-error']")),
    fatalError: Boolean(document.querySelector("#app > .fatal-error")),
    main: main?.innerHTML ?? "",
  };
})()`;

const waitForRoute = async (hash, selector, expectedTitle) => {
  const navigation = await send("Page.navigate", { url: `${appUrl}${hash}` }, sessionId);
  if (navigation.errorText) throw new Error(`Navigation failed for ${hash}: ${navigation.errorText}`);

  const deadline = Date.now() + 15_000;
  let state;
  while (Date.now() < deadline) {
    state = await evaluateFor(sessionId, routeState(selector));
    if (state?.ready || state?.routeError || state?.fatalError) break;
    await delay(100);
  }

  check(
    state?.ready === true,
    `${hash} settles on ${selector}. Main DOM: ${String(state?.main ?? "").slice(0, 2200)}`,
  );
  check(state?.routeError === false, `${hash} avoids route-error state.`);
  check(state?.fatalError === false, `${hash} avoids fatal startup state.`);
  check(state?.title === expectedTitle, `${hash} sets title "${expectedTitle}", got "${state?.title}".`);
  check(Date.now() - deadline + 15_000 < 8_000, `${hash} settles within the 8-second regression budget.`);
};

const waitFor = async (expression, message, timeout = 12_000) => {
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

const click = (selector) => evaluateFor(
  sessionId,
  `(() => {
    const element = document.querySelector(${JSON.stringify(selector)});
    if (!(element instanceof HTMLElement)) return false;
    element.click();
    return true;
  })()`,
);

const createTripViaUi = async ({ name, kind, startDate, endDate }) => {
  await waitForRoute("#/trips", '[data-screen="trips"]', "Trips · Ayana");
  await click('[data-trip-action="new"]');
  await waitFor('document.querySelector("[data-trip-editor]")?.open === true', `Trip editor opens for ${name}.`);

  await evaluateFor(
    sessionId,
    `(() => {
      const form = document.querySelector("[data-trip-form]");
      if (!(form instanceof HTMLFormElement)) return false;
      const set = (fieldName, value) => {
        const field = form.elements.namedItem(fieldName);
        if (field instanceof HTMLInputElement) field.value = value;
      };
      set("name", ${JSON.stringify(name)});
      set("startDate", ${JSON.stringify(startDate)});
      set("endDate", ${JSON.stringify(endDate)});
      set("timeZone", "Asia/Kolkata");
      const kindInput = Array.from(form.querySelectorAll('input[name="kind"]')).find((input) => input.value === ${JSON.stringify(kind)});
      if (kindInput instanceof HTMLInputElement) kindInput.checked = true;
      form.requestSubmit();
      return true;
    })()`,
  );

  await waitFor(
    `Array.from(document.querySelectorAll("[data-trip-id]")).some((row) => row.textContent?.includes(${JSON.stringify(name)}))`,
    `Trip ${name} is created through the UI.`,
  );
  return evaluateFor(
    sessionId,
    `Array.from(document.querySelectorAll("[data-trip-id]")).find((row) => row.textContent?.includes(${JSON.stringify(name)}))?.getAttribute("data-trip-id") ?? null`,
  );
};

const topLevelRoutes = [
  { hash: "#/trips", selector: '[data-screen="trips"]', title: "Trips · Ayana" },
  { hash: "#/today", selector: '[data-screen="today"]', title: "Today · Ayana" },
  { hash: "#/inbox", selector: '[data-screen="inbox"]', title: "Inbox · Ayana" },
  { hash: "#/more", selector: '[data-screen="more"][data-more-section="items"]', title: "Item Library · Ayana" },
  { hash: "#/more/people", selector: '[data-screen="more"][data-more-section="people"]', title: "People · Ayana" },
  { hash: "#/more/documents", selector: '[data-screen="more"][data-more-section="documents"]', title: "Documents · Ayana" },
  { hash: "#/more/export", selector: '[data-screen="more"][data-more-section="export"]', title: "Export · Ayana" },
  { hash: "#/more/settings", selector: '[data-screen="more"][data-more-section="settings"]', title: "Settings · Ayana" },
];

try {
  for (const route of topLevelRoutes) {
    await waitForRoute(route.hash, route.selector, route.title);
  }

  const databaseInfo = await evaluateFor(
    sessionId,
    `(async () => {
      const database = await new Promise((resolve, reject) => {
        const request = indexedDB.open(${JSON.stringify(Data.DATABASE_NAME)});
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const stores = Array.from(database.objectStoreNames);
      const indexes = Object.fromEntries(
        stores.map((name) => {
          const transaction = database.transaction(name, "readonly");
          return [name, Array.from(transaction.objectStore(name).indexNames)];
        }),
      );
      const info = { version: database.version, stores, indexes };
      database.close();
      return info;
    })()`,
  );

  check(databaseInfo.version === Data.DATABASE_VERSION, "Direct-file Chromium opens the current IndexedDB schema version.");
  const expectedStores = Object.values(Data.STORES).sort();
  check(
    JSON.stringify([...databaseInfo.stores].sort()) === JSON.stringify(expectedStores),
    "Direct-file Chromium creates every current IndexedDB store.",
  );
  check(
    databaseInfo.indexes[Data.STORES.habitCheckIns]?.includes("byHabitAndDate"),
    "Chromium schema contains the habit/date uniqueness index.",
  );
  check(
    databaseInfo.indexes[Data.STORES.tripItems]?.includes("byTripAndItem"),
    "Chromium schema contains the trip/item uniqueness index.",
  );
  check(
    databaseInfo.indexes[Data.STORES.categoryBudgets]?.includes("byTripAndCategory"),
    "Chromium schema contains the trip/category uniqueness index.",
  );

  const trip = {
    id: "qa-regression-trip",
    name: "QA Regression Trip",
    kind: "short",
    startDate: "2026-09-29",
    endDate: "2026-10-02",
    timeZone: "Asia/Kolkata",
    createdAt: "2026-09-29T00:00:00.000Z",
    updatedAt: "2026-09-29T00:00:00.000Z",
  };

  await evaluateFor(
    sessionId,
    `(async () => {
      const database = await new Promise((resolve, reject) => {
        const request = indexedDB.open(${JSON.stringify(Data.DATABASE_NAME)});
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await new Promise((resolve, reject) => {
        const transaction = database.transaction(${JSON.stringify(Data.STORES.trips)}, "readwrite");
        transaction.objectStore(${JSON.stringify(Data.STORES.trips)}).put(${JSON.stringify(trip)});
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error ?? new Error("Trip seed transaction aborted."));
      });
      database.close();
      return true;
    })()`,
  );

  await waitForRoute("#/trips", '[data-screen="trips"]', "Trips · Ayana");
  const tripVisible = await evaluateFor(
    sessionId,
    `document.querySelector("#main-content")?.textContent?.includes(${JSON.stringify(trip.name)}) ?? false`,
  );
  check(tripVisible === true, "A real IndexedDB Trip is visible in the Trips screen.");

  const tripRoutes = [
    { hash: `#/trip/${trip.id}/plan`, selector: `[data-screen="trip"][data-trip-detail="${trip.id}"][data-trip-lifecycle="plan"]`, title: `${trip.name} · Plan · Ayana` },
    { hash: `#/trip/${trip.id}/travel`, selector: `[data-screen="trip"][data-trip-detail="${trip.id}"][data-trip-lifecycle="travel"]`, title: `${trip.name} · Travel · Ayana` },
    { hash: `#/trip/${trip.id}/return`, selector: `[data-screen="trip"][data-trip-detail="${trip.id}"][data-trip-lifecycle="return"]`, title: `${trip.name} · Return · Ayana` },
    { hash: `#/trip/${trip.id}/remember`, selector: `[data-screen="trip"][data-trip-detail="${trip.id}"][data-trip-lifecycle="remember"]`, title: `${trip.name} · Remember · Ayana` },
    { hash: `#/trip/${trip.id}/money`, selector: `[data-screen="trip-money"][data-trip-detail="${trip.id}"]`, title: `${trip.name} · Money · Ayana` },
  ];

  for (const route of tripRoutes) {
    await waitForRoute(route.hash, route.selector, route.title);
  }

  await send("Page.navigate", { url: `${appUrl}#/trips` }, sessionId);
  await send("Page.reload", { ignoreCache: true }, sessionId);
  const reloadDeadline = Date.now() + 15_000;
  let persisted = false;
  while (Date.now() < reloadDeadline) {
    persisted = await evaluateFor(
      sessionId,
      `Boolean(document.querySelector('[data-screen="trips"]')) && (document.querySelector("#main-content")?.textContent?.includes(${JSON.stringify(trip.name)}) ?? false)`,
    );
    if (persisted) break;
    await delay(100);
  }
  check(persisted === true, "IndexedDB Trip persists across a full direct-file page reload.");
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

console.log(`PASS: ${checks} Phase 17.18 direct-file Chromium + IndexedDB smoke checks`);

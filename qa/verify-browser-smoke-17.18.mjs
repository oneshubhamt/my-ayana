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

  await waitForRoute("#/trips", '[data-screen="trips"]', "Trips · Ayana");
  check(
    (await evaluateFor(sessionId, 'document.querySelector(".trip-empty")?.textContent?.includes("No trips yet") ?? false')) === true,
    "Fresh browser profile renders the Trips empty state.",
  );
  await waitForRoute("#/inbox", '[data-screen="inbox"]', "Inbox · Ayana");
  check(
    (await evaluateFor(sessionId, 'document.querySelector(".inbox-empty")?.textContent?.includes("Inbox clear") ?? false')) === true,
    "Fresh browser profile renders the Inbox empty state.",
  );

  await waitForRoute("#/trips", '[data-screen="trips"]', "Trips · Ayana");
  await click('[data-trip-action="new"]');
  await waitFor('document.querySelector("[data-trip-editor]")?.open === true', "Trip editor opens for validation QA.");
  await evaluateFor(sessionId, 'document.querySelector("[data-trip-form]")?.requestSubmit()');
  await waitFor(
    'Boolean(document.querySelector("[data-trip-form-error]")?.textContent?.trim())',
    "Invalid Trip submission surfaces a validation error.",
  );
  await click('[data-trip-action="cancel-editor"]');

  const fixtureDates = await evaluateFor(
    sessionId,
    `(() => {
      const date = (offset) => {
        const value = new Date();
        value.setHours(12, 0, 0, 0);
        value.setDate(value.getDate() + offset);
        const year = value.getFullYear();
        const month = String(value.getMonth() + 1).padStart(2, "0");
        const day = String(value.getDate()).padStart(2, "0");
        return year + "-" + month + "-" + day;
      };
      return {
        shortStart: date(-1),
        shortEnd: date(3),
        extendedStart: date(-20),
        extendedEnd: date(40),
        pastStart: date(-40),
        pastEnd: date(-30),
      };
    })()`,
  );

  const shortId = await createTripViaUi({
    name: "QA Short Trip",
    kind: "short",
    startDate: fixtureDates.shortStart,
    endDate: fixtureDates.shortEnd,
  });
  const extendedId = await createTripViaUi({
    name: "QA Extended Stay",
    kind: "extended",
    startDate: fixtureDates.extendedStart,
    endDate: fixtureDates.extendedEnd,
  });
  const pastId = await createTripViaUi({
    name: "QA Past Trip",
    kind: "short",
    startDate: fixtureDates.pastStart,
    endDate: fixtureDates.pastEnd,
  });
  check(Boolean(shortId && extendedId && pastId), "UI-created Trips expose stable IDs.");

  await waitForRoute("#/trips", '[data-screen="trips"]', "Trips · Ayana");
  await evaluateFor(sessionId, `document.querySelector('[data-trip-id="${shortId}"] .trip-row__link')?.click()`);
  await waitFor(
    `Boolean(document.querySelector('[data-screen="trip"][data-trip-detail="${shortId}"][data-trip-lifecycle="plan"]'))`,
    "Opening a Trip through the library preserves its context.",
  );
  await evaluateFor(sessionId, "history.back()");
  await waitFor('Boolean(document.querySelector(\'[data-screen="trips"]\'))', "Browser Back returns to Trips.");
  await evaluateFor(sessionId, "history.forward()");
  await waitFor(
    `Boolean(document.querySelector('[data-screen="trip"][data-trip-detail="${shortId}"]'))`,
    "Browser Forward restores the same Trip context.",
  );

  await waitForRoute("#/trips", '[data-screen="trips"]', "Trips · Ayana");
  await evaluateFor(sessionId, `document.querySelector('[data-trip-id="${extendedId}"] .trip-row__link')?.click()`);
  await waitFor(
    `document.querySelector('[data-trip-detail="${extendedId}"]')?.getAttribute("data-trip-kind") === "extended"`,
    "Switching to an extended stay preserves the selected Trip.",
  );
  await waitForRoute(`#/trip/${extendedId}/travel`, `[data-trip-detail="${extendedId}"][data-trip-lifecycle="travel"]`, "QA Extended Stay · Travel · Ayana");
  check(
    (await evaluateFor(sessionId, 'Boolean(document.querySelector(".travel-workspace--extended"))')) === true,
    "Extended stays receive the extended Travel emphasis.",
  );
  await waitForRoute(`#/trip/${shortId}/travel`, `[data-trip-detail="${shortId}"][data-trip-lifecycle="travel"]`, "QA Short Trip · Travel · Ayana");
  check(
    (await evaluateFor(sessionId, 'Boolean(document.querySelector(".travel-workspace--short"))')) === true,
    "Short trips receive the short-trip Travel emphasis.",
  );

  await waitForRoute(`#/trip/${shortId}/plan`, `[data-trip-detail="${shortId}"][data-trip-lifecycle="plan"]`, "QA Short Trip · Plan · Ayana");
  await evaluateFor(
    sessionId,
    `(() => {
      const form = document.querySelector("[data-preparation-add-form]");
      const input = form?.querySelector('input[name="title"]');
      if (!(form instanceof HTMLFormElement) || !(input instanceof HTMLInputElement)) return false;
      input.value = "QA Passport check";
      form.requestSubmit();
      return true;
    })()`,
  );
  await waitFor(
    'document.querySelector("[data-preparation-panel]")?.textContent?.includes("QA Passport check") ?? false',
    "Preparation CRUD creates a real source record through the UI.",
  );

  await evaluateFor(
    sessionId,
    `(() => {
      const form = document.querySelector("[data-packing-add-form]");
      if (!(form instanceof HTMLFormElement)) return false;
      const name = form.elements.namedItem("name");
      const category = form.elements.namedItem("category");
      if (name instanceof HTMLInputElement) name.value = "QA Charger";
      if (category instanceof HTMLInputElement) category.value = "Electronics";
      form.requestSubmit();
      return true;
    })()`,
  );
  await waitFor(
    'Array.from(document.querySelectorAll("[data-packing-item]")).some((row) => row.textContent?.includes("QA Charger"))',
    "Packing CRUD creates a TripItem through the UI.",
  );
  const packingId = await evaluateFor(
    sessionId,
    'Array.from(document.querySelectorAll("[data-packing-item]")).find((row) => row.textContent?.includes("QA Charger"))?.getAttribute("data-packing-item") ?? null',
  );
  check(Boolean(packingId), "Created packing item exposes its TripItem ID.");

  for (const expected of ["ready", "packed", "with-me", "return-packed", "home"]) {
    await evaluateFor(sessionId, `document.querySelector('[data-packing-item="${packingId}"] [data-packing-action="advance"]')?.click()`);
    await waitFor(
      `document.querySelector('[data-packing-item="${packingId}"]')?.getAttribute("data-packing-state") === "${expected}"`,
      `Packing lifecycle advances to ${expected}.`,
    );
  }

  await evaluateFor(
    sessionId,
    `(() => {
      const form = document.querySelector("[data-packing-add-form]");
      if (!(form instanceof HTMLFormElement)) return false;
      const name = form.elements.namedItem("name");
      const acquired = form.elements.namedItem("acquiredDuringTrip");
      if (name instanceof HTMLInputElement) name.value = "QA Souvenir";
      if (acquired instanceof HTMLInputElement) acquired.checked = true;
      form.requestSubmit();
      return true;
    })()`,
  );
  await waitFor(
    'Array.from(document.querySelectorAll("[data-packing-item]")).some((row) => row.textContent?.includes("QA Souvenir") && row.getAttribute("data-packing-state") === "with-me")',
    "Items acquired during travel enter the packing lifecycle at With me.",
  );

  await waitForRoute("#/today", '[data-screen="today"]', "Today · Ayana");
  const todayText = await evaluateFor(sessionId, 'document.querySelector("#main-content")?.textContent ?? ""');
  check(todayText.includes("QA Short Trip") && todayText.includes("QA Extended Stay"), "Global Today combines multiple active Trip contexts.");
  check(todayText.includes("QA Passport check"), "Derived Today reflects unresolved source Preparation data.");
  await evaluateFor(
    sessionId,
    `(() => {
      const input = Array.from(document.querySelectorAll("[data-today-prep-toggle]")).find((candidate) =>
        candidate.closest("label")?.textContent?.includes("QA Passport check")
      );
      if (!(input instanceof HTMLInputElement)) return false;
      input.click();
      return true;
    })()`,
  );
  await waitFor(
    '!document.querySelector("#main-content")?.textContent?.includes("QA Passport check")',
    "Changing source Preparation data immediately refreshes derived Today.",
  );

  await waitForRoute("#/trips", '[data-screen="trips"]', "Trips · Ayana");
  await click('[data-trip-filter="past"]');
  await waitFor(
    'document.querySelector("#main-content")?.textContent?.includes("QA Past Trip") ?? false',
    "Past-trip filter exposes historical trips.",
  );
  await evaluateFor(sessionId, `document.querySelector('[data-trip-id="${pastId}"] .trip-row__link')?.click()`);
  await waitFor(
    `Boolean(document.querySelector('[data-trip-detail="${pastId}"][data-trip-lifecycle="plan"]'))`,
    "Past trips remain fully viewable.",
  );

  await waitForRoute("#/trips", '[data-screen="trips"]', "Trips · Ayana");
  await click('[data-trip-filter="all"]');
  await waitFor(
    `Boolean(document.querySelector('[data-trip-id="${shortId}"]'))`,
    "All Trips filter restores the active short Trip after Past-filter QA.",
  );
  await evaluateFor(sessionId, `document.querySelector('[data-trip-id="${shortId}"] [data-trip-action="edit"]')?.click()`);
  await waitFor('document.querySelector("[data-trip-editor]")?.open === true', "Trip editor opens for update.");
  await evaluateFor(
    sessionId,
    `(() => {
      const form = document.querySelector("[data-trip-form]");
      const name = form?.elements.namedItem("name");
      if (!(form instanceof HTMLFormElement) || !(name instanceof HTMLInputElement)) return false;
      name.value = "QA Short Trip Edited";
      form.requestSubmit();
      return true;
    })()`,
  );
  await waitFor(
    `document.querySelector('[data-trip-id="${shortId}"]')?.textContent?.includes("QA Short Trip Edited") ?? false`,
    "Trip update persists through the UI.",
  );

  await waitForRoute("#/inbox", '[data-screen="inbox"]', "Inbox · Ayana");
  await evaluateFor(
    sessionId,
    `(() => {
      const form = document.querySelector("[data-inbox-capture-form]");
      const field = form?.elements.namedItem("content");
      if (!(form instanceof HTMLFormElement) || !(field instanceof HTMLTextAreaElement)) return false;
      field.value = "QA Inbox capture";
      form.requestSubmit();
      return true;
    })()`,
  );
  await waitFor(
    'document.querySelector("#main-content")?.textContent?.includes("QA Inbox capture") ?? false',
    "Inbox capture creates data through the UI.",
  );
  await evaluateFor(
    sessionId,
    `(() => {
      window.confirm = () => true;
      const row = Array.from(document.querySelectorAll("[data-inbox-item-id]")).find((item) => item.textContent?.includes("QA Inbox capture"));
      row?.querySelector("[data-inbox-delete]")?.click();
      return Boolean(row);
    })()`,
  );
  await waitFor(
    '!document.querySelector("#main-content")?.textContent?.includes("QA Inbox capture")',
    "Inbox delete removes captured data through the UI.",
  );

  await waitForRoute("#/more/export", '[data-screen="more"][data-more-section="export"]', "Export · Ayana");
  await evaluateFor(
    sessionId,
    `(() => {
      window.__qaDownload = null;
      URL.createObjectURL = (blob) => {
        window.__qaDownload = { size: blob.size, type: blob.type };
        return "blob:qa-export";
      };
      URL.revokeObjectURL = () => {};
      HTMLAnchorElement.prototype.click = function () {
        window.__qaDownload = { ...(window.__qaDownload ?? {}), download: this.download };
      };
      document.querySelector("[data-more-export-json]")?.click();
      return true;
    })()`,
  );
  const exported = await waitFor(
    'window.__qaDownload?.download ? window.__qaDownload : null',
    "Export UI produces a downloadable JSON backup.",
  );
  check(exported.type === "application/json" && exported.size > 0, "Exported backup is non-empty JSON.");
  check(/^ayana-backup-\d{4}-\d{2}-\d{2}\.json$/.test(exported.download), "Export uses the canonical dated filename.");

  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }, sessionId);
  await waitForRoute(`#/trip/${shortId}/travel`, `[data-trip-detail="${shortId}"][data-trip-lifecycle="travel"]`, "QA Short Trip Edited · Travel · Ayana");
  const mobileLayout = await evaluateFor(
    sessionId,
    `(() => ({
      width: innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      stageWidth: document.querySelector("[data-trip-stage]")?.getBoundingClientRect().width ?? 0,
    }))()`,
  );
  check(mobileLayout.width === 390, "Mobile QA runs at the requested phone viewport.");
  check(mobileLayout.scrollWidth <= mobileLayout.width + 1, "Phone layout has no horizontal document overflow.");
  check(mobileLayout.stageWidth <= mobileLayout.width, "Trip content remains within the mobile viewport.");
  await send("Emulation.clearDeviceMetricsOverride", {}, sessionId);

  await waitForRoute("#/trips", '[data-screen="trips"]', "Trips · Ayana");
  await evaluateFor(sessionId, 'document.querySelector(\'[data-trip-action="new"]\')?.focus()');
  check(
    (await evaluateFor(sessionId, 'document.activeElement?.matches?.(\'[data-trip-action="new"]\') ?? false')) === true,
    "New Trip control is programmatically focusable before keyboard activation.",
  );
  await send("Input.dispatchKeyEvent", {
    type: "rawKeyDown",
    key: "Enter",
    code: "Enter",
    text: "\r",
    unmodifiedText: "\r",
    windowsVirtualKeyCode: 13,
    nativeVirtualKeyCode: 13,
  }, sessionId);
  await send("Input.dispatchKeyEvent", {
    type: "char",
    key: "Enter",
    code: "Enter",
    text: "\r",
    unmodifiedText: "\r",
    windowsVirtualKeyCode: 13,
    nativeVirtualKeyCode: 13,
  }, sessionId);
  await send("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: "Enter",
    code: "Enter",
    windowsVirtualKeyCode: 13,
    nativeVirtualKeyCode: 13,
  }, sessionId);
  await waitFor('document.querySelector("[data-trip-editor]")?.open === true', "Keyboard Enter activates the focused New Trip control.");
  check(
    (await evaluateFor(sessionId, 'document.querySelector("[data-trip-editor]")?.contains(document.activeElement) ?? false')) === true,
    "Opening a dialog moves focus inside it.",
  );
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }, sessionId);
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }, sessionId);
  await waitFor('document.querySelector("[data-trip-editor]")?.open === false', "Escape closes the native Trip dialog.");
  await delay(300);
  check(
    (await evaluateFor(sessionId, 'document.activeElement?.matches?.(\'[data-trip-action="new"]\') ?? false')) === true,
    "Dialog close restores focus to its trigger.",
  );

  await waitForRoute("#/trips", '[data-screen="trips"]', "Trips · Ayana");
  await evaluateFor(sessionId, `document.querySelector('[data-trip-id="${pastId}"] [data-trip-action="edit"]')?.click()`);
  await waitFor('document.querySelector("[data-trip-editor]")?.open === true', "Past Trip editor opens before deletion.");
  await click('[data-trip-action="delete-from-editor"]');
  await waitFor('document.querySelector("[data-trip-delete-dialog]")?.open === true', "Trip deletion confirmation opens.");
  await click('[data-trip-action="confirm-delete"]');
  await waitFor(
    `!document.querySelector('[data-trip-id="${pastId}"]')`,
    "Trip deletion removes the record from the library.",
  );
  await send("Page.navigate", { url: `${appUrl}#/trip/${pastId}/plan` }, sessionId);
  await waitFor(
    'Boolean(document.querySelector(\'[data-screen="trip-missing"]\'))',
    "A deleted Trip route degrades to the explicit missing-record state.",
  );

  await send("Page.navigate", { url: `${appUrl}#/definitely-invalid` }, sessionId);
  await waitFor(
    'window.location.hash === "#/trips" && Boolean(document.querySelector(\'[data-screen="trips"]\'))',
    "Invalid routes recover to Trips without a fatal screen.",
  );

  await send("Page.navigate", { url: `${appUrl}#/trips` }, sessionId);
  await send("Page.reload", { ignoreCache: true }, sessionId);
  await waitFor(
    'Boolean(document.querySelector(\'[data-screen="trips"]\')) && document.querySelector("#main-content")?.textContent?.includes("QA Short Trip Edited")',
    "UI-created Trip persists across a full direct-file page reload.",
  );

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

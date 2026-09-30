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
  throw new Error("A Chromium/Chrome executable is required for browser QA.");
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

await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, sessionId);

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
const js = (value) => JSON.stringify(value);
const click = (selector) => evaluateFor(sessionId, `(() => {
  const element = document.querySelector(${js(selector)});
  if (!(element instanceof HTMLElement)) return false;
  element.click();
  return true;
})()`);
const count = (selector) => evaluateFor(sessionId, `document.querySelectorAll(${js(selector)}).length`);
const go = async (hash, screen) => {
  await send("Page.navigate", { url: `${appUrl}${hash}` }, sessionId);
  await waitFor(`Boolean(document.querySelector('[data-screen="${screen}"]'))`, `${hash} shows the ${screen} screen.`);
};
const capture = async (text) => {
  await evaluateFor(sessionId, `(() => {
    const input = document.querySelector("[data-capture-input]");
    input.focus();
    input.value = ${js(text)};
    input.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  })()`);
};
const submitCapture = () => evaluateFor(sessionId, `document.querySelector("[data-capture]").requestSubmit() ?? true`);
const noHorizontalScroll = async (label) => {
  const width = await evaluateFor(sessionId, "document.documentElement.scrollWidth");
  check(width <= 391, `${label} fits a 390px phone without sideways scrolling (scrollWidth ${width}).`);
};
const sheetFits = async (label) => {
  const overflow = await evaluateFor(sessionId, `(() => {
    const sheet = document.querySelector("dialog.sheet[open]:not(.is-closing)");
    return sheet ? sheet.scrollWidth - sheet.clientWidth : -1;
  })()`);
  check(overflow === 0, `${label} fits the phone without sideways scrolling (overflow ${overflow}).`);
};
const closeSheet = async () => {
  await click('dialog.sheet[open]:not(.is-closing) [data-act="sheet-close"]');
  await waitFor(`!document.querySelector("dialog.sheet[open]:not(.is-closing)")`, "The sheet closes.");
};
const addLine = async (form, text) => {
  await waitFor(`Boolean(document.querySelector(${js(`[data-form="${form}"]`)}))`, `The ${form} line is ready.`);
  return evaluateFor(sessionId, `(() => {
  const form = document.querySelector(${js(`[data-form="${form}"]`)});
  const field = form.querySelector("input, textarea");
  field.value = ${js(text)};
  form.requestSubmit();
  return true;
})()`);
};
const has = (selector, text) => `[...document.querySelectorAll(${js(selector)})].some((node) => node.textContent.includes(${js(text)}))`;
const day = (offset) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return date.toISOString().slice(0, 10);
};

try {
  // A first visit: an empty home that invites a journey.
  await go("#/", "home");
  await waitFor(`document.body.textContent.includes("Where to next?")`, "An empty app invites the first journey.");
  check(await evaluateFor(sessionId, "document.title") === "Ayana", "Home is titled Ayana.");
  await waitFor(`document.fonts.check('16px "Instrument Sans"') && document.fonts.check('32px "Fraunces"')`, "Bundled fonts load from file://.");
  await noHorizontalScroll("Home");

  // One tap fills the library with common things, essentials starred.
  await click('[data-act="starter"]');
  await waitFor(`document.querySelector(".toast")?.textContent.includes("added")`, "Common things are added in one tap.");
  await go("#/things", "things");
  check(await count(".library__row") === 24, "The starter library has 24 things.");
  check(await count('.star[aria-pressed="true"]') === 13, "13 starter things are marked as always brought.");

  // Library text is escaped, never HTML.
  await evaluateFor(sessionId, `(() => {
    const form = document.querySelector("[data-add-form]");
    form.elements.namedItem("name").value = '<img src=x onerror="window.__xss=1">Hat';
    form.requestSubmit();
    return true;
  })()`);
  await waitFor(`document.querySelectorAll(".library__row").length === 25`, "A typed thing joins the library.");
  check(await evaluateFor(sessionId, `!document.querySelector(".library img") && window.__xss === undefined`), "User text is rendered as text, not markup.");

  // A new journey starts with the essentials already on the list.
  await go("#/", "home");
  await click('[data-act="new-trip"]');
  await waitFor(`document.querySelector("dialog.sheet[open]:not(.is-closing) [data-trip-form]")`, "The journey sheet opens.");
  await evaluateFor(sessionId, `(() => {
    const form = document.querySelector("[data-trip-form]");
    form.elements.namedItem("name").value = "QA Lisbon";
    form.elements.namedItem("startDate").value = ${js(day(3))};
    form.elements.namedItem("endDate").value = ${js(day(8))};
    form.requestSubmit();
    return true;
  })()`);
  await waitFor(`location.hash.startsWith("#/trip/") && Boolean(document.querySelector('[data-screen="trip"] #chapter-things'))`, "Creating a journey opens it.");
  await waitFor(`document.title === "QA Lisbon · Ayana"`, "The trip page is titled after the journey.");
  await noHorizontalScroll("Trip page");
  check(await evaluateFor(sessionId, `[...document.querySelectorAll('[data-screen="trip"] section.chapter')].map((card) => card.id.replace("chapter-", "")).join(",")`) === "things,days,company,money,rhythm,journal", "Before leaving, Things leads; the other parts keep their fixed order.");
  check(await evaluateFor(sessionId, `document.querySelector("[data-bag]").getAttribute("href") === "#" + location.hash.slice(1) + "/things"`), "Before leaving, the bag opens this journey's things.");
  check(await count("#chapter-things .compartment") > 0 && await count("[data-screen='trip'] .spread") === 0, "On the journey, things are one compact card: a compartment per group.");
  check(await count('#chapter-things [data-act="sweep"][data-mode="pack"]') === 1, "The card offers the check that fits the moment.");
  await waitFor(`document.querySelector(".tip")?.textContent.includes("Every part of the journey")`, "A first visit explains the journey's cards, once.");
  await click('.tip [data-act="tip-close"]');
  await waitFor(`!document.querySelector(".tip")`, "A tip closes for good.");

  // The + bar understands phrases before saving them.
  await capture("₹450 taxi");
  await waitFor(`document.querySelector('.capture-hint__guess[data-kind="expense"]')`, "“₹450 taxi” is understood as spending.");
  await submitCapture();
  await waitFor(`document.querySelector(".purse__figure")?.textContent.includes("450")`, "The expense shows on the trip.");
  await capture("dinner 8pm tomorrow");
  await waitFor(`document.querySelector('.capture-hint__guess[data-kind="event"]')`, "“dinner 8pm tomorrow” is understood as a plan.");
  await submitCapture();
  await waitFor(`[...document.querySelectorAll("#chapter-days .moment__title")].some((node) => node.textContent === "Dinner")`, "The plan appears on its day in Days.");
  await capture("call the bank");
  await click('[data-act="kind"][data-kind="note"]');
  await waitFor(`document.querySelector('.capture-hint__guess[data-kind="note"]')`, "The guess can be changed with one tap.");
  await click('[data-act="kind"][data-kind="task"]');
  await submitCapture();
  await waitFor(`[...document.querySelectorAll(".moment__title")].some((node) => node.textContent === "Call the bank")`, "The task appears in the timeline.");
  // A compartment opens the full spread at its group.
  await click('#chapter-things .compartment');
  await waitFor(`location.hash.endsWith("/things") && Boolean(document.querySelector('[data-screen="trip-section"] .spread'))`, "A compartment opens the full Things page.");
  await waitFor(`document.querySelectorAll(".spread .token[data-thing]:not(.is-done)").length === 13`, "The 13 essentials are laid out, waiting to be packed.");
  check(await count(".suitcase__part") === await count(".pouch"), "The suitcase has a compartment for each group.");

  // One tap packs; the list and progress follow.
  await click('.spread .token[data-thing]:not(.is-done)');
  await waitFor(`document.querySelectorAll(".spread .token[data-thing]:not(.is-done)").length === 12`, "Tapping a thing packs it.");
  await waitFor(`document.querySelector(".card__sub")?.textContent.includes("1 of 13 packed")`, "Progress counts the packed thing.");

  await capture("3 socks");
  await submitCapture();
  await waitFor(`[...document.querySelectorAll(".token")].some((token) => token.textContent.includes("Socks") && token.textContent.includes("×3"))`, "Adding something already listed updates its quantity.");

  // "buy …" a belonging marks it still to get; its sheet keeps where it is now.
  await capture("buy sunscreen");
  await waitFor(`document.querySelector('.capture-hint__guess[data-kind="thing"]')?.textContent.includes("To get")`, "“buy sunscreen” is understood as something still to get.");
  await submitCapture();
  await waitFor(`[...document.querySelectorAll(".token.is-get")].some((token) => token.textContent.includes("Sunscreen"))`, "The thing shows it is still to get.");
  await waitFor(`document.querySelector(".card__sub")?.textContent.includes("1 to get")`, "The list counts what is still to get.");
  // Holding a thing opens its details, and the tap that ends the hold doesn't tick it.
  await evaluateFor(sessionId, `(async () => {
    const token = [...document.querySelectorAll(".token")].find((node) => node.textContent.includes("Sunscreen"));
    token.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, clientX: 5, clientY: 5 }));
    await new Promise((resolve) => setTimeout(resolve, 600));
    token.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
    token.click();
    window.__heldToken = token;
    return true;
  })()`);
  await waitFor(`document.querySelector("dialog.sheet[open]:not(.is-closing) [data-item-form]")`, "Holding a thing, then letting go, opens its details.");
  check(await evaluateFor(sessionId, `window.__heldToken.getAttribute("aria-pressed") === "false"`), "The tap ending a hold does not tick the thing.");
  await sheetFits("The item sheet");
  await evaluateFor(sessionId, `(() => {
    const form = document.querySelector("dialog.sheet[open]:not(.is-closing) [data-item-form]");
    form.elements.namedItem("location").value = "Hotel desk";
    form.requestSubmit();
    return true;
  })()`);
  await waitFor(`[...document.querySelectorAll(".token")].some((token) => token.getAttribute("aria-label").includes("Sunscreen") && token.getAttribute("aria-label").includes("at Hotel desk") && token.querySelector(".token__at"))`, "A thing shows it has a place right now.");

  // A whole written line becomes a group, and a group can be ticked at once.
  await capture("Bedding - 3 blankets, 2 towels, pillow cover?");
  await waitFor(`document.querySelector(".capture-hint__what strong")?.textContent === "Bedding"`, "A written line is understood as a group of things.");
  await submitCapture();
  await waitFor(`[...document.querySelectorAll(".pouch")].some((pouch) => pouch.textContent.includes("Bedding") && pouch.querySelector(".pouch__tick").getAttribute("aria-label").includes("0 of 2"))`, "The group appears, and the maybe is not counted.");
  check(await evaluateFor(sessionId, `Boolean([...document.querySelectorAll(".token.is-maybe")].find((token) => token.textContent.includes("Pillow cover")))`), "The undecided thing is shown as a maybe.");
  await evaluateFor(sessionId, `[...document.querySelectorAll(".pouch")].find((pouch) => pouch.textContent.includes("Bedding")).querySelector('[data-act="group-toggle"]').click() ?? true`);
  await waitFor(`[...document.querySelectorAll(".pouch.is-complete")].some((pouch) => pouch.textContent.includes("Bedding"))`, "Ticking the group packs all of it.");
  await evaluateFor(sessionId, `[...document.querySelectorAll(".pouch")].find((pouch) => pouch.textContent.includes("Bedding")).querySelector('[data-act="group-toggle"]').click() ?? true`);
  await waitFor(`[...document.querySelectorAll(".pouch")].some((pouch) => pouch.textContent.includes("Bedding") && !pouch.classList.contains("is-complete") && pouch.querySelector(".pouch__tick").getAttribute("aria-label").includes("0 of 2"))`, "Ticking it again unpacks the group.");
  // Two quick taps are saved in turn: the second acts on what the first showed, so they cancel out.
  await evaluateFor(sessionId, `(() => {
    const ring = () => [...document.querySelectorAll(".pouch")].find((pouch) => pouch.textContent.includes("Bedding")).querySelector('[data-act="group-toggle"]');
    ring().click();
    ring().click();
    const blankets = [...document.querySelectorAll(".token")].find((token) => token.textContent.includes("Blankets"));
    blankets.click();
    blankets.click();
    return true;
  })()`);
  await delay(1500);
  check(await evaluateFor(sessionId, `(() => {
    const pouch = [...document.querySelectorAll(".pouch")].find((candidate) => candidate.textContent.includes("Bedding"));
    const blankets = [...document.querySelectorAll(".token")].find((token) => token.textContent.includes("Blankets"));
    return !pouch.classList.contains("is-complete") && pouch.querySelector(".pouch__tick").getAttribute("aria-label").includes("0 of 2") && blankets.getAttribute("aria-pressed") === "false";
  })()`), "Two quick taps on a group, or on a thing, cancel out once saved.");

  // Hold and carry a thing into another group (a tall screen, so both groups are in view).
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 2600, deviceScaleFactor: 1, mobile: true }, sessionId);
  await evaluateFor(sessionId, `document.querySelector(".spread").scrollIntoView({ block: "start" }) ?? true`);
  await evaluateFor(sessionId, `(async () => {
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const token = [...document.querySelectorAll(".token")].find((node) => node.textContent.includes("Pillow cover"));
    const from = token.getBoundingClientRect();
    const x = from.left + 8, y = from.top + 8;
    token.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, clientX: x, clientY: y }));
    await wait(600);
    const target = [...document.querySelectorAll(".pouch")].find((pouch) => pouch.textContent.includes("Clothing"));
    const to = target.getBoundingClientRect();
    for (const step of [0.25, 0.6, 1]) {
      token.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: x + (to.left + 30 - x) * step, clientY: y + (to.top + 20 - y) * step }));
      await wait(40);
    }
    token.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
    return true;
  })()`);
  await waitFor(`[...document.querySelectorAll(".pouch")].find((pouch) => pouch.textContent.includes("Clothing"))?.textContent.includes("Pillow cover")`, "Holding and dragging carries a thing into another group.");
  await waitFor(`document.querySelector(".toast")?.textContent.includes("Undo")`, "Moving a thing can be undone.");
  await click('.toast [data-act="toast-action"], .toast button');
  await waitFor(`[...document.querySelectorAll(".pouch")].find((pouch) => pouch.textContent.includes("Bedding"))?.textContent.includes("Pillow cover")`, "Undo brings it back.");
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, sessionId);

  // The page: the whole list as text. Editing it previews what changes, then saves.
  await click('[data-act="page"]');
  await waitFor(`document.querySelector("dialog.sheet[open]:not(.is-closing) textarea[name=list]")?.value.includes("Bedding: 3 Blankets, 2 Towels, Pillow cover?")`, "The page shows the list as written lines.");
  await sheetFits("The page");
  await evaluateFor(sessionId, `(() => {
    const area = document.querySelector("dialog.sheet[open]:not(.is-closing) textarea[name=list]");
    area.value = area.value.replace(", Pillow cover?", "") + "\\nSnacks: 4 granola bars, dates?";
    area.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  })()`);
  await waitFor(`document.querySelector(".page-form__changes")?.textContent.includes("2 new") && document.querySelector(".page-form__changes")?.textContent.includes("Takes off Pillow cover")`, "Before saving, the page says what will change.");
  await waitFor(`document.querySelector("dialog.sheet[open]:not(.is-closing) button[type=submit]")?.textContent.includes("take off 1")`, "Taking things off is named on the save button.");
  await click('dialog.sheet[open]:not(.is-closing) button[type="submit"]');
  await waitFor(`[...document.querySelectorAll(".pouch")].some((pouch) => pouch.textContent.includes("Snacks") && pouch.textContent.includes("Granola bars") && pouch.querySelector(".token.is-maybe"))`, "Saving lays out the new group.");
  check(await evaluateFor(sessionId, `![...document.querySelectorAll(".token")].some((token) => token.textContent.includes("Pillow cover"))`), "A thing no longer written is taken off.");

  // The sweep: one thing at a time.
  await click('[data-act="sweep"][data-mode="pack"]');
  await waitFor(`document.querySelector("dialog.sweep[open] [data-card]")`, "Packing one by one opens the sweep.");
  await click('dialog.sweep [data-act="yes"]');
  await waitFor(`document.querySelector(".sweep__count")?.textContent.trim().startsWith("2 /")`, "The sweep moves to the next thing.");
  await click('dialog.sweep [data-act="undo"]');
  await waitFor(`document.querySelector(".sweep__count")?.textContent.trim().startsWith("1 /")`, "The last decision can be undone.");
  await click('dialog.sweep [data-act="yes"]');
  await click('dialog.sweep [data-act="close"]');
  await waitFor(`!document.querySelector("dialog.sweep") && document.querySelector(".card__sub")?.textContent.includes("2 of 17 packed")`, "Closing the sweep keeps what was packed.");

  // Setting off moves packed things to "with me".
  await click('[data-act="set-off"]');
  await waitFor(`document.querySelector('.segmented__item.is-on')?.textContent.includes("Away")`, "Setting off switches to the Away moment.");
  await waitFor(`document.querySelector(".card__sub")?.textContent.includes("2 of 2 with you")`, "Packed things are now with you.");

  const tripId = await evaluateFor(sessionId, `location.hash.split("/")[2]`);
  await go(`#/trip/${tripId}`, "trip");
  await addLine("things", "2 buffs");
  await waitFor(`document.querySelector(".toast")?.textContent.includes("2 buffs")`, "A thing can be added from the journey's card.");

  // Plans open as a sheet with reminders, and money still to pay is kept apart.
  await evaluateFor(sessionId, `[...document.querySelectorAll('[data-act="open-moment"]')].find((node) => node.textContent.includes("Dinner")).click() ?? true`);
  await waitFor(`document.querySelector("dialog.sheet[open]:not(.is-closing)")?.textContent.includes("Remind me")`, "A plan opens with its reminder choices.");
  await sheetFits("The plan sheet");
  check(await evaluateFor(sessionId, `document.querySelector('dialog.sheet[open]:not(.is-closing) input[name="timeZone"]')?.value.includes("/")`), "A plan can keep its own time zone.");
  await closeSheet();
  await capture("pay homestay ₹3200 by friday");
  await waitFor(`document.querySelector('.capture-hint__guess[data-kind="expense"]')?.textContent.includes("To pay")`, "“pay …” is understood as money still to pay.");
  await submitCapture();
  await waitFor(`document.querySelectorAll(".ribbon__day .ribbon__dots i").length >= 2`, "Days with plans carry dots on the ribbon.");
  await evaluateFor(sessionId, `(async () => {
    const dates = [...document.querySelectorAll(".ribbon__day")].map((day) => day.dataset.date);
    for (const date of dates) {
      document.querySelector('.ribbon__day[data-date="' + date + '"]')?.click();
      await new Promise((resolve) => setTimeout(resolve, 120));
      if ([...document.querySelectorAll("#chapter-days .moment__title")].some((node) => node.textContent.includes("Homestay"))) return true;
    }
    return false;
  })()`);
  await waitFor(has("#chapter-days .moment__title", "Homestay"), "The payment waits on its day.");
  await evaluateFor(sessionId, `[...document.querySelectorAll('#chapter-days [data-act="open-moment"]')].find((node) => node.textContent.includes("Homestay")).click() ?? true`);
  await waitFor(`document.querySelector('dialog.sheet[open]:not(.is-closing) input[name="category"]')`, "A payment opens as something that can be edited.");
  await evaluateFor(sessionId, `(() => {
    const form = document.querySelector("dialog.sheet[open]:not(.is-closing) form");
    form.elements.namedItem("category").value = "Stay";
    form.elements.namedItem("notes").value = "Pay Lakshmi by UPI";
    form.querySelector('button[type="submit"]').click();
    return true;
  })()`);
  await waitFor(`!document.querySelector("dialog.sheet[open]:not(.is-closing)")`, "Saving a payment closes its sheet.");
  await click('[data-act="money"]');
  await waitFor(`document.querySelector("dialog.sheet[open]:not(.is-closing)")?.textContent.includes("To pay") && document.querySelector("dialog.sheet[open]:not(.is-closing)")?.textContent.includes("Homestay")`, "The money sheet lists what's still to pay.");
  await sheetFits("The money sheet");
  await addLine("expense", "120 chai");
  await waitFor(`${has("dialog.sheet[open]:not(.is-closing) .ledger__what", "Chai")} && document.querySelector(".purse__figure")?.textContent.includes("570")`, "Spending can be added right in the money sheet.");
  await evaluateFor(sessionId, `document.querySelector("dialog.sheet[open]:not(.is-closing) details.fold").open = true`);
  await addLine("category", "Food 3000");
  await waitFor(`${has("dialog.sheet[open]:not(.is-closing) .ledger__what", "Food")} && ${has("dialog.sheet[open]:not(.is-closing) .ledger__what", "of ₹3,000")}`, "A category can be budgeted in one line.");
  await closeSheet();

  // Every part of the journey, on its page, with the same standing.
  check(await count(".chapters__item") === 6, "The journey's index names all six parts.");
  await click('[data-act="chapter"][data-chapter="company"]');
  await waitFor(`(() => { const box = document.querySelector("#chapter-company").getBoundingClientRect(); return box.top >= 0 && box.top < innerHeight - 120 && scrollY > 200; })()`, "The index takes you straight to a part.");
  await addLine("journal", "Pasteis de nata warm from the oven.");
  await waitFor(has("#chapter-journal .leaf__entry", "Pasteis de nata"), "A journal line can be written right on the journey.");
  await addLine("rhythm", "Stretch daily");
  await waitFor(has("#chapter-rhythm .beat", "Stretch"), "A line ending in daily becomes a habit.");
  await addLine("rhythm", "Ride tram 28");
  await waitFor(has("#chapter-rhythm .moment__title", "Ride tram 28"), "Any other line becomes a goal.");
  await addLine("company", "Rui - fado singer at the tasca");
  await waitFor(has("#chapter-company .face", "Rui"), "Someone you meet shows as a face.");

  // The fuller pages: journal, rhythm, people and places.
  await go(`#/trip/${tripId}/journal`, "trip-section");
  await addLine("entry", "The tram up to the castle was the best part of the day.");
  await waitFor(has(".memory", "tram up to the castle"), "A journal entry is kept.");
  await go(`#/trip/${tripId}/rhythm`, "trip-section");
  await addLine("goal", "See the sunset at the miradouro");
  await waitFor(has(".moment__title", "miradouro"), "A goal is added in one line.");
  await addLine("habit", "Walk 5 km daily");
  await waitFor(`${has(".habit-row", "Walk 5 km")} && ${has(".habit-row small", "Daily")}`, "A habit reads its cadence from the words.");
  check(await count(".habit-row .habit-day") > 0, "Each habit lays out the journey's days.");
  await go(`#/trip/${tripId}/people`, "trip-section");
  await addLine("person", "Ana - guide at the castle");
  await waitFor(has(".face-card", "guide at the castle"), "Someone you met is added with how you met.");
  await go("#/", "home");
  await waitFor(`document.querySelectorAll(".tile").length === 6`, "Home shows every part of the journey as an equal tile.");
  await click('.tile__link[data-chapter="money"]');
  await waitFor(`location.hash.startsWith("#/trip/") && document.querySelector("#chapter-money") && Math.abs(document.querySelector("#chapter-money").getBoundingClientRect().top) < 80`, "A tile opens the journey at that part.");
  await noHorizontalScroll("People & places");
  await go("#/people", "people");
  await waitFor(has(".person-row", "Ana"), "People you meet join your People.");
  await go("#/documents", "documents");
  await addLine("document", "Passport - Z1234567");
  await waitFor(has(".person-row", "Z1234567"), "A document is added with its number.");

  // The guide: every part, with phrases to try in the + bar.
  await go("#/guide", "guide");
  check(await count(".guide__part") === 9, "The guide covers every part of the app.");
  await click('.guide__part [data-act="try"]');
  await waitFor(`document.querySelector("[data-capture-input]").value === "charger"`, "An example in the guide goes straight into the + bar.");
  await evaluateFor(sessionId, `(() => { const input = document.querySelector("[data-capture-input]"); input.value = ""; input.dispatchEvent(new Event("input", { bubbles: true })); input.blur(); return true; })()`);
  await noHorizontalScroll("The guide");

  // Inbox: something with no journey can be moved where it belongs.
  await go("#/inbox", "inbox");
  await capture("The old tram line closes early on Sundays, worth knowing next time");
  await submitCapture();
  await waitFor(`document.querySelectorAll(".inbox__row").length === 1`, "With no journey in view, a note waits in the inbox.");
  await click('[data-act="sort"]');
  await waitFor(`document.querySelector("dialog.sheet[open]:not(.is-closing)")?.textContent.includes("What is it")`, "The inbox offers somewhere to move it.");
  await sheetFits("The move sheet");
  await evaluateFor(sessionId, `document.querySelector("dialog.sheet[open]:not(.is-closing) form").requestSubmit() ?? true`);
  await waitFor(`document.querySelectorAll(".inbox__row").length === 0`, "Moving it clears the inbox.");
  await capture("note: Travel insurance policy for the whole year");
  await submitCapture();
  await waitFor(`document.querySelectorAll(".inbox__row").length === 1`, "Another note waits in the inbox.");
  await click('[data-act="sort"]');
  await waitFor(`document.querySelector("dialog.sheet[open]:not(.is-closing) textarea[name=content]")`, "The note can be tidied while moving it.");
  await click('dialog.sheet[open]:not(.is-closing) [data-act="dest"][data-value="document"]');
  await waitFor(`document.querySelector('dialog.sheet[open]:not(.is-closing) input[name="reference"]')`, "Moving to documents asks for its number.");
  await evaluateFor(sessionId, `(() => {
    const form = document.querySelector("dialog.sheet[open]:not(.is-closing) form");
    form.elements.namedItem("content").value = "Travel insurance";
    form.elements.namedItem("reference").value = "POL-7781";
    form.querySelector('button[type="submit"]').click();
    return true;
  })()`);
  await waitFor(`document.querySelectorAll(".inbox__row").length === 0`, "The document leaves the inbox.");
  await go("#/documents", "documents");
  await waitFor(`${has(".person-row", "Travel insurance")} && ${has(".person-row", "POL-7781")} && ${has(".person-row", "Insurance")}`, "It arrives as an insurance document with its number.");
  await go(`#/trip/${tripId}`, "trip");

  // Data survives a full reload of the file.
  await send("Page.reload", { ignoreCache: true }, sessionId);
  await waitFor(`document.querySelector(".hero__title")?.textContent === "QA Lisbon"`, "The journey persists across a reload.");

  // Home shows the journey, and the safety net keeps a snapshot.
  await go("#/", "home");
  await waitFor(`document.querySelector("a.hero .hero__title")?.textContent === "QA Lisbon"`, "Home focuses on the upcoming journey.");
  await go("#/settings", "settings");
  await waitFor(`document.querySelector(".safety")?.textContent.includes("snapshot")`, "Settings explains the safety net.");
  await waitFor(`(async () => { document.querySelector('[data-act="theme"][data-theme="dark"]')?.click(); await new Promise((r) => setTimeout(r, 50)); return document.documentElement.dataset.theme === "dark"; })()`, "Dark theme can be chosen.");

  // A backup file keeps everything; restoring it puts back exactly that, and nothing since.
  const saveBackup = async () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "ayana-backup-"));
    await send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: folder });
    await click('[data-act="export"]');
    const deadline = Date.now() + 10_000;
    while (Date.now() < deadline) {
      const [name] = fs.readdirSync(folder).filter((file) => file.endsWith(".json"));
      if (name) return path.join(folder, name);
      await delay(100);
    }
    throw new Error("The backup file was never saved.");
  };
  const backupFile = await saveBackup();
  const saved = JSON.parse(fs.readFileSync(backupFile, "utf8"));
  check(saved.data.trips.some((trip) => trip.name === "QA Lisbon") && saved.data.tripItems.length > 0 && saved.data.itineraryEvents.length > 0, "The backup file holds the journey, its things and its plans.");
  await go(`#/trip/${tripId}/things`, "trip-section");
  const tokens = `[...document.querySelectorAll(".token")].map((token) => token.textContent.trim()).join("|")`;
  await waitFor(`document.querySelectorAll(".token").length > 0`, "The journey's things are shown.");
  const thingsAtBackup = await evaluateFor(sessionId, tokens);
  await capture("kite");
  await submitCapture();
  await waitFor(has(".token", "Kite"), "Something added after the backup is on the journey.");
  await go("#/settings", "settings");
  const { root } = await send("DOM.getDocument", {}, sessionId);
  const { nodeId } = await send("DOM.querySelector", { nodeId: root.nodeId, selector: "[data-restore-file]" }, sessionId);
  await send("DOM.setFileInputFiles", { nodeId, files: [backupFile] }, sessionId);
  await waitFor(`Boolean(document.querySelector('dialog.sheet[open]:not(.is-closing) [data-act="yes"]'))`, "Restoring asks first, saying what the file holds.");
  await click('dialog.sheet[open]:not(.is-closing) [data-act="yes"]');
  await waitFor(has(".toast", "Restored"), "The backup is restored.");
  const again = JSON.parse(fs.readFileSync(await saveBackup(), "utf8"));
  check(JSON.stringify(again.data) === JSON.stringify(saved.data), "After restoring, every record is exactly as it was saved.");
  await go(`#/trip/${tripId}/things`, "trip-section");
  await waitFor(`${tokens} === ${js(thingsAtBackup)}`, "The journey is back as it was: what came after the backup is gone.");
  await go("#/settings", "settings");

  // On the last day, one quiet list of what's still open.
  await go("#/", "home");
  await click('[data-act="new-trip"]');
  await waitFor(`document.querySelector("dialog.sheet[open]:not(.is-closing) [data-trip-form]")`, "The journey sheet opens again.");
  await evaluateFor(sessionId, `(() => {
    const form = document.querySelector("[data-trip-form]");
    form.elements.namedItem("name").value = "QA Last day";
    form.elements.namedItem("startDate").value = ${js(day(-2))};
    form.elements.namedItem("endDate").value = ${js(day(0))};
    form.requestSubmit();
    return true;
  })()`);
  await waitFor(`document.title === "QA Last day · Ayana"`, "A journey ending today opens.");
  await waitFor(`${js("things,days,company,money,rhythm,journal")} === [...document.querySelectorAll('[data-screen="trip"] section.chapter')].map((card) => card.id.replace("chapter-", "")).join(",")`, "On the last day Things leads; the other parts keep their fixed order.");
  await waitFor(`${js("days,company,money,things,rhythm,journal")} === [...document.querySelectorAll('[data-screen="trip"] [data-act="chapter"]')].map((link) => link.dataset.chapter).join(",")`, "The index under the sky keeps the fixed order.");
  await capture("pay guesthouse 1500");
  await submitCapture();
  await waitFor(`document.querySelector(".leaving")?.textContent.includes("still to pay")`, "The last day lists money still to pay before leaving.");
  await evaluateFor(sessionId, `[...document.querySelectorAll('[data-act="complete"]')].find((node) => node.closest(".moment")?.textContent.includes("Guesthouse")).click() ?? true`);
  await waitFor(`document.querySelector(".leaving--clear")`, "Once it's paid, the page says it's clear to leave.");
  await go("#/", "home");
  await click('[data-act="new-trip"]');
  await waitFor(`document.querySelector("dialog.sheet[open]:not(.is-closing) [data-trip-form]")`, "A third journey can start.");
  await evaluateFor(sessionId, `(() => {
    const form = document.querySelector("[data-trip-form]");
    form.elements.namedItem("name").value = "QA Weekend";
    form.elements.namedItem("startDate").value = ${js(day(-1))};
    form.elements.namedItem("endDate").value = ${js(day(1))};
    form.requestSubmit();
    return true;
  })()`);
  await waitFor(`document.title === "QA Weekend · Ayana"`, "An overlapping journey opens.");
  await waitFor(`${js("days,company,money,things,rhythm,journal")} === [...document.querySelectorAll('[data-screen="trip"] section.chapter')].map((card) => card.id.replace("chapter-", "")).join(",")`, "Away, the parts sit in their fixed order: days, people and places, money, things, rhythm, journal.");
  await waitFor(`(() => {
    const bag = document.querySelector("[data-bag]");
    return bag.getAttribute("href") === "#" + location.hash.slice(1) + "/things" && bag.getAttribute("aria-label") === "Things for QA Weekend";
  })()`, "Inside a journey, the bag opens that journey's things.");
  await go("#/", "home");
  await waitFor(`document.querySelector(".postcard")?.textContent.includes("Day ")`, "A journey under way at the same time leads the shelf with its day.");
  await waitFor(`${js("days,company,money,things,rhythm,journal")} === [...document.querySelectorAll('[data-screen="home"] .tiles .tile__link')].map((link) => link.dataset.chapter).join(",")`, "Home's tiles keep the fixed order.");
  await go("#/settings", "settings");
  await waitFor(`document.querySelector("[data-bag]").getAttribute("href") === "#/things" && document.querySelector("[data-bag]").getAttribute("aria-label") === "Your things"`, "With no journey in focus, the bag opens your things.");

  // The + opens the bar and, while open, is an × that clears and closes it.
  await go(`#/trip/${await evaluateFor(sessionId, `(async () => { const all = await new Promise((resolve) => { const open = indexedDB.open("ayana"); open.onsuccess = () => { const request = open.result.transaction("trips").objectStore("trips").getAll(); request.onsuccess = () => resolve(request.result); }; }); return all.find((trip) => trip.name === "QA Weekend").id; })()`)}`, "trip");
  const weekend = await evaluateFor(sessionId, `location.hash.split("/")[2]`);
  check(await evaluateFor(sessionId, `document.querySelector('[data-act="plus"]').getAttribute("aria-label")`) === "Add something", "The + is a real button.");
  await click('[data-act="plus"]');
  await waitFor(`document.activeElement?.matches("[data-capture-input]") && document.querySelector(".capture").classList.contains("is-open")`, "Tapping + opens the bar; the + turns into ×.");
  await capture("half a thought");
  await click('[data-act="plus"]');
  await waitFor(`document.querySelector("[data-capture-input]").value === "" && !document.querySelector(".capture").classList.contains("is-open")`, "Tapping × clears the bar and closes it.");

  // The + bar understands intentions, habits and people.
  await capture("meet Ravi at the station today 11pm");
  await waitFor(`document.querySelector(".capture-hint__kind")?.textContent.trim() === "To meet"`, "“meet Ravi …” is understood as someone to meet.");
  await submitCapture();
  await waitFor(`document.querySelector('#chapter-company .face__avatar.is-expected')`, "Someone expected shows on the journey as a dashed face.");
  check(await count("#chapter-days .face-mark.is-expected") > 0, "The plan on the Days rail shows who's in it.");
  await capture("hope to swim in the river");
  await waitFor(`document.querySelector(".capture-hint__kind")?.textContent.trim() === "Intention"`, "“hope to …” is understood as an intention.");
  await submitCapture();
  await capture("stretch daily");
  await waitFor(`document.querySelector(".capture-hint__kind")?.textContent.trim() === "Habit"`, "“stretch daily” is understood as a habit.");
  await submitCapture();
  await waitFor(`document.querySelector("[data-capture-input]").value === ""`, "The habit is saved.");

  // Expected people: listed on the page, filled in once met.
  await go(`#/trip/${weekend}/people`, "trip-section");
  await waitFor(`document.querySelector("#expected .face-card--expected")?.textContent.includes("Ravi")`, "The People page lists who you're expecting.");
  check(await count(".people-everyone") === 1, "“Everyone you've met” is one tap away.");
  await click('#expected [data-act="met"]');
  await waitFor(`!document.querySelector("#expected") && document.querySelector(".face-grid")?.textContent.includes("Ravi")`, "Once met, they join the people you met.");

  // Plans without a time are all day; stays span their days; unticking takes meetings back.
  await go(`#/trip/${weekend}`, "trip");
  await capture("staying with Mira today to tomorrow");
  await submitCapture();
  await waitFor(`[...document.querySelectorAll("#chapter-days .moment")].some((row) => row.textContent.includes("Staying with Mira") && row.querySelector(".moment__clock")?.textContent.trim() === "1 of 2")`, "A stay from today to tomorrow shows on today as 1 of 2.");
  await capture("picnic by the river today");
  await waitFor(`document.querySelector(".capture-hint__what")?.textContent.includes("all day")`, "A plan without a time is read as all day.");
  await submitCapture();
  await waitFor(`[...document.querySelectorAll("#chapter-days .moment")].some((row) => row.textContent.includes("Picnic by the river") && row.querySelector(".moment__clock")?.textContent.trim() === "all day")`, "It sits on the day as all day.");
  await capture("meet Kiran today 11:30pm");
  await submitCapture();
  const kiran = `[...document.querySelectorAll("#chapter-days .moment")].find((row) => row.textContent.includes("Meet Kiran"))`;
  await waitFor(`${kiran}?.querySelector('[data-act="complete"]')`, "The plan to meet Kiran is on the rail.");
  await evaluateFor(sessionId, `${kiran}.querySelector('[data-act="complete"]').click() ?? true`);
  await waitFor(`[...document.querySelectorAll("#chapter-company .face")].some((face) => face.textContent.includes("Kiran") && !face.querySelector(".is-expected"))`, "Ticking the plan meets Kiran.");
  await evaluateFor(sessionId, `${kiran}.querySelector('[data-act="complete"]').click() ?? true`);
  await waitFor(`[...document.querySelectorAll("#chapter-company .face")].some((face) => face.textContent.includes("Kiran") && face.querySelector(".is-expected"))`, "Unticking it takes the meeting back: Kiran is expected again.");

  // The journal, away: today's rhythm first, intentions folded to a count.
  await go(`#/trip/${weekend}/journal`, "trip-section");
  await waitFor(`document.querySelector('[data-screen="trip-section"] .page > .card')?.id === "today-rhythm"`, "Away, the journal opens with today's rhythm.");
  check(await evaluateFor(sessionId, `document.querySelector("details#intentions")?.open === false`), "Away, intentions fold to a count.");
  await click('#today-rhythm [data-act="check"]');
  await waitFor(`document.querySelector('#today-rhythm [data-act="check"]')?.getAttribute("aria-pressed") === "true"`, "A habit ticks from the journal.");

  // The shortcut in the bar is chosen in Settings.
  await go("#/settings", "settings");
  await click('[data-act="shortcut"][data-choice="journal"]');
  await waitFor(`document.querySelector('[data-act="shortcut"][data-choice="journal"]')?.getAttribute("aria-checked") === "true"`, "The shortcut can be Journal & rhythm.");
  await go(`#/trip/${weekend}`, "trip");
  await waitFor(`document.querySelector("[data-bag]").getAttribute("href") === ${js(`#/trip/${weekend}/journal`)} && document.querySelector("[data-bag]").classList.contains("has-ring")`, "It opens this journey's journal, with a ring for today's habits.");
  await go("#/settings", "settings");
  await click('[data-act="shortcut"][data-choice="things"]');
  await waitFor(`document.querySelector("[data-bag]").getAttribute("href") === "#/things"`, "Back to Things, with nothing in focus it opens your things.");

  // Hold the shortcut to switch it: the choices rise, slide onto one and let go.
  const center = (selector) => evaluateFor(sessionId, `(() => { const r = document.querySelector(${js(selector)}).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  const mouse = (type, point) => send("Input.dispatchMouseEvent", { type, x: point.x, y: point.y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 }, sessionId);
  await go(`#/trip/${weekend}`, "trip");
  // Wait for the page change to finish: while a view transition runs, taps go to the page as a whole.
  await waitFor(`!document.getAnimations().some((animation) => String(animation.effect?.pseudoElement ?? "").startsWith("::view-transition"))`, "The journey has settled.");
  const shortcutAt = await center("[data-bag]");
  await mouse("mouseMoved", shortcutAt);
  await mouse("mousePressed", shortcutAt);
  await delay(650);
  check(await evaluateFor(sessionId, `!document.querySelector(".switcher").hidden && document.querySelectorAll(".switcher__item").length === 3`), "Holding the shortcut raises its three choices.");
  const journalAt = await center('[data-switch="journal"]');
  for (let step = 1; step <= 6; step += 1) {
    await mouse("mouseMoved", { x: shortcutAt.x + (journalAt.x - shortcutAt.x) * step / 6, y: shortcutAt.y + (journalAt.y - shortcutAt.y) * step / 6 });
  }
  await mouse("mouseReleased", journalAt);
  await waitFor(`document.querySelector(".switcher").hidden && document.querySelector("[data-bag]").getAttribute("href") === ${js(`#/trip/${weekend}/journal`)} && location.hash === ${js(`#/trip/${weekend}`)}`, "Sliding onto Journal & rhythm and letting go switches the shortcut, without opening it.");
  await go("#/settings", "settings");
  await click('[data-act="shortcut"][data-choice="things"]');
  await waitFor(`document.querySelector('[data-act="shortcut"][data-choice="things"]')?.getAttribute("aria-checked") === "true"`, "The shortcut is back to Things.");

  // Desktop: the same app with room, and a mouse's manners.
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
  await send("Emulation.setTouchEmulationEnabled", { enabled: false }, sessionId);
  await go(`#/trip/${weekend}`, "trip");
  await waitFor(`getComputedStyle(document.querySelector(".chapter-flow")).columnCount === "2"`, "On a desktop the journey's parts flow in two columns.");
  check(await evaluateFor(sessionId, `document.documentElement.scrollWidth <= innerWidth`), "No sideways scrolling at 1440px.");
  await go(`#/trip/${weekend}/things`, "trip-section");
  await waitFor(`getComputedStyle(document.querySelector(".spread")).gridTemplateColumns.split(" ").length === 4`, "On a desktop the spread has four columns.");
  await waitFor(`!document.getAnimations().some((animation) => String(animation.effect?.pseudoElement ?? "").startsWith("::view-transition"))`, "The things page has settled.");
  const tokenAt = await center(".spread .token");
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: tokenAt.x, y: tokenAt.y, button: "right", buttons: 2, clickCount: 1 }, sessionId);
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: tokenAt.x, y: tokenAt.y, button: "right", buttons: 0, clickCount: 1 }, sessionId);
  await waitFor(`document.querySelector("dialog.sheet[open]:not(.is-closing)")`, "Right-clicking a thing opens its details.");
  await closeSheet();
  await evaluateFor(sessionId, `document.activeElement?.blur() ?? true`);
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "/", text: "/", code: "Slash" }, sessionId);
  await waitFor(`document.activeElement?.matches("[data-capture-input]")`, "“/” jumps to the + bar.");
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }, sessionId);
  // A tablet: wide, but touch.
  await send("Emulation.setDeviceMetricsOverride", { width: 834, height: 1194, deviceScaleFactor: 2, mobile: true }, sessionId);
  await go(`#/trip/${weekend}`, "trip");
  await waitFor(`getComputedStyle(document.querySelector(".chapter-flow")).columnCount === "2" && document.documentElement.scrollWidth <= innerWidth`, "On a tablet the journey uses two columns, with no sideways scrolling.");
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, sessionId);

  // Unknown links recover to home.
  await send("Page.navigate", { url: `${appUrl}#/no-such-place` }, sessionId);
  await waitFor(`location.hash === "#/" && Boolean(document.querySelector('[data-screen="home"]'))`, "Unknown routes recover to home.");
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

console.log(`PASS: ${checks} Chromium checks of the app opened straight from index.html`);

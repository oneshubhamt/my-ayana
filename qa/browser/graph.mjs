import assert from "node:assert/strict";
import { before, after, afterEach, test } from "node:test";
import { build } from "esbuild";
import { browserFor } from "../support/browser.mjs";

await build({ stdin: { contents: 'export { AppDatabase } from "./src/data/database"; export { GraphRepository } from "./src/data/graph-store"; export * as Graph from "./src/domain/graph";', resolveDir: process.cwd() }, bundle: true, platform: "browser", format: "esm", target: "es2020", outfile: ".build/graph-browser.mjs" });
const pages = browserFor({ before, after, afterEach });
const load = `globalThis.graphModules ??= await import(new URL(".build/graph-browser.mjs", location.href)); globalThis.graphDatabase ??= new graphModules.AppDatabase(); globalThis.graphRepo ??= new graphModules.GraphRepository(graphDatabase);`;

test("real IndexedDB commits graph actions and Web Locks reject a stale writer across tabs", async () => {
  const first = await pages.open();
  await first.go("#/", "home");
  const record = await first.evaluate(`(async () => { ${load}
    const id = graphModules.Graph.uuid7();
    await graphRepo.commit({ expect: [{ id, revision: null }], put: [{ id, kind: "thing", inbox: false, data: { name: "Camera", aliases: [], essential: true, quantity: 1 } }] });
    return (await graphRepo.related(id)).record;
  })()`);
  const second = await pages.tab(first);
  await second.go("#/", "home");
  const change = (name) => `(async () => { ${load}
    const record = ${JSON.stringify(record)};
    try { await graphRepo.commit({ expect: [{ id: record.id, revision: record.revision }], put: [{ id: record.id, kind: record.kind, inbox: false, data: { ...record.data, name: ${JSON.stringify(name)} } }] }); return "saved"; }
    catch (error) { return error.name; }
  })()`;
  const results = await Promise.all([first.evaluate(change("First")), second.evaluate(change("Second"))]);
  assert.deepEqual(results.sort(), ["StaleGraphAction", "saved"].sort());
  assert.equal(await first.evaluate(`graphRepo.snapshot().then(snapshot => snapshot.events.length)`), 2);
  await first.reload();
  assert.equal(await first.evaluate(`(async () => { ${load} return (await graphRepo.view()).records.length; })()`), 1);
});

test("a corrupt theme mirror is repaired from durable settings and follows another tab's commit", async () => {
  const first = await pages.open();
  await first.go("#/", "home");
  await first.evaluate(`(async () => { ${load} await graphRepo.setSetting("theme", "dark"); })()`);
  await first.waitFor(`document.documentElement.dataset.theme === "dark"`, "The committed theme is applied.");
  await first.evaluate(`localStorage.setItem("ayana.theme", "light")`);
  await first.reload();
  await first.waitFor(`document.documentElement.dataset.theme === "dark" && localStorage.getItem("ayana.theme") === "dark"`, "The disposable mirror is repaired.");
  const second = await pages.tab(first);
  await second.go("#/", "home");
  await second.evaluate(`(async () => { ${load} await graphRepo.setSetting("theme", "light"); })()`);
  await first.waitFor(`document.documentElement.dataset.theme === "light"`, "Another tab's committed preference is applied.");
});

test("portable preferences ignore stale local choices, survive reloads and update another tab", async () => {
  const first = await pages.open({ instrument: `for (const [key, value] of Object.entries({ learning: "on", grouping: "off", reader: "rules", sky: "simple", shortcut: "journal" })) localStorage.setItem("ayana." + key, value);` });
  await first.go("#/settings", "settings");
  const checked = (selector) => `document.querySelector(${JSON.stringify(selector)})?.getAttribute("aria-checked") === "true"`;
  assert.equal(await first.evaluate(checked('[data-act="learning"][data-on="no"]')), true);
  assert.equal(await first.evaluate(checked('[data-act="reader"][data-engine="lattice"]')), true);
  const choices = { sky: "simple", moon: "english", shortcut: "people", reader: "rules", grouping: "off", learning: "on" };
  await first.evaluate(`(async () => { ${load} for (const [key, value] of Object.entries(${JSON.stringify(choices)})) await graphRepo.setSetting(key, value); })()`);
  await first.reload();
  for (const selector of ['[data-act="sky-style"][data-style="simple"]', '[data-act="moon-names"][data-names="english"]', '[data-act="shortcut"][data-choice="people"]', '[data-act="reader"][data-engine="rules"]', '[data-act="grouping"][data-on="no"]', '[data-act="learning"][data-on="yes"]']) {
    assert.equal(await first.evaluate(checked(selector)), true, selector);
  }
  const second = await pages.tab(first); await second.go("#/settings", "settings");
  await second.click('[data-act="learning"][data-on="no"]');
  await first.waitFor(checked('[data-act="learning"][data-on="no"]'), "The other tab applies the committed opt-out.");
  await second.click('[data-act="grouping"][data-on="yes"]');
  await first.waitFor(checked('[data-act="grouping"][data-on="yes"]'), "Grouping also follows its durable setting.");
});

test("a failed preference save keeps the previous choice and appends no change", async () => {
  const page = await pages.open(); await page.go("#/settings", "settings");
  await page.evaluate(`(async () => { ${load}
    window.beforeSettings = await graphRepo.snapshot();
    window.originalPut = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (record, ...args) {
      if (this.name === "settings" && record.key === "reader") throw new DOMException("The setting could not be saved.", "QuotaExceededError");
      return originalPut.call(this, record, ...args);
    };
  })()`);
  await page.click('[data-act="reader"][data-engine="rules"]');
  await page.waitFor(`document.querySelector('[data-toasts]')?.textContent.includes("could not be saved")`, "The failed save is visible.");
  assert.equal(await page.evaluate(`document.querySelector('[data-act="reader"][data-engine="lattice"]').getAttribute("aria-checked")`), "true");
  assert.equal(await page.evaluate(`(async () => { IDBObjectStore.prototype.put = originalPut; return JSON.stringify(await graphRepo.snapshot()) === JSON.stringify(beforeSettings); })()`), true);
});

test("an indexed journey snapshot is bounded, remembered and selectively invalidated across tabs", async () => {
  const first = await pages.open(); await first.go("#/", "home");
  const fixture = await first.evaluate(`(async () => { ${load}
    const draft = (id, kind, data, owner) => ({ id, kind, data, inbox: false, ...(owner ? { owner } : {}) });
    const journeys = [graphModules.Graph.uuid7(), graphModules.Graph.uuid7()];
    const records = journeys.map((id, index) => draft(id, "journey", { name: "Journey " + index, dates: { first: "2026-10-01", last: "2026-10-10" }, stay: "short", zone: "UTC", currency: "INR", rates: [] }));
    const things = [];
    for (const owner of journeys) for (let index = 0; index < 200; index++) {
      const thing = graphModules.Graph.uuid7(); things.push(thing);
      records.push(draft(thing, "thing", { name: owner + " Thing " + index, aliases: [], essential: false, quantity: 1 }));
      records.push(draft(graphModules.Graph.uuid7(), "carried", { thing, condition: { state: "need" }, quantity: 1, maybe: false, toGet: false, acquired: false }, owner));
    }
    await graphRepo.commit({ expect: records.map(({ id }) => ({ id, revision: null })), put: records });
    window.transactions = 0;
    const database = await graphDatabase.open(), queries = new WeakSet();
    const transaction = database.transaction, getAll = IDBObjectStore.prototype.getAll;
    database.transaction = function (...args) { window.transactions++; const tx = transaction.apply(this, args); queries.add(tx); return tx; };
    IDBObjectStore.prototype.getAll = function (...args) { if (queries.has(this.transaction) && ["records", "links", "events"].includes(this.name)) throw new Error("An indexed journey must not scan a whole store."); return getAll.apply(this, args); };
    let elapsed;
    try { const start = performance.now(); window.keptJourney = await graphRepo.journey(journeys[0]); elapsed = performance.now() - start; }
    finally { delete database.transaction; IDBObjectStore.prototype.getAll = getAll; }
    window.cachedGeneration = graphDatabase.generation;
    return { journeys, things: [things[0], things[200]], count: keptJourney.records.length, transactions, elapsed };
  })()`);
  assert.equal(fixture.count, 401); assert.equal(fixture.transactions, 1);
  console.log(`Indexed graph journey: 401 of 802 records, one transaction, ${fixture.elapsed.toFixed(1)} ms.`);
  assert.equal(await first.evaluate(`graphRepo.journey(${JSON.stringify(fixture.journeys[0])}).then(value => value === keptJourney)`), true);
  const second = await pages.tab(first); await second.go("#/", "home");
  const rename = (id, name) => `(async () => { ${load} const record = (await graphRepo.related(${JSON.stringify(id)})).record;
    await graphRepo.commit({ expect: [{ id: record.id, revision: record.revision }], put: [{ id: record.id, kind: record.kind, inbox: false, data: { ...record.data, name: ${JSON.stringify(name)} } }] }); })()`;
  await second.evaluate(rename(fixture.things[1], "Unrelated"));
  await first.waitFor(`graphDatabase.generation > cachedGeneration`, "The unrelated commit notice arrives.");
  assert.equal(await first.evaluate(`graphRepo.journey(${JSON.stringify(fixture.journeys[0])}).then(value => value === keptJourney)`), true);
  await first.evaluate(`window.cachedGeneration = graphDatabase.generation`);
  await second.evaluate(rename(fixture.things[0], "Changed reference"));
  await first.waitFor(`graphDatabase.generation > cachedGeneration`, "The dependent commit notice arrives.");
  assert.equal(await first.evaluate(`graphRepo.journey(${JSON.stringify(fixture.journeys[0])}).then(value => value !== keptJourney && value.records.some(record => record.data.name === "Changed reference"))`), true);
});

test("a group's stable identity updates library views in another tab", async () => {
  const first = await pages.open(); await first.go("#/", "home");
  const fixture = await first.evaluate(`(async () => { ${load}
    const group = graphModules.Graph.uuid7(), thing = graphModules.Graph.uuid7();
    await graphRepo.commit({ expect: [{ id: group, revision: null }, { id: thing, revision: null }], put: [
      { id: group, kind: "group", inbox: false, data: { name: "Electronics" } },
      { id: thing, kind: "thing", inbox: false, data: { name: "Camera", aliases: [], essential: false, quantity: 1 } }
    ], putLinks: [{ from: thing, role: "in", to: group }] });
    window.keptItems = await graphRepo.collection("items"); window.cachedGeneration = graphDatabase.generation;
    return { group, thing };
  })()`);
  const second = await pages.tab(first); await second.go("#/", "home");
  await second.evaluate(`(async () => { ${load}
    const record = (await graphRepo.related(${JSON.stringify(fixture.group)})).record;
    await graphRepo.commit({ expect: [{ id: record.id, revision: record.revision }], put: [{ id: record.id, kind: "group", inbox: false, data: { name: "Devices" } }] });
  })()`);
  await first.waitFor(`graphDatabase.generation > cachedGeneration`, "The group edit reaches the other tab.");
  const result = await first.evaluate(`graphRepo.collection("items").then(items => ({ changed: items !== keptItems, item: items[0] }))`);
  assert.equal(result.changed, true); assert.equal(result.item.category, "Devices"); assert.equal(result.item.groupId, fixture.group);
});

test("a journey document can be kept for other journeys from its sheet", async () => {
  const page = await pages.open(); await page.go("#/", "home");
  const fixture = await page.evaluate(`(async () => { ${load}
    const journey = graphModules.Graph.uuid7(), document = graphModules.Graph.uuid7();
    await graphRepo.commit({ expect: [{ id: journey, revision: null }, { id: document, revision: null }], put: [
      { id: journey, kind: "journey", inbox: false, data: { name: "Hampi", dates: { first: "2026-10-01", last: "2026-10-10" }, stay: "short", zone: "UTC", currency: "INR", rates: [] } },
      { id: document, kind: "document", owner: journey, inbox: false, data: { name: "Travel permit", type: "permit", number: "P-1" } }
    ] }); return { journey, document };
  })()`);
  await page.go("#/documents", "documents");
  await page.click(`[data-act="document"][data-id="${fixture.document}"]`);
  await page.sheetOpen("The document sheet opens.");
  await page.click('[data-act="make-reusable"]');
  await page.until(async () => (await page.stored()).documents[0].reusable, "The document is now reusable.");
  const raw = await page.rawStored();
  assert.ok(raw.links.some((link) => !link.deleted && link.from === fixture.journey && link.role === "uses" && link.to === fixture.document));
  await page.reload();
  assert.equal((await page.stored()).documents[0].reusable, true);
});

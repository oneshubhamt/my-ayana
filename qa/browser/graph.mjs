import assert from "node:assert/strict";
import { before, after, afterEach, test } from "node:test";
import { build } from "esbuild";
import { browserFor } from "../support/browser.mjs";

await build({ stdin: { contents: 'export { AppDatabase } from "./src/data/database"; export { GraphRepository } from "./src/data/graph-store"; export * as Graph from "./src/domain/graph";', resolveDir: process.cwd() }, bundle: true, platform: "browser", format: "esm", target: "es2020", outfile: ".build/graph-browser.mjs" });
const pages = browserFor({ before, after, afterEach });
const load = `globalThis.graphModules ??= await import(new URL(".build/graph-browser.mjs", location.href)); globalThis.graphRepo ??= new graphModules.GraphRepository(new graphModules.AppDatabase());`;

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

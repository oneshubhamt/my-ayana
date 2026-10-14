import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { Data } from "./support/app.mjs";

const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)]);
test("durable browser names have one registry, including temporary feature stores", () => {
  const registry = fs.readFileSync("src/domain/storage.ts", "utf8");
  for (const name of [...Object.values(Data.STORES), ...Data.GRAPH_STORE_NAMES]) assert.ok(registry.includes(`"${name}"`), `${name} is registered`);
  for (const file of walk("src").filter((file) => file.endsWith(".ts") && file !== "src/domain/storage.ts")) {
    const source = fs.readFileSync(file, "utf8");
    // Format identifiers name encodings, not browser storage locations.
    assert.ok(!/["']ayana(?:[.\-][\w.\-]*)?["']/.test(source.replace(/"ayana\.(?:backup|semantic-id)"/g, "")), `${file} declares a durable browser name outside the registry`);
    assert.ok(!/\b(?:localStorage|sessionStorage)\.(?:getItem|setItem|removeItem)\(["'`]/.test(source), `${file} uses an unregistered browser-storage key`);
    assert.ok(!/\b(?:objectStore|createObjectStore|indexedDB\.open)\(["'`]/.test(source), `${file} uses an unregistered database or store name`);
  }
});

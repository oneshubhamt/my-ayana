// Structural rules that keep the codebase honest: layer boundaries, strictness and
// the zero-install direct-file contract. Behaviour lives in the other *.test.mjs files.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");
const walk = (directory) =>
  fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) return walk(absolute);
    return entry.isFile() && absolute.endsWith(".ts") ? [absolute] : [];
  });

const sources = walk(path.join(root, "src")).map((absolute) => ({
  file: path.relative(root, absolute).replaceAll(path.sep, "/"),
  text: fs.readFileSync(absolute, "utf8"),
}));
const layerOf = (file) => file.split("/")[1]?.replace(/\.ts$/, "");
const importsOf = (text) => [...text.matchAll(/from\s+"([^"]+)"/g)].map((match) => match[1]);
const importedLayer = (file, specifier) => {
  if (!specifier.startsWith(".")) return `package:${specifier}`;
  const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(file), specifier));
  return layerOf(resolved);
};

// Which layers each layer may depend on (besides itself).
const ALLOWED = {
  domain: [],
  data: ["domain"],
  application: ["domain", "data"],
  presentation: ["domain", "application"],
};

test("layer dependencies point inward only", () => {
  for (const { file, text } of sources) {
    const layer = layerOf(file);
    const allowed = ALLOWED[layer];
    if (!allowed) continue;
    for (const specifier of importsOf(text)) {
      const target = importedLayer(file, specifier);
      assert.ok(
        target === layer || allowed.includes(target),
        `${file} imports ${specifier} (${target}); ${layer} may only use ${[layer, ...allowed].join(", ")}`,
      );
    }
  }
});

test("presentation never touches IndexedDB directly", () => {
  for (const { file, text } of sources.filter(({ file }) => layerOf(file) === "presentation")) {
    assert.ok(!/\bindexedDB\b|\bIDBDatabase\b/.test(text), `${file} must go through application services`);
  }
});

test("no type-checker escape hatches", () => {
  for (const { file, text } of sources) {
    assert.ok(!/@ts-(nocheck|ignore|expect-error)/.test(text), `${file} suppresses the type checker`);
  }
});

test("domain, data and application are free of explicit any", () => {
  const anyPattern = /:\s*any\b|\bas any\b|<any>|\bany\[\]/;
  for (const { file, text } of sources.filter(({ file }) => ["domain", "data", "application"].includes(layerOf(file)))) {
    const line = text.split("\n").findIndex((candidate) => anyPattern.test(candidate));
    assert.equal(line, -1, `${file}:${line + 1} uses any`);
  }
});

test("strict compiler settings stay on", () => {
  const { compilerOptions } = JSON.parse(read("tsconfig.json"));
  for (const flag of ["strict", "noUncheckedIndexedAccess", "exactOptionalPropertyTypes", "noUnusedLocals", "noUnusedParameters", "noImplicitReturns"]) {
    assert.equal(compilerOptions[flag], true, `${flag} must be enabled`);
  }
});

test("the app still opens straight from index.html", () => {
  const pkg = JSON.parse(read("package.json"));
  assert.ok(!pkg.dependencies || Object.keys(pkg.dependencies).length === 0, "no runtime npm dependencies");
  for (const [name, version] of Object.entries(pkg.devDependencies ?? {})) {
    assert.match(String(version), /^\d+\.\d+\.\d+$/, `${name} is exactly pinned`);
  }
  const build = read("scripts/build.mjs");
  assert.ok(build.includes('platform: "browser"') && build.includes('format: "iife"'), "classic browser bundle");
  const html = read("index.html");
  assert.ok(html.includes('<script src="app.js" defer></script>'), "index.html loads the local bundle");
  assert.ok(!/https?:\/\//.test(html.replace(/<!--[\s\S]*?-->/g, "")), "index.html loads nothing from the network");
});

test("the first reader is isolated: only the engines' registry (and the tests' exports) name it, so removing it is removing its folder", () => {
  const registries = new Set(["src/qa-exports.ts", "src/application/reading/engines.ts"]);
  for (const { file, text } of sources) {
    if (file.startsWith("src/application/rules/") || registries.has(file)) continue;
    for (const specifier of importsOf(text)) {
      if (!specifier.startsWith(".")) continue;
      const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(file), specifier));
      assert.ok(!resolved.startsWith("src/application/rules"), `${file} imports the first reader (${specifier})`);
    }
    assert.ok(!/\b(?:parseCapture|rulesEngine)\b/.test(text), `${file} names the first reader`);
  }
});

test("the reader's layers build on the ones below: language, then things and records, the lattice, the reading", () => {
  // A module may use its own layer and those below; types may be named from anywhere (the lattice
  // speaks the reading's kinds), and only the engine registry names the first reader's layer.
  const RANK = { language: 0, things: 1, records: 1, lattice: 2, reading: 3, rules: 4 };
  const layerIn = (file) => /^src\/application\/(language|things|records|lattice|reading|rules)\//.exec(file)?.[1];
  for (const { file, text } of sources) {
    const own = layerIn(file);
    if (!own || file === "src/application/reading/engines.ts") continue;
    for (const match of text.matchAll(/^import\s+(type\s+)?[^;]*?from\s+"([^"]+)"/gm)) {
      const [, typeOnly, specifier] = match;
      if (typeOnly || !specifier.startsWith(".")) continue;
      const other = layerIn(path.posix.normalize(path.posix.join(path.posix.dirname(file), specifier)));
      if (!other || other === own) continue;
      assert.ok(RANK[other] < RANK[own], `${file} (${own}) uses ${specifier} (${other}): a layer uses only those below it`);
    }
  }
});

test("every date and time goes through Temporal: no Date in the app, and one place builds date formatters", () => {
  for (const { file, text } of sources) {
    const code = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    const line = code.split("\n").findIndex((candidate) => /\bDate\b/.test(candidate));
    assert.equal(line, -1, `${file} uses Date; use Time (application/foundation.ts) or Temporal`);
    if (file !== "src/application/foundation.ts") assert.ok(!/new Intl\.DateTimeFormat\b/.test(code), `${file} builds its own date formatter; use Time.format, Time.formatDay or Time.formatter`);
  }
});

test("browsers without Temporal get Ayana's own temporal.js, from beside app.js and never from a CDN", () => {
  const pkg = JSON.parse(read("package.json"));
  const polyfill = pkg.devDependencies?.["temporal-polyfill"];
  assert.match(String(polyfill), /^\d+\.\d+\.\d+$/, "the polyfill is pinned");
  const bundle = read("temporal.js");
  assert.ok(bundle.startsWith(`/*! temporal-polyfill ${polyfill} `), "temporal.js is built from the pinned polyfill");
  assert.ok(bundle.includes("MIT License") && bundle.includes("Copyright (c)"), "temporal.js carries its licence");
  const loader = read("src/presentation/temporal-loader.ts");
  assert.ok(loader.includes('source = "temporal.js"') && !/https?:\/\//.test(loader), "the loader asks for temporal.js from Ayana's own folder");
  assert.ok(read("src/main.ts").includes("withTemporal(installAyana)"), "the app starts once Temporal is there");
  assert.ok(read("scripts/build.mjs").includes('outfile: "temporal.js"'), "the build makes temporal.js");
  // The file worker has its own global scope, which temporal.js does not reach: its own work stays clear of time.
  for (const file of ["src/data/file-worker.ts", "src/data/file-images.ts", "src/data/file-types.ts", "src/data/file-hash.js"]) {
    assert.ok(!/\bTemporal\b|\bTime\.|\bday\(|\btimeZone\(|\brecordedInstant\(|nowMilliseconds|instantText|instantMilliseconds/.test(read(file)), `${file} handles time, which the file worker cannot`);
  }
});

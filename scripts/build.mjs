import { mkdir, readFile } from "node:fs/promises";
import { build } from "esbuild";

await mkdir(".build", { recursive: true });

// Temporal for browsers that do not have it yet: the polyfill, built into temporal.js beside app.js
// and served from Ayana's own folder (never a CDN). app.js loads it only where Temporal is missing.
const polyfill = JSON.parse(await readFile("node_modules/temporal-polyfill/package.json", "utf8"));
const licence = (await readFile("node_modules/temporal-polyfill/LICENSE", "utf8")).trim();
const temporalBanner = `/*! temporal-polyfill ${polyfill.version} (with temporal-utils), ${polyfill.repository.url.replace(/^git\+|\.git$/g, "")}\n${licence}\n*/`;

await Promise.all([
  build({
    stdin: { contents: 'import "temporal-polyfill/global";', resolveDir: process.cwd(), sourcefile: "temporal-entry.js", loader: "js" },
    bundle: true,
    platform: "browser",
    format: "iife",
    target: ["es2020"],
    outfile: "temporal.js",
    charset: "utf8",
    legalComments: "none",
    banner: { js: temporalBanner },
    minify: true,
    logLevel: "info",
  }),
  build({ entryPoints: ["src/data/file-worker.ts"], bundle: true, platform: "browser", format: "iife", target: ["es2020"], outfile: "file-worker.js", charset: "utf8", legalComments: "none", logLevel: "info" }),
  build({
    entryPoints: ["src/main.ts"],
    bundle: true,
    platform: "browser",
    format: "iife",
    target: ["es2020"],
    outfile: "app.js",
    charset: "utf8",
    legalComments: "none",
    minify: false,
    sourcemap: false,
    treeShaking: true,
    logLevel: "info",
  }),
  build({
    entryPoints: ["src/qa-exports.ts"],
    bundle: true,
    platform: "node",
    format: "esm",
    target: ["node26"],
    outfile: ".build/qa-runtime.mjs",
    legalComments: "none",
    minify: false,
    sourcemap: true,
    treeShaking: true,
    logLevel: "silent",
  }),
]);

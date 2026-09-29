import { mkdir } from "node:fs/promises";
import { build } from "esbuild";

await mkdir(".build", { recursive: true });

await Promise.all([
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
    target: ["node20"],
    outfile: ".build/qa-runtime.mjs",
    legalComments: "none",
    minify: false,
    sourcemap: false,
    treeShaking: true,
    logLevel: "silent",
  }),
]);

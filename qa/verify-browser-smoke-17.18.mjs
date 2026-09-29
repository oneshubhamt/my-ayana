import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";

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

const browser = findBrowser();
const rootPath = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const appUrl = pathToFileURL(path.join(rootPath, "index.html")).href;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "ayana-browser-qa-"));

const routes = [
  { hash: "#/trips", marker: 'data-screen="trips"', title: "Trips · Ayana", persistence: true },
  { hash: "#/today", marker: 'data-screen="today"', title: "Today · Ayana" },
  { hash: "#/inbox", marker: 'data-screen="inbox"', title: "Inbox · Ayana" },
  { hash: "#/more", marker: 'data-screen="more"', title: "Item Library · Ayana" },
  { hash: "#/more/people", marker: 'data-more-section="people"', title: "People · Ayana" },
  { hash: "#/more/documents", marker: 'data-more-section="documents"', title: "Documents · Ayana" },
  { hash: "#/more/export", marker: 'data-more-section="export"', title: "Export · Ayana" },
  { hash: "#/more/settings", marker: 'data-more-section="settings"', title: "Settings · Ayana" },
];

let checks = 0;
const check = (condition, message) => {
  assert.ok(condition, message);
  checks += 1;
};

try {
  for (const route of routes) {
    const result = spawnSync(
      browser,
      [
        "--headless=new",
        "--no-sandbox",
        "--disable-gpu",
        "--disable-dev-shm-usage",
        "--allow-file-access-from-files",
        `--user-data-dir=${profile}`,
        "--virtual-time-budget=3500",
        "--dump-dom",
        `${appUrl}${route.hash}`,
      ],
      { encoding: "utf8", timeout: 30_000, maxBuffer: 8 * 1024 * 1024 },
    );

    check(result.status === 0, `Browser exits cleanly for ${route.hash}: ${result.stderr || "no stderr"}`);
    const dom = result.stdout;
    const diagnostic = dom.match(/<main class="main"[\s\S]{0,2200}/)?.[0] ?? dom.match(/<div id="app"[\s\S]{0,2200}/)?.[0] ?? dom.slice(0, 2200);
    check(
      dom.includes(route.marker),
      `${route.hash} renders its expected screen marker. DOM excerpt: ${diagnostic}`,
    );
    check(dom.includes(`<title>${route.title}</title>`), `${route.hash} updates the document title.`);
    check(!dom.includes('data-screen="route-error"'), `${route.hash} avoids route-error state.`);
    check(!dom.includes('class="fatal-error"'), `${route.hash} avoids fatal startup state.`);
    if (route.persistence) {
      check(
        dom.includes("Local data ready") || dom.includes("Local data · persistent"),
        "Direct-file browser startup completes a real IndexedDB health check.",
      );
    }
  }
} finally {
  fs.rmSync(profile, { recursive: true, force: true });
}

console.log(`PASS: ${checks} Phase 17.18 direct-file Chromium smoke checks`);

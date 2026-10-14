// How Ayana looks, kept as reference screenshots of the scenes that carry its character: the
// sky over a journey, the journey's parts, the spread of things, in light and dark, on a
// phone and a desktop. Every scene is reproducible: a seeded journey, a pinned clock and
// time zone, motion off, the bundled fonts.
//
// A scene matches when fewer than 1.5% of its pixels differ by more than a small amount,
// which allows for anti-aliasing between machines but not for a changed colour, size or
// layout. On a mismatch, the new screenshot and a diff (changed pixels in magenta) are saved
// in qa/reference/changed/ to look at. When a change is intended, accept it with
//
//   AYANA_UPDATE_REFERENCES=1 npm run qa:browser
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { after, afterEach, before, describe, test } from "node:test";
import { browserFor } from "../support/browser.mjs";
import { away } from "../support/seed.mjs";

const pages = browserFor({ before, after, afterEach });
const folder = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../reference");
const changed = path.join(folder, "changed");
const UPDATE = process.env.AYANA_UPDATE_REFERENCES === "1";
const TOLERANCE = { channel: 40, share: 0.015 };

/** Compares two PNGs in the browser; returns the share of pixels that differ, and a diff image. */
async function compare(page, actual, expected) {
  return page.evaluate(`(async () => {
    const load = (base64) => new Promise((resolve, reject) => { const image = new Image(); image.onload = () => resolve(image); image.onerror = reject; image.src = "data:image/png;base64," + base64; });
    const [a, b] = await Promise.all([load(${JSON.stringify(actual.toString("base64"))}), load(${JSON.stringify(expected.toString("base64"))})]);
    if (a.width !== b.width || a.height !== b.height) return { share: 1, size: [a.width, a.height, b.width, b.height] };
    const pixels = (image) => { const canvas = new OffscreenCanvas(image.width, image.height); const context = canvas.getContext("2d"); context.drawImage(image, 0, 0); return context.getImageData(0, 0, image.width, image.height); };
    const [x, y] = [pixels(a), pixels(b)];
    const diff = new OffscreenCanvas(a.width, a.height);
    const out = diff.getContext("2d").createImageData(a.width, a.height);
    let differing = 0;
    for (let i = 0; i < x.data.length; i += 4) {
      const delta = Math.max(Math.abs(x.data[i] - y.data[i]), Math.abs(x.data[i + 1] - y.data[i + 1]), Math.abs(x.data[i + 2] - y.data[i + 2]));
      const off = delta > ${TOLERANCE.channel};
      if (off) differing += 1;
      out.data.set(off ? [255, 0, 255, 255] : [x.data[i], x.data[i + 1], x.data[i + 2], 60], i);
    }
    diff.getContext("2d").putImageData(out, 0, 0);
    const blob = await diff.convertToBlob({ type: "image/png" });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
    return { share: differing / (x.data.length / 4), diff: btoa(binary) };
  })()`);
}

async function scene(name, { device, theme = "light", hash }) {
  // First-visit tips and the location question come and go; they aren't how Ayana looks, so they are already answered.
  const seen = ["home", "journey", "welcome", "shortcut"].map((id) => `localStorage.setItem("ayana.tip.${id}", "seen");`).join("") + `localStorage.setItem("ayana.location.asked", "later");`;
  const page = await pages.open({ device, reducedMotion: true, instrument: `try { ${seen} } catch {}` });
  const { data, trip } = await away();
  await page.seed(data, "#/settings", "settings");
  await page.click(`[data-act="theme"][data-theme="${theme}"]`);
  await page.waitFor(`document.documentElement.dataset.theme === ${JSON.stringify(theme)}`, "The theme choice is saved.");
  await page.go(hash(trip), hash(trip).includes("/things") ? "trip-section" : hash(trip).startsWith("#/trip") ? "trip" : "home");
  await page.waitFor(`document.fonts.status === "loaded" && document.documentElement.dataset.theme === ${JSON.stringify(theme)}`, "Fonts and theme are ready.");
  await page.settle();
  // Everything that moves into place is finished; what moves forever (the sky's drift) is
  // held at its first frame. No caret, no scroll.
  await page.evaluate(`(document.getAnimations().forEach((animation) => {
    if (Number.isFinite(animation.effect?.getComputedTiming().endTime)) animation.finish();
    else { animation.pause(); animation.currentTime = 0; }
  }), document.activeElement?.blur(), scrollTo(0, 0), true)`);
  await new Promise((resolve) => setTimeout(resolve, 100));
  const actual = await page.screenshot();
  const file = path.join(folder, `${name}.png`);
  if (UPDATE || !fs.existsSync(file)) {
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(file, actual);
    return;
  }
  const { share, diff, size } = await compare(page, actual, fs.readFileSync(file));
  if (share > TOLERANCE.share) {
    fs.mkdirSync(changed, { recursive: true });
    fs.writeFileSync(path.join(changed, `${name}.png`), actual);
    if (diff) fs.writeFileSync(path.join(changed, `${name}.diff.png`), Buffer.from(diff, "base64"));
  }
  assert.ok(share <= TOLERANCE.share, `${name} looks different: ${(share * 100).toFixed(2)}% of pixels changed${size ? ` (size ${size})` : ""}. See qa/reference/changed/.`);
}

describe("how Ayana looks", () => {
  const journey = (trip) => `#/trip/${trip.id}`;
  test("the journey under its sky, on a phone", () => scene("phone-journey", { device: "phone", hash: journey }));
  test("the journey at night (dark), on a phone", () => scene("phone-journey-dark", { device: "phone", theme: "dark", hash: journey }));
  test("home, on a phone", () => scene("phone-home", { device: "phone", hash: () => "#/" }));
  test("the spread of things, on a phone", () => scene("phone-things", { device: "phone", hash: (trip) => `#/trip/${trip.id}/things` }));
  test("the journey on a desktop", () => scene("desktop-journey", { device: "desktop", hash: journey }));
});

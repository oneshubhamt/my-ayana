const { chromium } = require(process.env.PLAYWRIGHT || "/opt/node22/lib/node_modules/playwright");
const path = require("node:path");
const OUT = __dirname + "/";
// Retake: node prototypes/reference/shoot.cjs (Playwright and Chromium must be installed; set PLAYWRIGHT to its path if not global).
(async () => {
  const b = await chromium.launch(); const errs = [];
  const p = await b.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, colorScheme: "light" });
  await p.clock.install({ time: new Date("2026-10-03T06:40:00Z") });
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("file://" + path.resolve(__dirname, "../hero.html")); await p.waitForTimeout(1500);
  const set = async (place, date, min) => { await p.selectOption("#place", place); await p.fill("#date", date); await p.dispatchEvent("#date", "change"); await p.$eval("#time", (el, v) => { el.value = v; el.dispatchEvent(new Event("input")); }, String(min)); await p.waitForTimeout(250); };
  const btn = async (g, v) => { await p.click(`#${g} button[data-v="${v}"]`); await p.waitForTimeout(1400); };
  const hero = async (name) => { await (await p.$("#hero")).screenshot({ path: OUT + name + ".jpg", type: "jpeg", quality: 84 }); };
  const scenes = [
    ["hampi-noon", "hampi", "2026-10-03", 12 * 60 + 10], ["hampi-morning", "hampi", "2026-10-03", 9 * 60 + 30],
    ["hampi-golden", "hampi", "2026-10-03", 17 * 60 + 40], ["hampi-dusk", "hampi", "2026-10-03", 18 * 60 + 25],
    ["hampi-full-moon", "hampi", "2026-10-26", 23 * 60 + 30], ["hampi-crescent", "hampi", "2026-10-12", 18 * 60 + 40],
    ["hampi-moon-by-day", "hampi", "2026-10-22", 16 * 60 + 30],
    ["tromso-midnight-sun", "tromso", "2026-06-21", 30], ["tromso-polar-night", "tromso", "2026-12-21", 12 * 60],
    ["sydney-morning", "sydney", "2026-01-15", 8 * 60], ["mumbai-day", "mumbai", "2026-10-03", 11 * 60],
    ["mumbai-dusk", "mumbai", "2026-10-03", 18 * 60 + 40], ["mumbai-night", "mumbai", "2026-10-03", 22 * 60],
    ["dubai-day", "dubai", "2026-10-03", 11 * 60], ["kyoto-day", "kyoto", "2026-11-20", 11 * 60], ["kyoto-night", "kyoto", "2026-11-20", 22 * 60],
    ["oslo-day", "oslo", "2026-05-20", 13 * 60], ["jaisalmer-heat", "jaisalmer", "2026-05-20", 13 * 60], ["munnar-monsoon", "munnar", "2026-07-20", 7 * 60],
    ["palolem-wet-night", "goa", "2026-10-02", 21 * 60], ["shimla-spring", "shimla", "2026-04-10", 16 * 60 + 30], ["shimla-monsoon", "shimla", "2026-08-06", 16 * 60],
    ["leh-day", "leh", "2026-09-10", 10 * 60], ["zermatt-snow", "zermatt", "2026-01-15", 14 * 60], ["hampi-monsoon", "hampi", "2026-07-20", 16 * 60 + 30],
    ["imagined", "zone", "2026-10-03", 16 * 60 + 30],
  ];
  for (const [name, place, date, min] of scenes) { await set(place, date, min); await p.waitForTimeout(1300); await hero(name); }
  // phases and lengths, over Hampi in the afternoon
  await set("hampi", "2026-10-03", 16 * 60);
  await btn("phase", "before"); await hero("phase-before");
  await btn("phase", "last"); await hero("phase-last-day");
  await btn("phase", "after"); await hero("phase-after-memories");
  await btn("length", "92"); await hero("phase-after-three-months"); await btn("phase", "away"); await hero("away-three-months");
  await btn("length", "30"); await hero("away-a-month"); await btn("length", "6");
  // cards
  await set("hampi", "2026-10-03", 16 * 60); await p.waitForTimeout(1300);
  await p.click('#hero .hit[data-hit="sun"]', { force: true }); await p.waitForTimeout(500); await hero("card-sun");
  await set("hampi", "2026-10-26", 21 * 60); await p.waitForTimeout(1300);
  await p.click('#hero .hit[data-hit="moon"]', { force: true }); await p.waitForTimeout(500); await hero("card-moon");
  // the slim folded card
  await set("hampi", "2026-10-03", 16 * 60); await p.waitForTimeout(800);
  await p.$eval("#scroller", (e) => { e.scrollTop = 400; e.dispatchEvent(new Event("scroll")); }); await p.waitForTimeout(400);
  await (await p.$("#scroller")).screenshot({ path: OUT + "folded-slim.jpg", type: "jpeg", quality: 84 });
  await p.$eval("#scroller", (e) => { e.scrollTop = 140; e.dispatchEvent(new Event("scroll")); }); await p.waitForTimeout(400);
  await (await p.$("#scroller")).screenshot({ path: OUT + "folding-midway.jpg", type: "jpeg", quality: 84 });
  await p.$eval("#scroller", (e) => { e.scrollTop = 0; e.dispatchEvent(new Event("scroll")); });
  // the Home card at its smaller size (the compare section's last row, refined)
  const homes = await p.$$("#compare .compare-row:last-child .thumb");
  if (homes[1]) await homes[1].screenshot({ path: OUT + "home-card.jpg", type: "jpeg", quality: 84 });
  // dark mode
  await btn("theme", "dark"); await set("hampi", "2026-10-03", 9 * 60 + 30); await p.waitForTimeout(1300); await hero("dark-morning");
  await set("hampi", "2026-10-26", 23 * 60 + 30); await p.waitForTimeout(1300); await hero("dark-night");
  console.log(errs.slice(0, 5).join("\n") || "no errors"); await b.close();
})();

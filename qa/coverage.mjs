/**
 * How much of the logic the unit and integration tests reach, per source file, mapped back
 * from the bundle to src/ through its source map. The domain, data and application layers
 * hold the rules, so they carry a floor: the share of their functions the tests run. It is a
 * ratchet, set just under where the tests stand; raise it as they grow, never lower it.
 * Lines are shown for information only: through the bundle's source map, declarations
 * such as the schema's tables count as lines never run. The screens are exercised by the
 * browser tests instead, so they are not counted here.
 *
 *   npm run qa:coverage
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const FLOOR = { functions: 86 };
const LAYERS = ["src/domain/", "src/data/", "src/application/"];

const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ayana-coverage-")), "lcov.info");
const tests = fs.readdirSync("qa").filter((name) => name.endsWith(".test.mjs")).map((name) => path.join("qa", name));
const run = spawnSync(process.execPath, ["--enable-source-maps", "--test", "--experimental-test-coverage", "--test-reporter=spec", "--test-reporter-destination=stdout", "--test-reporter=lcov", `--test-reporter-destination=${file}`, ...tests], { stdio: ["ignore", "inherit", "inherit"] });
if (run.status !== 0) process.exit(run.status ?? 1);

const files = [];
for (const record of fs.readFileSync(file, "utf8").split("end_of_record")) {
  const source = /^SF:(.+)$/m.exec(record)?.[1]?.replace(/^.*?(src\/)/, "$1");
  // Barrel files only re-export; their "functions" are the bundler's getters.
  if (!source || !LAYERS.some((layer) => source.startsWith(layer)) || source.endsWith("/index.ts")) continue;
  const number = (key) => Number(new RegExp(`^${key}:(\\d+)$`, "m").exec(record)?.[1] ?? 0);
  files.push({ source, functions: [number("FNH"), number("FNF")], lines: [number("LH"), number("LF")] });
}
const percent = ([hit, found]) => (found === 0 ? 100 : (hit / found) * 100);
const sum = (key) => files.reduce(([hit, found], entry) => [hit + entry[key][0], found + entry[key][1]], [0, 0]);

files.sort((a, b) => percent(a.functions) - percent(b.functions));
console.log(`${"file".padEnd(44)} functions   lines`);
for (const entry of files) console.log(`${entry.source.padEnd(44)} ${percent(entry.functions).toFixed(0).padStart(7)}%  ${percent(entry.lines).toFixed(0).padStart(5)}%`);
const total = { functions: percent(sum("functions")), lines: percent(sum("lines")) };
console.log(`${"domain, data and application".padEnd(44)} ${total.functions.toFixed(1).padStart(7)}%  ${total.lines.toFixed(1).padStart(5)}%  (floor: ${FLOOR.functions}% of functions)`);
if (total.functions < FLOOR.functions) {
  console.error("Coverage of the rules has fallen below its floor.");
  process.exit(1);
}

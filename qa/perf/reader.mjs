/**
 * The + bar's reader, timed as it is used: every labelled line (a third of them, the same every
 * run) typed letter by letter, read again at each keystroke, three passes, the median pass's
 * percentiles, against a journey of 1,000 records
 * (a heavy journey) and of 10,000 (about 30 months of heavy use), with the word meanings loaded.
 * See PARSER.md, "Performance: what it must be".
 *
 * Timed budgets depend on the machine, so a shared CI runner gets slack: AYANA_PERF_SLACK, or 3
 * when CI is set, else 1. The budgets are set on a 2.1 GHz server core; a phone is about 4–6×
 * slower, so 2 ms here is about one frame (16.7 ms) there with room to draw.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

import { Application } from "../support/app.mjs";
import { LABELLED_CONTEXT, labelledSets, loadMeaningTable, recordsFixture } from "../support/readings.mjs";

const SLACK = Number(process.env.AYANA_PERF_SLACK ?? (process.env.CI ? 3 : 1));
const BUDGETS = {
  1000: { index: 50, median: 1, p95: 2, p99: 3 },
  10000: { index: 120, median: 1.5, p95: 5, p99: 10 },
};

const meaning = loadMeaningTable();
const box = {};
vm.runInNewContext(readFileSync(new URL("../../meaning.js", import.meta.url), "utf8"), { globalThis: box });
// Record names from ordinary words, commoner words likelier (Zipf), the same every run.
const words = box.AYANA_MEANING.words.split(" ").slice(300, 3300);
let seed = 7;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const word = () => words[Math.min(words.length - 1, Math.floor(Math.exp(random() * Math.log(words.length))) - 1)];
const lines = Object.values(labelledSets()).flat().map((entry) => entry.line).filter((_, index) => index % 3 === 0);
const report = [];
test.after(() => console.log(`The + bar's reader, a keystroke at a time${SLACK !== 1 ? `, budgets ×${SLACK}` : ""}:\n  ${report.join("\n  ")}`));

for (const [size, budget] of Object.entries(BUDGETS)) {
  test(`a keystroke is read within a frame, with ${size} records`, () => {
    const kinds = ["thing", "plan", "task", "expense", "note", "person"];
    const extra = Array.from({ length: Number(size) }, (_, index) => ({ id: `x:${index}`, kind: kinds[index % kinds.length], name: `${word()} ${word()}${random() < 0.4 ? ` ${word()}` : ""}` }));
    // The index is built once, when the records arrive: the median of five builds.
    const builds = [];
    let records;
    for (let round = 0; round < 5; round += 1) {
      const start = performance.now();
      records = Application.indexRecords([...recordsFixture(), ...extra], meaning);
      builds.push(performance.now() - start);
    }
    const index = builds.sort((a, b) => a - b)[2];
    const context = { ...LABELLED_CONTEXT, records, meaning };
    for (const line of lines.slice(0, 50)) Application.latticeEngine.read(line, context);
    // Three passes of typing every line, each percentile the median of the three: a machine busy with
    // something else in one pass doesn't decide the measure, and every keystroke is still a new text,
    // as it is when typing (a repeated read would find its words remembered).
    const passes = [];
    for (let pass = 0; pass < 3; pass += 1) {
      const times = [];
      for (const line of lines) for (let end = 1; end <= line.length; end += 1) {
        const start = performance.now();
        Application.latticeEngine.read(line.slice(0, end), context);
        times.push(performance.now() - start);
      }
      times.sort((a, b) => a - b);
      const at = (share) => times[Math.floor(share * (times.length - 1))];
      passes.push({ median: at(0.5), p95: at(0.95), p99: at(0.99), worst: times[times.length - 1], count: times.length });
    }
    const middle = (name) => passes.map((each) => each[name]).sort((a, b) => a - b)[1];
    const measured = { index, median: middle("median"), p95: middle("p95"), p99: middle("p99") };
    for (const [name, value] of Object.entries(measured)) {
      const allowed = budget[name] * SLACK;
      report.push(`${`${size} records, ${name === "index" ? "indexing them" : `${name} keystroke`}`.padEnd(36)} ${value.toFixed(2).padStart(7)} ms (budget ${allowed})`);
      assert.ok(value <= allowed, `${size} records, ${name}: ${value.toFixed(2)} ms, over the budget of ${allowed} ms`);
    }
    report.push(`${`${size} records, worst keystroke`.padEnd(36)} ${middle("worst").toFixed(2).padStart(7)} ms (of ${passes[0].count}, the median pass)`);
  });
}

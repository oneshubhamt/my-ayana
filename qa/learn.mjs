/**
 * Phase 6: learning the cost table and calibrating the temperature, from the tuned labelled sets
 * and the records set (never the held-out one). Each line is learned from twice: as the app reads
 * it before the word meanings load, and after; the records set's lines with its journey's records.
 *
 * 1. Cross-validation (5 folds, the same every run): for each strength of the pull back toward the
 *    hand-set table, fit on four folds and read the fifth with the whole lattice engine. The
 *    strength with the most lines right out of fold wins; the hand-set table is the baseline.
 * 2. Temperature scaling on the out-of-fold probabilities: the temperature at which they are most
 *    likely, and the calibration error before and after.
 * 3. With --write: the table fitted on every tuned line at that strength, and the temperature,
 *    written to src/application/lattice/learned.ts (then rebuild).
 *
 * Run after a build: node qa/learn.mjs [--write]
 */
import { writeFileSync } from "node:fs";
import { Application } from "./support/app.mjs";
import { LABELLED_CONTEXT, labelledSets, loadMeaningTable, recordsFixture, TUNED } from "./support/readings.mjs";

const { exampleOf, readByModel, fit, fitness, calibration, latticeEngine, indexRecords, HAND_SET, DECISION } = Application;
const FOLDS = 5;
const STRENGTHS = [0.0003, 0.001, 0.003, 0.01, 0.03, 0.1];
const write = process.argv.includes("--write");

const sets = labelledSets();
const meaning = loadMeaningTable();
// The records set is read with its journey's records, as the app reads with them: that is where
// "already on your list" is learned from.
const kept = recordsFixture();
const habits = kept.filter((record) => record.kind === "habit").map((record) => record.name);
const plain = [LABELLED_CONTEXT, { ...LABELLED_CONTEXT, meaning }];
const withRecords = [{ ...LABELLED_CONTEXT, habits, records: indexRecords(kept) }, { ...LABELLED_CONTEXT, habits, records: indexRecords(kept, meaning), meaning }];
// What each set stands for in real use: your lines twice (the app is first for you), runs of things a
// quarter (people rarely write them), every other line once.
const SHARE = { yours: 2, dumps: 0.25 };
const lines = [...TUNED.flatMap((name) => sets[name].map((entry) => ({ ...entry, set: name, contexts: plain }))), ...sets.records.map((entry) => ({ ...entry, set: "records", contexts: withRecords }))];
// The same shuffle every run, so the folds are the same.
let seed = 20261002;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const order = lines.map((line, index) => ({ line, index, key: random() })).sort((a, b) => a.key - b.key);
const foldOf = new Map(order.map(({ index }, place) => [index, place % FOLDS]));

const examplesOf = (indices) => indices.flatMap((index) => lines[index].contexts.flatMap((context) => {
  const { line, kinds, set } = lines[index];
  return readByModel(line, context) ? [exampleOf(line, kinds, context, SHARE[set] ?? 1)].filter(Boolean) : [];
}));
const all = lines.map((_, index) => index);
const inFold = (fold) => all.filter((index) => foldOf.get(index) === fold);
const outOfFold = (fold) => all.filter((index) => foldOf.get(index) !== fold);
const exampleSets = Array.from({ length: FOLDS }, (_, fold) => ({ train: examplesOf(outOfFold(fold)), test: examplesOf(inFold(fold)) }));

/** The whole engine's reading of some lines, in both contexts: kinds right, right among guess and "or", "or" missed and offered for nothing. */
function measure(indices, weights, temperature) {
  const result = { right: 0, among: 0, missed: 0, noise: 0, lines: 0 };
  for (const index of indices) for (const context of lines[index].contexts) {
    const { line, kinds } = lines[index];
    const reading = latticeEngine.read(line, { ...context, ...(weights ? { weights } : {}), ...(temperature ? { temperature } : {}) });
    const guess = reading.as === "keep" ? reading.intent.kind : reading.as;
    const otherwise = reading.as === "act" ? reading.otherwise?.kind : undefined;
    const or = reading.as === "keep" ? reading.intent.alternative?.kind : undefined;
    const right = kinds.includes(guess) || (guess === "act" && kinds.includes(otherwise));
    result.lines += 1;
    result.right += right ? 1 : 0;
    result.among += right || (or && or !== guess && kinds.includes(or)) ? 1 : 0;
    if (kinds.length > 1 && !(or && or !== guess)) result.missed += 1;
    if (kinds.length === 1 && or && or !== guess) result.noise += 1;
  }
  return result;
}
const add = (a, b) => Object.fromEntries(Object.keys(a).map((key) => [key, a[key] + b[key]]));
const show = (m) => `right ${m.right} of ${m.lines} (${(100 * m.right / m.lines).toFixed(1)}%), among ${m.among}, "or" missed ${m.missed}, noise ${m.noise}`;

console.log(`\n${lines.length} labelled lines, ${FOLDS} folds, each line read before and after the word meanings load.\n`);
let hand = { right: 0, among: 0, missed: 0, noise: 0, lines: 0 };
for (let fold = 0; fold < FOLDS; fold += 1) hand = add(hand, measure(inFold(fold), HAND_SET, undefined));
console.log(`hand-set table          ${show(hand)}`);
// The table shipped now (learned before): a new one must beat it, not only the hand-set one.
let shipped = { right: 0, among: 0, missed: 0, noise: 0, lines: 0 };
for (let fold = 0; fold < FOLDS; fold += 1) shipped = add(shipped, measure(inFold(fold), Application.WEIGHTS, undefined));
console.log(`shipped table (in-sample) ${show(shipped)}`);

const results = [];
const tables = new Map();
for (const strength of STRENGTHS) {
  let total = { right: 0, among: 0, missed: 0, noise: 0, lines: 0 };
  const folds = [];
  for (let fold = 0; fold < FOLDS; fold += 1) {
    const weights = fit(exampleSets[fold].train, { strength });
    folds.push(weights);
    total = add(total, measure(inFold(fold), weights, undefined));
  }
  tables.set(strength, folds);
  // The out-of-fold surprise (log loss, a proper scoring rule): how probable each fold's right kinds were under the table that never saw them.
  const loss = exampleSets.reduce((sum, { test }, fold) => sum + fitness(test, folds[fold]).surprise * test.length, 0) / exampleSets.reduce((sum, { test }) => sum + test.length, 0);
  results.push({ strength, total, loss });
  console.log(`learned, strength ${String(strength).padEnd(6)} ${show(total)}, surprise ${loss.toFixed(4)}`);
}
const handLoss = exampleSets.reduce((sum, { test }) => sum + fitness(test, HAND_SET).surprise * test.length, 0) / exampleSets.reduce((sum, { test }) => sum + test.length, 0);
console.log(`hand-set surprise out of fold ${handLoss.toFixed(4)} nats a line`);
// Chosen by the surprise, not by lines right: a count moves a line at a time, the surprise weighs how sure each reading was.
const best = results.reduce((a, b) => (b.loss < a.loss ? b : a));
console.log(`\nBest strength out of fold: ${best.strength} (surprise ${handLoss.toFixed(4)} → ${best.loss.toFixed(4)}; ${best.total.right - hand.right >= 0 ? "+" : ""}${best.total.right - hand.right} lines against the hand-set table).`);

// Temperature scaling on the out-of-fold probabilities: each fold's lines under the table that never saw them.
const pairs = exampleSets.flatMap(({ test }, fold) => test.map((example) => [example, tables.get(best.strength)[fold]]));
const surprise = (temperature) => pairs.reduce((sum, [example, weights]) => sum + fitness([example], weights, { temperature }).surprise, 0) / pairs.length;
let [low, high] = [0.1, 3];
for (let step = 0; step < 40; step += 1) {
  const a = low + (high - low) / 3;
  const b = high - (high - low) / 3;
  if (surprise(a) < surprise(b)) high = b; else low = a;
}
const temperature = Math.round(((low + high) / 2) * 100) / 100;
const error = (t, hands) => {
  // Calibration error pooled over the folds, each under its own table (or the hand-set one).
  const bands = Array.from({ length: 10 }, () => ({ lines: 0, confidence: 0, right: 0 }));
  for (const [example, weights] of pairs) {
    const c = calibration([example], hands ? HAND_SET : weights, t);
    c.bands.forEach((band, index) => { bands[index].lines += band.lines; bands[index].confidence += band.confidence * band.lines; bands[index].right += band.right; });
  }
  const total = bands.reduce((sum, band) => sum + band.lines, 0);
  return { error: bands.reduce((sum, band) => sum + Math.abs(band.confidence - band.right), 0) / total, bands };
};
const before = error(DECISION.temperature, true);
const learnedAtOld = error(DECISION.temperature, false);
const after = error(temperature, false);
console.log(`\nTemperature: ${temperature} (was ${DECISION.temperature}). Out-of-fold surprise ${surprise(DECISION.temperature).toFixed(3)} → ${surprise(temperature).toFixed(3)} nats a line.`);
console.log(`Expected calibration error, out of fold: hand-set ${(100 * before.error).toFixed(1)}%, learned ${(100 * learnedAtOld.error).toFixed(1)}%, learned and scaled ${(100 * after.error).toFixed(1)}%.`);
console.log("  confidence band   lines   mean confidence   right");
after.bands.forEach((band, index) => { if (band.lines) console.log(`  ${(index / 10).toFixed(1)}–${((index + 1) / 10).toFixed(1)}          ${String(band.lines).padStart(5)}   ${(100 * band.confidence / band.lines).toFixed(0).padStart(14)}%   ${(100 * band.right / band.lines).toFixed(0).padStart(4)}%`); });
let scaled = { right: 0, among: 0, missed: 0, noise: 0, lines: 0 };
for (let fold = 0; fold < FOLDS; fold += 1) scaled = add(scaled, measure(inFold(fold), tables.get(best.strength)[fold], temperature));
console.log(`\nlearned and scaled, out of fold: ${show(scaled)}`);

// A temperature is shipped only if it earns it: one percent less surprise out of fold, or the shipped one stays.
const keepTemperature = surprise(temperature) > 0.99 * surprise(DECISION.temperature);
console.log(keepTemperature ? `The shipped temperature ${DECISION.temperature} stays: ${temperature} is no better out of fold.` : `Temperature ${temperature} earns its place.`);

if (write) {
  const weights = fit(examplesOf(all), { strength: best.strength });
  const moved = Object.entries(weights).filter(([feature, value]) => value !== HAND_SET[feature]);
  const body = moved.map(([feature, value]) => `        "${feature}": ${value}, // ${HAND_SET[feature]} by hand`).join("\n");
  writeFileSync(new URL("../src/application/lattice/learned.ts", import.meta.url), `import type { Feature } from "./costs";

/**
 * The cost table's learned values and the fitted temperature, written by \`node qa/learn.mjs --write\`
 * from the ${lines.length} tuned and records labelled lines (never the held-out ones), each read before and after the
 * word meanings load: maximum likelihood with each weight pulled back toward its hand-set value
 * (strength ${best.strength}, chosen by ${FOLDS}-fold cross-validation), then temperature scaling on the
 * out-of-fold probabilities (kept only if it lowers their surprise by a percent). Only weights that moved
 * from their hand-set value are listed.
 */
export const LEARNED: { readonly weights: Readonly<Partial<Record<Feature, number>>>; readonly temperature?: number } = {
    weights: {
${body}
    },
${keepTemperature ? "" : `    temperature: ${temperature},\n`}};
`);
  console.log(`\nWrote learned.ts: ${moved.length} weights moved${keepTemperature ? "" : `, temperature ${temperature}`}. Rebuild, then run the tests.`);
}
console.log("");

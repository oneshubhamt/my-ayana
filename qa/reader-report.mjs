/**
 * How well each engine reads the + bar, on every labelled set: kinds right, right among the guess
 * and the "or", "or"s missed and offered for nothing; by kind and by style; and how often a reading
 * survives each rewriting that keeps a line's meaning. Run after a build: npm run qa:reader
 * (add --wrong to list the lattice engine's misreadings, set by set).
 */
import { Application, FirstReader } from "./support/app.mjs";
import { DECIDING, LABELLED_CONTEXT, labelledSets, loadMeaningTable, measure, measureDetails, measureTargets, readKinds, recordsFixture, TUNED, variantsOf } from "./support/readings.mjs";

const { latticeEngine } = Application;
const { rulesEngine } = FirstReader;
const engines = [rulesEngine, latticeEngine];
// The fresh blind set is measured only when asked for (--fresh), so everyday comparisons never look at it.
const withFresh = process.argv.includes("--fresh");
const { fresh, ...everyday } = labelledSets();
const sets = withFresh ? { ...everyday, fresh } : everyday;
const showWrong = process.argv.includes("--wrong");
const pct = (part, whole) => (whole ? `${Math.round((100 * part) / whole)}%` : "–");
const row = (cells, widths) => cells.map((cell, index) => String(cell).padEnd(widths[index] ?? 10)).join("  ");

console.log("\nBy set: kinds right · right among guess and \"or\" · \"or\" missed on ambiguous lines · \"or\" offered on clear lines\n");
console.log(row(["set", "lines", "rules", "lattice", "rules +or", "lattice +or", "missed r/l", "noise r/l"], [10, 6, 12, 12, 12, 12, 12, 12]));
for (const [name, set] of Object.entries(sets)) {
  const [r, l] = engines.map((engine) => measure(engine, set));
  console.log(row([name, set.length, `${r.right} ${pct(r.right, r.lines)}`, `${l.right} ${pct(l.right, l.lines)}`, `${r.among}`, `${l.among}`, `${r.missed}/${l.missed} of ${r.ambiguous}`, `${r.noise}/${l.noise} of ${r.clear}`], [10, 6, 12, 12, 12, 12, 12, 12]));
}

const tuned = TUNED.flatMap((name) => sets[name]);
console.log("\nDetails (amount, day, time, last day, names) on the lines that say what they must be: rules · lattice\n");
{
  const [r, l] = engines.map((engine) => measureDetails(engine, tuned));
  console.log(row(["details", r.lines, `${r.right} ${pct(r.right, r.lines)}`, `${l.right} ${pct(l.right, l.lines)}`], [10, 6, 12, 12]));
  if (showWrong) for (const { line, expect, found } of l.wrong) console.log(`  ${line}  want ${JSON.stringify(expect)}  got ${JSON.stringify(found)}`);
}
const groups = (key) => {
  const by = new Map();
  for (const entry of [...tuned, ...sets.heldOut]) {
    const value = key(entry);
    if (value) by.set(value, [...(by.get(value) ?? []), entry]);
  }
  return [...by.entries()].sort((a, b) => b[1].length - a[1].length);
};
console.log("\nBy kind (the best kind of each line, every set): kinds right, rules · lattice\n");
for (const [kind, entries] of groups((entry) => entry.kinds[0])) {
  const [r, l] = engines.map((engine) => measure(engine, entries));
  console.log(row([kind, entries.length, pct(r.right, r.lines), pct(l.right, l.lines)], [10, 6, 8, 8]));
}
console.log("\nBy style (scenarios and the held-out set): kinds right, rules · lattice\n");
for (const [style, entries] of groups((entry) => entry.style)) {
  const [r, l] = engines.map((engine) => measure(engine, entries));
  console.log(row([style, entries.length, pct(r.right, r.lines), pct(l.right, l.lines)], [10, 6, 8, 8]));
}

console.log("\nGenerated variants of the tuned sets: of the lines each engine reads right, how many stay right after each rewriting, rules · lattice\n");
for (const [name, variants] of Object.entries(variantsOf([tuned]))) {
  const kept = engines.map((engine) => {
    const right = variants.filter(({ from, kinds }) => kinds.includes(readKinds(engine, from).guess));
    return `${pct(right.filter(({ line, kinds }) => kinds.includes(readKinds(engine, line).guess)).length, right.length)} of ${right.length}`;
  });
  console.log(row([name, variants.length, ...kept], [18, 6, 14, 14]));
}

console.log("\nThe same, on your own lines only\n");
for (const [name, variants] of Object.entries(variantsOf([sets.yours]))) {
  const kept = engines.map((engine) => {
    const right = variants.filter(({ from, kinds }) => kinds.includes(readKinds(engine, from).guess));
    return `${pct(right.filter(({ line, kinds }) => kinds.includes(readKinds(engine, line).guess)).length, right.length)} of ${right.length}`;
  });
  console.log(row([name, variants.length, ...kept], [18, 6, 14, 14]));
}

// Phase 5: the journey's records, and the word meanings.
const meaning = loadMeaningTable();
const kept = recordsFixture();
const habits = kept.filter((record) => record.kind === "habit").map((record) => record.name);

console.log("\nA slip in the word that decides the reading (the app's words, grammar, verbs, days): of the lines each reads right, how many stay right; rules · lattice · lattice with meanings\n");
for (const [name, variants] of Object.entries(variantsOf([tuned], DECIDING))) {
  const readers = [[rulesEngine, LABELLED_CONTEXT], [latticeEngine, LABELLED_CONTEXT], [latticeEngine, { ...LABELLED_CONTEXT, meaning }]];
  const kept = readers.map(([engine, context]) => {
    const right = (line, kinds) => { const read = readKinds(engine, line, context); return kinds.includes(read.guess) || (read.guess === "act" && kinds.includes(read.otherwise)); };
    const base = variants.filter(({ from, kinds }) => right(from, kinds));
    return `${pct(base.filter(({ line, kinds }) => right(line, kinds)).length, base.length)} of ${base.length}`;
  });
  console.log(row([name, variants.length, ...kept], [32, 6, 14, 14, 14]));
}
console.log("\nRecords named (records.json): the act's records, one or the list, or the line's links: rules · lattice · lattice with meanings\n");
{
  const r = measureTargets(rulesEngine, sets.records, { ...LABELLED_CONTEXT, habits, records: Application.indexRecords(kept) });
  const l = measureTargets(latticeEngine, sets.records, { ...LABELLED_CONTEXT, habits, records: Application.indexRecords(kept) });
  const m = measureTargets(latticeEngine, sets.records, { ...LABELLED_CONTEXT, habits, records: Application.indexRecords(kept, meaning), meaning });
  console.log(row(["records", sets.records.length, `${r.right}`, `${l.right}`, `${m.right}`], [10, 6, 8, 8, 8]));
  if (showWrong) for (const { line, named, targets } of m.wrong) console.log(`  ${line}  named ${JSON.stringify(named)}  want ${JSON.stringify(targets)}`);
}
console.log("\nWhat the word meanings add: kinds right by the lattice engine, without · with them\n");
for (const [name, set] of Object.entries(sets)) {
  const a = measure(latticeEngine, set);
  const b = measure(latticeEngine, set, { ...LABELLED_CONTEXT, meaning });
  console.log(row([name, set.length, `${a.right}`, `${b.right}`], [10, 6, 8, 8]));
}

// The hardest lines: those the model is least sure of (the most bits among its top readings), where the next
// scanner, frame or cost is most worth adding.
console.log("\nThe hardest lines the model reads (tuned sets, most uncertain first): bits · guess | or · may be\n");
{
  const scored = tuned
    .filter(({ line }) => Application.readByModel(line, LABELLED_CONTEXT))
    .map(({ line, kinds }) => ({ line, kinds, bits: Application.latticeView(line, LABELLED_CONTEXT).bits, read: readKinds(latticeEngine, line) }))
    .sort((a, b) => b.bits - a.bits)
    .slice(0, 15);
  for (const { line, kinds, bits, read } of scored) console.log(`  ${bits.toFixed(2)}  ${read.guess}${read.or ? ` | ${read.or}` : ""}  ${kinds.includes(read.guess) ? " " : "✗"}  ${line}   (may be ${kinds.join(", ")})`);
}

if (showWrong) {
  for (const [name, set] of Object.entries(sets)) {
    if (name === "heldOut" || name === "fresh") continue;
    const { wrong } = measure(latticeEngine, set);
    if (!wrong.length) continue;
    console.log(`\nLattice misreadings, ${name}:`);
    for (const { line, guess, or, kinds } of wrong) console.log(`  ${line}  →  ${guess}${or ? ` | ${or}` : ""}   (may be ${kinds.join(", ")})`);
  }
}
console.log("");

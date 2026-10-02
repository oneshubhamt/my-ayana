/**
 * Builds meaning.js, the word meanings the + bar's reader uses (src/application/language/meaning.ts),
 * from the open GloVe vectors packaged as wink-embeddings-sg-100d (MIT; the vectors are public
 * domain, PDDL 1.0):
 *
 *   npm pack wink-embeddings-sg-100d && tar -xzf wink-embeddings-sg-100d-1.1.0.tgz
 *   node scripts/meaning.mjs package/wink-embeddings-sg-100d.json [words] [dimensions]
 *
 * The words are the most frequent English words (letters only), by corpus frequency, with no list
 * chosen by hand; the vectors are reduced to their principal components, then stored in 4 bits a
 * number, each dimension with its own scale.
 */
import { readFileSync, writeFileSync } from "node:fs";

const [source, wordsArg = "20000", dimensionsArg = "24"] = process.argv.slice(2);
if (!source) throw new Error("Give the path to wink-embeddings-sg-100d.json.");
const WORDS = Number(wordsArg);
const DIMENSIONS = Number(dimensionsArg);
const table = JSON.parse(readFileSync(source, "utf8"));
const size = table.dimensions;
const vocabulary = table.words.filter((word) => /^[a-z]+$/.test(word) && table.vectors[word]).slice(0, WORDS);
const raw = (word) => table.vectors[word].slice(0, size);

// Principal components over the chosen words, by power iteration with deflation.
const mean = new Array(size).fill(0);
for (const word of vocabulary) raw(word).forEach((value, i) => { mean[i] += value / vocabulary.length; });
const covariance = Array.from({ length: size }, () => new Array(size).fill(0));
for (const word of vocabulary) {
  const centred = raw(word).map((value, i) => value - mean[i]);
  for (let i = 0; i < size; i += 1) for (let j = i; j < size; j += 1) covariance[i][j] += centred[i] * centred[j];
}
for (let i = 0; i < size; i += 1) for (let j = 0; j < i; j += 1) covariance[i][j] = covariance[j][i];
const components = [];
const left = covariance.map((row) => row.slice());
for (let k = 0; k < DIMENSIONS; k += 1) {
  let v = Array.from({ length: size }, (_, i) => Math.sin(i + k + 1));
  let lambda = 0;
  for (let step = 0; step < 300; step += 1) {
    const w = left.map((row) => row.reduce((sum, value, j) => sum + value * v[j], 0));
    lambda = Math.hypot(...w);
    v = w.map((value) => value / lambda);
  }
  components.push(v);
  for (let i = 0; i < size; i += 1) for (let j = 0; j < size; j += 1) left[i][j] -= lambda * v[i] * v[j];
}
const projected = vocabulary.map((word) => {
  const centred = raw(word).map((value, i) => value - mean[i]);
  return components.map((component) => component.reduce((sum, value, i) => sum + value * centred[i], 0));
});

// 4 bits a number: each dimension scaled to its 99.5th percentile of magnitude, rounded to 16 levels.
const scale = components.map((_, d) => {
  const magnitudes = projected.map((v) => Math.abs(v[d])).sort((a, b) => a - b);
  return Number(magnitudes[Math.floor(magnitudes.length * 0.995)].toFixed(4));
});
const bytes = new Uint8Array(Math.ceil((vocabulary.length * DIMENSIONS) / 2));
projected.forEach((v, w) => v.forEach((value, d) => {
  const q = Math.max(0, Math.min(15, Math.round((value / scale[d]) * 7.5 + 7.5)));
  const position = w * DIMENSIONS + d;
  bytes[position >> 1] |= position % 2 === 0 ? q << 4 : q;
}));

const data = Buffer.from(bytes).toString("base64");
const out = `/* Word meanings for the + bar's reader: ${vocabulary.length} words, ${DIMENSIONS} dimensions, 4 bits a number.
   GloVe vectors (Stanford NLP, Public Domain Dedication and License 1.0), as packaged in wink-embeddings-sg-100d (MIT,
   GRAYPE Systems); reduced by scripts/meaning.mjs. Loaded only when the + bar is first used. */
globalThis.AYANA_MEANING = ${JSON.stringify({ words: vocabulary.join(" "), dimensions: DIMENSIONS, scale, data })};
`;
writeFileSync("meaning.js", out);
console.log(`meaning.js: ${vocabulary.length} words × ${DIMENSIONS} dimensions, ${(out.length / 1024).toFixed(0)} KB`);

/**
 * Properties: statements that must hold for every input, checked over many generated
 * inputs. Generation is seeded, so a failure names the seed and the case, and reruns the
 * same way. Cases start small and grow, so the first failure found is usually a small one.
 *
 *   forAll((gen) => gen.int(0, 9), (n) => assert.ok(n < 10));
 *
 * AYANA_SEED explores a different stream; AYANA_RUNS multiplies the number of runs.
 */

/** mulberry32: a small, well-mixed 32-bit generator. */
function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Gen {
  constructor(seed, size) {
    this.next = mulberry32(seed);
    this.size = size;
  }
  /** An integer in [low, high]. */
  int(low, high) { return low + Math.floor(this.next() * (high - low + 1)); }
  bool(chance = 0.5) { return this.next() < chance; }
  pick(values) { return values[this.int(0, values.length - 1)]; }
  /** Between `low` and `high` values from `make`, never more than the case's size allows. */
  list(make, low = 0, high = this.size) { return Array.from({ length: this.int(low, Math.max(low, Math.min(high, this.size))) }, () => make(this)); }
  /** A few distinct values from `make`. */
  distinct(make, low = 0, high = this.size) {
    const seen = new Set();
    const out = [];
    for (let tries = 0, want = this.int(low, Math.max(low, Math.min(high, this.size))); out.length < want && tries < want * 20; tries += 1) {
      const value = make(this);
      const key = JSON.stringify(value).toLowerCase();
      if (!seen.has(key)) { seen.add(key); out.push(value); }
    }
    return out;
  }
  string(alphabet, low = 0, high = this.size * 3) { return this.list(() => this.pick(alphabet), low, high).join(""); }
  /** A calendar date between two ISO dates, inclusive. */
  date(from, to) {
    const low = Date.parse(`${from}T00:00:00Z`) / 86_400_000;
    const high = Date.parse(`${to}T00:00:00Z`) / 86_400_000;
    return new Date(this.int(low, high) * 86_400_000).toISOString().slice(0, 10);
  }
}

const RUNS = Number(process.env.AYANA_RUNS ?? 1);
const SEED = process.env.AYANA_SEED;

/** Checks `property` on `runs` generated cases; `property` may be async. */
export async function forAll(generate, property, { runs = 150, seed = 1, maxSize = 12 } = {}) {
  const base = SEED !== undefined ? Number(SEED) : seed;
  const total = Math.round(runs * RUNS);
  for (let run = 0; run < total; run += 1) {
    const size = 1 + Math.floor((run / Math.max(1, total - 1)) * (maxSize - 1));
    const caseSeed = (base * 1_000_003 + run) >>> 0;
    const value = generate(new Gen(caseSeed, size));
    try { await property(value); }
    catch (error) {
      error.message = `${error.message}\n  failing case (run ${run}, AYANA_SEED=${base}): ${JSON.stringify(value, null, 1)?.slice(0, 1500)}`;
      throw error;
    }
  }
}

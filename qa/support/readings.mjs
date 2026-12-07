/**
 * Measuring the + bar's readers on labelled lines (qa/reference/): each line carries the kinds it
 * may rightly be read as, best first; more than one means it is genuinely ambiguous. Shared by
 * reader.test.mjs (which holds the lattice engine to the rules engine, set by set) and
 * reader-report.mjs (which prints the whole picture).
 */
import { readFileSync } from "node:fs";
import vm from "node:vm";

import { Application } from "./app.mjs";

const load = (name) => JSON.parse(readFileSync(new URL(`../reference/${name}`, import.meta.url), "utf8"));
const loadIfThere = (name) => { try { return load(name); } catch { return []; } };

/** The sets readers are tuned against; the held-out set is not one of them. */
export const TUNED = ["reference", "madeUp", "loose", "yours", "scenarios", "coverage", "dev", "dumps", "focus"];

/** Every labelled set, by name. The held-out set is only measured, never tuned on. */
export function labelledSets() {
  const { reference, madeUp, loose, yours, scenarios, coverage } = load("labelled.json");
  const records = load("records.json").lines;
  // The persona lines were written blind; half (odd places) is a development set that may be read and learned from,
  // half (even places) stays blind with the first held-out set.
  const personas = loadIfThere("heldout-personas.json");
  const dev = personas.filter((_, index) => index % 2 === 1);
  const heldOut = [...load("heldout.json"), ...personas.filter((_, index) => index % 2 === 0)];
  // Written by a different model to find what reads worst (people, journeys, lines of two meanings, messy typing): read and learned from.
  const focus = loadIfThere("dev-focus.json").map(({ line, kinds, style }) => ({ line, kinds, style }));
  // Written blind by a different model at the programme's close, measured once and never read line by line.
  const fresh = loadIfThere("heldout-fresh.json");
  // Runs of things in one line, as typed or dictated (groups.json, ours): every one a list of things.
  const dumps = load("groups.json").dumps.map(({ line, style }) => ({ line, kinds: ["thing"], style: `dump: ${style}` }));
  return { reference, madeUp, loose, yours, scenarios, coverage, dev, dumps, focus, records, heldOut, fresh };
}

/** Wednesday 30 September 2026 in Lisbon, a journey in view, two people known. */
export const LABELLED_CONTEXT = {
  now: Temporal.Instant.from("2026-09-30T09:00:00Z"),
  timeZone: "Europe/Lisbon",
  journeys: [{ id: "goa", name: "Goa" }, { id: "hampi", name: "Hampi with Meera" }],
  inJourney: true,
  names: ["Ravi", "Meera"],
};

/** The guess and the "or" (another kind only), as kinds; a question or an act is its own kind. */
export function readKinds(engine, line, context = LABELLED_CONTEXT) {
  const reading = engine.read(line, context);
  // An act with nothing kept to act on is kept as its fallback: either is a right reading.
  if (reading.as === "act") return { guess: "act", ...(reading.otherwise ? { otherwise: reading.otherwise.kind } : {}) };
  if (reading.as !== "keep") return { guess: reading.as };
  const other = reading.intent.alternative?.kind;
  return { guess: reading.intent.kind, ...(other && other !== reading.intent.kind ? { or: other } : {}), ...(reading.intent.unsure ? { unsure: true } : {}) };
}

/**
 * The measures, over a set: kinds right (the guess is one the line may be); right among the guess
 * and the "or"; an "or" missed on an ambiguous line; an "or" offered on a clear one.
 */
export function measure(engine, set, context = LABELLED_CONTEXT) {
  // A reading is right when its guess is a kind the line may be (or an act whose fallback is).
  const result = { lines: set.length, right: 0, among: 0, ambiguous: 0, missed: 0, clear: 0, noise: 0, wrong: [] };
  for (const { line, kinds } of set) {
    const { guess, or, otherwise } = readKinds(engine, line, context);
    const right = kinds.includes(guess) || (guess === "act" && kinds.includes(otherwise));
    if (right) result.right += 1;
    else result.wrong.push({ line, guess, or, kinds });
    if (right || (or && kinds.includes(or))) result.among += 1;
    if (kinds.length > 1) { result.ambiguous += 1; if (!or) result.missed += 1; }
    else { result.clear += 1; if (or) result.noise += 1; }
  }
  return result;
}

/**
 * Details, on the lines that say what they must be (`expect`): the amount, the day, the hour and
 * minute, the last day, the names, a list's group and its number of things. A line's details are right only if its kind is right and every
 * expected detail matches.
 */
export function measureDetails(engine, set, context = LABELLED_CONTEXT) {
  const result = { lines: 0, right: 0, wrong: [] };
  for (const { line, kinds, expect } of set) {
    if (!expect) continue;
    result.lines += 1;
    const reading = engine.read(line, context);
    const intent = reading.as === "keep" ? reading.intent : reading.as === "act" ? reading.otherwise : undefined;
    const found = intent && kinds.includes(intent.kind) ? {
      amount: intent.amount,
      date: intent.when?.slice(0, 10),
      hour: intent.hasTime !== false && intent.when?.length > 10 ? Number(intent.when.slice(11, 13)) : undefined,
      minute: intent.hasTime !== false && intent.when?.length > 10 ? Number(intent.when.slice(14, 16)) : undefined,
      until: intent.until,
      names: intent.names,
      // A written list: the group it was written under, and how many things it holds.
      group: intent.group,
      items: intent.items?.length,
    } : undefined;
    const ok = found && Object.entries(expect).every(([key, value]) => JSON.stringify(found[key]) === JSON.stringify(value));
    if (ok) result.right += 1;
    else result.wrong.push({ line, expect, found });
  }
  return result;
}

// ------------------------------------------------------------------------------- records and meanings

/** The word meanings in meaning.js, as the app loads them. */
export function loadMeaningTable() {
  const box = {};
  vm.runInNewContext(readFileSync(new URL("../../meaning.js", import.meta.url), "utf8"), { globalThis: box });
  return Application.meaningFrom(box.AYANA_MEANING);
}

/** The fixed records of records.json, each with an id of its kind and name. */
export function recordsFixture() {
  const { records } = load("records.json");
  const kept = [
    ...records.things.map((name) => ({ id: `thing:${name}`, kind: "thing", name })),
    ...records.spending.map(({ text }) => ({ id: `expense:${text}`, kind: "expense", name: text })),
    ...records.payments.map(({ text }) => ({ id: `payable:${text}`, kind: "payable", name: text })),
    ...records.plans.map(({ text }) => ({ id: `plan:${text}`, kind: "plan", name: text })),
    ...records.todos.map((name) => ({ id: `task:${name}`, kind: "task", name })),
    ...records.people.map((name) => ({ id: `person:${name}`, kind: "person", name })),
    ...records.habits.map((name) => ({ id: `habit:${name}`, kind: "habit", name })),
  ];
  return kept;
}

/** The kinds of record each act can change, as the act service has them. */
const ACT_KINDS = { pack: ["thing"], unpack: ["thing"], rename: ["thing"], quantity: ["thing"], move: ["thing", "plan", "task"], amount: ["expense", "payable"], done: ["task", "prep", "plan"], cancel: ["plan", "task", "prep"], met: ["person"], paid: ["payable"], remove: ["thing", "expense", "payable", "plan", "task", "prep"] };

/**
 * Whether a line names the records it should (records.json, `targets`): an act, the ones it would
 * change, the same set (one, or the list to pick from); any other line, among its links. The rules
 * engine's records are found as its act service finds them: the best scores by words.
 */
export function measureTargets(engine, lines, context) {
  const result = { lines: lines.length, right: 0, wrong: [] };
  const names = new Map(Application.indexRecords(context.records.kept).kept.map((record) => [record.id, record.name]));
  for (const { line, kinds, targets } of lines) {
    const reading = engine.read(line, context);
    let named = [];
    if (reading.as === "act") {
      if (reading.targets) named = reading.targets.map((id) => names.get(id));
      else {
        const kinds = reading.act.verb === "move" ? (reading.act.when ? ["plan", "task"] : ["thing"]) : ACT_KINDS[reading.act.verb];
        const scored = context.records.kept.filter((record) => kinds.includes(record.kind)).map((record) => ({ record, score: Application.matchScore(reading.act.target, record.name) })).filter((entry) => entry.score > 0);
        const top = Math.max(0, ...scored.map((entry) => entry.score));
        named = scored.filter((entry) => entry.score === top).map((entry) => entry.record.name);
      }
    }
    else if (reading.as === "keep") named = [...(reading.intent.links ?? []).map((link) => link.name), ...(reading.intent.names ?? []), ...(reading.intent.checkIn ? [reading.intent.text] : [])];
    const ok = reading.as === "act" ? JSON.stringify([...named].sort()) === JSON.stringify([...targets].sort()) : targets.every((target) => named.includes(target));
    if (ok) result.right += 1;
    else result.wrong.push({ line, as: reading.as, named, targets });
  }
  return result;
}

// ------------------------------------------------------------------------------- generated variants

const SMALL = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
/** A whole number in words, as dictation writes it: 450 is "four hundred fifty". */
export function inWords(value) {
  if (value < 20) return SMALL[value];
  if (value < 100) return `${TENS[Math.floor(value / 10)]}${value % 10 ? ` ${SMALL[value % 10]}` : ""}`;
  if (value < 1000) return `${SMALL[Math.floor(value / 100)]} hundred${value % 100 ? ` ${inWords(value % 100)}` : ""}`;
  return `${inWords(Math.floor(value / 1000))} thousand${value % 1000 ? ` ${inWords(value % 1000)}` : ""}`;
}

const MADE_UP = ["blicket", "zorp", "wug", "dax", "fep", "toma"];
/** Words that carry the reading, which a made-up word or a slip must leave alone. */
const KEEP = /^(?:today|tonight|tomorrow|tmrw|yesterday|morning|evening|night|noon|weekend|week|daily|weekly|every|before|after|budget|note|todo|done|did|packed|paid|spent|pay|owe|buy|get|met|meet|meeting|hope|hoping|love|remind|remember|need|have|must|call|book|open|show|what|whats|how|much|who|where|when|which|cancel|move|remove|rename|unpacked|visited|trip|journey|passport|visa|document|doc|ticket|tickets|insurance|staying|dinner|lunch|breakfast|brunch|supper|drinks|with|hours?|days?|nights?|people|sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tue|wed|thu|fri|sat|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december)$/i;
const { grammarOf, formsOf } = Application;
/** A word for something in the world: long enough, lower case, none of the grammar, the app's words or a verb form. */
const worldWord = (word) => /^[a-z]{4,}$/.test(word) && !KEEP.test(word) && !grammarOf(word).length && !formsOf(word).length;

/**
 * The ways a line can be rewritten that leave what it means alone, each a function from a line to
 * its variant (or undefined when it doesn't apply). The variant keeps the line's label.
 */
export const VARIANTS = {
  "case": (line) => (line === line.toUpperCase() ? undefined : line.toUpperCase()),
  "full stop": (line) => (/[.?!]$/.test(line) ? undefined : `${line}.`),
  "filler": (line) => `um okay ${line}`,
  "numbers in words": (line) => {
    // Only a plain whole number standing alone: not a time ("8pm", "8:30"), money with a sign, or a count like "x4".
    let changed = false;
    const out = line.replace(/(^|\s)(\d{1,4})(?=\s|$)/g, (_, space, digits) => { changed = true; return `${space}${inWords(Number(digits))}`; });
    return changed ? out : undefined;
  },
  "dictated": (line) => {
    const out = line.toLowerCase().replace(/[.,;:!?]+(?=\s|$)/g, "").replace(/(\d)\s?pm\b/g, "$1 p.m.").replace(/(\d)\s?am\b/g, "$1 a.m.").replace(/\s+/g, " ").trim();
    return out === line ? undefined : out;
  },
  "made-up word": (line) => {
    const words = line.split(/(\s+|[,:;()])/);
    const at = words.findLastIndex((word) => worldWord(word));
    if (at < 0) return undefined;
    const made = MADE_UP[words[at].length % MADE_UP.length];
    return [...words.slice(0, at), made, ...words.slice(at + 1)].join("");
  },
  "terse": (line) => {
    // As people type in a hurry: no articles or possessives, no "I" or "we" first, no fillers.
    const out = line.split(/\s+/).filter((word, index) => {
      const bare = word.toLowerCase().replace(/[,.!?]$/, "");
      const roles = grammarOf(bare);
      if (roles.includes("determiner") && /^(?:a|an|the|my|our|your|some|this|that)$/.test(bare)) return false;
      if (roles.length && roles.every((role) => role === "filler")) return false;
      return !(index === 0 && /^(?:i|we)$/.test(bare));
    }).join(" ");
    return out && out !== line ? out : undefined;
  },
  "sparse": (line) => {
    // Terser still, as notes are jotted: no articles, possessives, pronouns, "is" or "was", or fillers.
    // Question words, prepositions, negation and the app's words stay: without them a line no longer says what it did.
    const out = line.split(/\s+/).filter((word) => {
      const bare = word.toLowerCase().replace(/[,.!?]$/, "");
      const roles = grammarOf(bare);
      if (roles.includes("determiner") && /^(?:a|an|the|my|our|your|his|her|their|some|this|that)$/.test(bare)) return false;
      if (/^(?:i|we|they|he|she|is|are|was|were|am)$/.test(bare)) return false;
      return !(roles.length && roles.every((role) => role === "filler"));
    }).join(" ");
    return out && out !== line ? out : undefined;
  },
  "two slips": (line) => {
    // Two long world words each with two letters swapped: "charger and adapter" → "chrager and adpater".
    const words = line.split(/(\s+|[,:;()])/);
    const at = words.flatMap((word, index) => (worldWord(word) && word.length >= 6 ? [index] : [])).slice(0, 2);
    if (at.length < 2) return undefined;
    return words.map((word, index) => (at.includes(index) ? `${word.slice(0, 2)}${word[3]}${word[2]}${word.slice(4)}` : word)).join("");
  },
  "glued": (line) => {
    // One space left out, between the last two words that aren't marks: "dinner tomorrow" → "dinnertomorrow".
    const match = /^(.*\S)\s+([^\s,;:()!?.-]+)$/.exec(line);
    return match && /[\p{L}\d]$/u.test(match[1]) ? `${match[1]}${match[2]}` : undefined;
  },
  "spaced": (line) => {
    // A space typed inside the longest word of seven letters or more: "charger" → "cha rger".
    const words = line.split(/(\s+)/);
    const longest = words.reduce((best, word, index) => (/^\p{L}{7,}$/u.test(word) && word.length > (words[best]?.length ?? 0) ? index : best), -1);
    if (longest < 0) return undefined;
    const word = words[longest];
    const cut = Math.floor(word.length / 2);
    return [...words.slice(0, longest), `${word.slice(0, cut)} ${word.slice(cut)}`, ...words.slice(longest + 1)].join("");
  },
  "stray mark": (line) => {
    // A full stop with spaces round it before the last word, as dictation and quick thumbs leave them.
    const match = /^(.*\S)\s+(\S+)$/.exec(line);
    return match ? `${match[1]} . ${match[2]}` : undefined;
  },
  "no commas": (line) => (line.includes(",") ? line.replace(/,\s*/g, " ") : undefined),
  "slip": (line) => {
    // Two letters swapped in the middle of a long world word: "charger" → "chrager".
    const words = line.split(/(\s+|[,:;()])/);
    const at = words.findIndex((word) => worldWord(word) && word.length >= 6);
    if (at < 0) return undefined;
    const word = words[at];
    const slipped = `${word.slice(0, 2)}${word[3]}${word[2]}${word.slice(4)}`;
    return [...words.slice(0, at), slipped, ...words.slice(at + 1)].join("");
  },
};

/**
 * A slip in the first word that decides the reading: one of the app's words, a grammar word, a
 * verb or a day, of four letters or more ("before", "cancel", "anything", "spent"). The slips
 * of `VARIANTS` touch only words for things in the world; these touch the words that say what to
 * do with them. One rewriting for each kind of slip.
 */
const { APP_WORDS, rolesOf } = Application;
const deciding = (word) => /^[a-z]{4,}$/.test(word) && (grammarOf(word).length > 0 || rolesOf(word).length > 0 || formsOf(word).length > 0 || APP_WORDS.has(word));
const slipDeciding = (slip) => (line) => {
  const words = line.split(/(\s+|[,:;()?!.])/);
  const at = words.findIndex((word) => deciding(word.toLowerCase()));
  if (at < 0) return undefined;
  const slipped = slip(words[at].toLowerCase());
  return slipped && slipped !== words[at].toLowerCase() ? [...words.slice(0, at), slipped, ...words.slice(at + 1)].join("") : undefined;
};
export const DECIDING = {
  "deciding word, swapped": slipDeciding((word) => `${word[0]}${word[2]}${word[1]}${word.slice(3)}`),
  "deciding word, a letter missing": slipDeciding((word) => `${word.slice(0, 2)}${word.slice(3)}`),
  "deciding word, a letter doubled": slipDeciding((word) => `${word.slice(0, 3)}${word[2]}${word.slice(3)}`),
  "deciding word, a wrong vowel": slipDeciding((word) => word.replace(/[aeiou](?=[^aeiou]*$)/, (vowel) => ({ a: "e", e: "i", i: "e", o: "u", u: "o" })[vowel])),
};

/** Every variant of every line in the sets, by the rewriting that made it, each with the line's label. */
export function variantsOf(sets, rewritings = VARIANTS) {
  const byVariant = {};
  for (const [name, rewrite] of Object.entries(rewritings)) {
    byVariant[name] = sets.flatMap((set) => set.flatMap(({ line, kinds }) => {
      const variant = rewrite(line);
      return variant && variant !== line ? [{ line: variant, kinds, from: line }] : [];
    }));
  }
  return byVariant;
}

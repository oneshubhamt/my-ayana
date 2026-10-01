// The lattice reader, stage by stage. Stage 1: the line split into tokens, and every way each run
// of them could be read, kept side by side for the later stages to choose between.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test, { describe } from "node:test";

import { Application } from "./support/app.mjs";
import { forAll } from "./support/property.mjs";
const { scan, tokenize, WEIGHTS, FRAMES, cheapest, totalWeight, chances, spread, latticeEngine, rulesEngine, latticeView, DECISION } = Application;

// Wednesday 30 September 2026, 10:00 in Lisbon (09:00 UTC), as in capture.test.
const context = { now: new Date("2026-09-30T09:00:00Z"), timeZone: "Europe/Lisbon", journeys: [], inJourney: true, names: ["Ravi", "Meera"] };
const lattice = (text) => scan(text, context);
/** The pieces of a kind covering exactly the tokens [from, to), as their values. */
const at = (text, from, to, kind) => lattice(text).pieces.filter((piece) => piece.from === from && piece.to === to && piece.value.kind === kind).map(({ value: { kind: _, ...value } }) => value);

describe("stage 1: tokens", () => {
  test("words, numbers with their currency and units, and punctuation apart", () => {
    assert.deepEqual(tokenize("₹450 taxi, tomorrow 8pm?").map((token) => [token.text, token.mark]), [["₹450", false], ["taxi", false], [",", true], ["tomorrow", false], ["8pm", false], ["?", true]]);
    assert.deepEqual(tokenize("3 t-shirts - socks x4, 1,200 rs at 8:30").map((token) => token.text), ["3", "t-shirts", "-", "socks", "x4", ",", "1,200", "rs", "at", "8:30"]);
    assert.deepEqual(tokenize("I'd love to see it").map((token) => token.lower), ["i'd", "love", "to", "see", "it"]);
  });
});

describe("stage 1: each scanner on its own", () => {
  test("days and times, read as the rules engine reads them", () => {
    assert.deepEqual(at("dinner 8pm", 1, 2, "when"), [{ hour: 20, minute: 0 }]);
    assert.deepEqual(at("dinner tomorrow", 1, 2, "when"), [{ date: "2026-10-01", dayFrom: "named" }]);
    assert.deepEqual(at("call friday 8pm", 1, 3, "when"), [{ date: "2026-10-02", dayFrom: "weekday", hour: 20, minute: 0 }]);
    assert.deepEqual(at("flight on the 12th", 1, 4, "when"), [{ date: "2026-10-12", dayFrom: "named" }]);
    assert.deepEqual(at("dinner next friday", 1, 3, "when"), [{ date: "2026-10-02", dayFrom: "named", otherDate: "2026-10-09" }], "the other day it could mean travels with it");
  });
  test("a loose time and a slip each carry their own cost", () => {
    const loose = lattice("dinner at 8").pieces.find((piece) => piece.value.kind === "when" && piece.from === 1);
    assert.deepEqual(loose.features, ["when.time", "time.loose"]);
    const slip = lattice("fridya dinner").pieces.find((piece) => piece.value.kind === "when");
    assert.deepEqual(slip.features, ["when.weekday", "slip"]);
    assert.equal(slip.value.date, "2026-10-02");
  });
  test("several days", () => {
    assert.deepEqual(at("Goa trip 12-18 oct", 2, 4, "span"), [{ date: "2026-10-12", until: "2026-10-18" }]);
    assert.deepEqual(at("staying sat to mon", 1, 4, "span"), [{ date: "2026-10-03", until: "2026-10-05" }]);
    assert.deepEqual(at("hostel friday for 3 nights", 1, 5, "span"), [{ date: "2026-10-02", until: "2026-10-05" }]);
  });
  test("amounts, with a currency or bare, before or after, in thousands", () => {
    assert.deepEqual(at("₹450 taxi", 0, 1, "amount"), [{ amount: 450, currency: true }]);
    assert.deepEqual(at("lunch 300 rs", 1, 3, "amount"), [{ amount: 300, currency: true }]);
    assert.deepEqual(at("lunch rs 300", 1, 3, "amount"), [{ amount: 300, currency: true }]);
    assert.deepEqual(at("hotel 2.5k", 1, 2, "amount"), [{ amount: 2500, currency: false }]);
    assert.deepEqual(at("taxi 450", 1, 2, "amount"), [{ amount: 450, currency: false }]);
  });
  test("counts, and a bare number that might be an hour", () => {
    assert.deepEqual(at("3 t-shirts", 0, 1, "quantity"), [{ count: 3 }]);
    assert.deepEqual(at("socks x4", 1, 2, "quantity"), [{ count: 4 }]);
    assert.deepEqual(at("dinner 8", 1, 2, "when"), [{ hour: 8, minute: 0, bare: true }]);
    assert.deepEqual(at("taxi 450", 1, 2, "when"), [], "450 is no hour");
  });
  test("cue phrases, longest first, with every role they play", () => {
    assert.deepEqual(at("staying with Meera", 0, 2, "cue"), [{ phrase: "staying with", role: "meet" }]);
    assert.deepEqual(at("before I go: renew insurance", 0, 3, "cue"), [{ phrase: "before i go", role: "before" }]);
    assert.deepEqual(at("how much did I spend", 0, 2, "cue"), [{ phrase: "how much", role: "ask" }]);
    assert.deepEqual(at("met Ana", 0, 1, "cue"), [{ phrase: "met", role: "met" }]);
  });
  test("names: people you know, and a capitalised word that may be someone", () => {
    assert.deepEqual(at("dinner with Ravi", 2, 3, "name"), [{ name: "Ravi", known: true }]);
    assert.deepEqual(at("met Ana at the café", 1, 2, "name"), [{ name: "Ana", known: false }]);
    assert.deepEqual(at("Goa trip", 0, 1, "name"), [], "a capital at the start of a line is only the start of a line");
  });
});

describe("stage 1: what every lattice keeps", () => {
  test("competing readings are all kept: 8 is a count, money and maybe an hour", () => {
    const kinds = lattice("dinner 8").from[1].map((piece) => piece.value.kind).sort();
    assert.deepEqual(kinds, ["amount", "quantity", "when", "word"]);
  });
  test("the costs come from the one table", () => {
    for (const piece of lattice("dinner with Ravi friday 8pm, ₹450 at 8").pieces) {
      assert.equal(piece.cost, piece.features.reduce((sum, feature) => sum + WEIGHTS[feature], 0));
    }
  });

  // The laws, over every reference phrase and over generated text.
  const words = ["dinner", "with", "Ravi", "friday", "8pm", "at", "8", "₹450", "taxi", "3", "t-shirts", ",", ":", "?", "-", "12-18", "oct", "for", "3 nights", "met", "how much", "fridya", "x4", "rs", "🙂", "é", "  "];
  const lawful = (text) => {
    const { tokens, pieces, from } = lattice(text);
    const n = tokens.length;
    assert.ok(pieces.every((piece) => piece.from >= 0 && piece.from < piece.to && piece.to <= n), `${JSON.stringify(text)}: every piece lies within the line`);
    // Totality: a path always runs from the first point to the last, word by word if nothing else.
    for (let point = 0; point < n; point += 1) assert.ok(from[point].some((piece) => piece.to === point + 1 && (piece.value.kind === "word" || piece.value.kind === "mark")), `${JSON.stringify(text)}: token ${point} can always be read as itself`);
    assert.equal(from.flat().length, pieces.length, "every piece leaves exactly one point");
    assert.deepEqual(lattice(text), { text, tokens, pieces, from }, "the same line always gives the same lattice");
  };
  test("every reference phrase gives a whole, lawful lattice", () => {
    const stored = JSON.parse(readFileSync(new URL("./reference/phrases.json", import.meta.url), "utf8"));
    for (const { phrase } of stored) lawful(phrase);
  });
  test("so does any text at all", async () => {
    await forAll((gen) => gen.list((g) => g.pick(words), 0, 12).join(" "), lawful, { runs: 400 });
    await forAll((gen) => gen.string([..."abc ABC 0123456789 ,.:;-–?!()₹$€x🙂é"], 0, 50), lawful, { runs: 400 });
  });
});

// Stage 2 and 3: frames over the lattice, the cheapest reading of each, and how sure the reader is.
describe("stages 2 and 3: the passes are exact", () => {
  // Every path a frame accepts, by brute force: walk every piece from every point, keeping the
  // frame's marks (its lead, its needs), exactly as the automaton defines them. Words before the
  // lead cost lead.late on top.
  function everyPath(lattice, frame) {
    const n = lattice.tokens.length;
    const paths = [];
    const walk = (point, lead, met, cost) => {
      if (point === n) {
        if (lead && met === (1 << (frame.needs?.length ?? 0)) - 1) paths.push(cost + WEIGHTS[frame.base]);
        return;
      }
      for (const piece of lattice.from[point]) {
        const features = frame.use(piece);
        if (!features) continue;
        let nextLead = lead;
        let late = 0;
        if (!lead) {
          if (frame.lead?.(piece)) nextLead = true;
          else if (!["when", "span", "mark"].includes(piece.value.kind)) late = WEIGHTS["lead.late"];
        }
        const nextMet = (frame.needs ?? []).reduce((bits, need, index) => (need(piece) ? bits | (1 << index) : bits), met);
        walk(piece.to, nextLead, nextMet, cost + late + features.reduce((sum, feature) => sum + WEIGHTS[feature], 0));
      }
    };
    walk(0, !frame.lead, 0, 0);
    return paths;
  }
  const logSumExp = (values) => { const top = Math.max(...values); return top + Math.log(values.reduce((sum, value) => sum + Math.exp(value - top), 0)); };
  const lines = ["dinner 8", "please call mom", "₹450 taxi yesterday", "meet Ravi friday 5pm", "buy sunscreen tomorrow", "stretch daily", "pay rent by the 2nd", "dinner with Ravi 8", "Toiletries: toothbrush, paste", "hope to see the sunrise", "call home weekly", "3 t-shirts, socks x4", "museum 2 tomorrow"];
  test("the Viterbi pass finds each frame's cheapest reading, and the forward pass totals them all", () => {
    for (const line of lines) {
      const lattice = scan(line, context);
      for (const frame of FRAMES) {
        const paths = everyPath(lattice, frame);
        const best = cheapest(lattice, frame);
        if (!paths.length) { assert.equal(best, undefined, `${line} · ${frame.name}: no reading`); continue; }
        assert.ok(Math.abs(best.cost - Math.min(...paths)) < 1e-9, `${line} · ${frame.name}: cheapest ${best.cost} is the least of ${paths.length}`);
        assert.ok(Math.abs(totalWeight(lattice, frame, 1) - logSumExp(paths.map((cost) => -cost))) < 1e-9, `${line} · ${frame.name}: the forward total`);
        assert.ok(Math.abs(totalWeight(lattice, frame, 0.5) - logSumExp(paths.map((cost) => -cost / 0.5))) < 1e-9, `${line} · ${frame.name}: the forward total at another temperature`);
        let led = !frame.lead;
        const recost = best.pieces.reduce((sum, piece) => {
          const late = !led && !frame.lead(piece) && !["when", "span", "mark"].includes(piece.value.kind) ? WEIGHTS["lead.late"] : 0;
          if (!led && frame.lead(piece)) led = true;
          return sum + late + frame.use(piece).reduce((total, feature) => total + WEIGHTS[feature], 0);
        }, WEIGHTS[frame.base]);
        assert.ok(Math.abs(recost - best.cost) < 1e-9, `${line} · ${frame.name}: the path it returns costs what it says`);
      }
    }
  });
  test("the kinds' probabilities are a distribution, likeliest first, as e^(−cost / temperature) over their sum", () => {
    for (const line of lines) {
      const kinds = chances(scan(line, context), FRAMES);
      assert.ok(Math.abs(kinds.reduce((sum, kind) => sum + kind.probability, 0) - 1) < 1e-9, line);
      for (let i = 1; i < kinds.length; i += 1) assert.ok(kinds[i - 1].probability >= kinds[i].probability, line);
      const [a, b] = kinds;
      if (b) assert.ok(Math.abs(a.probability / b.probability - Math.exp((b.best.cost - a.best.cost) / DECISION.temperature)) < 1e-9, `${line}: the odds are e^(cost difference / temperature)`);
    }
  });
  test("spread: 0 when one reading is certain, 1 when the top ones are equally likely", () => {
    assert.equal(spread([1]), 0);
    assert.equal(spread([1, 0, 0]), 0);
    assert.ok(Math.abs(spread([1 / 3, 1 / 3, 1 / 3]) - 1) < 1e-12);
    assert.ok(Math.abs(spread([0.5, 0.5]) - 1) < 1e-12);
    assert.ok(spread([0.6, 0.3, 0.1]) > spread([0.9, 0.08, 0.02]), "more spread, more uncertain");
  });
});

describe("the lattice engine", () => {
  const journeys = [{ id: "goa", name: "Goa" }, { id: "hampi", name: "Hampi with Meera" }];
  const inJourney = { ...context, journeys, inJourney: true };
  const read = (text) => latticeEngine.read(text, inJourney);
  test("the hard precedence comes first: a prefix, a question, an act, a new kind in its own words", () => {
    assert.deepEqual(read("note: dinner 8pm"), { as: "keep", intent: { kind: "note", text: "Dinner 8pm" } });
    assert.equal(read("what's tomorrow").as, "ask");
    assert.equal(read("packed charger").as, "act");
    assert.equal(read("new journey Goa 12-18 oct").intent.kind, "journey");
  });
  test("entropy decides: a coin toss offers the other reading and asks; a clear line states itself", () => {
    const toss = read("dinner 8");
    assert.equal(toss.intent.kind, "event");
    assert.equal(toss.intent.alternative.kind, "expense");
    assert.equal(toss.intent.unsure, true);
    assert.ok(latticeView("dinner 8", inJourney).spread >= DECISION.unsureEntropy);
    const clear = read("₹450 taxi");
    assert.deepEqual([clear.intent.kind, clear.intent.alternative, clear.intent.unsure], ["expense", undefined, undefined]);
    assert.ok(latticeView("₹450 taxi", inJourney).spread < DECISION.orEntropy);
  });
  test("tolerant: a trailing full stop changes nothing, and words before a frame's lead cost more but are never refused", () => {
    const kindOf = (text) => read(text).intent.kind;
    for (const line of ["Dinner at 8", "₹450 taxi", "meet Ravi friday 5pm", "call mom"]) assert.equal(kindOf(`${line}.`), kindOf(line), `${line}.`);
    assert.equal(kindOf("please call mom"), "task");
    assert.equal(kindOf("I need to call mom"), "task");
  });
  test("another day of the same kind stays offered: next friday, early in the week", () => {
    const plan = read("dinner next friday 8pm");
    assert.deepEqual([plan.intent.kind, plan.intent.when, plan.intent.alternative?.when], ["event", "2026-10-02T20:00", "2026-10-09T20:00"]);
  });
  test("any text is read as something or nothing, never throws, and any kind can be chosen", async () => {
    const pool = ["dinner", "8", "₹450", "with", "Ravi", "tomorrow", "buy", "met", "hope to", "daily", ",", ":", "pay", "spent", "x4", "?", "the 12th", "🙂"];
    await forAll((gen) => gen.list((g) => g.pick(pool), 0, 10).join(" "), (text) => {
      const reading = read(text);
      assert.ok(["nothing", "ask", "act", "keep"].includes(reading.as), text);
      if (text.trim()) for (const kind of Application.CAPTURE_KINDS) assert.equal(latticeEngine.read(text, inJourney, { kind }).intent.kind, kind, `${text} can be kept as ${kind}`);
    }, { runs: 300 });
  });
  test("shadow comparison: the lattice engine reads every reference phrase as the rules engine does, but for known, reviewed differences", () => {
    // Each difference is a decision, kept here with its reason. A new difference fails until it is
    // looked at and either fixed or added here; agreement is not the goal, reading well is.
    const KNOWN = {
      "museum 2 tomorrow": "two to pay first, two o'clock offered; phase 4 weighs the number's position (after a noun, before a day: likelier an hour)",
      "done: call the bank": "if nothing kept matches, keep it as a to-do: calling is something to do, not to pack",
      "to pay": "money still to pay, with no amount yet, rather than a thing to pack",
      "spent 3 hours at the fort": "a sentence, read as a note rather than a thing to pack",
      "spent the day at the beach": "a sentence, read as a note rather than a thing to pack",
      "what a view from the fort": "a sentence, read as a note rather than a thing to pack",
      "what's the wifi password at the homestay": "a sentence, read as a note rather than a thing to pack",
    };
    const stored = JSON.parse(readFileSync(new URL("./reference/phrases.json", import.meta.url), "utf8"));
    const kindOf = (reading) => reading.as === "keep" ? reading.intent.kind : reading.as === "act" ? `act→${reading.otherwise?.kind}` : reading.as;
    const differ = stored.map(({ phrase }) => phrase).filter((phrase) => kindOf(rulesEngine.read(phrase, inJourney)) !== kindOf(read(phrase)));
    assert.deepEqual(differ.sort(), Object.keys(KNOWN).sort(), "the phrases read differently are exactly the known ones");
  });
});


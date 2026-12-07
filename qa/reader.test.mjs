// The lattice reader, stage by stage. Stage 1: the line split into tokens, and every way each run
// of them could be read, kept side by side for the later stages to choose between.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test, { describe } from "node:test";

import { Application, FirstReader } from "./support/app.mjs";
import { forAll } from "./support/property.mjs";
import { DECIDING, LABELLED_CONTEXT, labelledSets, loadMeaningTable, measure, measureDetails, measureTargets, readKinds, recordsFixture, TUNED, variantsOf } from "./support/readings.mjs";
const { rulesEngine } = FirstReader;
const { scan, tokenize, WEIGHTS, FRAMES, stepFeatures, cheapest, totalWeight, chances, spread, uncertainty, latticeEngine, latticeView, readByModel, DECISION, formsOf, grammarOf } = Application;

// Wednesday 30 September 2026, 10:00 in Lisbon (09:00 UTC), as in capture.test.
const context = { now: Temporal.Instant.from("2026-09-30T09:00:00Z"), timeZone: "Europe/Lisbon", journeys: [], inJourney: true, names: ["Ravi", "Meera"] };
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

describe("stage 1: where the spaces go", () => {
  const { lexiconOf, segment, brokenWord, indexRecords } = Application;
  const narrow = lexiconOf();
  const words = (text, lexicon = narrow) => tokenize(text, lexicon).map((token) => `${token.glued ? "+" : ""}${token.text}`);
  test("letters and digits glued together part, unless a unit, a count or a code", () => {
    assert.deepEqual(words("taxi450"), ["taxi", "+450"]);
    assert.deepEqual(words("₹450taxi"), ["₹450", "+taxi"]);
    assert.deepEqual(words("dinner8pm"), ["dinner", "+8pm"]);
    assert.deepEqual(words("at5"), ["at", "+5"]);
    assert.deepEqual(words("8pm 5km 2nd x4 Z1234567"), ["8pm", "5km", "2nd", "x4", "Z1234567"]);
  });
  test("a glued word parts only where structure shows a glue: a time, the app's words, grammar, your records", () => {
    assert.deepEqual(segment("dinnertomorrow", narrow), ["dinner", "tomorrow"]);
    assert.deepEqual(segment("packedtoothbrush", narrow), ["packed", "toothbrush"]);
    assert.deepEqual(segment("thecharger", narrow), ["the", "charger"]);
    assert.deepEqual(segment("atnoon", narrow), ["at", "noon"]);
    // Words, not glues: a compound, a word with its ending, a word some of whose letters are a word.
    for (const word of ["forget", "together", "planned", "allowed", "beach", "marbles", "firday", "ishaan"]) assert.equal(segment(word, narrow), undefined, word);
  });
  test("compounds stay whole, and your records' words split a glue English alone would leave", () => {
    const meaning = loadMeaningTable();
    const broad = lexiconOf(meaning);
    for (const word of ["swimsuit", "homestay", "checkout", "trekking"]) assert.equal(segment(word, broad), undefined, word);
    const yours = lexiconOf(meaning, indexRecords(recordsFixture(), meaning));
    assert.deepEqual(segment("phonecharger", yours), ["phone", "charger"]);
    // A slip of one of your words is that word, not two glued.
    assert.equal(segment("toothbursh", yours), undefined);
  });
  test("a stray space inside a word is closed, and a split number joined", () => {
    const meaning = loadMeaningTable();
    assert.ok(brokenWord("ba", "nk", lexiconOf(meaning)));
    assert.ok(!brokenWord("the", "bank", lexiconOf(meaning)));
    // Two words that make a likelier word together are that word ("pass port", "with draw"); the language's own phrases, and a one-letter word, are as meant.
    for (const [first, second] of [["pass", "port"], ["with", "draw"], ["air", "port"]]) assert.ok(brokenWord(first, second, lexiconOf(meaning)), `${first} ${second}`);
    for (const [first, second] of [["go", "to"], ["to", "do"], ["to", "day"], ["a", "way"], ["may", "be"]]) assert.ok(!brokenWord(first, second, lexiconOf(meaning)), `${first} ${second}`);
    assert.equal(latticeEngine.read("call the ba nk", { ...context, meaning }).intent.text, "Call the bank");
    assert.equal(latticeEngine.read("taxi 4 50", context).intent.amount, 450);
  });
  test("glued or spaced, a line reads as it does written well", () => {
    for (const [well, badly] of [["dinner 8pm tomorrow", "dinner8pm tomorrow"], ["taxi 450", "taxi450"], ["dinner tomorrow", "dinnertomorrow"], ["dinner at 8, tomorrow", "dinner at 8,tomorrow"], ["dinner at 8 tomorrow", "dinner at 8 . tomorrow"], ["meet Ravi at 5", "meet Ravi at5"]]) {
      const [a, b] = [well, badly].map((line) => latticeEngine.read(line, context).intent);
      assert.deepEqual([b.kind, b.text, b.amount, b.when], [a.kind, a.text, a.amount, a.when], badly);
    }
  });
  test("an hour without its half of the day takes it from the line: dinner at 8 is in the evening", () => {
    assert.equal(latticeEngine.read("dinner at 8 tomorrow", context).intent.when, "2026-10-01T20:00");
    assert.equal(latticeEngine.read("dinner at 8am tomorrow", context).intent.when, "2026-10-01T08:00");
    assert.equal(latticeEngine.read("flight at 7 tomorrow", context).intent.when, "2026-10-01T07:00");
  });
});

describe("stage 1: each scanner on its own", () => {
  test("days and times, read as the rules engine reads them", () => {
    assert.deepEqual(at("dinner 8pm", 1, 2, "when"), [{ hour: 20, minute: 0 }]);
    assert.deepEqual(at("dinner tomorrow", 1, 2, "when"), [{ date: "2026-10-01", dayFrom: "named", ahead: true }], "a day named to come");
    assert.deepEqual(at("call friday 8pm", 1, 3, "when"), [{ date: "2026-10-02", dayFrom: "weekday", hour: 20, minute: 0 }]);
    assert.deepEqual(at("flight on the 12th", 1, 4, "when"), [{ date: "2026-10-12", dayFrom: "named", ahead: true }]);
    assert.deepEqual(at("dinner next friday", 1, 3, "when"), [{ date: "2026-10-02", dayFrom: "named", otherDate: "2026-10-09", ahead: true }], "the other day it could mean travels with it");
    assert.deepEqual(at("taxi yesterday", 1, 2, "when"), [{ date: "2026-09-29", dayFrom: "named", past: true }], "a day gone");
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
  test("counts, and a bare number that might be an hour, its half of the day read from the line", () => {
    assert.deepEqual(at("3 t-shirts", 0, 1, "quantity"), [{ count: 3 }]);
    assert.deepEqual(at("socks x4", 1, 2, "quantity"), [{ count: 4 }]);
    assert.deepEqual(at("dinner 8", 1, 2, "when"), [{ hour: 20, minute: 0, bare: true }]);
    assert.deepEqual(at("taxi 450", 1, 2, "when"), [], "450 is no hour");
  });
  test("a number carries its own evidence: form, size, position and unit", () => {
    const features = (text, from, to, kind) => lattice(text).pieces.filter((piece) => piece.from === from && piece.to === to && piece.value.kind === kind).map((piece) => piece.features);
    assert.deepEqual(features("zorp 450", 1, 2, "amount"), [["amount.bare"]], "450 is a likely sum");
    assert.deepEqual(features("zorp 8", 1, 2, "amount"), [["amount.bare", "amount.small"]], "8 is an unlikely one");
    assert.deepEqual(features("zorp 3.50", 1, 2, "amount"), [["amount.bare"]], "a sum with cents is written as money is");
    assert.deepEqual(features("bought a hat for 400", 4, 5, "amount"), [["amount.priced"]], "after for: a price");
    assert.deepEqual(features("zorp 450", 1, 2, "quantity"), [], "450 of a thing is no count");
    assert.deepEqual(features("socks 3", 1, 2, "quantity"), [["quantity", "quantity.after"]], "a count after the thing is written less often");
    assert.deepEqual(features("3 socks", 0, 1, "quantity"), [["quantity"]]);
    assert.deepEqual(at("spent 3 hours at the fort", 1, 3, "duration"), [{}], "3 hours is a length of time");
    assert.deepEqual(at("spent 3 hours at the fort", 1, 2, "amount"), [], "and never money");
    assert.deepEqual(features("museum 2 tomorrow", 1, 2, "when"), [["time.beside"]], "beside a day, likelier its hour");
    assert.deepEqual(features("taxi 8 yesterday", 1, 2, "when"), [["time.gone"]], "beside a day gone, likelier money");
  });
  test("numbers said in words, as dictation writes them", () => {
    assert.deepEqual(at("taxi four hundred fifty", 1, 4, "amount"), [{ amount: 450, currency: false }]);
    assert.deepEqual(at("two shirts", 0, 1, "quantity"), [{ count: 2 }]);
    assert.deepEqual(at("dinner at eight", 1, 3, "when"), [{ hour: 20, minute: 0 }]);
  });
  test("words by their form: grammar, verb forms, and nothing about what they name", () => {
    assert.deepEqual(grammarOf("the"), ["determiner"]);
    assert.deepEqual(grammarOf("um"), ["filler"]);
    assert.deepEqual(grammarOf("sunscreen"), []);
    assert.deepEqual(formsOf("rented"), ["past"], "a regular past");
    assert.deepEqual(formsOf("went"), ["past"], "an irregular one");
    assert.deepEqual(formsOf("snorkelling"), ["gerund"]);
    assert.deepEqual(formsOf("call"), ["base"]);
    assert.deepEqual(formsOf("need"), [], "a helper, not a verb form");
    assert.deepEqual(formsOf("morning"), [], "not every -ing is a verb");
    assert.deepEqual(formsOf("blicket"), []);
  });
  test("the shape of a sentence or a question", () => {
    assert.equal(at("we loved the fort", 0, 2, "shape").length, 1);
    assert.equal(at("the sunset was unreal", 0, 3, "shape").length, 1);
    assert.equal(at("what time is checkout", 0, 1, "shape").length, 1);
    assert.equal(at("is the museum open", 0, 1, "shape").length, 1);
    assert.equal(at("charger", 0, 1, "shape").length, 0);
  });
  test("a short weekday that is also a word costs more where no day can stand", () => {
    const sun = (text) => lattice(text).pieces.find((piece) => piece.value.kind === "when" && piece.from === 0 && piece.to === 1);
    assert.ok(sun("sun cream").features.includes("when.short"));
    assert.ok(!sun("sun 8pm").features.includes("when.short"));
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
    const { tokens, pieces, from, meant } = lattice(text);
    const n = tokens.length;
    assert.ok(pieces.every((piece) => piece.from >= 0 && piece.from < piece.to && piece.to <= n), `${JSON.stringify(text)}: every piece lies within the line`);
    // Totality: a path always runs from the first point to the last, word by word if nothing else.
    for (let point = 0; point < n; point += 1) assert.ok(from[point].some((piece) => piece.to === point + 1 && (piece.value.kind === "word" || piece.value.kind === "mark")), `${JSON.stringify(text)}: token ${point} can always be read as itself`);
    assert.equal(from.flat().length, pieces.length, "every piece leaves exactly one point");
    assert.deepEqual(lattice(text), { text, meant, tokens, pieces, from }, "the same line always gives the same lattice");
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
  // frame's marks (its lead, its needs), exactly as the automaton defines them, each step costing
  // what stepFeatures says from where the walk stands.
  function everyPath(lattice, frame) {
    const n = lattice.tokens.length;
    const paths = [];
    const walk = (point, lead, met, cost) => {
      if (point === n) {
        if (lead && met === (1 << (frame.needs?.length ?? 0)) - 1) paths.push(cost + WEIGHTS[frame.base]);
        return;
      }
      for (const piece of lattice.from[point]) {
        const features = stepFeatures(frame, piece, lead);
        if (!features) continue;
        const nextLead = lead || Boolean(frame.lead?.(piece));
        const nextMet = (frame.needs ?? []).reduce((bits, need, index) => (need(piece) ? bits | (1 << index) : bits), met);
        walk(piece.to, nextLead, nextMet, cost + features.reduce((sum, feature) => sum + WEIGHTS[feature], 0));
      }
    };
    walk(0, !frame.lead, 0, 0);
    return paths;
  }
  const logSumExp = (values) => { const top = Math.max(...values); return top + Math.log(values.reduce((sum, value) => sum + Math.exp(value - top), 0)); };
  const lines = ["dinner 8", "please call mom", "so I need to call mom", "need to call the airline about the extra bag", "met Arjun who runs the spice shop", "we loved the fort", "zorp 450", "₹450 taxi yesterday", "meet Ravi friday 5pm", "buy sunscreen tomorrow", "stretch daily", "pay rent by the 2nd", "dinner with Ravi 8", "Toiletries: toothbrush, paste", "hope to see the sunrise", "call home weekly", "3 t-shirts, socks x4", "museum 2 tomorrow"];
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
          const features = stepFeatures(frame, piece, led);
          if (frame.lead?.(piece)) led = true;
          return sum + features.reduce((total, feature) => total + WEIGHTS[feature], 0);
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
  test("uncertainty in bits: 0 when certain, 1 for a fair coin toss, log₂ 3 for three equal readings", () => {
    assert.equal(uncertainty([1, 0, 0]), 0);
    assert.ok(Math.abs(uncertainty([0.5, 0.5]) - 1) < 1e-12);
    assert.ok(Math.abs(uncertainty([0.5, 0.5, 0]) - 1) < 1e-12, "a third reading that can't be doesn't dilute a toss");
    assert.ok(Math.abs(uncertainty([1 / 3, 1 / 3, 1 / 3]) - Math.log2(3)) < 1e-12);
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
    assert.deepEqual(read("passport no Z1234567 expires 2031").intent, { kind: "document", text: "Passport", documentKind: "passport", reference: "Z1234567", expires: "2031" });
    assert.equal(read("budget 20k").intent.budget, true);
  });
  test("a reminder is read off the line before it: a plan with a time is reminded, anything else keeps its words", () => {
    assert.deepEqual(read("dinner 8pm tomorrow, remind me 30 min before").intent, { kind: "event", text: "Dinner", when: "2026-10-01T20:00", hasTime: true, remind: 30 });
    assert.equal(read("meet Ravi friday 5pm remind me an hour before").intent.remind, 60);
    assert.deepEqual(read("call mom remind me").intent, { kind: "task", text: "Call mom" }, "nothing to remind before, and the words are no part of the to-do");
  });
  test("a new kind the line may be is offered beside the guess: a stay with no journey in view, a document's number", () => {
    const away = { ...inJourney, inJourney: false, noJourney: true };
    const stay = latticeEngine.read("staying at the homestay for 3 nights from friday", away).intent;
    assert.deepEqual([stay.kind, stay.text, stay.when, stay.until, stay.alternative?.kind], ["event", "Staying at the homestay", "2026-10-02T12:00", "2026-10-05", "journey"]);
  });
  test("a journey is one by its words and its days: the word for a trip, and days or dates; on one day only, likelier a plan", () => {
    const away = { ...inJourney, inJourney: false, noJourney: true };
    for (const context of [away, inJourney]) {
      const goa = latticeEngine.read("goa trip 12-18 oct", context).intent;
      assert.deepEqual([goa.kind, goa.text, goa.when, goa.until], ["journey", "Goa", "2026-10-12", "2026-10-18"]);
    }
    assert.deepEqual(["Lisbon trip 14-20 may", "planning a trip to Rajasthan 3-9 feb", "business trip to Singapore 9-11 nov"].map((line) => [line, read(line).intent.kind, read(line).intent.text]),
      [["Lisbon trip 14-20 may", "journey", "Lisbon"], ["planning a trip to Rajasthan 3-9 feb", "journey", "Rajasthan"], ["business trip to Singapore 9-11 nov", "journey", "Singapore"]]);
    const day = read("day trip to Sintra friday").intent;
    assert.deepEqual([day.kind, day.alternative?.kind], ["event", "journey"], "a trip on one day is likelier a plan, the journey offered");
  });
  test("entropy decides: a coin toss offers the other reading and asks; a clear line states itself", () => {
    // "hike to the waterfall tomorrow": a plan or a to-do, and the model finds it near even.
    const toss = read("hike to the waterfall tomorrow");
    assert.deepEqual([toss.intent.kind, toss.intent.alternative?.kind, toss.intent.unsure], ["event", "task", true]);
    assert.ok(latticeView("hike to the waterfall tomorrow", inJourney).bits >= DECISION.unsureBits);
    // And as a law, on every labelled line the model reads: it asks exactly when its readings hold enough
    // bits to be a coin toss, and asking always comes with the other answer.
    for (const { line } of TUNED.flatMap((name) => labelledSets()[name])) {
      const reading = latticeEngine.read(line, inJourney);
      if (reading.as !== "keep" || !readByModel(line, inJourney)) continue;
      const unsure = latticeView(line, inJourney).bits >= DECISION.unsureBits;
      assert.equal(Boolean(reading.intent.unsure), unsure, line);
      if (unsure) assert.ok(reading.intent.alternative, `${line}: unsure, with the other answer`);
    }
    // Either reading is right for "go hiking tomorrow".
    assert.ok(["event", "task"].includes(read("go hiking tomorrow").intent.kind));
    const clear = read("₹450 taxi");
    assert.deepEqual([clear.intent.kind, clear.intent.alternative, clear.intent.unsure], ["expense", undefined, undefined]);
    assert.ok(latticeView("₹450 taxi", inJourney).bits < DECISION.orBits);
  });
  test("the details come from the reading that won", () => {
    const kept = (text) => read(text).intent;
    assert.deepEqual(kept("museum 2 tomorrow"), { kind: "event", text: "Museum", when: "2026-10-01T14:00", hasTime: true }, "2 read as the hour is the hour");
    assert.deepEqual(kept("rented a zorp 500"), { kind: "expense", text: "Rented a zorp", amount: 500 });
    assert.deepEqual(kept("bought a hat for 400"), { kind: "expense", text: "Hat", amount: 400 });
    assert.deepEqual(kept("so I need to call mom tomorrow"), { kind: "task", text: "Call mom", when: "2026-10-01T00:00", hasTime: false });
    assert.deepEqual(kept("pay homestay ₹3200 by friday"), { kind: "expense", planned: true, text: "Homestay", amount: 3200, when: "2026-10-02" }, "pay: money still to pay, on the day named");
    assert.deepEqual(kept("kayaking with Ravi tomorrow 7am"), { kind: "person", expected: true, text: "Ravi", names: ["Ravi"], planTitle: "Kayaking with Ravi", when: "2026-10-01T07:00", hasTime: true });
    assert.equal(kept("jazz festival fri - sun").until, "2026-10-04", "a span written with a dash keeps its last day");
    assert.deepEqual(kept("check out at noon"), { kind: "task", text: "Check out", when: "2026-09-30T12:00", hasTime: true }, "a particle finishes its verb: the to-do is whole, and noon is its time");
  });
  test("a time said in words keeps its minutes, and the half of the day comes from the line or is offered", () => {
    const when = (text) => read(text).intent;
    assert.equal(when("dinner at eight thirty tonight").when, "2026-09-30T20:30", "eight thirty, not tonight's eight o'clock");
    assert.equal(when("meet at seven forty five tomorrow").when, "2026-10-01T07:45");
    assert.equal(when("dinner tonight 9").when, "2026-09-30T21:00", "a time beside a day word wins over the day word's hour");
    assert.equal(when("wake up at 6").when, "2026-10-01T06:00", "waking is the morning's");
    assert.equal(when("sunset at 6").when, "2026-09-30T18:00", "and sunset the evening's");
    // At six or seven with nothing to say which half, the other is offered.
    assert.deepEqual([when("flight at 6").when, when("flight at 6").alternative?.when], ["2026-09-30T18:00", "2026-10-01T06:00"]);
    assert.equal(when("flight at 6pm").alternative, undefined, "said outright: nothing to offer");
    assert.equal(when("train at 9").alternative, undefined, "nine is the morning's by the clock's own reading");
  });
  test("tolerance: punctuation, case, little words, fillers and spoken numbers change nothing", () => {
    const kindOf = (text) => { const reading = read(text); return reading.as === "keep" ? reading.intent.kind : reading.as; };
    const same = [
      ["Dinner at 8.", "dinner at 8"], ["₹450 TAXI.", "₹450 taxi"], ["meet Ravi friday 5pm.", "meet Ravi friday 5pm"],
      ["buy the sunscreen", "buy sunscreen"], ["call the bank", "call bank"], ["pack the charger", "pack charger"],
      ["um please call mom", "call mom"], ["okay so book a cab for tomorrow", "book a cab for tomorrow"], ["uh dinner with Ravi tomorrow 8pm", "dinner with Ravi tomorrow 8pm"],
      ["dinner at eight", "dinner at 8"], ["taxi four hundred fifty", "taxi 450"], ["two shirts", "2 shirts"],
      ["dinner at 8 p.m. tomorrow", "dinner at 8pm tomorrow"], ["met priya at the cafe", "met Priya at the cafe"],
    ];
    for (const [loose, plain] of same) assert.equal(kindOf(loose), kindOf(plain), `${loose} reads as ${plain}`);
    assert.equal(kindOf("please call mom"), "task", "content words before the lead cost more, but are never refused");
    assert.equal(kindOf("I need to call mom"), "task");
  });
  test("made-up words: replacing a world word never changes the kind confidently", () => {
    const pairs = [
      ["sunscreen", "blicket"], ["3 towels", "3 blickets"], ["taxi 450", "zorp 450"], ["₹450 taxi", "₹450 zorp"], ["coffee 120", "zorp 120"],
      ["rented a scooter 500", "rented a zorp 500"], ["bought a hat for 400", "bought a zorp for 400"], ["museum tomorrow at 2", "wuggery tomorrow at 2"],
      ["call mom", "call blorf"], ["renew passport", "renew zorp"], ["buy sunscreen", "buy blicket"], ["kayaking tomorrow 7am", "snorkling tomorrow 7am"],
      ["we loved the fort", "we loved the wuggery"], ["the sunset was unreal", "the zorp was unreal"], ["kayaking with Ravi tomorrow", "zorping with Ravi tomorrow"],
      ["coffee 4", "zorp 4"], ["museum 2 tomorrow", "wuggery 2 tomorrow"], ["taxi 8 yesterday", "zorp 8 yesterday"],
    ];
    const kinds = (intent) => [intent.kind, intent.alternative?.kind].filter(Boolean);
    for (const [known, made] of pairs) {
      const a = read(known).intent;
      const b = read(made).intent;
      // The same kind; or the made-up line is unsure, or offers the known reading as its "or"; or the known line was a toss itself.
      assert.ok(a.kind === b.kind || b.unsure || kinds(b).includes(a.kind) || a.unsure || kinds(a).includes(b.kind), `${known} (${kinds(a)}) and ${made} (${kinds(b)})`);
    }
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
  test("on every labelled set, the lattice engine is never worse than the rules engine, and clearly better on made-up words and loose lines", () => {
    // Each line is labelled with the kinds it may rightly be read as, by reasoning (qa/reference/): the reference phrases,
    // made-up words, loose and dictated lines, your own lines, scenarios from trips, lines naming records, and the
    // held-out set written blind, which is measured here and never tuned on. npm run qa:reader prints the whole picture.
    const sets = labelledSets();
    for (const [name, set] of Object.entries(sets)) {
      const rules = measure(rulesEngine, set);
      const lattice = measure(latticeEngine, set);
      assert.ok(lattice.right >= rules.right, `${name}: kinds right, ${lattice.right} against ${rules.right}`);
      assert.ok(lattice.among >= rules.among, `${name}: right among the guess and the "or", ${lattice.among} against ${rules.among}`);
      assert.ok(lattice.missed <= rules.missed, `${name}: an "or" missed on an ambiguous line, ${lattice.missed} against ${rules.missed}`);
    }
    // An "or" on a clear line is noise: rare, over all the sets it was tuned on.
    const tuned = measure(latticeEngine, TUNED.flatMap((name) => sets[name]));
    assert.ok(tuned.noise <= 0.05 * tuned.clear, `an "or" offered on a clear line, ${tuned.noise} of ${tuned.clear}`);
    // Details too, where a line says what they must be: the amount, the day, the time, the names.
    const details = (engine) => measureDetails(engine, TUNED.flatMap((name) => sets[name])).right;
    assert.ok(details(latticeEngine) >= details(rulesEngine), `details right, ${details(latticeEngine)} against ${details(rulesEngine)}`);
    assert.ok(measure(latticeEngine, sets.madeUp).right - measure(rulesEngine, sets.madeUp).right >= 5, "made-up words");
    assert.ok(measure(latticeEngine, sets.loose).right - measure(rulesEngine, sets.loose).right >= 10, "loose lines");
  });
  test("rewritten lines keep their reading: case, punctuation, fillers, spoken numbers, dictation, made-up words, terse and sparse writing, slips, missed and stray spaces and marks", () => {
    const sets = labelledSets();
    const tuned = TUNED.flatMap((name) => sets[name]);
    const right = (engine, line, kinds) => { const read = readKinds(engine, line); return kinds.includes(read.guess) || (read.guess === "act" && kinds.includes(read.otherwise)); };
    for (const [name, variants] of Object.entries(variantsOf([tuned]))) {
      const lattice = variants.filter(({ line, kinds }) => right(latticeEngine, line, kinds)).length;
      const rules = variants.filter(({ line, kinds }) => right(rulesEngine, line, kinds)).length;
      assert.ok(lattice >= rules, `${name}: ${lattice} variants read right, against ${rules}`);
      // Of the lines it reads right, the rewriting keeps nearly all.
      const base = variants.filter(({ from, kinds }) => right(latticeEngine, from, kinds));
      const kept = base.filter(({ line, kinds }) => right(latticeEngine, line, kinds)).length;
      assert.ok(kept >= 0.85 * base.length, `${name}: ${kept} of ${base.length} stay right`);
    }
  });


});


// Phase 7: the laws, over lines made to order. Each is a statement about every line, checked over
// generated ones; a frame is a grammar, so lines can be made from it and must read back as it.
describe("the laws", () => {
  const read = (text, extra = {}) => Application.settle(latticeEngine.read(text, { ...context, ...extra }));
  test("totality: every line reads as something, and as nothing only when it holds no letter or digit", async () => {
    for (const text of ["note:", "todo:", "plan -", "?", "-", "🙂", "…"]) assert.equal(read(text).as === "nothing", !/[\p{L}\p{N}]/u.test(text), text);
    await forAll((gen) => gen.string([..."abc ABC 0123456789 ,.:;-–?!()₹$€x🙂é"], 1, 30), (text) => {
      if (!text.trim()) return;
      assert.equal(read(text).as === "nothing", !/[\p{L}\p{N}]/u.test(text), JSON.stringify(text));
    }, { runs: 600 });
  });
  test("determinism: a line reads the same whatever was read before it, records, things and meanings in view (what is remembered never changes an answer)", () => {
    const meaning = loadMeaningTable();
    const view = { ...context, meaning, records: Application.indexRecords(recordsFixture(), meaning), things: ["Phone charger", "Kindle"] };
    const lines = Object.values(labelledSets()).flat().map(({ line }) => line);
    const first = lines.map((line) => JSON.stringify(latticeEngine.read(line, view)));
    for (let at = lines.length - 1; at >= 0; at -= 1) assert.equal(JSON.stringify(latticeEngine.read(lines[at], view)), first[at], lines[at]);
  });
  // Wednesday 30 September 2026: each day as written, and the date it is.
  const DAYS = [["today", "2026-09-30"], ["tomorrow", "2026-10-01"], ["friday", "2026-10-02"], ["on saturday", "2026-10-03"], ["next monday", "2026-10-05"], ["on the 12th", "2026-10-12"], ["12 oct", "2026-10-12"]];
  const TIMES = [["at 7pm", "19:00"], ["at 8:30pm", "20:30"], ["9am", "09:00"], ["at noon", "12:00"], ["at 10:15am", "10:15"], ["6pm", "18:00"]];
  test("a plan made from its grammar reads back as that plan, its day and its time, in any order (friday 8pm is 8pm friday)", async () => {
    const PLANS = ["dinner", "lunch", "museum visit", "surf lesson", "coracle ride", "temple visit", "boat tour", "cooking class", "zorp tour", "spa", "flight to Goa", "train to Kochi"];
    await forAll((gen) => [gen.pick(PLANS), gen.pick(DAYS), gen.pick(TIMES)], ([plan, [day, date], [time, clock]]) => {
      for (const line of [`${plan} ${day} ${time}`, `${plan} ${time} ${day}`, `${day} ${time} ${plan}`]) {
        const reading = read(line);
        assert.deepEqual([reading.as, reading.intent?.kind, reading.intent?.when], ["keep", "event", `${date}T${clock}`], line);
      }
    }, { runs: 150 });
  });
  test("money made from its grammar reads back as that amount, however the currency is written (₹450, 450 rs, rs 450)", async () => {
    const SPENT = ["taxi", "lunch", "coffee", "museum tickets", "auto", "groceries", "zorp", "sim card", "dinner at the shack"];
    await forAll((gen) => [gen.pick(SPENT), gen.pick([45, 80, 120, 450, 1200, 2500])], ([what, amount]) => {
      for (const line of [`₹${amount} ${what}`, `${what} ₹${amount}`, `${what} ${amount} rs`, `rs ${amount} ${what}`, `${what} ${amount} rupees`, `spent ${amount} on ${what}`]) {
        const reading = read(line);
        assert.deepEqual([reading.as, reading.intent?.kind, reading.intent?.amount], ["keep", "expense", amount], line);
      }
    }, { runs: 150 });
  });
  test("to-dos, people met, habits and counted things made from their grammars read back with their details", async () => {
    const VERBS = ["call", "book", "renew", "email", "confirm", "cancel", "print", "return"];
    const OBJECTS = ["the bank", "the hotel", "insurance", "the cab", "the guide", "the zorp", "the tickets"];
    await forAll((gen) => [gen.pick(VERBS), gen.pick(OBJECTS), gen.pick(DAYS)], ([verb, object, [day, date]]) => {
      for (const line of [`${verb} ${object} ${day}`, `${day} ${verb} ${object}`]) {
        const reading = read(line);
        assert.deepEqual([reading.as, reading.intent?.kind, reading.intent?.when?.slice(0, 10)], ["keep", "task", date], line);
      }
    }, { runs: 120 });
    await forAll((gen) => [gen.pick(["Ana", "Ravi", "Lakshmi", "Tomás", "Priya", "Joe"]), gen.pick(["café", "fort", "beach", "station", "homestay"])], ([name, place]) => {
      const { intent } = read(`met ${name} at the ${place}`);
      assert.deepEqual([intent?.kind, intent?.names, intent?.place], ["person", [name], `the ${place}`], `met ${name} at the ${place}`);
    }, { runs: 60 });
    for (const habit of ["stretch", "meditate", "journal", "walk by the river", "yoga", "read for an hour", "zorp"]) {
      for (const line of [`${habit} daily`, `${habit} every day`, `every morning ${habit}`]) {
        const { intent } = read(line);
        assert.deepEqual([intent?.kind, intent?.cadence], ["rhythm", "daily"], line);
      }
    }
    await forAll((gen) => [gen.pick(["shirts", "towels", "socks", "chargers", "zorps", "notebooks", "pairs of jeans"]), gen.int(2, 9)], ([things, count]) => {
      for (const line of [`${count} ${things}`, `pack ${count} ${things}`]) {
        const { intent } = read(line);
        assert.deepEqual([intent?.kind, intent?.quantity], ["thing", count], line);
      }
    }, { runs: 60 });
  });
});

// Phase 8: learning from your corrections. The lines you corrected are remembered by their shape;
// nothing else is learned (adjusting the cost table to corrections was measured, and earned nothing).
describe("questions, read by the model", () => {
  const journeys = [{ id: "goa", name: "Goa" }, { id: "hampi", name: "Hampi with Meera" }];
  const where = { ...context, journeys };
  const asked = (text) => { const reading = latticeEngine.read(text, where); return reading.as === "ask" ? reading.ask : undefined; };
  test("a question is one by its shape; what it asks, by the app's words in it", () => {
    assert.deepEqual(asked("how much did I spend"), { kind: "spent" });
    assert.deepEqual(asked("How much have we spent on food so far?"), { kind: "spent", on: "food" });
    assert.deepEqual(asked("spent how much on food so far"), { kind: "spent", on: "food" }, "asked where the words stand, as Indian English often does");
    assert.deepEqual(asked("what did I spend on taxis today"), { kind: "spent", on: "taxis", day: "2026-09-30" });
    assert.deepEqual(asked("what's tomorrow"), { kind: "day", date: "2026-10-01" });
    assert.deepEqual(asked("what do we have tomorrow"), { kind: "day", date: "2026-10-01" });
    assert.deepEqual(asked("anything planned for the 12th"), { kind: "day", date: "2026-10-12" });
    assert.deepEqual(asked("what's next"), { kind: "next" });
    for (const text of ["what's left to pack", "what's left", "what haven't I packed"]) assert.deepEqual(asked(text), { kind: "left" }, text);
    for (const text of ["what do I still owe", "whats left to pay", "who haven't paid for the villa yet?"]) assert.deepEqual(asked(text), { kind: "owed" }, text);
    for (const text of ["what's left to do", "any to-dos", "anything due today"]) assert.deepEqual(asked(text), { kind: "todo" }, text);
    for (const text of ["who am I meeting today", "who's expected"]) assert.deepEqual(asked(text), { kind: "meeting" }, text);
    assert.deepEqual(asked("how much did we spend on food in goa"), { kind: "spent", on: "food", tripId: "goa" });
    assert.deepEqual(asked("open Goa"), { kind: "go", tripId: "goa" }, "a jump stays the app's own words");
  });
  test("a question about what the app doesn't keep is kept, a note most often; a clause with a question word is no question", () => {
    for (const text of ["what time is checkout", "what's the wifi password at the homestay", "is the fort open on Monday?", "where is my charger"]) {
      assert.notEqual(latticeEngine.read(text, where).as, "ask", text);
    }
    for (const text of ["total spent", "next", "to pay", "tomorrow", "what a view from the fort", "The kids spent the whole afternoon in the pool and did not want to come out even when it started raining"]) {
      assert.notEqual(latticeEngine.read(text, where).as, "ask", text);
    }
  });
});

describe("long numbers and exclamations, read by what they are", () => {
  const read = (text) => latticeEngine.read(text, context);
  test("a phone number or an email beside a name is that person's, kept with them; a long number in fours is a document's", () => {
    assert.deepEqual(read("Ravi's number 9876543210").intent, { kind: "person", text: "Ravi", names: ["Ravi"], phone: "9876543210", contactOnly: true });
    assert.deepEqual(read("Chandravati 8376995692").intent, { kind: "person", text: "Chandravati", names: ["Chandravati"], phone: "8376995692", contactOnly: true });
    assert.deepEqual(read("Sunil sunil@email.com").intent, { kind: "person", text: "Sunil", names: ["Sunil"], email: "sunil@email.com", contactOnly: true });
    assert.deepEqual(read("Lara hotel staff +91 98200 45123").intent, { kind: "person", text: "Lara", names: ["Lara"], phone: "+91 98200 45123", detail: "hotel staff", contactOnly: true });
    const met = read("met Ana at the cafe 98200 45123");
    assert.equal(met.otherwise.place, "the cafe", "the number is no part of the place");
    assert.equal(met.otherwise.phone, "98200 45123");
    const card = read("Ramesh ka Aadhaar card number is 4521 7788 9031, please keep it safe.").intent;
    assert.equal(card.kind, "document");
    assert.equal(card.reference, "4521 7788 9031");
    assert.equal(read("taxi 450").intent.kind, "expense", "a sum is still a sum");
  });
  test("a phone number written in groups is a phone number, wherever it comes from; a name in lower case before one is a name", () => {
    for (const [line, name, phone] of [["Lucia +34 612 345 678", "Lucia", "+34 612 345 678"], ["ramesh 9847 223 110", "Ramesh", "9847 223 110"]]) {
      const intent = read(line).intent;
      assert.deepEqual([intent.kind, intent.names?.at(-1), intent.phone], ["person", name, phone], line);
    }
    assert.deepEqual([read("dr mehta 022 2456 7788").intent.kind, read("dr mehta 022 2456 7788").intent.names, read("dr mehta 022 2456 7788").intent.phone], ["person", ["Dr Mehta"], "022 2456 7788"], "a title belongs to the name after it");
    assert.deepEqual(read("lunch with Mr Kapoor tomorrow at 1").intent.names, ["Mr Kapoor"]);
    assert.deepEqual(read("Smt Lakshmi 9876543210 cook").intent.names, ["Smt Lakshmi"]);
    assert.equal(read("tom, tom.w@gmail.com").intent.email, "tom.w@gmail.com");
    assert.notEqual(read("museum 12 11 2026").intent.kind, "person", "a date in numbers is no phone number");
  });
  test("said with feeling, a line is a note: an exclamation, an emoji that feels, an exclamation mark", () => {
    for (const text of ["wat a view", "what a view from the fort", "best day ever 😍", "such a day"]) assert.equal(read(text).intent.kind, "note", text);
    assert.equal(read("3 shirts, socks").intent.kind, "thing", "a list is still a list");
  });
});

describe("spelling: a slip in the words that say what to do, put right only when the line shows it", () => {
  const { slipsBetween, spellings, explainReading } = Application;
  const meaning = loadMeaningTable();
  const withMeaning = { ...LABELLED_CONTEXT, meaning };
  test("each slip is named by its kind: swapped, doubled, missing, extra, a vowel for a vowel, wrong", () => {
    assert.deepEqual(slipsBetween("bfeore", "before"), ["swap"]);
    assert.deepEqual(slipsBetween("beter", "better"), ["doubled"]);
    assert.deepEqual(slipsBetween("remnd", "remind"), ["missing"]);
    assert.deepEqual(slipsBetween("wenet", "went"), ["extra"]);
    assert.deepEqual(slipsBetween("befori", "before"), ["vowel"]);
    assert.deepEqual(slipsBetween("cancxl", "cancel"), ["wrong"]);
    assert.equal(slipsBetween("charger", "museum"), undefined);
  });
  test("the speller proposes the app's words and the grammar for words that are no words; a word typed as a word, however rare, is never another", () => {
    const first = (word) => spellings(word, meaning)[0]?.word;
    assert.deepEqual(["bfeore", "cnacel", "remnd", "fourty", "becuase", "anthing", "pakced", "tomorow"].map(first), ["before", "cancel", "remind", "forty", "because", "anything", "packed", "tomorrow"]);
    for (const word of ["lost", "fort", "road", "skipped", "form", "whole", "museum"]) assert.deepEqual(spellings(word, meaning), [], word);
  });
  test("a line typed right is never misread for a respelling of it, with the word meanings or without", () => {
    for (const context of [LABELLED_CONTEXT, withMeaning]) {
      for (const { line, kinds } of [...TUNED, "records"].flatMap((name) => labelledSets()[name])) {
        const best = explainReading(line, context).view?.kinds[0]?.best;
        if (!best?.lattice.tokens.some((token) => token.respelled)) continue;
        const read = readKinds(latticeEngine, line, context);
        assert.ok(kinds.includes(read.guess) || read.guess === "act", `${line}: read as ${read.guess} for ${best.lattice.meant}`);
      }
    }
  });
  test("a slip in the word that decides the reading keeps nearly every line right; the words as typed are kept", () => {
    const tuned = TUNED.flatMap((name) => labelledSets()[name]);
    const floors = { "deciding word, swapped": 0.93, "deciding word, a letter missing": 0.85, "deciding word, a letter doubled": 0.92, "deciding word, a wrong vowel": 0.86 };
    for (const [name, variants] of Object.entries(variantsOf([tuned], DECIDING))) {
      const right = (line, kinds) => { const read = readKinds(latticeEngine, line, withMeaning); return kinds.includes(read.guess) || (read.guess === "act" && kinds.includes(read.otherwise)); };
      const base = variants.filter(({ from, kinds }) => right(from, kinds));
      const kept = base.filter(({ line, kinds }) => right(line, kinds)).length;
      assert.ok(kept >= floors[name] * base.length, `${name}: ${kept} of ${base.length} stay right`);
    }
    const before = latticeEngine.read("bfeore I go: renew insuranse", withMeaning).intent;
    assert.deepEqual([before.kind, before.beforeTrip, before.text], ["task", true, "Renew insuranse"], "read as meant, titled as typed");
    assert.equal(latticeEngine.read("Frida", withMeaning).intent.kind === "event", false, "a capitalised word near a day is presumed a name");
  });
});

describe("every reading can say why", () => {
  const { explainReading } = Application;
  test("the hard precedence names itself; the model shows its view, its likeliest kind the guess", () => {
    assert.equal(explainReading("note: the gate code is 4411", context).by, "prefix");
    assert.equal(explainReading("make a note, the gate code is 4411", context).by, "marked");
    assert.equal(explainReading("what's tomorrow", context).by, "question");
    assert.equal(explainReading("open settings", context).by, "jump");
    assert.equal(explainReading("dinner 8", context, { kind: "expense" }).by, "chosen");
    assert.equal(explainReading("   ", context).by, "nothing");
    for (const line of ["dinner with Ravi friday 8pm", "taxi 450", "3 shirts, socks", "call mom"]) {
      const why = explainReading(line, context);
      const reading = latticeEngine.read(line, context);
      assert.equal(why.by, "model", line);
      assert.equal(why.view.kinds[0].kind, reading.intent.kind, line);
      assert.ok(why.view.kinds[0].best.pieces.length > 0, line);
    }
  });
});

describe("learning from your corrections", () => {
  const { lineShape, rememberCorrections } = Application;
  const read = (text, remembered) => Application.settle(latticeEngine.read(text, { ...context, ...(remembered ? { remembered } : {}) }));
  test("a line's shape is its words, numbers and days aside", () => {
    assert.equal(lineShape("Dinner 8pm Friday!"), "dinner # @");
    assert.equal(lineShape("dinner 9 pm monday"), "dinner # pm @");
    assert.equal(lineShape("₹450  taxi"), "# taxi");
    assert.equal(lineShape("rs 120 taxi"), "rs # taxi");
  });
  test("a line you corrected reads as you kept it, with the bar's guess beside it; other lines, and kinds no line is kept as, as before", () => {
    const remembered = rememberCorrections([{ text: "museum 2 tomorrow", kind: "expense" }, { text: "what's next", kind: "ask" }]);
    const again = read("museum 4 friday", remembered).intent;
    assert.deepEqual([again.kind, again.amount, again.alternative?.kind], ["expense", 4, "event"]);
    assert.equal(read("museum 2 tomorrow").intent.kind, "event", "without your corrections, the bar's own reading");
    for (const line of ["dinner 8pm tomorrow", "₹450 taxi", "call the bank friday"]) assert.deepEqual(read(line, remembered), read(line), line);
    assert.equal(remembered.size, 1, "a question or an act is never a kind a line is kept as");
  });
  test("corrected once, the same lines written again with other numbers and days read as you meant, and no line of another shape changes", () => {
    const sets = labelledSets();
    const kinds = new Set(Application.CAPTURE_KINDS);
    const lines = Object.entries(sets).filter(([name]) => name !== "records").flatMap(([, set]) => set).filter(({ kinds: may }) => kinds.has(may[0]));
    const kindOf = (line, remembered) => { const reading = read(line, remembered); return reading.as === "keep" ? reading.intent.kind : reading.as; };
    const corrections = lines.filter(({ line, kinds: may }) => !may.includes(kindOf(line))).map(({ line, kinds: may }) => ({ text: line, kind: may[0] }));
    const remembered = rememberCorrections(corrections);
    const DAYS = { monday: "thursday", tuesday: "friday", wednesday: "saturday", thursday: "monday", friday: "tuesday", saturday: "sunday", sunday: "wednesday", today: "tomorrow", tomorrow: "today" };
    const again = (line) => line.replace(/\d+/g, (number) => String(Number(number) + 1)).replace(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow)\b/gi, (day) => DAYS[day.toLowerCase()]);
    const wrong = (remembered) => lines.filter(({ line, kinds: may }) => !may.includes(kindOf(again(line), remembered))).length;
    assert.ok(wrong(remembered) <= wrong() / 4, `written again: ${wrong(remembered)} read wrong with your corrections, ${wrong()} without`);
    for (const { line } of lines) if (!remembered.has(lineShape(line))) assert.deepEqual(read(line, remembered), read(line), line);
  });
});

// Phase 5: the journey's records, found by spelling, sound and meaning, and the word meanings.
describe("the records index", () => {
  const { indexRecords, slipDistance, soundKey, stem, actTargets, doneByItsVerb } = Application;
  const kept = recordsFixture();
  const index = indexRecords(kept);
  const meaning = loadMeaningTable();
  const meant = indexRecords(kept, meaning);
  const names = (hits) => hits.map((hit) => hit.record.name);
  test("four ways to match, each costlier than the one before", () => {
    const [exact] = index.find(["sunscreen"]);
    assert.deepEqual([exact.record.name, exact.level, exact.cost], ["Sunscreen", "exact", 0]);
    const [spelling] = index.find(["sunscrean"]);
    assert.deepEqual([spelling.record.name, spelling.level], ["Sunscreen", "spelling"]);
    const [sound] = index.find(["Laxmi"], ["person"]);
    assert.deepEqual([sound.record.name, sound.level], ["Lakshmi", "sound"]);
    assert.deepEqual(names(index.find(["Mira"], ["person"])), ["Meera"]);
    assert.deepEqual(names(index.find(["Shubham"], ["person"])), ["Subham"]);
    assert.deepEqual(names(index.find(["sunscr"])), ["Sunscreen"], "a word cut short, as a line looks while it is typed");
    assert.deepEqual(index.find(["sun"]), [], "but not one too short to say which");
    assert.deepEqual(index.find(["shades"]), [], "without meanings, shades are nothing of yours");
    const [meaningful] = meant.find(["shades"]);
    assert.deepEqual([meaningful.record.name, meaningful.level], ["Sunglasses", "meaning"]);
    assert.ok(exact.cost < spelling.cost && spelling.cost < sound.cost && sound.cost < meaningful.cost);
  });
  test("rarer words weigh more: all of a name beats part of it, and a shared word names both", () => {
    assert.deepEqual(names(index.find(["phone charger"])), ["Phone charger"], "every word must meet the name");
    const both = index.find(["charger"]);
    assert.deepEqual(names(both).sort(), ["Laptop charger", "Phone charger"]);
    assert.equal(both[0].cost, both[1].cost);
    assert.ok(both[0].coverage < 1);
    assert.equal(stem("chargers"), "charger");
    assert.equal(stem("batteries"), "battery");
  });
  test("the BK-tree finds exactly what comparing against every word would", async () => {
    const words = [...new Set(kept.flatMap((record) => record.name.toLowerCase().split(/\s+/)))];
    await forAll((gen) => gen.string([..."abcdeghiklmnoprstuy"], 3, 10), (typed) => {
      const near = index.find([typed]).filter((hit) => hit.level === "exact" || hit.level === "spelling").map((hit) => hit.record.name);
      const allowed = typed.length < 4 ? 0 : typed.length < 8 ? 1 : 2;
      const brute = kept.filter((record) => record.name.toLowerCase().split(/\s+/).map(stem).some((word) => slipDistance(stem(typed), word, 3) <= allowed)).map((record) => record.name);
      for (const name of brute) assert.ok(near.includes(name), `${typed}: ${name} is within reach`);
    }, { runs: 300 });
    assert.equal(slipDistance("charger", "chrager"), 1, "two letters swapped is one slip");
    assert.equal(slipDistance("toothbrush", "toothbursh"), 1);
    assert.ok(words.length > 0);
  });
  test("sound keys: the ways Indian names are written in Latin letters are one", () => {
    for (const [a, b] of [["Laxmi", "Lakshmi"], ["Mira", "Meera"], ["Subham", "Shubham"], ["Pooja", "Puja"], ["Deepak", "Dipak"], ["Jyothi", "Jyoti"], ["Aarti", "Arti"], ["Vijay", "Wijay"]]) assert.equal(soundKey(a), soundKey(b), `${a} sounds like ${b}`);
    assert.notEqual(soundKey("Ravi"), soundKey("Meera"));
  });
  test("one record or a list, by entropy: concentrated is the guess, spread is the list", () => {
    const one = actTargets({ verb: "pack", target: "phone charger" }, index);
    assert.deepEqual(one.ids, ["thing:Phone charger"]);
    const list = actTargets({ verb: "pack", target: "charger" }, index);
    assert.deepEqual([...list.ids].sort(), ["thing:Laptop charger", "thing:Phone charger"]);
    assert.deepEqual(actTargets({ verb: "pack", target: "passport" }, index).ids, [], "nothing of yours, nothing to act on");
    assert.deepEqual(actTargets({ verb: "paid", target: "homestay" }, index).ids, ["payable:Homestay"], "an act changes only what it can");
  });
  test("a to-do's own verb in the past marks it done", () => {
    assert.deepEqual(doneByItsVerb("called the bank", index)?.targets.ids, ["task:Call the bank"]);
    assert.deepEqual(doneByItsVerb("insurance renewed", index)?.targets.ids, ["task:Renew insurance"]);
    assert.equal(doneByItsVerb("called mom", index), undefined, "no such to-do");
  });
  test("the lattice reads acts against the records, and links what a line names", () => {
    const habits = kept.filter((record) => record.kind === "habit").map((record) => record.name);
    const context = { ...LABELLED_CONTEXT, habits, records: meant, meaning };
    const read = (text) => latticeEngine.read(text, context);
    assert.deepEqual(read("packed chargr").targets.sort(), ["thing:Laptop charger", "thing:Phone charger"]);
    assert.deepEqual(read("remove the shades").targets, ["thing:Sunglasses"]);
    assert.deepEqual(read("called the bank").act, { verb: "done", target: "call the bank" });
    assert.equal(read("packed the passport").as, "keep", "nothing of yours matches: the line reads as it always did");
    assert.deepEqual(read("Meera loved the museum").intent.links.map((link) => link.name).sort(), ["Meera", "Museum"]);
    const sunscreen = read("buy sunscreen").intent;
    assert.ok(["task", "thing"].includes(sunscreen.kind), "a to-do or a thing to get, as labelled");
    assert.deepEqual(sunscreen.links?.map((link) => link.id), ["thing:Sunscreen"], "and the Sunscreen on your list, linked");
    const measured = measureTargets(latticeEngine, labelledSets().records, context);
    const rules = measureTargets(rulesEngine, labelledSets().records, { ...context, records: index });
    assert.ok(measured.right >= 36 && measured.right > rules.right, `records named right: ${measured.right} of ${measured.lines}, against ${rules.right}`);
  });
  test("records matter only where named: a line naming none of them reads as without them", () => {
    const stored = JSON.parse(readFileSync(new URL("./reference/phrases.json", import.meta.url), "utf8"));
    // An act whose records aren't known yet reads, once none of them match, as what it otherwise is.
    const settled = (reading) => (reading.as === "act" && !reading.targets?.length ? { as: "keep", intent: reading.otherwise } : reading);
    const strip = (reading) => JSON.stringify(settled(reading), (key, value) => (key === "links" || key === "targets" || key === "unsure" ? undefined : value));
    for (const { phrase } of stored) {
      const named = scan(phrase, { ...context, records: index }).pieces.some((piece) => piece.value.kind === "record" || (piece.value.kind === "name" && piece.value.id));
      if (named) continue;
      assert.equal(strip(latticeEngine.read(phrase, { ...context, inJourney: true, records: index })), strip(latticeEngine.read(phrase, { ...context, inJourney: true })), phrase);
    }
  });
});

describe("word meanings", () => {
  const meaning = loadMeaningTable();
  test("the table loads as the app loads it, and near meanings are near", () => {
    assert.ok(meaning.has("taxi") && !meaning.has("zorp"));
    for (const [a, b] of [["cab", "taxi"], ["boat", "ferry"], ["cash", "money"], ["luggage", "baggage"]]) assert.ok(meaning.similarity(a, b) >= 0.6, `${a} near ${b}`);
    for (const [a, b] of [["cab", "towel"], ["hotel", "socks"], ["temple", "laptop"]]) assert.ok(meaning.similarity(a, b) < 0.3, `${a} far from ${b}`);
  });
  test("words that judge, strongly or mildly, and words that name or describe", () => {
    for (const word of ["great", "awful", "tired", "amazing"]) assert.equal(meaning.judges(word), "strong", word);
    for (const word of ["nice", "warm"]) assert.equal(meaning.judges(word), "mild", word);
    for (const word of ["hotel", "towel", "small", "new", "kids"]) assert.equal(meaning.judges(word), false, word);
    const context = { ...LABELLED_CONTEXT, meaning };
    assert.equal(latticeEngine.read("hotel nice", context).intent.kind, "note", "a mild verdict after what it judges");
    assert.equal(latticeEngine.read("warm jacket", context).intent.kind, "thing", "not before a noun it describes");
    assert.equal(latticeEngine.read("great day", context).intent.kind, "note", "a strong verdict anywhere");
  });
  test("a spending group for a word the starter lists don't know", () => {
    const context = { ...LABELLED_CONTEXT, meaning };
    assert.equal(latticeEngine.read("tram 3", { ...context }).intent.category ?? latticeEngine.read("€3 tram", context).intent.category, "Transport");
    assert.equal(latticeEngine.read("€12 noodles", context).intent.category, "Food");
  });
  test("with meanings, the lattice engine is still never worse than the rules engine, on every set", () => {
    const context = { ...LABELLED_CONTEXT, meaning };
    for (const [name, set] of Object.entries(labelledSets())) {
      const lattice = measure(latticeEngine, set, context);
      const rules = measure(rulesEngine, set, context);
      assert.ok(lattice.right >= rules.right, `${name}: ${lattice.right} against ${rules.right}`);
    }
  });
  test("the meanings earn their size: with them the lines, the records, the spending groups and the words written apart read better, nowhere worse", () => {
    const withMeaning = { ...LABELLED_CONTEXT, meaning };
    const sets = labelledSets();
    const kinds = (context) => Object.values(sets).reduce((sum, set) => sum + measure(latticeEngine, set, context).right, 0);
    assert.ok(kinds(withMeaning) >= kinds(LABELLED_CONTEXT), "kinds right, every set together");
    assert.ok(measure(latticeEngine, sets.heldOut, withMeaning).right >= measure(latticeEngine, sets.heldOut).right, "kinds right, the blind lines");
    const kept = recordsFixture();
    const named = (index, context) => measureTargets(latticeEngine, sets.records, { ...context, records: index }).right;
    assert.ok(named(Application.indexRecords(kept, meaning), withMeaning) > named(Application.indexRecords(kept), LABELLED_CONTEXT), "records named");
    const grouped = (context) => Object.values(sets).flat().filter(({ kinds: may }) => may[0] === "expense").filter(({ line }) => latticeEngine.read(line, context).intent?.category).length;
    assert.ok(grouped(withMeaning) > grouped(LABELLED_CONTEXT), "spending given its group");
    const variants = variantsOf([TUNED.flatMap((name) => sets[name])]);
    const right = (context) => [...variants.glued, ...variants.spaced].filter(({ line, kinds: may }) => { const read = readKinds(latticeEngine, line, context); return may.includes(read.guess) || (read.guess === "act" && may.includes(read.otherwise)); }).length;
    assert.ok(right(withMeaning) >= right(LABELLED_CONTEXT), "words glued together or written apart");
  });
});

// Phase 6: the cost table learned from the labelled lines, and how well the bar's confidence is calibrated.
describe("learning and calibration", () => {
  const { exampleOf, fitness, fit, calibration, learnable, HAND_SET, WEIGHTS } = Application;
  const sets = labelledSets();
  const examples = TUNED.flatMap((name) => sets[name])
    .filter(({ line }) => readByModel(line, LABELLED_CONTEXT))
    .map(({ line, kinds }) => exampleOf(line, kinds, LABELLED_CONTEXT))
    .filter(Boolean);
  test("the gradient is the likelihood's: checked against finite differences", () => {
    const sample = examples.filter((_, index) => index % 9 === 0);
    const { gradient } = fitness(sample, HAND_SET, { strength: 0.01 });
    const step = 1e-4;
    for (const feature of ["frame.thing", "frame.task", "event.going", "note.word", "object"]) {
      const up = fitness(sample, { ...HAND_SET, [feature]: HAND_SET[feature] + step }, { strength: 0.01 }).loss;
      const down = fitness(sample, { ...HAND_SET, [feature]: HAND_SET[feature] - step }, { strength: 0.01 }).loss;
      // The best readings can change at a kink, so allow a little; away from one, they agree closely.
      assert.ok(Math.abs((up - down) / (2 * step) - gradient[feature]) < 0.02, `${feature}: ${(up - down) / (2 * step)} against ${gradient[feature]}`);
    }
  });
  test("fitting lowers the loss, keeps every cost a cost, and leaves how words are read as reasoned", () => {
    const sample = examples.filter((_, index) => index % 3 === 0);
    const learned = fit(sample, { strength: 0.001, rounds: 40 });
    assert.ok(fitness(sample, learned).surprise < fitness(sample, HAND_SET).surprise);
    for (const [feature, value] of Object.entries(learned)) {
      assert.ok(value >= 0, `${feature} is a cost`);
      if (!learnable(feature)) assert.equal(value, HAND_SET[feature], `${feature} is the scanners', not the labels'`);
    }
  });
  test("the shipped table: only frames' weights learned, and its confidence nearer how often it is right", () => {
    for (const feature of Object.keys(WEIGHTS)) if (!learnable(feature)) assert.equal(WEIGHTS[feature], HAND_SET[feature], feature);
    assert.ok(calibration(examples, WEIGHTS).error < calibration(examples, HAND_SET).error, "calibration error lower than the hand-set table's");
  });
});

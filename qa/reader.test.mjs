// The lattice reader, stage by stage. Stage 1: the line split into tokens, and every way each run
// of them could be read, kept side by side for the later stages to choose between.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test, { describe } from "node:test";

import { Application } from "./support/app.mjs";
import { forAll } from "./support/property.mjs";
const { scan, tokenize, WEIGHTS } = Application;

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

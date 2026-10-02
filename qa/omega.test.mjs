// Ω0: the semantic objects later sheaf, categorical and algebraic phases operate on.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { Application } from "./support/app.mjs";

const { region, containsRegion, overlapRegion, apply, termSort, wellTyped, semanticKey, wellFormedSection } = Application;

describe("Omega zero: formal semantics", () => {
  test("utterance regions are half-open, composable intervals", () => {
    const whole = region(1, 5);
    const inside = region(2, 4);
    assert.equal(containsRegion(whole, inside), true);
    assert.deepEqual(overlapRegion(region(0, 3), region(2, 5)), { from: 2, to: 3 });
    assert.equal(overlapRegion(region(0, 2), region(2, 4)), undefined);
    assert.throws(() => region(2, 2), RangeError);
    assert.throws(() => region(-1, 2), RangeError);
  });

  test("the seed semantic algebra is typed independently of parser scores", () => {
    const dinner = { kind: "atom", sort: "plan", value: "dinner" };
    const ravi = { kind: "reference", sort: "person", id: "person:ravi", name: "Ravi" };
    const friday = { kind: "atom", sort: "date", value: "2026-10-02" };
    const withRavi = apply("plan.withPerson", dinner, ravi);
    const onFriday = apply("plan.onDate", withRavi, friday);

    assert.equal(wellTyped(onFriday), true);
    assert.equal(termSort(onFriday), "plan");
    assert.equal(wellTyped({ kind: "reference", sort: "person", id: "", name: "Ravi" }), false);
    assert.throws(() => apply("plan.withPerson", dinner, friday), TypeError);
  });

  test("semantic identity is deterministic and preserves structure", () => {
    const a = apply(
      "expense.withAmount",
      { kind: "atom", sort: "expense", value: "taxi" },
      { kind: "atom", sort: "amount", value: 450 },
    );
    const b = apply(
      "expense.withAmount",
      { kind: "atom", sort: "expense", value: "taxi" },
      { kind: "atom", sort: "amount", value: 450 },
    );
    const c = apply(
      "expense.withAmount",
      { kind: "atom", sort: "expense", value: "taxi" },
      { kind: "atom", sort: "amount", value: 451 },
    );
    assert.equal(semanticKey(a), semanticKey(b));
    assert.notEqual(semanticKey(a), semanticKey(c));
  });

  test("a local section carries only evidence from inside its own region", () => {
    const section = {
      region: region(1, 4),
      term: { kind: "atom", sort: "plan", value: "dinner with Ravi" },
      evidence: [{ kind: "record", region: region(3, 4), reason: "Ravi is a known person record" }],
    };
    assert.equal(wellFormedSection(section), true);
    assert.equal(wellFormedSection({
      ...section,
      evidence: [{ kind: "time", region: region(4, 5), reason: "outside the section" }],
    }), false);
  });
});

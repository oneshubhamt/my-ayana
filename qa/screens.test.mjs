// The small helpers the screens rely on for taps to feel instant and still be right.
import assert from "node:assert/strict";
import test, { describe } from "node:test";
import { Application, runtime } from "./support/app.mjs";
import { forAll } from "./support/property.mjs";

const { inTurn } = runtime;
const { Routes, resolveRoute } = Application;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

describe("saves in turn", () => {
  // A tap shows at once and its save is queued. However long each save takes and whether
  // it fails, saves run one at a time, in the order of the taps, and each caller hears
  // about its own save and no other.
  test("one at a time, in order, each settling with its own result", async () => {
    await forAll((gen) => gen.list((g) => ({ ms: g.int(0, 8), fails: g.bool(0.25) }), 1), async (saves) => {
      const turn = inTurn();
      const started = [];
      let running = 0;
      let most = 0;
      const outcomes = await Promise.allSettled(saves.map((save, index) => turn(async () => {
        started.push(index);
        running += 1;
        most = Math.max(most, running);
        await wait(save.ms);
        running -= 1;
        if (save.fails) throw new Error(`save ${index} failed`);
        return index;
      })));
      assert.deepEqual(started, saves.map((_, index) => index), "in the order they were tapped");
      assert.equal(most, 1, "never two at once");
      outcomes.forEach((outcome, index) => {
        if (saves[index].fails) assert.equal(outcome.reason?.message, `save ${index} failed`);
        else assert.equal(outcome.value, index);
      });
    }, { runs: 80 });
  });

  test("separate queues don't wait for each other", async () => {
    const [first, second] = [inTurn(), inTurn()];
    const order = [];
    await Promise.all([
      first(async () => { await wait(20); order.push("slow"); }),
      second(async () => { order.push("quick"); }),
    ]);
    assert.deepEqual(order, ["quick", "slow"]);
  });
});

describe("links", () => {
  // Every screen's link reads back as that screen, for any journey id; anything else is no route.
  test("every link reads back as the screen it names", async () => {
    const simple = { home: "home", journeys: "journeys", things: "things", settings: "settings", inbox: "inbox", people: "people", documents: "documents", guide: "guide" };
    for (const [key, name] of Object.entries(simple)) assert.equal(resolveRoute(Routes[key])?.name, name);
    await forAll((gen) => ({ id: gen.string([..."abc-123_é/ ?#%"], 1, 20), section: gen.pick(["things", "journal", "rhythm", "people"]) }), ({ id, section }) => {
      assert.deepEqual(resolveRoute(Routes.trip(id)), { name: "trip", tripId: id, hash: Routes.trip(id) });
      assert.deepEqual(resolveRoute(Routes.tripSection(id, section)), { name: "trip-section", tripId: id, section, hash: Routes.tripSection(id, section) });
    }, { runs: 300 });
  });

  test("an empty link is home; an unknown one is no route", () => {
    assert.equal(resolveRoute("")?.name, "home");
    assert.equal(resolveRoute("#")?.name, "home");
    for (const hash of ["#/nowhere", "#/trip/", "#/trip/a/b", "#/trip/a/money", "#/trip/%E0%A4%A"]) assert.equal(resolveRoute(hash), null, hash);
  });
});

describe("motion", () => {
  // Things moving into place settle as a damped spring does: from rest, past the mark by the
  // overshoot asked for and no more, and back to rest exactly at the end.
  test("a spring easing starts at 0, overshoots by what is asked, and ends exactly at 1", async () => {
    await forAll((gen) => gen.int(5, 60) / 1000, (overshoot) => {
      const values = runtime.springEasing(overshoot).replace(/^linear\(|\)$/g, "").split(",").map(Number);
      assert.equal(values[0], 0);
      assert.equal(values.at(-1), 1);
      const peak = Math.max(...values);
      assert.ok(peak > 1 && Math.abs(peak - 1 - overshoot) < overshoot * 0.25 + 0.002, `peak ${peak} for an overshoot of ${overshoot}`);
      assert.ok(values.every((value) => value >= 0 && Number.isFinite(value)));
    }, { runs: 60 });
  });
});

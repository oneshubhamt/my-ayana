import assert from "node:assert/strict";
import { before, after, afterEach, test } from "node:test";
import { browserFor } from "../support/browser.mjs";
import { freshApp } from "../support/app.mjs";
const pages = browserFor({ before, after, afterEach });
async function fixture() {
    const app = freshApp(), trip = await app.trips.create({ name: "Hampi", kind: "short", timeZone: "Asia/Kolkata" });
    const a = await app.people.create({ name: "Ravi" }), b = await app.people.create({ name: "Ravi bhaiya" });
    const note = await app.remember.saveNote({ owner: trip.id, text: "With Ravi", links: { mentions: [b.id] } });
    const backup = await app.backup.exportBackup(); return { data: { ...backup.data, ...backup.graph }, trip, a, b, note };
}

test("names and duplicate review merge the chosen person and Undo restores relationships", async () => {
    const page = await pages.open(), { data, a, b, note } = await fixture(); await page.seed(data, "#/people", "people");
    await page.click(`[data-act=person][data-id="${b.id}"]`); await page.click(`${page.sheet} [data-act=identity]`);
    await page.waitFor(`document.querySelector('.sheet textarea[name=aliases]')`, "The naming sheet is ready.");
    await page.evaluate(`(() => { document.querySelector('.sheet select[name=survivor]').value = ${JSON.stringify(a.id)}; return true; })()`);
    await page.click(`${page.sheet} [data-act=review-merge]`);
    await page.waitFor(`document.querySelector('.sheet [data-act=merge]')?.textContent.includes("Ravi")`, "Review names the survivor.");
    assert.equal((await page.stored()).people.length, 2);
    await page.click(`${page.sheet} [data-act=merge]`);
    await page.until(async () => (await page.stored()).people.length === 1, "One identity survives.");
    let saved = await page.rawStored(); assert.equal(saved.records.find((row) => row.id === b.id).mergedInto, a.id);
    assert.ok(saved.links.some((link) => !link.deleted && link.from === note.record.id && link.to === a.id));
    await page.click([".toast button", "Undo"]);
    await page.until(async () => (await page.stored()).people.length === 2, "Undo restores both people.");
    saved = await page.rawStored(); assert.ok(saved.links.some((link) => !link.deleted && link.from === note.record.id && link.to === b.id));
});

test("saved aliases survive reload and capture reuses the person", async () => {
    const page = await pages.open(), { data, a, trip } = await fixture(); await page.seed(data, "#/people", "people");
    await page.click(`[data-act=person][data-id="${a.id}"]`); await page.click(`${page.sheet} [data-act=identity]`);
    await page.waitFor(`document.querySelector('.sheet textarea[name=aliases]')`, "The naming sheet is ready.");
    await page.submitForm(`${page.sheet} form`, { aliases: "Raviji" });
    await page.until(async () => (await page.rawStored()).records.find((row) => row.id === a.id)?.data.aliases.includes("Raviji"), "The alias is saved.");
    await page.reload(); await page.go(`#/trip/${trip.id}`, "trip");
    await page.type("met Raviji at Cafe"); await page.evaluate(`document.querySelector('[data-capture]').requestSubmit() ?? true`);
    await page.until(async () => (await page.stored()).encounters.length === 1, "The meeting is saved.");
    const saved = await page.stored(); assert.equal(saved.people.length, 2); assert.equal(saved.encounters[0].personId, a.id);
    const raw = await page.rawStored(), moment = raw.records.find((row) => row.kind === "moment" && !row.deleted);
    assert.equal(moment.provenance.source, "reader");
});

test("capture and learning evidence commit together in Chromium", async () => {
    const page = await pages.open(), { data, trip } = await fixture(); await page.seed(data, "#/settings", "settings");
    await page.click('[data-act=learning][data-on=yes]'); await page.go(`#/trip/${trip.id}`, "trip");
    await page.type("note: Evening at the river"); await page.evaluate(`document.querySelector('[data-capture]').requestSubmit() ?? true`);
    await page.until(async () => (await page.rawStored()).events.some((event) => event.type === "observation"), "The complete observation is saved.");
    const saved = await page.rawStored(), observation = saved.events.find((event) => event.type === "observation");
    const change = saved.events.find((event) => event.id === observation.evidence.context.changeEvent);
    assert.ok(change); assert.equal(change.actor.source, "reader"); assert.ok(observation.evidence.context.execution.records.length);
    assert.ok(observation.evidence.context.reading.displayed.reading);
    assert.equal(change.stamp.wall, observation.stamp.wall); assert.equal(change.stamp.counter, observation.stamp.counter);
    await page.click([".toast button", "Undo"]);
    await page.until(async () => !(await page.stored()).journalEntries.some((row) => row.content === "Evening at the river"), "Undo removes the captured note.");
    assert.ok((await page.rawStored()).events.some((event) => event.type === "observation" && event.evidence.action === "undo"));
});

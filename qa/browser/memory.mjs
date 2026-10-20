import assert from "node:assert/strict";
import { before, after, afterEach, test } from "node:test";
import { browserFor } from "../support/browser.mjs";
import { freshApp } from "../support/app.mjs";
import { away } from "../support/seed.mjs";
const pages = browserFor({ before, after, afterEach });

async function inboxFixture() {
    const app = freshApp(); const trip = await app.trips.create({ name: "Memory trip", kind: "short", timeZone: "Asia/Kolkata" });
    const person = await app.people.create({ name: "Ravi" });
    const note = await app.remember.saveNote({ text: "Call Ravi", inbox: true, links: { mentions: [person.id] } });
    const backup = await app.backup.exportBackup(); return { data: { ...backup.data, ...backup.graph }, id: note.record.id, trip };
}

test("inbox sort previews link removal, preserves identity and restores the same note with Undo", async () => {
    const page = await pages.open(); const { data, id } = await inboxFixture(); await page.seed(data, "#/inbox", "inbox");
    await page.click(`[data-act="sort"][data-id="${id}"]`); await page.click('[data-act="dest"][data-value="task"]');
    await page.evaluate(`document.querySelector('.sheet form').requestSubmit() ?? true`);
    await page.waitFor(`document.querySelector('.form__error')?.textContent.includes("mentions")`, "The incompatible mention is reviewed before saving.");
    assert.equal((await page.stored()).inboxItems[0].id, id);
    await page.evaluate(`document.querySelector('.sheet form').requestSubmit() ?? true`);
    await page.until(async () => (await page.stored()).workItems.some((row) => row.id === id), "The task keeps its inbox identity.");
    assert.equal((await page.stored()).inboxItems.length, 0);
    await page.click([".toast button", "Undo"]);
    await page.until(async () => (await page.stored()).inboxItems[0]?.id === id, "Undo restores the same note.");
    assert.equal((await page.rawStored()).links.filter((link) => !link.deleted && link.from === id && link.role === "mentions").length, 1);
});

test("a permitted recent phone callback geotags writing, and switching location off stops geotagging", async () => {
    const page = await pages.open();
    await page.browser("Browser.setPermission", { permission: { name: "geolocation" }, setting: "granted", browserContextId: page.contextId });
    await page.raw("Emulation.setGeolocationOverride", { latitude: 15.335, longitude: 76.46, accuracy: 40 });
    const { data, trip } = await away(); await page.seed(data, `#/trip/${trip.id}`, "trip");
    await page.until(async () => (await page.stored()).tripWhereabouts.length > 0, "A recent phone observation is available.");
    await page.type("note: Where I am writing"); await page.evaluate(`document.querySelector('[data-capture]').requestSubmit() ?? true`);
    await page.until(async () => (await page.stored()).journalEntries.some((row) => row.content === "Where I am writing"), "The first note is kept.");
    const first = (await page.stored()).journalEntries.find((row) => row.content === "Where I am writing");
    assert.deepEqual(first.sessions[0].position, { latitude: 15.335, longitude: 76.46, accuracy: 40 });
    await page.go("#/settings", "settings");
    const off = await page.evaluate(`Array.from(document.querySelectorAll('#location [data-act]')).map(node => ({ act: node.dataset.act, text: node.textContent }))`);
    assert.ok(off.length);
    await page.click('#location [data-act="location-use"][data-on="no"]');
    await page.go(`#/trip/${trip.id}`, "trip"); await page.type("note: Writing with location off"); await page.evaluate(`document.querySelector('[data-capture]').requestSubmit() ?? true`);
    await page.until(async () => (await page.stored()).journalEntries.some((row) => row.content === "Writing with location off"), "The second note is kept.");
    assert.equal((await page.stored()).journalEntries.find((row) => row.content === "Writing with location off").sessions[0].position, undefined);
});

test("accepted readings can be forgotten even when there are no correction labels", async () => {
    const page = await pages.open(), { data, trip } = await away(); await page.seed(data, "#/settings", "settings");
    await page.click('[data-act="learning"][data-on="yes"]'); await page.go(`#/trip/${trip.id}`, "trip");
    await page.type("note: Sunset by the river"); await page.evaluate(`document.querySelector('[data-capture]').requestSubmit() ?? true`);
    await page.until(async () => (await page.rawStored()).events.some((event) => event.type === "observation"), "A committed reading is observed.");
    assert.equal((await page.stored()).corrections.length, 0, "Acceptance is not a correction label.");
    await page.go("#/settings", "settings"); await page.click('[data-act="forget"]');
    await page.until(async () => !(await page.rawStored()).events.some((event) => event.type === "observation"), "All reading evidence is gone.");
    assert.equal(await page.count('.toast button'), 0);
});


test("sorting spending preserves the written currency and exact decimal amount", async () => {
    const app = freshApp(), trip = await app.trips.create({ name: "Currency trip", kind: "short", timeZone: "Asia/Kolkata" });
    const item = await app.inbox.capture("USD 10.05 taxi"), backup = await app.backup.exportBackup();
    const page = await pages.open(); await page.seed({ ...backup.data, ...backup.graph }, "#/inbox", "inbox");
    await page.click(`[data-act="sort"][data-id="${item.id}"]`); await page.click('[data-act="dest"][data-value="expense"]');
    assert.equal(await page.evaluate(`document.querySelector('[name="amount"]').value`), "10.05");
    assert.equal(await page.evaluate(`document.querySelector('[name="currency"]').value`), "USD");
    await page.evaluate(`document.querySelector('.sheet form').requestSubmit() ?? true`);
    await page.until(async () => (await page.rawStored()).records.some((row) => row.id === item.id && row.kind === "money"), "The original record becomes the sum.");
    const sum = (await page.rawStored()).records.find((row) => row.id === item.id);
    assert.equal(sum.owner, trip.id); assert.deepEqual(sum.data.value.amount, { currency: "USD", minor: 1005 });
});

// A journey in the real app: the + bar, plans and money, every part of the journey and its
// fuller pages, the people in your plans, the last day, the inbox and the guide. Each test
// starts from a journey built by the app's own services (seed.mjs) on a pinned clock:
// Wednesday 30 September 2026, 09:00 in Kolkata.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { browserFor, find } from "../support/browser.mjs";
import { away, day, lastDay } from "../support/seed.mjs";

const pages = browserFor({ before, after, afterEach });

async function journeyPage(hash = "", options) {
  const page = await pages.open(options);
  const { data, trip } = await away();
  const path = `#/trip/${trip.id}${hash}`;
  await page.seed(data, path, hash ? "trip-section" : "trip");
  return { page, trip };
}
const titled = (selector, text) => `[...document.querySelectorAll(${JSON.stringify(selector)})].some((node) => node.textContent.includes(${JSON.stringify(text)}))`;

describe("the + bar", () => {
  test("it says what it understood before saving, and one tap changes that", async () => {
    const { page } = await journeyPage();
    const understood = [
      ["₹120 chai", "expense"], ["dinner 8pm tomorrow", "event"], ["call the bank", "task"], ["2 bananas", "thing"],
      ["meet Ravi at the station today 11pm", "person"], ["hope to swim in the river", "rhythm"], ["walk daily", "rhythm"],
      ["The river was loud all night and the stars were out", "note"],
    ];
    for (const [text, kind] of understood) {
      await page.type(text);
      await page.waitFor(`document.querySelector(".capture-hint__guess")?.dataset.kind === ${JSON.stringify(kind)}`, `“${text}” is read as ${kind}.`);
    }
    await page.type("call the bank");
    await page.click('[data-act="kind"][data-kind="note"]');
    await page.waitFor(`document.querySelector(".capture-hint__guess")?.dataset.kind === "note"`, "One tap reads it as a note instead.");
    await page.click('[data-act="kind"][data-kind="task"]');
    await page.evaluate(`document.querySelector("[data-capture]").requestSubmit() ?? true`);
    await page.until(async () => (await page.stored()).workItems.some((item) => item.kind === "task" && item.title === "Call the bank"), "It is saved as the kind chosen.");
  });

  test("a line that could mean two things offers the other, one tap away", async () => {
    const { page } = await journeyPage();
    await page.type("Visit the spice market tomorrow");
    await page.waitFor(`document.querySelector(".capture-hint__guess")?.dataset.kind === "event" && document.querySelector(".capture-hint__or")?.dataset.kind === "task"`, "A visit tomorrow reads as a plan, with a to-do offered beside it.");
    await page.click(".capture-hint__or");
    await page.waitFor(`document.querySelector(".capture-hint__guess")?.dataset.kind === "task" && !document.querySelector(".capture-hint__or")`, "One tap takes the other reading.");
    await page.evaluate(`document.querySelector("[data-capture]").requestSubmit() ?? true`);
    await page.until(async () => (await page.stored()).workItems.some((item) => item.kind === "task" && item.title === "Visit the spice market"), "It is saved as a to-do.");
  });

  test("a question is answered in the bar, and Enter goes where the answer lives, saving nothing", async () => {
    const { page, trip } = await journeyPage();
    const before = await page.stored();
    await page.type("how much did I spend");
    await page.waitFor(`document.querySelector(".capture-hint__guess")?.dataset.ask === "spent" && /[0-9]/.test(document.querySelector(".capture-hint__what strong")?.textContent ?? "")`, "What was spent shows in the bar.");
    await page.type("what's tomorrow");
    await page.waitFor(`document.querySelector(".capture-hint__guess")?.dataset.ask === "day"`, "A day is a question about it.");
    await page.type("open money");
    await page.evaluate(`document.querySelector("[data-capture]").requestSubmit() ?? true`);
    await page.waitFor(`location.hash === ${JSON.stringify(`#/trip/${trip.id}`)} && Math.abs(document.querySelector("#chapter-money")?.getBoundingClientRect().top ?? 999) < 160 && document.querySelector("[data-capture-input]").value === ""`, "“open money” opens the journey at its money.");
    await page.type("go to settings");
    await page.evaluate(`document.querySelector("[data-capture]").requestSubmit() ?? true`);
    await page.waitFor(`location.hash === "#/settings"`, "“go to settings” goes to Settings.");
    const after = await page.stored();
    for (const store of ["expenses", "itineraryEvents", "workItems", "tripItems", "journalEntries", "inbox"]) assert.equal(after[store]?.length, before[store]?.length, `nothing added to ${store}`);
  });

  test("only a line that begins by asking is a question, and it can still be kept, with one tap", async () => {
    const { page } = await journeyPage();
    await page.type("money");
    await page.waitFor(`document.querySelector(".capture-hint__guess")?.dataset.kind === "thing"`, "A word alone is kept, as before.");
    await page.type("what's tomorrow");
    await page.waitFor(`document.querySelector(".capture-hint__guess")?.dataset.kind === "ask"`, "“what's tomorrow” is a question.");
    await page.click('[data-act="kind"][data-kind="note"]');
    await page.waitFor(`document.querySelector(".capture-hint__guess")?.dataset.kind === "note"`, "One tap keeps it as a note instead.");
    await page.evaluate(`document.querySelector("[data-capture]").requestSubmit() ?? true`);
    await page.until(async () => (await page.stored()).journalEntries.some((entry) => entry.content === "What's tomorrow"), "It is kept in the journal.");
  });

  test("a habit kept, and a new journey, each from one line", async () => {
    const { page } = await journeyPage();
    await page.type("stretched");
    await page.waitFor(`document.querySelector(".capture-hint__kind")?.textContent === "Kept"`, "“stretched” is the journey's stretch habit, kept today.");
    const before = (await page.stored()).habitCheckIns.length;
    await page.evaluate(`document.querySelector("[data-capture]").requestSubmit() ?? true`);
    await page.until(async () => (await page.stored()).habitCheckIns.length === before + 1, "It is checked in.");
    await page.type("new journey Goa 12-18 oct");
    await page.waitFor(`document.querySelector(".capture-hint__guess")?.dataset.kind === "journey"`, "Saying so makes a new journey.");
    await page.evaluate(`document.querySelector("[data-capture]").requestSubmit() ?? true`);
    await page.until(async () => (await page.stored()).trips.some((trip) => trip.name === "Goa" && trip.startDate === "2026-10-12" && trip.endDate === "2026-10-18"), "The journey is made with its days.");
  });

  test("acting on something kept: before → after, Enter, and Undo", async () => {
    const { page } = await journeyPage();
    await page.type("paid the homestay");
    await page.waitFor(`document.querySelector(".capture-hint__guess")?.dataset.kind === "act" && document.querySelector(".capture-hint__kind")?.textContent === "Paid"`, "It shows which payment, and that it will be paid.");
    await page.evaluate(`document.querySelector("[data-capture]").requestSubmit() ?? true`);
    await page.until(async () => (await page.stored()).payables.find((payable) => payable.title === "Homestay")?.paid === true, "Enter pays it.");
    await page.click(".toast button");
    await page.until(async () => (await page.stored()).payables.find((payable) => payable.title === "Homestay")?.paid === false, "Undo takes it back.");
  });

  test("when several of yours match, each is offered and nothing happens until one is picked", async () => {
    const { page } = await journeyPage();
    await page.say("laptop charger");
    await page.until(async () => (await page.stored()).tripItems.length > 0, "A second charger is on the list.");
    await page.type("packed charg");
    await page.waitFor(`document.querySelectorAll('[data-act="pick"]').length === 2`, "Both chargers are offered.");
    await page.evaluate(`document.querySelector("[data-capture]").requestSubmit() ?? true`);
    await page.waitFor(`document.querySelectorAll('[data-act="pick"]').length === 2`, "Enter alone changes nothing: the choice waits.");
    await page.click(['[data-act="pick"]', "Laptop charger"]);
    await page.waitFor(`document.querySelector(".capture-hint__kind")?.textContent === "Packed"`, "The one picked shows what will change.");
    await page.evaluate(`document.querySelector("[data-capture]").requestSubmit() ?? true`);
    await page.until(async () => {
      const { items, tripItems } = await page.stored();
      const laptop = items.find((item) => item.name === "Laptop charger");
      return tripItems.some((entry) => entry.itemId === laptop?.id && entry.state === "packed");
    }, "Only the one picked is packed.");
  });

  test("an act that matches nothing of yours reads as it always did", async () => {
    const { page } = await journeyPage();
    await page.type("remove kite");
    await new Promise((resolve) => setTimeout(resolve, 300));
    await page.waitFor(`document.querySelector(".capture-hint__guess")?.dataset.kind === "task"`, "“remove kite” with no kite is a to-do, as the line reads without one.");
  });

  test("what is saved lands where it belongs, on the journey's own clock", async () => {
    const { page } = await journeyPage();
    const before = await page.stored();
    await page.say("₹120 chai");
    await page.say("dinner 8pm tomorrow");
    await page.until(async () => (await page.stored()).itineraryEvents.length === before.itineraryEvents.length + 1, "The plan is saved.");
    const { expenses, itineraryEvents } = await page.stored();
    const chai = expenses.find((expense) => expense.amount === 120);
    assert.equal(chai.occurredOn, day(0), "spending is dated today, in Kolkata");
    assert.equal(itineraryEvents.find((event) => event.title === "Dinner").startsAt, "2026-10-01T14:30:00.000Z", "8 pm tomorrow, Kolkata time");
    const spent = expenses.reduce((sum, expense) => sum + expense.amount, 0);
    await page.waitFor(`document.querySelector(".purse__figure")?.textContent.replace(/[^0-9]/g, "") === ${JSON.stringify(String(spent))}`, "The money card shows everything spent.");
  });

  test("the + is a real button; while the bar is open it is an × that clears and closes it", async () => {
    const { page } = await journeyPage();
    assert.equal(await page.evaluate(`document.querySelector('[data-act="plus"]').getAttribute("aria-label")`), "Add something");
    await page.click('[data-act="plus"]');
    await page.waitFor(`document.activeElement?.matches("[data-capture-input]") && document.querySelector(".capture").classList.contains("is-open")`, "Tapping + opens the bar.");
    await page.type("half a thought");
    await page.click('[data-act="plus"]');
    await page.waitFor(`document.querySelector("[data-capture-input]").value === "" && !document.querySelector(".capture").classList.contains("is-open")`, "Tapping × clears and closes it.");
  });
});

describe("plans and money", () => {
  test("a plan opens with its reminder and its own time zone", async () => {
    const { page } = await journeyPage();
    await page.click(["#chapter-days [data-act=\"open-moment\"]", "Coracle ride"]);
    await page.waitFor(`document.querySelector("${page.sheet}")?.textContent.includes("Remind me")`, "A plan opens with its reminder choices.");
    await page.fits("The plan sheet");
    assert.equal(await page.evaluate(`document.querySelector('${page.sheet} input[name="timeZone"]')?.value`), "Asia/Kolkata");
    await page.closeSheet();
  });

  test("something owed waits on its day, and can be edited there", async () => {
    const { page } = await journeyPage();
    await page.click(`.ribbon__day[data-date="${day(2)}"]`);
    await page.waitFor(titled("#chapter-days .moment__title", "Homestay"), "The payment waits on its due day.");
    await page.click(["#chapter-days [data-act=\"open-moment\"]", "Homestay"]);
    await page.waitFor(`Boolean(document.querySelector('${page.sheet} input[name="category"]'))`, "It opens as something to edit.");
    await page.submitForm(`${page.sheet} form`, { category: "Stay", notes: "Pay Lakshmi by UPI" });
    await page.until(async () => (await page.stored()).payables.find((payable) => payable.title === "Homestay")?.notes === "Pay Lakshmi by UPI", "The edit is saved.");
    const { payables, expenseCategories } = await page.stored();
    assert.equal(expenseCategories.find((category) => category.id === payables.find((payable) => payable.title === "Homestay").categoryId)?.name, "Stay");
  });

  test("the money sheet lists what is owed, and takes spending and budgets in one line each", async () => {
    const { page } = await journeyPage();
    await page.click('[data-act="money"]');
    await page.waitFor(`document.querySelector("${page.sheet}")?.textContent.includes("To pay") && document.querySelector("${page.sheet}").textContent.includes("Homestay")`, "The money sheet lists what is still to pay.");
    await page.fits("The money sheet");
    await page.addLine("expense", "120 chai");
    await page.waitFor(titled(`${page.sheet} .ledger__what`, "Chai"), "Spending is added in the sheet.");
    await page.evaluate(`document.querySelector("${page.sheet} details.fold").open = true`);
    await page.addLine("category", "Food 3000");
    await page.waitFor(`${titled(`${page.sheet} .ledger__what`, "of ₹3,000")}`, "A category is budgeted in one line.");
    const { categoryBudgets } = await page.stored();
    assert.deepEqual(categoryBudgets.map((budget) => budget.amount), [3000]);
  });
});

describe("every part of the journey", () => {
  test("the index names each part and takes you to it; each card takes a line", async () => {
    const { page } = await journeyPage();
    assert.equal(await page.count(".chapters__item"), await page.count('[data-screen="trip"] section.chapter'), "one index entry per part");
    await page.click('[data-act="chapter"][data-chapter="company"]');
    await page.waitFor(`(() => { const top = document.querySelector("#chapter-company").getBoundingClientRect().top; return top >= 0 && top < innerHeight - 120 && scrollY > 200; })()`, "The index takes you to the part.");
    await page.addLine("journal", "Pasteis de nata warm from the oven.");
    await page.waitFor(titled("#chapter-journal .leaf__entry", "Pasteis de nata"), "A journal line is written on the journey.");
    await page.addLine("rhythm", "Ride tram 28");
    await page.waitFor(titled("#chapter-rhythm .moment__title", "Ride tram 28"), "A line on the rhythm card becomes an intention.");
    await page.addLine("company", "Rui - fado singer at the tasca");
    await page.waitFor(titled("#chapter-company .face", "Rui"), "Someone met shows as a face.");
    await page.addLine("things", "2 buffs");
    await page.until(async () => (await page.stored()).items.some((item) => item.name === "Buffs"), "A thing is added from the card.");
  });

  test("home shows the journey's parts as tiles, each opening the journey at that part", async () => {
    const { page } = await journeyPage();
    const parts = await page.count('[data-screen="trip"] section.chapter');
    await page.go("#/", "home");
    await page.waitFor(`document.querySelectorAll(".tile").length === ${parts}`, "A tile for every part.");
    await page.click('.tile__link[data-chapter="money"]');
    await page.waitFor(`Math.abs(document.querySelector("#chapter-money")?.getBoundingClientRect().top ?? 999) < 80`, "The tile opens the journey at that part.");
  });

  test("the fuller pages: a journal entry, an intention, a habit across the journey's days, someone met", async () => {
    const { page, trip } = await journeyPage("/journal");
    await page.addLine("entry", "The tram up to the castle was the best part of the day.");
    await page.waitFor(titled(".memory", "tram up to the castle"), "A journal entry is kept.");
    await page.go(`#/trip/${trip.id}/rhythm`, "trip-section");
    await page.addLine("goal", "See the sunset at the miradouro");
    await page.waitFor(titled(".moment__title", "miradouro"), "An intention is added in one line.");
    await page.addLine("habit", "Walk 5 km daily");
    await page.waitFor(`${titled(".habit-row", "Walk 5 km")} && ${titled(".habit-row small", "Daily")}`, "A habit reads its rhythm from the words.");
    const days = (Date.parse(trip.endDate) - Date.parse(trip.startDate)) / 86_400_000 + 1;
    assert.equal(await page.evaluate(`${find([".habit-row", "Walk 5 km"])}.querySelectorAll(".habit-day").length`), days, "a mark for each day of the journey");
    await page.go(`#/trip/${trip.id}/people`, "trip-section");
    await page.addLine("person", "Ana - guide at the castle");
    await page.waitFor(titled(".face-card", "guide at the castle"), "Someone met is added with how you met.");
    await page.go("#/people", "people");
    await page.waitFor(titled(".person-row", "Ana"), "They join your people.");
    await page.fits("People");
  });
});

describe("people in your plans", () => {
  test("who you're expecting is listed until met; ticking a plan meets them, unticking takes it back", async () => {
    const { page, trip } = await journeyPage();
    await page.waitFor(`Boolean(document.querySelector("#chapter-company .face__avatar.is-expected"))`, "Someone expected shows as a dashed face.");
    assert.ok(await page.count("#chapter-days .face-mark.is-expected") > 0, "the plan on the Days rail shows who's in it");
    const ravi = find(["#chapter-days .moment", "Meet Ravi"]);
    await page.evaluate(`${ravi}.querySelector('[data-act="complete"]').click() ?? true`);
    await page.waitFor(`[...document.querySelectorAll("#chapter-company .face")].some((face) => face.textContent.includes("Ravi") && !face.querySelector(".is-expected"))`, "Ticking the plan meets Ravi.");
    await page.evaluate(`${ravi}.querySelector('[data-act="complete"]').click() ?? true`);
    await page.waitFor(`[...document.querySelectorAll("#chapter-company .face")].some((face) => face.textContent.includes("Ravi") && face.querySelector(".is-expected"))`, "Unticking takes the meeting back.");
    await page.go(`#/trip/${trip.id}/people`, "trip-section");
    await page.waitFor(titled("#expected .face-card--expected", "Ravi"), "The People page lists who you're expecting.");
    await page.evaluate(`${find(["#expected .face-card--expected", "Ravi"])}.querySelector('[data-act="met"]').click() ?? true`);
    await page.waitFor(`!${titled("#expected .face-card--expected", "Ravi")} && ${titled(".face-grid", "Ravi")}`, "Once met, Ravi joins the people you met.");
  });

  test("a stay shows on each of its days; a plan without a time is all day", async () => {
    const { page } = await journeyPage();
    const clock = (title) => `${find(["#chapter-days .moment", title])}?.querySelector(".moment__clock")?.textContent.trim()`;
    await page.waitFor(`${clock("Staying with Meera")} === "1 of 2"`, "Today is the stay's first day of two.");
    await page.click(`.ribbon__day[data-date="${day(1)}"]`);
    await page.waitFor(`${clock("Picnic by the river")} === "all day" && ${clock("Staying with Meera")} === "2 of 2"`, "Tomorrow: the picnic all day, and the stay's last day.");
  });
});

describe("moments", () => {
  test("on the last day, what is still open; once paid, clear to leave", async () => {
    const page = await pages.open();
    const { data, trip } = await lastDay();
    await page.seed(data, `#/trip/${trip.id}`, "trip");
    const order = await page.evaluate(`[...document.querySelectorAll('[data-screen="trip"] section.chapter')].map((card) => card.id.replace("chapter-", "")).join(",")`);
    assert.equal(order.split(",")[0], "things", "on the last day, things lead");
    await page.waitFor(`document.querySelector(".leaving")?.textContent.includes("still to pay")`, "The last day lists money still to pay.");
    await page.evaluate(`${find([".moment", "Guesthouse"])}.querySelector('[data-act="complete"]').click() ?? true`);
    await page.waitFor(`!document.querySelector(".leaving")?.textContent.includes("still to pay") && !document.querySelector(".leaving--clear")`, "Paid; the charger still with you keeps it open.");
    await page.go(`#/trip/${trip.id}/things`, "trip-section");
    await page.click([".spread .token", "Charger"]);
    await page.until(async () => (await page.stored()).tripItems[0].state === "return-packed", "On the last day, a tap packs it for home.");
    await page.go(`#/trip/${trip.id}`, "trip");
    await page.waitFor(`Boolean(document.querySelector(".leaving--clear"))`, "With nothing open, it says it's clear to leave.");
  });

  test("away, the parts keep their fixed order and the bag opens this journey's things; another journey under way leads the shelf", async () => {
    const page = await pages.open();
    const { data, weekend } = await lastDay();
    await page.seed(data, `#/trip/${weekend.id}`, "trip");
    const parts = await page.evaluate(`[...document.querySelectorAll('[data-screen="trip"] section.chapter')].map((card) => card.id.replace("chapter-", ""))`);
    const index = await page.evaluate(`[...document.querySelectorAll('[data-screen="trip"] [data-act="chapter"]')].map((link) => link.dataset.chapter)`);
    assert.deepEqual(parts, index, "the cards follow the index's order");
    assert.equal(await page.evaluate(`document.querySelector("[data-bag]").getAttribute("href")`), `#/trip/${weekend.id}/things`);
    await page.go("#/", "home");
    await page.waitFor(`document.querySelector(".postcard")?.textContent.includes("Day ")`, "A journey under way at the same time leads the shelf, with its day.");
    const tiles = await page.evaluate(`[...document.querySelectorAll('[data-screen="home"] .tiles .tile__link')].map((link) => link.dataset.chapter)`);
    assert.deepEqual(tiles, index, "home's tiles keep the same order");
    await page.go("#/settings", "settings");
    assert.equal(await page.evaluate(`document.querySelector("[data-bag]").getAttribute("href")`), "#/things", "with no journey in view, the bag opens your things");
  });
});

describe("journeys", () => {
  test("a journey can be renamed and moved; deleting it asks first and takes only what it owns", async () => {
    const { page, trip } = await journeyPage();
    await page.click('[data-act="edit-trip"]');
    await page.waitFor(`Boolean(document.querySelector("${page.sheet} [data-trip-form]"))`, "The journey opens for editing.");
    await page.fits("The journey editor");
    await page.submitForm(`${page.sheet} [data-trip-form]`, { name: "Hampi & Badami", startDate: day(-2), endDate: day(5) });
    await page.waitFor(`document.querySelector(".hero__title")?.textContent === "Hampi & Badami"`, "The new name shows.");
    const [edited] = (await page.stored()).trips;
    assert.deepEqual([edited.name, edited.endDate], ["Hampi & Badami", day(5)]);
    const before = await page.stored();
    await page.click('[data-act="edit-trip"]');
    await page.waitFor(`Boolean(document.querySelector('${page.sheet} [data-act="delete"]'))`, "The editor offers to delete it.");
    await page.click(`${page.sheet} [data-act="delete"]`);
    await page.waitFor(`document.querySelector("${page.sheet}")?.textContent.includes("Delete this journey?")`, "Deleting asks first.");
    await page.click(`${page.sheet} [data-act="yes"]`);
    await page.waitFor(`location.hash === "#/"`, "Deleting it goes home.");
    const after = await page.stored();
    for (const [store, records] of Object.entries(after)) assert.ok(!records.some((record) => record.tripId === trip.id || record.id === trip.id), `${store} keeps nothing of it`);
    assert.deepEqual([after.items, after.people], [before.items, before.people], "your things and people stay");
  });

  test("a new journey can start as a copy of an earlier one", async () => {
    const page = await pages.open();
    const { data, trip: earlier } = await lastDay();
    await page.seed(data);
    await page.click('[data-act="new-trip"]');
    await page.sheetOpen("The journey sheet opens.");
    await page.submitForm("[data-trip-form]", { name: "Goa", startDate: day(10), endDate: day(14) });
    await page.waitFor(`document.title === "Goa · Ayana"`, "The new journey opens.");
    await page.click(["[data-act=\"copy\"]", earlier.name]);
    await page.until(async () => {
      const { trips, tripItems } = await page.stored();
      const goa = trips.find((trip) => trip.name === "Goa");
      return tripItems.filter((entry) => entry.tripId === goa.id).length > 0;
    }, "Its things are copied.");
    const { trips, tripItems } = await page.stored();
    const goa = trips.find((trip) => trip.name === "Goa");
    const copied = tripItems.filter((entry) => entry.tripId === goa.id);
    assert.deepEqual(copied.map((entry) => entry.itemId).sort(), tripItems.filter((entry) => entry.tripId === earlier.id && !entry.acquiredDuringTrip).map((entry) => entry.itemId).sort(), "the same things");
    assert.ok(copied.every((entry) => entry.state === "need"), "each still to pack");
  });

  test("all journeys are listed, each opening its journey", async () => {
    const page = await pages.open();
    const { data, trip } = await lastDay();
    await page.seed(data, "#/journeys", "journeys");
    assert.equal(await page.count(".postcard"), data.records.filter((record) => !record.deleted && record.kind === "journey").length, "one card per journey");
    await page.fits("All journeys");
    await page.click(`.postcard[href="#/trip/${trip.id}"]`);
    await page.waitFor(`location.hash === "#/trip/${trip.id}" && Boolean(document.querySelector('[data-screen="trip"]'))`, "A card opens its journey.");
  });
});

describe("the inbox and the guide", () => {
  test("with no journey in view a note waits in the inbox, and moves where it belongs", async () => {
    const page = await pages.open();
    await page.go("#/inbox", "inbox");
    await page.say("The old tram line closes early on Sundays, worth knowing next time");
    await page.waitFor(`document.querySelectorAll(".inbox__row").length === 1`, "The note waits in the inbox.");
    await page.click('[data-act="sort"]');
    await page.waitFor(`Boolean(document.querySelector("${page.sheet} textarea[name=content]"))`, "It can be tidied while moving it.");
    await page.fits("The move sheet");
    await page.click(`${page.sheet} [data-act="dest"][data-value="document"]`);
    await page.waitFor(`Boolean(document.querySelector('${page.sheet} input[name="reference"]'))`, "Moving to documents asks for its number.");
    await page.submitForm(`${page.sheet} form`, { content: "Travel insurance", reference: "POL-7781" });
    await page.waitFor(`document.querySelectorAll(".inbox__row").length === 0`, "It leaves the inbox.");
    const { documents, inboxItems } = await page.stored();
    assert.deepEqual([inboxItems.length, documents[0]?.title, documents[0]?.referenceNumber], [0, "Travel insurance", "POL-7781"]);
    await page.go("#/documents", "documents");
    await page.waitFor(titled(".person-row", "POL-7781"), "It is listed with your documents.");
  });

  test("an example in the guide goes straight into the + bar", async () => {
    const page = await pages.open();
    await page.go("#/guide", "guide");
    const example = await page.evaluate(`document.querySelector('.guide__part [data-act="try"]').textContent.trim()`);
    await page.click('.guide__part [data-act="try"]');
    await page.waitFor(`document.querySelector("[data-capture-input]").value.length > 0 && ${JSON.stringify(example)}.includes(document.querySelector("[data-capture-input]").value)`, "The example is in the + bar.");
    await page.fits("The guide");
  });
});

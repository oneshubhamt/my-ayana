/**
 * The shared ground for the unit and integration tests: the app's own modules, the app's
 * own wiring over an in-memory IndexedDB, and small builders for read-model inputs.
 */
import { installIndexedDb } from "./indexeddb.mjs";

export const runtime = await import(new URL("../../.build/qa-runtime.mjs", import.meta.url));
export const { Application, Data, FirstReader } = runtime;

/**
 * A fresh app: the real services and data layer, exactly as the browser wires them, over
 * an empty in-memory IndexedDB. `idb` injects failures and peeks at what was stored.
 */
export function freshApp() {
  const idb = installIndexedDb();
  const services = runtime.composeServices();
  return { ...services, idb };
}

/**
 * Current service collections for behavioral comparisons. Library collections are graph views.
 * storedData separately reads every physical store through IndexedDB, including graph history and
 * installation metadata, so rollback checks cannot hide a missing store behind an app projection.
 */
export async function everything(app) {
  return Object.fromEntries(await Promise.all(Data.USER_COLLECTIONS.map(async (store) => [store, (await app.database.getAll(store)).sort((a, b) => String(a.id ?? a.tripId).localeCompare(String(b.id ?? b.tripId)))])));
}

export async function storedData(app) {
  const database = await app.database.open();
  const transaction = database.transaction([...Data.USER_STORES, ...Data.GRAPH_STORE_NAMES], "readonly");
  const read = (store) => new Promise((resolve, reject) => {
    const request = transaction.objectStore(store).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const sorted = (records) => records.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  const entries = await Promise.all([...Data.USER_STORES, ...Data.GRAPH_STORE_NAMES].map(async (store) => [store, sorted(await read(store))]));
  return Object.fromEntries(entries);
}

/** A journey's belongings, as the journey screen reads them. */
export async function packingOf(app, tripId) {
  return (await app.journeys.journey(tripId)).packing;
}

/** Adds a line through the + bar, as typing it and pressing return does. */
export async function say(app, tripId, text, now) {
  const intent = await app.capture.understand(text, tripId, undefined, now);
  if (!intent) throw new Error(`The + bar understood nothing in "${text}".`);
  return app.capture.save(intent, tripId, text, now);
}

/**
 * A lived-in journey, touching every kind of record and every optional field the app
 * writes, through the same services the screens use.
 */
export async function livedInJourney(app) {
  const trip = await app.trips.create({ name: "Hampi", kind: "short", startDate: "2026-09-28", endDate: "2026-10-03", timeZone: "Asia/Kolkata" });
  const now = Temporal.Instant.from("2026-09-29T04:30:00Z");
  await app.library.addStarterItems();
  await app.library.create({ name: "Contact lenses", category: "Toiletries", essential: true, defaultQuantity: 2 });
  await app.packing.addEssentials(trip.id);
  for (const line of [
    "Clothes: 3 t-shirts, socks x5, rain jacket?, sunscreen (spf 50)",
    "Toiletries: buy razor, paste",
    "₹450 taxi",
    "dinner with Meera at Mango Tree 8pm tomorrow",
    "staying with Meera from sat to mon",
    "call the homestay tomorrow 6pm",
    "get cash before we leave",
    "met Lakshmi at the homestay",
    "hoping to see the sunrise at Matanga",
    "stretch daily",
  ]) await say(app, trip.id, line, now);
  const things = (await packingOf(app, trip.id)).entries;
  const socks = things.find((entry) => entry.item.name === "Socks");
  await app.packing.setState(socks.tripItem.id, "with-me");
  await app.packing.updateTripItem(socks.tripItem.id, { quantity: 5, state: "with-me", acquiredDuringTrip: false, location: "Hotel drawer", bag: "Cabin", notes: "the wool ones" });
  await app.money.saveSettings(trip.id, { currency: "INR", budgetAmount: 20000 });
  await app.money.saveCategoryBudget(trip.id, { categoryName: "Stay", amount: 8000 });
  const payable = await app.money.createPayable(trip.id, { title: "Homestay balance", amount: 3200, categoryName: "Stay", dueDate: "2026-10-02", notes: "UPI" });
  await app.money.setPayablePaid(payable.id, true);
  await app.money.createPayable(trip.id, { title: "Guide", amount: 800 });
  await app.remember.createJournalEntry(trip.id, { type: "note", content: "The boulders glow at dusk." });
  await app.remember.createPlaceVisit(trip.id, { name: "Vittala temple", context: "at sunset" });
  await app.documents.create({ title: "Passport", kind: "passport", reusable: true, referenceNumber: "Z123" });
  await app.corrections.record({ text: "museum 2 tomorrow", kind: "expense", guessed: "event" });
  await app.whereabouts.note(trip.id, { latitude: 15.335, longitude: 76.46, accuracy: 40, at: now, timeZone: "Asia/Calcutta" });
  await app.whereabouts.chooseLandscape(trip.id, "boulder hills");
  const dinner = (await app.itinerary.catalog(trip.id)).entries.find((entry) => entry.event.title === "Dinner with Meera");
  await app.itinerary.setCompleted(dinner.event.id, true);
  const [goal] = (await app.goalsHabits.catalog(trip.id)).goals;
  await app.goalsHabits.setGoalCompleted(goal.id, true);
  const [habit] = (await app.goalsHabits.catalog(trip.id)).habits;
  await app.travel.setHabitSatisfied(habit.id, trip.id, "2026-09-29", true);
  await app.inbox.capture("Ask Meera about the bus");
  await app.settings.setDefaultCurrency("INR");
  return { trip, now };
}

// Builders for the read models, which take plain records.
export const at = "2026-09-01T00:00:00.000Z";
export const trip = (overrides = {}) => ({
  id: "trip-1", name: "Lisbon", kind: "short", startDate: "2026-10-10", endDate: "2026-10-14",
  timeZone: "Europe/Lisbon", createdAt: at, updatedAt: at, ...overrides,
});
export const snapshot = (overrides = {}) => ({
  tripId: "trip-1", preparationTasks: [], tasks: [], items: [], tripItems: [], itineraryEvents: [],
  goals: [], habits: [], habitCheckIns: [], journalEntries: [], encounters: [], people: [],
  placeVisits: [], places: [], documents: [], moneySettings: undefined, expenseCategories: [],
  categoryBudgets: [], expenses: [], payables: [], defaultCurrency: "EUR", ...overrides,
});
export const item = (id, extra = {}) => ({ id, name: id, category: "Clothing", createdAt: at, updatedAt: at, ...extra });
export const tripItem = (itemId, state, extra = {}) => ({
  id: `ti-${itemId}`, tripId: "trip-1", itemId, state, quantity: 1, acquiredDuringTrip: false, createdAt: at, updatedAt: at, ...extra,
});
/** Items and trip items from `{ name: state }`. */
export const belongings = (states) => ({
  items: Object.keys(states).map((name) => item(name)),
  tripItems: Object.entries(states).map(([name, state]) => tripItem(name, state)),
});
export const plan = (id, startsAt, extra = {}) => ({
  id, tripId: "trip-1", title: id, startsAt, personIds: [], documentIds: [], expenseIds: [], completed: false, createdAt: at, updatedAt: at, ...extra,
});
export const task = (id, extra = {}) => ({ id, tripId: "trip-1", title: id, completed: false, createdAt: at, updatedAt: at, ...extra });
export const noon = (date) => Temporal.Instant.from(`${date}T12:00:00Z`);

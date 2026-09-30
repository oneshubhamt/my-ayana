import assert from "node:assert/strict";

const { Application } = await import(new URL("../.build/qa-runtime.mjs", import.meta.url));

let checks = 0;
const check = (condition, message) => {
  assert.ok(condition, message);
  checks += 1;
};

class MemoryRepo {
  constructor(keyOf = (record) => record.id) {
    this.keyOf = keyOf;
    this.records = new Map();
  }
  async get(id) { return this.records.get(id); }
  async list() { return [...this.records.values()]; }
  async listForTrip(tripId) { return (await this.list()).filter((record) => record.tripId === tripId); }
  async listForCategory(categoryId) { return (await this.list()).filter((record) => record.categoryId === categoryId); }
  async listForHabit(habitId) { return (await this.list()).filter((record) => record.habitId === habitId); }
  async save(record) { this.records.set(this.keyOf(record), record); }
  async delete(id) { this.records.delete(id); }
}

const tripRepo = new MemoryRepo();
const tripAggregateRepo = { delete: (id) => tripRepo.delete(id) };
const trips = new Application.TripService(tripRepo, tripAggregateRepo);

const short = await trips.create({
  name: "CRUD Short",
  kind: "short",
  startDate: "2026-09-29",
  endDate: "2026-10-02",
  timeZone: "Asia/Kolkata",
});
check((await trips.get(short.id))?.name === "CRUD Short", "Trip create/read succeeds.");
const updatedTrip = await trips.update(short.id, { ...short, name: "CRUD Short Updated" });
check(updatedTrip.name === "CRUD Short Updated", "Trip update succeeds.");

const preparationRepo = new MemoryRepo();
const preparation = new Application.PreparationService(preparationRepo);
const prep = await preparation.create(short.id, { title: "Passport" });
check((await preparation.get(prep.id))?.title === "Passport", "Preparation create/read succeeds.");
check((await preparation.update(prep.id, { title: "Passport check" })).title === "Passport check", "Preparation update succeeds.");
check((await preparation.setCompleted(prep.id, true)).completed === true, "Preparation completion update succeeds.");
await preparation.delete(prep.id);
check((await preparation.get(prep.id)) === undefined, "Preparation delete succeeds.");

const taskRepo = new MemoryRepo();
const tasks = new Application.TaskService(taskRepo, tripRepo);
const task = await tasks.create(short.id, { title: "Call hotel", priority: "important" });
check((await tasks.get(task.id))?.priority === "important", "Task create/read succeeds.");
check((await tasks.update(task.id, { title: "Call hotel desk", priority: "normal" })).title === "Call hotel desk", "Task update succeeds.");
check((await tasks.setCompleted(task.id, true)).completed === true, "Task completion update succeeds.");
await tasks.delete(task.id);
check((await tasks.get(task.id)) === undefined, "Task delete succeeds.");

const itemRepo = new MemoryRepo();
const tripItemRepo = new MemoryRepo();
const packing = new Application.PackingService(itemRepo, tripItemRepo);
const packed = await packing.add(short.id, { name: "Charger", category: "Electronics", quantity: 1, acquiredDuringTrip: false });
check((await packing.getItem(packed.item.id))?.name === "Charger", "Packing creates/reads the permanent Item.");
check((await packing.getTripItem(packed.tripItem.id))?.state === "need", "Packing creates the TripItem.");
const packedEdited = await packing.updateTripItem(packed.tripItem.id, { quantity: 2, state: "need", acquiredDuringTrip: false, bag: "Cabin" });
check(packedEdited.quantity === 2 && packedEdited.bag === "Cabin", "Packing TripItem update succeeds.");
let lifecycle = packedEdited;
for (const expected of ["ready", "packed", "with-me", "return-packed", "home"]) {
  lifecycle = await packing.advance(lifecycle.id);
  check(lifecycle.state === expected, `Packing advances to ${expected}.`);
}
await packing.removeFromTrip(packed.tripItem.id);
check((await packing.getTripItem(packed.tripItem.id)) === undefined, "Packing TripItem removal succeeds.");

const goalRepo = new MemoryRepo();
const habitRepo = new MemoryRepo();
const habitCheckIns = new MemoryRepo();
habitRepo.deleteWithCheckIns = async (id) => {
  await habitRepo.delete(id);
  for (const checkIn of await habitCheckIns.listForHabit(id)) await habitCheckIns.delete(checkIn.id);
};
const goalsHabits = new Application.GoalsHabitsService(goalRepo, habitRepo, habitCheckIns);
const goal = await goalsHabits.createGoal(short.id, { title: "Visit museum" });
check((await goalsHabits.goal(goal.id))?.title === "Visit museum", "Goal create/read succeeds.");
check((await goalsHabits.updateGoal(goal.id, { title: "Visit city museum" })).title === "Visit city museum", "Goal update succeeds.");
check((await goalsHabits.setGoalCompleted(goal.id, true)).completed === true, "Goal completion update succeeds.");
await goalsHabits.deleteGoal(goal.id);
check((await goalsHabits.goal(goal.id)) === undefined, "Goal delete succeeds.");
const habit = await goalsHabits.createHabit(short.id, { title: "Meditate", cadence: "daily" });
check((await goalsHabits.habit(habit.id))?.cadence === "daily", "Habit create/read succeeds.");
check((await goalsHabits.updateHabit(habit.id, { title: "Morning meditation", cadence: "weekly" })).cadence === "weekly", "Habit update succeeds.");
await goalsHabits.deleteHabit(habit.id);
check((await goalsHabits.habit(habit.id)) === undefined, "Habit delete succeeds.");

const documentRepo = new MemoryRepo();
const itineraryRepo = new MemoryRepo();
const documents = {
  async resolveForItinerary() { return []; },
};
const snapshotLoader = {
  async load(tripId) {
    return {
      tripId,
      people: [],
      expenses: [],
    };
  },
};
const itinerary = new Application.ItineraryService(itineraryRepo, documents, snapshotLoader, tripRepo);
const event = await itinerary.create(short.id, {
  title: "Train",
  startsAtLocal: "2026-09-30T08:20",
  location: "Station",
});
check((await itinerary.get(event.id))?.title === "Train", "Itinerary create/read succeeds.");
const eventUpdated = await itinerary.update(event.id, {
  title: "Morning train",
  startsAtLocal: "2026-09-30T08:25",
  location: "Central station",
});
check(eventUpdated.title === "Morning train", "Itinerary update succeeds.");
check((await itinerary.setCompleted(event.id, true)).completed === true, "Itinerary completion update succeeds.");
await itinerary.delete(event.id);
check((await itinerary.get(event.id)) === undefined, "Itinerary delete succeeds.");

const journalRepo = new MemoryRepo();
const personRepo = new MemoryRepo();
const encounterRepo = new MemoryRepo();
encounterRepo.saveWithNewPerson = async (person, encounter) => {
  await personRepo.save(person);
  await encounterRepo.save(encounter);
};
const placeRepo = new MemoryRepo();
const placeVisitRepo = new MemoryRepo();
placeVisitRepo.saveWithLifecycle = async (visit, newPlace) => {
  if (newPlace) await placeRepo.save(newPlace);
  await placeVisitRepo.save(visit);
};
placeVisitRepo.deleteWithLifecycle = (visit) => placeVisitRepo.delete(visit.id);
const remember = new Application.RememberService(
  journalRepo,
  personRepo,
  encounterRepo,
  placeRepo,
  placeVisitRepo,
  tripRepo,
);
const note = await remember.createJournalEntry(short.id, { type: "note", content: "Arrival note" });
check((await remember.journalEntry(note.id))?.content === "Arrival note", "Journal create/read succeeds.");
check((await remember.updateJournalEntry(note.id, { type: "note", content: "Arrival note updated" })).content.endsWith("updated"), "Journal update succeeds.");
await remember.deleteJournalEntry(note.id);
check((await remember.journalEntry(note.id)) === undefined, "Journal delete succeeds.");
const encounter = await remember.createEncounter(short.id, { name: "Amit", context: "Conference" });
check((await remember.personForEncounter(encounter.id))?.name === "Amit", "Encounter creates and resolves a reusable Person.");
const encounterUpdated = await remember.updateEncounter(encounter.id, { personId: encounter.personId, context: "Dinner" });
check(encounterUpdated.context === "Dinner", "Encounter update succeeds.");
await remember.deleteEncounter(encounter.id);
check((await remember.encounterEntry(encounter.id)) === undefined, "Encounter delete succeeds.");
const visit = await remember.createPlaceVisit(short.id, { name: "Old Fort", context: "Walk" });
check((await remember.placeForVisit(visit.id))?.name === "Old Fort", "PlaceVisit creates and resolves a reusable Place.");
const visitUpdated = await remember.updatePlaceVisit(visit.id, { placeId: visit.placeId, context: "Evening walk" });
check(visitUpdated.context === "Evening walk", "PlaceVisit update succeeds.");
await remember.deletePlaceVisit(visit.id);
check((await remember.placeVisit(visit.id)) === undefined, "PlaceVisit delete succeeds.");

const appSettingsRepo = {
  value: "INR",
  async getDefaultCurrency() { return this.value; },
  async setDefaultCurrency(value) { this.value = value; return value; },
};
const categoryRepo = new MemoryRepo();
const categoryBudgetRepo = new MemoryRepo();
const expenseRepo = new MemoryRepo();
const payableRepo = new MemoryRepo();
const settingsRepo = new MemoryRepo((record) => record.tripId);
settingsRepo.saveCategoryBudget = async (settings, category, budget) => {
  if (settings) await settingsRepo.save(settings);
  if (category) await categoryRepo.save(category);
  await categoryBudgetRepo.save(budget);
};
settingsRepo.saveExpense = async (settings, category, expense) => {
  if (settings) await settingsRepo.save(settings);
  if (category) await categoryRepo.save(category);
  await expenseRepo.save(expense);
};
settingsRepo.savePayable = async (settings, category, payable) => {
  if (settings) await settingsRepo.save(settings);
  if (category) await categoryRepo.save(category);
  await payableRepo.save(payable);
};
settingsRepo.savePaidExpense = async (settings, payable, expense) => {
  await settingsRepo.save(settings);
  await payableRepo.save(payable);
  await expenseRepo.save(expense);
};
expenseRepo.deleteWithReferenceUpdates = async (id) => expenseRepo.delete(id);
payableRepo.savePaidWithExpense = async (payable, expense) => {
  await payableRepo.save(payable);
  await expenseRepo.save(expense);
};
const money = new Application.MoneyService(
  settingsRepo,
  categoryRepo,
  categoryBudgetRepo,
  expenseRepo,
  payableRepo,
  appSettingsRepo,
  itineraryRepo,
  tripRepo,
);
check((await money.saveSettings(short.id, { currency: "INR", budgetAmount: 10000 })).budgetAmount === 10000, "Money settings create/update succeeds.");
const budget = await money.saveCategoryBudget(short.id, { categoryName: "Food", amount: 2000 });
check(budget.amount === 2000, "Category budget create succeeds.");
const expense = await money.createExpense(short.id, { amount: 250, categoryName: "Food", note: "Lunch" });
check((await money.expense(expense.id))?.amount === 250, "Expense create/read succeeds.");
const expenseUpdated = await money.updateExpense(expense.id, { amount: 300, categoryName: "Food", note: "Lunch updated" });
check(expenseUpdated.amount === 300, "Expense update succeeds.");
const category = await money.categoryForExpense(expense.id);
check(Boolean(category), "Expense category relationship resolves.");
check((await money.renameCategory(category.id, "Meals")).name === "Meals", "Expense category update succeeds.");
await money.deleteExpense(expense.id);
check((await money.expense(expense.id)) === undefined, "Expense delete succeeds.");
await money.deleteCategoryBudget(budget.id);
const payable = await money.createPayable(short.id, { title: "Hotel balance", amount: 500 });
check(payable.paid === false, "Payable create succeeds.");
const payableEdited = await money.updatePayable(payable.id, { title: "Homestay balance", amount: 3200, dueDate: "2026-10-02", categoryName: "Stay", notes: "UPI to Lakshmi" });
check(payableEdited.title === "Homestay balance" && payableEdited.amount === 3200 && payableEdited.dueDate === "2026-10-02" && payableEdited.notes === "UPI to Lakshmi", "Payable edit keeps what, how much, when and notes.");
check((await categoryRepo.get(payableEdited.categoryId))?.name === "Stay", "Payable edit can file it under a category.");
const payableCleared = await money.updatePayable(payable.id, { title: "Homestay balance" });
check(payableCleared.amount === undefined && payableCleared.dueDate === undefined && payableCleared.categoryId === undefined, "Emptied payable details are removed.");
await money.updatePayable(payable.id, { title: "Homestay balance", amount: 500 });
check((await money.setPayablePaid(payable.id, true, true)).paid === true, "Payable paid transition succeeds.");
await money.deletePayable(payable.id);
check((await payableRepo.get(payable.id)) === undefined, "Payable delete succeeds.");

const itemLibrary = new Application.ItemLibraryService(itemRepo, tripItemRepo);
const libraryItem = await itemLibrary.create({ name: "Umbrella", category: "Miscellaneous" });
check(libraryItem.name === "Umbrella", "Item Library create succeeds.");
check((await itemLibrary.update(libraryItem.id, { name: "Travel umbrella", category: "Miscellaneous" })).name === "Travel umbrella", "Item Library update succeeds.");
await itemLibrary.delete(libraryItem.id);
check((await itemRepo.get(libraryItem.id)) === undefined, "Item Library delete succeeds.");

const people = new Application.PeopleService(personRepo, encounterRepo, itineraryRepo);
const person = await people.create({ name: "Rahul", email: "rahul@example.com" });
check(person.name === "Rahul", "People create succeeds.");
check((await people.update(person.id, { name: "Rahul M", email: "rahul@example.com" })).name === "Rahul M", "People update succeeds.");
await people.delete(person.id);
check((await personRepo.get(person.id)) === undefined, "People delete succeeds.");

const tripDocumentRepo = new MemoryRepo();
const documentService = new Application.DocumentService(tripDocumentRepo, itineraryRepo, tripRepo);
const document = await documentService.create({ title: "Passport copy", kind: "passport", reusable: true });
check((await documentService.get(document.id))?.title === "Passport copy", "Document create/read succeeds.");
check((await documentService.update(document.id, { title: "Passport record", kind: "passport", reusable: true })).title === "Passport record", "Document update succeeds.");
await documentService.delete(document.id);
check((await documentService.get(document.id)) === undefined, "Document delete succeeds.");

const settings = new Application.SettingsService(appSettingsRepo);
check((await settings.setDefaultCurrency("USD")) === "USD", "Settings update succeeds.");
check((await settings.getDefaultCurrency()) === "USD", "Settings read succeeds.");

const inboxRepo = new MemoryRepo();
const destinationStub = {
  has: () => false,
  label: (destination) => destination,
  move: async () => {},
  requiresTrip: () => false,
};
const inbox = new Application.InboxService(inboxRepo, trips, destinationStub);
const capture = await inbox.capture("Restaurant recommendation");
check((await inbox.get(capture.id))?.content === "Restaurant recommendation", "Inbox create/read succeeds.");
check((await inbox.update(capture.id, "Updated recommendation")).content === "Updated recommendation", "Inbox update succeeds.");
await inbox.delete(capture.id);
check((await inbox.get(capture.id)) === undefined, "Inbox delete succeeds.");

// Intentions remember when they were reached, and forget it when opened again.
const intention = await goalsHabits.createGoal(short.id, { title: "See the sunrise" });
const reached = await goalsHabits.setGoalCompleted(intention.id, true);
check(reached.completed && typeof reached.completedAt === "string", "Reaching an intention records when.");
const reopened = await goalsHabits.setGoalCompleted(intention.id, false);
check(!reopened.completed && !("completedAt" in reopened), "Opening it again clears when it was reached.");

// People by name: someone known is found again (whatever the case); anyone new is added once.
const known = await people.create({ name: "Meera" });
const ids = await people.idsFor(["meera", "Ravi", "RAVI"]);
check(ids.length === 2 && ids[0] === known.id, "Names find known people and add new ones once.");
check((await personRepo.list()).filter((entry) => entry.name.toLowerCase() === "ravi").length === 1, "A new name is one person, not two.");

// Ticking a plan with people in it records meeting them, once, with the plan's place.
const meetingLoader = { async load(tripId) { return { tripId, people: await personRepo.list(), expenses: [] }; } };
const planned = new Application.ItineraryService(itineraryRepo, documents, meetingLoader, tripRepo, remember);
const meetPlan = await planned.create(short.id, { title: "Dinner with Meera and Ravi", startsAtLocal: "2026-10-01T20:00", location: "Mango Tree", personIds: ids });
await planned.setCompleted(meetPlan.id, true);
const met = await encounterRepo.listForTrip(short.id);
check(met.length === 2 && met.every((entry) => entry.place === "Mango Tree" && entry.context === "Dinner with Meera and Ravi"), "Ticking a plan meets everyone in it, at its place.");
await planned.setCompleted(meetPlan.id, false);
await planned.setCompleted(meetPlan.id, true);
check((await encounterRepo.listForTrip(short.id)).length === 2, "Ticking again doesn't meet anyone twice.");

// Unticking takes back the meetings the tick recorded, unless you've written into one since.
await planned.setCompleted(meetPlan.id, false);
check((await encounterRepo.listForTrip(short.id)).length === 0, "Unticking a plan takes back the meetings its tick recorded.");
await planned.setCompleted(meetPlan.id, true);
const [kept] = await encounterRepo.listForTrip(short.id);
await remember.updateEncounter(kept.id, { personId: kept.personId, context: kept.context, place: kept.place, notes: "Brought mangoes" });
await planned.setCompleted(meetPlan.id, false);
const left = await encounterRepo.listForTrip(short.id);
check(left.length === 1 && left[0].notes === "Brought mangoes", "A meeting you wrote into stays when the plan is unticked.");

// Plans for the whole day, and plans over several days.
const allDay = await planned.create(short.id, { title: "Temple day", startsAtLocal: "2026-10-01T15:30", allDay: true, reminderMinutesBefore: 60 });
check(allDay.allDay === true && allDay.startsAt === "2026-09-30T18:30:00.000Z" && allDay.reminderMinutesBefore === undefined, "A plan for the whole day sits at local midnight, with no reminder.");
const timed = await planned.update(allDay.id, { title: "Temple day", startsAtLocal: "2026-10-01T15:30", allDay: false });
check(!("allDay" in timed) && timed.startsAt === "2026-10-01T10:00:00.000Z", "Turning all-day off gives it back its time.");
const stay = await planned.create(short.id, { title: "Staying with Meera", startsAtLocal: "2026-09-30T00:00", allDay: true, endDate: "2026-10-02" });
check(stay.endDate === "2026-10-02", "A plan can span several days.");
check((await planned.create(short.id, { title: "One day", startsAtLocal: "2026-09-30T10:00", endDate: "2026-09-30" })).endDate === undefined, "A last day equal to the first is just one day.");
await assert.rejects(() => planned.create(short.id, { title: "Backwards", startsAtLocal: "2026-10-02T10:00", endDate: "2026-10-01" }), /can't come before/);
checks += 1;

// On the timeline, a stay sits on each of its days; what's next prefers a timed plan that day.
const trip = { id: "t", name: "T", kind: "short", startDate: "2026-09-29", endDate: "2026-10-04", timeZone: "Asia/Kolkata" };
const timeline = Application.selectTimeline({
  itineraryEvents: [
    { id: "s", tripId: "t", title: "Staying with Meera", startsAt: "2026-09-29T18:30:00.000Z", allDay: true, endDate: "2026-10-02", personIds: [], documentIds: [], expenseIds: [], completed: false },
  ],
  tasks: [], preparationTasks: [], payables: [],
}, trip, new Date("2026-09-30T06:30:00.000Z"), "away");
const spans = timeline.filter((group) => group.key === "day").map((group) => `${group.date}:${group.entries[0].span?.day}/${group.entries[0].span?.of}:${group.entries[0].allDay}`);
check(spans.join(",") === "2026-09-30:1/3:true,2026-10-01:2/3:true,2026-10-02:3/3:true", `A stay sits on each of its days (${spans.join(",")}).`);

// Who you're expecting: people in open plans, not met on this journey, each once at their soonest plan.
const expected = Application.selectExpected({
  itineraryEvents: [
    { id: "e2", tripId: "t", title: "Coffee with Ana", startsAt: "2026-10-02T04:30:00.000Z", personIds: ["ana", "joe"], completed: false },
    { id: "e1", tripId: "t", title: "Meet Ana", startsAt: "2026-10-01T18:30:00.000Z", allDay: true, personIds: ["ana"], completed: false },
    { id: "e3", tripId: "t", title: "Old plan", startsAt: "2026-09-30T04:30:00.000Z", personIds: ["kim"], completed: true },
  ],
  people: [{ id: "ana", name: "Ana" }, { id: "joe", name: "Joe" }, { id: "kim", name: "Kim" }, { id: "lee", name: "Lee" }],
  encounters: [{ personId: "joe" }],
}, { timeZone: "Asia/Kolkata" }, "2026-10-02");
check(expected.map((person) => `${person.id}:${person.planId}`).join(",") === "ana:e1", "Expected: soonest open plan, not yet met, each person once.");
check(expected[0].allDay === true && expected[0].isToday === true, "A plan for the whole day, expected today.");

await trips.delete(short.id);
check((await trips.get(short.id)) === undefined, "Trip delete succeeds.");

console.log(`PASS: ${checks} application service checks`);

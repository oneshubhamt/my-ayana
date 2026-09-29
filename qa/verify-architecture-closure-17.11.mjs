import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';

const root = new URL('../', import.meta.url);
const code = fs.readFileSync(new URL('app.js', root), 'utf8');
const applicationSource = [
  'src/application/foundation.ts',
  'src/application/snapshots.ts',
  'src/application/services.ts',
  'src/application/router.ts'
].map((path) => fs.readFileSync(new URL(path, root), 'utf8')).join('\n');
const presentationSource = [
  'src/presentation/navigation.ts',
  'src/presentation/primitives.ts',
  'src/presentation/format.ts',
  'src/presentation/emphasis.ts',
  'src/presentation/today.ts',
  'src/presentation/inbox.ts',
  'src/presentation/money.ts',
  'src/presentation/more.ts',
  'src/presentation/preparation.ts',
  'src/presentation/tasks.ts',
  'src/presentation/packing.ts',
  'src/presentation/itinerary.ts',
  'src/presentation/goals-habits.ts',
  'src/presentation/plan.ts',
  'src/presentation/travel.ts',
  'src/presentation/return.ts',
  'src/presentation/remember.ts',
  'src/presentation/trips.ts',
  'src/presentation/shell.ts'
].map((path) => fs.readFileSync(new URL(path, root), 'utf8')).join('\n');
const legacySource = fs.readFileSync(new URL('src/legacy/app.ts', root), 'utf8');
const source = `${applicationSource}\n${presentationSource}\n${legacySource}`;

class FakeElement {
  constructor() {
    this.dataset = {};
    this.isConnected = true;
    this.replacedWith = null;
    this.childrenBySelector = new Map();
    this.classList = { add(){}, remove(){}, toggle(){} };
  }
  querySelector(selector) { return this.childrenBySelector.get(selector) ?? null; }
  querySelectorAll() { return []; }
  replaceWith(next) { this.replacedWith = next; }
  setAttribute() {}
  removeAttribute() {}
}
class FakeHTMLElement extends FakeElement {}
class FakeInput extends FakeHTMLElement {}
class FakeTextArea extends FakeHTMLElement {}
class FakeSelect extends FakeHTMLElement {}
class FakeForm extends FakeHTMLElement {}
class FakeDialog extends FakeHTMLElement { close(){} }

const documentElement = { dataset: {}, style: {} };
const localStorage = { getItem(){ return null; }, setItem(){} };
const document = {
  documentElement,
  querySelector(){ return null; },
  createElement(){
    const wrapper = new FakeHTMLElement();
    Object.defineProperty(wrapper, 'innerHTML', {
      set(value) {
        const next = new FakeHTMLElement();
        next.html = String(value);
        wrapper.firstElementChild = next;
      }
    });
    return wrapper;
  }
};
const windowStub = {
  addEventListener(){}, dispatchEvent(){}, matchMedia(){ return { matches:false, addEventListener(){} }; },
  location:{ hash:'#/trips', replace(){} }, scrollX:0, scrollY:0, setTimeout,
  scrollTo(){}
};
const context = {
  console, Intl, Date, Math, URL, URLSearchParams, crypto:webcrypto,
  setTimeout, clearTimeout, requestAnimationFrame:(fn)=>fn(),
  window:windowStub, document, localStorage,
  getComputedStyle(){ return { getPropertyValue(){ return ''; } }; },
  CustomEvent: class { constructor(type, init){ this.type=type; this.detail=init?.detail; } },
  navigator:{},
  HTMLElement:FakeHTMLElement, Element:FakeElement, HTMLInputElement:FakeInput,
  HTMLTextAreaElement:FakeTextArea, HTMLSelectElement:FakeSelect,
  HTMLFormElement:FakeForm, HTMLDialogElement:FakeDialog,
  FormData: class {},
};
vm.createContext(context);
vm.runInContext(code, context);
const { Application, UI } = context.TravelCompanion;
let checks = 0;
const check = (condition, message) => { assert.ok(condition, message); checks += 1; };

// Static architecture checks across the canonical staged Application + Presentation sources.
check(/itinerary:\s*\["itineraryEvents", "people", "documents", "moneySettings"/.test(source), 'Dedicated itinerary snapshot profile is present.');
const itineraryBlock = source.slice(source.indexOf('class ItineraryService'), source.indexOf('Application.ItineraryService = ItineraryService'));
check(!itineraryBlock.includes('this.money'), 'ItineraryService no longer depends on MoneyService.');
check(!itineraryBlock.includes('.money.catalog('), 'ItineraryService contains no nested Money catalog composition.');
check(itineraryBlock.includes('this.snapshotLoader.load(tripId, "itinerary")'), 'Itinerary catalog/validation use the snapshot loader.');
const transitionStart = source.indexOf('async transitionWorkspaceLifecycle');
const transitionEnd = source.indexOf('async refreshDerivedWorkspace', transitionStart);
const transitionBlock = source.slice(transitionStart, transitionEnd);
check(transitionBlock.includes('this.readModels.workspace(trip, route.lifecycle)'), 'Lifecycle transition uses one workspace read model.');
check(!transitionBlock.includes('refreshDerivedWorkspace(container'), 'Lifecycle transition does not issue a second derived-summary read.');
check(source.includes('data-trip-summary-header'), 'Trip header has a stable derived-refresh target.');
check(source.includes('data-trip-instruments'), 'Trip instruments have a stable derived-refresh target.');
for (const [name, marker] of [
  ['PreparationController','await this.notifyTripDataChanged(container, tripId);'],
  ['TaskController','await this.notifyTripDataChanged(container, tripId);'],
  ['PackingController','await this.notifyTripDataChanged(container, tripId);'],
  ['ItineraryController','await this.notifyTripDataChanged(container, tripId);'],
  ['GoalsHabitsController','await this.notifyTripDataChanged(container, tripId);'],
  ['TravelController','await this.notifyTripDataChanged(container, trip.id);'],
  ['ReturnController','await this.notifyTripDataChanged(container, trip.id);'],
  ['MoneyController','await this.notifyTripDataChanged(container);']
]) {
  const from = source.indexOf(`class ${name}`);
  const to = source.indexOf(`UI.${name} = ${name}`, from);
  check(source.slice(from, to).includes(marker), `${name} participates in shared derived invalidation.`);
}

// Real TripSnapshotLoader / TripReadModelService read-count instrumentation.
const callCounts = new Map();
const count = (name, value) => async () => { callCounts.set(name, (callCounts.get(name) ?? 0) + 1); return value; };
const repos = {
  workItems:{ listForTrip: count('workItems', []) },
  items:{ list: count('items', []) }, tripItems:{ listForTrip: count('tripItems', []) },
  itinerary:{ listForTrip: count('itinerary', []) }, goals:{ listForTrip: count('goals', []) },
  habits:{ listForTrip: count('habits', []) }, habitCheckIns:{ listForTrip: count('habitCheckIns', []) },
  journal:{ listForTrip: count('journal', []) }, encounters:{ listForTrip: count('encounters', []) },
  people:{ list: count('people', []) }, placeVisits:{ listForTrip: count('placeVisits', []) }, places:{ list: count('places', []) },
  documents:{ list: count('documents', []) }, moneySettings:{ get: count('moneySettings', undefined) },
  expenseCategories:{ list: count('expenseCategories', []) }, categoryBudgets:{ listForTrip: count('categoryBudgets', []) },
  expenses:{ listForTrip: count('expenses', []) }, payables:{ listForTrip: count('payables', []) },
  appSettings:{ getDefaultCurrency: count('defaultCurrency', 'INR') }
};
const loader = new Application.TripSnapshotLoader(repos);
const readModels = new Application.TripReadModelService(loader);
const trip = { id:'t1', name:'Trip', kind:'short', startDate:'2026-08-09', endDate:'2026-08-12', timeZone:'Asia/Kolkata' };
for (const [route, expected] of [['plan',14],['travel',15],['return',14],['remember',17]]) {
  callCounts.clear();
  await readModels.workspace(trip, route, new Date('2026-08-10T06:00:00Z'));
  const total = [...callCounts.values()].reduce((a,b)=>a+b,0);
  check(total === expected, `${route} initial read count remains ${expected}, got ${total}.`);
  check(Math.max(...callCounts.values()) === 1, `${route} rereads no required repository.`);
}
callCounts.clear();
await readModels.todayTrips([trip], new Date('2026-08-10T06:00:00Z'));
check([...callCounts.values()].reduce((a,b)=>a+b,0) === 15, 'One-trip Today snapshot remains 15 reads.');
check(Math.max(...callCounts.values()) === 1, 'Today rereads no required repository.');
callCounts.clear();
await loader.load('t1', 'itinerary');
check([...callCounts.values()].reduce((a,b)=>a+b,0) === 9, 'Focused itinerary snapshot is 9 repository reads.');
check(Math.max(...callCounts.values()) === 1, 'Focused itinerary snapshot rereads no repository.');

// Focused itinerary catalog now has one snapshot load + one Trip read, not nested Money catalog.
const itineraryCounts = { profile:0, trip:0 };
const emptySnapshot = {
  tripId:'t1', preparationTasks:[], tasks:[], items:[], tripItems:[], itineraryEvents:[], goals:[], habits:[], habitCheckIns:[], journalEntries:[], encounters:[], people:[], placeVisits:[], places:[], documents:[], moneySettings:undefined, expenseCategories:[], categoryBudgets:[], expenses:[], payables:[], defaultCurrency:'INR'
};
const itineraryService = new Application.ItineraryService(
  { listForTrip: async()=>[], get: async()=>undefined, save: async()=>{}, delete:async()=>{} },
  { resolveForItinerary: async()=>[] },
  { load: async(id, profile)=>{ itineraryCounts.profile += 1; check(profile === 'itinerary', 'Focused Itinerary uses itinerary snapshot profile.'); return { ...emptySnapshot, tripId:id }; } },
  { get: async()=>{ itineraryCounts.trip += 1; return trip; } }
);
await itineraryService.catalog('t1');
check(itineraryCounts.profile === 1 && itineraryCounts.trip === 1, 'Itinerary catalog composes one snapshot plus one Trip read.');

// Workspace-level derived invalidation is wired into all summary-affecting controller families.
const tripsStub = { get: async()=>trip, classify:()=> 'active' };
let derivedReads = 0;
const derivedReadModels = { moneyWorkspace: async()=>{ derivedReads += 1; return { tripStatus:{ status:'ready', phase:'active', issues:[] }, money:{ settings:{currency:'INR'}, summary:{actual:100,spentToday:25,payableCount:0}, expenses:[] } }; } };
const noopService = {};
const router = { tripMoneyHash:()=> '#/trip/t1/money', tripWorkspaceHash:()=> '#/trip/t1/plan', routeFor:()=>({hash:'#/trips'}) };
const management = { renderDialogs:()=>'', handleClick(){}, handleChange(){}, handleSubmit(){ return false; } };
const workspace = new UI.TripWorkspaceScreen(tripsStub, noopService, noopService, noopService, noopService, noopService, noopService, noopService, noopService, noopService, derivedReadModels, router, management);
workspace.currentTripId = 't1';
const header = new FakeHTMLElement();
const instruments = new FakeHTMLElement();
const screen = new FakeHTMLElement();
screen.dataset.tripDetail = 't1';
screen.childrenBySelector.set('[data-trip-summary-header]', header);
screen.childrenBySelector.set('[data-trip-instruments]', instruments);
const container = { querySelector(selector){ return selector === '[data-trip-detail]' ? screen : null; } };
await workspace.planUI.preparationUI.tripDataChanged(container, 't1');
check(derivedReads === 1, 'Preparation invalidation triggers exactly one shared derived read.');
check(Boolean(header.replacedWith), 'Preparation invalidation replaces Trip header.');
check(Boolean(instruments.replacedWith), 'Preparation invalidation replaces Trip instruments.');
check(header.replacedWith.html.includes('Ready'), 'Refreshed header renders the new derived Trip Status.');

// Non-dependent Remember mutations are intentionally not wired to the shared summary.
check(workspace.rememberUI.tripDataChanged !== null, 'Remember inherits the shared handler but does not invoke it from its focused refresh path.');
const rememberBlock = source.slice(source.indexOf('class RememberController'), source.indexOf('UI.RememberController = RememberController'));
const rememberRefresh = rememberBlock.slice(rememberBlock.indexOf('async refresh(container'), rememberBlock.indexOf('dialog(container', rememberBlock.indexOf('async refresh(container')));
check(!rememberRefresh.includes('notifyTripDataChanged'), 'Remember refresh avoids unnecessary shared-summary reads.');

// Money refresh retains Trip timezone after focused mutation refresh.
const moneyBlock = source.slice(source.indexOf('class MoneyController'), source.indexOf('UI.MoneyController = MoneyController'));
check(moneyBlock.includes('this.tripTimeZone'), 'MoneyController retains current Trip timezone.');
check(moneyBlock.includes('this.render(catalog, this.tripTimeZone'), 'Focused Money refresh renders with Trip timezone.');
let renderedTimeZone = null;
const originalDateInTimeZone = Application.Temporal.dateInTimeZone;
Application.Temporal.dateInTimeZone = (_date, timeZone) => { renderedTimeZone = timeZone; return '2026-08-09'; };
const moneyCatalog = { settings:{currency:'INR'}, summary:{actual:0,spentToday:0,payableCount:0,payableAmount:0}, expenses:[], payables:[], categories:[], categorySummaries:[], categoryManagement:[], uncategorizedActual:0, currencyLocked:false };
const moneyController = new UI.MoneyController({ catalog: async()=>moneyCatalog });
moneyController.useTrip('t1', 'America/New_York');
const moneyHost = new FakeHTMLElement();
const moneyContainer = { querySelector(selector){ return selector === '[data-money-workspace]' ? moneyHost : null; } };
await moneyController.refresh(moneyContainer);
check(renderedTimeZone === 'America/New_York', 'Focused Money refresh uses the retained Trip timezone.');
Application.Temporal.dateInTimeZone = originalDateInTimeZone;

console.log(`Phase 17.11 architecture closure regression verification PASS (${checks} checks)`);

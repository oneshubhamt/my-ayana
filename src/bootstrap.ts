import {
  AppDatabase,
  AppSettingsRepository,
  BackupRepository,
  CategoryBudgetRepository,
  DocumentRepository,
  EncounterRepository,
  ExpenseCategoryRepository,
  ExpenseRepository,
  GoalRepository,
  HabitCheckInRepository,
  HabitRepository,
  InboxRepository,
  CorrectionRepository,
  ItemRepository,
  ItineraryRepository,
  JournalRepository,
  JsonBackupCodec,
  PayableRepository,
  PersonRepository,
  PlaceRepository,
  PlaceVisitRepository,
  PreparationRepository,
  StorageInfoRepository,
  TaskRepository,
  TripAggregateRepository,
  TripItemRepository,
  TripMoneySettingsRepository,
  TripWhereaboutsRepository,
  TripRepository,
  WorkItemRepository,
  IndexedDbCheckpointRepository,
  type BackupEnvelope,
} from "./data";
import {
  BackupService,
  ActService,
  CaptureService,
  CorrectionService,
  WhereaboutsService,
  ThingGrouping,
  DocumentService,
  GoalsHabitsService,
  HashRouter,
  InboxDestinationHandlers,
  InboxService,
  ItineraryService,
  ItemLibraryService,
  JourneyService,
  MoneyService,
  PackingService,
  PeopleService,
  PreparationService,
  TravelService,
  RememberService,
  SafetyNetService,
  SettingsService,
  StoragePersistenceService,
  StorageStatusService,
  TaskService,
  TripService,
  TripSnapshotLoader,
  type CheckpointPayload,
} from "./application";
import type { ThemePreference } from "./domain";
import { AppShell, kernel } from "./presentation";
import { BrowserDownloadBackupDestination } from "./presentation/backup-destination";

/**
 * Wires the data layer and services, exactly as the app uses them. The tests build the
 * same wiring over an in-memory IndexedDB, so what they check is what ships.
 */
export function composeServices(themePreference: () => ThemePreference = () => kernel.themePreference()) {
  const database = new AppDatabase();
  const tripRepository = new TripRepository(database);
  const tripAggregateRepository = new TripAggregateRepository(database);
  const inboxRepository = new InboxRepository(database);
  const correctionRepository = new CorrectionRepository(database);
  const workItemRepository = new WorkItemRepository(database);
  const preparationRepository = new PreparationRepository(workItemRepository);
  const taskRepository = new TaskRepository(workItemRepository);
  const itemRepository = new ItemRepository(database);
  const tripItemRepository = new TripItemRepository(database);
  const itineraryRepository = new ItineraryRepository(database);
  const goalRepository = new GoalRepository(workItemRepository);
  const habitRepository = new HabitRepository(database);
  const habitCheckInRepository = new HabitCheckInRepository(database);
  const personRepository = new PersonRepository(database);
  const encounterRepository = new EncounterRepository(database);
  const placeRepository = new PlaceRepository(database);
  const placeVisitRepository = new PlaceVisitRepository(database);
  const journalRepository = new JournalRepository(database);
  const documentRepository = new DocumentRepository(database);
  const moneySettingsRepository = new TripMoneySettingsRepository(database);
  const whereaboutsRepository = new TripWhereaboutsRepository(database);
  const appSettingsRepository = new AppSettingsRepository(database);
  const expenseCategoryRepository = new ExpenseCategoryRepository(database);
  const categoryBudgetRepository = new CategoryBudgetRepository(database);
  const expenseRepository = new ExpenseRepository(database);
  const payableRepository = new PayableRepository(database);

  const snapshotLoader = new TripSnapshotLoader({
    workItems: workItemRepository,
    items: itemRepository,
    tripItems: tripItemRepository,
    itinerary: itineraryRepository,
    habits: habitRepository,
    habitCheckIns: habitCheckInRepository,
    journal: journalRepository,
    encounters: encounterRepository,
    people: personRepository,
    placeVisits: placeVisitRepository,
    places: placeRepository,
    documents: documentRepository,
    moneySettings: moneySettingsRepository,
    whereabouts: whereaboutsRepository,
    expenseCategories: expenseCategoryRepository,
    categoryBudgets: categoryBudgetRepository,
    expenses: expenseRepository,
    payables: payableRepository,
    appSettings: appSettingsRepository,
  });

  const preparationService = new PreparationService(preparationRepository);
  const taskService = new TaskService(taskRepository, tripRepository);
  // How things are grouped, one choice for the whole app: given to whatever files a thing.
  const grouping = new ThingGrouping();
  const packingService = new PackingService(itemRepository, tripItemRepository, grouping);
  const goalsHabitsService = new GoalsHabitsService(
    goalRepository,
    habitRepository,
    habitCheckInRepository,
  );
  const moneyService = new MoneyService(
    moneySettingsRepository,
    expenseCategoryRepository,
    categoryBudgetRepository,
    expenseRepository,
    payableRepository,
    appSettingsRepository,
    itineraryRepository,
    tripRepository,
  );
  const documentService = new DocumentService(
    documentRepository,
    itineraryRepository,
    tripRepository,
  );
  const rememberService = new RememberService(
    journalRepository,
    personRepository,
    encounterRepository,
    placeRepository,
    placeVisitRepository,
    tripRepository,
  );
  const itineraryService = new ItineraryService(
    itineraryRepository,
    documentService,
    snapshotLoader,
    tripRepository,
    rememberService,
  );
  const tripService = new TripService(tripRepository, tripAggregateRepository);
  const peopleService = new PeopleService(personRepository, encounterRepository, itineraryRepository);
  const travelService = new TravelService(
    goalsHabitsService,
    habitCheckInRepository,
    snapshotLoader,
  );
  const itemLibraryService = new ItemLibraryService(itemRepository, tripItemRepository, grouping);
  const settingsService = new SettingsService(appSettingsRepository);
  const backupService = new BackupService(
    new BackupRepository(database),
    appSettingsRepository,
    new JsonBackupCodec<BackupEnvelope>(),
  );
  const storageStatusService = new StorageStatusService(
    new StorageInfoRepository(database),
    new StoragePersistenceService(),
  );
  const inboxDestinations = new InboxDestinationHandlers({
    preparation: preparationService,
    tasks: taskService,
    packing: packingService,
    itinerary: itineraryService,
    goalsHabits: goalsHabitsService,
    remember: rememberService,
    money: moneyService,
    documents: documentService,
  });
  const inboxService = new InboxService(
    inboxRepository,
    tripService,
    inboxDestinations,
  );

  const backupSafety = new SafetyNetService(
    backupService,
    new IndexedDbCheckpointRepository<CheckpointPayload>(),
    appSettingsRepository,
    themePreference,
    () => database.generation,
  );
  const journeyService = new JourneyService(
    tripService,
    snapshotLoader,
    itemRepository,
    tripItemRepository,
    inboxRepository,
  );
  const captureService = new CaptureService(
    tripService,
    packingService,
    itemLibraryService,
    moneyService,
    itineraryService,
    taskService,
    preparationService,
    rememberService,
    inboxService,
    goalsHabitsService,
    peopleService,
    documentService,
    travelService,
  );

  const actService = new ActService(journeyService, packingService, itemLibraryService, moneyService, itineraryService, taskService, preparationService);

  return {
    database,
    journeys: journeyService,
    capture: captureService,
    acts: actService,
    trips: tripService,
    packing: packingService,
    library: itemLibraryService,
    grouping,
    corrections: new CorrectionService(correctionRepository),
    whereabouts: new WhereaboutsService(whereaboutsRepository),
    money: moneyService,
    itinerary: itineraryService,
    tasks: taskService,
    preparation: preparationService,
    remember: rememberService,
    inbox: inboxService,
    backup: backupService,
    safety: backupSafety,
    settings: settingsService,
    storage: storageStatusService,
    people: peopleService,
    documents: documentService,
    goalsHabits: goalsHabitsService,
    travel: travelService,
  };
}

export type AyanaServices = ReturnType<typeof composeServices>;

export function composeAyana(): AppShell {
  const { database: _database, ...services } = composeServices();
  return new AppShell({
    ...services,
    router: new HashRouter(),
    backupDestination: new BrowserDownloadBackupDestination(),
  });
}

function renderFatalStartupError(error: unknown): void {
  console.error("Application failed to start.", error);
  const root = document.querySelector("#app");
  if (!root) return;
  root.innerHTML = `
    <main class="fatal-error">
      <h1>Ayana could not start</h1>
      <p>The application shell could not be initialized in this browser.</p>
    </main>`;
}

export function installAyana(): void {
  kernel.start();

  const mount = () => {
    try {
      composeAyana().mount();
    } catch (error) {
      renderFatalStartupError(error);
    }
  };

  if (document.readyState === "loading") {
    window.addEventListener("DOMContentLoaded", mount, { once: true });
  } else {
    mount();
  }
}

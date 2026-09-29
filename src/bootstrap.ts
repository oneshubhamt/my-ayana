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
  TripRepository,
  WorkItemRepository,
  type BackupEnvelope,
} from "./data";
import {
  BackupService,
  DocumentService,
  GlobalTodayService,
  GoalsHabitsService,
  HashRouter,
  InboxDestinationHandlers,
  InboxService,
  ItineraryService,
  ItemLibraryService,
  MoneyService,
  PackingService,
  PeopleService,
  PreparationService,
  RememberService,
  ReturnService,
  SettingsService,
  StoragePersistenceService,
  StorageStatusService,
  TaskService,
  TravelService,
  TripReadModelService,
  TripService,
  TripSnapshotLoader,
} from "./application";
import { AppShell, kernel } from "./presentation";
import { BrowserDownloadBackupDestination } from "./presentation/backup-destination";

export function composeAyana(): AppShell {
  const database = new AppDatabase();
  const tripRepository = new TripRepository(database);
  const tripAggregateRepository = new TripAggregateRepository(database);
  const inboxRepository = new InboxRepository(database);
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
    expenseCategories: expenseCategoryRepository,
    categoryBudgets: categoryBudgetRepository,
    expenses: expenseRepository,
    payables: payableRepository,
    appSettings: appSettingsRepository,
  });

  const readModels = new TripReadModelService(snapshotLoader);
  const preparationService = new PreparationService(preparationRepository);
  const taskService = new TaskService(taskRepository, tripRepository);
  const packingService = new PackingService(itemRepository, tripItemRepository);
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
  const itineraryService = new ItineraryService(
    itineraryRepository,
    documentService,
    snapshotLoader,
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
  const travelService = new TravelService(
    preparationService,
    taskService,
    packingService,
    goalsHabitsService,
    habitCheckInRepository,
    snapshotLoader,
  );
  const returnService = new ReturnService(taskService, packingService, snapshotLoader);
  const tripService = new TripService(tripRepository, tripAggregateRepository);
  const globalTodayService = new GlobalTodayService(tripService, readModels, travelService);
  const itemLibraryService = new ItemLibraryService(itemRepository, tripItemRepository);
  const peopleService = new PeopleService(
    personRepository,
    encounterRepository,
    itineraryRepository,
  );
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

  return new AppShell({
    router: new HashRouter(),
    storageStatus: storageStatusService,
    trips: tripService,
    preparation: preparationService,
    tasks: taskService,
    packing: packingService,
    itinerary: itineraryService,
    goalsHabits: goalsHabitsService,
    travel: travelService,
    today: globalTodayService,
    returns: returnService,
    remember: rememberService,
    money: moneyService,
    readModels,
    inbox: inboxService,
    more: {
      items: itemLibraryService,
      people: peopleService,
      documents: documentService,
      backup: backupService,
      backupDestination: new BrowserDownloadBackupDestination(),
      settings: settingsService,
    },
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

// @ts-nocheck
/* Ayana transitional Bootstrap runtime. Domain, Data, Application and Presentation are modular TypeScript. */
import { legacyDataNamespace } from "../data";
import { legacyApplicationNamespace } from "../application";
import {
  legacyPresentationNamespace,
  legacyUiNamespace,
} from "../presentation";

"use strict";
var TravelCompanion = {
    Data: legacyDataNamespace,
    Application: legacyApplicationNamespace,
    Presentation: legacyPresentationNamespace,
    UI: legacyUiNamespace
};
(function (TravelCompanion) {
    function bootstrap() {
        const database = new TravelCompanion.Data.AppDatabase();
        const tripRepository = new TravelCompanion.Data.TripRepository(database);
        const tripAggregateRepository = new TravelCompanion.Data.TripAggregateRepository(database);
        const inboxRepository = new TravelCompanion.Data.InboxRepository(database);
        const workItemRepository = new TravelCompanion.Data.WorkItemRepository(database);
        const preparationRepository = new TravelCompanion.Data.PreparationRepository(workItemRepository);
        const taskRepository = new TravelCompanion.Data.TaskRepository(workItemRepository);
        const itemRepository = new TravelCompanion.Data.ItemRepository(database);
        const tripItemRepository = new TravelCompanion.Data.TripItemRepository(database);
        const itineraryRepository = new TravelCompanion.Data.ItineraryRepository(database);
        const goalRepository = new TravelCompanion.Data.GoalRepository(workItemRepository);
        const habitRepository = new TravelCompanion.Data.HabitRepository(database);
        const habitCheckInRepository = new TravelCompanion.Data.HabitCheckInRepository(database);
        const personRepository = new TravelCompanion.Data.PersonRepository(database);
        const encounterRepository = new TravelCompanion.Data.EncounterRepository(database);
        const placeRepository = new TravelCompanion.Data.PlaceRepository(database);
        const placeVisitRepository = new TravelCompanion.Data.PlaceVisitRepository(database);
        const journalRepository = new TravelCompanion.Data.JournalRepository(database);
        const documentRepository = new TravelCompanion.Data.DocumentRepository(database);
        const moneySettingsRepository = new TravelCompanion.Data.TripMoneySettingsRepository(database);
        const appSettingsRepository = new TravelCompanion.Data.AppSettingsRepository(database);
        const expenseCategoryRepository = new TravelCompanion.Data.ExpenseCategoryRepository(database);
        const categoryBudgetRepository = new TravelCompanion.Data.CategoryBudgetRepository(database);
        const expenseRepository = new TravelCompanion.Data.ExpenseRepository(database);
        const payableRepository = new TravelCompanion.Data.PayableRepository(database);
        const snapshotLoader = new TravelCompanion.Application.TripSnapshotLoader({
            workItems: workItemRepository,
            preparation: preparationRepository,
            tasks: taskRepository,
            items: itemRepository,
            tripItems: tripItemRepository,
            itinerary: itineraryRepository,
            goals: goalRepository,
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
            appSettings: appSettingsRepository
        });
        const readModels = new TravelCompanion.Application.TripReadModelService(snapshotLoader);
        const preparationService = new TravelCompanion.Application.PreparationService(preparationRepository);
        const taskService = new TravelCompanion.Application.TaskService(taskRepository, tripRepository);
        const packingService = new TravelCompanion.Application.PackingService(itemRepository, tripItemRepository);
        const goalsHabitsService = new TravelCompanion.Application.GoalsHabitsService(goalRepository, habitRepository, habitCheckInRepository);
        const moneyService = new TravelCompanion.Application.MoneyService(moneySettingsRepository, expenseCategoryRepository, categoryBudgetRepository, expenseRepository, payableRepository, appSettingsRepository, itineraryRepository, tripRepository);
        const documentService = new TravelCompanion.Application.DocumentService(documentRepository, itineraryRepository, tripRepository);
        const itineraryService = new TravelCompanion.Application.ItineraryService(itineraryRepository, documentService, snapshotLoader, tripRepository);
        const rememberService = new TravelCompanion.Application.RememberService(journalRepository, personRepository, encounterRepository, placeRepository, placeVisitRepository, tripRepository);
        const travelService = new TravelCompanion.Application.TravelService(preparationService, taskService, packingService, goalsHabitsService, habitCheckInRepository, snapshotLoader);
        const returnService = new TravelCompanion.Application.ReturnService(taskService, packingService, snapshotLoader);
        const tripService = new TravelCompanion.Application.TripService(tripRepository, tripAggregateRepository);
        const globalTodayService = new TravelCompanion.Application.GlobalTodayService(tripService, readModels, travelService);
        const itemLibraryService = new TravelCompanion.Application.ItemLibraryService(itemRepository, tripItemRepository);
        const peopleService = new TravelCompanion.Application.PeopleService(personRepository, encounterRepository, itineraryRepository);
        const settingsService = new TravelCompanion.Application.SettingsService(appSettingsRepository);
        const backupService = new TravelCompanion.Application.BackupService(new TravelCompanion.Data.BackupRepository(database), appSettingsRepository);
        const storageStatusService = new TravelCompanion.Application.StorageStatusService(new TravelCompanion.Data.StorageInfoRepository(database), new TravelCompanion.Application.StoragePersistenceService());
        const inboxDestinations = new TravelCompanion.Application.InboxDestinationHandlers({
            preparation: preparationService, tasks: taskService, packing: packingService, itinerary: itineraryService,
            goalsHabits: goalsHabitsService, remember: rememberService, money: moneyService, documents: documentService
        });
        const inboxService = new TravelCompanion.Application.InboxService(inboxRepository, tripService, inboxDestinations);
        const shell = new TravelCompanion.UI.AppShell({
            router: new TravelCompanion.Application.HashRouter(),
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
            more: { items: itemLibraryService, people: peopleService, documents: documentService, backup: backupService, settings: settingsService }
        });
        shell.mount();
    }
    window.addEventListener("DOMContentLoaded", () => {
        try {
            bootstrap();
        }
        catch (error) {
            console.error("Application failed to start.", error);
            const root = document.querySelector("#app");
            if (root) {
                root.innerHTML = `
          <main class="fatal-error">
            <h1>Ayana could not start</h1>
            <p>The application shell could not be initialized in this browser.</p>
          </main>`;
            }
        }
    });
})(TravelCompanion || (TravelCompanion = {}));

export { TravelCompanion };


import { EverydayService } from "./application/services/everyday";
import { FileService } from "./application/services/files";
import { OpfsFileStorage, type FileStorage } from "./data/files";
import { detachGraphAction, StaleGraphAction } from "./domain/graph/actions";
import { isLive } from "./domain/graph/persistence";
import { IdentityService } from "./application/services/identities";
import { CommandDraft } from "./data/command-draft";
import { finishCapture, resolveCaptureNames, executionEvidence } from "./application/reading/execution";
import { READER_EVIDENCE_VERSION } from "./application/reading/evidence";
import { MemoryRepository } from "./data/memories";
import { MoneyRepository } from "./data/money";
import {
  AppDatabase,
  AppSettingsRepository,
  BackupRepository,
  DocumentRepository,
  EncounterRepository,
  GoalRepository,
  HabitCheckInRepository,
  HabitRepository,
  InboxRepository,
  CorrectionRepository,
  ItemRepository,
  ItineraryRepository,
  JournalRepository,
  JsonBackupCodec,
  PersonRepository,
  PlaceRepository,
  PlaceVisitRepository,
  PreparationRepository,
  StorageInfoRepository,
  TaskRepository,
  TripAggregateRepository,
  TripItemRepository,
  TripWhereaboutsRepository,
  TripRepository,
  WorkItemRepository,
  IndexedDbCheckpointRepository,
  type BackupEnvelope,
} from "./data";
import {
  IntentService,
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
import { AppShell, kernel } from "./presentation";
import { BrowserDownloadBackupDestination } from "./presentation/backup-destination";

/**
 * Wires the data layer and services, exactly as the app uses them. The tests build the
 * same wiring over an in-memory IndexedDB, so what they check is what ships.
 */
export function composeServices(database = new AppDatabase(), drafting = false, grouping = new ThingGrouping(), fileStorage: FileStorage = new OpfsFileStorage()) {
  const intentService = new IntentService(database);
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
  const whereaboutsRepository = new TripWhereaboutsRepository(database);
  const appSettingsRepository = new AppSettingsRepository(database);

  const moneyRepository = new MoneyRepository(database);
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
    money: moneyRepository,
    whereabouts: whereaboutsRepository,
    appSettings: appSettingsRepository,
  });

  const preparationService = new PreparationService(preparationRepository);
  const taskService = new TaskService(taskRepository, tripRepository);
  // How things are grouped, one choice for the whole app: given to whatever files a thing.

  const packingService = new PackingService(itemRepository, tripItemRepository, grouping);
  const goalsHabitsService = new GoalsHabitsService(
    goalRepository,
    habitRepository,
    habitCheckInRepository,
  );
  const moneyService = new MoneyService(moneyRepository);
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
    new MemoryRepository(database),
  );
  const itineraryService = new ItineraryService(
    itineraryRepository,
    documentService,
    snapshotLoader,
    tripRepository,
  );
  const tripService = new TripService(tripRepository, tripAggregateRepository);
  const peopleService = new PeopleService(personRepository, encounterRepository, itineraryRepository);
  const travelService = new TravelService(intentService, snapshotLoader);
  const itemLibraryService = new ItemLibraryService(itemRepository, tripItemRepository, grouping);
  const settingsService = new SettingsService(appSettingsRepository);
  const backupService = new BackupService(
    new BackupRepository(database, fileStorage),
    new JsonBackupCodec<BackupEnvelope>(),
    fileStorage,
  );
  const storageStatusService = new StorageStatusService(
    new StorageInfoRepository(database),
    new StoragePersistenceService(),
  );
  const inboxDestinations = new InboxDestinationHandlers();
  const inboxService = new InboxService(
    inboxRepository,
    tripService,
    inboxDestinations,
  );

  const checkpoints = new IndexedDbCheckpointRepository<CheckpointPayload>();
  const retainedSnapshots = async () => (await checkpoints.list()).map((entry) => entry.payload.envelope.graph);
  backupService.retainWith(retainedSnapshots);
  const backupSafety = new SafetyNetService(
    backupService,
    checkpoints,
    appSettingsRepository,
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

  actService.namesFrom(async () => (await Promise.all([database.graph.byKind("person"), database.graph.byKind("place")])).flat().flatMap((row) => row.kind === "person" || row.kind === "place" ? [{ id: row.id, kind: row.kind, name: row.data.name, aliases: row.data.aliases }] : []));
  if (!drafting) {
    actService.reviewWith(async (act, tripId, now, targets) => {
      const base = await database.graph.snapshot();
      const found = await composeServices(new CommandDraft(base), true, grouping).acts.candidates(act, tripId, now, targets);
      return found.map((candidate) => {
        const row = base.records.find((row) => row.id === candidate.id);
        const ids = new Set([candidate.id, tripId, ...(row && isLive(row) && row.kind === "carried" ? [row.data.thing] : [])]);
        return { ...candidate, revisions: base.records.filter((row) => ids.has(row.id)).map((row) => ({ id: row.id, revision: row.revision })) };
      });
    });
    captureService.executeWith(async (intent, tripId, original, now, execution) => {
      intent = detachGraphAction(intent) as typeof intent;
      const base = await database.graph.snapshot(), draft = new CommandDraft(base);
      const command = composeServices(draft, true, grouping);
      command.remember.observeWritingWith(() => rememberService.writingObservation());
      const resolved = resolveCaptureNames(base, intent);
      const outcome = await command.capture.save(resolved, tripId, original, now);
      await finishCapture(draft, base, resolved);
      const planned = await draft.graph.snapshot();
      const prepared = execution.prepared ? { ...execution.prepared, evidence: executionEvidence(execution.prepared.evidence, base, planned) } : undefined;
      const result = await database.graph.commitDraft(base, planned, { engine: execution.engine ?? prepared?.evidence.engine ?? "capture", version: execution.version ?? READER_EVIDENCE_VERSION }, prepared);
      return { ...outcome, ...(result.event ? { undo: async () => { await database.graph.undo(result.event!.id); } } : {}) };
    });
    actService.executeWith(async (candidate, tripId, now, execution) => {
      candidate = detachGraphAction(candidate) as typeof candidate;
      const base = await database.graph.snapshot(), draft = new CommandDraft(base);
      const command = composeServices(draft, true, grouping);
      for (const expected of candidate.revisions ?? []) if (JSON.stringify(base.records.find((row) => row.id === expected.id)?.revision) !== JSON.stringify(expected.revision)) throw new StaleGraphAction();
      const outcome = await command.acts.apply(candidate, tripId, now);
      const planned = await draft.graph.snapshot();
      const prepared = execution.prepared ? { ...execution.prepared, evidence: executionEvidence(execution.prepared.evidence, base, planned) } : undefined;
      const result = await database.graph.commitDraft(base, planned, { engine: execution.engine ?? prepared?.evidence.engine ?? "capture", version: execution.version ?? READER_EVIDENCE_VERSION }, prepared);
      return { label: outcome.label, undo: async () => { if (result.event) await database.graph.undo(result.event.id); } };
    });
  }

  return {
    database,
    identities: new IdentityService(database),
    files: new FileService(database, fileStorage, retainedSnapshots),
    intents: intentService,
    everyday: new EverydayService(database),
    journeys: journeyService,
    capture: captureService,
    acts: actService,
    trips: tripService,
    packing: packingService,
    library: itemLibraryService,
    grouping,
    corrections: new CorrectionService(correctionRepository, backupSafety),
    whereabouts: new WhereaboutsService(whereaboutsRepository, (work, owner) => backupSafety.forgetTrail(work, owner)),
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
      void composeAyana().mount().catch(renderFatalStartupError);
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

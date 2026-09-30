import type {
  BackupService,
  CaptureService,
  DocumentService,
  GoalsHabitsService,
  PeopleService,
  TravelService,
  HashRouter,
  InboxService,
  ItemLibraryService,
  ItineraryService,
  JourneyService,
  MoneyService,
  PackingService,
  PreparationService,
  RememberService,
  SafetyNetService,
  SettingsService,
  StorageStatusService,
  TaskService,
  TripService,
} from "../application";
import type { BackupDestination, Trip } from "../domain";

export interface AppDependencies {
    readonly router: HashRouter;
    readonly journeys: JourneyService;
    readonly capture: CaptureService;
    readonly trips: TripService;
    readonly packing: PackingService;
    readonly library: ItemLibraryService;
    readonly money: MoneyService;
    readonly itinerary: ItineraryService;
    readonly tasks: TaskService;
    readonly preparation: PreparationService;
    readonly remember: RememberService;
    readonly inbox: InboxService;
    readonly backup: BackupService;
    readonly backupDestination: BackupDestination;
    readonly safety: SafetyNetService;
    readonly settings: SettingsService;
    readonly storage: StorageStatusService;
    readonly people: PeopleService;
    readonly documents: DocumentService;
    readonly goalsHabits: GoalsHabitsService;
    /** Habit check-ins. */
    readonly travel: TravelService;
}

/** How far a journey's belongings are through the moment that fits now. */
export interface ThingsProgress {
    readonly done: number;
    readonly total: number;
}

/** What the "+" bar adds to: the trip on screen, if any. */
export type CaptureTarget = Pick<Trip, "id" | "name" | "timeZone">;

export interface ScreenContext {
    readonly deps: AppDependencies;
    /**
     * Tell the shell which trip is in focus: the "+" bar adds to it, and the bag opens its
     * things. `things` is where its belongings stand at the moment, for the bag's quiet ring.
     */
    setCaptureTarget(target: CaptureTarget | undefined, things?: ThingsProgress): void;
    /** Ask the shell to take a snapshot soon, after a change. */
    changed(): void;
    /** Pre-fill the "+" bar, e.g. when sorting an inbox item. */
    prefillCapture(text: string, onSaved?: () => Promise<void>): void;
}

export interface Screen {
    mount(root: HTMLElement): Promise<void>;
    refresh(): Promise<void>;
    /** Called once the screen is on stage and scrolled to the top, for anything that needs its final place. */
    settled?(): void;
}

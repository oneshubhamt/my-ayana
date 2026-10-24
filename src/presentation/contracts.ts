import type { MaintenanceService } from "../application/services/maintenance";
import type { EverydayService } from "../application/services/everyday";
import type { FileService } from "../application/services/files";
import type { IdentityService } from "../application/services/identities";
import type {
    ActService,
    IntentService,
  BackupService,
  CaptureService,
  CorrectionService,
  WhereaboutsService,
  DocumentService,
  GoalsHabitsService,
  PeopleService,
  TravelService,
  HashRouter,
  InboxService,
  ItemLibraryService,
  ThingGrouping,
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
import type { JourneyMarks } from "./shortcut";

export interface AppDependencies {
    readonly files: FileService;
    readonly maintenance: MaintenanceService;
    readonly identities: IdentityService;
    readonly router: HashRouter;
    readonly journeys: JourneyService;
    readonly capture: CaptureService;
    /** Acting on what is already kept: "packed charger", "taxi was 500". */
    readonly acts: ActService;
    readonly trips: TripService;
    readonly packing: PackingService;
    readonly library: ItemLibraryService;
    readonly grouping: ThingGrouping;
    readonly money: MoneyService;
    readonly intents: IntentService;
    readonly everyday: EverydayService;
    readonly itinerary: ItineraryService;
    readonly tasks: TaskService;
    readonly preparation: PreparationService;
    readonly remember: RememberService;
    readonly inbox: InboxService;
    /** Your corrections of the + bar, for *Learn from my corrections*. */
    readonly corrections: CorrectionService;
    /** Where each journey last was, and its landscape if chosen (HERO.md §5). */
    readonly whereabouts: WhereaboutsService;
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

/** What the "+" bar adds to: the trip on screen, if any. */
export type CaptureTarget = Pick<Trip, "id" | "name" | "timeZone">;

export interface ScreenContext {
    readonly deps: AppDependencies;
    /**
     * Tell the shell which trip is in focus: the "+" bar adds to it, and the shortcut opens
     * its part of it. `marks` is what the shortcut can show without opening anything.
     */
    setCaptureTarget(target: CaptureTarget | undefined, marks?: JourneyMarks): void;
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

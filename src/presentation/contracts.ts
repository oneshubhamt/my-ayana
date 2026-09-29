import type { BackupDestination, ThemePreference, TripId } from "../domain";
import type {
  BackupService,
  DocumentService,
  GlobalTodayService,
  GoalsHabitsService,
  HashRouter,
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
  StorageStatusService,
  TaskService,
  TravelService,
  TripReadModelService,
  TripService,
  ResolvedRoute,
} from "../application";

export type PresentationContainer = HTMLElement;
export type TripDataChangedHandler = (
  container: PresentationContainer,
  tripId: TripId,
) => void | Promise<void>;

export interface PresentationKernelContract {
  start(): void;
  setThemePreference(preference: ThemePreference, persist?: boolean): ThemePreference;
  activeThemeId(): "travel-light" | "travel-dark";
  themePreference(): ThemePreference;
}

export interface AppShellDependencies {
  readonly router: HashRouter;
  readonly storageStatus: StorageStatusService;
  readonly trips: TripService;
  readonly preparation: PreparationService;
  readonly tasks: TaskService;
  readonly packing: PackingService;
  readonly itinerary: ItineraryService;
  readonly goalsHabits: GoalsHabitsService;
  readonly travel: TravelService;
  readonly today: GlobalTodayService;
  readonly returns: ReturnService;
  readonly remember: RememberService;
  readonly money: MoneyService;
  readonly readModels: TripReadModelService;
  readonly inbox: InboxService;
  readonly more: {
    readonly items: ItemLibraryService;
    readonly people: PeopleService;
    readonly documents: DocumentService;
    readonly backup: BackupService;
    readonly backupDestination: BackupDestination;
    readonly settings: SettingsService;
  };
}

export type PresentationRoute = ResolvedRoute;

export interface RouteScreen {
  mount(container: PresentationContainer, route?: ResolvedRoute): void | Promise<void>;
}

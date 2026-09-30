import type {
  GoalRepository,
  HabitCheckInRepository,
  HabitRepository,
  PreparationRepository,
  TaskRepository,
  TripRepository,
} from "../../data";
import type { Habit, HabitCadence, HabitId, ISOInstant, TaskPriority, TripId, WorkItemId } from "../../domain";
import { Dates, Records, Temporal, Text } from "../foundation";
import { TripSelectors } from "../selectors";
import type {
  GoalInput,
  GoalRecord,
  GoalsHabitsCatalog,
  HabitInput,
  PreparationCatalog,
  PreparationInput,
  PreparationRecord,
  TaskCatalog,
  TaskInput,
  TaskRecord,
} from "./models";

export class PreparationValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "PreparationValidationError";
    }
}

export class PreparationService {
    constructor(private readonly repository: PreparationRepository) {}
    async catalog(tripId: TripId): Promise<PreparationCatalog> {
        return TripSelectors.selectPreparation({ preparationTasks: await this.repository.listForTrip(tripId) });
    }
    get(id: WorkItemId): Promise<PreparationRecord | undefined> {
        return this.repository.get(id);
    }
    async create(tripId: TripId, input: PreparationInput): Promise<PreparationRecord> {
        const timestamp = Records.now();
        const task: PreparationRecord = {
            id: Records.createId<WorkItemId>("prep"),
            tripId,
            title: this.validateTitle(input.title),
            completed: false,
            createdAt: timestamp,
            updatedAt: timestamp,
        };
        await this.repository.save(task);
        return task;
    }
    async update(id: WorkItemId, input: PreparationInput): Promise<PreparationRecord> {
        const existing = await this.requireTask(id);
        const task = Records.patch(existing, { title: this.validateTitle(input.title), updatedAt: Records.now() });
        await this.repository.save(task);
        return task;
    }
    async setCompleted(id: WorkItemId, completed: boolean): Promise<PreparationRecord> {
        const existing = await this.requireTask(id);
        if (existing.completed === completed)
            return existing;
        const task = Records.patch(existing, { completed, updatedAt: Records.now() });
        await this.repository.save(task);
        return task;
    }
    delete(id: WorkItemId): Promise<void> {
        return this.repository.delete(id);
    }
    private validateTitle(value: string | undefined): string {
        return Text.required(value, 180, "Add something that needs to be done.", "Keep the preparation task under 180 characters.", (message) => new PreparationValidationError(message));
    }
    private requireTask(id: WorkItemId): Promise<PreparationRecord> {
        return Records.require(this.repository.get(id), "Preparation task not found.");
    }
}

const TASK_PRIORITIES: readonly TaskPriority[] = ["normal", "important"];
const isTaskPriority = (value: unknown): value is TaskPriority => TASK_PRIORITIES.includes(value as TaskPriority);

export class TaskValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "TaskValidationError";
    }
}

export class TaskService {
    constructor(
        private readonly repository: TaskRepository,
        private readonly tripRepository: TripRepository,
    ) {}
    async catalog(tripId: TripId): Promise<TaskCatalog> {
        const [tasks, trip] = await Promise.all([this.repository.listForTrip(tripId), this.tripRepository.get(tripId)]);
        return {
            ...TripSelectors.selectTasks({ tasks }),
            timeZone: trip?.timeZone ?? Temporal.systemTimeZone(),
        };
    }
    get(id: WorkItemId): Promise<TaskRecord | undefined> {
        return this.repository.get(id);
    }
    async create(tripId: TripId, input: TaskInput): Promise<TaskRecord> {
        const timestamp = Records.now();
        const base: TaskRecord = {
            id: Records.createId<WorkItemId>("task"),
            tripId,
            title: this.validateTitle(input.title),
            completed: false,
            priority: this.validatePriority(input.priority ?? "normal"),
            createdAt: timestamp,
            updatedAt: timestamp,
        };
        const task = Records.patch(base, {
            dueAt: await this.normalizeDueAt(tripId, input.dueAtLocal),
            note: this.validateNote(input.note),
        });
        await this.repository.save(task);
        return task;
    }
    async update(id: WorkItemId, input: TaskInput): Promise<TaskRecord> {
        const existing = await this.requireTask(id);
        const task = Records.patch(existing, {
            title: this.validateTitle(input.title),
            priority: this.validatePriority(input.priority ?? "normal"),
            dueAt: await this.normalizeDueAt(existing.tripId, input.dueAtLocal),
            note: this.validateNote(input.note),
            updatedAt: Records.now(),
        });
        await this.repository.save(task);
        return task;
    }
    async setCompleted(id: WorkItemId, completed: boolean): Promise<TaskRecord> {
        const existing = await this.requireTask(id);
        if (existing.completed === completed) return existing;
        const task = Records.patch(existing, { completed, updatedAt: Records.now() });
        await this.repository.save(task);
        return task;
    }
    delete(id: WorkItemId): Promise<void> {
        return this.repository.delete(id);
    }
    private validateTitle(value: string | undefined): string {
        return Text.required(value, 180, "Add a task to do.", "Keep the task under 180 characters.", (message) => new TaskValidationError(message));
    }
    private validatePriority(value: string): TaskPriority {
        if (!isTaskPriority(value)) throw new TaskValidationError("Choose a valid task priority.");
        return value;
    }
    private validateNote(value: string | undefined): string | undefined {
        const normalized = value?.replace(/\r\n?/g, "\n").trim();
        if (normalized && normalized.length > 1200) throw new TaskValidationError("Keep the task note under 1,200 characters.");
        return normalized || undefined;
    }
    private async normalizeDueAt(tripId: TripId, value: string | undefined): Promise<ISOInstant | undefined> {
        if (!value?.trim()) return undefined;
        const trip = await Records.require(this.tripRepository.get(tripId), "Trip not found.");
        return Dates.optionalLocalDateTimeToIso(value, trip.timeZone ?? Temporal.systemTimeZone(), "Choose a valid task date and time.", (message) => new TaskValidationError(message));
    }
    private requireTask(id: WorkItemId): Promise<TaskRecord> {
        return Records.require(this.repository.get(id), "Task not found.");
    }
}

const HABIT_CADENCES: readonly HabitCadence[] = ["daily", "weekly", "flexible"];
const isHabitCadence = (value: unknown): value is HabitCadence => HABIT_CADENCES.includes(value as HabitCadence);

export class GoalsHabitsValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "GoalsHabitsValidationError";
    }
}

export class GoalsHabitsService {
    constructor(
        private readonly goals: GoalRepository,
        private readonly habits: HabitRepository,
        private readonly habitCheckIns: HabitCheckInRepository,
    ) {}
    async catalog(tripId: TripId): Promise<GoalsHabitsCatalog> {
        const [goals, habits] = await Promise.all([this.goals.listForTrip(tripId), this.habits.listForTrip(tripId)]);
        return TripSelectors.selectGoalsHabits({ goals, habits });
    }
    goal(id: WorkItemId): Promise<GoalRecord | undefined> {
        return this.goals.get(id);
    }
    habit(id: HabitId): Promise<Habit | undefined> {
        return this.habits.get(id);
    }
    async createGoal(tripId: TripId, input: GoalInput): Promise<GoalRecord> {
        const timestamp = Records.now();
        const goal: GoalRecord = {
            id: Records.createId<WorkItemId>("goal"),
            tripId,
            title: this.validateTitle(input.title, "goal"),
            completed: false,
            createdAt: timestamp,
            updatedAt: timestamp,
        };
        await this.goals.save(goal);
        return goal;
    }
    async updateGoal(id: WorkItemId, input: GoalInput): Promise<GoalRecord> {
        const existing = await this.requireGoal(id);
        const goal = Records.patch(existing, { title: this.validateTitle(input.title, "goal"), updatedAt: Records.now() });
        await this.goals.save(goal);
        return goal;
    }
    async setGoalCompleted(id: WorkItemId, completed: boolean): Promise<GoalRecord> {
        const existing = await this.requireGoal(id);
        if (existing.completed === completed)
            return existing;
        const now = Records.now();
        const goal = Records.patch(existing, { completed, completedAt: completed ? now : undefined, updatedAt: now });
        await this.goals.save(goal);
        return goal;
    }
    deleteGoal(id: WorkItemId): Promise<void> {
        return this.goals.delete(id);
    }
    async createHabit(tripId: TripId, input: HabitInput): Promise<Habit> {
        const timestamp = Records.now();
        const habit: Habit = {
            id: Records.createId<HabitId>("habit"),
            tripId,
            title: this.validateTitle(input.title, "habit"),
            cadence: this.validateCadence(input.cadence),
            createdAt: timestamp,
            updatedAt: timestamp,
        };
        await this.habits.save(habit);
        return habit;
    }
    async updateHabit(id: HabitId, input: HabitInput): Promise<Habit> {
        const existing = await this.requireHabit(id);
        const habit = Records.patch(existing, {
            title: this.validateTitle(input.title, "habit"),
            cadence: this.validateCadence(input.cadence),
            updatedAt: Records.now(),
        });
        await this.habits.save(habit);
        return habit;
    }
    async deleteHabit(id: HabitId): Promise<void> {
        const checkIns = await this.habitCheckIns.listForHabit(id);
        await this.habits.deleteWithCheckIns(id, checkIns);
    }
    private validateTitle(value: string | undefined, kind: "goal" | "habit"): string {
        return Text.required(value, 180, kind === "goal" ? "Add a goal to accomplish." : "Add a habit to maintain.", `Keep the ${kind} under 180 characters.`, (message) => new GoalsHabitsValidationError(message));
    }
    private validateCadence(value: string | undefined): HabitCadence {
        if (!isHabitCadence(value))
            throw new GoalsHabitsValidationError("Choose a valid habit cadence.");
        return value;
    }
    private requireGoal(id: WorkItemId): Promise<GoalRecord> {
        return Records.require(this.goals.get(id), "Goal not found.");
    }
    private requireHabit(id: HabitId): Promise<Habit> {
        return Records.require(this.habits.get(id), "Habit not found.");
    }
}

import type { Habit, HabitCheckIn, ISODate, ISOInstant, ItineraryEvent, Trip } from "../domain";
import { intentAnchor, intentData } from "../domain/graph/temporal-payloads";
import { occurrences, occurrenceKey, quotaSpan } from "../domain/graph/recurrence";
import { day, addDays, daysBetween } from "../domain/graph/values";
import { clockTime, resolveClock, clockAt, reminderAt } from "../domain/graph/time";
import { instantMilliseconds, recordedInstant, timeZone } from "../domain/graph/record-values";
import { Time } from "./foundation";

export function rhythmProgress(habit: Habit, checkIns: readonly HabitCheckIn[], date: ISODate, now: Temporal.Instant = Time.now(), includeMissed = true) {
    const data = habit.intent, rule = data?.repeat;
    if (!data || !rule) return undefined;
    const anchor = intentAnchor(data, habit.timeZone ? timeZone(habit.timeZone) : undefined), saved = checkIns.filter((row) => row.habitId === habit.id);
    if (data.status.state === "cancelled") return { satisfied: false, due: false, periodLabel: "Cancelled", kept: 0, missed: 0 };
    if (rule.type === "quota") {
        const span = quotaSpan(rule, anchor, day(date), habit.bounds);
        const kept = span ? saved.filter((row) => String(row.date) >= span.first && String(row.date) <= span.last).reduce((sum, row) => sum + (row.quantity ?? 1), 0) : 0;
        return { satisfied: span !== undefined && kept >= (rule.target ?? 1), due: span !== undefined && rule.target !== undefined, kept, missed: 0,
            periodLabel: rule.target === undefined ? `When it fits · ${kept} kept` : `${kept} of ${rule.target} this ${rule.unit}` };
    }
    const due = occurrences(rule, anchor, { first: day(date), last: day(date) }, habit.bounds);
    const keys = new Set(saved.filter((row) => row.nominal).map((row) => occurrenceKey(row.nominal!)));
    const kept = due.filter((item) => keys.has(item.key)).length;
    const first = rule.scope === "journey" && habit.bounds && habit.bounds.first > anchor.day ? habit.bounds.first : anchor.day;
    const missed = includeMissed && String(first) <= date ? occurrences(rule, anchor, { first, last: day(date) }, habit.bounds).filter((item) => !keys.has(item.key) && (item.at ? item.at.milliseconds < now.epochMilliseconds : String(item.actual.day) < date)).length : 0;
    return { satisfied: due.length > 0 && kept === due.length, due: due.length > 0, kept, missed,
        periodLabel: `${kept} of ${due.length} today${missed ? ` · ${missed} missed` : ""}` };
}

/** Calendar occurrences retain the intent id and their nominal key when moved. */
export function expandPlans(plans: readonly ItineraryEvent[], kept: readonly HabitCheckIn[], trip: Trip, now: Temporal.Instant): ItineraryEvent[] {
    const today = day(Time.dateInTimeZone(now, trip.timeZone));
    const range = { first: day(trip.startDate ?? today), last: day(trip.endDate ?? addDays(today, 30)) };
    const bounds = trip.startDate && trip.endDate ? { first: day(trip.startDate), last: day(trip.endDate) } : undefined;
    return plans.flatMap((plan) => {
        const data = plan.intent;
        if (!data?.repeat || data.repeat.type !== "schedule" || !data.when || plan.nominal) return [plan];
        const anchor = intentAnchor(data, timeZone(trip.timeZone));
        const length = data.when.type === "days" ? daysBetween(data.when.span.first, data.when.span.last) : 0;
        const duration = data.when.type === "clock" && data.when.end ? resolveClock(data.when.end).milliseconds - resolveClock(data.when.start).milliseconds : undefined;
        const visible = { ...range, first: addDays(range.first, -length) };
        const selected = new Map(occurrences(data.repeat, anchor, visible, bounds).map((item) => [item.key, item]));
        for (const move of data.repeat.moves) if (move.to.day < visible.first || move.to.day > visible.last) {
            for (const item of occurrences(data.repeat, anchor, { first: move.to.day, last: move.to.day }, bounds)) selected.set(item.key, item);
        }
        return [...selected.values()].map((item) => {
            const start = item.at ?? resolveClock(clockTime({ day: item.actual.day, time: "00:00", zone: anchor.zone, disambiguation: "compatible" }));
            const completed = kept.some((row) => row.habitId === String(plan.id) && row.nominal && occurrenceKey(row.nominal) === item.key);
            return { ...plan, startsAt: Time.iso(start.milliseconds), nominal: item.nominal, occurrenceDate: item.actual.day as unknown as ISODate, completed,
                ...(length ? { endDate: addDays(item.actual.day, length) as unknown as ISODate } : {}),
                ...(duration ? { endDate: Time.dateInTimeZone(start.milliseconds + duration, anchor.zone) } : {}) };
        });
    });
}

interface ReminderWindow {
    readonly startMs: number;
    readonly triggerMs: number;
    readonly visibleUntilMs: number;
}

/** When a reminder shows: from its trigger until the event starts (or 15 minutes after, for "at event time"). */
export function reminderWindow(event: { readonly startsAt: string; readonly reminderMinutesBefore?: number; readonly intent?: import("../domain/graph/temporal-payloads").IntentData }): ReminderWindow {
    const startMs = instantMilliseconds(event.startsAt);
    const minutes = event.reminderMinutesBefore ?? 0;
    const data = event.intent, when = data?.when;
    const zone = when?.type === "clock" ? when.start.zone : when?.type === "by-clock" ? when.at.zone : data?.rhythmStart?.zone;
    const triggerMs = data?.reminder && zone ? reminderAt(clockAt(recordedInstant({ milliseconds: startMs, zone: timeZone(zone) })), data.reminder).milliseconds : startMs - minutes * 60000;
    return { startMs, triggerMs, visibleUntilMs: data?.reminder?.snoozedUntil ? Math.max(startMs, triggerMs + 15 * 60000) : (data?.reminder?.lead.value ?? minutes) === 0 ? startMs + 15 * 60000 : startMs };
}

export function reminderIsActive(event: { readonly completed: boolean; readonly cancelled?: boolean; readonly startsAt: string; readonly reminderMinutesBefore?: number; readonly intent?: import("../domain/graph/temporal-payloads").IntentData }, now: Temporal.Instant): boolean {
    if (event.completed || ("cancelled" in event && event.cancelled) || (!event.intent?.reminder && event.reminderMinutesBefore === undefined)) return false;
    const window = reminderWindow(event);
    return now.epochMilliseconds >= window.triggerMs && now.epochMilliseconds <= window.visibleUntilMs;
}


export interface IntentReminder {
    readonly kind: "event" | "task" | "habit" | "payment";
    readonly location?: string;
    readonly id: string;
    readonly title: string;
    readonly at: ISOInstant;
    readonly timeZone: string;
}
/** Reminders use actual clock occurrences; a day-only intent never invents a trigger. */
export function intentReminders(snapshot: Pick<import("./contracts").TripSnapshot, "itineraryEvents" | "tasks" | "habits" | "habitCheckIns"> & Partial<Pick<import("./contracts").TripSnapshot, "payables">>, trip: Trip, now: Temporal.Instant): IntentReminder[] {
    const calendarIds = new Set(snapshot.itineraryEvents.map((row) => String(row.id)));
    const timedHabits: ItineraryEvent[] = snapshot.habits.flatMap((habit) => {
        const data = habit.intent;
        if (calendarIds.has(habit.id) || !data?.reminder || data.repeat?.type !== "schedule") return [];
        const anchor = intentAnchor(data, timeZone(trip.timeZone));
        if (!anchor.time) return [];
        return [{ ...habit, id: habit.id as unknown as ItineraryEvent["id"], completed: false, startsAt: Time.iso(resolveClock(clockTime({ ...anchor, disambiguation: "compatible" })).milliseconds), personIds: [], documentIds: [], expenseIds: [], intent: intentData({ ...data, rhythmStart: undefined, when: { type: "clock", start: clockTime({ ...anchor, disambiguation: "compatible" }) } }) }];
    });
    const expanded = expandPlans([...snapshot.itineraryEvents, ...timedHabits], snapshot.habitCheckIns, trip, now);
    const snoozed = new Map<string, ItineraryEvent>();
    for (const row of expanded) {
        const reminder = row.intent?.reminder;
        if (!row.nominal || !reminder?.snoozedUntil || !row.intent) continue;
        const ordinary = { ...row, intent: { ...row.intent, reminder: { lead: reminder.lead } } };
        if (reminderWindow(ordinary).triggerMs <= reminder.snoozedUntil.milliseconds && (!snoozed.has(row.id) || snoozed.get(row.id)!.startsAt < row.startsAt)) snoozed.set(row.id, row);
    }
    const calendar = expanded.map((row) => row.nominal && row.intent?.reminder?.snoozedUntil && snoozed.get(row.id) !== row ? { ...row, intent: { ...row.intent, reminder: { lead: row.intent.reminder.lead } } } : row).filter((row) => reminderIsActive(row, now)).map((row): IntentReminder => ({ kind: calendarIds.has(row.id) ? "event" : "habit", id: row.id, title: row.title, at: row.startsAt, timeZone: row.timeZone ?? trip.timeZone, ...(row.location ? { location: row.location } : {}) }));
    const tasks = snapshot.tasks.flatMap((row): IntentReminder[] => row.dueAt && reminderIsActive({ ...row, startsAt: row.dueAt }, now) ? [{ kind: "task", id: row.id, title: row.title, at: row.dueAt, timeZone: row.intent?.when?.type === "by-clock" ? row.intent.when.at.zone : trip.timeZone }] : []);
    const payments = (snapshot.payables ?? []).flatMap((row): IntentReminder[] => {
        if (row.paid || !row.dueAt || !row.reminder) return [];
        const deadline = resolveClock(row.dueAt).milliseconds, trigger = reminderAt(row.dueAt, row.reminder).milliseconds;
        const until = row.reminder.snoozedUntil || row.reminder.lead.value === 0 ? Math.max(deadline, trigger + 15 * 60000) : deadline;
        return now.epochMilliseconds >= trigger && now.epochMilliseconds < until ? [{ kind: "payment", id: row.id, title: row.title, at: Time.iso(deadline), timeZone: row.dueAt.zone }] : [];
    });
    return [...calendar, ...tasks, ...payments].sort((a, b) => a.at.localeCompare(b.at));
}

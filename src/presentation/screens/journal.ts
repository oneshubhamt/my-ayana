import { openFiles } from "../views/files-sheet";
import { marksFor } from "../shortcut";
import { Routes, Temporal, parseHabit, writingDays, type JourneyModel, type RememberCatalog } from "../../application";
import type { HabitId, ISODate, JournalEntry, JournalEntryId, JournalEntryType, Trip, TripId, WorkItemId } from "../../domain";
import { anticipate, inTurn } from "../anticipate";
import type { Screen, ScreenContext } from "../contracts";
import { closestAction, errorMessage, formChecked, formValue, haptic, html, morph, type SafeHtml } from "../dom";
import { dayName } from "../format";
import { icon } from "../icons";
import { confirmSheet, emptyNote, openSheet, toast } from "../ui";
import { habitRow } from "../views/rhythm";
import { adder, sectionFrame } from "./section";

type RegularType = Exclude<JournalEntryType, "final-reflection">;
const TYPES: ReadonlyArray<{ readonly type: RegularType; readonly label: string }> = [
    { type: "journal", label: "Journal" },
    { type: "note", label: "Note" },
    { type: "decision", label: "Decision" },
    { type: "reflection", label: "Reflection" },
];

/** The journal of a journey: what happened, what was decided, and a last look back. */
export class JournalScreen implements Screen {
    private root: HTMLElement | null = null;
    private trip: Trip | undefined;
    private catalog: RememberCatalog | undefined;
    /** The journey's rhythm and moment, for the habits and intentions woven into the journal. */
    private journey: JourneyModel | undefined;
    private type: RegularType = "journal";
    private pin = false;

    /** Quick taps are saved one after another, each as it looked when tapped. */
    private readonly saveInTurn = inTurn();

    constructor(private readonly context: ScreenContext, private readonly tripId: TripId) {}

    async mount(root: HTMLElement): Promise<void> {
        this.root = root;
        root.addEventListener("click", (event) => { void this.onClick(event); });
        root.addEventListener("submit", (event) => {
            event.preventDefault();
            if (event.target instanceof HTMLFormElement) void this.onSubmit(event.target);
        });
        await this.refresh();
    }

    async refresh(): Promise<void> {
        this.trip = await this.context.deps.trips.get(this.tripId);
        if (!this.trip) {
            this.context.setCaptureTarget(undefined);
            if (this.root) morph(this.root, html`<div class="page">${emptyNote("This journey isn't here", "It may have been deleted.")}</div>`);
            return;
        }
        this.context.setCaptureTarget(this.trip);
        const [catalog, journey] = await Promise.all([
            this.context.deps.remember.catalog(this.tripId),
            this.context.deps.journeys.journey(this.tripId),
        ]);
        this.catalog = catalog;
        this.journey = journey;
        if (journey) this.context.setCaptureTarget(this.trip, marksFor(journey));
        this.paint();
    }

    /**
     * The journal of a journey, with its rhythm woven in, arranged for the moment:
     * before leaving, what you hope for; while away, today's habits and today's words;
     * once home, the look back first.
     */
    private paint(): void {
        if (!this.root || !this.trip || !this.catalog) return;
        const trip = this.trip;
        const catalog = this.catalog;
        const today = Temporal.dateInTimeZone(new Date(), trip.timeZone);
        const phase = this.journey?.phase ?? (trip.endDate && trip.endDate < today ? "after" : !trip.startDate || trip.startDate > today ? "before" : "away");
        const composer = html`<form class="card composer" data-form="entry">
                <textarea name="content" rows="3" maxlength="1000000" placeholder="${phase === "before" ? "What are you looking forward to?" : "What stayed with you today?"}" aria-label="Write an entry"></textarea>
                <div class="composer__row">
                    <div class="composer__types" role="radiogroup" aria-label="Kind">
                        ${TYPES.map(({ type, label }) => html`<button class="chip ${this.type === type ? "is-on" : ""}" type="button" role="radio" aria-checked="${this.type === type ? "true" : "false"}" data-act="type" data-type="${type}">${label}</button>`)}
                    </div>
                </div>
                <div class="composer__row">
                    <button class="chip ${this.pin ? "is-on" : ""}" type="button" data-act="pin" aria-pressed="${this.pin ? "true" : "false"}">${icon("sparkle", "icon icon--xs")} Keep in view</button>
                    <button class="btn btn--primary btn--small" type="submit">Keep it</button>
                </div>
            </form>`;
        const entries = catalog.journalEntries.length ? this.days(catalog.journalEntries, today) : html`<p class="muted">Nothing written yet. A line a day is plenty.</p>`;
        const lead = "Your words, and the rhythm you keep.";
        const body = phase === "before"
            ? html`${this.intentions(false)}${this.habitsAhead()}${composer}${entries}${this.reflection(catalog.finalReflection)}`
            : phase === "after"
                ? html`${this.reflection(catalog.finalReflection)}${this.lookBack(today)}${composer}${entries}`
                : html`${this.todayRhythm()}${composer}${entries}${this.intentions(true)}${this.reflection(catalog.finalReflection)}`;
        morph(this.root, sectionFrame(trip, "Journal", lead, body));
    }

    private rhythmLine(placeholder: string): SafeHtml {
        return adder("rhythm-line", placeholder, "Add an intention, or a habit ending in daily or weekly");
    }

    /** What you hope for from this journey: open before leaving, folded to a count while away. */
    private intentions(folded: boolean): SafeHtml {
        const goals = this.journey?.glance.rhythm.goals ?? [];
        const reached = goals.filter((goal) => goal.done).length;
        const list = goals.length ? html`<ul class="loose__list" role="list">${goals.map((goal) => html`<li class="moment ${goal.done ? "is-done" : ""}" data-key="goal-${goal.id}">
            <button class="moment__tick" type="button" data-act="goal-done" data-id="${goal.id}" data-done="${goal.done ? "1" : "0"}" aria-pressed="${goal.done ? "true" : "false"}" aria-label="${goal.done ? "Reopen" : "Reached"}: ${goal.title}"><span class="tick" aria-hidden="true">${icon("check", "icon icon--tick")}</span></button>
            <a class="moment__body" href="${Routes.tripSection(this.tripId, "rhythm")}"><span class="moment__title">${goal.title}</span>${goal.done && goal.completedAt ? html`<span class="moment__where">${this.dayOfJourney(goal.completedAt)}</span>` : ""}</a>
        </li>`)}</ul>` : "";
        if (folded) {
            if (!goals.length) return html``;
            return html`<details class="card fold-card" id="intentions" data-keep-open>
                <summary><span class="chapter__medal" aria-hidden="true">${icon("sparkle", "icon icon--sm")}</span><span class="fold-card__title">Intentions</span><span class="fold__count">${reached} of ${goals.length}</span></summary>
                ${list}
                ${this.rhythmLine("Something to do or see")}
            </details>`;
        }
        return html`<section class="card chapter" id="intentions" aria-labelledby="intentions-title">
            <header class="chapter__head">
                <span class="chapter__medal" aria-hidden="true">${icon("sparkle", "icon icon--sm")}</span>
                <div class="chapter__titles"><h2 class="card__title" id="intentions-title">What do you hope for?</h2><p class="card__sub">${goals.length ? `${goals.length === 1 ? "1 intention" : `${goals.length} intentions`} for this journey` : "An intention or two for this journey, and any habit you mean to keep"}</p></div>
            </header>
            ${list}
            ${this.rhythmLine(goals.length ? "Another: swim in the river" : "See the sunrise at the ghat · stretch daily")}
        </section>`;
    }

    /** Before leaving: the habits you mean to keep, their days still ahead. */
    private habitsAhead(): SafeHtml {
        const habits = this.journey?.glance.rhythm.habits ?? [];
        if (!habits.length) return html``;
        const days = this.journey?.glance.days ?? [];
        return html`<section class="card chapter" aria-labelledby="ahead-title">
            <header class="chapter__head">
                <span class="chapter__medal" aria-hidden="true">${icon("check", "icon icon--sm")}</span>
                <div class="chapter__titles"><h2 class="card__title" id="ahead-title">Habits you'll keep</h2><p class="card__sub">Ticks open once the journey starts</p></div>
            </header>
            <ul class="habit-rows" role="list">${habits.map(({ status, days: marks }) => habitRow(status, marks, days, false))}</ul>
        </section>`;
    }

    /** While away: today's habits, one tap each. */
    private todayRhythm(): SafeHtml {
        const habits = this.journey?.glance.rhythm.habits ?? [];
        if (!habits.length) return html``;
        const active = this.journey?.temporal === "active";
        const kept = habits.filter(({ status }) => status.satisfied).length;
        return html`<section class="card chapter" id="today-rhythm" aria-labelledby="today-rhythm-title">
            <header class="chapter__head">
                <span class="chapter__medal" aria-hidden="true">${icon("sparkle", "icon icon--sm")}</span>
                <div class="chapter__titles"><h2 class="card__title" id="today-rhythm-title">Today's rhythm</h2><p class="card__sub">${kept} of ${habits.length} kept</p></div>
            </header>
            <ul class="beats" role="list">${habits.map(({ status, days }) => html`<li class="beat ${status.satisfied ? "is-kept" : ""}" data-key="beat-${status.habit.id}">
                <button class="moment__tick" type="button" data-act="check" data-id="${status.habit.id}" data-done="${status.satisfied ? "1" : "0"}" aria-pressed="${status.satisfied ? "true" : "false"}" ${active ? "" : "disabled"} aria-label="${status.periodLabel}: ${status.habit.title}"><span class="tick" aria-hidden="true">${icon("check", "icon icon--tick")}</span></button>
                <span class="beat__title">${status.habit.title}<small>${status.habit.cadence === "daily" ? "daily" : status.habit.cadence === "weekly" ? "weekly" : "when it fits"}</small></span>
                ${days.length ? html`<span class="beat__dots" aria-label="${days.filter(Boolean).length} days kept">${days.slice(-10).map((keptDay) => html`<i class="${keptDay ? "is-on" : ""}"></i>`)}</span>` : ""}
            </li>`)}</ul>
        </section>`;
    }

    /** Once home: each habit across the whole journey, and what you hoped for, with the day it happened. */
    private lookBack(today: string): SafeHtml {
        const rhythm = this.journey?.glance.rhythm;
        if (!rhythm || (!rhythm.habits.length && !rhythm.goals.length)) return html``;
        const days = this.journey?.glance.days ?? [];
        const reached = rhythm.goals.filter((goal) => goal.done);
        const open = rhythm.goals.filter((goal) => !goal.done);
        return html`<section class="card chapter look-back" id="look-back" aria-labelledby="look-back-title">
            <header class="chapter__head">
                <span class="chapter__medal" aria-hidden="true">${icon("sparkle", "icon icon--sm")}</span>
                <div class="chapter__titles"><h2 class="card__title" id="look-back-title">The journey in rhythm</h2><p class="card__sub">${[rhythm.goals.length ? `${reached.length} of ${rhythm.goals.length} intentions reached` : "", rhythm.habits.length ? `${rhythm.habits.length === 1 ? "1 habit" : `${rhythm.habits.length} habits`} kept up` : ""].filter(Boolean).join(" · ")}</p></div>
            </header>
            ${rhythm.habits.length ? html`<ul class="habit-rows" role="list">${rhythm.habits.map(({ status, days: marks }) => habitRow(status, marks, days, false))}</ul>` : ""}
            ${reached.length ? html`<ul class="achieved" role="list">${reached.map((goal) => html`<li data-key="reached-${goal.id}">${icon("check", "icon icon--sm")}<span>${goal.title}</span><small>${goal.completedAt ? this.dayOfJourney(goal.completedAt, today) : ""}</small></li>`)}</ul>` : ""}
            ${open.length ? html`<p class="muted small">Not this time: ${open.map((goal) => goal.title).join(" · ")}</p>` : ""}
        </section>`;
    }

    /** "Day 3 · Tuesday": when something happened, in the journey's own days. */
    private dayOfJourney(instant: string, today: string = Temporal.dateInTimeZone(new Date(), this.trip?.timeZone)): string {
        const trip = this.trip;
        if (!trip) return "";
        const date = Temporal.instantToTripLocal(instant, trip.timeZone).slice(0, 10);
        const number = trip.startDate ? Temporal.dayDistance(trip.startDate, date) + 1 : 0;
        const name = dayName(date, today);
        return number >= 1 && trip.endDate && date <= trip.endDate ? `Day ${number} · ${name}` : name;
    }

    /** Entries by the day they happened, newest first; anything kept in view sits on top. */
    private days(entries: readonly JournalEntry[], today: string): SafeHtml {
        const trip = this.trip;
        if (!trip) return html``;
        const pinned = entries.filter((entry) => entry.pinnedToToday);
        const byDay = new Map<string, JournalEntry[]>();
        for (const entry of [...entries].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))) {
            for (const { day } of writingDays(entry, trip.timeZone ?? Temporal.systemTimeZone())) byDay.set(day, [...(byDay.get(day) ?? []), entry]);
        }
        const dayOf = (date: string) => {
            const number = trip.startDate ? Temporal.dayDistance(trip.startDate, date) + 1 : 0;
            return number >= 1 && trip.endDate && date <= trip.endDate ? `Day ${number}` : !trip.startDate ? "" : date < trip.startDate ? "Before" : "After";
        };
        return html`<div class="memories">
            ${pinned.length ? html`<section class="journal-day journal-day--pinned" data-key="day-pinned">
                <h2 class="journal-day__title"><small>${icon("sparkle", "icon icon--xs")} In view</small>Kept at the top</h2>
                ${pinned.map((entry) => this.memory(entry, today))}
            </section>` : ""}
            ${[...byDay.entries()].sort(([a], [b]) => b.localeCompare(a)).map(([date, dayEntries]) => html`<section class="journal-day" data-key="day-${date}">
                <h2 class="journal-day__title"><small>${dayOf(date)}</small>${dayName(date, today)}</h2>
                ${dayEntries.map((entry) => this.memory(entry, today, false))}
            </section>`)}
        </div>`;
    }

    private memory(entry: JournalEntry, today: string, withDay = true): SafeHtml {
        const local = Temporal.instantToTripLocal(entry.occurredAt, this.trip?.timeZone);
        const type = TYPES.find((candidate) => candidate.type === entry.type)?.label ?? "Entry";
        return html`<button class="memory ${entry.pinnedToToday ? "is-pinned" : ""}" type="button" data-act="edit" data-id="${entry.id}" data-key="${entry.id}">
            <span class="memory__meta">${type}${withDay ? ` · ${dayName(local.slice(0, 10), today)}` : ""}${entry.pinnedToToday ? html` · ${icon("sparkle", "icon icon--xs")} in view` : ""}</span>
            <span class="memory__text">${entry.content || "Attached file"}</span>
        </button>`;
    }

    private reflection(entry: JournalEntry | undefined): SafeHtml {
        return html`<form class="card reflection" data-form="reflection">
            <h2 class="card__title">Looking back</h2>
            <p class="card__sub">What was this journey, in a few lines? Worth writing once you're home.</p>
            <textarea name="content" rows="4" maxlength="1000000" placeholder="It was…" aria-label="Final reflection">${entry?.content ?? ""}</textarea>
            <div class="card__actions"><button class="btn btn--soft" type="submit">${entry ? "Update" : "Save"}</button></div>
        </form>`;
    }

    private async onSubmit(form: HTMLFormElement): Promise<void> {
        if (form.dataset.form === "rhythm-line") {
            await this.addRhythm(form);
            return;
        }
        const content = formValue(form, "content");
        try {
            if (form.dataset.form === "reflection") {
                await this.context.deps.remember.saveFinalReflection(this.tripId, content, this.catalog?.finalReflection ?? null);
                toast("Kept", undefined, "good");
            }
            else {
                await this.context.deps.remember.createJournalEntry(this.tripId, { type: this.type, content, pinnedToToday: this.pin });
                form.reset();
                this.pin = false;
                haptic(6);
            }
            this.context.changed();
            await this.refresh();
        }
        catch (error) {
            toast(errorMessage(error), undefined, "bad");
        }
    }

    /** One line: "stretch daily" is a habit, anything else an intention for the journey. */
    private async addRhythm(form: HTMLFormElement): Promise<void> {
        const text = formValue(form, "line").trim();
        if (!text) return;
        try {
            const parsed = parseHabit(text);
            // Written like the + bar writes it: "Swim in the river", "Sketch".
            const habit = { ...parsed, title: parsed.title.charAt(0).toLocaleUpperCase() + parsed.title.slice(1) };
            if (habit.cadence === "flexible") await this.context.deps.goalsHabits.createGoal(this.tripId, { title: habit.title });
            else await this.context.deps.goalsHabits.createHabit(this.tripId, habit);
            haptic(6);
            form.reset();
            toast(habit.cadence === "flexible" ? "An intention for this journey" : `A ${habit.cadence} habit`, undefined, "good");
            this.context.changed();
            await this.refresh();
            this.root?.querySelector<HTMLInputElement>('[data-form="rhythm-line"] input')?.focus({ preventScroll: true });
        }
        catch (error) {
            toast(errorMessage(error), undefined, "bad");
        }
    }

    private openEntry(entry: JournalEntry): void {
        const zone = this.trip?.timeZone;
        let type = entry.type === "final-reflection" ? "journal" : entry.type;
        const body = (message = "") => html`<form class="form">
            <textarea class="composer__edit" name="content" rows="6" maxlength="1000000" ${entry.content ? "required" : ""}>${entry.content}</textarea>
            <fieldset class="choices"><legend class="field__label">Kind</legend>
                ${TYPES.map((option) => html`<button class="chip ${type === option.type ? "is-on" : ""}" type="button" data-act="type" data-type="${option.type}">${option.label}</button>`)}
            </fieldset>
            <p class="field__label">First written ${Temporal.instantToTripLocal(entry.occurredAt, zone)}. New writing keeps its own time.</p>
            <label class="toggle"><input type="checkbox" name="pinned" ${entry.pinnedToToday ? "checked" : ""}><span>Keep in view on the journey and home</span></label>
            <label class="field"><span class="field__label">Until (optional)</span><input type="date" name="until" value="${entry.importantUntil ?? ""}"></label>
            <p class="form__error" role="alert">${message}</p>
            <button class="btn btn--quiet" type="button" data-act="files">Photos, PDFs & audio</button>
            <div class="sheet__actions">
                <button class="btn btn--quiet btn--danger-text" type="button" data-act="delete">Delete</button>
                <button class="btn btn--primary" type="submit">Save</button>
            </div>
        </form>`;
        openSheet({
            title: "Entry",
            body: body(),
            onSubmit: async (form, sheet) => {
                try {
                    await this.context.deps.remember.updateJournalEntry(entry.id, {
                        ...(entry.revision ? { revision: entry.revision } : {}),
                        type,
                        content: formValue(form, "content"),
                        pinnedToToday: formChecked(form, "pinned"),
                        importantUntil: formValue(form, "until"),
                    });
                    this.context.changed();
                    await this.refresh();
                    return true;
                }
                catch (error) {
                    sheet.update(body(errorMessage(error)));
                    return false;
                }
            },
            onAction: async (action, sheet) => {
                if (action.dataset.act === "files") { await openFiles(this.context, entry.id, "Entry"); return false; }
                if (action.dataset.act === "type") {
                    type = action.dataset.type as RegularType;
                    const text = sheet.element.querySelector("textarea")?.value;
                    sheet.update(body());
                    const area = sheet.element.querySelector("textarea");
                    if (area && text !== undefined) area.value = text;
                    return false;
                }
                if (action.dataset.act !== "delete") return false;
                if (!(await confirmSheet("Delete this entry?", "It and its attached files will be removed from the journal.", "Delete", true))) return false;
                await this.context.deps.remember.deleteJournalEntry(entry.id as JournalEntryId);
                this.context.changed();
                await this.refresh();
                return true;
            },
        });
    }

    private async onClick(event: Event): Promise<void> {
        const action = closestAction(event);
        if (!action || action.closest("dialog")) return;
        switch (action.dataset.act) {
            case "type":
                this.type = action.dataset.type as RegularType;
                haptic(4);
                this.keepTyping(() => this.paint());
                return;
            case "pin":
                this.pin = !this.pin;
                haptic(4);
                this.keepTyping(() => this.paint());
                return;
            case "edit": {
                const entry = this.catalog?.journalEntries.find((candidate) => candidate.id === action.dataset.id);
                if (entry) this.openEntry(entry);
                return;
            }
            case "habit":
                this.context.deps.router.go(Routes.tripSection(this.tripId, "rhythm"));
                return;
            case "goal-done":
            case "check": {
                const done = action.dataset.done !== "1";
                const id = action.dataset.id ?? "";
                haptic();
                anticipate(action);
                try {
                    await this.saveInTurn(async () => {
                        if (action.dataset.act === "goal-done") await this.context.deps.goalsHabits.setGoalCompleted(id as WorkItemId, done);
                        else await this.context.deps.travel.setHabitSatisfied(id as HabitId, this.tripId, (this.journey?.today ?? Temporal.dateInTimeZone(new Date(), this.trip?.timeZone)) as ISODate, done);
                    });
                    this.context.changed();
                    await this.refresh();
                }
                catch (error) {
                    toast(errorMessage(error), undefined, "bad");
                    await this.refresh().catch(() => undefined);
                }
                return;
            }
        }
    }

    /** Repaint without losing what is being written in the composer. */
    private keepTyping(repaint: () => void): void {
        const area = this.root?.querySelector<HTMLTextAreaElement>('[data-form="entry"] textarea');
        const text = area?.value ?? "";
        repaint();
        const next = this.root?.querySelector<HTMLTextAreaElement>('[data-form="entry"] textarea');
        if (next) next.value = text;
    }
}

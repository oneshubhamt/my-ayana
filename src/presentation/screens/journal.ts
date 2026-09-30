import { Temporal, type RememberCatalog } from "../../application";
import type { JournalEntry, JournalEntryId, JournalEntryType, Trip, TripId } from "../../domain";
import type { Screen, ScreenContext } from "../contracts";
import { closestAction, errorMessage, formChecked, formValue, haptic, html, morph, type SafeHtml } from "../dom";
import { dayName } from "../format";
import { icon } from "../icons";
import { confirmSheet, emptyNote, openSheet, toast } from "../ui";
import { sectionFrame } from "./section";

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
    private type: RegularType = "journal";
    private pin = false;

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
        this.catalog = await this.context.deps.remember.catalog(this.tripId);
        this.paint();
    }

    private paint(): void {
        if (!this.root || !this.trip || !this.catalog) return;
        const trip = this.trip;
        const catalog = this.catalog;
        const today = Temporal.dateInTimeZone(new Date(), trip.timeZone);
        const past = trip.endDate < today;
        morph(this.root, sectionFrame(trip, "Journal", "What happened, what you decided, what stayed with you.", html`
            ${past ? this.reflection(catalog.finalReflection) : ""}
            <form class="card composer" data-form="entry">
                <textarea name="content" rows="3" maxlength="6000" placeholder="What stayed with you today?" aria-label="Write an entry"></textarea>
                <div class="composer__row">
                    <div class="composer__types" role="radiogroup" aria-label="Kind">
                        ${TYPES.map(({ type, label }) => html`<button class="chip ${this.type === type ? "is-on" : ""}" type="button" role="radio" aria-checked="${this.type === type ? "true" : "false"}" data-act="type" data-type="${type}">${label}</button>`)}
                    </div>
                </div>
                <div class="composer__row">
                    <button class="chip ${this.pin ? "is-on" : ""}" type="button" data-act="pin" aria-pressed="${this.pin ? "true" : "false"}">${icon("sparkle", "icon icon--xs")} Keep in view</button>
                    <button class="btn btn--primary btn--small" type="submit">Keep it</button>
                </div>
            </form>
            ${catalog.journalEntries.length ? this.days(catalog.journalEntries, today) : html`<p class="muted">Nothing written yet. A line a day is plenty.</p>`}
            ${past ? "" : this.reflection(catalog.finalReflection)}
        `));
    }

    /** Entries by the day they happened, newest first; anything kept in view sits on top. */
    private days(entries: readonly JournalEntry[], today: string): SafeHtml {
        const trip = this.trip;
        if (!trip) return html``;
        const pinned = entries.filter((entry) => entry.pinnedToToday);
        const byDay = new Map<string, JournalEntry[]>();
        for (const entry of [...entries].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))) {
            const date = Temporal.instantToTripLocal(entry.occurredAt, trip.timeZone).slice(0, 10);
            byDay.set(date, [...(byDay.get(date) ?? []), entry]);
        }
        const dayOf = (date: string) => {
            const number = Temporal.dayDistance(trip.startDate, date) + 1;
            return number >= 1 && date <= trip.endDate ? `Day ${number}` : date < trip.startDate ? "Before" : "After";
        };
        return html`<div class="memories">
            ${pinned.length ? html`<section class="journal-day journal-day--pinned" data-key="day-pinned">
                <h2 class="journal-day__title"><small>${icon("sparkle", "icon icon--xs")} In view</small>Kept at the top</h2>
                ${pinned.map((entry) => this.memory(entry, today))}
            </section>` : ""}
            ${[...byDay.entries()].map(([date, dayEntries]) => html`<section class="journal-day" data-key="day-${date}">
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
            <span class="memory__text">${entry.content}</span>
        </button>`;
    }

    private reflection(entry: JournalEntry | undefined): SafeHtml {
        return html`<form class="card reflection" data-form="reflection">
            <h2 class="card__title">Looking back</h2>
            <p class="card__sub">What was this journey, in a few lines? Worth writing once you're home.</p>
            <textarea name="content" rows="4" maxlength="6000" placeholder="It was…" aria-label="Final reflection">${entry?.content ?? ""}</textarea>
            <div class="card__actions"><button class="btn btn--soft" type="submit">${entry ? "Update" : "Save"}</button></div>
        </form>`;
    }

    private async onSubmit(form: HTMLFormElement): Promise<void> {
        const content = formValue(form, "content");
        try {
            if (form.dataset.form === "reflection") {
                await this.context.deps.remember.saveFinalReflection(this.tripId, content);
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

    private openEntry(entry: JournalEntry): void {
        const zone = this.trip?.timeZone;
        let type = entry.type === "final-reflection" ? "journal" : entry.type;
        const body = (message = "") => html`<form class="form">
            <textarea class="composer__edit" name="content" rows="6" maxlength="6000" required>${entry.content}</textarea>
            <fieldset class="choices"><legend class="field__label">Kind</legend>
                ${TYPES.map((option) => html`<button class="chip ${type === option.type ? "is-on" : ""}" type="button" data-act="type" data-type="${option.type}">${option.label}</button>`)}
            </fieldset>
            <label class="field"><span class="field__label">When</span><input type="datetime-local" name="when" value="${Temporal.instantToTripLocal(entry.occurredAt, zone)}"></label>
            <label class="toggle"><input type="checkbox" name="pinned" ${entry.pinnedToToday ? "checked" : ""}><span>Keep in view on the journey and home</span></label>
            <label class="field"><span class="field__label">Until (optional)</span><input type="date" name="until" value="${entry.importantUntil ?? ""}"></label>
            <p class="form__error" role="alert">${message}</p>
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
                        type,
                        content: formValue(form, "content"),
                        occurredAtLocal: formValue(form, "when"),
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
                if (action.dataset.act === "type") {
                    type = action.dataset.type as RegularType;
                    const text = sheet.element.querySelector("textarea")?.value;
                    sheet.update(body());
                    const area = sheet.element.querySelector("textarea");
                    if (area && text !== undefined) area.value = text;
                    return false;
                }
                if (action.dataset.act !== "delete") return false;
                if (!(await confirmSheet("Delete this entry?", "It will be removed from the journal.", "Delete", true))) return false;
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

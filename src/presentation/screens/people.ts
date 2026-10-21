import { openIdentitySheet } from "../views/identity-sheet";
import { marksFor } from "../shortcut";
import { Routes, Temporal, splitDetail, type ExpectedPerson, type JourneyPhase, type RememberCatalog } from "../../application";
import type { Encounter, EncounterId, ItineraryEventId, Person, PersonId, Place, PlaceVisit, PlaceVisitId, Trip, TripId } from "../../domain";
import type { Screen, ScreenContext } from "../contracts";
import { closestAction, errorMessage, formValue, haptic, html, morph, type SafeHtml } from "../dom";
import { clock, dayName } from "../format";
import { icon } from "../icons";
import { confirmSheet, emptyNote, openSheet, toast } from "../ui";
import { hueOf } from "../views/chapters";
import { openEventSheet } from "../views/plan-sheets";
import { adder, sectionFrame } from "./section";

/** "Meet Ravi" says nothing the face doesn't; "Dinner at the river" does. */
const plainMeeting = (person: ExpectedPerson) => person.plan.toLocaleLowerCase() === `meet ${person.name.toLocaleLowerCase()}`;

/** The people you met and the places that mattered, on one journey. */
export class PeopleScreen implements Screen {
    private root: HTMLElement | null = null;
    private trip: Trip | undefined;
    private catalog: RememberCatalog | undefined;
    private expected: ExpectedPerson[] = [];
    private phase: JourneyPhase = "before";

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
        this.expected = journey?.glance.company.expected ?? [];
        this.phase = journey?.phase ?? "before";
        if (journey) this.context.setCaptureTarget(this.trip, marksFor(journey));
        this.paint();
    }

    private paint(): void {
        if (!this.root || !this.trip || !this.catalog) return;
        const today = Temporal.dateInTimeZone(new Date(), this.trip.timeZone);
        const when = (instant: string | undefined) => instant ? dayName(Temporal.instantToTripLocal(instant, this.trip?.timeZone).slice(0, 10), today) : "";
        const head = (glyph: "pin" | "home", title: string, sub: string) => html`<header class="chapter__head">
            <span class="chapter__medal" aria-hidden="true">${icon(glyph, "icon icon--sm")}</span>
            <div class="chapter__titles"><h2 class="card__title">${title}</h2><p class="card__sub">${sub}</p></div>
        </header>`;
        const people = this.catalog.encounters;
        const places = this.catalog.places;
        // Before leaving, or when someone is expected today, who you'll meet comes first.
        const leadWithExpected = this.phase === "before" || this.expected.some((person) => person.isToday);
        const expectedCard = this.expected.length ? html`<section class="card chapter" id="expected" aria-labelledby="expected-title">
                <header class="chapter__head">
                    <span class="chapter__medal" aria-hidden="true">${icon("calendar", "icon icon--sm")}</span>
                    <div class="chapter__titles"><h2 class="card__title" id="expected-title">Expecting to meet</h2><p class="card__sub">From your plans. Each fills in once you've met.</p></div>
                </header>
                <div class="face-grid">${this.expected.map((person) => this.expectedCard(person, today))}</div>
            </section>` : "";
        morph(this.root, sectionFrame(this.trip, "People & places", html`Who you'll meet, who you met and where you went. <a class="btn btn--soft btn--small people-everyone" href="${Routes.people}">${icon("pin", "icon icon--sm")} Everyone you've met</a>`, html`
            ${leadWithExpected ? expectedCard : ""}
            <section class="card chapter">
                ${head("pin", "People", people.length ? `${people.length === 1 ? "1 person" : `${people.length} people`} met on this journey` : "A name and a detail is enough")}
                ${people.length ? html`<div class="face-grid">${people.map(({ encounter, person }) => html`<button class="face-card" type="button" data-act="encounter" data-id="${encounter.id}" data-key="${encounter.id}">
                    <span class="face__avatar face__avatar--large" style="--face:${hueOf(person.name)}" aria-hidden="true">${person.name.charAt(0).toLocaleUpperCase()}</span>
                    <strong>${person.name}</strong>
                    <small>${[encounter.context, encounter.place, when(encounter.occurredAt)].filter(Boolean).join(" · ")}</small>
                    ${encounter.followUpNote ? html`<em>${icon("arrow", "icon icon--xs")} ${encounter.followUpNote}</em>` : ""}
                </button>`)}</div>` : html`<p class="muted">For example <em>Ana - guide at the fort</em>. Meeting someone again finds the same person.</p>`}
                ${adder("person", "Name - how you met", "Add someone you met")}
            </section>
            <section class="card chapter">
                ${head("home", "Places", places.length ? `${places.length === 1 ? "1 place" : `${places.length} places`} that mattered` : "Cafés, viewpoints, the guesthouse you'd go back to")}
                ${places.length ? html`<ul class="place-list" role="list">${places.map(({ visit, place }) => html`<li data-key="${visit.id}">
                    <button class="place-row" type="button" data-act="visit" data-id="${visit.id}">
                        <span class="place-row__pin" aria-hidden="true">${icon("pin", "icon icon--sm")}</span>
                        <span class="place-row__text"><strong>${place.name}</strong><small>${[visit.context, when(visit.occurredAt)].filter(Boolean).join(" · ")}</small></span>
                    </button>
                </li>`)}</ul>` : ""}
                ${adder("place", "Place - why it mattered", "Add a place")}
            </section>
            ${leadWithExpected ? "" : expectedCard}
        `));
    }

    /** Someone from your plans, not met yet: the plan's when and where, and one tap to say you've met. */
    private expectedCard(person: ExpectedPerson, today: string): SafeHtml {
        const date = Temporal.instantToTripLocal(person.at, person.timeZone).slice(0, 10);
        const when = `${dayName(date, today)}${person.until ? ` – ${dayName(person.until, today)}` : ""}${person.allDay ? "" : ` · ${clock(person.at, person.timeZone)}`}`;
        return html`<div class="face-card face-card--expected" data-key="expected-${person.id}">
            <button class="face-card__open" type="button" data-act="plan" data-id="${person.planId}">
                <span class="face__avatar face__avatar--large is-expected" style="--face:${hueOf(person.name)}" aria-hidden="true">${person.name.charAt(0).toLocaleUpperCase()}</span>
                <strong>${person.name}</strong>
                <small>${[plainMeeting(person) ? "" : person.plan, when, person.location ? `at ${person.location}` : ""].filter(Boolean).join(" · ")}</small>
            </button>
            <button class="chip chip--met" type="button" data-act="met" data-id="${person.id}" aria-label="Met ${person.name}">${icon("check", "icon icon--xs")} Met</button>
        </div>`;
    }

    private async onSubmit(form: HTMLFormElement): Promise<void> {
        const text = formValue(form, "line").trim();
        if (!text) return;
        const { name, detail } = splitDetail(text);
        try {
            const existingPerson = this.catalog?.peopleOptions.find((person) => person.name.toLocaleLowerCase() === name.toLocaleLowerCase());
            const existingPlace = this.catalog?.placeOptions.find((place) => place.name.toLocaleLowerCase() === name.toLocaleLowerCase());
            if (form.dataset.form === "person") {
                await this.context.deps.remember.createEncounter(this.tripId, { ...(existingPerson ? { personId: existingPerson.id } : { name }), ...(detail ? { context: detail } : {}) });
            }
            else {
                await this.context.deps.remember.createPlaceVisit(this.tripId, { ...(existingPlace ? { placeId: existingPlace.id } : { name }), ...(detail ? { context: detail } : {}) });
            }
            haptic(6);
            this.context.changed();
            await this.refresh();
            this.root?.querySelector<HTMLInputElement>(`[data-form="${form.dataset.form}"] input`)?.focus();
        }
        catch (error) {
            toast(errorMessage(error), undefined, "bad");
        }
    }

    private openEncounter(encounter: Encounter, person: Person): void {
        const zone = this.trip?.timeZone;
        const body = (message = "") => html`<form class="form">
            <p class="sheet__lead">${person.phone || person.email ? [person.phone, person.email].filter(Boolean).join(" · ") : "Contact details live in People."}</p>
            <div class="field-row">
                <label class="field"><span class="field__label">When</span><input type="datetime-local" name="when" value="${Temporal.instantToTripLocal(encounter.occurredAt, zone)}"></label>
                <label class="field"><span class="field__label">Where</span><input name="place" maxlength="180" value="${encounter.place ?? ""}"></label>
            </div>
            <label class="field"><span class="field__label">How you met</span><input name="context" maxlength="500" value="${encounter.context ?? ""}"></label>
            <label class="field"><span class="field__label">Notes</span><textarea name="notes" rows="3" maxlength="1500">${encounter.notes ?? ""}</textarea></label>
            <label class="field"><span class="field__label">Follow up</span><input name="followUp" maxlength="500" placeholder="Send the photos" value="${encounter.followUpNote ?? ""}"></label>
            <p class="form__error" role="alert">${message}</p>
            <div class="sheet__actions">
                <button class="btn btn--quiet btn--danger-text" type="button" data-act="delete">Remove</button>
                <a class="btn btn--quiet" href="#/people">Contact details</a>
                <button class="btn btn--primary" type="submit">Save</button>
            </div>
        </form>`;
        openSheet({
            title: person.name,
            body: body(),
            onSubmit: async (form, sheet) => {
                try {
                    await this.context.deps.remember.updateEncounter(encounter.id, {
                        ...(encounter.revision ? { revision: encounter.revision } : {}),
                        personId: person.id,
                        occurredAtLocal: formValue(form, "when"),
                        place: formValue(form, "place"),
                        context: formValue(form, "context"),
                        notes: formValue(form, "notes"),
                        followUpNote: formValue(form, "followUp"),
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
            onAction: async (action) => {
                if (action.dataset.act !== "delete" || !(await confirmSheet(`Remove ${person.name} from this journey?`, "They stay in your People.", "Remove", true))) return false;
                await this.context.deps.remember.deleteEncounter(encounter.id as EncounterId);
                this.context.changed();
                await this.refresh();
                return true;
            },
        });
    }

    /** Met someone you were expecting: they join the people met here, with the plan's place. */
    private async meet(personId: PersonId): Promise<void> {
        const person = this.expected.find((candidate) => candidate.id === personId);
        if (!person) return;
        try {
            haptic([6, 30, 10]);
            await this.context.deps.remember.createEncounter(this.tripId, {
                personId, context: person.plan,
                ...(person.location ? { place: person.location } : {}),
            });
            this.context.changed();
            await this.refresh();
            toast(`Met ${person.name}`, undefined, "good");
        }
        catch (error) {
            toast(errorMessage(error), undefined, "bad");
        }
    }

    private openVisit(visit: PlaceVisit, place: Place): void {
        const zone = this.trip?.timeZone;
        const body = (message = "") => html`<form class="form">
            <label class="field"><span class="field__label">When</span><input type="datetime-local" name="when" value="${Temporal.instantToTripLocal(visit.occurredAt, zone)}"></label>
            <label class="field"><span class="field__label">Why it mattered</span><input name="context" maxlength="500" value="${visit.context ?? ""}"></label>
            <label class="field"><span class="field__label">Notes</span><textarea name="notes" rows="3" maxlength="1500">${visit.notes ?? ""}</textarea></label>
            <p class="form__error" role="alert">${message}</p>
            <div class="sheet__actions">
                <button class="btn btn--quiet" type="button" data-act="identity">Names & duplicates</button>
                <button class="btn btn--quiet btn--danger-text" type="button" data-act="delete">Remove</button>
                <button class="btn btn--primary" type="submit">Save</button>
            </div>
        </form>`;
        openSheet({
            title: place.name,
            body: body(),
            onSubmit: async (form, sheet) => {
                try {
                    await this.context.deps.remember.updatePlaceVisit(visit.id, {
                        ...(visit.revision ? { revision: visit.revision } : {}),
                        placeId: place.id,
                        occurredAtLocal: formValue(form, "when"),
                        context: formValue(form, "context"),
                        notes: formValue(form, "notes"),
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
            onAction: async (action) => {
                if (action.dataset.act === "identity") { void openIdentitySheet(this.context, place.id, () => this.refresh()); return true; }
                if (action.dataset.act !== "delete" || !(await confirmSheet(`Remove ${place.name}?`, "It will be removed from this journey.", "Remove", true))) return false;
                await this.context.deps.remember.deletePlaceVisit(visit.id as PlaceVisitId);
                this.context.changed();
                await this.refresh();
                return true;
            },
        });
    }

    private onClick(event: Event): void {
        const action = closestAction(event);
        if (!action || action.closest("dialog") || !this.catalog) return;
        if (action.dataset.act === "plan" && this.trip) {
            void openEventSheet(this.context, this.trip, action.dataset.id as ItineraryEventId, () => this.refresh());
            return;
        }
        if (action.dataset.act === "met") {
            void this.meet(action.dataset.id as PersonId);
            return;
        }
        if (action.dataset.act === "encounter") {
            const entry = this.catalog.encounters.find((candidate) => candidate.encounter.id === action.dataset.id);
            if (entry) this.openEncounter(entry.encounter, entry.person);
        }
        if (action.dataset.act === "visit") {
            const entry = this.catalog.places.find((candidate) => candidate.visit.id === action.dataset.id);
            if (entry) this.openVisit(entry.visit, entry.place);
        }
    }
}

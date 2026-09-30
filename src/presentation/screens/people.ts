import { Temporal, splitDetail, type RememberCatalog } from "../../application";
import type { Encounter, EncounterId, Person, Place, PlaceVisit, PlaceVisitId, Trip, TripId } from "../../domain";
import type { Screen, ScreenContext } from "../contracts";
import { closestAction, errorMessage, formValue, haptic, html, morph } from "../dom";
import { dayName } from "../format";
import { icon } from "../icons";
import { confirmSheet, emptyNote, openSheet, toast } from "../ui";
import { hueOf } from "../views/chapters";
import { adder, sectionFrame } from "./section";

/** The people you met and the places that mattered, on one journey. */
export class PeopleScreen implements Screen {
    private root: HTMLElement | null = null;
    private trip: Trip | undefined;
    private catalog: RememberCatalog | undefined;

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
        const today = Temporal.dateInTimeZone(new Date(), this.trip.timeZone);
        const when = (instant: string | undefined) => instant ? dayName(Temporal.instantToTripLocal(instant, this.trip?.timeZone).slice(0, 10), today) : "";
        const head = (glyph: "pin" | "home", title: string, sub: string) => html`<header class="chapter__head">
            <span class="chapter__medal" aria-hidden="true">${icon(glyph, "icon icon--sm")}</span>
            <div class="chapter__titles"><h2 class="card__title">${title}</h2><p class="card__sub">${sub}</p></div>
        </header>`;
        const people = this.catalog.encounters;
        const places = this.catalog.places;
        morph(this.root, sectionFrame(this.trip, "People & places", "Who you met and where you went, so they're easy to find again.", html`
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
        `));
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

    private openVisit(visit: PlaceVisit, place: Place): void {
        const zone = this.trip?.timeZone;
        const body = (message = "") => html`<form class="form">
            <label class="field"><span class="field__label">When</span><input type="datetime-local" name="when" value="${Temporal.instantToTripLocal(visit.occurredAt, zone)}"></label>
            <label class="field"><span class="field__label">Why it mattered</span><input name="context" maxlength="500" value="${visit.context ?? ""}"></label>
            <label class="field"><span class="field__label">Notes</span><textarea name="notes" rows="3" maxlength="1500">${visit.notes ?? ""}</textarea></label>
            <p class="form__error" role="alert">${message}</p>
            <div class="sheet__actions">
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

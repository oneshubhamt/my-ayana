import { recordedInstant } from "../domain/graph/record-values";
import { position as checkedPosition, type Position } from "../domain/graph/values";
import type { WritingSession } from "../domain/graph/temporal-payloads";
import { STORAGE } from "../domain/storage";
/**
 * The phone's position (HERO.md §5), at the browser's edge. Once allowed it is read by itself, at low
 * power, while Ayana is open and a journey is under way, and kept on that journey; it is never sent
 * anywhere. Ayana asks with its own card first, so the browser's prompt comes only after *Allow*, and
 * *Not now* never uses it up. Settings → Location shows the state as it really is, and a way forward.
 */
import { selectRecordingTrip, Time, type TripService, type WhereaboutsService } from "../application";
import type { Trip, TripId } from "../domain";
import { html, type SafeHtml } from "./dom";
import { icon } from "./icons";

/** Ayana's own switch (*Use my location*), and whether its card has been answered. */
const USE = STORAGE.local.location, ASKED = STORAGE.local.locationAsked;

/**
 * - `unavailable`: this browser cannot give a position.
 * - `off`: *Use my location* is off.
 * - `ask`: not asked yet, or the browser's prompt was closed without an answer.
 * - `blocked`: the browser has said no, and will not let Ayana ask again.
 * - `on`: allowed.
 */
export type LocationState = "unavailable" | "off" | "ask" | "blocked" | "on";

/** Low power: Wi-Fi and cell are plenty (sunrise moves by about a minute per 15–20 km), and a reading a few minutes old will do. */
const READING: PositionOptions = { enableHighAccuracy: false, maximumAge: 5 * 60000, timeout: 2 * 60000 };

interface Needs {
    readonly whereabouts: Pick<WhereaboutsService, "note">;
    readonly trips: Pick<TripService, "catalog">;
    /** The journey on screen, if any. */
    readonly focus: () => TripId | undefined;
    /** The screen is drawn again: its journey's sky has moved. */
    readonly redraw: () => void;
}

let needs: Needs | undefined;
/** The browser's answer, from the Permissions API: unknown where it has none (older Safari). */
let permission: PermissionState | "unknown" = "unknown";
let watching: number | undefined;
let firstReading = true;
let recorder: AbortController | undefined, releaseRecorder: (() => void) | undefined, updateVersion = 0;
const stopRecording = () => {
    if (watching !== undefined) navigator.geolocation.clearWatch(watching);
    firstReading = true; watching = undefined; recorder?.abort(); recorder = undefined; releaseRecorder?.(); releaseRecorder = undefined;
};
/** When the phone last gave a position in this visit. */
let lastReading: number | undefined;
let observedPosition: { at: number; position: Position } | undefined;
/** A recent permitted callback may geotag writing; never reuse the journey trail as a current location. */
export function writingObservation(): WritingSession {
    const milliseconds = Time.now().epochMilliseconds, first = recordedInstant({ milliseconds, zone: Time.systemTimeZone() });
    const observed = observedPosition;
    return { first, last: first, ...(locationState() === "on" && observed && milliseconds >= observed.at && milliseconds - observed.at <= 60_000 ? { position: observed.position } : {}) };
}
const listeners = new Set<() => void>();

const read = (key: string): string | null => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key: string, value: string): void => { try { localStorage.setItem(key, value); } catch { /* the choice lasts this visit */ } };
const canRead = () => typeof navigator !== "undefined" && "geolocation" in navigator;

export const locationOn = (): boolean => read(USE) !== "off";

export function locationState(): LocationState {
    if (!canRead()) return "unavailable";
    if (!locationOn()) return "off";
    if (permission === "denied") return "blocked";
    if (permission === "granted") return "on";
    // no Permissions API: allowed once a reading has come
    return lastReading !== undefined ? "on" : "ask";
}

/** Ayana's card is shown until it is answered, and only while asking can still help. */
export const shouldAsk = (): boolean => locationState() === "ask" && read(ASKED) === null;

/** When the phone last gave a position in this visit, if it has. */
export const lastReadingAt = (): number | undefined => lastReading;

export function onLocationChange(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}
const changed = () => listeners.forEach((listener) => listener());

/** Why the sky over a journey under way is not from the phone, in a few words, for the sun and moon cards. */
export function notHereBecause(): string {
    switch (locationState()) {
        case "off": return "Location is off";
        case "blocked": return "Location is blocked";
        case "ask": return "Location isn't on";
        case "unavailable": return "This browser can't share where it is";
        case "on": return "Finding where you are";
    }
}

/** The journey a reading belongs to: one under way, the one on screen if it is, else the one begun last. */
async function underWay(): Promise<Trip | undefined> {
    if (!needs) return undefined;
    const now: Temporal.Instant = Time.now();
    return selectRecordingTrip((await needs.trips.catalog("all")).items, now, needs.focus());
}

/** Reading only when allowed (never bringing the browser's prompt up by itself), switched on, on screen, and with a journey under way. */
const mayRead = () => canRead() && locationOn() && !document.hidden && (permission === "granted" || (permission === "unknown" && read(ASKED) === "yes"));

async function update(): Promise<void> {
    const version = ++updateVersion;
    const want = mayRead() && (await underWay()) !== undefined && mayRead();
    if (version !== updateVersion) return;
    if (!want) { stopRecording(); changed(); return; }
    if (recorder) return;
    const controller = new AbortController(); recorder = controller;
    const watch = async () => {
        if (controller.signal.aborted || !mayRead()) return;
        watching = navigator.geolocation.watchPosition((position) => { if (!controller.signal.aborted && mayRead()) void reading(position); }, refused, READING);
        await new Promise<void>((resolve) => { releaseRecorder = resolve; });
    };
    if (navigator.locks) void navigator.locks.request(STORAGE.trailLock, { signal: controller.signal }, watch).catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) { stopRecording(); changed(); }
    });
    else void watch();
    changed();
}

async function reading(position: GeolocationPosition): Promise<void> {
    if (!mayRead()) return;
    lastReading = Time.now().epochMilliseconds;
    try { observedPosition = { at: position.timestamp, position: checkedPosition({ latitude: position.coords.latitude, longitude: position.coords.longitude, accuracy: position.coords.accuracy }) }; }
    catch { observedPosition = undefined; }
    if (permission === "unknown" || permission === "prompt") permission = "granted";
    const trip = await underWay();
    if (trip && needs && mayRead()) {
        const { latitude, longitude, accuracy } = position.coords;
        const { kept, redraw } = await needs.whereabouts.note(trip.id, { latitude, longitude, accuracy, at: Time.instant(position.timestamp || Time.now().epochMilliseconds), timeZone: Time.systemTimeZone(), opening: firstReading });
        if (kept) firstReading = false;
        if (redraw) needs.redraw();
    }
    changed();
}

function refused(error: GeolocationPositionError): void {
    // no answer in time, or no position to be had just now: the next reading will do
    if (error.code !== error.PERMISSION_DENIED) return;
    permission = "denied";
    void update();
}

/** *Allow*: the browser's prompt, now that the person has said yes to Ayana's. */
export function askLocation(): void {
    write(ASKED, "yes");
    write(USE, "on");
    if (!canRead()) { changed(); return; }
    navigator.geolocation.getCurrentPosition(() => { permission = "granted"; void update(); }, refused, READING);
    changed();
}

/** *Not now*: the card goes; Settings can ask again. */
export function askLater(): void {
    write(ASKED, "later");
    changed();
}

/** *Use my location*, on or off. Off stops reading at once; the sky falls back to where journeys last were, and their time zones. */
export function useLocation(on: boolean): void {
    write(USE, on ? "on" : "off");
    if (!on) observedPosition = undefined;
    void update();
}

/** Starts the reading, once, for the app's life. */
export function startLocation(options: Needs): void {
    needs = options;
    const permissions = typeof navigator !== "undefined" ? navigator.permissions : undefined;
    permissions?.query({ name: "geolocation" as PermissionName }).then((status) => {
        permission = status.state;
        // the browser's answer can change in its own settings: noticed with no restart
        status.addEventListener("change", () => { permission = status.state; void update(); });
        void update();
    }, () => void update());
    if (!permissions) void update();
    document.addEventListener("visibilitychange", () => void update());
    window.addEventListener("pagehide", stopRecording);
    window.addEventListener("storage", (event) => { if (event.key === USE || event.key === ASKED) void update(); });
    window.setInterval(() => { if (!document.hidden) void update(); }, 60_000);
    // a journey may start or end, or another come into focus
    window.addEventListener("hashchange", () => void update());
    document.addEventListener("click", (event) => {
        const act = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-act^=\"location-\"]")?.dataset.act : undefined;
        if (act === "location-allow") askLocation();
        if (act === "location-later") askLater();
        if (act === "location-allow" || act === "location-later") {
            const card = (event.target as Element).closest<HTMLElement>(".location-ask");
            card?.animate?.([{ opacity: 1 }, { opacity: 0, transform: "translateY(-4px)" }], { duration: 180, easing: "ease-in" }).finished.then(() => card.remove(), () => card.remove());
            if (card && !card.animate) card.remove();
        }
    });
}

/** Ayana's own card, before anything from the browser (HERO.md §5): on Home and the journey page, until answered. */
export function locationAsk(): SafeHtml {
    if (!shouldAsk()) return html``;
    return html`<aside class="location-ask" data-key="location-ask" aria-labelledby="location-ask-title">
        ${icon("sun", "icon icon--sm")}
        <div class="location-ask__body">
            <p><strong id="location-ask-title">Let the sky follow your journey</strong> The real sky, sunrise and the moon, where you are. Read on this phone while Ayana is open, and never sent anywhere.</p>
            <div class="location-ask__actions">
                <button class="btn btn--primary btn--small" type="button" data-act="location-allow">Allow</button>
                <button class="btn btn--quiet btn--small" type="button" data-act="location-later">Not now</button>
            </div>
        </div>
    </aside>`;
}

/** How to allow location again in this browser, once it has been blocked: browsers never let a site ask twice. */
export function unblockSteps(): readonly string[] {
    const agent = navigator.userAgent, installed = matchMedia?.("(display-mode: standalone)").matches;
    if (installed) return ["Open your phone's Settings", "Find Ayana (or the browser it was added from) under Apps", "Permissions → Location → Allow"];
    if (/iPhone|iPad|iPod/.test(agent)) return ["Tap aA in the address bar", "Website Settings → Location → Allow", "If it still can't: Settings → Privacy & Security → Location Services → Safari Websites → While Using the App"];
    if (/Android/.test(agent) && /Chrome\//.test(agent)) return ["Tap the icon left of the address", "Permissions → Location → Allow"];
    if (/Firefox\//.test(agent)) return ["Click the icon left of the address", "Clear the blocked Location permission, then allow it when asked"];
    if (/Chrome\/|Edg\//.test(agent)) return ["Click the icon left of the address", "Site settings → Location → Allow"];
    if (/Safari\//.test(agent)) return ["Safari → Settings for This Website", "Location → Allow"];
    return ["Open this browser's settings for this site", "Allow Location"];
}

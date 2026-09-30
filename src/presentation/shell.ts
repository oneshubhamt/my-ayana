import { CAPTURE_KINDS, Routes, Temporal, captureAs, parseCapture, type CaptureIntent, type CaptureKind, type ResolvedRoute } from "../application";
import type { AppDependencies, CaptureTarget, Screen, ScreenContext, ThingsProgress } from "./contracts";
import { closestAction, errorMessage, haptic, html, morph, reducedMotion, type SafeHtml, transition } from "./dom";
import { dayName, localClock } from "./format";
import { icon, type IconName } from "./icons";
import { DocumentsScreen, PeopleDirectoryScreen } from "./screens/directory";
import { HomeScreen } from "./screens/home";
import { JournalScreen } from "./screens/journal";
import { PeopleScreen } from "./screens/people";
import { RhythmScreen } from "./screens/rhythm";
import { InboxScreen } from "./screens/inbox";
import { JourneysScreen } from "./screens/journeys";
import { SettingsScreen } from "./screens/settings";
import { FOCUS_GUIDE_KEY, GuideScreen } from "./screens/guide";
import { ThingsScreen } from "./screens/things";
import { TripScreen } from "./screens/trip";
import { tripHue } from "./sky";
import { dismissTip, setToastHost, toast } from "./ui";

const KIND_WORDS: Readonly<Record<CaptureKind, { label: string; icon: IconName }>> = {
    thing: { label: "Pack", icon: "bag" },
    task: { label: "To do", icon: "task" },
    event: { label: "Plan", icon: "calendar" },
    expense: { label: "Spend", icon: "wallet" },
    note: { label: "Note", icon: "note" },
};

const EXAMPLES = ["charger", "3 t-shirts", "₹450 taxi", "dinner 8pm tomorrow", "call the bank friday"];

const SNAPSHOT_DELAY_MS = 4000;

/** Hosts the screens, the "+" bar and the toasts. */
export class AppShell {
    private stage!: HTMLElement;
    private dock!: HTMLElement;
    private hint!: HTMLElement;
    private input!: HTMLInputElement;
    private screen: Screen | null = null;
    private route: ResolvedRoute | null = null;
    private target: CaptureTarget | undefined;
    private chosenTarget: CaptureTarget | null | undefined;
    private forcedKind: CaptureKind | undefined;
    private afterCapture: (() => Promise<void>) | undefined;
    private snapshotTimer = 0;
    private mounting = false;
    private bag!: HTMLAnchorElement;
    /** Where each journey's belongings stood when last seen, for the bag's ring. */
    private readonly progress = new Map<string, ThingsProgress>();
    private trips: CaptureTarget[] = [];

    private readonly context: ScreenContext = {
        deps: this.deps,
        setCaptureTarget: (target, things) => {
            this.target = target;
            if (target && things) this.progress.set(target.id, things);
            this.paintBag();
            // While the next screen is being built off stage, the hue waits to change with it.
            if (!this.mounting) this.applyHue();
            this.chosenTarget = undefined;
            this.paintHint();
        },
        changed: () => this.scheduleSnapshot(),
        prefillCapture: (text, onSaved) => {
            this.afterCapture = onSaved;
            this.input.value = text;
            this.input.focus();
            this.paintHint();
        },
    };

    constructor(private readonly deps: AppDependencies) {}

    mount(): void {
        const root = document.querySelector<HTMLElement>("#app");
        if (!root) throw new Error("Missing #app root.");
        morph(root, html`
            <a class="skip" href="#main">Skip to content</a>
            <main id="main" class="stage" data-stage tabindex="-1"></main>
            <div class="dock-wrap">
                <div class="capture-hint" data-capture-hint hidden></div>
                <nav class="dock" aria-label="Main">
                    <a class="dock__btn" href="#/" data-nav="home" aria-label="Home">${icon("home")}</a>
                    <form class="capture" data-capture autocomplete="off">
                        <span class="capture__plus" aria-hidden="true">${icon("plus")}</span>
                        <input class="capture__input" name="capture" maxlength="1200" placeholder="Add anything…" aria-label="Add anything: a thing to pack, a plan, a to-do, spending or a note" enterkeyhint="done" data-capture-input>
                        <button class="capture__go" type="submit" aria-label="Add">${icon("arrow")}</button>
                    </form>
                    <a class="dock__btn dock__bag" href="#/things" data-nav="things" data-bag aria-label="Your things">
                        <svg class="dock__ring" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22.5" pathLength="100"/></svg>
                        ${icon("bag")}
                    </a>
                </nav>
            </div>
            <div class="toasts" data-toasts aria-live="polite"></div>
            <div class="visually-hidden" aria-live="polite" data-announcer></div>`);
        this.stage = root.querySelector<HTMLElement>("[data-stage]")!;
        this.dock = root.querySelector<HTMLElement>(".dock-wrap")!;
        this.hint = root.querySelector<HTMLElement>("[data-capture-hint]")!;
        this.input = root.querySelector<HTMLInputElement>("[data-capture-input]")!;
        this.bag = root.querySelector<HTMLAnchorElement>("[data-bag]")!;
        setToastHost(root.querySelector<HTMLElement>("[data-toasts]")!);
        this.bindCapture(root);
        // A tip closes for good, wherever it is.
        document.addEventListener("click", (event) => {
            const button = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-act="tip-close"]') : null;
            if (!button?.dataset.tip) return;
            event.stopPropagation();
            dismissTip(button.dataset.tip);
            const card = button.closest<HTMLElement>(".tip");
            if (!card) return;
            card.animate?.([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-4px)" }], { duration: reducedMotion() ? 0 : 180, easing: "ease-in" }).finished.then(() => card.remove(), () => card.remove());
            if (!card.animate) card.remove();
        }, true);
        // "How it works" links open the guide at their part.
        document.addEventListener("click", (event) => {
            const link = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-guide]") : null;
            if (!link?.dataset.guide) return;
            try { sessionStorage.setItem(FOCUS_GUIDE_KEY, link.dataset.guide); }
            catch { /* The guide opens at the top. */ }
        }, true);
        // iOS shows :active (the pressed look) only once a page listens for touches.
        document.addEventListener("touchstart", () => undefined, { passive: true });
        this.stillWhenHidden();
        this.deps.router.start((route) => { void this.show(route); });
        void this.deps.storage.check();
        window.setTimeout(() => this.whenIdle(() => this.deps.safety.capture()), 1500);
        window.addEventListener("pagehide", () => { void this.deps.safety.capture().catch(() => undefined); });
    }

    private async show(route: ResolvedRoute): Promise<void> {
        const previous = this.route;
        this.route = route;
        const screen = this.screenFor(route);
        const next = document.createElement("div");
        next.className = "screen";
        next.dataset.screen = route.name;
        const depth = (name: ResolvedRoute["name"] | undefined) => name === "home" ? 0 : name === "trip" ? 1 : name === "trip-section" ? 2 : 1;
        const forward = depth(route.name) >= depth(previous?.name);
        document.documentElement.dataset.nav = forward ? "forward" : "back";
        // The next screen is built and filled first, while the current one stays live;
        // only then does the transition run, so it plays without waiting on anything.
        this.mounting = true;
        let failure: unknown;
        try { await screen.mount(next); }
        catch (error) { failure = error; }
        finally { this.mounting = false; }
        if (this.route !== route) return;
        const arrive = () => {
            this.applyHue();
            this.stage.replaceChildren(next);
            // Current as soon as it is on stage, not when the animation ends.
            this.screen = screen;
            if (failure) morph(next, html`<div class="page"><div class="empty"><p class="empty__title">Something went wrong</p><p class="empty__body">${errorMessage(failure)}</p><a class="btn btn--soft" href="#/">Go home</a></div></div>`);
            // Arrive already in place, so nothing jumps once the transition ends.
            window.scrollTo({ top: 0 });
            screen.settled?.();
        };
        if (previous) await transition(arrive);
        else {
            // The very first screen has nothing to transition from; it simply arrives.
            arrive();
            performance.mark?.("ayana:first-screen");
            if (!reducedMotion()) {
                next.classList.add("is-arriving");
                const done = (event: AnimationEvent) => {
                    if (event.target !== next) return;
                    next.classList.remove("is-arriving");
                    next.removeEventListener("animationend", done);
                };
                next.addEventListener("animationend", done);
            }
        }
        this.markCurrent();
        if (previous) next.querySelector<HTMLElement>("[data-focus-target]")?.focus({ preventScroll: true });
        document.title = this.titleFor(route, next);
    }

    /** A sky out of view stops moving; nothing is drawn for it until it scrolls back. */
    private stillWhenHidden(): void {
        if (typeof IntersectionObserver !== "function") return;
        const watcher = new IntersectionObserver((entries) => {
            entries.forEach((entry) => entry.target.classList.toggle("is-still", !entry.isIntersecting));
        });
        let queued = false;
        const scan = () => {
            queued = false;
            this.stage.querySelectorAll(".hero").forEach((hero) => watcher.observe(hero));
        };
        new MutationObserver(() => {
            if (queued) return;
            queued = true;
            requestAnimationFrame(scan);
        }).observe(this.stage, { childList: true, subtree: true });
    }

    /**
     * The bag follows what you're doing: with a journey in focus it opens that journey's
     * things, at the moment that fits now; otherwise it opens your things. A thin ring
     * shows how far that moment has come.
     */
    private paintBag(): void {
        if (!this.bag) return;
        const target = this.target;
        const href = target ? Routes.tripSection(target.id, "things") : Routes.things;
        if (this.bag.getAttribute("href") !== href) this.bag.setAttribute("href", href);
        this.bag.setAttribute("aria-label", target ? `Things for ${target.name}` : "Your things");
        const things = target ? this.progress.get(target.id) : undefined;
        // Nothing done yet shows no ring at all, so it never reads as a notification dot.
        const share = things && things.total > 0 && things.done > 0 ? things.done / things.total : undefined;
        this.bag.classList.toggle("has-ring", share !== undefined);
        if (share !== undefined) this.bag.style.setProperty("--done", String(Math.round(share * 100)));
        this.markCurrent();
    }

    private markCurrent(): void {
        const route = this.route;
        const target = this.target;
        this.dock?.querySelectorAll<HTMLElement>("[data-nav]").forEach((link) => {
            const current = link.dataset.nav === "things"
                ? route?.name === "things" || (route?.name === "trip-section" && route.section === "things" && route.tripId === target?.id)
                : link.dataset.nav === route?.name;
            if (current) link.setAttribute("aria-current", "page");
            else link.removeAttribute("aria-current");
        });
    }

    private applyHue(): void {
        const root = document.documentElement;
        if (this.target) root.style.setProperty("--hue", String(tripHue(this.target.id)));
        else root.style.removeProperty("--hue");
    }

    private screenFor(route: ResolvedRoute): Screen {
        switch (route.name) {
            case "home": return new HomeScreen(this.context);
            case "journeys": return new JourneysScreen(this.context);
            case "things": return new ThingsScreen(this.context);
            case "settings": return new SettingsScreen(this.context);
            case "inbox": return new InboxScreen(this.context);
            case "trip": return new TripScreen(this.context, route.tripId);
            case "trip-section":
                return route.section === "things" ? new TripScreen(this.context, route.tripId, "things")
                    : route.section === "journal" ? new JournalScreen(this.context, route.tripId)
                    : route.section === "rhythm" ? new RhythmScreen(this.context, route.tripId)
                    : new PeopleScreen(this.context, route.tripId);
            case "people": return new PeopleDirectoryScreen(this.context);
            case "documents": return new DocumentsScreen(this.context);
            case "guide": return new GuideScreen(this.context);
        }
    }

    private titleFor(route: ResolvedRoute, root: HTMLElement): string {
        const heading = root.querySelector("[data-focus-target]")?.textContent?.trim();
        return route.name === "home" || !heading ? "Ayana" : `${heading} · Ayana`;
    }

    // ------------------------------------------------------------ the "+" bar

    private activeTarget(): CaptureTarget | undefined {
        return this.chosenTarget === null ? undefined : this.chosenTarget ?? this.target;
    }

    private intent(): CaptureIntent | undefined {
        const text = this.input.value;
        const target = this.activeTarget();
        const context = { now: new Date(), timeZone: target?.timeZone ?? Temporal.systemTimeZone() };
        if (!text.trim()) return undefined;
        return this.forcedKind ? captureAs(text, this.forcedKind, context) : parseCapture(text, context);
    }

    private describe(intent: CaptureIntent): SafeHtml {
        const target = this.activeTarget();
        const zone = target?.timeZone ?? Temporal.systemTimeZone();
        switch (intent.kind) {
            case "thing":
                if (intent.items && intent.items.length > 1 || intent.group) {
                    const names = (intent.items ?? []).map((item) => `${item.quantity ? `${item.quantity} ` : ""}${item.name.toLocaleLowerCase()}${item.maybe ? "?" : ""}`);
                    return html`<strong>${intent.group ?? `${names.length} things`}</strong><small>${names.join(", ")}</small>`;
                }
                return html`<strong>${intent.text}</strong>${intent.maybe ? html`<small>maybe</small>` : ""}${intent.note ? html`<small>${intent.note}</small>` : ""}${intent.quantity ? ` × ${intent.quantity}` : ""}${intent.category ? html`<small>${intent.category}</small>` : ""}`;
            case "expense":
                if (intent.planned) {
                    const today = Temporal.dateInTimeZone(new Date(), zone);
                    return html`<strong>${intent.text}</strong>${intent.amount !== undefined ? html`<small>${new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(intent.amount)}</small>` : ""}${intent.when ? html`<small>by ${dayName(intent.when.slice(0, 10), today)}</small>` : ""}`;
                }
                return html`<strong>${intent.amount !== undefined ? new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(intent.amount) : "?"}</strong> ${intent.text}${intent.category ? html`<small>${intent.category}</small>` : ""}`;
            case "event":
            case "task": {
                if (!intent.when) return html`<strong>${intent.text}</strong>${intent.kind === "event" ? html`<small>add a time, e.g. “8pm”</small>` : ""}`;
                const [date = "", time = "12:00"] = intent.when.split("T");
                const [hour = 12, minute = 0] = time.split(":").map(Number);
                const today = Temporal.dateInTimeZone(new Date(), zone);
                return html`<strong>${intent.text}</strong><small>${dayName(date, today)}${intent.hasTime ? ` · ${localClock(hour, minute)}` : ""}</small>`;
            }
            case "note":
                return html`<strong>${intent.text.length > 48 ? `${intent.text.slice(0, 48)}…` : intent.text}</strong>`;
        }
    }

    private destination(intent: CaptureIntent | undefined): string {
        const target = this.activeTarget();
        if (target) return target.name;
        return intent?.kind === "thing" ? "Your things" : "Inbox";
    }

    private paintHint(): void {
        if (!this.hint) return;
        const focused = document.activeElement === this.input;
        const intent = this.intent();
        if (!focused && !intent) {
            this.hint.hidden = true;
            return;
        }
        this.hint.hidden = false;
        if (!intent) {
            morph(this.hint, html`<p class="capture-hint__examples">Try ${EXAMPLES.map((example, index) => html`${index ? " · " : ""}<button type="button" class="link" data-act="example" data-text="${example}">${example}</button>`)} · <a class="link" href="#/guide" data-guide="capture">more</a></p>
                ${this.target || this.trips.length ? html`<button class="capture-hint__to" type="button" data-act="target">${icon("route", "icon icon--xs")} ${this.destination(undefined)}</button>` : ""}`);
            return;
        }
        const base = KIND_WORDS[intent.kind];
        const kind = intent.planned ? { ...base, label: "To pay" }
            : intent.beforeTrip ? { ...base, label: "Before you go" }
            : intent.acquired ? { ...base, label: "Bought here" }
            : intent.toGet || intent.items?.some((item) => item.toGet) ? { ...base, label: "To get" }
            : base;
        morph(this.hint, html`
            <div class="capture-hint__guess" data-kind="${intent.kind}">
                <span class="capture-hint__icon">${icon(kind.icon)}</span>
                <span class="capture-hint__what"><span class="capture-hint__kind">${kind.label}</span>${this.describe(intent)}</span>
                <button class="capture-hint__to" type="button" data-act="target" aria-label="Change where this goes">${icon("route", "icon icon--xs")} ${this.destination(intent)}</button>
            </div>
            <div class="capture-hint__kinds" role="radiogroup" aria-label="Save as">
                ${CAPTURE_KINDS.map((option) => html`<button class="chip chip--kind ${option === intent.kind ? "is-on" : ""}" type="button" role="radio" aria-checked="${option === intent.kind ? "true" : "false"}" data-act="kind" data-kind="${option}">${KIND_WORDS[option].label}</button>`)}
            </div>`);
    }

    private async cycleTarget(): Promise<void> {
        const catalog = await this.deps.trips.catalog("all");
        this.trips = catalog.items;
        const options: Array<CaptureTarget | null> = [...this.trips, null];
        const current = this.activeTarget();
        const index = options.findIndex((option) => (option?.id ?? null) === (current?.id ?? null));
        this.chosenTarget = options[(index + 1) % options.length] ?? null;
        haptic(4);
        this.paintHint();
    }

    private bindCapture(root: HTMLElement): void {
        const form = root.querySelector<HTMLFormElement>("[data-capture]")!;
        this.input.addEventListener("input", () => {
            if (!this.input.value.trim()) this.forcedKind = undefined;
            this.paintHint();
        });
        this.input.addEventListener("focus", () => { document.documentElement.dataset.capturing = ""; this.paintHint(); });
        this.input.addEventListener("blur", () => {
            window.setTimeout(() => {
                if (this.hint.contains(document.activeElement) || document.activeElement === this.input) return;
                delete document.documentElement.dataset.capturing;
                this.paintHint();
            }, 120);
        });
        this.input.addEventListener("keydown", (event) => {
            if (event.key === "Escape") { this.input.value = ""; this.forcedKind = undefined; this.input.blur(); }
        });
        // Keep focus in the input when tapping hint buttons.
        this.hint.addEventListener("pointerdown", (event) => { if (closestAction(event)) event.preventDefault(); });
        this.hint.addEventListener("click", (event) => {
            const action = closestAction(event);
            if (!action) return;
            if (action.dataset.act === "kind") { this.forcedKind = action.dataset.kind as CaptureKind; haptic(4); this.paintHint(); }
            if (action.dataset.act === "example") { this.input.value = action.dataset.text ?? ""; this.paintHint(); }
            if (action.dataset.act === "target") void this.cycleTarget();
            this.input.focus();
        });
        form.addEventListener("submit", (event) => {
            event.preventDefault();
            void this.save();
        });
    }

    private async save(): Promise<void> {
        const intent = this.intent();
        if (!intent) { this.input.focus(); return; }
        const original = this.input.value;
        const target = this.activeTarget();
        try {
            const outcome = await this.deps.capture.save(intent, target?.id, original);
            haptic([6, 30, 10]);
            this.input.value = "";
            this.forcedKind = undefined;
            this.paintHint();
            const after = this.afterCapture;
            this.afterCapture = undefined;
            await after?.();
            toast(outcome.label, outcome.tripId && this.route?.name !== "trip"
                ? { label: "Open", run: () => this.deps.router.go(Routes.trip(outcome.tripId ?? "")) }
                : undefined, "good");
            this.scheduleSnapshot();
            await this.screen?.refresh();
        }
        catch (error) {
            toast(errorMessage(error), undefined, "bad");
        }
    }

    private scheduleSnapshot(): void {
        window.clearTimeout(this.snapshotTimer);
        this.snapshotTimer = window.setTimeout(() => this.whenIdle(() => this.deps.safety.capture()), SNAPSHOT_DELAY_MS);
    }

    /** Background work waits for a quiet moment, so it never lands in the middle of a gesture or an animation. */
    private whenIdle(work: () => Promise<unknown>): void {
        const run = () => { void work().catch(() => undefined); };
        if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(run, { timeout: 3000 });
        else window.setTimeout(run, 0);
    }
}


import { EverydayScreen } from "./screens/everyday";
import { initializePreferences, PREFERENCES_EVENT } from "./preferences";
import { type ResolvedRoute, Routes, Time } from "../application";
import { startHeroes } from "./hero/live";
import { startLocation, writingObservation } from "./location";
import type { AppDependencies, CaptureTarget, Screen, ScreenContext } from "./contracts";
import { CaptureBar } from "./capture-bar";
import { SHORTCUTS, SHORTCUT_EVENT, shortcut, type JourneyMarks, type ShortcutChoice } from "./shortcut";
import { attachSwitcher, offerSwitcherTip } from "./switcher";
import { MOTION, cascade, errorMessage, html, morph, reducedMotion, transition } from "./dom";
import { icon } from "./icons";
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
import { dismissTip, setToastHost } from "./ui";


const SNAPSHOT_DELAY_MS = 4000;

/** Hosts the screens, the "+" bar and the toasts. */
export class AppShell {
    private stage!: HTMLElement;
    private dock!: HTMLElement;
    private capture!: CaptureBar;
    private screen: Screen | null = null;
    private route: ResolvedRoute | null = null;
    private target: CaptureTarget | undefined;
    private snapshotTimer = 0;
    private mounting = false;
    private preferenceRevision = 0;
    /** Journeys opened from Home during this visit: their cards arrive one after another only the first time. */
    private readonly entered = new Set<string>();
    private bag!: HTMLAnchorElement;
    /** What each journey showed on the shortcut when last seen: its ring or its dot. */
    private readonly marks = new Map<string, JourneyMarks>();
    /** With nothing in focus, the journal shortcut opens the most recent journey's journal. */
    private recent: CaptureTarget | null | undefined;

    private readonly context: ScreenContext = {
        deps: this.deps,
        setCaptureTarget: (target, marks) => {
            this.target = target;
            if (target && marks) this.marks.set(target.id, marks);
            this.paintShortcut();
            // While the next screen is being built off stage, the hue waits to change with it.
            if (!this.mounting) this.applyHue();
            this.capture.setTarget(target);
        },
        changed: () => this.scheduleSnapshot(),
        prefillCapture: (text, onSaved) => this.capture.prefill(text, onSaved),
    };

    constructor(private readonly deps: AppDependencies) {}

    async mount(): Promise<void> {
        await initializePreferences(this.deps.settings, this.deps.grouping);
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
                        <button class="capture__plus" type="button" data-act="plus" aria-label="Add something">${icon("plus")}</button>
                        <input class="capture__input" name="capture" maxlength="1200" placeholder="Add anything…" aria-label="Add or ask anything: a thing to pack, a plan, a to-do, spending, someone met or to meet, an intention, a habit or a note; or a question, or where to go" enterkeyhint="done" data-capture-input>
                        <button class="capture__go" type="submit" aria-label="Add">${icon("arrow")}</button>
                    </form>
                    <a class="dock__btn dock__bag" href="#/things" data-nav="shortcut" data-bag aria-label="Your things">
                        <svg class="dock__ring" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22.5" pathLength="100"/></svg>
                        <span class="dock__glyph" data-shortcut-glyph>${icon("bag")}</span>
                        <i class="dock__dot" aria-hidden="true"></i>
                    </a>
                </nav>
            </div>
            <div class="toasts" data-toasts aria-live="polite"></div>
            <div class="visually-hidden" aria-live="polite" data-announcer></div>`);
        this.stage = root.querySelector<HTMLElement>("[data-stage]")!;
        this.dock = root.querySelector<HTMLElement>(".dock-wrap")!;
        this.bag = root.querySelector<HTMLAnchorElement>("[data-bag]")!;
        window.addEventListener(SHORTCUT_EVENT, () => this.paintShortcut());
        window.addEventListener(PREFERENCES_EVENT, () => { this.preferenceRevision++; void this.screen?.refresh(); });
        const dock = root.querySelector<HTMLElement>(".dock")!;
        attachSwitcher(this.bag, dock);
        offerSwitcherTip(dock, this.bag);
        setToastHost(root.querySelector<HTMLElement>("[data-toasts]")!);
        this.capture = new CaptureBar(this.deps, {
            refresh: async () => { await this.screen?.refresh(); },
            changed: () => this.scheduleSnapshot(),
            onJourneyPage: () => this.route?.name === "trip",
        }, root);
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
        this.forKeyboardAndMouse();
        this.stillWhenHidden();
        startHeroes(this.stage);
        this.deps.remember.observeWritingWith(writingObservation);
        startLocation({
            whereabouts: this.deps.whereabouts,
            trips: this.deps.trips,
            focus: () => (this.route && "tripId" in this.route ? this.route.tripId : undefined),
            redraw: () => { void this.screen?.refresh(); },
        });
        this.deps.router.start((route) => { void this.show(route); });
        void this.deps.storage.check();
        window.setTimeout(() => this.whenIdle(() => this.deps.maintenance.warm()), 300);
        window.setTimeout(() => this.whenIdle(() => this.deps.safety.capture()), 1500);
        window.setTimeout(() => this.whenIdle(() => this.deps.maintenance.run()), 30_000);
        window.addEventListener("pagehide", () => { void this.deps.safety.capture().catch(() => undefined); });
    }

    private async show(route: ResolvedRoute): Promise<void> {
        const previous = this.route;
        this.route = route;
        // Journeys may have come or gone; the journal shortcut looks again when it needs to.
        this.recent = undefined;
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
        const preferencesAtMount = this.preferenceRevision;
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
            // A committed preference may have refreshed the previous screen while this
            // one was being prepared or waiting for its transition callback.
            if (!failure && preferencesAtMount !== this.preferenceRevision) void screen.refresh();
            if (failure) morph(next, html`<div class="page"><div class="empty"><p class="empty__title">Something went wrong</p><p class="empty__body">${errorMessage(failure)}</p><a class="btn btn--soft" href="#/">Go home</a></div></div>`);
            // Arrive already in place, so nothing jumps once the transition ends.
            window.scrollTo({ top: 0 });
            screen.settled?.();
            // Entering a journey from Home, its first cards arrive one after another.
            if (previous?.name === "home" && route.name === "trip" && !failure && !this.entered.has(route.tripId)) {
                this.entered.add(route.tripId);
                cascade([...next.querySelectorAll(".chapter")]);
            }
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

    /**
     * Desktop and tablet manners: "/" jumps to the + bar; arrow keys walk a row of days or
     * parts; a mouse wheel scrolls the rows that scroll sideways; icon-only buttons name
     * themselves when hovered.
     */
    private forKeyboardAndMouse(): void {
        const typing = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
        document.addEventListener("keydown", (event) => {
            if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
            if (event.key === "/" && !typing(event.target) && !document.querySelector("dialog[open]:not(.is-closing)")) {
                event.preventDefault();
                // A sheet on its way out still holds the page for a moment; focus once it's gone.
                if (document.querySelector("dialog.is-closing")) window.setTimeout(() => this.capture.focus(), 240);
                else this.capture.focus();
                return;
            }
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
            const current = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>(".ribbon__day, .chapters__item, .segmented__item, .tile__link") : null;
            if (!current?.parentElement) return;
            const kind = [...current.classList].find((name) => /^(ribbon__day|chapters__item|segmented__item|tile__link)$/.test(name)) ?? "";
            const scope = kind === "tile__link" ? current.closest(".tiles") : current.parentElement;
            const row = [...(scope?.querySelectorAll<HTMLElement>(`.${kind}`) ?? [])];
            const next = row[row.indexOf(current) + (event.key === "ArrowRight" ? 1 : -1)];
            if (next) { event.preventDefault(); next.focus(); next.scrollIntoView({ block: "nearest", inline: "nearest" }); }
        });
        // A mouse wheel only scrolls up and down; over a row that scrolls sideways, it scrolls the row.
        document.addEventListener("wheel", (event) => {
            if (event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
            // Trackpads already scroll sideways; only a wheel's notches (whole, large steps) are turned.
            const wheel = event.deltaMode !== 0 || (Number.isInteger(event.deltaY) && Math.abs(event.deltaY) >= 40);
            if (!wheel) return;
            let element = event.target instanceof Element ? event.target : null;
            while (element && element !== document.body) {
                if (element instanceof HTMLElement && element.scrollWidth > element.clientWidth + 1 && /(auto|scroll)/.test(getComputedStyle(element).overflowX)) {
                    const room = event.deltaY > 0 ? element.scrollWidth - element.clientWidth - element.scrollLeft : element.scrollLeft;
                    // At either end, the page scrolls on as usual.
                    if (room <= 0) return;
                    event.preventDefault();
                    element.scrollLeft += event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
                    return;
                }
                element = element.parentElement;
            }
        }, { passive: false });
        document.addEventListener("mouseover", (event) => {
            const button = event.target instanceof Element ? event.target.closest<HTMLElement>(".icon-btn, .dock__btn, .capture__plus, .capture__go, .topbar__back") : null;
            const label = button?.getAttribute("aria-label");
            if (button && label && !button.hasAttribute("title")) button.title = label;
        });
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
     * The shortcut follows what you're doing: with a journey in focus it opens that journey's
     * chosen part (things at the moment that fits, its people, or its journal and rhythm);
     * otherwise that part's view across journeys. A thin ring shows how far things or today's
     * habits have come; a dot, that someone is expected today.
     */
    private paintShortcut(): void {
        if (!this.bag) return;
        const choice = shortcut();
        const meta = SHORTCUTS.find((option) => option.choice === choice) ?? SHORTCUTS[0]!;
        const target = this.target;
        if (this.bag.dataset.choice !== choice) {
            const first = this.bag.dataset.choice === undefined;
            this.bag.dataset.choice = choice;
            const glyph = this.bag.querySelector<HTMLElement>("[data-shortcut-glyph]");
            if (glyph) {
                glyph.innerHTML = icon(meta.icon).value;
                // Switched: the new icon turns into place.
                if (!first && !reducedMotion()) glyph.animate([{ transform: "rotate(-120deg) scale(.5)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 380, easing: MOTION.spring });
            }
        }
        const href = this.shortcutHref(choice, target);
        if (this.bag.getAttribute("href") !== href) this.bag.setAttribute("href", href);
        const across: Record<ShortcutChoice, string> = { things: "Your things", people: "Everyone you've met", journal: "Journeys", inbox: "Inbox" };
        const opens = choice === "inbox" ? undefined : target ?? (choice === "journal" ? this.recent ?? undefined : undefined);
        this.bag.setAttribute("aria-label", opens ? `${meta.label} for ${opens.name}` : across[choice]);
        const marks = target ? this.marks.get(target.id) : undefined;
        const progress = choice === "things" ? marks?.things : choice === "journal" ? marks?.habits : undefined;
        // Nothing done yet shows no ring at all, so it never reads as a notification dot.
        const share = progress && progress.total > 0 && progress.done > 0 ? progress.done / progress.total : undefined;
        this.bag.classList.toggle("has-ring", share !== undefined);
        if (share !== undefined) this.bag.style.setProperty("--done", String(Math.round(share * 100)));
        // Someone expected today is a real reminder, so here a dot is honest.
        this.bag.classList.toggle("has-dot", choice === "people" && Boolean(marks?.expectedToday));
        if (choice === "journal" && !target && this.recent === undefined) void this.findRecent();
        this.markCurrent();
    }

    private shortcutHref(choice: ShortcutChoice, target: CaptureTarget | undefined): string {
        if (choice === "inbox") return Routes.inbox;
        if (choice === "things") return target ? Routes.tripSection(target.id, "things") : Routes.things;
        if (choice === "people") return target ? Routes.tripSection(target.id, "people") : Routes.people;
        const trip = target ?? this.recent ?? undefined;
        return trip ? Routes.tripSection(trip.id, "journal") : Routes.journeys;
    }

    /** The journey most recently begun, for the journal shortcut when nothing is in focus. */
    private async findRecent(): Promise<void> {
        this.recent = null;
        try {
            const { items } = await this.deps.trips.catalog("all");
            const today = Time.iso(Time.now()).slice(0, 10);
            const begun = items.filter((trip) => trip.startDate && trip.startDate <= today);
            const pick = (begun.length ? begun : items).sort((a, b) => (b.startDate ?? "").localeCompare(a.startDate ?? ""))[0];
            this.recent = pick ? { id: pick.id, name: pick.name, timeZone: pick.timeZone } : null;
        }
        catch {
            this.recent = null;
        }
        this.paintShortcut();
    }

    private markCurrent(): void {
        const route = this.route;
        const href = this.bag?.getAttribute("href") ?? "";
        this.dock?.querySelectorAll<HTMLElement>("[data-nav]").forEach((link) => {
            const current = link.dataset.nav === "shortcut" ? location.hash === href : link.dataset.nav === route?.name;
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
            case "everyday": return new EverydayScreen(this.context);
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

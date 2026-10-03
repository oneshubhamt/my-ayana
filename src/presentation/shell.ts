import { CAPTURE_KINDS, MOST_CANDIDATES, READER_ENGINES, Routes, Temporal, indexRecords, latticeEngine, rememberCorrections, settle, type Act, type Kept, type Meaning, type RecordsIndex, type ActCandidate, type Answer, type Ask, type CaptureContext, type CaptureIntent, type CaptureKind, type LineReading, type ResolvedRoute, type SettledReading } from "../application";
import type { AppDependencies, CaptureTarget, Screen, ScreenContext } from "./contracts";
import { SHORTCUTS, SHORTCUT_EVENT, shortcut, type JourneyMarks, type ShortcutChoice } from "./shortcut";
import { attachSwitcher, offerSwitcherTip } from "./switcher";
import { MOTION, cascade, closestAction, errorMessage, haptic, html, morph, reducedMotion, type SafeHtml, transition } from "./dom";
import { dateRange, dayName, localClock } from "./format";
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
import { loadMeaning } from "./meaning-loader";
import { learningChoice } from "./learning-choice";
import { readerChoice } from "./reader-choice";
import { applyGroupingChoice } from "./grouping-choice";
import { tripHue } from "./sky";
import { ASK_LOADING, ASK_WITHOUT_JOURNEY, answerView, goView, whereTo, type AskView } from "./views/answers";
import { FOCUS_CHAPTER_KEY } from "./views/chapters";
import { actView, pickList, todayIn } from "./views/acts";
import { KIND_WORDS } from "./kinds";
import { dismissTip, setToastHost, toast } from "./ui";


const EXAMPLES = ["charger", "3 t-shirts", "₹450 taxi", "dinner 8pm tomorrow", "meet Ravi friday 5pm", "stretch daily"];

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
    /** The lines you corrected, by shape, with *Learn from my corrections* on: read again as you kept them. */
    private remembered: ReadonlyMap<string, CaptureKind> | undefined;
    /** The last answer to a question in the bar, for the words and journey it was asked about. */
    private answered: { readonly key: string; readonly answer: Answer | undefined } | undefined;
    private readonly habits = new Map<string, readonly string[]>();
    /** The journey's records by name, read each time the bar opens, and their index for the reader. */
    private readonly kept = new Map<string, readonly Kept[]>();
    /** Your things with their groups: the examples new things are grouped by. */
    private examples: readonly { readonly name: string; readonly category?: string }[] = [];
    /** Their names, made once as they arrive, so the reader's knowledge of them is made once too. */
    private exampleNames: readonly string[] = [];
    private indexed: { readonly key: string; readonly kept: readonly Kept[]; readonly meaning: Meaning | undefined; readonly index: RecordsIndex } | undefined;
    private meaning: Meaning | undefined;
    /** An act on something kept ("packed charger"), the records it could mean, and the one picked. */
    private acting: { readonly key: string; readonly act: Act; candidates?: readonly ActCandidate[]; picked?: number } | undefined;
    /** The other reading, once tapped: it holds while the words stay the same. */
    private chosenReading: { readonly text: string; readonly intent: CaptureIntent } | undefined;
    private afterCapture: (() => Promise<void>) | undefined;
    private snapshotTimer = 0;
    private mounting = false;
    /** Journeys opened from Home during this visit: their cards arrive one after another only the first time. */
    private readonly entered = new Set<string>();
    private bag!: HTMLAnchorElement;
    /** What each journey showed on the shortcut when last seen: its ring or its dot. */
    private readonly marks = new Map<string, JourneyMarks>();
    /** With nothing in focus, the journal shortcut opens the most recent journey's journal. */
    private recent: CaptureTarget | null | undefined;
    private trips: CaptureTarget[] = [];

    private readonly context: ScreenContext = {
        deps: this.deps,
        setCaptureTarget: (target, marks) => {
            this.target = target;
            if (target && marks) this.marks.set(target.id, marks);
            this.paintShortcut();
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

    constructor(private readonly deps: AppDependencies) {
        applyGroupingChoice(deps.grouping);
    }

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
        this.hint = root.querySelector<HTMLElement>("[data-capture-hint]")!;
        this.input = root.querySelector<HTMLInputElement>("[data-capture-input]")!;
        this.bag = root.querySelector<HTMLAnchorElement>("[data-bag]")!;
        window.addEventListener(SHORTCUT_EVENT, () => this.paintShortcut());
        const dock = root.querySelector<HTMLElement>(".dock")!;
        attachSwitcher(this.bag, dock);
        offerSwitcherTip(dock, this.bag);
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
        this.forKeyboardAndMouse();
        this.stillWhenHidden();
        this.deps.router.start((route) => { void this.show(route); });
        void this.deps.storage.check();
        window.setTimeout(() => this.whenIdle(() => this.deps.safety.capture()), 1500);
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
                if (document.querySelector("dialog.is-closing")) window.setTimeout(() => this.input.focus(), 240);
                else this.input.focus();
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
        const across: Record<ShortcutChoice, string> = { things: "Your things", people: "Everyone you've met", journal: "Journeys" };
        const opens = target ?? (choice === "journal" ? this.recent ?? undefined : undefined);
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
            const today = new Date().toISOString().slice(0, 10);
            const begun = items.filter((trip) => trip.startDate <= today);
            const pick = (begun.length ? begun : items).sort((a, b) => b.startDate.localeCompare(a.startDate))[0];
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

    private captureContext(): CaptureContext & { readonly records?: RecordsIndex; readonly meaning?: Meaning; readonly things?: readonly string[] } {
        const target = this.activeTarget();
        const records = target ? this.recordsIndex(target.id) : undefined;
        return {
            now: new Date(), timeZone: target?.timeZone ?? Temporal.systemTimeZone(),
            ...(target ? { habits: this.habits.get(target.id) ?? [] } : { noJourney: true }),
            ...(records ? { records } : {}),
            ...(this.meaning ? { meaning: this.meaning } : {}),
            ...(this.exampleNames.length ? { things: this.exampleNames } : {}),
            ...(this.remembered && learningChoice() ? { remembered: this.remembered } : {}),
        };
    }

    /** The journey's records, indexed once for as long as they and the word meanings stay the same. */
    private recordsIndex(tripId: string): RecordsIndex | undefined {
        const kept = this.kept.get(tripId);
        if (!kept) return undefined;
        if (this.indexed?.key !== tripId || this.indexed.kept !== kept || this.indexed.meaning !== this.meaning) {
            this.indexed = { key: tripId, kept, meaning: this.meaning, index: indexRecords(kept, this.meaning) };
        }
        return this.indexed.index;
    }

    /** The journey's records and the word meanings, for the reader, indexed as they arrive. Read again each time the bar opens. */
    private learnRecords(): void {
        const target = this.activeTarget();
        void loadMeaning().then((meaning) => {
            if (!meaning || this.meaning) return;
            this.meaning = meaning;
            this.deps.grouping.configure({ meaning });
            // Indexed now, not on the next keystroke.
            const current = this.activeTarget();
            if (current) this.recordsIndex(current.id);
            if (this.input.value.trim()) this.paintHint();
        });
        this.learnCorrections();
        // Your things and their groups, so the hint shows where new things will go, as saving them will.
        void this.deps.library.examples().then((items) => {
            this.examples = items;
            this.exampleNames = items.map((item) => item.name);
            if (this.input.value.trim()) this.paintHint();
        }, () => undefined);
        if (!target) return;
        void this.deps.acts.kept(target.id).then((kept) => {
            this.kept.set(target.id, kept);
            this.recordsIndex(target.id);
            if (this.input.value.trim()) this.paintHint();
        }, () => undefined);
    }

    /** The habits of the journey in view, so "did yoga" can be that habit kept. Read again each time the bar opens. */
    private learnHabits(): void {
        const target = this.activeTarget();
        if (!target) return;
        void this.deps.goalsHabits.catalog(target.id).then((catalog) => {
            const titles = catalog.habits.map((habit) => habit.title);
            const before = this.habits.get(target.id) ?? [];
            this.habits.set(target.id, titles);
            if (titles.join("\n") !== before.join("\n") && this.input.value.trim()) this.paintHint();
        }, () => undefined);
    }

    /** Your corrections, read again each time the bar opens, with *Learn from my corrections* on. */
    private learnCorrections(): void {
        if (!learningChoice()) { this.remembered = undefined; return; }
        void this.deps.corrections.list().then((corrections) => {
            this.remembered = rememberCorrections(corrections);
            if (this.input.value.trim()) this.paintHint();
        }, () => undefined);
    }

    /** The line in the bar, read once by the engine chosen in Settings: the screen only shows what it says. */
    private reading(text: string = this.input.value, chosenByYou = true): LineReading {
        const engine = READER_ENGINES[readerChoice()] ?? latticeEngine;
        const chosen = chosenByYou && this.chosenReading?.text === text ? this.chosenReading.intent : undefined;
        return engine.read(text, { ...this.captureContext(), journeys: this.trips, inJourney: Boolean(this.activeTarget()) }, {
            ...(chosenByYou && this.forcedKind ? { kind: this.forcedKind } : {}),
            ...(chosen ? { chosen } : {}),
        });
    }

    /** The reading, settled against the records it may name; finding them starts here if it hasn't. */
    private settled(reading: LineReading): SettledReading {
        if (reading.as !== "act") return settle(reading);
        const key = this.actKey(reading.targets);
        if (this.acting?.key !== key) {
            this.acting = { key, act: reading.act };
            void this.candidatesFor(key, reading.act, reading.targets).then(() => { if (this.acting?.key === key) this.paintHint(); });
        }
        return settle(reading, this.acting?.candidates, this.acting?.picked);
    }

    /** An act's records are found once per line, journey and the records the reader chose (which arrive with the journey's records). */
    private actKey(targets?: readonly string[]): string {
        return `${this.activeTarget()?.id ?? ""}|${this.input.value}|${targets?.join(",") ?? ""}`;
    }

    /** The journey a question is about: the one named in it ("in Goa"), else the one in view. */
    private askedAbout(ask: Ask): CaptureTarget | undefined {
        const named = ask.kind === "go" ? undefined : ask.tripId;
        return named ? this.trips.find((trip) => trip.id === named) : this.activeTarget();
    }

    private askView(ask: Ask): AskView {
        if (ask.kind === "go") return goView(ask, this.trips.find((trip) => trip.id === (ask.tripId ?? this.activeTarget()?.id))?.name);
        const target = this.askedAbout(ask);
        if (!target) return ASK_WITHOUT_JOURNEY;
        const key = `${target.id}|${this.input.value}`;
        if (this.answered?.key !== key) {
            void this.deps.journeys.answer(ask, target.id).then((answer) => {
                this.answered = { key, answer };
                if (`${this.askedAbout(ask)?.id}|${this.input.value}` === key) this.paintHint();
            }, () => undefined);
            return ASK_LOADING;
        }
        return this.answered.answer ? answerView(this.answered.answer, Temporal.dateInTimeZone(new Date(), target.timeZone ?? Temporal.systemTimeZone())) : ASK_WITHOUT_JOURNEY;
    }

    /** The records an act could mean, found once per line and journey. */
    private async candidatesFor(key: string, act: Act, targets?: readonly string[]): Promise<readonly ActCandidate[]> {
        if (this.acting?.key === key && this.acting.candidates) return this.acting.candidates;
        const target = this.activeTarget();
        const candidates = target ? await this.deps.acts.candidates(act, target.id, undefined, targets).catch(() => []) : [];
        if (this.acting?.key !== key) this.acting = { key, act };
        this.acting.candidates = candidates;
        return candidates;
    }

    private async applyAct(candidate: ActCandidate): Promise<void> {
        const target = this.activeTarget();
        if (!target) return;
        try {
            const outcome = await this.deps.acts.apply(candidate, target.id);
            haptic([6, 30, 10]);
            this.learnRecords();
            this.closeCapture();
            this.input.blur();
            toast(outcome.label, {
                label: "Undo",
                run: async () => {
                    await outcome.undo();
                    this.scheduleSnapshot();
                    await this.screen?.refresh();
                },
            }, "good");
            this.scheduleSnapshot();
            await this.screen?.refresh();
        }
        catch (error) {
            toast(errorMessage(error), undefined, "bad");
        }
    }

    /** Enter on a question or jump goes where it lives; nothing is saved. */
    private go(ask: Ask): void {
        const where = whereTo(ask, this.askedAbout(ask)?.id);
        if (!where) { this.input.focus(); return; }
        if (where.chapter) {
            try { sessionStorage.setItem(FOCUS_CHAPTER_KEY, where.chapter); }
            catch { /* The journey simply opens at the top. */ }
        }
        haptic(4);
        this.closeCapture();
        this.input.blur();
        this.deps.router.go(where.hash);
    }

    /**
     * Where new things will go, as saving them will put them: each thing's group, a "?" on those it
     * isn't sure of; things already kept keep their own group. Nothing when grouping is off.
     */
    private groupsLine(intent: CaptureIntent): string | undefined {
        const drafts: readonly { readonly name: string; readonly category?: string }[] = intent.items ?? [{ name: intent.text, ...(intent.category ? { category: intent.category } : {}) }];
        const names = drafts.map((draft) => draft.name);
        const automatic = this.deps.grouping.automatic;
        const kept = new Map(this.examples.map((item) => [item.name.toLocaleLowerCase(), item.category] as const));
        const guesses = this.deps.grouping.groupsFor(names, this.examples);
        const groups: string[] = [];
        names.forEach((name, index) => {
            const own = kept.get(name.toLocaleLowerCase());
            const guess = guesses[index];
            const fallback = automatic ? drafts[index]?.category : undefined;
            const group = own?.trim() || (guess ? `${guess.group}${guess.sure ? "" : "?"}` : fallback);
            if (group && !groups.includes(group)) groups.push(group);
        });
        return groups.length ? groups.join(", ") : undefined;
    }

    private describe(intent: CaptureIntent): SafeHtml {
        const target = this.activeTarget();
        const zone = target?.timeZone ?? Temporal.systemTimeZone();
        switch (intent.kind) {
            case "thing": {
                const into = intent.group ? undefined : this.groupsLine(intent);
                if (intent.items && intent.items.length > 1 || intent.group) {
                    const names = (intent.items ?? []).map((item) => `${item.quantity ? `${item.quantity} ` : ""}${item.name.toLocaleLowerCase()}${item.maybe ? "?" : ""}`);
                    return html`<strong>${intent.group ?? `${names.length} things`}</strong><small>${names.join(", ")}</small>${into ? html`<small class="capture-hint__groups">into ${into}</small>` : ""}`;
                }
                return html`<strong>${intent.text}</strong>${intent.maybe ? html`<small>maybe</small>` : ""}${intent.note ? html`<small>${intent.note}</small>` : ""}${intent.quantity ? ` × ${intent.quantity}` : ""}${into ? html`<small class="capture-hint__groups">${into}</small>` : ""}`;
            }
            case "expense":
                if (intent.budget) return html`<strong>${new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(intent.amount ?? 0)}</strong><small>for the whole journey</small>`;
                if (intent.planned) {
                    const today = Temporal.dateInTimeZone(new Date(), zone);
                    return html`<strong>${intent.text}</strong>${intent.amount !== undefined ? html`<small>${new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(intent.amount)}</small>` : ""}${intent.when ? html`<small>by ${dayName(intent.when.slice(0, 10), today)}</small>` : ""}`;
                }
                return html`<strong>${intent.amount !== undefined ? new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(intent.amount) : "?"}</strong> ${intent.text}${intent.category ? html`<small>${intent.category}</small>` : ""}${intent.when ? html`<small>${dayName(intent.when.slice(0, 10), Temporal.dateInTimeZone(new Date(), zone))}</small>` : ""}`;
            case "event":
            case "task": {
                if (!intent.when) return html`<strong>${intent.text}</strong>${intent.kind === "event" ? html`<small>add a time, e.g. “8pm”</small>` : ""}`;
                const [date = "", time = "12:00"] = intent.when.split("T");
                const [hour = 12, minute = 0] = time.split(":").map(Number);
                const today = Temporal.dateInTimeZone(new Date(), zone);
                return html`<strong>${intent.text}</strong><small>${dayName(date, today)}${intent.until ? ` – ${dayName(intent.until, today)}` : ""}${intent.hasTime ? ` · ${localClock(hour, minute)}` : intent.kind === "event" && !intent.until ? " · all day" : ""}</small>${intent.remind ? html`<small>reminder ${reminderWords(intent.remind)} before</small>` : ""}`;
            }
            case "note":
                return html`<strong>${intent.text.length > 48 ? `${intent.text.slice(0, 48)}…` : intent.text}</strong>`;
            case "rhythm":
                if (intent.checkIn) return html`<strong>${intent.text}</strong><small>${dayName(intent.when ?? Temporal.dateInTimeZone(new Date(), zone), Temporal.dateInTimeZone(new Date(), zone))}</small>`;
                return html`<strong>${intent.text}</strong>${intent.cadence && intent.cadence !== "flexible" ? html`<small>${intent.cadence}</small>` : html`<small>for this journey</small>`}`;
            case "journey":
                return html`<strong>${intent.text}</strong><small>${intent.when ? dateRange(intent.when, intent.until ?? intent.when) : "from today · add its days, e.g. “12-18 oct”"}</small>`;
            case "document":
                return html`<strong>${intent.text}</strong>${intent.reference ? html`<small>${intent.reference}</small>` : ""}${intent.expires ? html`<small>expires ${intent.expires}</small>` : ""}`;
            case "person": {
                if (intent.visited) return html`<strong>${intent.place ?? intent.text}</strong>${intent.when ? html`<small>${dayName(intent.when.slice(0, 10), Temporal.dateInTimeZone(new Date(), zone))}</small>` : ""}`;
                const names = (intent.names ?? [intent.text]).join(" and ");
                if (intent.contactOnly) return html`<strong>${names}</strong><small>${[intent.phone, intent.email].filter(Boolean).join(" · ")}</small>${intent.detail ? html`<small>${intent.detail}</small>` : ""}`;
                if (!intent.expected) return html`<strong>${names}</strong>${intent.when ? html`<small>${dayName(intent.when.slice(0, 10), Temporal.dateInTimeZone(new Date(), zone))}</small>` : ""}${intent.place ? html`<small>at ${intent.place}</small>` : ""}${intent.detail ? html`<small>${intent.detail}</small>` : ""}`;
                const today = Temporal.dateInTimeZone(new Date(), zone);
                const [date = "", time = "00:00"] = (intent.when ?? "").split("T");
                const [hour = 0, minute = 0] = time.split(":").map(Number);
                return html`<strong>${names}</strong>${date ? html`<small>${dayName(date, today)}${intent.until ? ` – ${dayName(intent.until, today)}` : ""}${intent.hasTime ? ` · ${localClock(hour, minute)}` : ""}</small>` : ""}${intent.place ? html`<small>at ${intent.place}</small>` : ""}${intent.remind ? html`<small>reminder ${reminderWords(intent.remind)} before</small>` : ""}`;
            }
        }
    }

    private destination(intent: CaptureIntent | undefined): string {
        if (intent?.kind === "journey") return "Journeys";
        const target = this.activeTarget();
        if (intent?.kind === "document" && (!target || ["passport", "insurance", "permit"].includes(intent.documentKind ?? ""))) return "Documents";
        if (target) return target.name;
        return intent?.kind === "thing" ? "Your things" : "Inbox";
    }

    private paintHint(): void {
        if (!this.hint) return;
        const focused = document.activeElement === this.input;
        this.paintPlus(focused || Boolean(this.input.value));
        const settled = this.settled(this.reading());
        if (settled.as === "ask") {
            const { ask } = settled;
            const view = this.askView(ask);
            morph(this.hint, html`
                <div class="capture-hint__guess" data-kind="ask" data-ask="${ask.kind}">
                    <span class="capture-hint__icon">${icon(view.icon)}</span>
                    <span class="capture-hint__what"><span class="capture-hint__kind">${view.label}</span>${view.body}</span>
                    ${ask.kind !== "go" && (ask.tripId || this.trips.length > 1) ? html`<button class="capture-hint__to" type="button" data-act="target" aria-label="Ask about another journey">${icon("route", "icon icon--xs")} ${this.askedAbout(ask)?.name ?? this.destination(undefined)}</button>` : ""}
                </div>
                <div class="capture-hint__kinds" role="radiogroup" aria-label="Keep it instead as">
                    ${CAPTURE_KINDS.map((option) => html`<button class="chip chip--kind" type="button" role="radio" aria-checked="false" data-act="kind" data-kind="${option}">${KIND_WORDS[option].label}</button>`)}
                </div>`);
            this.hint.hidden = false;
            return;
        }
        if (settled.as === "act") {
            const { candidates, chosen, act } = settled;
            const target = this.activeTarget();
            const view = chosen ? actView(chosen, todayIn(target?.timeZone)) : undefined;
            morph(this.hint, html`
                <div class="capture-hint__guess" data-kind="act" data-act-verb="${act.verb}">
                    <span class="capture-hint__icon">${icon(view?.icon ?? "edit")}</span>
                    <span class="capture-hint__what">${view ? html`<span class="capture-hint__kind">${view.label}</span>${view.body}` : html`<span class="capture-hint__kind">Which one?</span><strong>${String(candidates.length)} of yours match</strong>`}</span>
                    <button class="capture-hint__to" type="button" data-act="target" aria-label="Change which journey">${icon("route", "icon icon--xs")} ${this.destination(undefined)}</button>
                </div>
                ${chosen ? "" : pickList(candidates, MOST_CANDIDATES)}
                <div class="capture-hint__kinds" role="radiogroup" aria-label="Keep it instead as">
                    ${CAPTURE_KINDS.map((option) => html`<button class="chip chip--kind" type="button" role="radio" aria-checked="false" data-act="kind" data-kind="${option}">${KIND_WORDS[option].label}</button>`)}
                </div>`);
            this.hint.hidden = false;
            return;
        }
        const intent = settled.as === "keep" ? settled.intent : undefined;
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
        const named = intent.budget ? { ...base, label: "Budget" }
            : intent.checkIn ? { ...base, label: "Kept" }
            : intent.visited ? { ...base, label: "Visited" }
            : intent.planned ? { ...base, label: "To pay" }
            : intent.beforeTrip ? { ...base, label: "Before you go" }
            : intent.acquired ? { ...base, label: "Bought here" }
            : intent.toGet || intent.items?.some((item) => item.toGet) ? { ...base, label: "To get" }
            : intent.kind === "rhythm" ? { ...base, label: intent.cadence && intent.cadence !== "flexible" ? "Habit" : "Intention" }
            : intent.kind === "person" ? { ...base, label: intent.contactOnly ? "Contact" : intent.expected ? "To meet" : "Met" }
            : base;
        // When the reader isn't sure of the kind, the preview asks rather than states it: "Plan?".
        const kind = intent.unsure ? { ...named, label: `${named.label}?` } : named;
        // A line that could as well mean something else ("dinner 8") says so, one tap from it.
        const other = this.forcedKind ? undefined : intent.alternative;
        morph(this.hint, html`
            <div class="capture-hint__guess" data-kind="${intent.kind}">
                <span class="capture-hint__icon">${icon(kind.icon)}</span>
                <span class="capture-hint__what"><span class="capture-hint__kind">${kind.label}</span>${this.describe(intent)}</span>
                <button class="capture-hint__to" type="button" data-act="target" aria-label="Change where this goes">${icon("route", "icon icon--xs")} ${this.destination(intent)}</button>
            </div>
            ${other ? html`<button class="capture-hint__or" type="button" data-act="reading" data-kind="${other.kind}"><span class="capture-hint__or-word">${other.kind === intent.kind ? "or" : `or ${KIND_WORDS[other.kind].label.toLocaleLowerCase()}`}</span>${this.describe(other)}</button>` : ""}
            <div class="capture-hint__kinds" role="radiogroup" aria-label="Save as">
                ${CAPTURE_KINDS.map((option) => html`<button class="chip chip--kind ${option === intent.kind ? "is-on" : ""}" type="button" role="radio" aria-checked="${option === intent.kind ? "true" : "false"}" data-act="kind" data-kind="${option}">${KIND_WORDS[option].label}</button>`)}
            </div>`);
        // The row scrolls sideways; the guess is always in view.
        const chosen = this.hint.querySelector<HTMLElement>(".chip--kind.is-on");
        const row = chosen?.parentElement;
        if (chosen && row && (chosen.offsetLeft < row.scrollLeft || chosen.offsetLeft + chosen.offsetWidth > row.scrollLeft + row.clientWidth)) {
            row.scrollTo({ left: chosen.offsetLeft - 12, behavior: reducedMotion() ? "auto" : "smooth" });
        }
    }

    /** The + opens the bar; while it's open the + turns into ×, to clear and close. */
    private paintPlus(open: boolean): void {
        const plus = this.dock?.querySelector<HTMLButtonElement>("[data-act=\"plus\"]");
        const form = plus?.closest(".capture");
        if (!plus || !form) return;
        form.classList.toggle("is-open", open);
        plus.setAttribute("aria-label", open ? "Clear and close" : "Add something");
    }

    private closeCapture(): void {
        this.acting = undefined;
        this.input.value = "";
        this.forcedKind = undefined;
        this.chosenReading = undefined;
        this.afterCapture = undefined;
        this.chosenTarget = undefined;
        this.input.blur();
        delete document.documentElement.dataset.capturing;
        this.paintHint();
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
        // The bar is one line. A list pasted from notes would have its breaks dropped and its lines run
        // together ("…3 shirtsToiletries"), so each break becomes a comma: one line, its things apart.
        this.input.addEventListener("paste", (event) => {
            const pasted = event.clipboardData?.getData("text/plain") ?? "";
            if (!/[\r\n]/.test(pasted)) return;
            event.preventDefault();
            const lines = pasted.split(/\r?\n/).map((line) => line.replace(/^\s*[-*•]\s+/, "").trim()).filter(Boolean);
            const start = this.input.selectionStart ?? this.input.value.length;
            const end = this.input.selectionEnd ?? start;
            const text = lines.join(", ");
            this.input.value = `${this.input.value.slice(0, start)}${text}${this.input.value.slice(end)}`.slice(0, this.input.maxLength > 0 ? this.input.maxLength : undefined);
            this.input.setSelectionRange(start + text.length, start + text.length);
            this.input.dispatchEvent(new Event("input"));
        });
        this.input.addEventListener("focus", () => { document.documentElement.dataset.capturing = ""; this.answered = undefined; this.acting = undefined; this.learnHabits(); this.learnRecords(); this.paintHint(); });
        this.input.addEventListener("blur", () => {
            window.setTimeout(() => {
                if (this.hint.contains(document.activeElement) || document.activeElement === this.input) return;
                delete document.documentElement.dataset.capturing;
                this.paintHint();
            }, 120);
        });
        this.input.addEventListener("keydown", (event) => {
            if (event.key === "Escape") this.closeCapture();
        });
        // Keep focus in the input when tapping hint buttons.
        this.hint.addEventListener("pointerdown", (event) => { if (closestAction(event)) event.preventDefault(); });
        this.hint.addEventListener("click", (event) => {
            const action = closestAction(event);
            if (!action) return;
            if (action.dataset.act === "kind") { this.forcedKind = action.dataset.kind as CaptureKind; this.chosenReading = undefined; haptic(4); this.paintHint(); }
            if (action.dataset.act === "pick" && this.acting) {
                this.acting.picked = Number(action.dataset.index);
                haptic(4);
                this.paintHint();
            }
            if (action.dataset.act === "reading") {
                const settled = this.settled(this.reading());
                const other = settled.as === "keep" ? settled.intent.alternative : undefined;
                if (other) this.chosenReading = { text: this.input.value, intent: other };
                haptic(4);
                this.paintHint();
            }
            if (action.dataset.act === "example") { this.input.value = action.dataset.text ?? ""; this.paintHint(); }
            if (action.dataset.act === "target") void this.cycleTarget();
            this.input.focus();
        });
        form.addEventListener("submit", (event) => {
            event.preventDefault();
            void this.save();
        });
        const plus = form.querySelector<HTMLButtonElement>("[data-act=\"plus\"]")!;
        // Keep the field focused while the × is pressed, so one tap clears and closes.
        plus.addEventListener("pointerdown", (event) => { if (form.classList.contains("is-open")) event.preventDefault(); });
        plus.addEventListener("click", () => {
            haptic(4);
            if (form.classList.contains("is-open")) this.closeCapture();
            else this.input.focus();
        });
        // The whole pill opens the field, not only the words in it.
        form.addEventListener("click", (event) => {
            if (event.target === form) this.input.focus();
        });
    }

    private async save(): Promise<void> {
        const reading = this.reading();
        // Enter decides exactly as the preview does: the same reading, settled the same way.
        const candidates = reading.as === "act" ? await this.candidatesFor(this.actKey(reading.targets), reading.act, reading.targets) : undefined;
        const settled = settle(reading, candidates, this.acting?.picked);
        if (settled.as === "ask") { this.go(settled.ask); return; }
        if (settled.as === "act") {
            if (settled.chosen) await this.applyAct(settled.chosen);
            // Several match and none is picked yet: the list waits for a tap.
            else { this.paintHint(); this.input.focus(); }
            return;
        }
        const intent = settled.as === "keep" ? settled.intent : undefined;
        if (!intent) { this.input.focus(); return; }
        const original = this.input.value;
        const target = this.activeTarget();
        // Kept as another kind than the bar guessed (a chip, the "or"): a correction, to learn from if you let it.
        const own = learningChoice() && (this.forcedKind || this.chosenReading) ? settle(this.reading(original, false)) : undefined;
        const guessed = own?.as === "keep" ? own.intent.kind : undefined;
        try {
            const outcome = await this.deps.capture.save(intent, target?.id, original);
            if (guessed && guessed !== intent.kind) void this.deps.corrections.record({ text: original, kind: intent.kind, guessed }).then(() => this.learnCorrections(), () => undefined);
            haptic([6, 30, 10]);
            this.learnRecords();
            // Clear what was sent, but never words typed since.
            if (this.input.value === original) {
                this.input.value = "";
                this.forcedKind = undefined;
                this.chosenReading = undefined;
            }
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

/** "30 min", "1 h", "1 h 30 min". */
function reminderWords(minutes: number): string {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return [hours ? `${hours} h` : "", rest ? `${rest} min` : ""].filter(Boolean).join(" ");
}

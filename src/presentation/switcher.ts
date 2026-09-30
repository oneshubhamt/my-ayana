import { haptic, html, morph, reducedMotion } from "./dom";
import { icon } from "./icons";
import { SHORTCUTS, shortcut, writeShortcut, type ShortcutChoice } from "./shortcut";
import { dismissTip, toast } from "./ui";

const HOLD_MS = 450;
const SLOP = 10;
const TIP = "ayana.tip.shortcut";

/**
 * Hold the shortcut to switch it. Holding raises the three choices above it; slide onto one
 * and let go to switch, or let go where you are and tap one. A tap still just opens it.
 * With a keyboard, the up or down arrow opens the choices.
 */
export function attachSwitcher(button: HTMLAnchorElement, host: HTMLElement): void {
    const menu = document.createElement("div");
    menu.className = "switcher";
    menu.id = "shortcut-switcher";
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-label", "Shortcut in the bar");
    menu.hidden = true;
    host.append(menu);
    button.setAttribute("aria-haspopup", "menu");
    button.setAttribute("aria-controls", menu.id);
    button.setAttribute("aria-expanded", "false");

    let timer = 0;
    let pointer: number | undefined;
    let origin = { x: 0, y: 0 };
    let holding = false;
    let moved = false;
    let hovered: HTMLElement | undefined;
    /** Letting go of a hold also sends a click to whatever is under the finger; it isn't a tap. */
    const swallowNextClick = () => {
        const swallow = (event: MouseEvent) => { event.preventDefault(); event.stopPropagation(); };
        document.addEventListener("click", swallow, { capture: true, once: true });
        // That click comes straight after letting go; the next tap is a real one.
        window.setTimeout(() => document.removeEventListener("click", swallow, { capture: true }), 0);
    };

    const items = () => [...menu.querySelectorAll<HTMLElement>("[data-switch]")];
    const paint = () => {
        const chosen = shortcut();
        morph(menu, html`${[...SHORTCUTS].reverse().map((option, index) => html`<button class="switcher__item ${option.choice === chosen ? "is-current" : ""}" type="button" role="menuitemradio" aria-checked="${option.choice === chosen ? "true" : "false"}" data-switch="${option.choice}" style="--i:${index}" tabindex="-1">
            <span class="switcher__glyph">${icon(option.icon)}</span><span class="switcher__label">${option.label}</span>
        </button>`)}`);
    };
    const hover = (item: HTMLElement | undefined) => {
        if (item === hovered) return;
        hovered?.classList.remove("is-hovered");
        hovered = item;
        if (item) { item.classList.add("is-hovered"); haptic(4); }
    };
    const open = (focus: boolean) => {
        if (!menu.hidden) return;
        dismissTip("shortcut");
        document.querySelector(".switcher-tip")?.remove();
        paint();
        menu.hidden = false;
        button.setAttribute("aria-expanded", "true");
        document.documentElement.dataset.switching = "";
        if (focus) (items().find((item) => item.classList.contains("is-current")) ?? items()[0])?.focus();
    };
    const close = (refocus = false) => {
        window.clearTimeout(timer);
        holding = false;
        hover(undefined);
        if (menu.hidden) return;
        menu.hidden = true;
        button.setAttribute("aria-expanded", "false");
        delete document.documentElement.dataset.switching;
        if (refocus) button.focus();
    };
    const choose = (choice: ShortcutChoice) => {
        close();
        if (choice === shortcut()) return;
        haptic([6, 30, 10]);
        writeShortcut(choice);
        toast(`Shortcut · ${SHORTCUTS.find((option) => option.choice === choice)?.label ?? ""}`);
    };

    // A long press on a link would otherwise bring up the phone's own link menu, and a held
    // link can be dragged away and dropped (into the + bar, say). The shortcut is neither.
    button.draggable = false;
    button.addEventListener("contextmenu", (event) => event.preventDefault());
    button.addEventListener("dragstart", (event) => event.preventDefault());
    button.addEventListener("pointerdown", (event) => {
        if (event.button !== 0 || !menu.hidden) return;
        pointer = event.pointerId;
        origin = { x: event.clientX, y: event.clientY };
        moved = false;
        timer = window.setTimeout(() => {
            holding = true;
            haptic(12);
            try { button.setPointerCapture(event.pointerId); }
            catch { /* The finger has already lifted. */ }
            open(false);
        }, HOLD_MS);
    });
    button.addEventListener("pointermove", (event) => {
        if (event.pointerId !== pointer) return;
        const far = Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > SLOP;
        if (!holding) { if (far) window.clearTimeout(timer); return; }
        if (far) moved = true;
        const under = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-switch]") ?? undefined;
        hover(under && menu.contains(under) ? under : undefined);
    });
    const release = (event: PointerEvent) => {
        if (event.pointerId !== pointer) return;
        pointer = undefined;
        window.clearTimeout(timer);
        if (!holding) return;
        holding = false;
        swallowNextClick();
        const choice = hovered?.dataset.switch as ShortcutChoice | undefined;
        if (choice) choose(choice);
        // Let go where it was held: the choices stay open, to tap one.
        else if (moved) close();
        else hover(undefined);
    };
    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", (event) => { release(event); close(); });
    // The tap that ends a hold doesn't also open the shortcut.
    // Tapping it again while the choices are open closes them.
    button.addEventListener("click", (event) => {
        if (!menu.hidden) { event.preventDefault(); close(); }
    });
    button.addEventListener("keydown", (event) => {
        if (event.key === "ArrowUp" || event.key === "ArrowDown") { event.preventDefault(); open(true); }
    });
    menu.addEventListener("click", (event) => {
        const item = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-switch]") : null;
        if (item?.dataset.switch) choose(item.dataset.switch as ShortcutChoice);
    });
    menu.addEventListener("keydown", (event) => {
        const list = items();
        const index = list.indexOf(document.activeElement as HTMLElement);
        if (event.key === "Escape" || event.key === "Tab") { event.preventDefault(); close(true); }
        if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault();
            list[(index + (event.key === "ArrowDown" ? 1 : -1) + list.length) % list.length]?.focus();
        }
    });
    document.addEventListener("pointerdown", (event) => {
        if (!menu.hidden && !holding && event.target instanceof Node && !menu.contains(event.target) && !button.contains(event.target)) close();
    }, true);
    document.addEventListener("keydown", (event) => { if (event.key === "Escape" && !menu.hidden) close(true); });
}

/** Once: a quiet word above the shortcut that it can be held. */
export function offerSwitcherTip(host: HTMLElement, button: HTMLElement): void {
    try { if (localStorage.getItem(TIP) === "seen") return; }
    catch { return; }
    window.setTimeout(() => {
        if (document.querySelector(".switcher-tip") || document.documentElement.dataset.capturing !== undefined) return;
        const tip = document.createElement("button");
        tip.type = "button";
        tip.className = "switcher-tip";
        tip.textContent = "Hold to switch: things, people, journal";
        const leave = () => {
            dismissTip("shortcut");
            if (reducedMotion()) { tip.remove(); return; }
            tip.classList.add("is-leaving");
            window.setTimeout(() => tip.remove(), 220);
        };
        tip.addEventListener("click", leave);
        // Once the shortcut is used, the tip has done its job.
        button.addEventListener("pointerdown", leave, { once: true });
        host.append(tip);
        window.setTimeout(() => { if (tip.isConnected) leave(); }, 6500);
    }, 2500);
}

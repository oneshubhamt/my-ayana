/**
 * The rendering core. Markup is written with the `html` tag, which escapes every
 * interpolated value unless it is already trusted markup, so user text can never
 * become HTML. `morph` updates the page in place, keeping elements (and focus)
 * that did not change, and animates keyed elements to their new positions.
 */

export class SafeHtml {
    constructor(readonly value: string) {}
    toString(): string { return this.value; }
}

type Renderable = SafeHtml | string | number | boolean | null | undefined | readonly Renderable[];

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

function escapeText(value: string): string {
    return value.replace(/[&<>"']/g, (character) => ESCAPES[character] ?? character);
}

function renderValue(value: Renderable): string {
    if (value === null || value === undefined || value === false || value === true) return "";
    if (value instanceof SafeHtml) return value.value;
    if (Array.isArray(value)) return value.map(renderValue).join("");
    return escapeText(String(value));
}

export function html(strings: TemplateStringsArray, ...values: Renderable[]): SafeHtml {
    let out = strings[0] ?? "";
    values.forEach((value, index) => { out += renderValue(value) + (strings[index + 1] ?? ""); });
    return new SafeHtml(out);
}

/** Marks a string as trusted markup. Only for markup built in code, never for user text. */
export function trusted(markup: string): SafeHtml {
    return new SafeHtml(markup);
}

export function reducedMotion(): boolean {
    // One query, asked once: its answer stays live as the setting changes.
    motionQuery ??= window.matchMedia?.("(prefers-reduced-motion: reduce)");
    return motionQuery?.matches ?? false;
}
let motionQuery: MediaQueryList | undefined;

// ---------------------------------------------------------------- morph

const keyOf = (node: Node): string | null => node instanceof Element ? node.getAttribute("data-key") : null;
const sameKind = (a: Node, b: Node): boolean =>
    a.nodeType === b.nodeType && (!(a instanceof Element) || (b instanceof Element && a.tagName === b.tagName));

/** Attributes named data-live-… belong to what lives on the page (a hero's arrival), not to the template, and stay. */
function patchAttributes(current: Element, next: Element): void {
    for (const { name } of [...current.attributes]) {
        if (!next.hasAttribute(name) && !name.startsWith("data-live-") && !(name === "open" && current.hasAttribute("data-keep-open"))) current.removeAttribute(name);
    }
    for (const { name, value } of [...next.attributes]) {
        if (name === "open" && current.hasAttribute("data-keep-open")) continue;
        if (current.getAttribute(name) !== value) current.setAttribute(name, value);
    }
    if (current instanceof HTMLInputElement && next instanceof HTMLInputElement) {
        if (document.activeElement !== current && current.value !== next.value) current.value = next.value;
        if (current.checked !== next.checked) current.checked = next.checked;
    }
    if (current instanceof HTMLTextAreaElement && next instanceof HTMLTextAreaElement && document.activeElement !== current) {
        current.value = next.value;
    }
}

function patchNode(current: Node, next: Node): void {
    if (current.nodeType === Node.TEXT_NODE || current.nodeType === Node.COMMENT_NODE) {
        if (current.nodeValue !== next.nodeValue) current.nodeValue = next.nodeValue;
        return;
    }
    if (current instanceof Element && next instanceof Element) {
        patchAttributes(current, next);
        if (!current.hasAttribute("data-morph-skip")) patchChildren(current, next);
    }
}

function patchChildren(parent: Node, next: Node): void {
    const keyed = new Map<string, Element>();
    parent.childNodes.forEach((child) => {
        const key = keyOf(child);
        if (key && child instanceof Element) keyed.set(key, child);
    });
    let cursor: ChildNode | null = parent.firstChild;
    for (const incoming of [...next.childNodes]) {
        const key = keyOf(incoming);
        let match: Node | null = null;
        if (key) {
            const candidate = keyed.get(key);
            if (candidate && sameKind(candidate, incoming)) { match = candidate; keyed.delete(key); }
        }
        else if (cursor && !keyOf(cursor) && sameKind(cursor, incoming)) {
            match = cursor;
        }
        if (match) {
            if (match === cursor) cursor = cursor.nextSibling;
            else parent.insertBefore(match, cursor);
            patchNode(match, incoming);
        }
        else {
            parent.insertBefore(incoming, cursor);
            if (incoming instanceof HTMLElement && key) incoming.dataset.entering = "";
        }
    }
    while (cursor) {
        const following: ChildNode | null = cursor.nextSibling;
        parent.removeChild(cursor);
        cursor = following;
    }
}

function measure(root: Element): Map<string, DOMRect> {
    const rects = new Map<string, DOMRect>();
    root.querySelectorAll<HTMLElement>("[data-key]").forEach((element) => {
        const key = element.dataset.key;
        if (key) rects.set(key, element.getBoundingClientRect());
    });
    return rects;
}

/**
 * A damped spring as a CSS `linear()` easing: it rises, passes its rest point by
 * `overshoot` (0.02 is 2%), and comes back to rest exactly at 1 by the end.
 */
export function springEasing(overshoot: number, points = 32): string {
    const log = Math.log(overshoot);
    const damping = -log / Math.sqrt(Math.PI ** 2 + log ** 2);
    // Fast enough that what is left of the swing by the end is under a fifth of a percent.
    const natural = 6.5 / damping;
    const damped = natural * Math.sqrt(1 - damping ** 2);
    const at = (t: number) => 1 - Math.exp(-damping * natural * t) * (Math.cos(damped * t) + (damping * natural / damped) * Math.sin(damped * t));
    const values = Array.from({ length: points + 1 }, (_, index) => (index === points ? 1 : Number(at(index / points).toFixed(4))));
    return `linear(${values.join(", ")})`;
}

const SPRING = "cubic-bezier(.2,.9,.25,1)";
const springs = typeof CSS !== "undefined" && typeof CSS.supports === "function" && CSS.supports("animation-timing-function", "linear(0, 1)");

/**
 * The motion system: one spring and a few durations, shared with styles.css
 * (--ease, --ease-out and the --t-* durations), so everything moves alike.
 * The three refinements each have one setting here:
 * - `land`: things moving into place settle with a slight overshoot, as a real spring does;
 * - `pop`: what you tick swells a touch and settles, where your finger is;
 * - `cascade`: opening a journey, its first cards arrive one after another,
 *   all within the page transition, so nothing takes longer.
 */
export const MOTION = {
    spring: SPRING,
    settle: "cubic-bezier(.16,1,.3,1)",
    land: springs ? springEasing(0.02) : SPRING,
    quick: 180,
    enter: 320,
    move: 420,
    pop: { duration: 190, scale: 1.14 },
    cascade: { cards: 4, step: 30, duration: 260, rise: 12 },
    /** The app's one beat: a pause in typing before the + bar reads on, and the steps a hero arrives in. */
    beat: 120,
} as const;

type Offset = { readonly x: number; readonly y: number };
const STILL: Offset = { x: 0, y: 0 };

function play(root: Element, before: Map<string, DOMRect>): void {
    // Every new place is read before anything starts moving, so no reading includes a parent's motion.
    const elements = [...root.querySelectorAll<HTMLElement>("[data-key]")];
    // Nothing that moves, nothing to read: reading the page's size or a place would make the browser lay it out first.
    if (!elements.length) return;
    const viewport = window.innerHeight;
    const offscreen = (rect: DOMRect) => rect.bottom < -80 || rect.top > viewport + 80;
    const after = elements.map((element) => element.getBoundingClientRect());
    // Where each keyed element appears to start, including what its keyed ancestors carry it by.
    const start = new Map<Element, Offset>();
    elements.forEach((element, index) => {
        const key = element.dataset.key;
        const now = after[index];
        if (!key || !now) return;
        const parent = element.parentElement?.closest("[data-key]");
        const carried = (parent && root.contains(parent) ? start.get(parent) : undefined) ?? STILL;
        const previous = before.get(key);
        const entering = element.dataset.entering !== undefined;
        if (entering) delete element.dataset.entering;
        if (!previous) {
            // New: it appears. (Rebuilt but on screen a moment ago, it is the same thing, so it moves instead.)
            start.set(element, carried);
            if (entering && !offscreen(now)) element.animate([{ opacity: 0, transform: "translateY(6px) scale(.98)" }, { opacity: 1, transform: "none" }], { duration: MOTION.enter, easing: MOTION.spring });
            return;
        }
        // A child moves only by its own share: its ancestors already carry it the rest of the way.
        const x = previous.left - now.left;
        const y = previous.top - now.top;
        const own = { x: x - carried.x, y: y - carried.y };
        if ((Math.abs(own.x) < 1 && Math.abs(own.y) < 1) || (offscreen(previous) && offscreen(now))) {
            start.set(element, carried);
            return;
        }
        start.set(element, { x, y });
        element.animate([{ transform: `translate(${own.x}px, ${own.y}px)` }, { transform: "none" }], { duration: MOTION.move, easing: MOTION.land });
    });
}

/** Replaces the content of `root` with `content`, reusing what is already there. */
export function morph(root: Element, content: SafeHtml): void {
    const template = document.createElement("template");
    template.innerHTML = content.value;
    const animate = !reducedMotion() && typeof root.animate === "function";
    const before = animate ? measure(root) : null;
    patchChildren(root, template.content);
    if (before) play(root, before);
    else root.querySelectorAll<HTMLElement>("[data-entering]").forEach((element) => { delete element.dataset.entering; });
}

// ---------------------------------------------------------------- small helpers

/**
 * Letting go of a hold also sends a click to whatever is under the finger by then, which may
 * be the sheet the hold just opened (and a click on a sheet's backdrop closes it). That click
 * isn't a tap, so it's swallowed; it arrives straight after letting go, so the next tap is real.
 */
export function swallowNextClick(): void {
    const swallow = (event: MouseEvent) => { event.preventDefault(); event.stopPropagation(); };
    document.addEventListener("click", swallow, { capture: true, once: true });
    window.setTimeout(() => document.removeEventListener("click", swallow, { capture: true }), 0);
}

/** A tiny tap you can feel, where the device supports it. */
export function haptic(pattern: number | number[] = 8): void {
    try { navigator.vibrate?.(pattern); }
    catch { /* not supported */ }
}

/** What was just ticked swells a touch and settles, so the tap is felt where the finger is. */
export function pop(element: Element | null | undefined): void {
    if (!element || reducedMotion() || typeof element.animate !== "function") return;
    element.animate([{ transform: "scale(.86)" }, { transform: `scale(${MOTION.pop.scale})`, offset: 0.45 }, { transform: "none" }], { duration: MOTION.pop.duration, easing: "ease-out" });
}

/** The first few cards on screen arrive one after another, finishing within the page transition. */
export function cascade(cards: readonly Element[]): void {
    if (reducedMotion()) return;
    const { cards: most, step, duration, rise } = MOTION.cascade;
    cards
        .filter((card) => card.getBoundingClientRect().top < window.innerHeight)
        .slice(0, most)
        .forEach((card, index) => card.animate?.([{ opacity: 0, transform: `translateY(${rise}px)` }, { opacity: 1, transform: "none" }], { duration, delay: index * step, easing: MOTION.settle, fill: "backwards" }));
}

/** Runs a DOM update inside a view transition when the browser supports it. */
export function transition(update: () => Promise<void> | void): Promise<void> {
    const start = (document as Document & { startViewTransition?: (callback: () => Promise<void> | void) => { ready: Promise<void>; finished: Promise<void> } }).startViewTransition;
    if (!start || reducedMotion()) return Promise.resolve(update());
    const animation = start.call(document, update);
    // Starting a newer navigation can skip this animation while still applying its update.
    // `ready` rejects independently of `finished`, so both promises need a handler.
    void animation.ready.catch(() => undefined);
    return animation.finished.catch(() => undefined);
}

export function closestAction(event: Event, attribute = "data-act"): HTMLElement | null {
    const target = event.target;
    return target instanceof Element ? target.closest<HTMLElement>(`[${attribute}]`) : null;
}

export function formValue(form: HTMLFormElement, name: string): string {
    const field = form.elements.namedItem(name);
    return field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement || field instanceof HTMLSelectElement ? field.value : "";
}

export function formChecked(form: HTMLFormElement, name: string): boolean {
    const field = form.elements.namedItem(name);
    return field instanceof HTMLInputElement ? field.checked : false;
}

export function errorMessage(error: unknown): string {
    return error instanceof Error && error.message ? error.message : "Something went wrong. Please try again.";
}

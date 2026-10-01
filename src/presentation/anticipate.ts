import { pop } from "./dom";

/**
 * Instant answers to a tap. A tick shows in the same frame as the finger, then the
 * change is saved and the screen settles to what was stored (which is the same,
 * unless saving failed, when the refresh quietly puts it back).
 */

function flip(element: Element, className: string, on: boolean): void {
    element.classList.toggle(className, on);
}

function press(button: HTMLElement, on: boolean): void {
    button.setAttribute("aria-pressed", on ? "true" : "false");
    if (button.dataset.done !== undefined) button.dataset.done = on ? "1" : "0";
}

/** Re-draws a pouch's ring and completeness from its tokens as they now look. */
function settlePouch(pouch: Element): void {
    const tokens = [...pouch.querySelectorAll<HTMLElement>(".token[data-act=\"toggle\"]:not(.is-maybe)")];
    const done = tokens.filter((token) => token.classList.contains("is-done")).length;
    const complete = tokens.length > 0 && done === tokens.length;
    flip(pouch, "is-complete", complete);
    const tick = pouch.querySelector<HTMLElement>(".pouch__tick");
    if (tick) tick.setAttribute("aria-pressed", complete ? "true" : "false");
    const arc = pouch.querySelector<SVGCircleElement>(".pouch__arc");
    const length = Number(arc?.getAttribute("stroke-dasharray"));
    if (arc && length) arc.setAttribute("stroke-dashoffset", (length * (1 - (tokens.length ? done / tokens.length : 0))).toFixed(2));
}

/** Shows the result of tapping a tick, a thing or a group's ring, before it is saved. */
export function anticipate(button: HTMLElement): void {
    if (button.classList.contains("token")) {
        const on = !button.classList.contains("is-done");
        flip(button, "is-done", on);
        if (on) { flip(button, "is-maybe", false); flip(button, "is-get", false); pop(button.querySelector(".token__mark")); }
        press(button, on);
        const pouch = button.closest(".pouch");
        if (pouch) settlePouch(pouch);
        return;
    }
    if (button.classList.contains("pouch__tick")) {
        const pouch = button.closest(".pouch");
        if (!pouch) return;
        const on = button.getAttribute("aria-pressed") !== "true";
        pouch.querySelectorAll<HTMLElement>(".token[data-act=\"toggle\"]:not(.is-maybe)").forEach((token) => {
            flip(token, "is-done", on);
            if (on) flip(token, "is-get", false);
            press(token, on);
        });
        settlePouch(pouch);
        if (on) pop(button);
        return;
    }
    if (button.classList.contains("moment__tick")) {
        const row = button.closest(".moment, .beat, .habit-row");
        if (!row) return;
        const on = button.dataset.done !== "1";
        flip(row, row.classList.contains("moment") ? "is-done" : "is-kept", on);
        press(button, on);
        if (on) pop(button.querySelector(".tick") ?? button);
    }
}

/**
 * Saves run one after another, in the order they were tapped. Each shows at once, but a
 * second tap on the same thing is saved only after the first, so it acts on what you saw
 * (packed, then unpacked) rather than on what was stored a moment before.
 */
export function inTurn(): <T>(work: () => Promise<T>) => Promise<T> {
    let last: Promise<unknown> = Promise.resolve();
    return <T>(work: () => Promise<T>) => {
        const next = last.then(work);
        last = next.catch(() => undefined);
        return next;
    };
}

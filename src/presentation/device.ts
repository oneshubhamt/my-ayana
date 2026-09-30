/**
 * What kind of screen and pointer Ayana is on, so a phone, a tablet and a desktop each get
 * layouts and words that fit: "tap / hold" for fingers, "click / right-click / drag" for a mouse.
 */

const query = (media: string): MediaQueryList | undefined => (typeof window !== "undefined" ? window.matchMedia?.(media) : undefined);
const MOUSE = query("(hover: hover) and (pointer: fine)");
const TABLET = query("(min-width: 760px)");
const DESKTOP = query("(min-width: 1100px)");

/** A mouse or trackpad is the main pointer. */
export function mouseFirst(): boolean {
    return MOUSE?.matches ?? false;
}

/** A tablet or wider: room for layouts beyond a phone's single column. */
export function wideScreen(): boolean {
    return TABLET?.matches ?? false;
}

/** How many columns the spread of things has room for. */
export function spreadColumns(): number {
    return DESKTOP?.matches ? 4 : TABLET?.matches ? 3 : 2;
}

/**
 * Calls `repaint` when the layout or pointer changes (a window resized across a breakpoint,
 * a tablet with a keyboard attached), for as long as `root` is on the page.
 */
export function whenLayoutChanges(root: HTMLElement, repaint: () => void): void {
    const lists = [MOUSE, TABLET, DESKTOP].filter((list): list is MediaQueryList => Boolean(list));
    const listener = () => {
        if (!root.isConnected) { lists.forEach((list) => list.removeEventListener("change", listener)); return; }
        repaint();
    };
    lists.forEach((list) => list.addEventListener("change", listener));
}

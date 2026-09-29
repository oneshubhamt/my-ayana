import { UI, Presentation, TravelCompanion } from "./namespace";

export function escapeHtml(value: any) {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\"/g, "&quot;")
        .replace(/'/g, "&#039;");
}
UI.escapeHtml = escapeHtml;
UI.Feedback = {
    reveal(root: any, feedback: any) {
        if (!root || !feedback?.selector)
            return;
        const element = root.matches?.(feedback.selector) ? root : root.querySelector?.(feedback.selector);
        if (!element)
            return;
        const className = feedback.kind === "state" ? "is-state-changing" : "is-entering";
        element.classList.remove("is-entering", "is-state-changing");
        void element.getBoundingClientRect?.();
        element.classList.add(className);
        window.setTimeout(() => element.classList.remove(className), feedback.kind === "state" ? 220 : 260);
    },
    async leave(element: any) {
        if (!element || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
            return;
        element.classList.add("is-leaving");
        await new Promise((resolve: any) => window.setTimeout(resolve, 150));
    }
};
const dialogTriggers = new WeakMap();
UI.Accessibility = {
    announce(message: any, mode: any = "polite") {
        if (!message)
            return;
        const region = document.querySelector(mode === "assertive" ? "[data-app-alert]" : "[data-app-announcer]");
        if (!(region instanceof HTMLElement))
            return;
        region.textContent = "";
        window.setTimeout(() => {
            if (region.isConnected)
                region.textContent = message;
        }, 20);
    },
    openDialog(dialog: any, initialSelector: any) {
        if (!(dialog instanceof HTMLDialogElement) || dialog.open)
            return;
        const active = document.activeElement;
        const main = document.querySelector("#main-content");
        dialogTriggers.set(dialog, active instanceof HTMLElement ? active : null);
        const focusFallback = () => {
            if (main instanceof HTMLElement && main.isConnected)
                main.focus({ preventScroll: true });
        };
        const restore = () => {
            const trigger = dialogTriggers.get(dialog);
            dialogTriggers.delete(dialog);
            window.setTimeout(() => {
                if (trigger?.isConnected) {
                    trigger.focus({ preventScroll: true });
                    // Destructive actions can remove the trigger shortly after the dialog closes.
                    // If focus consequently falls back to the document, move it to the stable main region.
                    window.setTimeout(() => {
                        const activeElement = document.activeElement;
                        if (!trigger.isConnected && (!activeElement || activeElement === document.body || !activeElement.isConnected))
                            focusFallback();
                    }, 240);
                }
                else {
                    focusFallback();
                }
            }, 0);
        };
        dialog.addEventListener("close", restore, { once: true });
        dialog.showModal();
        window.requestAnimationFrame(() => {
            const selectors = initialSelector
                ? [initialSelector]
                : ['[autofocus]', '[data-dialog-initial-focus]', 'input:not([type="hidden"]):not([disabled])', 'select:not([disabled])', 'textarea:not([disabled])', 'button:not([disabled])'];
            const target = selectors.map((selector: any) => dialog.querySelector(selector)).find((candidate: any) => candidate instanceof HTMLElement);
            if (target instanceof HTMLElement) {
                target.focus({ preventScroll: true });
            }
            else {
                if (!dialog.hasAttribute("tabindex"))
                    dialog.setAttribute("tabindex", "-1");
                dialog.focus({ preventScroll: true });
            }
        });
    },
    focusMain(main: any) {
        if (!(main instanceof HTMLElement))
            return;
        main.focus({ preventScroll: true });
    },
    setBusy(element: any, busy: any) {
        if (!(element instanceof HTMLElement))
            return;
        if (busy)
            element.setAttribute("aria-busy", "true");
        else
            element.removeAttribute("aria-busy");
    }
};

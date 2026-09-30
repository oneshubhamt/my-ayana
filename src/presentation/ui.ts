import { closestAction, html, morph, reducedMotion, type SafeHtml } from "./dom";
import { icon } from "./icons";

// ---------------------------------------------------------------- toasts

interface ToastAction {
    readonly label: string;
    readonly run: () => void | Promise<void>;
}

let toastHost: HTMLElement | null = null;

export function setToastHost(host: HTMLElement): void {
    toastHost = host;
}

export function toast(message: string, action?: ToastAction, tone: "plain" | "good" | "bad" = "plain"): void {
    if (!toastHost) return;
    const element = document.createElement("div");
    element.className = `toast toast--${tone}`;
    element.setAttribute("role", tone === "bad" ? "alert" : "status");
    const text = document.createElement("span");
    text.textContent = message;
    element.append(text);
    let timer = 0;
    const dismiss = () => {
        window.clearTimeout(timer);
        element.classList.add("is-leaving");
        window.setTimeout(() => element.remove(), reducedMotion() ? 0 : 220);
    };
    if (action) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "toast__action";
        button.textContent = action.label;
        button.addEventListener("click", () => { dismiss(); void action.run(); });
        element.append(button);
    }
    toastHost.querySelectorAll(".toast").forEach((old) => old.remove());
    toastHost.append(element);
    timer = window.setTimeout(dismiss, action ? 5200 : 2800);
}

// ---------------------------------------------------------------- sheets

export interface SheetHandle {
    readonly element: HTMLDialogElement;
    update(body: SafeHtml): void;
    close(): void;
}

export interface SheetOptions {
    readonly title: string;
    readonly body: SafeHtml;
    readonly className?: string;
    /** Called with the element carrying data-act. Return true to close the sheet. */
    readonly onAction?: (action: HTMLElement, sheet: SheetHandle) => unknown;
    readonly onSubmit?: (form: HTMLFormElement, sheet: SheetHandle) => unknown;
    readonly onClose?: () => void;
}

export function openSheet(options: SheetOptions): SheetHandle {
    const dialog = document.createElement("dialog");
    dialog.className = `sheet ${options.className ?? ""}`;
    dialog.setAttribute("aria-label", options.title);
    const frame = (body: SafeHtml) => html`
        <div class="sheet__grip" aria-hidden="true"></div>
        <header class="sheet__head">
            <h2 class="sheet__title">${options.title}</h2>
            <button class="icon-btn" type="button" data-act="sheet-close" aria-label="Close">${icon("close")}</button>
        </header>
        <div class="sheet__body">${body}</div>`;
    morph(dialog, frame(options.body));
    document.body.append(dialog);
    let closed = false;
    const handle: SheetHandle = {
        element: dialog,
        update(body) { morph(dialog, frame(body)); },
        close() {
            if (closed) return;
            closed = true;
            // Leaving: it slides away, but no longer takes taps or focus.
            dialog.inert = true;
            dialog.classList.add("is-closing");
            window.setTimeout(() => { dialog.close(); dialog.remove(); options.onClose?.(); }, reducedMotion() ? 0 : 200);
        },
    };
    dialog.addEventListener("click", async (event) => {
        if (event.target === dialog) { handle.close(); return; }
        const action = closestAction(event);
        if (!action) return;
        if (action.dataset.act === "sheet-close") { handle.close(); return; }
        if (options.onAction && (await options.onAction(action, handle)) === true) handle.close();
    });
    dialog.addEventListener("submit", async (event) => {
        event.preventDefault();
        const form = event.target;
        if (form instanceof HTMLFormElement && options.onSubmit && (await options.onSubmit(form, handle)) === true) handle.close();
    });
    dialog.addEventListener("cancel", (event) => { event.preventDefault(); handle.close(); });
    dialog.showModal();
    const focusTarget = dialog.querySelector<HTMLElement>("[autofocus]");
    focusTarget?.focus();
    return handle;
}

export function confirmSheet(title: string, message: string, confirmLabel: string, danger = false): Promise<boolean> {
    return new Promise((resolve) => {
        let answered = false;
        openSheet({
            title,
            className: "sheet--compact",
            body: html`
                <p class="sheet__lead">${message}</p>
                <div class="sheet__actions">
                    <button class="btn btn--quiet" type="button" data-act="no">Keep it</button>
                    <button class="btn ${danger ? "btn--danger" : "btn--primary"}" type="button" data-act="yes" autofocus>${confirmLabel}</button>
                </div>`,
            onAction(action) {
                answered = true;
                resolve(action.dataset.act === "yes");
                return true;
            },
            onClose() { if (!answered) resolve(false); },
        });
    });
}

// ---------------------------------------------------------------- shared bits of markup

export function progressRing(percent: number, size = 56, label?: string): SafeHtml {
    const radius = size / 2 - 4;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference * (1 - Math.min(100, Math.max(0, percent)) / 100);
    return html`<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${label ?? `${percent}%`}">
        <circle class="ring__track" cx="${size / 2}" cy="${size / 2}" r="${radius}"/>
        <circle class="ring__value" cx="${size / 2}" cy="${size / 2}" r="${radius}" stroke-dasharray="${circumference.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}"/>
    </svg>`;
}

const TIP_PREFIX = "ayana.tip.";

function tipSeen(id: string): boolean {
    try { return localStorage.getItem(TIP_PREFIX + id) === "seen"; }
    catch { return false; }
}

/** Closes a tip for good. */
export function dismissTip(id: string): void {
    try { localStorage.setItem(TIP_PREFIX + id, "seen"); }
    catch { /* It may show again; nothing is lost. */ }
}

/** A tip shown once where a hidden gesture lives, until it's closed. */
export function tip(id: string, body: SafeHtml): SafeHtml {
    if (tipSeen(id)) return html``;
    return html`<aside class="tip" data-key="tip-${id}" data-tip="${id}">
        ${icon("sparkle", "icon icon--sm")}<p>${body}</p>
        <button class="icon-btn icon-btn--sm" type="button" data-act="tip-close" data-tip="${id}" aria-label="Got it">${icon("close", "icon icon--sm")}</button>
    </aside>`;
}

export function emptyNote(title: string, body: string): SafeHtml {
    return html`<div class="empty"><p class="empty__title">${title}</p><p class="empty__body">${body}</p></div>`;
}

import { THINGS_MODES, groupOf, type JourneyModel, type PackingEntry, type ThingsMode } from "../../application";
import type { TripItemState } from "../../domain";
import type { ScreenContext } from "../contracts";
import { closestAction, errorMessage, haptic, html, morph, reducedMotion } from "../dom";
import { plural } from "../format";
import { icon, type IconName } from "../icons";
import { tripHue } from "../sky";
import { toast } from "../ui";

interface SweepCopy {
    readonly title: string;
    readonly yes: string;
    readonly no: string;
    readonly done: (count: number) => string;
    readonly allDone: string;
    readonly target: TripItemState;
}

const COPY: Readonly<Record<ThingsMode, SweepCopy>> = {
    pack: { title: "Packing", yes: "Packed", no: "Later", done: (count) => `${plural(count, "thing")} packed`, allDone: "Everything is packed.", target: "packed" },
    away: { title: "Before you leave", yes: "Got it", no: "Not here", done: (count) => `${plural(count, "thing")} with you`, allDone: "You have everything.", target: "with-me" },
    return: { title: "Packing for home", yes: "Packed", no: "Missing", done: (count) => `${plural(count, "thing")} packed for home`, allDone: "Everything is coming home.", target: "return-packed" },
    home: { title: "Unpacking", yes: "Home", no: "Not yet", done: (count) => `${plural(count, "thing")} home`, allDone: "Everything made it home.", target: "home" },
};

const CATEGORY_ICONS: Readonly<Record<string, IconName>> = {
    Electronics: "plug",
    Clothing: "shirt",
    Toiletries: "drop",
    Medicines: "pill",
    "Documents & money": "passport",
    "Food & snacks": "bowl",
    "Bedding & linen": "bed",
};

function queueFor(journey: JourneyModel, mode: ThingsMode): PackingEntry[] {
    const states = mode === "away" ? ["with-me", "packed"] : THINGS_MODES[mode].pending;
    const chosen = journey.packing.entries.filter((entry) => !entry.tripItem.maybe && states.includes(entry.tripItem.state));
    // Bag by bag: groups in the order they were written, things in written order within each.
    const order = new Map<string, number>();
    journey.packing.entries.forEach((entry) => { if (!order.has(groupOf(entry))) order.set(groupOf(entry), order.size); });
    return [...chosen].sort((a, b) => (order.get(groupOf(a)) ?? 0) - (order.get(groupOf(b)) ?? 0));
}

/**
 * A calm, full-screen pass over your things, one at a time: tap or swipe right if
 * you have it, left if you don't. Anything missing can become a reminder.
 */
export function openSweep(context: ScreenContext, journey: JourneyModel, mode: ThingsMode, onClose: () => void): void {
    const copy = COPY[mode];
    const queue = queueFor(journey, mode);
    if (queue.length === 0) {
        toast(journey.things.lost.length ? "Some things are still lost." : copy.allDone, undefined, "good");
        return;
    }
    const decisions: Array<{ entry: PackingEntry; kept: boolean; previous: TripItemState }> = [];
    const dialog = document.createElement("dialog");
    dialog.className = "sweep";
    dialog.style.setProperty("--hue", String(tripHue(journey.trip.id)));
    dialog.setAttribute("aria-label", copy.title);
    document.body.append(dialog);

    const current = () => queue[decisions.length];
    const render = () => {
        const entry = current();
        const done = decisions.length;
        const percent = Math.round((done / queue.length) * 100);
        if (!entry) {
            const missing = decisions.filter((decision) => !decision.kept).map((decision) => decision.entry);
            const kept = decisions.length - missing.length, partial = missing.length > 0 || journey.things.lost.length > 0;
            morph(dialog, html`
                <div class="sweep__top">
                    <button class="icon-btn" type="button" data-act="close" aria-label="Close">${icon("close")}</button>
                </div>
                <div class="sweep__end">
                    <div class="sweep__seal ${partial ? "is-partial" : ""}" aria-hidden="true">${icon(partial ? "sparkle" : "check", "icon icon--xl")}</div>
                    <h2 class="sweep__headline">${partial ? copy.done(kept) : copy.allDone}</h2>
                    ${missing.length ? html`
                        <p class="sweep__lead">Not with you: ${missing.map((item) => item.item.name).join(", ")}.</p>
                        ${mode === "pack" ? "" : html`<button class="btn btn--quiet" type="button" data-act="remind">Remind me to find ${missing.length === 1 ? "it" : "them"}</button>`}` : ""}
                    <button class="btn btn--primary btn--wide" type="button" data-act="close" autofocus>Done</button>
                </div>`);
            dialog.querySelector<HTMLElement>("[autofocus]")?.focus();
            return;
        }
        morph(dialog, html`
            <div class="sweep__top">
                <button class="icon-btn" type="button" data-act="close" aria-label="Close">${icon("close")}</button>
                <div class="sweep__progress"><span style="width:${percent}%"></span></div>
                <span class="sweep__count">${done + 1} / ${queue.length}</span>
                <button class="icon-btn" type="button" data-act="undo" aria-label="Undo last" ${done === 0 ? "disabled" : ""}>${icon("undo")}</button>
            </div>
            <p class="sweep__title">${copy.title}</p>
            <div class="sweep__stage">
                <article class="sweep-card" data-key="${entry.tripItem.id}" data-card>
                    <span class="sweep-card__glyph" aria-hidden="true">${icon(CATEGORY_ICONS[groupOf(entry)] ?? "bag", "icon")}</span>
                    <p class="sweep-card__category">${groupOf(entry)}${(() => {
                        const inGroup = queue.filter((candidate) => groupOf(candidate) === groupOf(entry));
                        return inGroup.length > 1 ? ` · ${inGroup.indexOf(entry) + 1} of ${inGroup.length}` : "";
                    })()}</p>
                    <h2 class="sweep-card__name">${entry.item.name}</h2>
                    ${entry.tripItem.quantity > 1 ? html`<p class="sweep-card__qty">× ${entry.tripItem.quantity}</p>` : ""}
                    ${entry.tripItem.location ? html`<p class="sweep-card__where">${icon("pin", "icon icon--sm")} at ${entry.tripItem.location}</p>` : ""}
                    ${entry.tripItem.bag ? html`<p class="sweep-card__where">${icon("bag", "icon icon--sm")} in ${entry.tripItem.bag}</p>` : ""}
                    ${entry.tripItem.toGet ? html`<p class="sweep-card__where sweep-card__where--get">Still to get</p>` : ""}
                    <span class="sweep-card__stamp sweep-card__stamp--yes" aria-hidden="true">${copy.yes}</span>
                    <span class="sweep-card__stamp sweep-card__stamp--no" aria-hidden="true">${copy.no}</span>
                </article>
            </div>
            <div class="sweep__actions">
                <button class="sweep-btn sweep-btn--no" type="button" data-act="no">${icon("close")}<span>${copy.no}</span></button>
                <button class="sweep-btn sweep-btn--yes" type="button" data-act="yes" autofocus>${icon("check")}<span>${copy.yes}</span></button>
            </div>
            <p class="sweep__hint">Swipe right if you have it, left if you don't.</p>`);
        dialog.querySelector<HTMLElement>("[data-act=yes]")?.focus({ preventScroll: true });
    };

    const decide = async (kept: boolean) => {
        const entry = current();
        if (!entry) return;
        const card = dialog.querySelector<HTMLElement>("[data-card]");
        haptic(kept ? 10 : [6, 40, 6]);
        if (kept && entry.tripItem.state !== copy.target) {
            await context.deps.packing.setState(entry.tripItem.id, copy.target);
        }
        decisions.push({ entry, kept, previous: entry.tripItem.state });
        if (card && !reducedMotion()) {
            await card.animate(
                [{ transform: card.style.transform || "none", opacity: 1 }, { transform: `translateX(${kept ? 120 : -120}%) rotate(${kept ? 12 : -12}deg)`, opacity: 0 }],
                { duration: 260, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" },
            ).finished.catch(() => undefined);
        }
        render();
    };

    const undo = async () => {
        const last = decisions[decisions.length - 1];
        if (!last) return;
        if (last.kept && last.previous !== copy.target) await context.deps.packing.setState(last.entry.tripItem.id, last.previous);
        decisions.pop();
        render();
    };

    const close = () => {
        dialog.classList.add("is-closing");
        window.setTimeout(() => { dialog.close(); dialog.remove(); }, reducedMotion() ? 0 : 200);
        if (decisions.length) context.changed();
        onClose();
    };

    // A close or undo waits for every accepted decision, including its durable save.
    let pending = Promise.resolve();
    const sequence = (work: () => void | Promise<void>) => {
        pending = pending.then(work).catch((error: unknown) => { toast(errorMessage(error), undefined, "bad"); });
        return pending;
    };
    dialog.addEventListener("click", (event) => {
        const action = closestAction(event);
        void sequence(async () => {
        switch (action?.dataset.act) {
            case "yes": await decide(true); break;
            case "no": await decide(false); break;
            case "undo": await undo(); break;
            case "close": close(); break;
            case "remind": {
                const missing = decisions.filter((decision) => !decision.kept).map((decision) => decision.entry.item.name);
                await context.deps.tasks.create(journey.trip.id, { title: `Find ${missing.join(", ")}`, priority: "important" });
                toast("Reminder added to your plan", undefined, "good");
                close();
                break;
            }
        }
        });
    });
    dialog.addEventListener("keydown", (event) => {
        if (!current()) return;
        if (event.key === "ArrowRight") { event.preventDefault(); void sequence(() => decide(true)); }
        else if (event.key === "ArrowLeft") { event.preventDefault(); void sequence(() => decide(false)); }
        else if (event.key === "Backspace") { event.preventDefault(); void sequence(undo); }
    });
    dialog.addEventListener("cancel", (event) => { event.preventDefault(); void sequence(close); });

    // Swipe: drag the card; past a threshold it decides.
    let startX = 0;
    let dragging: HTMLElement | null = null;
    dialog.addEventListener("pointerdown", (event) => {
        const card = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-card]") : null;
        if (!card) return;
        dragging = card;
        startX = event.clientX;
        card.setPointerCapture(event.pointerId);
        card.classList.add("is-dragging");
    });
    dialog.addEventListener("pointermove", (event) => {
        if (!dragging) return;
        const dx = event.clientX - startX;
        dragging.style.transform = `translateX(${dx}px) rotate(${dx / 18}deg)`;
        dragging.dataset.lean = dx > 40 ? "yes" : dx < -40 ? "no" : "";
    });
    const release = (event: PointerEvent) => {
        if (!dragging) return;
        const dx = event.clientX - startX;
        const card = dragging;
        dragging = null;
        card.classList.remove("is-dragging");
        if (Math.abs(dx) > 90) { void sequence(() => decide(dx > 0)); return; }
        card.style.transform = "";
        card.dataset.lean = "";
    };
    dialog.addEventListener("pointerup", release);
    dialog.addEventListener("pointercancel", release);

    render();
    dialog.showModal();
}

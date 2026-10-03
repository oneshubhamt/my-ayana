import { THING_STATE_WORDS, Temporal, type ActCandidate, type ActChange, type ActRecord } from "../../application";
import { html, type SafeHtml } from "../dom";
import { dayName, localClock, money } from "../format";
import type { IconName } from "../icons";
import type { AskView } from "./answers";

/**
 * An act on something already kept, shown before it happens: the record it means, and its
 * before → after. Enter applies it; an Undo follows.
 */
const RECORD_ICONS: Readonly<Record<ActRecord, IconName>> = {
    thing: "bag", expense: "wallet", payable: "wallet", plan: "calendar", task: "task", prep: "task", person: "pin",
};
const RECORD_WORDS: Readonly<Record<ActRecord, string>> = {
    thing: "thing", expense: "spending", payable: "to pay", plan: "plan", task: "to-do", prep: "before you go", person: "plan",
};

function moment(local: string, allDay: boolean, today: string): string {
    const day = dayName(local.slice(0, 10), today);
    if (allDay) return `${day} · all day`;
    const [hour = 0, minute = 0] = local.slice(11, 16).split(":").map(Number);
    return `${day} · ${localClock(hour, minute)}`;
}

function label(change: ActChange): string {
    switch (change.kind) {
        case "state": return THING_STATE_WORDS[change.to].replace(/^./, (first) => first.toUpperCase());
        case "remove": return "Remove";
        case "rename": return "Rename";
        case "quantity": return "How many";
        case "group": return "Move";
        case "amount": return "Correct";
        case "done": return "Done";
        case "when": return "Move";
        case "met": return "Met";
        case "paid": return "Paid";
    }
}

/** "to pack → packed", "₹450 → ₹500", "Fri · 8:00 PM → Fri · 9:00 PM". */
export function changeWords(change: ActChange, currency: string, today: string): string {
    switch (change.kind) {
        case "state": return `${THING_STATE_WORDS[change.from]} → ${THING_STATE_WORDS[change.to]}`;
        case "remove": return "taken off";
        case "rename": return `→ ${change.to}`;
        case "quantity": return `${change.from} → ${change.to}`;
        case "group": return `${change.from} → ${change.to}`;
        case "amount": return `${change.from !== undefined ? `${money(change.from, currency)} → ` : ""}${money(change.to, currency)}`;
        case "done": return "ticked";
        case "when": return `${moment(change.from, false, today)} → ${moment(change.to, change.allDay, today)}`;
        case "met": return change.plan;
        case "paid": return change.amount !== undefined ? `${money(change.amount, currency)}, recorded as spent` : "marked paid";
    }
}

export function actView(candidate: ActCandidate, today: string): AskView {
    return {
        icon: RECORD_ICONS[candidate.record],
        label: label(candidate.change),
        body: html`<strong>${candidate.name}</strong><small>${changeWords(candidate.change, candidate.currency, today)}</small>`,
    };
}

/** Several of yours match: each as a choice, never one picked silently. */
export function pickList(candidates: readonly ActCandidate[], most: number): SafeHtml {
    const shown = candidates.slice(0, most);
    return html`<div class="capture-hint__picks" role="group" aria-label="Which one?">
        ${shown.map((candidate, index) => html`<button class="capture-hint__or" type="button" data-act="pick" data-index="${String(index)}"><span class="capture-hint__or-word">${label(candidate.change).toLocaleLowerCase()}</span><strong>${candidate.name}</strong><small>${RECORD_WORDS[candidate.record]}</small></button>`)}
        ${candidates.length > most ? html`<p class="capture-hint__more">${String(candidates.length - most)} more match; add a word to say which</p>` : ""}
    </div>`;
}

export const todayIn = (timeZone: string | undefined) => Temporal.dateInTimeZone(new Date(), timeZone ?? Temporal.systemTimeZone());

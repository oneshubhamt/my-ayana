import { Routes } from "../../application";
import type { Trip } from "../../domain";
import { html, type SafeHtml } from "../dom";
import { dateRange } from "../format";
import { icon } from "../icons";
import { tripHue } from "../sky";

/** The frame shared by a journey's quieter pages: back to the journey, its colour, a title. */
export function sectionFrame(trip: Trip, title: string, lead: string | SafeHtml, content: SafeHtml): SafeHtml {
    return html`<div class="page section-page" style="--hue:${tripHue(trip.id)}">
        <nav class="topbar"><a class="topbar__back" href="${Routes.trip(trip.id)}">${icon("back")}<span>${trip.name}</span></a></nav>
        <header class="page-head">
            <p class="page-head__eyebrow">${trip.name} · ${dateRange(trip.startDate, trip.endDate)}</p>
            <h1 class="page-head__title" tabindex="-1" data-focus-target>${title}</h1>
            <p class="page-head__lead">${lead}</p>
        </header>
        ${content}
    </div>`;
}

/** A single-line adder, like the ones inside packing groups. */
export function adder(name: string, placeholder: string, label: string): SafeHtml {
    return html`<form class="add-thing add-thing--flush" data-form="${name}" autocomplete="off">
        <span class="add-thing__plus" aria-hidden="true">${icon("plus", "icon icon--sm")}</span>
        <input name="line" maxlength="600" placeholder="${placeholder}" aria-label="${label}" enterkeyhint="done">
    </form>`;
}


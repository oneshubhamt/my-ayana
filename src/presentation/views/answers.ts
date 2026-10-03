import { Routes, Temporal, type AppPlace, type Answer, type Ask, type JourneyPart, type ThingsMode, type TimelineEntry } from "../../application";
import { html, type SafeHtml } from "../dom";
import { clock, dayName, money, plural } from "../format";
import type { IconName } from "../icons";
import type { Chapter } from "./chapters";

/**
 * A question or jump in the + bar, shown where the guess would be: what it found, and where
 * Enter goes. Nothing here changes anything.
 */
export interface AskView {
    readonly icon: IconName;
    readonly label: string;
    readonly body: SafeHtml;
}

const PART_NAMES: Readonly<Record<JourneyPart, string>> = {
    days: "Days", company: "People & places", money: "Money", things: "Things", rhythm: "Rhythm", journal: "Journal",
};
const PART_ICONS: Readonly<Record<JourneyPart, IconName>> = {
    days: "calendar", company: "pin", money: "wallet", things: "bag", rhythm: "sparkle", journal: "note",
};
const PLACES: Readonly<Record<AppPlace, { readonly name: string; readonly hash: string; readonly icon: IconName }>> = {
    home: { name: "Home", hash: Routes.home, icon: "home" },
    journeys: { name: "All journeys", hash: Routes.journeys, icon: "suitcase" },
    library: { name: "Your things", hash: Routes.things, icon: "bag" },
    settings: { name: "Settings", hash: Routes.settings, icon: "settings" },
    inbox: { name: "Inbox", hash: Routes.inbox, icon: "inbox" },
    people: { name: "People", hash: Routes.people, icon: "pin" },
    documents: { name: "Documents", hash: Routes.documents, icon: "passport" },
    guide: { name: "How Ayana works", hash: Routes.guide, icon: "help" },
};
const LEFT_LABELS: Readonly<Record<ThingsMode, string>> = {
    pack: "Still to pack", away: "Not yet with you", return: "Still to pack for home", home: "Still to unpack",
};

/** Where Enter takes it: a page, or a journey opened at one of its parts. */
export function whereTo(ask: Ask, tripId: string | undefined): { readonly hash: string; readonly chapter?: Chapter } | undefined {
    if (ask.kind === "go") {
        if (ask.place) return { hash: PLACES[ask.place].hash };
        const id = ask.tripId ?? tripId;
        return id ? { hash: Routes.trip(id), ...(ask.part ? { chapter: ask.part } : {}) } : undefined;
    }
    if (!tripId) return undefined;
    const chapter: Chapter = ask.kind === "spent" || ask.kind === "owed" ? "money" : ask.kind === "left" ? "things" : ask.kind === "meeting" ? "company" : "days";
    return { hash: Routes.trip(tripId), chapter };
}

export function goView(ask: Extract<Ask, { kind: "go" }>, journeyName: string | undefined): AskView {
    if (ask.place) return { icon: PLACES[ask.place].icon, label: "Go to", body: html`<strong>${PLACES[ask.place].name}</strong>` };
    const part = ask.part ? PART_NAMES[ask.part] : undefined;
    return {
        icon: ask.part ? PART_ICONS[ask.part] : "suitcase",
        label: "Go to",
        body: journeyName ? html`<strong>${journeyName}</strong>${part ? html`<small>${part}</small>` : ""}` : html`<strong>${part ?? "Journey"}</strong><small>open a journey first</small>`,
    };
}

export const ASK_WITHOUT_JOURNEY: AskView = { icon: "help", label: "Ask", body: html`<strong>Open a journey to ask about it</strong>` };
export const ASK_LOADING: AskView = { icon: "help", label: "Ask", body: html`<strong>…</strong>` };

const few = (titles: readonly string[], count = 3) => titles.slice(0, count).join(", ") + (titles.length > count ? `, +${titles.length - count}` : "");

function when(entry: TimelineEntry): string {
    return entry.at && !entry.allDay ? `${clock(entry.at, entry.timeZone ?? Temporal.systemTimeZone())} ${entry.title}` : entry.title;
}

export function answerView(answer: Answer, today: string): AskView {
    switch (answer.kind) {
        case "spent": {
            const label = ["Spent", answer.on ? `on ${answer.on.toLocaleLowerCase()}` : "", answer.day ? `· ${dayName(answer.day, today).toLocaleLowerCase()}` : ""].filter(Boolean).join(" ");
            if (!answer.count) return { icon: "wallet", label, body: html`<strong>Nothing yet</strong>` };
            const shape = !answer.on && answer.categories.length > 1 ? few(answer.categories.map((entry) => `${entry.name} ${money(entry.amount, answer.currency)}`), 2) : plural(answer.count, "payment");
            return { icon: "wallet", label, body: html`<strong>${money(answer.total, answer.currency)}</strong><small>${shape}</small>` };
        }
        case "day": {
            const label = dayName(answer.date, today);
            if (answer.past) return { icon: "calendar", label, body: html`<strong>That day has passed</strong>` };
            if (!answer.entries.length) return { icon: "calendar", label, body: html`<strong>Nothing planned</strong>` };
            return { icon: "calendar", label, body: html`<strong>${plural(answer.entries.length, "thing")}</strong><small>${few(answer.entries.map(when))}</small>` };
        }
        case "next": {
            const entry = answer.entry;
            if (!entry) return { icon: "clock", label: "Next", body: html`<strong>Nothing coming up</strong>` };
            const day = entry.at ? dayName(Temporal.dateInTimeZone(new Date(entry.at), entry.timeZone ?? Temporal.systemTimeZone()), today) : "";
            return { icon: "clock", label: "Next", body: html`<strong>${entry.title}</strong><small>${[day, entry.at && !entry.allDay ? clock(entry.at, entry.timeZone ?? Temporal.systemTimeZone()) : ""].filter(Boolean).join(" · ")}</small>` };
        }
        case "left": {
            const label = LEFT_LABELS[answer.mode];
            if (!answer.names.length) return { icon: "bag", label, body: html`<strong>Nothing left</strong>` };
            return { icon: "bag", label, body: html`<strong>${answer.names.length} of ${answer.total}</strong><small>${few(answer.names, 4)}</small>` };
        }
        case "owed":
            if (!answer.entries.length) return { icon: "wallet", label: "Still to pay", body: html`<strong>Nothing to pay</strong>` };
            return { icon: "wallet", label: "Still to pay", body: html`<strong>${money(answer.total, answer.currency)}</strong><small>${few(answer.entries.map((entry) => entry.title))}</small>` };
        case "todo":
            if (!answer.entries.length) return { icon: "task", label: "To do", body: html`<strong>Nothing to do</strong>` };
            return { icon: "task", label: "To do", body: html`<strong>${plural(answer.entries.length, "to-do")}</strong><small>${few(answer.entries.map((entry) => entry.title))}</small>` };
        case "meeting": {
            const [first] = answer.people;
            if (!first) return { icon: "pin", label: "Expecting", body: html`<strong>No one expected</strong>` };
            const soonest = `${dayName(Temporal.dateInTimeZone(new Date(first.at), first.timeZone), today)} · ${first.plan}`;
            return { icon: "pin", label: "Expecting", body: html`<strong>${few(answer.people.map((person) => person.name))}</strong><small>${soonest}</small>` };
        }
    }
}

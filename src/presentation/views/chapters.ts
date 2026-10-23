import { budgetBalance } from "../../domain/graph/money";
import { STORAGE } from "../../domain/storage";
import { Routes, Temporal, type DayMark, type JourneyModel, type TimelineEntry, type TimelineGroup } from "../../application";
import { html, type SafeHtml } from "../dom";
import { clock, dayName, money, moneyAmount, moneyTotal, plural, until } from "../format";
import { icon, type IconName } from "../icons";

/**
 * The parts of a journey, each with its own quiet way of showing itself: things laid
 * out, days on a rail, money as a figure and its shape, the journal as its latest line,
 * rhythm as dots, company as faces. Same anatomy, equal standing.
 */

export type Chapter = "things" | "days" | "money" | "journal" | "rhythm" | "company";

/** Which part leads depends on the moment: packing before, days while away, memories after. */
/**
 * Every part of a journey always sits in the same place: the order of a day away.
 * The index under the sky and the tiles on Home never move.
 */
export const CHAPTERS: readonly Chapter[] = ["days", "company", "money", "things", "rhythm", "journal"];

/**
 * The journey page keeps that order, with at most one card leading because it matters now:
 * things before leaving and on the last day (packing, then packing for home), the journal
 * once home. The others keep their places.
 */
export function chapterOrder(journey: JourneyModel): Chapter[] {
    const lead: Chapter | undefined = journey.phase === "before" || journey.phase === "return" ? "things"
        : journey.phase === "after" ? "journal"
        : undefined;
    return lead ? [lead, ...CHAPTERS.filter((chapter) => chapter !== lead)] : [...CHAPTERS];
}

const CHAPTER_META: Readonly<Record<Chapter, { readonly label: string; readonly icon: IconName }>> = {
    things: { label: "Things", icon: "bag" },
    days: { label: "Days", icon: "calendar" },
    money: { label: "Money", icon: "wallet" },
    journal: { label: "Journal", icon: "note" },
    rhythm: { label: "Rhythm", icon: "sparkle" },
    company: { label: "People", icon: "pin" },
};

/** A quiet index under the sky: every part one tap away, with a word on where it stands. */
export function chapterIndex(journey: JourneyModel, order: readonly Chapter[]): SafeHtml {
    const g = journey.glance;
    const habitsKept = g.rhythm.habits.filter((habit) => habit.status.satisfied).length;
    // A few words each, so the index reads as a sentence about the journey, not a row of numbers.
    const things = journey.things;
    const thingsWord: Record<typeof things.mode, string> = { pack: "packed", away: "with you", return: "for home", home: "home" };
    const planned = g.days.filter((day) => !day.isPast).reduce((sum, day) => sum + day.count, 0);
    const next = journey.next;
    const detail: Record<Chapter, string> = {
        things: things.total ? `${things.done.length}/${things.total} ${thingsWord[things.mode]}` : "",
        days: next?.at && !next.allDay && next.timeZone ? `next ${clock(next.at, next.timeZone)}` : planned ? `${planned} planned` : "",
        money: g.money.spent ? `${moneyTotal(g.money.total)} spent` : journey.money.summary.payableCount ? `${moneyTotal(g.money.pending)} pending` : "",
        journal: journey.more.journal ? plural(journey.more.journal, "entry", "entries") : "",
        rhythm: g.rhythm.habits.length ? `${habitsKept}/${g.rhythm.habits.length} today` : g.rhythm.goals.length ? `${g.rhythm.goals.filter((goal) => goal.done).length}/${g.rhythm.goals.length} goals` : "",
        company: g.company.expected.some((person) => person.isToday) ? "someone today"
            : journey.phase === "before" && g.company.expected.length ? `${g.company.expected.length} to meet`
            : g.company.people.length ? `${g.company.people.length} met`
            : g.company.expected.length ? `${g.company.expected.length} to meet`
            : g.company.places.length ? plural(g.company.places.length, "place") : "",
    };
    return html`<nav class="chapters" aria-label="Parts of this journey">
        ${order.map((chapter) => html`<button class="chapters__item" type="button" data-act="chapter" data-chapter="${chapter}" data-key="chapter-${chapter}">
            ${icon(CHAPTER_META[chapter].icon, "icon icon--sm")}<span>${CHAPTER_META[chapter].label}</span>${detail[chapter] ? html`<small>${detail[chapter]}</small>` : ""}
        </button>`)}
        ${journey.sideTrips?.length ? html`<button class="chapters__item" type="button" data-act="chapter" data-chapter="side-trips">${icon("pin", "icon icon--sm")}<span>Side trips</span><small>${journey.sideTrips.length}</small></button>` : ""}
    </nav>`;
}

/** The shared head of every part: a small medallion, a serif title, one line of where it stands. */
export function chapterHead(chapter: Chapter, title: string, sub: SafeHtml | string, action?: SafeHtml): SafeHtml {
    return html`<header class="chapter__head">
        <span class="chapter__medal" aria-hidden="true">${icon(CHAPTER_META[chapter].icon, "icon icon--sm")}</span>
        <div class="chapter__titles">
            <h2 class="card__title" id="chapter-${chapter}-title">${title}</h2>
            <p class="card__sub">${sub}</p>
        </div>
        ${action ?? ""}
    </header>`;
}

// ------------------------------------------------------------------ days

const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const weekday = (date: string) => WEEKDAY[new Date(`${date}T12:00:00Z`).getUTCDay()] ?? "";

/** The day a journey's plan opens on: today while away, else the first day with something in it. */
export function defaultDay(journey: JourneyModel): string {
    const days = ribbonDays(journey);
    return days.find((day) => day.isToday)?.date ?? days.find((day) => day.count > 0)?.date ?? days[0]?.date ?? journey.today;
}

/** The journey's days still ahead, plus any other day with something on it (a call to make before leaving). */
export function ribbonDays(journey: JourneyModel, chosen?: string): DayMark[] {
    // the days ahead, and a past day too when one was chosen (from a marker on the hero's bow)
    const ahead = journey.glance.days.filter((day) => !day.isPast || day.date === chosen);
    const known = new Set(ahead.map((day) => day.date));
    const extra = journey.timeline
        .filter((group) => group.key === "day" && group.date && !known.has(group.date))
        .map((group): DayMark => ({ date: group.date ?? journey.today, count: group.entries.length, spent: 0, isToday: group.date === journey.today, isPast: false }));
    const days = [...ahead, ...extra].sort((a, b) => a.date.localeCompare(b.date));
    return days.length ? days : journey.glance.days.slice(-1);
}

export function daysCard(journey: JourneyModel, selected: string): SafeHtml {
    const days = ribbonDays(journey, selected);
    const currency = journey.money.settings.currency;
    const dayGroup = journey.timeline.find((group) => group.key === "day" && group.date === selected);
    const loose = (key: TimelineGroup["key"]) => journey.timeline.find((group) => group.key === key);
    const next = journey.next;
    const left = days.filter((day) => !day.isToday).length;
    const sub = next
        ? html`Next · ${next.title}${next.at && !next.allDay ? html` <span class="card__sub-soft">${until(next.at) || ""}</span>` : ""}`
        : journey.phase === "after" ? "The journey is done" : journey.timeline.length ? "All caught up" : "Nothing planned yet";
    return html`<section class="card chapter chapter--days" id="chapter-days" aria-labelledby="chapter-days-title">
        ${chapterHead("days", "Days", sub, journey.phase === "away" && left ? html`<span class="chapter__aside">${plural(left, "day")} left</span>` : undefined)}
        ${days.length > 1 ? html`<div class="ribbon" role="tablist" aria-label="Days">
            ${days.map((day) => html`<button class="ribbon__day ${day.date === selected ? "is-on" : ""} ${day.isToday ? "is-today" : ""}" type="button" role="tab"
                aria-selected="${day.date === selected ? "true" : "false"}" data-act="day" data-date="${day.date}" data-key="day-${day.date}"
                aria-label="${dayName(day.date, journey.today)}${day.count ? `, ${plural(day.count, "thing")}` : ""}">
                <small>${day.isToday ? "Today" : weekday(day.date)}</small>
                <strong>${Number(day.date.slice(8))}</strong>
                <span class="ribbon__dots" aria-hidden="true">${Array.from({ length: Math.min(day.count, 3) }, () => html`<i></i>`)}</span>
            </button>`)}
        </div>` : ""}
        ${loose("overdue") ? looseEnds("Overdue", loose("overdue"), currency, true) : ""}
        ${rail(journey, selected, dayGroup?.entries ?? [], currency)}
        ${loose("before") ? looseEnds("Before you go", loose("before"), currency) : ""}
        ${loose("anytime") ? looseEnds("Anytime", loose("anytime"), currency) : ""}
    </section>`;
}

function looseEnds(label: string, group: TimelineGroup | undefined, currency: string, urgent = false): SafeHtml {
    if (!group) return html``;
    return html`<div class="loose" data-key="loose-${group.key}">
        <p class="loose__label ${urgent ? "is-urgent" : ""}">${label}</p>
        <ul class="loose__list" role="list">${group.entries.map((entry) => momentRow(entry, currency))}</ul>
    </div>`;
}

/** One day as a line in time: each plan's tick sits on the line, and now is marked. */
function rail(journey: JourneyModel, date: string, entries: readonly TimelineEntry[], currency: string): SafeHtml {
    const isToday = date === journey.today;
    const nowIso = new Date().toISOString();
    const nowIndex = isToday ? entries.findIndex((entry) => !entry.allDay && entry.at !== undefined && entry.at > nowIso) : -1;
    const rows: SafeHtml[] = entries.map((entry) => momentRow(entry, currency, true));
    if (isToday && entries.length) rows.splice(nowIndex === -1 ? rows.length : nowIndex, 0, html`<li class="rail__now" data-key="now" aria-label="Now"><span>now</span></li>`);
    return html`<div class="rail-wrap" data-key="rail-${date}">
        ${entries.length
            ? html`<ol class="rail" role="list">${rows}</ol>`
            : html`<p class="rail__empty">${isToday ? "Nothing planned today." : `A free ${weekday(date)}.`} Type a plan into <strong>+</strong>, like <em>dinner 8pm</em>.</p>`}
    </div>`;
}

function momentRow(entry: TimelineEntry, currency: string, onRail = false): SafeHtml {
    // A plan over several days says which of its days this is.
    const time = entry.kind === "payment"
        ? (entry.sum ? moneyAmount(entry.sum) : entry.amount !== undefined ? money(entry.amount, entry.currency ?? currency) : "")
        : entry.span && entry.allDay ? `${entry.span.day} of ${entry.span.of}`
        : entry.at && entry.timeZone && !entry.allDay ? clock(entry.at, entry.timeZone) : "";
    const glyph = entry.kind === "payment" ? icon("wallet", "icon icon--xs") : entry.important ? icon("sparkle", "icon icon--xs") : "";
    return html`<li class="moment moment--${entry.kind} ${entry.done || entry.cancelled ? "is-done" : ""} ${onRail ? "moment--rail" : ""}" data-key="${entry.kind}-${entry.id}-${entry.nominal?.day ?? ""}-${entry.nominal?.time ?? ""}">
        ${onRail ? html`<span class="moment__clock">${time || (entry.allDay ? "all day" : "")}</span>` : ""}
        <button class="moment__tick" type="button" data-act="complete" data-kind="${entry.kind}" data-id="${entry.id}" data-occurrence="${entry.occurrenceDate ?? ""}" data-nominal-day="${entry.nominal?.day ?? ""}" data-nominal-time="${entry.nominal?.time ?? ""}" ${entry.cancelled ? "disabled" : ""} data-done="${entry.done ? "1" : "0"}" aria-pressed="${entry.done ? "true" : "false"}" aria-label="${entry.done ? "Mark not done" : entry.kind === "payment" ? "Mark paid" : "Mark done"}: ${entry.title}">
            <span class="tick" aria-hidden="true">${icon("check", "icon icon--tick")}</span>
        </button>
        <button class="moment__body" type="button" data-act="open-moment" data-kind="${entry.kind}" data-id="${entry.id}">
            ${onRail ? (glyph ? html`<span class="moment__time">${glyph}</span>` : "") : html`<span class="moment__time">${time || glyph}</span>`}
            <span class="moment__title">${entry.title}${entry.cancelled ? " · cancelled" : ""}</span>
            ${entry.people?.length ? html`<span class="moment__faces" aria-label="${entry.people.map((person) => `${person.name}${person.met ? "" : ", not met yet"}`).join("; ")}">${entry.people.slice(0, 4).map((person) => faceMark(person.name, !person.met))}</span>` : ""}
            ${entry.location ? html`<span class="moment__where">${icon("pin", "icon icon--xs")}${entry.location}</span>` : ""}
        </button>
    </li>`;
}

// ------------------------------------------------------------------ money

/** Money as a figure and its shape: where it went, and how the days have gone. */
export function moneyCard(journey: JourneyModel): SafeHtml {
    const g = journey.glance.money;
    const currency = journey.money.settings.currency;
    const limit = journey.money.settings.budgetLimit, balance = limit ? budgetBalance(limit, g.total) : undefined;
    const remaining = journey.money.summary.remaining;
    const sub = remaining !== undefined
        ? remaining < 0 ? html`<span class="is-over">${balance ? moneyAmount({ ...balance, minor: -balance.minor }) : money(-remaining, currency)} over budget</span>` : `${balance ? moneyAmount(balance) : money(remaining, currency)} left of ${limit ? moneyAmount(limit) : money(g.budget ?? 0, currency)}`
        : g.spent === undefined ? "Currencies shown separately" : g.spent ? `Spent over ${plural(journey.glance.days.filter((day) => (day.spent ?? 0) > 0).length, "day")}` : "Log spending, or set a budget";
    const spentCategories = g.categories.filter((category) => (category.amount ?? 0) > 0);
    const scale = Math.max(g.spent ?? 0, g.budget ?? 0) || 1;
    const days = journey.glance.days.length <= 21 ? journey.glance.days : journey.glance.days.filter((day) => (day.spent ?? 0) > 0 || day.isToday);
    const peak = Math.max(...days.map((day) => day.spent ?? 0), 1);
    return html`<section class="card chapter chapter--money ${remaining !== undefined && remaining < 0 ? "is-over" : ""}" id="chapter-money" aria-labelledby="chapter-money-title">
        ${chapterHead("money", "Money", sub, html`<button class="icon-btn icon-btn--sm" type="button" data-act="money" aria-label="Open money">${icon("arrow", "icon icon--sm")}</button>`)}
        <button class="purse" type="button" data-act="money" aria-label="Open money: ${moneyTotal(g.total)} spent">
            <span class="purse__figure">${moneyTotal(g.total)}<small>net spent</small></span>
            ${spentCategories.length || g.budget !== undefined ? html`<span class="spendbar" aria-hidden="true">
                ${spentCategories.map((category, index) => html`<i style="flex-grow:${(category.amount ?? 0) / scale};--shift:${index * 47}"></i>`)}
                ${remaining !== undefined && remaining > 0 ? html`<i class="spendbar__rest" style="flex-grow:${remaining / scale}"></i>` : ""}
            </span>` : ""}
            ${spentCategories.length ? html`<span class="purse__legend">${spentCategories.slice(0, 3).map((category, index) => html`<span style="--shift:${index * 47}"><i></i>${category.name} <b>${moneyTotal(category.total)}</b></span>`)}</span>` : ""}
            ${(g.spent ?? 0) > 0 && days.length > 1 ? html`<span class="spenddays" aria-hidden="true">
                ${days.map((day) => html`<span class="spenddays__day ${day.isToday ? "is-today" : ""} ${day.isPast || day.isToday ? "" : "is-ahead"}"><i style="--h:${((day.spent ?? 0) / peak).toFixed(3)}"></i><small>${weekday(day.date).charAt(0)}</small></span>`)}
            </span>` : ""}
            ${journey.money.summary.payableCount ? html`<span class="purse__due">${icon("wallet", "icon icon--xs")} ${moneyTotal(g.pending)} pending</span>` : ""}
        </button>
    </section>`;
}

// ------------------------------------------------------------------ journal

export function journalCard(journey: JourneyModel): SafeHtml {
    const entries = [...journey.pinned, ...journey.notes.filter((note) => !journey.pinned.some((pinned) => pinned.id === note.id))].slice(0, 2);
    const count = journey.more.journal;
    const when = (instant: string) => dayName(Temporal.instantToTripLocal(instant, journey.trip.timeZone).slice(0, 10), journey.today);
    const sub = count ? plural(count, "entry", "entries") : journey.phase === "after" ? "How was it?" : "A line a day is plenty";
    return html`<section class="card chapter chapter--journal" id="chapter-journal" aria-labelledby="chapter-journal-title">
        ${chapterHead("journal", "Journal", sub, html`<a class="icon-btn icon-btn--sm" href="${Routes.tripSection(journey.trip.id, "journal")}" aria-label="Open journal">${icon("arrow", "icon icon--sm")}</a>`)}
        ${entries.length ? html`<div class="leaf">
            ${entries.map((entry, index) => html`<a class="leaf__entry ${index === 0 ? "is-first" : ""}" href="${Routes.tripSection(journey.trip.id, "journal")}" data-key="leaf-${entry.id}">
                <p>${entry.content}</p><small>${entry.pinnedToToday ? html`${icon("sparkle", "icon icon--xs")} ` : ""}${when(entry.occurredAt)}</small>
            </a>`)}
        </div>` : ""}
        <form class="quick-line" data-form="journal" autocomplete="off">
            <input name="line" maxlength="2000" placeholder="${journey.phase === "after" ? "What will you remember?" : "What stayed with you today?"}" aria-label="Write in the journal" enterkeyhint="send">
            <button class="icon-btn icon-btn--sm" type="submit" aria-label="Keep it">${icon("arrow", "icon icon--sm")}</button>
        </form>
    </section>`;
}

// ------------------------------------------------------------------ rhythm

export function rhythmCard(journey: JourneyModel): SafeHtml {
    const { habits, goals } = journey.glance.rhythm;
    const active = journey.temporal === "active";
    const kept = habits.filter((habit) => habit.status.satisfied).length;
    const sub = habits.length || goals.length
        ? [habits.length ? `${kept} of ${plural(habits.length, "habit")} ${active ? "today" : ""}`.trim() : "", goals.length ? `${goals.filter((goal) => goal.done).length}/${goals.length} goals` : ""].filter(Boolean).join(" · ")
        : "A goal to reach, a habit to keep";
    return html`<section class="card chapter chapter--rhythm" id="chapter-rhythm" aria-labelledby="chapter-rhythm-title">
        ${chapterHead("rhythm", "Rhythm", sub, html`<a class="icon-btn icon-btn--sm" href="${Routes.tripSection(journey.trip.id, "rhythm")}" aria-label="Open rhythm">${icon("arrow", "icon icon--sm")}</a>`)}
        ${habits.length ? html`<ul class="beats" role="list">${habits.map(({ status, days }) => html`<li class="beat ${status.satisfied ? "is-kept" : ""}" data-key="beat-${status.habit.id}">
            <button class="moment__tick" type="button" data-act="habit" data-id="${status.habit.id}" data-done="${status.satisfied ? "1" : "0"}" aria-pressed="${status.satisfied ? "true" : "false"}" ${!status.habit.cancelled && (active || status.habit.intent?.repeat?.scope === "independent") ? "" : "disabled"} aria-label="${status.periodLabel}: ${status.habit.title}"><span class="tick" aria-hidden="true">${icon("check", "icon icon--tick")}</span></button>
            <span class="beat__title">${status.habit.title}<small>${status.habit.intent ? status.periodLabel : status.habit.cadence === "daily" ? "daily" : status.habit.cadence === "weekly" ? "weekly" : "when it fits"}</small></span>
            ${days.length ? html`<span class="beat__dots" aria-label="${days.filter(Boolean).length} days kept">${days.slice(-10).map((keptDay) => html`<i class="${keptDay ? "is-on" : ""}"></i>`)}</span>` : ""}
        </li>`)}</ul>` : ""}
        ${goals.length ? html`<ul class="loose__list" role="list">${goals.slice(0, 4).map((goal) => html`<li class="moment ${goal.done ? "is-done" : ""}" data-key="goal-${goal.id}">
            <button class="moment__tick" type="button" ${goal.cancelled ? "disabled" : ""} data-act="complete" data-kind="goal" data-id="${goal.id}" data-done="${goal.done ? "1" : "0"}" aria-pressed="${goal.done ? "true" : "false"}" aria-label="${goal.done ? "Reopen" : "Done"}: ${goal.title}"><span class="tick" aria-hidden="true">${icon("check", "icon icon--tick")}</span></button>
            <a class="moment__body" href="${Routes.tripSection(journey.trip.id, "rhythm")}"><span class="moment__title">${goal.title}${goal.cancelled ? " · Cancelled" : ""}</span></a>
        </li>`)}</ul>` : ""}
        <form class="quick-line" data-form="rhythm" autocomplete="off">
            <input name="line" maxlength="180" placeholder="${habits.length || goals.length ? "Another… (end with daily for a habit)" : "See the sunrise · stretch daily"}" aria-label="Add a goal, or a habit ending in daily or weekly" enterkeyhint="done">
            <button class="icon-btn icon-btn--sm" type="submit" aria-label="Add">${icon("plus", "icon icon--sm")}</button>
        </form>
    </section>`;
}

// ------------------------------------------------------------------ home tiles

/** Opening a journey at one of its parts: remembered for the page to scroll to. */
export const FOCUS_CHAPTER_KEY = STORAGE.session.chapter;
/** Opening the full Things page at one group, chosen from its compartment. */
export const FOCUS_GROUP_KEY = STORAGE.session.group;

/**
 * Home: every part of the journey as an equal tile. Each shows its one telling thing:
 * how packed, what's next, how much, the latest line, today's habits, the faces met.
 */
export function homeTiles(journey: JourneyModel): SafeHtml {
    const g = journey.glance;
    const balance = journey.money.settings.budgetLimit ? budgetBalance(journey.money.settings.budgetLimit, g.money.total) : undefined;
    const things = journey.things;
    const tile = (chapter: Chapter, value: SafeHtml | string, detail: SafeHtml | string, visual: SafeHtml | string = "", action: SafeHtml | string = "") => html`
        <article class="tile tile--${chapter}" data-key="tile-${chapter}">
            <a class="tile__link" href="${Routes.trip(journey.trip.id)}" data-chapter="${chapter}">
                <span class="tile__label">${icon(CHAPTER_META[chapter].icon, "icon icon--xs")} ${CHAPTER_META[chapter].label}</span>
                <span class="tile__value">${value}</span>
                <span class="tile__detail">${detail}</span>
                ${visual}
            </a>
            ${action}
        </article>`;
    const sweepFor: Partial<Record<typeof things.mode, string>> = { pack: "Pack one by one", away: "Leaving? Check", return: "Pack for home", home: "Unpack" };
    const sweepLabel = sweepFor[things.mode];
    const showSweep = journey.packing.entries.length > 0 && (things.mode === "away" || things.pending.length > 0);
    const kept = g.rhythm.habits.filter((habit) => habit.status.satisfied).length;
    const latest = journey.pinned[0] ?? journey.notes[0];
    const next = journey.next;
    const tiles: Record<Chapter, SafeHtml> = {
        things: tile("things",
            journey.packing.entries.length ? `${things.done.length}/${things.total}` : "Empty",
            journey.packing.entries.length ? (things.mode === "pack" ? "packed" : things.mode === "away" ? "with you" : things.mode === "return" ? "packed for home" : "home") : "Start the list",
            journey.packing.entries.length ? html`<span class="tile__suitcase">${things.groups.filter((group) => group.total).map((group) => html`<i style="flex-grow:${group.total};--fill:${(group.done / group.total).toFixed(3)}"></i>`)}</span>` : "",
            showSweep && sweepLabel ? html`<button class="tile__act" type="button" data-act="sweep" data-mode="${things.mode}">${sweepLabel}</button>` : ""),
        days: tile("days",
            next ? html`<span class="tile__title">${next.title}</span>` : g.days.some((day) => day.count) ? "Caught up" : "Open",
            next?.at ? `${next.allDay ? dayName(Temporal.instantToTripLocal(next.at, journey.trip.timeZone).slice(0, 10), journey.today) : `${clock(next.at, next.timeZone ?? journey.trip.timeZone)} · ${until(next.at) || "now"}`}` : journey.phase === "away" ? `${plural(g.days.filter((day) => !day.isPast && !day.isToday).length, "day")} left` : "Nothing planned",
            html`<span class="tile__days">${g.days.slice(0, 14).map((day) => html`<i class="${day.isToday ? "is-today" : day.isPast ? "is-past" : ""} ${day.count ? "has" : ""}"></i>`)}</span>`),
        money: tile("money",
            moneyTotal(g.money.total),
            balance ? `${moneyAmount({ ...balance, minor: Math.max(0, balance.minor) })} left` : journey.money.summary.payableCount ? `${moneyTotal(g.money.pending)} pending` : "spent",
            g.money.spent ? html`<span class="tile__bars">${g.days.slice(-10).map((day) => html`<i class="${day.isToday ? "is-today" : day.isPast ? "" : "is-ahead"}" style="--h:${((day.spent ?? 0) / Math.max(...g.days.map((each) => each.spent ?? 0), 1)).toFixed(3)}"></i>`)}</span>` : ""),
        journal: tile("journal",
            latest ? html`<span class="tile__quote">${latest.content}</span>` : "A line",
            latest ? plural(journey.more.journal, "entry", "entries") : journey.phase === "after" ? "How was it?" : "What stayed with you?"),
        rhythm: tile("rhythm",
            g.rhythm.habits.length ? `${kept}/${g.rhythm.habits.length}` : g.rhythm.goals.length ? `${g.rhythm.goals.filter((goal) => goal.done).length}/${g.rhythm.goals.length}` : "Rhythm",
            g.rhythm.habits.length ? "habits today" : g.rhythm.goals.length ? "goals" : "Goals & habits",
            g.rhythm.habits.length ? html`<span class="tile__dots">${g.rhythm.habits.map((habit) => html`<i class="${habit.status.satisfied ? "is-on" : ""}"></i>`)}</span>` : ""),
        company: tile("company",
            g.company.people.length || g.company.expected.length
                ? html`<span class="tile__faces">${[
                    ...g.company.people.map((person) => ({ name: person.name, expected: false })),
                    ...g.company.expected.map((person) => ({ name: person.name, expected: true })),
                ].slice(0, 4).map((person) => html`<i class="${person.expected ? "is-expected" : ""}" style="--face:${hueOf(person.name)}">${person.name.charAt(0).toLocaleUpperCase()}</i>`)}</span>`
                : g.company.places.length ? `${g.company.places.length}` : "Nobody yet",
            g.company.people.length || g.company.places.length || g.company.expected.length
                ? [g.company.people.length ? plural(g.company.people.length, "person", "people") : "", g.company.expected.length ? `${g.company.expected.length} expected` : "", g.company.places.length ? plural(g.company.places.length, "place") : ""].filter(Boolean).join(" · ")
                : "Who you meet"),
    };
    return html`<div class="tiles" aria-label="This journey">${CHAPTERS.map((chapter) => tiles[chapter])}</div>`;
}

// ------------------------------------------------------------------ company

/** A person's own colour, the same wherever their face appears. */
export const hueOf = (text: string) => [...text].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 360, 17);

/** A small face: filled once met, drawn as a dashed outline while still expected. */
function faceMark(name: string, expected = false): SafeHtml {
    return html`<i class="face-mark ${expected ? "is-expected" : ""}" style="--face:${hueOf(name)}" aria-hidden="true">${name.charAt(0).toLocaleUpperCase()}</i>`;
}

export function companyCard(journey: JourneyModel): SafeHtml {
    const { people, places, expected } = journey.glance.company;
    const sub = people.length || places.length || expected.length
        ? [people.length ? plural(people.length, "person", "people") : "", expected.length ? `${expected.length} expected` : "", places.length ? plural(places.length, "place") : ""].filter(Boolean).join(" · ")
        : "Who you meet, where you linger";
    const href = Routes.tripSection(journey.trip.id, "people");
    const metFaces = people.slice(0, 8).map((person) => html`<a class="face" href="${href}" data-key="face-${person.id}" title="${person.context ?? person.name}">
            <span class="face__avatar" style="--face:${hueOf(person.name)}" aria-hidden="true">${person.name.charAt(0).toLocaleUpperCase()}</span>
            <span class="face__name">${person.name.split(/\s+/)[0] ?? person.name}</span>
        </a>`);
    const expectedFaces = expected.slice(0, 8).map((person) => html`<a class="face" href="${href}" data-key="face-${person.id}" title="${person.plan}">
            <span class="face__avatar is-expected" style="--face:${hueOf(person.name)}" aria-hidden="true">${person.name.charAt(0).toLocaleUpperCase()}</span>
            <span class="face__name">${person.name.split(/\s+/)[0] ?? person.name}</span>
            <span class="visually-hidden">, expected ${person.isToday ? "today" : ""}</span>
        </a>`);
    // Before leaving, who you'll meet comes first; once away, who you've met.
    const faces = journey.phase === "before" ? [...expectedFaces, ...metFaces] : [...metFaces, ...expectedFaces];
    return html`<section class="card chapter chapter--company" id="chapter-company" aria-labelledby="chapter-company-title">
        ${chapterHead("company", "People & places", sub, html`<a class="icon-btn icon-btn--sm" href="${Routes.tripSection(journey.trip.id, "people")}" aria-label="Open people and places">${icon("arrow", "icon icon--sm")}</a>`)}
        ${faces.length ? html`<div class="faces">${faces}</div>` : ""}
        ${places.length ? html`<div class="pins">${places.slice(0, 6).map((place) => html`<a class="pin-chip" href="${Routes.tripSection(journey.trip.id, "people")}" data-key="pin-${place.id}">${icon("pin", "icon icon--xs")}${place.name}</a>`)}</div>` : ""}
        <form class="quick-line" data-form="company" autocomplete="off">
            <input name="line" maxlength="300" placeholder="${journey.phase === "before" ? "Someone to meet: meet Ravi friday 5pm" : "Someone you met: Ana - guide at the fort"}" aria-label="Add someone you met, or someone to meet" enterkeyhint="done">
            <button class="icon-btn icon-btn--sm" type="submit" aria-label="Add">${icon("plus", "icon icon--sm")}</button>
        </form>
    </section>`;
}

import { Time } from "../../application";
import type { ScreenContext } from "../contracts";
import { formValue, formChecked, html, errorMessage } from "../dom";
import { confirmSheet, openSheet } from "../ui";
import { intentData, intentAnchor } from "../../domain/graph/temporal-payloads";
import { clockAt, clockTime, resolveClock } from "../../domain/graph/time";
import { nominal, occurrences, occurrenceKey, type Nominal } from "../../domain/graph/recurrence";
import { day } from "../../domain/graph/values";
import { timeZone, recordedInstant } from "../../domain/graph/record-values";

const writeOccurrence = (value: Nominal) => `${value.day}${value.time ? `T${value.time.slice(0, 5)}` : ""}`;
const readOccurrence = (value: string) => { const [date, time] = value.trim().split("T"); return nominal({ day: date, ...(time ? { time } : {}) }); };
const lines = (value: string) => value.split(/[,\n]/).map((line) => line.trim()).filter(Boolean);

/** Facets edit one identity, shared by Days and Rhythm. */
export async function openIntentSheet(context: ScreenContext, id: string, done: () => Promise<void>) {
    const row = await context.deps.intents.get(id);
    if (!row) return;
    const data = row.data, when = data.when, repeat = data.repeat;
    const trip = row.owner ? await context.deps.trips.get(row.owner as unknown as import("../../domain").TripId) : undefined;
    const zone = when?.type === "clock" ? when.start.zone : when?.type === "by-clock" ? when.at.zone : data.rhythmStart?.zone ?? data.zone ?? trip?.timeZone ?? Time.systemTimeZone();
    const anchor = when?.type === "clock" ? when.start : when?.type === "by-clock" ? when.at : data.rhythmStart;
    const date = anchor?.day ?? (when?.type === "days" ? when.span.first : when?.type === "day" || when?.type === "by-day" ? when.day : "");
    const mode = when?.type ?? "anytime";
    const last = when?.type === "days" ? when.span.last : when?.type === "clock" ? when.end?.day ?? "" : "";
    const places = trip ? (await context.deps.packing.relationshipChoices(trip.id)).places : (await context.deps.everyday.catalog()).places.map((row) => ({ id: row.id, name: row.data.name }));
    const today = clockAt(recordedInstant({ milliseconds: Time.now().epochMilliseconds, zone })).day;
    const kept = repeat ? await context.deps.intents.kept(id) : [];
    const bounds = trip?.startDate && trip.endDate ? { first: day(trip.startDate), last: day(trip.endDate) } : undefined;
    const due = repeat?.type === "schedule" ? occurrences(repeat, intentAnchor(data, timeZone(zone)), { first: today, last: today }, bounds) : [];
    // Place choice is a separate explicit edit: blank retains existing unless changed.
    openSheet({ title: "Timing & rhythm", body: html`<form class="form">
        <label class="field field--hero"><span class="field__label">What</span><input name="title" value="${data.name}" required maxlength="500"></label>
        <div class="field-row"><label class="field"><span class="field__label">When</span><select name="when">${[["anytime", "Anytime"], ["day", "On a day"], ["days", "Over several days"], ["clock", "At a time"], ["by-day", "By a day"], ["by-clock", "By a time"], ["before-leaving", "Before leaving"], ["arrival", "On arriving"]].filter(([value]) => trip || value !== "before-leaving").map(([value, label]) => html`<option value="${value}" ${mode === value ? "selected" : ""}>${label}</option>`)}</select></label>
        <label class="field"><span class="field__label">End</span><select name="end"><option value="action" ${data.end === "action" ? "selected" : ""}>Something to do</option><option value="state" ${data.end === "state" ? "selected" : ""}>An intention to reach</option></select></label></div>
        <div class="field-row"><label class="field"><span class="field__label">First day / rhythm starts</span><input type="date" name="date" value="${date}"></label><label class="field"><span class="field__label">Time</span><input type="time" name="time" value="${anchor?.time?.slice(0, 5) ?? ""}"></label></div>
        <label class="field"><span class="field__label">Time zone</span><input name="zone" value="${zone}" required></label>
        <details class="fold" ${last || (when?.type === "clock" && when.end) ? "open" : ""}><summary>Until…</summary>
            <div class="field-row"><label class="field"><span class="field__label">Last day (optional)</span><input type="date" name="last" value="${last}"></label><label class="field"><span class="field__label">End time (optional)</span><input type="time" name="end-time" value="${when?.type === "clock" ? when.end?.time.slice(0, 5) ?? "" : ""}"></label></div>
            <label class="field"><span class="field__label">End time zone (optional)</span><input name="end-zone" value="${when?.type === "clock" ? when.end?.zone ?? "" : ""}"></label>
        </details>
        <label class="field"><span class="field__label">Place (including arrival)</span><select name="place"><option value="keep">Keep current place</option><option value="">No place</option>${places.map((place) => html`<option value="${place.id}">${place.name}</option>`)}</select></label>
        <label class="field"><span class="field__label">Repeat</span><select name="repeat">${[["none", "Does not repeat"], ["day", "Daily schedule"], ["week", "Weekly schedule"], ["month", "Monthly schedule"], ["quota-day", "A daily target"], ["quota-week", "A weekly target"], ["quota-month", "A monthly target"]].map(([value, label]) => html`<option value="${value}" ${(repeat?.type === "schedule" ? repeat.frequency : repeat ? `quota-${repeat.unit}` : "none") === value ? "selected" : ""}>${label}</option>`)}</select></label>
        <div class="field-row"><label class="field"><span class="field__label">Every (schedule interval)</span><input type="number" min="1" max="1200" name="interval" value="${repeat?.type === "schedule" ? repeat.interval : 1}"></label><label class="field"><span class="field__label">Target (blank means when it fits)</span><input type="number" min="1" name="target" value="${repeat?.type === "quota" ? repeat.target ?? "" : ""}"></label></div>
        <label class="field"><span class="field__label">Weekdays (Mon 1–Sun 7) / month dates</span><input name="days" placeholder="1, 3, 5" value="${repeat?.type === "schedule" ? (repeat.weekdays ?? repeat.monthDays ?? []).join(", ") : ""}"></label>
        <label class="field"><span class="field__label">Times each day (optional)</span><input name="times" placeholder="08:00, 20:00" value="${repeat?.type === "schedule" ? (repeat.times ?? []).map((time) => time.slice(0, 5)).join(", ") : ""}"></label>
        <div class="field-row"><label class="field"><span class="field__label">Until (optional)</span><input type="date" name="until" value="${repeat?.until ?? ""}"></label><label class="field"><span class="field__label">Number of occurrences (optional)</span><input type="number" min="1" name="count" value="${repeat?.type === "schedule" ? repeat.count ?? "" : ""}"></label></div>
        <label class="field"><span class="field__label">Skip these occurrences</span><textarea name="except" placeholder="2026-10-18 or 2026-10-18T08:00">${repeat?.type === "schedule" ? repeat.except.map(writeOccurrence).join("\n") : ""}</textarea></label>
        <label class="field"><span class="field__label">Extra occurrences</span><textarea name="also" placeholder="One date or date and time per line">${repeat?.type === "schedule" ? repeat.also.map(writeOccurrence).join("\n") : ""}</textarea></label>
        <label class="field"><span class="field__label">Move occurrences (from → to)</span><textarea name="moves" placeholder="2026-10-18 → 2026-10-19">${repeat?.type === "schedule" ? repeat.moves.map((move) => `${writeOccurrence(move.from)} → ${writeOccurrence(move.to)}`).join("\n") : ""}</textarea></label>
        ${trip ? html`<label class="toggle"><input type="checkbox" name="journey-only" ${repeat?.scope === "journey" ? "checked" : ""}><span>Only during this journey</span></label>` : ""}
        <label class="field"><span class="field__label">Remind me before (optional)</span><input type="number" min="0" name="reminder" value="${data.reminder?.lead.value ?? ""}"></label>
        <label class="field"><span class="field__label">Reminder unit</span><select name="reminder-unit"><option value="minutes">Minutes</option><option value="days" ${data.reminder?.lead.unit === "days" ? "selected" : ""}>Calendar days</option></select></label>
        <label class="field"><span class="field__label">Snooze until (optional)</span><input type="datetime-local" name="snooze" value="${data.reminder?.snoozedUntil ? (() => { const clock = clockAt(data.reminder.snoozedUntil); return `${clock.day}T${clock.time.slice(0, 5)}`; })() : ""}"></label>
        <label class="toggle"><input type="checkbox" name="important" ${data.important ? "checked" : ""}><span>Important</span></label>
        <label class="field"><span class="field__label">Notes</span><textarea name="notes" rows="3">${data.notes ?? ""}</textarea></label>
        ${repeat && data.status.state === "open" ? html`<fieldset class="choices"><legend class="field__label">Keep today</legend>
            ${repeat.type === "quota" ? html`<label class="field"><span class="field__label">How many</span><input type="number" name="quantity" min="1" max="1000000" value="1"></label><button type="button" class="btn btn--quiet" data-act="keep-quota">Keep this many</button>` : due.map((item, index) => html`<button type="button" class="btn btn--quiet" data-act="keep-occurrence" data-index="${index}">${kept.some((moment) => moment.data.nominal && occurrenceKey(moment.data.nominal) === item.key) ? "Unkeep" : "Keep"} ${item.actual.time?.slice(0, 5) ?? "today"}</button>`)}
        </fieldset>` : ""}
        <label class="toggle"><input type="checkbox" name="keep-moments" checked><span>Keep recorded moments if this is deleted</span></label>
        <p class="form__error" role="alert"></p>
        <div class="sheet__actions"><button type="button" class="btn btn--quiet" data-act="state">${data.status.state === "open" ? "Cancel this" : "Reopen"}</button><button type="button" class="btn btn--quiet btn--danger-text" data-act="delete">Delete</button><button type="submit" class="btn btn--primary">Save</button></div>
    </form>`, onSubmit: async (form, sheet) => {
        try {
        const mode = formValue(form, "when"), zone = timeZone(formValue(form, "zone")), start = formValue(form, "date"), time = formValue(form, "time"), last = formValue(form, "last"), endTime = formValue(form, "end-time");
        const clock = () => clockTime({ day: start, time, zone, disambiguation: "compatible" });
        const when = mode === "anytime" ? undefined : mode === "clock" ? { type: mode, start: clock(), ...(endTime ? { end: clockTime({ day: last || start, time: endTime, zone: formValue(form, "end-zone") || zone, disambiguation: "compatible" }) } : {}) } : mode === "by-clock" ? { type: mode, at: clock() } : mode === "days" ? { type: mode, span: { first: start, last } } : mode === "day" || mode === "by-day" ? { type: mode, day: start } : { type: mode };
        const frequency = formValue(form, "repeat"), until = formValue(form, "until"), count = formValue(form, "count"), target = formValue(form, "target");
        const numbers = formValue(form, "days").split(",").map((part) => part.trim()).filter(Boolean).map(Number), times = formValue(form, "times").split(",").map((part) => part.trim()).filter(Boolean);
        const base = { scope: formChecked(form, "journey-only") ? "journey" : "independent", ...(until ? { until } : {}) };
        const rule = frequency === "none" ? undefined : frequency.startsWith("quota-") ? { type: "quota", ...base, unit: frequency.slice(6), ...(target ? { target: Number(target) } : {}) } : { type: "schedule", ...base, frequency, interval: Number(formValue(form, "interval")), ...(frequency === "week" ? { weekdays: numbers } : frequency === "month" ? { monthDays: numbers } : numbers.length ? { weekdays: numbers } : {}), ...(times.length ? { times } : {}), ...(count ? { count: Number(count) } : {}), except: lines(formValue(form, "except")).map(readOccurrence), also: lines(formValue(form, "also")).map(readOccurrence), moves: lines(formValue(form, "moves")).map((line) => { const [from = "", to = ""] = line.split(/→|->/); return { from: readOccurrence(from), to: readOccurrence(to) }; }) };
        const lead = formValue(form, "reminder"), snooze = formValue(form, "snooze");
        const updated = intentData({ name: formValue(form, "title"), end: formValue(form, "end"), status: data.status, important: formChecked(form, "important"), when, repeat: rule,
            ...(rule && !when ? { rhythmStart: { day: start || day(clockAt(recordedInstant({ milliseconds: Time.now().epochMilliseconds, zone })).day), zone, ...(time ? { time } : {}) } } : {}),
            ...(rule && (mode === "day" || mode === "days") ? { zone } : {}), notes: formValue(form, "notes") || undefined,
            ...(lead !== "" ? { reminder: { lead: { unit: formValue(form, "reminder-unit"), value: Number(lead) }, ...(snooze ? { snoozedUntil: resolveClock(clockTime({ day: snooze.slice(0, 10), time: snooze.slice(11), zone, disambiguation: "compatible" })) } : {}) } } : {}) });
        const place = formValue(form, "place");
        await context.deps.intents.save({ id, ...(row.owner ? { owner: row.owner } : {}), revision: row.revision, data: updated, ...(place === "keep" ? {} : { place }) });
        context.changed(); await done(); return true;
        } catch (error) { const message = sheet.element.querySelector(".form__error"); if (message) message.textContent = errorMessage(error); return false; }
    }, onAction: async (action, sheet) => {
        try {
        if (action.dataset.act === "keep-quota") await context.deps.intents.keep(id, today, Number(sheet.element.querySelector<HTMLInputElement>("[name=quantity]")?.value));
        else if (action.dataset.act === "keep-occurrence") {
            const item = due[Number(action.dataset.index)]; if (!item) return false;
            const moment = kept.find((moment) => moment.data.nominal && occurrenceKey(moment.data.nominal) === item.key);
            if (moment) await context.deps.intents.unkeep(moment.id); else await context.deps.intents.keep(id, today, 1, item.nominal);
        }
        else if (action.dataset.act === "state") await context.deps.intents.state(id, data.status.state === "open" ? "cancelled" : "open", Time.now(), row.revision);
        else if (action.dataset.act === "delete") {
            const keep = sheet.element.querySelector<HTMLInputElement>("[name=keep-moments]")?.checked !== false;
            const remove = await confirmSheet("Delete this intent?", keep ? "Its recorded moments will stay as history." : "Its recorded moments will be deleted too.", "Delete", true); if (!remove) return false;
            await context.deps.intents.remove(id, keep);
        } else return false;
        context.changed(); await done(); return true;
        } catch (error) { const message = sheet.element.querySelector(".form__error"); if (message) message.textContent = errorMessage(error); return false; }
    } });
}

export function openIntentDeleteSheet(context: ScreenContext, id: string, done: () => Promise<void>): void {
    openSheet({ title: "Delete this intent?", body: html`<form class="form">
        <label class="toggle"><input type="checkbox" name="keep-moments" checked><span>Keep its recorded moments as history</span></label>
        <p class="form__error" role="alert"></p>
        <div class="sheet__actions"><button class="btn btn--primary" type="submit">Delete</button></div>
    </form>`, onSubmit: async (form, sheet) => {
        try { await context.deps.intents.remove(id, formChecked(form, "keep-moments")); context.changed(); await done(); return true; }
        catch (error) { const message = sheet.element.querySelector(".form__error"); if (message) message.textContent = errorMessage(error); return false; }
    } });
}

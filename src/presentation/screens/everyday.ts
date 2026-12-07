import type { Screen, ScreenContext } from "../contracts";
import type { EverydayIntent, EverydayModel } from "../../application/services/everyday";
import { intentData } from "../../domain/graph/temporal-payloads";
import { closestAction, errorMessage, formValue, html, morph } from "../dom";
import { moneyAmount, moneyTotal, plural } from "../format";
import { icon } from "../icons";
import { toast } from "../ui";
import { anticipate } from "../anticipate";
import { openIntentSheet } from "../views/intent-sheet";
import { openMoneyEntrySheet } from "../views/money-entry-sheet";
import { Time } from "../../application";

export class EverydayScreen implements Screen {
    private root: HTMLElement | undefined;
    private model: EverydayModel | undefined;
    private pending = new Set<string>();
    constructor(private readonly context: ScreenContext) {}
    async mount(root: HTMLElement) {
        this.root = root;
        this.context.setCaptureTarget(undefined);
        root.addEventListener("click", (event) => { void this.onClick(event); });
        root.addEventListener("submit", (event) => {
            if (!(event.target instanceof HTMLFormElement)) return;
            event.preventDefault(); void this.add(event.target);
        });
        await this.refresh();
    }
    async refresh() { this.model = await this.context.deps.everyday.catalog(); this.paint(); }
    private paint() {
        if (!this.root || !this.model) return;
        const model = this.model, open = model.intents.filter(({ record }) => record.data.status.state === "open"), history = model.intents.filter(({ record }) => record.data.status.state !== "open");
        morph(this.root, html`<div class="page everyday">
            <nav class="topbar"><a class="topbar__back" href="#/">${icon("back")}<span>Home</span></a></nav>
            <header class="page-head"><h1 class="page-head__title" tabindex="-1" data-focus-target>Everyday</h1><p class="page-head__lead">Plans, rhythms and money outside your journeys.</p></header>
            <section class="card" aria-labelledby="everyday-plans"><h2 class="card__title" id="everyday-plans">Plans & rhythms</h2>
                <form class="quick-line everyday__add"><label class="visually-hidden" for="everyday-new">A plan to add</label><input id="everyday-new" name="title" required maxlength="500" placeholder="Something to do or keep doing…" autocomplete="off"><button class="icon-btn" type="submit" aria-label="Add plan">${icon("plus")}</button></form>
                <p class="form__error" role="alert" data-add-error></p>
                ${open.length ? html`<ul class="moments" role="list">${open.map((entry) => this.intent(entry))}</ul>` : html`<p class="card__sub">No open plans. Add a line, then tap it for timing or a repeating rhythm.</p>`}
                ${history.length ? html`<details class="fold" data-key="everyday-history"><summary>${plural(history.length, "finished or cancelled plan")}</summary><ul class="moments" role="list">${history.map((entry) => this.intent(entry))}</ul></details>` : ""}
            </section>
            <section class="card" aria-labelledby="everyday-money"><div class="shelf__head"><h2 class="card__title" id="everyday-money">Money</h2><button class="btn btn--quiet btn--small" type="button" data-act="money">${icon("plus")} Add money</button></div>
                ${model.money.length ? html`<p class="card__sub">Recorded net · ${moneyTotal(model.recorded)}${model.money.some(({ record }) => record.data.value.state === "planned") ? html`<br>Planned net · ${moneyTotal(model.planned)}` : ""}</p><ul class="ledger" role="list">${model.money.map(({ record, category, due }) => html`<li class="ledger__row" data-key="${record.id}"><button class="ledger__what" type="button" data-act="money" data-id="${record.id}">${record.data.name}<small>${[record.data.value.state === "planned" ? "Planned" : "Recorded", record.data.value.direction === "in" ? "Incoming" : "Outgoing", due ? "Due" : ("due" in record.data ? record.data.due : "on" in record.data ? record.data.on : undefined), category].filter(Boolean).join(" · ")}</small></button><span class="ledger__amount">${record.data.value.amount ? moneyAmount(record.data.value.amount) : "Amount unknown"}</span></li>`)}</ul>` : html`<p class="card__sub">Everyday spending, receipts and payments to come. Each currency keeps its own balance.</p>`}
            </section>
        </div>`);
    }
    private intent(entry: EverydayIntent) {
        const { record, due, detail } = entry, state = record.data.status.state, repeat = record.data.repeat;
        const finished = state !== "open", disabled = this.pending.has(record.id) || state === "cancelled" || Boolean(repeat && !entry.canKeep);
        return html`<li class="moment ${finished ? "is-done" : ""}" data-key="${record.id}">
            <button class="moment__tick" type="button" data-act="keep" data-id="${record.id}" data-done="${finished ? "1" : "0"}" aria-label="${repeat ? "Keep" : finished ? "Reopen" : "Complete"} ${record.data.name}" ${disabled ? "disabled" : ""} ${repeat ? html`` : html`aria-pressed="${finished ? "true" : "false"}"`}>${repeat ? icon("plus", "icon icon--sm") : html`<span class="tick" aria-hidden="true">${icon("check", "icon icon--tick")}</span>`}</button>
            <button class="moment__body" type="button" data-act="intent" data-id="${record.id}"><span class="moment__title">${record.data.name}</span><small>${state === "cancelled" ? "Cancelled" : finished ? "Completed" : `${due ? "Due · " : ""}${detail}`}</small></button>
        </li>`;
    }
    private async add(form: HTMLFormElement) {
        const input = form.querySelector<HTMLInputElement>("[name=title]");
        const button = form.querySelector<HTMLButtonElement>("button");
        if (!button || button.disabled) return;
        button.disabled = true;
        try {
            await this.context.deps.intents.save({ data: intentData({ name: formValue(form, "title").trim(), end: "action", status: { state: "open" }, important: false }) });
            if (input) input.value = "";
            this.context.changed(); await this.refresh(); input?.focus();
        } catch (error) { const alert = this.root?.querySelector("[data-add-error]"); if (alert) alert.textContent = errorMessage(error); }
        finally { button.disabled = false; }
    }
    private async onClick(event: Event) {
        const action = closestAction(event), id = action?.dataset.id;
        if (!action) return;
        try {
            if (action.dataset.act === "money") { await openMoneyEntrySheet(this.context, undefined, id, () => this.refresh()); return; }
            if (!id) return;
            if (action.dataset.act === "intent") { await openIntentSheet(this.context, id, () => this.refresh()); return; }
            const entry = this.model?.intents.find(({ record }) => record.id === id);
            if (action.dataset.act !== "keep" || !entry || this.pending.has(id)) return;
            this.pending.add(id);
            if (!entry.record.data.repeat) anticipate(action);
            action.setAttribute("disabled", "");
            try {
                if (entry.record.data.repeat) await this.context.deps.intents.keep(id, entry.today, 1, entry.next?.nominal);
                else await this.context.deps.intents.state(id, entry.record.data.status.state === "open" ? entry.record.data.end === "action" ? "done" : "reached" : "open", Time.now(), entry.record.revision);
                this.context.changed();
            } finally { this.pending.delete(id); await this.refresh(); }
        } catch (error) { toast(errorMessage(error), undefined, "bad"); }
    }
}

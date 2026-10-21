import { openIdentitySheet } from "../views/identity-sheet";
import { ItemCategories, guessItemCategory, type ItemLibraryCatalogEntry } from "../../application";
import type { ItemId } from "../../domain";
import type { Screen, ScreenContext } from "../contracts";
import { closestAction, errorMessage, formValue, haptic, html, morph, type SafeHtml } from "../dom";
import { plural } from "../format";
import { icon } from "../icons";
import { confirmSheet, openSheet, toast } from "../ui";

/** Your permanent belongings: the list every journey starts from. */
export class ThingsScreen implements Screen {
    private root: HTMLElement | null = null;
    private entries: ItemLibraryCatalogEntry[] = [];
    private filter = "";

    constructor(private readonly context: ScreenContext) {}

    async mount(root: HTMLElement): Promise<void> {
        this.root = root;
        this.context.setCaptureTarget(undefined);
        root.addEventListener("click", (event) => { void this.onClick(event); });
        root.addEventListener("input", (event) => {
            if (event.target instanceof HTMLInputElement && event.target.name === "filter") {
                this.filter = event.target.value;
                this.paint();
            }
        });
        root.addEventListener("submit", (event) => {
            event.preventDefault();
            if (event.target instanceof HTMLFormElement) void this.add(event.target);
        });
        await this.refresh();
    }

    async refresh(): Promise<void> {
        this.entries = await this.context.deps.library.catalog();
        this.paint();
    }

    private paint(): void {
        if (!this.root) return;
        const essentials = this.entries.filter((entry) => entry.item.essential).length;
        const key = this.filter.trim().toLocaleLowerCase();
        const visible = key ? this.entries.filter((entry) => entry.item.name.toLocaleLowerCase().includes(key)) : this.entries;
        const categories = ItemCategories.list(visible.map((entry) => entry.item))
            .map((category) => ({ category, entries: visible.filter((entry) => ItemCategories.value(entry.item) === category) }))
            .filter((group) => group.entries.length);
        morph(this.root, html`
            <div class="page things-page">
                <header class="page-head">
                    <p class="page-head__eyebrow">${this.entries.length ? `${plural(this.entries.length, "thing")} · ${essentials} always come along` : "Your things"}</p>
                    <h1 class="page-head__title" tabindex="-1" data-focus-target>Your things</h1>
                    <p class="page-head__lead">Everything you own that travels. Star what should join every journey automatically.</p>
                </header>
                <form class="add-line" data-add-form autocomplete="off">
                    <input name="name" maxlength="140" placeholder="Add something you carry…" aria-label="Add something you carry" enterkeyhint="done">
                    <button class="icon-btn icon-btn--filled" type="submit" aria-label="Add">${icon("plus")}</button>
                </form>
                ${this.entries.length > 12 ? html`<input class="filter" name="filter" type="search" placeholder="Find…" aria-label="Find a thing" value="${this.filter}">` : ""}
                ${this.entries.length === 0 ? this.empty() : categories.map((group) => this.group(group.category, group.entries))}
            </div>`);
    }

    private empty(): SafeHtml {
        return html`<section class="card invite">
            <h2 class="card__title">Start with the usual</h2>
            <p class="card__sub">24 things most people carry: passport, charger, toothbrush, medicines… Remove what isn't yours.</p>
            <div class="card__actions"><button class="btn btn--primary" type="button" data-act="starter">${icon("sparkle")} Add common things</button></div>
        </section>`;
    }

    private group(category: string, entries: readonly ItemLibraryCatalogEntry[]): SafeHtml {
        return html`<section class="shelf-group" data-key="cat-${category}">
            <h2 class="section-label"><button class="section-label__btn" type="button" data-act="rename-group" data-group="${category}" aria-label="Rename group ${category}">${category}${icon("edit", "icon icon--xs")}</button></h2>
            <ul class="library" role="list">${entries.map((entry) => html`
                <li class="library__row" data-key="${entry.item.id}">
                    <button class="star ${entry.item.essential ? "is-on" : ""}" type="button" data-act="star" data-id="${entry.item.id}" aria-pressed="${entry.item.essential ? "true" : "false"}" aria-label="Always bring ${entry.item.name}">
                        ${icon(entry.item.essential ? "starFilled" : "star")}
                    </button>
                    <button class="library__main" type="button" data-act="edit" data-id="${entry.item.id}">
                        <span class="library__name">${entry.item.name}${entry.item.defaultQuantity ? html` <small>× ${entry.item.defaultQuantity}</small>` : ""}</span>
                        <span class="library__meta">${entry.tripCount ? `on ${plural(entry.tripCount, "journey")}` : "not packed yet"}</span>
                    </button>
                </li>`)}
            </ul>
        </section>`;
    }

    private async add(form: HTMLFormElement): Promise<void> {
        const name = formValue(form, "name").trim();
        if (!name) return;
        try {
            const item = await this.context.deps.library.create({ name });
            form.reset();
            this.context.changed();
            await this.refresh();
            toast(`${item.name} · ${item.category}`, { label: "Always bring", run: async () => { await this.context.deps.library.setEssential(item.id, true); await this.refresh(); } });
        }
        catch (error) {
            toast(errorMessage(error), undefined, "bad");
        }
    }

    private openEditor(entry: ItemLibraryCatalogEntry): void {
        let quantity = entry.item.defaultQuantity ?? 1;
        const categories = ItemCategories.list(this.entries.map((candidate) => candidate.item));
        const body = (message = "") => html`
            <form class="form" data-edit-form>
                <label class="field"><span class="field__label">Name</span><input name="name" maxlength="140" required value="${entry.item.name}"></label>
                <fieldset class="choices">
                    <legend class="field__label">Category</legend>
                    ${categories.map((category) => html`<label class="chip chip--radio"><input type="radio" name="category" value="${category}" ${ItemCategories.value(entry.item) === category ? "checked" : ""}><span>${category}</span></label>`)}
                </fieldset>
                <div class="field">
                    <span class="field__label">Usually bring</span>
                    <div class="stepper" role="group" aria-label="Usual quantity">
                        <button class="icon-btn" type="button" data-act="less" aria-label="One less" ${quantity <= 1 ? "disabled" : ""}>${icon("minus")}</button>
                        <output class="stepper__value">${quantity}</output>
                        <button class="icon-btn" type="button" data-act="more" aria-label="One more">${icon("plus")}</button>
                    </div>
                </div>
                <p class="form__error" role="alert">${message}</p>
                <div class="sheet__actions">
                    <button class="btn btn--quiet" type="button" data-act="identity">Names & duplicates</button>
                <button class="btn btn--quiet btn--danger-text" type="button" data-act="delete">Delete</button>
                    <button class="btn btn--primary" type="submit">Save</button>
                </div>
            </form>`;
        openSheet({
            title: entry.item.name,
            body: body(),
            onAction: async (action, sheet) => {
                if (action.dataset.act === "identity") { void openIdentitySheet(this.context, entry.item.id, () => this.refresh()); return true; }
                if (action.dataset.act === "less" || action.dataset.act === "more") {
                    quantity = Math.max(1, quantity + (action.dataset.act === "more" ? 1 : -1));
                    sheet.update(body());
                    return false;
                }
                if (action.dataset.act !== "delete") return false;
                const sure = await confirmSheet(`Delete ${entry.item.name}?`, "It and its carried copies will be removed from every journey. Things inside it will stay on their journeys.", "Delete", true);
                if (!sure) return false;
                try {
                    await this.context.deps.library.delete(entry.item.id);
                    this.context.changed();
                    await this.refresh();
                    return true;
                }
                catch (error) {
                    sheet.update(body(errorMessage(error)));
                    return false;
                }
            },
            onSubmit: async (form, sheet) => {
                try {
                    await this.context.deps.library.update(entry.item.id, {
                        name: formValue(form, "name"),
                        category: formValue(form, "category") || (guessItemCategory(formValue(form, "name")) ?? ""),
                        defaultQuantity: quantity,
                    });
                    this.context.changed();
                    await this.refresh();
                    return true;
                }
                catch (error) {
                    sheet.update(body(errorMessage(error)));
                    return false;
                }
            },
        });
    }

    private async onClick(event: Event): Promise<void> {
        const action = closestAction(event);
        if (!action) return;
        const entry = this.entries.find((candidate) => candidate.item.id === (action.dataset.id as ItemId));
        try {
            switch (action.dataset.act) {
                case "star":
                    if (!entry) return;
                    haptic();
                    await this.context.deps.library.setEssential(entry.item.id, !entry.item.essential);
                    break;
                case "edit":
                    if (entry) this.openEditor(entry);
                    return;
                case "rename-group": {
                    const from = action.dataset.group ?? "";
                    openSheet({
                        title: `Rename ${from}`,
                        className: "sheet--compact",
                        body: html`<form class="form"><label class="field"><span class="field__label">Group name</span><input name="name" maxlength="80" value="${from}" autofocus></label>
                            <p class="muted small">Use another group's name to merge them.</p>
                            <div class="sheet__actions"><button class="btn btn--primary" type="submit">Rename</button></div></form>`,
                        onSubmit: async (form) => {
                            const to = formValue(form, "name").trim();
                            if (!to || to === from) return true;
                            const result = await this.context.deps.library.renameGroup(from, to);
                            this.context.changed();
                            await this.refresh();
                            toast(`Now called ${result.group}`, undefined, "good");
                            return true;
                        },
                    });
                    return;
                }
                case "starter": {
                    const added = await this.context.deps.library.addStarterItems();
                    toast(`${plural(added, "thing")} added. Star or remove to make it yours.`, undefined, "good");
                    break;
                }
                default:
                    return;
            }
            this.context.changed();
            await this.refresh();
        }
        catch (error) {
            toast(errorMessage(error), undefined, "bad");
        }
    }
}

import type { InboxCatalog } from "../../application";
import type { InboxItemId } from "../../domain";
import type { Screen, ScreenContext } from "../contracts";
import { closestAction, errorMessage, html, morph } from "../dom";
import { ago } from "../format";
import { icon } from "../icons";
import { emptyNote, toast } from "../ui";

/** Things captured with no journey to go to. Tap one to send it somewhere. */
export class InboxScreen implements Screen {
    private root: HTMLElement | null = null;
    private catalog: InboxCatalog | undefined;

    constructor(private readonly context: ScreenContext) {}

    async mount(root: HTMLElement): Promise<void> {
        this.root = root;
        this.context.setCaptureTarget(undefined);
        root.addEventListener("click", (event) => { void this.onClick(event); });
        await this.refresh();
    }

    async refresh(): Promise<void> {
        this.catalog = await this.context.deps.inbox.catalog();
        this.paint();
    }

    private paint(): void {
        if (!this.root || !this.catalog) return;
        const items = this.catalog.items;
        morph(this.root, html`<div class="page">
            <nav class="topbar"><a class="topbar__back" href="#/">${icon("back")}<span>Home</span></a></nav>
            <header class="page-head">
                <h1 class="page-head__title" tabindex="-1" data-focus-target>Inbox</h1>
                <p class="page-head__lead">Things you noted with no journey to put them in. Open a journey, then tap one to move it there.</p>
            </header>
            ${items.length === 0 ? emptyNote("Inbox clear", "Nothing waiting.") : html`<ul class="inbox" role="list">${items.map((item) => html`
                <li class="inbox__row" data-key="${item.id}">
                    <p>${item.content}</p>
                    <small>${ago(item.createdAt)}</small>
                    <div class="inbox__actions">
                        ${this.catalog?.trips.length ? html`<button class="btn btn--soft btn--small" type="button" data-act="sort" data-id="${item.id}">Move to a journey</button>` : ""}
                        <button class="icon-btn icon-btn--sm" type="button" data-act="delete" data-id="${item.id}" aria-label="Delete">${icon("trash")}</button>
                    </div>
                </li>`)}</ul>`}
        </div>`);
    }

    private async onClick(event: Event): Promise<void> {
        const action = closestAction(event);
        const item = this.catalog?.items.find((candidate) => candidate.id === (action?.dataset.id as InboxItemId));
        if (!action || !item) return;
        try {
            if (action.dataset.act === "delete") {
                await this.context.deps.inbox.delete(item.id);
                toast("Deleted", { label: "Undo", run: async () => { await this.context.deps.inbox.capture(item.content); await this.refresh(); } });
                await this.refresh();
            }
            if (action.dataset.act === "sort") {
                const trip = this.catalog?.trips[0];
                if (!trip) return;
                this.context.setCaptureTarget(trip);
                this.context.prefillCapture(item.content, async () => {
                    await this.context.deps.inbox.delete(item.id);
                    await this.refresh();
                });
            }
        }
        catch (error) {
            toast(errorMessage(error), undefined, "bad");
        }
    }
}

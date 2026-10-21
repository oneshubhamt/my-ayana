import type { ScreenContext } from "../contracts";
import { errorMessage, formValue, html } from "../dom";
import { openSheet, toast } from "../ui";
import type { MergeReview } from "../../application/services/identities";

/** Shared naming and duplicate review for people, places and things. */
export async function openIdentitySheet(context: ScreenContext, id: string, changed: () => Promise<void>): Promise<void> {
    const row = await context.deps.identities.get(id);
    if (!row || !("aliases" in row.data)) return;
    const aliases = row.data.aliases;
    const others = (await context.deps.identities.list(row.kind)).filter((other) => other.id !== row.id);
    let review: MergeReview | undefined;
    const body = (error = "") => html`<form class="form">
        <label class="field"><span class="field__label">Other names · one per line</span><textarea name="aliases" rows="3">${aliases.join("\n")}</textarea></label>
        <button class="btn btn--primary" type="submit">Save names</button>
        ${others.length ? html`<label class="field"><span class="field__label">Same as another ${row.kind}?</span><select name="survivor"><option value="">Choose which to keep</option>${others.map((other) => html`<option value="${other.id}" ${review?.survivor === other.id ? "selected" : ""}>${"name" in other.data ? other.data.name : other.kind}</option>`)}</select></label>
        <button class="btn btn--quiet" type="button" data-act="review-merge">Review merge</button>` : ""}
        ${review ? html`<p>Keep <strong>${review.keptName}</strong> and its details. ${review.removedName}'s names, contacts, ${review.linked} relationships and ${review.owned} belongings move with it.</p>
            ${review.valuesDiffer ? html`<p class="muted">Where details differ, ${review.keptName}'s details stay.</p>` : ""}
            ${review.details.length ? html`<details><summary>Details that differ</summary>${review.details.map((detail) => html`<p><strong>${detail.field}</strong><br>Keep: ${detail.kept}<br>Let go: ${detail.removed}</p>`)}</details>` : ""}
            ${review.conflicts.map((conflict) => html`<p class="muted">Keep the link to ${conflict.kept}; let go of the link to ${conflict.removed}.</p>`)}
            <button class="btn btn--primary" type="button" data-act="merge">Merge into ${review.keptName}</button>` : ""}
        <p class="form__error" role="alert">${error}</p>
    </form>`;
    const sheet = openSheet({ title: row.data.name, body: body(),
        onSubmit: async (form, sheet) => {
            try { await context.deps.identities.aliases(row.id, formValue(form, "aliases").split("\n"), row.revision); context.changed(); await changed(); return true; }
            catch (error) { sheet.update(body(errorMessage(error))); return false; }
        },
        onAction: async (action, sheet) => {
            try {
                if (action.dataset.act === "review-merge") {
                    const survivor = formValue(sheet.element.querySelector("form")!, "survivor");
                    if (!survivor) return false;
                    review = await context.deps.identities.preview(row.id, survivor); sheet.update(body());
                } else if (action.dataset.act === "merge" && review) {
                    const event = await context.deps.identities.merge(review);
                    context.changed(); await changed();
                    toast("Merged", event ? { label: "Undo", run: async () => { await context.deps.identities.undo(event); context.changed(); await changed(); } } : undefined);
                    return true;
                }
            } catch (error) { review = undefined; sheet.update(body(errorMessage(error))); }
            return false;
        },
    });
    sheet.element.addEventListener("change", (event) => { if (event.target instanceof HTMLSelectElement && event.target.name === "survivor" && review) { review = undefined; sheet.update(body()); } });
}

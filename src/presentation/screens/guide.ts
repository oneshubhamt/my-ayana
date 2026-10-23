import { STORAGE } from "../../domain/storage";
import { mouseFirst } from "../device";
import type { Trip } from "../../domain";
import type { Screen, ScreenContext } from "../contracts";
import { closestAction, haptic, html, morph, type SafeHtml } from "../dom";
import { icon, type IconName } from "../icons";
import { tripHue } from "../sky";

/** Opening the guide at one of its parts, from a "How it works" link elsewhere. */
export const FOCUS_GUIDE_KEY = STORAGE.session.guide;

interface Part {
    readonly id: string;
    readonly icon: IconName;
    readonly title: string;
    readonly lead: string;
    readonly points: readonly SafeHtml[];
    /** Phrases to try in the + bar. */
    readonly tries?: readonly string[];
    /** Gestures: what each touch does here. */
    readonly gestures?: readonly (readonly [string, string])[];
    /** The same, with a mouse or trackpad. */
    readonly mouseGestures?: readonly (readonly [string, string])[];
    /** Only worth showing with a mouse and keyboard. */
    readonly desktopOnly?: boolean;
}

const PARTS: readonly Part[] = [
    {
        id: "home", icon: "home", title: "Home & journeys",
        lead: "Home shows the journey that matters now, under a sky that follows its clock.",
        points: [
            html`Each tile is one part of the journey; tap it to open the journey right there.`,
            html`On a journey, the row under the sky jumps to any part. The parts always keep the same order (days, people and places, money, things, rhythm, journal), and one card leads when it matters most: things before you go and on the last day, the journal once home.`,
            html`The sky is the real one over the journey: tap the sun or the moon for its times. <strong>Allow location</strong> once, and on a journey under way it is the sky where you are, read on this phone while Ayana is open and never sent anywhere. Settings → Location turns it off, or forgets where journeys have been; the journey's edit sheet can change its landscape.`,
            html`<a href="#/everyday">Everyday</a> keeps plans, repeating rhythms and money outside journeys. Settings always has its link; Home shows a card while something is open. Add a plan in one line, then tap its words for timing or repetition.`,
            html`Side trips have a seventh part after the usual six. Their small pictures on Home open them too; hover, focus or hold for a name. Only the main sky moves. Each side trip keeps its own plans and money.`,
            html`Other journeys wait on the shelf. Ones happening at the same time come first, with their day and what's next.`,
            html`The button at the right of the bar is your <strong>shortcut</strong>: Things, People & places, Journal & rhythm, or Inbox. <strong>Hold it</strong> and the choices rise above it: slide onto one and let go to switch, or let go and tap one. Settings has the same choice. It opens the journey in focus at the moment that fits; its thin ring shows how far things or today's habits have come, and a dot means someone is expected today. Inbox always opens your Inbox.`,
        ],
    },
    {
        id: "capture", icon: "plus", title: "The + bar",
        lead: "Type a few words, the way you'd say them. Ayana shows what it understood before saving.",
        points: [
            html`Tap the guess to call it something else (a to-do instead of a plan), or the journey's name to send it to another journey. With <strong>Learn from my corrections</strong> on in Settings, the next line like it reads as you kept it.`,
            html`The <strong>+</strong> opens the bar; while it's open it turns into <strong>×</strong>, which clears what you wrote and closes it.`,
            html`It knows people too: <em>met Ana at the café</em> is someone met; <em>meet Ravi friday 5pm</em> is someone to meet, a plan with them in it; <em>Ravi 98200 45123</em> keeps Ravi's number in People. <em>hope to…</em> is an intention for the journey; <em>… daily</em> is a habit.`,
            html`A whole line becomes a group: a heading, a colon or dash, then things with commas. Or just dump things in a line, commas or not: each goes where it fits, your own groups first. The hint shows where, with a <strong>?</strong> where it isn't sure; <strong>Check guesses</strong> and <strong>Sort unsorted</strong> on the list tidy up later. Switch it off in Settings to group everything yourself.`,
            html`Write times and days loosely: <em>dinner at 8</em>, <em>lunch at noon</em>, <em>in 2 days</em>, <em>the 12th</em>, <em>next week</em>, <em>spent 450 on taxi yesterday</em>. A small slip like <em>fridya</em> is fine. When a line could mean two things, like <em>dinner 8</em> (eight o'clock or eight spent) or <em>next friday</em> said early in the week (this Friday or the one after), the other reading waits under the guess, one tap away.`,
            html`Ask it, too: <em>how much did I spend on food</em>, <em>what's tomorrow</em>, <em>what's left to pack</em>, <em>what do I still owe</em>, <em>who am I meeting</em>. The answer shows in the bar and nothing is saved; Enter opens the part it came from. Add <em>in Goa</em> to ask about another journey. <em>open</em>, <em>go to</em> or <em>show</em> takes you somewhere: <em>open Goa</em>, <em>open money</em>, <em>go to settings</em>. Only a line that begins like a question or a jump is one; anything else is kept, and the kinds beneath turn any line, a question too, into a note, a plan or anything else.`,
            html`It makes more than lines on a journey: <em>new journey Goa 12-18 oct</em> starts a journey; <em>passport Z1234567 expires 2031</em> keeps a document; <em>did yoga</em> or <em>stretched</em> ticks a habit you keep; <em>visited the fort</em> remembers a place; <em>budget 20k</em> sets the budget; <em>…, remind me 30 min before</em> puts a reminder on a plan. Each needs its words; otherwise a line means what it always did, and the new kind is offered beneath it.`,
            html`It changes what's already there, too: <em>packed charger</em>, <em>taxi was 500</em>, <em>paid the homestay</em>, <em>met Ravi</em>, <em>done: call the bank</em>, <em>move dinner to 9pm</em>, <em>make socks 4</em>, <em>remove sunscreen</em>. It shows which one and what will change before anything happens; if several match, tap the one you mean; Undo follows every change. If nothing of yours matches, the line is read as it always was.`,
            html`With no journey open, things go to <strong>Your things</strong> and anything else waits in the <strong>Inbox</strong>, to be moved later.`,
        ],
        tries: ["charger", "3 t-shirts", "Toiletries: toothbrush, paste, razor?", "buy sunscreen", "dinner 8pm tomorrow", "call the bank friday", "before I go: water the plants", "₹450 taxi", "spent 300 on lunch yesterday", "dinner tmrw at 8", "pay homestay 3200 by friday", "bought a scarf", "meet Ravi at the station friday 5pm", "met Ana at the café", "hope to see the sunrise from the hill", "stretch daily", "note: the sunset from the fort is worth the climb", "how much did I spend on food", "what's tomorrow", "what's left to pack", "new journey Goa 12-18 oct", "passport Z1234567 expires 2031", "visited the fort", "budget 20k", "dinner 8pm tomorrow, remind me 30 min before", "taxi was 500", "move dinner to 9pm"],
    },
    {
        id: "days", icon: "calendar", title: "Days",
        lead: "Plans, to-dos and payments, laid on the days they fall.",
        points: [
            html`The ribbon shows the days ahead, a dot for each thing on them. Tap a day to see it as a line in time; today marks <em>now</em>.`,
            html`Tick on the line to mark something done. Tap its name to add a reminder, where, who's with you, documents, what it cost, or its own time zone.`,
            html`A plan written without a time belongs to the whole day. One that lasts longer, <em>staying with Meera sat to mon</em>, <em>hostel friday for 3 nights</em>, sits on each of its days (<em>2 of 3</em>).`,
            html`<em>Overdue</em>, <em>Before you go</em> and <em>Anytime</em> gather what has no set time.`,
            html`On the last day, <em>Before you leave</em> lists what's still open: things to pack for home, money to pay, to-dos.`,
        ],
        tries: ["coracle ride tomorrow 9am", "picnic by the river saturday", "hostel in Porto friday for 3 nights", "remember to book the ferry friday", "before we leave: lock the cycle"],
    },
    {
        id: "company", icon: "pin", title: "People & places",
        lead: "Who you'll meet, who you met and where you went, so they're easy to find again.",
        points: [
            html`Write a name and how you met: <em>Ana - guide at the fort</em>. Meeting someone again finds the same person.`,
            html`Someone you're going to meet belongs in a plan: <em>meet Ravi friday 5pm</em>, or add them in a plan's <em>With</em>. They show as a dashed face until you meet them, then fill in: tap <em>Met</em>, or tick the plan and everyone in it is met, at its place. Untick the plan and they're expected again, unless you've written about meeting them.`,
            html`<em>Everyone you've met</em>, across journeys, is one tap away on the People page.`,
            html`Contact details live in <strong>People</strong> (Settings), across journeys. <strong>Documents</strong> keeps passport and booking numbers, and plans can link to them.`,
        ],
    },
    {
        id: "money", icon: "wallet", title: "Money",
        lead: "What's spent, where it went, and what's still to pay.",
        points: [
            html`The card shows the total, a bar by category, and a column for each day.`,
            html`Its arrow opens everything: a budget, the currency, a budget for a category (<em>Food 3000</em>), a line to add spending, and payments still to make.`,
            html`Tap any entry to change it. <em>Paid, log ₹…</em> marks a payment paid and records it as spending too.`,
        ],
        tries: ["₹120 chai and pakoras", "dinner €32.50", "pay the guide 800"],
    },
    {
        id: "things", icon: "bag", title: "Things",
        lead: "Everything you carry, from packing to unpacking. One list follows the whole round trip.",
        points: [
            html`<strong>Four moments.</strong> Pack (is it in the bag?), Away (did it leave with me?), Return (is it packed for home?), Home (did it make it back?). The journey's dates choose the moment that fits today; the small dot marks it, and you can look at any other.`,
            html`<strong>The one-by-one check</strong> goes through every thing, yes or no, with undo. It changes with the moment: <em>Pack one by one</em>, <em>Leaving? Check all</em> (use it whenever you leave a place), <em>Pack for home</em>, <em>Unpack</em>.`,
            html`<strong>Set off</strong> moves everything packed to “with you” in one tap.`,
            html`<strong>Write</strong> shows the whole list as text, a line per group, like a note. Edit freely; before saving it tells you what will be added, changed or taken off.`,
            html`On the journey, the card shows each group as a compartment filling as you pack. Tap one to open that group.`,
            html`With Things as your shortcut, the <strong>bag</strong> at the bottom opens this journey's things at the moment that fits now; its thin ring shows how far along you are. <strong>Your things</strong> (in Settings, or “Pick from your things” while packing) is the list you keep across journeys. Star what always comes and every new journey starts with it; or start a journey as a copy of an earlier one.`,
        ],
        gestures: [
            ["Tap a thing", "Tick it for this moment. Tap again to undo."],
            ["Tap a group's ring", "Tick the whole group."],
            ["Hold a thing", "Its details: how many, still to get, not sure yet, bought here, bag, where it is now, its status."],
            ["Hold, then drag", "Carry it into another group."],
            ["Hold a group's name", "Rename it (use another group's name to merge them)."],
        ],
        mouseGestures: [
            ["Click a thing", "Tick it for this moment. Click again to undo."],
            ["Click a group's ring", "Tick the whole group."],
            ["Right-click a thing", "Its details: how many, still to get, not sure yet, bought here, bag, where it is now, its status."],
            ["Drag a thing", "Carry it into another group."],
            ["Right-click or double-click a group's name", "Rename it (use another group's name to merge them)."],
        ],
        tries: ["Snacks: 4 granola bars, dates?", "adapter (to buy)", "trimmer charger?"],
    },
    {
        id: "rhythm", icon: "sparkle", title: "Rhythm",
        lead: "Intentions to reach and habits to keep while you're away.",
        points: [
            html`End a line with <em>daily</em> or <em>weekly</em> and it's a habit; anything else is an intention. An intention remembers the day you reached it.`,
            html`Tick today's habits; the dots show every day so far. Tick an intention when you reach it.`,
        ],
    },
    {
        id: "journal", icon: "note", title: "Journal",
        lead: "What happened, what you decided, what stayed with you, with the rhythm you keep woven in.",
        points: [
            html`Write a line right on the journey's card. The full journal (its arrow) keeps entries by day.`,
            html`It follows the journey: before you leave it asks what you hope for; while away, today's habits come first, one tap each, with today's words; once home, your reflection and the journey in rhythm, each intention with the day you reached it.`,
            html`<em>Keep in view</em> pins an entry to the top of the journey and home, until a date you choose.`,
            html`Once the journey is over, a closing reflection asks what it was, in a few lines.`,
        ],
    },
    {
        id: "keys", icon: "edit", title: "Mouse & keyboard", desktopOnly: true,
        lead: "On a computer, everything a finger does has a click, a right-click or a key.",
        points: [
            html`<kbd>/</kbd> jumps to the <strong>+</strong> bar from anywhere; <kbd>Esc</kbd> clears it, or closes a sheet.`,
            html`Right-click a thing for its details, or focus it and press <kbd>Shift</kbd> + <kbd>Enter</kbd>. Right-click a plan to open it.`,
            html`<kbd>←</kbd> <kbd>→</kbd> walk the days, the parts under the sky and Home's tiles. In the one-by-one check, <kbd>→</kbd> is yes and <kbd>←</kbd> is not yet.`,
            html`Right-click the shortcut at the right of the bar to switch it, or focus it and press <kbd>↑</kbd>.`,
            html`A mouse wheel scrolls the rows that scroll sideways.`,
        ],
    },
    {
        id: "safety", icon: "shield", title: "Keeping it safe",
        lead: "Everything stays in this browser, on this device. Nothing is uploaded.",
        points: [
            html`Ayana keeps quiet snapshots as you go; you can go back to one in Settings.`,
            html`Save a backup file now and then (to a cloud drive, or email it to yourself). Settings reminds you when it's been a while.`,
            html`A backup file also moves Ayana to another browser or device: save it here, restore it there.`,
        ],
    },
];

/** How Ayana works: every part, in plain words, with phrases to try right away. */
export class GuideScreen implements Screen {
    private root: HTMLElement | null = null;
    private trip: Trip | undefined;
    private openAt: string | undefined;

    constructor(private readonly context: ScreenContext) {}

    async mount(root: HTMLElement): Promise<void> {
        this.root = root;
        root.addEventListener("click", (event) => {
            const action = closestAction(event);
            if (!action) return;
            if (action.dataset.act === "try" && action.dataset.text) {
                haptic(4);
                this.context.prefillCapture(action.dataset.text);
            }
            if (action.dataset.act === "guide-part") {
                this.root?.querySelector(`#guide-${action.dataset.part ?? ""}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
            }
        });
        try { this.openAt = sessionStorage.getItem(FOCUS_GUIDE_KEY) ?? undefined; sessionStorage.removeItem(FOCUS_GUIDE_KEY); }
        catch { this.openAt = undefined; }
        await this.refresh();
    }

    settled(): void {
        if (this.openAt) this.root?.querySelector(`#guide-${this.openAt}`)?.scrollIntoView({ block: "start" });
        this.openAt = undefined;
    }

    async refresh(): Promise<void> {
        // Tries go into the journey that matters now, so they land somewhere real.
        this.trip = (await this.context.deps.journeys.home()).focus?.trip;
        this.context.setCaptureTarget(this.trip);
        this.paint();
    }

    private paint(): void {
        if (!this.root) return;
        const trip = this.trip;
        const parts = PARTS.filter((part) => !part.desktopOnly || mouseFirst());
        morph(this.root, html`<div class="page guide" ${trip ? html`style="--hue:${tripHue(trip.id)}"` : ""}>
            <nav class="topbar"><a class="topbar__back" href="#/">${icon("back")}<span>Home</span></a></nav>
            <header class="page-head">
                <p class="page-head__eyebrow">Guide</p>
                <h1 class="page-head__title" tabindex="-1" data-focus-target>How Ayana works</h1>
                <p class="page-head__lead">Everything a journey needs, in one calm place. ${trip ? html`Tap any example to put it in the <strong>+</strong> bar for <strong>${trip.name}</strong>, then press enter.` : "Plan a journey, then come back and tap any example to try it."}</p>
            </header>
            <section class="card guide__habits" aria-label="Three habits">
                <ol role="list">
                    <li><span>1</span><p><strong>Type into +.</strong> A few words are enough; it works out what you mean.</p></li>
                    <li><span>2</span><p>${mouseFirst()
                        ? html`<strong>Click to tick. Right-click for more.</strong> Right-clicking a thing opens it; drag it to move it.`
                        : html`<strong>Tap to tick. Hold for more.</strong> Holding a thing opens it; hold and drag to move it.`}</p></li>
                    <li><span>3</span><p><strong>Every part opens with its arrow.</strong> The card is the glance; the arrow is everything.</p></li>
                </ol>
            </section>
            <nav class="chapters" aria-label="Parts of the guide">
                ${parts.map((part) => html`<button class="chapters__item" type="button" data-act="guide-part" data-part="${part.id}">${icon(part.icon, "icon icon--sm")}<span>${part.title}</span></button>`)}
            </nav>
            ${parts.map((part) => this.part(part))}
        </div>`);
    }

    private part(part: Part): SafeHtml {
        const gestures = mouseFirst() ? part.mouseGestures ?? part.gestures : part.gestures;
        return html`<section class="card chapter guide__part" id="guide-${part.id}" aria-labelledby="guide-${part.id}-title">
            <header class="chapter__head">
                <span class="chapter__medal" aria-hidden="true">${icon(part.icon, "icon icon--sm")}</span>
                <div class="chapter__titles">
                    <h2 class="card__title" id="guide-${part.id}-title">${part.title}</h2>
                    <p class="card__sub">${part.lead}</p>
                </div>
            </header>
            <ul class="guide__points" role="list">${part.points.map((point) => html`<li>${point}</li>`)}</ul>
            ${gestures ? html`<dl class="guide__gestures">${gestures.map(([gesture, meaning]) => html`<div><dt>${gesture}</dt><dd>${meaning}</dd></div>`)}</dl>` : ""}
            ${part.tries?.length ? html`<div class="guide__tries"><p class="guide__try-label">Try</p>
                ${part.tries.map((text) => html`<button class="chip chip--try" type="button" data-act="try" data-text="${text}">${text}</button>`)}
            </div>` : ""}
        </section>`;
    }
}

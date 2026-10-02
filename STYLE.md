# Ayana's style

What makes Ayana feel like Ayana, and why. It describes the app as it is, so new work fits in; it is not a rulebook. When something better comes along, do the better thing and change this page.

The whole of it in one line: **beautiful, minimal, soulful, purposeful.**

## Voice

Ayana talks like a calm friend who travels well.

- **Plain words, the traveller's own.** "With you", not "state: with-me"; "still to pay", not "outstanding payables"; "intention", not "goal entity". *Why:* people should never have to translate the app.
- **Short, and kind.** Say what happened or what to do, then stop. No exclamation marks, no scolding, no filler ("Successfully saved!"). *Why:* a calm app is one you open while tired, in a hurry, abroad.
- **Say it once, where it matters.** A hint lives where the gesture does, and steps aside once learned. *Why:* explanation everywhere is noise; explanation nowhere is a puzzle.
- **One word per idea, everywhere:** in the screens, the guide, the README and the code's names alike.

## Design

- **Calm by default, detail on demand.** Each screen shows the one thing that matters now; everything else is a tap away. Empty parts stay quiet.
- **Tap, don't type; type, don't fill in forms.** One meaningful tap for the common thing, one line (the + bar) for anything new. A form is the last resort.
- **Everything comes from the tokens** in `styles.css`: paper and ink, the journey's hue, radii, shadows, the easing and durations. *Why:* one small set of values is what makes screens belong together, in light and dark.
- **Motion explains, never decorates.** Things move from where they were to where they now are, so you can see what changed (`morph`, `MOTION`). If motion doesn't explain something, it goes. Quick, never slower than the app already is: a small spring where a tick lands, a slight settle at the end of a move, cards arriving as you enter. It always respects reduced motion.
- **The sky is alive; everything else is still.** The hero is the one place where things move untouched, because it is the real sky over the journey, now: true before beautiful, quiet before striking, never a gimmick. Its design, and why, is in [HERO.md](HERO.md).
- **Instant, then true.** A tap shows in the same frame, is saved behind it, and the screen settles to what was stored. *Why:* waiting for a database makes an app feel heavy.
- **Phone first, at home everywhere.** Design for one hand on a phone; give wider screens room, and mouse and keyboard their own manners, never an afterthought.
- **Every element earns its place.** Before adding something, ask what it is for and what it replaces.

## Code

- **Keep the rules in pure functions.** Screens show what the read models say; the read models are computed from records. Nothing that can be computed is stored. *Why:* one source of truth can't disagree with itself.
- **The layers point inward** (presentation → application → domain ← data). The screens never touch the database.
- **Write for the next reader.** Names say what a thing is in Ayana's own words. A comment says *why*, only when the code can't. Match the code around you.
- **Small, whole, no leftovers.** Change what the task needs; remove what nothing uses; no compatibility layers for old data or code.
- **Tests keep the rules, not the wiring** (see [qa/README.md](qa/README.md)).
- **Leave the mechanics to tools.** The strict compiler and the tests catch what a rule would; this page is for the judgement they can't make.

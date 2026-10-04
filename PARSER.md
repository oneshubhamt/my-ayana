# The + bar's reader: the lattice design

How the + bar reads a line, designed from first principles. Every phase is built (see *Phases*); what is left for later is in [LATER.md](LATER.md).

The first reader was rule-based: an ordered list of patterns where the first match wins, with questions, acts and new kinds added as gates (its last commit before this design is `2ec7bef`, tagged `parser-rules-v1` locally). The **lattice** reader, built beside it, reads the + bar; the first reader is kept, isolated, as the **rules** engine, so the two can still be compared phrase by phrase, and chosen between in Settings.

The document is in four parts: the principles, the mathematical foundations, the engineering and architecture, and the plan.

## Part 1: Principles

### What it must be

- **Simple on the surface.** One guess, at most one "or", a short list only when several of your records match, the chips. The design below changes nothing a person has to learn.
- **Generic.** It reads by the rules of language, not by knowing particular words. A word it has never seen ("pack a blicket", "zorp 450") reads as well as one it has (see *Grammar, not word lists*).
- **Tolerant.** People write in fragments, in their own English, and more and more by dictation. Grammar is evidence, never a gate: a line that breaks the rules is still read.
- **Well defined.** One pure function: the same line and context always give the same reading, and every reading can say why.
- **Superior, measurably.** Not just different: better on lines labelled by reasoning, by the measures in *Proving it's better*, and never worse on the lines that already read well.
- **Local, small, fast.** Offline, no network, no large model files; every keystroke read well inside one frame on an ordinary phone, for the largest journey a person really keeps (see *Performance: what it must be*).

### Reasoning over precedent

Neither the rules engine's behaviour nor this design's own earlier choices are kept because they exist. Each is kept when it is right, and the reason is written down. Agreeing with the rules engine is not the goal; reading well is.

### Grammar, not word lists

The reader exists so that anyone, with any vocabulary, can write a line and have it understood within what the app does, including words nobody thought to list. So it must not depend on knowing what *sunscreen* or *museum* means. It depends on how language works, plus what it can learn.

#### What may be listed, and what may not

Words fall into three groups:

| Group | Examples | Listed? |
| --- | --- | --- |
| **Grammar** (closed classes: small, finite, the same for everyone) | pronouns (*I, we, my*), articles (*a, the*), prepositions (*at, for, with*), helper verbs (*was, will, need to*), question words, numbers, weekdays, months, currencies, units (*hours, km, x3*), fillers (*um, okay so*) | **Yes**: listing these *is* the grammar |
| **The app's own words** (finite, because what the app does is finite) | its kinds and acts: *pack, pay, owe, meet, met, remind, budget, journey, document, packed, paid, done, cancel, hope to, daily* | **Yes**, as the words for its features |
| **The world** (open classes: never-ending) | things, places, foods, activities, brands: *charger, museum, taxi, kayaking* | **Never to decide a kind.** At most a soft hint for a detail (a category), which structure, your records and your corrections all override |

#### What decides the kind: structure

| Evidence | Reads as | Works on unseen words because |
| --- | --- | --- |
| **The shape of the line** | a bare noun or a list: things. A sentence, a subject and a verb (*we loved…*, *the sunset was…*): a note. A question word, *?* or a question's word order (*is the museum open*): a question | it looks at how the words are arranged, not which they are |
| **Word forms** | *-ed* or a past form: it happened (money, the journal). A verb first with no subject: an instruction (a to-do). *-ing*: an activity | suffixes and position give a part of speech to any word, as taggers do for unknown words |
| **Numbers** | their form (`8:30`, `8pm`, `₹450`, `2k`, `x3`), size (450 can't be an hour; 8 is an unlikely price), position (a count before the noun, a time after it or after *at*) and unit (*3 hours* is a duration, never money) | numbers are read by what they are, not by the noun beside them |
| **Days and times** | a plan, or a due day | the days and times are themselves grammar |
| **Names and the app's words** | a person (*met Priya*), an act (*packed the charger*) | names are matched to your people, the app's words are its own |

#### Where knowledge of the world comes from

Some details do need world knowledge: which spending group *zorp* belongs in, whether *dinner* means the evening. It comes from general sources, in this order:

1. **Your own records.** You kept *zorp* under transport last time.
2. **Word meanings learned from text.** Small word vectors built from word fragments, so even an unseen word gets a meaning (*sunblock* lands near *sunscreen*). See *The records index*.
3. **Your corrections**, if you turn learning on.
4. **Starter lists** (the app's spending groups, its belongings) as soft hints only, overridden by any of the above.

When none of these knows a word, structure decides alone. When structure can't decide either (*kayak tomorrow*: a plan, or a to-do?), the honest answer is the "or". That is the design working, not a gap.

#### Tolerant by design

The reader is written for how people actually write a quick line, not for textbook English:

- **Notes are written like headlines.** No *a* or *the*, no subject, no helper verb: *taxi 450*, *call mom*, *museum tmrw*.
- **Grammar varies and slips.** Indian English and other Englishes, mixed words (*chai*, *auto*, *dhaba*), wrong forms (*we goes*, *2 shirt*), unusual order (*tomorrow morning breakfast with Priya*).
- **Dictation has its own errors.** Speech to text adds and drops things: no punctuation, run-on lines, fillers (*um*, *okay so*), politeness (*please*), numbers as words (*eight*, *four fifty*), *p.m.* with dots, homophones (*for/4*, *to/two*), names not capitalised, a misheard word.
- **Typing slips**: letters missing, extra, wrong or swapped (*tursday*, *chargr*), in any word, the app's own words above all (*bfeore I go*, *cnacel dinner*, *remnd me*): see *Spelling*.
- **Spaces and marks go astray.** Left out (*dinnertomorrow*, *taxi450*, *meet Ravi at5*, *charger,adapter,socks*), typed inside a word (*ba nk*, *taxi 4 50*), or stray (*dinner at 8 . tomorrow*). Where the spaces fall is evidence to weigh, not a given (see *Where the spaces go*).

So the rules of grammar are **costs, never prohibitions**:
- missing little words cost nothing;
- fillers and politeness cost almost nothing;
- a wrong form reads as the nearest right one, at a small cost;
- unusual order costs a little more;
- nothing is forbidden except an explicit prefix's override.

A line that half-fits a frame still reads by that frame, just less surely, and entropy says so.

#### Not flattening

The rules engine has many subtle behaviours, and the lattice must not lose them in the name of uniformity. Each one gets one question: *is it a general rule, or a fact about one word?*

- **A general rule is kept**, made explicit as a feature with a cost, and given a test. For example, *spent* plus a duration is not money; a ₹ amount is money wherever it sits; a bare number after a meal is likelier an hour.
- **A fact about one word goes**, replaced by the structure it stood in for. For example, *sun cream* is not Sunday (a weekday is a day only where a day can stand); *hat* is a belonging, so *bought a hat* is packing (a past verb plus an amount is spending).

#### Grammar and data, balanced

Like a person reading, the reader uses both:
- **Structure:** the frames and the evidence above, written as rules a person can read.
- **Data:** the weights of that evidence, fitted to labelled lines; word meanings, learned from text; your records and corrections.

The statistical model below is exactly this split: its features are generic and structural, and its weights are learned. So what it learns about *taxi 450* carries over to *zorp 450*.

### The five shortfalls it answers

| Today | In the lattice design |
| --- | --- |
| The reading order is implicit: the position of a rule in a long file | Precedence is written in one cost table, as numbers and tiers |
| The top-level decision (question, act, keep) lives in the screen code | One function in the application layer returns the whole reading; the screen only shows it |
| The "or" readings are handwritten special cases | The "or" is the cheapest *other* reading, shown when it is close |
| Each line is read many times | Each line is read once, into a lattice everything else works from |
| Matching your records is three fixed scores, with no typo tolerance | An index of your records that matches by spelling, by sound and by meaning; a match is just another piece with a cost |

And a sixth, found once the lattice could read: both engines lean on lists of world words, so a word missing from a list is misread (*zorp 450* as a thing to pack). *Grammar, not word lists* answers it.

## Part 2: Mathematical foundations

### The models, and what each must earn

Each model is here because it does a job a simpler means does worse, and each must show that in the measures (see *Proving it's better*). **A model that shows no measured gain is removed**, however elegant: utility and simplicity come first, and none of this is a theoretical exercise.

| Model | Its job here | The measured benefit it must show | Status |
| --- | --- | --- | --- |
| **Weighted lattice** (a directed acyclic graph of pieces) | Every reading of a line held at once, each word read once | Totality (every line reads); one reading pass instead of many; time per keystroke | Built |
| **Weighted finite-state automata** | Each kind's frame: what it reads, what it expects, what it needs | Kinds right; new kinds added as frames, not as edits to an ordered rule list | Built |
| **Semirings**: tropical (add, take the smaller) and log (add, log-sum-exp) | One walk, two answers: the best reading, and the total over all readings | Exact against brute force (tested) | Built |
| **Viterbi algorithm** (and k-best) | The cheapest reading, and the runner-up for the "or", in one left-to-right pass. On a graph that only goes forward this solves the shortest-path problem Dijkstra's algorithm solves on general graphs, more simply | The right reading among the guess and the "or" | Built (k-best: as needed) |
| **Forward algorithm** | Totals every path; the check behind the probabilities, and the quantity learning maximises | Exact against brute force (tested) | Built |
| **Softmax with a temperature** (a Boltzmann distribution) | Costs become probabilities: e^(−cost / T) over their sum | Calibration (below) | Built |
| **Shannon entropy**, normalised | How sure the bar is: whether to offer the "or", say "not sure", list records, and report the hardest lines | An "or" offered on genuinely ambiguous lines and not on clear ones | Built |
| **Semi-Markov conditional random field** | The one statistical model the lattice, frames, costs and probabilities form together: it labels runs of words, with generic features and learned weights | Weights learned from examples beat hand-set ones on the held-out lines | Built; learned (phase 6): +16 held-out lines |
| **Maximum likelihood, L2 regularisation, gradient descent, cross-validation** | Fitting the cost table to labelled lines without memorising them | Held-out accuracy at least the hand-set table's | Built (phase 6), `learn.ts`, `qa/learn.mjs` |
| **Temperature scaling, expected calibration error** | When the bar is 90% sure, it is right about 90% of the time | Lower calibration error | Built (phase 6): the error halved by learning; scaling found 0.6 already right |
| **A Gaussian prior** (Bayesian adaptation) | *Learn from my corrections*: a capped adjustment pulled back toward the shipped table | Fewer corrections needed over time, with no drift | Built and measured in phase 8: more corrections, not fewer; **not kept**. Your corrected lines are remembered by shape instead |
| **Damerau–Levenshtein distance; a BK-tree** | Matching records through typing slips, without comparing against every record | Records found despite slips; time per keystroke on a heavy journey | Built (phase 5) |
| **A noisy channel**: each slip named by its kind (`slipsBetween`), a spelling as another reading of the line at the cost of its slips | Putting right a slip in the words that say what to do (*bfeore*, *cnacel*, *anthing*), without ever reading a word typed right as another | A slip in the word that decides the reading keeps the line right; no line typed right reads worse | Built (after phase 9): 69–77% → 87–95%, no line typed right misread (see *Spelling*) |
| **Unigram word segmentation**, by dynamic programming | Where a missed space was: the cheapest split of a glued word into known words, accepted only where structure shows a glue | Lines with a space left out or typed inside a word read as written well (93% and 95%; the rules engine 60% and 76%) | Built (after phase 5) |
| **A phonetic key**, after Indian spelling rules | Matching names by sound, also for misheard dictation | Names found across spellings | Built (phase 5), in place of Double Metaphone (see *Built so far*) |
| **Word vectors; cosine similarity; principal components; 4-bit quantisation** | Matching records by meaning; words that judge; a spending group for an unknown word; the commonest words, for where the spaces go; a group for a thing nothing spells near | Records named, notes read, worth their size | Built (phase 5), whole words; measured and kept in phase 7 (482 KB, 307 KB compressed, loaded after the app draws): better on every use, and a test holds them to it |
| **IDF weighting (as in BM25); an inverted index** | Rarer words count more in a match; a search visits only names that share a word | Better record picks; time per keystroke | Built (phase 5). Recency decay not built (see *Built so far*) |

Alongside the mathematics, **linguistics** supplies the structure: closed and open word classes, morphology (word endings), part of speech by form and position, and the shapes of lines. And **property-based and metamorphic testing** supply the proof: laws checked over generated and rewritten lines.

### One statistical model under it all

The cost table, the probabilities, entropy and learning are one model, not four mechanisms:

- Every piece and frame has **features** (a time was found; the amount had a currency; the number is too large for an hour; the word ends in *-ed*; the line has a subject and a verb; the words matched a record by sound; the frame is *spending*), and each feature has a **weight**. A reading's cost is the sum of its features' weights. The weights *are* the cost table: one readable number per feature.
- **Features describe structure, not particular world words**, so a weight learned from one line applies to every line of the same shape.
- The probability of a reading given the line is e^(−cost) divided by the sum over every reading of the line. Over a lattice of pieces this is a **semi-Markov conditional random field**, a standard and well-understood model for exactly this task: splitting a line into labelled pieces.
- Two passes over the same lattice give everything:
  - the **Viterbi** pass (the tropical semiring: add, take the smaller) finds the best readings: the guess, the "or";
  - the **forward** pass (the log semiring: add, then log-sum-exp) gives the total over all readings, so each reading's probability, and so **entropy**.
- Because the model gives true probabilities, **learning** is just fitting the weights so the labelled lines' right readings are as probable as possible (maximum likelihood), and **calibration** comes with it.

### Learning the cost table

The weights start as hand-set numbers and are then **learned**, in two ways:

1. **Shipped, frozen.** Offline (`node qa/learn.mjs --write`), the weights are fitted to the labelled lines (see *Proving it's better*) by gradient descent on the log-likelihood, each pulled back toward its hand-set value (L2 regularisation centred on the hand-set table, a Gaussian prior), and only the frames' weights: the labels say what kind a line is, not how its words are read. The learned table is checked in as a constant. At runtime nothing learns: the bar is predictable, and every number in the table was earned from examples. **Cross-validation** (fit on most lines, test on the rest, in turn) shows whether it generalises rather than memorises.
2. **Your corrections, if you switch it on** (phase 8). In Settings, *Learn from my corrections* (off unless you choose it). Every time you keep a line as another kind than the bar guessed (a chip, the "or"), that line is labelled, by you.
   - **What it learns: the line, by its shape.** The words, with numbers and days aside ("museum 2 tomorrow" is "museum # @"). The next line of that shape reads as you kept it, the bar's own guess offered beside it as the "or"; a line of any other shape reads exactly as before.
   - **What it does not learn: the cost table.** Nudging the frames' weights toward your corrections (an adjustment on the shipped table, a Gaussian prior centred on it, small and capped) was built and measured, and needed as many corrections or more (see phase 8 below); so was leaning a close call toward the kind you have chosen more often. Neither is kept. The corrections are, with what the bar guessed, so a better way can be measured on real ones.
   - It is **visible**: Settings shows what it has learned in plain words (*you meant Spend where it guessed Plan 3 times*), the lines it remembers, each to let go, and *Forget what it learned*, with Undo.
   - It stays on this device with the rest of your data, goes into backups, and is never uploaded.
   - Readings stay deterministic: the same corrections give the same readings.

### How sure is the bar: entropy

Reading costs as probabilities (each reading's probability proportional to e^(−cost / T), where T, a *temperature*, sets how sharply costs separate) gives the bar a measure of its own uncertainty: the **entropy** of the top few readings,

H = −Σ p·log₂ p, scaled by the most it could be so that 0 means certain and 1 means no idea.

It is used in five places:

1. **Whether to offer the "or".** Not only when the runner-up is close, but whenever the readings are spread: three nearly equal readings are less certain than two, and entropy sees that where a two-way margin cannot.
2. **One record or a list.** Over the records a line could mean: low entropy, one guess with its before → after; high, the short list to pick from. *Charger* among *Phone charger* and *Laptop charger* is decided by how spread the matches are, not by a fixed rule.
3. **Saying it isn't sure.** When entropy is very high, the bar doesn't hide behind a confident guess: the kind in the preview is asked rather than stated ("Plan?"), and the "or" is shown. Quiet, and only when it matters.
4. **Calibration.** On the labelled lines, check that when the bar is 90% sure it is right about 90% of the time (the *expected calibration error*), and choose T so it is: *temperature scaling*. Then "sure" means something.
5. **Where to improve.** A test lists the lines read with the highest entropy: the lines the bar finds hardest, and so where the next scanner, frame or cost is most worth adding.

## Part 3: Engineering and architecture

### The function

```
read(line, context, index) → { guess, alternative?, picks?, why }
```

- `context`: now, the time zone, the journey in view (its habits, its people), whether a journey is in view.
- `index`: the fuzzy index of the journey's records (things, spending, payments, plans, to-dos, people), built once and updated as records change.
- `why`: the path that produced the guess, piece by piece.

It has three stages.

#### Stage 1: the pieces, found once

The line is split into words, and **scanners** each look for one kind of piece:

| Scanner | Finds | Example |
| --- | --- | --- |
| Time | a clock time | `8pm`, `at 8`, `8 p.m.`, `noon`, `at eight` |
| Day | a day, or a span of days | `tomorrow`, `the 12th`, `12-18 oct`, `for 3 nights` |
| Number | money, a count, a duration or an hour, each with its evidence: form, size, position, unit | `₹450`, `300 rs`, `2.5k`, `x4`, `3 hours`, `four fifty` |
| Grammar | the closed-class words: pronouns, articles, prepositions, helpers, question words, fillers | `we`, `the`, `at`, `was`, `what's`, `um` |
| The app's words | the words for its kinds and acts | `met`, `paid`, `packed`, `hope to`, `before I go`, `remind me` |
| Word form | each word's likely part of speech, from its ending and position | `rented` (past verb), `kayaking` (activity), `blickets` (plural noun) |
| Name | someone you know | `Ravi`, `Meera`, `priya` |
| Record | one of your records, fuzzily | `charger`, `chargr`, `the homestay` |
| Word | any word at all, as itself | everything |

Each piece covers a run of words and carries a **cost**: how much it would take for that reading to be wrong. Together the pieces form a **lattice**: a graph whose points are the gaps between words and whose edges are pieces.

```
 dinner   with   Ravi   friday   8pm
 ●───────●──────●──────●────────●──────●
  noun     prep   name    day     time
  word     word   word    word    word
```

Every word always has a plain *word* edge, so there is always at least one path from start to end. That is what makes the reader **total**: any line has a reading.

#### Where the spaces go

Spaces are typed by thumbs and by speech engines, and both get them wrong. So the tokenizer does not trust them; it proposes, and the lattice weighs (`spacing.ts`):

- **Letters and digits glued together part**: *taxi450*, *at5*, *₹450taxi*, *dinner8pm*. Not a unit (*8pm*, *5km*, *2nd*), a count (*x4*) or a code written in capitals (*Z1234567*).
- **A glued word parts into known words**, at the cheapest split: a unigram model (commoner words cheaper) solved by dynamic programming, the same shortest path as the lattice. The words known are grammar, the app's words, the verbs, your records' words, and, once loaded, the 20,000 commonest English words.
- **But only where structure shows a glue.** English writes compounds solid (*swimsuit*, *homestay*, *checkout*), and a compound splits into two words as readily as a glue does. What a glue leaves that a compound doesn't is structure: a day or a time (*dinnertomorrow*), one of the app's words (*packedcharger*), grammar other than a particle (*whatstomorrow*), or a word of your own records (*phonecharger*); and one part with some length (*forget* is no *for get*, *together* no *to get her*).
- **Structure glued to a word nobody listed** parts at the structure: *removekite*, *packedtoothbrush*, *riverfriday*. The unlisted part has four letters or more; of grammar, only a determiner may stand before it (*thecharger*), and a preposition only before a time (*atnoon*). Three things are never split: a word that ends as a verb's form does (*allowed*, *trekking*), a slip of one of your words (*toothbursh* is Toothbrush), and short pieces (*Beach* is no *be ach*, *planned* no *plan ned*, *ishaan* no *is haan*).
- **A stray space inside a word is closed** when the two halves together are a word and one alone is none (*ba nk*). Two numbers that read as one amount join (*4 50*).
- **Both readings are kept.** Each split part is marked as glued; the scanner also offers the parts joined back into the word as written, at a little more cost (`word.glued`), since a word that parts into known words was likelier glued. The cheaper explanation of the whole line wins.
- **A stray mark** (*8 . tomorrow*) is a mark piece like any other, and marks cost nothing inside a reading.

Jumps, questions and acts read the respaced line, so *whats tomorrow?* is a question and *packedcharger* an act.

**An hour with no half of the day** (*dinner at 8 tomorrow*) takes its half from the whole line, not from the window of words that names it. Dinner, evening and tonight make it the evening; breakfast and morning the morning; otherwise seven to twelve is the morning and one to six the afternoon, as the rules engine reads it. An *am* or *pm*, a *0* before the hour, or a part of the day said beside it decides it outright.

#### Spelling

A slip in one of the words that tell the app what to do (its own words, the grammar, verbs, days, numbers, currencies) is the costliest slip there is: *bfeore I go* is no longer a to-do before leaving, *cnacel dinner* no longer cancels. So the reader reads such slips, by one rule, as in law: **what was typed is presumed meant**. A correction is only another reading of the line, and wins only when the whole line reads clearly better with it, its slips paid for.

- **One account of slips** (`slipsBetween`, in `words.ts`): the fewest slips between two spellings, each named by its kind, likeliest first: two letters swapped, a doubled letter, a letter missing, one extra, a vowel for a vowel (as words are spelt by ear), one wrong. The speller, days, verbs, grouping and the records index all use it, each with its own policy (a day's missing letter only in long words, so *Frida* stays a name; a verb's slip only a swap or a doubled letter).
- **The speller** (`spelling.ts`) proposes, for a word that isn't a word as typed, the app's words and the grammar it may have been: within a slip (two from eight letters), or by its sound. Under five letters a slip keeps the first letter; and without the commonest words loaded, a short word nobody can vouch for (*fort*, *lost*) takes only the slips that rarely make one word of another (a swap, a doubled letter).
- **Never respelled**: a word typed as a word, however rare (*lost* is not *list*, *skipped* not *skipper*); a capitalised word inside a line, or one near a day or a month (*Frida*); the people you know, your records' words and the starter things, so any thing keeps its own name (the records index and grouping find those by their own slips).
- **Read as a noisy channel** (`respell.ts`): the line as typed, the line with every slip put right, and each proposal alone, at most five readings, each scanned into its own lattice. Each reading of each kind costs its pieces plus its respellings (`respelled`, by tier, and each slip by its kind: `slip.swap` … `slip.wrong`), and each kind's best over them all is its score, so the shortest path runs over every reading at once.
- **Woven through, not a step before**: the spacing of glued words asks the speller (*saurday* is a slip of Saturday, not *saur day*); questions, acts, jumps, reminders and new kinds said in their own words read the line as meant when it reads nothing as typed (an act still has to name one of your records).
- **What you typed is kept.** A respelling only decides what a line means: titles are the words as typed (*bfeore I go: renew insuranse* is the to-do *Renew insuranse*, before leaving), notes keep every word, and the chips still keep any line as any kind.
- **What was measured and left out.** Reading a real word as a slip of another (*form* as *from*): no line read better, and lines typed right read worse. Proposing the 20,000 commonest words too (for *beautifull*): no line read better, and keystrokes slowed. Neither is kept, by the rule that a model shows its gain or goes.

| A slip in the word that decides the reading (tuned lines read right) | Before | Without meanings | With meanings |
| --- | --- | --- | --- |
| Two letters swapped | 77% | 95% | **95%** |
| A letter missing | 71% | 76% | **88%** |
| A letter doubled | 74% | 94% | **94%** |
| A wrong vowel | 69% | 75% | **89%** |

The first reader keeps 53–55% of these. Without the word meanings (the moment before they load), a missing letter or a wrong vowel in a short word stays unread: nothing can tell it from a word the reader doesn't know. Every labelled set reads as it did, and the laws hold it: a line typed right is never misread for a respelling of it.

#### Stage 2: every candidate reading

A **frame** is the shape of a kind of line, written as a small grammar over pieces, by structure rather than by particular words:

- *things*: noun phrases, alone or in a list, perhaps with counts
- *plan*: anything, with a day or a time
- *to-do*: an instruction (a verb first, or *need to*, *remind me*), perhaps with a due day
- *spending*: an amount (by its evidence) with what it was for; or a past verb with an amount
- *person to meet*: the app's meeting words, names, perhaps a day or time
- *note*: a sentence, or a feeling about something
- *act*: one of the app's act words, then one of your records, then its change
- *question*: a question word or question order, then what it asks about
- … one for each kind the bar knows.

Each frame is a **weighted finite-state automaton**. Running it along the lattice yields every path the frame accepts, each with a total cost. A reading is a path plus its frame. Every frame may read any word, at a cost, wherever it is: a frame's expectations (what usually comes first, what it needs) make a reading cheaper or dearer, not possible or impossible.

#### Stage 3: one ranking

Costs combine in the **tropical semiring**: along a path they add, and between paths the smaller wins. The best reading is the **shortest path** through the lattice under the frames. Because the lattice only goes forward, this is a single left-to-right pass (the Viterbi algorithm), the same problem Dijkstra's algorithm solves on general graphs.

Each reading's cost is a pair, compared tier first:

1. **Tier**, the hard precedence, written once: explicit prefix (`note:`) › a jump (*open Goa*) › new kind in its own words › act with one match › every other reading. A question is no tier: it is a frame like any kind (below).
2. **Soft cost**, the sum of its pieces' costs, settling everything within a tier.

- **The guess** is the cheapest reading.
- **The "or"** is the cheapest reading that *differs* from it. Whether it is offered is decided by **entropy** (see *How sure is the bar*): when the readings' probabilities are spread, not only when the top two are close. The k cheapest paths fall out of the same pass (k-best Viterbi), so the runner-up costs nothing extra.
- **Picks**: when the best readings differ only in *which record* they name, entropy over those records decides: concentrated on one, it is the guess; spread over several, the bar lists them to pick from rather than choosing.

**As probabilities.** If a reading's probability is taken as proportional to e^(−cost), the cheapest path is the most probable reading, and the margin test becomes "offer the runner-up when it's at least e^(−θ) as likely". The costs then mean something: they can be read, compared and fitted to data.

### The records index

Your words are matched to your records (things, spending, payments, plans, to-dos, people, habits) in four ways, each a little costlier than the one before, so a closer kind of match always wins (`records/records.ts`):

| Match | Finds | How |
| --- | --- | --- |
| **Exact** | `charger` → *Phone charger*, *Laptop charger* | normalised words: case, accents, plural endings |
| **Spelling** | `chargr`, `sunscrean` → *Phone charger*, *Sunscreen* | names within one slip (two from eight letters): Damerau–Levenshtein distance, letters missing, extra, wrong or swapped; found with a **BK-tree**, never by comparing against every name |
| **Sound** | `Mira` → *Meera*, `Laxmi` → *Lakshmi*, `Shubham` → *Subham* | each word reduced to a **phonetic key**: the ways Indian names are written in Latin letters made one (ksh/x, ee/i, oo/u, aa/a, w/v, ph/f, sh/s, an h after a consonant), doubled letters made single; and, for longer names, the consonants alone (*Mohammed*, *Muhammad*) |
| **Meaning** | `the cab` → *Taxi*, `the shades` → *Sunglasses*, `the boat` → *Ferry* | **word vectors** compared by cosine similarity, at least 0.6; only for a word that meets no name by its letters or its sound |

- **Scoring**: what each of your words needed (nothing for exact, then spelling, sound, meaning), plus how much of the name your words left out, rarer words weighing more (inverse document frequency, as in BM25). Every word you wrote must meet the name. That is the Record piece's cost, and how *phone charger* names one charger while *charger* names both.
- **One record or a list** is decided by entropy over the matches' probabilities (see *How sure is the bar*): concentrated, one guess with its before → after; spread, a short list (at most four, each at least a fifth as likely as the first).
- **In the lattice**: people's names become Name pieces, found by spelling and sound too; other records become Record pieces, which a thing to pack reads cheaply (*buy sunscreen* with sunscreen on your list is that thing, still to get). A line's **links** are the records and people it names besides its subject (*Meera loved the museum* links Meera and the Museum), carried on the reading; keeping them with the record waits on the app (see [LATER.md](LATER.md)).
- **Acts**: the reader finds the records an act names and passes their ids, likeliest first; the act service works out each one's before → after. A to-do's own verb in the past marks it done (*called the bank*, *insurance renewed*), whatever the verb. When nothing of yours matches, the line reads as it always did. The rules engine's path is unchanged.
- **The word vectors** (`language/meaning.ts`, `meaning.js`):
  - GloVe (public domain), as packaged in wink-embeddings-sg-100d (MIT); the 20,000 most frequent English words by corpus frequency, no list chosen by hand; reduced to 24 principal components and stored in 4 bits a number: 471 KB, built by `scripts/meaning.mjs`.
  - Loaded the first time the bar is used, beside `app.js`, so the app opens as fast as before and still works from a file; the reader reads without them until they arrive.
  - Three jobs: matching records by meaning; **words that judge** (by how much nearer a word is to a few judging examples than to a few naming ones: strongly, like *great* or *awful*, a note anywhere; mildly, like *nice* or *warm*, only where it judges what came before, *hotel nice*, not before a noun it describes, *warm jacket*); and a **spending group** for a word the starter lists don't know (*tram* → Transport, *noodles* → Food).
- Built once per journey when the bar opens, rebuilt when its records or the meanings change, and refreshed after every save and act.

### Performance: what it must be

**What a record is.** One thing kept in a journey: an item to pack, a plan, a to-do, an expense, a note, a person, a habit, a document. The reader matches a line against **the records of the journey in view**, not every journey ever kept, so the size that matters is the largest single journey, not years of travel.

**How many that is.** A two-week trip kept closely is about 150–250 records: 40–80 things to pack, 40–60 expenses (three or four a day), 20–30 plans, 10–20 to-dos, 10–20 notes, a few people and habits. A month away is about 300–500. A three-month journey kept every day, about 800–1,000. *1,000 records* is therefore the **heavy journey**. And the app must hold far more: *10,000 records* is about 30 months of heavy use (some 330 records a month), and the reader is held to a budget there too, as a capability the app must keep.

**What a millisecond means here.** The reader runs as you type: the hint under the bar is read again each time typing pauses (once a letter at a time until 4 October, see below). A screen draws a frame every 16.7 ms (60 Hz); a keystroke feels instant when its work fits in a frame with room for the drawing. The figures below are on one core of a 2.1 GHz server processor; an ordinary mid-range phone runs the same JavaScript about 4–6 times slower (the app's browser budgets slow the CPU 4× to stand in for one). So 2 ms here is about 8–12 ms on a phone: inside the frame.

**The budget**, with word meanings loaded, typing a line letter by letter (`qa/perf/reader.mjs`, run by `npm run qa:perf`):

| Measure | 1,000 records: budget | measured | 10,000 records: budget | measured | About, on a phone |
| --- | --- | --- | --- | --- | --- |
| A keystroke, median | ≤ 1 ms | 0.3 ms | ≤ 1.5 ms | 0.3 ms | 1–2 ms |
| A keystroke, 95th percentile | ≤ 2 ms | 1.1 ms | ≤ 5 ms | 2.1 ms | 4–13 ms |
| A keystroke, 99th percentile | ≤ 3 ms | 1.6 ms | ≤ 10 ms | 3.5 ms | 6–21 ms |
| Indexing the journey's records | ≤ 50 ms | 13–17 ms | ≤ 120 ms | 53–75 ms | when the records arrive, never on a keystroke |
| Loading the word meanings | | | | 35 ms | once, in the background, after the app has drawn |

Measured over 13,228 keystrokes (a third of the labelled lines, long dumps of things among them, the same every run), typed three times over, each percentile the median of the three passes: on a shared machine one busy pass would otherwise decide it (single passes swung the 99th percentile between 2.7 and 3.4 ms). Slack ×3 when `CI` is set. The worst single keystroke is about 8 ms at 1,000 records and 17–22 ms at 10,000, rare. Since phase 6: the calendar's reading of a moment is remembered (each keystroke reads "now" several times), and each frame asks a piece what it is once, not once per state, about a quarter off the median. What a run of words names among your records is remembered by its words (typing looks up the same words again at every keystroke; the index doesn't change), which took the 95th percentile at 10,000 records from 4.3 to 2.4 ms once long dumps were in the measure. Cutting runs of things into things is built once per set of your things, not per keystroke (built per keystroke, it took the median at 10,000 records from 0.5 to 2.5 ms; the test caught it). At 10,000 records a phone's 95th percentile is about one frame: acceptable, as decided, and watched by the test. If it ever grows past its budget, the options are noted in [LATER.md](LATER.md) (indexing in idle time, a web worker, and much later WebAssembly); none is wanted now.

**How it got there.** The edit distance behind spelling matches was rewritten to reuse three rows of numbers instead of building a table for every comparison (twice as fast overall); days and times are remembered by their words and the minute, since typing reads the same words again at every keystroke; the records index is built when the records arrive, not on the next keystroke. The rest is the index itself: only the names that share a word with the line are looked at, and meaning only when letters and sound find nothing.

**In the real app** (phase 7, `qa/perf/budgets.mjs`): a journey of about 1,000 records (things, spending, plans, to-dos), the word meanings loaded, twelve lines typed into the + bar a letter at a time with the CPU slowed 4× to stand in for an ordinary phone, each keystroke timed from its input event to its hint drawn (reading, the grouping of things, the hint). Budget: the median within a frame (≤ 10 ms), the 95th percentile within about a frame and a half (≤ 25 ms). Measured: **7.1 ms and 20 ms**. The first run measured 340 ms at the 95th percentile: the hint's preview of where things will go compared each new name, word by word, with all 1,350 examples, working out every example's stem and sound each time; and the journey's read model (which an act's records come from) sorted names with a collator built anew for every comparison. Now each word is compared with each distinct example word once, the top two kept without sorting, no meaning looked up for a word still being typed, and one collator serves every comparison. The grouping decisions are unchanged, checked thing by thing.

**Where a keystroke's time goes, profiled in the real app** (after the programme, with the CPU slowed 4×). Before: reading the line 38%, redrawing the hint 34%, the preview of where things go 16%. Three costs had nothing to do with reading:
- the hint has nothing that animates, yet each redraw asked for the window's height, and then for the chips' places to keep the guess in view, and each question made the browser lay the page out first. Now the animation step returns at once when nothing in the hint can move, and the chips are looked at only when the guess changes, in the next frame, when the page is laid out anyway;
- the preview grouped every new name at every keystroke, a word still being typed among them ("toothb"), each against every example: a new name is now grouped when typing pauses (120 ms), and the line shows where things last went until then;
- the setting for reduced motion is asked once, not at every redraw.

Typing the same twelve lines took 21% less time in all; side by side on one machine, the median keystroke went from 15.8–18.9 ms to 8.3–11.5 ms. The reader itself: a line's last word that is the start of a known word ("remin") is no slip, since it can't be told from a word still being typed (no line reads otherwise; the speller's share of a keystroke, about a fifth, a little less). Keeping fewer respelled readings (three, not five) measured no faster and was not taken. Two overlaps were measured and kept: the verbs' own slip reader (a cheaper reading of a verb's slip; without it, a point of the deciding-word slips is lost) and the days' (the kinds chosen by hand and the first reader read days through it).

**The hint after a pause** (4 October, with the hero's arrival; HERO.md round 21). A guess that changes at every letter mostly flickers through half-typed words, so the hint now reads on once typing pauses for the app's beat (120 ms, the beat the hero arrives in), and every three beats in a long run of typing; a new name's group follows straight after, in its own task. A keystroke shows its letter in about 1 ms on the slowed CPU; the reading and the hint happen once per pause and take what a keystroke used to. Enter, a chip and a tap always read the line as it is now. The real-app budget times the two apart: a keystroke (95th percentile ≤ 2 ms) and its hint after a pause (the budgets above).

### Laws the tests will state

Each is a test (`qa/reader.test.mjs`, *the laws* and the stages before them), over generated lines as well as the labelled ones:

- **Totality**: every line has a reading, or none only when it holds no letter or digit. *(Phase 7 found a kind's name alone, "note:", read as nothing; it is now read like any other line.)*
- **Determinism**: the same line and context always give the same reading, whatever was read before it, so nothing remembered between keystrokes can change an answer.
- **Reachability**: every kind can be chosen for any line (the chips).
- **Locality**: a scanner or frame can only change lines in which it finds something. This holds by construction (a piece exists only where its scanner found something; a frame reads a line only through its pieces, and only where its needs are met), and the passes are checked exact against brute force.
- **Records matter only where named**: adding records changes a line only if a Record or Name piece appears in it.
- **Made-up words**: replacing a world word with a made-up one (*sunscreen* → *blicket*, *taxi* → *zorp*) never changes the kind confidently. At most the reading becomes less sure and offers an "or".
- **The meanings earn their place**: with them, the labelled lines, the blind lines, the records named, the spending groups and the words glued or written apart read at least as well, and better where they are meant to help.
- **Tolerance**, checked by rewriting lines:
  - case, extra spaces and punctuation change nothing: `Dinner at 8.` reads as `dinner at 8`;
  - dropping or adding little words changes nothing: `buy the sunscreen` reads as `buy sunscreen`;
  - fillers and politeness change nothing: `um please call mom` reads as `call mom`;
  - numbers as words read as digits: `dinner at eight` reads as `dinner at 8`;
  - a dictated line reads as the typed one: no punctuation, *p.m.* with dots, names in lower case.
- **Invariances**: `friday 8pm` reads as `8pm friday`; `₹450`, `450 rs` and `rs 450` are the same amount.
- **Generated lines**: frames are grammars, so tests *generate* lines from them and check each is read back as that kind with those values: plans with their day and time in any of three orders, money in six ways of writing the currency, to-dos with their day first or last, people met at a place, habits with their cadence, counted things. 774 of the first 781 made read back exactly; the other 7 were acts, rightly, which fall back to the to-do.

### Proving it's better

- **The labelled lines** (`qa/reference/`), each with the kinds it may rightly be read as (best first; more than one means genuinely ambiguous), decided by reasoning, not copied from either engine:

  | Set | Lines | What it is |
  | --- | --- | --- |
  | `reference` | 301 | the phrases in `phrases.json`, every label reviewed by reasoning |
  | `madeUp` | 40 | lines whose world words are made up |
  | `loose` | 44 | loose and dictated lines: fragments, fillers, numbers as words |
  | `yours` | 61 | lines written by the person this app is for, with what each refers to (`links`) and what the app can't yet do with it (`gaps`) |
  | `scenarios` | 289 | lines from trips (Goa by train, Lisbon, a work trip, Kerala with family, a trek), before, during and after, in five styles: terse, sentence, dictated, Indian English, typos |
  | `coverage` | 85 | forms the audit found thin: journeys, documents, questions, long lines, two clauses, emoji, negatives, relative and numeric dates, foreign currencies, many names |
  | `dev` | 96 | half of the persona lines (below): written blind, then read and learned from |
  | `records` | 40 | lines that act on or name a fixed set of records (`records.json`), with the records they mean, for phase 5 |
  | `heldOut` | 237 | written blind by two separate agents that never saw the reader: seven trip scenarios (`heldout.json`, 141) and the other half of nine personas' lines (`heldout-personas.json`, 96: a retired teacher on pilgrimage, a backpacker in Thailand, a sales manager dictating in Dubai, a mother of two, a British couple, a Tamil engineer trekking, a US road-trip photographer, a first-time visitor from Japan, a group-trip organiser); **measured, never tuned on** |
  | `fresh` | 152 | written blind at the programme's close by a different model (Sonnet), who saw neither the reader nor any test line: eleven travellers, a sixth of the lines with typing slips; measured once, never read line by line |

  Lines that say what their details must be (`expect`: amount, day, time, last day, names) measure **details right** as well as kinds.

- **Generated variants**: every tuned line rewritten in ways that keep its meaning (and so its label): capitals, a full stop, fillers, numbers in words, dictation, a made-up word, **terse** (no articles or "I"), **sparse** (no articles, pronouns or "is"), one slip, two slips. The measure is how many of the lines read right stay right.
- **The report**: `npm run qa:reader` prints every measure by set, by kind, by style and by rewriting, for both engines, and `--wrong` lists the misreadings (never the held-out set's).
- **Measures**:
  - exact readings right;
  - kinds right;
  - the right reading among the guess and the "or";
  - an "or" offered when a line is genuinely ambiguous, and *not* offered when it isn't;
  - time per keystroke.
- **What the tests hold**: on every set the lattice engine is never worse than the rules engine (kinds right; right among the guess and the "or"; "or"s missed), clearly better on made-up words and loose lines; "or"s on clear lines stay under 5% of the tuned sets; and every rewriting keeps at least 85% of the lines read right, with at least as many variants read right as the rules engine.
- **Shadow comparison**: both engines read every phrase, and every disagreement is listed for review. It is a report, not a target: a disagreement is fine when the lattice is the one that's right.
- **The decision**: the lattice engine becomes the default only if it is **decisively** better: never worse on any measure, clearly better on the ones that matter, and better to use, judged by living with both through the Settings switch, not by the numbers alone. Otherwise the rules engine stays, and the lattice stays an experiment.

### How good the test set is: the audit

Audited before phase 5, so that what follows is measured against something trustworthy.

- **Size and spread.** 1,193 lines (1,148 distinct). By best kind: spending 16%, plans 16%, things 14%, to-dos 13%, notes 9%, acts 9%, questions 7%, people 6%, rhythm 6%, journeys 2%, documents 2%. Lengths from one word (39) to eleven or more (87); 1,500 distinct words; 365 distinct capitalised names and places; styles terse, sentence, dictated, Indian English, typos, British, non-native.
- **Label reliability.** A second agent labelled every line without seeing the first labels. Agreement on the best kind is 89%, Cohen's kappa 0.87 ("almost perfect" on the usual scale). The 42 lines where the two were incompatible were settled by reasoning, mostly by accepting both readings (a bare "friday" may be a plan or a question).
- **The honest number, and how sure it is.** On the blind lines the lattice engine reads **69%** of kinds right (95% interval 63–75%), the rules engine 56% (50–62%). On the same lines the difference is significant (an exact McNemar test). The tuned sets read 89–100%: the gap is how much the reader still leans on lines it was shaped by.
- **What the audit changed.**
  - It found the tuned lines too close to one writer's voice: a fresh blind writer with nine personas scored the lattice at 57%. Half those lines became a development set; learning from them by general rules lifted the blind test from 66% to 69% without its lines ever being read.
  - It added `coverage` for the forms that were thin, details to measure, and consistent labels for duplicates.
- **Its limits.**
  - Apart from the 61 lines of your own, every line is written by a model, so it is a stand-in for real use: both blind writers agree with each other more than people would (kappa 0.99 on the first held-out set). Real lines, kept when you correct the bar with learning switched on, are the data that would make the set truly representative.
  - Some forms are still few: two clauses in one line (9), numeric dates (5), emoji (6).
  - Lines that act on records are 40; phase 5 grows them.
  - Details are labelled on 63 lines.

### Where it lives

`src/application/`, in layers, each building only on those before it (a structural test keeps them so):

- `language/`, what is true of English whatever the line:
  - `vocabulary.ts`: the only lists, all closed classes: grammar words, the app's own words, and the days, months, parts of a day, number words, units of time and currencies;
  - `forms.ts`: word forms (endings, irregular pasts, verbs of errands and of going); `words.ts`: stems, slips (Damerau–Levenshtein, a BK-tree, each slip named by its kind) and sound keys; `spelling.ts`: the speller, the app's words and the grammar a word that is no word may have been;
  - `spacing.ts`: where the spaces go (letters and digits, glued words, broken words); `meaning.ts`: the word meanings, read from `meaning.js` (built by `scripts/meaning.mjs`, loaded by `presentation/meaning-loader.ts`);
  - `time.ts` and `money.ts`: days, times, spans and amounts as written; `text.ts`: tidying.
- `things/`: `starter-groups.ts` and `knowledge.ts` (the starter catalogues), `lines.ts` (a written list, "Toiletries: paste, razor?"), `runs.ts` (where one thing ends and the next begins in a run of things), `grouping.ts` (the group a thing joins when none is named; `ThingGrouping`, made once as the app starts and handed in).
- `records/records.ts`: the records index.
- `lattice/`, the model: `tokens.ts`; `respell.ts` (the line as typed and as it may have been meant, each reading at the cost of its slips); `lists.ts` (whether a line lists things, and the clause that introduces its list); `scan.ts` (the scanners); `frames.ts`; `costs.ts` (the one table of features and weights) and `learned.ts` (what `qa/learn.mjs` fitted); `rank.ts` (Viterbi, the forward pass, entropy); `learn.ts` (fitting the frames' weights, temperature scaling, calibration).
- `reading/`, a line read: `intent.ts` (the kinds); `kinds.ts` (each kind built from its words, and a kind chosen by hand); `explicit.ts` (what a line says in the app's own words: a kind named first, a new kind, a reminder, a new kind to offer); `ask.ts` and `act.ts` (questions and jumps; acts, and the records an act names, one or a list); `details.ts` (a kind's details from the pieces of its best reading); `engine.ts` (the lattice reader); `reading.ts` (`LineReading` and `settle`, for the preview and Enter alike); `engines.ts` (the registry).
- `rules/rules.ts`: the first reader, isolated (phase 9): the registry of engines names it, and the tests reach it through their own exports; nothing else does, so removing it would be removing the folder. Its question patterns live there too.
- One cache for everything read again at each keystroke: `memo` in `foundation.ts`, bounded.
- `reading/corrections.ts`: your corrected lines by shape (`lineShape`, `rememberCorrections`); kept by `services/corrections.ts` in their own store.
- *Reading the + bar* in Settings: Lattice (the default), or the First reader. *Learning from your corrections* in Settings, off unless chosen.
- `explain` in `engine.ts`: why a line reads as it does (what decided it; where the model did, each kind's best reading and chance), for tests and the report.

## Part 4: The plan

### Phases

0. **Done**: today's reader preserved; undo restores records with their own identity.
1. **Done: one reading function**: `LineReading` and `settle` in `src/application/reader/`, the rules engine behind them, the decision moved out of the screen, and the Settings switch. Behaviour unchanged: the rules engine reads every reference phrase exactly as recorded.
2. **Done: pieces and lattice**: tokens; scanners for days and times, spans, amounts, counts, cues, names and words; the cost table, hand-set; cue words and their roles. Competing readings are all kept; every lattice is whole, within the line and deterministic, over every reference phrase and generated text. About 0.2 ms a line. *Amended:* the scanners still borrow the rules engine's world lists (belongings, spending words, documents, the *sun cream* exception); phase 4 replaces them.
3. **Done: frames, ranking and entropy**: eleven frames over seven kinds, each a small automaton with a lead and up to two needs; Viterbi, the forward pass, probabilities, entropy; the hard tiers, then the model; the "or" and "not sure" by entropy. The lattice engine can be chosen in Settings. It reads the same kind as the rules engine on 296 of the 301 reference phrases, with the other five reviewed. It offers an "or" on 20 lines (the rules engine on 13) and says it isn't sure on 4. About 0.5 ms a line. *Amended:*
   - that agreement measures likeness to the rules engine, not correctness;
   - on made-up words and loose lines both engines fail often (see *Built so far*);
   - words before a frame's lead now cost more instead of being forbidden, so *please call mom* is a to-do;
   - a trailing full stop no longer breaks a number (*Dinner at 8.* was a thing).

   With both, it reads the same kind as the rules engine on 294; the two new differences (*done: call the bank* keeps a to-do if nothing matches; *to pay* is money to pay) are right, and reviewed.
4. **Done: grammar, not word lists**:
   1. **Closed-class vocabulary only**: grammar words and the app's own words (`vocabulary.ts`). The world lists left the scanners and frames: belongings, spending words, documents, the "dinner with" phrases and the *sun cream* exception.
   2. **Word forms and a part-of-speech guess** (`forms.ts`): endings, the irregular pasts, and common verbs in two classes (errands and going).
   3. **The evidence numbers carry**: form, size, position, unit, and numbers said as words.
   4. **Line shapes**: a sentence (a subject and a verb; a diary line opened by a past verb), a question, a list.
   5. **Frames rewritten over structure**, with tolerance as costs: fillers cost the same everywhere, words without content come before a lead free, a short weekday that is also a word costs more where no day can stand.
   6. **The lattice fills in its own details** (`details.ts`) from the pieces of the winning reading.

   Measured on the labelled lines (`qa/reference/labelled.json`):

   | Set | Rules: kinds right | Lattice: kinds right | Lattice: "or" missed / noise |
   | --- | --- | --- | --- |
   | Reference phrases (301) | 296 | **301** | 6 of 19 ambiguous / 1 of 282 clear |
   | Made-up words (40) | 30 | **40** | 2 of 7 / 0 of 33 |
   | Loose and dictated lines (44) | 25 | **44** | 1 of 5 / 0 of 39 |

   It reads the same kind as the rules engine on 283 of the 301 phrases, and the whole reading on 276. It offered an "or" on 18 phrases and said it wasn't sure on 11 (before the test sets below retuned the decision). About 0.55 ms a line (the rules engine: 0.1 ms). The made-up-word and tolerance laws are tests, as is "never worse than the rules engine on any set, and better by a margin on made-up words and loose lines". Decisions are in *Built so far*.

5. **Done: the records index**: exact, spelling, sound and meaning (`records.ts`); Name and Record pieces in the lattice; entropy for one record or a list (`acts.ts`); acts resolved by the reader, and a to-do's verb in the past marking it done; links; word meanings (`meaning.ts`, `meaning.js`) for matching, for words that judge and for spending groups.

   | Measure | Rules | Lattice | Lattice with meanings |
   | --- | --- | --- | --- |
   | Records named right (`records`, 40 lines) | 16 | 37 | **40** |
   | Kinds right, blind held-out (237) | 133 | 164 | **167** |
   | Kinds right, your lines (61) | 33 | 54 | 56 |
   | Kinds right, scenarios (289) | 220 | 272 | 276 |

   Time: see *Performance: what it must be*.

   **Done, after phase 5: spaces and marks** (see *Where the spaces go*), and the hour read from the whole line (*dinner at 8 tomorrow* is 20:00). Of the tuned lines each engine reads right, how many still read right with a space left out, a space typed inside a word, a stray full stop, or the commas gone:

   | Rewriting | Rules | Lattice |
   | --- | --- | --- |
   | A space left out (782 lines) | 60% | **93%** |
   | A space inside a word (461) | 76% | **95%** |
   | A stray full stop (879) | 86% | **92%** |
   | No commas (93) | 79% | **92%** |

   Kinds right on every tuned set are unchanged; on the blind held-out set one line fewer (163 of 237 without meanings, 166 with), within noise, and not tuned on.
6. **Done: learning and calibration** (`learn.ts`, `qa/learn.mjs`, `learned.ts`). The frames' weights fitted to the 964 tuned and records lines, each read before and after the word meanings load, the strength of the pull toward the hand-set table chosen by 5-fold cross-validation on the log loss; then temperature scaling on the out-of-fold probabilities. 48 weights moved.

   | Measure | Hand-set | Learned |
   | --- | --- | --- |
   | Kinds right, out of fold (1,928 readings) | 1,809 | 1,817 |
   | Surprise, out of fold (nats a line; lower is better) | 0.251 | **0.184** |
   | Calibration error, out of fold | 4.2% | **2.9%** |
   | **Kinds right, blind held-out (237), without meanings** | 163 | **179** |
   | Kinds right, blind held-out, with meanings | 166 | **184** |
   | Right among guess and "or", blind held-out | 177 | **188** |

   On the held-out lines, the learned table reads 24 right that the hand-set one read wrong, and 4 wrong that it read right: an exact McNemar test gives p ≈ 0.0002, so the gain is not chance. The hardest lines (highest entropy) are listed by `npm run qa:reader`.
   **Done, after phase 6: grouping things, and runs of things** (`things/grouping.ts`, `things/starter-groups.ts`, `things/runs.ts`; measured in `qa/grouping.test.mjs`). The app works out where a thing goes, so nobody has to; every guess can be changed, and your own grouping works as it always did.
   - **The + bar is one line.** A line is a line: lists in blocks, with a heading per line, are what the *Write* page is for. A list pasted with line breaks becomes one line (each break a comma); a long paragraph is read as what it says, most often a note.
   - **Seventeen starter groups**, for a few days away or months, a family, a trek, work, a wedding or a pilgrimage: Clothing, Footwear, Toiletries, Medicines, Electronics, Documents & money, Books & stationery, Food & snacks, Bedding & linen, Kitchen, Accessories, Bags & organisers, Outdoors & sport, Laundry & cleaning, Baby & kids, Gifts, Miscellaneous. A journey shows only the groups it has things in.
   - **Each group is given by its things**, about 25 to 70 examples each (Indian and long-stay things among them), written from what people pack and never from the test lines. They are examples to be near, not words to look up: the middle path between knowing the world and reasoning about it.
   - **Your groups first.** A heading you write always wins; a thing you keep keeps its group; your things are examples under your names, and a group of yours stands for the starter group most of its things would have been in (your "Bathroom" takes Toiletries' examples). Moving a thing is a correction that teaches at once: it becomes an example.
   - **How near a thing is to a group**: by its words, as wholes both ways (an F-measure, so *laundry bag* is not *sleeping bag*): the same word 1, its plural 0.98, a slip or the same sound (the names' phonetic key) 0.95, a word cut short 0.9, a space inside a word no space (*tooth paste*). Meaning only when spelling places it nowhere, and then only when very near, and never as *sure*. A thing nothing places takes the group its neighbours agree on (two each side, nearer counting more; or the whole line). Sure, it is filed; unsure, it is filed with a faint *?*; near nothing, it waits in Miscellaneous.
   - **Measured on 520 things written blind by another agent** (who saw neither the examples nor the labels; all held out), against the keyword table the app filed by before. The thresholds were chosen on our own 298-thing set; the blind set was scored a handful of times after principled changes, never read thing by thing:

   | Measure | Keyword table (before) | Grouping |
   | --- | --- | --- |
   | Filed right (520 blind) | 141 (27%) | **390 (75%)** |
   | Filed wrong with confidence | 14 | **8** |
   | Filed wrong, but asked with a "?" | – | 22 |
   | Left unsorted | 365 | 100 |

   - **Meanings, measured and not added**: sub-word meanings (letter n-grams regressed onto the word vectors, the useful idea from large models' tokenizers) give unseen words a meaning 0.42 near their true one, too blunt to place a thing: no gain at the chosen threshold, so not kept (about 200 KB). Richer word vectors: 50 dimensions placed 2 more blind things for 347 KB more, 100 dimensions 5 more for 1 MB more: not kept. The 24-dimension table stays.
   - **Runs of things without commas** ("toothbrush toothpaste phone charger 3 shirts socks belt crocin almonds") are cut into things by the cheapest path (`things/runs.ts`): a known thing (yours, your journey's, a starter group's) costs least, so *phone charger* stays whole; a describing word joins a known thing (*steel tiffin*) unless it is a thing itself (*laptop mouse* is two); two unknown words lean to one thing; a count begins a thing (*3 shirts*, *two pairs of jeans*); *and*, *a*, *my* stand between. A comma part is kept as written unless it is itself a run. The costs were chosen on our dumps; on 40 blind dumps the cut alone finds 79% of the things.
   - **A run of names is a list by its grammar**: no verb, subject, day or verdict; counts and verbs used as nouns (*luggage lock*) allowed; no length limit. Dictation's opening belongs to the list: *I need to pack …*, *for the trip I will carry …*, *we need …*, *things to pack …*, *packing list …* (the app's own words for packing). Through the whole + bar, the blind dumps give 307 of 471 things (65%; with commas 89%, dictated 72%, without commas 43%): those written without commas are the weakest, since an unfamiliar name of two words can't be told from two things, and are where corrections will help most.
   - **What lifted it** (from 61%), found on dumps made up from our own things, never the blind ones: a packing word inside a list is part of a name (*carry bag*), a thing's name the starter groups know is never split as a glued word (*backpack* is no *back pack*), a list may begin with a word that is also a verb when it begins a known thing (*travel pillow*), and *the* is no misspelt *tue*. A first retraining with the dumps counted like any line read more dumps as things but flipped three of your lines; all three were near coin tosses (52/48, 55/45, 49/47) still offered as the "or", and the one with a cause, *Spend 4000 on travel, especially taxis*, was the comma making it look like a list: a part led by the app's money words, or holding a sum, is now no list of things. Then the table was retrained on a mix weighted as people really write (your lines twice, runs of things a quarter, every other line once) and kept only past these checks against the shipped table: better out of fold; the blind set not significantly worse; no set's "right among guess and or" lower; a line turned wrong only where it was near a coin toss and still offered. It passed (synthetic dumps through the bar 877 → 901 of 1,120; your lines unchanged; two close lines lost, one won).
   - **Times said in words, and the half of the day.** *Dinner at eight thirty tonight* keeps its thirty (the words were adding up to 38, and *tonight*'s default eight o'clock won over a clock time said beside it). Waking, an alarm, sunrise and dawn are the morning's, as breakfast is; sunset and dusk the evening's (*wake up at 6* is 6 am). At five, six or seven with nothing in the line to say which half, the other is offered as the "or" (*flight at 6*: 6 pm, or 6 am), as another day is for *next friday*.
   - **The interface**: the + bar's hint shows where things will go (*into Toiletries, Food & snacks?*); a thing filed unsurely shows a faint *?* in the spread; *Check N guesses* lists them with their groups, to change any and keep the rest; *Sort N unsorted* proposes groups for the things the app left in Miscellaneous (never one you put there), by what you have grouped since, each one untickable, with Undo. Settings, *Grouping things*, switches it all off.
   **Done, before phase 7: the lattice reads the + bar, and the reader consolidated.**
   - **The lattice is the default** everywhere a line is read: the + bar, the inbox's first guess, lines typed into forms, money said in the money sheet. It no longer calls the first reader for anything: what a line says in the app's own words, reminders and new kinds to offer are read by `reading/explicit.ts`, shared with the first reader, which can still be chosen in Settings and is removed in phase 9.
   - **Kept functionality, checked line by line.** Every form the first reader knew reads the same through the lattice (prefixes, documents, journeys, habits kept, visits, the budget, reminders, a stay over days offering a journey). Three gaps found on the way were closed in the shared readers, for both engines: a stay and its first day (*for 3 nights from friday*) is one span; a particle finishes its verb (*check out at noon* keeps its noon, *pick up the kids at 5*); the records index finds a word cut short (*packed charg*), as the act service did. On the labelled sets the lattice reads 14 lines worse than the first reader and far more better (blind held-out 180 against 133); the 14 are model errors left to the learning phases, not missing features (*home made pickle* and *sunscreen spf 50* read as a note and money; *Electronics - laptop + charger, …* as a note).
   - **The target shape**: one folder per layer (above, *Where it lives*); the word lists in one place; `capture.ts` (1,118 lines) split by what each part knows; `scan.ts` (614 lines) into tokens, lists and the scanners; one bounded cache instead of eight; the grouping choice handed in, not a module-level setting; copies of the day helpers and of the learning script's search and calibration removed; values used only in their module no longer exported. Readings unchanged throughout, checked by the reader report, byte for byte, at every step.
7. **Done: laws, measures and budgets.**
   - **The laws as tests** (above, *Laws the tests will state*): totality, determinism across what is remembered, reachability, records only where named, made-up words, tolerance, invariances, and lines generated from the frames' grammars. They found one fault: a kind's name alone ("note:") read as nothing.
   - **A keystroke in the real app**, on a journey of 1,000 records with the CPU slowed 4× (above, *Performance*): 7.1 ms at the median, 20 ms at the 95th percentile. Its first run found a third of a second spent on some keystrokes, in the hint's grouping and the journey's sorting, now removed.
   - **The word meanings, measured** with and without, and against smaller tables:

   | Measure | Without | 20,000 words (shipped) | 10,000 words | 5,000 words |
   | --- | --- | --- | --- | --- |
   | Kinds right, every set (1,263 lines) | 1,157 | **1,162** | 1,163 | 1,162 |
   | Kinds right, blind lines (237) | 180 | **183** | 183 | 182 |
   | Records named (40) | 37 | **40** | 38 | 38 |
   | Blind things filed right (520) | 379 | **390** | 386 | 384 |
   | Spending lines given their group (144) | 100 | **113** | 108 | 108 |
   | Words glued together, read right (843) | 749 | **757** | 755 | 753 |
   | Words written apart, read right (527) | 484 | **489** | 488 | 484 |

     The 20,000-word table is kept: a smaller one saves about 150 KB compressed and loses records, groups and spending. The meanings once made one thing worse, a word with a stray space inside (*pass port*, *with draw*): knowing both halves as words, the reader kept them apart. Two written words now join when the whole is likelier than the two, by the same unigram costs that part glued words, except the language's own words side by side (*go to*, *to do*), the app's phrases, and a word of one letter (*a way* had been read as *away*).
8. **Done: learning from your corrections.** *Learn from my corrections* in Settings (off unless chosen), with what it has learned in plain words, the lines it remembers, and *Forget what it learned* with Undo; the corrections in their own store, on the device and in backups.
   - **What was measured.** Someone correcting the bar was simulated over 500 labelled lines in a fixed order: as labelled, and as four kinds of people who mean one kind over another where a line could be either (a doer: to-dos over plans; a planner: plans over to-dos, money over things; a list-keeper: things first). Every wrong guess is corrected, and the bar learns from each correction before the next line.

   | What was learned from the corrections | Corrections needed (labels / doer / planner / list-keeper) |
   | --- | --- |
   | Nothing (the shipped table) | 65 / 69 / 74 / 79 |
   | The frames' weights, a Gaussian prior on the shipped table (strengths 3 to 100, cap 0.5) | 66–75 / 78–80 / 73–78 / 82–86 |
   | The same, deciding only where the shipped table is near a coin toss | 63–65 / 71–74 / 69–74 / 80–82 |
   | A close call leaning to the kind chosen more often (two or more net corrections) | 63 / 73 / 74 / 81 |
   | The same, counted only from "or"s taken | 65 / 69 / 74 / 79 |

     Nothing generalised: a preference matters only on lines that are genuinely either kind, and the model can't tell those from clear lines it is merely unsure of, so shifting toward the preference costs clear lines. None of these is kept. **What does earn is the lines themselves**: 78 lines corrected once, then written again with other numbers and days, read wrong 83 times without the memory and 5 times with it, and no line of another shape changes (both now tests). Real corrections, kept with what the bar guessed, are the data on which a way to generalise can be measured later.
9. **Done: closing the programme, and the first reader isolated.**
   - **An audit of the objectives** above, each against its measure: all met, with two gaps found and closed here (questions were still patterns outside the model; a few word lists lived outside `vocabulary.ts`), and one left to [LATER.md](LATER.md) (acts are still read by their verbs, to be brought into the model with *history as evidence*).
   - **Questions, read by the model.** A question frame: a question is one by its shape (a question word, a helper first, a question mark), asked late at a cost (*spent how much on food so far*), and a clause with a question word in it is none (*…even when it started raining*). What it asks is decided by the app's words in it (`askedIn`): money still to pay, to-dos, who is expected, what was spent, what's left, what's next, or a day with nothing else asked of it. A question about what the app doesn't keep (*what time is checkout*) is kept, a note most often, as before. Jumps (*open Goa*) stay the app's own words, before the model.
   - **Numbers read by what they are.** A phone number or an email beside a name is that person's, kept with them (*Ravi's number 9876543210*, *Lara hotel staff +91 98200 45123*: the detail becomes their note); with a meeting, kept as well. A long number in groups of four (*4521 7788 9031*) is a document's reference. Names keep their possessive (*Ravi's*).
   - **Exclamations are notes.** *What a view*, *such a day*, an exclamation mark or a feeling emoji cost every kind but a note (`exclaimed`).
   - **Every reading can say why** (`explain`), the word lists are in one place (fillers, contractions, the kinds' names, the note and reminder markers, the document words, what a question can ask), the act types live with the reading, and the + bar is its own module (`presentation/capture-bar.ts`).
   - **The cost table refitted** with the question frame in it read one reference line worse and offered one needless "or" more: not kept. The shipped table stays, the new weights set by hand.

   | Measure | Before | After |
   | --- | --- | --- |
   | Kinds right, blind held-out (237), without meanings | 180 | **184** |
   | The same, with meanings | 183 | **187** |
   | Questions right (83, every set) | 78% | **89%** |
   | Documents right (22) | 91% | **95%** |
   | Notes right (109) | 83% | **85%** |
   | Kinds right: scenarios / coverage / dev / records | 275 / 81 / 77 / 38 | **277 / 84 / 80 / 39** |
   | "Or" offered on clear blind lines | 20 of 195 | **19** |

   No set reads worse. The journeys' 79% is the blind lines alone (every tuned journey line reads right), so it is left unexamined, as the blind lines must be.
   - **Spelling, after the programme's close** (see *Spelling*): slips in the words that say what to do are read, by the rule that what was typed is presumed meant; a slip in the deciding word now keeps 87–95% of lines right (from 69–77%), and no line typed right reads worse.
   - **A fresh blind check** before merging: 152 lines written by a different model that never saw the reader or the test lines (`fresh`), measured once. The lattice reads **82%** of kinds right with the word meanings (80% without; right among the guess and the "or", 86%), the first reader 54%: at or above the first blind sets' 78%, so the reader has not been shaped to the lines it was measured on. What it shows to improve: lines with slips in world words (69%), people (3 of 7) and journeys (2 of 4), few lines each; and the "or" on genuinely ambiguous lines, offered on 1 of 12.
   - **What the fresh check showed, worked on with new development lines** (`focus`, 130 lines by the same different model, on people, journeys, lines of two meanings and messy typing; read and learned from, so the fresh set stays unread):
     - **Journeys** (11 → 14 of 25): a journey frame in the model. The word for a trip ("trip", "journey", "holiday") with its days or dates is a new journey however it is said (*Lisbon trip 14-20 may*, *business trip to Singapore 9-11 nov*), named from the words around it; on one day only it costs more (`journey.day`), so *day trip to Sintra friday* stays a plan with the journey offered.
     - **People** (29 → 33 of 40): a phone number in any grouping (*022 2456 7788*, *+34 612 345 678*: eight to thirteen digits in groups of three or more, so a date in numbers is none); a name in lower case first, with a number or an email after it.
     - **Messy typing** (23 → 26 of 30): *wat* is read as *what* where the line shows it; the app's page names (*settings*, *journal*) are in the vocabulary, so *opne setings* is a jump. With two or three slips in a line, 90% of tuned lines stay right; most of the rest are slips that make another word (*moe*, *pad*), which a word typed as a word leaves alone.
     - **The "or" on lines of two meanings**: the model learned such lines as right when either kind was likely, so nothing taught it to stay split. Learning them as split instead (two thirds and one third) was built and tried, then decided fairly: both ways of learning trained alike on the same lines, and scored, with the shipped table, on the 369 lines none had seen (the blind lines and the development lines). Split learning read 6 lines fewer right than the shipped table and none more (exact McNemar p = 0.03), and offered the "or" on two-meaning lines no more often (9 of 107, against 11). Removed. The standard way, trained afresh, tied the shipped table (one line each way, p = 1.0): the shipped table's lead on the tuned lines is not an artefact of having learned from them. The "or" on unseen lines of two meanings (11 of 107) waits for real corrections: taking the "or" or a chip is the evidence the labels can't give.
     - **Titles before a name** (*Dr Mehta*, *Mr. Kapoor*, *Smt Lakshmi*) are part of it (`name.titled`).
     - The fresh set's totals were printed once, by mistake, in a comparison of tables; nothing was chosen by them, and the everyday report now leaves the set out (`--fresh` to measure it).
   - **The first reader, isolated, not removed.** It stays choosable in Settings (*First reader*), and the tests still hold the lattice to it. It is out of the application's exports; the builders only it used (money to pay said with *pay*, its list separators, its question patterns) moved into `rules/`; a structural test keeps everything else from naming it.

### Built so far: decisions and their reasons

- **Kinds are scored by their best reading, not the forward total.** The same reading can be built from pieces in several equivalent ways (a word as itself, or as a cue over the same word; "friday 8pm" as one piece or two). Summing every path counts such a reading several times, so kinds with more equivalent spellings looked likelier than they were (this made "buy tickets" a thing). Each kind's probability is therefore e^(−best cost / T) over the sum; the forward total is kept, and tested exact, to show the difference.
- **For now the model decides the kind and the rules engine's builders fill in the details.** Once the kind is chosen, its title, day and category come from the builders the rules engine uses to read a line as a given kind. That kept the phase 3 comparison about what the model decides, but it also carries the rules engine's word lists along. Phase 4 moves the details onto the lattice's own pieces.
- **The app's words are strong.** Reading past one of the app's own words ("met", "hope to", "buy") as a plain word costs more (`cue.ignored`), because people mean them. *Amended:* this holds for grammar and the app's words only. World words in the cue table (documents, meals, belongings, spending words) are hints, and phase 4 takes them out of what decides the kind.
- **Sentences are notes.** Little words ("the", "at", "from") cost a thing to pack a little more (`thing.function`), and numbers cost a note a little more (`note.number`): things are named, sentences are noted. This is structural and stays; phase 4 makes it fuller (a subject and a verb make a sentence).
- **The temperature is set by hand for now** (0.7 in phase 3, 0.6 since the test sets: see below), so the "or" appears about as often as genuine coin tosses; phase 6 fits it to data.
- **Expectations are costs, not walls** *(amended after phase 3)*. A frame's lead (the to-do's verb, the meeting's *meet*) used to have to come first, after any days or times. So *please call mom* and *I need to call mom* could never be to-dos. Words before the lead are now allowed at a cost (`lead.late`).
- **What the made-up-word probe found** *(after phase 3)*: both engines misread *zorp 450*, *buy blicket*, *rented a scooter 500*, *bought a hat for 400*, *we loved the fort* and loose lines such as *what time is checkout*. Phase 4 reads them all by structure.

**Phase 4:**

- **Only grammar and the app's words are listed.** A word for a thing in the world no longer decides a kind anywhere in the lattice. Its only remaining use is a soft hint for a detail: the spending group, from the starter list, until word meanings (phase 5) and your records take over.
- **Verbs are part-of-speech knowledge, in two classes.** A list of common English verbs in their base form is language, not the world, as a dictionary marks it. Verbs are split, as linguists class them, into errands (*call, book, renew*: a to-do) and going or doing (*drive, hike, see*: with a day, likelier a plan, so the plan is the guess and the to-do the "or"). A verb on neither list is still read by its ending and its place.
- **"buy X" is a to-do, with "thing to get" as the "or".** The rules engine chose between them by whether it knew the word (*buy sunscreen* a thing, *buy tickets* a to-do), which the made-up-word law forbids. Your records will make it sharper in phase 5: *buy sunscreen* with sunscreen on your list is that thing, still to get.
- **Numbers carry their own evidence.** No count of 100 or more; a count usually comes before the thing; a bare sum under ten is unlikely money, but a sum with cents is written as money is; a number after *for* is a price (unless it is small: *table for 4*); a number before *hours* is a duration; a bare number beside a day is likelier its hour, beside a day gone likelier money; money is spent on a day, rarely *at 8*.
- **Fillers cost the same in every frame**, so *um*, *okay so* and *please* can never change the kind.
- **The "or" is a choice between two, "not sure" is about all.** Whether to offer the runner-up uses the entropy between the guess and the runner-up; whether to say "not sure" uses the entropy of the top three. Both are in bits (1 bit is a fair coin toss), so a third reading that is barely possible no longer dilutes a two-way toss.
- **Details from the winning reading.** The amount, day, time and names are the pieces that reading used, so *museum 2 tomorrow* read as a plan at two keeps 2 as the hour. Shaping that is pure structure is shared with the rules engine's builders: splitting a list of things, a habit's cadence, people said in the app's words (*met Ana and Luis - surfers*).
- **dinner 8 is now eight o'clock, with no money offered.** The meal is a time of day; eight as a sum is small. The rules engine offered both. *coffee 4* is the honest toss now (four coffees, or four spent), and *go hiking tomorrow* asks "Plan?". Phase 6 fits the costs to data and may change this.
- **An act's fallback changed in places.** When nothing kept matches *remove kite* or *make socks 4*, the line is kept as a to-do rather than a thing.
- **A caveat on the labels.** The made-up and loose lines were written during this phase, partly after seeing readings, so they show the principles hold but are not a blind test. The held-out set (phase 7) is written before the reader sees it, and is used only to measure.

**The test sets, after phase 4** (see *Proving it's better*):

| Set | Rules | Lattice |
| --- | --- | --- |
| reference | 98% | 99% |
| made-up words | 75% | 100% |
| loose | 57% | 100% |
| yours | 54% | 84% |
| scenarios | 76% | 93% |
| records (kind only) | 78% | 95% |
| **held out, blind** | **62%** | **73%** |

*After the audit* (see *How good the test set is*): the held-out set is 237 lines from two blind writers, rules 56%, lattice 69%; your lines 89%; scenarios 94%; coverage 94%; development 73%; details 98% against 94%.

- **Why the held-out set matters most.** It is the only set nobody tuned on, so 73% is the honest number; the gap to the tuned sets (93–100%) is the overfitting still to close, by principle, not by fitting those lines.
- **"Or"s on clear lines** are 2.5% of the tuned sets but 14% of the held-out set: the costs are not yet calibrated. Phase 6 fits the temperature to data (calibration), which is exactly what this measures. For now the temperature is 0.6 and the "or" is offered at 0.9 bits, or whenever the bar says it isn't sure.
- **What the new sets taught**, each fixed by a general rule:
  - the app's own words for a kind said in a sentence: *make a note, …*, *note that …*, *Reminder: …*, *plan to …*;
  - a phone number or an email after a name is a person;
  - a line in the negative (*I couldn't…*, *I won't be able to…*) is no plan or to-do;
  - fillers before a question are dropped before the question is read;
  - a verb typed with a slip (*bok cab*, *calll the bank*), but only slips that can't turn one word into another (*charger* is not a slip of *charge*);
  - a word before *the* or *my* first in a line is a verb (*give the keys to…*), unless it is one of the app's words;
  - after *pack*, the words are things, little words included;
  - a clock time is a plan's more than a to-do's; verbs of going make plans, errands make to-dos;
  - a bare number first is likelier a count (*10 diapers*); a long one is a phone number, not money;
  - names in a line written all in capitals are found by position;
  - sentences become notes with fewer words (the note frame costs 3.5 to start, 0.6 a word).
- **What they show the app can't do yet** (in `gaps` on your lines, and in [LATER.md](LATER.md)): a person's phone or email; cadences like *every alternate day*; a budget for a day or for one kind of spending, and a limit (*can't spend more than 80k today*); a habit missed today; a plan cancelled or put off when said in the negative (*I won't be able to…*, *deferring…*); a to-do due on arriving somewhere; a thing lost or found; lines in Hindi written in Latin letters.
- **Links between records** (your observation that plans, people, places, things, money and the journal refer to each other) come with phase 5: once records are pieces in the lattice, a line's links are simply the records it names besides its subject.
- **Goals and habits** are told apart by cadence: a cadence (*every day*, *every alternate day*, *twice a week*) makes a habit; a one-off aim (*climb Mount Everest*, *visit all the heritage sites*) is a goal, which the bar reads as a to-do or an intention, both offered.

**Phase 6:**

- **Only the frames' weights are learned.** A line's label says what kind it is. It says nothing about whether *8* is an hour or *bought* is the app's word, which decide the details, so the scanners' weights stay as reasoned. Learning them too moved the details (*bought a hat for 400* titled *Bought a hat*).
- **The hand-set table is the prior.** Each weight is pulled back toward its hand-set value, not toward zero: a reason written down holds unless the lines say otherwise, and a feature the lines never tell apart keeps its value.
- **A line that may be two kinds is learned as "any of them"**, the standard objective for lines with several right labels. An even split between them as the target was tried: it found more of the genuine "or"s but offered the "or" on clear lines half as often again and lost lines. Whether to offer the "or" stays the decision's, from the entropy.
- **The "or" threshold re-chosen for the learned probabilities**: 0.85 bits (the runner-up holding about 27%), the lowest that offers it on clear lines no more often than before (4%), as 0.9 was chosen for the hand-set table.
- **The temperature stays 0.6.** Scaling found 0.59–0.63, no better out of fold; a value is shipped only if it lowers the surprise by a percent.
- **What the data changed, readably**: a going verb with a day leans plan more than set by hand (*visit X on Tuesday* is labelled a plan); any past verb with an amount is money, the word *bought* adding nothing; a thing costs more to read as such without other evidence; judging words lean note more.
- **Two hand-written examples were judgement, and the labels settled them.** *buy sunscreen* is labelled a to-do or a thing, and the learned table says to-do; the test now asks for either, and that the Sunscreen on your list is linked. *go hiking tomorrow* leans plan; the coin-toss example is now *check out at noon*, which the model finds near even, and the rule (ask exactly when the readings hold enough bits, always with the other answer) is tested over every labelled line.
- **Your packing lines** (*Medicines - ahaglow, …*, *Clothes - 3 pajamas - …*) joined your set with the group and number of things each must give. They found three faults, fixed: *stuff* and *things* read as verdicts by the word meanings (they are words for anything, now a closed class beside the pronouns, and judge nothing); *earphone* split as *earph one* (numbers said as words no longer mark a glue: dictation always spaces them); *anjeer* split as *an jeer* (*an* stands only before a vowel).

**Phase 5:**

- **A phonetic key, not Double Metaphone.** The design named Double Metaphone, a general English phonetic code. Names here are mostly Indian names in Latin letters, where the variation is specific (Laxmi/Lakshmi, Mira/Meera, Subham/Shubham, Pooja/Puja, Jyothi/Jyoti), so a key built from those rules does the job in a few lines and is tested on such pairs. Double Metaphone stays an option if names from elsewhere are missed.
- **Whole-word vectors, not word fragments.** Fragment vectors (as fastText makes them) would give any word a meaning but had to be trained here; the open whole-word vectors were measured first. They earn their place on the blind set (+3 lines), your lines (+2), scenarios (+4) and records (40 of 40), and cost 2 lines on the development set. Their limit is coverage: GloVe comes from news and Wikipedia, so *sunscreen*, *chai*, *rickshaw* and *tiring* are not in the 20,000 words; those stay with structure and the starter lists. Phase 7 decides the size (more words, fewer dimensions, or fragments) by measurement.
- **Meaning only as a last resort**, as designed: a word that meets a name by its letters or sound never looks further; that also keeps the search narrow.
- **No recency preference yet.** Within one journey, which of two equally good matches was added last is a weak signal and the list shows both; it waits until a measure shows it helps.
- **The reader chooses the records; the act service changes them.** The reader passes record ids, likeliest first; the act service computes each one's before → after for exactly those. The rules engine still finds records by its three word scores, so the two engines are compared fairly.
- **Words that judge, by strength and place.** A describing word before a noun names a thing (*warm jacket*, *comfortable shoes*); after it, or alone, or after *so*, *very*, *is*, it judges (*hotel nice*, *so tired*). Only the strongest verdicts (*great day*) judge before a noun. A capitalised word inside a line is a name (*Delicate Arch*) and judges nothing.
- **No word of the world was learned from the test lines.** An audit of every list: the grammar (closed classes), the app's own words (its kinds, acts and documents), verb forms (endings, the irregular pasts, and two classes of common verbs by what they do, errands and going), time words, units and currencies. A list of *-ing* nouns (*booking*, *parking*, *sightseeing*) had crept into the word forms; it named the world, so it went, leaving only the closed *-ing* words that are no activity (*thing*, *morning*, *during*). Lines that needed it now read by structure, records or meaning.
- **A bug the browser test caught**: an act's records were cached by its words alone, so a reading made before the journey's records arrived kept "none of yours" after they had. The cache is now keyed by the records the reader chose too.

### Later

The journey's phase as a prior is noted in [LATER.md](LATER.md).

### What it will not use

- **A graph database** (Neo4j and the like). The lattice is a graph, but a small one in memory for one line; a database would need a server and break *offline, nothing uploaded*.
- **A neural language model in the reader.** Tens of megabytes, harder to predict and explain, and at odds with an app that opens from a file. Meaning comes from the small, fixed word vectors above instead.
- **Learning you can't see.** Learning *is* part of the design (see *Learning the cost table*): the shipped table is learned from labelled lines, and *Learn from my corrections* remembers the lines you corrected. What it will never do is learn invisibly: adaptive learning is off until you switch it on, shows what it has learned in plain words, and can be forgotten, so tomorrow's reading never changes without a reason you can see.
- **A web worker, for now.** A keystroke is read in about 0.4 ms (1.5 ms at the 95th percentile) for a heavy journey; record matching is the only growing cost, and the index keeps it small. The budget in *Performance: what it must be* will say if that ever changes.

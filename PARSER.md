# The + bar's reader: the lattice design

How the + bar should read a line, designed from first principles. This is a plan to agree on before building; nothing here is built yet.

The reader in use today is rule-based: an ordered list of patterns where the first match wins, with questions, acts and new kinds added as gates. It is kept, unchanged, as the **rules** engine (its last commit before this design is `2ec7bef`, tagged `parser-rules-v1` locally). The new **lattice** engine is built beside it, and a setting chooses between them, so both can be tried live and compared phrase by phrase.

## What it must be

- **Simple on the surface.** One guess, at most one "or", a short list only when several of your records match, the chips. The design below changes nothing a person has to learn.
- **Well defined.** One pure function: the same line and context always give the same reading, and every reading can say why.
- **Superior, measurably.** Not just different: better on a labelled corpus, by the measures in *Proving it's better*, and never worse on the lines that already read well.
- **Local, small, fast.** Offline, no network, no model files; a keystroke read in under 2 ms with 10,000 records.

## The five shortfalls it answers

| Today | In the lattice design |
| --- | --- |
| The reading order is implicit: the position of a rule in a long file | Precedence is written in one cost table, as numbers and tiers |
| The top-level decision (question, act, keep) lives in the screen code | One function in the application layer returns the whole reading; the screen only shows it |
| The "or" readings are handwritten special cases | The "or" is the cheapest *other* reading, shown when it is close |
| Each line is read many times | Each line is read once, into a lattice everything else works from |
| Matching your records is three fixed scores, with no typo tolerance | An index of your records that matches by spelling, by sound and by meaning; a match is just another piece with a cost |

## The function

```
read(line, context, index) → { guess, alternative?, picks?, why }
```

- `context`: now, the time zone, the journey in view (its habits, its people), whether a journey is in view.
- `index`: the fuzzy index of the journey's records (things, spending, payments, plans, to-dos, people), built once and updated as records change.
- `why`: the path that produced the guess, piece by piece.

It has three stages.

### Stage 1: the pieces, found once

The line is split into words, and **scanners** each look for one kind of piece:

| Scanner | Finds | Example |
| --- | --- | --- |
| Time | a clock time | `8pm`, `at 8`, `noon` |
| Day | a day, or a span of days | `tomorrow`, `the 12th`, `12-18 oct`, `for 3 nights` |
| Amount | money, with or without a currency | `₹450`, `300 rs`, `2.5k` |
| Quantity | a count of things | `3`, `x4` |
| Verb | the words that decide a kind or an act | `met`, `paid`, `packed`, `hope to`, `before I go`, `what's` |
| Name | someone you know | `Ravi`, `Meera` |
| Record | one of your records, fuzzily | `charger`, `chargr`, `the homestay` |
| Word | any word at all, as itself | everything |

Each piece covers a run of words and carries a **cost**: how much it would take for that reading to be wrong. Together the pieces form a **lattice**: a graph whose points are the gaps between words and whose edges are pieces.

```
 dinner   with   Ravi   friday   8pm
 ●───────●──────●──────●────────●──────●
  word     verb   name    day     time
  word     word   word    word    word
```

Every word always has a plain *word* edge, so there is always at least one path from start to end. That is what makes the reader **total**: any line has a reading.

### Stage 2: every candidate reading

A **frame** is the shape of a kind of line, written as a small grammar over pieces:

- *plan*: words, then one or more days or times, then words
- *spending*: an amount and words, in either order
- *person to meet*: `meet` / `dinner with` …, names, then a day or time
- *act*: an act verb, then one of your records, then its change
- *question*: a question word, then what it asks about
- … one for each kind the bar knows.

Each frame is a **weighted finite-state automaton**. Running it along the lattice yields every path the frame accepts, each with a total cost. A reading is a path plus its frame.

### Stage 3: one ranking

Costs combine in the **tropical semiring**: along a path they add, and between paths the smaller wins. The best reading is the **shortest path** through the lattice under the frames. Because the lattice only goes forward, this is a single left-to-right pass (the Viterbi algorithm), the same problem Dijkstra's algorithm solves on general graphs.

Each reading's cost is a pair, compared tier first:

1. **Tier**, the hard precedence, written once: explicit prefix (`note:`) › question › act with one match › new kind in its own words › every other reading.
2. **Soft cost**, the sum of its pieces' costs, settling everything within a tier.

- **The guess** is the cheapest reading.
- **The "or"** is the cheapest reading that *differs* from it. Whether it is offered is decided by **entropy** (see *How sure is the bar*): when the readings' probabilities are spread, not only when the top two are close. The k cheapest paths fall out of the same pass (k-best Viterbi), so the runner-up costs nothing extra.
- **Picks**: when the best readings differ only in *which record* they name, entropy over those records decides: concentrated on one, it is the guess; spread over several, the bar lists them to pick from rather than choosing.

**As probabilities.** If a reading's probability is taken as proportional to e^(−cost), the cheapest path is the most probable reading, and the margin test becomes "offer the runner-up when it's at least e^(−θ) as likely". The costs then mean something: they can be read, compared and fitted to data.

## One statistical model under it all

The cost table, the probabilities, entropy and learning are one model, not four mechanisms:

- Every piece and frame has **features** (a time was found; the amount had a currency; the words matched a record by sound; the frame is *spending*), and each feature has a **weight**. A reading's cost is the sum of its features' weights. The weights *are* the cost table: one readable number per feature.
- The probability of a reading given the line is e^(−cost) divided by the sum over every reading of the line. Over a lattice of pieces this is a **semi-Markov conditional random field**, a standard and well-understood model for exactly this task: splitting a line into labelled pieces.
- Two passes over the same lattice give everything:
  - the **Viterbi** pass (the tropical semiring: add, take the smaller) finds the best readings: the guess, the "or";
  - the **forward** pass (the log semiring: add, then log-sum-exp) gives the total over all readings, so each reading's probability, and so **entropy**.
- Because the model gives true probabilities, **learning** is just fitting the weights so the labelled lines' right readings are as probable as possible (maximum likelihood), and **calibration** comes with it.

## Learning the cost table

The weights start as hand-set numbers and are then **learned**, in two ways:

1. **Shipped, frozen.** At test time, the weights are fitted to the labelled lines in `qa/reference/phrases.json` by gradient descent on the log-likelihood, with a penalty that keeps them small and smooth (L2 regularisation). The learned table is checked in as a constant. At runtime nothing learns: the bar is predictable, and every number in the table was earned from examples. **Cross-validation** (fit on most lines, test on the rest, in turn) shows whether it generalises rather than memorises.
2. **Adaptive, if you switch it on.** In Settings, *Learn from my corrections* (off by default). Every time you change the guess (a chip, the "or", a pick), that is a labelled line, and the bar nudges the weights a little toward your reading.
   - It learns **only an adjustment** on top of the shipped table, pulled back toward it (a Gaussian prior centred on the shipped weights: Bayesian, so a few corrections can't overturn what thousands of examples established).
   - The adjustment is small per correction and capped overall, so it drifts slowly and can't run away.
   - It is **visible**: Settings shows what it has learned in plain words ("you mean *money* more often when a line ends in a small number"), with *Forget what it learned*.
   - It stays on this device with the rest of your data, goes into backups, and is never uploaded.
   - Given the same learned adjustments, readings are still deterministic: it changes only when you correct it.

## The records index

Your words are matched to your records (things, spending, payments, plans, to-dos, people) in four ways, each a little costlier than the one before, so a closer kind of match always wins:

| Match | Finds | How |
| --- | --- | --- |
| **Exact** | `charger` → *Charger* | normalised words: case, accents, plural endings |
| **Spelling** | `chargr`, `tooth bursh` → *Charger*, *Toothbrush* | names within one or two slips (letters missing, extra, wrong or swapped: Damerau–Levenshtein distance), found with a precomputed **Levenshtein automaton** or a BK-tree, never by comparing against every record |
| **Sound** | `Mira` → *Meera*, `Laxmi` → *Lakshmi*, `Subham` → *Shubham* | each name reduced to a phonetic key (**Double Metaphone**), after rules for how Indian names are spelled in Latin letters (ee/i, oo/u, ks/x, w/v, aa/a, th/t, ph/f, sh/s) |
| **Meaning** | `the cab` → *Taxi*, `cable` → *Phone charger*, `meal` → *Dinner* | a small table of **word vectors** for a curated travel vocabulary (a few thousand words), compared by cosine similarity; plus the app's own word groups (taxi, cab, auto and rickshaw are all transport) |

- **Scoring**: the kind of match, how much of the name the words cover (rarer words weigh more, as in BM25), and a small preference for recent records (exponential decay). This becomes the Record piece's cost.
- **Meaning is the weakest kind** on purpose: it only wins when nothing matches by spelling or sound, its cost is highest, and it is always shown first as the preview, so `remove the cab` says *Taxi · taken off* before anything happens. If its matches are spread thin, the bar lists them rather than choose (see *How sure is the bar*).
- **The word vectors** are open data (GloVe, public domain), cut down to the travel vocabulary and stored as small integers (int8), about 150–300 KB, bundled with the app so it still opens from a file and works offline. Their size and their benefit are measured before they stay: if they don't improve the corpus measures, they go.
- Built when the journey's records are first read and updated incrementally, so a keystroke never waits on it.

## How sure is the bar: entropy

Reading costs as probabilities (each reading's probability proportional to e^(−cost / T), where T, a *temperature*, sets how sharply costs separate) gives the bar a measure of its own uncertainty: the **entropy** of the top few readings,

H = −Σ p·log₂ p, scaled by the most it could be so that 0 means certain and 1 means no idea.

It is used in five places:

1. **Whether to offer the "or".** Not only when the runner-up is close, but whenever the readings are spread: three nearly equal readings are less certain than two, and entropy sees that where a two-way margin cannot.
2. **One record or a list.** Over the records a line could mean: low entropy, one guess with its before → after; high, the short list to pick from. *Charger* among *Phone charger* and *Laptop charger* is decided by how spread the matches are, not by a fixed rule.
3. **Saying it isn't sure.** When entropy is very high, the bar doesn't hide behind a confident guess: the kind in the preview is asked rather than stated ("Plan?"), and the "or" is shown. Quiet, and only when it matters.
4. **Calibration.** On the labelled corpus, check that when the bar is 90% sure it is right about 90% of the time (the *expected calibration error*), and choose T so it is: *temperature scaling*. Then "sure" means something.
5. **Where to improve.** A test lists the corpus lines read with the highest entropy: the lines the bar finds hardest, and so where the next scanner, frame or cost is most worth adding.

## Laws the tests will state

- **Totality**: every line has a reading, or none only when it holds no letter or digit.
- **Determinism**: the same line and context always give the same reading.
- **Reachability**: every kind can be chosen for any line (the chips).
- **Locality**: a scanner or frame can only change lines in which it finds something.
- **Records matter only where named**: adding records changes a line only if a Record or Name piece appears in it.
- **Invariances**, checked by rewriting lines: `friday 8pm` reads as `8pm friday`; case, extra spaces and a trailing full stop change nothing; `₹450`, `450 rs` and `rs 450` are the same amount.
- **Generated lines**: frames are grammars, so tests can *generate* lines from them (a plan with a random day and time, say) and check each is read back as that frame with those values.

## Proving it's better

- **The corpus**: the 301 phrases in `qa/reference/phrases.json`, plus a held-out set written without looking at the reader, each labelled with the reading it should give.
- **Measures**:
  - exact readings right;
  - kinds right;
  - the right reading among the guess and the "or";
  - an "or" offered when a line is genuinely ambiguous, and *not* offered when it isn't;
  - time per keystroke.
- **Shadow comparison**: both engines read every phrase, and every disagreement is listed. The lattice engine becomes the default only if it is **decisively** better: never worse on any measure, clearly better on the ones that matter, and better to use, judged by living with both through the Settings switch, not by the numbers alone. Otherwise the rules engine stays, and the lattice stays an experiment.

## Where it lives

- `src/application/reader/`: `scan.ts` (scanners), `lattice.ts`, `frames.ts`, `costs.ts` (the one table: features and weights), `rank.ts` (Viterbi and k-best, forward pass, entropy), `index.ts` (records), `learn.ts` (fitting the weights, offline and adaptive), `read.ts` (the function).
- Both engines answer the same interface (`src/application/reader/reading.ts`): `read()` gives one `LineReading`, and `settle()` decides it once records are known, for the preview and Enter alike. The rules engine (`reader/rules.ts`) is today's reader behind it. *(Built in phase 1.)*
- *Reading the + bar* in Settings: Rules, or Lattice (experimental), selectable once the lattice engine reads. *(Built in phase 1.)*
- *Learn from my corrections* in Settings, off by default (phase 7).

## Phases

0. **Done**: today's reader preserved; undo restores records with their own identity.
1. **Done: one reading function**: `LineReading` and `settle` in `src/application/reader/`, the rules engine behind them, the decision moved out of the screen, and the Settings switch (the lattice choice waits until it is built). Behaviour unchanged: the rules engine reads every reference phrase exactly as recorded.
2. **Done: pieces and lattice**: `reader/scan.ts` (tokens; scanners for days and times, spans, amounts, counts, cues, names and words), `reader/costs.ts` (the table, hand-set), `reader/vocabulary.ts` (cue words and their roles). Competing readings are all kept; every lattice is whole, within the line and deterministic, over every reference phrase and generated text. About 0.2 ms a line.
3. **Done: frames, ranking and entropy**: `reader/frames.ts` (eleven frames over seven kinds, each a small automaton with a lead and up to two needs), `reader/rank.ts` (Viterbi, the forward pass, probabilities, entropy), `reader/engine.ts` (the hard tiers, then the model; the "or" and "not sure" by entropy). The lattice engine can now be chosen in Settings. On the 301 reference phrases it reads the same kind as the rules engine on 296; the other five are reviewed differences (four sentences now read as notes, one judgement call), listed with reasons in `qa/reader.test.mjs`. It offers an "or" on 20 lines (the rules engine on 13) and says it isn't sure on 4. About 0.5 ms a line. Decisions made in this phase are in *Built so far*, below.
4. **The records index**: exact, spelling, sound and meaning; Record and Name pieces; entropy for one record or a list; acts through the lattice.
5. **Learning and calibration**: the shipped table fitted to the corpus with cross-validation; temperature scaling; the hardest-lines report.
6. **Laws, measures and budgets**: the laws above as tests, the held-out corpus, a performance budget in `qa/perf`, and the word vectors kept only if they earn their size.
7. **Adaptive learning**: *Learn from my corrections* in Settings, with what it has learned and a way to forget it.
8. **Live**: both engines switchable in the app; decide.

## Built so far: decisions and their reasons

- **Kinds are scored by their best reading, not the forward total.** The same reading can be built from pieces in several equivalent ways (a word as itself, or as a cue over the same word; "friday 8pm" as one piece or two). Summing every path counts such a reading several times, so kinds with more equivalent spellings looked likelier than they were (this made "buy tickets" a thing). Each kind's probability is therefore e^(−best cost / T) over the sum; the forward total is kept, and tested exact, to show the difference.
- **The model decides the kind; the rules engine's builders fill in the details.** Once the kind is chosen, its title, day and category come from the same builders the rules engine uses to read a line as a given kind. Comparisons with the rules engine therefore measure exactly what the model decides. Moving the details onto the lattice's own pieces is a later step.
- **Cues are strong.** Reading past a strong cue ("met", "hope to", "buy") as a plain word costs more (`cue.ignored`), because people mean them.
- **Sentences are notes.** Little words ("the", "at", "from") cost a thing to pack a little more (`thing.function`), and numbers cost a note a little more (`note.number`): things are named, sentences are noted.
- **The temperature is set by hand for now** (0.7), so the "or" appears about as often as genuine coin tosses; phase 5 fits it to data.

## Later

The journey's phase as a prior is noted in [LATER.md](LATER.md).

## What it will not use

- **A graph database** (Neo4j and the like). The lattice is a graph, but a small one in memory for one line; a database would need a server and break *offline, nothing uploaded*.
- **A neural language model in the reader.** Tens of megabytes, harder to predict and explain, and at odds with an app that opens from a file. Meaning comes from the small, fixed word vectors above instead.
- **Learning you can't see.** Learning *is* part of the design (see *Learning the cost table*): the shipped table is learned from labelled lines, and *Learn from my corrections* adapts it to you. What it will never do is learn invisibly: adaptive learning is off until you switch it on, shows what it has learned in plain words, and can be forgotten, so tomorrow's reading never changes without a reason you can see.
- **A web worker, for now.** A keystroke is read in about 0.1 ms today; record matching is the only growing cost, and the index removes it. A performance budget will say if that ever changes.

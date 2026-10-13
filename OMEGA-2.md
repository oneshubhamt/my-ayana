# Ayana — Ω 2

The reader's mathematics for Ayana: further mathematics proposed for the experimental reader **Ω**, and how much each candidate, Ω's own and these, is expected to do for the app's real uses. Ω's programme is PARSER.md, Part 5, on the `claude/experimental-parser` branch (sheaves, category theory and operads, tensors, algebraic geometry, tropical geometry, advanced statistics, geometries), copied onto this branch as [OMEGA.md](OMEGA.md); the grades below are recorded here. Ω is built much later, once the app is mature. The data it will read is specified in [DATA.md](DATA.md); the reasoning that joins the two is in [DATA-LOG.md](DATA-LOG.md) §1.

## What the data gives Ω

All specified in DATA.md, so Ω arrives without reshaping anything:
- **one schema** of kinds, roles, values and actions, from which Ω's sorts are generated one to one, its typed compositions being the roles (*with*: Intent → Person), values (*on*: Intent → Day) and actions (*move*: an intent to a new time); a reading is a small diagram of a record, its values and its links, and saving it writes that diagram (DATA.md §5);
- **opt-in observations** of committed interpretations and explicit feedback (transient keystrokes remain in memory): the line, the engine, the candidates with scores, which words gave what, the records offered and picked, the context, and what you did (DATA.md §6.5);
- **who made each record and link,** a **record of changes**, and **merges** (DATA.md §4.3, §6.3, §6.5);
- **the record graph itself** (`records`, `links`): typed nodes and edges, for sheaves, spectra, hypergraphs and transport over your data, not only over a line;
- **everything learned derived,** rebuilt from the above, never stored as your data (DATA.md §6.2).

## How each candidate is graded

By what it would do for what Ayana does with a line, every day (DATA.md §1, *What the app asks of its data*): read it into a kind, its values and the records it names; decide whether to state it, offer an alternative or ask; act on what is already kept; learn from corrections. Agreed on 4 October 2026:

- **High:** directly relevant to a core job. Prioritised for a bounded experiment, not established as beneficial.
- **Medium:** a plausible gain that a simpler method may match. **Pursued**, against that simpler baseline.
- **Low:** not worth its weight for this app as it is: the record graph is small and sparse, containment is stored explicitly, and simpler methods cover the need. **Noted, not built.** A low candidate is reconsidered only if a measured shortfall points at it.

Every candidate that is pursued must still earn its place by measurement, as PARSER.md requires: one that fails its measured benefit is removed from the production design, however attractive its mathematics.

The mathematics the app uses most (time, money, state, identity, combining devices) is not graded here: it belongs to the data layer, specified in DATA.md and reasoned in DATA-LOG.md §1.

## Ω's programme, graded

The families of Ω's Part 5.2 ([OMEGA.md](OMEGA.md)); that page is unchanged, and the grades are recorded here.

| Mathematics | Value | Why |
|---|---|---|
| **Category theory** (typed composition over the shared schema) | High | Rejects impossible readings for a reason, on every line; the schema is shared with the data. Operads only where several inputs combine more cleanly than as typed functions |
| **Tropical / min-plus** | High | The lattice reader's working core, and the fast shadow any richer reader must project to |
| **Bayesian structured inference** | High | Above all for **finding the record a name means**: spelling, sound and meaning, weighed by context (the journey in view, what was recent, who is often together) |
| **Conformal prediction** | High | The decision to state, offer an alternative or ask, with coverage under explicit assumptions; silent-guess error is a separate selective-risk objective |
| **Sheaf theory** over an utterance (Ω1) | Medium | Local-to-global gluing and explicit obstructions; must beat the lattice's paths on real lines |
| **Tensor semantics, starting from DisCoCat** (Ω6) | Medium | Multi-way relations (action × record × person × day) composed along the grammar; must beat typed composition with the lattice's costs |
| **Hierarchical and nonparametric Bayes** | Medium | Sharing what everyone writes with what you write, so a few corrections teach without overfitting; against MDL and plain counts |
| **Higher categories** | Low | No concrete problem in the app needs equivalences between derivations |
| **Nonlinear and algebraic tensor varieties** | Low | Beyond DisCoCat's composition, no use in the app needs them |
| **Algebraic geometry, Gröbner bases** | Low | The few choices a line allows are enumerated faster than they are eliminated |
| **Algebraic statistics, higher-order moments** | Low | Too little data on one phone to estimate them |
| **Energy-based models** | Low | The lattice's costs already are an energy over whole readings |
| **Information geometry** | Low | Learning from corrections is small and counted; there are no unstable updates to steady |
| **Differential geometry** | Low | Sensitivity to rewording is measured more simply by the rewrites the tests already make |
| **Optimal transport, Wasserstein** | Low | Names and records are matched well by simpler similarity at this size |
| **Hyperbolic geometry** | Low | Hierarchies (places, groups, bags) are stored as a tree and walked |
| **Persistent homology, topological statistics** (Ω5) | Low | Conformal sets and the rewrite tests cover robustness and confidence more simply |
| **Homotopy and type theory** | Low | Equivalent readings are already deduplicated by the lattice |
| **Spectral geometry** | Low | A few thousand sparse records give weak spectra; context comes from links directly |

## Further mathematics proposed

Each with its job in Ayana, its value, and what it reads from the data (DATA.md).

| Mathematics | Value | Job in Ayana | Reads |
|---|---|---|---|
| **Lenses and optics** | High | Lawful structured edits; prose round-tripping needs retained source information or a canonical rendering and an explicit equivalence relation. Historical observations remain immutable | records; changes |
| **Conformal risk control** | High | Measure risk among accepted guesses separately from overall coverage; state the calibration assumptions and finite-sample guarantee actually established | observations |
| **Minimum description length** | High | Learning new phrasings from your corrections only when they truly compress what you write, so one-off lines teach nothing | observations |
| **DisCoCat / DisCoCirc** (Coecke and others: categorical compositional distributional semantics) | Medium | The established meeting point of Ω's category theory and tensors: grammar as a category, meanings as tensors, composition as tensor contraction along the grammar's diagram. The natural backbone for Ω6, rather than inventing one | observations; the schema |
| **String diagrams** | Medium | The working notation for Ω's typed compositions: a reading drawn as a diagram, which is also its explanation (*explainability is a proof object*) | the schema |
| **Cellular sheaves over the record graph** (Hansen and Ghrist) | Medium | Checking that what records say agrees across links (a plan at one place, a moment from it at another), and spreading context along links; against plain checks over links | records; links |
| **Hawkes processes and Gaussian processes on time** | Medium | Your rhythms: when you tend to spend, plan, write; which habits hold. Gentle predictions ("dinner around 8?") and better guesses of the day and time a line means | changes; records |
| **Formal concept analysis** | Medium | Discovering groups of things (and of places, of plans) from what they share, as a lattice of concepts: groups for packing, kinds of places | records; links |
| **Polynomial functors** (Spivak and Niu) | Low | A model of the + bar as an interactive system. Conformal risk control decides when to ask; this adds a description, not a capability | observations |
| **Markov categories** (Fritz) | Low | Probability composing along the same diagrams as meaning. The Bayesian inference above does the work, and this is its notation | observations |
| **E-graphs and equality saturation** | Low | Holding equivalent readings compactly; the lattice already shares them | the schema |
| **Hypergraphs and simplicial complexes** | Low | A moment with three people at a place is one relation among five. The data already holds it so (the record is the hyperedge, its links its members); learning on simplicial complexes adds nothing at this size | records; links |
| **Box and hyperbolic embeddings** | Low | Containment as geometry; containment is stored as a tree and walked | links (*in*) |
| **Gromov–Wasserstein transport** | Low | Matching a line's shape to the shape of your records; simpler matching does at this size | records; links |

## Notes

- **DisCoCat** is the nearest existing work to Ω's own plan of category theory with tensors: grammar as a category, meaning in tensor spaces, composition along the grammar. Ω6 should start from it, and measure what it adds over it.
- **Sheaves over the record graph** extend Ω1's sheaves over an utterance: the same gluing, applied to what records say about each other.
- **Hawkes and Gaussian processes** serve the app beyond the reader: rhythms, gentle suggestions, the day and time a loose line means.
- **Temporal reasoning** (intervals, clock times with their zone, repeat rules) is the mathematics the app uses most, and is absent from Ω's programme. It lives in the data layer (DATA.md §4.1, §2.3); the reader reads lines into its value types rather than inventing its own.

## Contracts tightened on funny-shannon-2

The rankings are research priorities, not evidence of benefit. The schema constrains complete interpretations (kind, values, identities, links and actions); confidence only over kinds is insufficient when two readings name different records or dates.

- **Conformal methods:** marginal prediction-set coverage does not imply a bound on errors conditional on silent acceptance. Define the loss, acceptance rule, calibration sample and assumptions before claiming selective risk control. Accepted guesses are not ground truth; correction logs are selectively labelled. Separate training, calibration and final blind evaluation.
- **Sheaves:** specify the underlying regions/site, restrictions and gluing laws. A presheaf or general constraint system can fail gluing; calling it a sheaf requires the relevant existence and uniqueness laws. Compare useful ambiguity/obstruction behaviour against a finite constraint or factor-graph baseline first.
- **Typed composition:** the data's relation is not itself the reader's enrichment operation. Reify relations or otherwise state the categorical encoding; do not identify partial or many-valued links with ordinary total functions without a construction.
- **Lenses:** structured editing is the first candidate. A record edit must not mutate the historical utterance/feedback that trained or evaluated a reader.
- **Tensors and geometry:** remain optional, measured experiments. Nothing in the data implementation depends on their adoption.

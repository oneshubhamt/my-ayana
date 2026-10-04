# Ayana — Ω 2

Additions to the experimental reader **Ω**, whose programme is in PARSER.md, Part 5, on the `claude/experimental-parser` branch (sheaves, category theory and operads, tensors, algebraic geometry, tropical geometry, advanced statistics, geometries). Ω is built much later, once the app is mature. This page records the further mathematics to explore, and **how much each candidate, Ω's own and these, is expected to do for the app's real uses**, so the data is shaped for what is worth building ([DATA.md](DATA.md) §1, *What the app asks of its data*; §4, *The shape is a category* and *Ready for the reader's mathematics*).

## What the data gives Ω

- **The schema of kinds, roles, values and actions, written once:** Ω's semantic sorts are made from DATA.md's schema module, not kept as a second list. Its typed compositions are DATA.md's roles (*with*: Intent → Person), values (*on*: Intent → Day) and actions (*move*: an intent to a new time). A reading is a small diagram of a record, its values and its links; saving it writes that diagram. Ω0's sorts (plan, task, payable and rhythm apart) predate the intent and money each being one kind, and are replaced when Ω resumes.
- **Observations:** every reading kept with the line, the engine and version, the candidate readings with their scores, the records offered for each name and the one picked, the context, and what you did with it (`events`).
- **Where each record and link came from,** **a record of changes**, and **merges** (`events`).
- **The record graph itself** (`records`, `links`): typed nodes and edges, for sheaves, spectra, hypergraphs and transport over your data, not only over a line.
- **Everything learned is derived,** rebuilt from the above, never stored as your data.

## How each candidate is graded

By what it would do for what Ayana does with a line, every day (DATA.md §1): read it into a kind, its values and the records it names; decide whether to state it, offer an alternative or ask; act on what is already kept; learn from corrections. Agreed on 4 October 2026:

- **High:** does one of those jobs on every line. **Pursued.**
- **Medium:** a plausible gain that a simpler method may match. **Pursued**, against that simpler baseline.
- **Low:** not worth its weight for this app as it is: the record graph is small and sparse, containment is stored explicitly, and simpler methods cover the need. **Noted, not built.** A low candidate is reconsidered only if a measured shortfall points at it.

Every candidate that is pursued must still earn its place by measurement, as PARSER.md requires: one that fails its measured benefit is removed from the production design, however attractive its mathematics.

The mathematics the app uses most (time, money, state, identity, combining devices) is not graded here: it belongs to the data layer and is decided (DATA.md §4, *The mathematics of everyday use*).

## Ω's programme, graded

The families of PARSER.md Part 5.2, on `claude/experimental-parser`. That page is unchanged; the grades are recorded here.

| Mathematics | Value | Why |
|---|---|---|
| **Category theory** (typed composition over the shared schema) | High | Rejects impossible readings for a reason, on every line; the schema is shared with the data. Operads only where several inputs combine more cleanly than as typed functions |
| **Tropical / min-plus** | High | The lattice reader's working core, and the fast shadow any richer reader must project to |
| **Bayesian structured inference** | High | Above all for **finding the record a name means**: spelling, sound and meaning, weighed by context (the journey in view, what was recent, who is often together) |
| **Conformal prediction** | High | The decision to state, offer an alternative or ask, with a bound on how often a silent guess is wrong |
| **Sheaf theory** over an utterance (Ω1) | Medium | Local-to-global gluing and explicit obstructions; must beat the lattice's paths on real lines |
| **Tensor semantics, starting from DisCoCat** (Ω6) | Medium | Multi-way relations (action × record × person × day) composed along the grammar; must beat typed composition with the lattice's costs |
| **Hierarchical Bayes** | Medium | Sharing what everyone writes with what you write, so a few corrections teach without overfitting; against MDL and plain counts |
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
| **Lenses and optics** | High | Two-way maps between a line and its records: editing the plan's time rewrites what the line meant; a correction updates both. The categorical account of "the screen and the data agree", and of actions as typed edits | records; changes |
| **Conformal risk control** | High | Asking only when needed, with a guaranteed bound on how often a silent guess is wrong | observations |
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
- **Temporal reasoning** (intervals, clock times with their zone, repeat rules) is the mathematics the app uses most, and is absent from Ω's programme. It lives in the data layer (DATA.md §4); the reader reads lines into its value types rather than inventing its own.

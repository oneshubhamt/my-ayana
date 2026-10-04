# Ayana — Ω 2

Additions to the experimental reader **Ω**, whose programme is in PARSER.md, Part 5, on the `claude/experimental-parser` branch (sheaves, category theory and operads, tensors, algebraic geometry, tropical geometry, advanced statistics, geometries). Ω is built much later, once the app is mature; this page records the further mathematics to explore, so the data is shaped for it from the start ([DATA.md](DATA.md) §4, *The shape is a category* and *Ready for the reader's mathematics*).

## What the data gives Ω

- **The schema of kinds and roles, written once:** Ω's semantic sorts are DATA.md's kinds, its typed compositions DATA.md's roles (*with*: Intent → Person). A reading is a small diagram of a record and its links; saving it writes that diagram.
- **Observations:** every reading kept with the line, the engine and version, the guess, the runner-up, how sure, and what you did with it (`events`).
- **Where each record and link came from,** and **a record of changes** (`events`).
- **The record graph itself** (`records`, `links`): typed nodes and edges, for sheaves, spectra, hypergraphs and transport over your data, not only over a line.
- **Everything learned is derived,** rebuilt from the above, never stored as your data.

## Mathematics proposed

Each with its job in Ayana and what it reads from the data (DATA.md). Like every candidate in Ω, each must earn its place by measurement: a candidate that fails its measured benefit is removed from the production design, however attractive its mathematics.

| Mathematics | Job in Ayana | Reads |
|---|---|---|
| **DisCoCat / DisCoCirc** (Coecke and others: categorical compositional distributional semantics) | The established meeting point of Ω's category theory and tensors: grammar as a category, meanings as tensors, composition as tensor contraction along the grammar's diagram. The natural backbone for Ω6, rather than inventing one | observations; the schema |
| **String diagrams** | The working notation for Ω's typed compositions: a reading drawn as a diagram, which is also its explanation (*explainability is a proof object*) | the schema |
| **Lenses and optics** | Two-way maps between a line and its records: editing the plan's time rewrites what the line meant; a correction updates both. The categorical account of "the screen and the data agree" | records; changes |
| **Polynomial functors** (Spivak and Niu) | The + bar as an interactive system: what it shows, what you answer, how a question narrows to a decision. A principled model of asking ("Plan?") | observations |
| **Markov categories** (Fritz) | Probability that composes along the same diagrams as meaning: Ω7's Bayesian inference stated categorically, so uncertainty travels through a composed reading | observations |
| **Cellular sheaves and sheaf Laplacians** (Hansen and Ghrist) | Sheaves over the record graph, not only over a line: checking that what records say agrees across links (a plan at one place, a moment from it at another), and spreading context along links | records; links |
| **E-graphs and equality saturation** | Holding every equivalent reading of a line compactly, and choosing among them by cost: a practical step before homotopy type theory for "these parses mean the same" | the schema |
| **Hypergraphs and simplicial complexes** | A moment with three people at a place is one relation among five, not ten pairs. Topological learning on such higher-order relations (the record is the hyperedge; its links are its members) | records; links |
| **Box and hyperbolic embeddings** | Containment and hierarchy as geometry: a temple inside Hampi inside Karnataka, a charger in a bag, a thing's group | links (*in*) |
| **Gromov–Wasserstein transport** | Matching the shape of what a line says (who, where, what, when) to the shape of your records, not only word to word | records; links |
| **Hawkes processes and Gaussian processes on time** | Your rhythms: when you tend to spend, plan, write; which habits hold. Gentle predictions ("dinner around 8?") and better guesses of the day and time a line means | changes; records |
| **Conformal risk control** | Asking only when needed, with a guaranteed bound on how often a silent guess is wrong | observations |
| **Minimum description length** | Learning new phrasings from your corrections only when they truly compress what you write, so one-off lines teach nothing | observations |
| **Formal concept analysis** | Discovering groups of things (and of places, of plans) from what they share, as a lattice of concepts: groups for packing, kinds of places | records; links |

## Notes

- **DisCoCat** is the nearest existing work to Ω's own plan of category theory with tensors: grammar as a category, meaning in tensor spaces, composition along the grammar. Ω6 should start from it, and measure what it adds over it.
- **Sheaves over the record graph** extend Ω1's sheaves over an utterance: the same gluing, applied to what records say about each other.
- **Hawkes and Gaussian processes** serve the app beyond the reader: rhythms, gentle suggestions, the day and time a loose line means.

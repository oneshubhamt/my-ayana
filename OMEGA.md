> **Current contract on `funny-shannon-2`:** the research programme below is retained as a proposal. [OMEGA-2.md](OMEGA-2.md#contracts-tightened-on-funny-shannon-2) qualifies its categorical encoding, sheaf laws, calibration guarantees and source-preserving edits. These are prerequisites for later experiments, not implementations delivered by the current data pass.

> **What this page is.** The programme of the experimental reader **Ω**, copied verbatim from `PARSER.md`, Part 5, on the `claude/experimental-parser` branch (commit `8f77cc3`), so that every document the data programme relies on is on this branch. Only one block was repaired: in the opening formulas, `\text`, `\rightarrow`, `\[`, `\]` and `\arg\min` had lost their backslashes when the original was written. A copy without this note is in [old-docs/OMEGA.md](old-docs/OMEGA.md). "Parts 1–4 above" means `PARSER.md` on that branch (the Practical Dijkstra baseline, which is also the reader of this branch's [PARSER.md](PARSER.md)).
>
> **How it stands with the data programme.** Ω is built much later, once the app is mature; nothing here is built by the data programme. What the data keeps for Ω, and the shared schema, are specified in [DATA.md](DATA.md) §5 and §6.5. Each family below is graded high, medium or low for Ayana's real uses in [OMEGA-2.md](OMEGA-2.md), which also adds further mathematics. **One point is superseded:** Ω0's list of semantic sorts (plan, task, expense, payable, rhythm… in Part 5.5 and `semantics.ts`) predates the intent and money each becoming one kind; when Ω resumes, its sorts are generated from DATA.md's schema, one to one (DATA.md §5). Paths such as `src/application/reader/omega/` are on the experimental branch.

# Part 5: Ayana Ω — the research reader

> **Status on `claude/experimental-parser`.** Parts 1–4 above are the Practical Dijkstra baseline: they record the principles, measurements and engineering decisions that produced the lattice reader. They remain evidence and a comparator, not an oracle. This Part 5 is the authoritative implementation programme for **Ayana Ω**. Shared principles continue unless this section explicitly changes them. Every Ω implementation pass must return here first, record what changed and why, and update status only after its objectives and targeted QA are satisfied.

Ayana Ω has one end goal: **materially better natural-language understanding inside Ayana**. Its mathematics is a means to that end. It is not a collection of sophisticated names, and it is not permitted to become one.

The working conception changes from:

\[
\text{words} \rightarrow \text{candidate pieces} \rightarrow \text{weighted paths} \rightarrow \arg\min
\]

to:

\[
\text{words}
\rightarrow \text{local observations}
\rightarrow \text{local semantic possibilities}
\rightarrow \text{typed composition}
\rightarrow \text{compatibility and gluing}
\rightarrow \text{global semantic sections}
\rightarrow \text{stability and uncertainty}
\rightarrow \text{executable Ayana meaning}.
\]

Practical Dijkstra is not discarded. Its scanner, language knowledge, record matching and tropical/min-plus inference are assets. Ω must reuse or generalise what is genuinely useful rather than rewriting working code merely to look new.

## Part 5.1: First principles

### The product principles remain

The following principles from the lattice programme are technology-independent and binding on Ω.

- **Simple on the surface.** The person using Ayana still sees one natural reading, at most one useful alternative, a short record choice only when necessary, and the existing correction affordances. Mathematical richness must reduce cognitive burden, never expose it.
- **Generic.** Open-world words do not decide kinds merely because somebody listed them. Structure, context, the person's own records and learned meaning must let an unseen word participate naturally.
- **Tolerant.** Fragments, Indian English and other Englishes, dictation, missing punctuation, fillers, misspellings, stray spaces, number words and unusual order are ordinary input rather than malformed input.
- **Well defined.** The same utterance and the same context produce the same semantic result. Every result must have an inspectable derivation or certificate.
- **Executable.** Ω does not stop at linguistic analysis. A sufficiently complete global meaning must map to the same typed Ayana operations and intents the application can actually perform.
- **Local and private.** The production reader stays offline and local-first. No network service or remote large model is allowed to become necessary to understand the + bar.
- **Small and fast.** Research phases may temporarily miss production latency, but no Ω design graduates to production without meeting the per-keystroke budgets or replacing them with demonstrably better, equally strict budgets.
- **Superior, measurably.** Ω exists to improve NLP. It must eventually beat the shipped reader materially on blind language understanding, ambiguity, robustness or a new useful inference capability without unacceptable regression elsewhere.
- **Reasoning over precedent.** Existing behaviour is retained only when it is right. Practical Dijkstra is a comparator, never a source of truth.
- **No benchmark gaming.** The blind held-out sets remain blind until the designated evaluation phase. A test label is never changed to make Ω pass.
- **No mathematical cosplay.** No mathematical object enters the production reader merely because it is beautiful. It must create an observable capability or measurable gain unavailable, worse, or materially harder in a simpler construction.

### What Ω should make possible

The research programme is successful only if richer structure turns into better language behaviour. The capabilities to seek are:

1. **Local-to-global understanding.** A phrase can contribute a meaning locally while other overlapping phrases constrain what that meaning can be globally.
2. **Structural ambiguity.** Two meanings may both be globally valid. That is different from one winner with a close numeric runner-up.
3. **Obstruction.** Locally plausible meanings may be mutually incompatible. Ω should be able to say where compatibility fails rather than hiding the failure in a low score.
4. **Partial certainty.** Ω may know a consequence without knowing the whole parse: for example, every coherent reading may agree that Friday is the relevant date.
5. **Typed compositionality.** Meanings compose according to the operations Ayana understands, so impossible compositions are rejected for a semantic reason, not merely given an arbitrary penalty.
6. **Robust meaning.** Confidence should reflect whether meaning survives ordinary perturbations such as typos, spacing, fillers, synonyms and reordered fragments.
7. **Efficient projection.** Rich semantics should admit fast computational shadows where possible, preserving the practical strengths of the lattice reader.
8. **Useful adaptation.** If corrections eventually alter the model, the change should be intrinsic, stable, local and explainable rather than an arbitrary parameter nudge.

### Mathematical honesty

Names are used only when their definitions are actually satisfied.

- A finite compatibility check is not called cohomology merely because it detects a conflict.
- Min-plus inference is not called tropicalization unless a valuation or projection from the richer object is defined.
- A graph embedding is not called differential geometry merely because distances are measured.
- Equivalent parses are not called homotopic until a useful path/equivalence structure is defined.

This matters because the project is trying to discover useful mathematics, not decorate ordinary algorithms.

## Part 5.2: Mathematical foundations

### The foundation and the candidates

Every mathematical family below remains in the programme. Their status differs: some define Ω's foundation now; others are explicit experiments that must earn their place.

| Mathematics | Proposed job in Ayana Ω | Observable capability or gain it must earn | Phase |
| --- | --- | --- | --- |
| **Sheaf theory** | Put possible meanings on local regions of an utterance and require compatible meanings on overlaps to glue | Better compositional disambiguation; explicit global sections; useful incompatibility certificates | Ω1 foundation |
| **Category theory / operads** | Define semantic types and legal composition of meanings and Ayana operations | Fewer structurally impossible readings; reusable composition that generalises beyond memorised phrases | Ω0–Ω2 foundation |
| **Higher categories** | Represent meaningful transformations between different compositions or derivations | A real case where derivational equivalence matters to understanding, explanation or learning | Deferred experiment |
| **Nonlinear / algebraic tensor semantics** | Represent multi-way semantic interactions with higher-order tensors while allowing composition through polynomial maps, algebraic constraints, tensor algebras, tensor networks or nonlinear tensor manifolds rather than only vector addition and scalar multiplication | Better understanding of joint relations such as action × record × person × date, with factorisation that remains computationally practical | Ω6 experiment |
| **Algebraic geometry** | Encode finite semantic compatibility as polynomial constraints and study families of solutions | Structural decomposition or consequences that finite enumeration cannot provide as clearly or efficiently | Ω6 experiment |
| **Gröbner bases / elimination theory** | Eliminate hidden semantic variables and derive consequences common to all consistent interpretations | Infer a useful fact without committing to a complete parse | Ω6 experiment |
| **Tropical geometry / min-plus algebra** | Project richer constraints into efficient piecewise-linear/min-cost inference | Preserve rich-reader answers at practical per-keystroke speed | Ω4 bridge to Practical Dijkstra |
| **Algebraic statistics / higher-order moments** | Use polynomial statistical models and tensor moments to expose latent semantic structure and interactions invisible to first- and second-order summaries | Better latent-structure recovery, disambiguation or learning than covariance/softmax-style baselines | Ω7 experiment |
| **Bayesian structured inference** | Maintain probability distributions over coherent semantic sections or structures rather than only local scores | Better calibrated uncertainty and principled integration of context, priors and corrections | Ω7 experiment |
| **Energy-based structured inference** | Score whole semantic configurations without requiring every dependency to factor into a simple normalized model | Better modelling of global compatibility where ordinary locally-normalized models are too restrictive | Ω7 experiment |
| **Information geometry** | Treat distributions over meanings intrinsically, including Fisher geometry and natural-gradient-style updates | Better-calibrated or more stable adaptation than ordinary parameter updates | Ω7 experiment |
| **Conformal prediction** | Produce statistically controlled sets of plausible meanings or actions instead of treating a softmax probability as a guarantee | Better decision-to-ask behaviour with empirically valid coverage under stated assumptions | Ω7 experiment |
| **Hierarchical / nonparametric Bayes** | Let latent semantic structure and correction patterns grow without fixing every category or component count in advance | Better adaptation to a person's language without brittle hard-coded latent structure | Ω7 experiment |
| **Differential geometry** | Measure local sensitivity of interpretations to small changes of wording/context | A stability signal that predicts parser fragility better than entropy or margins | Ω7 experiment |
| **Optimal transport / Wasserstein geometry** | Match utterance structure to records or semantic structures by transporting semantic mass; compare distributions rather than only individual vectors | Better record resolution or semantic similarity on hard cases than current cosine/index methods | Ω7 experiment |
| **Hyperbolic geometry** | Represent hierarchical concepts and record/type neighbourhoods | Better hierarchical generalisation or record retrieval at comparable size/latency | Ω7 experiment |
| **Persistent homology / TDA** | Track which interpretations persist across meaning-preserving perturbations | Confidence/robustness that better predicts correctness and survives realistic input noise | Ω5 experiment |
| **Topological statistics** | Put statistical evidence over persistent semantic structures rather than treating persistence as a purely deterministic score | Better uncertainty estimates under realistic perturbations than entropy or persistence alone | Ω5/Ω7 experiment |
| **Homotopy / type theory** | Represent explicit equivalences between parses or semantic derivations | Principled deduplication or proof-relevant equivalence that improves NLP behaviour | Deferred experiment |
| **Spectral geometry** | Use graph Laplacians/eigenstructure over contextual record graphs | Better context-sensitive semantic neighbourhoods than simpler graph/index methods | Ω7 experiment |

A candidate that fails its measured benefit is removed from the production design, however attractive its mathematics.

### Sheaves: the local-to-global foundation

For an utterance, Ω will choose a finite cover of token regions. A region may be one token, a useful span, or a larger overlap such as “dinner with Ravi”. Each region carries a set of possible **local sections**: typed semantic terms supported by evidence in that region.

If \(V\) is contained in \(U\), a restriction map

\[
\rho_{U,V}: F(U)\rightarrow F(V)
\]

says what the meaning on \(U\) entails when viewed only on \(V\).

Local sections are compatible when their restrictions agree on overlaps. A **global section** is a coherent interpretation of the whole covered utterance.

Ω1 begins with a finite, executable form of this idea. It must first implement and test restriction identity, restriction composition, compatibility, sound gluing and complete finite search. Cohomology is deliberately deferred until a representation exists for which cohomological objects are mathematically meaningful and operationally useful.

### Category theory and the domain algebra

Category theory supplies the backbone for *what may compose*.

Ayana already has a small executable semantic universe: things, people, places, plans, tasks, expenses, payables, documents, dates, amounts and actions. Ω represents these as semantic sorts, with typed morphisms such as:

\[
\mathsf{Plan}\otimes\mathsf{Person}\rightarrow\mathsf{Plan}
\]

\[
\mathsf{Plan}\otimes\mathsf{Date}\rightarrow\mathsf{Plan}
\]

\[
\mathsf{Expense}\otimes\mathsf{Amount}\rightarrow\mathsf{Expense}
\]

\[
\mathsf{Plan}\otimes\mathsf{Date}\rightarrow\mathsf{Action}.
\]

The point is not notation. The parser should construct a typed semantic diagram instead of selecting a flat label. Ω0 establishes this small domain algebra. Ω2 will make composition itself first-class and test associativity/equivalence laws where they are genuinely intended.

Operadic language may become useful where several typed semantic inputs combine into one operation with order/attachment structure. It earns use only if it makes those compositions cleaner or more general than ordinary typed functions.

### Nonlinear and algebraic tensor semantics

Ordinary tensor contraction is multilinear. Ω must not call a construction nonlinear merely because it uses a tensor.

The research question is more ambitious: **can tensors serve as coordinates or carriers for semantic objects whose actual composition is richer than ordinary vector addition, scalar multiplication or a single multilinear contraction?**

Candidate constructions include:

- higher-order semantic tensors whose axes represent different semantic roles;
- tensor algebras where composition retains ordered products and interactions;
- polynomial maps between tensor spaces;
- algebraic constraints that restrict tensors to semantically meaningful varieties;
- tensor networks and low-rank factorisations that make otherwise enormous interaction tensors tractable;
- nonlinear manifolds of structured or low-rank tensors;
- categorical or operadic composition in which tensors realise typed morphisms but do not define the composition law by themselves.

A motivating object is not a sentence vector but a multi-way relation such as

\[
T(\text{action},\text{record},\text{person},\text{date}),
\]

where “move dinner with Ravi to Friday” is understood through the **joint interaction** among the action, the existing plan, the person and the destination date. Those factors should not be assumed independent or merely additive.

A possible architecture is:

\[
\text{semantic tensors}
\xrightarrow{\text{polynomial / algebraic composition}}
\text{higher-order semantic object}.
\]

This is deliberately different from

\[
v_{\text{sentence}}=v_1+v_2+\cdots+v_n.
\]

The practical constraint is severe: an explicit dense tensor grows exponentially with arity and vocabulary. Therefore any production experiment must investigate factorisation, sparsity, tensor networks, low-rank structure, or a similarly principled compression. A tensor construction that improves semantics but explodes latency or memory has not earned production use.

The experiment must answer at least one of these questions positively:

1. Does it recover a useful multi-way semantic dependency that the finite sheaf/categorical model or ordinary vectors miss?
2. Does it improve disambiguation, details or record resolution on a controlled benchmark?
3. Does it provide a reusable representation for algebraic elimination or statistical higher-order moments?
4. Can its useful behaviour be factorised enough to satisfy the production gate?

The tensor programme belongs **between category theory and algebraic geometry** conceptually: category theory says which semantic compositions are legal; tensors can carry multi-way relational information; algebraic geometry can constrain the space of admissible tensor states.

### Algebraic and tropical semantics

Finite semantic alternatives can later be represented by Boolean polynomial constraints such as

\[
x_i^2-x_i=0
\]

with exclusivity or compatibility equations. The solution set represents globally permissible semantic assignments.

Ω6 will ask a concrete question before adopting general algebraic machinery: can elimination derive useful consequences shared by every solution without enumerating complete parses?

The tensor programme and the algebraic programme may meet here. Polynomial equations can constrain tensor entries, rank, factorisation or compatibility; conversely, tensor decompositions and higher-order moments can expose latent algebraic structure. Neither direction is assumed useful until measured.

Tropical structure is closer to production today. Practical Dijkstra already uses min-plus costs. Ω4 will define, where possible, an explicit projection from the richer semantic constraint system to a min-plus optimisation problem. If that projection preserves the answers we care about, the old reader's practical machinery becomes a computational shadow of the richer semantics rather than something thrown away.

### Advanced statistical inference

Practical Dijkstra already uses strong but comparatively conventional statistical machinery: weighted structured inference, likelihood fitting, regularisation, temperature calibration and entropy/margin-style uncertainty. Ω should preserve these as baselines, not as the ceiling.

The statistical programme asks whether richer semantic objects support **better inference, uncertainty and adaptation**.

#### Algebraic statistics and higher-order moments

Second-order statistics such as covariance cannot represent every higher-order dependency. Tensor moments and polynomial statistical models may expose latent semantic interactions that only appear jointly.

A useful experiment would compare ordinary feature/embedding statistics with third- or higher-order moments on a tightly controlled task such as action–record–date disambiguation. The higher-order method survives only if it discovers structure that materially improves held-out behaviour.

#### Bayesian structured inference

Instead of a single score for each candidate, Ω may place a posterior distribution over coherent global sections or semantic structures:

\[
p(s\mid x,\mathcal C)
\]

for utterance \(x\), context \(\mathcal C\) and coherent semantic section \(s\).

This could integrate context, prior record knowledge and correction history while representing uncertainty over complete interpretations. Approximate inference is acceptable only when its approximation error and computational cost are measurable.

#### Energy-based structured models

Some useful compatibility relations may be easy to express as an energy

\[
E(x,s)
\]

even when a fully normalized probability model is awkward. Energy-based experiments may therefore model whole semantic configurations without forcing every dependency into a simple local factorisation.

They must still provide calibrated decision behaviour before affecting whether Ayana states a reading, offers “or”, or asks.

#### Information-geometric inference

If Ω learns distributions rather than only scalar weights, parameter updates may be studied on the statistical manifold itself. Fisher geometry, natural gradients or related intrinsic updates are interesting only if they produce more stable learning, better calibration or faster adaptation from corrections.

#### Conformal prediction

Conformal methods are interesting because the product decision is naturally set-valued: Ayana may state one meaning, show an alternative, or ask.

Rather than interpreting a softmax number as a guarantee, a conformal experiment can build a prediction set of meanings or actions with an empirical coverage target under explicit assumptions. Its value would be a better-calibrated boundary between confident execution and asking the person.

#### Hierarchical and nonparametric Bayesian methods

A person's language and records evolve. A hierarchical or nonparametric model could share statistical strength across common language while allowing person-specific patterns or latent semantic clusters to emerge without fixing their number prematurely.

The experiment must remain local-first and bounded. An elegant infinite model that cannot be approximated compactly on-device is not a production candidate.

#### Topological statistics

Ω5 studies persistence of meanings under perturbation. Ω7 may combine that persistence with probability: for example, estimate whether a semantic component is both long-lived under perturbation and statistically well supported.

This must beat simpler combinations such as “posterior × persistence score” before a more sophisticated topological-statistical model is justified.

#### Optimal-transport statistics

Where Ω compares distributions over semantic features, records or sections, Wasserstein geometry may be a more faithful discrepancy than cosine or pointwise distance. This should be tested especially on partial or reordered matches where mass must move between related semantic roles.

### Topological stability

The existing QA already creates meaning-preserving rewrites: case changes, punctuation, fillers, number words, dictation forms, made-up world words, terse/sparse forms and slips.

Ω5 turns that strength into a filtration of nearby utterances. At increasing perturbation radius, it tracks the semantic components that persist. The first implementation should prefer the simplest useful topology—likely connected-component / 0-dimensional persistence—before higher-dimensional invariants.

A robust meaning should survive a broad neighbourhood of ordinary perturbations. A transient reading should not receive confidence merely because two scores happen to be far apart on one exact string.

### Geometries for later experiments

Information, differential, Wasserstein, hyperbolic and spectral geometry remain explicit research directions, not forgotten ideas. Tensor manifolds and statistical manifolds now provide additional concrete objects on which these geometries may act.

They are intentionally delayed because Ω first needs meaningful semantic objects on which geometry can act. Geometry applied too early would measure artifacts of the representation rather than language.

The order is therefore: **semantics first, geometry second**.

### The combined research architecture

The ambitious form of Ω is now:

\[
\text{sheaf structure}
+
\text{categorical composition}
+
\text{nonlinear tensor algebra}
+
\text{algebraic constraints}
+
\text{advanced statistical inference},
\]

with tropical/min-plus methods providing efficient projections where that projection can be defined honestly.

This is a research architecture, not a requirement that every term appear in the production parser. The production reader may use only a strict subset. The criterion is always the same: **does the construction materially improve natural-language understanding, robustness, uncertainty, adaptation or computational efficiency?**

## Part 5.3: Engineering and architecture

### The boundary

Ω must implement the same application-layer contract as every other reader:

    read(text, context, options) -> LineReading

The rest of Ayana must not know whether meaning came from rules, a lattice or Ω.

The intended isolation is:

    rules -------\
    lattice ------> ReaderEngine -> existing application and UI
    omega --------/

Ω-specific implementation belongs under:

    src/application/reader/omega/

No Ω mathematics belongs in the data layer, domain persistence or presentation layer.

### Reuse observations, not conclusions

Practical Dijkstra already contains valuable language engineering: tokenization, spacing repair, date/time recognition, amounts, word forms, names, phonetic/spelling matching, the records index and compact word meaning data.

Ω should reuse these as **observations** wherever their semantics are neutral. It should not inherit lattice costs or frame conclusions merely to save work.

The desired eventual split is:

    neutral language observations
              |
              +--> Practical Dijkstra: weighted pieces and paths
              |
              +--> Ayana Ω: local semantic sections and gluing

Do not perform that refactor speculatively. Extract a neutral observation only when Ω actually needs it and the extraction removes duplication or coupling.

### Explainability is a proof object

An Ω explanation should eventually contain enough structure to reconstruct why the result exists:

- the regions used;
- the local sections considered;
- the evidence supporting them;
- the restriction/compatibility relations;
- the global section selected or the family left ambiguous;
- any obstruction certificate;
- any projection used for fast inference.

A prose sentence may be rendered for the UI, but the source explanation is structured data.

### Research and production gates

There are two gates.

**Research gate:** mathematically correct objects and laws; deterministic execution; no uncontrolled combinatorial explosion on the research corpus; a demonstrated NLP capability.

**Production gate:** the existing full reader quality measures plus practical latency, memory and bundle-size constraints. No slower budget is accepted merely because the mathematics is richer without an explicit product reason.

The current lattice performance tests remain the production reference until a later documented decision changes them.

### Evaluation discipline

The existing labelled corpus, generated rewrites, details checks, record-resolution tests and performance harness remain the baseline.

The blind held-out sets stay untouched during Ω0–Ω7. Development may use the existing non-held-out material plus small hand-proved mathematical examples. Ω8 is the designated comparative evaluation.

Practical Dijkstra is compared by:

- kind correctness;
- right reading among guess/alternative;
- ambiguity behaviour;
- extracted details;
- record resolution;
- robustness under rewrites;
- calibration/stability;
- latency and memory;
- and **new capabilities**, such as a correct invariant consequence without a full parse or an explicit structural obstruction.

## Part 5.4: Implementation programme

### Ω0 — formal semantics

**Objective:** define the objects later mathematics will operate on before writing another parser.

Built in this phase:

- token regions as half-open intervals;
- semantic sorts for Ayana's bounded executable universe;
- atomic meanings and record references;
- a small typed domain algebra of semantic morphisms;
- typed composition with runtime validation;
- deterministic semantic identity;
- local semantic sections with evidence confined to their own region;
- unit laws for the above;
- this authoritative programme.

Not built in Ω0:

- no new ReaderEngine;
- no production reader switch;
- no gluing;
- no cohomology;
- no algebraic solver;
- no tropical projection;
- no probability model;
- no persistence;
- no user-visible behaviour change.

The deliberately small implementation lives in `src/application/reader/omega/semantics.ts`. Its purpose is to prevent later phases from inventing incompatible semantic representations ad hoc.

### Ω1 — finite sheaf engine

Define a cover of an utterance, local section families, restrictions, overlap compatibility, global sections and minimal obstruction certificates.

Required laws:

- restriction identity;
- restriction composition;
- gluing soundness;
- finite gluing completeness;
- determinism;
- stable canonical ordering/identity.

Required demonstration: local pieces that are individually sensible but globally incompatible must be distinguishable from an utterance with two coherent global meanings.

### Ω2 — compositional semantic algebra

Make typed semantic composition the normal construction path. Extend the seed signatures only from demonstrated Ayana language.

Required demonstration: composition generalises across unseen world words and rejects a materially useful class of impossible attachments without phrase-specific rules.

### Ω3 — executable Ω reader

Add `omegaEngine` beside `rulesEngine` and `latticeEngine`, adapt coherent global sections to existing `LineReading`, and expose Ω in the Settings experiment switch.

No default change. Practical Dijkstra remains default until the full evidence gate is passed.

### Ω4 — tropical projection

Define an honest projection/valuation from appropriate rich semantic constraints to min-plus inference. Reuse Practical Dijkstra machinery where it is the cleanest implementation.

Required demonstration: the projected solver agrees with direct finite semantics on its declared domain and materially improves runtime.

### Ω5 — semantic persistence

Build perturbation neighbourhoods from the existing metamorphic rewrite machinery and measure persistence of semantic components.

Required demonstration: persistence predicts correctness/fragility or improves the decision to ask/show an alternative better than present entropy/margin signals.

### Ω6 — algebraic and nonlinear tensor semantics

Encode a bounded semantic problem algebraically and test tensor representations of genuinely multi-way semantic relations.

Experiments may include:

- Boolean or polynomial compatibility systems;
- elimination and decomposition;
- higher-order semantic tensors;
- tensor networks or low-rank factorisations;
- polynomial maps or algebraic constraints over tensor coordinates;
- interaction with the categorical semantic algebra.

Required demonstration: at least one of the following must beat a simpler baseline—derive a useful necessary consequence without full commitment; recover a multi-way relation ordinary representations miss; improve disambiguation/details/record resolution; or preserve such a gain with a factorisation small enough to remain a credible production candidate.

### Ω7 — advanced statistical inference, geometry and context

Run focused, independent experiments over the semantic objects established earlier.

Candidate statistical experiments:

- algebraic statistics and higher-order moments;
- Bayesian structured inference over global sections;
- energy-based structured models;
- information-geometric / natural-gradient learning;
- conformal prediction sets for state / alternative / ask decisions;
- hierarchical or nonparametric Bayesian adaptation;
- topological statistics over persistent meanings;
- optimal-transport statistics over semantic distributions.

Candidate geometric/context experiments:

- differential sensitivity;
- Wasserstein geometry;
- hyperbolic hierarchy;
- spectral context;
- tensor-manifold geometry where Ω6 provides a meaningful tensor object.

Higher-category and homotopy/type-theoretic experiments may enter here only with a concrete problem.

Each experiment gets its own simpler baseline, held-out metric, computational budget and deletion criterion. No experiment becomes a dependency merely because another Ω experiment uses it. The blind Ω8 set remains untouched.

### Ω8 — blind comparison and production decision

Only here expose the untouched blind evaluation sets to Ω.

Compare Rules, Practical Dijkstra and Ω on every established measure plus Ω's new capabilities. Then run comprehensive application QA and the production performance suite.

Ω becomes the default only if the evidence shows a material NLP advantage and its complexity is justified. Otherwise it remains an experiment and its useful pieces may be folded selectively into the simpler reader.

## Part 5.5: Ω0 implementation record

### Audit

The baseline already isolates reader implementations behind `ReaderEngine`. Practical Dijkstra lives mainly in `src/application/reader/`; its language recognition, ranking, learning and record matching are separated enough that Ω can grow beside it. The application and UI consume `LineReading`, so Ω does not require a domain, storage or presentation rewrite.

The existing tests already provide strong experimental discipline: labelled and blind sets, metamorphic rewrites, details, record resolution, architecture checks and per-keystroke performance.

### Decisions made

1. **Do not wire an Ω engine in Ω0.** There is not yet a semantics capable of reading a sentence; exposing a fake engine would create pressure to fill the gap with ad-hoc rules.
2. **Use typed semantic terms as the common substrate.** This gives category-theoretic composition a concrete executable meaning immediately without requiring a category library or abstraction layer.
3. **Represent spans independently of lattice costs.** Regions are neutral half-open token intervals so sheaf restrictions can later operate on them without inheriting the old scoring ontology.
4. **Evidence is local and human-readable.** A local section may cite only evidence lying inside its region. This is an early structural guard against explanations that smuggle in unrelated context.
5. **Keep the signature small.** Ω0 contains only enough morphisms to establish the formalism. New morphisms are added from real language cases, not imagined completeness.
6. **Export the foundation through the reader module, but change no runtime selection.** QA and later phases can use the semantics while production behaviour remains identical.

### Exit criteria

Ω0 is complete when:

- TypeScript accepts the semantic foundation;
- its focused tests pass;
- the existing application build/tests do not regress;
- the experimental branch differs from Practical Dijkstra only by Ω documentation/foundation work;
- no production reader behaviour has changed.

Every later phase must add its own implementation record below this one or amend the relevant section above before it is considered complete.

### Programme amendment after Ω0: tensors and advanced statistics

After Ω0, the research programme was expanded without changing runtime code.

The amendment records two additional directions:

1. **Nonlinear / algebraic tensor semantics.** Tensors are treated as possible carriers of multi-way semantic information, not as an excuse to reduce language to linear vector arithmetic. The programme explicitly distinguishes multilinear tensor contraction from genuinely richer composition through polynomial maps, algebraic constraints, tensor algebras, tensor networks, nonlinear tensor manifolds and categorical/operadic structure.
2. **Advanced statistical inference.** Practical Dijkstra's structured likelihood, calibration and entropy remain baselines. Ω may experiment with algebraic statistics, higher-order moments, Bayesian structured inference, energy-based models, conformal prediction, hierarchical/nonparametric Bayes, topological statistics and optimal-transport statistics.

Both directions inherit the same production rule as every other Ω construction: they survive only when they create a measurable NLP capability or quality gain that justifies their complexity and resource cost.



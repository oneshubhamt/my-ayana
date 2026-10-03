import { DECISION, HAND_SET, type Feature, type Weights } from "./costs";
import { FRAMES, type ReadKind } from "./frames";
import { chancesOf, movesOf, walk, type Moves } from "./rank";
import type { ReaderContext } from "../reading/reading";
import { scan, type Lattice } from "./scan";

/**
 * Learning the cost table (PARSER.md, "Learning the cost table"). A reading's cost is the sum of
 * its features' weights, and a kind's probability is e^(−its cheapest reading's cost / T) over the
 * sum for every kind: a log-linear model, whose weights can be fitted to labelled lines by making
 * their right kinds as probable as possible (maximum likelihood).
 *
 * - **The hand-set table is the prior.** Each weight is pulled back toward its hand-set value
 *   (L2, a Gaussian prior centred on it), so a few lines can't overturn a reason written down, and
 *   a feature the lines never tell apart keeps the value it was given.
 * - **Every cost stays a cost**: no weight goes below zero.
 * - **Only what the labels speak to is learned.** A line's labels say what kind it is: they teach
 *   the weights the frames add (what each kind makes of a line), not the scanners' (whether "8" is
 *   an hour, whether "bought" is the app's word), which decide the details and stay as reasoned.
 * - **A line may be several kinds** (a plan, or a to-do): its likelihood is the probability of
 *   all its right kinds together, so learning never forces one of two right answers over the other.
 *   (An even split between them as the target was tried: it lost lines and offered the "or" on
 *   clear ones. Whether to offer the "or" is the decision's to make, from the entropy.)
 * - **Each kind's best reading may change as the weights do** (it is the cheapest path), so the
 *   likelihood is piecewise smooth; the gradient on each piece is the expected feature counts of
 *   the right kinds less those of all kinds, and descent follows it.
 *
 * Learning runs offline, in the tests and in `qa/learn.mjs`; the app ships the table it found.
 * The same code will adapt the table to your corrections, when you switch that on (phase 8).
 */

/** A labelled line, scanned once, with each frame's moves laid out: only the weights change while learning. */
export interface Example {
    readonly text: string;
    readonly lattice: Lattice;
    readonly moves: readonly Moves[];
    /** The kinds it may rightly be, among those the model reads. */
    readonly kinds: readonly ReadKind[];
    /** How much it counts, so the lines learned from stand for how people really write (1 if not said). */
    readonly weight?: number;
}

const MODEL_KINDS = new Set<ReadKind>(FRAMES.map((frame) => frame.kind));

/** A labelled line as an example, or undefined if none of its right kinds is one the model reads. */
export function exampleOf(text: string, kinds: readonly string[], context: ReaderContext, weight?: number): Example | undefined {
    const right = kinds.filter((kind): kind is ReadKind => MODEL_KINDS.has(kind as ReadKind));
    if (!right.length) return undefined;
    const lattice = scan(text, context);
    if (!lattice.tokens.length) return undefined;
    return { text, lattice, moves: FRAMES.map((frame) => movesOf(lattice, frame)), kinds: right, ...(weight !== undefined ? { weight } : {}) };
}

/** The model's view of an example under a table: each kind's probability and its best reading's features. */
function predict(example: Example, weights: Weights, temperature: number = DECISION.temperature) {
    return chancesOf(FRAMES.map((frame, index) => walk(example.moves[index] ?? [], example.lattice, frame, weights)), temperature);
}

export interface Fitness {
    /** The mean negative log-likelihood of the right kinds, plus the prior's penalty. */
    readonly loss: number;
    /** The mean negative log-likelihood alone, in nats: how surprised the model is by the labels. */
    readonly surprise: number;
    readonly gradient: Readonly<Record<Feature, number>>;
}

const FEATURES = Object.keys(HAND_SET) as Feature[];

/** The scanners' features: how a line's words are read. Every other feature is a frame's. */
const READING = /^(?:word|filler|mark|cue|when|time|slip|respelled|span|duration|amount|quantity|name|reference|contact|record|shape)(?:\.|$)/;

/** Whether the kind labels can teach a feature's weight: the frames' features, not the scanners'. */
export const learnable = (feature: Feature): boolean => feature === "mark.list" || !READING.test(feature);
const zeros = () => Object.fromEntries(FEATURES.map((feature) => [feature, 0])) as Record<Feature, number>;

/** The loss and its gradient, over examples, for a table: what descent follows. */
export function fitness(examples: readonly Example[], weights: Weights, options: { readonly prior?: Weights; readonly strength?: number; readonly temperature?: number; readonly split?: boolean } = {}): Fitness {
    const { prior = HAND_SET, strength = 0, temperature = DECISION.temperature, split = false } = options;
    const gradient = zeros();
    let surprise = 0;
    let counted = 0;
    for (const example of examples) {
        const kinds = predict(example, weights, temperature);
        const right = kinds.filter((each) => example.kinds.includes(each.kind));
        if (!right.length) continue;
        const share = example.weight ?? 1;
        counted += share;
        if (split && right.length > 1) {
            // A line that may rightly be either kind: the probability is wanted split between them, the likelier label more
            // (two thirds and one third for two), so the model learns when to be unsure and the "or" follows. The cross-entropy
            // −Σ q·log p, and its gradient (Σ_right q·n − Σ_all p·n) / T.
            const ranks = right.map((each) => example.kinds.length - example.kinds.indexOf(each.kind));
            const total = ranks.reduce((sum, rank) => sum + rank, 0);
            right.forEach((each, at) => {
                const wanted = (ranks[at] ?? 0) / total;
                surprise -= share * wanted * Math.log(Math.max(each.probability, 1e-300));
                for (const feature of each.best.features) gradient[feature] += (share * wanted) / temperature;
            });
            for (const each of kinds) for (const feature of each.best.features) gradient[feature] -= (share * each.probability) / temperature;
            continue;
        }
        // −log Σ_right p, and its gradient ∂/∂w = (Σ_right q·n − Σ_all p·n) / T: n a reading's count of
        // each feature, q its probability among the right kinds alone.
        const mass = Math.max(right.reduce((sum, each) => sum + each.probability, 0), 1e-300);
        surprise -= share * Math.log(mass);
        for (const each of right) for (const feature of each.best.features) gradient[feature] += (share * each.probability) / mass / temperature;
        for (const each of kinds) for (const feature of each.best.features) gradient[feature] -= (share * each.probability) / temperature;
    }
    const lines = Math.max(counted, 1);
    let penalty = 0;
    for (const feature of FEATURES) {
        gradient[feature] = learnable(feature) ? gradient[feature] / lines : 0;
        const away = weights[feature] - prior[feature];
        penalty += strength * away * away;
        gradient[feature] += 2 * strength * away;
    }
    return { loss: surprise / lines + penalty, surprise: surprise / lines, gradient };
}

export interface FitOptions {
    /** The table learning starts from and is pulled back toward: the hand-set one. */
    readonly prior?: Weights;
    /** How hard each weight is pulled back toward the prior (λ in λ·Σ(w − prior)²). */
    readonly strength?: number;
    readonly temperature?: number;
    readonly rounds?: number;
    readonly rate?: number;
    /** Lines that may rightly be either of two kinds are learned as split between them, not as either. */
    readonly split?: boolean;
}

/**
 * The table that makes the examples' right kinds likeliest, near the prior: projected gradient
 * descent (Adam's steps, every weight kept at zero or more), over every example at once, so the
 * same examples always give the same table.
 */
export function fit(examples: readonly Example[], options: FitOptions = {}): Weights {
    const { prior = HAND_SET, strength = 0.01, temperature = DECISION.temperature, rounds = 120, rate = 0.05, split = false } = options;
    const weights = { ...prior } as Record<Feature, number>;
    const first = zeros();
    const second = zeros();
    const [beta1, beta2] = [0.9, 0.999];
    for (let round = 1; round <= rounds; round += 1) {
        const { gradient } = fitness(examples, weights, { prior, strength, temperature, split });
        for (const feature of FEATURES) {
            const g = gradient[feature];
            first[feature] = beta1 * first[feature] + (1 - beta1) * g;
            second[feature] = beta2 * second[feature] + (1 - beta2) * g * g;
            const step = (rate * (first[feature] / (1 - beta1 ** round))) / (Math.sqrt(second[feature] / (1 - beta2 ** round)) + 1e-8);
            weights[feature] = Math.max(0, weights[feature] - step);
        }
    }
    // Rounded, so the table reads as numbers a person can weigh.
    for (const feature of FEATURES) weights[feature] = Math.round(weights[feature] * 100) / 100;
    return weights;
}

/**
 * One cost table for every example, or each example's own: out of fold, each fold's lines are read
 * by the table that never saw them.
 */
export type Tables = Weights | ((example: Example) => Weights);
const tableOf = (tables: Tables, example: Example): Weights => (typeof tables === "function" ? tables(example) : tables);

/** How surprised the tables are by the examples' labels at a temperature: nats a line, each line by its share. */
export function surpriseOf(examples: readonly Example[], tables: Tables, temperature: number = DECISION.temperature): number {
    if (typeof tables !== "function") return fitness(examples, tables, { temperature }).surprise;
    let total = 0;
    let shares = 0;
    for (const example of examples) {
        const share = example.weight ?? 1;
        total += share * fitness([example], tables(example), { temperature }).surprise;
        shares += share;
    }
    return shares ? total / shares : 0;
}

/**
 * Temperature scaling: the temperature at which the examples' right kinds are likeliest, with the
 * tables fixed. A golden-section search: the likelihood has one peak in T.
 */
export function fitTemperature(examples: readonly Example[], tables: Tables, low = 0.1, high = 3): number {
    const surprise = (temperature: number) => surpriseOf(examples, tables, temperature);
    const ratio = (Math.sqrt(5) - 1) / 2;
    let [a, b] = [low, high];
    let c = b - ratio * (b - a);
    let d = a + ratio * (b - a);
    let [fc, fd] = [surprise(c), surprise(d)];
    while (b - a > 0.005) {
        if (fc < fd) { [b, d, fd] = [d, c, fc]; c = b - ratio * (b - a); fc = surprise(c); }
        else { [a, c, fc] = [c, d, fd]; d = a + ratio * (b - a); fd = surprise(d); }
    }
    return Math.round(((a + b) / 2) * 100) / 100;
}

export interface Calibration {
    /** Expected calibration error: how far, on average over lines, the bar's confidence is from how often it is right. */
    readonly error: number;
    /** Per band of confidence: lines, mean confidence, and how many were right. */
    readonly bands: readonly { readonly from: number; readonly lines: number; readonly confidence: number; readonly right: number }[];
}

/** How well the guess's probability matches how often the guess is right, in ten bands of confidence. */
export function calibration(examples: readonly Example[], tables: Tables, temperature: number = DECISION.temperature, count = 10): Calibration {
    const bands = Array.from({ length: count }, (_, index) => ({ from: index / count, lines: 0, confidence: 0, right: 0 }));
    for (const example of examples) {
        const [guess] = predict(example, tableOf(tables, example), temperature);
        if (!guess) continue;
        const band = bands[Math.min(count - 1, Math.floor(guess.probability * count))];
        if (!band) continue;
        band.lines += 1;
        band.confidence += guess.probability;
        band.right += example.kinds.includes(guess.kind) ? 1 : 0;
    }
    const total = bands.reduce((sum, band) => sum + band.lines, 0) || 1;
    const error = bands.reduce((sum, band) => sum + (band.lines ? Math.abs(band.confidence - band.right) : 0), 0) / total;
    return { error, bands: bands.map((band) => ({ ...band, confidence: band.lines ? band.confidence / band.lines : 0 })) };
}

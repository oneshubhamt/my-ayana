import { costOf, DECISION, WEIGHTS, type Feature, type Weights } from "./costs";
import { stepFeatures, type Frame, type ReadKind } from "./frames";
import type { Lattice, Piece } from "./scan";

/**
 * Stage 3: one ranking. Each frame is walked along the lattice twice: the Viterbi pass (the
 * tropical semiring: costs add along a path, the smaller wins between paths) finds its cheapest
 * reading, and the forward pass (the log semiring: add, then log-sum-exp) totals every reading
 * it accepts. Readings' probabilities are e^(−cost / temperature); their entropy says how sure
 * the reader is.
 */

/** A frame's walk keeps marks: whether its lead piece has come, and which of its (at most two) needed pieces have. */
const STATES = 8;
const LEAD = 4;
const ALL_NEEDS = (frame: Frame) => (1 << (frame.needs?.length ?? 0)) - 1;

interface Step {
    readonly next: number;
    readonly piece: Piece;
    /** What reading the piece here says about the line: the features its cost is the sum of. */
    readonly features: readonly Feature[];
}

/**
 * The moves a frame allows from each point and state: the automaton laid over the lattice. They
 * carry features, not costs, so the same moves can be weighed by any table (`walk`).
 */
export type Moves = readonly (readonly Step[])[];

export function movesOf(lattice: Lattice, frame: Frame): Moves {
    const n = lattice.tokens.length;
    const moves: Step[][] = Array.from({ length: (n + 1) * STATES }, () => []);
    for (let point = 0; point < n; point += 1) {
        for (const piece of lattice.from[point] ?? []) {
            const used = frame.use(piece);
            if (!used) continue;
            const met = (frame.needs ?? []).reduce((bits, need, index) => (need(piece) ? bits | (1 << index) : bits), 0);
            // What the piece says before the lead and after it (see stepFeatures), and whether it is the lead: asked once, not per state.
            const before = stepFeatures(frame, piece, false, used) ?? [];
            const after = stepFeatures(frame, piece, true, used) ?? [];
            const leads = Boolean(frame.lead?.(piece));
            for (let state = 0; state < STATES; state += 1) {
                const led = Boolean(state & LEAD);
                const next = state | met | (!led && leads ? LEAD : 0);
                moves[point * STATES + state]?.push({ next: piece.to * STATES + next, piece, features: led ? after : before });
            }
        }
    }
    return moves;
}

const startOf = (frame: Frame) => (frame.lead ? 0 : LEAD);
const accepting = (lattice: Lattice, frame: Frame) => lattice.tokens.length * STATES + LEAD + ALL_NEEDS(frame);

export interface FramePath {
    readonly frame: Frame;
    /** The lattice the reading walks: the line as typed, or as it may have been meant (respell.ts). */
    readonly lattice: Lattice;
    readonly cost: number;
    readonly pieces: readonly Piece[];
    /** Every feature along the reading, the frame's own first: its cost is their weights' sum. */
    readonly features: readonly Feature[];
}

/** The Viterbi pass: a frame's cheapest reading of the line, or none if the frame can't read it. */
export function cheapest(lattice: Lattice, frame: Frame, weights: Weights = WEIGHTS): FramePath | undefined {
    if (!lattice.tokens.length) return undefined;
    return walk(movesOf(lattice, frame), lattice, frame, weights);
}

/** The Viterbi pass over moves already laid out, weighed by a table. */
export function walk(moves: Moves, lattice: Lattice, frame: Frame, weights: Weights = WEIGHTS): FramePath | undefined {
    if (!lattice.tokens.length) return undefined;
    // The eight states at a point share each piece's features, so each is weighed once.
    const weighed = new Map<readonly Feature[], number>();
    const weigh = (features: readonly Feature[]) => {
        let cost = weighed.get(features);
        if (cost === undefined) weighed.set(features, (cost = costOf(features, weights)));
        return cost;
    };
    const best = new Array<number>(moves.length).fill(Infinity);
    const back = new Array<Step | undefined>(moves.length).fill(undefined);
    const from = new Array<number>(moves.length).fill(-1);
    best[startOf(frame)] = 0;
    // Points only go forward, so one pass in order of position settles every state.
    for (let at = 0; at < moves.length; at += 1) {
        const here = best[at] ?? Infinity;
        if (here === Infinity) continue;
        for (const step of moves[at] ?? []) {
            const cost = here + weigh(step.features);
            if (cost < (best[step.next] ?? Infinity)) { best[step.next] = cost; back[step.next] = step; from[step.next] = at; }
        }
    }
    const end = accepting(lattice, frame);
    if ((best[end] ?? Infinity) === Infinity) return undefined;
    const pieces: Piece[] = [];
    const features: Feature[] = [];
    for (let at = end; at !== startOf(frame) && back[at]; at = from[at] ?? -1) {
        pieces.unshift((back[at] as Step).piece);
        features.unshift(...(back[at] as Step).features);
    }
    return { frame, lattice, cost: (best[end] ?? 0) + costOf([frame.base], weights), pieces, features: [frame.base, ...features] };
}

const logAdd = (a: number, b: number) => a === -Infinity ? b : b === -Infinity ? a : Math.max(a, b) + Math.log1p(Math.exp(-Math.abs(a - b)));

/** The forward pass: log of the total probability weight of every reading a frame accepts. */
export function totalWeight(lattice: Lattice, frame: Frame, temperature: number = DECISION.temperature, weights: Weights = WEIGHTS): number {
    if (!lattice.tokens.length) return -Infinity;
    const moves = movesOf(lattice, frame);
    const weight = new Array<number>(moves.length).fill(-Infinity);
    weight[startOf(frame)] = 0;
    for (let at = 0; at < moves.length; at += 1) {
        const here = weight[at] ?? -Infinity;
        if (here === -Infinity) continue;
        for (const step of moves[at] ?? []) weight[step.next] = logAdd(weight[step.next] ?? -Infinity, here - costOf(step.features, weights) / temperature);
    }
    return (weight[accepting(lattice, frame)] ?? -Infinity) - costOf([frame.base], weights) / temperature;
}

export interface KindChance {
    readonly kind: ReadKind;
    readonly probability: number;
    /** The cheapest reading of this kind, with the frame that gave it. */
    readonly best: FramePath;
}

/**
 * Every kind the line could be, likeliest first. Each kind is scored by its cheapest reading,
 * and the scores become probabilities, e^(−cost / temperature) over their sum.
 *
 * Why the cheapest reading and not the forward total: the same reading can be built from pieces
 * in several equivalent ways (a word as itself, or as a cue over the same word; "friday 8pm" as one
 * piece or two). Summing every path counts such a reading several times, so kinds with more
 * equivalent spellings would look likelier than they are. Scoring each kind by its best reading
 * counts each once. The forward total (`totalWeight`) stays, to show the difference.
 */
export function chances(lattice: Lattice, frames: readonly Frame[], temperature: number = DECISION.temperature, weights: Weights = WEIGHTS): KindChance[] {
    return chancesOf(frames.map((frame) => cheapest(lattice, frame, weights)), temperature);
}

/** The same, from each frame's cheapest reading already found. */
export function chancesOf(paths: readonly (FramePath | undefined)[], temperature: number = DECISION.temperature): KindChance[] {
    const byKind = new Map<ReadKind, FramePath>();
    for (const best of paths) {
        if (!best) continue;
        const current = byKind.get(best.frame.kind);
        if (!current || best.cost < current.cost) byKind.set(best.frame.kind, best);
    }
    const scores = [...byKind.entries()].map(([kind, best]) => ({ kind, best, score: -best.cost / temperature }));
    const total = scores.reduce((sum, entry) => logAdd(sum, entry.score), -Infinity);
    return scores
        .map(({ kind, best, score }) => ({ kind, probability: Math.exp(score - total), best }))
        .sort((a, b) => b.probability - a.probability || a.best.cost - b.best.cost);
}

/** How spread the top readings are, from 0 (one is certain) to 1 (all equally likely). */
export function spread(probabilities: readonly number[], top: number = 3): number {
    const head = probabilities.slice(0, top);
    const sum = head.reduce((total, p) => total + p, 0);
    if (head.length < 2 || sum <= 0) return 0;
    const entropy = head.reduce((total, p) => (p > 0 ? total - (p / sum) * Math.log2(p / sum) : total), 0);
    return entropy / Math.log2(head.length);
}

/**
 * How unsure the reader is, in bits: the Shannon entropy of the top readings, renormalised. One
 * bit is a fair coin toss between two readings, whatever else is barely possible; log₂ 3 is three
 * equally likely. Unlike `spread`, a third reading close to impossible doesn't dilute a two-way toss.
 */
export function uncertainty(probabilities: readonly number[], top: number = 3): number {
    const head = probabilities.slice(0, top);
    const sum = head.reduce((total, p) => total + p, 0);
    if (head.length < 2 || sum <= 0) return 0;
    return head.reduce((total, p) => (p > 0 ? total - (p / sum) * Math.log2(p / sum) : total), 0);
}

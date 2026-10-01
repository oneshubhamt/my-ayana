import type { CaptureKind } from "../capture";
import { costOf, DECISION } from "./costs";
import { beforeLead, type Frame } from "./frames";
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
const LATE = costOf(["lead.late"]);
const ALL_NEEDS = (frame: Frame) => (1 << (frame.needs?.length ?? 0)) - 1;

interface Step {
    readonly next: number;
    readonly piece: Piece;
    readonly cost: number;
}

/** The moves a frame allows from each point and state: the automaton laid over the lattice. */
function steps(lattice: Lattice, frame: Frame): Step[][] {
    const n = lattice.tokens.length;
    const moves: Step[][] = Array.from({ length: (n + 1) * STATES }, () => []);
    for (let point = 0; point < n; point += 1) {
        for (const piece of lattice.from[point] ?? []) {
            const features = frame.use(piece);
            if (!features) continue;
            const cost = costOf(features);
            const met = (frame.needs ?? []).reduce((bits, need, index) => (need(piece) ? bits | (1 << index) : bits), 0);
            for (let state = 0; state < STATES; state += 1) {
                // Before its lead, days, times, punctuation and words without content are free; any other piece costs more.
                let next = state | met;
                let extra = 0;
                if (!(state & LEAD)) {
                    if (frame.lead?.(piece)) next |= LEAD;
                    else if (!beforeLead(piece)) extra = LATE;
                }
                moves[point * STATES + state]?.push({ next: piece.to * STATES + next, piece, cost: cost + extra });
            }
        }
    }
    return moves;
}

const startOf = (frame: Frame) => (frame.lead ? 0 : LEAD);
const accepting = (lattice: Lattice, frame: Frame) => lattice.tokens.length * STATES + LEAD + ALL_NEEDS(frame);

export interface FramePath {
    readonly frame: Frame;
    readonly cost: number;
    readonly pieces: readonly Piece[];
}

/** The Viterbi pass: a frame's cheapest reading of the line, or none if the frame can't read it. */
export function cheapest(lattice: Lattice, frame: Frame): FramePath | undefined {
    if (!lattice.tokens.length) return undefined;
    const moves = steps(lattice, frame);
    const best = new Array<number>(moves.length).fill(Infinity);
    const back = new Array<Step | undefined>(moves.length).fill(undefined);
    const from = new Array<number>(moves.length).fill(-1);
    best[startOf(frame)] = 0;
    // Points only go forward, so one pass in order of position settles every state.
    for (let at = 0; at < moves.length; at += 1) {
        const here = best[at] ?? Infinity;
        if (here === Infinity) continue;
        for (const step of moves[at] ?? []) {
            const cost = here + step.cost;
            if (cost < (best[step.next] ?? Infinity)) { best[step.next] = cost; back[step.next] = step; from[step.next] = at; }
        }
    }
    const end = accepting(lattice, frame);
    if ((best[end] ?? Infinity) === Infinity) return undefined;
    const pieces: Piece[] = [];
    for (let at = end; at !== startOf(frame) && back[at]; at = from[at] ?? -1) pieces.unshift((back[at] as Step).piece);
    return { frame, cost: (best[end] ?? 0) + costOf([frame.base]), pieces };
}

const logAdd = (a: number, b: number) => a === -Infinity ? b : b === -Infinity ? a : Math.max(a, b) + Math.log1p(Math.exp(-Math.abs(a - b)));

/** The forward pass: log of the total probability weight of every reading a frame accepts. */
export function totalWeight(lattice: Lattice, frame: Frame, temperature: number = DECISION.temperature): number {
    if (!lattice.tokens.length) return -Infinity;
    const moves = steps(lattice, frame);
    const weight = new Array<number>(moves.length).fill(-Infinity);
    weight[startOf(frame)] = 0;
    for (let at = 0; at < moves.length; at += 1) {
        const here = weight[at] ?? -Infinity;
        if (here === -Infinity) continue;
        for (const step of moves[at] ?? []) weight[step.next] = logAdd(weight[step.next] ?? -Infinity, here - step.cost / temperature);
    }
    return (weight[accepting(lattice, frame)] ?? -Infinity) - costOf([frame.base]) / temperature;
}

export interface KindChance {
    readonly kind: CaptureKind;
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
export function chances(lattice: Lattice, frames: readonly Frame[], temperature: number = DECISION.temperature): KindChance[] {
    const byKind = new Map<CaptureKind, FramePath>();
    for (const frame of frames) {
        const best = cheapest(lattice, frame);
        const current = byKind.get(frame.kind);
        if (best && (!current || best.cost < current.cost)) byKind.set(frame.kind, best);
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

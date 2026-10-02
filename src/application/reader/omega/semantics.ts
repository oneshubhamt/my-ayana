/**
 * Ayana Ω, phase Ω0: the formal semantic vocabulary.
 *
 * This file deliberately contains no parser and no scores. It defines the small language in
 * which later Ω phases can state local meanings, restrictions, composition and global sections.
 * A mathematical construction earns runtime use only after an experiment shows an NLP capability
 * or measurable improvement that a simpler construction does not provide.
 */

export const OMEGA_SORTS = [
    "thing", "person", "place", "plan", "task", "expense", "payable", "note", "rhythm",
    "journey", "document", "date", "date-span", "time", "duration", "amount", "quantity",
    "text", "action",
] as const;

export type OmegaSort = typeof OMEGA_SORTS[number];
export type OmegaEntitySort = Extract<OmegaSort,
    "thing" | "person" | "place" | "plan" | "task" | "expense" | "payable" |
    "note" | "rhythm" | "journey" | "document"
>;

export interface OmegaRegion {
    /** Half-open token coordinates: [from, to). */
    readonly from: number;
    readonly to: number;
}

export function region(from: number, to: number): OmegaRegion {
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to <= from) {
        throw new RangeError("Invalid Ω region [" + from + ", " + to + ")");
    }
    return { from, to };
}

export function containsRegion(whole: OmegaRegion, part: OmegaRegion): boolean {
    return whole.from <= part.from && part.to <= whole.to;
}

export function overlapRegion(a: OmegaRegion, b: OmegaRegion): OmegaRegion | undefined {
    const from = Math.max(a.from, b.from);
    const to = Math.min(a.to, b.to);
    return from < to ? { from, to } : undefined;
}

export type OmegaEvidenceKind =
    | "grammar"
    | "form"
    | "number"
    | "time"
    | "record"
    | "meaning"
    | "spacing"
    | "explicit"
    | "context"
    | "correction";

export interface OmegaEvidence {
    readonly kind: OmegaEvidenceKind;
    readonly region: OmegaRegion;
    /** A stable, human-readable reason, not an opaque feature id. */
    readonly reason: string;
}

export interface OmegaAtom {
    readonly kind: "atom";
    readonly sort: OmegaSort;
    readonly value: string | number | boolean;
}

export interface OmegaReference {
    readonly kind: "reference";
    readonly sort: OmegaEntitySort;
    readonly id: string;
    readonly name: string;
}

export interface OmegaApplication {
    readonly kind: "apply";
    readonly operator: OmegaOperator;
    readonly args: readonly OmegaTerm[];
}

export type OmegaTerm = OmegaAtom | OmegaReference | OmegaApplication;

export interface OmegaSignature {
    readonly inputs: readonly OmegaSort[];
    readonly output: OmegaSort;
}

/**
 * The seed domain algebra. These are typed semantic morphisms, not recognition rules.
 * It stays intentionally small in Ω0; later phases add a morphism only when Ayana can execute
 * or observably use the distinction.
 */
export const OMEGA_SIGNATURES = {
    "plan.withPerson": { inputs: ["plan", "person"], output: "plan" },
    "plan.onDate": { inputs: ["plan", "date"], output: "plan" },
    "plan.atTime": { inputs: ["plan", "time"], output: "plan" },
    "plan.atPlace": { inputs: ["plan", "place"], output: "plan" },
    "task.dueOn": { inputs: ["task", "date"], output: "task" },
    "expense.withAmount": { inputs: ["expense", "amount"], output: "expense" },
    "expense.onDate": { inputs: ["expense", "date"], output: "expense" },
    "person.atPlace": { inputs: ["person", "place"], output: "person" },
    "journey.onSpan": { inputs: ["journey", "date-span"], output: "journey" },
    "action.movePlan": { inputs: ["plan", "date"], output: "action" },
    "action.packThing": { inputs: ["thing"], output: "action" },
    "action.payPayable": { inputs: ["payable"], output: "action" },
    "action.completeTask": { inputs: ["task"], output: "action" },
} as const satisfies Readonly<Record<string, OmegaSignature>>;

export type OmegaOperator = keyof typeof OMEGA_SIGNATURES;

export function termSort(term: OmegaTerm): OmegaSort {
    return term.kind === "apply" ? OMEGA_SIGNATURES[term.operator].output : term.sort;
}

export function wellTyped(term: OmegaTerm): boolean {
    if (term.kind === "atom") return typeof term.value !== "number" || Number.isFinite(term.value);
    if (term.kind === "reference") return term.id.trim().length > 0 && term.name.trim().length > 0;
    const signature = OMEGA_SIGNATURES[term.operator];
    return term.args.length === signature.inputs.length
        && term.args.every((argument, index) => wellTyped(argument) && termSort(argument) === signature.inputs[index]);
}

export function apply(operator: OmegaOperator, ...args: readonly OmegaTerm[]): OmegaApplication {
    const term: OmegaApplication = { kind: "apply", operator, args };
    if (!wellTyped(term)) {
        const wanted = OMEGA_SIGNATURES[operator].inputs.join(", ");
        const got = args.map(termSort).join(", ");
        throw new TypeError("Ω " + operator + " expects (" + wanted + "), got (" + got + ")");
    }
    return term;
}

/** Stable identity for finite searches, deduplication and proof certificates. */
export function semanticKey(term: OmegaTerm): string {
    if (term.kind === "atom") return JSON.stringify(["atom", term.sort, term.value]);
    if (term.kind === "reference") return JSON.stringify(["reference", term.sort, term.id, term.name]);
    return JSON.stringify(["apply", term.operator, term.args.map(semanticKey)]);
}

/**
 * A local semantic section over one region of an utterance. Restrictions and gluing are Ω1:
 * Ω0 only fixes the object they will operate on.
 */
export interface OmegaSection {
    readonly region: OmegaRegion;
    readonly term: OmegaTerm;
    readonly evidence: readonly OmegaEvidence[];
}

export function wellFormedSection(section: OmegaSection): boolean {
    if (!wellTyped(section.term) || section.region.from < 0 || section.region.to <= section.region.from) return false;
    return section.evidence.every((evidence) =>
        evidence.region.from >= 0
        && evidence.region.to > evidence.region.from
        && containsRegion(section.region, evidence.region)
        && evidence.reason.trim().length > 0
    );
}

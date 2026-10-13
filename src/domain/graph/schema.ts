/** Shared vocabulary for persistence and reader semantics. No parser scores belong here. */
export const GRAPH_SCHEMA_VERSION = 1;

export const KINDS = ["journey", "place", "person", "thing", "group", "carried", "intent", "moment", "money", "budget", "category", "document", "note", "file", "trail"] as const;
export type Kind = typeof KINDS[number];

interface Ownership { readonly owners: readonly Kind[]; readonly required: boolean }
const library: Ownership = { owners: [], required: false };
const journey: Ownership = { owners: ["journey"], required: false };
const ownedJourney: Ownership = { owners: ["journey"], required: true };

export const OWNERSHIP: Readonly<Record<Kind, Ownership>> = {
    journey: library, place: library, person: library, thing: library, group: library, category: library,
    carried: ownedJourney, trail: ownedJourney,
    intent: journey, moment: journey, money: journey, budget: journey, document: journey, note: journey,
    // Files attach to records, never other files: no recursive attachment containers.
    file: { owners: KINDS.filter((kind) => kind !== "file"), required: false },
};

interface Rule {
    readonly from: readonly Kind[];
    readonly to: readonly Kind[];
    readonly cardinality: "one" | "many";
    readonly sameOwner?: boolean;
    readonly libraryTarget?: boolean;
}

export const ROLES = {
    at: [{ from: ["intent", "money", "moment", "carried", "document", "person"], to: ["place"], cardinality: "one" }],
    with: [
        { from: ["intent", "money", "moment", "journey"], to: ["person"], cardinality: "many" },
        { from: ["carried"], to: ["person"], cardinality: "one" },
    ],
    about: [
        { from: ["intent", "money", "moment"], to: ["thing"], cardinality: "many" },
        { from: ["intent", "money"], to: ["document"], cardinality: "many" },
    ],
    for: [
        { from: ["intent", "money", "document"], to: ["intent"], cardinality: "one" },
        { from: ["money"], to: ["money"], cardinality: "one" },
        { from: ["carried"], to: ["intent"], cardinality: "many" },
    ],
    from: [
        { from: ["moment"], to: ["intent"], cardinality: "one" },
        { from: ["intent"], to: ["moment"], cardinality: "one" },
    ],
    in: [
        { from: ["money", "budget"], to: ["category"], cardinality: "one" },
        { from: ["thing"], to: ["group"], cardinality: "one" },
        { from: ["carried"], to: ["carried"], cardinality: "one", sameOwner: true },
        { from: ["place"], to: ["place"], cardinality: "one" },
        { from: ["journey"], to: ["journey"], cardinality: "one" },
    ],
    to: [{ from: ["journey"], to: ["place"], cardinality: "many" }],
    uses: [{ from: ["journey"], to: ["document"], cardinality: "many", libraryTarget: true }],
    whose: [{ from: ["document"], to: ["person"], cardinality: "one" }],
    knows: [{ from: ["person"], to: ["person"], cardinality: "many" }],
    mentions: [{ from: ["note"], to: KINDS, cardinality: "many" }],
    shows: [{ from: ["file"], to: KINDS, cardinality: "many" }],
} as const satisfies Record<string, readonly Rule[]>;

export type Role = keyof typeof ROLES;
export const ROLE_NAMES = Object.keys(ROLES) as Role[];

export function roleRule(role: Role, from: Kind, to: Kind): Rule | undefined {
    return (ROLES[role] as readonly Rule[]).find((rule) => rule.from.includes(from) && rule.to.includes(to));
}

export function roleCardinality(role: Role, from: Kind): Rule["cardinality"] | undefined {
    return (ROLES[role] as readonly Rule[]).find((rule) => rule.from.includes(from))?.cardinality;
}

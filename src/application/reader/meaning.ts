/**
 * Word meanings: a small table of word vectors (GloVe, public domain, via wink-embeddings-sg-100d),
 * cut to the 20,000 most frequent English words by corpus frequency, reduced to 24 dimensions by
 * principal components and stored in 4 bits a number (`meaning.js`, built by scripts/meaning.mjs).
 * Words near in meaning have vectors pointing the same way, measured by cosine similarity.
 *
 * Three uses, each a little knowledge of the world that structure alone can't give:
 * - matching your records by meaning ("the cab" for Taxi; see records.ts);
 * - words that judge ("nice", "tiring", "unreal"), which make a line read as a note;
 * - a spending group for a word the starter lists don't know.
 *
 * For the last two, a few example words mark out each side or group; every other word is placed
 * by its nearness to them, so a word nobody listed is placed too. The table is optional: the
 * reader reads without it, and a word not in it carries no meaning.
 */

/** The table as `meaning.js` holds it. */
export interface MeaningTable {
    /** The words, space-separated, in the order of their vectors. */
    readonly words: string;
    readonly dimensions: number;
    /** Each dimension's scale: a stored number q (0–15) is (q − 7.5) / 7.5 × scale. */
    readonly scale: readonly number[];
    /** The vectors, two numbers to a byte, base64. */
    readonly data: string;
}

export interface Meaning {
    has(word: string): boolean;
    /** A word's place by corpus frequency, 0 the commonest; undefined if unknown. */
    rank(word: string): number | undefined;
    /** Cosine similarity, from −1 to 1; 0 when either word is unknown. */
    similarity(a: string, b: string): number;
    /**
     * How strongly a word judges (a feeling or a verdict) rather than names or describes: "strong"
     * ("great", "awful", "tired"), "mild" ("nice", "warm", "cold"), or false; undefined if unknown.
     */
    judges(word: string): "strong" | "mild" | false | undefined;
    /** The group a word is nearest, among groups each given by example words; undefined if none is near enough. */
    groupOf(word: string, groups: ReadonlyArray<readonly [group: string, examples: readonly string[]]>): string | undefined;
}

/** Example words that judge, and example words that name things: a word is placed between them. */
const JUDGING = ["good", "great", "nice", "amazing", "beautiful", "lovely", "wonderful", "awesome", "bad", "terrible", "awful", "boring", "tired", "exhausted", "crowded", "noisy", "delicious", "horrible", "perfect", "stunning", "peaceful", "fantastic", "disappointing", "incredible", "rude", "friendly", "dirty", "expensive", "worst", "best", "fun", "sad", "happy", "scary"];
const NAMING = ["charger", "towel", "ticket", "hotel", "table", "bag", "shirt", "phone", "passport", "bottle", "camera", "laptop", "shoes", "socks", "jacket", "umbrella", "wallet", "keys", "book", "pen", "taxi", "bus", "train", "museum", "fort", "beach", "lunch", "coffee", "market", "temple", "room", "bed", "road", "car", "boat", "map", "guide", "card", "cash", "water"];
/** How much nearer to the judging examples than to the naming ones a word must be to judge. */
const JUDGING_MARGIN = 0.15;
/** And to judge strongly, enough to make a note even before a noun ("great day", but not "warm jacket"). */
const STRONGLY = 0.22;
/** How near a word must be to a group's centre, and how much nearer than to the next group. */
const GROUP_NEAR = 0.5;
const GROUP_MARGIN = 0.08;

export function meaningFrom(table: MeaningTable): Meaning {
    const words = table.words.split(" ");
    const dimensions = table.dimensions;
    const bytes = Uint8Array.from(atob(table.data), (char) => char.charCodeAt(0));
    const at = new Map(words.map((word, index) => [word, index] as const));
    const cache = new Map<string, Float32Array>();
    const vector = (word: string): Float32Array | undefined => {
        const remembered = cache.get(word);
        if (remembered) return remembered;
        const index = at.get(word);
        if (index === undefined) return undefined;
        const out = new Float32Array(dimensions);
        let norm = 0;
        for (let d = 0; d < dimensions; d += 1) {
            const position = index * dimensions + d;
            const byte = bytes[position >> 1] ?? 0;
            const q = position % 2 === 0 ? byte >> 4 : byte & 15;
            const value = ((q - 7.5) / 7.5) * (table.scale[d] ?? 1);
            out[d] = value;
            norm += value * value;
        }
        // Stored unit length, so similarity is a dot product.
        const length = Math.sqrt(norm) || 1;
        for (let d = 0; d < dimensions; d += 1) out[d] = (out[d] ?? 0) / length;
        if (cache.size > 5000) cache.clear();
        cache.set(word, out);
        return out;
    };
    const dot = (a: Float32Array, b: Float32Array) => { let sum = 0; for (let d = 0; d < dimensions; d += 1) sum += (a[d] ?? 0) * (b[d] ?? 0); return sum; };
    const centre = (examples: readonly string[]) => {
        const sum = new Float32Array(dimensions);
        let count = 0;
        for (const example of examples) {
            const v = vector(example);
            if (!v) continue;
            count += 1;
            for (let d = 0; d < dimensions; d += 1) sum[d] = (sum[d] ?? 0) + (v[d] ?? 0);
        }
        const length = Math.sqrt(dot(sum, sum)) || 1;
        return count ? sum.map((value) => value / length) : undefined;
    };
    // Judging or naming: how much nearer a word is, on average, to the judging examples than to the naming ones.
    const average = (word: string, examples: readonly string[]) => {
        const v = vector(word);
        const known = examples.map(vector).filter((each): each is Float32Array => Boolean(each));
        return v && known.length ? known.reduce((sum, each) => sum + dot(v, each), 0) / known.length : 0;
    };
    const centres = new Map<string, Float32Array | undefined>();
    const judged = new Map<string, "strong" | "mild" | false>();

    return {
        has: (word) => at.has(word),
        rank: (word) => at.get(word),
        similarity: (a, b) => {
            const va = vector(a);
            const vb = vector(b);
            return va && vb ? dot(va, vb) : 0;
        },
        judges: (word) => {
            if (!at.has(word)) return undefined;
            const known = judged.get(word);
            if (known !== undefined) return known;
            const score = average(word, JUDGING) - average(word, NAMING);
            const strength = score >= STRONGLY ? "strong" : score >= JUDGING_MARGIN ? "mild" : false;
            if (judged.size > 5000) judged.clear();
            judged.set(word, strength);
            return strength;
        },
        groupOf: (word, groups) => {
            const v = vector(word);
            if (!v) return undefined;
            const scored = groups.map(([group, examples]) => {
                const key = `${group}|${examples.join(" ")}`;
                if (!centres.has(key)) centres.set(key, centre(examples));
                const c = centres.get(key);
                return { group, score: c ? dot(v, c) : -1 };
            }).sort((a, b) => b.score - a.score);
            const [first, second] = scored;
            return first && first.score >= GROUP_NEAR && first.score - (second?.score ?? -1) >= GROUP_MARGIN ? first.group : undefined;
        },
    };
}

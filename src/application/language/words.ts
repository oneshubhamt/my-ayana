import { grammarOf } from "./vocabulary";

/**
 * Words compared as words: the same word whatever its case, accents or plural ending (`stem`); the
 * slips between two spellings (`slipDistance`, and a BK-tree to find every word within a few); the
 * same sound, as Indian names are written in Latin letters (`soundKey`). Shared by the records
 * index, grouping things and the spacing of glued words.
 */

/** A word as it is matched: lower case, no accents or apostrophes, no plural ending. */
export function stem(word: string): string {
    const plain = word.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/['’]s$/, "").replace(/[^a-z0-9]/g, "");
    if (plain.length > 4 && plain.endsWith("ies")) return `${plain.slice(0, -3)}y`;
    if (plain.length > 4 && /(?:ss|x|z|ch|sh)es$/.test(plain)) return plain.slice(0, -2);
    if (plain.length > 3 && plain.endsWith("s") && !plain.endsWith("ss") && !plain.endsWith("us")) return plain.slice(0, -1);
    return plain;
}

/** The words of a name or a line that can name something: no little words. */
export function contentWords(text: string): string[] {
    return text.split(/[^\p{L}\p{N}'’-]+/u).filter((word) => word && !grammarOf(word.toLowerCase().replace(/[’]/g, "'")).length).map(stem).filter(Boolean);
}

/**
 * A word's sound, as a key: first the ways Indian names are written in Latin letters are made one
 * ("ksh" and "x", "ee" and "i", "oo" and "u", "w" and "v", "ph" and "f", an "h" after a consonant),
 * then doubled letters are made single. Two spellings with the same key sound alike.
 */
export function soundKey(word: string): string {
    const key = stem(word)
        .replace(/ksh|x/g, "ks").replace(/ph/g, "f").replace(/ck|q/g, "k")
        .replace(/c(?=[eiy])/g, "s").replace(/c/g, "k")
        .replace(/sh/g, "s").replace(/([bdgjkpt])h/g, "$1").replace(/w/g, "v").replace(/z/g, "j")
        .replace(/ee|ie|ea|ii/g, "i").replace(/oo|ou|uu/g, "u").replace(/aa/g, "a").replace(/y(?=[^aeiou]|$)/g, "i")
        .replace(/(.)\1+/g, "$1");
    // A silent "h" at the end: "Krishnah", "Rajah".
    return key.length > 2 && key.endsWith("h") ? key.slice(0, -1) : key;
}

/** The consonants of a sound key, its first letter kept: "mohamed" and "muhamad" are both "mhmd". */
export const skeleton = (key: string) => key.charAt(0) + key.slice(1).replace(/[aeiou]/g, "");

/** Three rows of the distance table, reused: the table is filled a row at a time, and a swap looks two rows back. */
let rows = [new Int32Array(32), new Int32Array(32), new Int32Array(32)] as const;

/** Damerau–Levenshtein distance (optimal string alignment): letters missing, extra, wrong or two swapped. */
export function slipDistance(a: string, b: string, most = 2): number {
    if (Math.abs(a.length - b.length) > most) return most + 1;
    if (rows[0].length <= b.length) rows = [new Int32Array(b.length + 1), new Int32Array(b.length + 1), new Int32Array(b.length + 1)];
    let [twoBack, above, row] = rows;
    for (let j = 0; j <= b.length; j += 1) above[j] = j;
    for (let i = 1; i <= a.length; i += 1) {
        row[0] = i;
        const ai = a.charCodeAt(i - 1);
        for (let j = 1; j <= b.length; j += 1) {
            const bj = b.charCodeAt(j - 1);
            let best = Math.min((above[j] as number) + 1, (row[j - 1] as number) + 1, (above[j - 1] as number) + (ai === bj ? 0 : 1));
            if (i > 1 && j > 1 && ai === b.charCodeAt(j - 2) && a.charCodeAt(i - 2) === bj) best = Math.min(best, (twoBack[j - 2] as number) + 1);
            row[j] = best;
        }
        [twoBack, above, row] = [above, row, twoBack];
    }
    return above[b.length] as number;
}

/** How many slips a word may hold and still be the word: none under four letters, one to seven, two from eight. */
export const slipsAllowed = (word: string) => (word.length < 4 ? 0 : word.length < 8 ? 1 : 2);

/** A BK-tree over the names' words: finds every word within a distance without comparing against all of them. */
export class BkTree {
    private root: { word: string; children: Map<number, BkTree["root"]> } | undefined;
    add(word: string): void {
        if (!this.root) { this.root = { word, children: new Map() }; return; }
        let node = this.root;
        for (;;) {
            const distance = slipDistance(word, node.word, 64);
            if (distance === 0) return;
            const child = node.children.get(distance);
            if (!child) { node.children.set(distance, { word, children: new Map() }); return; }
            node = child;
        }
    }
    within(word: string, most: number): { word: string; distance: number }[] {
        const found: { word: string; distance: number }[] = [];
        const stack = this.root ? [this.root] : [];
        while (stack.length) {
            const node = stack.pop();
            if (!node) break;
            const distance = slipDistance(word, node.word, 64);
            if (distance <= most) found.push({ word: node.word, distance });
            for (const [edge, child] of node.children) if (child && edge >= distance - most && edge <= distance + most) stack.push(child);
        }
        return found;
    }
}

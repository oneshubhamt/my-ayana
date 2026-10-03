import { memo } from "../foundation";
import { spellings, type Spelling } from "../language/spelling";
import type { ReaderContext } from "../reading/reading";
import { MONTHS, WEEKDAYS } from "../language/vocabulary";
import { STARTER_WORDS } from "../things/starter-groups";
import { costOf, WEIGHTS, type Feature, type Weights } from "./costs";
import { lexiconFor, spoken, tokenize, type Token } from "./tokens";

/**
 * The readings of a line to weigh against each other: as typed, and as it may have been meant,
 * its slips put right (PARSER.md, "Spelling"). This is the noisy channel: the likeliest meaning is
 * the one that best explains both what was typed (each slip costs, by how likely it is) and how
 * the line then reads. The line as typed costs nothing extra, so it stands unless a respelling
 * reads clearly better: a word is presumed meant until the whole line shows otherwise.
 *
 * Never respelled: a word typed as a word, anything but a word of letters, a capitalised word inside
 * a line (a name, a place) or one near a day or a month, the people you know, your records' words,
 * the starter things, and so any thing, however it is spelt, keeps its own name (the records index
 * and grouping find those by their own slips).
 */

/** A way of reading the line: its tokens, and what reading them so costs. */
export interface Respelling {
    readonly tokens: readonly Token[];
    /** The respelled words' features (none for the line as typed). */
    readonly features: readonly Feature[];
}

/** The words written with a capital whatever their place: the days and the months. */
const CAPITALISED = new Set([...WEEKDAYS, ...MONTHS]);
/** At most this many readings of a line, the line as typed among them: a keystroke stays within its budget. */
const MOST_READINGS = 5;

/** What reading a typed word as this spelling costs, as features: its tier, and its slips or its sound, whichever is likelier. */
function featuresOf(spelling: Spelling, weights: Weights = WEIGHTS): Feature[] {
    const base: Feature[] = ["respelled", ...(spelling.tier === "grammar" ? ["respelled.grammar" as const] : [])];
    const bySlips = spelling.slips.length ? spelling.slips.map((slip): Feature => `slip.${slip}`) : undefined;
    const bySound: Feature[] | undefined = spelling.sound ? ["slip.sound"] : undefined;
    const how = !bySlips ? bySound ?? [] : !bySound ? bySlips : costOf(bySound, weights) < costOf(bySlips, weights) ? bySound : bySlips;
    return [...base, ...how];
}

/**
 * The line as typed, and each likely respelling of it, cheapest first after the typed one.
 * Remembered for the last lines read in the same context: the preview, Enter and the readers of
 * whole lines all ask for the same line.
 */
export function respellings(text: string, context: ReaderContext): readonly Respelling[] {
    const last = recent.find((each) => each.text === text && each.meaning === context.meaning && each.records === context.records && each.names === context.names && each.weights === context.weights);
    if (last) return last.readings;
    const readings = respell(text, context);
    recent.unshift({ text, meaning: context.meaning, records: context.records, names: context.names, weights: context.weights, readings });
    recent.length = Math.min(recent.length, 8);
    return readings;
}
const recent: { text: string; meaning: unknown; records: unknown; names: unknown; weights: unknown; readings: readonly Respelling[] }[] = [];

function respell(text: string, context: ReaderContext): readonly Respelling[] {
    const lexicon = lexiconFor(context);
    const tokens = tokenize(text, lexicon);
    const weights = context.weights ?? WEIGHTS;
    const names = new Set((context.names ?? []).flatMap((name) => name.toLowerCase().split(/\s+/)));
    const caseless = /\p{Lu}/u.test(text) && text === text.toUpperCase();
    // Each word's respellings, if it may be one, cheapest first: the line decides between them, not the slips alone ("evry" is "very" by its slips, "every" by its line).
    const options = tokens.map((token, at) => {
        if (token.mark || token.glued || tokens[at + 1]?.glued) return [];
        if (at > 0 && /^\p{Lu}/u.test(token.text) && !caseless) return [];
        const word = token.lower;
        if (names.has(word) || lexicon.yours(word) || STARTER_WORDS.has(word)) return [];
        // Days and months are written with a capital, as names are: a capitalised word near one is presumed a name ("Frida").
        const named = /^\p{Lu}/u.test(token.text) && !caseless;
        // The line's last word may still be being typed: the start of a word is no slip of it ("remin", "tomo").
        const typing = at === tokens.length - 1;
        return spellings(word, context.meaning)
            .filter((spelling) => !(named && CAPITALISED.has(spelling.word)))
            .filter((spelling) => !(typing && spelling.word.startsWith(word)))
            .map((spelling) => { const features = featuresOf(spelling, weights); return { spelling, features, cost: costOf(features, weights) }; })
            .sort((a, b) => a.cost - b.cost);
    });
    const reading = (choice: ReadonlyMap<number, number>): Respelling => ({
        tokens: tokens.map((token, at) => {
            const each = options[at]?.[choice.get(at) ?? -1];
            return each ? { ...token, lower: each.spelling.word, respelled: true } : token;
        }),
        features: [...choice].flatMap(([at, which]) => options[at]?.[which]?.features ?? []),
    });
    const words = options.flatMap((each, at) => (each.length ? [at] : []));
    const readings: Respelling[] = [{ tokens, features: [] }];
    // Every slip put right, each as its likeliest; then each proposal for each word alone, cheapest first.
    if (words.length) readings.push(reading(new Map(words.map((at) => [at, 0]))));
    const alone = words.flatMap((at) => (options[at] ?? []).map((option, which) => ({ at, which, cost: option.cost }))).sort((a, b) => a.cost - b.cost);
    for (const { at, which } of alone) {
        if (readings.length >= MOST_READINGS) break;
        if (words.length === 1 && which === 0 && readings.length > 1) continue;
        readings.push(reading(new Map([[at, which]])));
    }
    return readings.slice(0, MOST_READINGS);
}

/**
 * The line as it may have been meant, its slips put right: for
 * the readers that read whole lines (questions, acts, jumps, reminders). Undefined when there is
 * nothing to put right. `typedUpTo` gives back the typed line up to a point in the meant one.
 */
export function meantLine(text: string, context: ReaderContext): { readonly line: string; typedUpTo(at: number): string } | undefined {
    return meant(`${context.meaning ? "m" : "-"}|${text}`, () => {
        const reading = respellings(text, context).find((each) => each.features.length);
        if (!reading) return undefined;
        const { tokens } = reading;
        return {
            line: spoken(text, tokens),
            // The tokens are the typed ones, one for one: the typed line ends where the token that begins past the point does.
            typedUpTo: (at) => {
                const index = tokens.findIndex((_, each) => spoken(text, tokens.slice(0, each + 1)).length > at);
                return index < 0 ? text : text.slice(0, tokens[index]?.start ?? text.length);
            },
        };
    });
}
const meant = memo<string, ReturnType<typeof meantLine>>(200);

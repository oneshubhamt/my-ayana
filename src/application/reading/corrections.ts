import { DAY_WORDS, MONTHS, SHORT_MONTHS, SHORT_WEEKDAYS, WEEKDAYS } from "../language/vocabulary";
import { CAPTURE_KINDS, type CaptureKind } from "./intent";

/**
 * Learning from your corrections, when you switch it on (PARSER.md, phase 8). Each time you keep
 * a line as another kind than the bar guessed (a chip, the "or"), the line is remembered by its
 * shape, numbers and days aside ("dinner 8 friday" is "dinner # @"), with the kind you kept it as:
 * the next line of that shape reads as you kept it, the bar's own guess offered beside it.
 *
 * Learning more than the lines was measured and is not done: adjusting the cost table to the
 * corrections, or leaning a close call toward the kind you have chosen more often, needed as many
 * corrections or more, on people with every kind of preference (PARSER.md). The corrections are
 * kept, with what the bar guessed, so a better way can be measured on real ones.
 */

const DAYS = new Set([...DAY_WORDS, ...WEEKDAYS, ...SHORT_WEEKDAYS, ...MONTHS, ...SHORT_MONTHS]);

/** Whether a word is one of the kinds a line can be kept as. */
export const isKind = (kind: string): kind is CaptureKind => (CAPTURE_KINDS as readonly string[]).includes(kind);

/** A line's shape: its words in lower case, numbers as "#" and days as "@", marks and extra spaces gone. */
export function lineShape(text: string): string {
    return text.toLowerCase().replace(/[’]/g, "'").split(/[^\p{L}\p{N}'₹$€£¥]+/u).filter(Boolean)
        .map((word) => (/\d/.test(word) ? "#" : DAYS.has(word) ? "@" : word)).join(" ");
}

/** The lines you corrected, by shape, and the kind you kept each as: the latest, where a shape was corrected twice. */
export function rememberCorrections(corrections: readonly { readonly text: string; readonly kind: string }[]): ReadonlyMap<string, CaptureKind> {
    const remembered = new Map<string, CaptureKind>();
    for (const { text, kind } of corrections) if (isKind(kind)) remembered.set(lineShape(text), kind);
    return remembered;
}

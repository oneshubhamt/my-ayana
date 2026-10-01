import { parseAct } from "../act";
import { parseAsk } from "../ask";
import { captureAs, parseCapture } from "../capture";
import type { LineReading, ReadOptions, ReaderContext, ReaderEngine } from "./reading";

/**
 * Today's reader: ordered rules, the first that fits wins. A question first, then an act on
 * something kept (with a journey in view), then something to keep.
 */
export const rulesEngine: ReaderEngine = {
    name: "rules",
    read(text: string, context: ReaderContext, options: ReadOptions = {}): LineReading {
        if (!text.trim()) return { as: "nothing" };
        if (options.chosen) return { as: "keep", intent: options.chosen };
        if (options.kind) return { as: "keep", intent: captureAs(text, options.kind, context) };
        const ask = parseAsk(text, context);
        if (ask) return { as: "ask", ask };
        const keep = parseCapture(text, context);
        const act = context.inJourney ? parseAct(text, context) : undefined;
        if (act) return { as: "act", act, ...(keep ? { otherwise: keep } : {}) };
        return keep ? { as: "keep", intent: keep } : { as: "nothing" };
    },
};

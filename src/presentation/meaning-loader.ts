import { meaningFrom, type Meaning, type MeaningTable } from "../application";

/**
 * The word meanings (meaning.js, beside app.js) are loaded the first time the + bar is used, by a
 * script tag, so the app opens as fast as before and still works from a file. Until they arrive,
 * or if they never do, the reader reads without them.
 */
let loading: Promise<Meaning | undefined> | undefined;

export function loadMeaning(): Promise<Meaning | undefined> {
    loading ??= new Promise((resolve) => {
        const ready = () => {
            const table = (globalThis as { AYANA_MEANING?: MeaningTable }).AYANA_MEANING;
            try { resolve(table ? meaningFrom(table) : undefined); } catch { resolve(undefined); }
        };
        if ((globalThis as { AYANA_MEANING?: MeaningTable }).AYANA_MEANING) { ready(); return; }
        const script = document.createElement("script");
        script.src = "meaning.js";
        script.async = true;
        script.addEventListener("load", ready);
        script.addEventListener("error", () => resolve(undefined));
        document.head.append(script);
    });
    return loading;
}

/**
 * Runs Node as a browser without Temporal would run Ayana: native Temporal is taken away and
 * Ayana's own temporal.js (built beside app.js) is loaded in its place. Used with --import.
 */
import fs from "node:fs";
import vm from "node:vm";

const source = fs.readFileSync(new URL("../../temporal.js", import.meta.url), "utf8");
delete globalThis.Temporal;
vm.runInThisContext(source, { filename: "temporal.js" });
if (!globalThis.Temporal?.Now || String(globalThis.Temporal.Instant).includes("[native code]")) throw new Error("temporal.js did not stand in for Temporal.");

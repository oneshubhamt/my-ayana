export * as Data from "./data";
export * as Graph from "./domain/graph";
export * as Application from "./application";
/** The first reader, isolated: the app reaches it only through the registry of engines; the tests measure against it. */
export * as FirstReader from "./application/rules/rules";
export * as UI from "./presentation";
export { composeServices, type AyanaServices } from "./bootstrap";
export { inTurn } from "./presentation/anticipate";
export { marksFor } from "./presentation/shortcut";
export { springEasing } from "./presentation/dom";
export { drawHero } from "./presentation/hero/draw";
export { memoryStars } from "./presentation/hero/memories";

import { preference, writePreference } from "./preferences";

/** Learning is off by default; its opt-in travels with the person's settings. */
export const learningChoice = (): boolean => preference("learning") === "on";
export const writeLearningChoice = (on: boolean): Promise<void> => writePreference("learning", on ? "on" : "off");

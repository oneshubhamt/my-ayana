import { preference, writePreference } from "./preferences";

export const groupingChoice = (): boolean => preference("grouping") === "on";
export const writeGroupingChoice = (automatic: boolean): Promise<void> => writePreference("grouping", automatic ? "on" : "off");

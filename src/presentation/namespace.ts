import { legacyDataNamespace } from "../data";
import { legacyApplicationNamespace } from "../application";

export type TransitionalPresentationNamespace = Record<string, any>;

export const Presentation: TransitionalPresentationNamespace = {};
export const UI: TransitionalPresentationNamespace = {};

export const TravelCompanion = {
  Data: legacyDataNamespace,
  Application: legacyApplicationNamespace,
  Presentation,
  UI,
};

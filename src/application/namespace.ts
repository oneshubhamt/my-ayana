import { legacyDataNamespace } from "../data";

export type TransitionalApplicationNamespace = Record<string, any>;

export const Application: TransitionalApplicationNamespace = {};
export const TravelCompanion: {
  Data: typeof legacyDataNamespace;
  Application: TransitionalApplicationNamespace;
} = {
  Data: legacyDataNamespace,
  Application,
};

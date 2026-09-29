import { TravelCompanion } from "./legacy/app";

type AyanaGlobal = typeof globalThis & {
  TravelCompanion: typeof TravelCompanion;
};

(globalThis as AyanaGlobal).TravelCompanion = TravelCompanion;

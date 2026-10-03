import type { CaptureKind } from "../application";
import type { IconName } from "./icons";

/** Each kind as the + bar names it, and its icon: the bar, Settings and anywhere else a kind is shown. */
export const KIND_WORDS: Readonly<Record<CaptureKind, { readonly label: string; readonly icon: IconName }>> = {
    thing: { label: "Pack", icon: "bag" },
    task: { label: "To do", icon: "task" },
    event: { label: "Plan", icon: "calendar" },
    expense: { label: "Spend", icon: "wallet" },
    note: { label: "Note", icon: "note" },
    person: { label: "Person", icon: "pin" },
    rhythm: { label: "Rhythm", icon: "sparkle" },
    journey: { label: "Journey", icon: "suitcase" },
    document: { label: "Document", icon: "passport" },
};

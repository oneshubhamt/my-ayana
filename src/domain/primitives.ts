declare const brand: unique symbol;

export type Brand<T, Name extends string> = T & {
  readonly [brand]: Name;
};

export type ISODate = Brand<string, "ISODate">;
export type ISOInstant = Brand<string, "ISOInstant">;
export type CurrencyCode = Brand<string, "CurrencyCode">;
export type IanaTimeZone = Brand<string, "IanaTimeZone">;

export type ThemePreference = "system" | "light" | "dark";
export type TripKind = "short" | "extended";
export type WorkItemKind = "preparation" | "task" | "goal";
export type TaskPriority = "normal" | "important";
export type HabitCadence = "daily" | "weekly" | "flexible";
export type TripItemState =
  | "need"
  | "ready"
  | "packed"
  | "with-me"
  | "return-packed"
  | "home"
  | "lost";
export type DocumentKind =
  | "passport"
  | "ticket"
  | "booking"
  | "insurance"
  | "permit"
  | "other";
export type JournalEntryType =
  | "journal"
  | "note"
  | "decision"
  | "reflection"
  | "final-reflection";
export type ReminderMinutesBefore = 0 | 15 | 30 | 60 | 120 | 1440;

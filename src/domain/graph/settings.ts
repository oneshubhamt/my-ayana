import { ContractError, member } from "./codec";
import { currency, minorDigits } from "./values";

/** Portable choices. Startup mirrors and device permissions are not authorities. */
export interface PortableSettings {
    readonly theme: "system" | "light" | "dark";
    readonly sky: "living" | "simple";
    readonly moon: "tithi" | "english";
    readonly defaultCurrency: string;
    readonly shortcut: "things" | "people" | "journal";
    readonly reader: "lattice" | "rules";
    readonly grouping: "on" | "off";
    readonly learning: "on" | "off";
}
export type SettingKey = keyof PortableSettings;
export const DEFAULT_SETTINGS: PortableSettings = Object.freeze({ theme: "system", sky: "living", moon: "tithi", defaultCurrency: "INR", shortcut: "things", reader: "lattice", grouping: "on", learning: "off" });
export const SETTING_KEYS = Object.freeze(Object.keys(DEFAULT_SETTINGS) as SettingKey[]);
const choices = { theme: ["system", "light", "dark"], sky: ["living", "simple"], moon: ["tithi", "english"], shortcut: ["things", "people", "journal"], reader: ["lattice", "rules"], grouping: ["on", "off"], learning: ["on", "off"] } as const;

export function settingValue<K extends SettingKey>(key: K, value: unknown): PortableSettings[K] {
    member(key, SETTING_KEYS, "setting");
    if (key !== "defaultCurrency") return member(value, choices[key as keyof typeof choices], "setting value") as PortableSettings[K];
    const code = currency(value);
    const display = new Intl.NumberFormat("en", { style: "currency", currency: code }).resolvedOptions();
    // Widen alongside the money feature: its current screens still assume two decimals.
    if (minorDigits(code) !== 2 || display.minimumFractionDigits !== 2 || display.maximumFractionDigits !== 2) throw new ContractError("The current money screens need a two-decimal default currency.");
    return code as PortableSettings[K];
}

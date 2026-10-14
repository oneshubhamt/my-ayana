import { STORAGE } from "../domain/storage";
import type { ThemePreference } from "../domain";

const DEFAULT_THEME_PREFERENCE: ThemePreference = "system";
const THEME_STORAGE_KEY = STORAGE.local.theme;

class PresentationKernel {
    declare private mediaQuery: MediaQueryList | null;
    declare private preference: ThemePreference;
    declare private readonly handleSystemThemeChange: () => void;

    constructor() {
        this.mediaQuery = null;
        this.preference = DEFAULT_THEME_PREFERENCE;
        this.handleSystemThemeChange = () => {
            if (this.preference === "system")
                this.applyThemePreference("system");
        };
    }
    start(): void {
        this.preference = this.readThemePreference();
        this.mediaQuery = window.matchMedia?.("(prefers-color-scheme: dark)") ?? null;
        this.mediaQuery?.addEventListener("change", this.handleSystemThemeChange);
        this.applyThemePreference(this.preference);
    }
    setThemePreference(preference: ThemePreference, persist = true): ThemePreference {
        this.preference = this.normalizeThemePreference(preference);
        if (persist)
            this.write(THEME_STORAGE_KEY, this.preference);
        this.applyThemePreference(this.preference);
        this.dispatchChange("themechange", { preference: this.preference, themeId: this.activeThemeId() });
        return this.preference;
    }
    activeThemeId(): "light" | "dark" {
        return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
    }
    themePreference(): ThemePreference { return this.preference; }
    private applyThemePreference(preference: ThemePreference): void {
        const dark = preference === "dark" || (preference === "system" && this.systemPrefersDark());
        const theme = dark ? "dark" : "light";
        document.documentElement.dataset.theme = theme;
        document.documentElement.style.colorScheme = dark ? "dark" : "light";
        this.synchronizeMetadata();
    }
    private synchronizeMetadata(): void {
        const color = getComputedStyle(document.documentElement).getPropertyValue("--meta-theme").trim();
        const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
        if (themeColor && color)
            themeColor.content = color;
    }
    private systemPrefersDark(): boolean {
        return this.mediaQuery?.matches ?? window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
    }
    normalizeThemePreference(value: unknown): ThemePreference {
        return value === "light" || value === "dark" || value === "system" ? value : DEFAULT_THEME_PREFERENCE;
    }
    private readThemePreference(): ThemePreference {
        return this.normalizeThemePreference(this.read(THEME_STORAGE_KEY, DEFAULT_THEME_PREFERENCE));
    }
    private read(key: string, fallback: string): string {
        try { return localStorage.getItem(key) ?? fallback; }
        catch { return fallback; }
    }
    private write(key: string, value: string): void {
        try { localStorage.setItem(key, value); }
        catch { }
    }
    private dispatchChange(type: string, detail: unknown): void {
        try { window.dispatchEvent(new CustomEvent(`ayana:${type}`, { detail })); }
        catch { }
    }
}
export const kernel = new PresentationKernel();

import type { ThemePreference } from "../domain";
import type { PresentationKernelContract } from "./contracts";
import { Presentation } from "./namespace";

const DEFAULT_THEME_PREFERENCE: ThemePreference = "system";
const THEME_STORAGE_KEY = "travelCompanion.themePreference.v1";

export class PresentationKernel implements PresentationKernelContract {
    [key: string]: any;
    constructor() {
        this.mediaQuery = null;
        this.preference = DEFAULT_THEME_PREFERENCE;
        this.handleSystemThemeChange = () => {
            if (this.preference === "system")
                this.applyThemePreference("system");
        };
    }
    start() {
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
    activeThemeId() {
        return document.documentElement.dataset.theme === "travel-dark" ? "travel-dark" : "travel-light";
    }
    themePreference(): ThemePreference { return this.preference; }
    applyThemePreference(preference: any) {
        const dark = preference === "dark" || (preference === "system" && this.systemPrefersDark());
        const theme = dark ? "travel-dark" : "travel-light";
        document.documentElement.dataset.theme = theme;
        document.documentElement.style.colorScheme = dark ? "dark" : "light";
        this.synchronizeMetadata();
    }
    synchronizeMetadata() {
        const color = getComputedStyle(document.documentElement).getPropertyValue("--tc-meta-theme-color").trim();
        const themeColor: any = document.querySelector('meta[name="theme-color"]');
        if (themeColor && color)
            themeColor.content = color;
    }
    systemPrefersDark() {
        return this.mediaQuery?.matches ?? window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
    }
    normalizeThemePreference(value: unknown): ThemePreference {
        return value === "light" || value === "dark" || value === "system" ? value : DEFAULT_THEME_PREFERENCE;
    }
    readThemePreference() {
        return this.normalizeThemePreference(this.read(THEME_STORAGE_KEY, DEFAULT_THEME_PREFERENCE));
    }
    read(key: any, fallback: any) {
        try { return localStorage.getItem(key) ?? fallback; }
        catch { return fallback; }
    }
    write(key: any, value: any) {
        try { localStorage.setItem(key, value); }
        catch { }
    }
    dispatchChange(type: any, detail: any) {
        try { window.dispatchEvent(new CustomEvent(`travelcompanion:${type}`, { detail })); }
        catch { }
    }
}
Presentation.kernel = new PresentationKernel();
Presentation.kernel.start();

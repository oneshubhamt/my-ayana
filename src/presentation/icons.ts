import { trusted, type SafeHtml } from "./dom";

// Hand-tuned 24px line icons, drawn with the current text colour.
const PATHS = {
    home: '<path d="M4 11.5 12 5l8 6.5"/><path d="M6.5 10v9h11v-9"/><path d="M10 19v-5h4v5"/>',
    bag: '<path d="M5.5 8.5h13l-1 11h-11z"/><path d="M9 8.5V7a3 3 0 0 1 6 0v1.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    settings: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
    back: '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
    more: '<circle cx="6" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="18" cy="12" r="1.2"/>',
    check: '<path d="m5.5 12.5 4 4 9-9.5"/>',
    star: '<path d="m12 4.5 2.3 4.8 5.2.7-3.8 3.6.9 5.2L12 16.3l-4.6 2.5.9-5.2L4.5 10l5.2-.7z"/>',
    starFilled: '<path fill="currentColor" d="m12 4.5 2.3 4.8 5.2.7-3.8 3.6.9 5.2L12 16.3l-4.6 2.5.9-5.2L4.5 10l5.2-.7z"/>',
    arrow: '<path d="M5 12h13M13 6.5l5.5 5.5-5.5 5.5"/>',
    close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    trash: '<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/>',
    help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.4a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.1-2.4 3.7"/><path d="M12 16.9v.2"/>',
    calendar: '<rect x="4.5" y="6" width="15" height="13.5" rx="2.5"/><path d="M4.5 10.5h15M9 4v4M15 4v4"/>',
    wallet: '<path d="M5 7.5h12.5a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2H16"/><circle cx="16" cy="13.5" r="1"/>',
    note: '<path d="M6.5 4.5h8l3 3v12h-11z"/><path d="M9.5 11h5M9.5 14.5h5"/>',
    task: '<circle cx="12" cy="12" r="7.5"/><path d="m9 12 2 2 4-4"/>',
    sparkle: '<path d="M12 4.5c.6 3.7 2.8 5.9 6.5 6.5-3.7.6-5.9 2.8-6.5 6.5-.6-3.7-2.8-5.9-6.5-6.5 3.7-.6 5.9-2.8 6.5-6.5z"/>',
    undo: '<path d="M8 8.5H14a4.5 4.5 0 0 1 0 9h-4"/><path d="M10.5 5.5 7.5 8.5l3 3"/>',
    download: '<path d="M12 4.5v10M7.5 10.5 12 15l4.5-4.5M5 19.5h14"/>',
    upload: '<path d="M12 15.5v-10M7.5 9.5 12 5l4.5 4.5M5 19.5h14"/>',
    clock: '<circle cx="12" cy="12" r="7.5"/><path d="M12 8v4.5l3 2"/>',
    pin: '<path d="M12 20s6-5.4 6-10a6 6 0 0 0-12 0c0 4.6 6 10 6 10z"/><circle cx="12" cy="10" r="2"/>',
    inbox: '<path d="M4.5 13.5 7 6.5h10l2.5 7v5h-15z"/><path d="M4.5 13.5h4l1 2h5l1-2h4"/>',
    route: '<circle cx="6" cy="17.5" r="2"/><circle cx="18" cy="6.5" r="2"/><path d="M8 17.5h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7"/>',
    shield: '<path d="M12 4.5 18.5 7v4.5c0 4-2.8 7-6.5 8.5-3.7-1.5-6.5-4.5-6.5-8.5V7z"/>',
    minus: '<path d="M6 12h12"/>',
    edit: '<path d="M5 19l1-4L15.5 5.5l3 3L9 18z"/><path d="M13.5 7.5l3 3"/>',
    leave: '<path d="M14 5.5h4.5v13H14"/><path d="M10.5 8.5 7 12l3.5 3.5M7 12h9"/>',
    suitcase: '<rect x="4.5" y="7.5" width="15" height="11.5" rx="2"/><path d="M9.5 7.5V5.5h5v2M9 7.5v11.5M15 7.5v11.5"/>',
    sun: '<circle cx="12" cy="12" r="3.5"/><path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.4 1.4M16.6 16.6 18 18M6 18l1.4-1.4M16.6 7.4 18 6"/>',
    plug: '<path d="M9 4.5v4M15 4.5v4M7 8.5h10v3a5 5 0 0 1-10 0z"/><path d="M12 16.5v3"/>',
    shirt: '<path d="M9 4.5 4.5 7l1.8 3.6 2.2-1v9.9h7v-9.9l2.2 1L19.5 7 15 4.5a3 3 0 0 1-6 0z"/>',
    drop: '<path d="M12 4.5s5.5 5.8 5.5 9.6a5.5 5.5 0 0 1-11 0c0-3.8 5.5-9.6 5.5-9.6z"/>',
    pill: '<rect x="4" y="9" width="16" height="7" rx="3.5" transform="rotate(-35 12 12.5)"/><path d="m10.2 8.6 3.9 5.6"/>',
    passport: '<rect x="6" y="4" width="12" height="16" rx="2"/><circle cx="12" cy="11" r="2.8"/><path d="M9.5 16.5h5"/>',
    moon: '<path d="M18.5 14.5A7 7 0 0 1 9.5 5.5a7 7 0 1 0 9 9z"/>',
    bowl: '<path d="M4 11h16a8 8 0 0 1-16 0z"/><path d="M9 7.5c0-1 1-1.5 1-2.5M13 7.5c0-1 1-1.5 1-2.5"/>',
    bed: '<path d="M3.5 18.5V6.5M3.5 14h17v4.5M20.5 14v-2.5a2.5 2.5 0 0 0-2.5-2.5h-7.5V14"/><circle cx="7" cy="11" r="1.6"/>',
} as const;

export type IconName = keyof typeof PATHS;

export function icon(name: IconName, className = "icon"): SafeHtml {
    return trusted(`<svg class="${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${PATHS[name]}</svg>`);
}

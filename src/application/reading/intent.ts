import type { DocumentKind, HabitCadence } from "../../domain";
import type { Clock } from "../language/time";
import type { ThingLine } from "../things/lines";

/** What a line in the + bar is understood to be: its kind, and the details of that kind. */

export type CaptureKind = "thing" | "expense" | "event" | "task" | "note" | "rhythm" | "person" | "journey" | "document";
export const CAPTURE_KINDS: readonly CaptureKind[] = ["thing", "task", "event", "expense", "person", "rhythm", "note", "journey", "document"];

export interface CaptureContext extends Clock {
    /** The habits of the journey in view, by title, so "did yoga" is that habit kept. */
    readonly habits?: readonly string[];
    /** No journey is in view, so a line over several days may be a new journey. */
    readonly noJourney?: boolean;
}

export interface CaptureIntent {
    readonly kind: CaptureKind;
    /** Cleaned title, item name or note text. */
    readonly text: string;
    readonly quantity?: number;
    /** Written with a question mark: not decided yet. */
    readonly maybe?: boolean;
    /** Written in parentheses after a thing. */
    readonly note?: string;
    /** A whole written line: several things, optionally under a group heading. */
    readonly items?: readonly ThingLine[];
    readonly group?: string;
    /** A thing bought or picked up during the trip. */
    readonly acquired?: boolean;
    /** A thing still to buy, borrow or find before packing. */
    readonly toGet?: boolean;
    /** A to-do that belongs before leaving ("before I go: …"). */
    readonly beforeTrip?: boolean;
    /** Money still to pay ("pay the hotel ₹5000 by friday"), rather than spent. */
    readonly planned?: boolean;
    readonly amount?: number;
    readonly category?: string;
    /** Local wall-clock "YYYY-MM-DDTHH:mm" in the trip's time zone; for money, only the day ("YYYY-MM-DD"). */
    readonly when?: string;
    /** True when the phrase named a time, not only a day. */
    readonly hasTime?: boolean;
    /** Rhythm: a habit's cadence. Without one, the words are an intention for the journey. */
    readonly cadence?: HabitCadence;
    /** People: the names in the phrase ("dinner with Ravi and Meera"). */
    readonly names?: readonly string[];
    /** People: someone you're going to meet, rather than someone already met. */
    readonly expected?: boolean;
    /** People: where you met or will meet ("at the café"). */
    readonly place?: string;
    /** People: how you met ("guide at the fort"). */
    readonly detail?: string;
    /** People: a phone number or an email, kept with them ("Ravi 98765 43210"). */
    readonly phone?: string;
    readonly email?: string;
    /** People: only their details, kept with them, rather than a meeting. */
    readonly contactOnly?: boolean;
    /** People expected: the plan's title, "Dinner with Ravi". */
    readonly planTitle?: string;
    /** A plan over several days: its last day ("YYYY-MM-DD"), as in "sat to mon" or "for 3 nights". */
    readonly until?: string;
    /**
     * Another reading just as likely, offered beside the guess: "dinner 8" (eight o'clock, or eight
     * spent), "next friday" said on a Tuesday (this Friday, or the one after), "tursday".
     */
    readonly alternative?: CaptureIntent;
    /** The reader isn't sure of the kind: the preview asks rather than states it ("Plan?"). */
    readonly unsure?: boolean;
    /** Records of the journey the line names besides its subject: "call Ravi once I reach Hyderabad" links Ravi. */
    readonly links?: readonly { readonly kind: string; readonly id: string; readonly name: string; readonly start?: number; readonly end?: number; readonly picked?: boolean; readonly choices?: readonly { readonly kind: string; readonly id: string; readonly name: string }[] }[];
    /** Rhythm: one of the journey's habits (by its title) kept on a day, rather than a new one. */
    readonly checkIn?: boolean;
    /** People and places: somewhere visited, rather than someone met. */
    readonly visited?: boolean;
    /** Money: the journey's budget, rather than spending. */
    readonly budget?: boolean;
    /** A plan's reminder, in minutes before it. */
    readonly remind?: number;
    /** Documents: what kind, its reference, and when it expires, as written. */
    readonly documentKind?: DocumentKind;
    readonly reference?: string;
    readonly expires?: string;
}


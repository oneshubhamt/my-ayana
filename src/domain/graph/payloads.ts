import { boolean, ContractError, integer, list, member, object, optional, text } from "./codec";
import { recordId } from "./identity";
import { carriedState, count, timeZone, webUrl } from "./record-values";
import { amount, currency, day, daySpan, moneyValue, position } from "./values";
import type { Kind } from "./schema";
import { intentData, momentData, noteData } from "./temporal-payloads";
import { trailData } from "./trail";
import { clockTime, reminder } from "./time";
import { fileData } from "./files";

const name = (value: unknown) => text(value, "name", 500);
const notes = (value: unknown) => text(value, "notes", 100_000);

function aliases(value: unknown): readonly string[] {
    const checked = list(value, name, 100);
    if (new Set(checked).size !== checked.length) throw new ContractError("Duplicate alternate name.");
    return checked;
}

function named(fields: Record<string, unknown>) {
    const label = name(fields["name"]);
    const otherNames = aliases(fields["aliases"]);
    if (otherNames.includes(label)) throw new ContractError("The main name is already present.");
    return { name: label, aliases: otherNames };
}

/** Home minor units per foreign minor unit, a positive exact rational, never a float. */
function exchangeRate(value: unknown) {
    const fields = object(value, ["currency", "numerator", "denominator"]);
    let numerator = count(fields["numerator"]), denominator = count(fields["denominator"]);
    let a = numerator, b = denominator;
    while (b) { const remainder = a % b; a = b; b = remainder; }
    numerator /= a; denominator /= a;
    return Object.freeze({ currency: currency(fields["currency"]), numerator, denominator });
}

function journeyData(value: unknown) {
    const fields = object(value, ["name", "dates", "zone", "stay", "currency", "rates", "landscape"]);
    const home = currency(fields["currency"]);
    const rates = list(fields["rates"], exchangeRate, 256);
    if (rates.some((rate) => rate.currency === home) || new Set(rates.map((rate) => rate.currency)).size !== rates.length) throw new ContractError("A journey needs distinct foreign exchange rates.");
    return Object.freeze({
        name: name(fields["name"]), ...optional("dates", fields["dates"], daySpan), zone: timeZone(fields["zone"]),
        stay: member(fields["stay"], ["short", "long"], "stay"), currency: home,
        rates: Object.freeze([...rates].sort((a, b) => a.currency < b.currency ? -1 : a.currency > b.currency ? 1 : 0)),
        ...optional("landscape", fields["landscape"], (raw) => member(raw, ["green hills", "meadow", "alpine", "palm coast", "tea terraces", "boulder hills", "desert", "city"], "landscape")),
    });
}

function placeData(value: unknown) {
    const fields = object(value, ["name", "aliases", "position", "atlasId", "notes"]);
    return Object.freeze({ ...named(fields),
        ...optional("position", fields["position"], position),
        ...optional("atlasId", fields["atlasId"], (raw) => text(raw, "atlas id", 200)),
        ...optional("notes", fields["notes"], notes),
    });
}

function contact(value: unknown) {
    const fields = object(value, ["kind", "value", "label"]);
    const kind = member(fields["kind"], ["phone", "email", "link", "other"], "contact kind");
    return Object.freeze({ kind, value: kind === "link" ? webUrl(fields["value"]) : text(fields["value"], "contact", 1000),
        ...optional("label", fields["label"], name) });
}

function personData(value: unknown) {
    const fields = object(value, ["name", "aliases", "contacts", "notes"]);
    return Object.freeze({ ...named(fields), contacts: list(fields["contacts"], contact, 100), ...optional("notes", fields["notes"], notes) });
}

function thingData(value: unknown) {
    const fields = object(value, ["name", "aliases", "essential", "quantity", "notes"]);
    // Group and guessed/confirmed provenance belong to the 'in' link, not a second field here.
    return Object.freeze({ ...named(fields), essential: boolean(fields["essential"]), quantity: count(fields["quantity"]), ...optional("notes", fields["notes"], notes) });
}

function headingData(value: unknown) {
    const fields = object(value, ["name"]);
    return Object.freeze({ name: name(fields["name"]) });
}

function carriedData(value: unknown) {
    const fields = object(value, ["thing", "condition", "quantity", "maybe", "toGet", "acquired", "order", "notes", "spot"]);
    return Object.freeze({
        thing: recordId(fields["thing"]), condition: carriedState(fields["condition"]), quantity: count(fields["quantity"]),
        maybe: boolean(fields["maybe"]), toGet: boolean(fields["toGet"]), acquired: boolean(fields["acquired"]),
        ...optional("order", fields["order"], (raw) => integer(raw, "list order")),
        ...optional("notes", fields["notes"], notes), ...optional("spot", fields["spot"], (raw) => text(raw, "exact spot", 1000)),
    });
}

function moneyData(value: unknown) {
    const fields = object(value, ["name", "value", "on", "due", "dueAt", "reminder", "method", "homeAmount", "position", "notes"]);
    const sum = moneyValue(fields["value"]);
    if (sum.state === "done" && fields["due"] !== undefined) throw new ContractError("A recorded sum has an occurrence day, not a deadline.");
    if (sum.state === "planned" && fields["on"] !== undefined) throw new ContractError("A planned sum has not happened yet.");
    if (fields["due"] !== undefined && fields["dueAt"] !== undefined) throw new ContractError("A payment deadline is a day or a clock time, not both.");
    if (sum.state === "done" && (fields["dueAt"] !== undefined || fields["reminder"] !== undefined)) throw new ContractError("A recorded sum has no pending deadline or reminder.");
    if (fields["reminder"] !== undefined && fields["dueAt"] === undefined) throw new ContractError("A payment reminder needs an explicit clock deadline.");
    const home = optional("homeAmount", fields["homeAmount"], amount);
    if (home.homeAmount && (!sum.amount || home.homeAmount.minor === 0 || home.homeAmount.currency === sum.amount.currency)) throw new ContractError("A home amount needs a known sum in a different currency.");
    return Object.freeze({ name: name(fields["name"]), value: sum,
        ...(sum.state === "done" ? { on: day(fields["on"]) } : optional("due", fields["due"], day)),
        ...optional("dueAt", fields["dueAt"], clockTime), ...optional("reminder", fields["reminder"], reminder),
        ...optional("method", fields["method"], (raw) => text(raw, "payment method", 100)), ...home,
        ...optional("position", fields["position"], position), ...optional("notes", fields["notes"], notes),
    });
}

function budgetData(value: unknown) {
    const fields = object(value, ["limit", "span"]);
    return Object.freeze({ limit: amount(fields["limit"]), ...optional("span", fields["span"], daySpan) });
}

function documentData(value: unknown) {
    const fields = object(value, ["name", "type", "number", "url", "expires", "reminderDays", "notes"]);
    if (fields["reminderDays"] !== undefined && fields["expires"] === undefined) throw new ContractError("An expiry reminder needs an expiry date.");
    return Object.freeze({ name: name(fields["name"]), type: text(fields["type"], "document type", 100),
        ...optional("number", fields["number"], (raw) => text(raw, "document number", 500)),
        ...optional("url", fields["url"], webUrl), ...optional("expires", fields["expires"], day),
        ...optional("reminderDays", fields["reminderDays"], (raw) => integer(raw, "expiry reminder days")),
        ...optional("notes", fields["notes"], notes),
    });
}

interface PayloadCodec { readonly version: number; readonly decode: (raw: unknown) => object }
/** Deliberately partial while foundations are built. Unimplemented kinds must fail closed. */
export const RECORD_CODECS = Object.freeze({
    file: Object.freeze({ version: 1, decode: fileData }),
    trail: Object.freeze({ version: 1, decode: trailData }),
    journey: Object.freeze({ version: 1, decode: journeyData }),
    place: Object.freeze({ version: 1, decode: placeData }),
    person: Object.freeze({ version: 1, decode: personData }),
    thing: Object.freeze({ version: 1, decode: thingData }),
    group: Object.freeze({ version: 1, decode: headingData }),
    carried: Object.freeze({ version: 1, decode: carriedData }),
    money: Object.freeze({ version: 2, decode: moneyData }),
    budget: Object.freeze({ version: 1, decode: budgetData }),
    category: Object.freeze({ version: 1, decode: headingData }),
    document: Object.freeze({ version: 1, decode: documentData }),
    intent: Object.freeze({ version: 1, decode: intentData }),
    moment: Object.freeze({ version: 1, decode: momentData }),
    note: Object.freeze({ version: 1, decode: noteData }),
} satisfies Partial<Record<Kind, PayloadCodec>>);

export type RecordKind = keyof typeof RECORD_CODECS;
export type RecordData<K extends RecordKind> = ReturnType<typeof RECORD_CODECS[K]["decode"]>;

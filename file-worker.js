"use strict";
(() => {
  // src/domain/graph/codec.ts
  var ContractError = class extends Error {
    constructor(message) {
      super(message);
      this.name = "ContractError";
    }
  };
  function object(value, fields) {
    if (value === null || typeof value !== "object" || Array.isArray(value)) throw new ContractError("Expected an object.");
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) throw new ContractError("Expected a plain data object.");
    const result = value;
    for (const key of Reflect.ownKeys(result)) {
      if (typeof key !== "string" || !fields.includes(key)) throw new ContractError(`Unknown field: ${String(key)}.`);
      const descriptor = Object.getOwnPropertyDescriptor(result, key);
      if (!descriptor?.enumerable || !("value" in descriptor)) throw new ContractError("Expected enumerable data fields.");
    }
    return result;
  }
  function text(value, label, limit) {
    if (typeof value !== "string" || !value.trim() || value.length > limit) throw new ContractError(`Invalid ${label}.`);
    return value.trim();
  }
  function integer(value, label, minimum = 0) {
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < minimum) throw new ContractError(`Invalid ${label}.`);
    return value === 0 ? 0 : value;
  }
  function member(value, allowed, label) {
    if (typeof value !== "string" || !allowed.includes(value)) throw new ContractError(`Invalid ${label}.`);
    return value;
  }
  function boolean(value) {
    if (typeof value !== "boolean") throw new ContractError("Expected a boolean.");
    return value;
  }
  function list(value, decode, limit) {
    if (!Array.isArray(value) || value.length > limit) throw new ContractError("Invalid list size.");
    return Object.freeze(Array.from(value, decode));
  }
  function optional(key, value, decode) {
    return value === void 0 ? {} : { [key]: decode(value) };
  }

  // src/domain/graph/identity.ts
  function uuid(value) {
    if (typeof value !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value)) throw new ContractError("Invalid canonical UUID.");
    return value;
  }
  function recordId(value) {
    const id = uuid(value);
    if (id[14] !== "5" && id[14] !== "7") throw new ContractError("Record ids must be UUIDv5 or UUIDv7.");
    return id;
  }

  // src/domain/graph/record-values.ts
  var knownZones = /* @__PURE__ */ new Set();
  function timeZone(value) {
    if (typeof value !== "string" || value.length > 100 || !/^[A-Za-z][A-Za-z0-9._+-]*(?:\/[A-Za-z0-9._+-]+)*$/.test(value)) throw new ContractError("Invalid named time zone.");
    if (knownZones.has(value)) return value;
    try {
      Temporal.Instant.fromEpochMilliseconds(0).toZonedDateTimeISO(value);
    } catch {
      throw new ContractError("Unknown time zone.");
    }
    if (knownZones.size >= 128) knownZones.delete(knownZones.values().next().value);
    knownZones.add(value);
    return value;
  }
  function recordedInstant(value) {
    const fields = object(value, ["milliseconds", "zone"]);
    const milliseconds = integer(fields["milliseconds"], "instant milliseconds", -621355968e5);
    if (milliseconds > 253402300799999) throw new ContractError("Instant is outside years 0001–9999.");
    return Object.freeze({ milliseconds, zone: timeZone(fields["zone"]) });
  }
  var CARRIED_STATES = ["need", "ready", "packed", "with-me", "packed-for-home", "home"];
  function carriedState(value) {
    const fields = object(value, ["state", "previous"]);
    if (fields["state"] === "lost") return Object.freeze({ state: "lost", previous: member(fields["previous"], CARRIED_STATES, "previous carried state") });
    if (fields["previous"] !== void 0) throw new ContractError("Only a lost thing retains its previous state.");
    return Object.freeze({ state: member(fields["state"], CARRIED_STATES, "carried state") });
  }
  function count(value) {
    return integer(value, "count", 1);
  }
  function webUrl(value) {
    if (typeof value !== "string" || value !== value.trim() || value.length > 4096 || /[\u0000-\u0020\u007f]/.test(value)) throw new ContractError("Invalid web link.");
    let url;
    try {
      url = new URL(value);
    } catch {
      throw new ContractError("Invalid web link.");
    }
    if (!/^https?:\/\//i.test(value) || !["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new ContractError("Use an HTTP or HTTPS link without credentials.");
    return value;
  }

  // src/domain/graph/currencies.ts
  var groups = [
    [0, "BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX UYI VND VUV XAF XOF XPF"],
    [2, "AED AFN ALL AMD AOA ARS AUD AWG AZN BAM BBD BDT BMD BND BOB BOV BRL BSD BTN BWP BYN BZD CAD CDF CHE CHF CHW CNY COP COU CRC CUP CVE CZK DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GTQ GYD HKD HNL HTG HUF IDR ILS INR IRR JMD KES KGS KHR KPW KYD KZT LAK LBP LKR LRD LSL MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MXV MYR MZN NAD NGN NIO NOK NPR NZD PAB PEN PGK PHP PKR PLN QAR RON RSD RUB SAR SBD SCR SDG SEK SGD SHP SLE SOS SRD SSP STN SVC SYP SZL THB TJS TMT TOP TRY TTD TWD TZS UAH USD USN UYU UZS VED VES WST XAD XCD XCG YER ZAR ZMW ZWG"],
    [3, "BHD IQD JOD KWD LYD OMR TND"],
    [4, "CLF UYW"]
  ];
  var CURRENCY_MINOR_UNITS = Object.freeze(Object.fromEntries(
    groups.flatMap(([digits, codes]) => codes.split(" ").map((code) => [code, digits]))
  ));

  // src/domain/graph/values.ts
  var knownDays = /* @__PURE__ */ new Map();
  function plainDay(value) {
    if (typeof value !== "string") throw new ContractError("Invalid calendar day.");
    const known = knownDays.get(value);
    if (known) return known;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) throw new ContractError("Invalid calendar day.");
    let date;
    try {
      date = Temporal.PlainDate.from(value);
    } catch {
      throw new ContractError("Invalid calendar day.");
    }
    if (knownDays.size >= 4096) knownDays.clear();
    knownDays.set(value, date);
    return date;
  }
  function day(value) {
    plainDay(value);
    return value;
  }
  function utcDayStart(value) {
    return plainDay(value).toZonedDateTime("UTC").epochMilliseconds;
  }
  function daySpan(value) {
    const fields = object(value, ["first", "last"]);
    const first = day(fields["first"]), last = day(fields["last"]);
    if (last < first) throw new ContractError("The last day precedes the first.");
    return Object.freeze({ first, last });
  }
  function position(value) {
    const fields = object(value, ["latitude", "longitude", "accuracy"]);
    const latitude = fields["latitude"], longitude = fields["longitude"], accuracy = fields["accuracy"];
    if (typeof latitude !== "number" || !Number.isFinite(latitude) || Math.abs(latitude) > 90 || typeof longitude !== "number" || !Number.isFinite(longitude) || Math.abs(longitude) > 180 || typeof accuracy !== "number" || !Number.isFinite(accuracy) || accuracy < 0) throw new ContractError("Invalid position.");
    return Object.freeze({ latitude: latitude === 0 ? 0 : latitude, longitude: longitude === 0 ? 0 : longitude, accuracy: accuracy === 0 ? 0 : accuracy });
  }
  function currency(value) {
    if (typeof value !== "string" || !Object.prototype.hasOwnProperty.call(CURRENCY_MINOR_UNITS, value)) throw new ContractError("Unsupported currency.");
    return value;
  }
  function amount(value) {
    const fields = object(value, ["minor", "currency"]);
    return Object.freeze({ minor: integer(fields["minor"], "amount"), currency: currency(fields["currency"]) });
  }
  function moneyValue(value) {
    const fields = object(value, ["state", "direction", "amount"]);
    const state = member(fields["state"], ["planned", "done"], "money state");
    const direction = member(fields["direction"], ["in", "out"], "money direction");
    if (fields["amount"] === void 0) {
      if (state === "done") throw new ContractError("A recorded sum needs an amount.");
      return Object.freeze({ state, direction });
    }
    const known = amount(fields["amount"]);
    if (known.minor === 0) throw new ContractError("A sum must be positive.");
    return Object.freeze({ state, direction, amount: known });
  }

  // src/domain/graph/time.ts
  function localTime(value) {
    if (typeof value !== "string" || !/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{3})?)?$/.test(value)) throw new ContractError("Invalid local clock time.");
    return value.length === 5 ? `${value}:00.000` : value.length === 8 ? `${value}.000` : value;
  }
  function clockTime(value) {
    const fields = object(value, ["day", "time", "zone", "disambiguation"]);
    return Object.freeze({
      day: day(fields["day"]),
      time: localTime(fields["time"]),
      zone: timeZone(fields["zone"]),
      disambiguation: member(fields["disambiguation"], ["compatible"], "DST disambiguation")
    });
  }
  function resolveClock(value) {
    const checked = clockTime(value);
    const [year, month, date] = checked.day.split("-").map(Number);
    const [hour, minute, seconds] = checked.time.split(":");
    const [second, millisecond] = seconds.split(".").map(Number);
    const zoned = Temporal.ZonedDateTime.from({
      year,
      month,
      day: date,
      hour: Number(hour),
      minute: Number(minute),
      second,
      millisecond,
      timeZone: checked.zone,
      calendar: "iso8601"
    }, { overflow: "reject", disambiguation: checked.disambiguation });
    return recordedInstant({ milliseconds: zoned.epochMilliseconds, zone: checked.zone });
  }
  function clockAt(value) {
    const checked = recordedInstant(value), zoned = Temporal.Instant.fromEpochMilliseconds(checked.milliseconds).toZonedDateTimeISO(checked.zone);
    const pad = (n, width = 2) => String(n).padStart(width, "0");
    return clockTime({
      day: `${pad(zoned.year, 4)}-${pad(zoned.month)}-${pad(zoned.day)}`,
      time: `${pad(zoned.hour)}:${pad(zoned.minute)}:${pad(zoned.second)}.${pad(zoned.millisecond, 3)}`,
      zone: checked.zone,
      disambiguation: "compatible"
    });
  }
  function duration(value) {
    const fields = object(value, ["unit", "value"]);
    const unit = member(fields["unit"], ["minutes", "days"], "duration unit"), count2 = integer(fields["value"], "duration");
    if (count2 > (unit === "days" ? 36600 : 52704e3)) throw new ContractError("Duration is out of range.");
    return Object.freeze({ unit, value: count2 });
  }
  function reminder(value) {
    const fields = object(value, ["lead", "snoozedUntil"]);
    return Object.freeze({ lead: duration(fields["lead"]), ...optional("snoozedUntil", fields["snoozedUntil"], recordedInstant) });
  }
  function when(value) {
    const fields = object(value, ["type", "day", "span", "start", "end", "at"]);
    const type = member(fields["type"], ["day", "by-day", "days", "clock", "by-clock", "before-leaving", "arrival"], "when");
    switch (type) {
      case "day":
      case "by-day":
        object(value, ["type", "day"]);
        return Object.freeze({ type, day: day(fields["day"]) });
      case "days":
        object(value, ["type", "span"]);
        return Object.freeze({ type, span: daySpan(fields["span"]) });
      case "by-clock":
        object(value, ["type", "at"]);
        return Object.freeze({ type, at: clockTime(fields["at"]) });
      case "clock": {
        object(value, ["type", "start", "end"]);
        const start = clockTime(fields["start"]), end = optional("end", fields["end"], clockTime);
        if (end.end && resolveClock(end.end).milliseconds <= resolveClock(start).milliseconds) throw new ContractError("An interval must end after it starts in UTC.");
        return Object.freeze({ type, start, ...end });
      }
      case "before-leaving":
      case "arrival":
        object(value, ["type"]);
        return Object.freeze({ type });
    }
  }

  // src/domain/graph/recurrence.ts
  function nominal(value) {
    const fields = object(value, ["day", "time"]);
    return Object.freeze({ day: day(fields["day"]), ...optional("time", fields["time"], localTime) });
  }
  function recurrenceAnchor(value) {
    const fields = object(value, ["day", "time", "zone"]);
    return Object.freeze({ day: day(fields["day"]), zone: timeZone(fields["zone"]), ...optional("time", fields["time"], localTime) });
  }
  function occurrenceKey(value) {
    const checked = nominal(value);
    return checked.time === void 0 ? `day:${checked.day}` : `time:${checked.day}T${checked.time}`;
  }
  var MAX_OCCURRENCES = 1e4;
  function unique(values, key) {
    const keys = values.map(key);
    if (new Set(keys).size !== keys.length) throw new ContractError("Duplicate recurrence value.");
    return Object.freeze([...values].sort((a, b) => key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
  }
  function bounded(value, label, maximum) {
    const checked = integer(value, label, 1);
    if (checked > maximum) throw new ContractError(`${label} is too large.`);
    return checked;
  }
  function repeat(value) {
    const fields = object(value, ["type", "scope", "until", "frequency", "interval", "weekdays", "monthDays", "times", "count", "except", "also", "moves", "unit", "target"]);
    const type = member(fields["type"], ["schedule", "quota"], "repeat type");
    const base = { scope: member(fields["scope"], ["journey", "independent"], "repeat scope"), ...optional("until", fields["until"], day) };
    if (type === "quota") {
      object(value, ["type", "scope", "until", "unit", "target"]);
      return Object.freeze({
        type,
        ...base,
        unit: member(fields["unit"], ["day", "week", "month"], "quota period"),
        ...optional("target", fields["target"], (raw) => bounded(raw, "quota target", 1e6))
      });
    }
    object(value, ["type", "scope", "until", "frequency", "interval", "weekdays", "monthDays", "times", "count", "except", "also", "moves"]);
    const frequency = member(fields["frequency"], ["day", "week", "month"], "repeat frequency");
    const weekdays = optional("weekdays", fields["weekdays"], (raw) => unique(list(raw, (n) => bounded(n, "ISO weekday", 7), 7), String));
    const monthDays = optional("monthDays", fields["monthDays"], (raw) => unique(list(raw, (n) => {
      const result = integer(n, "month day", -31);
      if (result === 0 || result > 31) throw new ContractError("Invalid month day.");
      return result;
    }, 62), String));
    if (weekdays.weekdays?.length === 0 || frequency === "week" && !weekdays.weekdays) throw new ContractError("Weekly schedules need selected weekdays.");
    if (frequency === "month" ? !monthDays.monthDays?.length || weekdays.weekdays !== void 0 : monthDays.monthDays !== void 0) throw new ContractError("Month-day selections belong to monthly schedules.");
    const times = optional("times", fields["times"], (raw) => unique(list(raw, localTime, 96), String));
    if (times.times?.length === 0) throw new ContractError("An intraday schedule needs times.");
    const count2 = optional("count", fields["count"], (raw) => bounded(raw, "occurrence count", MAX_OCCURRENCES));
    if (count2.count !== void 0 && base.until !== void 0) throw new ContractError("Choose an occurrence count or an end day.");
    const except = unique(list(fields["except"], nominal, 1e3), occurrenceKey);
    const also = unique(list(fields["also"], nominal, 1e3), occurrenceKey);
    const moves = unique(list(fields["moves"], (raw) => {
      const fields2 = object(raw, ["from", "to"]);
      const from = nominal(fields2["from"]), to = nominal(fields2["to"]);
      if (occurrenceKey(from) === occurrenceKey(to)) throw new ContractError("A move must change the actual time.");
      return Object.freeze({ from, to });
    }, 1e3), (move) => occurrenceKey(move.from));
    if (moves.some((move) => except.some((excluded) => occurrenceKey(excluded) === occurrenceKey(move.from)))) throw new ContractError("An excluded occurrence cannot also move.");
    return Object.freeze({ type, ...base, frequency, interval: bounded(fields["interval"], "repeat interval", 1200), ...weekdays, ...monthDays, ...times, ...count2, except, also, moves });
  }

  // src/domain/graph/temporal-payloads.ts
  function intentStatus(value) {
    const fields = object(value, ["state", "at"]);
    const state = member(fields["state"], ["open", "done", "reached", "cancelled"], "intent state");
    if (state === "open") {
      if (fields["at"] !== void 0) throw new ContractError("An open intent has no completion or cancellation time.");
      return Object.freeze({ state });
    }
    return Object.freeze({ state, at: recordedInstant(fields["at"]) });
  }
  function intentData(value) {
    const fields = object(value, ["name", "end", "status", "important", "when", "repeat", "rhythmStart", "zone", "reminder", "notes"]);
    const result = Object.freeze({
      name: text(fields["name"], "intent name", 500),
      end: member(fields["end"], ["action", "state"], "intent end"),
      status: intentStatus(fields["status"]),
      important: boolean(fields["important"]),
      ...optional("when", fields["when"], when),
      ...optional("repeat", fields["repeat"], repeat),
      ...optional("rhythmStart", fields["rhythmStart"], recurrenceAnchor),
      ...optional("zone", fields["zone"], timeZone),
      ...optional("reminder", fields["reminder"], reminder),
      ...optional("notes", fields["notes"], (raw) => text(raw, "intent notes", 1e5))
    });
    if (result.status.state === "done" && result.end !== "action" || result.status.state === "reached" && result.end !== "state") throw new ContractError("The completion state does not match the intent's end.");
    if (result.repeat) {
      if (result.status.state === "done" || result.status.state === "reached") throw new ContractError("A repeating intent is kept through moments, never completed as a whole.");
      if (result.when && result.rhythmStart) throw new ContractError("A plan and a rhythm cannot both supply the repeat anchor.");
      if (!result.when && !result.rhythmStart) throw new ContractError("A habit needs its rhythm start.");
      if (result.when && !["day", "days", "clock"].includes(result.when.type)) throw new ContractError("Only calendar plans can repeat; deadlines and arrival triggers cannot.");
    } else if (result.rhythmStart) throw new ContractError("A rhythm start requires a repeat rule.");
    if (result.zone && (!result.repeat || result.when?.type !== "day" && result.when?.type !== "days")) throw new ContractError("Only day-based repetition needs a separate zone.");
    const timed = result.when?.type === "clock" || result.when?.type === "by-clock" || result.rhythmStart?.time !== void 0;
    if (result.reminder && !timed) throw new ContractError("A reminder needs a clock time; a day or arrival does not invent one.");
    return result;
  }
  function occurred(value) {
    const fields = object(value, ["type", "day", "at"]);
    const type = member(fields["type"], ["day", "instant"], "moment time");
    if (type === "day") {
      object(value, ["type", "day"]);
      return Object.freeze({ type, day: day(fields["day"]) });
    }
    object(value, ["type", "at"]);
    return Object.freeze({ type, at: recordedInstant(fields["at"]) });
  }
  function momentData(value) {
    const fields = object(value, ["name", "notes", "occurred", "quantity", "position", "nominal", "nominalIntent"]);
    if (fields["nominal"] === void 0 !== (fields["nominalIntent"] === void 0)) throw new ContractError("A nominal occurrence retains its intent namespace.");
    return Object.freeze({
      ...optional("nominalIntent", fields["nominalIntent"], recordId),
      ...optional("name", fields["name"], (raw) => text(raw, "moment name", 500)),
      ...optional("notes", fields["notes"], (raw) => text(raw, "moment notes", 1e5)),
      ...optional("occurred", fields["occurred"], occurred),
      ...optional("quantity", fields["quantity"], (raw) => integer(raw, "moment quantity", 1)),
      ...optional("position", fields["position"], position),
      ...optional("nominal", fields["nominal"], nominal)
    });
  }
  function writingSession(value) {
    const fields = object(value, ["first", "last", "position"]);
    const first = recordedInstant(fields["first"]), last = recordedInstant(fields["last"]);
    if (first.milliseconds > last.milliseconds || first.zone !== last.zone || clockAt(first).day !== clockAt(last).day) throw new ContractError("A writing session stays on one local day in one zone.");
    return Object.freeze({ first, last, ...optional("position", fields["position"], position) });
  }
  function writingKey(value) {
    return JSON.stringify([clockAt(value.first).day, value.first.zone, value.position ?? null]);
  }
  function writingSessions(value) {
    const entries = list(value, writingSession, 1e4), grouped = /* @__PURE__ */ new Map();
    for (const entry of entries) {
      const key = writingKey(entry), previous = grouped.get(key);
      grouped.set(key, previous ? Object.freeze({
        ...previous,
        first: previous.first.milliseconds < entry.first.milliseconds ? previous.first : entry.first,
        last: previous.last.milliseconds > entry.last.milliseconds ? previous.last : entry.last
      }) : entry);
    }
    return Object.freeze([...grouped.values()].sort((a, b) => a.first.milliseconds - b.first.milliseconds || (writingKey(a) < writingKey(b) ? -1 : 1)));
  }
  function noteData(value) {
    const fields = object(value, ["type", "text", "pinned", "importantUntil", "sessions"]);
    if (typeof fields["text"] !== "string" || fields["text"].length > 1e6 || fields["text"].length > 0 && !fields["text"].trim()) throw new ContractError("Invalid note text.");
    return Object.freeze({
      type: member(fields["type"], ["journal", "note", "decision", "reflection", "final-reflection"], "note type"),
      text: fields["text"].trim(),
      pinned: boolean(fields["pinned"]),
      ...optional("importantUntil", fields["importantUntil"], day),
      sessions: writingSessions(fields["sessions"])
    });
  }

  // src/domain/graph/trail.ts
  var TRAIL_POINTS_PER_CHUNK = 1024;
  var TRAIL_CHUNKS_PER_DAY = 8;
  function unpackTrail(date, packed) {
    day(date);
    if (packed.length > Math.ceil(TRAIL_POINTS_PER_CHUNK * 16 / 3) * 4 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(packed)) throw new ContractError("Invalid packed trail.");
    const bytes = Uint8Array.from(atob(packed), (character) => character.charCodeAt(0));
    if (bytes.length % 16 || btoa(String.fromCharCode(...bytes)) !== packed) throw new ContractError("Invalid trail bytes.");
    const view = new DataView(bytes.buffer), midnight = utcDayStart(day(date)), points = [];
    let previous = -1;
    for (let offset = 0; offset < bytes.length; offset += 16) {
      const time = view.getUint32(offset), latitude = view.getInt32(offset + 4) / 1e5, longitude = view.getInt32(offset + 8) / 1e5, accuracy = view.getUint32(offset + 12);
      if (time >= 864e5 || time <= previous || Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || accuracy > 1e6) throw new ContractError("Invalid or unordered trail point.");
      points.push(Object.freeze({ milliseconds: midnight + time, latitude, longitude, accuracy }));
      previous = time;
    }
    return Object.freeze(points);
  }
  function trailData(value) {
    const fields = object(value, ["day", "part", "points", "zone", "forgottenThrough"]), date = day(fields["day"]), part = integer(fields["part"], "trail part");
    if (part >= TRAIL_CHUNKS_PER_DAY) throw new ContractError("Too many trail chunks in one day.");
    const points = fields["points"] === "" ? "" : text(fields["points"], "packed trail", 22e3), decoded = unpackTrail(date, points);
    const forgottenThrough = fields["forgottenThrough"] === void 0 ? void 0 : integer(fields["forgottenThrough"], "forgotten trail boundary", -621355968e5);
    if (forgottenThrough !== void 0 && decoded.some((point) => point.milliseconds <= forgottenThrough)) throw new ContractError("A forgotten point cannot return.");
    return Object.freeze({ day: date, part, points, zone: timeZone(fields["zone"]), ...forgottenThrough === void 0 ? {} : { forgottenThrough } });
  }

  // src/domain/graph/payloads.ts
  var name = (value) => text(value, "name", 500);
  var notes = (value) => text(value, "notes", 1e5);
  function aliases(value) {
    const checked = list(value, name, 100);
    if (new Set(checked).size !== checked.length) throw new ContractError("Duplicate alternate name.");
    return checked;
  }
  function named(fields) {
    const label = name(fields["name"]);
    const otherNames = aliases(fields["aliases"]);
    if (otherNames.includes(label)) throw new ContractError("The main name is already present.");
    return { name: label, aliases: otherNames };
  }
  function exchangeRate(value) {
    const fields = object(value, ["currency", "numerator", "denominator"]);
    let numerator = count(fields["numerator"]), denominator = count(fields["denominator"]);
    let a = numerator, b = denominator;
    while (b) {
      const remainder = a % b;
      a = b;
      b = remainder;
    }
    numerator /= a;
    denominator /= a;
    return Object.freeze({ currency: currency(fields["currency"]), numerator, denominator });
  }
  function journeyData(value) {
    const fields = object(value, ["name", "dates", "zone", "stay", "currency", "rates", "landscape"]);
    const home = currency(fields["currency"]);
    const rates = list(fields["rates"], exchangeRate, 256);
    if (rates.some((rate) => rate.currency === home) || new Set(rates.map((rate) => rate.currency)).size !== rates.length) throw new ContractError("A journey needs distinct foreign exchange rates.");
    return Object.freeze({
      name: name(fields["name"]),
      ...optional("dates", fields["dates"], daySpan),
      zone: timeZone(fields["zone"]),
      stay: member(fields["stay"], ["short", "long"], "stay"),
      currency: home,
      rates: Object.freeze([...rates].sort((a, b) => a.currency < b.currency ? -1 : a.currency > b.currency ? 1 : 0)),
      ...optional("landscape", fields["landscape"], (raw) => member(raw, ["green hills", "meadow", "alpine", "palm coast", "tea terraces", "boulder hills", "desert", "city"], "landscape"))
    });
  }
  function placeData(value) {
    const fields = object(value, ["name", "aliases", "position", "atlasId", "notes"]);
    return Object.freeze({
      ...named(fields),
      ...optional("position", fields["position"], position),
      ...optional("atlasId", fields["atlasId"], (raw) => text(raw, "atlas id", 200)),
      ...optional("notes", fields["notes"], notes)
    });
  }
  function contact(value) {
    const fields = object(value, ["kind", "value", "label"]);
    const kind = member(fields["kind"], ["phone", "email", "link", "other"], "contact kind");
    return Object.freeze({
      kind,
      value: kind === "link" ? webUrl(fields["value"]) : text(fields["value"], "contact", 1e3),
      ...optional("label", fields["label"], name)
    });
  }
  function personData(value) {
    const fields = object(value, ["name", "aliases", "contacts", "notes"]);
    return Object.freeze({ ...named(fields), contacts: list(fields["contacts"], contact, 100), ...optional("notes", fields["notes"], notes) });
  }
  function thingData(value) {
    const fields = object(value, ["name", "aliases", "essential", "quantity", "notes"]);
    return Object.freeze({ ...named(fields), essential: boolean(fields["essential"]), quantity: count(fields["quantity"]), ...optional("notes", fields["notes"], notes) });
  }
  function headingData(value) {
    const fields = object(value, ["name"]);
    return Object.freeze({ name: name(fields["name"]) });
  }
  function carriedData(value) {
    const fields = object(value, ["thing", "condition", "quantity", "maybe", "toGet", "acquired", "order", "notes", "spot"]);
    return Object.freeze({
      thing: recordId(fields["thing"]),
      condition: carriedState(fields["condition"]),
      quantity: count(fields["quantity"]),
      maybe: boolean(fields["maybe"]),
      toGet: boolean(fields["toGet"]),
      acquired: boolean(fields["acquired"]),
      ...optional("order", fields["order"], (raw) => integer(raw, "list order")),
      ...optional("notes", fields["notes"], notes),
      ...optional("spot", fields["spot"], (raw) => text(raw, "exact spot", 1e3))
    });
  }
  function moneyData(value) {
    const fields = object(value, ["name", "value", "on", "due", "dueAt", "reminder", "method", "homeAmount", "position", "notes"]);
    const sum = moneyValue(fields["value"]);
    if (sum.state === "done" && fields["due"] !== void 0) throw new ContractError("A recorded sum has an occurrence day, not a deadline.");
    if (sum.state === "planned" && fields["on"] !== void 0) throw new ContractError("A planned sum has not happened yet.");
    if (fields["due"] !== void 0 && fields["dueAt"] !== void 0) throw new ContractError("A payment deadline is a day or a clock time, not both.");
    if (sum.state === "done" && (fields["dueAt"] !== void 0 || fields["reminder"] !== void 0)) throw new ContractError("A recorded sum has no pending deadline or reminder.");
    if (fields["reminder"] !== void 0 && fields["dueAt"] === void 0) throw new ContractError("A payment reminder needs an explicit clock deadline.");
    const home = optional("homeAmount", fields["homeAmount"], amount);
    if (home.homeAmount && (!sum.amount || home.homeAmount.minor === 0 || home.homeAmount.currency === sum.amount.currency)) throw new ContractError("A home amount needs a known sum in a different currency.");
    return Object.freeze({
      name: name(fields["name"]),
      value: sum,
      ...sum.state === "done" ? { on: day(fields["on"]) } : optional("due", fields["due"], day),
      ...optional("dueAt", fields["dueAt"], clockTime),
      ...optional("reminder", fields["reminder"], reminder),
      ...optional("method", fields["method"], (raw) => text(raw, "payment method", 100)),
      ...home,
      ...optional("position", fields["position"], position),
      ...optional("notes", fields["notes"], notes)
    });
  }
  function budgetData(value) {
    const fields = object(value, ["limit", "span"]);
    return Object.freeze({ limit: amount(fields["limit"]), ...optional("span", fields["span"], daySpan) });
  }
  function documentData(value) {
    const fields = object(value, ["name", "type", "number", "url", "expires", "reminderDays", "notes"]);
    if (fields["reminderDays"] !== void 0 && fields["expires"] === void 0) throw new ContractError("An expiry reminder needs an expiry date.");
    return Object.freeze({
      name: name(fields["name"]),
      type: text(fields["type"], "document type", 100),
      ...optional("number", fields["number"], (raw) => text(raw, "document number", 500)),
      ...optional("url", fields["url"], webUrl),
      ...optional("expires", fields["expires"], day),
      ...optional("reminderDays", fields["reminderDays"], (raw) => integer(raw, "expiry reminder days")),
      ...optional("notes", fields["notes"], notes)
    });
  }
  var RECORD_CODECS = Object.freeze({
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
    note: Object.freeze({ version: 1, decode: noteData })
  });

  // src/domain/graph/schema.ts
  var KINDS = ["journey", "place", "person", "thing", "group", "carried", "intent", "moment", "money", "budget", "category", "document", "note", "file", "trail"];
  var library = { owners: [], required: false };
  var journey = { owners: ["journey"], required: false };
  var ownedJourney = { owners: ["journey"], required: true };
  var OWNERSHIP = {
    journey: library,
    place: library,
    person: library,
    thing: library,
    group: library,
    category: library,
    carried: ownedJourney,
    trail: ownedJourney,
    intent: journey,
    moment: journey,
    money: journey,
    budget: journey,
    document: journey,
    note: journey,
    // Files attach to records, never other files: no recursive attachment containers.
    file: { owners: KINDS.filter((kind) => kind !== "file"), required: false }
  };
  var ROLES = {
    at: [{ from: ["intent", "money", "moment", "carried", "document", "person"], to: ["place"], cardinality: "one" }],
    with: [
      { from: ["intent", "money", "moment", "journey"], to: ["person"], cardinality: "many" },
      { from: ["carried"], to: ["person"], cardinality: "one" }
    ],
    about: [
      { from: ["intent", "money", "moment"], to: ["thing"], cardinality: "many" },
      { from: ["intent", "money"], to: ["document"], cardinality: "many" }
    ],
    for: [
      { from: ["intent", "money", "document"], to: ["intent"], cardinality: "one" },
      { from: ["money"], to: ["money"], cardinality: "one" },
      { from: ["carried"], to: ["intent"], cardinality: "many" }
    ],
    from: [
      { from: ["moment"], to: ["intent"], cardinality: "one" },
      { from: ["intent"], to: ["moment"], cardinality: "one" }
    ],
    in: [
      { from: ["money", "budget"], to: ["category"], cardinality: "one" },
      { from: ["thing"], to: ["group"], cardinality: "one" },
      { from: ["carried"], to: ["carried"], cardinality: "one", sameOwner: true },
      { from: ["place"], to: ["place"], cardinality: "one" },
      { from: ["journey"], to: ["journey"], cardinality: "one" }
    ],
    to: [{ from: ["journey"], to: ["place"], cardinality: "many" }],
    uses: [{ from: ["journey"], to: ["document"], cardinality: "many", libraryTarget: true }],
    whose: [{ from: ["document"], to: ["person"], cardinality: "one" }],
    knows: [{ from: ["person"], to: ["person"], cardinality: "many" }],
    mentions: [{ from: ["note"], to: KINDS, cardinality: "many" }],
    shows: [{ from: ["file"], to: KINDS, cardinality: "many" }]
  };
  var ROLE_NAMES = Object.keys(ROLES);

  // src/domain/graph/settings.ts
  var DEFAULT_SETTINGS = Object.freeze({ theme: "system", sky: "living", moon: "tithi", defaultCurrency: "INR", shortcut: "things", reader: "lattice", grouping: "on", learning: "off" });
  var SETTING_KEYS = Object.freeze(Object.keys(DEFAULT_SETTINGS));

  // src/domain/graph/files.ts
  var FILE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif", "application/pdf", "audio/mpeg", "audio/wav", "audio/ogg", "audio/flac", "audio/mp4", "audio/webm"];
  var FILE_LIMITS = Object.freeze({ image: 12 * 1024 ** 2, other: 64 * 1024 ** 2, side: 4096, pixels: 12e6, archive: 512 * 1024 ** 2, manifest: 64 * 1024 ** 2 });
  var fileLimit = (type) => type.startsWith("image/") ? FILE_LIMITS.image : FILE_LIMITS.other;
  function fileData(value) {
    const fields = object(value, ["name", "type", "size", "hash", "width", "height"]);
    const type = member(fields["type"], FILE_TYPES, "file type"), name2 = text(fields["name"], "file name", 160), hash = text(fields["hash"], "file checksum", 64);
    if (/[\u0000-\u001f\u007f]/.test(name2) || !/^[a-f0-9]{64}$/.test(hash)) throw new ContractError("Invalid file name or checksum.");
    const size = integer(fields["size"], "file bytes", 1);
    if (size > fileLimit(type)) throw new ContractError("This file exceeds its size limit.");
    const width = optional("width", fields["width"], (value2) => integer(value2, "image width", 1));
    const height = optional("height", fields["height"], (value2) => integer(value2, "image height", 1));
    if ((width.width ?? 0) > FILE_LIMITS.side || (height.height ?? 0) > FILE_LIMITS.side) throw new ContractError("This image exceeds its dimension limit.");
    if (type.startsWith("image/") ? !width.width || !height.height || width.width * height.height > FILE_LIMITS.pixels : width.width || height.height) throw new ContractError("Invalid image dimensions.");
    return Object.freeze({ name: name2, type, size, hash, ...width, ...height });
  }

  // src/data/file-images.ts
  async function prepareImage(file, thumbnail = false) {
    const source = await createImageBitmap(file);
    let canvas;
    try {
      const { width, height } = source;
      if (!width || !height) throw new Error("This image has no dimensions.");
      const side = thumbnail ? 384 : FILE_LIMITS.side;
      const scale = Math.min(1, side / width, side / height, Math.sqrt(FILE_LIMITS.pixels / (width * height)));
      if (scale >= 1 && !thumbnail) return { blob: file, width, height };
      if (file.type === "image/gif" && !thumbnail) throw new Error("This GIF is too large. Save a smaller GIF or a still image.");
      const nextWidth = Math.max(1, Math.floor(width * scale)), nextHeight = Math.max(1, Math.floor(height * scale));
      canvas = new OffscreenCanvas(nextWidth, nextHeight);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Image resizing is unavailable.");
      context.imageSmoothingQuality = "high";
      context.drawImage(source, 0, 0, nextWidth, nextHeight);
      const blob = await canvas.convertToBlob({ type: "image/webp", quality: thumbnail ? 0.8 : 0.92 });
      if (!blob.size || blob.size > FILE_LIMITS.image) throw new Error("The resized image is too large.");
      return { blob, width: nextWidth, height: nextHeight };
    } finally {
      source.close();
      if (canvas) {
        canvas.width = 1;
        canvas.height = 1;
      }
    }
  }

  // src/data/file-hash.js
  var K = new Uint32Array([1116352408, 1899447441, 3049323471, 3921009573, 961987163, 1508970993, 2453635748, 2870763221, 3624381080, 310598401, 607225278, 1426881987, 1925078388, 2162078206, 2614888103, 3248222580, 3835390401, 4022224774, 264347078, 604807628, 770255983, 1249150122, 1555081692, 1996064986, 2554220882, 2821834349, 2952996808, 3210313671, 3336571891, 3584528711, 113926993, 338241895, 666307205, 773529912, 1294757372, 1396182291, 1695183700, 1986661051, 2177026350, 2456956037, 2730485921, 2820302411, 3259730800, 3345764771, 3516065817, 3600352804, 4094571909, 275423344, 430227734, 506948616, 659060556, 883997877, 958139571, 1322822218, 1537002063, 1747873779, 1955562222, 2024104815, 2227730452, 2361852424, 2428436474, 2756734187, 3204031479, 3329325298]);
  var K32 = new Int32Array(K);
  var Sha256 = class {
    constructor() {
      this.state = new Uint32Array([1779033703, 3144134277, 1013904242, 2773480762, 1359893119, 2600822924, 528734635, 1541459225]);
      this.block = new Uint8Array(64);
      this.words = new Int32Array(64);
      this.length = 0;
      this.used = 0;
      this.finished = false;
    }
    compress(bytes, offset = 0) {
      const w = this.words, s = this.state;
      for (let i = 0; i < 16; i++) {
        const j = offset + (i << 2);
        w[i] = bytes[j] << 24 | bytes[j + 1] << 16 | bytes[j + 2] << 8 | bytes[j + 3];
      }
      for (let i = 16; i < 64; i++) {
        const x = w[i - 15], y = w[i - 2];
        w[i] = ((y >>> 17 | y << 15) ^ (y >>> 19 | y << 13) ^ y >>> 10) + w[i - 7] + ((x >>> 7 | x << 25) ^ (x >>> 18 | x << 14) ^ x >>> 3) + w[i - 16] | 0;
      }
      let a = s[0] | 0, b = s[1] | 0, c = s[2] | 0, d = s[3] | 0, e = s[4] | 0, f = s[5] | 0, g = s[6] | 0, h = s[7] | 0;
      for (let i = 0; i < 64; i++) {
        const t1 = h + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) + (e & f ^ ~e & g) + K32[i] + w[i] | 0;
        const t2 = ((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + (a & b ^ a & c ^ b & c) | 0;
        h = g;
        g = f;
        f = e;
        e = d + t1 | 0;
        d = c;
        c = b;
        b = a;
        a = t1 + t2 | 0;
      }
      s[0] += a;
      s[1] += b;
      s[2] += c;
      s[3] += d;
      s[4] += e;
      s[5] += f;
      s[6] += g;
      s[7] += h;
    }
    update(bytes) {
      if (this.finished) throw new Error("Hash already finished.");
      this.length += bytes.length;
      let offset = 0;
      if (this.used) {
        const n = Math.min(64 - this.used, bytes.length);
        this.block.set(bytes.subarray(0, n), this.used);
        this.used += n;
        offset = n;
        if (this.used === 64) {
          this.compress(this.block);
          this.used = 0;
        }
      }
      for (; offset + 64 <= bytes.length; offset += 64) this.compress(bytes, offset);
      if (offset < bytes.length) {
        this.block.set(bytes.subarray(offset), 0);
        this.used = bytes.length - offset;
      }
      return this;
    }
    hex() {
      if (this.finished) throw new Error("Hash already finished.");
      this.finished = true;
      const b = this.block;
      b[this.used++] = 128;
      if (this.used > 56) {
        b.fill(0, this.used);
        this.compress(b);
        this.used = 0;
      }
      b.fill(0, this.used, 56);
      const view = new DataView(b.buffer);
      view.setUint32(56, Math.floor(this.length / 536870912));
      view.setUint32(60, this.length * 8 >>> 0);
      this.compress(b);
      return Array.from(this.state, (v) => v.toString(16).padStart(8, "0")).join("");
    }
  };
  var NATIVE_DIGEST_MAX_BYTES = 32 * 1048576;
  var hex = (buffer) => Array.from(new Uint8Array(buffer), (v) => v.toString(16).padStart(2, "0")).join("");
  async function hashBlob(blob, progress = () => {
  }) {
    if (blob.size <= NATIVE_DIGEST_MAX_BYTES && globalThis.crypto?.subtle) {
      const digest = hex(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()));
      progress({ loaded: blob.size, total: blob.size, phase: "verifying" });
      return digest;
    }
    const hash = new Sha256();
    for (let offset = 0; offset < blob.size; offset += 1048576) {
      hash.update(new Uint8Array(await blob.slice(offset, offset + 1048576).arrayBuffer()));
      progress({ loaded: Math.min(offset + 1048576, blob.size), total: blob.size, phase: "verifying" });
    }
    return hash.hex();
  }

  // src/data/file-types.ts
  async function identifyFile(file) {
    const bytes = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
    const at = (value, offset = 0) => [...value].every((char, index) => bytes[offset + index] === char.charCodeAt(0));
    let type;
    if (at("%PDF-")) type = "application/pdf";
    else if (at("PNG\r\n\n")) type = "image/png";
    else if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) type = "image/jpeg";
    else if (at("GIF87a") || at("GIF89a")) type = "image/gif";
    else if (at("RIFF") && at("WEBP", 8)) type = "image/webp";
    else if (at("RIFF") && at("WAVE", 8)) type = "audio/wav";
    else if (at("fLaC")) type = "audio/flac";
    else if (at("OggS") && (new TextDecoder().decode(bytes).includes("OpusHead") || new TextDecoder().decode(bytes).includes("vorbis"))) type = "audio/ogg";
    else if (at("ID3") || bytes[0] === 255 && bytes[1] !== void 0 && (bytes[1] & 230) === 226) type = "audio/mpeg";
    else if (at("ftyp", 4)) {
      const brands = new TextDecoder().decode(bytes.slice(8, 64));
      if (/avif|avis/.test(brands)) type = "image/avif";
      else if (/heic|heix|hevc|hevx|mif1/.test(brands)) throw new ContractError("Save this HEIC photo as JPEG or PNG, then add it again.");
      else if (/M4A |M4B |F4A /.test(brands)) type = "audio/mp4";
    } else if (at("Eß£") && new TextDecoder().decode(bytes).includes("webm")) type = "audio/webm";
    if (!type) throw new ContractError("Choose a JPEG, PNG, WebP, AVIF, GIF, PDF, MP3, WAV, Ogg, FLAC, M4A or WebM audio file.");
    if (!file.size || file.size > fileLimit(type)) throw new ContractError("Images can be up to 12 MiB; PDFs and audio up to 64 MiB.");
    return type;
  }

  // src/data/file-worker.ts
  var worker = self;
  worker.onmessage = (event) => {
    const { blob, operation } = event.data;
    void (async () => {
      if (operation === "hash") return { blob, hash: await hashBlob(blob) };
      const type = await identifyFile(blob), typed = blob.slice(0, blob.size, type);
      const image = type.startsWith("image/") ? await prepareImage(typed, operation === "thumbnail") : { blob: typed };
      return { ...image, hash: await hashBlob(image.blob) };
    })().then((result) => worker.postMessage({ result }), (error) => worker.postMessage({ error: error instanceof Error ? error.message : "File processing failed." }));
  };
})();

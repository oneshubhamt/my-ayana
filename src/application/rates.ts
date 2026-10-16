import type { Trip } from "../domain";
import { currency, minorDigits } from "../domain/graph/values";

/** User quotes whole currency units; stored rates compare exact minor units. */
export function readJourneyRates(value: string, home: string): NonNullable<Trip["rates"]> {
    const seen = new Set<string>();
    return value.split(/\n/).filter((line) => line.trim()).map((line) => {
        const match = /^\s*([A-Za-z]{3})\s*(?:=\s*)?([0-9]+(?:\.[0-9]{1,12})?)(?:\s*\/\s*([0-9]+))?\s*$/.exec(line);
        if (!match) throw new Error("Write each rate like USD 83.50, one per line.");
        const code = currency(match[1]!.toUpperCase()), decimal = match[2]!, fraction = decimal.split(".")[1] ?? "";
        if (code === home || seen.has(code)) throw new Error("Give each foreign currency one rate.");
        seen.add(code);
        let numerator = BigInt(decimal.replace(".", "")) * 10n ** BigInt(minorDigits(home));
        let denominator = BigInt(match[3] ?? "1") * 10n ** BigInt(fraction.length + minorDigits(code));
        if (numerator <= 0n || denominator <= 0n) throw new Error("Exchange rates must be positive.");
        let a = numerator, b = denominator;
        while (b) { const remainder = a % b; a = b; b = remainder; }
        numerator /= a; denominator /= a;
        if (numerator > BigInt(Number.MAX_SAFE_INTEGER) || denominator > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("That exchange rate is too precise to keep.");
        return { currency: code, numerator: Number(numerator), denominator: Number(denominator) };
    });
}

export function writeJourneyRates(rates: NonNullable<Trip["rates"]>, home: string): string {
    return rates.map((rate) => {
        let n = BigInt(rate.numerator) * 10n ** BigInt(minorDigits(rate.currency)), d = BigInt(rate.denominator) * 10n ** BigInt(minorDigits(home));
        let a = n, b = d; while (b) { const remainder = a % b; a = b; b = remainder; } n /= a; d /= a;
        let digits = 0, scale = 1n;
        while (digits < 12 && scale % d) { scale *= 10n; digits++; }
        if (scale % d) return `${rate.currency} ${n}/${d}`;
        const raw = String(n * scale / d).padStart(digits + 1, "0");
        return `${rate.currency} ${digits ? `${raw.slice(0, -digits)}.${raw.slice(-digits)}` : raw}`;
    }).join("\n");
}

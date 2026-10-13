/**
 * ISO 4217 numeric minor units, pinned independently of browser formatting defaults.
 * Source: datasets/currency-codes (Public Domain Dedication and License), from SIX tables.
 * https://github.com/datasets/currency-codes/blob/7cdc784a3090d253721a1f00cfd5843b46a4dc64/data/codes-all.csv
 * Rows with no withdrawal date and a numeric MinorUnit; deduplicated by code.
 * Updating this table requires review alongside the graph schema. N/A units are unsupported.
 */
const groups: readonly (readonly [number, string])[] = [
    [0, "BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX UYI VND VUV XAF XOF XPF"],
    [2, "AED AFN ALL AMD AOA ARS AUD AWG AZN BAM BBD BDT BMD BND BOB BOV BRL BSD BTN BWP BYN BZD CAD CDF CHE CHF CHW CNY COP COU CRC CUP CVE CZK DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GTQ GYD HKD HNL HTG HUF IDR ILS INR IRR JMD KES KGS KHR KPW KYD KZT LAK LBP LKR LRD LSL MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MXV MYR MZN NAD NGN NIO NOK NPR NZD PAB PEN PGK PHP PKR PLN QAR RON RSD RUB SAR SBD SCR SDG SEK SGD SHP SLE SOS SRD SSP STN SVC SYP SZL THB TJS TMT TOP TRY TTD TWD TZS UAH USD USN UYU UZS VED VES WST XAD XCD XCG YER ZAR ZMW ZWG"],
    [3, "BHD IQD JOD KWD LYD OMR TND"],
    [4, "CLF UYW"],
];

export const CURRENCY_MINOR_UNITS: Readonly<Record<string, number>> = Object.freeze(Object.fromEntries(
    groups.flatMap(([digits, codes]) => codes.split(" ").map((code) => [code, digits])),
));

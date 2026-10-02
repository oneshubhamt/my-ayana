/**
 * Small, local knowledge about travel belongings, so the app can file things
 * sensibly without asking. No network, no model: a keyword table.
 */

export const CATEGORY_KEYWORDS: ReadonlyArray<readonly [category: string, keywords: readonly string[]]> = [
    ["Electronics", ["charger", "cable", "adapter", "adaptor", "phone", "laptop", "tablet", "ipad", "kindle", "headphone", "earphone", "earbuds", "airpods", "power bank", "powerbank", "camera", "battery", "batteries", "usb", "plug", "watch", "speaker", "hard drive", "sd card", "tripod", "mouse", "keyboard"]],
    ["Clothing", ["shirt", "t-shirt", "tee", "trouser", "pants", "jeans", "shorts", "dress", "skirt", "sock", "underwear", "jacket", "coat", "sweater", "hoodie", "scarf", "hat", "cap", "shoe", "sandal", "slipper", "boots", "swimsuit", "swimwear", "belt", "gloves", "kurta", "saree", "pyjama", "pajama", "raincoat", "sneakers"]],
    ["Personal care", ["toothbrush", "toothpaste", "floss", "shampoo", "conditioner", "soap", "body wash", "deodorant", "razor", "shaver", "comb", "brush", "moisturiser", "moisturizer", "lotion", "sunscreen", "sunblock", "sun cream", "lip balm", "perfume", "cologne", "towel", "makeup", "cleanser", "hair tie", "nail clipper", "tissues", "wipes", "sanitizer", "sanitiser"]],
    ["Medicines", ["medicine", "tablet", "pills", "paracetamol", "ibuprofen", "aspirin", "antacid", "antihistamine", "inhaler", "insulin", "vitamins", "bandage", "band-aid", "plaster", "first aid", "ors", "prescription", "eye drops", "mosquito", "repellent"]],
    ["Books & documents", ["passport", "visa", "ticket", "boarding pass", "id card", "licence", "license", "insurance", "book", "notebook", "journal", "pen", "wallet", "cards", "cash", "itinerary", "aadhaar", "pan card", "forex"]],
];

const ESCAPE = /[.*+?^${}()|[\]\\]/g;
const MATCHERS = CATEGORY_KEYWORDS.map(([category, keywords]) => ({
    category,
    pattern: new RegExp(`\\b(${keywords.map((keyword) => keyword.replace(ESCAPE, "\\$&")).join("|")})s?\\b`, "i"),
}));

/** Best-guess category for an item name, or undefined when nothing fits. */
export function guessItemCategory(name: string): string | undefined {
    const normalized = name.trim();
    if (!normalized) return undefined;
    // "tablet" is ambiguous; the first table entry that matches wins, so check medicine phrasing first.
    if (/\b(pain|headache|fever|allergy)\b/i.test(normalized)) return "Medicines";
    return MATCHERS.find(({ pattern }) => pattern.test(normalized))?.category;
}

/** A starter set of belongings most travellers carry, offered once to fill an empty list with taps, not typing. */
export const STARTER_ITEMS: ReadonlyArray<{ readonly name: string; readonly category: string; readonly essential: boolean }> = [
    { name: "Passport", category: "Books & documents", essential: true },
    { name: "Wallet", category: "Books & documents", essential: true },
    { name: "Phone", category: "Electronics", essential: true },
    { name: "Phone charger", category: "Electronics", essential: true },
    { name: "Power bank", category: "Electronics", essential: false },
    { name: "Travel adapter", category: "Electronics", essential: false },
    { name: "Earphones", category: "Electronics", essential: true },
    { name: "Laptop", category: "Electronics", essential: false },
    { name: "Laptop charger", category: "Electronics", essential: false },
    { name: "Toothbrush", category: "Personal care", essential: true },
    { name: "Toothpaste", category: "Personal care", essential: true },
    { name: "Deodorant", category: "Personal care", essential: true },
    { name: "Sunscreen", category: "Personal care", essential: false },
    { name: "Razor", category: "Personal care", essential: false },
    { name: "Glasses", category: "Personal care", essential: false },
    { name: "Medicines", category: "Medicines", essential: true },
    { name: "T-shirts", category: "Clothing", essential: true },
    { name: "Underwear", category: "Clothing", essential: true },
    { name: "Socks", category: "Clothing", essential: true },
    { name: "Sleepwear", category: "Clothing", essential: false },
    { name: "Jacket", category: "Clothing", essential: false },
    { name: "Comfortable shoes", category: "Clothing", essential: false },
    { name: "Water bottle", category: "Miscellaneous", essential: false },
    { name: "House keys", category: "Miscellaneous", essential: true },
];

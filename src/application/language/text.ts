/** Text as it is written, tidied: the few helpers every reader shares. */

export const pad = (value: number) => String(value).padStart(2, "0");

/** One space between words, and no stray punctuation at either end. */
export const tidy = (text: string) => text.replace(/\s+/g, " ").replace(/^[\s,.;:–-]+|[\s,.;:–-]+$/g, "").trim();

/** Tidied, with a capital first letter: a title. */
export const sentence = (text: string) => {
    const cleaned = tidy(text);
    return cleaned ? cleaned.charAt(0).toLocaleUpperCase() + cleaned.slice(1) : cleaned;
};

/** Words or numbers make a line mean something; punctuation alone ("?", "-") does not. */
export const meaningful = (text: string) => /[\p{L}\p{N}]/u.test(text);

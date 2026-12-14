export const LOCALES = ["ar", "ckb", "bad", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "ar";

export const LOCALE_COOKIE = "bayo_lang";
export const MODE_COOKIE = "bayo_mode";
export const MODES = ["system", "light", "dark"] as const;
export type Mode = (typeof MODES)[number];

/** Name of each language, written in that language. */
export const LOCALE_NAME: Record<Locale, string> = { ar: "العربية", ckb: "کوردی (سۆرانی)", bad: "کوردی (بادینی)", en: "English" };
export const LOCALE_SHORT: Record<Locale, string> = { ar: "ع", ckb: "سۆ", bad: "با", en: "EN" };
export const DIR: Record<Locale, "rtl" | "ltr"> = { ar: "rtl", ckb: "rtl", bad: "rtl", en: "ltr" };
/** BCP-47 tag for <html lang> and Intl. Badini is Kurmanji written in Arabic script. */
export const HTML_LANG: Record<Locale, string> = { ar: "ar-IQ", ckb: "ckb-IQ", bad: "kmr-Arab-IQ", en: "en" };
/** Intl locale for numbers and dates: Western digits everywhere, like the rest of Bayo. */
export const INTL_LOCALE: Record<Locale, string> = { ar: "ar-IQ-u-nu-latn", ckb: "ckb-IQ-u-nu-latn", bad: "ckb-IQ-u-nu-latn", en: "en-GB" };

export const isLocale = (v: unknown): v is Locale => typeof v === "string" && (LOCALES as readonly string[]).includes(v);
export const isMode = (v: unknown): v is Mode => typeof v === "string" && (MODES as readonly string[]).includes(v);

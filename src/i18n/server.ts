import { cache } from "react";
import { cookies } from "next/headers";
import { DEFAULT_LOCALE, DIR, isLocale, isMode, LOCALE_COOKIE, MODE_COOKIE, type Locale, type Mode } from "./config";
import { messagesFor } from "./messages";

export const getLocale = cache(async (): Promise<Locale> => {
  const v = (await cookies()).get(LOCALE_COOKIE)?.value;
  return isLocale(v) ? v : DEFAULT_LOCALE;
});

export const getMode = cache(async (): Promise<Mode> => {
  const v = (await cookies()).get(MODE_COOKIE)?.value;
  return isMode(v) ? v : "system";
});

/** For server components, actions and route handlers: const { m, locale } = await getI18n(); */
export async function getI18n(forced?: Locale) {
  const locale = forced ?? (await getLocale());
  return { locale, m: messagesFor(locale), dir: DIR[locale] };
}

/** The language a store page shows: the visitor's choice when the store offers it, otherwise the store's default. */
export async function storeLocale(store: { languages: string[]; default_lang: string }): Promise<Locale> {
  // A visitor who never picked a language (no cookie) sees the store's own default, not the platform's Arabic.
  const v = (await cookies()).get(LOCALE_COOKIE)?.value;
  const want = isLocale(v) ? v : null;
  if (want && store.languages.includes(want)) return want;
  return isLocale(store.default_lang) ? store.default_lang : DEFAULT_LOCALE;
}

import { cache } from "react";
import { DIR, isLocale, type Locale } from "@/i18n/config";
import { getI18n, storeLocale } from "@/i18n/server";
import { getStoreBySlug, type Store } from "@/lib/db";

/** One database read per request for the layout, its metadata and the page. */
export const loadStore = cache((slug: string) => getStoreBySlug(slug));

/** Messages in the language this store page shows (not necessarily the site-wide one). */
export async function storeI18n(store: Pick<Store, "languages" | "default_lang">) {
  const locale = await storeLocale(store);
  const i18n = await getI18n(locale);
  return { ...i18n, dir: DIR[locale] };
}

/** The languages a store offers, in a type the switcher accepts. */
export const storeLanguages = (store: Pick<Store, "languages">): Locale[] => store.languages.filter(isLocale);

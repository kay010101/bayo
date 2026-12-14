import { cache } from "react";
import { DIR, isLocale, type Locale } from "@/i18n/config";
import { getI18n, storeLocale } from "@/i18n/server";
import { getStoreBySlug, sql, type Store } from "@/lib/db";
import { FALLBACK_DIMS, type Dims } from "@/lib/img";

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

/**
 * Stored pixel sizes of images (one small query, no image bytes), so every <img> gets width/height
 * and the page does not jump while photos arrive on a slow connection.
 */
export async function imageDims(ids: (string | null | undefined)[]): Promise<(id: string | null | undefined) => Dims> {
  const want = [...new Set(ids.filter((x): x is string => !!x && /^[0-9a-f-]{36}$/i.test(x)))];
  const rows = want.length
    ? await sql<{ id: string; width: number | null; height: number | null }[]>`
        select id, width, height from images where id = any(${want}::uuid[])`
    : [];
  const map = new Map(rows.filter((r) => r.width && r.height).map((r) => [r.id, { width: r.width!, height: r.height! }]));
  return (id) => (id && map.get(id)) || FALLBACK_DIMS;
}

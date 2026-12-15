import { INTL_LOCALE, type Locale } from "@/i18n/config";
import { f } from "@/i18n/format";
import { sql } from "@/lib/db";

/** A row of the `reviews` table (db/schema.sql, wave 5). */
export type Review = {
  id: string;
  store_id: string;
  product_id: string;
  order_id: string;
  rating: number;
  body: string;
  image_id: string | null;
  author: string;
  status: "pending" | "published" | "hidden";
  created_at: Date;
};

export const REVIEW_STATUSES = ["pending", "published", "hidden"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const REVIEW_BODY_MAX = 500;
export const REVIEW_AUTHOR_MAX = 40;

export type RatingSummary = { avg: number; count: number };

/** 4.666 → "4.7" (one decimal, Western digits). */
export const avgText = (avg: number, locale: Locale) =>
  avg.toLocaleString(INTL_LOCALE[locale], { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** "تقييم واحد" / "تقييمين" / "5 تقييمات" / "12 تقييم". */
export function countText(t: { one: string; two: string; few: string; other: string }, n: number, locale: Locale) {
  const v = Math.round(n).toLocaleString(INTL_LOCALE[locale]);
  const tpl = n === 1 ? t.one : n === 2 ? t.two : n >= 3 && n <= 10 ? t.few : t.other;
  return f(tpl, { n: v });
}

/**
 * Text a customer typed, made safe to store and show: no control characters (newlines kept in bodies),
 * no bidi overrides/isolates that could flip the surrounding page, no BOM; whitespace tidied.
 */
export function cleanText(input: string, { multiline }: { multiline: boolean }) {
  let s = input.normalize("NFC").replace(/\r\n?/g, "\n").replace(/\t/g, " ");
  s = s.replace(/[\u0000-\u0009\u000B-\u001F\u007F-\u009F‪-‮⁦-⁩﻿￹-￻]/g, "");
  if (multiline) {
    s = s
      .split("\n")
      .map((l) => l.replace(/ {2,}/g, " ").trim())
      .join("\n")
      .replace(/\n{3,}/g, "\n\n");
  } else {
    s = s.replace(/\s+/g, " ");
  }
  return s.trim();
}

/** Length the customer sees (emoji and Arabic letters count once). */
export const charLength = (s: string) => [...s].length;

/** Published-review average and count for each given product of one store. */
export async function ratingSummaries(storeId: string, productIds?: string[]): Promise<Map<string, RatingSummary>> {
  const rows = productIds
    ? productIds.length
      ? await sql<{ product_id: string; avg: number; count: number }[]>`
          select product_id, avg(rating)::float8 as avg, count(*)::int as count
          from reviews
          where store_id = ${storeId} and status = 'published' and product_id = any(${productIds}::uuid[])
          group by product_id`
      : []
    : await sql<{ product_id: string; avg: number; count: number }[]>`
        select product_id, avg(rating)::float8 as avg, count(*)::int as count
        from reviews where store_id = ${storeId} and status = 'published'
        group by product_id`;
  return new Map(rows.map((r) => [r.product_id, { avg: r.avg, count: r.count }]));
}

import type { Locale } from "@/i18n/config";
import { dateFmt } from "@/i18n/format";

/**
 * Dates that read right in every store language, on the server AND in the browser.
 *
 * Chromium (and Android WebView) ship an ICU without Kurdish: `Intl.DateTimeFormat("ckb-IQ")` silently falls back
 * to English there ("Dec 15, 2026"), while Node formats it in Sorani — so a client component showed English to
 * Kurdish shoppers and differed from the server HTML. ICU also has no Badini, which used to get Sorani month names.
 * For ckb / bad the day is therefore built by hand from Baghdad calendar parts with each dialect's own month names
 * (the Syriac-origin names used across Iraqi Kurdistan). Arabic and English keep Intl.
 */
const MONTHS: Partial<Record<Locale, readonly string[]>> = {
  ckb: ["کانوونی دووەم", "شوبات", "ئازار", "نیسان", "ئایار", "حوزەیران", "تەممووز", "ئاب", "ئەیلوول", "تشرینی یەکەم", "تشرینی دووەم", "کانوونی یەکەم"],
  bad: ["کانوونا دووێ", "شوبات", "ئادار", "نیسان", "گولان", "حوزەیران", "تیرمەه", "تەباخ", "ئەیلوول", "چریا ئێکێ", "چریا دووێ", "کانوونا ئێکێ"],
};

/** Baghdad calendar parts via a locale every ICU has. */
const PARTS = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Baghdad",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function parts(d: Date) {
  const out: Record<string, number> = {};
  for (const p of PARTS.formatToParts(d)) if (p.type !== "literal") out[p.type] = Number(p.value);
  return out as { year: number; month: number; day: number; hour: number; minute: number };
}

/**
 * "15 کانوونی یەکەم 2026" (ckb), "15 کانوونا ئێکێ 2026" (bad), "15 ديسمبر 2026"-style (ar), "15 Dec 2026" (en).
 * `time` adds the Baghdad time (24h for Kurdish, as is usual there; the locale's own style otherwise).
 */
export function dayText(value: Date | string | number, locale: Locale, opts: { time?: boolean } = {}): string {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const months = MONTHS[locale];
  if (!months) return dateFmt(locale, opts.time ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" }).format(d);
  const p = parts(d);
  const day = `${p.day} ${months[p.month - 1]} ${p.year}`;
  return opts.time ? `${day}، ${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}` : day;
}

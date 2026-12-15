/**
 * One reading of a money field for the server actions and the live preview under the inputs.
 * Pure (no server or client imports), so both sides give the merchant the same answer.
 */
import type { Locale } from "@/i18n/config";
import { f, money, num } from "@/i18n/format";
import { checkIqd, parseIqd } from "@/lib/money";

export type PriceMessages = { preview: string; invalid: string; tooSmall: string; tooBig: string; zero: string };

export type PriceReading =
  | { empty: true; value: null; error?: undefined }
  | { empty: false; value: number; error?: undefined }
  | { empty: false; value: null; error: string };

/** Reads what the merchant typed ("15 الف", "١٥٬٠٠٠", "15k" …). Empty → `empty`; otherwise a value or a sentence saying what's wrong. */
export function readPrice(
  raw: unknown,
  t: PriceMessages,
  locale: Locale,
  opts: { allowZero?: boolean; max?: number } = {},
): PriceReading {
  const s = typeof raw === "string" ? raw.trim() : typeof raw === "number" ? String(raw) : "";
  if (!s) return { empty: true, value: null };
  const v = parseIqd(s);
  const verdict = checkIqd(v, opts);
  if (!verdict && v !== null) return { empty: false, value: v };
  if (verdict === "tooBig") return { empty: false, value: null, error: t.tooBig };
  if (verdict === "tooSmall" && v === 0) return { empty: false, value: null, error: t.zero };
  if (verdict === "tooSmall" && v !== null)
    return { empty: false, value: null, error: f(t.tooSmall, { amount: money(v, locale), n: num(v, locale), full: String(v * 1000) }) };
  return { empty: false, value: null, error: t.invalid };
}

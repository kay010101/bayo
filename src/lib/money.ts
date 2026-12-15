/**
 * Parse an Iraqi-dinar amount the way merchants actually type it.
 * Accepts Arabic-Indic / Persian digits, separators (, . ٬ ٫ space), and thousand words:
 *   "15000", "15,000", "15.000", "١٥٬٠٠٠", "15 الف", "١٥ ألف", "15الف", "15k", "15 K", "15 آلاف", "2.5 الف" (= 2500), "مليون"/"1.5 مليون".
 * Returns an integer IQD, or null when it isn't a clean non-negative amount
 * (negative sign, letters other than the thousand/million words, decimals that aren't thousand separators).
 * Rule for "." and ",": followed by exactly 3 digits (and repeated groups) = thousands separator; otherwise a decimal
 * point, which is only allowed together with a multiplier word ("2.5 الف").
 */
export function parseIqd(raw: unknown): number | null {
  if (typeof raw !== "string" && typeof raw !== "number") return null;
  let s = String(raw).trim();
  if (!s) return null;
  s = s
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٬]/g, ",")
    .replace(/[٫]/g, ".")
    .replace(/[‎‏؜\s]+/g, " ")
    .replace(/(د\.?\s?ع\.?|دينار|iqd)/gi, "")
    .trim();
  if (/^[-−–]/.test(s)) return null;

  let mult = 1;
  const word = s.match(/\s*(الف|ألف|آلاف|الاف|ٱلف|هەزار|هزار|k|K|مليون|ملايین|ملايين|ملیۆن|m|M)\s*$/);
  if (word) {
    mult = /مليون|ملايين|ملايین|ملیۆن|m|M/.test(word[1]) ? 1_000_000 : 1000;
    s = s.slice(0, word.index).trim();
  }
  s = s.replace(/\s+/g, "");
  if (!/^[\d.,]+$/.test(s)) return null;

  let n: number;
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) n = Number(s.replace(/[.,]/g, ""));
  else if (/^\d+$/.test(s)) n = Number(s);
  else if (mult > 1 && /^\d+[.,]\d{1,3}$/.test(s)) n = Number(s.replace(",", "."));
  else return null;

  const v = Math.round(n * mult);
  return Number.isSafeInteger(v) ? v : null;
}

/** Smallest coin/note that matters in Iraq: amounts between 1 and this are almost certainly a typo ("15" meaning 15,000). */
export const MIN_IQD = 250;

/** Shared verdict for price-like fields: null = ok, otherwise a reason key for the UI. */
export function checkIqd(v: number | null, opts: { allowZero?: boolean; max?: number } = {}): null | "invalid" | "tooSmall" | "tooBig" {
  if (v === null) return "invalid";
  if (v === 0) return opts.allowZero ? null : "tooSmall";
  if (v < MIN_IQD) return "tooSmall";
  if (v > (opts.max ?? 100_000_000)) return "tooBig";
  return null;
}

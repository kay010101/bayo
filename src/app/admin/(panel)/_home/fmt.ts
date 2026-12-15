import { INTL_LOCALE, type Locale } from "@/i18n/config";
import { dateFmt, f, num } from "@/i18n/format";
import type { Messages } from "@/i18n/messages";

type Ago = Messages["admin"]["home"]["feed"]["ago"];
type Forms4 = Ago["min"];

/** Arabic counts: 1, 2, 3–10 and 11+ take different words ("دقيقة، دقيقتين، 5 دقايق، 15 دقيقة"). */
function pick(n: number, forms: Forms4, locale: Locale) {
  const t = n === 1 ? forms.one : n === 2 ? forms.two : n <= 10 ? forms.few : forms.other;
  return f(t, { n: num(n, locale) });
}

/** "قبل 5 دقايق" / "5 min ago"; past a month, the date itself. Computed on the server at render time. */
export function ago(d: Date | string, now: number, t: Ago, locale: Locale) {
  const s = Math.max(0, (now - new Date(d).getTime()) / 1000);
  if (s < 60) return t.now;
  const min = Math.floor(s / 60);
  if (min < 60) return pick(min, t.min, locale);
  const h = Math.floor(min / 60);
  if (h < 24) return pick(h, t.hour, locale);
  const days = Math.floor(h / 24);
  if (days <= 30) return pick(days, t.day, locale);
  return dateFmt(locale, { day: "numeric", month: "short" }).format(new Date(d));
}

/** Change from the previous period. `pct` is null when there was nothing before (a percentage of zero means nothing). */
export function change(cur: number, prev: number) {
  if (cur === prev) return { dir: "same" as const, pct: 0 };
  if (prev === 0) return { dir: "fresh" as const, pct: null };
  const pct = Math.round(((cur - prev) / prev) * 100);
  return { dir: cur > prev ? ("up" as const) : ("down" as const), pct: Math.abs(pct) };
}

/** 12 -> "12%" in the locale's style (same formatter as the merchant dashboard's conversion rate). */
export const pctText = (n: number, locale: Locale) =>
  new Intl.NumberFormat(INTL_LOCALE[locale], { style: "percent", maximumFractionDigits: n < 10 ? 1 : 0 }).format(n / 100);

/** Compact numbers for chart axes: 25 ألف / 1.3M. Whole numbers below 10,000 stay in full. */
export function compact(n: number, locale: Locale) {
  if (Math.abs(n) < 10000) return num(n, locale);
  return new Intl.NumberFormat(INTL_LOCALE[locale], { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

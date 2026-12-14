import { INTL_LOCALE, type Locale } from "./config";

/** Fill {name} placeholders: f("هلا {name}", { name: "علي" }). */
export function f(template: string, vars: Record<string, string | number> = {}) {
  return template.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}

export const num = (n: number, locale: Locale = "ar") => Math.round(n).toLocaleString(INTL_LOCALE[locale]);

/** 1250000 -> "1,250,000 د.ع" (or "IQD 1,250,000" in English). */
export function money(n: number, locale: Locale = "ar") {
  const v = num(n, locale);
  return locale === "en" ? `IQD ${v}` : `${v} د.ع`;
}

export function dateFmt(locale: Locale, opts: Intl.DateTimeFormatOptions = { dateStyle: "medium" }) {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], { timeZone: "Asia/Baghdad", ...opts });
}

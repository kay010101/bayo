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

/** Arabic-Indic (٠-٩) and Persian/Kurdish (۰-۹) digits → 0-9, so numbers typed on any Iraqi keyboard work. */
export function latinDigits(v: string) {
  return v.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

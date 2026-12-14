"use client";

import { createContext, useContext } from "react";
import { DIR, type Locale } from "./config";
import type { Messages } from "./messages";

type Ctx = { locale: Locale; m: Messages; dir: "rtl" | "ltr" };
const I18nContext = createContext<Ctx | null>(null);

export function I18nProvider({ locale, messages, children }: { locale: Locale; messages: Messages; children: React.ReactNode }) {
  return <I18nContext.Provider value={{ locale, m: messages, dir: DIR[locale] }}>{children}</I18nContext.Provider>;
}

/** For client components: const { m, locale } = useI18n(); */
export function useI18n() {
  const v = useContext(I18nContext);
  if (!v) throw new Error("useI18n outside I18nProvider");
  return v;
}

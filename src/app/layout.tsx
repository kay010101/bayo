import type { Metadata, Viewport } from "next";
// Fonts: four Plex weights (300 was never used; 500 is font-medium, used across the UI). 400/500/600/700 × the arabic +
// latin subsets; latin-ext and cyrillic-ext only download if a page has those characters (unicode-range).
// Noto Naskh: @font-face only, fetched lazily when a Naskh theme/heading actually renders.
import "@fontsource/ibm-plex-sans-arabic/400.css";
import "@fontsource/ibm-plex-sans-arabic/500.css";
import "@fontsource/ibm-plex-sans-arabic/600.css";
import "@fontsource/ibm-plex-sans-arabic/700.css";
import "@fontsource/noto-naskh-arabic/500.css";
import "@fontsource/noto-naskh-arabic/700.css";
import "./globals.css";
import { I18nProvider } from "@/i18n/client";
import { DIR, HTML_LANG } from "@/i18n/config";
import { messagesFor } from "@/i18n/messages";
import { getI18n, getLocale, getMode } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: { default: m.common.brand, template: `%s | ${m.common.brand}` } };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ecebf1" },
    { media: "(prefers-color-scheme: dark)", color: "#110d1d" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [locale, mode] = await Promise.all([getLocale(), getMode()]);
  return (
    <html lang={HTML_LANG[locale]} dir={DIR[locale]} data-locale={locale} data-mode={mode} suppressHydrationWarning>
      <body className="antialiased">
        <I18nProvider locale={locale} messages={messagesFor(locale)}>
          {children}
        </I18nProvider>
      </body>
    </html>
  );
}

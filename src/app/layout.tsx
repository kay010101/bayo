import type { Metadata, Viewport } from "next";
import "@fontsource-variable/readex-pro";
import "@fontsource-variable/noto-kufi-arabic";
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
import { getLocale, getMode } from "@/i18n/server";

export const metadata: Metadata = {
  title: { default: "بايو | متجر لبيجك على الإنستا", template: "%s | بايو" },
  description:
    "افتح متجر لبيجك خلال دقائق: منتجات بأسعار ومقاسات واضحة، طلب مباشر على الواتساب، دفع عند الاستلام أو إلكتروني بـ Wayl.",
};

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

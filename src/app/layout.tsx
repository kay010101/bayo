import type { Metadata, Viewport } from "next";
import "@fontsource-variable/readex-pro";
import "@fontsource/ibm-plex-sans-arabic/400.css";
import "@fontsource/ibm-plex-sans-arabic/500.css";
import "@fontsource/ibm-plex-sans-arabic/600.css";
import "@fontsource/noto-naskh-arabic/500.css";
import "@fontsource/noto-naskh-arabic/700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "بايو | متجر لبيجك على الإنستا", template: "%s | بايو" },
  description:
    "افتح متجر لبيجك خلال دقائق: منتجات بأسعار ومقاسات واضحة، طلب مباشر على الواتساب، دفع عند الاستلام أو إلكتروني بـ Wayl.",
};

export const viewport: Viewport = { themeColor: "#f2f0f7" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body className="antialiased">{children}</body>
    </html>
  );
}

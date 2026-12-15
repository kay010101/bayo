// Web app manifest for the merchant app: installing from the dashboard opens /dashboard full screen.
// Scope is "/dashboard" (no trailing slash) on purpose: the home page is /dashboard and Next redirects /dashboard/ to it,
// so a "/dashboard/" scope would leave the start page outside the app.
// Browsers fetch manifests without cookies, so it is fixed in Arabic (the platform's main language).
import type { MetadataRoute } from "next";

export const dynamic = "force-static";

const manifest: MetadataRoute.Manifest = {
  id: "/dashboard",
  name: "بايو · لوحة المتجر",
  short_name: "بايو",
  description: "إدارة متجرك على بايو: الطلبات والمنتجات وإشعار لكل طلب جديد.",
  lang: "ar",
  dir: "rtl",
  start_url: "/dashboard",
  scope: "/dashboard",
  display: "standalone",
  // Brand ink (--color-ink) behind the yellow tag icon: a dark splash in both modes.
  theme_color: "#1c1433",
  background_color: "#1c1433",
  categories: ["business", "shopping"],
  icons: [
    { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ],
  shortcuts: [
    { name: "الطلبات", url: "/dashboard/orders", icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }] },
    { name: "المنتجات", url: "/dashboard/products", icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }] },
  ],
};

export function GET() {
  return new Response(JSON.stringify(manifest), {
    headers: { "Content-Type": "application/manifest+json; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}

import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { appBase } from "@/lib/store-url";
import { customDomainStore } from "@/lib/store-url/request";

/** Crawl the landing page and store pages; keep out of private areas, carts and order pages. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  await connection(); // APP_URL and the request host are read at request time, not baked in at build
  // On a merchant's own domain the store sits at the root (/cart, /order, /track) as well as under /s/<slug>.
  const own = await customDomainStore();
  if (own?.custom_domain) {
    return {
      rules: {
        userAgent: "*",
        allow: "/",
        disallow: ["/api", "/c/", "/cart", "/order", "/track", "/s/*/cart", "/s/*/order", "/s/*/track"],
      },
      sitemap: `https://${own.custom_domain}/sitemap.xml`,
    };
  }
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/dashboard", "/admin", "/api", "/c/", "/s/*/cart", "/s/*/order", "/s/*/track"],
    },
    sitemap: `${appBase()}/sitemap.xml`,
  };
}

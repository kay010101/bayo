import type { MetadataRoute } from "next";
import { connection } from "next/server";

/** Crawl the landing page and store pages; keep out of private areas, carts and order pages. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  await connection(); // APP_URL is read at request time, not baked in at build
  const base = (process.env.APP_URL ?? "").replace(/\/+$/, "");
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/dashboard", "/admin", "/api", "/c/", "/s/*/cart", "/s/*/order", "/s/*/track"],
    },
    sitemap: `${base}/sitemap.xml`,
  };
}

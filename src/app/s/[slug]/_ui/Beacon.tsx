"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { inDesignPreview } from "./designPreview";

/** One count per browser tab per store (or per product) every 30 minutes: reloads and back/forward don't inflate it. */
const WINDOW_MS = 30 * 60_000;
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|pingdom|preview/i;

/**
 * Counts a view for the merchant's analytics. Mounted once in the store layout (store visit, no productId)
 * and on the product page (with productId). Renders nothing; never throws.
 */
export function Beacon({ slug, productId }: { slug: string; productId?: string }) {
  const pathname = usePathname();

  useEffect(() => {
    try {
      // The design editor's live preview is the merchant, not a visitor.
      if (inDesignPreview() || navigator.webdriver || BOT.test(navigator.userAgent)) return;
      const key = `bayo:hit:${slug}:${productId ?? "store"}`;
      const now = Date.now();
      const last = Number(sessionStorage.getItem(key) ?? 0);
      if (now - last < WINDOW_MS) return;
      sessionStorage.setItem(key, String(now));

      const url = `/api/s/${encodeURIComponent(slug)}/hit`;
      const body = JSON.stringify(productId ? { type: "view", productId } : { type: "view" });
      // A string body goes as text/plain: no CORS preflight, and it survives the tab closing.
      if (!navigator.sendBeacon?.(url, body)) {
        fetch(url, { method: "POST", body, keepalive: true, credentials: "same-origin" }).catch(() => {});
      }
    } catch {
      // Private mode without sessionStorage, old browsers: just don't count.
    }
    // pathname: a long visit that moves between pages is counted again once the 30 minutes have passed.
  }, [slug, productId, pathname]);

  return null;
}

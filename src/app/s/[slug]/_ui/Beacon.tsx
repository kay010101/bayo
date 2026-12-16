"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { classifySource } from "@/lib/traffic-source";
import { inDesignPreview } from "./designPreview";

/** One count per browser tab per store (or per product) every 30 minutes: reloads and back/forward don't inflate it. */
const WINDOW_MS = 30 * 60_000;
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|pingdom|preview/i;
/** The order confirmation page (/s/<slug>/order/<ref>, or /order/<ref> on a store's own domain). */
const ORDER_PAGE = /(?:^|\/)order\/([A-Za-z0-9]{4,16})\/?$/;

function post(slug: string, payload: Record<string, string>) {
  const url = `/api/s/${encodeURIComponent(slug)}/hit`;
  const body = JSON.stringify(payload);
  // A string body goes as text/plain: no CORS preflight, and it survives the tab closing.
  if (!navigator.sendBeacon?.(url, body)) {
    fetch(url, { method: "POST", body, keepalive: true, credentials: "same-origin" }).catch(() => {});
  }
}

/**
 * Counts a view for the merchant's analytics. Mounted once in the store layout (store visit, no productId)
 * and on the product page (with productId). Renders nothing; never throws.
 *
 * Traffic source: the first page of a tab session is classified once (utm_source, ?ref=, referrer domain, in-app
 * browser) and kept in sessionStorage; every store visit counted in that tab is sent with it. When this tab then
 * reaches its order confirmation page, the same source is sent once for that order (first-touch attribution).
 */
export function Beacon({ slug, productId }: { slug: string; productId?: string }) {
  const pathname = usePathname();

  useEffect(() => {
    try {
      // The design editor's live preview is the merchant, not a visitor.
      if (inDesignPreview() || navigator.webdriver || BOT.test(navigator.userAgent)) return;

      // Store-level beacon only: decide this tab's source (first touch) before anything else.
      const srcKey = `bayo:src:${slug}`;
      let src: string | null = null;
      let hadSource = false;
      if (!productId) {
        src = sessionStorage.getItem(srcKey);
        hadSource = !!src;
        if (!src) {
          src = classifySource({ url: window.location.href, referrer: document.referrer, ua: navigator.userAgent });
          sessionStorage.setItem(srcKey, src);
        }
      }

      const key = `bayo:hit:${slug}:${productId ?? "store"}`;
      const now = Date.now();
      const last = Number(sessionStorage.getItem(key) ?? 0);
      if (now - last >= WINDOW_MS) {
        sessionStorage.setItem(key, String(now));
        post(slug, productId ? { type: "view", productId } : { type: "view", src: src ?? "direct" });
      }

      // The order this tab just placed: once per order. A tab that opened the order link first (a shared link)
      // has no earlier source, so it never claims the order.
      const ref = !productId && hadSource && src ? ORDER_PAGE.exec(pathname)?.[1] : undefined;
      if (ref) {
        const sentKey = `bayo:src-order:${slug}:${ref}`;
        if (!sessionStorage.getItem(sentKey)) {
          sessionStorage.setItem(sentKey, "1");
          post(slug, { type: "order", ref, src: src! });
        }
      }
    } catch {
      // Private mode without sessionStorage, old browsers: just don't count.
    }
    // pathname: a long visit that moves between pages is counted again once the 30 minutes have passed.
  }, [slug, productId, pathname]);

  return null;
}

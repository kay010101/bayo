"use client";

import { usePathname } from "next/navigation";

/**
 * "Skip to products" on the store home (and its category pages), "skip to content" elsewhere: the first stop for
 * keyboard and screen-reader users, so they don't tab through the header on every page. A plain in-page link, so it
 * works before hydration too; with JS it also falls back to <main> when the products section is hidden.
 */
export function SkipLink({ slug, toProducts, toContent }: { slug: string; toProducts: string; toContent: string }) {
  const path = usePathname();
  // /s/<slug>, or "/" on a store subdomain (src/proxy.ts rewrites store.bayo.iq/ to /s/<slug>).
  const home = path === `/s/${slug}` || path === "/";
  const target = home ? "sf-products" : "sf-main";
  return (
    <a
      href={`#${target}`}
      className="sf-skip"
      onClick={(e) => {
        const el = document.getElementById(target);
        const dest = el && !el.closest("[hidden]") ? el : document.getElementById("sf-main");
        if (!dest) return;
        e.preventDefault();
        dest.focus({ preventScroll: true });
        dest.scrollIntoView({ block: "start" });
      }}
    >
      {home ? toProducts : toContent}
    </a>
  );
}

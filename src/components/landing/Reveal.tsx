"use client";

import { useEffect } from "react";

/**
 * One observer for the whole page: sets data-in="1" on [data-reveal], .seq and [data-watch] when they enter.
 * Also closes the nav menu (<details data-menu>) after a link inside it is used, on a click outside, or on Escape.
 */
export function Reveal() {
  useEffect(() => {
    const closeMenus = (except?: Element | null) => {
      document.querySelectorAll<HTMLDetailsElement>("details[data-menu][open]").forEach((d) => {
        if (d !== except) d.open = false;
      });
    };
    const onClick = (e: MouseEvent) => {
      const t = e.target as Element | null;
      const menu = t?.closest("details[data-menu]") ?? null;
      if (menu && t?.closest("a")) closeMenus();
      else closeMenus(menu);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeMenus();
    };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);

    document.documentElement.classList.add("rv");
    const els = document.querySelectorAll<HTMLElement>("[data-reveal], .seq, [data-watch]");
    if (!("IntersectionObserver" in window)) {
      els.forEach((el) => (el.dataset.in = "1"));
      return () => {
        document.removeEventListener("click", onClick);
        document.removeEventListener("keydown", onKey);
      };
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            (e.target as HTMLElement).dataset.in = "1";
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0.15 },
    );
    els.forEach((el) => io.observe(el));
    return () => {
      io.disconnect();
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);
  return null;
}

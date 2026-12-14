"use client";

import { useEffect } from "react";

/** One observer for the whole page: sets data-in="1" on [data-reveal], .seq and [data-watch] when they enter. */
export function Reveal() {
  useEffect(() => {
    document.documentElement.classList.add("rv");
    const els = document.querySelectorAll<HTMLElement>("[data-reveal], .seq, [data-watch]");
    if (!("IntersectionObserver" in window)) {
      els.forEach((el) => (el.dataset.in = "1"));
      return;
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
    return () => io.disconnect();
  }, []);
  return null;
}

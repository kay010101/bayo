"use client";

import { useEffect, useState } from "react";

export type NavGroup = { label: string; items: { id: string; label: string }[] };

/**
 * In-page navigation for the long settings page.
 * Desktop (lg+): a sticky list on the end side, grouped. Phones: one row of jump chips that sticks under the header.
 * The section in view is marked (aria-current) by an IntersectionObserver; links are plain #anchors, so they work without JS.
 */
export function SectionNav({ label, groups }: { label: string; groups: NavGroup[] }) {
  const ids = groups.flatMap((g) => g.items.map((i) => i.id));
  const [active, setActive] = useState(ids[0]);
  const key = ids.join(",");

  useEffect(() => {
    const els = key.split(",").map((id) => document.getElementById(id)).filter((el): el is HTMLElement => !!el);
    if (!els.length || typeof IntersectionObserver === "undefined") return;
    const seen = new Map<string, boolean>();
    // A band under the sticky header: the first section crossing it is "current".
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) seen.set(e.target.id, e.isIntersecting);
        const first = els.find((el) => seen.get(el.id));
        if (first) setActive(first.id);
      },
      { rootMargin: "-160px 0px -55% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [key]);

  // Keep the current chip in view on phones without moving the page.
  useEffect(() => {
    const chip = document.querySelector<HTMLElement>(`[data-nav-chip="${active}"]`);
    const row = chip?.parentElement;
    if (!chip || !row || row.scrollWidth <= row.clientWidth) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const r = chip.getBoundingClientRect();
    const p = row.getBoundingClientRect();
    row.scrollBy({ left: r.left - p.left - (p.width - r.width) / 2, behavior: reduce ? "auto" : "smooth" });
  }, [active]);

  return (
    <>
      {/* Phones and tablets: jump chips. */}
      <nav
        aria-label={label}
        className="lg:hidden sticky top-16 md:top-[72px] z-10 -mx-5 md:-mx-10 px-5 md:px-10 py-2 bg-paper/90 backdrop-blur border-b border-line flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {groups.flatMap((g) =>
          g.items.map((it) => (
            <a
              key={it.id}
              href={`#${it.id}`}
              data-nav-chip={it.id}
              aria-current={active === it.id ? "location" : undefined}
              onClick={() => setActive(it.id)}
              className={`shrink-0 rounded-full px-4 h-11 inline-flex items-center text-sm font-medium whitespace-nowrap transition-colors duration-(--dur-fast) motion-reduce:transition-none focus-visible:-outline-offset-2 ${
                active === it.id ? "bg-ink text-paper dark:bg-bayo-solid dark:text-white" : "bg-surface ring-1 ring-inset ring-line text-ink/80"
              }`}
            >
              {it.label}
            </a>
          )),
        )}
      </nav>

      {/* Desktop: grouped list, sticky beside the cards. */}
      <nav aria-label={label} className="hidden lg:block sticky top-24 self-start max-h-[calc(100dvh-7rem)] overflow-y-auto pe-1">
        <ul className="grid gap-5">
          {groups.map((g) => (
            <li key={g.label}>
              <p className="px-3 text-xs font-semibold text-muted">{g.label}</p>
              <ul className="mt-1.5 grid gap-0.5 border-s border-line">
                {g.items.map((it) => (
                  <li key={it.id}>
                    <a
                      href={`#${it.id}`}
                      aria-current={active === it.id ? "location" : undefined}
                      onClick={() => setActive(it.id)}
                      className={`-ms-px flex items-center min-h-9 px-3 border-s-2 text-sm leading-snug transition-colors duration-(--dur-fast) motion-reduce:transition-none focus-visible:-outline-offset-2 ${
                        active === it.id ? "border-bayo text-ink font-semibold" : "border-transparent text-muted hover:text-ink hover:border-field"
                      }`}
                    >
                      {it.label}
                    </a>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}

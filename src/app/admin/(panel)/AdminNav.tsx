"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/i18n/client";
import { f } from "@/i18n/format";

const items = [
  { href: "/admin", key: "overview", icon: "M4 13h6V4H4zM14 20h6V4h-6zM4 20h6v-3H4z" },
  { href: "/admin/stores", key: "stores", icon: "M4 9 5.5 4h13L20 9M4 9v11h16V9M4 9h16M9 20v-6h6v6" },
  { href: "/admin/orders", key: "orders", icon: "M5 4h14v16l-3-2-2 2-2-2-2 2-2-2-3 2zM9 9h6M9 13h6" },
  { href: "/admin/payments", key: "payments", icon: "M3 7h18v10H3zM3 11h18M7 15h3" },
  { href: "/admin/requests", key: "requests", icon: "M4 13h4l2 3h4l2-3h4M5.5 5h13L20 13v6H4v-6z" },
  { href: "/admin/activity", key: "activity", icon: "M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z" },
  { href: "/admin/settings", key: "settings", icon: "M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M16 4v4M10 10v4M18 16v4" },
] as const;

/** `requests`: transfer receipts waiting for an admin to confirm or reject (/admin/requests). */
export function AdminNav({ alerts, requests = 0 }: { alerts: number; requests?: number }) {
  const { m } = useI18n();
  const path = usePathname();
  const active = (href: string) => (href === "/admin" ? path === href : path.startsWith(href));
  return (
    <nav aria-label={m.admin.nav.label} className="flex md:flex-col gap-1 overflow-x-auto md:overflow-visible -mx-4 px-4 py-1.5 md:m-0 md:p-0 [scrollbar-width:none]">
      {items.map((it) => (
        <Link
          key={it.href}
          href={it.href}
          aria-current={active(it.href) ? "page" : undefined}
          // The sidebar stays dark in both modes, so the active pill is light in both:
          // paper/ink in light mode, ink/paper (light pill, dark text) in dark mode.
          className={`shrink-0 flex items-center gap-3 rounded-full ps-3.5 pe-4 min-h-11 py-2 text-[0.925rem] leading-snug font-medium whitespace-nowrap md:whitespace-normal transition-[background-color,color,scale] duration-(--dur-fast) ease-(--ease-soft) active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 ${
            active(it.href)
              ? "bg-paper text-ink dark:bg-ink dark:text-paper"
              : "text-paper/80 hover:text-paper dark:text-ink/80 dark:hover:text-ink hover:bg-white/10 dark:hover:bg-chip"
          }`}
        >
          <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d={it.icon} />
          </svg>
          <span className="min-w-0">{it.key === "requests" ? m.admin.requests.nav : m.admin.nav[it.key]}</span>
          {it.key === "requests" && requests > 0 && (
            <span className="ms-auto shrink-0 grid place-items-center min-w-5 h-5 rounded-full bg-tag text-on-tag text-xs font-bold px-1.5 tabular-nums">
              <span aria-hidden>{requests}</span>
              <span className="sr-only">{f(m.admin.requests.navPending, { n: requests })}</span>
            </span>
          )}
          {it.href === "/admin/stores" && alerts > 0 && (
            // aria-label is ignored on a plain span, so the count is hidden and the sentence is sr-only.
            <span className="ms-auto shrink-0 grid place-items-center min-w-5 h-5 rounded-full bg-tag text-on-tag text-xs font-bold px-1.5 tabular-nums">
              <span aria-hidden>{alerts}</span>
              <span className="sr-only">{f(m.admin.nav.alerts, { n: alerts })}</span>
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}

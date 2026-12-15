"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/i18n/client";
import { f, num } from "@/i18n/format";

import { items, SHOWN, type Key } from "./nav-items";

export function Nav({ newOrders, variant, role = "owner" }: { newOrders: number; variant: "side" | "bottom"; role?: "owner" | "staff" }) {
  const path = usePathname();
  const { m, locale } = useI18n();
  const t = m.dashboard.nav;
  const active = (href: string) =>
    href === "/dashboard"
      ? path === href
      : path.startsWith(href) || (variant === "bottom" && href === "/dashboard/settings" && path.startsWith("/dashboard/design"));
  const shown = items.filter((it) => SHOWN[role][variant].includes(it.key));
  const label = (key: Key) =>
    key === "coupons" ? m.dashboard.coupons.nav : key === "app" ? (variant === "side" ? t.appLong : t.app) : t[key];
  const badgeLabel = f(newOrders === 1 ? t.newOrders.one : t.newOrders.other, { n: num(newOrders, locale) });

  if (variant === "side")
    return (
      <nav aria-label={t.label} className="hidden md:flex flex-col gap-1">
        {shown.map((it) => (
          <Link
            key={it.href}
            href={it.href}
            aria-current={active(it.href) ? "page" : undefined}
            className={`flex items-center gap-3 rounded-full px-4 h-11 font-medium transition-colors duration-(--dur-fast) motion-reduce:transition-none ${
              // bg-ink flips to a bright pill in dark mode; use the violet fill there instead.
              active(it.href)
                ? "bg-ink text-paper dark:bg-bayo-solid dark:text-white"
                : "text-ink/80 hover:text-ink hover:bg-surface active:bg-chip"
            }`}
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d={it.icon} />
            </svg>
            <span className="truncate">{label(it.key)}</span>
            {it.href === "/dashboard/orders" && newOrders > 0 && (
              <span className="ms-auto tag tag-flat text-xs px-2 py-0" title={badgeLabel}>
                <span aria-hidden>{num(newOrders, locale)}</span>
                <span className="sr-only">{badgeLabel}</span>
              </span>
            )}
          </Link>
        ))}
      </nav>
    );

  return (
    <nav
      aria-label={t.label}
      className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-surface/95 backdrop-blur border-t border-line grid grid-cols-5 pb-[env(safe-area-inset-bottom)]"
    >
      {shown.map((it) => (
        <Link
          key={it.href}
          href={it.href}
          aria-current={active(it.href) ? "page" : undefined}
          className={`group relative flex flex-col items-center justify-center gap-0.5 h-16 px-0.5 text-[0.7rem] min-[400px]:text-[0.75rem] leading-tight text-center focus-visible:-outline-offset-4 ${
            active(it.href) ? "text-bayo font-semibold" : "text-muted"
          }`}
        >
          {/* The current tab gets a soft pill behind its icon; pressing any tab shows it briefly. */}
          <span
            aria-hidden
            className={`absolute top-2 left-1/2 -translate-x-1/2 w-14 h-8 rounded-full transition-colors duration-(--dur-fast) motion-reduce:transition-none ${
              active(it.href) ? "bg-bayo/10 dark:bg-bayo/20" : "group-active:bg-chip"
            }`}
          />
          <svg viewBox="0 0 24 24" className="relative w-6 h-6 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d={it.icon} />
          </svg>
          <span className="relative mt-0.5 max-w-full truncate">{label(it.key)}</span>
          {it.href === "/dashboard/orders" && newOrders > 0 && (
            <span className="absolute top-1.5 start-[calc(50%+8px)] min-w-5 h-5 px-1 rounded-full bg-bayo-solid text-white text-[0.7rem] font-semibold tabular-nums grid place-items-center ring-2 ring-surface">
              <span aria-hidden>{num(newOrders, locale)}</span>
              <span className="sr-only">{badgeLabel}</span>
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}


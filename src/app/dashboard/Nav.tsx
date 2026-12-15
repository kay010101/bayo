"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/i18n/client";
import { f, num } from "@/i18n/format";

const items = [
  { href: "/dashboard", key: "home", icon: "M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" },
  { href: "/dashboard/products", key: "products", icon: "M4 7h16l-1.5 13h-13zM8 7a4 4 0 0 1 8 0" },
  { href: "/dashboard/orders", key: "orders", icon: "M5 4h14v16l-3-2-2 2-2-2-2 2-2-2-3 2zM9 9h6M9 13h6" },
  { href: "/dashboard/coupons", key: "coupons", icon: "M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4zM9.5 14.5l5-5M9.5 9.5h.01M14.5 14.5h.01" },
  // Bell: the app & notifications page (staff reach it here; owners also from settings and the phone header).
  { href: "/dashboard/app", key: "app", icon: "M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0" },
  // Palette: the store design editor (owners; on phones it is reached from settings).
  { href: "/dashboard/design", key: "design", icon: "M12 21a9 9 0 1 1 9-9c0 2.2-1.8 3.5-3.8 3.5h-1.7a1.8 1.8 0 0 0-1.3 3.1c.9.9.3 2.4-2.2 2.4zM7.5 12h.01M9.5 7.5h.01M14.5 7.5h.01" },
  { href: "/dashboard/settings", key: "settings", icon: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z" },
] as const;

type Key = (typeof items)[number]["key"];

/**
 * Staff never see settings (owner only, it would just bounce them). The phone bar keeps five items:
 * owners get settings there (the app page is in the header and in settings), staff get the app page instead.
 * The design editor is in the owner's side nav; on phones it opens from settings, so settings stays lit there.
 */
const SHOWN: Record<"owner" | "staff", Record<"side" | "bottom", Key[]>> = {
  owner: { side: ["home", "products", "orders", "coupons", "design", "settings", "app"], bottom: ["home", "products", "orders", "coupons", "settings"] },
  staff: { side: ["home", "products", "orders", "coupons", "app"], bottom: ["home", "products", "orders", "coupons", "app"] },
};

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

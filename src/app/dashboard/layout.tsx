import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { Preferences } from "@/components/Preferences";
import { f, num } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { requireStore } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getSettings, storeAccess } from "@/lib/platform";
import { logout } from "../(auth)/actions";
import { Nav } from "./Nav";
import { PwaRegister } from "./PwaRegister";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  const brand = m.dashboard.brand.name;
  // The root template carries the Arabic brand; the dashboard uses the merchant's own language end to end.
  return {
    title: { absolute: `${m.dashboard.meta.title} | ${brand}`, template: `%s | ${brand}` },
    // Installable merchant app (manifest + service worker scoped to /dashboard).
    manifest: "/dashboard/manifest.webmanifest",
    icons: { apple: { url: "/icons/apple-touch-icon.png", sizes: "180x180" } },
    appleWebApp: { capable: true, title: brand, statusBarStyle: "default" },
  };
}

// Status bar follows the page colour (--color-paper) when the app runs installed.
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ecebf1" },
    { media: "(prefers-color-scheme: dark)", color: "#110d1d" },
  ],
};

const BANNER_TONE = {
  bad: "bg-[#fbe4e8] text-[#7d1426] dark:bg-[#3a1520] dark:text-[#ffc2cb]",
  warn: "bg-[#fff3c4] text-[#5c4300] dark:bg-[#33290a] dark:text-[#ffe08a]",
  info: "bg-[#ebe6ff] text-[#2c1499] dark:bg-[#231a4d] dark:text-[#d6ccff]",
} as const;

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { store, role } = await requireStore();
  const { m, locale } = await getI18n();
  const t = m.dashboard.shell;
  const [{ count }] = await sql<{ count: number }[]>`
    select count(*)::int as count from orders where store_id = ${store.id} and status = 'new'`;
  const settings = await getSettings();
  const access = storeAccess(store);
  const support = settings.support_whatsapp;
  const renewHref = support
    ? `https://wa.me/${support}?text=${encodeURIComponent(f(t.renewMessage, { name: store.name, slug: store.slug }))}`
    : null;
  const count1 = (forms: { one: string; other: string }, n: number) => f(n === 1 ? forms.one : forms.other, { n: num(n, locale) });

  let banner: { tone: keyof typeof BANNER_TONE; text: string; cta?: string } | null = null;
  if (access.state === "suspended")
    banner = {
      tone: "bad",
      text: `${store.suspended_reason ? f(t.banner.suspendedWithReason, { reason: store.suspended_reason }) : t.banner.suspended} ${t.banner.suspendedNote}`,
      cta: t.banner.contactSupport,
    };
  else if (access.state === "trial_expired") banner = { tone: "warn", text: t.banner.trialExpired, cta: t.banner.trialExpiredCta };
  else if (access.state === "plan_expired") banner = { tone: "warn", text: t.banner.planExpired, cta: t.banner.planExpiredCta };
  else if (access.daysLeft != null && access.daysLeft <= 3)
    banner = {
      tone: "info",
      text: count1(access.kind === "trial" ? t.banner.trialEnding : t.banner.planEnding, access.daysLeft),
      cta: access.kind === "trial" ? t.banner.subscribe : t.banner.renew,
    };

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[250px_1fr]">
      <aside className="hidden md:flex flex-col gap-8 p-5 border-e border-line sticky top-0 h-dvh">
        <Logo href="/dashboard" />
        <Nav newOrders={count} variant="side" role={role} />
        <div className="mt-auto grid gap-4 text-sm">
          {access.state === "open" && access.daysLeft != null && (
            <p className="text-muted">
              {access.kind === "trial" ? t.trialLeft : t.planLeft}{" "}
              <span className="tag tag-flat text-xs">{count1(t.days, access.daysLeft)}</span>
            </p>
          )}
          {role === "owner" && (
            <Link href="/dashboard/billing" className="text-bayo font-medium hover:underline underline-offset-4">
              {m.dashboard.billing.nav}
            </Link>
          )}
          <section aria-label={t.preferences}>
            <Preferences />
          </section>
          <form action={logout}>
            <button className="text-muted hover:text-ink min-h-9">{t.logout}</button>
          </form>
        </div>
      </aside>

      {/* Phones: leave room for the fixed bottom nav (h-16) and the home-indicator inset under it. */}
      <div className="min-w-0 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-10">
        <header className="flex items-center justify-between gap-2 px-4 md:px-10 py-3 md:py-4 border-b border-line bg-paper/90 backdrop-blur sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            {/* On narrow phones keep just the tag mark so language, theme and store link still fit. */}
            <span className="md:hidden shrink-0 max-[400px]:[&_.display]:hidden">
              <Logo href="/dashboard" />
            </span>
            <span className="hidden md:block font-semibold truncate">{store.name}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {/* Mobile has no sidebar: language and theme live in the header. */}
            <section aria-label={t.preferences} className="md:hidden">
              <Preferences />
            </section>
            {/* Phones: the app & notifications page (owners have settings in the bottom bar instead of it). */}
            <Link
              href="/dashboard/app"
              className="md:hidden btn btn-sm btn-quiet w-10 px-0"
              aria-label={m.dashboard.nav.appLong}
              title={m.dashboard.nav.appLong}
            >
              <svg viewBox="0 0 24 24" aria-hidden className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0" />
              </svg>
            </Link>
            <Link
              href={`/s/${store.slug}`}
              target="_blank"
              className="btn btn-sm btn-quiet max-md:w-10 max-md:px-0"
              aria-label={t.openStore}
              title={t.openStore}
            >
              <svg viewBox="0 0 24 24" aria-hidden className="w-[18px] h-[18px] md:hidden" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 9h16l-1 11H5zM4 9l2-5h12l2 5M9 13a3 3 0 0 0 6 0" />
              </svg>
              <span className="max-md:sr-only">{t.openStore}</span>
            </Link>
          </div>
        </header>
        {(banner || (settings.announcement.active && settings.announcement.text)) && (
          <div className="px-5 md:px-10 pt-5 grid gap-3 max-w-5xl">
            {banner && (
              <div
                role={banner.tone === "info" ? "status" : "alert"}
                className={`rounded-[20px] p-4 flex flex-wrap items-center gap-3 text-sm ${BANNER_TONE[banner.tone]}`}
              >
                <p className="flex-1 min-w-[14rem]">{banner.text}</p>
                {/* Suspension is decided by Bayo: only support can help. Every other banner renews on /dashboard/billing,
                    with WhatsApp support kept as a secondary link. */}
                {access.state === "suspended" ? (
                  renewHref && banner.cta && (
                    <a href={renewHref} target="_blank" rel="noopener" className="btn btn-sm btn-primary max-sm:w-full max-sm:min-h-11">
                      {banner.cta}
                    </a>
                  )
                ) : (
                  // Renewing is the owner's job (billing is owner only): staff just see the notice.
                  banner.cta && role === "owner" && (
                    <>
                      <Link href="/dashboard/billing" className="btn btn-sm btn-primary max-sm:w-full max-sm:min-h-11">
                        {banner.cta}
                      </Link>
                      {renewHref && (
                        <a href={renewHref} target="_blank" rel="noopener" className="btn btn-sm btn-quiet max-sm:w-full max-sm:min-h-11">
                          {t.banner.contactSupport}
                        </a>
                      )}
                    </>
                  )
                )}
              </div>
            )}
            {settings.announcement.active && settings.announcement.text && (
              // A dark strip in both modes: bg-ink alone would turn into a bright panel in dark mode.
              <p role="status" className="rounded-[20px] bg-ink text-paper dark:bg-surface dark:text-ink dark:ring-1 dark:ring-line p-4 text-sm">
                <span className="tag text-xs me-2">{t.announcementBadge}</span>
                {settings.announcement.text}
              </p>
            )}
          </div>
        )}
        <main className="px-5 md:px-10 py-8 max-w-5xl">{children}</main>
      </div>
      <Nav newOrders={count} variant="bottom" role={role} />
      <PwaRegister />
    </div>
  );
}

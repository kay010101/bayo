import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { Preferences } from "@/components/Preferences";
import { f, num } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { requireStore } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getSettings, storeAccess } from "@/lib/platform";
import { endImpersonation, logout } from "../(auth)/actions";
import { Nav } from "./Nav";
import { PwaRegister } from "./PwaRegister";
import { Icon, TONE } from "./_ui/kit";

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

const BANNER_TONE = { bad: TONE.bad, warn: TONE.warn, info: TONE.info } as const;

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { store, role, impersonatedBy } = await requireStore();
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
      <aside className="hidden md:flex flex-col gap-7 px-4 py-5 border-e border-line sticky top-0 h-dvh overflow-y-auto">
        <div className="px-2">
          <Logo href="/dashboard" />
        </div>
        <Nav newOrders={count} variant="side" role={role} />
        <div className="mt-auto grid gap-3 text-sm">
          {/* Plan card: days left and the way to renew, in one quiet block. */}
          {((access.state === "open" && access.daysLeft != null) || role === "owner") && (
            <div className="rounded-[20px] bg-surface border border-line p-4 grid gap-2.5 shadow-soft">
              {access.state === "open" && access.daysLeft != null && (
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-muted leading-snug">
                  {access.kind === "trial" ? t.trialLeft : t.planLeft}
                  <span className="tag tag-flat text-xs tabular-nums">{count1(t.days, access.daysLeft)}</span>
                </p>
              )}
              {role === "owner" && (
                <Link
                  href="/dashboard/billing"
                  className="inline-flex items-center gap-1.5 min-h-9 text-bayo font-medium hover:underline underline-offset-4"
                >
                  <Icon name="card" />
                  {m.dashboard.billing.nav}
                </Link>
              )}
            </div>
          )}
          <section aria-label={t.preferences} className="px-2">
            <Preferences />
          </section>
          <form action={logout} className="px-2">
            <button className="inline-flex items-center gap-2 min-h-10 text-muted hover:text-ink transition-colors duration-(--dur-fast)">
              <Icon name="logout" flip />
              {t.logout}
            </button>
          </form>
        </div>
      </aside>

      {/* Phones: leave room for the fixed bottom nav (h-16) and the home-indicator inset under it. */}
      <div className="min-w-0 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-10">
        {/* A Bayo admin opened this dashboard from /admin: say so on every page, with the way back.
            "Back" ends this short (2 h) session only; the admin's own session is a separate cookie. */}
        {impersonatedBy && (
          <div role="status" className={`${TONE.warn} border-b border-line px-4 md:px-10 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm`}>
            <p className="flex-1 min-w-[12rem] leading-snug">
              <span className="font-semibold">{f(m.dashboard.impersonation.banner, { name: store.name })}</span>{" "}
              <span className="opacity-80">{m.dashboard.impersonation.note}</span>
            </p>
            <form action={endImpersonation}>
              <button className="btn btn-sm btn-primary min-h-11 sm:min-h-9 active:scale-[0.98] motion-reduce:active:scale-100">
                <Icon name="back" flip />
                {m.dashboard.impersonation.back}
              </button>
            </form>
          </div>
        )}
        <header className="flex items-center justify-between gap-2 px-4 md:px-10 h-16 md:h-[72px] border-b border-line bg-paper/90 backdrop-blur sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            {/* On narrow phones keep just the tag mark so language, theme and store link still fit. */}
            <span className="md:hidden shrink-0 max-[400px]:[&_.display]:hidden">
              <Logo href="/dashboard" />
            </span>
            <span className="hidden md:flex items-center gap-2.5 min-w-0">
              <span aria-hidden className="w-8 h-8 shrink-0 rounded-full bg-surface border border-line grid place-items-center text-sm font-semibold">
                {store.name.trim().slice(0, 1)}
              </span>
              <span className="font-semibold truncate">{store.name}</span>
            </span>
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
              <Icon name="bell" />
            </Link>
            <Link
              href={`/s/${store.slug}`}
              target="_blank"
              className="btn btn-sm btn-quiet max-md:w-10 max-md:px-0"
              aria-label={t.openStore}
              title={t.openStore}
            >
              <Icon name="store" className="w-[18px] h-[18px] md:hidden" />
              <span className="max-md:sr-only">{t.openStore}</span>
              <Icon name="external" className="w-4 h-4 max-md:hidden text-muted" flip />
            </Link>
          </div>
        </header>
        {(banner || (settings.announcement.active && settings.announcement.text)) && (
          <div className="px-5 md:px-10 pt-6 grid gap-3 max-w-5xl">
            {banner && (
              <div
                role={banner.tone === "info" ? "status" : "alert"}
                className={`rounded-[20px] px-4 py-3.5 flex flex-wrap items-center gap-3 text-sm ${BANNER_TONE[banner.tone]}`}
              >
                <p className="flex-1 min-w-[14rem] font-medium leading-relaxed">{banner.text}</p>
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
              <p role="status" className="rounded-[20px] bg-ink text-paper dark:bg-surface dark:text-ink dark:ring-1 dark:ring-line px-4 py-3.5 text-sm leading-relaxed">
                <span className="tag text-xs me-2">{t.announcementBadge}</span>
                {settings.announcement.text}
              </p>
            )}
          </div>
        )}
        <main className="px-5 md:px-10 py-6 md:py-8 max-w-5xl">{children}</main>
      </div>
      <Nav newOrders={count} variant="bottom" role={role} />
      <PwaRegister />
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { Preferences } from "@/components/Preferences";
import { getI18n } from "@/i18n/server";
import { requireAdmin } from "@/lib/admin";
import { sql } from "@/lib/db";
import { adminLogout } from "../actions";
import { iconProps } from "../tones";
import { AdminNav } from "./AdminNav";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return {
    title: { default: m.admin.meta.brand, template: `%s | ${m.admin.meta.brand}` },
    robots: { index: false, follow: false },
  };
}

// The violet focus ring is only 2.5:1 on the dark sidebar; the yellow tag color is 12:1 on it in both modes.
const sidebarFocus = "[&_:focus-visible]:outline-tag";

const iconBtn =
  "grid place-items-center w-10 h-10 [@media(pointer:coarse)]:w-11 [@media(pointer:coarse)]:h-11 rounded-full cursor-pointer opacity-80 hover:opacity-100 hover:bg-white/10 dark:hover:bg-chip active:scale-[0.96] transition-[background-color,opacity,scale] duration-(--dur-fast) motion-reduce:transition-none motion-reduce:active:scale-100";
/** Door with an arrow leaving it; mirrored so the arrow points to the end side in every language. */
const logoutIcon = (
  <svg {...iconProps} className="w-5 h-5 rtl:-scale-x-100">
    <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l-4-4 4-4M6 12h10" />
  </svg>
);

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const [admin, { m }] = await Promise.all([requireAdmin(), getI18n()]);
  // Stores that need a follow-up: trial or plan ending within 3 days.
  const [{ n }] = await sql<{ n: number }[]>`
    select count(*)::int as n from stores where status = 'active' and (
      (plan = 'trial' and trial_ends_at between now() and now() + interval '3 days') or
      (plan <> 'trial' and plan_ends_at between now() and now() + interval '3 days'))`;
  // Transfer receipts waiting for an admin (/admin/requests).
  const [{ requests }] = await sql<{ requests: number }[]>`
    select count(*)::int as requests from subscription_requests where method = 'transfer' and status = 'pending'`;

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[256px_minmax(0,1fr)]">
      {/* First stop for keyboard users: jumps past the sidebar. Hidden until focused. */}
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:z-50 focus:rounded-full focus:bg-tag focus:text-on-tag focus:px-5 focus:py-3 focus:font-semibold focus:outline-ink"
      >
        {m.admin.skip}
      </a>
      {/* A dark sidebar in both modes: ink/paper flip in dark mode, so dark mode uses surface/ink. */}
      <aside className={`bg-ink text-paper dark:bg-surface dark:text-ink dark:border-e dark:border-line md:sticky md:top-0 md:h-dvh md:overflow-y-auto flex flex-col gap-3 md:gap-7 px-4 pt-3 pb-2 md:p-4 md:pt-5 ${sidebarFocus}`}>
        <div className="flex items-center gap-3 md:px-2">
          <Link href="/admin" className="flex items-center gap-2.5 min-h-11 font-bold display text-lg rounded-full">
            <span className="w-8 h-8 rounded-full bg-tag grid place-items-center text-on-tag text-sm leading-none" aria-hidden>ب</span>
            {m.admin.brand}
            <span className="rounded-full bg-white/12 dark:bg-chip text-[0.7rem] px-2 h-5 inline-flex items-center font-medium">{m.admin.chip}</span>
          </Link>
          <div className="md:hidden ms-auto flex items-center gap-2">
            <Preferences />
            <form action={adminLogout}>
              <button aria-label={m.admin.logoutLong} title={m.admin.logoutLong} className={iconBtn}>
                {logoutIcon}
              </button>
            </form>
          </div>
        </div>
        <AdminNav alerts={n} requests={requests} />
        <div className="hidden md:grid mt-auto gap-4">
          <Preferences className="px-1" />
          <div className="flex items-center gap-3 border-t border-white/12 dark:border-line pt-4 ps-1">
            <span className="grid place-items-center w-9 h-9 shrink-0 rounded-full bg-white/12 dark:bg-chip text-sm font-semibold" aria-hidden>
              {admin.name.trim().charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-sm font-medium">{admin.name}</p>
              <p className="truncate text-xs opacity-75 mt-1">
                <span dir="ltr">{admin.email}</span>
              </p>
            </div>
            <form action={adminLogout}>
              <button aria-label={m.admin.logoutLong} title={m.admin.logoutLong} className={iconBtn}>
                {logoutIcon}
              </button>
            </form>
          </div>
        </div>
      </aside>
      <main id="main" tabIndex={-1} className="min-w-0 px-4 md:px-8 lg:px-10 pt-7 pb-16 md:pt-10 max-w-6xl focus:outline-none">
        {children}
      </main>
    </div>
  );
}

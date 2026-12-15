import type { Metadata } from "next";
import Link from "next/link";
import { Preferences } from "@/components/Preferences";
import { getI18n } from "@/i18n/server";
import { requireAdmin } from "@/lib/admin";
import { sql } from "@/lib/db";
import { adminLogout } from "../actions";
import { AdminNav } from "./AdminNav";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return {
    title: { default: m.admin.meta.brand, template: `%s | ${m.admin.meta.brand}` },
    robots: { index: false, follow: false },
  };
}

// The sidebar's native <select> popup inherits the sidebar's light text; give its options readable colors.
const prefs = "[&_option]:bg-surface [&_option]:text-ink";
// The violet focus ring is only 2.5:1 on the dark sidebar; the yellow tag color is 12:1 on it in both modes.
const sidebarFocus = "[&_:focus-visible]:outline-tag";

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
    <div className="min-h-dvh md:grid md:grid-cols-[240px_1fr]">
      {/* First stop for keyboard users: jumps past the sidebar. Hidden until focused. */}
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:z-50 focus:rounded-full focus:bg-tag focus:text-on-tag focus:px-5 focus:py-3 focus:font-semibold focus:outline-ink"
      >
        {m.admin.skip}
      </a>
      {/* A dark sidebar in both modes: ink/paper flip in dark mode, so dark mode uses surface/ink. */}
      <aside className={`bg-ink text-paper dark:bg-surface dark:text-ink dark:border-e dark:border-line md:sticky md:top-0 md:h-dvh md:overflow-y-auto flex flex-col gap-5 md:gap-8 p-4 md:p-5 ${sidebarFocus}`}>
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/admin" className="flex items-center gap-2.5 min-h-11 font-bold display text-lg">
            <span className="w-8 h-8 rounded-full bg-tag grid place-items-center text-on-tag text-sm" aria-hidden>ب</span>
            {m.admin.brand}
            <span className="rounded-full bg-white/15 text-xs px-2 leading-6 font-medium">{m.admin.chip}</span>
          </Link>
          <div className="md:hidden ms-auto flex items-center gap-3">
            <Preferences className={prefs} />
            <form action={adminLogout}>
              <button className="min-h-11 px-2 text-sm opacity-75 hover:opacity-100">{m.admin.logout}</button>
            </form>
          </div>
        </div>
        <AdminNav alerts={n} requests={requests} />
        <div className="hidden md:grid mt-auto gap-2 text-sm">
          <Preferences className={`mb-2 ${prefs}`} />
          <p className="truncate opacity-75">{admin.name}</p>
          <p className="truncate text-xs opacity-75">
            <span dir="ltr">{admin.email}</span>
          </p>
          <form action={adminLogout}>
            <button className="min-h-10 opacity-75 hover:opacity-100">{m.admin.logoutLong}</button>
          </form>
        </div>
      </aside>
      <main id="main" tabIndex={-1} className="min-w-0 px-4 md:px-10 py-7 md:py-10 max-w-6xl focus:outline-none">
        {children}
      </main>
    </div>
  );
}

import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { sql } from "@/lib/db";
import { adminLogout } from "../actions";
import { AdminNav } from "./AdminNav";

export const metadata = { title: { default: "أدمن بايو", template: "%s | أدمن بايو" }, robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  // Stores that need a follow-up: trial or plan ending within 3 days.
  const [{ n }] = await sql<{ n: number }[]>`
    select count(*)::int as n from stores where status = 'active' and (
      (plan = 'trial' and trial_ends_at between now() and now() + interval '3 days') or
      (plan <> 'trial' and plan_ends_at between now() and now() + interval '3 days'))`;

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[240px_1fr]">
      <aside className="bg-ink text-paper md:sticky md:top-0 md:h-dvh flex flex-col gap-5 md:gap-8 p-4 md:p-5">
        <div className="flex items-center justify-between gap-3">
          <Link href="/admin" className="flex items-center gap-2.5 font-bold display text-lg">
            <span className="w-8 h-8 rounded-full bg-tag grid place-items-center text-ink text-sm" aria-hidden>ب</span>
            بايو
            <span className="rounded-full bg-white/15 text-xs px-2 leading-6 font-medium">أدمن</span>
          </Link>
          <form action={adminLogout} className="md:hidden">
            <button className="text-sm text-paper/70 hover:text-paper">خروج</button>
          </form>
        </div>
        <AdminNav alerts={n} />
        <div className="hidden md:grid mt-auto gap-2 text-sm text-paper/70">
          <p className="truncate">{admin.name}</p>
          <p className="truncate text-xs" dir="ltr" style={{ textAlign: "right" }}>{admin.email}</p>
          <form action={adminLogout}>
            <button className="hover:text-paper">تسجيل خروج</button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 px-4 md:px-10 py-7 md:py-10 max-w-6xl">{children}</main>
    </div>
  );
}

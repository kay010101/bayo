import Link from "next/link";
import { Logo } from "@/components/Logo";
import { requireStore } from "@/lib/auth";
import { sql } from "@/lib/db";
import { logout } from "../(auth)/actions";
import { Nav } from "./Nav";

export const metadata = { title: "لوحة التحكم" };

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { store } = await requireStore();
  const [{ count }] = await sql<{ count: number }[]>`
    select count(*)::int as count from orders where store_id = ${store.id} and status = 'new'`;
  const daysLeft = Math.max(0, Math.ceil((new Date(store.trial_ends_at).getTime() - Date.now()) / 86400000));

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[250px_1fr]">
      <aside className="hidden md:flex flex-col gap-8 p-5 border-e border-line sticky top-0 h-dvh">
        <Logo href="/dashboard" />
        <Nav newOrders={count} variant="side" />
        <div className="mt-auto grid gap-3 text-sm">
          {store.plan === "trial" && (
            <p className="text-muted">
              باقي من التجربة <span className="tag tag-flat text-xs">{daysLeft} يوم</span>
            </p>
          )}
          <form action={logout}>
            <button className="text-muted hover:text-ink">تسجيل خروج</button>
          </form>
        </div>
      </aside>

      <div className="min-w-0 pb-24 md:pb-10">
        <header className="flex items-center justify-between gap-3 px-5 md:px-10 py-4 border-b border-line bg-paper/90 backdrop-blur sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <span className="md:hidden">
              <Logo href="/dashboard" />
            </span>
            <span className="hidden md:block font-semibold truncate">{store.name}</span>
          </div>
          <Link href={`/s/${store.slug}`} target="_blank" className="btn btn-sm btn-quiet">
            افتح متجري
          </Link>
        </header>
        <main className="px-5 md:px-10 py-8 max-w-5xl">{children}</main>
      </div>
      <Nav newOrders={count} variant="bottom" />
    </div>
  );
}

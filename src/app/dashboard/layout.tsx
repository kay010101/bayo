import Link from "next/link";
import { Logo } from "@/components/Logo";
import { requireStore } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getSettings, storeAccess } from "@/lib/platform";
import { logout } from "../(auth)/actions";
import { Nav } from "./Nav";

export const metadata = { title: "لوحة التحكم" };

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { store } = await requireStore();
  const [{ count }] = await sql<{ count: number }[]>`
    select count(*)::int as count from orders where store_id = ${store.id} and status = 'new'`;
  const settings = await getSettings();
  const access = storeAccess(store);
  const support = settings.support_whatsapp;
  const renewHref = support
    ? `https://wa.me/${support}?text=${encodeURIComponent(`هلا بايو، أريد أجدد اشتراك متجري «${store.name}» (${store.slug})`)}`
    : null;
  let banner: { tone: "warn" | "bad" | "info"; text: string; cta?: string } | null = null;
  if (access.state === "suspended")
    banner = { tone: "bad", text: `متجرك موقوف من إدارة بايو${store.suspended_reason ? `: ${store.suspended_reason}` : "."} الزباين ما يگدرون يطلبون هسه.`, cta: "تواصل ويا الدعم" };
  else if (access.state === "trial_expired")
    banner = { tone: "warn", text: "خلصت التجربة المجانية ومتجرك متوقف عن الزباين. اشترك حتى يرجع يشتغل، وبياناتك كلها محفوظة.", cta: "اشترك هسه" };
  else if (access.state === "plan_expired")
    banner = { tone: "warn", text: "خلص اشتراكك ومتجرك متوقف عن الزباين. جدّد حتى يرجع يشتغل.", cta: "جدّد الاشتراك" };
  else if (access.daysLeft != null && access.daysLeft <= 3)
    banner = { tone: "info", text: access.kind === "trial" ? `باقي ${access.daysLeft} يوم من التجربة. اشترك حتى ما يتوقف متجرك.` : `اشتراكك ينتهي بعد ${access.daysLeft} يوم.`, cta: access.kind === "trial" ? "اشترك" : "جدّد" };

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[250px_1fr]">
      <aside className="hidden md:flex flex-col gap-8 p-5 border-e border-line sticky top-0 h-dvh">
        <Logo href="/dashboard" />
        <Nav newOrders={count} variant="side" />
        <div className="mt-auto grid gap-3 text-sm">
          {access.state === "open" && access.daysLeft != null && (
            <p className="text-muted">
              {access.kind === "trial" ? "باقي من التجربة" : "باقي من الاشتراك"} <span className="tag tag-flat text-xs">{access.daysLeft} يوم</span>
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
        {(banner || (settings.announcement.active && settings.announcement.text)) && (
          <div className="px-5 md:px-10 pt-5 grid gap-3 max-w-5xl">
            {banner && (
              <div role={banner.tone === "info" ? "status" : "alert"} className={`rounded-[20px] p-4 flex flex-wrap items-center gap-3 text-sm ${
                banner.tone === "bad" ? "bg-[#fbe4e8] text-[#7d1426]" : banner.tone === "warn" ? "bg-[#fff3c4] text-[#5c4300]" : "bg-[#ebe6ff] text-[#2c1499]"}`}>
                <p className="flex-1 min-w-[14rem]">{banner.text}</p>
                {renewHref && banner.cta && (
                  <a href={renewHref} target="_blank" rel="noopener" className="btn btn-sm btn-primary">{banner.cta}</a>
                )}
              </div>
            )}
            {settings.announcement.active && settings.announcement.text && (
              <p role="status" className="rounded-[20px] bg-ink text-paper p-4 text-sm">
                <span className="tag text-xs me-2">جديد</span>
                {settings.announcement.text}
              </p>
            )}
          </div>
        )}
        <main className="px-5 md:px-10 py-8 max-w-5xl">{children}</main>
      </div>
      <Nav newOrders={count} variant="bottom" />
    </div>
  );
}

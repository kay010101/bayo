import type { Metadata } from "next";
import Link from "next/link";
import { dateFmt, num } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { sql } from "@/lib/db";
import { Empty, PageHeader } from "../../ui";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.admin.nav.activity };
}

export default async function Activity() {
  const { m, locale } = await getI18n();
  const t = m.admin.activity;
  const fmtDateTime = dateFmt(locale, { dateStyle: "medium", timeStyle: "short" });
  const rows = await sql<{ id: string; action: string; target_type: string; target_id: string; detail: Record<string, unknown>; created_at: Date; admin: string | null; store: string | null }[]>`
    select l.*, a.name as admin, s.name as store from admin_audit l
    left join admins a on a.id = l.admin_id
    left join stores s on l.target_type = 'store' and s.id::text = l.target_id
    order by l.created_at desc limit 200`;
  // Group by Baghdad day, newest first (rows already arrive newest first).
  const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Baghdad" });
  const dayFmt = dateFmt(locale, { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Baghdad" });
  const timeFmt = dateFmt(locale, { hour: "numeric", minute: "2-digit", timeZone: "Asia/Baghdad" });
  const todayKey = dayKey.format(new Date());
  const days: { key: string; rows: (typeof rows)[number][] }[] = [];
  for (const l of rows) {
    const key = dayKey.format(new Date(l.created_at));
    const last = days[days.length - 1];
    if (last?.key === key) last.rows.push(l);
    else days.push({ key, rows: [l] });
  }

  return (
    <div>
      <PageHeader title={t.title} sub={t.sub} />
      <div className="mt-8">
        {rows.length === 0 ? <Empty icon="clock">{t.empty}</Empty> : (
          <div className="grid gap-8">
            {days.map((d) => (
              <section key={d.key} aria-labelledby={`day-${d.key}`}>
                <h2 id={`day-${d.key}`} className="sticky top-0 z-10 -mx-1 px-1 py-2 bg-paper/90 backdrop-blur-sm flex items-baseline gap-2 text-sm font-semibold">
                  <time dateTime={d.key}>{dayFmt.format(new Date(d.rows[0].created_at))}</time>
                  {d.key === todayKey && <span className="chip">{m.admin.chart.today}</span>}
                  <span className="ms-auto text-xs font-normal text-muted tabular-nums">{num(d.rows.length, locale)}</span>
                </h2>
                <ul className="mt-2 panel divide-y divide-line">
                  {d.rows.map((l) => {
                    const failed = l.action === "login_failed" || l.action === "merchant_login_failed";
                    return (
                      <li key={l.id} className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 px-4 sm:px-5 py-2 min-h-14 text-sm">
                        {/* The dot repeats what the words say (red = failed sign-in); it is decoration only. */}
                        <span className={`w-2 h-2 rounded-full ${failed ? "bg-bad" : "bg-line"}`} aria-hidden />
                        <p className="min-w-0 flex flex-wrap items-center gap-x-2">
                          <span className="font-semibold">{l.admin ?? (failed ? t.unknown : "—")}</span>
                          <span className={failed ? "text-bad font-medium" : ""}>{m.admin.audit[l.action] ?? l.action}</span>
                          {l.target_type === "store" && (l.store ? (
                            <Link href={`/admin/stores/${l.target_id}`} className="inline-flex items-center min-h-11 font-medium text-bayo underline decoration-transparent hover:decoration-current underline-offset-4 transition-[text-decoration-color] duration-(--dur-fast)">{l.store}</Link>
                          ) : <span className="text-muted">{String(l.detail?.name ?? t.deletedStore)}</span>)}
                          {failed && <span className="text-muted tabular-nums break-all" dir="ltr">{l.target_id}</span>}
                        </p>
                        <time dateTime={new Date(l.created_at).toISOString()} title={fmtDateTime.format(new Date(l.created_at))} className="text-xs text-muted tabular-nums whitespace-nowrap">{timeFmt.format(new Date(l.created_at))}</time>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

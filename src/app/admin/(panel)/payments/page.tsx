import type { Metadata } from "next";
import Link from "next/link";
import { dateFmt, money } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { sql } from "@/lib/db";
import { Empty, plural, Stat } from "../../ui";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.admin.nav.payments };
}

export default async function Payments() {
  const [{ m, locale }, [t], months, rows] = await Promise.all([
    getI18n(),
    sql<{ month: number; all_time: number; count: number }[]>`
      select coalesce(sum(amount) filter (where date_trunc('month', paid_at at time zone 'Asia/Baghdad') = date_trunc('month', now() at time zone 'Asia/Baghdad')), 0)::bigint as month,
             coalesce(sum(amount), 0)::bigint as all_time, count(*)::int as count
      from subscription_payments`,
    sql<{ m: string; total: number; n: number }[]>`
      select to_char(date_trunc('month', paid_at at time zone 'Asia/Baghdad'), 'YYYY-MM') as m, sum(amount)::bigint as total, count(*)::int as n
      from subscription_payments group by 1 order by 1 desc limit 12`,
    sql<{ id: string; store_id: string; store: string; plan: string; months: number; amount: number; method: string; note: string; paid_at: Date; admin: string | null }[]>`
      select p.*, s.name as store, a.name as admin from subscription_payments p
      join stores s on s.id = p.store_id left join admins a on a.id = p.admin_id
      order by p.paid_at desc limit 200`,
  ]);
  const tx = m.admin.payments;
  const c = m.admin.count;
  // Months arrive as "YYYY-MM" (already Baghdad months), so format them in UTC.
  const monthFmt = dateFmt(locale, { month: "long", year: "numeric", timeZone: "UTC" });
  const fmtDate = dateFmt(locale);

  return (
    <div className="grid gap-6">
      <header>
        <h1 className="text-3xl font-bold">{tx.title}</h1>
        <p className="text-muted mt-1">{tx.sub}</p>
      </header>
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <Stat label={tx.thisMonth} value={money(Number(t.month), locale)} />
        <Stat label={tx.allTime} value={money(Number(t.all_time), locale)} sub={plural(t.count, c.payments, locale)} />
      </div>
      {months.length > 0 && (
        <section className="panel p-5">
          <h2 className="font-bold">{tx.byMonth}</h2>
          <ul className="mt-3 divide-y divide-line text-sm">
            {months.map((row) => (
              <li key={row.m} className="py-2.5 flex justify-between gap-3">
                <span>{monthFmt.format(new Date(`${row.m}-01`))}</span>
                <span>{money(Number(row.total), locale)} <span className="text-muted">· {plural(row.n, c.payments, locale)}</span></span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {rows.length === 0 ? (
        <Empty>{tx.empty}</Empty>
      ) : (
        <div className="panel overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-muted">
              <tr className="border-b border-line">
                <th className="text-start font-medium p-4">{tx.cols.store}</th>
                <th className="text-end font-medium p-4">{tx.cols.amount}</th>
                <th className="text-start font-medium p-4">{tx.cols.plan}</th>
                <th className="text-start font-medium p-4">{tx.cols.method}</th>
                <th className="text-start font-medium p-4">{tx.cols.date}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((p) => (
                <tr key={p.id}>
                  <td className="p-4"><Link href={`/admin/stores/${p.store_id}`} className="hover:underline underline-offset-4">{p.store}</Link>{p.note && <div className="text-xs text-muted">{p.note}</div>}</td>
                  <td className="p-4 text-end whitespace-nowrap font-medium">{money(p.amount, locale)}</td>
                  <td className="p-4 whitespace-nowrap">{m.common.plans[p.plan] ?? p.plan} · {plural(p.months, c.months, locale)}</td>
                  <td className="p-4 whitespace-nowrap">{m.admin.methods[p.method] ?? p.method}</td>
                  <td className="p-4 whitespace-nowrap text-muted">{fmtDate.format(new Date(p.paid_at))}{p.admin ? ` · ${p.admin}` : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

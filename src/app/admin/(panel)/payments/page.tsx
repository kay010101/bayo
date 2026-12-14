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
        <section className="panel p-5" aria-labelledby="by-month">
          <h2 id="by-month" className="font-bold">{tx.byMonth}</h2>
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
        <>
          {/* Phones: one card per payment, every value labelled. */}
          <ul className="md:hidden grid gap-3" aria-label={tx.title}>
            {rows.map((p) => (
              <li key={p.id} className="panel p-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-x-3">
                  <Link href={`/admin/stores/${p.store_id}`} className="inline-flex items-center min-h-11 font-semibold underline underline-offset-4">{p.store}</Link>
                  <span className="font-semibold whitespace-nowrap">{money(p.amount, locale)}</span>
                </div>
                <dl className="mt-1 grid grid-cols-2 gap-x-4 gap-y-2">
                  <div>
                    <dt className="text-xs text-muted">{tx.cols.plan}</dt>
                    <dd>{m.common.plans[p.plan] ?? p.plan} · {plural(p.months, c.months, locale)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">{tx.cols.method}</dt>
                    <dd>{m.admin.methods[p.method] ?? p.method}</dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-xs text-muted">{tx.cols.date}</dt>
                    <dd>{fmtDate.format(new Date(p.paid_at))}{p.admin ? ` · ${p.admin}` : ""}</dd>
                  </div>
                </dl>
                {p.note && <p className="mt-2 text-xs text-muted">{p.note}</p>}
              </li>
            ))}
          </ul>

          <div className="hidden md:block panel overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">{tx.title}</caption>
              <thead className="text-muted">
                <tr className="border-b border-line">
                  <th scope="col" className="text-start font-medium p-4">{tx.cols.store}</th>
                  <th scope="col" className="text-end font-medium p-4">{tx.cols.amount}</th>
                  <th scope="col" className="text-start font-medium p-4">{tx.cols.plan}</th>
                  <th scope="col" className="text-start font-medium p-4">{tx.cols.method}</th>
                  <th scope="col" className="text-start font-medium p-4">{tx.cols.date}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((p) => (
                  <tr key={p.id}>
                    <th scope="row" className="p-4 text-start font-normal"><Link href={`/admin/stores/${p.store_id}`} className="hover:underline underline-offset-4">{p.store}</Link>{p.note && <div className="text-xs text-muted">{p.note}</div>}</th>
                    <td className="p-4 text-end whitespace-nowrap font-medium">{money(p.amount, locale)}</td>
                    <td className="p-4 whitespace-nowrap">{m.common.plans[p.plan] ?? p.plan} · {plural(p.months, c.months, locale)}</td>
                    <td className="p-4 whitespace-nowrap">{m.admin.methods[p.method] ?? p.method}</td>
                    <td className="p-4 whitespace-nowrap text-muted">{fmtDate.format(new Date(p.paid_at))}{p.admin ? ` · ${p.admin}` : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

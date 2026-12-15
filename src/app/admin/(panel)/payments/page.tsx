import type { Metadata } from "next";
import Link from "next/link";
import { dateFmt, money } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { sql } from "@/lib/db";
import { rowLink, tableCls, tableWrap, tdCls, thCls, trCls } from "../../tones";
import { Empty, PageHeader, paymentNote, plural, Stat } from "../../ui";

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

  const note = (p: { note: string; method: string }) => paymentNote(p.note, p.method, m.admin.fixes.noteCodes);

  const maxMonth = Math.max(1, ...months.map((r) => Number(r.total)));

  return (
    <div className="grid gap-8">
      <PageHeader title={tx.title} sub={tx.sub} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Stat featured wide label={tx.thisMonth} value={money(Number(t.month), locale)} />
        <Stat wide label={tx.allTime} value={money(Number(t.all_time), locale)} sub={plural(t.count, c.payments, locale)} />
      </div>
      {months.length > 0 && (
        <section className="panel p-5 sm:p-6" aria-labelledby="by-month">
          <h2 id="by-month" className="text-lg font-bold">{tx.byMonth}</h2>
          {/* Each month's bar is its share of the best month: a quick read of the trend, the numbers stay exact. */}
          <ul className="mt-4 grid gap-3.5 text-sm">
            {months.map((row) => (
              <li key={row.m} className="grid gap-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="font-medium">{monthFmt.format(new Date(`${row.m}-01`))}</span>
                  <span className="tabular-nums"><span className="font-semibold">{money(Number(row.total), locale)}</span> <span className="text-muted">· {plural(row.n, c.payments, locale)}</span></span>
                </div>
                <div className="h-1.5 rounded-full bg-chip overflow-hidden" aria-hidden>
                  <div className="h-full rounded-full bg-bayo" style={{ width: `${Math.max(2, (Number(row.total) / maxMonth) * 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {rows.length === 0 ? (
        <Empty action={<Link href="/admin/stores" className="btn btn-sm btn-quiet min-h-11">{m.admin.nav.stores}</Link>}>{tx.empty}</Empty>
      ) : (
        <>
          {/* Phones: one card per payment, every value labelled. */}
          <ul className="md:hidden grid gap-3" aria-label={tx.title}>
            {rows.map((p) => (
              <li key={p.id} className="panel p-4 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <Link href={`/admin/stores/${p.store_id}`} className={`inline-flex items-center min-h-11 min-w-0 ${rowLink}`}><span className="truncate">{p.store}</span></Link>
                  <span className="text-base font-bold whitespace-nowrap tabular-nums">{money(p.amount, locale)}</span>
                </div>
                <dl className="mt-2 pt-3 border-t border-line grid grid-cols-2 gap-x-4 gap-y-3">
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
                    <dd className="tabular-nums">{fmtDate.format(new Date(p.paid_at))}{p.admin ? ` · ${p.admin}` : ""}</dd>
                  </div>
                </dl>
                {note(p) && <p className="mt-3 rounded-[12px] bg-chip px-3 py-2 text-xs text-muted">{note(p)}</p>}
              </li>
            ))}
          </ul>

          <div className={tableWrap}>
            <table className={tableCls}>
              <caption className="sr-only">{tx.title}</caption>
              <thead>
                <tr>
                  <th scope="col" className={`${thCls} text-start`}>{tx.cols.store}</th>
                  <th scope="col" className={`${thCls} text-end`}>{tx.cols.amount}</th>
                  <th scope="col" className={`${thCls} text-start`}>{tx.cols.plan}</th>
                  <th scope="col" className={`${thCls} text-start`}>{tx.cols.method}</th>
                  <th scope="col" className={`${thCls} text-start`}>{tx.cols.date}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id} className={trCls}>
                    <th scope="row" className={`${tdCls} text-start font-normal`}><Link href={`/admin/stores/${p.store_id}`} className={rowLink}>{p.store}</Link>{note(p) && <div className="text-xs text-muted">{note(p)}</div>}</th>
                    <td className={`${tdCls} text-end whitespace-nowrap font-semibold tabular-nums`}>{money(p.amount, locale)}</td>
                    <td className={`${tdCls} whitespace-nowrap`}>{m.common.plans[p.plan] ?? p.plan} · {plural(p.months, c.months, locale)}</td>
                    <td className={`${tdCls} whitespace-nowrap`}>{m.admin.methods[p.method] ?? p.method}</td>
                    <td className={`${tdCls} whitespace-nowrap text-muted tabular-nums`}>{fmtDate.format(new Date(p.paid_at))}{p.admin ? ` · ${p.admin}` : ""}</td>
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

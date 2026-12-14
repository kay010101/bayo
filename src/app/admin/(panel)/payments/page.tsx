import Link from "next/link";
import { sql } from "@/lib/db";
import { iqd } from "@/lib/iraq";
import { PLANS } from "@/lib/platform";
import { Empty, fmtDate, Stat } from "../../ui";

export const metadata = { title: "الاشتراكات" };
const METHOD: Record<string, string> = { zaincash: "زين كاش", qi: "كي كارد", asiahawala: "آسيا حوالة", cash: "كاش", wayl: "وايل", transfer: "تحويل بنكي" };

export default async function Payments() {
  const [[t], months, rows] = await Promise.all([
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
  const monthFmt = new Intl.DateTimeFormat("ar-IQ-u-nu-latn", { month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <div className="grid gap-6">
      <header>
        <h1 className="text-3xl font-bold">الاشتراكات</h1>
        <p className="text-muted mt-1">الفلوس اللي استلمتها من التجار. تسجّل الدفعة من صفحة المتجر.</p>
      </header>
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <Stat label="هذا الشهر" value={iqd(Number(t.month))} />
        <Stat label="من البداية" value={iqd(Number(t.all_time))} sub={`${t.count} دفعة`} />
      </div>
      {months.length > 0 && (
        <section className="panel p-5">
          <h2 className="font-bold">حسب الشهر</h2>
          <ul className="mt-3 divide-y divide-line text-sm">
            {months.map((m) => (
              <li key={m.m} className="py-2.5 flex justify-between gap-3">
                <span>{monthFmt.format(new Date(`${m.m}-01`))}</span>
                <span>{iqd(Number(m.total))} <span className="text-muted">· {m.n} دفعة</span></span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {rows.length === 0 ? (
        <Empty>ما انسجلت دفعة بعد. من يدفعلك تاجر، افتح متجره وسجّل الدفعة.</Empty>
      ) : (
        <div className="panel overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-muted">
              <tr className="border-b border-line">
                <th className="text-start font-medium p-4">المتجر</th>
                <th className="text-end font-medium p-4">المبلغ</th>
                <th className="text-start font-medium p-4">الباقة</th>
                <th className="text-start font-medium p-4">الطريقة</th>
                <th className="text-start font-medium p-4">التاريخ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((p) => (
                <tr key={p.id}>
                  <td className="p-4"><Link href={`/admin/stores/${p.store_id}`} className="hover:underline underline-offset-4">{p.store}</Link>{p.note && <div className="text-xs text-muted">{p.note}</div>}</td>
                  <td className="p-4 text-end whitespace-nowrap font-medium">{iqd(p.amount)}</td>
                  <td className="p-4 whitespace-nowrap">{PLANS[p.plan]} · {p.months} شهر</td>
                  <td className="p-4 whitespace-nowrap">{METHOD[p.method] ?? p.method}</td>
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

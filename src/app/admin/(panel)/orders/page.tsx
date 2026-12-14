import Link from "next/link";
import { sql, type Order } from "@/lib/db";
import { displayPhone, iqd, normalizeIraqiPhone, ORDER_STATUS, PAYMENT_STATUS } from "@/lib/iraq";
import { Empty, fmtDateTime, num } from "../../ui";

export const metadata = { title: "الطلبات" };

const FILTERS = [{ key: "", label: "الكل" }, ...Object.entries(ORDER_STATUS).map(([key, label]) => ({ key, label }))];
const PER = 50;

export default async function AllOrders({ searchParams }: { searchParams: Promise<{ s?: string; q?: string; p?: string }> }) {
  const sp = await searchParams;
  const s = FILTERS.some((f) => f.key === sp.s) ? sp.s! : "";
  const q = (sp.q ?? "").trim().slice(0, 40);
  const page = Math.max(1, Number(sp.p) || 1);
  const phone = normalizeIraqiPhone(q);

  const where = sql`where true
    ${s ? sql`and o.status = ${s}` : sql``}
    ${q ? sql`and (o.ref ilike ${"%" + q + "%"} or o.customer_name ilike ${"%" + q + "%"} or o.phone = ${phone ?? q} or st.name ilike ${"%" + q + "%"})` : sql``}`;

  const [rows, [{ total }]] = await Promise.all([
    sql<(Order & { store_name: string; store_id: string })[]>`
      select o.*, st.name as store_name from orders o join stores st on st.id = o.store_id
      ${where} order by o.created_at desc limit ${PER} offset ${(page - 1) * PER}`,
    sql<{ total: number }[]>`select count(*)::int as total from orders o join stores st on st.id = o.store_id ${where}`,
  ]);
  const link = (over: Record<string, string | number>) => {
    const u = new URLSearchParams({ s, q, p: "", ...Object.fromEntries(Object.entries(over).map(([k, v]) => [k, String(v)])) });
    for (const [k, v] of [...u]) if (!v) u.delete(k);
    return `/admin/orders${u.size ? `?${u}` : ""}`;
  };

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">كل الطلبات</h1>
          <p className="text-muted mt-1">{num(total)} طلب على كل المتاجر</p>
        </div>
        <form className="flex gap-2 w-full sm:w-auto" role="search">
          {s && <input type="hidden" name="s" value={s} />}
          <input name="q" defaultValue={q} placeholder="رقم الطلب، زبون، موبايل أو متجر" className="input sm:w-72" aria-label="بحث بالطلبات" />
          <button className="btn btn-sm btn-primary shrink-0">ابحث</button>
        </form>
      </div>
      <nav aria-label="فلترة الطلبات" className="mt-5 flex gap-2 overflow-x-auto pb-1">
        {FILTERS.map((f) => (
          <Link key={f.key} href={link({ s: f.key })} aria-current={s === f.key ? "page" : undefined}
            className={`shrink-0 rounded-full px-4 h-10 grid place-items-center text-sm font-medium ${s === f.key ? "bg-ink text-paper" : "bg-surface ring-1 ring-line"}`}>
            {f.label}
          </Link>
        ))}
      </nav>
      <div className="mt-5">
        {rows.length === 0 ? (
          <Empty>ماكو طلبات تطابق البحث.</Empty>
        ) : (
          <div className="panel overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-muted">
                <tr className="border-b border-line">
                  <th className="text-start font-medium p-4">الطلب</th>
                  <th className="text-start font-medium p-4">المتجر</th>
                  <th className="text-start font-medium p-4">الزبون</th>
                  <th className="text-end font-medium p-4">المجموع</th>
                  <th className="text-start font-medium p-4">الحالة</th>
                  <th className="text-start font-medium p-4">الوقت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((o) => (
                  <tr key={o.id}>
                    <td className="p-4 font-medium" dir="ltr" style={{ textAlign: "right" }}>{o.ref}</td>
                    <td className="p-4"><Link href={`/admin/stores/${o.store_id}`} className="hover:underline underline-offset-4">{o.store_name}</Link></td>
                    <td className="p-4 whitespace-nowrap">{o.customer_name}<div className="text-xs text-muted">{o.governorate} · <span dir="ltr">{displayPhone(o.phone)}</span></div></td>
                    <td className="p-4 text-end whitespace-nowrap">{iqd(o.total)}<div className="text-xs text-muted">{PAYMENT_STATUS[o.payment_status]}</div></td>
                    <td className="p-4 whitespace-nowrap">{ORDER_STATUS[o.status] ?? o.status}</td>
                    <td className="p-4 whitespace-nowrap text-muted">{fmtDateTime.format(new Date(o.created_at))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {total > PER && (
        <nav aria-label="الصفحات" className="mt-5 flex items-center justify-between text-sm">
          {page > 1 ? <Link className="btn btn-sm btn-ghost" href={link({ p: page - 1 })}>السابقة</Link> : <span />}
          <span className="text-muted">صفحة {page} من {Math.ceil(total / PER)}</span>
          {page * PER < total ? <Link className="btn btn-sm btn-ghost" href={link({ p: page + 1 })}>التالية</Link> : <span />}
        </nav>
      )}
    </div>
  );
}

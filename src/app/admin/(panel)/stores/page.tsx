import Link from "next/link";
import { sql, type Store } from "@/lib/db";
import { displayPhone, normalizeIraqiPhone } from "@/lib/iraq";
import { Empty, fmtDate, num, StoreBadge } from "../../ui";

export const metadata = { title: "المتاجر" };

const FILTERS = [
  { key: "", label: "الكل" },
  { key: "trial", label: "بالتجربة" },
  { key: "paid", label: "مشتركين" },
  { key: "ending", label: "ينتهي قريب" },
  { key: "expired", label: "منتهي" },
  { key: "suspended", label: "موقوف" },
];

type Row = Store & { phone: string | null; owner: string | null; products: number; orders: number; last_order: Date | null };
const PER = 50;

export default async function Stores({ searchParams }: { searchParams: Promise<{ f?: string; q?: string; p?: string; deleted?: string }> }) {
  const sp = await searchParams;
  const f = FILTERS.some((x) => x.key === sp.f) ? sp.f! : "";
  const q = (sp.q ?? "").trim().slice(0, 60);
  const page = Math.max(1, Number(sp.p) || 1);
  const phone = normalizeIraqiPhone(q);

  const where = sql`
    where true
    ${f === "trial" ? sql`and s.status = 'active' and s.plan = 'trial' and s.trial_ends_at > now()` : sql``}
    ${f === "paid" ? sql`and s.status = 'active' and s.plan <> 'trial' and (s.plan_ends_at is null or s.plan_ends_at > now())` : sql``}
    ${f === "ending" ? sql`and s.status = 'active' and ((s.plan = 'trial' and s.trial_ends_at between now() and now() + interval '3 days') or (s.plan <> 'trial' and s.plan_ends_at between now() and now() + interval '3 days'))` : sql``}
    ${f === "expired" ? sql`and s.status = 'active' and ((s.plan = 'trial' and s.trial_ends_at <= now()) or (s.plan <> 'trial' and s.plan_ends_at <= now()))` : sql``}
    ${f === "suspended" ? sql`and s.status = 'suspended'` : sql``}
    ${q ? sql`and (s.name ilike ${"%" + q + "%"} or s.slug ilike ${"%" + q + "%"} or u.phone = ${phone ?? q})` : sql``}`;

  const [rows, [{ total }]] = await Promise.all([
    sql<Row[]>`
      select s.*, u.phone, u.name as owner,
        (select count(*)::int from products p where p.store_id = s.id) as products,
        (select count(*)::int from orders o where o.store_id = s.id) as orders,
        (select max(created_at) from orders o where o.store_id = s.id) as last_order
      from stores s left join users u on u.store_id = s.id
      ${where}
      order by s.created_at desc limit ${PER} offset ${(page - 1) * PER}`,
    sql<{ total: number }[]>`select count(*)::int as total from stores s left join users u on u.store_id = s.id ${where}`,
  ]);

  const qs = (over: Record<string, string | number>) => {
    const u = new URLSearchParams({ ...(f && { f }), ...(q && { q }), ...Object.fromEntries(Object.entries(over).map(([k, v]) => [k, String(v)])) });
    for (const [k, v] of [...u]) if (!v) u.delete(k);
    const s = u.toString();
    return s ? `?${s}` : "";
  };

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">المتاجر</h1>
          <p className="text-muted mt-1">{num(total)} متجر</p>
        </div>
        <form className="flex gap-2 w-full sm:w-auto" role="search">
          {f && <input type="hidden" name="f" value={f} />}
          <input name="q" defaultValue={q} placeholder="اسم، رابط أو رقم موبايل" className="input sm:w-72" aria-label="بحث بالمتاجر" />
          <button className="btn btn-sm btn-primary shrink-0">ابحث</button>
        </form>
      </div>

      {sp.deleted && <p role="status" className="mt-4 panel p-4 text-sm">انحذف المتجر.</p>}

      <nav aria-label="فلترة المتاجر" className="mt-5 flex gap-2 overflow-x-auto pb-1">
        {FILTERS.map((x) => (
          <Link
            key={x.key}
            href={`/admin/stores${qs({ f: x.key, p: "" })}`}
            aria-current={f === x.key ? "page" : undefined}
            className={`shrink-0 rounded-full px-4 h-10 grid place-items-center text-sm font-medium ${f === x.key ? "bg-ink text-paper" : "bg-surface ring-1 ring-line"}`}
          >
            {x.label}
          </Link>
        ))}
      </nav>

      <div className="mt-5">
        {rows.length === 0 ? (
          <Empty>{q ? `ماكو متجر يطابق «${q}».` : "ماكو متاجر بهالفلتر."}</Empty>
        ) : (
          <div className="panel overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-muted text-start">
                <tr className="border-b border-line">
                  <th className="text-start font-medium p-4">المتجر</th>
                  <th className="text-start font-medium p-4">صاحبه</th>
                  <th className="text-start font-medium p-4">الحالة</th>
                  <th className="text-end font-medium p-4">منتجات</th>
                  <th className="text-end font-medium p-4">طلبات</th>
                  <th className="text-start font-medium p-4">آخر طلب</th>
                  <th className="text-start font-medium p-4">انضم</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((s) => (
                  <tr key={s.id} className="hover:bg-paper/60">
                    <td className="p-4">
                      <Link href={`/admin/stores/${s.id}`} className="font-semibold hover:underline underline-offset-4">{s.name}</Link>
                      <div className="text-xs text-muted" dir="ltr" style={{ textAlign: "right" }}>/s/{s.slug}</div>
                    </td>
                    <td className="p-4 whitespace-nowrap">
                      {s.owner}
                      <div className="text-xs text-muted" dir="ltr" style={{ textAlign: "right" }}>{s.phone ? displayPhone(s.phone) : "—"}</div>
                    </td>
                    <td className="p-4"><StoreBadge store={s} /></td>
                    <td className="p-4 text-end tabular-nums">{num(s.products)}</td>
                    <td className="p-4 text-end tabular-nums">{num(s.orders)}</td>
                    <td className="p-4 whitespace-nowrap text-muted">{s.last_order ? fmtDate.format(new Date(s.last_order)) : "—"}</td>
                    <td className="p-4 whitespace-nowrap text-muted">{fmtDate.format(new Date(s.created_at))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {total > PER && (
        <nav aria-label="الصفحات" className="mt-5 flex items-center justify-between text-sm">
          {page > 1 ? <Link className="btn btn-sm btn-ghost" href={`/admin/stores${qs({ p: page - 1 })}`}>السابقة</Link> : <span />}
          <span className="text-muted">صفحة {page} من {Math.ceil(total / PER)}</span>
          {page * PER < total ? <Link className="btn btn-sm btn-ghost" href={`/admin/stores${qs({ p: page + 1 })}`}>التالية</Link> : <span />}
        </nav>
      )}
    </div>
  );
}

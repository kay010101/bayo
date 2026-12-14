import type { Metadata } from "next";
import Link from "next/link";
import { dateFmt, f, money, num } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { sql, type Order } from "@/lib/db";
import { displayPhone, normalizeIraqiPhone, ORDER_STATUS } from "@/lib/iraq";
import { Empty, plural } from "../../ui";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.admin.nav.orders };
}

const FILTERS = ["", ...Object.keys(ORDER_STATUS)];
const PER = 50;

export default async function AllOrders({ searchParams }: { searchParams: Promise<{ s?: string; q?: string; p?: string }> }) {
  const [sp, { m, locale }] = await Promise.all([searchParams, getI18n()]);
  const t = m.admin.orders;
  const fmtDateTime = dateFmt(locale, { dateStyle: "medium", timeStyle: "short" });
  const s = FILTERS.includes(sp.s ?? "") ? sp.s! : "";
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
          <h1 className="text-3xl font-bold">{t.title}</h1>
          <p className="text-muted mt-1">{f(t.sub, { count: plural(total, m.admin.count.orders, locale) })}</p>
        </div>
        <form className="flex gap-2 w-full sm:w-auto" role="search">
          {s && <input type="hidden" name="s" value={s} />}
          {/* Named by aria-label; the visible "Search" button beside it says what the box is for. */}
          <input name="q" type="search" defaultValue={q} placeholder={t.searchPlaceholder} className="input min-w-0 sm:w-72" aria-label={t.searchLabel} />
          <button className="btn btn-primary min-h-12 shrink-0">{m.admin.search}</button>
        </form>
      </div>
      <nav aria-label={t.filtersLabel} className="mt-5 flex gap-2 overflow-x-auto py-1.5 -mx-4 px-4 md:-mx-1.5 md:px-1.5">
        {FILTERS.map((key) => (
          <Link key={key} href={link({ s: key })} aria-current={s === key ? "page" : undefined}
            className={`shrink-0 rounded-full px-4 min-h-11 grid place-items-center text-sm font-medium ${s === key ? "bg-ink text-paper" : "bg-surface ring-1 ring-line hover:ring-ink"}`}>
            {key ? m.common.orderStatus[key] ?? key : m.admin.all}
          </Link>
        ))}
      </nav>
      <div className="mt-5">
        {rows.length === 0 ? (
          <Empty>{t.empty}</Empty>
        ) : (
          <>
            {/* Phones: one card per order, every value labelled. */}
            <ul className="md:hidden grid gap-3">
              {rows.map((o) => (
                <li key={o.id} className="panel p-4 text-sm">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className="font-semibold" dir="ltr">{o.ref}</span>
                    <span className="font-semibold whitespace-nowrap">{money(o.total, locale)}</span>
                  </div>
                  <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2">
                    <div className="col-span-2">
                      <dt className="text-xs text-muted">{t.cols.store}</dt>
                      <dd>
                        <Link href={`/admin/stores/${o.store_id}`} className="inline-flex items-center min-h-11 underline underline-offset-4">{o.store_name}</Link>
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-xs text-muted">{t.cols.customer}</dt>
                      <dd>{o.customer_name} <span className="text-muted">· {m.common.governorates[o.governorate] ?? o.governorate} · <span dir="ltr">{displayPhone(o.phone)}</span></span></dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">{t.cols.status}</dt>
                      <dd>{m.common.orderStatus[o.status] ?? o.status} <span className="text-muted">· {m.common.paymentStatus[o.payment_status] ?? o.payment_status}</span></dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">{t.cols.time}</dt>
                      <dd>{fmtDateTime.format(new Date(o.created_at))}</dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>

            <div className="hidden md:block panel overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">{`${t.title} · ${plural(total, m.admin.count.orders, locale)}`}</caption>
                <thead className="text-muted">
                  <tr className="border-b border-line">
                    <th scope="col" className="text-start font-medium p-4">{t.cols.order}</th>
                    <th scope="col" className="text-start font-medium p-4">{t.cols.store}</th>
                    <th scope="col" className="text-start font-medium p-4">{t.cols.customer}</th>
                    <th scope="col" className="text-end font-medium p-4">{t.cols.total}</th>
                    <th scope="col" className="text-start font-medium p-4">{t.cols.status}</th>
                    <th scope="col" className="text-start font-medium p-4">{t.cols.time}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map((o) => (
                    <tr key={o.id}>
                      <th scope="row" className="p-4 text-start font-medium"><span dir="ltr">{o.ref}</span></th>
                      <td className="p-4"><Link href={`/admin/stores/${o.store_id}`} className="hover:underline underline-offset-4">{o.store_name}</Link></td>
                      <td className="p-4 whitespace-nowrap">{o.customer_name}<div className="text-xs text-muted">{m.common.governorates[o.governorate] ?? o.governorate} · <span dir="ltr">{displayPhone(o.phone)}</span></div></td>
                      <td className="p-4 text-end whitespace-nowrap">{money(o.total, locale)}<div className="text-xs text-muted">{m.common.paymentStatus[o.payment_status] ?? o.payment_status}</div></td>
                      <td className="p-4 whitespace-nowrap">{m.common.orderStatus[o.status] ?? o.status}</td>
                      <td className="p-4 whitespace-nowrap text-muted">{fmtDateTime.format(new Date(o.created_at))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
      {total > PER && (
        <nav aria-label={m.admin.pager.label} className="mt-5 flex items-center justify-between text-sm">
          {page > 1 ? <Link className="btn btn-sm btn-ghost min-h-11" href={link({ p: page - 1 })}>{m.admin.pager.prev}</Link> : <span />}
          <span className="text-muted">{f(m.admin.pager.page, { page: num(page, locale), pages: num(Math.ceil(total / PER), locale) })}</span>
          {page * PER < total ? <Link className="btn btn-sm btn-ghost min-h-11" href={link({ p: page + 1 })}>{m.admin.pager.next}</Link> : <span />}
        </nav>
      )}
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { dateFmt, f, money } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { sql, type Order } from "@/lib/db";
import { displayPhone, normalizeIraqiPhone, ORDER_STATUS } from "@/lib/iraq";
import { rowLink, tableCls, tableWrap, tdCls, thCls, trCls } from "../../tones";
import { Empty, FilterTabs, OrderBadge, PageHeader, Pager, plural, SearchForm } from "../../ui";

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
      <PageHeader title={t.title} sub={<span className="tabular-nums">{f(t.sub, { count: plural(total, m.admin.count.orders, locale) })}</span>}>
        <SearchForm q={q} placeholder={t.searchPlaceholder} label={t.searchLabel} button={m.admin.search} hidden={{ s }} />
      </PageHeader>
      <div className="mt-6">
        <FilterTabs
          label={t.filtersLabel}
          items={FILTERS.map((key) => ({ key, href: link({ s: key }), label: key ? m.common.orderStatus[key] ?? key : m.admin.all, current: s === key }))}
        />
      </div>
      <div className="mt-4">
        {rows.length === 0 ? (
          <Empty
            icon="search"
            action={(q || s) && <Link href="/admin/orders" className="btn btn-sm btn-quiet min-h-11">{m.admin.all}</Link>}
          >
            {t.empty}
          </Empty>
        ) : (
          <>
            {/* Phones: one card per order, every value labelled. */}
            <ul className="md:hidden grid gap-3">
              {rows.map((o) => (
                <li key={o.id} className="panel p-4 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-semibold tabular-nums" dir="ltr">{o.ref}</span>
                    <span className="text-base font-bold whitespace-nowrap tabular-nums">{money(o.total, locale)}</span>
                  </div>
                  <dl className="mt-3 pt-3 border-t border-line grid grid-cols-2 gap-x-4 gap-y-3">
                    <div className="col-span-2">
                      <dt className="text-xs text-muted">{t.cols.customer}</dt>
                      <dd>{o.customer_name} <span className="text-muted">· {m.common.governorates[o.governorate] ?? o.governorate} · <span dir="ltr" className="tabular-nums">{displayPhone(o.phone)}</span></span></dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-xs text-muted">{t.cols.store}</dt>
                      <dd>
                        <Link href={`/admin/stores/${o.store_id}`} className={`inline-flex items-center min-h-11 -my-2.5 font-medium ${rowLink}`}>{o.store_name}</Link>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">{t.cols.status}</dt>
                      <dd className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1"><OrderBadge status={o.status} /> <span className="text-muted">{m.common.paymentStatus[o.payment_status] ?? o.payment_status}</span></dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">{t.cols.time}</dt>
                      <dd className="tabular-nums">{fmtDateTime.format(new Date(o.created_at))}</dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>

            <div className={tableWrap}>
              <table className={tableCls}>
                <caption className="sr-only">{`${t.title} · ${plural(total, m.admin.count.orders, locale)}`}</caption>
                <thead>
                  <tr>
                    <th scope="col" className={`${thCls} text-start`}>{t.cols.order}</th>
                    <th scope="col" className={`${thCls} text-start`}>{t.cols.store}</th>
                    <th scope="col" className={`${thCls} text-start`}>{t.cols.customer}</th>
                    <th scope="col" className={`${thCls} text-end`}>{t.cols.total}</th>
                    <th scope="col" className={`${thCls} text-start`}>{t.cols.status}</th>
                    <th scope="col" className={`${thCls} text-start`}>{t.cols.time}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((o) => (
                    <tr key={o.id} className={trCls}>
                      <th scope="row" className={`${tdCls} text-start font-semibold tabular-nums`}><bdi dir="ltr">{o.ref}</bdi></th>
                      <td className={tdCls}><Link href={`/admin/stores/${o.store_id}`} className={`${rowLink} font-medium`}>{o.store_name}</Link></td>
                      <td className={`${tdCls} whitespace-nowrap`}>{o.customer_name}<div className="text-xs text-muted">{m.common.governorates[o.governorate] ?? o.governorate} · <span dir="ltr" className="tabular-nums">{displayPhone(o.phone)}</span></div></td>
                      <td className={`${tdCls} text-end whitespace-nowrap font-medium tabular-nums`}>{money(o.total, locale)}<div className="text-xs font-normal text-muted">{m.common.paymentStatus[o.payment_status] ?? o.payment_status}</div></td>
                      <td className={`${tdCls} whitespace-nowrap`}><OrderBadge status={o.status} /></td>
                      <td className={`${tdCls} whitespace-nowrap text-muted tabular-nums`}>{fmtDateTime.format(new Date(o.created_at))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
      <Pager page={page} pages={Math.ceil(total / PER)} href={(p) => link({ p })} />
    </div>
  );
}

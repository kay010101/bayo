import type { Metadata } from "next";
import Link from "next/link";
import { dateFmt, f, num } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { sql, type Store } from "@/lib/db";
import { displayPhone, normalizeIraqiPhone } from "@/lib/iraq";
import { rowLink, tableCls, tableWrap, tdCls, thCls, trCls } from "../../tones";
import { Empty, FilterTabs, Notice, PageHeader, Pager, plural, SearchForm, StoreBadge } from "../../ui";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.admin.nav.stores };
}

const FILTERS = ["", "trial", "paid", "ending", "expired", "suspended", "noproducts"] as const;

type Row = Store & { phone: string | null; owner: string | null; products: number; orders: number; last_order: Date | null };
const PER = 50;

export default async function Stores({ searchParams }: { searchParams: Promise<{ f?: string; q?: string; p?: string; deleted?: string }> }) {
  const [sp, { m, locale }] = await Promise.all([searchParams, getI18n()]);
  const t = m.admin.stores;
  const fmtDate = dateFmt(locale);
  const filter = (FILTERS as readonly string[]).includes(sp.f ?? "") ? sp.f! : "";
  const q = (sp.q ?? "").trim().slice(0, 60);
  const page = Math.max(1, Number(sp.p) || 1);
  const phone = normalizeIraqiPhone(q);

  // "noproducts" is the same rule as the home page's "no products" group (attentionStores in _home/queries.ts): keep them in step.
  const where = sql`
    where true
    ${filter === "trial" ? sql`and s.status = 'active' and s.plan = 'trial' and s.trial_ends_at > now()` : sql``}
    ${filter === "paid" ? sql`and s.status = 'active' and s.plan <> 'trial' and (s.plan_ends_at is null or s.plan_ends_at > now())` : sql``}
    ${filter === "ending" ? sql`and s.status = 'active' and ((s.plan = 'trial' and s.trial_ends_at between now() and now() + interval '3 days') or (s.plan <> 'trial' and s.plan_ends_at between now() and now() + interval '3 days'))` : sql``}
    ${filter === "expired" ? sql`and s.status = 'active' and ((s.plan = 'trial' and s.trial_ends_at <= now()) or (s.plan <> 'trial' and s.plan_ends_at <= now()))` : sql``}
    ${filter === "suspended" ? sql`and s.status = 'suspended'` : sql``}
    ${filter === "noproducts" ? sql`and s.status = 'active' and s.created_at < now() - interval '3 days' and not exists (select 1 from products p where p.store_id = s.id and not p.is_draft)` : sql``}
    ${q ? sql`and (s.name ilike ${"%" + q + "%"} or s.slug ilike ${"%" + q + "%"} or u.phone = ${phone ?? q})` : sql``}`;

  const [rows, [{ total }]] = await Promise.all([
    sql<Row[]>`
      select s.*, u.phone, u.name as owner,
        (select count(*)::int from products p where p.store_id = s.id) as products,
        (select count(*)::int from orders o where o.store_id = s.id) as orders,
        (select max(created_at) from orders o where o.store_id = s.id) as last_order
      from stores s left join users u on u.store_id = s.id and u.role = 'owner'
      ${where}
      order by s.created_at desc limit ${PER} offset ${(page - 1) * PER}`,
    sql<{ total: number }[]>`select count(*)::int as total from stores s left join users u on u.store_id = s.id and u.role = 'owner' ${where}`,
  ]);

  const qs = (over: Record<string, string | number>) => {
    const u = new URLSearchParams({ ...(filter && { f: filter }), ...(q && { q }), ...Object.fromEntries(Object.entries(over).map(([k, v]) => [k, String(v)])) });
    for (const [k, v] of [...u]) if (!v) u.delete(k);
    const s = u.toString();
    return s ? `?${s}` : "";
  };

  const pages = Math.ceil(total / PER);

  return (
    <div>
      <PageHeader title={t.title} sub={<span className="tabular-nums">{plural(total, m.admin.count.stores, locale)}</span>}>
        <SearchForm q={q} placeholder={t.searchPlaceholder} label={t.searchLabel} button={m.admin.search} hidden={{ f: filter }} />
      </PageHeader>

      {sp.deleted && <div className="mt-5"><Notice>{t.deleted}</Notice></div>}

      <div className="mt-6">
        <FilterTabs
          label={t.filtersLabel}
          items={FILTERS.map((key) => ({ key, href: `/admin/stores${qs({ f: key, p: "" })}`, label: key ? t.filters[key] : m.admin.all, current: filter === key }))}
        />
      </div>

      <div className="mt-4">
        {rows.length === 0 ? (
          <Empty
            icon="search"
            action={(q || filter) && <Link href="/admin/stores" className="btn btn-sm btn-quiet min-h-11">{m.admin.all}</Link>}
          >
            {q ? f(t.noMatch, { q }) : t.emptyFilter}
          </Empty>
        ) : (
          <>
            {/* Phones: one card per store, every value labelled. */}
            <ul className="md:hidden grid gap-3">
              {rows.map((s) => (
                <li key={s.id} className="panel p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link href={`/admin/stores/${s.id}`} className={`inline-flex items-center min-h-11 max-w-full ${rowLink}`}>
                        <span className="truncate">{s.name}</span>
                      </Link>
                      <p className="-mt-1.5 text-xs text-muted truncate"><bdi dir="ltr">/s/{s.slug}</bdi></p>
                    </div>
                    <span className="mt-2.5 shrink-0"><StoreBadge store={s} /></span>
                  </div>
                  <dl className="mt-3 pt-3 border-t border-line grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                    <div className="col-span-2">
                      <dt className="text-xs text-muted">{t.cols.owner}</dt>
                      <dd>{s.owner ?? "—"}{s.phone && <span className="text-muted"> · <bdi dir="ltr" className="tabular-nums">{displayPhone(s.phone)}</bdi></span>}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">{t.cols.products}</dt>
                      <dd className="tabular-nums">{num(s.products, locale)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">{t.cols.orders}</dt>
                      <dd className="tabular-nums">{num(s.orders, locale)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">{t.cols.lastOrder}</dt>
                      <dd className="tabular-nums">{s.last_order ? fmtDate.format(new Date(s.last_order)) : "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">{t.cols.joined}</dt>
                      <dd className="tabular-nums">{fmtDate.format(new Date(s.created_at))}</dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>

            <div className={tableWrap}>
              <table className={tableCls}>
                <caption className="sr-only">{`${t.title} · ${plural(total, m.admin.count.stores, locale)}`}</caption>
                <thead>
                  <tr>
                    <th scope="col" className={`${thCls} text-start`}>{t.cols.store}</th>
                    <th scope="col" className={`${thCls} text-start`}>{t.cols.owner}</th>
                    <th scope="col" className={`${thCls} text-start`}>{t.cols.status}</th>
                    <th scope="col" className={`${thCls} text-end`}>{t.cols.products}</th>
                    <th scope="col" className={`${thCls} text-end`}>{t.cols.orders}</th>
                    <th scope="col" className={`${thCls} text-start`}>{t.cols.lastOrder}</th>
                    <th scope="col" className={`${thCls} text-start`}>{t.cols.joined}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((s) => (
                    <tr key={s.id} className={trCls}>
                      <th scope="row" className={`${tdCls} text-start font-normal`}>
                        <Link href={`/admin/stores/${s.id}`} className={rowLink}>{s.name}</Link>
                        <div className="text-xs text-muted"><bdi dir="ltr">/s/{s.slug}</bdi></div>
                      </th>
                      <td className={`${tdCls} whitespace-nowrap`}>
                        {s.owner ?? "—"}
                        <div className="text-xs text-muted tabular-nums">{s.phone ? <bdi dir="ltr">{displayPhone(s.phone)}</bdi> : "—"}</div>
                      </td>
                      <td className={tdCls}><StoreBadge store={s} /></td>
                      <td className={`${tdCls} text-end tabular-nums`}>{num(s.products, locale)}</td>
                      <td className={`${tdCls} text-end tabular-nums`}>{num(s.orders, locale)}</td>
                      <td className={`${tdCls} whitespace-nowrap text-muted tabular-nums`}>{s.last_order ? fmtDate.format(new Date(s.last_order)) : "—"}</td>
                      <td className={`${tdCls} whitespace-nowrap text-muted tabular-nums`}>{fmtDate.format(new Date(s.created_at))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <Pager page={page} pages={pages} href={(p) => `/admin/stores${qs({ p })}`} />
    </div>
  );
}

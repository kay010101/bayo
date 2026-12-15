import type { Metadata } from "next";
import Link from "next/link";
import { dateFmt, f, num } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { sql, type Store } from "@/lib/db";
import { displayPhone, normalizeIraqiPhone } from "@/lib/iraq";
import { Empty, plural, StoreBadge } from "../../ui";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.admin.nav.stores };
}

const FILTERS = ["", "trial", "paid", "ending", "expired", "suspended"] as const;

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

  const where = sql`
    where true
    ${filter === "trial" ? sql`and s.status = 'active' and s.plan = 'trial' and s.trial_ends_at > now()` : sql``}
    ${filter === "paid" ? sql`and s.status = 'active' and s.plan <> 'trial' and (s.plan_ends_at is null or s.plan_ends_at > now())` : sql``}
    ${filter === "ending" ? sql`and s.status = 'active' and ((s.plan = 'trial' and s.trial_ends_at between now() and now() + interval '3 days') or (s.plan <> 'trial' and s.plan_ends_at between now() and now() + interval '3 days'))` : sql``}
    ${filter === "expired" ? sql`and s.status = 'active' and ((s.plan = 'trial' and s.trial_ends_at <= now()) or (s.plan <> 'trial' and s.plan_ends_at <= now()))` : sql``}
    ${filter === "suspended" ? sql`and s.status = 'suspended'` : sql``}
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

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">{t.title}</h1>
          <p className="text-muted mt-1">{plural(total, m.admin.count.stores, locale)}</p>
        </div>
        <form className="flex gap-2 w-full sm:w-auto" role="search">
          {filter && <input type="hidden" name="f" value={filter} />}
          {/* Named by aria-label; the visible "Search" button beside it says what the box is for. */}
          <input name="q" type="search" defaultValue={q} placeholder={t.searchPlaceholder} className="input min-w-0 sm:w-72" aria-label={t.searchLabel} />
          <button className="btn btn-primary min-h-12 shrink-0">{m.admin.search}</button>
        </form>
      </div>

      {sp.deleted && <p role="status" className="mt-4 panel p-4 text-sm">{t.deleted}</p>}

      <nav aria-label={t.filtersLabel} className="mt-5 flex gap-2 overflow-x-auto py-1.5 -mx-4 px-4 md:-mx-1.5 md:px-1.5">
        {FILTERS.map((key) => (
          <Link
            key={key}
            href={`/admin/stores${qs({ f: key, p: "" })}`}
            aria-current={filter === key ? "page" : undefined}
            className={`shrink-0 rounded-full px-4 min-h-11 grid place-items-center text-sm font-medium ${filter === key ? "bg-ink text-paper" : "bg-surface ring-1 ring-line hover:ring-ink"}`}
          >
            {key ? t.filters[key] : m.admin.all}
          </Link>
        ))}
      </nav>

      <div className="mt-5">
        {rows.length === 0 ? (
          <Empty>{q ? f(t.noMatch, { q }) : t.emptyFilter}</Empty>
        ) : (
          <>
            {/* Phones: one card per store, every value labelled. */}
            <ul className="md:hidden grid gap-3">
              {rows.map((s) => (
                <li key={s.id} className="panel p-4">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Link href={`/admin/stores/${s.id}`} className="inline-flex items-center min-h-11 font-semibold underline underline-offset-4">
                      {s.name}
                    </Link>
                    <StoreBadge store={s} />
                  </div>
                  <p className="text-xs text-muted"><span dir="ltr">/s/{s.slug}</span></p>
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                    <div className="col-span-2">
                      <dt className="text-xs text-muted">{t.cols.owner}</dt>
                      <dd>{s.owner ?? "—"} {s.phone && <span className="text-muted" dir="ltr">· {displayPhone(s.phone)}</span>}</dd>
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
                      <dd>{s.last_order ? fmtDate.format(new Date(s.last_order)) : "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">{t.cols.joined}</dt>
                      <dd>{fmtDate.format(new Date(s.created_at))}</dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>

            <div className="hidden md:block panel overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">{`${t.title} · ${plural(total, m.admin.count.stores, locale)}`}</caption>
                <thead className="text-muted">
                  <tr className="border-b border-line">
                    <th scope="col" className="text-start font-medium p-4">{t.cols.store}</th>
                    <th scope="col" className="text-start font-medium p-4">{t.cols.owner}</th>
                    <th scope="col" className="text-start font-medium p-4">{t.cols.status}</th>
                    <th scope="col" className="text-end font-medium p-4">{t.cols.products}</th>
                    <th scope="col" className="text-end font-medium p-4">{t.cols.orders}</th>
                    <th scope="col" className="text-start font-medium p-4">{t.cols.lastOrder}</th>
                    <th scope="col" className="text-start font-medium p-4">{t.cols.joined}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map((s) => (
                    <tr key={s.id} className="hover:bg-paper/60">
                      <th scope="row" className="p-4 text-start font-normal">
                        <Link href={`/admin/stores/${s.id}`} className="font-semibold hover:underline underline-offset-4">{s.name}</Link>
                        <div className="text-xs text-muted"><span dir="ltr">/s/{s.slug}</span></div>
                      </th>
                      <td className="p-4 whitespace-nowrap">
                        {s.owner ?? "—"}
                        <div className="text-xs text-muted">{s.phone ? <span dir="ltr">{displayPhone(s.phone)}</span> : "—"}</div>
                      </td>
                      <td className="p-4"><StoreBadge store={s} /></td>
                      <td className="p-4 text-end tabular-nums">{num(s.products, locale)}</td>
                      <td className="p-4 text-end tabular-nums">{num(s.orders, locale)}</td>
                      <td className="p-4 whitespace-nowrap text-muted">{s.last_order ? fmtDate.format(new Date(s.last_order)) : "—"}</td>
                      <td className="p-4 whitespace-nowrap text-muted">{fmtDate.format(new Date(s.created_at))}</td>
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
          {page > 1 ? <Link className="btn btn-sm btn-ghost min-h-11" href={`/admin/stores${qs({ p: page - 1 })}`}>{m.admin.pager.prev}</Link> : <span />}
          <span className="text-muted">{f(m.admin.pager.page, { page: num(page, locale), pages: num(Math.ceil(total / PER), locale) })}</span>
          {page * PER < total ? <Link className="btn btn-sm btn-ghost min-h-11" href={`/admin/stores${qs({ p: page + 1 })}`}>{m.admin.pager.next}</Link> : <span />}
        </nav>
      )}
    </div>
  );
}

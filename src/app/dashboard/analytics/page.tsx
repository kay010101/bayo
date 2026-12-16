import type { Metadata } from "next";
import Link from "next/link";
import { INTL_LOCALE } from "@/i18n/config";
import { count as plural, dateFmt, f, money, num, type CountForms } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { requireStore } from "@/lib/auth";
import { sql } from "@/lib/db";
import { imgUrl } from "@/lib/img";
import { planFeatures } from "@/lib/plan";
import { READY_TAGS, SOURCES, splitSource, type Source } from "@/lib/traffic-source";
import { ProLock } from "../_ui/ProLock";
import { CARD, EmptyState, H2, Icon, Notice, PageHeader, pill, pillRow } from "../_ui/kit";
import { CopyLinks } from "./_ui/CopyLinks";
import { DayBars, type DayPoint } from "./_ui/DayBars";

const PERIODS = [7, 30, 90] as const;
type Period = (typeof PERIODS)[number];
type Scope = "open" | "delivered";
/** Same rule as the home page: a rate needs enough visits to mean something. */
const MIN_VISITS_FOR_RATE = 20;
/** Rows in the per-product profit table (totals always use every product). */
const PRODUCT_ROWS = 50;

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.dashboard.reports.title };
}

type DayRow = { day: string; orders: number; revenue: number; delivery: number; visits: number; rc: number; cost: number };
type ProductRow = {
  pid: string;
  name: string;
  image: string | null;
  exists: boolean;
  units: number;
  revenue: number;
  /** Revenue of the lines that carry a cost snapshot, and their cost. */
  rc: number;
  cost: number;
  lines: number;
  missing: number;
};

export default async function Reports({ searchParams }: { searchParams: Promise<{ r?: string; s?: string }> }) {
  const { store } = await requireStore();
  const { m, locale } = await getI18n();
  const t = m.dashboard.reports;
  const a = m.dashboard.analytics;
  const x = m.dashboard.homeExtra;
  const sp = await searchParams;
  const period: Period = sp.r === "7" ? 7 : sp.r === "90" ? 90 : 30;
  const scope: Scope = sp.s === "delivered" ? "delivered" : "open";
  const pro = planFeatures(store).profitReport;
  const sid = store.id;
  const count = (forms: CountForms, n: number) => plural(n, forms, locale);
  const href = (r: Period, s: Scope) => `/dashboard/analytics?r=${r}${s === "delivered" ? "&s=delivered" : ""}`;
  const periodKey = `d${period}` as const;

  // Baghdad calendar days: "last 30 days" = today and the 29 days before it.
  const today = sql`(now() at time zone 'Asia/Baghdad')::date`;
  const start = sql`(${today} - ${period - 1}::int)`;
  const since = sql`(${start}::timestamp at time zone 'Asia/Baghdad')`;
  const inScope = scope === "delivered" ? sql`o.status = 'delivered'` : sql`o.status <> 'cancelled'`;
  // One row per order line. Revenue is the line's share of what the products sold for after discounts
  // (total minus delivery, split by line value), so per-product sales add up to the period's product sales.
  // unit_cost comes from the order's own snapshot (orders.costs), never from today's product cost.
  const lines = sql`
    select (o.created_at at time zone 'Asia/Baghdad')::date as day,
           i->>'productId' as pid, i->>'name' as name,
           case when (i->>'qty') ~ '^[0-9]{1,4}$' then (i->>'qty')::int else 0 end as qty,
           case when (i->>'price') ~ '^[0-9]{1,10}$' then (i->>'price')::float8 else 0 end as price,
           case when o.subtotal > 0 then (o.total - o.delivery_fee)::float8 / o.subtotal else 1 end as k,
           case when jsonb_typeof(o.costs -> (i->>'productId')) = 'number' then (o.costs ->> (i->>'productId'))::float8 end as unit_cost
    from orders o cross join lateral jsonb_array_elements(case when jsonb_typeof(o.items) = 'array' then o.items else '[]'::jsonb end) i
    where o.store_id = ${sid} and o.created_at >= ${since} and ${inScope}`;

  const [days, products, [catalog], sourceVisits, sourceOrders, [waived]] = await Promise.all([
    sql<DayRow[]>`
      with d as (
        select generate_series(${start}, ${today}, interval '1 day')::date as day
      ), od as (
        select (o.created_at at time zone 'Asia/Baghdad')::date as day, count(*)::int as orders,
               sum(o.total - o.delivery_fee)::float8 as revenue, sum(o.delivery_fee)::float8 as delivery
        from orders o
        where o.store_id = ${sid} and o.created_at >= ${since} and ${inScope}
        group by 1
      ), lc as (
        ${
          pro
            ? sql`select day, coalesce(sum(price * qty * k) filter (where unit_cost is not null), 0)::float8 as rc,
                         coalesce(sum(unit_cost * qty) filter (where unit_cost is not null), 0)::float8 as cost
                  from (${lines}) l group by day`
            : sql`select null::date as day, 0::float8 as rc, 0::float8 as cost where false`
        }
      ), v as (
        select day, sum(views)::int as visits from store_stats
        where store_id = ${sid} and product_id is null and day >= ${start}
        group by 1
      )
      select to_char(d.day, 'YYYY-MM-DD') as day, coalesce(od.orders, 0)::int as orders,
             coalesce(od.revenue, 0)::float8 as revenue, coalesce(od.delivery, 0)::float8 as delivery,
             coalesce(v.visits, 0)::int as visits, coalesce(lc.rc, 0)::float8 as rc, coalesce(lc.cost, 0)::float8 as cost
      from d left join od using (day) left join v using (day) left join lc using (day)
      order by d.day`,
    pro
      ? sql<ProductRow[]>`
          with l as (${lines})
          select l.pid, coalesce(p.name, max(l.name)) as name, p.images[1]::text as image, p.id is not null as exists,
                 sum(l.qty)::int as units, sum(l.price * l.qty * l.k)::float8 as revenue,
                 coalesce(sum(l.price * l.qty * l.k) filter (where l.unit_cost is not null), 0)::float8 as rc,
                 coalesce(sum(l.unit_cost * l.qty) filter (where l.unit_cost is not null), 0)::float8 as cost,
                 count(*)::int as lines, count(*) filter (where l.unit_cost is null)::int as missing
          from l left join products p on p.store_id = ${sid} and p.id::text = l.pid
          group by l.pid, p.id
          order by revenue desc`
      : Promise.resolve([] as ProductRow[]),
    sql<{ no_cost: number; first_missing: string | null }[]>`
      select count(*) filter (where cost_price is null)::int as no_cost,
             (select id::text from products where store_id = ${sid} and not is_draft and cost_price is null
              order by sort, created_at limit 1) as first_missing
      from products where store_id = ${sid} and not is_draft`,
    pro
      ? sql<{ source: string; visits: number }[]>`
          select source, sum(visits)::int as visits from store_sources
          where store_id = ${sid} and day >= ${start} group by 1`
      : Promise.resolve([] as { source: string; visits: number }[]),
    pro
      ? sql<{ source: string | null; orders: number; revenue: number }[]>`
          select o.source, count(*)::int as orders, sum(o.total - o.delivery_fee)::float8 as revenue
          from orders o where o.store_id = ${sid} and o.created_at >= ${since} and ${inScope} group by 1`
      : Promise.resolve([] as { source: string | null; orders: number; revenue: number }[]),
    // Delivery the merchant paid for: the fee each order's free-delivery offer waived (orders.offers keeps the amount).
    pro
      ? sql<{ amount: number }[]>`
          select coalesce(sum((x->>'amount')::bigint), 0)::float8 as amount
          from orders o cross join lateral jsonb_array_elements(case when jsonb_typeof(o.offers) = 'array' then o.offers else '[]'::jsonb end) x
          where o.store_id = ${sid} and o.created_at >= ${since} and ${inScope}
            and x->>'kind' = 'free_delivery_over' and (x->>'amount') ~ '^[0-9]{1,10}$'`
      : Promise.resolve([{ amount: 0 }]),
  ]);

  // ---------------------------------------------------------------- basic figures (same rules as the home page)
  const visits = days.reduce((s, d) => s + d.visits, 0);
  const orders = days.reduce((s, d) => s + d.orders, 0);
  const revenue = days.reduce((s, d) => s + d.revenue, 0);
  const delivery = days.reduce((s, d) => s + d.delivery, 0);
  const rateOk = (v: number, o: number) => v >= MIN_VISITS_FOR_RATE && v >= o;
  const pct = new Intl.NumberFormat(INTL_LOCALE[locale], { style: "percent", maximumFractionDigits: 1 });
  const tiles = [
    { key: "visits", label: a.tiles.visits, value: num(visits, locale), cls: "col-span-2" },
    { key: "orders", label: a.tiles.orders, value: num(orders, locale), cls: "col-span-2" },
    {
      key: "conversion",
      label: a.tiles.conversion,
      value: rateOk(visits, orders) ? pct.format(orders / visits) : "—",
      hint: rateOk(visits, orders)
        ? f(x.conversionHint, { orders: count(x.orders, orders), visits: count(x.visits, visits) })
        : x.conversionLow,
      cls: "col-span-2",
    },
    {
      key: "revenue",
      label: x.salesProducts,
      value: money(revenue, locale),
      hint: delivery > 0 ? f(x.revenueHint, { amount: money(delivery, locale) }) : undefined,
      cls: "col-span-3",
      money: true,
    },
    { key: "aov", label: a.tiles.aov, value: orders > 0 ? money(revenue / orders, locale) : "—", cls: "col-span-3", money: true },
  ];
  const empty = visits === 0 && orders === 0;

  // ---------------------------------------------------------------- profit
  const rc = products.reduce((s, p) => s + p.rc, 0);
  const cogs = products.reduce((s, p) => s + p.cost, 0);
  const profit = rc - cogs;
  const uncosted = Math.max(0, revenue - rc);
  const anyCost = products.some((p) => p.missing < p.lines);
  const costed = products.filter((p) => p.rc > 0);
  const best = costed.length ? costed.reduce((b, p) => (p.rc - p.cost > b.rc - b.cost ? p : b)) : null;
  const worst =
    costed.length > 1
      ? costed.reduce((w, p) => ((p.rc - p.cost) / p.rc < (w.rc - w.cost) / w.rc ? p : w))
      : null;
  const margin = (p: number, base: number) => (base > 0 ? pct.format(p / base) : "—");

  const axisFmt = dateFmt(locale, { day: "numeric", month: "numeric" });
  const fullFmt = dateFmt(locale, { weekday: "long", day: "numeric", month: "long" });
  const asDate = (day: string) => new Date(`${day}T12:00:00+03:00`);
  const n = days.length;
  const every = n <= 7 ? 1 : n <= 31 ? 7 : 14;
  const profitDays: DayPoint[] = days.map((d, i) => ({
    key: d.day,
    axis: (n - 1 - i) % every === 0 ? axisFmt.format(asDate(d.day)).replace(/[‎‏؜]/g, "") : "",
    date: fullFmt.format(asDate(d.day)),
    value: Math.round(d.rc - d.cost),
  }));

  // ---------------------------------------------------------------- sources
  const byVisits = new Map<Source, number>();
  const tagVisits = new Map<string, number>();
  for (const r of sourceVisits) {
    const { source, tag } = splitSource(r.source);
    if (!source) continue;
    byVisits.set(source, (byVisits.get(source) ?? 0) + r.visits);
    if (tag) tagVisits.set(tag, (tagVisits.get(tag) ?? 0) + r.visits);
  }
  const byOrders = new Map<Source | "unknown", { orders: number; revenue: number }>();
  const tagOrders = new Map<string, number>();
  for (const r of sourceOrders) {
    const { source, tag } = splitSource(r.source);
    const k = source ?? "unknown";
    const cur = byOrders.get(k) ?? { orders: 0, revenue: 0 };
    byOrders.set(k, { orders: cur.orders + r.orders, revenue: cur.revenue + r.revenue });
    if (tag) tagOrders.set(tag, (tagOrders.get(tag) ?? 0) + r.orders);
  }
  const tracked = [...byVisits.values()].reduce((s, v) => s + v, 0);
  const untracked = Math.max(0, visits - tracked);
  const sourceRows = SOURCES.map((s) => ({
    key: s,
    visits: byVisits.get(s) ?? 0,
    orders: byOrders.get(s)?.orders ?? 0,
    revenue: byOrders.get(s)?.revenue ?? 0,
  }))
    .filter((r) => r.visits > 0 || r.orders > 0)
    .sort((p, q) => q.visits - p.visits || q.orders - p.orders);
  const unknownOrders = byOrders.get("unknown");
  const visitMax = Math.max(1, ...sourceRows.map((r) => r.visits));
  const tagNames = t.sources.tags as Record<string, string>;
  const tagRows = [...new Set([...tagVisits.keys(), ...tagOrders.keys()])]
    .map((tag) => ({
      tag,
      name: (READY_TAGS as readonly string[]).includes(tag) ? tagNames[tag] : f(t.sources.tags.custom, { tag }),
      visits: tagVisits.get(tag) ?? 0,
      orders: tagOrders.get(tag) ?? 0,
    }))
    .sort((p, q) => q.orders - p.orders || q.visits - p.visits)
    .slice(0, 20);
  const link = `${process.env.APP_URL ?? ""}/s/${store.slug}`;

  const hint = (text: string) => <p className="mt-2 text-sm text-muted leading-relaxed">{text}</p>;
  const th = "pb-2 ps-3 text-end font-normal whitespace-nowrap";
  const td = "py-2.5 ps-3 text-end tabular-nums whitespace-nowrap";

  return (
    <div className="grid gap-6 md:gap-8">
      <PageHeader title={t.title} sub={t.sub} />

      {/* One filter row scopes every figure on the page. */}
      <div className="grid gap-2 md:flex md:flex-wrap md:items-center md:justify-between md:gap-3">
        <nav aria-label={t.periodLabel} className={pillRow}>
          {PERIODS.map((p) => (
            <Link key={p} href={href(p, scope)} scroll={false} replace aria-current={period === p ? "page" : undefined} className={pill(period === p)}>
              {t.periods[`d${p}`]}
            </Link>
          ))}
        </nav>
        <nav aria-label={t.scopeLabel} className={pillRow}>
          {(["open", "delivered"] as const).map((s) => (
            <Link key={s} href={href(period, s)} scroll={false} replace aria-current={scope === s ? "page" : undefined} className={pill(scope === s)}>
              {t.scope[s]}
            </Link>
          ))}
        </nav>
      </div>

      {/* ---- Basic figures: every plan. */}
      <section aria-labelledby="basic" className="grid gap-4">
        <h2 id="basic" className={H2}>
          {a.title}
        </h2>
        {empty ? (
          <EmptyState icon="link" title={a.empty.title}>
            {a.empty.body}
          </EmptyState>
        ) : (
          <>
            <div aria-label={a.tiles.label} role="group" className="grid grid-cols-6 lg:grid-cols-5 gap-3">
              {tiles.map((s) => (
                <div key={s.key} className={`panel p-4 md:p-5 min-w-0 flex flex-col ${s.cls} lg:col-span-1`}>
                  <div className="text-sm text-muted leading-snug">{s.label}</div>
                  <div className={`mt-auto pt-2 font-bold leading-tight [overflow-wrap:anywhere] ${s.money ? "text-xl md:text-2xl" : "text-2xl md:text-3xl"}`}>
                    {s.value}
                  </div>
                  {s.hint && <div className="mt-1 text-xs text-muted leading-snug">{s.hint}</div>}
                </div>
              ))}
            </div>
            <p className="text-xs text-muted">{scope === "delivered" ? t.noteDelivered : a.note}</p>
          </>
        )}
      </section>

      {/* ---- Profit (Pro). */}
      <section aria-labelledby="profit" className="grid gap-4">
        <div>
          <h2 id="profit" className={H2}>
            {t.profit.title}
          </h2>
          <p className="mt-1 text-sm text-muted">{t.profit.sub}</p>
        </div>
        {!pro ? (
          <ProLock
            title={t.profit.lock.title}
            body={revenue > 0 ? f(t.profit.lock.body, { period: t.periodIn[periodKey], amount: money(revenue, locale) }) : t.profit.lock.bodyEmpty}
            cta={t.profit.lock.cta}
          />
        ) : orders === 0 ? (
          <div className={CARD}>
            {hint(t.profit.noOrders)}
            {catalog.no_cost > 0 && <MissingCosts t={t} n={catalog.no_cost} first={catalog.first_missing} count={count} />}
          </div>
        ) : !anyCost ? (
          <div className={CARD}>
            <p className="text-muted leading-relaxed">{t.profit.noCostYet}</p>
            <Link
              href={catalog.first_missing ? `/dashboard/products/${catalog.first_missing}` : "/dashboard/products"}
              className="btn btn-primary mt-4"
            >
              {t.profit.addCosts}
            </Link>
          </div>
        ) : (
          <>
            <div role="group" aria-label={t.profit.title} className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <Figure label={t.profit.profit} value={money(profit, locale)} strong bad={profit < 0} />
              <Figure label={t.profit.margin} value={margin(profit, rc)} hint={t.profit.marginHint} />
              <Figure label={t.profit.revenue} value={money(revenue, locale)} hint={t.profit.revenueHint} />
              <Figure label={t.profit.cost} value={money(cogs, locale)} />
            </div>
            {waived.amount > 0 && (
              <p className="text-sm text-muted flex items-start gap-2">
                <Icon name="truck" className="w-4 h-4 mt-[0.2em] shrink-0" />
                <span>{f(t.profit.freeDelivery, { amount: money(waived.amount, locale) })}</span>
              </p>
            )}
            {(uncosted > 0 || catalog.no_cost > 0) && (
              <Notice tone="info" className="justify-between">
                <p className="flex-1 min-w-[12rem]">
                  {uncosted > 0 ? f(t.profit.missing, { amount: money(uncosted, locale) }) : count(t.profit.missingProducts, catalog.no_cost)}
                  {uncosted > 0 && catalog.no_cost > 0 && <span className="block text-sm opacity-80">{count(t.profit.missingProducts, catalog.no_cost)}</span>}
                </p>
                {catalog.no_cost > 0 && (
                  <Link
                    href={catalog.first_missing ? `/dashboard/products/${catalog.first_missing}` : "/dashboard/products"}
                    className="btn btn-sm btn-quiet min-h-11 sm:min-h-10"
                  >
                    {t.profit.addCosts}
                  </Link>
                )}
              </Notice>
            )}

            {(best || worst) && (
              <div className="grid gap-3 sm:grid-cols-2">
                {best && (
                  <Performer
                    label={t.profit.best}
                    name={best.name}
                    image={best.image}
                    line={f(t.profit.bestLine, { profit: money(best.rc - best.cost, locale), units: count(x.pieces, best.units) })}
                    tone="good"
                  />
                )}
                {worst && worst.pid !== best?.pid && (
                  <Performer
                    label={t.profit.worst}
                    name={worst.name}
                    image={worst.image}
                    line={f(t.profit.worstLine, { margin: margin(worst.rc - worst.cost, worst.rc), revenue: money(worst.rc, locale) })}
                    tone="warn"
                  />
                )}
              </div>
            )}

            <div className={`${CARD} min-w-0`}>
              <DayBars
                key={`${period}-${scope}`}
                title={t.profit.chart.title}
                data={profitDays}
                unit="money"
                tableLabel={t.profit.chart.table}
                dayHead={t.profit.chart.day}
                valueHead={t.profit.chart.value}
              />
            </div>

            <div className={`${CARD} min-w-0`}>
              <h3 className="font-semibold">{t.profit.table.title}</h3>
              {/* Phones: one card per product, profit and margin up front (a 6-column table would hide them off-screen). */}
              <ul className="mt-3 sm:hidden divide-y divide-line">
                {products.slice(0, PRODUCT_ROWS).map((p) => {
                  const src = imgUrl(p.image, 160);
                  const none = p.missing === p.lines;
                  const pr = p.rc - p.cost;
                  return (
                    <li key={p.pid} className="py-3 flex items-start gap-3">
                      {src ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={src} alt="" width={40} height={40} loading="lazy" className="w-10 h-10 shrink-0 rounded-[12px] object-cover bg-chip" />
                      ) : (
                        <span aria-hidden className="w-10 h-10 shrink-0 rounded-[12px] bg-chip" />
                      )}
                      <div className="flex-1 min-w-0 grid gap-1">
                        <div className="flex items-start justify-between gap-3">
                          <span className="font-medium leading-snug line-clamp-2 [overflow-wrap:anywhere]">{p.name}</span>
                          {!none && (
                            <span className="shrink-0 text-end">
                              <span className={`block font-bold tabular-nums whitespace-nowrap ${pr < 0 ? "text-bad" : ""}`}>{money(pr, locale)}</span>
                              <span className="block text-xs text-muted tabular-nums whitespace-nowrap">
                                {t.profit.table.margin} {margin(pr, p.rc)}
                              </span>
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted tabular-nums">
                          {[
                            `${t.profit.table.units} ${num(p.units, locale)}`,
                            `${t.profit.table.revenue} ${money(p.revenue, locale)}`,
                            ...(none ? [] : [`${t.profit.table.cost} ${money(p.cost, locale)}`]),
                          ].join(m.merchant.listSep)}
                        </p>
                        {!none && p.missing > 0 && <p className="text-xs text-muted">{t.profit.table.partial}</p>}
                        {none &&
                          (p.exists ? (
                            <Link
                              href={`/dashboard/products/${p.pid}`}
                              aria-label={f(t.profit.table.addCost, { name: p.name })}
                              className="text-sm text-bayo font-medium inline-flex items-center min-h-11 -my-2 hover:underline underline-offset-4 w-fit"
                            >
                              {t.profit.addCosts}
                            </Link>
                          ) : (
                            <p className="text-xs text-muted">{t.profit.table.noCost}</p>
                          ))}
                      </div>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-3 max-sm:hidden overflow-x-auto">
                <table className="w-full text-sm min-w-[32rem]">
                  <thead className="text-muted">
                    <tr>
                      <th scope="col" className="pb-2 text-start font-normal">{t.profit.table.name}</th>
                      <th scope="col" className={th}>{t.profit.table.units}</th>
                      <th scope="col" className={th}>{t.profit.table.revenue}</th>
                      <th scope="col" className={th}>{t.profit.table.cost}</th>
                      <th scope="col" className={th}>{t.profit.table.profit}</th>
                      <th scope="col" className={th}>{t.profit.table.margin}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {products.slice(0, PRODUCT_ROWS).map((p) => {
                      const src = imgUrl(p.image, 160);
                      const none = p.missing === p.lines;
                      const pr = p.rc - p.cost;
                      return (
                        <tr key={p.pid}>
                          <td className="py-2.5">
                            <div className="flex items-center gap-3 min-w-0">
                              {src ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={src} alt="" width={36} height={36} loading="lazy" className="w-9 h-9 shrink-0 rounded-[12px] object-cover bg-chip" />
                              ) : (
                                <span aria-hidden className="w-9 h-9 shrink-0 rounded-[12px] bg-chip" />
                              )}
                              <span className="min-w-0">
                                <span className="block font-medium line-clamp-2 [overflow-wrap:anywhere]">{p.name}</span>
                                {!none && p.missing > 0 && <span className="block text-xs text-muted">{t.profit.table.partial}</span>}
                              </span>
                            </div>
                          </td>
                          <td className={td}>{num(p.units, locale)}</td>
                          <td className={td}>{money(p.revenue, locale)}</td>
                          {none ? (
                            <td colSpan={3} className="py-2.5 ps-3 text-end">
                              {p.exists ? (
                                <Link
                                  href={`/dashboard/products/${p.pid}`}
                                  aria-label={f(t.profit.table.addCost, { name: p.name })}
                                  className="text-bayo font-medium inline-flex items-center min-h-11 hover:underline underline-offset-4"
                                >
                                  {t.profit.addCosts}
                                </Link>
                              ) : (
                                <span className="text-muted">{t.profit.table.noCost}</span>
                              )}
                            </td>
                          ) : (
                            <>
                              <td className={`${td} text-muted`}>{money(p.cost, locale)}</td>
                              <td className={`${td} font-semibold ${pr < 0 ? "text-bad" : ""}`}>{money(pr, locale)}</td>
                              <td className={td}>{margin(pr, p.rc)}</td>
                            </>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-xs text-muted">{t.profit.note}</p>
            </div>
          </>
        )}
      </section>

      {/* ---- Traffic sources (Pro). */}
      <section aria-labelledby="sources" className="grid gap-4">
        <div>
          <h2 id="sources" className={H2}>
            {t.sources.title}
          </h2>
          <p className="mt-1 text-sm text-muted">{t.sources.sub}</p>
        </div>
        {!pro ? (
          <ProLock
            title={t.sources.lock.title}
            body={visits > 0 ? f(t.sources.lock.body, { visits: count(x.visits, visits), period: t.periodIn[periodKey] }) : t.sources.lock.bodyEmpty}
            cta={t.sources.lock.cta}
          />
        ) : (
          <>
            <div className="grid gap-4 lg:grid-cols-5">
              {/* Visits by source: ranked thin bars, one hue, value at the tip (no hover needed). */}
              <div className={`${CARD} lg:col-span-2 min-w-0`}>
                <h3 className="font-semibold">{t.sources.chartTitle}</h3>
                {sourceRows.every((r) => r.visits === 0) ? (
                  hint(t.sources.empty)
                ) : (
                  <ul className="mt-4 grid gap-3.5">
                    {sourceRows
                      .filter((r) => r.visits > 0)
                      .map((r) => (
                        <li key={r.key} className="min-w-0">
                          <div className="flex items-baseline justify-between gap-2 text-sm">
                            <span>{t.sources.names[r.key]}</span>
                            <span className="text-xs text-muted tabular-nums">{pct.format(r.visits / Math.max(1, tracked))}</span>
                          </div>
                          <div className="mt-1 flex items-center gap-2">
                            <div className="flex-1 min-w-0">
                              <div aria-hidden className="h-2.5 rounded-e-[4px] bg-bayo" style={{ width: `max(${(r.visits / visitMax) * 100}%, 3px)` }} />
                            </div>
                            <span className="shrink-0 min-w-8 text-end text-sm tabular-nums font-semibold">
                              <span aria-hidden>{num(r.visits, locale)}</span>
                              <span className="sr-only">{count(x.visits, r.visits)}</span>
                            </span>
                          </div>
                        </li>
                      ))}
                  </ul>
                )}
                {untracked > 0 && <p className="mt-4 text-xs text-muted">{count(t.sources.untracked, untracked)}</p>}
                {byVisits.has("direct") && <p className="mt-2 text-xs text-muted">{t.sources.directHint}</p>}
              </div>

              {/* Orders and sales by source: a table (numbers in columns, tabular). */}
              <div className={`${CARD} lg:col-span-3 min-w-0`}>
                <h3 className="font-semibold">{t.sources.tableTitle}</h3>
                {sourceRows.length === 0 && !unknownOrders ? (
                  hint(t.sources.empty)
                ) : (
                  <div className="mt-3 overflow-x-auto -mx-5 px-5 md:mx-0 md:px-0">
                    <table className="w-full text-sm min-w-[26rem]">
                      <thead className="text-muted">
                        <tr>
                          <th scope="col" className="pb-2 text-start font-normal">{t.sources.source}</th>
                          <th scope="col" className={th}>{t.sources.visits}</th>
                          <th scope="col" className={th}>{t.sources.orders}</th>
                          <th scope="col" className={th}>{t.sources.sales}</th>
                          <th scope="col" className={th}>{t.sources.conversion}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {sourceRows.map((r) => (
                          <tr key={r.key}>
                            <th scope="row" className="py-2.5 text-start font-medium">{t.sources.names[r.key]}</th>
                            <td className={td}>{num(r.visits, locale)}</td>
                            <td className={`${td} font-semibold`}>{num(r.orders, locale)}</td>
                            <td className={td}>{money(r.revenue, locale)}</td>
                            <td className={`${td} text-muted`}>{rateOk(r.visits, r.orders) ? pct.format(r.orders / r.visits) : "—"}</td>
                          </tr>
                        ))}
                        {unknownOrders && (
                          <tr>
                            <th scope="row" className="py-2.5 text-start font-medium text-muted">{t.sources.names.unknown}</th>
                            <td className={`${td} text-muted`}>—</td>
                            <td className={`${td} font-semibold`}>{num(unknownOrders.orders, locale)}</td>
                            <td className={td}>{money(unknownOrders.revenue, locale)}</td>
                            <td className={`${td} text-muted`}>—</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
                <p className="mt-3 text-xs text-muted">{t.sources.note}</p>
              </div>
            </div>

            <div className={`${CARD} min-w-0`}>
              <h3 className="font-semibold">{t.sources.links.title}</h3>
              <p className="mt-1 text-sm text-muted">{t.sources.links.body}</p>
              <CopyLinks base={link} />
              {tagRows.length > 0 && (
                <div className="mt-5 overflow-x-auto">
                  <h4 className="text-sm font-semibold">{t.sources.tags.title}</h4>
                  <table className="mt-2 w-full text-sm">
                    <thead className="text-muted">
                      <tr>
                        <th scope="col" className="pb-2 text-start font-normal">{t.sources.source}</th>
                        <th scope="col" className={th}>{t.sources.visits}</th>
                        <th scope="col" className={th}>{t.sources.orders}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {tagRows.map((r) => (
                        <tr key={r.tag}>
                          <th scope="row" className="py-2 text-start font-medium [overflow-wrap:anywhere]">{r.name}</th>
                          <td className={td}>{num(r.visits, locale)}</td>
                          <td className={`${td} font-semibold`}>{num(r.orders, locale)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}

type T = Awaited<ReturnType<typeof getI18n>>["m"]["dashboard"]["reports"];

function MissingCosts({ t, n, first, count }: { t: T; n: number; first: string | null; count: (forms: CountForms, n: number) => string }) {
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted">{count(t.profit.missingProducts, n)}</p>
      <Link href={first ? `/dashboard/products/${first}` : "/dashboard/products"} className="btn btn-sm btn-quiet min-h-11 sm:min-h-10">
        {t.profit.addCosts}
      </Link>
    </div>
  );
}

/** Stat tile: label, value (proportional figures), optional hint. `strong` = the figure the section leads with. */
function Figure({ label, value, hint, strong, bad }: { label: string; value: string; hint?: string; strong?: boolean; bad?: boolean }) {
  return (
    <div className="panel p-4 md:p-5 min-w-0 flex flex-col">
      <div className="text-sm text-muted leading-snug">{label}</div>
      <div className={`mt-auto pt-2 font-bold leading-tight [overflow-wrap:anywhere] ${strong ? "text-2xl md:text-3xl" : "text-xl md:text-2xl"} ${bad ? "text-bad" : ""}`}>
        {value}
      </div>
      {hint && <div className="mt-1 text-xs text-muted leading-snug">{hint}</div>}
    </div>
  );
}

function Performer({ label, name, image, line, tone }: { label: string; name: string; image: string | null; line: string; tone: "good" | "warn" }) {
  const src = imgUrl(image, 160);
  return (
    <div className="panel p-4 md:p-5 flex items-center gap-4 min-w-0">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" width={56} height={56} loading="lazy" className="w-14 h-14 shrink-0 rounded-[20px] object-cover bg-chip" />
      ) : (
        <span aria-hidden className="w-14 h-14 shrink-0 rounded-[20px] bg-chip grid place-items-center text-muted">
          <Icon name="bag" className="w-6 h-6" />
        </span>
      )}
      <div className="min-w-0">
        <div className={`text-xs font-medium ${tone === "good" ? "text-ok" : "text-muted"}`}>{label}</div>
        <div className="font-semibold line-clamp-2 [overflow-wrap:anywhere]">{name}</div>
        <div className="text-sm text-muted tabular-nums">{line}</div>
      </div>
    </div>
  );
}

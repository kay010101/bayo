import Link from "next/link";
import { CopyButton } from "@/components/CopyButton";
import { INTL_LOCALE } from "@/i18n/config";
import { dateFmt, f, money, num } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { requireStore } from "@/lib/auth";
import { sql, type Order } from "@/lib/db";
import { imgUrl } from "@/lib/img";
import { DayBars, type DayPoint } from "./analytics/_ui/DayBars";

const PERIODS = [7, 30] as const;
type Period = (typeof PERIODS)[number];

const pill = (on: boolean) =>
  `shrink-0 rounded-full px-4 h-11 md:h-10 grid place-items-center text-sm font-medium whitespace-nowrap ${
    on ? "bg-ink text-paper dark:bg-bayo-solid dark:text-white" : "bg-surface ring-1 ring-line hover:bg-chip"
  }`;

export default async function Overview({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const { store, role } = await requireStore();
  const { m, locale } = await getI18n();
  const t = m.dashboard.home;
  const a = m.dashboard.analytics;
  const { period: rawPeriod } = await searchParams;
  const period: Period = rawPeriod === "7" ? 7 : 30;
  const base = process.env.APP_URL ?? "";
  const link = `${base}/s/${store.slug}`;
  const plural = (forms: { one: string; other: string }, n: number) => f(n === 1 ? forms.one : forms.other, { n: num(n, locale) });
  const sid = store.id;

  // Every figure below uses Baghdad calendar days: "last 7 days" = today and the 6 days before it.
  const [{ start }] = await sql<{ start: string }[]>`
    select to_char((now() at time zone 'Asia/Baghdad')::date - ${period - 1}::int, 'YYYY-MM-DD') as start`;

  const [[{ products }], [{ any_order }], recent, days, topProducts, places] = await Promise.all([
    sql<{ products: number }[]>`select count(*)::int as products from products where store_id = ${sid} and not is_draft`,
    sql<{ any_order: boolean }[]>`select exists(select 1 from orders where store_id = ${sid}) as any_order`,
    sql<Order[]>`select * from orders where store_id = ${sid} order by created_at desc limit 5`,
    sql<{ day: string; orders: number; revenue: number; visits: number }[]>`
      with d as (
        select generate_series(${start}::date, (now() at time zone 'Asia/Baghdad')::date, interval '1 day')::date as day
      ), o as (
        select (created_at at time zone 'Asia/Baghdad')::date as day, count(*)::int as orders, sum(total)::float8 as revenue
        from orders
        where store_id = ${sid} and status <> 'cancelled' and created_at >= (${start}::date::timestamp at time zone 'Asia/Baghdad')
        group by 1
      ), v as (
        select day, sum(views)::int as visits from store_stats
        where store_id = ${sid} and product_id is null and day >= ${start}::date
        group by 1
      )
      select to_char(d.day, 'YYYY-MM-DD') as day, coalesce(o.orders, 0)::int as orders,
             coalesce(o.revenue, 0)::float8 as revenue, coalesce(v.visits, 0)::int as visits
      from d left join o using (day) left join v using (day)
      order by d.day`,
    sql<{ pid: string; name: string; units: number; image: string | null; views: number }[]>`
      with it as (
        select i->>'productId' as pid, i->>'name' as name,
               case when (i->>'qty') ~ '^[0-9]{1,4}$' then (i->>'qty')::int else 0 end as qty
        from orders o cross join lateral jsonb_array_elements(o.items) i
        where o.store_id = ${sid} and o.status <> 'cancelled'
          and o.created_at >= (${start}::date::timestamp at time zone 'Asia/Baghdad')
      ), top as (
        select pid, max(name) as name, sum(qty)::int as units from it group by pid
        order by units desc, name limit 5
      )
      select top.pid, coalesce(p.name, top.name) as name, top.units, p.images[1]::text as image,
             coalesce((select sum(s.views) from store_stats s
                       where s.store_id = ${sid} and s.product_id = p.id and s.day >= ${start}::date), 0)::int as views
      from top left join products p on p.store_id = ${sid} and p.id::text = top.pid
      order by top.units desc, name`,
    sql<{ governorate: string; orders: number }[]>`
      select governorate, count(*)::int as orders from orders
      where store_id = ${sid} and status <> 'cancelled'
        and created_at >= (${start}::date::timestamp at time zone 'Asia/Baghdad')
      group by 1 order by 2 desc, 1 limit 5`,
  ]);

  // Until the welcome steps are finished, the first two steps send them back there (logo + first product in one flow).
  // Staff can't open the welcome steps or settings (owner only): they get the product form, and no button for the look.
  const setup = (step: { title: string; body: string; cta: string }, href: string) =>
    store.onboarded || role === "staff" ? { ...step, href } : { ...step, href: "/dashboard/welcome", cta: t.setup.continueWelcome };
  const steps = [
    { key: "product", done: products > 0, ...setup(t.setup.product, "/dashboard/products/new") },
    { key: "look", done: !!store.logo_image_id, ...setup(t.setup.look, role === "owner" ? "/dashboard/settings" : "") },
    { key: "firstOrder", done: any_order, ...t.setup.firstOrder, href: `/s/${store.slug}` },
  ];
  const doneCount = steps.filter((s) => s.done).length;

  // ---- period figures
  const visits = days.reduce((s, d) => s + d.visits, 0);
  const orders = days.reduce((s, d) => s + d.orders, 0);
  const revenue = days.reduce((s, d) => s + d.revenue, 0);
  const aov = orders > 0 ? revenue / orders : 0;
  const pct = new Intl.NumberFormat(INTL_LOCALE[locale], { style: "percent", maximumFractionDigits: 1 });
  const conversion = visits > 0 ? pct.format(orders / visits) : "—";

  const axisFmt = dateFmt(locale, { day: "numeric", month: "numeric" });
  const fullFmt = dateFmt(locale, { weekday: "long", day: "numeric", month: "long" });
  const asDate = (day: string) => new Date(`${day}T12:00:00+03:00`);
  const n = days.length;
  // 7 days: every day labelled. 30 days: every 7th, counted back from today so today is always labelled.
  const showAxis = (i: number) => n <= 7 || (n - 1 - i) % 7 === 0;
  const series = (pick: (d: (typeof days)[number]) => number, forms: { one: string; other: string }): DayPoint[] =>
    days.map((d, i) => ({
      key: d.day,
      axis: showAxis(i) ? axisFmt.format(asDate(d.day)) : "",
      date: fullFmt.format(asDate(d.day)),
      value: pick(d),
      text: plural(forms, pick(d)),
    }));

  const nothingYet = visits === 0 && orders === 0;
  const placeMax = Math.max(1, ...places.map((p) => p.orders));

  const tiles = [
    { key: "visits", label: a.tiles.visits, value: num(visits, locale), cls: "col-span-2" },
    { key: "orders", label: a.tiles.orders, value: num(orders, locale), cls: "col-span-2" },
    {
      key: "conversion",
      label: a.tiles.conversion,
      value: conversion,
      hint: visits > 0 ? f(a.tiles.conversionHint, { orders: num(orders, locale), visits: num(visits, locale) }) : undefined,
      cls: "col-span-2",
    },
    { key: "revenue", label: a.tiles.revenue, value: money(revenue, locale), cls: "col-span-3", money: true },
    { key: "aov", label: a.tiles.aov, value: orders > 0 ? money(aov, locale) : "—", cls: "col-span-3", money: true },
  ];

  const hint = (text: string) => <p className="text-sm text-muted leading-relaxed">{text}</p>;

  return (
    <div className="grid gap-8">
      <div>
        <h1 className="text-3xl font-bold">{f(t.helloTitle, { name: store.name })}</h1>
        <p className="mt-1 text-muted">{a.sub}</p>
      </div>

      {/* Store link: the thing they came for */}
      <section className="panel p-5 md:p-6 flex flex-col md:flex-row md:items-center gap-4 justify-between">
        <div className="min-w-0">
          <h2 className="text-sm text-muted font-normal" style={{ fontFamily: "var(--font-sans)" }}>
            {t.linkTitle}
          </h2>
          {/* URLs read left to right; in RTL pages keep the line flush with the heading above.
              Wrap instead of truncating: the slug at the end is the part they need to see. */}
          <p className="display text-lg md:text-xl font-semibold [overflow-wrap:anywhere] rtl:text-right" dir="ltr">
            {link.replace(/^https?:\/\//, "")}
          </p>
        </div>
        {/* Phones: two equal buttons across the card; from md they sit beside the link. */}
        <div className="grid grid-cols-2 gap-2 md:flex md:shrink-0">
          <CopyButton text={link} label={t.copyLink} done={t.linkCopied} className="btn btn-sm btn-primary max-md:min-h-11" />
          <Link href={`/s/${store.slug}`} target="_blank" className="btn btn-sm btn-quiet max-md:min-h-11">
            {t.open}
          </Link>
        </div>
      </section>

      {doneCount < steps.length && (
        <section className="panel p-5 md:p-6" aria-labelledby="setup">
          <div className="flex items-center justify-between gap-4">
            <h2 id="setup" className="text-xl font-semibold">
              {t.setup.title}
            </h2>
            <span className="text-sm text-muted">
              {f(t.setup.progress, { done: num(doneCount, locale), total: num(steps.length, locale) })}
            </span>
          </div>
          <div className="mt-3 h-2 rounded-full bg-line overflow-hidden" aria-hidden>
            <div className="h-full bg-bayo rounded-full" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
          </div>
          <ol className="mt-5 grid gap-4">
            {steps.map((s, i) => (
              <li key={s.key} className="flex gap-3 sm:gap-4 items-start">
                <span
                  className={`mt-0.5 w-8 h-8 shrink-0 rounded-full grid place-items-center text-sm font-bold ${
                    s.done ? "bg-ok text-white dark:text-paper" : "ring-1 ring-line bg-surface"
                  }`}
                  aria-hidden
                >
                  {s.done ? "✓" : num(i + 1, locale)}
                </span>
                {/* Phones: the button goes under the text so the step keeps the full width of the card. */}
                <div className="flex-1 min-w-0 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
                  <div className="flex-1 min-w-0 pt-1 sm:pt-0">
                    <h3 className={`font-semibold leading-snug ${s.done ? "text-muted line-through decoration-1" : ""}`}>{s.title}</h3>
                    {!s.done && <p className="mt-0.5 text-sm text-muted">{s.body}</p>}
                  </div>
                  {!s.done && s.href && (
                    <Link href={s.href} className="btn btn-sm btn-quiet self-start sm:self-center shrink-0 max-sm:min-h-11">
                      {s.cta}
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* ---- Analytics: one period switch scopes every figure under it. */}
      <section aria-labelledby="perf" className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="perf" className="text-xl font-semibold">
            {a.title}
          </h2>
          <nav aria-label={a.periodLabel} className="flex gap-2">
            {PERIODS.map((p) => (
              <Link
                key={p}
                href={`/dashboard?period=${p}`}
                scroll={false}
                replace
                aria-current={period === p ? "page" : undefined}
                className={pill(period === p)}
              >
                {p === 7 ? a.periods.d7 : a.periods.d30}
              </Link>
            ))}
          </nav>
        </div>

        {/* Phones: three short counts in a row, the two money figures under them. */}
        <div aria-label={a.tiles.label} role="group" className="grid grid-cols-6 lg:grid-cols-5 gap-3">
          {tiles.map((s) => (
            <div key={s.key} className={`panel p-4 md:p-5 min-w-0 ${s.cls} lg:col-span-1`}>
              <div className="text-sm text-muted leading-snug">{s.label}</div>
              <div
                className={`display mt-1 font-bold [overflow-wrap:anywhere] ${
                  s.money ? "text-xl md:text-2xl" : "text-2xl md:text-3xl"
                }`}
              >
                {s.value}
              </div>
              {s.hint && <div className="mt-1 text-xs text-muted leading-snug">{s.hint}</div>}
            </div>
          ))}
        </div>
        <p className="text-xs text-muted">{a.note}</p>

        {nothingYet ? (
          <div className="panel px-6 py-10 md:p-12 text-center">
            <span aria-hidden className="mx-auto w-14 h-14 rounded-full bg-chip text-bayo grid place-items-center">
              <svg viewBox="0 0 24 24" className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1" />
                <path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" />
              </svg>
            </span>
            <h3 className="mt-4 text-lg font-semibold">{a.empty.title}</h3>
            <p className="mt-1 text-muted leading-relaxed max-w-md mx-auto">{a.empty.body}</p>
            <div className="mt-5 flex justify-center">
              <CopyButton text={link} label={t.copyLink} done={t.linkCopied} className="btn btn-primary min-h-11" />
            </div>
          </div>
        ) : (
          <>
            {/* Two measures of different size: two charts, never one with two axes. */}
            <div className="grid gap-4 lg:grid-cols-5">
              <div className="panel p-5 md:p-6 lg:col-span-3 min-w-0">
                {orders > 0 ? (
                  <DayBars
                    title={a.charts.orders}
                    data={series((d) => d.orders, a.charts.ordersN)}
                    tableLabel={a.charts.table}
                    dayHead={a.charts.day}
                    valueHead={a.charts.value}
                  />
                ) : (
                  <>
                    <h3 className="font-semibold">{a.charts.orders}</h3>
                    <div className="mt-2">{hint(a.empty.noOrders)}</div>
                  </>
                )}
              </div>
              <div className="panel p-5 md:p-6 lg:col-span-2 min-w-0">
                {visits > 0 ? (
                  <DayBars
                    title={a.charts.visits}
                    size="sm"
                    data={series((d) => d.visits, a.charts.visitsN)}
                    tableLabel={a.charts.table}
                    dayHead={a.charts.day}
                    valueHead={a.charts.value}
                  />
                ) : (
                  <>
                    <h3 className="font-semibold">{a.charts.visits}</h3>
                    <div className="mt-2">{hint(a.empty.noVisits)}</div>
                  </>
                )}
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-5">
              {/* Top products: a ranked list with units and views (numbers in columns, so tabular). */}
              <div className="panel p-5 md:p-6 lg:col-span-3 min-w-0">
                <h3 className="font-semibold">{a.products.title}</h3>
                {topProducts.length === 0 ? (
                  <div className="mt-2">{hint(a.empty.noProducts)}</div>
                ) : (
                  <table className="mt-3 w-full text-sm">
                    <thead className="text-muted">
                      <tr>
                        <th scope="col" className="pb-2 text-start font-normal">{a.products.name}</th>
                        <th scope="col" className="pb-2 ps-3 text-end font-normal">{a.products.units}</th>
                        <th scope="col" className="pb-2 ps-3 text-end font-normal">{a.products.views}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {topProducts.map((p) => {
                        const src = imgUrl(p.image, 160);
                        return (
                          <tr key={p.pid}>
                            <td className="py-2.5">
                              <div className="flex items-center gap-3 min-w-0">
                                {src ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img src={src} alt="" width={40} height={40} loading="lazy" className="w-10 h-10 shrink-0 rounded-lg object-cover bg-chip" />
                                ) : (
                                  <span aria-hidden className="w-10 h-10 shrink-0 rounded-lg bg-chip" />
                                )}
                                <span className="font-medium line-clamp-2 [overflow-wrap:anywhere]">{p.name}</span>
                              </div>
                            </td>
                            <td className="py-2.5 ps-3 text-end tabular-nums font-semibold">{num(p.units, locale)}</td>
                            <td className="py-2.5 ps-3 text-end tabular-nums text-muted">{num(p.views, locale)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Governorates: thin bars, every value labelled at the tip, so no hover is needed. */}
              <div className="panel p-5 md:p-6 lg:col-span-2 min-w-0">
                <h3 className="font-semibold">{a.places.title}</h3>
                {places.length === 0 ? (
                  <div className="mt-2">{hint(a.empty.noPlaces)}</div>
                ) : (
                  <ul className="mt-4 grid gap-3.5">
                    {places.map((p) => {
                      const name = (m.common.governorates as Record<string, string>)[p.governorate] ?? p.governorate;
                      return (
                        <li key={p.governorate} className="min-w-0">
                          <div className="text-sm">{name}</div>
                          <div className="mt-1 flex items-center gap-2">
                            <div className="flex-1 min-w-0">
                              <div
                                aria-hidden
                                className="h-2.5 rounded-e-[4px] bg-bayo"
                                style={{ width: `max(${(p.orders / placeMax) * 100}%, 3px)` }}
                              />
                            </div>
                            <span className="shrink-0 min-w-8 text-end text-sm tabular-nums font-semibold">
                              <span aria-hidden>{num(p.orders, locale)}</span>
                              <span className="sr-only">{plural(a.charts.ordersN, p.orders)}</span>
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </>
        )}
      </section>

      <section>
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-xl font-semibold">{t.recent.title}</h2>
          {recent.length > 0 && (
            <Link href="/dashboard/orders" className="text-bayo font-medium shrink-0 min-h-11 inline-flex items-center px-1">
              {t.recent.all}
            </Link>
          )}
        </div>
        {recent.length === 0 ? (
          <p className="mt-4 panel p-6 text-muted leading-relaxed">{t.recent.empty}</p>
        ) : (
          <ul className="mt-4 panel divide-y divide-line overflow-hidden">
            {recent.map((o) => (
              <li key={o.id}>
                <Link
                  href={`/dashboard/orders#${o.ref}`}
                  className="flex items-center gap-3 sm:gap-4 p-4 hover:bg-paper/60"
                >
                  <div className="flex-1 min-w-0">
                    <div className="font-medium truncate">{o.customer_name}</div>
                    <div className="text-sm text-muted">
                      {f(t.recent.line, {
                        place: m.common.governorates[o.governorate] ?? o.governorate,
                        items: plural(t.recent.items, o.items.reduce((a, i) => a + i.qty, 0)),
                      })}
                    </div>
                  </div>
                  {/* Phones: price over status at the end, so the name keeps its room. */}
                  <div className="shrink-0 flex flex-col-reverse items-end gap-1.5 sm:flex-row sm:items-center sm:gap-4">
                    <span className="chip">{m.common.orderStatus[o.status] ?? o.status}</span>
                    <span className="tag tag-flat text-sm">{money(o.total, locale)}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

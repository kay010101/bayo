import Link from "next/link";
import { INTL_LOCALE } from "@/i18n/config";
import { count as plural, dateFmt, f, money, num, type CountForms } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { requireStore } from "@/lib/auth";
import { sql, type Order } from "@/lib/db";
import { imgUrl } from "@/lib/img";
import { storeAccess } from "@/lib/platform";
import { planFeatures } from "@/lib/plan";
import { abandonedToday } from "./carts/data";
import { Badge, CARD, EmptyState, H2, Icon, PageHeader, pill, toneOf } from "./_ui/kit";
import { QuickActions } from "./_home/LinkActions";
import { Alerts, Checklist, Today, type HomeAlert, type SetupItem, type TodayFigure } from "./_home/sections";
import { TrendChart, type TrendDay } from "./_home/TrendChart";

const PERIODS = [7, 30] as const;
type Period = (typeof PERIODS)[number];
/** Same threshold as the products list and the storefront's "only a few left". */
const LOW_STOCK = 3;
/** Plan alerts start a week before the end (the layout banner takes over in the last 3 days, both link to billing). */
const PLAN_WARN_DAYS = 7;

export default async function Home({ searchParams }: { searchParams: Promise<{ r?: string; period?: string }> }) {
  const { store, role, userName } = await requireStore();
  const { m, locale } = await getI18n();
  const t = m.dashboard.home;
  const a = m.dashboard.analytics;
  const sp = await searchParams;
  // ?r=7|30 (older links used ?period=).
  const period: Period = (sp.r ?? sp.period) === "7" ? 7 : 30;
  const owner = role === "owner";
  const sid = store.id;
  const link = `${process.env.APP_URL ?? ""}/s/${store.slug}`;
  const x = m.dashboard.homeExtra;
  // Arabic dual and 3–10 plurals ("طلبين", "3 قطع"); Kurdish and English use one/other.
  const count = (forms: CountForms, n: number) => plural(n, forms, locale);

  // Every figure uses Baghdad calendar days: "last 7 days" = today and the 6 days before it.
  const today = sql`(now() at time zone 'Asia/Baghdad')::date`;
  const start = sql`(${today} - ${period - 1}::int)`;
  const since = sql`(${start}::timestamp at time zone 'Asia/Baghdad')`;

  const [[stock], [ord], [misc], days, topProducts, places, recent] = await Promise.all([
    sql<{ products: number; sold_out: number; low: number }[]>`
      select count(*)::int as products,
             count(*) filter (where is_visible and stock is not null and stock <= 0)::int as sold_out,
             count(*) filter (where is_visible and stock is not null and stock > 0 and stock <= ${LOW_STOCK})::int as low
      from products where store_id = ${sid} and not is_draft`,
    // Transfer receipts to check: a receipt was uploaded and nobody confirmed or rejected it yet.
    sql<{ any_order: boolean; fresh: number; receipts: number; receipt_ref: string | null }[]>`
      select count(*) > 0 as any_order,
             count(*) filter (where status = 'new')::int as fresh,
             count(*) filter (where payment_method = 'transfer' and payment_status = 'pending'
                              and receipt_image_id is not null and status <> 'cancelled')::int as receipts,
             (select ref from orders
              where store_id = ${sid} and payment_method = 'transfer' and payment_status = 'pending'
                and receipt_image_id is not null and status <> 'cancelled'
              order by created_at desc limit 1) as receipt_ref
      from orders where store_id = ${sid}`,
    // Visits exclude the merchant's own (see /api/s/[slug]/hit), so any visit row means the link reached someone.
    sql<{ reviews: number; any_visit: boolean }[]>`
      select (select count(*)::int from reviews where store_id = ${sid} and status = 'pending') as reviews,
             exists(select 1 from store_stats where store_id = ${sid} and product_id is null and views > 0) as any_visit`,
    // revenue = what the products sold for (after discounts); delivery fees are counted apart.
    sql<{ day: string; orders: number; revenue: number; delivery: number; visits: number }[]>`
      with d as (
        select generate_series(${start}, ${today}, interval '1 day')::date as day
      ), o as (
        select (created_at at time zone 'Asia/Baghdad')::date as day, count(*)::int as orders,
               sum(total - delivery_fee)::float8 as revenue, sum(delivery_fee)::float8 as delivery
        from orders
        where store_id = ${sid} and status <> 'cancelled' and created_at >= ${since}
        group by 1
      ), v as (
        select day, sum(views)::int as visits from store_stats
        where store_id = ${sid} and product_id is null and day >= ${start}
        group by 1
      )
      select to_char(d.day, 'YYYY-MM-DD') as day, coalesce(o.orders, 0)::int as orders,
             coalesce(o.revenue, 0)::float8 as revenue, coalesce(o.delivery, 0)::float8 as delivery,
             coalesce(v.visits, 0)::int as visits
      from d left join o using (day) left join v using (day)
      order by d.day`,
    sql<{ pid: string; name: string; units: number; image: string | null; views: number }[]>`
      with it as (
        select i->>'productId' as pid, i->>'name' as name,
               case when (i->>'qty') ~ '^[0-9]{1,4}$' then (i->>'qty')::int else 0 end as qty
        from orders o cross join lateral jsonb_array_elements(o.items) i
        where o.store_id = ${sid} and o.status <> 'cancelled' and o.created_at >= ${since}
      ), top as (
        select pid, max(name) as name, sum(qty)::int as units from it group by pid
        order by units desc, name limit 5
      )
      select top.pid, coalesce(p.name, top.name) as name, top.units, p.images[1]::text as image,
             coalesce((select sum(s.views) from store_stats s
                       where s.store_id = ${sid} and s.product_id = p.id and s.day >= ${start}), 0)::int as views
      from top left join products p on p.store_id = ${sid} and p.id::text = top.pid
      order by top.units desc, name`,
    sql<{ governorate: string; orders: number }[]>`
      select governorate, count(*)::int as orders from orders
      where store_id = ${sid} and status <> 'cancelled' and created_at >= ${since}
      group by 1 order by 2 desc, 1 limit 5`,
    sql<Order[]>`select * from orders where store_id = ${sid} order by created_at desc limit 5`,
  ]);

  /** A store nobody has visited or ordered from yet: the page leads with setup instead of zeros. */
  const fresh = !ord.any_order && !misc.any_visit;

  // ---------------------------------------------------------------- alerts
  const alerts: HomeAlert[] = [];
  const access = storeAccess(store);
  if (owner && (access.state === "trial_expired" || access.state === "plan_expired"))
    alerts.push({
      key: "plan",
      href: "/dashboard/billing",
      label: access.state === "trial_expired" ? t.alerts.trialExpired : t.alerts.planExpired,
      tone: "bad",
      icon: { home: "clock" },
    });
  if (ord.fresh > 0)
    alerts.push({
      key: "new",
      href: "/dashboard/orders?s=new",
      label: ord.fresh === 1 ? t.alerts.newOrders.one : t.alerts.newOrders.other,
      count: num(ord.fresh, locale),
      tone: "info",
      icon: { kit: "receipt" },
    });
  if (ord.receipts > 0)
    alerts.push({
      key: "receipts",
      // One receipt: straight to that order. Several: the newest, the rest are just under it.
      href: `/dashboard/orders${ord.receipt_ref ? `#${encodeURIComponent(ord.receipt_ref)}` : ""}`,
      label: ord.receipts === 1 ? t.alerts.receipts.one : t.alerts.receipts.other,
      count: num(ord.receipts, locale),
      tone: "warn",
      icon: { home: "wallet" },
    });
  if (stock.sold_out > 0)
    alerts.push({
      key: "soldOut",
      href: "/dashboard/products",
      label: stock.sold_out === 1 ? t.alerts.soldOut.one : t.alerts.soldOut.other,
      count: num(stock.sold_out, locale),
      tone: "bad",
      icon: { home: "box" },
    });
  if (stock.low > 0)
    alerts.push({
      key: "low",
      href: "/dashboard/products",
      label: stock.low === 1 ? t.alerts.lowStock.one : t.alerts.lowStock.other,
      count: num(stock.low, locale),
      tone: "warn",
      icon: { home: "box" },
    });
  if (misc.reviews > 0)
    alerts.push({
      key: "reviews",
      href: "/dashboard/reviews",
      label: misc.reviews === 1 ? t.alerts.reviews.one : t.alerts.reviews.other,
      count: num(misc.reviews, locale),
      tone: "sky",
      icon: { kit: "star" },
    });
  // Pro: shoppers who left their cart today and weren't messaged yet (Basic sees its teaser on /dashboard/carts).
  const cartsToday = planFeatures(store).abandonedCarts ? await abandonedToday(sid) : 0;
  if (cartsToday > 0)
    alerts.push({
      key: "carts",
      href: "/dashboard/carts",
      label: cartsToday === 1 ? m.dashboard.carts.homeAlert.one : m.dashboard.carts.homeAlert.other,
      count: num(cartsToday, locale),
      tone: "warn",
      icon: { kit: "bag" },
    });
  // Renewing is the owner's job (billing is owner only).
  if (owner && access.state === "open" && access.daysLeft != null && access.daysLeft <= PLAN_WARN_DAYS)
    alerts.push({
      key: "plan",
      href: "/dashboard/billing",
      label: count(access.kind === "trial" ? x.trialEnding : x.planEnding, access.daysLeft),
      tone: "warn",
      icon: { home: "clock" },
    });

  // ------------------------------------------------------------- checklist
  const design = store.design && typeof store.design === "object" ? Object.keys(store.design as object).length > 0 : false;
  const payment =
    (store.transfer_enabled && (store.transfer_accounts?.length ?? 0) > 0) || (store.wayl_enabled && !!store.wayl_token_enc);
  const it = t.setup.items;
  const all: (SetupItem & { owner?: boolean })[] = [
    { key: "product", ...it.product, done: stock.products > 0, href: "/dashboard/products/new", icon: { kit: "plus" } },
    { key: "logo", ...it.logo, done: !!store.logo_image_id, href: "/dashboard/settings#set-info", icon: { home: "image" }, owner: true },
    { key: "whatsapp", ...it.whatsapp, done: !!store.whatsapp, href: "/dashboard/settings#set-info", icon: { home: "whatsapp" }, owner: true },
    { key: "products3", ...it.products3, done: stock.products >= 3, href: "/dashboard/products/new", icon: { kit: "bag" } },
    { key: "cover", ...it.cover, done: !!store.cover_image_id, href: "/dashboard/design", icon: { kit: "photos" }, owner: true },
    { key: "payment", ...it.payment, done: payment, href: "/dashboard/settings#set-pay", icon: { kit: "card" }, owner: true },
    { key: "design", ...it.design, done: design || store.theme !== "soft", href: "/dashboard/design", icon: { home: "palette" }, owner: true },
    // Done once someone else opens the store (or orders): the merchant's own visits aren't counted.
    { key: "share", ...it.share, done: misc.any_visit || ord.any_order, icon: { home: "share" } },
  ];
  // Staff can't open settings or the design page: they get the steps they can do themselves.
  const setup = all.filter((s) => owner || !s.owner);
  const setupOpen = setup.some((s) => !s.done);

  // ---------------------------------------------------------------- figures
  const n = days.length;
  const td = days[n - 1];
  const yd = days[n - 2];
  const fig = (key: string, label: string, now: number, prev: number, fmt: (v: number) => string): TodayFigure => ({
    key,
    label,
    value: fmt(now),
    diff: now - prev,
    diffText: fmt(Math.abs(now - prev)),
  });
  const numFmt = (v: number) => num(v, locale);
  const moneyFmt = (v: number) => money(v, locale);
  // Sales = products only (the big number); delivery fees collected sit under it as their own line.
  const salesToday = fig("sales", x.salesProducts, td.revenue, yd.revenue, moneyFmt);
  if (td.delivery > 0) salesToday.sub = f(x.withDelivery, { amount: money(td.delivery, locale) });
  const todayFigures: [TodayFigure, ...TodayFigure[]] = [
    salesToday,
    fig("orders", t.today.orders, td.orders, yd.orders, numFmt),
    fig("visits", t.today.visits, td.visits, yd.visits, numFmt),
  ];

  const visits = days.reduce((s, d) => s + d.visits, 0);
  const orders = days.reduce((s, d) => s + d.orders, 0);
  const revenue = days.reduce((s, d) => s + d.revenue, 0);
  const delivery = days.reduce((s, d) => s + d.delivery, 0);
  /** Too few visits for a meaningful rate (and visits can be under-counted: blockers, one visit per half hour). */
  const rateOk = visits >= 20 && visits >= orders;
  const pct = new Intl.NumberFormat(INTL_LOCALE[locale], { style: "percent", maximumFractionDigits: 1 });
  const tiles = [
    { key: "visits", label: a.tiles.visits, value: num(visits, locale), cls: "col-span-2" },
    { key: "orders", label: a.tiles.orders, value: num(orders, locale), cls: "col-span-2" },
    {
      key: "conversion",
      label: a.tiles.conversion,
      value: rateOk ? pct.format(orders / visits) : "—",
      hint: rateOk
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

  const axisFmt = dateFmt(locale, { day: "numeric", month: "numeric" });
  const fullFmt = dateFmt(locale, { weekday: "long", day: "numeric", month: "long" });
  const asDate = (day: string) => new Date(`${day}T12:00:00+03:00`);
  // 7 days: every day labelled. 30 days: every 7th, counted back from today so today is always labelled.
  const trend: TrendDay[] = days.map((d, i) => ({
    key: d.day,
    axis: n <= 7 || (n - 1 - i) % 7 === 0 ? axisFmt.format(asDate(d.day)).replace(/[\u200e\u200f\u061c]/g, "") : "",
    date: fullFmt.format(asDate(d.day)),
    orders: d.orders,
    revenue: d.revenue,
    visits: d.visits,
  }));
  const placeMax = Math.max(1, ...places.map((p) => p.orders));
  const hint = (text: string) => <p className="mt-2 text-sm text-muted leading-relaxed">{text}</p>;

  // ---------------------------------------------------------------- sections
  const alertsBlock = <Alerts title={t.alerts.title} clear={t.alerts.clear} alerts={alerts} />;
  const checklist = setupOpen ? (
    <Checklist
      t={t.setup}
      items={setup}
      share={{ link, name: store.name }}
      welcomeHref={owner && !store.onboarded ? "/dashboard/welcome" : undefined}
    />
  ) : null;
  const quick = <QuickActions link={link} name={store.name} slug={store.slug} owner={owner} />;

  return (
    <div className="grid gap-6 md:gap-8">
      {/* The owner is greeted with the store's name; staff by their own name (they aren't the store). */}
      <PageHeader
        title={owner ? f(t.helloTitle, { name: store.name }) : userName.trim() ? f(t.helloTitle, { name: userName.trim() }) : x.helloNeutral}
        sub={fullFmt.format(new Date())}
      />

      {fresh ? (
        // Brand-new store: no zeros to stare at. Anything urgent (plan), then the steps to the first visit.
        <>
          {alerts.length > 0 && alertsBlock}
          {checklist}
          {quick}
        </>
      ) : (
        <>
          {/* Phones: what needs doing first. Desktop: today on the start side, the to-do list beside it. */}
          <div className="grid gap-4 lg:grid-cols-5 lg:items-start">
            <div className="lg:col-span-2 lg:order-2 min-w-0">{alertsBlock}</div>
            <div className="lg:col-span-3 lg:order-1 min-w-0">
              <Today title={t.today.title} figures={todayFigures} t={t.today} />
            </div>
          </div>
          {quick}
          {checklist}
        </>
      )}

      {/* ---- Period: one switch scopes every figure under it. */}
      <section aria-labelledby="perf" className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="perf" className={H2}>
            {a.title}
          </h2>
          {!fresh && (
            <nav aria-label={a.periodLabel} className="flex gap-2">
              {PERIODS.map((p) => (
                <Link
                  key={p}
                  href={`/dashboard?r=${p}`}
                  scroll={false}
                  replace
                  aria-current={period === p ? "page" : undefined}
                  className={pill(period === p)}
                >
                  {p === 7 ? a.periods.d7 : a.periods.d30}
                </Link>
              ))}
            </nav>
          )}
        </div>

        {fresh ? (
          <EmptyState icon="link" title={a.empty.title}>
            {a.empty.body}
          </EmptyState>
        ) : (
          <>
            {/* Phones: three short counts in a row, the two money figures under them. */}
            <div aria-label={a.tiles.label} role="group" className="grid grid-cols-6 lg:grid-cols-5 gap-3">
              {tiles.map((s) => (
                <div key={s.key} className={`panel p-4 md:p-5 min-w-0 flex flex-col ${s.cls} lg:col-span-1`}>
                  <div className="text-sm text-muted leading-snug">{s.label}</div>
                  <div
                    className={`mt-auto pt-2 font-bold leading-tight [overflow-wrap:anywhere] ${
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

            <div className={`${CARD} min-w-0`}>
              {/* Re-mount per period so the toggle and tooltip start fresh. */}
              <TrendChart key={period} days={trend} />
            </div>

            <div className="grid gap-4 lg:grid-cols-5">
              {/* Top products: a ranked list with units and views (numbers in columns, so tabular). */}
              <div className={`${CARD} lg:col-span-3 min-w-0`}>
                <h3 className="font-semibold">{a.products.title}</h3>
                {topProducts.length === 0 ? (
                  hint(a.empty.noProducts)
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
                                  <img src={src} alt="" width={40} height={40} loading="lazy" className="w-10 h-10 shrink-0 rounded-[12px] object-cover bg-chip" />
                                ) : (
                                  <span aria-hidden className="w-10 h-10 shrink-0 rounded-[12px] bg-chip" />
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
              <div className={`${CARD} lg:col-span-2 min-w-0`}>
                <h3 className="font-semibold">{a.places.title}</h3>
                {places.length === 0 ? (
                  hint(a.empty.noPlaces)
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
                              <span className="sr-only">{count(x.orders, p.orders)}</span>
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

      {/* A store with no orders yet already says so above; the list starts with the first order. */}
      {!fresh && (
        <section aria-labelledby="recent">
          <div className="flex items-center justify-between gap-4">
            <h2 id="recent" className={H2}>
              {t.recent.title}
            </h2>
            {recent.length > 0 && (
              <Link
                href="/dashboard/orders"
                className="text-bayo text-sm font-medium shrink-0 min-h-11 inline-flex items-center gap-1 px-1 hover:underline underline-offset-4"
              >
                {t.recent.all}
                <Icon name="chevron" className="w-4 h-4" flip />
              </Link>
            )}
          </div>
          {recent.length === 0 ? (
            <EmptyState icon="receipt" className="mt-3">
              {t.recent.empty}
            </EmptyState>
          ) : (
            <ul className="mt-3 panel divide-y divide-line overflow-hidden">
              {recent.map((o) => (
                <li key={o.id}>
                  <Link
                    href={`/dashboard/orders#${o.ref}`}
                    className="flex items-center gap-3 sm:gap-4 px-5 py-4 transition-colors duration-(--dur-fast) hover:bg-paper/60 active:bg-paper focus-visible:-outline-offset-2"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="font-medium truncate">{o.customer_name}</div>
                      <div className="text-sm text-muted truncate">
                        {f(t.recent.line, {
                          place: m.common.governorates[o.governorate] ?? o.governorate,
                          items: count(x.pieces, o.items.reduce((s, i) => s + i.qty, 0)),
                        })}
                      </div>
                    </div>
                    {/* Phones: price over status at the end, so the name keeps its room. */}
                    <div className="shrink-0 flex flex-col-reverse items-end gap-1.5 sm:flex-row sm:items-center sm:gap-4">
                      <Badge tone={toneOf("order", o.status)} dot={o.status === "new"}>
                        {m.common.orderStatus[o.status] ?? o.status}
                      </Badge>
                      <span className="tag tag-flat text-sm">{money(o.total, locale)}</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

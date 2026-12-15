import type { Metadata } from "next";
import type { Locale } from "@/i18n/config";
import { dateFmt, f, money, num } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { requireAdmin } from "@/lib/admin";
import { getSettings } from "@/lib/platform";
import { FilterTabs, PageHeader, plural } from "../ui";
import { DayChart, type ChartSeries } from "./_home/DayChart";
import { compact } from "./_home/fmt";
import { attentionCounts, attentionStores, daily, feed, kpis, parsePeriod, PERIODS, topStores } from "./_home/queries";
import { Attention, Feed, KpiGrid, TopStores } from "./_home/sections";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.admin.nav.overview };
}

/** Top of a clean scale for the gridlines at 0, top/2, top (steps of 1, 2, 2.5 or 5 × 10ⁿ; whole steps for counts). */
function niceTop(max: number, whole: boolean) {
  if (max <= 0) return 0;
  const raw = max / 2;
  const mag = 10 ** Math.floor(Math.log10(raw));
  let step = [1, 2, 2.5, 5, 10].map((s) => s * mag).find((s) => s >= raw) ?? 10 * mag;
  if (whole) step = Math.max(1, Math.ceil(step));
  return step * 2;
}

function series(
  key: string,
  label: string,
  values: number[],
  opts: { whole: boolean; show: (v: number) => string; tick: (v: number) => string; total: string; empty: string },
): ChartSeries {
  const top = niceTop(Math.max(0, ...values), opts.whole);
  return {
    key,
    label,
    values,
    total: opts.total,
    shown: values.map(opts.show),
    top,
    ticks: [opts.tick(0), opts.tick(top / 2), opts.tick(top)],
    empty: opts.empty,
  };
}

export default async function Overview({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const [, sp, settings, { m, locale }] = await Promise.all([requireAdmin(), searchParams, getSettings(), getI18n()]);
  const p = parsePeriod(sp.p);
  const [k, days, counts, attn, top, events] = await Promise.all([kpis(p), daily(p), attentionCounts(), attentionStores(), topStores(p), feed()]);
  // Relative times ("5 min ago") are worked out once per render; the Live pill re-renders every 30 s.
  const ctx = { m, locale, now: renderTime() };
  const t = m.admin.home;
  const periodLong = t.period.long[String(p)];
  const mrr = k.basic * settings.price_basic + k.pro * settings.price_pro;

  // Days arrive as "YYYY-MM-DD" (already Baghdad days): format them in UTC to keep the date.
  const short = dateFmt(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const long = dateFmt(locale, { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" });
  const dayShort = days.map((d) => short.format(new Date(d.day)));
  const dayLong = days.map((d) => long.format(new Date(d.day)));
  const c = m.admin.count;
  const count = (forms: { one: string; other: string }, l: Locale) => (v: number) => plural(v, forms, l);
  const sum = (key: "orders" | "sales" | "signups") => days.reduce((s, d) => s + d[key], 0);

  const ordersSales = [
    series("orders", t.chart.orders, days.map((d) => d.orders), {
      whole: true, show: count(c.orders, locale), tick: (v) => num(v, locale),
      total: plural(sum("orders"), c.orders, locale), empty: t.chart.emptyOrders,
    }),
    series("sales", t.chart.sales, days.map((d) => d.sales), {
      whole: true, show: (v) => money(v, locale), tick: (v) => compact(v, locale),
      total: money(sum("sales"), locale), empty: t.chart.emptyOrders,
    }),
  ];
  const signups = [
    series("signups", t.chart.signups, days.map((d) => d.signups), {
      whole: true, show: count(c.stores, locale), tick: (v) => num(v, locale),
      total: plural(sum("signups"), c.stores, locale), empty: t.chart.emptySignups,
    }),
  ];

  return (
    <div className="grid gap-10">
      <PageHeader title={m.admin.nav.overview} sub={t.sub} />

      <Attention counts={counts} stores={attn} ctx={ctx} />

      {/* Everything in this section follows the period switch above it. */}
      <section aria-labelledby="numbers" className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h2 id="numbers" className="text-xl font-bold">
            {t.numbersTitle}
            <span className="sr-only"> · {periodLong}</span>
          </h2>
          <FilterTabs
            label={t.period.label}
            items={PERIODS.map((n) => ({ key: String(n), href: `/admin?p=${n}`, label: t.period.short[String(n)], current: n === p }))}
          />
        </div>
        <KpiGrid k={k} mrr={mrr} ctx={ctx} label={f("{a} · {b}", { a: t.numbersTitle, b: periodLong })} />
        <div className="grid lg:grid-cols-3 gap-3 sm:gap-4 items-start">
          <div className="lg:col-span-2 min-w-0">
            <DayChart title={t.chart.title} caption={periodLong} dayShort={dayShort} dayLong={dayLong} series={ordersSales} />
          </div>
          <DayChart title={t.chart.signups} caption={periodLong} dayShort={dayShort} dayLong={dayLong} series={signups} size="sm" />
        </div>
      </section>

      <div className="grid lg:grid-cols-2 gap-10 lg:gap-6 items-start">
        <TopStores rows={top} platformSales={k.sales} period={periodLong} ctx={ctx} />
        <Feed rows={events} ctx={ctx} />
      </div>
    </div>
  );
}

function renderTime() {
  return Date.now();
}

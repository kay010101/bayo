import type { Metadata } from "next";
import Link from "next/link";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/i18n/config";
import { count as plural, f, money, num, type CountForms } from "@/i18n/format";
import { messagesFor } from "@/i18n/messages";
import { getI18n } from "@/i18n/server";
import { requireStore } from "@/lib/auth";
import { sql } from "@/lib/db";
import { displayPhone } from "@/lib/iraq";
import { planFeatures } from "@/lib/plan";
import { ProLock } from "../_ui/ProLock";
import { PageHeader, pill, pillRow } from "../_ui/kit";
import { CartsList, type CartCoupon, type CartRow } from "./CartsList";
import { cartStats, listDrafts } from "./data";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.dashboard.carts.title };
}

type CouponRow = { code: string; kind: "percent" | "fixed"; value: number; min_subtotal: number };

export default async function CartsPage({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  // Owner and staff: following up on carts is day-to-day selling work.
  const { store, role } = await requireStore();
  const { m, locale } = await getI18n();
  const t = m.dashboard.carts;
  const owner = role === "owner";
  const count = (forms: CountForms, n: number) => plural(n, forms, locale);
  const header = <PageHeader title={t.title} sub={t.intro} />;

  // ---- Basic: their own numbers, no names or phones.
  if (!planFeatures(store).abandonedCarts) {
    const stats = await cartStats(store.id);
    const body =
      stats.open_count > 0 ? f(t.lock.body, { carts: count(t.carts, stats.open_count), value: money(stats.open_value, locale) }) : t.lock.bodyNone;
    return (
      <div className="grid gap-6">
        {header}
        <ProLock
          title={t.lock.title}
          body={owner ? body : `${body} ${t.lock.staffNote}`}
          cta={owner ? t.lock.cta : t.lock.ctaStaff}
          href={owner ? undefined : "/dashboard"}
        />
      </div>
    );
  }

  const tab = (await searchParams).s === "recovered" ? "recovered" : "open";
  const [stats, drafts, coupons] = await Promise.all([
    cartStats(store.id),
    listDrafts(store.id, tab === "recovered"),
    sql<CouponRow[]>`
      select code, kind, value, min_subtotal from coupons
      where store_id = ${store.id} and active and (expires_at is null or expires_at > now())
        and (max_uses is null or used < max_uses)
      order by created_at desc limit 20`,
  ]);

  // The WhatsApp message goes to the shopper: it is written in the store's default language, not the dashboard's.
  const wl: Locale = isLocale(store.default_lang) ? store.default_lang : DEFAULT_LOCALE;
  const w = messagesFor(wl).dashboard.carts.wa;
  const wsep = messagesFor(wl).merchant.listSep;
  const sep = m.merchant.listSep;
  const base = `${(process.env.APP_URL ?? "").replace(/\/$/, "")}/s/${store.slug}/cart`;

  const ago = (min: number) =>
    min < 60
      ? count(t.ago.minutes, Math.max(1, min))
      : min < 48 * 60
        ? count(t.ago.hours, Math.floor(min / 60))
        : count(t.ago.days, Math.floor(min / (24 * 60)));

  const rows: CartRow[] = drafts.map((d) => {
    const items = Array.isArray(d.items) ? d.items : [];
    // "Shirt (Red، L)": the product name with its chosen options.
    const itemName = (i: (typeof items)[number], s: string) => {
      const ch = i.choices && typeof i.choices === "object" ? Object.values(i.choices) : [];
      return `${i.name}${ch.length ? ` (${ch.join(s)})` : ""}`;
    };
    const shown = items.slice(0, 2).map((i) => `${itemName(i, sep)} × ${num(i.qty, locale)}`);
    const before = [
      d.name ? f(w.hello, { name: d.name }) : w.helloNoName,
      f(w.intro, { store: store.name }),
      ...items.map((i) => f(w.line, { item: itemName(i, wsep), qty: num(i.qty, wl) })),
      f(w.total, { total: money(d.subtotal, wl) }),
      f(w.link, { link: `${base}?restore=${d.token}` }),
    ].join("\n");
    return {
      id: d.id,
      name: d.name,
      phone: d.phone,
      phoneText: displayPhone(d.phone),
      gov: d.governorate ? (m.common.governorates[d.governorate] ?? d.governorate) : "",
      items: shown.join(sep) + (items.length > 2 ? ` ${f(t.more, { n: num(items.length - 2, locale) })}` : ""),
      value: money(d.subtotal, locale),
      subtotal: d.subtotal,
      ago: ago(d.idle_min),
      status: d.order_ref ? "recovered" : d.contacted_at ? "contacted" : "new",
      orderRef: d.order_ref,
      message: { before, after: w.thanks },
    };
  });

  const couponList: CartCoupon[] = coupons.map((c) => ({
    code: c.code,
    min: c.min_subtotal,
    label: `${c.code} · ${c.kind === "percent" ? `${num(c.value, locale)}%` : money(c.value, locale)}`,
    line: f(w.coupon, { code: c.code, value: c.kind === "percent" ? `${num(c.value, wl)}%` : money(c.value, wl) }),
  }));

  const tiles = [
    { key: "week", label: t.weekValue, value: money(stats.week_value, locale), hint: count(t.weekCount, stats.week_count) },
    {
      key: "recovered",
      label: t.recovered,
      value: num(stats.recovered_count, locale),
      hint: stats.recovered_count > 0 ? f(t.recoveredValue, { amount: money(stats.recovered_value, locale) }) : undefined,
    },
  ];

  return (
    <div className="grid gap-6 md:gap-8">
      {header}

      <div role="group" aria-label={t.statsLabel} className="grid grid-cols-2 gap-3">
        {tiles.map((s) => (
          <div key={s.key} className="panel p-4 md:p-5 min-w-0 flex flex-col">
            <div className="text-sm text-muted leading-snug">{s.label}</div>
            <div className="mt-auto pt-2 text-xl md:text-2xl font-bold leading-tight tabular-nums [overflow-wrap:anywhere]">{s.value}</div>
            {s.hint && <div className="mt-1 text-xs text-muted leading-snug">{s.hint}</div>}
          </div>
        ))}
      </div>

      <section aria-labelledby="carts-list" className="grid gap-4">
        <h2 id="carts-list" className="sr-only">
          {t.title}
        </h2>
        <nav aria-label={t.tabsLabel} className={pillRow}>
          {(["open", "recovered"] as const).map((k) => (
            <Link
              key={k}
              href={k === "open" ? "/dashboard/carts" : "/dashboard/carts?s=recovered"}
              scroll={false}
              replace
              aria-current={tab === k ? "page" : undefined}
              className={pill(tab === k)}
            >
              {t.tabs[k]}
              {k === "open" && stats.open_count > 0 && <span className="tabular-nums opacity-70">{num(stats.open_count, locale)}</span>}
            </Link>
          ))}
        </nav>
        <CartsList key={tab} tab={tab} rows={rows} coupons={couponList} />
        <p className="text-xs text-muted leading-relaxed">{t.note}</p>
      </section>
    </div>
  );
}

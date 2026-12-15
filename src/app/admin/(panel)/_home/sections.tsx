import Link from "next/link";
import type { Locale } from "@/i18n/config";
import { count, dateFmt, f, money, num, type CountForms } from "@/i18n/format";
import type { Messages } from "@/i18n/messages";
import { storeAccess } from "@/lib/platform";
import { badgeCls, iconProps, rowLink, TONES, type Tone } from "../../tones";
import { Empty, plural, SectionHead, StoreBadge } from "../../ui";
import { ago, change, pctText } from "./fmt";
import { Live } from "./Live";
import type { AttnCounts, AttnKind, AttnStore, FeedRow, Kpis, TopStore } from "./queries";

type Ctx = { m: Messages; locale: Locale; now: number };

const ICON = {
  receipt: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3",
  clock: "M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z",
  hourglass: "M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9",
  box: "M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8",
  pause: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM10 9v6M14 9v6",
  card: "M3 6h18v12H3zM3 10h18M15 15l3-3M18 15l-3-3",
  shield: "M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM12 9v4M12 16h0",
  store: "M4 9 5.5 4h13L20 9M4 9v11h16V9M4 9h16M9 20v-6h6v6",
  bag: "M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2",
  inbox: "M4 13h4l2 3h4l2-3h4M5.5 5h13L20 13v6H4v-6z",
  coins: "M3 7h18v10H3zM3 11h18M7 15h3",
  log: "M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z",
  check: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12.5l2.7 2.7L16 9.8",
  arrowUp: "M12 19V5M6 11l6-6 6 6",
  arrowDown: "M12 5v14M6 13l6 6 6-6",
  chevron: "M9 6l6 6-6 6",
  wa: "M4 20l1.3-4A8 8 0 1 1 8.2 19zM9.5 9.5c0 2.5 2.5 5 5 5",
} as const;

function Icon({ d, className = "w-5 h-5" }: { d: string; className?: string }) {
  return (
    <svg {...iconProps} className={className}>
      <path d={d} />
    </svg>
  );
}

/** A quiet text link with a chevron that points with the reading direction. */
function More({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1 min-h-11 text-sm font-medium text-bayo underline decoration-transparent hover:decoration-current underline-offset-4 transition-[text-decoration-color] duration-(--dur-fast) motion-reduce:transition-none"
    >
      {children}
      <Icon d={ICON.chevron} className="w-4 h-4 rtl:-scale-x-100" />
    </Link>
  );
}

/* ------------------------------------------------------------------ KPI tiles */

type Tile = { label: string; value: string; cur?: number; prev?: number; prevText?: string; foot?: string; featured?: boolean; wide?: boolean };

function Delta({ cur, prev, prevText, ctx, featured }: { cur: number; prev: number; prevText: string; ctx: Ctx; featured?: boolean }) {
  const t = ctx.m.admin.home.delta;
  const c = change(cur, prev);
  const tone: Tone = c.dir === "up" ? "good" : c.dir === "down" ? "bad" : c.dir === "fresh" ? "info" : "neutral";
  const word =
    c.dir === "up" ? f(t.up, { pct: pctText(c.pct, ctx.locale) })
    : c.dir === "down" ? f(t.down, { pct: pctText(c.pct, ctx.locale) })
    : c.dir === "fresh" ? t.fresh
    : t.same;
  return (
    <div className="mt-auto pt-3 flex flex-wrap items-center gap-x-2 gap-y-1">
      {/* Words carry the direction; the colour and arrow repeat it. */}
      <span className={`${badgeCls} ${TONES[tone]}`} aria-hidden>
        {c.dir === "up" && <Icon d={ICON.arrowUp} className="w-3.5 h-3.5" />}
        {c.dir === "down" && <Icon d={ICON.arrowDown} className="w-3.5 h-3.5" />}
        <span className="tabular-nums">{word}</span>
      </span>
      <span className={`text-xs tabular-nums ${featured ? "opacity-80" : "text-muted"}`} aria-hidden>
        {f(t.prev, { value: prevText })}
      </span>
      <span className="sr-only">{f(t.sr, { change: word, prev: prevText })}</span>
    </div>
  );
}

function KpiTile({ tile, ctx }: { tile: Tile; ctx: Ctx }) {
  const { label, value, cur, prev, prevText, foot, featured, wide } = tile;
  return (
    <div
      className={`rounded-[28px] p-5 sm:p-6 flex flex-col min-w-0 ${wide ? "col-span-2" : ""} ${
        featured ? "bg-ink text-paper dark:bg-chip dark:text-ink shadow-soft" : "panel"
      }`}
    >
      <p className={`text-sm ${featured ? "opacity-80" : "text-muted"}`}>{label}</p>
      {/* Big standalone numbers keep proportional figures; tabular only where numbers stack in columns. */}
      <p className={`mt-2 font-bold display leading-none whitespace-nowrap ${featured ? "text-3xl sm:text-4xl" : wide ? "text-2xl sm:text-3xl" : "text-2xl sm:text-[1.75rem]"}`}>
        {value}
      </p>
      {foot && <p className={`mt-2 text-xs text-pretty ${featured ? "opacity-80" : "text-muted"}`}>{foot}</p>}
      {cur != null && prev != null && prevText != null && <Delta cur={cur} prev={prev} prevText={prevText} ctx={ctx} featured={featured} />}
    </div>
  );
}

export function KpiGrid({ k, mrr, ctx, label }: { k: Kpis; mrr: number; ctx: Ctx; label: string }) {
  const { m, locale } = ctx;
  const t = m.admin.home.kpi;
  const n = (v: number) => num(v, locale);
  const $ = (v: number) => money(v, locale);
  const plans = m.common.plans;
  const tiles: Tile[] = [
    { label: t.sales, value: $(k.sales), cur: k.sales, prev: k.sales_prev, prevText: $(k.sales_prev), foot: m.admin.overview.gmvSub, featured: true, wide: true },
    { label: t.orders, value: n(k.orders), cur: k.orders, prev: k.orders_prev, prevText: n(k.orders_prev) },
    { label: t.active, value: n(k.active), cur: k.active, prev: k.active_prev, prevText: n(k.active_prev) },
    { label: t.income, value: $(k.income), cur: k.income, prev: k.income_prev, prevText: $(k.income_prev), foot: f(t.incomeFoot, { mrr: $(mrr) }), wide: true },
    { label: t.newStores, value: n(k.new_stores), cur: k.new_stores, prev: k.new_stores_prev, prevText: n(k.new_stores_prev) },
    {
      label: t.subscribers,
      value: n(k.basic + k.pro),
      foot: f(t.subscribersFoot, { basic: `${n(k.basic)} ${plans.basic}`, pro: `${n(k.pro)} ${plans.pro}`, trial: n(k.trial) }),
    },
  ];
  return (
    <div role="group" aria-label={label} className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      {tiles.map((tile) => (
        <KpiTile key={tile.label} tile={tile} ctx={ctx} />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ Needs your attention */

type Item = {
  key: string;
  tone: Tone;
  icon: string;
  title: string;
  meta?: string;
  href?: string;
  cta?: string;
  stores?: AttnStore[];
  total: number;
  kind?: AttnKind;
};

/** "3 متاجر …" / "متجرين …": the counted sentence in the right Arabic form (see count()). */
const Q = (n: number, forms: CountForms, locale: Locale) => count(n, forms, locale);

export function Attention({ counts, stores, ctx }: { counts: AttnCounts; stores: AttnStore[]; ctx: Ctx }) {
  const { m, locale, now } = ctx;
  const t = m.admin.home.attention;
  const of = (kind: AttnKind) => stores.filter((s) => s.kind === kind);
  const group = (kind: AttnKind, tone: Tone, icon: string, forms: CountForms, href?: string): Item | null => {
    const list = of(kind);
    if (!list.length) return null;
    const total = list[0].total;
    return { key: kind, kind, tone, icon, title: Q(total, forms, locale), stores: list, total, href, cta: href ? t.seeAll : undefined };
  };
  const items = [
    counts.receipts > 0 && {
      key: "receipts", tone: "warn" as Tone, icon: ICON.receipt, total: counts.receipts,
      title: Q(counts.receipts, t.receipts, locale),
      meta: counts.oldest ? f(t.receiptsMeta, { ago: ago(counts.oldest, now, m.admin.home.feed.ago, locale) }) : undefined,
      href: "/admin/requests", cta: t.review,
    },
    counts.failed_logins > 0 && {
      key: "logins", tone: "bad" as Tone, icon: ICON.shield, total: counts.failed_logins,
      title: Q(counts.failed_logins, t.failedLogins, locale), href: "/admin/activity?a=failed", cta: t.seeLog,
    },
    counts.failed_pay > 0 && {
      key: "failedPay", tone: "bad" as Tone, icon: ICON.card, total: counts.failed_pay,
      title: Q(counts.failed_pay, t.failedPay, locale), href: "/admin/requests", cta: t.seeAll,
    },
    group("ending", "warn", ICON.hourglass, t.ending, "/admin/stores?f=ending"),
    group("ended", "warn", ICON.clock, t.ended, "/admin/stores?f=expired"),
    group("suspended", "bad", ICON.pause, t.suspended, "/admin/stores?f=suspended"),
    group("empty", "info", ICON.box, t.empty, "/admin/stores?f=noproducts"),
  ].filter(Boolean) as Item[];

  return (
    <section aria-labelledby="attn" className="grid gap-4">
      <SectionHead id="attn" title={t.title} />
      {items.length === 0 ? (
        <div className="panel px-5 py-5 flex items-center gap-4">
          <span className={`grid place-items-center w-11 h-11 shrink-0 rounded-full ${TONES.good}`} aria-hidden>
            <Icon d={ICON.check} className="w-6 h-6" />
          </span>
          <div>
            <p className="font-semibold text-lg leading-tight">{t.allGood}</p>
            <p className="text-sm text-muted">{t.allGoodSub}</p>
          </div>
        </div>
      ) : (
        <ul className="panel divide-y divide-line">
          {items.map((it) => (
            <li key={it.key} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3.5 px-4 sm:px-5 py-3.5">
              <span className={`mt-0.5 grid place-items-center w-10 h-10 rounded-full ${TONES[it.tone]}`} aria-hidden>
                <Icon d={it.icon} />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-x-4">
                  <p className="font-semibold py-2 text-pretty">{it.title}</p>
                  {it.href && it.cta && (
                    <Link href={it.href} className="btn btn-sm btn-quiet min-h-11 shrink-0 active:scale-[0.98] motion-reduce:active:scale-100">
                      {it.cta}
                      <Icon d={ICON.chevron} className="w-4 h-4 rtl:-scale-x-100" />
                    </Link>
                  )}
                </div>
                {it.meta && <p className="-mt-1 text-sm text-muted">{it.meta}</p>}
                {it.stores && <StoreRows stores={it.stores} total={it.total} kind={it.kind!} href={it.href} ctx={ctx} />}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function StoreRows({ stores, total, kind, href: allHref, ctx }: { stores: AttnStore[]; total: number; kind: AttnKind; href?: string; ctx: Ctx }) {
  const { m, locale, now } = ctx;
  const t = m.admin.home.attention;
  const agoT = m.admin.home.feed.ago;
  const meta = (s: AttnStore) => {
    const a = storeAccess(s);
    if (kind === "ending") return a.state === "open" && a.daysLeft != null ? f(t.left, { days: plural(a.daysLeft, m.admin.count.days, locale) }) : "";
    if (kind === "ended") return "endsAt" in a && a.endsAt ? f(t.endedAgo, { ago: ago(a.endsAt, now, agoT, locale) }) : "";
    if (kind === "empty") return f(t.joinedAgo, { ago: ago(s.created_at, now, agoT, locale) });
    return s.suspended_reason;
  };
  const wa = (s: AttnStore) => {
    if (!s.phone || kind === "suspended") return null;
    const vars = { owner: s.owner ?? "", store: s.name };
    const text =
      kind === "ending" ? f(s.plan === "trial" ? m.admin.overview.waTrial : m.admin.overview.waPlan, vars)
      : kind === "ended" ? f(t.waEnded, vars)
      : f(t.waEmpty, vars);
    return `https://wa.me/${s.phone}?text=${encodeURIComponent(text)}`;
  };
  return (
    <ul className="mt-1.5 grid">
      {stores.map((s) => {
        const href = wa(s);
        const line = meta(s);
        return (
          <li key={s.id} className="flex items-center gap-x-3 min-h-11 border-t border-line/60 first:border-t-0">
            <div className="min-w-0 flex-1 flex flex-wrap items-baseline gap-x-2">
              <Link href={`/admin/stores/${s.id}`} className={`inline-flex items-center min-h-11 min-w-0 max-w-full text-sm ${rowLink}`}>
                <span className="truncate">{s.name}</span>
              </Link>
              {line && <span className="text-xs text-muted tabular-nums truncate">{line}</span>}
            </div>
            {href && (
              <a
                href={href}
                target="_blank"
                rel="noopener"
                title={f(t.whatsapp, { store: s.name })}
                className="grid place-items-center w-11 h-11 shrink-0 rounded-full text-muted hover:text-ink hover:bg-chip active:scale-[0.96] transition-[background-color,color,scale] duration-(--dur-fast) motion-reduce:transition-none motion-reduce:active:scale-100"
              >
                <Icon d={ICON.wa} className="w-[18px] h-[18px]" />
                <span className="sr-only">
                  {f(t.whatsapp, { store: s.name })} {m.admin.newTab}
                </span>
              </a>
            )}
          </li>
        );
      })}
      {total > stores.length && (
        <li className="text-xs tabular-nums">
          {/* "+N more" opens the stores list filtered to this same group. */}
          {allHref ? (
            <Link href={allHref} className={`inline-flex items-center min-h-11 text-bayo font-medium ${rowLink}`}>{f(t.more, { n: num(total - stores.length, locale) })}</Link>
          ) : (
            <span className="inline-block pt-1 text-muted">{f(t.more, { n: num(total - stores.length, locale) })}</span>
          )}
        </li>
      )}
    </ul>
  );
}

/* ------------------------------------------------------------------ Top stores */

export function TopStores({ rows, platformSales, period, ctx }: { rows: TopStore[]; platformSales: number; period: string; ctx: Ctx }) {
  const { m, locale } = ctx;
  const t = m.admin.home.top;
  const best = Math.max(1, ...rows.map((r) => r.sales));
  return (
    <section aria-labelledby="top" className="grid gap-4 content-start min-w-0">
      <SectionHead id="top" title={t.title}>
        <span className="text-sm text-muted">{f(t.sub, { period })}</span>
      </SectionHead>
      {rows.length === 0 ? (
        <Empty icon="inbox">{t.empty}</Empty>
      ) : (
        <ol className="panel divide-y divide-line">
          {rows.map((r, i) => {
            const share = platformSales > 0 ? (r.sales / platformSales) * 100 : 0;
            return (
              <li key={r.id} className="grid grid-cols-[1.75rem_minmax(0,1fr)_auto] items-start gap-x-3 px-4 sm:px-5 py-3.5">
                <span className="pt-3 text-sm font-semibold text-muted tabular-nums text-center">
                  <span aria-hidden>{num(i + 1, locale)}</span>
                  <span className="sr-only">{f(t.rank, { n: num(i + 1, locale) })}</span>
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2.5">
                    <Link href={`/admin/stores/${r.id}`} className={`inline-flex items-center min-h-11 min-w-0 max-w-full ${rowLink}`}>
                      <span className="truncate">{r.name}</span>
                    </Link>
                    <StoreBadge store={r} />
                  </div>
                  <p className="-mt-1 text-xs text-muted tabular-nums">
                    {plural(r.orders, m.admin.count.orders, locale)} · {plural(r.visits, t.visits, locale)}
                  </p>
                </div>
                <span className="pt-2.5 font-bold whitespace-nowrap tabular-nums">{money(r.sales, locale)}</span>
                {/* Each store's sales against the best seller: the ranking at a glance; the share is in words beside it. */}
                <div className="col-start-2 col-span-2 mt-2 flex items-center gap-3">
                  <div className="h-1.5 flex-1 rounded-full bg-chip overflow-hidden" aria-hidden>
                    <div className="h-full rounded-full bg-bayo" style={{ width: `${Math.max(2, (r.sales / best) * 100)}%` }} />
                  </div>
                  <span className="text-xs text-muted tabular-nums whitespace-nowrap">{f(t.share, { pct: pctText(share, locale) })}</span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      <div className="-mt-2">
        <More href="/admin/stores">{m.admin.overview.allStoresLink}</More>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ Live feed */

export function Feed({ rows, ctx }: { rows: FeedRow[]; ctx: Ctx }) {
  const { m, locale, now } = ctx;
  const t = m.admin.home.feed;
  const full = dateFmt(locale, { dateStyle: "medium", timeStyle: "short" });
  const plan = (p: string) => m.common.plans[p] ?? p;
  const sep = " · ";

  const view = (r: FeedRow): { icon: string; tone?: Tone; title: string; detail: React.ReactNode; href: string } => {
    const months = r.months ? plural(r.months, m.admin.count.months, locale) : "";
    const amount = r.amount != null ? money(r.amount, locale) : "";
    switch (r.kind) {
      case "signup":
        return { icon: ICON.store, title: t.signup, detail: r.store, href: `/admin/stores/${r.store_id}` };
      case "order":
        return {
          icon: ICON.bag,
          title: t.order,
          detail: (
            <>
              {r.store}
              {sep}
              <span className="font-medium text-ink">{amount}</span>
              {sep}
              <bdi dir="ltr">{r.a}</bdi>
            </>
          ),
          href: `/admin/orders?q=${encodeURIComponent(r.a)}`,
        };
      case "request":
        return {
          icon: ICON.inbox,
          tone: r.b === "pending" ? "warn" : undefined,
          title: `${t.request} ${plan(r.a)}`,
          detail: [r.store, months, amount, r.b !== "pending" ? m.admin.requests.status[r.b] ?? r.b : ""].filter(Boolean).join(sep),
          href: "/admin/requests",
        };
      case "payment":
        return {
          icon: ICON.coins,
          tone: "good",
          title: t.payment,
          detail: [r.store, `${plan(r.a)} · ${months}`, amount, m.admin.methods[r.b] ?? r.b].filter(Boolean).join(sep),
          href: "/admin/payments",
        };
      default: {
        const failed = r.a === "login_failed" || r.a === "merchant_login_failed";
        const action = m.admin.audit[r.a] ?? r.a;
        const x = m.admin.fixes;
        return {
          icon: failed ? ICON.shield : ICON.log,
          tone: failed ? "bad" : undefined,
          // A burst of failed sign-ins is one row: "7 محاولات دخول فاشلة".
          title: failed ? count(r.n || 1, r.a === "login_failed" ? x.feedFailed : x.feedFailedMerchant, locale) : `${r.b || m.admin.activity.unknown} ${action}`,
          detail: failed ? <bdi dir="ltr">{r.target}</bdi> : r.store || (r.store_id ? "" : r.a === "delete_store" ? m.admin.activity.deletedStore : ""),
          href: r.store_id ? `/admin/stores/${r.store_id}` : failed ? "/admin/activity?a=failed" : "/admin/activity",
        };
      }
    }
  };

  return (
    <section aria-labelledby="feed" className="grid gap-4 content-start min-w-0">
      <SectionHead id="feed" title={t.title}>
        <Live label={t.live} hint={t.liveHint} />
      </SectionHead>
      {rows.length === 0 ? (
        <Empty icon="clock">{t.empty}</Empty>
      ) : (
        <ul className="panel divide-y divide-line overflow-hidden">
          {rows.map((r) => {
            const v = view(r);
            const at = new Date(r.ts);
            return (
              <li key={`${r.kind}-${r.id}`}>
                <Link
                  href={v.href}
                  className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 px-4 sm:px-5 py-3 min-h-16 transition-colors duration-(--dur-fast) hover:bg-chip/50 focus-visible:-outline-offset-2 motion-reduce:transition-none"
                >
                  <span className={`grid place-items-center w-9 h-9 rounded-full ${v.tone ? TONES[v.tone] : "bg-chip text-muted"}`} aria-hidden>
                    <Icon d={v.icon} className="w-[18px] h-[18px]" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold truncate">{v.title}</span>
                    {v.detail && <span className="block text-xs text-muted truncate tabular-nums">{v.detail}</span>}
                  </span>
                  <time dateTime={at.toISOString()} title={full.format(at)} className="self-start pt-0.5 text-xs text-muted whitespace-nowrap">
                    {ago(at, now, t.ago, locale)}
                  </time>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <div className="-mt-2">
        <More href="/admin/activity">{t.all}</More>
      </div>
    </section>
  );
}

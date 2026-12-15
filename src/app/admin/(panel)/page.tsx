import type { Metadata } from "next";
import Link from "next/link";
import { dateFmt, f, money, num } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { sql, type Store } from "@/lib/db";
import { displayPhone } from "@/lib/iraq";
import { getSettings } from "@/lib/platform";
import { iconProps, rowLink } from "../tones";
import { DailyBars, Empty, PageHeader, SectionHead, Stat, StoreBadge } from "../ui";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.admin.nav.overview };
}

type Row = Store & { phone: string; owner: string };

async function daily(table: "stores" | "orders") {
  const rows = await sql<{ day: string; n: number }[]>`
    select to_char(d, 'YYYY-MM-DD') as day,
           (select count(*)::int from ${sql(table)} t
             where (t.created_at at time zone 'Asia/Baghdad')::date = d) as n
    from generate_series((now() at time zone 'Asia/Baghdad')::date - 29, (now() at time zone 'Asia/Baghdad')::date, interval '1 day') d`;
  return rows;
}

export default async function Overview() {
  const [settings, { m, locale }] = await Promise.all([getSettings(), getI18n()]);
  const t = m.admin.overview;
  const n = (v: number) => num(v, locale);
  const fmtDate = dateFmt(locale);
  const [[c], [o], [rev], signups, orders, followUp, recent] = await Promise.all([
    sql<{ total: number; trial: number; paid_basic: number; paid_pro: number; expired: number; suspended: number; new7: number }[]>`
      select count(*)::int as total,
        count(*) filter (where status = 'active' and plan = 'trial' and trial_ends_at > now())::int as trial,
        count(*) filter (where status = 'active' and plan = 'basic' and (plan_ends_at is null or plan_ends_at > now()))::int as paid_basic,
        count(*) filter (where status = 'active' and plan = 'pro' and (plan_ends_at is null or plan_ends_at > now()))::int as paid_pro,
        count(*) filter (where status = 'active' and ((plan = 'trial' and trial_ends_at <= now()) or (plan <> 'trial' and plan_ends_at <= now())))::int as expired,
        count(*) filter (where status = 'suspended')::int as suspended,
        count(*) filter (where created_at > now() - interval '7 days')::int as new7
      from stores`,
    sql<{ today: number; d30: number; gmv30: number }[]>`
      select count(*) filter (where (created_at at time zone 'Asia/Baghdad')::date = (now() at time zone 'Asia/Baghdad')::date)::int as today,
        count(*) filter (where created_at > now() - interval '30 days')::int as d30,
        coalesce(sum(total) filter (where created_at > now() - interval '30 days' and status <> 'cancelled'), 0)::bigint as gmv30
      from orders`,
    sql<{ month: number }[]>`
      select coalesce(sum(amount), 0)::bigint as month from subscription_payments
      where date_trunc('month', paid_at at time zone 'Asia/Baghdad') = date_trunc('month', now() at time zone 'Asia/Baghdad')`,
    daily("stores"),
    daily("orders"),
    sql<Row[]>`
      select s.*, u.phone, u.name as owner from stores s left join users u on u.store_id = s.id and u.role = 'owner'
      where s.status = 'active' and (
        (s.plan = 'trial' and s.trial_ends_at between now() - interval '3 days' and now() + interval '3 days') or
        (s.plan <> 'trial' and s.plan_ends_at between now() - interval '3 days' and now() + interval '3 days'))
      order by coalesce(case when s.plan = 'trial' then s.trial_ends_at else s.plan_ends_at end, now())
      limit 12`,
    sql<Row[]>`
      select s.*, u.phone, u.name as owner from stores s left join users u on u.store_id = s.id and u.role = 'owner'
      order by s.created_at desc limit 6`,
  ]);

  const mrr = c.paid_basic * settings.price_basic + c.paid_pro * settings.price_pro;

  const waIcon = (
    <svg {...iconProps} className="w-[18px] h-[18px]">
      <path d="M4 20l1.3-4A8 8 0 1 1 8.2 19z" />
      <path d="M9.5 9.5c0 2.5 2.5 5 5 5" />
    </svg>
  );

  return (
    <div className="grid gap-10">
      <PageHeader title={t.title} sub={t.sub} />

      {/* Money is the headline (dark tile), platform counts follow; two rows of four columns with nothing left over. */}
      <section aria-label={t.statsLabel} className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Stat featured wide label={t.mrr} value={money(mrr, locale)} sub={f(t.received, { amount: money(Number(rev.month), locale) })} />
        <Stat label={t.subscribers} value={n(c.paid_basic + c.paid_pro)} sub={`${n(c.paid_basic)} ${m.common.plans.basic} · ${n(c.paid_pro)} ${m.common.plans.pro}`} />
        <Stat label={t.inTrial} value={n(c.trial)} sub={f(t.trialSub, { expired: n(c.expired), suspended: n(c.suspended) })} />
        <Stat label={t.allStores} value={n(c.total)} sub={f(t.newThisWeek, { n: n(c.new7) })} />
        <Stat label={t.ordersToday} value={n(o.today)} sub={f(t.orders30, { n: n(o.d30) })} />
        <Stat wide label={t.gmv} value={money(Number(o.gmv30), locale)} sub={t.gmvSub} />
      </section>

      <section aria-label={`${t.chartSignups} · ${t.chartOrders}`} className="grid lg:grid-cols-2 gap-3 sm:gap-4">
        <DailyBars title={t.chartSignups} data={signups} unit={m.admin.count.stores} />
        <DailyBars title={t.chartOrders} data={orders} unit={m.admin.count.orders} />
      </section>

      <section aria-labelledby="follow">
        <SectionHead id="follow" title={t.followTitle}>
          <span className="text-sm text-muted">{t.followSub}</span>
        </SectionHead>
        <div className="mt-4">
          {followUp.length === 0 ? (
            <Empty icon="check">{t.followEmpty}</Empty>
          ) : (
            <ul className="panel divide-y divide-line">
              {followUp.map((s) => {
                // Written in the admin's current language (Iraqi Arabic by default).
                const msg = f(s.plan === "trial" ? t.waTrial : t.waPlan, { owner: s.owner ?? "", store: s.name });
                return (
                  <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 sm:px-5 py-3">
                    <div className="min-w-0 flex-1 basis-56">
                      <div className="flex flex-wrap items-center gap-x-3">
                        <Link href={`/admin/stores/${s.id}`} className={`inline-flex items-center min-h-11 min-w-0 truncate ${rowLink}`}>
                          {s.name}
                        </Link>
                        <StoreBadge store={s} />
                      </div>
                      {(s.owner || s.phone) && (
                        <p className="-mt-1 pb-1 text-sm text-muted">
                          {s.owner}
                          {s.owner && s.phone && " · "}
                          {s.phone && <span dir="ltr" className="tabular-nums">{displayPhone(s.phone)}</span>}
                        </p>
                      )}
                    </div>
                    {s.phone && (
                      <a href={`https://wa.me/${s.phone}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener" className="btn btn-sm btn-quiet min-h-11 ms-auto active:scale-[0.98] motion-reduce:active:scale-100">
                        {waIcon}
                        {t.whatsapp}
                        <span className="sr-only"> {m.admin.newTab}</span>
                      </a>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      <section aria-labelledby="recent">
        <SectionHead id="recent" title={t.recentTitle}>
          <Link href="/admin/stores" className="inline-flex items-center gap-1 min-h-11 text-sm font-medium text-bayo underline decoration-transparent hover:decoration-current underline-offset-4 transition-[text-decoration-color] duration-(--dur-fast)">
            {t.allStoresLink}
            <svg {...iconProps} className="w-4 h-4 rtl:-scale-x-100">
              <path d="M9 6l6 6-6 6" />
            </svg>
          </Link>
        </SectionHead>
        <ul className="mt-4 panel divide-y divide-line overflow-hidden">
          {recent.map((s) => (
            <li key={s.id}>
              <Link href={`/admin/stores/${s.id}`} className="grid grid-cols-[1fr_auto] sm:flex sm:flex-wrap items-center gap-x-4 gap-y-1 px-4 sm:px-5 py-3.5 transition-colors duration-(--dur-fast) hover:bg-chip/50 focus-visible:-outline-offset-2 motion-reduce:transition-none">
                <span className="min-w-0">
                  <span className="block font-semibold truncate">{s.name}</span>
                  <span className="block text-xs text-muted truncate"><bdi dir="ltr">/s/{s.slug}</bdi></span>
                </span>
                <span className="justify-self-end"><StoreBadge store={s} /></span>
                <span className="sm:ms-auto text-xs sm:text-sm text-muted tabular-nums col-span-2">{fmtDate.format(new Date(s.created_at))}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

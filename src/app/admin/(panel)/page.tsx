import type { Metadata } from "next";
import Link from "next/link";
import { dateFmt, f, money, num } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { sql, type Store } from "@/lib/db";
import { displayPhone } from "@/lib/iraq";
import { getSettings } from "@/lib/platform";
import { DailyBars, Empty, Stat, StoreBadge } from "../ui";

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

  return (
    <div className="grid gap-8">
      <header>
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <p className="text-muted mt-1">{t.sub}</p>
      </header>

      <section aria-label={t.statsLabel} className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat label={t.allStores} value={n(c.total)} sub={f(t.newThisWeek, { n: n(c.new7) })} />
        <Stat label={t.subscribers} value={n(c.paid_basic + c.paid_pro)} sub={`${n(c.paid_basic)} ${m.common.plans.basic} · ${n(c.paid_pro)} ${m.common.plans.pro}`} />
        <Stat label={t.inTrial} value={n(c.trial)} sub={f(t.trialSub, { expired: n(c.expired), suspended: n(c.suspended) })} />
        <Stat label={t.mrr} value={money(mrr, locale)} sub={f(t.received, { amount: money(Number(rev.month), locale) })} />
        <Stat label={t.ordersToday} value={n(o.today)} sub={f(t.orders30, { n: n(o.d30) })} />
        <Stat label={t.gmv} value={money(Number(o.gmv30), locale)} sub={t.gmvSub} />
      </section>

      <section aria-label={`${t.chartSignups} · ${t.chartOrders}`} className="grid lg:grid-cols-2 gap-4">
        <DailyBars title={t.chartSignups} data={signups} unit={m.admin.count.stores} />
        <DailyBars title={t.chartOrders} data={orders} unit={m.admin.count.orders} />
      </section>

      <section aria-labelledby="follow">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="follow" className="text-xl font-bold">{t.followTitle}</h2>
          <span className="text-sm text-muted">{t.followSub}</span>
        </div>
        <div className="mt-4">
          {followUp.length === 0 ? (
            <Empty>{t.followEmpty}</Empty>
          ) : (
            <ul className="panel divide-y divide-line">
              {followUp.map((s) => {
                // Written in the admin's current language (Iraqi Arabic by default).
                const msg = f(s.plan === "trial" ? t.waTrial : t.waPlan, { owner: s.owner ?? "", store: s.name });
                return (
                  <li key={s.id} className="flex flex-wrap items-center gap-3 p-4">
                    <Link href={`/admin/stores/${s.id}`} className="inline-flex items-center min-h-11 font-semibold hover:underline underline-offset-4 min-w-0 truncate">
                      {s.name}
                    </Link>
                    <StoreBadge store={s} />
                    {s.phone && <span className="text-sm text-muted" dir="ltr">{displayPhone(s.phone)}</span>}
                    {s.phone && (
                      <a href={`https://wa.me/${s.phone}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener" className="btn btn-sm btn-ghost min-h-11 ms-auto">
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
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="recent" className="text-xl font-bold">{t.recentTitle}</h2>
          <Link href="/admin/stores" className="inline-flex items-center min-h-11 text-sm font-medium text-bayo underline underline-offset-4">{t.allStoresLink}</Link>
        </div>
        <ul className="mt-4 panel divide-y divide-line">
          {recent.map((s) => (
            <li key={s.id}>
              <Link href={`/admin/stores/${s.id}`} className="flex flex-wrap items-center gap-3 p-4 hover:bg-paper/60">
                <span className="font-semibold min-w-0 truncate">{s.name}</span>
                <span className="text-sm text-muted" dir="ltr">/s/{s.slug}</span>
                <StoreBadge store={s} />
                <span className="ms-auto text-sm text-muted">{fmtDate.format(new Date(s.created_at))}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

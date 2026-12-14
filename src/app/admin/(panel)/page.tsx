import Link from "next/link";
import { sql, type Store } from "@/lib/db";
import { displayPhone, iqd } from "@/lib/iraq";
import { getSettings } from "@/lib/platform";
import { DailyBars, Empty, fmtDate, num, Stat, StoreBadge } from "../ui";

export const metadata = { title: "نظرة عامة" };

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
  const settings = await getSettings();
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
      select s.*, u.phone, u.name as owner from stores s left join users u on u.store_id = s.id
      where s.status = 'active' and (
        (s.plan = 'trial' and s.trial_ends_at between now() - interval '3 days' and now() + interval '3 days') or
        (s.plan <> 'trial' and s.plan_ends_at between now() - interval '3 days' and now() + interval '3 days'))
      order by coalesce(case when s.plan = 'trial' then s.trial_ends_at else s.plan_ends_at end, now())
      limit 12`,
    sql<Row[]>`
      select s.*, u.phone, u.name as owner from stores s left join users u on u.store_id = s.id
      order by s.created_at desc limit 6`,
  ]);

  const mrr = c.paid_basic * settings.price_basic + c.paid_pro * settings.price_pro;

  return (
    <div className="grid gap-8">
      <header>
        <h1 className="text-3xl font-bold">نظرة عامة</h1>
        <p className="text-muted mt-1">كل شي يخص المنصة بمكان واحد.</p>
      </header>

      <section aria-label="أرقام المنصة" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat label="كل المتاجر" value={num(c.total)} sub={`${num(c.new7)} جديد هذا الأسبوع`} />
        <Stat label="مشتركين" value={num(c.paid_basic + c.paid_pro)} sub={`${num(c.paid_basic)} أساسي · ${num(c.paid_pro)} برو`} />
        <Stat label="بالتجربة" value={num(c.trial)} sub={`${num(c.expired)} منتهي · ${num(c.suspended)} موقوف`} />
        <Stat label="الدخل الشهري المتوقع" value={iqd(mrr)} sub={`استلمت هذا الشهر ${iqd(Number(rev.month))}`} />
        <Stat label="طلبات اليوم" value={num(o.today)} sub={`${num(o.d30)} بآخر 30 يوم`} />
        <Stat label="مبيعات التجار (30 يوم)" value={iqd(Number(o.gmv30))} sub="بدون الطلبات الملغية" />
      </section>

      <section className="grid lg:grid-cols-2 gap-4">
        <DailyBars title="متاجر جديدة" data={signups} unit="متجر" />
        <DailyBars title="طلبات على كل المتاجر" data={orders} unit="طلب" />
      </section>

      <section aria-labelledby="follow">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="follow" className="text-xl font-bold">يحتاجون متابعة</h2>
          <span className="text-sm text-muted">تجربة أو اشتراك ينتهي أو انتهى خلال 3 أيام</span>
        </div>
        <div className="mt-4">
          {followUp.length === 0 ? (
            <Empty>ماكو أحد يحتاج متابعة هسه.</Empty>
          ) : (
            <ul className="panel divide-y divide-line">
              {followUp.map((s) => {
                const msg = `هلا ${s.owner}، معك فريق بايو 👋 متجرك «${s.name}» ${s.plan === "trial" ? "تجربته" : "اشتراكه"} قريب ينتهي. تحب نفعّلك الاشتراك حتى يبقى متجرك شغّال؟`;
                return (
                  <li key={s.id} className="flex flex-wrap items-center gap-3 p-4">
                    <Link href={`/admin/stores/${s.id}`} className="font-semibold hover:underline underline-offset-4 min-w-0 truncate">
                      {s.name}
                    </Link>
                    <StoreBadge store={s} />
                    <span className="text-sm text-muted" dir="ltr">{s.phone ? displayPhone(s.phone) : ""}</span>
                    {s.phone && (
                      <a href={`https://wa.me/${s.phone}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener" className="btn btn-sm btn-ghost ms-auto">
                        راسله واتساب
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
          <h2 id="recent" className="text-xl font-bold">آخر المتاجر</h2>
          <Link href="/admin/stores" className="text-sm font-medium text-bayo hover:underline underline-offset-4">كل المتاجر</Link>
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

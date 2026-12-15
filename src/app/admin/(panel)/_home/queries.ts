import { sql, type Store } from "@/lib/db";

/**
 * Data for the admin home. Every function is one SQL statement, so the page runs them in one Promise.all.
 *
 * Periods: "the last p days" are p Baghdad calendar days ending today (today included, still running).
 * The previous period is the same stretch of time exactly p days earlier, cut at the same clock time,
 * so a half-finished today is compared with the same half of a day, never with a whole one.
 */
export const PERIODS = [7, 30, 90] as const;
export type Period = (typeof PERIODS)[number];
export const DEFAULT_PERIOD: Period = 30;

export function parsePeriod(v: string | undefined): Period {
  const n = Number(v);
  return (PERIODS as readonly number[]).includes(n) ? (n as Period) : DEFAULT_PERIOD;
}

/** Start of the period: midnight (Baghdad) p - 1 days before today. */
const startOf = (p: Period) => sql`(((now() at time zone 'Asia/Baghdad')::date - ${p - 1}::int)::timestamp at time zone 'Asia/Baghdad')`;
const back = (p: Period) => sql`make_interval(days => ${p}::int)`;

export type Kpis = {
  orders: number; orders_prev: number;
  sales: number; sales_prev: number;
  active: number; active_prev: number;
  new_stores: number; new_stores_prev: number;
  income: number; income_prev: number;
  basic: number; pro: number; trial: number;
};

/** Orders, sales (not cancelled), stores that got an order, new stores, subscription money received; plus who pays now. */
export async function kpis(p: Period) {
  const [k] = await sql<Kpis[]>`
    with w as (select ${startOf(p)} as s, now() - ${back(p)} as pe),
    o as (
      select
        count(*) filter (where o.created_at >= w.s)::int as orders,
        count(*) filter (where o.created_at < w.pe)::int as orders_prev,
        coalesce(sum(o.total) filter (where o.created_at >= w.s), 0)::float8 as sales,
        coalesce(sum(o.total) filter (where o.created_at < w.pe), 0)::float8 as sales_prev,
        count(distinct o.store_id) filter (where o.created_at >= w.s)::int as active,
        count(distinct o.store_id) filter (where o.created_at < w.pe)::int as active_prev
      from orders o, w
      where o.status <> 'cancelled' and o.created_at >= w.s - ${back(p)}
    ),
    st as (
      select
        count(*) filter (where s.created_at >= w.s)::int as new_stores,
        count(*) filter (where s.created_at >= w.s - ${back(p)} and s.created_at < w.pe)::int as new_stores_prev,
        count(*) filter (where s.status = 'active' and s.plan = 'basic' and (s.plan_ends_at is null or s.plan_ends_at > now()))::int as basic,
        count(*) filter (where s.status = 'active' and s.plan = 'pro' and (s.plan_ends_at is null or s.plan_ends_at > now()))::int as pro,
        count(*) filter (where s.status = 'active' and s.plan = 'trial' and s.trial_ends_at > now())::int as trial
      from stores s, w
    ),
    pay as (
      select
        coalesce(sum(p.amount) filter (where p.paid_at >= w.s), 0)::float8 as income,
        coalesce(sum(p.amount) filter (where p.paid_at < w.pe), 0)::float8 as income_prev
      from subscription_payments p, w
      where p.paid_at >= w.s - ${back(p)}
    )
    select * from o, st, pay`;
  return k;
}

export type Day = { day: string; orders: number; sales: number; signups: number };

/** One row per Baghdad day of the period, oldest first, zeros included. */
export async function daily(p: Period) {
  return sql<Day[]>`
    with d as (
      select generate_series((now() at time zone 'Asia/Baghdad')::date - ${p - 1}::int, (now() at time zone 'Asia/Baghdad')::date, interval '1 day')::date as day
    ), o as (
      select (created_at at time zone 'Asia/Baghdad')::date as day, count(*)::int as orders, sum(total)::float8 as sales
      from orders where status <> 'cancelled' and created_at >= ${startOf(p)}
      group by 1
    ), s as (
      select (created_at at time zone 'Asia/Baghdad')::date as day, count(*)::int as signups
      from stores where created_at >= ${startOf(p)}
      group by 1
    )
    select to_char(d.day, 'YYYY-MM-DD') as day, coalesce(o.orders, 0)::int as orders,
           coalesce(o.sales, 0)::float8 as sales, coalesce(s.signups, 0)::int as signups
    from d left join o using (day) left join s using (day)
    order by d.day`;
}

type Access = Pick<Store, "id" | "name" | "slug" | "status" | "suspended_reason" | "plan" | "trial_ends_at" | "plan_ends_at" | "created_at">;

export type AttnKind = "ending" | "ended" | "empty" | "suspended";
export type AttnStore = Access & { kind: AttnKind; total: number; phone: string | null; owner: string | null };

/** Stores that need the admin, at most 3 per kind (with the full count of each kind). */
export async function attentionStores() {
  const cols = sql`s.id, s.name, s.slug, s.status, s.suspended_reason, s.plan, s.trial_ends_at, s.plan_ends_at, s.created_at, u.phone, u.name as owner`;
  const owner = sql`left join users u on u.store_id = s.id and u.role = 'owner'`;
  const ends = sql`case when s.plan = 'trial' then s.trial_ends_at else s.plan_ends_at end`;
  return sql<AttnStore[]>`
    select * from (
      (select 'ending' as kind, ${cols}, count(*) over ()::int as total, row_number() over (order by ${ends}) as rn
       from stores s ${owner}
       where s.status = 'active' and ((s.plan = 'trial' and s.trial_ends_at between now() and now() + interval '3 days')
         or (s.plan <> 'trial' and s.plan_ends_at between now() and now() + interval '3 days')))
      union all
      (select 'ended', ${cols}, count(*) over ()::int, row_number() over (order by ${ends} desc)
       from stores s ${owner}
       where s.status = 'active' and ((s.plan = 'trial' and s.trial_ends_at between now() - interval '7 days' and now())
         or (s.plan <> 'trial' and s.plan_ends_at between now() - interval '7 days' and now())))
      union all
      (select 'empty', ${cols}, count(*) over ()::int, row_number() over (order by s.created_at)
       from stores s ${owner}
       where s.status = 'active' and s.created_at < now() - interval '3 days'
         and not exists (select 1 from products p where p.store_id = s.id and not p.is_draft))
      union all
      (select 'suspended', ${cols}, count(*) over ()::int, row_number() over (order by s.created_at desc)
       from stores s ${owner}
       where s.status = 'suspended')
    ) x where rn <= 3`;
}

export type AttnCounts = { receipts: number; oldest: Date | null; failed_pay: number; failed_logins: number };

/** Transfer receipts waiting for review, Wayl subscription payments that failed this week, failed admin sign-ins today. */
export async function attentionCounts() {
  const [c] = await sql<AttnCounts[]>`
    select
      (select count(*)::int from subscription_requests where method = 'transfer' and status = 'pending') as receipts,
      (select min(created_at) from subscription_requests where method = 'transfer' and status = 'pending') as oldest,
      (select count(*)::int from subscription_requests where method = 'wayl' and status = 'failed' and decided_at > now() - interval '7 days') as failed_pay,
      (select count(*)::int from admin_audit where action = 'login_failed' and created_at > now() - interval '24 hours') as failed_logins`;
  return c;
}

export type TopStore = Access & { orders: number; sales: number; visits: number };

/** Best-selling stores of the period, with orders and storefront visits (store pages, as the merchant dashboard counts them). */
export async function topStores(p: Period) {
  return sql<TopStore[]>`
    with o as (
      select store_id, count(*)::int as orders, sum(total)::float8 as sales
      from orders where status <> 'cancelled' and created_at >= ${startOf(p)}
      group by 1
    ), v as (
      select store_id, sum(views)::int as visits from store_stats
      where product_id is null and day >= (now() at time zone 'Asia/Baghdad')::date - ${p - 1}::int
      group by 1
    )
    select s.id, s.name, s.slug, s.status, s.suspended_reason, s.plan, s.trial_ends_at, s.plan_ends_at, s.created_at,
           o.orders, o.sales, coalesce(v.visits, 0)::int as visits
    from o join stores s on s.id = o.store_id left join v on v.store_id = o.store_id
    order by o.sales desc, o.orders desc, s.name
    limit 8`;
}

export type FeedKind = "signup" | "order" | "request" | "payment" | "audit";
export type FeedRow = {
  kind: FeedKind;
  id: string;
  ts: Date;
  store_id: string | null;
  store: string;
  amount: number | null;
  /** order: ref · request/payment: plan · audit: action */
  a: string;
  /** order: status · request: status · payment: method · audit: admin name */
  b: string;
  /** request/payment: months */
  months: number;
  /** audit: target id (the email of a failed sign-in; for a group of failed sign-ins, up to 3 of them) */
  target: string;
  /** How many events the row stands for: failed sign-ins close together are one row. 1 for everything else. */
  n: number;
};

/**
 * The newest 15 things that happened, from five tables, newest first.
 * Admin sign-ins are left out (one per visit, noise), and so are "recorded/confirmed a payment":
 * the payment itself is already in the feed.
 * Failed sign-ins (admin or merchant) come as one row per burst: attempts of the same kind with less than
 * 30 minutes between them are counted together ("7 failed sign-ins"), so a guessing run can't flood the feed.
 */
export async function feed() {
  return sql<FeedRow[]>`
    select * from (
      (select 'signup' as kind, s.id::text as id, s.created_at as ts, s.id::text as store_id, s.name as store,
              null::float8 as amount, '' as a, '' as b, 0 as months, '' as target, 1 as n
       from stores s order by s.created_at desc limit 15)
      union all
      (select 'order', o.id::text, o.created_at, o.store_id::text, st.name, o.total::float8, o.ref, o.status, 0, '', 1
       from orders o join stores st on st.id = o.store_id order by o.created_at desc limit 15)
      union all
      (select 'request', r.id::text, r.created_at, r.store_id::text, st.name, r.amount::float8, r.plan, r.status, r.months, '', 1
       from subscription_requests r join stores st on st.id = r.store_id
       where r.method = 'transfer' order by r.created_at desc limit 15)
      union all
      (select 'payment', p.id::text, p.paid_at, p.store_id::text, st.name, p.amount::float8, p.plan, p.method, p.months, '', 1
       from subscription_payments p join stores st on st.id = p.store_id order by p.paid_at desc limit 15)
      union all
      (select 'audit', l.id::text, l.created_at, s.id::text, coalesce(s.name, l.detail->>'name', ''), null, l.action,
              coalesce(a.name, ''), 0, l.target_id, 1
       from admin_audit l
       left join admins a on a.id = l.admin_id
       left join stores s on l.target_type = 'store' and s.id::text = l.target_id
       where l.action not in ('login', 'record_payment', 'confirm_subscription', 'login_failed', 'merchant_login_failed')
       order by l.created_at desc limit 15)
      union all
      (select 'audit', min(g.id)::text, max(g.created_at), null, '', null, g.action, '', 0,
              array_to_string((array_agg(distinct g.target_id))[1:3], ' · '), count(*)::int
       from (
         select b.*, sum(b.gap) over (partition by b.action order by b.created_at) as burst
         from (
           select l.id, l.action, l.target_id, l.created_at,
                  case when l.created_at - lag(l.created_at) over (partition by l.action order by l.created_at) < interval '30 minutes'
                       then 0 else 1 end as gap
           from admin_audit l
           where l.action in ('login_failed', 'merchant_login_failed') and l.created_at > now() - interval '30 days'
         ) b
       ) g
       group by g.action, g.burst
       order by max(g.created_at) desc limit 15)
    ) x order by ts desc limit 15`;
}

// Abandoned-checkout queries shared by /dashboard/carts and the dashboard home alert (server only).
import { sql } from "@/lib/db";

/** A draft counts as abandoned once nothing changed on it for this long. */
export const IDLE = sql`interval '30 minutes'`;
/** The list and the teaser look this far back. */
export const LIST_DAYS = 14;

const notBlocked = sql`not exists (select 1 from blocked_phones b where b.store_id = d.store_id and b.phone = d.phone)`;

export type CartStats = {
  /** Open (not recovered) abandoned drafts in the last 14 days: the list's size and the Basic teaser. */
  open_count: number;
  open_value: number;
  /** Abandoned this week (today and the 6 Baghdad days before), recovered or not. */
  week_count: number;
  week_value: number;
  /** Recovered this week: orders placed after the draft, and what they came to (cancelled orders left out). */
  recovered_count: number;
  recovered_value: number;
};

export async function cartStats(storeId: string): Promise<CartStats> {
  const weekStart = sql`(((now() at time zone 'Asia/Baghdad')::date - 6)::timestamp at time zone 'Asia/Baghdad')`;
  const [row] = await sql<CartStats[]>`
    select
      count(*) filter (where d.recovered_order_id is null and d.updated_at > now() - make_interval(days => ${LIST_DAYS}))::int as open_count,
      coalesce(sum(d.subtotal) filter (where d.recovered_order_id is null and d.updated_at > now() - make_interval(days => ${LIST_DAYS})), 0)::float8 as open_value,
      count(*) filter (where d.created_at >= ${weekStart})::int as week_count,
      coalesce(sum(d.subtotal) filter (where d.created_at >= ${weekStart}), 0)::float8 as week_value,
      count(*) filter (where o.id is not null and o.status <> 'cancelled' and o.created_at >= ${weekStart})::int as recovered_count,
      coalesce(sum(o.total) filter (where o.status <> 'cancelled' and o.created_at >= ${weekStart}), 0)::float8 as recovered_value
    from checkout_drafts d
    left join orders o on o.id = d.recovered_order_id
    where d.store_id = ${storeId}
      and (d.recovered_order_id is not null or d.updated_at < now() - ${IDLE})
      and ${notBlocked}`;
  return row;
}

/** Drafts that became abandoned today (Baghdad day), still open: the home page alert. */
export async function abandonedToday(storeId: string): Promise<number> {
  const [row] = await sql<{ n: number }[]>`
    select count(*)::int as n from checkout_drafts d
    where d.store_id = ${storeId} and d.recovered_order_id is null and d.contacted_at is null
      and d.updated_at < now() - ${IDLE}
      and d.updated_at >= (((now() at time zone 'Asia/Baghdad')::date)::timestamp at time zone 'Asia/Baghdad')
      and ${notBlocked}`;
  return row?.n ?? 0;
}

export type DraftRow = {
  id: string;
  phone: string;
  name: string;
  governorate: string;
  items: { productId: string; name: string; price: number; qty: number; choices: Record<string, string> }[];
  subtotal: number;
  token: string;
  updated_at: Date;
  contacted_at: Date | null;
  order_ref: string | null;
  /** The recovered order's total (IQD) and whether the merchant's message went out before it was placed. */
  order_total: number | null;
  after_message: boolean;
  /** Minutes since the last change (computed in the database, so the page needs no clock). */
  idle_min: number;
};

export async function listDrafts(storeId: string, recovered: boolean): Promise<DraftRow[]> {
  return sql<DraftRow[]>`
    select d.id, d.phone, d.name, d.governorate, d.items, d.subtotal, d.token, d.updated_at, d.contacted_at,
           o.ref as order_ref, o.total::float8 as order_total,
           coalesce(d.contacted_at < o.created_at, false) as after_message, floor(extract(epoch from now() - d.updated_at) / 60)::int as idle_min
    from checkout_drafts d
    left join orders o on o.id = d.recovered_order_id
    where d.store_id = ${storeId}
      and d.updated_at > now() - make_interval(days => ${LIST_DAYS})
      and ${recovered ? sql`d.recovered_order_id is not null` : sql`d.recovered_order_id is null and d.updated_at < now() - ${IDLE}`}
      and ${notBlocked}
    order by d.updated_at desc
    limit 200`;
}

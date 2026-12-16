// Customers are derived from orders (no separate signup): one row per phone per store. Server only.
import { latinDigits } from "@/i18n/format";
import { sql } from "@/lib/db";
import { GOVERNORATES } from "@/lib/iraq";

export const SEGMENTS = ["all", "repeat", "big", "inactive"] as const;
export type Segment = (typeof SEGMENTS)[number];
export type CustomerFilter = { seg: Segment; gov: string; q: string };

/** No order for this many days = inactive. */
export const INACTIVE_DAYS = 60;
/** Most rows one filtered list (and the group message / CSV built from it) holds. */
export const MAX_CUSTOMERS = 1000;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export function parseCustomerFilter(p: { seg?: string | string[]; gov?: string | string[]; q?: string | string[] }): CustomerFilter {
  const seg = one(p.seg);
  const gov = one(p.gov);
  return {
    seg: (SEGMENTS as readonly string[]).includes(seg) ? (seg as Segment) : "all",
    gov: (GOVERNORATES as readonly string[]).includes(gov) ? gov : "",
    // Arabic/Kurdish digits become 0-9 so a phone typed on any keyboard matches.
    q: latinDigits(one(p.q)).replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 60),
  };
}

export function customerQuery(f: Partial<CustomerFilter>, extra: Record<string, string> = {}) {
  const u = new URLSearchParams();
  if (f.seg && f.seg !== "all") u.set("seg", f.seg);
  if (f.gov) u.set("gov", f.gov);
  if (f.q) u.set("q", f.q);
  for (const [k, v] of Object.entries(extra)) u.set(k, v);
  const s = u.toString();
  return s ? `?${s}` : "";
}

export type CustomerRow = {
  phone: string;
  /** From the latest order. */
  name: string;
  governorate: string;
  /** Orders that weren't cancelled. */
  orders: number;
  /** Sum of non-cancelled order totals (IQD). */
  spent: number;
  first_at: Date;
  last_at: Date;
  blocked: boolean;
};

/**
 * Per-phone aggregates of a store's orders. "Big spenders" = the top 20% of customers by money spent (at least one).
 * Sorted by the latest order, newest first; "big spenders" by money spent, most first.
 */
export async function findCustomers(storeId: string, f: CustomerFilter, limit = MAX_CUSTOMERS) {
  const segment =
    f.seg === "repeat"
      ? sql`and orders >= 2`
      : f.seg === "big"
        ? sql`and spent > 0 and spend_rank <= greatest(1, ceil(spenders * 0.2))`
        : f.seg === "inactive"
          ? sql`and last_at < now() - make_interval(days => ${INACTIVE_DAYS})`
          : sql``;
  const gov = f.gov ? sql`and governorate = ${f.gov}` : sql``;
  let search = sql``;
  if (f.q) {
    // Phones are stored as 9647XXXXXXXXX: "0770 123", "770123" and "+964 770" all match.
    const digits = f.q.replace(/\D/g, "").replace(/^0+/, "");
    const phone = digits.length >= 3 ? sql`or position(${digits} in phone) > 0` : sql``;
    search = sql`and (position(lower(${f.q}) in lower(name)) > 0 ${phone})`;
  }
  return sql<CustomerRow[]>`
    with c as (
      select phone,
             (array_agg(customer_name order by created_at desc))[1] as name,
             (array_agg(governorate order by created_at desc))[1] as governorate,
             count(*) filter (where status <> 'cancelled')::int as orders,
             coalesce(sum(total) filter (where status <> 'cancelled'), 0)::float8 as spent,
             min(created_at) as first_at, max(created_at) as last_at
      from orders where store_id = ${storeId}
      group by phone
    ), r as (
      select c.*,
             row_number() over (order by spent desc, last_at desc) as spend_rank,
             count(*) filter (where spent > 0) over () as spenders,
             exists (select 1 from blocked_phones b where b.store_id = ${storeId} and b.phone = c.phone) as blocked
      from c
    )
    select phone, name, governorate, orders, spent, first_at, last_at, blocked from r
    where true ${segment} ${gov} ${search}
    order by ${f.seg === "big" ? sql`spent desc, last_at desc` : sql`last_at desc`}
    limit ${limit}`;
}

export type CustomerTotals = { customers: number; repeat: number; spent: number };

/** Header figures and the Basic teaser: every customer of the store, no filter. */
export async function customerTotals(storeId: string): Promise<CustomerTotals> {
  const [row] = await sql<CustomerTotals[]>`
    select count(*)::int as customers,
           count(*) filter (where n >= 2)::int as repeat,
           coalesce(sum(spent), 0)::float8 as spent
    from (
      select count(*) filter (where status <> 'cancelled') as n,
             sum(total) filter (where status <> 'cancelled') as spent
      from orders where store_id = ${storeId} group by phone
    ) c`;
  return row;
}

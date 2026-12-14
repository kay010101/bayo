// Shared by the orders page and the CSV export: turns a parsed filter into SQL.
import { sql, type Order } from "@/lib/db";
import { RANGE_DAYS, type OrderFilter } from "./filters";

const likeEscape = (v: string) => v.replace(/[\\%_]/g, (c) => `\\${c}`);

/** Orders of one store matching the filter, newest first. Days are counted in Baghdad time. */
export async function findOrders<T extends object = Order>(storeId: string, f: OrderFilter, limit: number, extra = sql``) {
  const days = RANGE_DAYS[f.range];
  const since = days
    ? sql`and created_at >= (date_trunc('day', now() at time zone 'Asia/Baghdad') - make_interval(days => ${days - 1})) at time zone 'Asia/Baghdad'`
    : sql``;
  const status = f.status ? sql`and status = ${f.status}` : sql``;
  let search = sql``;
  if (f.q) {
    const like = `%${likeEscape(f.q)}%`;
    // Phones are stored as 9647XXXXXXXXX: "0770 123", "770123" and "+964 770" all match.
    const digits = f.q.replace(/\D/g, "").replace(/^0+/, "");
    const phone = digits.length >= 3 ? sql`or phone like ${`%${digits}%`}` : sql``;
    search = sql`and (ref ilike ${like} or customer_name ilike ${like} ${phone})`;
  }
  return sql<(Order & T)[]>`
    select * ${extra} from orders
    where store_id = ${storeId} ${status} ${since} ${search}
    order by created_at desc
    limit ${limit}`;
}

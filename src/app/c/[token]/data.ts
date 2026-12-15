import { cache } from "react";
import { sql } from "@/lib/db";

/** Shape of the link part: 24+ url-safe characters (new links are 32). Anything else never reaches the database. */
export const isToken = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{24,64}$/.test(v);

export type CourierCtx = {
  id: string;
  name: string;
  active: boolean;
  store_id: string;
  store_name: string;
  logo_image_id: string | null;
  default_lang: string;
};

/** The courier behind a link, with the bits of their store the page needs. Exact token match only. */
export const loadCourier = cache(async (token: string): Promise<CourierCtx | null> => {
  if (!isToken(token)) return null;
  const [row] = await sql<CourierCtx[]>`
    select c.id, c.name, c.active, c.store_id, s.name as store_name, s.logo_image_id, s.default_lang
    from couriers c join stores s on s.id = c.store_id
    where c.token = ${token}
    limit 1`;
  return row ?? null;
});

/** Start of today in Baghdad, as a timestamptz expression. */
export const todayStart = () => sql`(date_trunc('day', now() at time zone 'Asia/Baghdad') at time zone 'Asia/Baghdad')`;

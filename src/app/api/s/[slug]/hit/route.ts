import { getSession } from "@/lib/auth";
import { isUuid, sql } from "@/lib/db";

/**
 * View counter for the merchant's analytics. The storefront's <Beacon> posts {type:"view", productId?} here with
 * navigator.sendBeacon (body is text/plain JSON). One row per store per day for store pages (product_id null) and one
 * per product per day; the unique index on (store_id, day, coalesce(product_id, zero-uuid)) makes it a single upsert.
 *
 * Always answers 204 with no body: a counter must never break or slow down a shop page, and gives nothing away.
 */

const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
const MAX_BODY = 256;
/** Crawlers, link previews and scripted clients. The client checks too; this catches anything posting directly. */
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|pingdom|preview|facebookexternalhit|curl|wget|python|node-fetch|axios|go-http|java\//i;

const done = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    if (!SLUG.test(slug)) return done();

    const ua = req.headers.get("user-agent") ?? "";
    if (!ua || BOT.test(ua)) return done();
    // Prefetch / prerender requests are not people looking at the page.
    const purpose = `${req.headers.get("purpose") ?? ""} ${req.headers.get("sec-purpose") ?? ""}`;
    if (/prefetch|prerender/i.test(purpose)) return done();

    if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return done();
    const text = await req.text();
    if (text.length > MAX_BODY) return done();
    let body: { type?: unknown; productId?: unknown };
    try {
      body = JSON.parse(text);
    } catch {
      return done();
    }
    if (!body || typeof body !== "object" || body.type !== "view") return done();
    const productId = body.productId == null ? null : isUuid(body.productId) ? body.productId : undefined;
    if (productId === undefined) return done();

    // The merchant opening their own shop (e.g. "Open" on the dashboard) is not a visit.
    const ownStore = (await getSession().catch(() => null))?.sid ?? null;

    if (productId) {
      // The join is the ownership check: a product id from another store inserts nothing.
      await sql`
        insert into store_stats (store_id, day, product_id, views)
        select s.id, (now() at time zone 'Asia/Baghdad')::date, p.id, 1
        from stores s join products p on p.store_id = s.id and p.id = ${productId} and p.is_visible and not p.is_draft
        where s.slug = ${slug} and s.id is distinct from ${ownStore}::uuid
        on conflict (store_id, day, (coalesce(product_id, '00000000-0000-0000-0000-000000000000'::uuid)))
        do update set views = store_stats.views + 1`;
    } else {
      await sql`
        insert into store_stats (store_id, day, product_id, views)
        select s.id, (now() at time zone 'Asia/Baghdad')::date, null, 1
        from stores s
        where s.slug = ${slug} and s.id is distinct from ${ownStore}::uuid
        on conflict (store_id, day, (coalesce(product_id, '00000000-0000-0000-0000-000000000000'::uuid)))
        do update set views = store_stats.views + 1`;
    }
  } catch {
    // Counting is best effort.
  }
  return done();
}

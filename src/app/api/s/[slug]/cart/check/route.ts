import { isUuid, sql, type ProductOption } from "@/lib/db";

/**
 * Read-only cart check for the storefront checkout. The cart lives in the browser (localStorage), so its prices,
 * names and options can be days old. The checkout posts the product ids it holds and gets back what the store sells
 * right now: price, name, options and stock (null = not tracked). Products that were deleted, hidden or turned into
 * drafts are simply missing from the answer. The order API still recomputes everything; this only lets the customer
 * see changes before confirming.
 *
 * Body: {"ids": ["<uuid>", ...]} (at most 30). Answer: {"products": [{id, name, price, stock, options, image}]}.
 */

const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
const MAX_BODY = 4 * 1024;
const MAX_IDS = 30;

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

type Row = { id: string; name: string; price: number; stock: number | null; options: ProductOption[]; image: string | null };

export async function POST(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  if (!SLUG.test(slug)) return json({ error: "not_found" }, 404);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return json({ error: "too_big" }, 413);
  const raw = await req.text().catch(() => "");
  if (raw.length > MAX_BODY) return json({ error: "too_big" }, 413);
  let body: unknown = null;
  try {
    body = JSON.parse(raw);
  } catch {
    body = null;
  }
  const idsIn = body && typeof body === "object" && Array.isArray((body as { ids?: unknown }).ids) ? (body as { ids: unknown[] }).ids : null;
  if (!idsIn) return json({ error: "bad_request" }, 400);
  const ids = [...new Set(idsIn.filter(isUuid).map((s) => s.toLowerCase()))].slice(0, MAX_IDS);

  const [store] = await sql<{ id: string }[]>`select id from stores where slug = ${slug} limit 1`;
  if (!store) return json({ error: "not_found" }, 404);
  if (!ids.length) return json({ products: [] });

  // Same filter the order API uses: only what a customer can buy now.
  const rows = await sql<Row[]>`
    select id, name, price, stock, options, images[1] as image
    from products
    where store_id = ${store.id} and is_visible and not is_draft and id = any(${ids}::uuid[])`;

  return json({
    products: rows.map((r) => ({
      id: r.id,
      name: r.name,
      price: r.price,
      stock: r.stock === null ? null : Math.max(0, r.stock),
      options: Array.isArray(r.options)
        ? r.options
            .filter((o) => o && typeof o.name === "string" && Array.isArray(o.values))
            .map((o) => ({ name: o.name, values: o.values.filter((v) => typeof v === "string") }))
        : [],
      image: r.image ?? null,
    })),
  });
}

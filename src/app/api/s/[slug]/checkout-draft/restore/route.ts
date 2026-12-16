import { sql, type ProductOption } from "@/lib/db";
import { MAX_QTY, SLUG, TOKEN, clientIp, makeLimiter, readSmallJson, type DraftItem } from "../shared";

/**
 * "Refill my cart" for the link the merchant sends on WhatsApp (/s/<slug>/cart?restore=<token>). The cart page's
 * useCartRestore hook posts {"token": "<32 hex>"} and gets back the draft's lines as the store sells them now:
 *
 *   {"items": [{"productId", "name", "price", "image", "choices", "qty"}]}
 *
 * Only lines (no name, phone or address): a forwarded link reveals nothing about the customer. Products that are gone
 * are left out; the checkout's own price/stock check runs on the refilled cart as usual. Unknown token → 404.
 */

const MAX_BODY = 512;
const limited = makeLimiter(10 * 60_000, 20);

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

type Row = { id: string; name: string; price: number; options: ProductOption[]; image: string | null };

export async function POST(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  if (!SLUG.test(slug)) return json({ error: "not_found" }, 404);
  const b = await readSmallJson(req, MAX_BODY);
  const token = typeof b?.token === "string" ? b.token.toLowerCase() : "";
  if (!TOKEN.test(token)) return json({ error: "not_found" }, 404);
  if (limited(`${clientIp(req)}|${slug}`)) return json({ error: "too_many" }, 429);

  const [draft] = await sql<{ store_id: string; items: DraftItem[] }[]>`
    select d.store_id, d.items from checkout_drafts d join stores s on s.id = d.store_id
    where d.token = ${token} and s.slug = ${slug}`;
  if (!draft) return json({ error: "not_found" }, 404);

  const lines = (Array.isArray(draft.items) ? draft.items : []).filter(
    (i): i is DraftItem => !!i && typeof i.productId === "string" && Number.isFinite(Number(i.qty)),
  );
  const ids = [...new Set(lines.map((l) => l.productId))].slice(0, 30);
  const products = ids.length
    ? await sql<Row[]>`
        select id, name, price, options, images[1]::text as image from products
        where store_id = ${draft.store_id} and is_visible and not is_draft and id = any(${ids}::uuid[])`
    : [];
  const byId = new Map(products.map((p) => [p.id, p]));

  const items = lines.flatMap((l) => {
    const p = byId.get(l.productId);
    if (!p) return [];
    // Choices in the product's option order, so the line key matches what the product page would add.
    const choices: Record<string, string> = {};
    for (const o of Array.isArray(p.options) ? p.options : [])
      if (o && typeof o.name === "string" && l.choices && typeof l.choices[o.name] === "string") choices[o.name] = l.choices[o.name];
    return [{ productId: p.id, name: p.name, price: p.price, image: p.image ?? null, choices, qty: Math.max(1, Math.min(MAX_QTY, Math.floor(Number(l.qty)))) }];
  });
  return json({ items });
}

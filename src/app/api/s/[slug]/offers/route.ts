import { getStoreBySlug, isUuid } from "@/lib/db";
import { storeAccess } from "@/lib/platform";
import { liveOffers, publicOffer, suggestionsFor } from "./data";

/**
 * Read-only: the store's live automatic offers (so the checkout can preview them with the same applyOffers the order
 * API uses) and up to 8 suggestions for the products in the cart ("يكمّل طلبك"; the checkout shows 4 and keeps the
 * rest for when one is added). Pro / trial stores only: a Basic store answers {offers: [], suggestions: []}.
 *
 * GET /api/s/<slug>/offers?ids=<uuid>,<uuid>   (at most 30 ids)
 * → {"offers": [{id, kind, active, starts_at, ends_at, params, created_at}], "suggestions": [{id, name, price, …}]}
 */

const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
const MAX_IDS = 30;

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  if (!SLUG.test(slug)) return json({ error: "not_found" }, 404);
  const raw = new URL(req.url).searchParams.get("ids") ?? "";
  if (raw.length > MAX_IDS * 40) return json({ error: "too_big" }, 413);
  const ids = [...new Set(raw.split(",").map((s) => s.trim().toLowerCase()).filter(isUuid))].slice(0, MAX_IDS);

  const store = await getStoreBySlug(slug);
  if (!store) return json({ error: "not_found" }, 404);
  if (storeAccess(store).state !== "open") return json({ offers: [], suggestions: [] });

  const offers = await liveOffers(store); // [] for Basic
  const suggestions = await suggestionsFor(store, ids, offers, 8); // [] for Basic, suggestions off, or no ids
  return json({ offers: offers.map(publicOffer), suggestions });
}

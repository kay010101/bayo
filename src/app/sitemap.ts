import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { sql, type Store } from "@/lib/db";
import { storeAccess } from "@/lib/platform";

/** One sitemap file holds at most 50,000 URLs; we stay far below that. */
const MAX_URLS = 5000;

type StoreRow = Pick<Store, "id" | "slug" | "status" | "suspended_reason" | "plan" | "trial_ends_at" | "plan_ends_at">;
type ProductRow = { id: string; slug: string; image: string | null };

/** The landing page, every store that is open right now, and their visible products. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection(); // stores and products change all the time: build it per request, not at build time
  const base = (process.env.APP_URL ?? "").replace(/\/+$/, "");
  const out: MetadataRoute.Sitemap = [{ url: `${base}/`, changeFrequency: "weekly", priority: 1 }];

  const stores = await sql<StoreRow[]>`
    select id, slug, status, suspended_reason, plan, trial_ends_at, plan_ends_at from stores order by created_at`;
  const open = stores.filter((s) => storeAccess(s).state === "open").slice(0, MAX_URLS - 1);
  for (const s of open) out.push({ url: `${base}/s/${s.slug}`, changeFrequency: "daily", priority: 0.8 });

  const room = MAX_URLS - out.length;
  if (open.length && room > 0) {
    const products = await sql<ProductRow[]>`
      select p.id, s.slug, p.images[1] as image
      from products p join stores s on s.id = p.store_id
      where p.is_visible and not p.is_draft and p.store_id = any(${open.map((s) => s.id)}::uuid[])
      order by p.created_at desc
      limit ${room}`;
    for (const p of products)
      out.push({
        url: `${base}/s/${p.slug}/p/${p.id}`,
        changeFrequency: "weekly",
        priority: 0.6,
        ...(p.image ? { images: [`${base}/img/${p.image}?w=960`] } : {}),
      });
  }
  return out;
}

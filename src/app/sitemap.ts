import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { sql, type Store } from "@/lib/db";
import { storeAccess } from "@/lib/platform";
import { activeCustomDomain, appBase, storeBaseUrl, type DomainColumns } from "@/lib/store-url";
import { customDomainStore } from "@/lib/store-url/request";

/** One sitemap file holds at most 50,000 URLs; we stay far below that. */
const MAX_URLS = 5000;

type StoreRow = Pick<Store, "id" | "slug" | "status" | "suspended_reason" | "plan" | "trial_ends_at" | "plan_ends_at"> & DomainColumns;
type ProductRow = { id: string; store_id: string; image: string | null };

/**
 * On the app host: the landing page, every open store and their visible products (stores live on their own domain are
 * left out: their pages belong to that domain's sitemap). On a merchant's own domain: that store only.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection(); // stores and products change all the time: build it per request, not at build time
  const own = await customDomainStore();
  const out: MetadataRoute.Sitemap = [];
  let open: StoreRow[];
  if (own) {
    open = [own];
  } else {
    out.push({ url: `${appBase()}/`, changeFrequency: "weekly", priority: 1 });
    const stores = await sql<StoreRow[]>`
      select id, slug, status, suspended_reason, plan, trial_ends_at, plan_ends_at, custom_domain, domain_status
      from stores order by created_at`;
    open = stores.filter((s) => storeAccess(s).state === "open" && !activeCustomDomain(s)).slice(0, MAX_URLS - 1);
  }
  const base = new Map(open.map((s) => [s.id, storeBaseUrl(s)]));
  for (const s of open) out.push({ url: base.get(s.id)!, changeFrequency: "daily", priority: 0.8 });

  const room = MAX_URLS - out.length;
  if (open.length && room > 0) {
    const products = await sql<ProductRow[]>`
      select p.id, p.store_id, p.images[1] as image
      from products p
      where p.is_visible and not p.is_draft and p.store_id = any(${open.map((s) => s.id)}::uuid[])
      order by p.created_at desc
      limit ${room}`;
    // Images stay on the app host (/img is served on every host; the app's is the stable one).
    const img = appBase();
    for (const p of products)
      out.push({
        url: `${base.get(p.store_id)}/p/${p.id}`,
        changeFrequency: "weekly",
        priority: 0.6,
        ...(p.image ? { images: [`${img}/img/${p.image}?w=960`] } : {}),
      });
  }
  return out;
}

import { sql, type Store } from "@/lib/db";
import { activeCustomDomain, type DomainColumns } from "@/lib/store-url";
import { cleanHost, pairHost } from "@/lib/store-url/host";

/**
 * Custom-domain lookup for src/proxy.ts (which may run where the `postgres` client can't, e.g. a Netlify edge function).
 * The proxy keeps answers in memory for a minute, so this runs about once a minute per domain per instance.
 *
 * GET ?host=www.mystore.com
 *   200 {"slug":"mystore","host":"www.mystore.com","serve":true}   → rewrite to /s/mystore (host: canonical host;
 *        the proxy redirects the www/apex pair to it)
 *   200 {"slug":"mystore","host":"…","serve":false}                → domain connected but the store is not live there
 *        (downgraded to Basic, suspended or expired): the proxy sends visitors to the store's Bayo page
 *   404 {}                                                          → not an active domain (nothing is revealed about
 *        pending ones)
 * GET ?probe=1 → {"bayo":"domain-probe"}: lets settings check, over https, that a domain reaches this site with a
 *   working certificate (used when Netlify API access isn't configured and an admin added the alias by hand).
 */

type Row = Pick<Store, "slug" | "plan" | "status" | "suspended_reason" | "trial_ends_at" | "plan_ends_at"> & DomainColumns;

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  if (params.get("probe")) return json({ bayo: "domain-probe" });
  const host = cleanHost(params.get("host") ?? "");
  if (!host || host.length > 253 || !/^[a-z0-9.-]+$/.test(host)) return json({}, 404);
  const candidates = [host, pairHost(host)].filter((h): h is string => !!h);
  const rows = await sql<Row[]>`
    select slug, plan, status, suspended_reason, trial_ends_at, plan_ends_at, custom_domain, domain_status
    from stores
    where custom_domain = any(${candidates}::text[]) and domain_status = 'active'
    order by (custom_domain = ${host}) desc
    limit 1`;
  const row = rows[0];
  if (!row?.custom_domain) return json({}, 404);
  return json({ slug: row.slug, host: row.custom_domain, serve: activeCustomDomain(row) !== null });
}

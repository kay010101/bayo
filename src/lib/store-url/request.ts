import { headers } from "next/headers";
import { sql, type Store } from "@/lib/db";
import { activeCustomDomain, type DomainColumns } from "./index";
import { classifyHost, pairHost } from "./host";

export type DomainStoreRow = Pick<Store, "id" | "slug" | "status" | "suspended_reason" | "plan" | "trial_ends_at" | "plan_ends_at"> &
  DomainColumns;

/**
 * The store whose live custom domain this request came in on (for robots.txt and sitemap.xml, which the proxy serves
 * unchanged on every host), or null on the app host / a subdomain / an unknown host.
 */
export async function customDomainStore(): Promise<DomainStoreRow | null> {
  const host = (await headers()).get("host") ?? "";
  let appHost = "";
  try {
    appHost = process.env.APP_URL ? new URL(process.env.APP_URL).hostname : "";
  } catch {}
  const where = classifyHost(host, { appHosts: appHost ? [appHost] : [], root: process.env.ROOT_DOMAIN });
  if (where.kind !== "custom") return null;
  const candidates = [where.host, pairHost(where.host)].filter((h): h is string => !!h);
  const [row] = await sql<DomainStoreRow[]>`
    select id, slug, status, suspended_reason, plan, trial_ends_at, plan_ends_at, custom_domain, domain_status
    from stores where custom_domain = any(${candidates}::text[]) and domain_status = 'active' limit 1`;
  return row && activeCustomDomain(row) ? row : null;
}

/**
 * `storeBaseUrl()` is relative ("/s/<slug>") when APP_URL is unset (local runs). Links that leave the app (WhatsApp
 * messages) must be absolute: prefix this request's own origin then.
 */
export async function absoluteUrl(url: string): Promise<string> {
  if (!url.startsWith("/")) return url;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  if (!host) return url;
  const proto = h.get("x-forwarded-proto")?.split(",")[0]?.trim() || (/^(localhost|127\.|\[::1\])/.test(host) ? "http" : "https");
  return `${proto}://${host}${url}`;
}

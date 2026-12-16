import type { Store } from "@/lib/db";
import { planFeatures } from "@/lib/plan";
import { storeAccess } from "@/lib/platform";

/** Columns added for custom domains (db/schema.sql); not in the shared Store type yet, `select *` returns them. */
export type DomainColumns = {
  custom_domain?: string | null;
  domain_status?: "pending_dns" | "verifying" | "active" | "error" | null;
  domain_checked_at?: Date | null;
  domain_error?: string | null;
};

type StoreLike = Pick<Store, "slug" | "plan" | "status" | "suspended_reason" | "trial_ends_at" | "plan_ends_at"> & DomainColumns;

/** The app's public origin without a trailing slash ("" when APP_URL is unset in development). */
export function appBase(): string {
  return (process.env.APP_URL ?? "").replace(/\/+$/, "");
}

/** The merchant's own domain when it is live: connected, Pro (or trial) and the store open. Same rule as the proxy. */
export function activeCustomDomain(store: StoreLike): string | null {
  if (!store.custom_domain || store.domain_status !== "active") return null;
  if (!planFeatures(store).customDomain || storeAccess(store).state !== "open") return null;
  return store.custom_domain;
}

/**
 * The store's home URL as customers should get it: https://<own domain> when one is live, else <APP_URL>/s/<slug>
 * (relative "/s/<slug>" when APP_URL is unset, the client then prefixes its own origin).
 * Pages under it: `${storeBaseUrl(store)}/p/<id>`, `/cart`, `/track` (both forms are served).
 */
export function storeBaseUrl(store: StoreLike): string {
  const own = activeCustomDomain(store);
  return own ? `https://${own}` : `${appBase()}/s/${store.slug}`;
}
